package huce.fit.ezticket_backend.config;

import lombok.RequiredArgsConstructor;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.*;
import org.springframework.messaging.simp.config.*;
import org.springframework.messaging.converter.*;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.web.socket.config.annotation.*;
import java.util.List;

@Configuration
@EnableWebSocketMessageBroker
@RequiredArgsConstructor
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {
    private final InventoryStompInterceptor inventoryGuard;
    private final ObjectMapper objectMapper;
    @Value("${app.cors.allowed-origins:http://localhost:3000}") private List<String> allowedOrigins;

    @Bean
    public ThreadPoolTaskScheduler webSocketHeartbeatScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(2);
        scheduler.setThreadNamePrefix("inventory-scheduler-");
        scheduler.setRemoveOnCancelPolicy(true);
        return scheduler;
    }

    @Override public void registerStompEndpoints(StompEndpointRegistry registry) {
        registry.setPreserveReceiveOrder(true);
        registry.addEndpoint("/ws-ezticket").setAllowedOrigins(allowedOrigins.toArray(String[]::new)).withSockJS();
    }

    @Override public void configureMessageBroker(MessageBrokerRegistry registry) {
        registry.enableSimpleBroker("/topic").setHeartbeatValue(new long[] { 10000, 10000 })
                .setTaskScheduler(webSocketHeartbeatScheduler());
        registry.setApplicationDestinationPrefixes("/app");
        registry.setPreservePublishOrder(true);
    }

    @Override public void configureClientInboundChannel(ChannelRegistration registration) {
        registration.interceptors(inventoryGuard);
    }

    @Override public boolean configureMessageConverters(List<MessageConverter> converters) {
        converters.add(new StringMessageConverter());
        converters.add(new ByteArrayMessageConverter());
        var json = new MappingJackson2MessageConverter();
        // Use the same ISO dates for REST and STOMP. The browser validates asOf as a string.
        json.setObjectMapper(objectMapper);
        converters.add(json);
        return false;
    }

    @Override public void configureWebSocketTransport(WebSocketTransportRegistration registration) {
        registration.setMessageSizeLimit(16 * 1024).setSendBufferSizeLimit(512 * 1024).setSendTimeLimit(10000);
    }
}
