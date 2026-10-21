package huce.fit.ezticket_backend.service.booking;

import huce.fit.ezticket_backend.repository.OrderRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Clock;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
public class OrderExpiryService {
    private final OrderRepository orders;
    private final Clock bookingClock;

    // Availability already ignores expired holds; this job only updates their displayed status.
    @Scheduled(fixedDelayString = "${app.booking.expiry-scan-ms:30000}",
            initialDelayString = "${app.booking.expiry-scan-ms:30000}")
    @Transactional
    public int expireOverdueHolds() {
        return orders.expireHolds(LocalDateTime.now(bookingClock));
    }
}
