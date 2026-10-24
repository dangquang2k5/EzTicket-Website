package huce.fit.ezticket_backend.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class BookingException extends RuntimeException {
    private final HttpStatus httpStatus;
    private final String errorCode;

    public BookingException(HttpStatus status, String code, String message) {
        super(message);
        httpStatus = status;
        errorCode = code;
    }

    public static BookingException busy() {
        return new BookingException(HttpStatus.CONFLICT, "TICKET_BUSY", "Vé đang được xử lý bởi giao dịch khác. Vui lòng thử lại.");
    }
    public static BookingException soldOut() {
        return new BookingException(HttpStatus.CONFLICT, "TICKET_SOLD_OUT", "Số lượng vé khả dụng không đủ.");
    }
    public static BookingException invalid(String code, String message) {
        return new BookingException(HttpStatus.BAD_REQUEST, code, message);
    }
    public static BookingException unavailable() {
        return new BookingException(HttpStatus.SERVICE_UNAVAILABLE, "BOOKING_UNAVAILABLE", "Dịch vụ giữ vé tạm thời không khả dụng. Vui lòng thử lại.");
    }
}
