package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.PaymentStatus;
import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.service.booking.ReservationStore;
import huce.fit.ezticket_backend.support.PaymentTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

/** Regression coverage for the order API introduced by SCRUM-35. */
class OrderApiIntegrationTest extends PaymentTestSupport {
    @Autowired Clock bookingClock;

    @Test
    void legacyPaymentEndpointCannotMarkAnUnpaidOrderAsPaid() {
        var type = ticketType("VIP", 2);
        Long id = hold(type, 1);

        var response = post("/api/v1/orders/" + id + "/payment",
                Map.of("paymentMethod", "VN_PAY_SANDBOX"), token);

        assertThat(response.getStatusCode().value()).isEqualTo(404);
        var order = orders.findById(id).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(order.getPaymentStatus()).isNull();
        assertThat(order.getPaymentRef()).isNull();
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.findByOrderId(id)).isEmpty();
    }

    @Test
    void oversizedCancellationReasonIsRejectedWithoutReleasingHold() {
        var type = ticketType("VIP", 2);
        Long id = hold(type, 1);

        var response = post(cancelPath(id), Map.of("reason", "x".repeat(256)), token);

        assertThat(response.getStatusCode().value()).isEqualTo(400);
        assertThat(response.getBody().path("errorCode").asText()).isEqualTo("VALIDATION_ERROR");
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(redisson.getBucket(ReservationStore.key(id)).isExists()).isTrue();
        assertThat(inventory().path("heldQuantity").asInt()).isEqualTo(1);
    }

    @Test
    void cancellationAcceptsAnOmittedOptionalBodyAndRemovesTheStringMarker() {
        var type = ticketType("VIP", 2);
        Long id = hold(type, 1);
        assertThat(redisson.getBucket(ReservationStore.key(id)).isExists()).isTrue();

        var response = post(cancelPath(id), null, token);

        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getBody().path("data").path("status").asText()).isEqualTo("CANCELLED");
        assertThat(redisson.getBucket(ReservationStore.key(id)).isExists()).isFalse();
        assertThat(inventory().path("heldQuantity").asInt()).isZero();
        assertThat(inventory().path("availableQuantity").asInt()).isEqualTo(2);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.count()).isZero();
    }

    @Test
    void detailAndPaginationRespectOwnershipAndExposeShowingAndOffsetTimes() {
        var type = ticketType("VIP", 4);
        Long id = hold(type, 1);
        String stranger = tokenFor("stranger@example.test", UserRole.USER);

        var mine = get("/api/v1/orders/my?page=0&size=1&sort=id,desc", token);
        assertThat(mine.getStatusCode().value()).isEqualTo(200);
        assertThat(mine.getBody().path("data").path("totalElements").asInt()).isEqualTo(1);
        assertThat(mine.getBody().path("data").path("content").get(0).path("id").asLong()).isEqualTo(id);
        assertThat(get("/api/v1/orders/my", stranger).getBody().path("data").path("totalElements").asInt()).isZero();

        var response = get("/api/v1/orders/" + id, token);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        var data = response.getBody().path("data");
        assertThat(data.path("eventId").asLong()).isEqualTo(event.getId());
        assertThat(data.path("showingId").asLong()).isEqualTo(type.getShowing().getId());
        assertThat(OffsetDateTime.parse(data.path("holdExpiresAt").asText()).getOffset()).isEqualTo(ZoneOffset.ofHours(7));
        assertThat(OffsetDateTime.parse(data.path("createdAt").asText()).getOffset()).isEqualTo(ZoneOffset.ofHours(7));

        assertThat(get("/api/v1/orders/" + id, stranger).getStatusCode().value()).isEqualTo(403);
        assertThat(post(cancelPath(id), Map.of(), stranger).getStatusCode().value()).isEqualTo(403);
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
    }

    @Test
    void adminCanReadAndCancelAHoldingOrderOwnedByAnotherUser() {
        Long id = hold(ticketType("VIP", 2), 1);
        String admin = tokenFor("admin@example.test", UserRole.ADMIN);

        assertThat(get("/api/v1/orders/" + id, admin).getStatusCode().value()).isEqualTo(200);
        assertThat(post(cancelPath(id), Map.of("reason", "Yêu cầu của khách"), admin).getStatusCode().value()).isEqualTo(200);
        assertThat(orders.findById(id).orElseThrow().getStatus()).isEqualTo(OrderStatus.CANCELLED);
    }

    @Test
    void cancellingAPaidOrderDoesNotChangeStockTicketsOrPayment() {
        var type = ticketType("VIP", 2);
        Long id = hold(type, 1);
        checkout(id);
        assertThat(responseCode(notify(success(id)))).isEqualTo("00");

        var response = post(cancelPath(id), Map.of(), token);

        assertThat(response.getStatusCode().value()).isEqualTo(400);
        assertThat(response.getBody().path("errorCode").asText()).isEqualTo("INVALID_ORDER_STATUS");
        var order = orders.findById(id).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.PAID);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(1);
        assertThat(tickets.findByOrderId(id)).hasSize(1);
    }

    @Test
    void overdueHoldCannotBeReportedAsSuccessfullyCancelled() {
        Long id = hold(ticketType("VIP", 2), 1);
        jdbc.update("update orders set hold_expires_at = ? where id = ?",
                LocalDateTime.now(bookingClock).minusMinutes(1), id);

        var response = post(cancelPath(id), Map.of(), token);

        assertThat(response.getStatusCode().value()).isEqualTo(409);
        assertThat(response.getBody().path("errorCode").asText()).isEqualTo("HOLD_EXPIRED");
        assertThat(inventory().path("heldQuantity").asInt()).isZero();
        assertThat(inventory().path("availableQuantity").asInt()).isEqualTo(2);
    }

    @Test
    void cancellingOneShowingPreservesReservationsForAnotherShowing() {
        var first = ticketType("VIP", 3);
        var showing = showings.save(EventShowing.builder().event(event)
                .startTime(event.getStartTime().plusDays(2)).endTime(event.getEndTime().plusDays(2)).build());
        var second = types.save(TicketType.builder().event(event).showing(showing).name("VIP")
                .price(first.getPrice()).totalQuantity(5).build());
        Long firstOrder = hold(first, 1);
        Long secondOrder = hold(second, 2);

        assertThat(post(cancelPath(firstOrder), Map.of(), token).getStatusCode().value()).isEqualTo(200);

        var data = get("/api/events/" + event.getId() + "/inventory", null).getBody().path("data");
        assertThat(data.path("showings").get(0).path("ticketTypes").get(0).path("heldQuantity").asInt()).isZero();
        assertThat(data.path("showings").get(1).path("ticketTypes").get(0).path("heldQuantity").asInt()).isEqualTo(2);
        assertThat(orders.findById(secondOrder).orElseThrow().getStatus()).isEqualTo(OrderStatus.HOLDING);
        assertThat(redisson.getBucket(ReservationStore.key(firstOrder)).isExists()).isFalse();
        assertThat(redisson.getBucket(ReservationStore.key(secondOrder)).isExists()).isTrue();
    }

    @Test
    void unknownOrdersReturnNotFound() {
        assertThat(get("/api/v1/orders/999999", token).getStatusCode().value()).isEqualTo(404);
        assertThat(post(cancelPath(999999L), Map.of(), token).getStatusCode().value()).isEqualTo(404);
    }

    @Test
    void successfulBankPaymentArrivingAfterCancellationRequiresReviewWithoutIssuingTickets() {
        var type = ticketType("VIP", 2);
        Long id = hold(type, 1);
        checkout(id);
        var callback = success(id);
        assertThat(post(cancelPath(id), Map.of(), token).getStatusCode().value()).isEqualTo(200);

        assertThat(responseCode(notify(callback))).isEqualTo("00");
        assertThat(responseCode(notify(callback))).isEqualTo("02");

        var order = orders.findById(id).orElseThrow();
        assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);
        assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(order.getPaymentRef()).isEqualTo("VNPAY:" + callback.get("vnp_TransactionNo"));
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
        assertThat(tickets.findByOrderId(id)).isEmpty();
    }

    @Test
    void cancellationAndAuthenticatedBankCallbackCannotProduceAPaidOrderWithoutTickets() throws Exception {
        var type = ticketType("VIP", 2);
        Long id = hold(type, 1);
        checkout(id);
        var callback = success(id);
        CountDownLatch start = new CountDownLatch(1);
        int cancelStatus;
        try (var pool = Executors.newFixedThreadPool(2)) {
            var cancellation = pool.submit(() -> {
                start.await();
                return post(cancelPath(id), Map.of(), token).getStatusCode().value();
            });
            var payment = pool.submit(() -> {
                start.await();
                return responseCode(notify(callback));
            });
            start.countDown();
            cancelStatus = cancellation.get(20, TimeUnit.SECONDS);
            assertThat(payment.get(20, TimeUnit.SECONDS)).isEqualTo("00");
        }

        var order = orders.findById(id).orElseThrow();
        if (order.getStatus() == OrderStatus.PAID) {
            assertThat(cancelStatus).isEqualTo(400);
            assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.SUCCEEDED);
            assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(1);
            assertThat(tickets.findByOrderId(id)).hasSize(1);
        } else {
            assertThat(cancelStatus).isEqualTo(200);
            assertThat(order.getStatus()).isEqualTo(OrderStatus.CANCELLED);
            assertThat(order.getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
            assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isZero();
            assertThat(tickets.findByOrderId(id)).isEmpty();
        }
        assertThat(responseCode(notify(callback))).isEqualTo("02");
    }

    private String cancelPath(Long id) { return "/api/v1/orders/" + id + "/cancel"; }

    private com.fasterxml.jackson.databind.JsonNode inventory() {
        return get("/api/events/" + event.getId() + "/inventory", null)
                .getBody().path("data").path("ticketTypes").get(0);
    }

    private String tokenFor(String email, UserRole role) {
        users.save(User.builder().fullName("Order test user").email(email)
                .passwordHash(buyer.getPasswordHash()).role(role).status(UserStatus.ACTIVE).build());
        return jwt.generateAccessToken(email, role.name());
    }
}
