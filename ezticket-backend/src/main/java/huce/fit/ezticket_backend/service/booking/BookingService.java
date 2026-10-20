package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.dto.booking.HoldTicketRequest;
import huce.fit.ezticket_backend.dto.booking.HoldTicketResponse;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.OrderItem;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.repository.OrderItemRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.redisson.api.RLock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

/**
 * Giu cho tam thoi 10 phut (API Spec 8.1, BR-01, BR-02, BR-03).
 *
 * <p>Khoa 2 cap:
 * <ol>
 *   <li>Redisson RLock theo ticket_type de tuan tu hoa cac yeu cau tranh mua.</li>
 *   <li>Ton kho kha dung = total_quantity - sold_quantity - so ve dang giu tren Redis.</li>
 * </ol>
 *
 * <p>Hold KHONG tru sold_quantity; sold_quantity chi tang khi thanh toan thanh cong.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class BookingService {

    private static final int MAX_TICKETS_PER_ORDER = 4;
    private static final DateTimeFormatter ORDER_CODE_FMT = DateTimeFormatter.ofPattern("yyyyMMddHHmmss");

    private final UserRepository userRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final OrderRepository orderRepository;
    private final OrderItemRepository orderItemRepository;
    private final ReservationService reservationService;

    @Value("${app.booking.hold-ttl-seconds:600}")
    private long holdTtlSeconds;

    @Value("${app.booking.lock-wait-seconds:5}")
    private long lockWaitSeconds;

    @Value("${app.booking.lock-lease-seconds:15}")
    private long lockLeaseSeconds;

    @Transactional
    public HoldTicketResponse hold(String email, HoldTicketRequest request) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(BookingException::forbidden);

        Map<Long, Integer> quantities = normalize(request);
        int totalTickets = quantities.values().stream().mapToInt(Integer::intValue).sum();
        if (totalTickets > MAX_TICKETS_PER_ORDER) {
            throw BookingException.invalidQuantity(
                    "Mỗi đơn chỉ được mua tối đa " + MAX_TICKETS_PER_ORDER + " vé");
        }

        List<RLock> locks = acquireLocks(quantities.keySet().stream().sorted().toList());
        boolean synchronizationRegistered = false;
        try {
            Map<Long, TicketType> ticketTypes = loadAndValidate(quantities);
            BigDecimal totalAmount = calculateTotal(quantities, ticketTypes);
            LocalDateTime expiresAt = LocalDateTime.now().plusSeconds(holdTtlSeconds);

            Order order = orderRepository.save(Order.builder()
                    .user(user)
                    .orderCode(generateOrderCode())
                    .totalAmount(totalAmount)
                    .status(OrderStatus.HOLDING)
                    .holdExpiresAt(expiresAt)
                    .build());

            List<OrderItem> items = new ArrayList<>();
            for (Map.Entry<Long, Integer> entry : quantities.entrySet()) {
                TicketType ticketType = ticketTypes.get(entry.getKey());
                int quantity = entry.getValue();
                BigDecimal subtotal = ticketType.getPrice().multiply(BigDecimal.valueOf(quantity));
                items.add(orderItemRepository.save(OrderItem.builder()
                        .order(order)
                        .ticketType(ticketType)
                        .quantity(quantity)
                        .unitPrice(ticketType.getPrice())
                        .subtotal(subtotal)
                        .build()));
            }
            order.setOrderItems(items);

            Long orderId = order.getId();
            reserve(orderId, quantities);
            registerAfterCompletion(orderId, locks);
            synchronizationRegistered = true;

            log.info("Giu cho thanh cong orderId={} user={} soVe={}", orderId, email, totalTickets);
            return HoldTicketResponse.builder()
                    .orderId(orderId)
                    .orderCode(order.getOrderCode())
                    .status(OrderStatus.HOLDING.name())
                    .totalAmount(totalAmount)
                    .expiresAt(expiresAt)
                    .holdKey("holding:order:" + orderId)
                    .build();
        } finally {
            if (!synchronizationRegistered) {
                releaseLocks(locks);
            }
        }
    }

    private Map<Long, Integer> normalize(HoldTicketRequest request) {
        Map<Long, Integer> quantities = new LinkedHashMap<>();
        for (HoldTicketRequest.Item item : request.getItems()) {
            if (quantities.putIfAbsent(item.getTicketTypeId(), item.getQuantity()) != null) {
                throw BookingException.invalidQuantity("Hạng vé bị lặp trong cùng một đơn");
            }
        }
        return quantities;
    }

    private Map<Long, TicketType> loadAndValidate(Map<Long, Integer> quantities) {
        Map<Long, TicketType> ticketTypes = new LinkedHashMap<>();
        for (Map.Entry<Long, Integer> entry : quantities.entrySet()) {
            Long ticketTypeId = entry.getKey();
            int quantity = entry.getValue();
            TicketType ticketType = ticketTypeRepository.findById(ticketTypeId)
                    .orElseThrow(BookingException::ticketTypeNotFound);

            Event event = ticketType.getEvent();
            if (event.getStatus() != EventStatus.OPEN) {
                throw BookingException.eventNotOpen();
            }
            if (ticketType.getStatus() != TicketTypeStatus.OPEN) {
                throw BookingException.soldOut();
            }
            Integer maxPerOrder = ticketType.getMaxPerOrder();
            if (maxPerOrder != null && quantity > maxPerOrder) {
                throw BookingException.invalidQuantity(
                        "Hạng vé " + ticketType.getName() + " chỉ cho phép tối đa "
                                + maxPerOrder + " vé mỗi đơn");
            }

            long available = (long) ticketType.getTotalQuantity()
                    - ticketType.getSoldQuantity()
                    - reservationService.heldQuantity(ticketTypeId);
            if (available < quantity) {
                throw BookingException.soldOut();
            }
            ticketTypes.put(ticketTypeId, ticketType);
        }
        return ticketTypes;
    }

    private BigDecimal calculateTotal(Map<Long, Integer> quantities,
                                      Map<Long, TicketType> ticketTypes) {
        BigDecimal total = BigDecimal.ZERO;
        for (Map.Entry<Long, Integer> entry : quantities.entrySet()) {
            total = total.add(ticketTypes.get(entry.getKey()).getPrice()
                    .multiply(BigDecimal.valueOf(entry.getValue())));
        }
        return total;
    }

    private void reserve(Long orderId, Map<Long, Integer> quantities) {
        try {
            quantities.forEach((ticketTypeId, quantity) ->
                    reservationService.addHeld(ticketTypeId, quantity));
            reservationService.storeHold(orderId, quantities);
        } catch (RuntimeException e) {
            // Redis loi giua chung: tra lai phan da tang de khong leak ton kho.
            reservationService.releaseQuantities(quantities);
            throw e;
        }
    }

    /**
     * Mo khoa sau khi transaction commit/rollback xong, tranh khe ho giua luc commit
     * va luc mo khoa lam mot hold khac doc sold_quantity cu.
     * Rollback thi hoan luon phan da giu tren Redis.
     */
    private void registerAfterCompletion(Long orderId, List<RLock> locks) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                releaseLocks(locks);
                if (status != STATUS_COMMITTED) {
                    reservationService.release(orderId);
                }
            }
        });
    }

    private List<RLock> acquireLocks(List<Long> ticketTypeIds) {
        List<RLock> acquired = new ArrayList<>();
        try {
            for (Long ticketTypeId : ticketTypeIds) {
                RLock lock = reservationService.ticketTypeLock(ticketTypeId);
                boolean locked = lock.tryLock(lockWaitSeconds, lockLeaseSeconds, TimeUnit.SECONDS);
                if (!locked) {
                    throw BookingException.ticketBusy();
                }
                acquired.add(lock);
            }
            return acquired;
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            releaseLocks(acquired);
            throw BookingException.ticketBusy();
        } catch (RuntimeException e) {
            releaseLocks(acquired);
            throw e;
        }
    }

    private void releaseLocks(List<RLock> locks) {
        for (int i = locks.size() - 1; i >= 0; i--) {
            RLock lock = locks.get(i);
            try {
                if (lock.isHeldByCurrentThread()) {
                    lock.unlock();
                }
            } catch (Exception e) {
                log.warn("Khong mo duoc khoa {}", lock.getName());
            }
        }
    }

    private String generateOrderCode() {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 6).toUpperCase();
        return "ORD-" + LocalDateTime.now().format(ORDER_CODE_FMT) + "-" + suffix;
    }
}
