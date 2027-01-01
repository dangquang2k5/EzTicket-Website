package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.EventShowingRepository;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * Job quét đơn HOLDING quá hạn (BR-02) và tự động đóng các suất diễn / sự kiện đã qua giờ kết thúc (M-NEW-04).
 */
@Slf4j
@Service
public class OrderExpiryService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final EventRepository eventRepository;
    private final EventShowingRepository showingRepository;
    private final ReservationStore reservationStore;
    private final ApplicationEventPublisher eventPublisher;
    private final Clock bookingClock;

    public OrderExpiryService(OrderRepository orderRepository,
                              OrderItemRepository orderItemRepository,
                              ReservationStore reservationStore,
                              ApplicationEventPublisher eventPublisher,
                              Clock bookingClock) {
        this(orderRepository, orderItemRepository, null, null, reservationStore, eventPublisher, bookingClock);
    }

    @Autowired
    public OrderExpiryService(OrderRepository orderRepository,
                              OrderItemRepository orderItemRepository,
                              EventRepository eventRepository,
                              EventShowingRepository showingRepository,
                              ReservationStore reservationStore,
                              ApplicationEventPublisher eventPublisher,
                              Clock bookingClock) {
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.eventRepository = eventRepository;
        this.showingRepository = showingRepository;
        this.reservationStore = reservationStore;
        this.eventPublisher = eventPublisher;
        this.bookingClock = bookingClock;
    }

    public OrderRepository.DueWork dueWork() {
        return orderRepository.findDueWork(LocalDateTime.now(bookingClock));
    }

    @Transactional
    public int expireOverdueHolds() {
        return expireOverdue(LocalDateTime.now(bookingClock));
    }

    @Transactional
    public int expireOverdue(LocalDateTime now) {
        List<Long> ids = orderRepository.findIdsByStatusAndHoldExpiresAtBefore(
                OrderStatus.HOLDING, now);
        int expired = 0;
        List<Long> expiredOrderIds = new ArrayList<>();
        Set<Long> affectedEventIds = new HashSet<>();

        for (Long orderId : ids) {
            Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
            if (order == null
                    || order.getStatus() != OrderStatus.HOLDING
                    || order.getHoldExpiresAt() == null
                    || order.getHoldExpiresAt().isAfter(now)) {
                continue;
            }
            order.setStatus(OrderStatus.EXPIRED);
            orderRepository.save(order);
            expiredOrderIds.add(orderId);

            for (OrderItem item : orderItemRepository.findByOrderId(orderId)) {
                if (item.getTicketType() != null && item.getTicketType().getEvent() != null) {
                    affectedEventIds.add(item.getTicketType().getEvent().getId());
                }
            }
            expired++;
        }

        if (!expiredOrderIds.isEmpty()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    expiredOrderIds.forEach(reservationStore::remove);
                }
            });
        }
        if (!affectedEventIds.isEmpty()) {
            eventPublisher.publishEvent(new InventoryChangedEvent(affectedEventIds, "HOLD_EXPIRED"));
        }
        if (expired > 0) {
            log.info("Da het han {} don giu cho", expired);
        }
        return expired;
    }

    @Transactional
    public int syncPastShowingsAndEvents() {
        return syncPastShowingsAndEvents(LocalDateTime.now(bookingClock));
    }

    @Transactional
    public int syncPastShowingsAndEvents(LocalDateTime now) {
        if (showingRepository == null || eventRepository == null) {
            return 0;
        }
        int closedShowings = showingRepository.closePastOpenShowings(now);
        List<Long> endedEventIds = eventRepository.findOpenEventIdsWithAllShowingsEndedBefore(now);
        int endedEvents = 0;
        if (!endedEventIds.isEmpty()) {
            endedEvents = eventRepository.markEventsEnded(endedEventIds, now);
            eventPublisher.publishEvent(new InventoryChangedEvent(new HashSet<>(endedEventIds), "EVENT_ENDED"));
        }
        if (closedShowings > 0 || endedEvents > 0) {
            log.info("Dong bo lich trinh qua khu: dong {} suat dien, ket thuc {} su kien", closedShowings, endedEvents);
        }
        return endedEvents;
    }
}
