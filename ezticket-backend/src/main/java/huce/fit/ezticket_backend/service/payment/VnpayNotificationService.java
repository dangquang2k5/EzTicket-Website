package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.VnpayIpnResponse;
import huce.fit.ezticket_backend.exception.PaymentException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.util.MultiValueMap;

@Service
@Slf4j
@RequiredArgsConstructor
public class VnpayNotificationService {
    private final VnpayGateway gateway;
    private final OrderRepository orders;
    private final OrderItemRepository items;
    private final TicketInventoryLock inventoryLocks;
    private final PaymentTransactionService transactions;
    private final CheckoutDetailsStore checkoutDetailsStore;

    public VnpayIpnResponse notify(MultiValueMap<String, String> parameters) {
        try {
            VerifiedVnpayNotification notification = gateway.verify(parameters);
            Long orderId = orders.findIdByPaymentRequestRef(notification.requestReference()).orElse(null);
            if (orderId == null) {
                return VnpayIpnResponse.notFound();
            }
            var ids = items.findTicketTypeIdsByOrderId(orderId);
            if (ids.isEmpty()) {
                return VnpayIpnResponse.retry();
            }
            CheckoutDetailsRequest details = checkoutDetailsStore.get(orderId).orElse(null);
            VnpayIpnResponse response = inventoryLocks.withLocks(
                    ids, () -> transactions.apply(orderId, ids, notification, details));
            if ("00".equals(response.responseCode()) || "02".equals(response.responseCode())) {
                checkoutDetailsStore.remove(orderId);
            }
            return response;
        } catch (PaymentException e) {
            return "INVALID_PAYMENT_SIGNATURE".equals(e.getErrorCode())
                    ? VnpayIpnResponse.invalidSignature()
                    : VnpayIpnResponse.retry();
        } catch (RuntimeException e) {
            // Outside the transactional proxy: commit/flush exceptions have already caused rollback.
            // Returning 99 asks VNPay to retry. Never log secret, query string or card data.
            log.warn("VNPay IPN not applied; provider may retry: {}", e.getClass().getSimpleName());
            return VnpayIpnResponse.retry();
        }
    }
}
