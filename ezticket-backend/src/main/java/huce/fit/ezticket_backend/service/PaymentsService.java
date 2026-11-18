package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.service.payment.FreeOrderService;
import huce.fit.ezticket_backend.service.payment.MockPaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Application Service điều phối nghiệp vụ Thanh toán & Đối soát trạng thái (theo Class Diagram v2),
 * đảm bảo bắt buộc xác thực Chủ đơn hàng / Admin và chạy trong @Transactional để không bị LazyInitializationException.
 */
@Service
@RequiredArgsConstructor
public class PaymentsService {

    private final MockPaymentService mockPayments;
    private final FreeOrderService freeOrders;
    private final OrderRepository orderRepository;

    public PaymentStatusResponse confirmCheckout(Long orderId, String actorEmail, boolean isAdmin, String method) {
        return confirmCheckout(orderId, actorEmail, isAdmin, method, null);
    }

    public PaymentStatusResponse confirmCheckout(
            Long orderId,
            String actorEmail,
            boolean isAdmin,
            String method,
            CheckoutDetailsRequest details) {
        if (actorEmail == null || actorEmail.isBlank()) {
            throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
        }
        return mockPayments.confirm(orderId, actorEmail, isAdmin, method, details);
    }

    public PaymentStatusResponse confirmFree(Long orderId, String email) {
        return confirmFree(orderId, email, null);
    }

    public PaymentStatusResponse confirmFree(Long orderId, String email, CheckoutDetailsRequest details) {
        if (email == null || email.isBlank()) {
            throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
        }
        return freeOrders.confirm(orderId, email, details);
    }

    @Transactional(readOnly = true)
    public PaymentStatusResponse getStatus(Long orderId, String email, boolean isAdmin) {
        if (email == null || email.isBlank()) {
            throw new PaymentException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "Vui lòng đăng nhập.");
        }
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng."));
        if (!isAdmin && !email.equals(order.getUser().getEmail())) {
            throw new PaymentException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền xem đơn này.");
        }
        String msg = switch (order.getStatus()) {
            case PAID -> "Thanh toán thành công, vé đã được phát hành.";
            case EXPIRED -> "Đơn giữ chỗ đã hết hạn.";
            case CANCELLED -> "Đơn hàng đã bị hủy.";
            default -> "Đang chờ thanh toán.";
        };
        return new PaymentStatusResponse(
                order.getId(),
                order.getOrderCode(),
                order.getStatus(),
                order.getPaymentStatus(),
                order.getTotalAmount(),
                msg
        );
    }
}
