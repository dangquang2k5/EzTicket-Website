package huce.fit.ezticket_backend;

import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.support.PaymentTestSupport;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class AdminOrdersIntegrationTest extends PaymentTestSupport {
    private String admin;

    @BeforeEach void administrator() {
        var staff = users.save(User.builder().fullName("Report Admin").email("reports@example.test")
                .passwordHash(buyer.getPasswordHash()).role(UserRole.ADMIN).status(UserStatus.ACTIVE).build());
        admin = jwt.generateAccessToken(staff.getEmail(), "ADMIN");
    }

    @Test void adminOrderListCannotBeReadByAnonymousRegularOrForgedAdminUsers() {
        hold(ticketType("VIP", 4), 1);
        assertThat(get("/api/v1/admin/orders", null).getStatusCode().value()).isEqualTo(401);
        assertThat(get("/api/v1/admin/orders", token).getStatusCode().value()).isEqualTo(403);
        assertThat(get("/api/v1/admin/orders", jwt.generateAccessToken(buyer.getEmail(), "ADMIN"))
                .getStatusCode().value()).isEqualTo(403);
    }

    @Test void paidOrderSummaryCountsQuantitiesAndTicketsOnceAndReturnsShowingAndVietnamTime() {
        var type = ticketType("VIP", 10);
        Long id = hold(type, 2);
        checkout(id);
        assertThat(responseCode(notify(success(id)))).isEqualTo("00");
        var response = get("/api/v1/admin/orders", admin);
        assertThat(response.getStatusCode().value()).isEqualTo(200);
        assertThat(response.getHeaders().getCacheControl()).contains("no-store");
        var page = response.getBody().path("data");
        assertThat(page.path("totalElements").asLong()).isEqualTo(1);
        var row = page.path("content").get(0);
        assertThat(row.path("id").asLong()).isEqualTo(id);
        assertThat(row.path("quantity").asLong()).isEqualTo(2);
        assertThat(row.path("issuedTickets").asLong()).isEqualTo(2);
        assertThat(row.path("totalAmount").decimalValue()).isEqualByComparingTo("200000");
        assertThat(row.path("eventId").asLong()).isEqualTo(event.getId());
        assertThat(row.path("showingId").asLong()).isEqualTo(type.getShowing().getId());
        assertThat(row.path("customerEmail").asText()).isEqualTo(buyer.getEmail());
        assertThat(row.path("paymentStatus").asText()).isEqualTo("SUCCEEDED");
        assertThat(OffsetDateTime.parse(row.path("paidAt").asText()).getOffset()).isEqualTo(ZoneOffset.ofHours(7));
        assertThat(response.getBody().toString()).doesNotContain("passwordHash", "qrSignature", "qrPayload");
    }

    @Test void paginationSearchAndStatusFiltersUseRealOrders() {
        var type = ticketType("VIP", 10);
        Long first = hold(type, 1);
        Long second = hold(type, 1);
        checkout(first);
        assertThat(responseCode(notify(success(first)))).isEqualTo("00");
        var firstPage = get("/api/v1/admin/orders?page=0&size=1", admin).getBody().path("data");
        assertThat(firstPage.path("totalElements").asInt()).isEqualTo(2);
        assertThat(firstPage.path("totalPages").asInt()).isEqualTo(2);
        assertThat(firstPage.path("content").size()).isEqualTo(1);
        var nextPage = get("/api/v1/admin/orders?page=1&size=1", admin).getBody().path("data");
        assertThat(nextPage.path("content").get(0).path("id").asLong())
                .isNotEqualTo(firstPage.path("content").get(0).path("id").asLong());
        var holding = get("/api/v1/admin/orders?status=HOLDING&q=buyer", admin).getBody().path("data");
        assertThat(holding.path("totalElements").asInt()).isEqualTo(1);
        assertThat(holding.path("content").get(0).path("id").asLong()).isEqualTo(second);
        assertThat(get("/api/admin/orders?q=not-a-customer", admin).getBody().path("data")
                .path("totalElements").asInt()).isZero();
    }

    @Test void invalidFiltersAreRejectedAndUnknownPagesAreEmpty() {
        for (String query : new String[]{"page=-1", "size=0", "size=101", "status=UNKNOWN"}) {
            assertThat(get("/api/v1/admin/orders?" + query, admin).getStatusCode().value()).isEqualTo(400);
        }
        assertThat(get("/api/v1/admin/orders?page=99", admin).getBody().path("data").path("content").isEmpty()).isTrue();
    }
}
