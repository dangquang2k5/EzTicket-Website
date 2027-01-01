package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.event.BannerUploadDto;
import huce.fit.ezticket_backend.dto.event.EventDto;
import huce.fit.ezticket_backend.dto.event.EventReq;
import huce.fit.ezticket_backend.dto.inventory.InventorySnapshot;
import huce.fit.ezticket_backend.dto.inventory.EventCard;
import huce.fit.ezticket_backend.dto.inventory.PublicEventResponse;
import huce.fit.ezticket_backend.dto.showing.ShowingDto;
import huce.fit.ezticket_backend.security.Permissions;
import org.springframework.security.core.Authentication;
import huce.fit.ezticket_backend.dto.showing.ShowingReq;
import huce.fit.ezticket_backend.dto.ticket.TierDto;
import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.entity.Category;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.Organizer;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.CategoryRepository;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.EventShowingRepository;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.OrganizerRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import huce.fit.ezticket_backend.service.inventory.InventoryBroadcaster;
import huce.fit.ezticket_backend.service.inventory.InventoryQueryService;
import huce.fit.ezticket_backend.service.storage.CloudinaryStorageService;
import java.math.BigDecimal;
import java.text.Normalizer;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class EventsService {

    private static final Pattern EMAIL_PATTERN = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");

    private record ParsedCreateShowing(LocalDateTime start, LocalDateTime end, ShowingStatus status) {
    }

    private final InventoryQueryService inventoryQueryService;
    private final InventoryBroadcaster inventoryBroadcaster;
    private final EventRepository eventRepository;
    private final EventShowingRepository showingRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final CategoryRepository categoryRepository;
    private final OrganizerRepository organizerRepository;
    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final TicketInventoryLock inventoryLock;
    private final TransactionTemplate transactionTemplate;
    private final TicketTypesService ticketTypesService;
    private final CloudinaryStorageService cloudinaryStorageService;
    private final Clock bookingClock;
    private final ApplicationEventPublisher eventPublisher;

    public BannerUploadDto uploadBanner(MultipartFile file, String folder) {
        return cloudinaryStorageService.uploadImageIfAbsent(file, folder);
    }

    @Transactional(readOnly = true)
    public List<PublicEventResponse> listPublicEvents(int page, int size) {
        return inventoryQueryService.listEvents(page, size);
    }

    public List<EventCard> listCards(int page, int size) {
        return inventoryQueryService.listCards(page, size);
    }

    @Transactional(readOnly = true)
    public PublicEventResponse getBySlug(String slug) {
        return inventoryQueryService.eventBySlug(slug);
    }

    @Transactional(readOnly = true)
    public InventorySnapshot getSnapshot(Long eventId) {
        return inventoryBroadcaster.snapshot(eventId);
    }

    @Transactional(readOnly = true)
    public List<EventDto> listAdminEvents(boolean includeShowings) {
        LocalDateTime now = LocalDateTime.now(bookingClock);
        List<Event> events = eventRepository.findAllByOrderByCreatedAtDescIdDesc();
        if (events.isEmpty()) {
            return List.of();
        }
        List<Long> eventIds = events.stream().map(Event::getId).toList();
        Map<Long, List<ShowingDto>> showingsByEventId = includeShowings
                ? ticketTypesService.mapShowingsBatch(eventIds, now) : Map.of();
        return events.stream()
                .map(e -> toEventDtoWithShowings(e, showingsByEventId.getOrDefault(e.getId(), List.of())))
                .toList();
    }

    @Transactional
    public EventDto createEvent(EventReq req, String creatorEmail, boolean includeShowings) {
        if (req == null || req.getTitle() == null || req.getTitle().isBlank()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "TITLE_REQUIRED", "Tên sự kiện không được để trống");
        }
        if (req.getOrganizerId() == null && (req.getOrganizerName() == null || req.getOrganizerName().isBlank())) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "ORGANIZER_NAME_REQUIRED", "Tên Ban tổ chức không được để trống");
        }
        EventStatus targetStatus = parseEventStatusStrict(req.getStatus());
        List<ParsedCreateShowing> parsedShowings = parseCreateShowings(req);
        boolean hasTiers = hasNonBlankTiers(req.getTicketTypes());

        if (parsedShowings.isEmpty()) {
            if (targetStatus != EventStatus.DRAFT) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "SCHEDULE_REQUIRED",
                        "Sự kiện ở trạng thái " + targetStatus + " phải có ít nhất 1 suất diễn");
            }
            if (hasTiers) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "SCHEDULE_REQUIRED_FOR_TIERS",
                        "Vui lòng thêm ít nhất 1 suất diễn trước khi cấu hình hạng vé");
            }
        } else {
            if (targetStatus == EventStatus.OPEN) {
                LocalDateTime currentTime = LocalDateTime.now(bookingClock);
                if (parsedShowings.stream().anyMatch(s -> !s.start().isAfter(currentTime))) {
                    throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_START_TIME",
                            "Suất diễn phải bắt đầu trong tương lai");
                }
                if (!hasTiers) {
                    throw new AuthException(HttpStatus.BAD_REQUEST, "TIER_REQUIRED",
                            "Cần ít nhất một hạng vé để mở bán");
                }
            }
            validateCreateTiers(req.getTicketTypes(), parsedShowings.size());
        }

        String slug = (req.getSlug() != null && !req.getSlug().isBlank())
                ? slugify(req.getSlug())
                : slugify(req.getTitle());
        while (eventRepository.existsBySlug(slug)) {
            slug = slug + "-" + (System.currentTimeMillis() % 10000);
        }

        Category category = resolveCategory(req.getCategoryId(), req.getCategorySlug(), req.getCategoryName());
        Organizer organizer = resolveOrganizer(
                req.getOrganizerId(),
                req.getOrganizerName(),
                req.getOrganizerLogoUrl(),
                req.getOrganizerDescription(),
                req.getOrganizerContactEmail(),
                req.getOrganizerContactPhone(),
                null,
                false);
        if (organizer == null) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "ORGANIZER_NAME_REQUIRED", "Tên Ban tổ chức không được để trống");
        }
        User creator = creatorEmail != null
                ? userRepository.findByEmail(creatorEmail).orElse(null)
                : null;

        LocalDateTime now = LocalDateTime.now(bookingClock);
        LocalDateTime start = parsedShowings.stream()
                .map(ParsedCreateShowing::start)
                .min(LocalDateTime::compareTo)
                .orElse(null);
        LocalDateTime end = parsedShowings.stream()
                .map(s -> s.end() != null ? s.end() : s.start())
                .max(LocalDateTime::compareTo)
                .orElse(null);

        // Lưu DRAFT trước để tạo EventShowing (trigger PostgreSQL yêu cầu có showing trước khi OPEN)
        Event event = Event.builder()
                .category(category)
                .organizer(organizer)
                .title(req.getTitle().trim())
                .slug(slug)
                .description(req.getDescription())
                .bannerUrl(req.getBannerUrl() != null && !req.getBannerUrl().isBlank() ? req.getBannerUrl().trim() : null)
                .venue(req.getVenue() != null && !req.getVenue().isBlank() ? req.getVenue().trim() : "Đang cập nhật")
                .city(normalizeCity(req.getCity()))
                .address(req.getAddress() != null && !req.getAddress().isBlank() ? req.getAddress().trim() : null)
                .startTime(start)
                .endTime(end)
                .status(EventStatus.DRAFT)
                .createdBy(creator)
                .build();
        event = eventRepository.saveAndFlush(event);

        List<EventShowing> savedShowings = new ArrayList<>();
        for (ParsedCreateShowing spec : parsedShowings) {
            savedShowings.add(showingRepository.saveAndFlush(EventShowing.builder()
                    .event(event)
                    .startTime(spec.start())
                    .endTime(spec.end())
                    .status(spec.status())
                    .build()));
        }

        if (req.getTicketTypes() != null && !savedShowings.isEmpty()) {
            for (TierReq tReq : req.getTicketTypes()) {
                if (tReq == null || tReq.getName() == null || tReq.getName().isBlank()) continue;
                int showingIdx = tReq.getShowingIndex() != null ? tReq.getShowingIndex() : 0;
                EventShowing targetShowing = savedShowings.get(showingIdx);
                String zone = tReq.getZone() != null && !tReq.getZone().isBlank()
                        ? tReq.getZone().trim()
                        : "Khu vực chính";
                String tierDesc = tReq.getDescription() != null && !tReq.getDescription().isBlank()
                        ? tReq.getDescription().trim()
                        : null;
                TicketTypeStatus createTierStatus = ticketTypesService.parseTicketTypeStatusStrict(tReq.getStatus());
                int createTierTotal = tReq.getTotalQuantity() != null ? tReq.getTotalQuantity() : 100;
                if (createTierStatus == TicketTypeStatus.SOLD_OUT && createTierTotal > 0) {
                    throw new AuthException(HttpStatus.BAD_REQUEST, "CANNOT_MARK_SOLD_OUT",
                            "Hạng vé '" + tReq.getName().trim() + "' không thể đặt trạng thái Hết vé (SOLD_OUT) khi vẫn còn vé khả dụng. Vui lòng chọn Tạm đóng bán (CLOSED) nếu muốn ngừng bán.");
                }
                ticketTypeRepository.save(TicketType.builder()
                        .event(event)
                        .showing(targetShowing)
                        .name(tReq.getName().trim())
                        .price(tReq.getPrice() != null ? tReq.getPrice() : BigDecimal.ZERO)
                        .totalQuantity(createTierTotal)
                        .soldQuantity(0)
                        .maxPerOrder(tReq.getMaxPerOrder() != null ? tReq.getMaxPerOrder() : 4)
                        .zone(zone)
                        .description(tierDesc)
                        .status(createTierStatus)
                        .build());
            }
        }

        if (targetStatus != EventStatus.DRAFT) {
            event.setStatus(targetStatus);
            event = eventRepository.saveAndFlush(event);
        }

        eventPublisher.publishEvent(new InventoryChangedEvent(event.getId(), "EVENT_CREATED"));
        return toEventDto(event, now, includeShowings);
    }

    public EventDto updateEvent(Long id, EventReq req, Authentication actor) {
        if (req == null) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Dữ liệu sự kiện không hợp lệ");
        }
        List<Long> tierIdsToLock = List.of();
        if (req.getTicketTypes() != null) {
            tierIdsToLock = transactionTemplate.execute(tx -> {
                if (!eventRepository.existsById(id)) {
                    throw new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại");
                }
                List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(id);
                if (showings.isEmpty()) return List.of();
                List<Long> sIds = showings.stream().map(EventShowing::getId).toList();
                return ticketTypeRepository.findByShowingIdInOrderByIdAsc(sIds).stream()
                        .map(TicketType::getId)
                        .sorted()
                        .toList();
            });
        }
        if (tierIdsToLock != null && !tierIdsToLock.isEmpty()) {
            List<Long> lockIds = tierIdsToLock;
            return inventoryLock.withLocks(lockIds, () -> transactionTemplate.execute(tx -> updateEventInTx(id, req, lockIds, actor)));
        }
        return transactionTemplate.execute(tx -> updateEventInTx(id, req, List.of(), actor));
    }

    private EventDto updateEventInTx(Long id, EventReq req, List<Long> prelockedTierIds, Authentication actor) {
        Event event = eventRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại"));

        Map<Long, TicketType> lockedExistingTiers = new HashMap<>();
        for (Long tid : prelockedTierIds) {
            ticketTypeRepository.findByIdForUpdate(tid).ifPresent(t -> lockedExistingTiers.put(tid, t));
        }

        if (req.getTitle() != null) {
            if (req.getTitle().isBlank()) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "TITLE_REQUIRED", "Tên sự kiện không được để trống");
            }
            event.setTitle(req.getTitle().trim());
        }
        if (req.getSlug() != null && !req.getSlug().isBlank() && !req.getSlug().trim().equals(event.getSlug())) {
            String nextSlug = slugify(req.getSlug());
            if (!nextSlug.equals(event.getSlug()) && eventRepository.existsBySlug(nextSlug)) {
                throw new AuthException(HttpStatus.CONFLICT, "SLUG_EXISTS", "Slug sự kiện đã tồn tại: " + nextSlug);
            }
            event.setSlug(nextSlug);
        }
        if (req.getCategoryId() != null || req.getCategorySlug() != null || req.getCategoryName() != null) {
            event.setCategory(resolveCategory(req.getCategoryId(), req.getCategorySlug(), req.getCategoryName()));
        }
        if (req.getOrganizerName() != null && req.getOrganizerName().isBlank()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "ORGANIZER_NAME_REQUIRED", "Tên Ban tổ chức không được để trống");
        }
        boolean hasOrganizerPayload = req.getOrganizerId() != null
                || req.getOrganizerName() != null
                || req.getOrganizerLogoUrl() != null
                || req.getOrganizerDescription() != null
                || req.getOrganizerContactEmail() != null
                || req.getOrganizerContactPhone() != null;
        if (hasOrganizerPayload) {
            event.setOrganizer(resolveOrganizer(
                    req.getOrganizerId(),
                    req.getOrganizerName(),
                    req.getOrganizerLogoUrl(),
                    req.getOrganizerDescription(),
                    req.getOrganizerContactEmail(),
                    req.getOrganizerContactPhone(),
                    event.getOrganizer(),
                    false));
        }
        if (req.getVenue() != null && !req.getVenue().isBlank()) {
            event.setVenue(req.getVenue().trim());
        }
        if (req.getCity() != null) {
            event.setCity(normalizeCity(req.getCity()));
        }
        if (req.getAddress() != null) {
            event.setAddress(req.getAddress().isBlank() ? null : req.getAddress().trim());
        }
        if (req.getBannerUrl() != null) {
            event.setBannerUrl(req.getBannerUrl().isBlank() ? null : req.getBannerUrl().trim());
        }
        if (req.getDescription() != null) {
            event.setDescription(req.getDescription());
        }

        EventStatus nextStatus = req.getStatus() != null && !req.getStatus().isBlank()
                ? parseEventStatusStrict(req.getStatus())
                : event.getStatus();

        LocalDateTime now = LocalDateTime.now(bookingClock);
        List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(event.getId());

        EventShowing primaryShowing = null;
        if (showings.isEmpty()) {
            boolean hasStartTime = req.getStartTime() != null && !req.getStartTime().isBlank();
            if (hasStartTime) {
                Permissions.require(actor, "showing.create");
                LocalDateTime start = ticketTypesService.parseDateTimeStrictOrDefault(req.getStartTime(), null);
                LocalDateTime end = null;
                if (req.getEndTime() != null && !req.getEndTime().isBlank()) {
                    end = ticketTypesService.parseDateTimeStrictOrDefault(req.getEndTime(), null);
                    if (!end.isAfter(start)) {
                        throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TIME_RANGE", "Thời gian kết thúc phải sau thời gian bắt đầu");
                    }
                }
                primaryShowing = showingRepository.saveAndFlush(EventShowing.builder()
                        .event(event)
                        .startTime(start)
                        .endTime(end)
                        .status(ShowingStatus.OPEN)
                        .build());
                showings = List.of(primaryShowing);
                event.setStartTime(start);
                event.setEndTime(end != null ? end : start);
            } else {
                if (nextStatus != EventStatus.DRAFT) {
                    throw new AuthException(HttpStatus.BAD_REQUEST, "SCHEDULE_REQUIRED",
                            "Sự kiện ở trạng thái " + nextStatus + " phải có ít nhất 1 suất diễn");
                }
                if (hasNonBlankTiers(req.getTicketTypes())) {
                    throw new AuthException(HttpStatus.BAD_REQUEST, "SCHEDULE_REQUIRED_FOR_TIERS",
                            "Vui lòng thêm ít nhất 1 suất diễn trước khi cấu hình hạng vé");
                }
            }
        } else {
            primaryShowing = showings.getFirst();
            if (showings.size() == 1 && (req.getStartTime() != null || req.getEndTime() != null)) {
                Permissions.require(actor, "showing.update");
                LocalDateTime start = ticketTypesService.parseDateTimeStrictOrDefault(req.getStartTime(),
                        event.getStartTime() != null ? event.getStartTime() : now.plusDays(7));
                LocalDateTime end = ticketTypesService.parseDateTimeStrictOrDefault(req.getEndTime(),
                        event.getEndTime() != null ? event.getEndTime() : start.plusHours(4));
                if (!end.isAfter(start)) {
                    if (req.getEndTime() != null && !req.getEndTime().isBlank()) {
                        throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TIME_RANGE", "Thời gian kết thúc phải sau thời gian bắt đầu");
                    }
                    end = start.plusHours(3);
                }
                primaryShowing.setStartTime(start);
                primaryShowing.setEndTime(end);
                showingRepository.saveAndFlush(primaryShowing);
                event.setStartTime(start);
                event.setEndTime(end);
            }
        }

        if (nextStatus == EventStatus.OPEN && event.getStatus() != EventStatus.OPEN) {
            if (showings.stream().noneMatch(s -> s.getStartTime().isAfter(now))) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_START_TIME",
                        "Cần ít nhất một suất diễn trong tương lai để mở bán");
            }
            boolean hasTiers = req.getTicketTypes() == null
                    ? !ticketTypeRepository.findByShowingIdInOrderByIdAsc(
                            showings.stream().map(EventShowing::getId).toList()).isEmpty()
                    : hasNonBlankTiers(req.getTicketTypes());
            if (!hasTiers) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "TIER_REQUIRED",
                        "Cần ít nhất một hạng vé để mở bán");
            }
        }
        if (req.getStatus() != null && !req.getStatus().isBlank()) {
            event.setStatus(nextStatus);
        }
        event = eventRepository.saveAndFlush(event);

        if (req.getTicketTypes() != null && primaryShowing != null) {
            reconcileTicketTypesInTx(event, primaryShowing, req, lockedExistingTiers, now);
        }

        eventPublisher.publishEvent(new InventoryChangedEvent(event.getId(), "EVENT_UPDATED"));
        return toEventDto(event, now, Permissions.has(actor, "showing.read.all"));
    }

    private record ResolvedTierPlan(
            TierReq req,
            TicketType existing,
            EventShowing targetShowing,
            String nextName,
            TicketTypeStatus requestedStatus,
            long held) {
    }

    private void reconcileTicketTypesInTx(
            Event event,
            EventShowing primaryShowing,
            EventReq req,
            Map<Long, TicketType> lockedExistingTiers,
            LocalDateTime now) {
        List<EventShowing> currentShowings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(event.getId());
        Map<Long, EventShowing> showingsById = new HashMap<>();
        for (EventShowing s : currentShowings) {
            showingsById.put(s.getId(), s);
        }

        List<TicketType> allEventTiers = new ArrayList<>();
        Map<Long, TicketType> existingById = new HashMap<>();
        for (EventShowing s : currentShowings) {
            for (TicketType t : ticketTypeRepository.findByShowingIdOrderByIdAsc(s.getId())) {
                TicketType locked = lockedExistingTiers.get(t.getId());
                if (locked == null) {
                    locked = ticketTypeRepository.findByIdForUpdate(t.getId()).orElse(t);
                }
                allEventTiers.add(locked);
                existingById.put(locked.getId(), locked);
            }
        }

        Map<Long, Long> heldByTierId = new HashMap<>();
        if (!allEventTiers.isEmpty()) {
            List<Long> tierIds = allEventTiers.stream().map(TicketType::getId).toList();
            for (Object[] row : orderItemRepository.heldQuantitiesByTicketTypeIds(tierIds, now)) {
                if (row != null && row.length >= 2 && row[0] instanceof Number tid && row[1] instanceof Number held) {
                    heldByTierId.put(tid.longValue(), held.longValue());
                }
            }
        }

        // Phase 1: resolve targets and run all validations & existence checks BEFORE mutating any TicketType
        // so Hibernate auto-flush never persists partial conflicting names prematurely.
        Set<Long> claimedExistingIds = new HashSet<>();
        Set<Long> targetedShowingIds = new HashSet<>();
        if (currentShowings.size() == 1) {
            targetedShowingIds.add(primaryShowing.getId());
        }
        Map<Long, Set<String>> seenNamesByShowing = new HashMap<>();
        List<ResolvedTierPlan> plans = new ArrayList<>();

        for (TierReq tReq : req.getTicketTypes()) {
            if (tReq == null || tReq.getName() == null || tReq.getName().isBlank()) continue;
            TicketTypeStatus requestedStatus = validateTierFields(tReq);
            String nextName = tReq.getName().trim();

            TicketType matched = null;
            if (tReq.getId() != null) {
                TicketType byId = existingById.get(tReq.getId());
                if (byId != null && !claimedExistingIds.contains(byId.getId())) {
                    matched = byId;
                }
            }

            EventShowing targetShowing;
            if (tReq.getShowingId() != null) {
                targetShowing = showingsById.get(tReq.getShowingId());
                if (targetShowing == null) {
                    throw new AuthException(HttpStatus.NOT_FOUND, "SHOWING_NOT_FOUND", "Suất diễn được chọn không thuộc sự kiện này");
                }
            } else {
                targetShowing = matched != null ? matched.getShowing() : primaryShowing;
            }
            targetedShowingIds.add(targetShowing.getId());

            if (matched == null) {
                EventShowing resolvedShowing = targetShowing;
                matched = allEventTiers.stream()
                        .filter(t -> !claimedExistingIds.contains(t.getId())
                                && t.getShowing().getId().equals(resolvedShowing.getId())
                                && t.getName().equalsIgnoreCase(nextName))
                        .findFirst()
                        .orElse(null);
            }

            if (!seenNamesByShowing.computeIfAbsent(targetShowing.getId(), k -> new HashSet<>())
                    .add(nextName.toLowerCase())) {
                throw new AuthException(HttpStatus.CONFLICT, "TIER_NAME_EXISTS",
                        "Trùng tên hạng vé '" + nextName + "' trong cùng một suất diễn");
            }

            long held = 0L;
            if (matched != null) {
                claimedExistingIds.add(matched.getId());
                if (!matched.getShowing().getId().equals(targetShowing.getId())
                        && (matched.getSoldQuantity() > 0 || orderRepository.existsByOrderItemsTicketTypeId(matched.getId()))) {
                    throw new AuthException(HttpStatus.CONFLICT, "TICKET_TYPE_HAS_SALES",
                            "Không thể đổi suất diễn cho hạng vé đã phát sinh giao dịch: " + matched.getName());
                }
                held = heldByTierId.getOrDefault(matched.getId(), 0L);
                if (tReq.getTotalQuantity() != null) {
                    int minAllowed = Math.max(1, Math.toIntExact((long) matched.getSoldQuantity() + held));
                    if (tReq.getTotalQuantity() < minAllowed) {
                        throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TOTAL_QUANTITY",
                                "Hạng vé '" + matched.getName() + "' không thể giảm tổng vé xuống dưới mức đã bán ("
                                        + matched.getSoldQuantity() + ") và đang giữ chỗ (" + held + ")");
                    }
                }
                int nextTotal = tReq.getTotalQuantity() != null ? tReq.getTotalQuantity() : matched.getTotalQuantity();
                if (tReq.getStatus() != null && !tReq.getStatus().isBlank()
                        && requestedStatus == TicketTypeStatus.SOLD_OUT
                        && nextTotal > matched.getSoldQuantity() + held) {
                    throw new AuthException(HttpStatus.BAD_REQUEST, "CANNOT_MARK_SOLD_OUT",
                            "Hạng vé '" + nextName + "' không thể đặt trạng thái Hết vé (SOLD_OUT) khi vẫn còn vé khả dụng ("
                                    + (nextTotal - matched.getSoldQuantity() - held)
                                    + " vé). Vui lòng chọn Tạm đóng bán (CLOSED) nếu muốn ngừng bán.");
                }
            } else {
                int nextTotal = tReq.getTotalQuantity() != null ? tReq.getTotalQuantity() : 100;
                if (requestedStatus == TicketTypeStatus.SOLD_OUT && nextTotal > 0) {
                    throw new AuthException(HttpStatus.BAD_REQUEST, "CANNOT_MARK_SOLD_OUT",
                            "Hạng vé '" + nextName + "' không thể đặt trạng thái Hết vé (SOLD_OUT) khi vẫn còn vé khả dụng. Vui lòng chọn Tạm đóng bán (CLOSED) nếu muốn ngừng bán.");
                }
            }
            plans.add(new ResolvedTierPlan(tReq, matched, targetShowing, nextName, requestedStatus, held));
        }

        boolean reconcileAll = Boolean.TRUE.equals(req.getReconcileAllShowings()) || currentShowings.size() == 1;
        List<TicketType> toDelete = new ArrayList<>();
        List<TicketType> toClose = new ArrayList<>();
        List<TicketType> keptUnclaimed = new ArrayList<>();

        for (TicketType existingTier : allEventTiers) {
            if (claimedExistingIds.contains(existingTier.getId())) continue;
            boolean inScope = reconcileAll || targetedShowingIds.contains(existingTier.getShowing().getId());
            boolean hasSales = existingTier.getSoldQuantity() > 0
                    || orderRepository.existsByOrderItemsTicketTypeId(existingTier.getId());
            if (inScope && !hasSales) {
                toDelete.add(existingTier);
            } else {
                keptUnclaimed.add(existingTier);
                if (inScope && existingTier.getStatus() != TicketTypeStatus.CLOSED) {
                    toClose.add(existingTier);
                }
            }
        }

        for (ResolvedTierPlan plan : plans) {
            for (TicketType kept : keptUnclaimed) {
                if (kept.getShowing().getId().equals(plan.targetShowing().getId())
                        && kept.getName().equalsIgnoreCase(plan.nextName())) {
                    throw new AuthException(HttpStatus.CONFLICT, "TIER_NAME_EXISTS",
                            "Tên hạng vé '" + plan.nextName() + "' đã tồn tại trong suất diễn này");
                }
            }
        }

        // Phase 2: remove deleted tiers and close historical tiers first, flushing deletes so freed names
        // are released in PostgreSQL before any retained tier is renamed or recreated.
        for (TicketType tierToClose : toClose) {
            tierToClose.setStatus(TicketTypeStatus.CLOSED);
            ticketTypeRepository.save(tierToClose);
        }
        if (!toDelete.isEmpty()) {
            ticketTypeRepository.deleteAll(toDelete);
        }
        if (!toClose.isEmpty() || !toDelete.isEmpty()) {
            ticketTypeRepository.flush();
        }

        // Phase 3: park temporary unique names for retained tiers changing name or moving showing
        // so permutations/swaps (e.g. VIP <-> Standard) never hit transient unique-index conflicts.
        List<ResolvedTierPlan> changingIdentity = plans.stream()
                .filter(p -> p.existing() != null
                        && (!p.existing().getShowing().getId().equals(p.targetShowing().getId())
                                || !p.existing().getName().equals(p.nextName())))
                .toList();
        if (!changingIdentity.isEmpty()) {
            String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
            for (ResolvedTierPlan p : changingIdentity) {
                String tmp = "__tmp_" + p.existing().getId() + "_" + suffix;
                p.existing().setName(tmp.length() > 100 ? tmp.substring(0, 100) : tmp);
                ticketTypeRepository.save(p.existing());
            }
            ticketTypeRepository.flush();
        }

        // Phase 4: apply final properties on retained tiers and persist newly added tiers.
        for (ResolvedTierPlan plan : plans) {
            TierReq tReq = plan.req();
            TicketType matched = plan.existing();
            if (matched != null) {
                matched.setShowing(plan.targetShowing());
                matched.setName(plan.nextName());
                if (tReq.getPrice() != null) {
                    matched.setPrice(tReq.getPrice());
                }
                if (tReq.getTotalQuantity() != null) {
                    matched.setTotalQuantity(tReq.getTotalQuantity());
                }
                if (tReq.getMaxPerOrder() != null) {
                    matched.setMaxPerOrder(tReq.getMaxPerOrder());
                }
                if (tReq.getZone() != null) {
                    matched.setZone(tReq.getZone().isBlank() ? "Khu vực chính" : tReq.getZone().trim());
                }
                if (tReq.getDescription() != null) {
                    matched.setDescription(tReq.getDescription().isBlank() ? null : tReq.getDescription().trim());
                }
                if (tReq.getStatus() != null && !tReq.getStatus().isBlank()) {
                    matched.setStatus(plan.requestedStatus());
                } else if (matched.getStatus() == TicketTypeStatus.SOLD_OUT
                        && matched.getTotalQuantity() > matched.getSoldQuantity() + plan.held()) {
                    matched.setStatus(TicketTypeStatus.OPEN);
                }
                ticketTypeRepository.save(matched);
            } else {
                ticketTypeRepository.save(TicketType.builder()
                        .event(event)
                        .showing(plan.targetShowing())
                        .name(plan.nextName())
                        .price(tReq.getPrice() != null ? tReq.getPrice() : BigDecimal.ZERO)
                        .totalQuantity(tReq.getTotalQuantity() != null ? tReq.getTotalQuantity() : 100)
                        .soldQuantity(0)
                        .maxPerOrder(tReq.getMaxPerOrder() != null ? tReq.getMaxPerOrder() : 4)
                        .zone(tReq.getZone() != null && !tReq.getZone().isBlank() ? tReq.getZone().trim() : "Khu vực chính")
                        .description(tReq.getDescription() != null && !tReq.getDescription().isBlank() ? tReq.getDescription().trim() : null)
                        .status(plan.requestedStatus())
                        .build());
            }
        }
        ticketTypeRepository.flush();
    }

    private List<ParsedCreateShowing> parseCreateShowings(EventReq req) {
        List<ParsedCreateShowing> result = new ArrayList<>();
        if (req.getShowings() != null && !req.getShowings().isEmpty()) {
            for (ShowingReq sReq : req.getShowings()) {
                if (sReq == null) continue;
                if (sReq.getStartTime() == null || sReq.getStartTime().isBlank()) {
                    throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_START_TIME",
                            "Thời gian bắt đầu suất diễn không được để trống");
                }
                LocalDateTime start = ticketTypesService.parseDateTimeStrictOrDefault(sReq.getStartTime(), null);
                LocalDateTime end = null;
                if (sReq.getEndTime() != null && !sReq.getEndTime().isBlank()) {
                    end = ticketTypesService.parseDateTimeStrictOrDefault(sReq.getEndTime(), null);
                    if (!end.isAfter(start)) {
                        throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TIME_RANGE",
                                "Thời gian kết thúc suất diễn phải sau thời gian bắt đầu");
                    }
                }
                ShowingStatus status = ticketTypesService.parseShowingStatusStrict(sReq.getStatus());
                result.add(new ParsedCreateShowing(start, end, status));
            }
            return result;
        }
        if (req.getStartTime() != null && !req.getStartTime().isBlank()) {
            LocalDateTime start = ticketTypesService.parseDateTimeStrictOrDefault(req.getStartTime(), null);
            LocalDateTime end = null;
            if (req.getEndTime() != null && !req.getEndTime().isBlank()) {
                end = ticketTypesService.parseDateTimeStrictOrDefault(req.getEndTime(), null);
                if (!end.isAfter(start)) {
                    throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TIME_RANGE",
                            "Thời gian kết thúc phải sau thời gian bắt đầu");
                }
            }
            result.add(new ParsedCreateShowing(start, end, ShowingStatus.OPEN));
        }
        return result;
    }

    private boolean hasNonBlankTiers(List<TierReq> tiers) {
        if (tiers == null || tiers.isEmpty()) return false;
        return tiers.stream().anyMatch(t -> t != null && t.getName() != null && !t.getName().isBlank());
    }

    private void validateCreateTiers(List<TierReq> tiers, int showingCount) {
        if (tiers == null) return;
        Map<Integer, Set<String>> seenNamesByShowing = new HashMap<>();
        for (TierReq tReq : tiers) {
            if (tReq == null || tReq.getName() == null || tReq.getName().isBlank()) continue;
            int showingIdx = tReq.getShowingIndex() != null ? tReq.getShowingIndex() : 0;
            if (showingIdx < 0 || showingIdx >= showingCount) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_SHOWING_INDEX",
                        "Suất diễn được chọn cho hạng vé '" + tReq.getName().trim() + "' không hợp lệ");
            }
            validateTierFields(tReq);
            String trimmed = tReq.getName().trim();
            if (!seenNamesByShowing.computeIfAbsent(showingIdx, k -> new HashSet<>()).add(trimmed.toLowerCase())) {
                throw new AuthException(HttpStatus.CONFLICT, "TIER_NAME_EXISTS",
                        "Trùng tên hạng vé '" + trimmed + "' trong cùng một suất diễn");
            }
        }
    }

    private TicketTypeStatus validateTierFields(TierReq tReq) {
        String label = tReq.getName().trim();
        if (tReq.getPrice() != null && tReq.getPrice().signum() < 0) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_PRICE",
                    "Giá vé của hạng '" + label + "' không được âm");
        }
        if (tReq.getTotalQuantity() != null && tReq.getTotalQuantity() <= 0) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TOTAL_QUANTITY",
                    "Tổng số lượng vé của hạng '" + label + "' phải lớn hơn 0");
        }
        if (tReq.getMaxPerOrder() != null && tReq.getMaxPerOrder() <= 0) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_MAX_PER_ORDER",
                    "Giới hạn vé mỗi đơn của hạng '" + label + "' phải lớn hơn 0");
        }
        return ticketTypesService.parseTicketTypeStatusStrict(tReq.getStatus());
    }

    @Transactional
    public void deleteEvent(Long id) {
        Event event = eventRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại"));
        if (orderRepository.existsByOrderItemsTicketTypeEventId(id)) {
            throw new AuthException(HttpStatus.CONFLICT, "EVENT_HAS_ORDERS", "Không thể xóa sự kiện đã có đơn hàng phát sinh");
        }
        List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(id);
        for (EventShowing s : showings) {
            ticketTypeRepository.deleteAll(ticketTypeRepository.findByShowingIdOrderByIdAsc(s.getId()));
        }
        showingRepository.deleteAll(showings);
        eventRepository.delete(event);
        eventPublisher.publishEvent(new InventoryChangedEvent(id, "EVENT_DELETED"));
    }

    private EventDto toEventDto(Event e, LocalDateTime now, boolean includeShowings) {
        if (!includeShowings) {
            return toEventDtoWithShowings(e, List.of());
        }
        List<ShowingDto> showingDtos = ticketTypesService.mapShowingsBatch(List.of(e.getId()), now)
                .getOrDefault(e.getId(), List.of());
        return toEventDtoWithShowings(e, showingDtos);
    }

    private EventDto toEventDtoWithShowings(Event e, List<ShowingDto> showingDtos) {
        List<TierDto> flatTiers = showingDtos.stream()
                .flatMap(s -> s.getTicketTypes().stream())
                .toList();
        Category cat = e.getCategory();
        Organizer org = e.getOrganizer();
        return EventDto.builder()
                .id(e.getId())
                .title(e.getTitle())
                .slug(e.getSlug())
                .description(e.getDescription() != null ? e.getDescription() : "")
                .bannerUrl(e.getBannerUrl() != null ? e.getBannerUrl() : "")
                .venue(e.getVenue())
                .city(e.getCity() != null ? normalizeCity(e.getCity()) : null)
                .address(e.getAddress() != null ? e.getAddress() : "")
                .startTime(e.getStartTime() != null ? e.getStartTime().toString() : null)
                .endTime(e.getEndTime() != null ? e.getEndTime().toString() : null)
                .status(e.getStatus().name())
                .categoryId(cat != null ? cat.getId() : null)
                .categoryName(cat != null ? cat.getName() : null)
                .categorySlug(cat != null ? cat.getSlug() : null)
                .organizerId(org != null ? org.getId() : null)
                .organizerName(org != null ? org.getName() : null)
                .organizerLogoUrl(org != null ? org.getLogoUrl() : null)
                .organizerDescription(org != null ? org.getDescription() : null)
                .organizerContactEmail(org != null ? org.getContactEmail() : null)
                .organizerContactPhone(org != null ? org.getContactPhone() : null)
                .showings(showingDtos)
                .ticketTypes(flatTiers)
                .build();
    }

    private Organizer resolveOrganizer(
            Long organizerId,
            String organizerName,
            String organizerLogoUrl,
            String organizerDescription,
            String organizerContactEmail,
            String organizerContactPhone,
            Organizer current,
            boolean allowClear) {
        String cleanName = organizerName != null && !organizerName.isBlank() ? organizerName.trim() : null;
        String cleanLogo = organizerLogoUrl != null && !organizerLogoUrl.isBlank() ? organizerLogoUrl.trim() : null;
        String cleanDesc = organizerDescription != null && !organizerDescription.isBlank() ? organizerDescription.trim() : null;
        String cleanEmail = organizerContactEmail != null && !organizerContactEmail.isBlank() ? organizerContactEmail.trim() : null;
        String cleanPhone = organizerContactPhone != null && !organizerContactPhone.isBlank() ? organizerContactPhone.trim() : null;

        if (cleanEmail != null && !EMAIL_PATTERN.matcher(cleanEmail).matches()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_ORGANIZER_EMAIL",
                    "Email liên hệ Ban tổ chức không hợp lệ");
        }

        if (allowClear && organizerName != null && organizerName.isBlank()
                && cleanLogo == null && cleanDesc == null && cleanEmail == null && cleanPhone == null) {
            return null;
        }

        if (organizerId != null) {
            Organizer byId = organizerRepository.findById(organizerId).orElse(current);
            if (byId != null && (cleanName == null || byId.getName().equalsIgnoreCase(cleanName))) {
                if (applyOrganizerUpdates(byId, organizerLogoUrl, cleanLogo, organizerDescription, cleanDesc,
                        organizerContactEmail, cleanEmail, organizerContactPhone, cleanPhone)) {
                    return organizerRepository.save(byId);
                }
                return byId;
            }
        }
        if (cleanName != null) {
            Organizer existing = organizerRepository.findFirstByNameIgnoreCase(cleanName).orElse(null);
            if (existing != null) {
                if (applyOrganizerUpdates(existing, organizerLogoUrl, cleanLogo, organizerDescription, cleanDesc,
                        organizerContactEmail, cleanEmail, organizerContactPhone, cleanPhone)) {
                    return organizerRepository.save(existing);
                }
                return existing;
            }
            return organizerRepository.save(Organizer.builder()
                    .name(cleanName)
                    .logoUrl(cleanLogo)
                    .description(cleanDesc)
                    .contactEmail(cleanEmail)
                    .contactPhone(cleanPhone)
                    .build());
        }
        if (cleanLogo != null || cleanDesc != null || cleanEmail != null || cleanPhone != null) {
            if (current != null) {
                if (applyOrganizerUpdates(current, organizerLogoUrl, cleanLogo, organizerDescription, cleanDesc,
                        organizerContactEmail, cleanEmail, organizerContactPhone, cleanPhone)) {
                    return organizerRepository.save(current);
                }
                return current;
            }
            return organizerRepository.save(Organizer.builder()
                    .name("Ban Tổ Chức EzTicket")
                    .logoUrl(cleanLogo)
                    .description(cleanDesc)
                    .contactEmail(cleanEmail)
                    .contactPhone(cleanPhone)
                    .build());
        }
        return current;
    }

    private boolean applyOrganizerUpdates(
            Organizer target,
            String rawLogo, String cleanLogo,
            String rawDesc, String cleanDesc,
            String rawEmail, String cleanEmail,
            String rawPhone, String cleanPhone) {
        boolean changed = false;
        if (rawLogo != null && !java.util.Objects.equals(target.getLogoUrl(), cleanLogo)) {
            target.setLogoUrl(cleanLogo);
            changed = true;
        }
        if (rawDesc != null && !java.util.Objects.equals(target.getDescription(), cleanDesc)) {
            target.setDescription(cleanDesc);
            changed = true;
        }
        if (rawEmail != null && !java.util.Objects.equals(target.getContactEmail(), cleanEmail)) {
            target.setContactEmail(cleanEmail);
            changed = true;
        }
        if (rawPhone != null && !java.util.Objects.equals(target.getContactPhone(), cleanPhone)) {
            target.setContactPhone(cleanPhone);
            changed = true;
        }
        return changed;
    }

    private Category resolveCategory(Long categoryId, String categorySlug, String categoryName) {
        if (categoryId != null) {
            return categoryRepository.findById(categoryId)
                    .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "CATEGORY_NOT_FOUND",
                            "Danh mục được chọn không tồn tại"));
        }
        List<Category> all = categoryRepository.findAll();
        if (categorySlug != null && !categorySlug.isBlank()) {
            String raw = categorySlug.trim().toLowerCase();
            List<String> candidates = mapAliasCategorySlugs(raw);
            for (String candidate : candidates) {
                for (Category c : all) {
                    if (c.getSlug().equalsIgnoreCase(candidate)) {
                        return c;
                    }
                }
            }
        }
        if (categoryName != null && !categoryName.isBlank()) {
            for (Category c : all) {
                if (c.getName().equalsIgnoreCase(categoryName.trim())) {
                    return c;
                }
            }
        }
        return all.stream().findFirst()
                .orElseThrow(() -> new AuthException(HttpStatus.CONFLICT, "CATEGORY_REQUIRED",
                        "Hãy tạo danh mục trước khi gán danh mục cho sự kiện"));
    }

    private List<String> mapAliasCategorySlugs(String slug) {
        return switch (slug) {
            case "music" -> List.of("am-nhac", "music");
            case "sports" -> List.of("the-thao", "sport", "sports");
            case "workshop" -> List.of("hoi-thao-workshop", "workshop", "cong-nghe");
            case "arts" -> List.of("san-khau-nghe-thuat", "theatersandart", "nghe-thuat", "arts");
            case "tech" -> List.of("cong-nghe", "hoi-thao-workshop", "tech");
            case "other" -> List.of("khac", "other");
            default -> List.of(slug);
        };
    }

    private String normalizeCity(String rawCity) {
        if (rawCity == null || rawCity.isBlank()) return null;
        String trimmed = rawCity.trim();
        return switch (trimmed.toLowerCase()) {
            case "ha noi", "hanoi", "hà nội" -> "Hà Nội";
            case "tp. ho chi minh", "ho chi minh", "hcm", "tp hcm", "tp.hcm", "tp. hồ chí minh", "hồ chí minh" -> "TP. Hồ Chí Minh";
            case "da nang", "danang", "đà nẵng" -> "Đà Nẵng";
            case "can tho", "cantho", "cần thơ" -> "Cần Thơ";
            default -> trimmed;
        };
    }

    private String slugify(String input) {
        String normalized = Normalizer.normalize(input.trim().replace('đ', 'd').replace('Đ', 'd'), Normalizer.Form.NFD)
                .replaceAll("\\p{InCombiningDiacriticalMarks}+", "")
                .toLowerCase()
                .replaceAll("[^a-z0-9]+", "-")
                .replaceAll("^-+|-+$", "");
        return normalized.isBlank() ? "su-kien-" + (System.currentTimeMillis() % 100000) : normalized;
    }

    private EventStatus parseEventStatusStrict(String status) {
        if (status == null || status.isBlank()) return EventStatus.OPEN;
        try {
            return EventStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_STATUS", "Trạng thái sự kiện không hợp lệ: " + status);
        }
    }
}
