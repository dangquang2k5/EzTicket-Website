package huce.fit.ezticket_backend.dto.order;

import io.swagger.v3.oas.annotations.media.Schema;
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
    @Schema(nullable = true)
    private String paymentMethod;
    @Schema(nullable = true)
    private String paymentRef;
    @Schema(nullable = true)
    private String eventTitle;
    @Schema(nullable = true)
    private String eventSlug;
    @Schema(nullable = true)
    private String venue;
    @Schema(nullable = true)
    private String userName;
    @Schema(nullable = true)
    private String userEmail;
    @Schema(nullable = true)
    private String userPhone;
    private BigDecimal totalAmount;
    @Schema(nullable = true)
    private LocalDateTime holdExpiresAt;
    @Schema(nullable = true)
    private LocalDateTime paidAt;
    private LocalDateTime createdAt;
    private List<Item> items;

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    @Schema(name = "OrderItem")
    public static class Item {
        private Long ticketTypeId;
        private String ticketTypeName;
        private Integer quantity;
        private BigDecimal unitPrice;
        private BigDecimal subtotal;
    }
}
