package huce.fit.ezticket_backend.dto.payment;

public record PaymentConfigResponse(boolean vnpayEnabled, boolean payosEnabled, boolean demoEnabled) {}
