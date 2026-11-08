package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Job quet don HOLDING qua han (BR-02): chuyen EXPIRED va hoan ton kho Redis.
 * Tach khoi scheduler de @Transactional khong bi self-invocation.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OrderExpiryService {

    private final OrderRepository orderRepository;
    private final ReservationService reservationService;

    @Transactional
    public int expireOverdueHolds() {
        return expireOverdue(LocalDateTime.now());
    }

    @Transactional
    public int expireOverdue(LocalDateTime now) {
        List<Long> ids = orderRepository.findIdsByStatusAndHoldExpiresAtBefore(
                OrderStatus.HOLDING, now);
        int expired = 0;
        for (Long orderId : ids) {
            Order order = orderRepository.findByIdForUpdate(orderId).orElse(null);
            if (order == null
                    || order.getStatus() != OrderStatus.HOLDING
                    || order.getHoldExpiresAt() == null
                    || order.getHoldExpiresAt().isAfter(now)) {
                continue;
            }
            order.setStatus(OrderStatus.EXPIRED);
            orderRepository.save(order);
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status == STATUS_COMMITTED) {
                        reservationService.release(orderId);
                    }
                }
            });
            expired++;
        }
        if (expired > 0) {
            log.info("Da het han {} don giu cho", expired);
        }
        return expired;
    }
}
