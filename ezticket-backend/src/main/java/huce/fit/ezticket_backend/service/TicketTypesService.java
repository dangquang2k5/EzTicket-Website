package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.showing.ShowingDto;
import huce.fit.ezticket_backend.dto.showing.ShowingReq;
import huce.fit.ezticket_backend.dto.ticket.TierDto;
import huce.fit.ezticket_backend.dto.ticket.TierReq;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.ShowingStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.event.InventoryChangedEvent;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.EventShowingRepository;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import huce.fit.ezticket_backend.service.booking.TicketInventoryLock;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import lombok.RequiredArgsConstructor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

@Service
@RequiredArgsConstructor
public class TicketTypesService {

    private final EventRepository eventRepository;
    private final EventShowingRepository showingRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final TicketRepository ticketRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final TicketInventoryLock inventoryLock;
    private final TransactionTemplate transactionTemplate;
    private final Clock bookingClock;
    private final ApplicationEventPublisher eventPublisher;

    @Transactional(readOnly = true)
    public List<ShowingDto> listPublicShowings(Long eventId) {
        Event event = eventRepository.findById(eventId)
                .filter(e -> e.getStatus() != EventStatus.DRAFT && e.getCategory().isActive())
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại"));
        LocalDateTime now = LocalDateTime.now(bookingClock);
        return mapShowingsBatch(List.of(event.getId()), now).getOrDefault(event.getId(), List.of());
    }

    @Transactional(readOnly = true)
    public List<ShowingDto> listShowings(Long eventId) {
        if (!eventRepository.existsById(eventId)) {
            throw new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại");
        }
        LocalDateTime now = LocalDateTime.now(bookingClock);
        return mapShowingsBatch(List.of(eventId), now).getOrDefault(eventId, List.of());
    }

    @Transactional
    public ShowingDto createShowing(Long eventId, ShowingReq req, boolean includeDetails) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại"));
        LocalDateTime now = LocalDateTime.now(bookingClock);
        LocalDateTime start = parseDateTimeStrictOrDefault(req != null ? req.getStartTime() : null, now.plusDays(7));
        LocalDateTime end = parseDateTimeStrictOrDefault(req != null ? req.getEndTime() : null, start.plusHours(4));
        if (!end.isAfter(start)) {
            if (req != null && req.getEndTime() != null && !req.getEndTime().isBlank()) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TIME_RANGE", "Thời gian kết thúc suất diễn phải sau thời gian bắt đầu");
            }
            end = start.plusHours(3);
        }
        ShowingStatus status = parseShowingStatusStrict(req != null ? req.getStatus() : null);
        EventShowing saved = showingRepository.saveAndFlush(EventShowing.builder()
                .event(event)
                .startTime(start)
                .endTime(end)
                .status(status)
                .build());
        syncEventScheduleBounds(event);
        eventPublisher.publishEvent(new InventoryChangedEvent(event.getId(), "SHOWING_CREATED"));
        return toShowingDto(saved, now, includeDetails);
    }

    @Transactional
    public ShowingDto updateShowing(Long id, ShowingReq req, boolean includeDetails) {
        EventShowing showing = showingRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "SHOWING_NOT_FOUND", "Suất diễn không tồn tại"));
        if (req == null) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Dữ liệu suất diễn không hợp lệ");
        }
        LocalDateTime nextStart = req.getStartTime() != null && !req.getStartTime().isBlank()
                ? parseDateTimeStrictOrDefault(req.getStartTime(), showing.getStartTime())
                : showing.getStartTime();
        LocalDateTime nextEnd = req.getEndTime() != null && !req.getEndTime().isBlank()
                ? parseDateTimeStrictOrDefault(req.getEndTime(), showing.getEndTime())
                : showing.getEndTime();
        if (nextStart == null) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_START_TIME", "Thời gian bắt đầu suất diễn không hợp lệ");
        }
        if (nextEnd != null && !nextEnd.isAfter(nextStart)) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TIME_RANGE", "Thời gian kết thúc suất diễn phải sau thời gian bắt đầu");
        }
        showing.setStartTime(nextStart);
        showing.setEndTime(nextEnd);
        if (req.getStatus() != null && !req.getStatus().isBlank()) {
            showing.setStatus(parseShowingStatusStrict(req.getStatus()));
        }
        EventShowing saved = showingRepository.saveAndFlush(showing);
        syncEventScheduleBounds(showing.getEvent());
        LocalDateTime now = LocalDateTime.now(bookingClock);
        eventPublisher.publishEvent(new InventoryChangedEvent(showing.getEvent().getId(), "SHOWING_UPDATED"));
        return toShowingDto(saved, now, includeDetails);
    }

    public void deleteShowing(Long id) {
        List<Long> tierIds = transactionTemplate.execute(tx -> {
            EventShowing showing = showingRepository.findById(id)
                    .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "SHOWING_NOT_FOUND", "Suất diễn không tồn tại"));
            Event event = showing.getEvent();
            List<EventShowing> allShowings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(event.getId());
            if (event.getStatus() == EventStatus.OPEN && allShowings.size() <= 1) {
                throw new AuthException(HttpStatus.CONFLICT, "LAST_SHOWING_OF_OPEN_EVENT",
                        "Sự kiện đang Mở bán cần tối thiểu 1 suất diễn. Vui lòng thêm suất diễn khác hoặc chuyển sự kiện về Bản nháp trước khi xóa.");
            }
            return ticketTypeRepository.findByShowingIdOrderByIdAsc(id).stream()
                    .map(TicketType::getId)
                    .toList();
        });
        Runnable deleteWork = () -> transactionTemplate.executeWithoutResult(tx -> {
            EventShowing showing = showingRepository.findById(id)
                    .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "SHOWING_NOT_FOUND", "Suất diễn không tồn tại"));
            Event event = showing.getEvent();
            List<EventShowing> allShowings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(event.getId());
            if (event.getStatus() == EventStatus.OPEN && allShowings.size() <= 1) {
                throw new AuthException(HttpStatus.CONFLICT, "LAST_SHOWING_OF_OPEN_EVENT",
                        "Sự kiện đang Mở bán cần tối thiểu 1 suất diễn. Vui lòng thêm suất diễn khác hoặc chuyển sự kiện về Bản nháp trước khi xóa.");
            }
            List<TicketType> tiers = ticketTypeRepository.findByShowingIdOrderByIdAsc(id);
            for (TicketType tier : tiers) {
                TicketType locked = ticketTypeRepository.findByIdForUpdate(tier.getId()).orElse(tier);
                if (locked.getSoldQuantity() > 0 || orderRepository.existsByOrderItemsTicketTypeId(locked.getId())) {
                    throw new AuthException(HttpStatus.CONFLICT, "SHOWING_HAS_SALES",
                            "Suất diễn đã phát sinh đơn hàng hoặc vé bán. Vui lòng chuyển trạng thái sang Ngừng bán (CLOSED) hoặc Đã hủy (CANCELLED) thay vì xóa.");
                }
            }
            if (!tiers.isEmpty()) {
                ticketTypeRepository.deleteAll(tiers);
            }
            showingRepository.delete(showing);
            showingRepository.flush();
            syncEventScheduleBounds(event);
            eventPublisher.publishEvent(new InventoryChangedEvent(event.getId(), "SHOWING_DELETED"));
        });

        if (tierIds != null && !tierIds.isEmpty()) {
            inventoryLock.withLocks(tierIds, () -> {
                deleteWork.run();
                return null;
            });
        } else {
            deleteWork.run();
        }
    }

    @Transactional
    public TierDto create(Long showingId, TierReq req) {
        if (req == null) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Dữ liệu hạng vé không hợp lệ");
        }
        EventShowing showing = showingRepository.findById(showingId)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "SHOWING_NOT_FOUND", "Suất diễn không tồn tại"));
        String name = (req.getName() != null && !req.getName().isBlank()) ? req.getName().trim() : null;
        if (name == null) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TIER_NAME", "Tên hạng vé không được để trống");
        }
        if (ticketTypeRepository.existsByShowingIdAndName(showing.getId(), name)) {
            throw new AuthException(HttpStatus.CONFLICT, "TIER_NAME_EXISTS", "Tên hạng vé đã tồn tại trong suất diễn này: " + name);
        }
        if (req.getPrice() != null && req.getPrice().signum() < 0) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_PRICE", "Giá vé không được âm");
        }
        if (req.getTotalQuantity() != null && req.getTotalQuantity() <= 0) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TOTAL_QUANTITY", "Tổng số lượng vé phải lớn hơn 0");
        }
        if (req.getMaxPerOrder() != null && req.getMaxPerOrder() <= 0) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_MAX_PER_ORDER", "Giới hạn vé mỗi đơn phải lớn hơn 0");
        }
        TicketTypeStatus requestedStatus = parseTicketTypeStatusStrict(req.getStatus());
        int nextTotalQuantity = req.getTotalQuantity() != null ? req.getTotalQuantity() : 100;
        if (requestedStatus == TicketTypeStatus.SOLD_OUT && nextTotalQuantity > 0) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "CANNOT_MARK_SOLD_OUT",
                    "Không thể đặt trạng thái Hết vé (SOLD_OUT) khi vẫn còn vé khả dụng. Vui lòng chọn Tạm đóng bán (CLOSED) nếu muốn ngừng bán.");
        }
        TicketType saved = ticketTypeRepository.save(TicketType.builder()
                .event(showing.getEvent())
                .showing(showing)
                .name(name)
                .price(req.getPrice() != null ? req.getPrice() : BigDecimal.ZERO)
                .totalQuantity(nextTotalQuantity)
                .soldQuantity(0)
                .maxPerOrder(req.getMaxPerOrder() != null ? req.getMaxPerOrder() : 4)
                .zone(req.getZone() != null ? req.getZone() : "Khu vực chính")
                .description(req.getDescription())
                .status(requestedStatus)
                .build());
        eventPublisher.publishEvent(new InventoryChangedEvent(showing.getEvent().getId(), "TIER_CREATED"));
        return toTierDto(saved, LocalDateTime.now(bookingClock));
    }

    @Transactional
    public TierDto createForEvent(Long eventId, TierReq req) {
        Event event = eventRepository.findById(eventId)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "EVENT_NOT_FOUND", "Sự kiện không tồn tại"));
        EventShowing showing;
        if (req != null && req.getShowingId() != null) {
            showing = showingRepository.findById(req.getShowingId())
                    .filter(s -> s.getEvent().getId().equals(eventId))
                    .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "SHOWING_NOT_FOUND", "Suất diễn không thuộc sự kiện này"));
        } else {
            List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(eventId);
            LocalDateTime defaultStart = event.getStartTime() != null ? event.getStartTime() : LocalDateTime.now(bookingClock).plusDays(7);
            LocalDateTime defaultEnd = event.getEndTime() != null ? event.getEndTime() : defaultStart.plusHours(4);
            showing = showings.isEmpty()
                    ? showingRepository.saveAndFlush(EventShowing.builder()
                            .event(event)
                            .startTime(defaultStart)
                            .endTime(defaultEnd)
                            .status(ShowingStatus.OPEN)
                            .build())
                    : showings.getFirst();
        }
        return create(showing.getId(), req);
    }

    public TierDto update(Long id, TierReq req) {
        if (req == null) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "Dữ liệu hạng vé không hợp lệ");
        }
        return inventoryLock.withLocks(List.of(id), () -> transactionTemplate.execute(tx -> updateLocked(id, req)));
    }

    private TierDto updateLocked(Long id, TierReq req) {
        TicketType tier = ticketTypeRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "TICKET_TYPE_NOT_FOUND", "Hạng vé không tồn tại"));
        LocalDateTime now = LocalDateTime.now(bookingClock);

        EventShowing originalShowing = tier.getShowing();
        EventShowing targetShowing = originalShowing;
        boolean changedShowing = req.getShowingId() != null && !req.getShowingId().equals(originalShowing.getId());
        if (changedShowing) {
            if (tier.getSoldQuantity() > 0 || orderRepository.existsByOrderItemsTicketTypeId(id)) {
                throw new AuthException(HttpStatus.CONFLICT, "TICKET_TYPE_HAS_SALES",
                        "Không thể chuyển suất diễn cho hạng vé đã phát sinh đơn hàng hoặc vé bán");
            }
            targetShowing = showingRepository.findById(req.getShowingId())
                    .filter(s -> s.getEvent().getId().equals(tier.getEvent().getId()))
                    .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "SHOWING_NOT_FOUND", "Suất diễn không thuộc sự kiện này"));
        }

        String nextName = (req.getName() != null && !req.getName().isBlank())
                ? req.getName().trim()
                : tier.getName();
        boolean changedName = !nextName.equals(tier.getName());
        if ((changedShowing || changedName)
                && ticketTypeRepository.existsByShowingIdAndName(targetShowing.getId(), nextName)) {
            throw new AuthException(HttpStatus.CONFLICT, "TIER_NAME_EXISTS", "Tên hạng vé đã tồn tại trong suất diễn này");
        }
        if (changedShowing) {
            tier.setShowing(targetShowing);
        }
        if (req.getName() != null && !req.getName().isBlank()) {
            tier.setName(nextName);
        }
        if (req.getPrice() != null) {
            if (req.getPrice().signum() < 0) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_PRICE", "Giá vé không được âm");
            }
            tier.setPrice(req.getPrice());
        }
        long held = orderItemRepository.heldQuantity(id, now);
        if (req.getTotalQuantity() != null) {
            int minAllowed = Math.max(1, Math.toIntExact((long) tier.getSoldQuantity() + held));
            if (req.getTotalQuantity() < minAllowed) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_TOTAL_QUANTITY",
                        "Tổng số vé không được nhỏ hơn tổng số vé đã bán (" + tier.getSoldQuantity()
                                + ") và đang giữ chỗ (" + held + ")");
            }
            tier.setTotalQuantity(req.getTotalQuantity());
        }
        if (req.getMaxPerOrder() != null) {
            if (req.getMaxPerOrder() <= 0) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_MAX_PER_ORDER", "Giới hạn vé mỗi đơn phải lớn hơn 0");
            }
            tier.setMaxPerOrder(req.getMaxPerOrder());
        }
        if (req.getZone() != null) {
            tier.setZone(req.getZone());
        }
        if (req.getDescription() != null) {
            tier.setDescription(req.getDescription());
        }
        if (req.getStatus() != null && !req.getStatus().isBlank()) {
            TicketTypeStatus requestedStatus = parseTicketTypeStatusStrict(req.getStatus());
            if (requestedStatus == TicketTypeStatus.SOLD_OUT && tier.getTotalQuantity() > tier.getSoldQuantity() + held) {
                throw new AuthException(HttpStatus.BAD_REQUEST, "CANNOT_MARK_SOLD_OUT",
                        "Không thể đặt trạng thái Hết vé (SOLD_OUT) khi vẫn còn vé khả dụng ("
                                + (tier.getTotalQuantity() - tier.getSoldQuantity() - held)
                                + " vé). Vui lòng chọn Tạm đóng bán (CLOSED) nếu muốn ngừng bán.");
            }
            tier.setStatus(requestedStatus);
        } else if (tier.getStatus() == TicketTypeStatus.SOLD_OUT && tier.getTotalQuantity() > tier.getSoldQuantity() + held) {
            tier.setStatus(TicketTypeStatus.OPEN);
        }
        TicketType saved = ticketTypeRepository.save(tier);
        eventPublisher.publishEvent(new InventoryChangedEvent(tier.getEvent().getId(), "TIER_UPDATED"));
        return toTierDtoWithHeld(saved, held);
    }

    public void delete(Long id) {
        inventoryLock.withLocks(List.of(id), () -> {
            transactionTemplate.executeWithoutResult(tx -> {
                TicketType tier = ticketTypeRepository.findByIdForUpdate(id)
                        .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "TICKET_TYPE_NOT_FOUND", "Hạng vé không tồn tại"));
                if (tier.getSoldQuantity() > 0 || orderRepository.existsByOrderItemsTicketTypeId(id)) {
                    throw new AuthException(HttpStatus.CONFLICT, "TICKET_TYPE_HAS_SALES", "Không thể xóa hạng vé đã phát sinh giao dịch");
                }
                Long eventId = tier.getEvent().getId();
                ticketTypeRepository.delete(tier);
                eventPublisher.publishEvent(new InventoryChangedEvent(eventId, "TIER_DELETED"));
            });
            return null;
        });
    }

    private void syncEventScheduleBounds(Event event) {
        List<EventShowing> showings = showingRepository.findByEventIdOrderByStartTimeAscIdAsc(event.getId());
        if (showings.isEmpty()) {
            event.setStartTime(null);
            event.setEndTime(null);
            if (event.getStatus() != EventStatus.DRAFT) {
                event.setStatus(EventStatus.DRAFT);
            }
        } else {
            LocalDateTime minStart = showings.stream()
                    .map(EventShowing::getStartTime)
                    .filter(Objects::nonNull)
                    .min(Comparator.naturalOrder())
                    .orElse(event.getStartTime());
            LocalDateTime maxEnd = showings.stream()
                    .map(s -> s.getEndTime() != null ? s.getEndTime() : s.getStartTime())
                    .filter(Objects::nonNull)
                    .max(Comparator.naturalOrder())
                    .orElse(event.getEndTime());
            event.setStartTime(minStart);
            event.setEndTime(maxEnd);
        }
        eventRepository.saveAndFlush(event);
    }

    public Map<Long, List<ShowingDto>> mapShowingsBatch(Collection<Long> eventIds, LocalDateTime now) {
        if (eventIds == null || eventIds.isEmpty()) {
            return Map.of();
        }
        List<EventShowing> showings = showingRepository.findByEventIdInOrderByStartTimeAscIdAsc(eventIds);
        if (showings.isEmpty()) {
            return Map.of();
        }
        List<Long> showingIds = showings.stream().map(EventShowing::getId).toList();
        List<TicketType> allTiers = ticketTypeRepository.findByShowingIdInOrderByIdAsc(showingIds);

        Map<Long, Long> checkedInByShowingId = new HashMap<>();
        for (Object[] row : ticketRepository.countCheckedInByShowingIds(showingIds)) {
            if (row != null && row.length >= 2 && row[0] instanceof Number sid && row[1] instanceof Number cnt) {
                checkedInByShowingId.put(sid.longValue(), cnt.longValue());
            }
        }

        Map<Long, Long> heldByTierId = new HashMap<>();
        if (!allTiers.isEmpty()) {
            List<Long> tierIds = allTiers.stream().map(TicketType::getId).toList();
            for (Object[] row : orderItemRepository.heldQuantitiesByTicketTypeIds(tierIds, now)) {
                if (row != null && row.length >= 2 && row[0] instanceof Number tid && row[1] instanceof Number held) {
                    heldByTierId.put(tid.longValue(), held.longValue());
                }
            }
        }

        Map<Long, List<TierDto>> tiersByShowingId = new HashMap<>();
        for (TicketType t : allTiers) {
            long held = heldByTierId.getOrDefault(t.getId(), 0L);
            tiersByShowingId
                    .computeIfAbsent(t.getShowing().getId(), k -> new ArrayList<>())
                    .add(toTierDtoWithHeld(t, held));
        }

        Map<Long, List<ShowingDto>> result = new HashMap<>();
        for (EventShowing s : showings) {
            ShowingDto dto = ShowingDto.builder()
                    .id(s.getId())
                    .eventId(s.getEvent().getId())
                    .startTime(s.getStartTime() != null ? s.getStartTime().toString() : null)
                    .endTime(s.getEndTime() != null ? s.getEndTime().toString() : null)
                    .status(s.getStatus().name())
                    .checkedInCount(checkedInByShowingId.getOrDefault(s.getId(), 0L))
                    .ticketTypes(tiersByShowingId.getOrDefault(s.getId(), List.of()))
                    .build();
            result.computeIfAbsent(s.getEvent().getId(), k -> new ArrayList<>()).add(dto);
        }
        return result;
    }

    private ShowingDto toShowingDto(EventShowing showing, LocalDateTime now, boolean includeDetails) {
        var dto = ShowingDto.builder()
                .id(showing.getId())
                .eventId(showing.getEvent().getId())
                .startTime(showing.getStartTime() != null ? showing.getStartTime().toString() : null)
                .endTime(showing.getEndTime() != null ? showing.getEndTime().toString() : null)
                .status(showing.getStatus().name());
        if (!includeDetails) {
            return dto.build();
        }
        List<TierDto> tiers = ticketTypeRepository.findByShowingIdOrderByIdAsc(showing.getId()).stream()
                .map(t -> toTierDto(t, now))
                .toList();
        long checkedIn = 0L;
        for (Object[] row : ticketRepository.countCheckedInByShowingIds(List.of(showing.getId()))) {
            if (row != null && row.length >= 2 && row[1] instanceof Number cnt) {
                checkedIn = cnt.longValue();
            }
        }
        return dto
                .checkedInCount(checkedIn)
                .ticketTypes(tiers)
                .build();
    }

    public TierDto toTierDto(TicketType t, LocalDateTime now) {
        long held = orderItemRepository.heldQuantity(t.getId(), now);
        return toTierDtoWithHeld(t, held);
    }

    private TierDto toTierDtoWithHeld(TicketType t, long held) {
        long available = Math.max(0, (long) t.getTotalQuantity() - t.getSoldQuantity() - held);
        return TierDto.builder()
                .id(t.getId())
                .showingId(t.getShowing() != null ? t.getShowing().getId() : null)
                .name(t.getName())
                .price(t.getPrice())
                .totalQuantity(t.getTotalQuantity())
                .soldQuantity(t.getSoldQuantity())
                .heldQuantity(held)
                .availableQuantity(available)
                .maxPerOrder(t.getMaxPerOrder() != null ? t.getMaxPerOrder() : 4)
                .zone(t.getZone() != null ? t.getZone() : "")
                .description(t.getDescription() != null ? t.getDescription() : "")
                .status(t.getStatus().name())
                .build();
    }

    public LocalDateTime parseDateTime(String raw, LocalDateTime fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        try {
            String normalized = raw.trim().replace(" ", "T");
            if (normalized.length() == 16) normalized = normalized + ":00";
            if (normalized.contains("+") || normalized.endsWith("Z")) {
                return OffsetDateTime.parse(normalized).atZoneSameInstant(bookingClock.getZone()).toLocalDateTime();
            }
            return LocalDateTime.parse(normalized);
        } catch (Exception e) {
            return fallback;
        }
    }

    public LocalDateTime parseDateTimeStrictOrDefault(String raw, LocalDateTime fallback) {
        if (raw == null || raw.isBlank()) return fallback;
        try {
            String normalized = raw.trim().replace(" ", "T");
            if (normalized.length() == 16) normalized = normalized + ":00";
            if (normalized.contains("+") || normalized.endsWith("Z")) {
                return OffsetDateTime.parse(normalized).atZoneSameInstant(bookingClock.getZone()).toLocalDateTime();
            }
            return LocalDateTime.parse(normalized);
        } catch (Exception e) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_DATETIME", "Định dạng ngày giờ không hợp lệ: " + raw);
        }
    }

    public TicketTypeStatus parseTicketTypeStatus(String status) {
        return parseTicketTypeStatusStrict(status);
    }

    public TicketTypeStatus parseTicketTypeStatusStrict(String status) {
        if (status == null || status.isBlank()) return TicketTypeStatus.OPEN;
        try {
            return TicketTypeStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_STATUS", "Trạng thái hạng vé không hợp lệ: " + status);
        }
    }

    public ShowingStatus parseShowingStatusStrict(String status) {
        if (status == null || status.isBlank()) return ShowingStatus.OPEN;
        try {
            return ShowingStatus.valueOf(status.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_STATUS", "Trạng thái suất diễn không hợp lệ: " + status);
        }
    }
}
