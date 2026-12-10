package huce.fit.ezticket_backend.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.service.inventory.InventoryQueryService;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Executor;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.redisson.config.Config;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.converter.ByteArrayMessageConverter;
import org.springframework.messaging.converter.MappingJackson2MessageConverter;
import org.springframework.messaging.converter.MessageConverter;
import org.springframework.messaging.converter.StringMessageConverter;
import org.springframework.messaging.simp.config.ChannelRegistration;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.messaging.simp.config.SimpleBrokerRegistration;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.socket.config.annotation.SockJsServiceRegistration;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.StompWebSocketEndpointRegistration;
import org.springframework.web.socket.config.annotation.WebSocketTransportRegistration;

class WebSocketAndConfigUnitTest {

    private static Message<byte[]> stompFrame(StompCommand cmd, String destination) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(cmd);
        accessor.setSessionId("sess-1");
        if (destination != null) {
            accessor.setDestination(destination);
        }
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }

    @SuppressWarnings("unchecked")
    private static InventoryStompInterceptor interceptor(
            InventoryQueryService inventory, MessageChannel outbound) {
        ObjectProvider<MessageChannel> provider = mock(ObjectProvider.class);
        when(provider.getObject()).thenReturn(outbound);
        return new InventoryStompInterceptor(inventory, provider);
    }

    @Test
    void stompInterceptor_allowsReadCommandsAndPublicTopics() {
        InventoryQueryService inventory = mock(InventoryQueryService.class);
        MessageChannel outbound = mock(MessageChannel.class);
        MessageChannel channel = mock(MessageChannel.class);
        InventoryStompInterceptor guard = interceptor(inventory, outbound);

        Message<byte[]> connect = stompFrame(StompCommand.CONNECT, null);
        assertThat(guard.preSend(connect, channel)).isSameAs(connect);
        assertThat(guard.preSend(stompFrame(StompCommand.DISCONNECT, null), channel)).isNotNull();

        when(inventory.isPublicEvent(12L)).thenReturn(true);
        Message<byte[]> subTopic = stompFrame(StompCommand.SUBSCRIBE, "/topic/events/12");
        assertThat(guard.preSend(subTopic, channel)).isSameAs(subTopic);
        Message<byte[]> subApp = stompFrame(StompCommand.SUBSCRIBE, "/app/events/12");
        assertThat(guard.preSend(subApp, channel)).isSameAs(subApp);
        verify(outbound, never()).send(any());
    }

    @Test
    void stompInterceptor_rejectsClientPublishInvalidTopicPrivateEventAndOverflowId() {
        InventoryQueryService inventory = mock(InventoryQueryService.class);
        MessageChannel outbound = mock(MessageChannel.class);
        MessageChannel channel = mock(MessageChannel.class);
        InventoryStompInterceptor guard = interceptor(inventory, outbound);

        assertThat(guard.preSend(stompFrame(StompCommand.SEND, "/topic/events/1"), channel)).isNull();
        assertThat(guard.preSend(stompFrame(StompCommand.SUBSCRIBE, "/topic/admin/orders"), channel)).isNull();

        when(inventory.isPublicEvent(55L)).thenReturn(false);
        assertThat(guard.preSend(stompFrame(StompCommand.SUBSCRIBE, "/topic/events/55"), channel)).isNull();
        assertThat(guard.preSend(stompFrame(StompCommand.SUBSCRIBE, "/topic/events/9999999999999999999"), channel))
                .isNull();

        ArgumentCaptor<Message<?>> sent = ArgumentCaptor.forClass(Message.class);
        verify(outbound, org.mockito.Mockito.times(4)).send(sent.capture());
        List<String> errorMessages = sent.getAllValues().stream()
                .map(m -> StompHeaderAccessor.wrap(m).getMessage())
                .toList();
        assertThat(errorMessages).containsExactly(
                "Clients cannot publish inventory.",
                "Invalid inventory topic.",
                "Inventory topic is unavailable.",
                "Invalid event ID.");
    }

    @Test
    void webSocketConfig_registersEndpointsBrokerInterceptorConvertersAndTransport() {
        InventoryQueryService inventory = mock(InventoryQueryService.class);
        MessageChannel outbound = mock(MessageChannel.class);
        InventoryStompInterceptor guard = interceptor(inventory, outbound);
        ObjectMapper objectMapper = new ObjectMapper();
        WebSocketConfig config = new WebSocketConfig(guard, objectMapper);
        ReflectionTestUtils.setField(config, "allowedOrigins", List.of("http://localhost:3000"));

        var scheduler = config.webSocketHeartbeatScheduler();
        assertThat(scheduler.getThreadNamePrefix()).isEqualTo("inventory-scheduler-");
        scheduler.shutdown();

        StompEndpointRegistry endpointRegistry = mock(StompEndpointRegistry.class);
        StompWebSocketEndpointRegistration endpointReg = mock(StompWebSocketEndpointRegistration.class);
        SockJsServiceRegistration sockJsReg = mock(SockJsServiceRegistration.class);
        when(endpointRegistry.addEndpoint("/ws-ezticket")).thenReturn(endpointReg);
        when(endpointReg.setAllowedOrigins("http://localhost:3000")).thenReturn(endpointReg);
        when(endpointReg.withSockJS()).thenReturn(sockJsReg);
        config.registerStompEndpoints(endpointRegistry);
        verify(endpointRegistry).setPreserveReceiveOrder(true);
        verify(endpointReg).withSockJS();

        MessageBrokerRegistry brokerRegistry = mock(MessageBrokerRegistry.class);
        SimpleBrokerRegistration simpleBroker = mock(SimpleBrokerRegistration.class);
        when(brokerRegistry.enableSimpleBroker("/topic")).thenReturn(simpleBroker);
        when(simpleBroker.setHeartbeatValue(any(long[].class))).thenReturn(simpleBroker);
        config.configureMessageBroker(brokerRegistry);
        verify(brokerRegistry).setApplicationDestinationPrefixes("/app");
        verify(brokerRegistry).setPreservePublishOrder(true);

        ChannelRegistration channelReg = mock(ChannelRegistration.class);
        config.configureClientInboundChannel(channelReg);
        verify(channelReg).interceptors(guard);

        List<MessageConverter> converters = new ArrayList<>();
        boolean overrideDefaults = config.configureMessageConverters(converters);
        assertThat(overrideDefaults).isFalse();
        assertThat(converters).hasSize(3);
        assertThat(converters.get(0)).isInstanceOf(StringMessageConverter.class);
        assertThat(converters.get(1)).isInstanceOf(ByteArrayMessageConverter.class);
        assertThat(converters.get(2)).isInstanceOf(MappingJackson2MessageConverter.class);

        WebSocketTransportRegistration transport = mock(WebSocketTransportRegistration.class);
        when(transport.setMessageSizeLimit(16 * 1024)).thenReturn(transport);
        when(transport.setSendBufferSizeLimit(512 * 1024)).thenReturn(transport);
        config.configureWebSocketTransport(transport);
        verify(transport).setSendTimeLimit(10000);
    }

    @Test
    void asyncAndBookingConfigs_configureExecutorClockAndRedis() {
        AsyncConfig asyncConfig = new AsyncConfig();
        Executor executor = asyncConfig.ticketTaskExecutor();
        assertThat(executor).isInstanceOf(ThreadPoolTaskExecutor.class);
        ThreadPoolTaskExecutor pool = (ThreadPoolTaskExecutor) executor;
        assertThat(pool.getCorePoolSize()).isEqualTo(4);
        assertThat(pool.getMaxPoolSize()).isEqualTo(8);
        assertThat(pool.getThreadNamePrefix()).isEqualTo("ticket-async-");
        pool.shutdown();

        BookingConfig bookingConfig = new BookingConfig();
        assertThat(bookingConfig.bookingClock().getZone()).isEqualTo(ZoneId.of("Asia/Ho_Chi_Minh"));

        Config redissonCfg = new Config();
        redissonCfg.useSingleServer().setUsername("").setPassword("  ");
        bookingConfig.bookingRedisConfiguration().customize(redissonCfg);
        assertThat(redissonCfg.getThreads()).isEqualTo(2);
        assertThat(redissonCfg.getNettyThreads()).isEqualTo(4);
        assertThat(redissonCfg.useSingleServer().getUsername()).isNull();
        assertThat(redissonCfg.useSingleServer().getPassword()).isNull();
    }
}
