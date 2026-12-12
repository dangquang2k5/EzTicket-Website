package huce.fit.ezticket_backend.service.payment;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.config.PayosProperties;
import huce.fit.ezticket_backend.dto.payment.CheckoutDetailsRequest;
import huce.fit.ezticket_backend.dto.payment.PayosCheckoutResponse;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.exception.PaymentException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.LinkedHashMap;
import java.util.Map;

@Component
public class PayosGateway {

    public static final long MIN_AMOUNT_VND = 2_000L;
    public static final long MAX_AMOUNT_VND = 500_000_000L;
    private static final DateTimeFormatter PAYOS_DATETIME = DateTimeFormatter.ofPattern("uuuu-MM-dd HH:mm:ss");

    private final PayosProperties properties;
    private final ObjectMapper objectMapper;
    private final Clock bookingClock;
    private final HttpClient httpClient;

    @Autowired
    public PayosGateway(PayosProperties properties, ObjectMapper objectMapper, Clock bookingClock) {
        this(
                properties,
                objectMapper,
                bookingClock,
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build());
    }

    public PayosGateway(
            PayosProperties properties,
            ObjectMapper objectMapper,
            Clock bookingClock,
            HttpClient httpClient) {
        this.properties = properties;
        this.objectMapper = objectMapper;
        this.bookingClock = bookingClock;
        this.httpClient = httpClient;
    }

    public void requireConfigured() {
        if (!properties.isReady()) {
            throw PaymentException.unavailable();
        }
    }

    public static long amountInVnd(BigDecimal amount) {
        long value;
        try {
            value = amount.stripTrailingZeros().longValueExact();
        } catch (ArithmeticException | NullPointerException ex) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_AMOUNT",
                    "Số tiền không hợp lệ cho thanh toán VietQR PayOS.");
        }
        if (value <= 0 || value > MAX_AMOUNT_VND) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_AMOUNT",
                    "Số tiền không nằm trong giới hạn thanh toán PayOS.");
        }
        if (value < MIN_AMOUNT_VND) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "PAYOS_MIN_AMOUNT",
                    "Thanh toán VietQR qua PayOS yêu cầu số tiền tối thiểu 2.000 ₫.");
        }
        return value;
    }

    public static String buildDescription(String orderCode) {
        String clean = orderCode == null ? "" : orderCode.replaceAll("[^A-Za-z0-9]", "");
        if (clean.isEmpty()) {
            return "EZTICKET";
        }
        String prefixed = clean.startsWith("EZ") ? clean : "EZ" + clean;
        return prefixed.length() <= 25 ? prefixed : prefixed.substring(0, 25);
    }

    public PayosCheckoutResponse createPaymentLink(
            Order order,
            long payosOrderCode,
            CheckoutDetailsRequest details) {
        requireConfigured();
        long amount = amountInVnd(order.getTotalAmount());
        String description = buildDescription(order.getOrderCode());
        String returnUrl = properties.getReturnUrl().trim();
        String cancelUrl = properties.getCancelUrl().trim();
        String signature = PayosChecksum.signCreateLink(
                amount,
                cancelUrl,
                description,
                payosOrderCode,
                returnUrl,
                properties.getChecksumKey().trim());

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("orderCode", payosOrderCode);
        body.put("amount", amount);
        body.put("description", description);
        body.put("returnUrl", returnUrl);
        body.put("cancelUrl", cancelUrl);
        if (order.getHoldExpiresAt() != null) {
            long expiredAt = order.getHoldExpiresAt().atZone(bookingClock.getZone()).toEpochSecond();
            if (expiredAt > bookingClock.instant().getEpochSecond()) {
                body.put("expiredAt", expiredAt);
            }
        }
        if (details != null) {
            if (StringUtils.hasText(details.buyerName())) {
                body.put("buyerName", details.buyerName().trim());
            }
            if (StringUtils.hasText(details.buyerEmail())) {
                body.put("buyerEmail", details.buyerEmail().trim());
            }
            if (StringUtils.hasText(details.buyerPhone())) {
                body.put("buyerPhone", details.buyerPhone().trim());
            }
            if (StringUtils.hasText(details.buyerAddress())) {
                body.put("buyerAddress", details.buyerAddress().trim());
            }
        }
        body.put("signature", signature);

        JsonNode root = postJson(normalizedBaseUrl() + "/v2/payment-requests", body);
        JsonNode data = requireOkData(root, "Không thể tạo mã QR thanh toán PayOS.");
        String qrCode = textOrEmpty(data, "qrCode");
        String checkoutUrl = textOrEmpty(data, "checkoutUrl");
        if (!StringUtils.hasText(qrCode) || !StringUtils.hasText(checkoutUrl)) {
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "PAYOS_GATEWAY_ERROR",
                    "PayOS không trả về mã QR hoặc đường dẫn thanh toán hợp lệ.");
        }
        return new PayosCheckoutResponse(
                order.getId(),
                order.getOrderCode(),
                payosOrderCode,
                textOrEmpty(data, "paymentLinkId"),
                textOrEmpty(data, "bin"),
                textOrEmpty(data, "accountNumber"),
                textOrEmpty(data, "accountName"),
                data.path("amount").asLong(amount),
                textOrFallback(data, "description", description),
                checkoutUrl,
                qrCode,
                order.getHoldExpiresAt() == null ? null : order.getHoldExpiresAt().toString());
    }

    public PayosPaymentStatusInfo getPaymentRequest(long payosOrderCode) {
        requireConfigured();
        JsonNode root = getJson(normalizedBaseUrl() + "/v2/payment-requests/" + payosOrderCode);
        JsonNode data = requireOkData(root, "Không thể kiểm tra trạng thái thanh toán PayOS.");
        String status = textOrEmpty(data, "status");
        long amount = data.path("amount").asLong(0L);
        long amountPaid = data.path("amountPaid").asLong(0L);
        long amountRemaining = data.path("amountRemaining").asLong(Math.max(0L, amount - amountPaid));
        String paymentLinkId = textOrEmpty(data, "id");
        String transactionReference = null;
        LocalDateTime paidAt = null;
        JsonNode transactions = data.path("transactions");
        if (transactions.isArray() && !transactions.isEmpty()) {
            JsonNode first = transactions.get(0);
            String ref = textOrEmpty(first, "reference");
            if (StringUtils.hasText(ref)) {
                transactionReference = ref;
            }
            paidAt = parseDateTime(textOrEmpty(first, "transactionDateTime"));
        }
        if ("PAID".equalsIgnoreCase(status) && paidAt == null) {
            paidAt = LocalDateTime.now(bookingClock);
        }
        return new PayosPaymentStatusInfo(
                payosOrderCode,
                paymentLinkId,
                status,
                amount,
                amountPaid,
                amountRemaining,
                transactionReference,
                paidAt);
    }

    public VerifiedPayosWebhook verifyWebhook(JsonNode payload) {
        requireConfigured();
        if (payload == null || !payload.isObject()) {
            throw PaymentException.invalidNotification();
        }
        JsonNode data = payload.get("data");
        String signature = textOrEmpty(payload, "signature");
        if (!PayosChecksum.matchesWebhookData(data, properties.getChecksumKey().trim(), signature)) {
            throw PaymentException.invalidSignature();
        }
        long orderCode = data.path("orderCode").asLong(0L);
        long amount = data.path("amount").asLong(0L);
        if (orderCode <= 0 || amount <= 0) {
            throw PaymentException.invalidNotification();
        }
        String topCode = textOrEmpty(payload, "code");
        String dataCode = textOrEmpty(data, "code");
        boolean successFlag = !payload.has("success") || payload.path("success").asBoolean(false);
        boolean success = successFlag && "00".equals(topCode) && "00".equals(dataCode);
        String reference = textOrEmpty(data, "reference");
        LocalDateTime paidAt = parseDateTime(textOrEmpty(data, "transactionDateTime"));
        if (paidAt == null && success) {
            paidAt = LocalDateTime.now(bookingClock);
        }
        if (paidAt != null && paidAt.isAfter(LocalDateTime.now(bookingClock).plusMinutes(5))) {
            throw PaymentException.invalidNotification();
        }
        return new VerifiedPayosWebhook(
                orderCode,
                amount,
                reference,
                textOrEmpty(data, "paymentLinkId"),
                topCode,
                dataCode,
                success,
                paidAt);
    }

    private JsonNode postJson(String url, Map<String, Object> body) {
        try {
            String json = objectMapper.writeValueAsString(body);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(15))
                    .header("Content-Type", "application/json")
                    .header("x-client-id", properties.getClientId().trim())
                    .header("x-api-key", properties.getApiKey().trim())
                    .POST(HttpRequest.BodyPublishers.ofString(json))
                    .build();
            return sendAndParse(request);
        } catch (IOException ex) {
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "PAYOS_GATEWAY_ERROR",
                    "Không thể kết nối tới cổng thanh toán PayOS.");
        }
    }

    private JsonNode getJson(String url) {
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create(url))
                .timeout(Duration.ofSeconds(10))
                .header("x-client-id", properties.getClientId().trim())
                .header("x-api-key", properties.getApiKey().trim())
                .GET()
                .build();
        return sendAndParse(request);
    }

    private JsonNode sendAndParse(HttpRequest request) {
        try {
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new PaymentException(HttpStatus.BAD_GATEWAY, "PAYOS_GATEWAY_ERROR",
                        "Cổng PayOS trả về lỗi HTTP " + response.statusCode() + ".");
            }
            return objectMapper.readTree(response.body());
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "PAYOS_GATEWAY_ERROR",
                    "Kết nối tới PayOS bị gián đoạn.");
        } catch (IOException ex) {
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "PAYOS_GATEWAY_ERROR",
                    "Không thể đọc phản hồi từ PayOS.");
        }
    }

    private JsonNode requireOkData(JsonNode root, String fallbackMessage) {
        if (root == null || !root.isObject()) {
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "PAYOS_GATEWAY_ERROR", fallbackMessage);
        }
        String code = textOrEmpty(root, "code");
        if (!"00".equals(code) || !root.hasNonNull("data") || !root.get("data").isObject()) {
            String desc = textOrEmpty(root, "desc");
            String msg = StringUtils.hasText(desc) ? fallbackMessage + " (" + desc + ")" : fallbackMessage;
            throw new PaymentException(HttpStatus.BAD_GATEWAY, "PAYOS_GATEWAY_ERROR", msg);
        }
        return root.get("data");
    }

    private String normalizedBaseUrl() {
        String base = properties.getBaseUrl().trim();
        return base.endsWith("/") ? base.substring(0, base.length() - 1) : base;
    }

    private LocalDateTime parseDateTime(String raw) {
        if (!StringUtils.hasText(raw)) {
            return null;
        }
        String trimmed = raw.trim();
        try {
            return OffsetDateTime.parse(trimmed).atZoneSameInstant(bookingClock.getZone()).toLocalDateTime();
        } catch (DateTimeParseException ignored) {
        }
        try {
            return LocalDateTime.parse(trimmed, PAYOS_DATETIME);
        } catch (DateTimeParseException ignored) {
        }
        try {
            return LocalDateTime.parse(trimmed);
        } catch (DateTimeParseException ignored) {
            return null;
        }
    }

    private static String textOrEmpty(JsonNode node, String field) {
        if (node == null || !node.hasNonNull(field)) {
            return "";
        }
        return node.get(field).asText("");
    }

    private static String textOrFallback(JsonNode node, String field, String fallback) {
        String value = textOrEmpty(node, field);
        return StringUtils.hasText(value) ? value : fallback;
    }

    public record PayosPaymentStatusInfo(
            long orderCode,
            String paymentLinkId,
            String status,
            long amount,
            long amountPaid,
            long amountRemaining,
            String transactionReference,
            LocalDateTime paidAt
    ) {
    }

    public record VerifiedPayosWebhook(
            long orderCode,
            long amount,
            String reference,
            String paymentLinkId,
            String code,
            String dataCode,
            boolean success,
            LocalDateTime paidAt
    ) {
    }
}
