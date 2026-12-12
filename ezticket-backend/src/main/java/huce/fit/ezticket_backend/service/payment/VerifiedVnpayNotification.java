package huce.fit.ezticket_backend.service.payment;

import java.time.LocalDateTime;

public record VerifiedVnpayNotification(
        String requestReference,
        long amount,
        String transactionNo,
        String responseCode,
        String transactionStatus,
        LocalDateTime payDate) {

    public boolean successful() {
        return "00".equals(responseCode) && "00".equals(transactionStatus);
    }

    public boolean needsReview() {
        return "07".equals(responseCode) || "07".equals(transactionStatus) || "04".equals(transactionStatus);
    }

    public boolean hasTransactionNumber() {
        return Long.parseLong(transactionNo) > 0;
    }

    public String paymentReference() {
        return "VNPAY:" + transactionNo;
    }
}
