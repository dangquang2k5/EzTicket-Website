package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.repository.OrganizerRepository;
import huce.fit.ezticket_backend.support.PaymentTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import java.time.*;
import java.math.BigDecimal;
import java.util.*;
import java.util.concurrent.*;
import static org.assertj.core.api.Assertions.*;

class ShowingsIntegrationTest extends PaymentTestSupport {
    @Autowired OrganizerRepository organizers;

    private EventShowing showing(LocalDateTime start, ShowingStatus status) {
        return showings.save(EventShowing.builder().event(event).startTime(start.withNano(0)).endTime(start.plusHours(2).withNano(0)).status(status).build());
    }
    private TicketType tier(EventShowing showing, String name, int total) {
        return types.save(TicketType.builder().event(event).showing(showing).name(name)
                .price(new BigDecimal("150000")).totalQuantity(total).maxPerOrder(4)
                .color("#e12c22").zone("Khu A").description("<b>Ghế ngồi</b>").build());
    }
    private com.fasterxml.jackson.databind.JsonNode stock() {
        return get("/api/events/" + event.getId() + "/inventory", null).getBody().path("data");
    }

    @Test void detailContainsOrganizerAndIndependentShowingsAfterFirstPerformanceStarted() {
        var organizer = organizers.save(Organizer.builder().name("Nhà hát Việt").contactEmail("contact@example.test")
                .contactPhone("0123456789").description("<b>Giới thiệu</b><script>alert(1)</script>").build());
        event.setOrganizer(organizer);
        event.setAddress("10 Tràng Tiền, Hà Nội");
        event.setDescription("<p>Chương trình <strong>đặc biệt</strong></p><img src=\"https://example.test/banner.jpg\" onerror=\"alert(1)\"><script>alert(1)</script>");
        events.save(event);
        var past = showing(LocalDateTime.now().minusDays(1), ShowingStatus.OPEN);
        var future = showing(LocalDateTime.now().plusDays(2), ShowingStatus.OPEN);
        tier(past, "VIP", 3);
        var next = tier(future, "VIP", 7);
        var detail = get("/api/events/by-slug/" + event.getSlug(), null).getBody().path("data");
        assertThat(detail.path("organizer").path("name").asText()).isEqualTo("Nhà hát Việt");
        assertThat(detail.path("organizer").path("contactEmail").asText()).isEqualTo("contact@example.test");
        assertThat(detail.path("address").asText()).contains("Tràng Tiền");
        assertThat(detail.path("description").asText()).contains("<strong>").doesNotContain("onerror", "<script");
        assertThat(detail.path("organizer").path("description").asText()).doesNotContain("<script");
        assertThat(detail.path("showings").size()).isEqualTo(2);
        assertThat(detail.path("showings").get(0).path("salesOpen").asBoolean()).isFalse();
        assertThat(detail.path("showings").get(1).path("ticketTypes").get(0).path("availableQuantity").asInt()).isEqualTo(7);
        Long order = hold(next, 2);
        checkout(order);
        assertThat(responseCode(notify(success(order)))).isEqualTo("00");
        var issued = tickets.findByOrderId(order).getFirst();
        var ticket = get("/api/v1/tickets/" + issued.getTicketCode(), token).getBody().path("data");
        assertThat(ticket.path("showingId").asLong()).isEqualTo(future.getId());
        assertThat(java.time.OffsetDateTime.parse(ticket.path("eventTime").asText()).toLocalDateTime()).isEqualTo(future.getStartTime());
        assertThat(get("/api/v1/tickets/my?upcoming=true", token).getBody().path("data").path("totalElements").asLong()).isEqualTo(2);
        assertThat(types.findById(next.getId()).orElseThrow().getSoldQuantity()).isEqualTo(2);
    }

    @Test void mixedShowingsAreRejectedWithoutCreatingHolds() {
        var a = tier(showing(LocalDateTime.now().plusDays(1), ShowingStatus.OPEN), "VIP", 5);
        var b = tier(showing(LocalDateTime.now().plusDays(2), ShowingStatus.OPEN), "VIP", 5);
        var result = post("/api/v1/bookings/hold", Map.of("items", List.of(
                Map.of("ticketTypeId", a.getId(), "quantity", 1), Map.of("ticketTypeId", b.getId(), "quantity", 1))), token);
        assertThat(result.getStatusCode().value()).isEqualTo(400);
        assertThat(result.getBody().path("errorCode").asText()).isEqualTo("MIXED_SHOWINGS");
        assertThat(orders.count()).isZero();
        assertThat(redisson.getKeys().getKeysStreamByPattern("holding:order:*").toList()).isEmpty();
    }

    @Test void simultaneousLastSeatInDifferentShowingsDoesNotCompeteForStock() throws Exception {
        var a = tier(showing(LocalDateTime.now().plusDays(1), ShowingStatus.OPEN), "VIP", 1);
        var b = tier(showing(LocalDateTime.now().plusDays(2), ShowingStatus.OPEN), "VIP", 1);
        try (var pool = Executors.newFixedThreadPool(2)) {
            var start = new CountDownLatch(1);
            var one = pool.submit(() -> { start.await(); return hold(a, 1); });
            var two = pool.submit(() -> { start.await(); return hold(b, 1); });
            start.countDown();
            Long first = one.get(10, TimeUnit.SECONDS), second = two.get(10, TimeUnit.SECONDS);
            assertThat(first).isNotEqualTo(second);
            assertThat(stock().path("showings")).allSatisfy(s ->
                    assertThat(s.path("ticketTypes").get(0).path("heldQuantity").asInt()).isEqualTo(1));
            jdbc.update("update orders set hold_expires_at = now() - interval '1 second' where id = ?", first);
            var inventory = stock().path("showings");
            assertThat(inventory.get(0).path("ticketTypes").get(0).path("availableQuantity").asInt()).isEqualTo(1);
            assertThat(inventory.get(1).path("ticketTypes").get(0).path("availableQuantity").asInt()).isZero();
        }
    }

    @Test void closedCancelledPastAndSoldOutShowingsCannotBeHeld() {
        for (var status : List.of(ShowingStatus.CLOSED, ShowingStatus.CANCELLED, ShowingStatus.SOLD_OUT)) {
            var t = tier(showing(LocalDateTime.now().plusDays(2), status), "VIP", 5);
            var result = post("/api/v1/bookings/hold", Map.of("items", List.of(Map.of("ticketTypeId", t.getId(), "quantity", 1))), token);
            assertThat(result.getStatusCode().is4xxClientError()).isTrue();
        }
        var past = tier(showing(LocalDateTime.now().minusMinutes(1), ShowingStatus.OPEN), "VIP", 5);
        assertThat(post("/api/v1/bookings/hold", Map.of("items", List.of(Map.of("ticketTypeId", past.getId(), "quantity", 1))), token)
                .getBody().path("errorCode").asText()).isEqualTo("SHOWING_NOT_OPEN");
        assertThat(orders.count()).isZero();
    }

    @Test void cancelledShowingAfterCheckoutRequiresReconciliationAndDoesNotIssueTickets() {
        var showing = showing(LocalDateTime.now().plusDays(1), ShowingStatus.OPEN);
        var t = tier(showing, "VIP", 5);
        var order = hold(t, 1);
        checkout(order);
        showing.setStatus(ShowingStatus.CANCELLED);
        showings.save(showing);
        assertThat(responseCode(notify(success(order)))).isEqualTo("00");
        assertThat(orders.findById(order).orElseThrow().getPaymentStatus()).isEqualTo(PaymentStatus.REVIEW_REQUIRED);
        assertThat(tickets.count()).isZero();
        assertThat(types.findById(t.getId()).orElseThrow().getSoldQuantity()).isZero();
    }

    @Test void databasePreventsCrossEventShowingAndDuplicateTierNames() {
        var showing = showing(LocalDateTime.now().plusDays(1), ShowingStatus.OPEN);
        tier(showing, "VIP", 5);
        assertThatThrownBy(() -> tier(showing, "VIP", 5)).isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        var other = events.save(Event.builder().category(event.getCategory()).title("Other").slug("other")
                .venue("HN").startTime(event.getStartTime()).build());
        assertThatThrownBy(() -> jdbc.update("update ticket_types set event_id = ? where showing_id = ?", other.getId(), showing.getId()))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("update event_showings set end_time = start_time - interval '1 second' where id = ?", showing.getId()))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }
}
