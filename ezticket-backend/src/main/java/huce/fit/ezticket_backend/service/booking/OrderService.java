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
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.List;

/**
 * Doc/huy don hang (API Spec 8.3, 8.5).
 * Tồn kho giữ chỗ lấy từ PostgreSQL. Hủy đơn và thông báo realtime cùng commit;
 * Redis chỉ chứa marker có TTL, được xóa sau khi commit thành công.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final ReservationStore reservations;
    private final ApplicationEventPublisher events;
    private final Clock bookingClock;

    @Transactional(readOnly = true)
    public OrderResponse getDetail(Long orderId, String email, boolean isAdmin) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(OrderService::orderNotFound);
        assertOwner(order, email, isAdmin);
        return toResponse(order);
    }

    @Transactional(readOnly = true)
    public Page<OrderResponse> listMine(String email, Pageable pageable) {
        return orderRepository.findByUserEmail(email, pageable).map(this::toResponse);
    }

    @Transactional(timeout = 15)
    public OrderResponse cancel(Long orderId, String email, boolean isAdmin, String reason) {
        Order order = orderRepository.findByIdForUpdate(orderId)
                .orElseThrow(OrderService::orderNotFound);
        assertOwner(order, email, isAdmin);
        if (order.getStatus() != OrderStatus.HOLDING) {
            throw BookingException.invalid("INVALID_ORDER_STATUS",
                    "Không thể hủy đơn ở trạng thái " + order.getStatus());
        }
        if (order.getHoldExpiresAt() == null
                || !order.getHoldExpiresAt().isAfter(LocalDateTime.now(bookingClock))) {
            throw new BookingException(HttpStatus.CONFLICT, "HOLD_EXPIRED", "Phiên giữ vé đã hết hạn.");
        }

        List<OrderItem> items = orderItemRepository.findByOrderId(orderId);
        order.setStatus(OrderStatus.CANCELLED);
        orderRepository.save(order);
        var affectedEvents = new HashSet<Long>();
        items.forEach(item -> affectedEvents.add(item.getTicketType().getEvent().getId()));
        events.publishEvent(new InventoryChangedEvent(affectedEvents, "RESERVATION_RELEASED"));
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_COMMITTED) {
                    reservations.remove(orderId);
                }
            }
        });
        log.info("Huy don {} boi {} lyDo={}", orderId, email, reason);
        return toResponse(order);
    }

    private void assertOwner(Order order, String email, boolean isAdmin) {
        if (!isAdmin && !order.getUser().getEmail().equals(email)) {
            throw new BookingException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập đơn hàng này.");
        }
    }

    private static BookingException orderNotFound() {
        return new BookingException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng.");
    }

    private OffsetDateTime timestamp(LocalDateTime value) {
        return value == null ? null : value.atZone(bookingClock.getZone()).toOffsetDateTime();
    }

    private OrderResponse toResponse(Order order) {
        List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
        return OrderResponse.builder()
                .id(order.getId())
                .orderCode(order.getOrderCode())
                .eventId(items.isEmpty() ? null : items.get(0).getTicketType().getEvent().getId())
                .showingId(items.isEmpty() ? null : items.get(0).getTicketType().getShowing().getId())
                .status(order.getStatus().name())
                .totalAmount(order.getTotalAmount())
                .holdExpiresAt(timestamp(order.getHoldExpiresAt()))
                .paidAt(timestamp(order.getPaidAt()))
                .createdAt(timestamp(order.getCreatedAt()))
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
