package huce.fit.ezticket_backend.dto.payment;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Pattern;
import java.util.List;

public record CreatePaymentRequest(
        @Pattern(regexp = "[A-Za-z0-9]{2,20}") String bankCode,
        @Pattern(regexp = "vn|en") String locale,
        @Valid CheckoutDetailsRequest details,
        String buyerName,
        String buyerEmail,
        String buyerPhone,
        String buyerAddress,
        List<String> holderNames) {

    public CreatePaymentRequest(String bankCode, String locale) {
        this(bankCode, locale, null, null, null, null, null, null);
    }

    public CheckoutDetailsRequest toCheckoutDetails() {
        if (details != null) {
            return details;
        }
        if (buyerName == null && buyerEmail == null && buyerPhone == null
                && buyerAddress == null && holderNames == null) {
            return null;
        }
        return new CheckoutDetailsRequest(buyerName, buyerEmail, buyerPhone, buyerAddress, holderNames);
    }
}
