package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.util.List;

/**
 * Doc/huy don hang (API Spec 8.3, 8.5).
 * Huy don HOLDING se hoan ton kho sau khi transaction commit.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OrderService {

    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final ReservationService reservationService;

    @Transactional(readOnly = true)
    public OrderResponse getDetail(Long orderId, String email, boolean isAdmin) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(BookingException::orderNotFound);
        assertOwner(order, email, isAdmin);
        return toResponse(order);
    }

    @Transactional(readOnly = true)
    public Page<OrderResponse> listMine(String email, Pageable pageable) {
        return orderRepository.findByUserEmail(email, pageable).map(this::toResponse);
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

        order.setStatus(OrderStatus.CANCELLED);
        orderRepository.save(order);
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status == STATUS_COMMITTED) {
                    reservationService.release(orderId);
                }
            }
        });
        log.info("Huy don {} boi {} lyDo={}", orderId, email, reason);
        return toResponse(order);
    }

    private void assertOwner(Order order, String email, boolean isAdmin) {
        if (!isAdmin && !order.getUser().getEmail().equals(email)) {
            throw BookingException.forbidden();
        }
    }

    public OrderResponse toResponse(Order order) {
        List<OrderItem> items = orderItemRepository.findByOrderId(order.getId());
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
