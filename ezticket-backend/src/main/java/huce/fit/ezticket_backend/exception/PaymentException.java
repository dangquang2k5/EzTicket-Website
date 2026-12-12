package huce.fit.ezticket_backend.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class PaymentException extends RuntimeException {
    private final HttpStatus httpStatus;
    private final String errorCode;

    public PaymentException(HttpStatus status, String code, String message) {
        super(message);
        httpStatus = status;
        errorCode = code;
    }

    public static PaymentException invalidNotification() {
        return new PaymentException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_NOTIFICATION",
                "Thông báo thanh toán không hợp lệ.");
    }

    public static PaymentException invalidSignature() {
        return new PaymentException(HttpStatus.BAD_REQUEST, "INVALID_PAYMENT_SIGNATURE",
                "Chữ ký hoặc merchant thanh toán không hợp lệ.");
    }

    public static PaymentException unavailable() {
        return new PaymentException(HttpStatus.SERVICE_UNAVAILABLE, "PAYMENT_UNAVAILABLE",
                "VNPay chưa được cấu hình hoặc tạm thời không khả dụng.");
    }

    public static PaymentException providerLocked() {
        return new PaymentException(HttpStatus.CONFLICT, "PAYMENT_PROVIDER_LOCKED",
                "Đơn đã có yêu cầu thanh toán. Nếu chưa trả tiền và muốn đổi cổng, hãy hủy đơn và đặt lại.");
    }
}
