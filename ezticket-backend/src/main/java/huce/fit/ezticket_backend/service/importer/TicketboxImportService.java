package huce.fit.ezticket_backend.service.importer;

import com.fasterxml.jackson.databind.JsonNode;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.service.content.PublicHtml;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.text.Normalizer;
import java.time.*;
import java.util.*;

/** Explicit, all-or-nothing local dataset import. Never deletes existing orders or stock. */
@Service
@RequiredArgsConstructor
public class TicketboxImportService {
    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    private final JdbcTemplate jdbc;
    private final ApplicationEventPublisher events;

    public record Report(int events, int organizers, int showings, int ticketTypes, List<String> warnings) { }

    @Transactional(rollbackFor = Exception.class, timeout = 120)
    public Report importData(JsonNode data) {
        if (!data.isArray() || data.isEmpty()) throw new IllegalArgumentException("Dataset must be a non-empty JSON array");
        if (!Boolean.TRUE.equals(jdbc.queryForObject("select pg_try_advisory_xact_lock(5252026)", Boolean.class))) {
            throw new IllegalStateException("Another Ticketbox import is running");
        }
        List<String> warnings = new ArrayList<>();
        Set<Long> imported = new HashSet<>(), organizers = new HashSet<>(), sourceEvents = new HashSet<>();
        int showingCount = 0, typeCount = 0;
        for (JsonNode wrapper : data) {
            JsonNode event = wrapper.path("data").path("result");
            long sourceId = positiveId(event, "id");
            if (!sourceEvents.add(sourceId)) throw new IllegalArgumentException("Duplicate event source ID: " + sourceId);
            JsonNode showings = event.path("showings");
            if (!showings.isArray() || showings.isEmpty()) throw new IllegalArgumentException("Event has no showings: " + sourceId);
            LocalDateTime first = null, last = null;
            for (JsonNode showing : showings) {
                LocalDateTime start = date(showing, "startTime", true), end = date(showing, "endTime", false);
                if (end == null || end.isBefore(start)) end = start;
                if (first == null || start.isBefore(first)) first = start;
                if (last == null || end.isAfter(last)) last = end;
            }
            long organizer = organizer(event, sourceId);
            organizers.add(organizer);
            String sourceCategory = event.path("categoriesV2").path(0).asText("others");
            String[] cat = switch (sourceCategory) {
                case "music" -> new String[]{"am-nhac", "Am nhac"};
                case "sport" -> new String[]{"the-thao", "The thao"};
                case "seminarsworkshops" -> new String[]{"hoi-thao-workshop", "Hoi thao & Workshop"};
                case "theatersandart" -> new String[]{sourceCategory, "Sân khấu & Nghệ thuật"};
                case "attractionsexperiences" -> new String[]{sourceCategory, "Tham quan & Trải nghiệm"};
                default -> new String[]{"others", "Sự kiện khác"};
            };
            jdbc.update("insert into categories(slug, name) values (?, ?) on conflict (slug) do nothing", cat[0], cat[1]);
            Long categoryId = jdbc.queryForObject("select id from categories where slug = ?", Long.class, cat[0]);
            String address = field(event, "address", 500);
            String status = switch (event.path("status").asText()) {
                case "event_over" -> "ENDED";
                case "not_open_for_sale_yet", "sale_closed", "cancelled" -> "CLOSED";
                default -> "OPEN";
            };
            Long id = jdbc.queryForObject("""
                    insert into events(ticketbox_id, category_id, organizer_id, title, slug, description,
                        banner_url, venue, address, city, start_time, end_time, status)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    on conflict (ticketbox_id) do update set category_id = excluded.category_id,
                        organizer_id = excluded.organizer_id, title = excluded.title, description = excluded.description,
                        banner_url = excluded.banner_url, venue = excluded.venue, address = excluded.address,
                        city = excluded.city, updated_at = now()
                    returning id
                    """, Long.class, sourceId, categoryId, organizer, required(event, "title", 255),
                    slug(event.path("url").asText(event.path("title").asText()), sourceId),
                    PublicHtml.clean(event.path("description").asText("")), field(event, "bannerURL", 500),
                    required(event, "venue", 255), address, city(address), first, last, status);
            imported.add(id);
            Set<String> showingKeys = new HashSet<>();
            for (JsonNode showing : showings) {
                LocalDateTime start = date(showing, "startTime", true), end = date(showing, "endTime", false);
                if (end != null && end.isBefore(start)) {
                    warnings.add("Event " + sourceId + ", showing " + showing.path("id").asText() + ": invalid endTime -> NULL");
                    end = null;
                }
                long rawId = showing.path("id").asLong(0);
                // Some source showings have id=0, including several within the same event.
                // Ticket IDs provide a stable fallback even when the input array is reordered.
                List<Long> ticketIds = new ArrayList<>();
                for (JsonNode type : showing.path("ticketTypes")) ticketIds.add(positiveId(type, "id"));
                Collections.sort(ticketIds);
                String key = rawId > 0 ? "id:" + rawId : "missing:" + hash(ticketIds.isEmpty() ? start.toString() : ticketIds.toString());
                if (rawId <= 0) warnings.add("Event " + sourceId + ": showing without source ID, fallback key " + key);
                if (!showingKeys.add(key)) throw new IllegalArgumentException("Duplicate showing identity in event " + sourceId);
                String showingStatus = switch (showing.path("status").asText()) {
                    case "sold_out" -> "SOLD_OUT";
                    case "book_now" -> showing.path("isSalable").asBoolean(true) ? "OPEN" : "CLOSED";
                    case "cancelled" -> "CANCELLED";
                    default -> "CLOSED";
                };
                Long showingId = jdbc.queryForObject("""
                        insert into event_showings(event_id, ticketbox_id, import_key, start_time, end_time, status)
                        values (?, ?, ?, ?, ?, ?)
                        on conflict (event_id, import_key) do update set import_key = excluded.import_key
                        returning id
                        """, Long.class, id, rawId > 0 ? rawId : null, key, start, end, showingStatus);
                // Do not move a performance already referenced by holds/orders/tickets.
                jdbc.update("""
                        update event_showings s set start_time = ?, end_time = ?, status = ? where s.id = ?
                        and not exists (select 1 from ticket_types t join order_items i on i.ticket_type_id = t.id where t.showing_id = s.id)
                        """, start, end, showingStatus, showingId);
                showingCount++;
                Set<Long> sourceTypes = new HashSet<>();
                Set<String> names = new HashSet<>();
                for (JsonNode type : showing.path("ticketTypes")) {
                    long typeId = positiveId(type, "id");
                    String name = required(type, "name", 100);
                    if (!sourceTypes.add(typeId) || !names.add(name)) throw new IllegalArgumentException("Duplicate ticket type in showing " + key);
                    BigDecimal price;
                    try { price = new BigDecimal(type.path("price").asText("0")).setScale(2, java.math.RoundingMode.UNNECESSARY); }
                    catch (NumberFormatException | ArithmeticException ex) { throw new IllegalArgumentException("Invalid price for ticket " + typeId); }
                    if (price.signum() < 0 || price.precision() > 12) throw new IllegalArgumentException("Price out of range for ticket " + typeId);
                    String typeStatus = switch (type.path("status").asText()) {
                        case "sold_out" -> "SOLD_OUT";
                        case "book_now" -> "OPEN";
                        default -> "CLOSED";
                    };
                    int max = type.path("maxQtyPerOrder").asInt(4);
                    if (max <= 0) max = 4;
                    jdbc.update("""
                            insert into ticket_types(event_id, showing_id, ticketbox_id, name, price,
                                total_quantity, sold_quantity, max_per_order, status, color, zone, description)
                            values (?, ?, ?, ?, ?, 100, ?, ?, ?, ?, ?, ?)
                            on conflict (showing_id, ticketbox_id) do update set name = excluded.name,
                                price = excluded.price, max_per_order = excluded.max_per_order, color = excluded.color,
                                zone = excluded.zone, description = excluded.description, updated_at = now()
                            """, id, showingId, typeId, name, price, typeStatus.equals("SOLD_OUT") ? 100 : 0,
                            max, typeStatus, field(type, "color", 30), field(type, "zone", 100),
                            PublicHtml.clean(type.path("description").asText("")));
                    typeCount++;
                }
            }
        }
        events.publishEvent(new InventoryChangedEvent(imported, "CATALOG_IMPORTED"));
        return new Report(imported.size(), organizers.size(), showingCount, typeCount, List.copyOf(warnings));
    }

    private long organizer(JsonNode event, long eventId) {
        String name = field(event, "orgName", 150);
        if (name == null) name = "Ban tổ chức sự kiện " + eventId;
        String key = hash(Normalizer.normalize(name, Normalizer.Form.NFC).toLowerCase(Locale.ROOT).replaceAll("\\s+", " ").strip());
        return Objects.requireNonNull(jdbc.queryForObject("""
                insert into organizers(import_key, name, logo_url, description, contact_email, contact_phone)
                values (?, ?, ?, ?, ?, ?) on conflict (import_key) do update set name = excluded.name,
                    logo_url = excluded.logo_url, description = excluded.description,
                    contact_email = coalesce(excluded.contact_email, organizers.contact_email),
                    contact_phone = coalesce(excluded.contact_phone, organizers.contact_phone) returning id
                """, Long.class, key, name, field(event, "orgLogoURL", 500),
                PublicHtml.clean(event.path("orgDescription").asText("")),
                field(event, "orgContactEmail", 100), field(event, "orgContactPhone", 20)));
    }

    private static long positiveId(JsonNode node, String key) {
        if (!node.path(key).canConvertToLong() || node.path(key).asLong() <= 0) throw new IllegalArgumentException("Missing positive " + key);
        return node.path(key).asLong();
    }
    private static String field(JsonNode node, String key, int maxLength) {
        String value = node.path(key).asText("").strip();
        if (value.length() > maxLength) throw new IllegalArgumentException(key + " exceeds " + maxLength + " characters");
        return value.isBlank() ? null : value;
    }
    private static String required(JsonNode node, String key, int maxLength) {
        String value = field(node, key, maxLength);
        if (value == null) throw new IllegalArgumentException("Missing " + key);
        return value;
    }
    private static LocalDateTime date(JsonNode node, String key, boolean required) {
        String value = node.path(key).asText("");
        if (value.isBlank() && !required) return null;
        return OffsetDateTime.parse(value).atZoneSameInstant(VIETNAM).toLocalDateTime();
    }
    private static String hash(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
    }
    private static String slug(String value, long id) {
        String slug = Normalizer.normalize(value, Normalizer.Form.NFD).replaceAll("\\p{M}+", "")
                .replace('đ', 'd').replace('Đ', 'D').toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
        if (slug.length() > 240) slug = slug.substring(0, 240);
        return (slug.isBlank() ? "su-kien" : slug) + "-ticketbox-" + id;
    }
    private static String city(String address) {
        if (address == null) return null;
        String normalized = address.toLowerCase(Locale.ROOT);
        if (normalized.contains("hồ chí minh") || normalized.contains("hcm")) return "Hồ Chí Minh";
        if (normalized.contains("hà nội")) return "Hà Nội";
        if (normalized.contains("đà nẵng")) return "Đà Nẵng";
        String last = address.substring(address.lastIndexOf(',') + 1).strip();
        return last.length() <= 100 ? last : null;
    }
}
