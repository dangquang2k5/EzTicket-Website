package huce.fit.ezticket_backend.service.booking;

import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** Chạy job quét đơn hết hạn (BR-02) và đồng bộ trạng thái sự kiện quá khứ định kỳ theo bookingClock. */
@Component
@RequiredArgsConstructor
public class OrderExpiryScheduler {

    private final OrderExpiryService orderExpiryService;

    @Scheduled(fixedDelayString = "${app.booking.expiry-scan-ms:30000}")
    public void scan() {
        var due = orderExpiryService.dueWork();
        if (due.getHolds()) orderExpiryService.expireOverdueHolds();
        if (due.getSchedules()) orderExpiryService.syncPastShowingsAndEvents();
    }
}
