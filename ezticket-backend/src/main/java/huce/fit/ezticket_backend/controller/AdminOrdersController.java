package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.admin.AdminOrderPageResponse;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.service.admin.AdminOrderQueryService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping({"/api/admin/orders", "/api/v1/admin/orders"})
@RequiredArgsConstructor
public class AdminOrdersController {
    private final AdminOrderQueryService orders;

    @GetMapping
    public ResponseEntity<ApiResponse<AdminOrderPageResponse>> list(
            @RequestParam(required = false) String q, @RequestParam(required = false) String status,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Danh sách đơn hàng", orders.list(q, status, page, size)));
    }
}
