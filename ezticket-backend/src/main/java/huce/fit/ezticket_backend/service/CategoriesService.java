package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.category.CategoryDto;
import huce.fit.ezticket_backend.dto.category.CategoryReq;
import huce.fit.ezticket_backend.entity.Category;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.CategoryRepository;
import huce.fit.ezticket_backend.repository.EventRepository;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CategoriesService {

    private final CategoryRepository categoryRepository;
    private final EventRepository eventRepository;
    private final org.springframework.context.ApplicationEventPublisher publisher;

    @Transactional
    public CategoryDto setActive(Long id, boolean active) {
        Category category = categoryRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND", "Danh mục không tồn tại"));
        if (category.isActive() != active) {
            category.setActive(active);
            categoryRepository.saveAndFlush(category);
            publisher.publishEvent(new huce.fit.ezticket_backend.event.InventoryChangedEvent(
                    eventRepository.findIdsByCategoryId(id), active ? "CATEGORY_ENABLED" : "CATEGORY_DISABLED"));
        }
        return toDto(category);
    }

    @Transactional(readOnly = true)
    public List<CategoryDto> listCategories() {
        return listCategories(false);
    }

    @Transactional(readOnly = true)
    public List<CategoryDto> listPublicCategories() {
        return listCategories(true);
    }

    private List<CategoryDto> listCategories(boolean publicOnly) {
        List<Category> categories = categoryRepository.findAllByOrderByCreatedAtDescIdDesc();
        if (categories.isEmpty()) {
            return List.of();
        }
        Map<Long, Long> countsByCatId = new HashMap<>();
        var counts = publicOnly ? eventRepository.countPublicEventsGroupedByCategoryId()
                : eventRepository.countEventsGroupedByCategoryId();
        for (Object[] row : counts) {
            if (row != null && row.length >= 2 && row[0] instanceof Number idNum && row[1] instanceof Number cntNum) {
                countsByCatId.put(idNum.longValue(), cntNum.longValue());
            }
        }
        return categories.stream()
                .filter(cat -> !publicOnly || cat.isActive())
                .map(cat -> toDto(cat, countsByCatId.getOrDefault(cat.getId(), 0L)))
                .toList();
    }

    @Transactional(readOnly = true)
    public CategoryDto getPublicCategory(Long id) {
        Category cat = categoryRepository.findById(id).filter(Category::isActive)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND", "Danh mục không tồn tại"));
        return toDto(cat, eventRepository.countByCategoryIdAndStatusNot(id, EventStatus.DRAFT));
    }

    @Transactional(readOnly = true)
    public CategoryDto getCategory(Long id) {
        Category cat = categoryRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND", "Danh mục không tồn tại"));
        return toDto(cat);
    }

    @Transactional
    public CategoryDto createCategory(CategoryReq req) {
        validateReq(req);
        String name = req.getName().trim();
        String slug = req.getSlug().trim();
        if (categoryRepository.existsBySlug(slug)) {
            throw new AuthException(HttpStatus.CONFLICT, "SLUG_EXISTS", "Slug đã tồn tại: " + slug);
        }
        if (categoryRepository.existsByName(name)) {
            throw new AuthException(HttpStatus.CONFLICT, "NAME_EXISTS", "Tên danh mục đã tồn tại: " + name);
        }
        Category saved = categoryRepository.save(Category.builder()
                .name(name)
                .slug(slug)
                .description(req.getDescription())
                .build());
        return toDto(saved, 0L);
    }

    @Transactional
    public CategoryDto updateCategory(Long id, CategoryReq req) {
        validateReq(req);
        String name = req.getName().trim();
        String slug = req.getSlug().trim();
        Category cat = categoryRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND", "Danh mục không tồn tại"));
        List<Category> others = categoryRepository.findAll().stream()
                .filter(c -> !c.getId().equals(id))
                .toList();
        if (others.stream().anyMatch(c -> c.getSlug().equalsIgnoreCase(slug))) {
            throw new AuthException(HttpStatus.CONFLICT, "SLUG_EXISTS", "Slug đã được sử dụng bởi danh mục khác");
        }
        if (others.stream().anyMatch(c -> c.getName().equalsIgnoreCase(name))) {
            throw new AuthException(HttpStatus.CONFLICT, "NAME_EXISTS", "Tên danh mục đã được sử dụng bởi danh mục khác");
        }
        cat.setName(name);
        cat.setSlug(slug);
        cat.setDescription(req.getDescription());
        Category saved = categoryRepository.save(cat);
        return toDto(saved);
    }

    @Transactional
    public void deleteCategory(Long id) {
        Category cat = categoryRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND", "Danh mục không tồn tại"));
        long count = eventRepository.countByCategoryId(id);
        if (count > 0) {
            throw new AuthException(HttpStatus.CONFLICT, "CATEGORY_IN_USE",
                    "Danh mục đang có " + count + " sự kiện sử dụng, không thể xóa");
        }
        categoryRepository.delete(cat);
    }

    private void validateReq(CategoryReq req) {
        if (req == null || req.getName() == null || req.getName().isBlank()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_NAME", "Tên danh mục không được để trống");
        }
        if (req.getSlug() == null || req.getSlug().isBlank()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_SLUG", "Slug danh mục không được để trống");
        }
    }

    private CategoryDto toDto(Category cat) {
        return toDto(cat, eventRepository.countByCategoryId(cat.getId()));
    }

    private CategoryDto toDto(Category cat, long eventCount) {
        return CategoryDto.builder()
                .id(cat.getId())
                .active(cat.isActive())
                .name(cat.getName())
                .slug(cat.getSlug())
                .description(cat.getDescription())
                .eventCount(eventCount)
                .createdAt(cat.getCreatedAt())
                .updatedAt(cat.getUpdatedAt())
                .build();
    }
}
