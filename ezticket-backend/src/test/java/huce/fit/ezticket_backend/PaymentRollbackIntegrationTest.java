package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.service.TicketsService;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import huce.fit.ezticket_backend.service.qr.QrPayloadCodec;
import huce.fit.ezticket_backend.support.PaymentTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.mock.mockito.SpyBean;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class PaymentRollbackIntegrationTest extends PaymentTestSupport {
    @SpyBean QrPayloadCodec qr;
    @SpyBean TicketsService issuance;

    @Test
    void failureAfterFirstTicketInsertRollsBackOrderInventoryAndEveryTicketThenRetrySucceeds() {
        var first = ticketType("VIP", 4);
        var second = ticketType("Standard", 4);
        Long id = hold(List.of(Map.of("ticketTypeId", first.getId(), "quantity", 2),
                Map.of("ticketTypeId", second.getId(), "quantity", 1)));
        checkout(id);
        var notification = success(id);
        AtomicInteger signed = new AtomicInteger();
        doAnswer(call -> {
            if (signed.incrementAndGet() == 2) throw new IllegalStateException("Injected failure after first insert");
            return call.callRealMethod();
        }).when(qr).sign(anyString(), anyLong());
        assertThat(responseCode(notify(notification))).isEqualTo("99");
        assertUnchanged(id, first.getId(), second.getId());
        awaitTicketWorkers();
        verify(pdf, never()).generatePdf(anyLong());
        verifyNoInteractions(mail);
        doCallRealMethod().when(qr).sign(anyString(), anyLong());
        assertThat(responseCode(notify(notification))).isEqualTo("00");
        assertThat(tickets.findByOrderId(id)).hasSize(3);
        assertThat(types.findById(first.getId()).orElseThrow().getSoldQuantity()).isEqualTo(2);
        assertThat(types.findById(second.getId()).orElseThrow().getSoldQuantity()).isEqualTo(1);
    }

    @Test
    void checkedExceptionDuringIssuanceAlsoRollsBack() {
        var type = ticketType("VIP", 3);
        Long id = hold(type, 2);
        checkout(id);
        AtomicInteger signed = new AtomicInteger();
        doAnswer(call -> {
            if (signed.incrementAndGet() == 2) throw new IOException("Injected checked exception");
            return call.callRealMethod();
        }).when(qr).sign(anyString(), anyLong());
        assertThat(responseCode(notify(success(id)))).isEqualTo("99");
        assertUnchanged(id, type.getId());
    }

    @Test
    void commitFailureRollsBackAllDatabaseChangesAndDoesNotPublishDocuments() {
        var type = ticketType("VIP", 3);
        Long id = hold(type, 2);
        checkout(id);
        jdbc.execute("ALTER TABLE orders ALTER CONSTRAINT fk_orders_users DEFERRABLE INITIALLY DEFERRED");
        try {
            doAnswer(call -> {
                Object issued = call.callRealMethod();
                jdbc.update("update orders set user_id = -1 where id = ?", id);
                return issued;
            }).when(issuance).generateTickets(id);
            assertThat(responseCode(notify(success(id)))).isEqualTo("99");
            assertUnchanged(id, type.getId());
            awaitTicketWorkers();
            verify(pdf, never()).generatePdf(anyLong());
            verifyNoInteractions(mail);
        } finally { jdbc.execute("ALTER TABLE orders ALTER CONSTRAINT fk_orders_users NOT DEFERRABLE"); }
    }

    @Test
    void insufficientDurableStockIsRecordedForReviewWithoutIssuingAnyPartialTier() {
        var first = ticketType("VIP", 2);
        var second = ticketType("Standard", 2);
        Long id = hold(List.of(Map.of("ticketTypeId", first.getId(), "quantity", 1),
                Map.of("ticketTypeId", second.getId(), "quantity", 1)));
        checkout(id);
        // Simulate external catalog correction after the hold.
        jdbc.update("update ticket_types set sold_quantity = total_quantity where id = ?", second.getId());
        assertThat(responseCode(notify(success(id)))).isEqualTo("00");
        assertThat(orders.findById(id).orElseThrow().getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(types.findById(first.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(types.findById(second.getId()).orElseThrow().getSoldQuantity()).isEqualTo(2);
        assertThat(tickets.count()).isZero();
    }

    @Test
    void redisLockFailureBeforeTransactionDoesNotAcknowledgeOrChangePayment() throws Exception {
        var type = ticketType("VIP", 3);
        Long id = hold(type, 1);
        checkout(id);
        var lock = redisson.getLock(huce.fit.ezticket_backend.service.booking.TicketInventoryLock.key(type.getId()));
        lock.lock(600, java.util.concurrent.TimeUnit.SECONDS);
        try {
            assertThat(responseCode(notify(success(id)))).isEqualTo("99");
            assertUnchanged(id, type.getId());
        } finally { lock.unlock(); }
        assertThat(responseCode(notify(success(id)))).isEqualTo("00");
    }

    private void assertUnchanged(Long id, Long... typeIds) {
        var order = orders.findById(id).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.PENDING);
        assertThat(order.getPaymentRef()).isNull();
        assertThat(order.getPaidAt()).isNull();
        assertThat(order.getPaymentResponseCode()).isNull();
        for (Long typeId : typeIds) assertThat(types.findById(typeId).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.count()).isZero();
        assertThat(redisson.getBucket(ReservationStore.key(id)).isExists()).isTrue();
    }
}
