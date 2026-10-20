package huce.fit.ezticket_backend.service.booking;

import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

/** Chay job quet don het han dinh ky (BR-02). */
@Component
@RequiredArgsConstructor
public class OrderExpiryScheduler {

    private final OrderExpiryService orderExpiryService;

    @Scheduled(fixedDelayString = "${app.booking.expiry-scan-ms:30000}")
    public void scan() {
        orderExpiryService.expireOverdue(LocalDateTime.now());
    }
}
