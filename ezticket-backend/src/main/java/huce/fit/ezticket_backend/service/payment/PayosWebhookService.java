package huce.fit.ezticket_backend.service.payment;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.PayosWebhookResponse;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
@Slf4j
@RequiredArgsConstructor
public class PayosWebhookService {

    private static final long PAYOS_TEST_ORDER_CODE = 123L;

    private final PayosGateway gateway;
    private final OrderRepository orders;
    private final OrderItemRepository items;
    private final TicketInventoryLock inventoryLocks;
    private final PaymentTransactionService transactions;
    private final CheckoutDetailsStore checkoutDetailsStore;
    private final PayosLinkStore payosLinkStore;

    public PayosWebhookResponse handle(JsonNode payload) {
        PayosGateway.VerifiedPayosWebhook webhook = gateway.verifyWebhook(payload);
        Long orderId = orders.findIdByPaymentRequestRef(PayosCheckoutService.toRequestRef(webhook.orderCode()))
                .orElse(null);
        if (orderId == null) {
            if (webhook.orderCode() == PAYOS_TEST_ORDER_CODE) {
                return new PayosWebhookResponse(true, "Webhook test acknowledged");
            }
            throw new PaymentException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn thanh toán.");
        }
        var ids = items.findTicketTypeIdsByOrderId(orderId);
        if (ids.isEmpty()) {
            throw new PaymentException(HttpStatus.CONFLICT, "ORDER_ITEMS_EMPTY", "Đơn hàng không có vé.");
        }
        CheckoutDetailsRequest details = checkoutDetailsStore.get(orderId).orElse(null);
        boolean applied = inventoryLocks.withLocks(ids, () -> transactions.applyPayos(
                orderId,
                ids,
                webhook.orderCode(),
                webhook.amount(),
                webhook.reference(),
                webhook.paidAt(),
                webhook.success(),
                details));
        if (applied) {
            checkoutDetailsStore.remove(orderId);
            payosLinkStore.remove(orderId);
        }
        log.info("Processed PayOS webhook for orderId={} success={}", orderId, webhook.success());
        return new PayosWebhookResponse(true, "Webhook processed");
    }
}
