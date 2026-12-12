package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.config.VnpayProperties;
import huce.fit.ezticket_backend.dto.payment.CreatePaymentRequest;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.exception.PaymentException;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.DateTimeException;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.format.ResolverStyle;
import java.util.Map;
import java.util.TreeMap;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.util.MultiValueMap;

@Component
@RequiredArgsConstructor
public class VnpayGateway {
    public static final DateTimeFormatter DATE =
            DateTimeFormatter.ofPattern("uuuuMMddHHmmss").withResolverStyle(ResolverStyle.STRICT);

    private final VnpayProperties properties;
    private final Clock bookingClock;

    public void requireConfigured() {
        if (!properties.isReady()) {
            throw PaymentException.unavailable();
        }
    }

    public static long amountInMinorUnits(BigDecimal amount) {
        try {
            long value = amount.movePointRight(2).longValueExact();
            if (value <= 0 || value > 999999999999L) {
                throw new ArithmeticException();
            }
            return value;
        } catch (ArithmeticException | NullPointerException e) {
            throw new PaymentException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_AMOUNT",
                    "Số tiền không nằm trong giới hạn thanh toán VNPay.");
        }
    }

    public String paymentUrl(Order order, CreatePaymentRequest request, String ipAddress) {
        requireConfigured();
        Map<String, String> fields = new TreeMap<>();
        fields.put("vnp_Version", "2.1.0");
        fields.put("vnp_Command", "pay");
        fields.put("vnp_TmnCode", properties.getTmnCode());
        fields.put("vnp_Amount", Long.toString(amountInMinorUnits(order.getTotalAmount())));
        fields.put("vnp_CurrCode", "VND");
        fields.put("vnp_TxnRef", order.getPaymentRequestRef());
        fields.put("vnp_OrderInfo", "Thanh toan ve EzTicket " + order.getOrderCode());
        fields.put("vnp_OrderType", "other");
        fields.put("vnp_Locale", request == null || request.locale() == null ? "vn" : request.locale());
        fields.put("vnp_ReturnUrl", properties.getReturnUrl());
        fields.put("vnp_IpAddr", sanitizeIp(ipAddress));
        fields.put("vnp_CreateDate", order.getPaymentRequestedAt().format(DATE));
        fields.put("vnp_ExpireDate", order.getHoldExpiresAt().format(DATE));
        if (request != null && request.bankCode() != null && !request.bankCode().isBlank()) {
            fields.put("vnp_BankCode", request.bankCode().trim());
        }
        return properties.getPayUrl() + "?" + VnpayChecksum.canonicalQuery(fields)
                + "&vnp_SecureHash=" + VnpayChecksum.sign(fields, properties.getHashSecret());
    }

    /** Parameters arrive URL-decoded by Spring; canonicalize exactly once before checking HMAC. */
    public VerifiedVnpayNotification verify(MultiValueMap<String, String> input) {
        requireConfigured();
        if (input.isEmpty() || input.size() > 40) {
            throw PaymentException.invalidNotification();
        }
        Map<String, String> fields = new TreeMap<>();
        input.forEach((key, values) -> {
            if (!key.startsWith("vnp_") || key.length() > 64 || values == null || values.size() != 1
                    || values.getFirst() == null || values.getFirst().length() > 1024) {
                throw PaymentException.invalidNotification();
            }
            fields.put(key, values.getFirst());
        });
        if (!VnpayChecksum.matches(fields, properties.getHashSecret(), fields.get("vnp_SecureHash"))
                || !properties.getTmnCode().equals(fields.get("vnp_TmnCode"))) {
            throw PaymentException.invalidSignature();
        }
        String hashType = fields.get("vnp_SecureHashType");
        if (hashType != null && !hashType.isEmpty() && !"HmacSHA512".equalsIgnoreCase(hashType)) {
            throw PaymentException.invalidSignature();
        }
        try {
            String reference = required(fields, "vnp_TxnRef", "[A-Za-z0-9]{1,50}");
            long amount = Long.parseLong(required(fields, "vnp_Amount", "[0-9]{1,12}"));
            if (amount <= 0) {
                throw PaymentException.invalidNotification();
            }
            String response = required(fields, "vnp_ResponseCode", "[0-9]{2}");
            String status = required(fields, "vnp_TransactionStatus", "[0-9]{2}");
            String number = Long.toString(Long.parseLong(required(fields, "vnp_TransactionNo", "[0-9]{1,15}")));
            boolean success = "00".equals(response) && "00".equals(status);
            if (success && Long.parseLong(number) == 0) {
                throw PaymentException.invalidNotification();
            }
            if (fields.containsKey("vnp_CurrCode") && !"VND".equals(fields.get("vnp_CurrCode"))) {
                throw PaymentException.invalidNotification();
            }
            String rawDate = fields.get("vnp_PayDate");
            LocalDateTime date = rawDate == null || rawDate.isEmpty() ? null : LocalDateTime.parse(rawDate, DATE);
            if (success && date == null) {
                throw PaymentException.invalidNotification();
            }
            if (date != null && date.isAfter(LocalDateTime.now(bookingClock).plusMinutes(5))) {
                throw PaymentException.invalidNotification();
            }
            return new VerifiedVnpayNotification(reference, amount, number, response, status, date);
        } catch (DateTimeException | NumberFormatException e) {
            throw PaymentException.invalidNotification();
        }
    }

    private static String sanitizeIp(String ipAddress) {
        if (ipAddress == null || ipAddress.isBlank()) {
            return "127.0.0.1";
        }
        String first = ipAddress.contains(",") ? ipAddress.split(",", 2)[0].trim() : ipAddress.trim();
        if ("0:0:0:0:0:0:0:1".equals(first) || "::1".equals(first) || first.isBlank() || first.length() > 45) {
            return "127.0.0.1";
        }
        return first;
    }

    private String required(Map<String, String> fields, String name, String pattern) {
        String value = fields.get(name);
        if (value == null || !value.matches(pattern)) {
            throw PaymentException.invalidNotification();
        }
        return value;
    }
}
