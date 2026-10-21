package huce.fit.ezticket_backend.dto.payment;

import jakarta.validation.constraints.Pattern;

public record CreatePaymentRequest(
        @Pattern(regexp = "[A-Za-z0-9]{2,20}") String bankCode,
        @Pattern(regexp = "vn|en") String locale) { }
