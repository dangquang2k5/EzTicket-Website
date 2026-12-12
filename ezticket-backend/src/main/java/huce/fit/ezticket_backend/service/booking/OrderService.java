package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.hibernate.Hibernate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Doc/huy don hang (API Spec 8.3, 8.5).
 * Huy don HOLDING se xoa marker Redis (ReservationStore) va phat su kien InventoryChangedEvent sau khi commit.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final ReservationStore reservationStore;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional(readOnly = true)
    public OrderResponse getDetail(Long orderId, String email, boolean isAdmin) {
        Order order = orderRepository.findDetailById(orderId)
                .or(() -> orderRepository.findById(orderId))
                .orElseThrow(BookingException::orderNotFound);
        assertOwner(order, email, isAdmin);
        return toResponse(order);
    }

    @Transactional(readOnly = true)
    public Page<OrderResponse> listMine(String email, Pageable pageable) {
        return listMine(email, null, pageable);
    }

    @Transactional(readOnly = true)
    public Page<OrderResponse> listMine(String email, OrderStatus status, Pageable pageable) {
        Page<Order> page = (status != null)
                ? orderRepository.findByUserEmailAndStatus(email, status, pageable)
                : orderRepository.findByUserEmail(email, pageable);
        if (page.isEmpty()) {
            return page.map(this::toResponse);
        }
        List<Long> orderIds = page.getContent().stream()
                .map(Order::getId)
                .toList();
        Map<Long, Order> detailedById = orderRepository.findWithDetailsByIdIn(orderIds).stream()
                .collect(Collectors.toMap(Order::getId, Function.identity(), (a, b) -> a));
        return page.map(order -> toResponse(detailedById.getOrDefault(order.getId(), order)));
    }

    @Transactional
    public OrderResponse cancel(Long orderId, String email, boolean isAdmin, String reason) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(BookingException::orderNotFound);
        assertOwner(order, email, isAdmin);
        if (order.getStatus() != OrderStatus.HOLDING) {
            throw BookingException.invalidOrderStatus(
                    "Không thể hủy đơn ở trạng thái " + order.getStatus());
        }

        List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
        Set<Long> eventIds = new HashSet<>();
        for (OrderItem item : items) {
            if (item.getTicketType() != null && item.getTicketType().getEvent() != null) {
                eventIds.add(item.getTicketType().getEvent().getId());
            }
        }

        order.setStatus(OrderStatus.CANCELLED);
        orderRepository.save(order);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                reservationStore.remove(orderId);
            }
        });
        if (!eventIds.isEmpty()) {
            eventPublisher.publishEvent(new InventoryChangedEvent(eventIds, "RESERVATION_RELEASED"));
        }
        log.info("Huy don {} boi {} lyDo={}", orderId, email, reason);
        return toResponse(order);
    }

    private void assertOwner(Order order, String email, boolean isAdmin) {
        if (!isAdmin && !order.getUser().getEmail().equals(email)) {
            throw BookingException.forbidden();
        }
    }

    public OrderResponse toResponse(Order order) {
        List<OrderItem> items = (order.getOrderItems() != null && Hibernate.isInitialized(order.getOrderItems()))
                ? order.getOrderItems()
                : orderItemRepository.findByOrderId(order.getId());
        var firstEvent = items.stream()
                .filter(i -> i.getTicketType() != null && i.getTicketType().getEvent() != null)
                .map(i -> i.getTicketType().getEvent())
                .findFirst()
                .orElse(null);
        String paymentStatus = order.getPaymentStatus() != null
                ? order.getPaymentStatus().name()
                : (order.getStatus() == OrderStatus.PAID ? "SUCCEEDED"
                : (order.getStatus() == OrderStatus.HOLDING || order.getStatus() == OrderStatus.PENDING ? "PENDING" : "FAILED"));
        return OrderResponse.builder()
                .id(order.getId())
                .orderCode(order.getOrderCode())
                .status(order.getStatus().name())
                .orderStatus(order.getStatus().name())
                .paymentStatus(paymentStatus)
                .paymentMethod(order.getPaymentMethod())
                .paymentRef(order.getPaymentRef())
                .eventTitle(firstEvent != null ? firstEvent.getTitle() : null)
                .eventSlug(firstEvent != null ? firstEvent.getSlug() : null)
                .venue(firstEvent != null ? firstEvent.getVenue() : null)
                .userName(order.getUser() != null ? order.getUser().getFullName() : null)
                .userEmail(order.getUser() != null ? order.getUser().getEmail() : null)
                .userPhone(order.getUser() != null ? order.getUser().getPhone() : null)
                .totalAmount(order.getTotalAmount())
                .holdExpiresAt(order.getHoldExpiresAt())
                .paidAt(order.getPaidAt())
                .createdAt(order.getCreatedAt())
                .items(items.stream().map(item -> OrderResponse.Item.builder()
                        .ticketTypeId(item.getTicketType().getId())
                        .ticketTypeName(item.getTicketType().getName())
                        .quantity(item.getQuantity())
                        .unitPrice(item.getUnitPrice())
                        .subtotal(item.getSubtotal())
                        .build()).toList())
                .build();
    }
}
