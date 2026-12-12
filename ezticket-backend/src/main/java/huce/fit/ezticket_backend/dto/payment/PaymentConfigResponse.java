package huce.fit.ezticket_backend.dto.payment;

public record PaymentConfigResponse(boolean vnpayEnabled, boolean payosEnabled) {

    public PaymentConfigResponse(boolean vnpayEnabled) {
        this(vnpayEnabled, false);
    }
}
