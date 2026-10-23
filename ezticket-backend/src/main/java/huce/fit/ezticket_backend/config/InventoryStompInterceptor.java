package huce.fit.ezticket_backend.config;

import huce.fit.ezticket_backend.service.inventory.InventoryQueryService;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.messaging.*;
import org.springframework.messaging.simp.stomp.*;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.stereotype.Component;
import java.util.regex.Pattern;
import java.util.EnumSet;
import java.util.Set;

@Component
public class InventoryStompInterceptor implements ChannelInterceptor {
    private static final Pattern TOPIC = Pattern.compile("/(?:topic|app)/events/([1-9][0-9]{0,18})");
    private static final Set<StompCommand> READ_COMMANDS = EnumSet.of(StompCommand.CONNECT,
            StompCommand.STOMP, StompCommand.SUBSCRIBE, StompCommand.UNSUBSCRIBE, StompCommand.DISCONNECT);
    private final InventoryQueryService inventory;
    private final ObjectProvider<MessageChannel> outbound;

    public InventoryStompInterceptor(InventoryQueryService inventory,
            @Qualifier("clientOutboundChannel") ObjectProvider<MessageChannel> outbound) {
        this.inventory = inventory;
        this.outbound = outbound;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        var headers = StompHeaderAccessor.wrap(message);
        if (headers.getCommand() != null && !READ_COMMANDS.contains(headers.getCommand())) {
            // Browser clients may read aggregate stock, never forge a broadcast.
            return reject(headers, "Clients cannot publish inventory.");
        }
        if (headers.getCommand() == StompCommand.SUBSCRIBE) {
            var matcher = TOPIC.matcher(headers.getDestination() == null ? "" : headers.getDestination());
            if (!matcher.matches()) return reject(headers, "Invalid inventory topic.");
            try {
                if (!inventory.isPublicEvent(Long.parseLong(matcher.group(1)))) {
                    return reject(headers, "Inventory topic is unavailable.");
                }
            } catch (NumberFormatException e) { return reject(headers, "Invalid event ID."); }
        }
        return message;
    }

    private Message<?> reject(StompHeaderAccessor source, String reason) {
        // Ordered inbound frames run asynchronously. Merely throwing there does
        // not reach the transport's error handler, so send ERROR explicitly.
        // StompSubProtocolHandler closes the socket after delivering ERROR.
        var error = StompHeaderAccessor.create(StompCommand.ERROR);
        error.setSessionId(source.getSessionId());
        error.setMessage(reason);
        outbound.getObject().send(MessageBuilder.createMessage(new byte[0], error.getMessageHeaders()));
        return null;
    }
}
