package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.inventory.*;
import huce.fit.ezticket_backend.service.inventory.*;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import java.util.List;

@RestController
@RequestMapping("/api/events")
@RequiredArgsConstructor
public class PublicEventsController {
    private final InventoryQueryService queries;
    private final InventoryBroadcaster broadcasts;

    @GetMapping
    public ResponseEntity<ApiResponse<List<PublicEventResponse>>> list(
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "100") int size) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Danh sách sự kiện", queries.listEvents(page, size)));
    }

    @GetMapping("/by-slug/{slug}")
    public ResponseEntity<ApiResponse<PublicEventResponse>> detail(@PathVariable String slug) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Thông tin sự kiện", queries.eventBySlug(slug)));
    }

    @GetMapping("/{eventId}/inventory")
    public ResponseEntity<ApiResponse<InventorySnapshot>> inventory(@PathVariable Long eventId) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok("Tồn vé hiện tại", broadcasts.snapshot(eventId)));
    }
}
