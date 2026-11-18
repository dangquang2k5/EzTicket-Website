package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.event.BannerUploadDto;
import huce.fit.ezticket_backend.dto.event.EventDto;
import huce.fit.ezticket_backend.dto.event.EventReq;
import huce.fit.ezticket_backend.dto.inventory.InventorySnapshot;
import huce.fit.ezticket_backend.dto.inventory.PublicEventResponse;
import huce.fit.ezticket_backend.dto.showing.ShowingDto;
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

    @Transactional(readOnly = true)
    public PublicEventResponse getBySlug(String slug) {
        return inventoryQueryService.eventBySlug(slug);
    }

    @Transactional(readOnly = true)
    public InventorySnapshot getSnapshot(Long eventId) {
        return inventoryBroadcaster.snapshot(eventId);
    }

    @Transactional(readOnly = true)
    public List<EventDto> listAdminEvents() {
        LocalDateTime now = LocalDateTime.now(bookingClock);
        List<Event> events = eventRepository.findAllByOrderByCreatedAtDescIdDesc();
        if (events.isEmpty()) {
            return List.of();
        }
        List<Long> eventIds = events.stream().map(Event::getId).toList();
        Map<Long, List<ShowingDto>> showingsByEventId = ticketTypesService.mapShowingsBatch(eventIds, now);
        return events.stream()
                .map(e -> toEventDtoWithShowings(e, showingsByEventId.getOrDefault(e.getId(), List.of())))
                .toList();
    }

    @Transactional
    public EventDto createEvent(EventReq req, String creatorEmail) {
        if (req == null || req.getTitle() == null || req.getTitle().isBlank()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "TITLE_REQUIRED", "Tên sự kiện không được để trống");
        }
        EventStatus targetStatus = parseEventStatusStrict(req.getStatus());
        validateIncomingTiers(req.getTicketTypes(), null);

        String slug = (req.getSlug() != null && !req.getSlug().isBlank())
                ? slugify(req.getSlug())
                : slugify(req.getTitle());
        while (eventRepository.existsBySlug(slug)) {
            slug = slug + "-" + (System.currentTimeMillis() % 10000);
        }

        Category category = resolveCategory(req.getCategoryId(), req.getCategorySlug(), req.getCategoryName());
        Organizer organizer = resolveOrganizer(req.getOrganizerId(), req.getOrganizerName(), req.getOrganizerLogoUrl(), null);
        User creator = creatorEmail != null
                ? userRepository.findByEmail(creatorEmail).orElse(null)
                : null;

        LocalDateTime now = LocalDateTime.now(bookingClock);
        LocalDateTime start = ticketTypesService.parseDateTimeStrictOrDefault(req.getStartTime(), now.plusDays(14));
        LocalDateTime end = ticketTypesService.parseDateTimeStrictOrDefault(req.getEndTime(), start.plusHours(4));
        if (!end.isAfter(start)) {
            if (req.getEndTime() != null && !req.getEndTime().isBlank()) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TIME_RANGE", "Thời gian kết thúc phải sau thời gian bắt đầu");
            }
            end = start.plusHours(3);
        }

        // Lưu DRAFT trước để tạo EventShowing (trigger PostgreSQL yêu cầu có showing trước khi OPEN)
        Event event = Event.builder()
                .category(category)
                .organizer(organizer)
                .title(req.getTitle().trim())
                .slug(slug)
                .description(req.getDescription())
                .bannerUrl(req.getBannerUrl())
                .venue(req.getVenue() != null && !req.getVenue().isBlank() ? req.getVenue().trim() : "Đang cập nhật")
                .city(normalizeCity(req.getCity()))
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
            for (TierReq tReq : req.getTicketTypes()) {
                if (tReq.getName() == null || tReq.getName().isBlank()) continue;
                ticketTypeRepository.save(TicketType.builder()
                        .event(event)
                        .showing(showing)
                        .name(tReq.getName().trim())
                        .price(tReq.getPrice() != null ? tReq.getPrice() : BigDecimal.ZERO)
                        .totalQuantity(tReq.getTotalQuantity() != null ? tReq.getTotalQuantity() : 100)
                        .soldQuantity(0)
                        .maxPerOrder(tReq.getMaxPerOrder() != null ? tReq.getMaxPerOrder() : 4)
                        .zone(tReq.getZone() != null ? tReq.getZone() : "Khu vực chính")
                        .description(tReq.getDescription())
                        .status(ticketTypesService.parseTicketTypeStatusStrict(tReq.getStatus()))
                        .build());
            }
        }

        if (targetStatus != EventStatus.DRAFT) {
            event.setStatus(targetStatus);
            event = eventRepository.saveAndFlush(event);
        }

        eventPublisher.publishEvent(new InventoryChangedEvent(event.getId(), "EVENT_CREATED"));
        return toEventDto(event, now);
    }

    public EventDto updateEvent(Long id, EventReq req) {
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
            return inventoryLock.withLocks(lockIds, () -> transactionTemplate.execute(tx -> updateEventInTx(id, req, lockIds)));
        }
        return transactionTemplate.execute(tx -> updateEventInTx(id, req, List.of()));
    }

    private EventDto updateEventInTx(Long id, EventReq req, List<Long> prelockedTierIds) {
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
        if (req.getOrganizerId() != null || (req.getOrganizerName() != null && !req.getOrganizerName().isBlank())
                || (req.getOrganizerLogoUrl() != null && !req.getOrganizerLogoUrl().isBlank())) {
            event.setOrganizer(resolveOrganizer(req.getOrganizerId(), req.getOrganizerName(), req.getOrganizerLogoUrl(), event.getOrganizer()));
        }
        if (req.getVenue() != null && !req.getVenue().isBlank()) {
            event.setVenue(req.getVenue().trim());
        }
        if (req.getCity() != null && !req.getCity().isBlank()) {
            event.setCity(normalizeCity(req.getCity()));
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

        LocalDateTime now = LocalDateTime.now(bookingClock);
        List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(event.getId());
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

        EventShowing primaryShowing;
        if (showings.isEmpty()) {
            primaryShowing = showingRepository.saveAndFlush(EventShowing.builder()
                    .event(event)
                    .startTime(start)
                    .endTime(end)
                    .status(ShowingStatus.OPEN)
                    .build());
            showings = List.of(primaryShowing);
            event.setStartTime(start);
            event.setEndTime(end);
        } else {
            primaryShowing = showings.getFirst();
            if (showings.size() == 1 && (req.getStartTime() != null || req.getEndTime() != null)) {
                primaryShowing.setStartTime(start);
                primaryShowing.setEndTime(end);
                showingRepository.saveAndFlush(primaryShowing);
                event.setStartTime(start);
                event.setEndTime(end);
            }
        }

        if (req.getStatus() != null && !req.getStatus().isBlank()) {
            event.setStatus(parseEventStatusStrict(req.getStatus()));
        }
        event = eventRepository.saveAndFlush(event);

        if (req.getTicketTypes() != null) {
            validateIncomingTiers(req.getTicketTypes(), primaryShowing.getId());

            List<EventShowing> currentShowings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(event.getId());
            List<TicketType> allEventTiers = new ArrayList<>();
            for (EventShowing s : currentShowings) {
                for (TicketType t : ticketTypeRepository.findByShowingIdOrderByIdAsc(s.getId())) {
                    TicketType locked = lockedExistingTiers.get(t.getId());
                    allEventTiers.add(locked != null ? locked : t);
                }
            }

            Set<Long> retainedTierIds = new HashSet<>();
            Set<Long> targetedShowingIds = new HashSet<>();
            if (currentShowings.size() == 1) {
                targetedShowingIds.add(primaryShowing.getId());
            }

            for (TierReq tReq : req.getTicketTypes()) {
                if (tReq.getName() == null || tReq.getName().isBlank()) continue;
                TicketType matched = null;
                if (tReq.getId() != null) {
                    matched = allEventTiers.stream().filter(t -> t.getId().equals(tReq.getId())).findFirst().orElse(null);
                }
                EventShowing targetShowing = tReq.getShowingId() != null
                        ? currentShowings.stream().filter(s -> s.getId().equals(tReq.getShowingId())).findFirst()
                                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "SHOWING_NOT_FOUND", "Suất diễn được chọn không thuộc sự kiện này"))
                        : (matched != null ? matched.getShowing() : primaryShowing);
                targetedShowingIds.add(targetShowing.getId());

                if (matched == null) {
                    EventShowing resolvedShowing = targetShowing;
                    matched = allEventTiers.stream()
                            .filter(t -> t.getShowing().getId().equals(resolvedShowing.getId())
                                    && t.getName().equalsIgnoreCase(tReq.getName().trim()))
                            .findFirst()
                            .orElse(null);
                }
                if (matched != null) {
                    if (lockedExistingTiers.get(matched.getId()) == null) {
                        matched = ticketTypeRepository.findByIdForUpdate(matched.getId()).orElse(matched);
                    }
                    retainedTierIds.add(matched.getId());
                    if (!matched.getShowing().getId().equals(targetShowing.getId())) {
                        if (matched.getSoldQuantity() > 0 || orderRepository.existsByOrderItemsTicketTypeId(matched.getId())) {
                            throw new AuthException(HttpStatus.CONFLICT, "TICKET_TYPE_HAS_SALES",
                                    "Không thể đổi suất diễn cho hạng vé đã phát sinh giao dịch: " + matched.getName());
                        }
                        matched.setShowing(targetShowing);
                    }
                    matched.setName(tReq.getName().trim());
                    if (tReq.getPrice() != null) {
                        matched.setPrice(tReq.getPrice());
                    }
                    long held = orderItemRepository.heldQuantity(matched.getId(), now);
                    if (tReq.getTotalQuantity() != null) {
                        int minAllowed = Math.max(1, Math.toIntExact((long) matched.getSoldQuantity() + held));
                        if (tReq.getTotalQuantity() < minAllowed) {
                            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TOTAL_QUANTITY",
                                    "Hạng vé '" + matched.getName() + "' không thể giảm tổng vé xuống dưới mức đã bán ("
                                            + matched.getSoldQuantity() + ") và đang giữ chỗ (" + held + ")");
                        }
                        matched.setTotalQuantity(tReq.getTotalQuantity());
                    }
                    if (tReq.getMaxPerOrder() != null) {
                        matched.setMaxPerOrder(tReq.getMaxPerOrder());
                    }
                    if (tReq.getZone() != null) matched.setZone(tReq.getZone());
                    if (tReq.getDescription() != null) matched.setDescription(tReq.getDescription());
                    if (tReq.getStatus() != null && !tReq.getStatus().isBlank()) {
                        TicketTypeStatus requestedStatus = ticketTypesService.parseTicketTypeStatusStrict(tReq.getStatus());
                        if (requestedStatus == TicketTypeStatus.SOLD_OUT && matched.getTotalQuantity() > matched.getSoldQuantity() + held) {
                            matched.setStatus(TicketTypeStatus.OPEN);
                        } else {
                            matched.setStatus(requestedStatus);
                        }
                    } else if (matched.getStatus() == TicketTypeStatus.SOLD_OUT && matched.getTotalQuantity() > matched.getSoldQuantity() + held) {
                        matched.setStatus(TicketTypeStatus.OPEN);
                    }
                    ticketTypeRepository.save(matched);
                } else {
                    TicketType createdTier = ticketTypeRepository.save(TicketType.builder()
                            .event(event)
                            .showing(targetShowing)
                            .name(tReq.getName().trim())
                            .price(tReq.getPrice() != null ? tReq.getPrice() : BigDecimal.ZERO)
                            .totalQuantity(tReq.getTotalQuantity() != null ? tReq.getTotalQuantity() : 100)
                            .soldQuantity(0)
                            .maxPerOrder(tReq.getMaxPerOrder() != null ? tReq.getMaxPerOrder() : 4)
                            .zone(tReq.getZone() != null ? tReq.getZone() : "Khu vực chính")
                            .description(tReq.getDescription())
                            .status(ticketTypesService.parseTicketTypeStatusStrict(tReq.getStatus()))
                            .build());
                    retainedTierIds.add(createdTier.getId());
                }
            }

            boolean reconcileAll = Boolean.TRUE.equals(req.getReconcileAllShowings()) || currentShowings.size() == 1;
            for (TicketType existingTier : allEventTiers) {
                boolean inScope = reconcileAll || targetedShowingIds.contains(existingTier.getShowing().getId());
                if (inScope && !retainedTierIds.contains(existingTier.getId())) {
                    if (existingTier.getSoldQuantity() == 0
                            && !orderRepository.existsByOrderItemsTicketTypeId(existingTier.getId())) {
                        ticketTypeRepository.delete(existingTier);
                    } else if (existingTier.getStatus() != TicketTypeStatus.CLOSED) {
                        existingTier.setStatus(TicketTypeStatus.CLOSED);
                        ticketTypeRepository.save(existingTier);
                    }
                }
            }
        }

        eventPublisher.publishEvent(new InventoryChangedEvent(event.getId(), "EVENT_UPDATED"));
        return toEventDto(event, now);
    }

    private void validateIncomingTiers(List<TierReq> tiers, Long defaultShowingId) {
        if (tiers == null) return;
        Map<Long, Set<String>> seenNamesByShowing = new HashMap<>();
        long fallbackKey = defaultShowingId != null ? defaultShowingId : -1L;
        for (TierReq tReq : tiers) {
            if (tReq == null || tReq.getName() == null || tReq.getName().isBlank()) continue;
            if (tReq.getPrice() != null && tReq.getPrice().signum() < 0) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_PRICE",
                        "Giá vé của hạng '" + tReq.getName().trim() + "' không được âm");
            }
            if (tReq.getTotalQuantity() != null && tReq.getTotalQuantity() <= 0) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TOTAL_QUANTITY",
                        "Tổng số lượng vé của hạng '" + tReq.getName().trim() + "' phải lớn hơn 0");
            }
            if (tReq.getMaxPerOrder() != null && tReq.getMaxPerOrder() <= 0) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_MAX_PER_ORDER",
                        "Giới hạn vé mỗi đơn của hạng '" + tReq.getName().trim() + "' phải lớn hơn 0");
            }
            ticketTypesService.parseTicketTypeStatusStrict(tReq.getStatus());
            long sKey = tReq.getShowingId() != null ? tReq.getShowingId() : fallbackKey;
            String normalizedName = tReq.getName().trim().toLowerCase();
            if (!seenNamesByShowing.computeIfAbsent(sKey, k -> new HashSet<>()).add(normalizedName)) {
                throw new AuthException(HttpStatus.CONFLICT, "TIER_NAME_EXISTS",
                        "Trùng tên hạng vé '" + tReq.getName().trim() + "' trong cùng một suất diễn");
            }
        }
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
    }

    private EventDto toEventDto(Event e, LocalDateTime now) {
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
                .city(normalizeCity(e.getCity()))
                .address(e.getAddress() != null ? e.getAddress() : e.getVenue())
                .startTime(e.getStartTime() != null ? e.getStartTime().toString() : null)
                .endTime(e.getEndTime() != null ? e.getEndTime().toString() : null)
                .status(e.getStatus().name())
                .categoryId(cat != null ? cat.getId() : null)
                .categoryName(cat != null ? cat.getName() : null)
                .categorySlug(cat != null ? cat.getSlug() : null)
                .organizerId(org != null ? org.getId() : null)
                .organizerName(org != null ? org.getName() : null)
                .organizerLogoUrl(org != null ? org.getLogoUrl() : null)
                .showings(showingDtos)
                .ticketTypes(flatTiers)
                .build();
    }

    private Organizer resolveOrganizer(Long organizerId, String organizerName, String organizerLogoUrl, Organizer current) {
        String cleanName = organizerName != null && !organizerName.isBlank() ? organizerName.trim() : null;
        String cleanLogo = organizerLogoUrl != null && !organizerLogoUrl.isBlank() ? organizerLogoUrl.trim() : null;

        if (organizerId != null) {
            Organizer byId = organizerRepository.findById(organizerId).orElse(current);
            if (byId != null && (cleanName == null || byId.getName().equalsIgnoreCase(cleanName))) {
                if (cleanLogo != null && !cleanLogo.equals(byId.getLogoUrl())) {
                    byId.setLogoUrl(cleanLogo);
                    return organizerRepository.save(byId);
                }
                return byId;
            }
        }
        if (cleanName != null) {
            Organizer existing = organizerRepository.findFirstByNameIgnoreCase(cleanName).orElse(null);
            if (existing != null) {
                if (cleanLogo != null && !cleanLogo.equals(existing.getLogoUrl())) {
                    existing.setLogoUrl(cleanLogo);
                    return organizerRepository.save(existing);
                }
                return existing;
            }
            return organizerRepository.save(Organizer.builder()
                    .name(cleanName)
                    .logoUrl(cleanLogo)
                    .build());
        }
        if (cleanLogo != null) {
            if (current != null) {
                current.setLogoUrl(cleanLogo);
                return organizerRepository.save(current);
            }
            return organizerRepository.save(Organizer.builder()
                    .name("Ban Tổ Chức EzTicket")
                    .logoUrl(cleanLogo)
                    .build());
        }
        return current;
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
                .orElseGet(() -> categoryRepository.save(Category.builder()
                        .name("Âm nhạc")
                        .slug("am-nhac")
                        .description("Danh mục mặc định")
                        .build()));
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
        if (rawCity == null || rawCity.isBlank()) return "Hà Nội";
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
