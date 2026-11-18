package huce.fit.ezticket_backend.dto.payment;

import java.util.List;

/**
 * Thông tin người nhận vé và danh sách tên người tham dự từng vé từ Bước 2 trang đặt vé (H-10).
 */
public record CheckoutDetailsRequest(
        String buyerName,
        String buyerEmail,
        String buyerPhone,
        String buyerAddress,
        List<String> holderNames
) {
}
