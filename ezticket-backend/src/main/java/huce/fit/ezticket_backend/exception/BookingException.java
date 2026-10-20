package huce.fit.ezticket_backend.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

/**
 * Business exception cho luong giu cho / thanh toan (API Spec 8.1, 8.4, 8.5).
 * Mang errorCode may doc duoc de Frontend xu ly tap trung.
 */
@Getter
public class BookingException extends RuntimeException {

    private final String errorCode;
    private final HttpStatus httpStatus;

    public BookingException(String errorCode, HttpStatus httpStatus, String message) {
        super(message);
        this.errorCode = errorCode;
        this.httpStatus = httpStatus;
    }

    public static BookingException soldOut() {
        return new BookingException("TICKET_SOLD_OUT", HttpStatus.CONFLICT,
                "Hết vé. Vui lòng chọn hạng vé khác.");
    }

    public static BookingException invalidQuantity(String message) {
        return new BookingException("INVALID_QUANTITY", HttpStatus.BAD_REQUEST, message);
    }

    public static BookingException eventNotOpen() {
        return new BookingException("EVENT_NOT_OPEN", HttpStatus.BAD_REQUEST,
                "Sự kiện chưa mở bán.");
    }

    public static BookingException ticketTypeNotFound() {
        return new BookingException("TICKET_TYPE_NOT_FOUND", HttpStatus.NOT_FOUND,
                "Không tìm thấy hạng vé");
    }

    public static BookingException orderNotFound() {
        return new BookingException("ORDER_NOT_FOUND", HttpStatus.NOT_FOUND,
                "Không tìm thấy đơn hàng");
    }

    public static BookingException forbidden() {
        return new BookingException("FORBIDDEN", HttpStatus.FORBIDDEN,
                "Bạn không có quyền truy cập đơn hàng này");
    }

    public static BookingException holdExpired() {
        return new BookingException("HOLD_EXPIRED", HttpStatus.BAD_REQUEST,
                "Phiên đặt vé đã hết hạn.");
    }

    public static BookingException invalidOrderStatus(String message) {
        return new BookingException("INVALID_ORDER_STATUS", HttpStatus.BAD_REQUEST, message);
    }

    public static BookingException ticketBusy() {
        return new BookingException("TICKET_BUSY", HttpStatus.CONFLICT,
                "Hệ thống đang xử lý nhiều yêu cầu. Vui lòng thử lại.");
    }

    public static BookingException unsupportedPaymentMethod() {
        return new BookingException("UNSUPPORTED_PAYMENT_METHOD", HttpStatus.BAD_REQUEST,
                "Phương thức thanh toán không được hỗ trợ.");
    }
}
