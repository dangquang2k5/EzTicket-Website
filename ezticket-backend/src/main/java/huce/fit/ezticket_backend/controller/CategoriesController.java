package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.category.CategoryDto;
import huce.fit.ezticket_backend.dto.category.CategoryReq;
import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.service.CategoriesService;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequiredArgsConstructor
public class CategoriesController {

    private final CategoriesService categoriesService;

    @GetMapping({"/api/categories", "/api/admin/categories"})
    public ResponseEntity<ApiResponse<List<CategoryDto>>> list() {
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách danh mục thành công", categoriesService.listCategories()));
    }

    @GetMapping({"/api/categories/{id}", "/api/admin/categories/{id}"})
    public ResponseEntity<ApiResponse<CategoryDto>> getById(@PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.ok("Lấy chi tiết danh mục thành công", categoriesService.getCategory(id)));
    }

    @PostMapping("/api/admin/categories")
    @PreAuthorize("hasAuthority('category.create')")
    public ResponseEntity<ApiResponse<CategoryDto>> create(@Valid @RequestBody CategoryReq req) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo danh mục thành công", categoriesService.createCategory(req)));
    }

    @PutMapping("/api/admin/categories/{id}")
    @PreAuthorize("hasAuthority('category.update')")
    public ResponseEntity<ApiResponse<CategoryDto>> update(
            @PathVariable Long id,
            @Valid @RequestBody CategoryReq req) {
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật danh mục thành công", categoriesService.updateCategory(id, req)));
    }

    @DeleteMapping("/api/admin/categories/{id}")
    @PreAuthorize("hasAuthority('category.delete')")
    public ResponseEntity<ApiResponse<Void>> delete(@PathVariable Long id) {
        categoriesService.deleteCategory(id);
        return ResponseEntity.ok(ApiResponse.ok("Xóa danh mục thành công", null));
    }
}
