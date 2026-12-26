package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.dto.booking.*;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import org.springframework.context.ApplicationEventPublisher;
import huce.fit.ezticket_backend.repository.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.*;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.*;

@Service
public class BookingService {
    private final TicketInventoryLock inventoryLock;
    private final ReservationStore reservations;
    private final UserRepository users;
    private final TicketTypeRepository ticketTypes;
    private final OrderRepository orders;
    private final OrderItemRepository items;
    private final Clock clock;
    private final long holdTtlSeconds;
    private final TransactionTemplate transaction;
    private final ApplicationEventPublisher events;

    public BookingService(TicketInventoryLock inventoryLock, ReservationStore reservations,
                          UserRepository users, TicketTypeRepository ticketTypes, OrderRepository orders,
                          OrderItemRepository items, Clock bookingClock, PlatformTransactionManager manager,
                          @Value("${app.booking.hold-ttl-seconds:600}") long holdTtlSeconds,
                          ApplicationEventPublisher events) {
        if (holdTtlSeconds <= 0) throw new IllegalArgumentException("Hold TTL must be positive");
        this.inventoryLock = inventoryLock;
        this.reservations = reservations;
        this.users = users;
        this.ticketTypes = ticketTypes;
        this.orders = orders;
        this.items = items;
        this.clock = bookingClock;
        this.holdTtlSeconds = holdTtlSeconds;
        this.events = events;
        transaction = new TransactionTemplate(manager);
        transaction.setTimeout(15);
    }

    public HoldTicketResponse hold(String email, HoldTicketRequest request) {
        SortedMap<Long, Integer> requested = normalize(request);
        return inventoryLock.withLocks(requested.keySet(), () ->
                transaction.execute(status -> createHold(email, requested)));
    }

    private HoldTicketResponse createHold(String email, SortedMap<Long, Integer> requested) {
        User user = users.findByEmail(email).filter(u -> u.getStatus() == UserStatus.ACTIVE)
                .orElseThrow(() -> new BookingException(HttpStatus.FORBIDDEN, "ACCOUNT_UNAVAILABLE", "Tài khoản không khả dụng."));
        List<TicketType> selected = new ArrayList<>();
        Long eventId = null;
        Long showingId = null;
        LocalDateTime now = LocalDateTime.now(clock);
        for (var entry : requested.entrySet()) {
            TicketType type = ticketTypes.findByIdForUpdateNowait(entry.getKey())
                    .orElseThrow(() -> new BookingException(HttpStatus.NOT_FOUND, "TICKET_TYPE_NOT_FOUND", "Không tìm thấy hạng vé."));
            if (eventId != null && !eventId.equals(type.getEvent().getId())) {
                throw BookingException.invalid("MIXED_EVENTS", "Một đơn chỉ được chứa vé của cùng một sự kiện.");
            }
            if (eventId == null && ticketTypes.lockAndCheckCategoryDisabled(type.getEvent().getId())) {
                throw BookingException.invalid("CATEGORY_DISABLED", "Danh mục đang tạm ngừng bán vé.");
            }
            eventId = type.getEvent().getId();
            if (showingId != null && !showingId.equals(type.getShowing().getId())) {
                throw BookingException.invalid("MIXED_SHOWINGS", "Một đơn chỉ được chứa vé của cùng một suất diễn.");
            }
            showingId = type.getShowing().getId();
            if (type.getEvent().getStatus() != EventStatus.OPEN) {
                throw BookingException.invalid("EVENT_NOT_OPEN", "Sự kiện không còn mở bán.");
            }
            if (!type.getShowing().getStartTime().isAfter(now)
                    || type.getShowing().getStatus() == ShowingStatus.CLOSED
                    || type.getShowing().getStatus() == ShowingStatus.CANCELLED) {
                throw BookingException.invalid("SHOWING_NOT_OPEN", "Suất diễn không còn mở bán.");
            }
            if (type.getShowing().getStatus() == ShowingStatus.SOLD_OUT) throw BookingException.soldOut();
            if (type.getStatus() == TicketTypeStatus.CLOSED) {
                throw BookingException.invalid("TICKET_TYPE_CLOSED", "Hạng vé đã đóng bán.");
            }
            if (type.getMaxPerOrder() != null && entry.getValue() > type.getMaxPerOrder()) {
                throw BookingException.invalid("INVALID_QUANTITY", "Số lượng vượt giới hạn mỗi đơn của hạng vé.");
            }
            long available = (long) type.getTotalQuantity() - type.getSoldQuantity() - items.heldQuantity(type.getId(), now);
            if (type.getStatus() == TicketTypeStatus.SOLD_OUT || entry.getValue() > available) throw BookingException.soldOut();
            selected.add(type);
        }

        LocalDateTime heldAt = LocalDateTime.now(clock);
        Order order = Order.builder().user(user).orderCode("ORD-" + UUID.randomUUID())
                .status(OrderStatus.HOLDING).holdExpiresAt(heldAt.plusSeconds(holdTtlSeconds)).build();
        BigDecimal total = BigDecimal.ZERO;
        for (TicketType type : selected) {
            int quantity = requested.get(type.getId());
            BigDecimal subtotal = type.getPrice().multiply(BigDecimal.valueOf(quantity));
            order.getOrderItems().add(OrderItem.builder().order(order).ticketType(type).quantity(quantity)
                    .unitPrice(type.getPrice()).subtotal(subtotal).build());
            total = total.add(subtotal);
        }
        order.setTotalAmount(total);
        orders.saveAndFlush(order);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) reservations.remove(order.getId());
            }
        });
        reservations.create(order.getId(), order.getOrderCode(), order.getHoldExpiresAt());
        events.publishEvent(new InventoryChangedEvent(eventId, "HOLD_CREATED"));
        return new HoldTicketResponse(order.getId(), order.getOrderCode(), order.getStatus(), total,
                heldAt.atZone(clock.getZone()).toOffsetDateTime(),
                order.getHoldExpiresAt().atZone(clock.getZone()).toOffsetDateTime());
    }

    private SortedMap<Long, Integer> normalize(HoldTicketRequest request) {
        if (request == null || request.items() == null || request.items().isEmpty() || request.items().size() > 10) {
            throw BookingException.invalid("INVALID_ITEMS", "Chọn từ 1 đến 10 hạng vé.");
        }
        SortedMap<Long, Integer> result = new TreeMap<>();
        for (var item : request.items()) {
            if (item == null || item.ticketTypeId() == null || item.ticketTypeId() <= 0
                    || item.quantity() == null || item.quantity() <= 0) {
                throw BookingException.invalid("INVALID_QUANTITY", "Hạng vé và số lượng phải là số dương.");
            }
            if (result.putIfAbsent(item.ticketTypeId(), item.quantity()) != null) {
                throw BookingException.invalid("DUPLICATE_TICKET_TYPE", "Mỗi hạng vé chỉ được xuất hiện một lần.");
            }
        }
        return result;
    }
}
