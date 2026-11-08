package huce.fit.ezticket_backend.exception;

import lombok.Getter;
import org.springframework.http.HttpStatus;

@Getter
public class BookingException extends RuntimeException {
    private final HttpStatus httpStatus;
    private final String errorCode;

    public BookingException(HttpStatus status, String code, String message) {
        super(message);
        this.httpStatus = status;
        this.errorCode = code;
    }

    public BookingException(String code, HttpStatus status, String message) {
        super(message);
        this.errorCode = code;
        this.httpStatus = status;
    }

    public static BookingException busy() {
        return new BookingException(HttpStatus.CONFLICT, "TICKET_BUSY", "Vé đang được xử lý bởi giao dịch khác. Vui lòng thử lại.");
    }
    public static BookingException ticketBusy() {
        return busy();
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
    public static BookingException invalidQuantity(String message) {
        return new BookingException(HttpStatus.BAD_REQUEST, "INVALID_QUANTITY", message);
    }
    public static BookingException eventNotOpen() {
        return new BookingException(HttpStatus.BAD_REQUEST, "EVENT_NOT_OPEN", "Sự kiện chưa mở bán.");
    }
    public static BookingException ticketTypeNotFound() {
        return new BookingException(HttpStatus.NOT_FOUND, "TICKET_TYPE_NOT_FOUND", "Không tìm thấy hạng vé");
    }
    public static BookingException orderNotFound() {
        return new BookingException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Không tìm thấy đơn hàng");
    }
    public static BookingException forbidden() {
        return new BookingException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Bạn không có quyền truy cập đơn hàng này");
    }
    public static BookingException holdExpired() {
        return new BookingException(HttpStatus.BAD_REQUEST, "HOLD_EXPIRED", "Phiên đặt vé đã hết hạn.");
    }
    public static BookingException invalidOrderStatus(String message) {
        return new BookingException(HttpStatus.BAD_REQUEST, "INVALID_ORDER_STATUS", message);
    }
    public static BookingException unsupportedPaymentMethod() {
        return new BookingException(HttpStatus.BAD_REQUEST, "UNSUPPORTED_PAYMENT_METHOD", "Phương thức thanh toán không được hỗ trợ.");
    }
}
