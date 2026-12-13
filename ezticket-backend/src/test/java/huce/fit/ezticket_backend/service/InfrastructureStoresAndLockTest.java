package huce.fit.ezticket_backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.dto.inventory.InventorySnapshot;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import huce.fit.ezticket_backend.service.inventory.InventoryBroadcaster;
import huce.fit.ezticket_backend.service.inventory.InventoryQueryService;
import huce.fit.ezticket_backend.service.payment.CheckoutDetailsStore;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.mockito.Mockito;
import org.redisson.api.RBucket;
import org.redisson.api.RLock;
import org.redisson.api.RedissonClient;
import org.redisson.client.RedisException;
import org.redisson.client.codec.StringCodec;
import org.springframework.http.HttpStatus;
import org.springframework.messaging.simp.SimpMessagingTemplate;

class InfrastructureStoresAndLockTest {

    @Test
    void saveCheckoutDetails_nullOrderId_skipsRedis() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        store.save(null, new CheckoutDetailsRequest("A", "a@b.c", "090", "HN", List.of("A")));
        verify(redisson, never()).getBucket(any(), any(StringCodec.class));
    }

    @Test
    void saveCheckoutDetails_nullDetails_skipsRedis() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        store.save(42L, null);
        verify(redisson, never()).getBucket(any(), any(StringCodec.class));
    }

    @Test
    void getCheckoutDetails_nullOrderId_returnsEmpty() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        assertThat(store.get(null)).isEmpty();
        verify(redisson, never()).getBucket(any(), any(StringCodec.class));
    }

    @Test
    void removeCheckoutDetails_nullOrderId_skipsRedis() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        store.remove(null);
        verify(redisson, never()).getBucket(any(), any(StringCodec.class));
    }

    @Test
    void saveCheckoutDetails_validDetails_storesWith24HourTtl() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        CheckoutDetailsRequest details = new CheckoutDetailsRequest("An", "an@ezticket.vn", "090", "HN", List.of("An"));
        store.save(42L, details);
        verify(bucket).set(any(), eq(Duration.ofHours(24)));
    }

    @Test
    void getCheckoutDetails_validJson_returnsDetails() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        CheckoutDetailsRequest details = new CheckoutDetailsRequest("An", "an@ezticket.vn", "090", "HN", List.of("An"));
        String json = new ObjectMapper().writeValueAsString(details);
        when(bucket.get()).thenReturn(json);
        assertThat(store.get(42L)).contains(details);
    }

    @Test
    void getCheckoutDetails_blankJson_returnsEmpty() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        when(bucket.get()).thenReturn(" ");
        assertThat(store.get(42L)).isEmpty();
    }

    @Test
    void getCheckoutDetails_malformedJson_returnsEmpty() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        when(bucket.get()).thenReturn("{bad-json");
        assertThat(store.get(42L)).isEmpty();
    }

    @Test
    void saveCheckoutDetails_redisFailure_doesNotPropagate() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        CheckoutDetailsRequest details = new CheckoutDetailsRequest("An", "an@ezticket.vn", "090", "HN", List.of("An"));
        doThrow(new RedisException("down")).when(bucket).set(any(), any());
        store.save(42L, details);
    }

    @Test
    void getCheckoutDetails_redisFailure_returnsEmpty() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        when(bucket.get()).thenThrow(new RedisException("down"));
        assertThat(store.get(42L)).isEmpty();
    }

    @Test
    void removeCheckoutDetails_existingKey_deletesBucket() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        store.remove(42L);
        verify(bucket).delete();
    }

    @Test
    void removeCheckoutDetails_redisFailure_doesNotPropagate() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RBucket<Object> bucket = mock(RBucket.class);
        when(redisson.getBucket("vnpay:checkout-details:42", StringCodec.INSTANCE)).thenReturn(bucket);
        CheckoutDetailsStore store = new CheckoutDetailsStore(redisson, new ObjectMapper());
        doThrow(new RedisException("down")).when(bucket).delete();
        store.remove(42L);
    }

    @Test
    void isIdle_noPendingChanges_returnsTrue() throws Exception {
        InventoryQueryService queries = mock(InventoryQueryService.class);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        InventoryBroadcaster broadcaster = new InventoryBroadcaster(queries, messaging);
        assertThat(broadcaster.isIdle()).isTrue();
    }

    @Test
    void snapshot_existingEvent_returnsCurrentSnapshot() throws Exception {
        InventoryQueryService queries = mock(InventoryQueryService.class);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        InventoryBroadcaster broadcaster = new InventoryBroadcaster(queries, messaging);
        InventorySnapshot snap1 = new InventorySnapshot(
                1L, EventStatus.OPEN, true, "s", 1L, OffsetDateTime.now(), "HOLD", List.of(), List.of());
        when(queries.snapshot(eq(1L), any(), anyLong(), eq("SNAPSHOT"))).thenReturn(snap1);
        assertThat(broadcaster.snapshot(1L)).isSameAs(snap1);
    }

    @Test
    void flushPending_inventoryChanged_publishesSnapshot() throws Exception {
        InventoryQueryService queries = mock(InventoryQueryService.class);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        InventoryBroadcaster broadcaster = new InventoryBroadcaster(queries, messaging);
        InventorySnapshot snap1 = new InventorySnapshot(
                1L, EventStatus.OPEN, true, "s", 1L, OffsetDateTime.now(), "HOLD", List.of(), List.of());
        when(queries.snapshot(eq(1L), any(), anyLong(), eq("HOLD"))).thenReturn(snap1);
        broadcaster.afterCommit(new InventoryChangedEvent(1L, "HOLD"));
        broadcaster.flushPending();
        verify(messaging).convertAndSend("/topic/events/1", snap1);
    }

    @Test
    void flushPending_deletedEvent_publishesClosedSnapshot() throws Exception {
        InventoryQueryService queries = mock(InventoryQueryService.class);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        InventoryBroadcaster broadcaster = new InventoryBroadcaster(queries, messaging);
        InventorySnapshot closedSnap = new InventorySnapshot(
                2L, EventStatus.CLOSED, false, "s", 2L, OffsetDateTime.now(), "EVENT_DELETED", List.of(), List.of());
        when(queries.snapshot(eq(2L), any(), anyLong(), eq("EVENT_DELETED")))
                .thenThrow(new BookingException(HttpStatus.NOT_FOUND, "EVENT_DELETED", "deleted"));
        when(queries.closedSnapshot(eq(2L), any(), anyLong(), eq("EVENT_DELETED"))).thenReturn(closedSnap);
        broadcaster.afterCommit(new InventoryChangedEvent(2L, "EVENT_DELETED"));
        broadcaster.flushPending();
        verify(messaging).convertAndSend("/topic/events/2", closedSnap);
    }

    @Test
    void flushPending_missingEvent_discardsNotification() throws Exception {
        InventoryQueryService queries = mock(InventoryQueryService.class);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        InventoryBroadcaster broadcaster = new InventoryBroadcaster(queries, messaging);
        when(queries.snapshot(eq(3L), any(), anyLong(), eq("PAY")))
                .thenThrow(new BookingException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "gone"));
        broadcaster.afterCommit(new InventoryChangedEvent(3L, "PAY"));
        broadcaster.flushPending();
        assertThat(broadcaster.isIdle()).isTrue();
        org.mockito.Mockito.verifyNoInteractions(messaging);
    }

    @Test
    void flushPending_transientFailure_keepsNotificationForRetry() throws Exception {
        InventoryQueryService queries = mock(InventoryQueryService.class);
        SimpMessagingTemplate messaging = mock(SimpMessagingTemplate.class);
        InventoryBroadcaster broadcaster = new InventoryBroadcaster(queries, messaging);
        when(queries.snapshot(eq(4L), any(), anyLong(), eq("RETRY")))
                .thenThrow(new RuntimeException("transient"));
        broadcaster.afterCommit(new InventoryChangedEvent(4L, "RETRY"));
        broadcaster.flushPending();
        assertThat(broadcaster.isIdle()).isFalse();
    }

    @Test
    void withLocks_unsortedDuplicateIds_locksInOrderAndUnlocksInReverse() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RLock lock1 = mock(RLock.class);
        RLock lock2 = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:1")).thenReturn(lock1);
        when(redisson.getLock("lock:ticket_type:2")).thenReturn(lock2);
        when(lock1.tryLock(0L, 600L, TimeUnit.SECONDS)).thenReturn(true);
        when(lock2.tryLock(0L, 600L, TimeUnit.SECONDS)).thenReturn(true);
        when(lock1.isHeldByCurrentThread()).thenReturn(true);
        when(lock2.isHeldByCurrentThread()).thenReturn(true);
        TicketInventoryLock lock = new TicketInventoryLock(redisson);
        String outcome = lock.withLocks(List.of(2L, 1L, 2L), () -> "ok");
        assertThat(outcome).isEqualTo("ok");

        InOrder order = Mockito.inOrder(lock1, lock2);
        order.verify(lock1).tryLock(0L, 600L, TimeUnit.SECONDS);
        order.verify(lock2).tryLock(0L, 600L, TimeUnit.SECONDS);
        order.verify(lock2).unlock();
        order.verify(lock1).unlock();
    }

    @Test
    void withLocks_expiredLockDuringRelease_preservesResult() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        RLock lock1 = mock(RLock.class);
        RLock lock2 = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:1")).thenReturn(lock1);
        when(redisson.getLock("lock:ticket_type:2")).thenReturn(lock2);
        when(lock1.tryLock(0L, 600L, TimeUnit.SECONDS)).thenReturn(true);
        when(lock2.tryLock(0L, 600L, TimeUnit.SECONDS)).thenReturn(true);
        when(lock1.isHeldByCurrentThread()).thenReturn(true);
        when(lock2.isHeldByCurrentThread()).thenReturn(true);
        doThrow(new IllegalMonitorStateException("expired")).when(lock1).unlock();

        TicketInventoryLock lock = new TicketInventoryLock(redisson);
        String outcome = lock.withLocks(List.of(2L, 1L, 2L), () -> "ok");
        assertThat(outcome).isEqualTo("ok");
    }

    @Test
    void withLocks_busyLock_throwsTicketBusy() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        TicketInventoryLock lock = new TicketInventoryLock(redisson);
        RLock busyLock = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:9")).thenReturn(busyLock);
        when(busyLock.tryLock(0L, 600L, TimeUnit.SECONDS)).thenReturn(false);
        assertThatThrownBy(() -> lock.withLocks(List.of(9L), () -> "never"))
                .isInstanceOf(BookingException.class)
                .hasFieldOrPropertyWithValue("errorCode", "TICKET_BUSY");
    }

    @Test
    void withLocks_redisFailure_throwsBookingUnavailable() throws Exception {
        RedissonClient redisson = mock(RedissonClient.class);
        TicketInventoryLock lock = new TicketInventoryLock(redisson);
        RLock errorLock = mock(RLock.class);
        when(redisson.getLock("lock:ticket_type:10")).thenReturn(errorLock);
        when(errorLock.tryLock(0L, 600L, TimeUnit.SECONDS)).thenThrow(new RedisException("down"));
        assertThatThrownBy(() -> lock.withLocks(List.of(10L), () -> "never"))
                .isInstanceOf(BookingException.class)
                .hasFieldOrPropertyWithValue("errorCode", "BOOKING_UNAVAILABLE");
    }

    @Test
    void soldOut_defaultException_returnsSoldOutCode() throws Exception {
        assertThat(BookingException.soldOut().getErrorCode()).isEqualTo("TICKET_SOLD_OUT");
    }

    @Test
    void invalid_customCode_preservesCode() throws Exception {
        assertThat(BookingException.invalid("X", "bad").getErrorCode()).isEqualTo("X");
    }

    @Test
    void invalidQuantity_defaultException_returnsInvalidQuantityCode() throws Exception {
        assertThat(BookingException.invalidQuantity("q").getErrorCode()).isEqualTo("INVALID_QUANTITY");
    }

    @Test
    void eventNotOpen_defaultException_returnsEventNotOpenCode() throws Exception {
        assertThat(BookingException.eventNotOpen().getErrorCode()).isEqualTo("EVENT_NOT_OPEN");
    }

    @Test
    void ticketTypeNotFound_defaultException_returnsNotFoundCode() throws Exception {
        assertThat(BookingException.ticketTypeNotFound().getErrorCode()).isEqualTo("TICKET_TYPE_NOT_FOUND");
    }

    @Test
    void holdExpired_defaultException_returnsHoldExpiredCode() throws Exception {
        assertThat(BookingException.holdExpired().getErrorCode()).isEqualTo("HOLD_EXPIRED");
    }

    @Test
    void unsupportedPaymentMethod_defaultException_returnsUnsupportedMethodCode() throws Exception {
        assertThat(BookingException.unsupportedPaymentMethod().getErrorCode()).isEqualTo("UNSUPPORTED_PAYMENT_METHOD");
    }
}
