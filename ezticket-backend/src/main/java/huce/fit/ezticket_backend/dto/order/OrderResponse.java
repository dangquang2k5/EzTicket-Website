package huce.fit.ezticket_backend.dto.order;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Order snapshot used by GET /orders/{id} and cancel response (API Spec 8.3/8.5). */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class OrderResponse {

    private Long id;
    private String orderCode;
    private String status;
    private String orderStatus;
    private String paymentStatus;
    private String paymentMethod;
    private String paymentRef;
    private String eventTitle;
    private String eventSlug;
    private String venue;
    private String userName;
    private String userEmail;
    private String userPhone;
    private BigDecimal totalAmount;
    private LocalDateTime holdExpiresAt;
    private LocalDateTime paidAt;
    private LocalDateTime createdAt;
    private List<Item> items;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class Item {
        private Long ticketTypeId;
        private String ticketTypeName;
        private Integer quantity;
        private BigDecimal unitPrice;
        private BigDecimal subtotal;
    }
}
