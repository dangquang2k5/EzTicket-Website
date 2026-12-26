package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.config.ApiStatus;
import huce.fit.ezticket_backend.dto.category.CategoryDto;
import huce.fit.ezticket_backend.dto.category.CategoryReq;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.service.CategoriesService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@Tag(name = "Danh mục")
@RestController
@RequestMapping(produces = MediaType.APPLICATION_JSON_VALUE)
@RequiredArgsConstructor
public class CategoriesController {

    private final CategoriesService categoriesService;

    @Operation(summary = "Liệt kê danh mục",
            description = "Đường dẫn /api/admin/categories dành cho ADMIN. Khách dùng /api/categories.")
    @GetMapping("/api/categories")
    public ResponseEntity<ApiResponse<List<CategoryDto>>> list() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách danh mục thành công", categoriesService.listPublicCategories()));
    }

    @Operation(summary = "Xem chi tiết danh mục",
            description = "Tra cứu theo ID. Đường dẫn có /admin/ yêu cầu vai trò ADMIN.")
    @ApiStatus(errors = {400, 404})
    @GetMapping("/api/categories/{id}")
    public ResponseEntity<ApiResponse<CategoryDto>> getById(@PathVariable Long id) {
        var category = categoriesService.getPublicCategory(id);
        return ResponseEntity.ok(ApiResponse.ok("Lấy chi tiết danh mục thành công", category));
    }

    @GetMapping("/api/admin/categories")
    public ResponseEntity<ApiResponse<List<CategoryDto>>> listAdmin() {
        return ResponseEntity.ok(ApiResponse.ok("Danh sách danh mục", categoriesService.listCategories()));
    }

    @GetMapping("/api/admin/categories/{id}")
    public ResponseEntity<ApiResponse<CategoryDto>> adminDetail(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok("Chi tiết danh mục", categoriesService.getCategory(id)));
    }

    public record Visibility(@jakarta.validation.constraints.NotNull Boolean active) {}

    @PutMapping("/api/admin/categories/{id}/visibility")
    @PreAuthorize("hasAuthority('category.update')")
    @Operation(summary = "Bật hoặc tắt danh mục mà không thay đổi trạng thái sự kiện")
    @ApiStatus(errors = {400, 404})
    public ResponseEntity<ApiResponse<CategoryDto>> visibility(@PathVariable Long id,
            @Valid @RequestBody Visibility request) {
        return ResponseEntity.ok(ApiResponse.ok("Đã cập nhật danh mục", categoriesService.setActive(id, request.active())));
    }

    @Operation(summary = "Tạo danh mục",
            description = "ADMIN cần quyền category.create. Tên và slug phải duy nhất.")
    @ApiStatus(success = 201, errors = {400, 409})
    @PostMapping("/api/admin/categories")
    @PreAuthorize("hasAuthority('category.create')")
    public ResponseEntity<ApiResponse<CategoryDto>> create(@Valid @RequestBody CategoryReq req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo danh mục thành công", categoriesService.createCategory(req)));
    }

    @Operation(summary = "Cập nhật danh mục",
            description = "ADMIN cần quyền category.update.")
    @ApiStatus(errors = {400, 404, 409})
    @PutMapping("/api/admin/categories/{id}")
    @PreAuthorize("hasAuthority('category.update')")
    public ResponseEntity<ApiResponse<CategoryDto>> update(
            @PathVariable Long id,
            @Valid @RequestBody CategoryReq req) {
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật danh mục thành công", categoriesService.updateCategory(id, req)));
    }

    @Operation(summary = "Xóa danh mục",
            description = "ADMIN cần quyền category.delete. Mã CATEGORY_IN_USE cho biết danh mục đang được sử dụng.")
    @ApiStatus(errors = {400, 404, 409})
    @DeleteMapping("/api/admin/categories/{id}")
    @PreAuthorize("hasAuthority('category.delete')")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        categoriesService.deleteCategory(id);
        return ResponseEntity.ok(ApiResponse.ok("Xóa danh mục thành công", null));
    }
}
