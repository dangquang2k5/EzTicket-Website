package huce.fit.ezticket_backend;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import huce.fit.ezticket_backend.service.importer.TicketboxImportService;
import huce.fit.ezticket_backend.support.DatabaseTestSupport;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.*;
import static org.assertj.core.api.Assertions.*;

class TicketboxImportIntegrationTest extends DatabaseTestSupport {
    @Autowired ObjectMapper mapper;
    @Autowired TicketboxImportService importer;

    private JsonNode sample() throws Exception {
        return mapper.readTree("""
                [{"data":{"result":{"id":9101,"title":"Nhạc kịch","url":"nhac-kich","venue":"Nhà hát",
                  "address":"10 Tràng Tiền, Thành phố Hà Nội","orgName":"Nhà hát Việt",
                  "orgDescription":"<b>Giới thiệu</b><script>alert(1)</script>","categoriesV2":["theatersandart"],
                  "description":"<p>Chào bạn</p><img src='https://example.test/a.jpg' onerror='alert(1)'>",
                  "status":"select_showing","showings":[
                    {"id":0,"startTime":"2099-12-01T12:00:00Z","endTime":"2099-12-01T14:00:00Z","status":"book_now",
                      "ticketTypes":[{"id":9201,"name":"VIP","price":150000,"status":"book_now","color":"#ff0000","zone":"A","maxQtyPerOrder":4}]},
                    {"id":0,"startTime":"2099-12-02T12:00:00Z","endTime":"2099-12-01T14:00:00Z","status":"sold_out",
                      "ticketTypes":[{"id":9202,"name":"VIP","price":200000,"status":"sold_out"}]}
                ]}}}]
                """);
    }

    @Test void idempotentImportKeepsMissingIdShowingsSeparateAndPreservesStock() throws Exception {
        var input = sample();
        var report = importer.importData(input);
        assertThat(report.events()).isEqualTo(1);
        assertThat(report.showings()).isEqualTo(2);
        assertThat(report.ticketTypes()).isEqualTo(2);
        assertThat(report.warnings()).hasSize(3);
        Long first = jdbc.queryForObject("select id from ticket_types where ticketbox_id = 9201", Long.class);
        jdbc.update("update ticket_types set sold_quantity = 3 where id = ?", first);
        Long secondShowing = jdbc.queryForObject("select showing_id from ticket_types where ticketbox_id = 9202", Long.class);
        var again = importer.importData(input);
        assertThat(again.showings()).isEqualTo(2);
        assertThat(jdbc.queryForObject("select count(*) from event_showings", Long.class)).isEqualTo(2);
        assertThat(jdbc.queryForObject("select sold_quantity from ticket_types where id = ?", Integer.class, first)).isEqualTo(3);
        assertThat(jdbc.queryForObject("select sold_quantity from ticket_types where ticketbox_id = 9202", Integer.class)).isEqualTo(100);
        assertThat(jdbc.queryForObject("select end_time from event_showings where id = ?", LocalDateTime.class, secondShowing)).isNull();
        var event = jdbc.queryForMap("select start_time, end_time, city, slug from events where ticketbox_id = 9101");
        assertThat(event.get("start_time").toString()).startsWith("2099-12-01 19:00:00");
        assertThat(event.get("end_time").toString()).startsWith("2099-12-02 19:00:00");
        assertThat(event.get("city")).isEqualTo("Hà Nội");
        var detail = get("/api/events/by-slug/" + event.get("slug"), null).getBody().path("data");
        assertThat(detail.path("showings").size()).isEqualTo(2);
        assertThat(detail.path("description").asText()).contains("<p>").doesNotContain("onerror");
    }

    @Test void repeatImportDoesNotMoveBookedShowingOrResetItsInventory() throws Exception {
        var input = sample();
        importer.importData(input);
        Long typeId = jdbc.queryForObject("select id from ticket_types where ticketbox_id = 9201", Long.class);
        var held = post("/api/v1/bookings/hold", Map.of("items", List.of(Map.of("ticketTypeId", typeId, "quantity", 2))), token);
        assertThat(held.getStatusCode().value()).isEqualTo(201);
        ((ObjectNode) input.get(0).path("data").path("result").path("showings").get(0)).put("startTime", "2099-12-01T13:00:00Z");
        importer.importData(input);
        assertThat(jdbc.queryForObject("select s.start_time from event_showings s join ticket_types t on t.showing_id=s.id where t.id=?",
                LocalDateTime.class, typeId)).isEqualTo(LocalDateTime.of(2099, 12, 1, 19, 0));
        assertThat(orders.count()).isEqualTo(1);
        assertThat(jdbc.queryForObject("select sum(quantity) from order_items", Long.class)).isEqualTo(2);
    }

    @Test void malformedLaterRowRollsBackEntireImport() throws Exception {
        var input = sample();
        ((ObjectNode) input.get(0).path("data").path("result").path("showings").get(1).path("ticketTypes").get(0)).put("price", -1);
        assertThatThrownBy(() -> importer.importData(input)).isInstanceOf(IllegalArgumentException.class);
        assertThat(jdbc.queryForObject("select count(*) from events where ticketbox_id is not null", Long.class)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from organizers", Long.class)).isZero();
        assertThat(types.count()).isZero();
    }

    @Test void completeSuppliedDatasetImportsAll69Events404ShowingsAnd1336TiersTwice() throws Exception {
        var source = Path.of("../importDataTicketBox/ticketbox_merged.json");
        var data = mapper.readTree(source.toFile());
        var report = importer.importData(data);
        assertThat(report.events()).isEqualTo(69);
        assertThat(report.showings()).isEqualTo(404);
        assertThat(report.ticketTypes()).isEqualTo(1336);
        var ids = jdbc.queryForList("select id from ticket_types order by id", Long.class);
        importer.importData(data);
        assertThat(jdbc.queryForObject("select count(*) from events where ticketbox_id is not null", Long.class)).isEqualTo(69);
        assertThat(jdbc.queryForObject("select count(*) from event_showings", Long.class)).isEqualTo(404);
        assertThat(jdbc.queryForList("select id from ticket_types order by id", Long.class)).isEqualTo(ids);
        assertThat(jdbc.queryForObject("select count(*) from ticket_types where total_quantity=100", Long.class)).isEqualTo(1336);
        assertThat(jdbc.queryForObject("select count(*) from ticket_types where sold_quantity=100", Long.class)).isEqualTo(156);
        assertThat(jdbc.queryForObject("select count(*) from ticket_types t join event_showings s on s.id=t.showing_id where t.event_id<>s.event_id", Long.class)).isZero();
    }
}
