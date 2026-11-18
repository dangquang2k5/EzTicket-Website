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

    public static PaymentException unavailable() {
        return new PaymentException(HttpStatus.SERVICE_UNAVAILABLE, "PAYMENT_UNAVAILABLE", "Cổng thanh toán chưa được cấu hình hoặc tạm thời không khả dụng.");
    }
}
