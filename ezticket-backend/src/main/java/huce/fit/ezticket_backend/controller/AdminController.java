package huce.fit.ezticket_backend.controller;

import huce.fit.ezticket_backend.dto.common.ApiResponse;
import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.entity.*;
import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.*;
import huce.fit.ezticket_backend.service.booking.OrderExpiryService;
import huce.fit.ezticket_backend.service.booking.OrderService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.RequiredArgsConstructor;
import lombok.Setter;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Controller dành riêng cho các chức năng Quản trị viên (Admin).
 * Tất cả các endpoints bắt đầu bằng /api/admin/** đều được bảo vệ bởi Guard (hasRole("ADMIN"))
 * trong SecurityConfig. Tài khoản USER thông thường truy cập sẽ bị trả về mã lỗi 403 Forbidden.
 */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final CategoryRepository categoryRepository;
    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final EventRepository eventRepository;
    private final EventShowingRepository showingRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final OrderService orderService;
    private final OrderExpiryService orderExpiryService;

    // ==================== DASHBOARD ====================

    @GetMapping("/dashboard")
    public ResponseEntity<Map<String, Object>> getAdminDashboard(Authentication authentication) {
        return ResponseEntity.ok(Map.of(
                "status", "SUCCESS",
                "message", "Truy cập thành công vào khu vực Quản trị viên!",
                "adminEmail", authentication != null ? authentication.getName() : "Unknown",
                "authorities", authentication != null ? authentication.getAuthorities() : "None"
        ));
    }

    @GetMapping("/stats")
    public ResponseEntity<Map<String, Object>> getSystemStats() {
        long totalCategories = categoryRepository.count();
        long totalUsers = userRepository.count();
        long totalOrders = orderRepository.count();
        long totalEvents = eventRepository.count();
        return ResponseEntity.ok(Map.of(
                "totalCategories", totalCategories,
                "totalUsers", totalUsers,
                "totalOrders", totalOrders,
                "totalEvents", totalEvents,
                "systemStatus", "OPERATIONAL"
        ));
    }

    // ==================== CATEGORIES ====================

    /** GET /api/admin/categories — danh sách tất cả danh mục. */
    @GetMapping("/categories")
    public ResponseEntity<ApiResponse<List<Category>>> listCategories() {
        List<Category> cats = categoryRepository.findAll();
        cats.forEach(c -> c.setEventCount(eventRepository.countByCategoryId(c.getId())));
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách danh mục thành công", cats));
    }

    /** POST /api/admin/categories — tạo danh mục mới. */
    @PostMapping("/categories")
    public ResponseEntity<ApiResponse<Category>> createCategory(
            @Valid @RequestBody CategoryRequest request) {
        if (categoryRepository.existsBySlug(request.getSlug())) {
            throw new AuthException(HttpStatus.CONFLICT, "SLUG_EXISTS", "Slug đã tồn tại: " + request.getSlug());
        }
        if (categoryRepository.existsByName(request.getName())) {
            throw new AuthException(HttpStatus.CONFLICT, "NAME_EXISTS", "Tên danh mục đã tồn tại: " + request.getName());
        }
        Category cat = Category.builder()
                .name(request.getName())
                .slug(request.getSlug())
                .description(request.getDescription())
                .build();
        Category saved = categoryRepository.save(cat);
        saved.setEventCount(0);
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo danh mục thành công", saved));
    }

    /** PUT /api/admin/categories/{id} — cập nhật danh mục. */
    @PutMapping("/categories/{id}")
    public ResponseEntity<ApiResponse<Category>> updateCategory(
            @PathVariable Long id,
            @Valid @RequestBody CategoryRequest request) {
        Category cat = categoryRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND", "Danh mục không tồn tại"));
        // Kiểm tra slug conflict (ngoại trừ chính nó)
        categoryRepository.findAll().stream()
                .filter(c -> !c.getId().equals(id) && c.getSlug().equals(request.getSlug()))
                .findFirst()
                .ifPresent(c -> { throw new AuthException(HttpStatus.CONFLICT, "SLUG_EXISTS", "Slug đã được sử dụng bởi danh mục khác"); });
        cat.setName(request.getName());
        cat.setSlug(request.getSlug());
        cat.setDescription(request.getDescription());
        Category saved = categoryRepository.save(cat);
        saved.setEventCount(eventRepository.countByCategoryId(saved.getId()));
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật danh mục thành công", saved));
    }

    /** DELETE /api/admin/categories/{id} — xóa danh mục. */
    @DeleteMapping("/categories/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteCategory(@PathVariable Long id) {
        Category cat = categoryRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND", "Danh mục không tồn tại"));
        long count = eventRepository.countByCategoryId(id);
        if (count > 0) {
            throw new AuthException(HttpStatus.CONFLICT, "CATEGORY_IN_USE",
                    "Danh mục đang có " + count + " sự kiện sử dụng, không thể xóa");
        }
        categoryRepository.delete(cat);
        return ResponseEntity.ok(ApiResponse.ok("Xóa danh mục thành công", null));
    }

    // ==================== USERS ====================

    /** GET /api/admin/users — danh sách người dùng. */
    @GetMapping("/users")
    public ResponseEntity<ApiResponse<List<User>>> listUsers() {
        List<User> users = userRepository.findAll();
        users.forEach(u -> u.setOrderCount(orderRepository.countByUserId(u.getId())));
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách người dùng thành công", users));
    }

    /** PUT /api/admin/users/{id}/status — khoá/mở khoá tài khoản. */
    @PutMapping("/users/{id}/status")
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateUserStatus(
            @PathVariable Long id,
            @RequestBody Map<String, String> body,
            Authentication authentication) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Người dùng không tồn tại"));
        // Không cho phép khoá chính mình
        if (authentication != null && user.getEmail().equals(authentication.getName())) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "CANNOT_LOCK_SELF", "Không thể thay đổi trạng thái tài khoản của chính mình");
        }
        String statusStr = body.getOrDefault("status", "");
        UserStatus newStatus;
        try {
            newStatus = UserStatus.valueOf(statusStr);
        } catch (IllegalArgumentException e) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_STATUS", "Trạng thái không hợp lệ: " + statusStr);
        }
        user.setStatus(newStatus);
        userRepository.save(user);
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật trạng thái tài khoản thành công",
                Map.of("id", user.getId(), "email", user.getEmail(), "status", newStatus.name())));
    }

    // ==================== ORDERS ====================

    /** GET /api/admin/orders — danh sách toàn bộ đơn hàng cho Admin. */
    @GetMapping("/orders")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<OrderResponse>>> listAllOrders() {
        List<OrderResponse> orders = orderRepository.findAllByOrderByCreatedAtDescIdDesc()
                .stream()
                .map(orderService::toResponse)
                .toList();
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách đơn hàng thành công", orders));
    }

    /** POST /api/admin/orders/{id}/cancel — Admin hủy đơn đang HOLDING. */
    @PostMapping("/orders/{id}/cancel")
    public ResponseEntity<ApiResponse<OrderResponse>> cancelOrderAdmin(
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body,
            Authentication authentication) {
        String reason = body != null ? body.getOrDefault("reason", "Admin hủy đơn") : "Admin hủy đơn";
        String adminEmail = authentication != null ? authentication.getName() : "admin@ezticket.vn";
        OrderResponse response = orderService.cancel(id, adminEmail, true, reason);
        return ResponseEntity.ok(ApiResponse.ok("Đã hủy đơn giữ chỗ thành công", response));
    }

    /** POST /api/admin/orders/expire-holding — Quét và hết hạn các đơn HOLDING quá hạn. */
    @PostMapping("/orders/expire-holding")
    public ResponseEntity<ApiResponse<Map<String, Object>>> expireOverdueOrders() {
        int expiredCount = orderExpiryService.expireOverdueHolds();
        return ResponseEntity.ok(ApiResponse.ok(
                "Đã quét và giải phóng " + expiredCount + " đơn giữ chỗ quá hạn",
                Map.of("expiredCount", expiredCount)
        ));
    }

    /** GET /api/admin/orders/summary — số liệu tổng hợp đơn hàng. */
    @GetMapping("/orders/summary")
    public ResponseEntity<ApiResponse<Map<String, Object>>> getOrdersSummary() {
        List<Order> orders = orderRepository.findAll();
        long paid = orders.stream().filter(o -> o.getStatus().name().equals("PAID")).count();
        long holding = orders.stream().filter(o -> o.getStatus().name().equals("HOLDING")).count();
        long expired = orders.stream().filter(o -> o.getStatus().name().equals("EXPIRED")).count();
        long cancelled = orders.stream().filter(o -> o.getStatus().name().equals("CANCELLED")).count();
        long totalRevenue = orders.stream()
                .filter(o -> o.getStatus().name().equals("PAID"))
                .mapToLong(o -> o.getTotalAmount().longValue())
                .sum();
        return ResponseEntity.ok(ApiResponse.ok("Lấy số liệu đơn hàng thành công", Map.of(
                "total", orders.size(),
                "paid", paid,
                "holding", holding,
                "expired", expired,
                "cancelled", cancelled,
                "totalRevenue", totalRevenue
        )));
    }

    // ==================== EVENTS & TICKET TYPES ====================

    /** GET /api/admin/events — danh sách tất cả sự kiện (kể cả DRAFT/CLOSED/ENDED) cùng hạng vé. */
    @GetMapping("/events")
    @Transactional(readOnly = true)
    public ResponseEntity<ApiResponse<List<Map<String, Object>>>> listAdminEvents() {
        LocalDateTime now = LocalDateTime.now();
        List<Event> events = eventRepository.findAllByOrderByCreatedAtDescIdDesc();
        List<Map<String, Object>> result = events.stream().map(e -> toAdminEventMap(e, now)).toList();
        return ResponseEntity.ok(ApiResponse.ok("Lấy danh sách sự kiện thành công", result));
    }

    /** POST /api/admin/events — tạo sự kiện mới cùng các hạng vé. */
    @PostMapping("/events")
    @Transactional
    public ResponseEntity<ApiResponse<Map<String, Object>>> createAdminEvent(
            @RequestBody AdminEventRequest req,
            Authentication authentication) {
        if (req.getTitle() == null || req.getTitle().isBlank()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "TITLE_REQUIRED", "Tên sự kiện không được để trống");
        }
        String slug = (req.getSlug() != null && !req.getSlug().isBlank())
                ? req.getSlug().trim()
                : req.getTitle().toLowerCase().replaceAll("[^a-z0-9]+", "-");
        if (eventRepository.existsBySlug(slug)) {
            slug = slug + "-" + (System.currentTimeMillis() % 10000);
        }
        Category category = resolveCategory(req.getCategoryId(), req.getCategorySlug(), req.getCategoryName());
        User creator = authentication != null
                ? userRepository.findByEmail(authentication.getName()).orElse(null)
                : null;
        LocalDateTime start = parseDateTime(req.getStartTime(), LocalDateTime.now().plusDays(14));
        LocalDateTime end = parseDateTime(req.getEndTime(), start.plusHours(4));
        if (!end.isAfter(start)) {
            end = start.plusHours(3);
        }

        // Lưu DRAFT trước để tạo EventShowing (PostgreSQL trigger yêu cầu có showing trước khi OPEN)
        Event event = Event.builder()
                .category(category)
                .title(req.getTitle().trim())
                .slug(slug)
                .description(req.getDescription())
                .bannerUrl(req.getBannerUrl())
                .venue(req.getVenue() != null && !req.getVenue().isBlank() ? req.getVenue().trim() : "Đang cập nhật")
                .city(req.getCity() != null && !req.getCity().isBlank() ? req.getCity().trim() : "Hà Nội")
                .address(req.getAddress())
                .startTime(start)
                .endTime(end)
                .status(EventStatus.DRAFT)
                .createdBy(creator)
                .build();
        event = eventRepository.saveAndFlush(event);

        EventShowing showing = showingRepository.saveAndFlush(EventShowing.builder()
                .event(event)
                .startTime(start)
                .endTime(end)
                .status(ShowingStatus.OPEN)
                .build());

        if (req.getTicketTypes() != null) {
            for (AdminTicketTypeRequest tReq : req.getTicketTypes()) {
                if (tReq.getName() == null || tReq.getName().isBlank()) continue;
                ticketTypeRepository.save(TicketType.builder()
                        .event(event)
                        .showing(showing)
                        .name(tReq.getName().trim())
                        .price(tReq.getPrice() != null ? tReq.getPrice() : BigDecimal.ZERO)
                        .totalQuantity(tReq.getTotalQuantity() != null && tReq.getTotalQuantity() > 0 ? tReq.getTotalQuantity() : 100)
                        .soldQuantity(0)
                        .maxPerOrder(tReq.getMaxPerOrder() != null && tReq.getMaxPerOrder() > 0 ? tReq.getMaxPerOrder() : 4)
                        .zone(tReq.getZone() != null ? tReq.getZone() : "Khu vực chính")
                        .description(tReq.getDescription())
                        .status(parseTicketTypeStatus(tReq.getStatus()))
                        .build());
            }
        }

        EventStatus targetStatus = parseEventStatus(req.getStatus());
        if (targetStatus != EventStatus.DRAFT) {
            event.setStatus(targetStatus);
            event = eventRepository.saveAndFlush(event);
        }

        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo sự kiện thành công", toAdminEventMap(event, LocalDateTime.now())));
    }

    /** PUT /api/admin/events/{id} — cập nhật sự kiện và danh sách hạng vé. */
    @PutMapping("/events/{id}")
    @Transactional
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateAdminEvent(
            @PathVariable Long id,
            @RequestBody AdminEventRequest req) {
        Event event = eventRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại"));

        if (req.getTitle() != null && !req.getTitle().isBlank()) {
            event.setTitle(req.getTitle().trim());
        }
        if (req.getSlug() != null && !req.getSlug().isBlank() && !req.getSlug().equals(event.getSlug())) {
            event.setSlug(req.getSlug().trim());
        }
        if (req.getCategoryId() != null || req.getCategorySlug() != null || req.getCategoryName() != null) {
            event.setCategory(resolveCategory(req.getCategoryId(), req.getCategorySlug(), req.getCategoryName()));
        }
        if (req.getVenue() != null && !req.getVenue().isBlank()) {
            event.setVenue(req.getVenue().trim());
        }
        if (req.getCity() != null) {
            event.setCity(req.getCity().trim());
        }
        if (req.getAddress() != null) {
            event.setAddress(req.getAddress());
        }
        if (req.getBannerUrl() != null) {
            event.setBannerUrl(req.getBannerUrl());
        }
        if (req.getDescription() != null) {
            event.setDescription(req.getDescription());
        }

        List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(event.getId());
        LocalDateTime start = parseDateTime(req.getStartTime(),
                event.getStartTime() != null ? event.getStartTime() : LocalDateTime.now().plusDays(7));
        LocalDateTime end = parseDateTime(req.getEndTime(),
                event.getEndTime() != null ? event.getEndTime() : start.plusHours(4));
        if (!end.isAfter(start)) {
            end = start.plusHours(3);
        }

        EventShowing primaryShowing;
        if (showings.isEmpty()) {
            primaryShowing = showingRepository.saveAndFlush(EventShowing.builder()
                    .event(event)
                    .startTime(start)
                    .endTime(end)
                    .status(ShowingStatus.OPEN)
                    .build());
        } else {
            primaryShowing = showings.getFirst();
            primaryShowing.setStartTime(start);
            primaryShowing.setEndTime(end);
            showingRepository.saveAndFlush(primaryShowing);
        }

        event.setStartTime(start);
        event.setEndTime(end);
        if (req.getStatus() != null) {
            event.setStatus(parseEventStatus(req.getStatus()));
        }
        event = eventRepository.saveAndFlush(event);

        if (req.getTicketTypes() != null) {
            List<TicketType> existingTiers = ticketTypeRepository.findByShowingIdOrderByIdAsc(primaryShowing.getId());
            for (AdminTicketTypeRequest tReq : req.getTicketTypes()) {
                if (tReq.getName() == null || tReq.getName().isBlank()) continue;
                TicketType matched = null;
                if (tReq.getId() != null) {
                    matched = existingTiers.stream().filter(t -> t.getId().equals(tReq.getId())).findFirst().orElse(null);
                }
                if (matched == null) {
                    matched = existingTiers.stream().filter(t -> t.getName().equalsIgnoreCase(tReq.getName().trim())).findFirst().orElse(null);
                }
                if (matched != null) {
                    matched.setName(tReq.getName().trim());
                    if (tReq.getPrice() != null) matched.setPrice(tReq.getPrice());
                    if (tReq.getTotalQuantity() != null) {
                        matched.setTotalQuantity(Math.max(matched.getSoldQuantity(), tReq.getTotalQuantity()));
                    }
                    if (tReq.getMaxPerOrder() != null && tReq.getMaxPerOrder() > 0) {
                        matched.setMaxPerOrder(tReq.getMaxPerOrder());
                    }
                    if (tReq.getStatus() != null) {
                        matched.setStatus(parseTicketTypeStatus(tReq.getStatus()));
                    }
                    ticketTypeRepository.save(matched);
                } else {
                    ticketTypeRepository.save(TicketType.builder()
                            .event(event)
                            .showing(primaryShowing)
                            .name(tReq.getName().trim())
                            .price(tReq.getPrice() != null ? tReq.getPrice() : BigDecimal.ZERO)
                            .totalQuantity(tReq.getTotalQuantity() != null && tReq.getTotalQuantity() > 0 ? tReq.getTotalQuantity() : 100)
                            .soldQuantity(0)
                            .maxPerOrder(tReq.getMaxPerOrder() != null && tReq.getMaxPerOrder() > 0 ? tReq.getMaxPerOrder() : 4)
                            .zone(tReq.getZone() != null ? tReq.getZone() : "Khu vực chính")
                            .description(tReq.getDescription())
                            .status(parseTicketTypeStatus(tReq.getStatus()))
                            .build());
                }
            }
        }

        return ResponseEntity.ok(ApiResponse.ok("Cập nhật sự kiện thành công", toAdminEventMap(event, LocalDateTime.now())));
    }

    /** DELETE /api/admin/events/{id} — xóa sự kiện (chỉ khi chưa có đơn hàng). */
    @DeleteMapping("/events/{id}")
    @Transactional
    public ResponseEntity<ApiResponse<Void>> deleteAdminEvent(@PathVariable Long id) {
        Event event = eventRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại"));
        if (orderRepository.existsByOrderItemsTicketTypeEventId(id)) {
            throw new AuthException(HttpStatus.CONFLICT, "EVENT_HAS_ORDERS", "Không thể xóa sự kiện đã có đơn hàng phát sinh");
        }
        List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(id);
        for (EventShowing s : showings) {
            List<TicketType> tiers = ticketTypeRepository.findByShowingIdOrderByIdAsc(s.getId());
            ticketTypeRepository.deleteAll(tiers);
        }
        showingRepository.deleteAll(showings);
        eventRepository.delete(event);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa sự kiện thành công", null));
    }

    /** POST /api/admin/events/{id}/ticket-types — thêm hạng vé mới cho sự kiện. */
    @PostMapping("/events/{id}/ticket-types")
    @Transactional
    public ResponseEntity<ApiResponse<Map<String, Object>>> createTicketType(
            @PathVariable Long id,
            @RequestBody AdminTicketTypeRequest req) {
        Event event = eventRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại"));
        List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(id);
        EventShowing showing = showings.isEmpty()
                ? showingRepository.saveAndFlush(EventShowing.builder()
                        .event(event)
                        .startTime(event.getStartTime() != null ? event.getStartTime() : LocalDateTime.now().plusDays(7))
                        .endTime(event.getEndTime() != null ? event.getEndTime() : LocalDateTime.now().plusDays(7).plusHours(4))
                        .status(ShowingStatus.OPEN)
                        .build())
                : showings.getFirst();
        TicketType saved = ticketTypeRepository.save(TicketType.builder()
                .event(event)
                .showing(showing)
                .name(req.getName() != null ? req.getName().trim() : "Hạng vé mới")
                .price(req.getPrice() != null ? req.getPrice() : BigDecimal.ZERO)
                .totalQuantity(req.getTotalQuantity() != null && req.getTotalQuantity() > 0 ? req.getTotalQuantity() : 100)
                .soldQuantity(0)
                .maxPerOrder(req.getMaxPerOrder() != null && req.getMaxPerOrder() > 0 ? req.getMaxPerOrder() : 4)
                .zone(req.getZone() != null ? req.getZone() : "Khu vực chính")
                .description(req.getDescription())
                .status(parseTicketTypeStatus(req.getStatus()))
                .build());
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ApiResponse.ok("Tạo hạng vé thành công", toTicketTypeMap(saved, LocalDateTime.now())));
    }

    /** PUT /api/admin/ticket-types/{id} — cập nhật hạng vé. */
    @PutMapping("/ticket-types/{id}")
    @Transactional
    public ResponseEntity<ApiResponse<Map<String, Object>>> updateTicketType(
            @PathVariable Long id,
            @RequestBody AdminTicketTypeRequest req) {
        TicketType tier = ticketTypeRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "TICKET_TYPE_NOT_FOUND", "Hạng vé không tồn tại"));
        if (req.getName() != null && !req.getName().isBlank()) {
            tier.setName(req.getName().trim());
        }
        if (req.getPrice() != null) {
            tier.setPrice(req.getPrice());
        }
        if (req.getTotalQuantity() != null) {
            if (req.getTotalQuantity() < tier.getSoldQuantity()) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TOTAL_QUANTITY",
                        "Tổng số vé không được nhỏ hơn số lượng vé đã bán (" + tier.getSoldQuantity() + ")");
            }
            tier.setTotalQuantity(req.getTotalQuantity());
        }
        if (req.getMaxPerOrder() != null && req.getMaxPerOrder() > 0) {
            tier.setMaxPerOrder(req.getMaxPerOrder());
        }
        if (req.getStatus() != null) {
            tier.setStatus(parseTicketTypeStatus(req.getStatus()));
        }
        TicketType saved = ticketTypeRepository.save(tier);
        return ResponseEntity.ok(ApiResponse.ok("Cập nhật hạng vé thành công", toTicketTypeMap(saved, LocalDateTime.now())));
    }

    /** DELETE /api/admin/ticket-types/{id} — xóa hạng vé (chỉ khi chưa bán vé). */
    @DeleteMapping("/ticket-types/{id}")
    @Transactional
    public ResponseEntity<ApiResponse<Void>> deleteTicketType(@PathVariable Long id) {
        TicketType tier = ticketTypeRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "TICKET_TYPE_NOT_FOUND", "Hạng vé không tồn tại"));
        if (tier.getSoldQuantity() > 0 || orderRepository.existsByOrderItemsTicketTypeId(id)) {
            throw new AuthException(HttpStatus.CONFLICT, "TICKET_TYPE_HAS_SALES", "Không thể xóa hạng vé đã phát sinh giao dịch");
        }
        ticketTypeRepository.delete(tier);
        return ResponseEntity.ok(ApiResponse.ok("Đã xóa hạng vé thành công", null));
    }

    private Map<String, Object> toAdminEventMap(Event e, LocalDateTime now) {
        List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(e.getId());
        List<Map<String, Object>> tierMaps = new ArrayList<>();
        for (EventShowing s : showings) {
            for (TicketType t : ticketTypeRepository.findByShowingIdOrderByIdAsc(s.getId())) {
                tierMaps.add(toTicketTypeMap(t, now));
            }
        }
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("id", e.getId());
        map.put("title", e.getTitle());
        map.put("slug", e.getSlug());
        map.put("description", e.getDescription() != null ? e.getDescription() : "");
        map.put("bannerUrl", e.getBannerUrl() != null ? e.getBannerUrl() : "");
        map.put("venue", e.getVenue());
        map.put("city", e.getCity() != null ? e.getCity() : "Hà Nội");
        map.put("address", e.getAddress() != null ? e.getAddress() : e.getVenue());
        map.put("startTime", e.getStartTime() != null ? e.getStartTime().toString() : null);
        map.put("endTime", e.getEndTime() != null ? e.getEndTime().toString() : null);
        map.put("status", e.getStatus().name());
        if (e.getCategory() != null) {
            map.put("categoryId", e.getCategory().getId());
            map.put("categoryName", e.getCategory().getName());
            map.put("categorySlug", e.getCategory().getSlug());
        }
        map.put("ticketTypes", tierMaps);
        return map;
    }

    private Map<String, Object> toTicketTypeMap(TicketType t, LocalDateTime now) {
        long held = orderItemRepository.heldQuantity(t.getId(), now);
        long available = Math.max(0, (long) t.getTotalQuantity() - t.getSoldQuantity() - held);
        Map<String, Object> tm = new LinkedHashMap<>();
        tm.put("id", t.getId());
        tm.put("showingId", t.getShowing() != null ? t.getShowing().getId() : null);
        tm.put("name", t.getName());
        tm.put("price", t.getPrice());
        tm.put("totalQuantity", t.getTotalQuantity());
        tm.put("soldQuantity", t.getSoldQuantity());
        tm.put("heldQuantity", held);
        tm.put("availableQuantity", available);
        tm.put("maxPerOrder", t.getMaxPerOrder() != null ? t.getMaxPerOrder() : 4);
        tm.put("zone", t.getZone() != null ? t.getZone() : "");
        tm.put("description", t.getDescription() != null ? t.getDescription() : "");
        tm.put("status", t.getStatus().name());
        return tm;
    }

    private Category resolveCategory(Long categoryId, String categorySlug, String categoryName) {
        if (categoryId != null) {
            return categoryRepository.findById(categoryId)
                    .orElseGet(() -> categoryRepository.findAll().stream().findFirst().orElseThrow());
        }
        List<Category> all = categoryRepository.findAll();
        if (categorySlug != null && !categorySlug.isBlank()) {
            for (Category c : all) {
                if (c.getSlug().equalsIgnoreCase(categorySlug) || c.getSlug().contains(categorySlug)) {
                    return c;
                }
            }
        }
        if (categoryName != null && !categoryName.isBlank()) {
            for (Category c : all) {
                if (c.getName().equalsIgnoreCase(categoryName)) {
                    return c;
                }
            }
        }
        return all.stream().findFirst()
                .orElseGet(() -> categoryRepository.save(Category.builder()
                        .name("Âm nhạc")
                        .slug("am-nhac")
                        .description("Danh mục mặc định")
                        .build()));
    }

    private LocalDateTime parseDateTime(String raw, LocalDateTime fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        try {
            String normalized = raw.trim().replace(" ", "T");
            if (normalized.length() == 16) normalized = normalized + ":00";
            if (normalized.contains("+") || normalized.endsWith("Z")) {
                return java.time.OffsetDateTime.parse(normalized).toLocalDateTime();
            }
            return LocalDateTime.parse(normalized);
        } catch (Exception e) {
            return fallback;
        }
    }

    private EventStatus parseEventStatus(String status) {
        if (status == null || status.isBlank()) return EventStatus.OPEN;
        try {
            return EventStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return EventStatus.OPEN;
        }
    }

    private TicketTypeStatus parseTicketTypeStatus(String status) {
        if (status == null || status.isBlank()) return TicketTypeStatus.OPEN;
        try {
            return TicketTypeStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            return TicketTypeStatus.OPEN;
        }
    }

    // ==================== DTOs ====================

    @Getter
    @Setter
    public static class CategoryRequest {
        @NotBlank(message = "Tên danh mục không được trống")
        @Size(max = 100)
        private String name;

        @NotBlank(message = "Slug không được trống")
        @Size(max = 150)
        private String slug;

        @Size(max = 2000)
        private String description;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AdminEventRequest {
        private String title;
        private String slug;
        private Long categoryId;
        private String categorySlug;
        private String categoryName;
        private String description;
        private String bannerUrl;
        private String venue;
        private String city;
        private String address;
        private String startTime;
        private String endTime;
        private String status;
        private List<AdminTicketTypeRequest> ticketTypes;
    }

    @Getter
    @Setter
    @NoArgsConstructor
    @AllArgsConstructor
    @Builder
    public static class AdminTicketTypeRequest {
        private Long id;
        private String name;
        private BigDecimal price;
        private Integer totalQuantity;
        private Integer maxPerOrder;
        private String zone;
        private String description;
        private String status;
    }
}
