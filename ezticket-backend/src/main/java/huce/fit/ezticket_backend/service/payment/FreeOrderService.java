package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.PaymentStatusResponse;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/** Acquire the same inventory locks as paid checkout before opening the transaction. */
@Service
@RequiredArgsConstructor
public class FreeOrderService {
    private final OrderItemRepository items;
    private final TicketInventoryLock locks;
    private final PaymentTransactionService transactions;

    public PaymentStatusResponse confirm(Long orderId, String email) {
        return confirm(orderId, email, null);
    }

    public PaymentStatusResponse confirm(Long orderId, String email, CheckoutDetailsRequest details) {
        var ids = items.findTicketTypeIdsByOrderId(orderId);
        if (ids.isEmpty()) {
            throw new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng.");
        }
        return locks.withLocks(ids, () -> transactions.confirmFree(orderId, ids, email, details));
    }
}
