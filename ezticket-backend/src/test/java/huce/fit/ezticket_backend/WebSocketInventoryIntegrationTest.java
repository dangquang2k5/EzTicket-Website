package huce.fit.ezticket_backend;

import com.fasterxml.jackson.databind.*;
import huce.fit.ezticket_backend.service.booking.OrderExpiryService;
import huce.fit.ezticket_backend.service.inventory.InventoryBroadcaster;
import huce.fit.ezticket_backend.service.qr.QrPayloadCodec;
import huce.fit.ezticket_backend.support.PaymentTestSupport;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.mock.mockito.SpyBean;
import org.springframework.http.*;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import org.springframework.web.socket.sockjs.client.*;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import java.lang.reflect.Type;
import java.time.Duration;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Predicate;
import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class WebSocketInventoryIntegrationTest extends PaymentTestSupport {
    @Autowired ObjectMapper mapper;
    @Autowired InventoryBroadcaster broadcasts;
    @Autowired OrderExpiryService expiry;
    @SpyBean QrPayloadCodec qr;
    private final List<WebSocketStompClient> clients = new ArrayList<>();
    private final List<StompSession> sessions = new ArrayList<>();

    @AfterEach void closeSockets() {
        sessions.forEach(session -> { if (session.isConnected()) session.disconnect(); });
        clients.forEach(WebSocketStompClient::stop);
    }

    @Test void twoBrowsersReceiveCommittedHoldAndPaymentWithCorrectRemainingStock() throws Exception {
        var type = ticketType("VIP", 5);
        var first = watch(event.getId(), false);
        var second = watch(event.getId(), false);
        Long id = hold(type, 2);
        for (var watcher : List.of(first, second)) {
            var payload = next(watcher, p -> "HOLD_CREATED".equals(p.path("reason").asText()));
            assertStock(payload, 0, 2, 3);
            assertThat(payload.toString()).doesNotContain("buyer@example.test", "orderCode", "paymentRef", "userId");
        }
        checkout(id);
        assertThat(responseCode(notify(success(id)))).isEqualTo("00");
        for (var watcher : List.of(first, second)) {
            var payload = next(watcher, p -> "PAYMENT_SUCCEEDED".equals(p.path("reason").asText()));
            assertStock(payload, 2, 0, 3);
        }
        assertThat(get("/api/events/" + event.getId() + "/inventory", null).getBody().path("data").path("streamId").asText()).isNotBlank();
        assertThat(tickets.findByOrderId(id)).hasSize(2);
    }

    @Test void paymentReplayDoesNotBroadcastOrSellTwice() throws Exception {
        var type = ticketType("VIP", 4);
        var watcher = watch(event.getId(), false);
        Long id = hold(type, 1);
        next(watcher, p -> "HOLD_CREATED".equals(p.path("reason").asText()));
        checkout(id);
        var callback = success(id);
        assertThat(responseCode(notify(callback))).isEqualTo("00");
        next(watcher, p -> "PAYMENT_SUCCEEDED".equals(p.path("reason").asText()));
        watcher.messages().clear();
        assertThat(responseCode(notify(callback))).isEqualTo("02");
        awaitTicketWorkers();
        assertThat(watcher.messages().poll(350, TimeUnit.MILLISECONDS)).isNull();
        assertThat(types.findById(type.getId()).orElseThrow().getSoldQuantity()).isEqualTo(1);
    }

    @Test void eventTopicSeparatesInventoryOfTwoShowings() throws Exception {
        var first = ticketType("VIP", 5);
        var showing = showings.save(huce.fit.ezticket_backend.entity.EventShowing.builder().event(event)
                .startTime(event.getStartTime().plusDays(2)).endTime(event.getEndTime().plusDays(2)).build());
        var second = types.save(huce.fit.ezticket_backend.entity.TicketType.builder().event(event).showing(showing)
                .name("VIP").price(first.getPrice()).totalQuantity(8).build());
        var watcher = watch(event.getId(), false);
        Long order = hold(second, 2);
        var payload = next(watcher, p -> "HOLD_CREATED".equals(p.path("reason").asText()));
        assertThat(payload.path("showings").size()).isEqualTo(2);
        assertThat(payload.path("showings").get(0).path("ticketTypes").get(0).path("availableQuantity").asInt()).isEqualTo(5);
        assertThat(payload.path("showings").get(1).path("id").asLong()).isEqualTo(showing.getId());
        assertThat(payload.path("showings").get(1).path("ticketTypes").get(0).path("heldQuantity").asInt()).isEqualTo(2);
        checkout(order);
        assertThat(responseCode(notify(success(order)))).isEqualTo("00");
        payload = next(watcher, p -> "PAYMENT_SUCCEEDED".equals(p.path("reason").asText()));
        assertThat(payload.path("showings").get(0).path("ticketTypes").get(0).path("soldQuantity").asInt()).isZero();
        assertThat(payload.path("showings").get(1).path("ticketTypes").get(0).path("soldQuantity").asInt()).isEqualTo(2);
    }

    @Test void rollbackNeverBroadcastsUncommittedSaleAndRetryPublishesOnce() throws Exception {
        var type = ticketType("VIP", 4);
        var watcher = watch(event.getId(), false);
        Long id = hold(type, 2);
        next(watcher, p -> "HOLD_CREATED".equals(p.path("reason").asText()));
        checkout(id);
        AtomicInteger count = new AtomicInteger();
        doAnswer(call -> {
            if (count.incrementAndGet() == 2) throw new IllegalStateException("Fail second ticket");
            return call.callRealMethod();
        }).when(qr).sign(anyString(), anyLong());
        var callback = success(id);
        assertThat(responseCode(notify(callback))).isEqualTo("99");
        awaitTicketWorkers();
        assertThat(watcher.messages().poll(350, TimeUnit.MILLISECONDS)).isNull();
        assertStock(get("/api/events/" + event.getId() + "/inventory", null).getBody().path("data"), 0, 2, 2);
        doCallRealMethod().when(qr).sign(anyString(), anyLong());
        assertThat(responseCode(notify(callback))).isEqualTo("00");
        assertStock(next(watcher, p -> "PAYMENT_SUCCEEDED".equals(p.path("reason").asText())), 2, 0, 2);
    }

    @Test void expiredHoldPublishesReleasedStockAndCleanupIsIdempotent() throws Exception {
        var type = ticketType("VIP", 4);
        var watcher = watch(event.getId(), false);
        Long id = hold(type, 2);
        next(watcher, p -> "HOLD_CREATED".equals(p.path("reason").asText()));
        jdbc.update("update orders set hold_expires_at = CURRENT_TIMESTAMP - interval '1 minute' where id = ?", id);
        assertThat(expiry.expireOverdueHolds()).isEqualTo(1);
        assertStock(next(watcher, p -> "HOLD_EXPIRED".equals(p.path("reason").asText())), 0, 0, 4);
        assertThat(expiry.expireOverdueHolds()).isZero();
    }

    @Test void cancellationPublishesReleasedStockToOtherBrowsersOnlyAfterCommit() throws Exception {
        var type = ticketType("VIP", 4);
        var watcher = watch(event.getId(), false);
        Long id = hold(type, 2);
        assertStock(next(watcher, p -> "HOLD_CREATED".equals(p.path("reason").asText())), 0, 2, 2);

        var cancelled = post("/api/v1/orders/" + id + "/cancel", Map.of("reason", "Doi y"), token);

        assertThat(cancelled.getStatusCode().value()).isEqualTo(200);
        assertStock(next(watcher, p -> "RESERVATION_RELEASED".equals(p.path("reason").asText())), 0, 0, 4);
        watcher.messages().clear();
        assertThat(post("/api/v1/orders/" + id + "/cancel", Map.of(), token).getStatusCode().value()).isEqualTo(400);
        awaitTicketWorkers();
        assertThat(watcher.messages().poll(350, TimeUnit.MILLISECONDS)).isNull();
    }

    @Test void failedPaymentAlsoReleasesReservationForOtherBrowsers() throws Exception {
        var type = ticketType("VIP", 4);
        var watcher = watch(event.getId(), false);
        Long id = hold(type, 2);
        next(watcher, p -> "HOLD_CREATED".equals(p.path("reason").asText()));
        checkout(id);
        var callback = success(id);
        callback.put("vnp_ResponseCode", "24");
        callback.put("vnp_TransactionStatus", "02");
        assertThat(responseCode(notify(callback))).isEqualTo("00");
        assertStock(next(watcher, p -> "RESERVATION_RELEASED".equals(p.path("reason").asText())), 0, 0, 4);
    }

    @Test void sockJsHttpFallbackReceivesTheSameInventory() throws Exception {
        var type = ticketType("VIP", 3);
        var watcher = watch(event.getId(), true);
        hold(type, 1);
        assertStock(next(watcher, p -> "HOLD_CREATED".equals(p.path("reason").asText())), 0, 1, 2);
    }

    @Test void browserCannotForgeInventoryThroughSendFrames() throws Exception {
        var type = ticketType("VIP", 3);
        var watcher = watch(event.getId(), false);
        var attacker = connect(false);
        attacker.send("/topic/events/" + event.getId(), Map.of("availableQuantity", 999999));
        await().atMost(Duration.ofSeconds(8)).until(() -> !attacker.isConnected());
        assertThat(watcher.messages().poll(300, TimeUnit.MILLISECONDS)).isNull();
        assertStock(get("/api/events/" + event.getId() + "/inventory", null).getBody().path("data"), 0, 0, 3);
    }

    @Test void rawClientCannotBypassSendGuardWithAServerMessageFrame() throws Exception {
        ticketType("VIP", 3);
        var watcher = watch(event.getId(), false);
        var frames = new LinkedBlockingQueue<String>();
        var rawClient = new SockJsClient(List.of(new WebSocketTransport(new StandardWebSocketClient())));
        rawClient.start();
        try {
            var raw = rawClient.execute(new TextWebSocketHandler() {
                @Override protected void handleTextMessage(WebSocketSession session, TextMessage message) {
                    frames.add(message.getPayload());
                }
            }, rest.getRootUri() + "/ws-ezticket").get(12, TimeUnit.SECONDS);
            raw.sendMessage(new TextMessage("CONNECT\naccept-version:1.2\nhost:localhost\n\n\0"));
            assertThat(frames.poll(8, TimeUnit.SECONDS)).startsWith("CONNECTED");
            raw.sendMessage(new TextMessage("MESSAGE\ndestination:/topic/events/" + event.getId()
                    + "\nmessage-id:forged\nsubscription:forged\ncontent-type:application/json\n\n{\"availableQuantity\":99999}\0"));
            await().atMost(Duration.ofSeconds(8)).until(() -> !raw.isOpen());
            assertThat(watcher.messages().poll(300, TimeUnit.MILLISECONDS)).isNull();
            assertStock(get("/api/events/" + event.getId() + "/inventory", null).getBody().path("data"), 0, 0, 3);
        } finally { rawClient.stop(); }
    }

    @Test void subscriptionsCannotUseWildcardsOrReadPrivateEvents() throws Exception {
        ticketType("VIP", 2);
        var draft = events.save(huce.fit.ezticket_backend.entity.Event.builder().category(event.getCategory())
                .title("Draft").slug("draft-event").venue("HN").startTime(event.getStartTime())
                .status(huce.fit.ezticket_backend.entity.enums.EventStatus.DRAFT).build());
        for (String destination : List.of("/topic/events/*", "/topic/events/" + draft.getId(), "/queue/private")) {
            var session = connect(false);
            session.subscribe(destination, handler(new LinkedBlockingQueue<>()));
            await().atMost(Duration.ofSeconds(8)).until(() -> !session.isConnected());
        }
        assertThat(get("/api/events/" + draft.getId() + "/inventory", null).getStatusCode().value()).isEqualTo(404);
        assertThat(get("/api/events/by-slug/draft-event", null).getStatusCode().value()).isEqualTo(404);
    }

    @Test void originIsRestrictedWhilePublicSnapshotsNeedNoLogin() {
        ticketType("VIP", 3);
        var headers = new HttpHeaders();
        headers.setOrigin("https://untrusted.example");
        var denied = rest.exchange("/ws-ezticket/info", HttpMethod.GET, new HttpEntity<>(headers), String.class);
        assertThat(denied.getStatusCode().value()).isEqualTo(403);
        headers.setOrigin("http://localhost:3000");
        var allowed = rest.exchange("/ws-ezticket/info", HttpMethod.GET, new HttpEntity<>(headers), JsonNode.class);
        assertThat(allowed.getStatusCode().value()).isEqualTo(200);
        assertThat(allowed.getBody().path("websocket").asBoolean()).isTrue();
        var one = get("/api/events/" + event.getId() + "/inventory", null);
        var two = get("/api/events/" + event.getId() + "/inventory", null);
        assertThat(one.getStatusCode().value()).isEqualTo(200);
        assertThat(one.getHeaders().getCacheControl()).contains("no-store");
        assertThat(two.getBody().path("data").path("revision").asLong())
                .isGreaterThan(one.getBody().path("data").path("revision").asLong());
        assertThat(get("/api/events/by-slug/test-event", null).getBody().path("data").path("ticketTypes")).hasSize(1);
    }

    @Test void orderedInitialSubscriptionReturnsTheLatestCommittedStock() throws Exception {
        var type = ticketType("VIP", 5);
        hold(type, 2);
        awaitTicketWorkers();
        var session = connect(false);
        var updates = new LinkedBlockingQueue<JsonNode>();
        var initial = new LinkedBlockingQueue<JsonNode>();
        session.subscribe("/topic/events/" + event.getId(), handler(updates));
        session.subscribe("/app/events/" + event.getId(), handler(initial));
        var snapshot = initial.poll(8, TimeUnit.SECONDS);
        assertThat(snapshot).isNotNull();
        assertStock(snapshot, 0, 2, 3);
        hold(type, 1);
        assertStock(next(new Watch(session, updates), p -> "HOLD_CREATED".equals(p.path("reason").asText())), 0, 3, 2);
    }

    private StompSession connect(boolean xhr) throws Exception {
        List<Transport> transports = xhr ? List.of(new RestTemplateXhrTransport())
                : List.of(new WebSocketTransport(new StandardWebSocketClient()));
        var client = new WebSocketStompClient(new SockJsClient(transports));
        var converter = new MappingJackson2MessageConverter();
        converter.setObjectMapper(mapper);
        client.setMessageConverter(converter);
        client.setDefaultHeartbeat(new long[] { 0, 0 });
        clients.add(client);
        var session = client.connectAsync(rest.getRootUri() + "/ws-ezticket",
                new StompSessionHandlerAdapter() { }).get(12, TimeUnit.SECONDS);
        sessions.add(session);
        return session;
    }

    private Watch watch(Long eventId, boolean xhr) throws Exception {
        var session = connect(xhr);
        var queue = new LinkedBlockingQueue<JsonNode>();
        session.subscribe("/topic/events/" + eventId, handler(queue));
        // Wait for an actual frame, not a sleep or an unsupported simple-broker receipt.
        await().atMost(Duration.ofSeconds(8)).untilAsserted(() -> {
            broadcasts.publishNow(eventId, "READY");
            assertThat(queue.poll(200, TimeUnit.MILLISECONDS)).isNotNull();
        });
        queue.clear();
        return new Watch(session, queue);
    }

    private StompFrameHandler handler(BlockingQueue<JsonNode> queue) {
        return new StompFrameHandler() {
            @Override public Type getPayloadType(StompHeaders headers) { return JsonNode.class; }
            @Override public void handleFrame(StompHeaders headers, Object payload) { queue.add((JsonNode) payload); }
        };
    }

    private JsonNode next(Watch watcher, Predicate<JsonNode> matches) throws Exception {
        long deadline = System.nanoTime() + TimeUnit.SECONDS.toNanos(8);
        while (System.nanoTime() < deadline) {
            var message = watcher.messages().poll(200, TimeUnit.MILLISECONDS);
            if (message != null && matches.test(message)) return message;
        }
        throw new AssertionError("No matching inventory frame received");
    }

    private void assertStock(JsonNode payload, int sold, int held, int available) {
        assertThat(payload.path("asOf").isTextual()).isTrue();
        assertThat(java.time.OffsetDateTime.parse(payload.path("asOf").asText())).isNotNull();
        assertThat(payload.path("streamId").asText()).isNotBlank();
        assertThat(payload.path("revision").asLong()).isPositive();
        var tier = payload.path("ticketTypes").get(0);
        assertThat(tier.path("soldQuantity").asInt()).isEqualTo(sold);
        assertThat(tier.path("heldQuantity").asInt()).isEqualTo(held);
        assertThat(tier.path("availableQuantity").asInt()).isEqualTo(available);
    }

    private record Watch(StompSession session, BlockingQueue<JsonNode> messages) { }
}
