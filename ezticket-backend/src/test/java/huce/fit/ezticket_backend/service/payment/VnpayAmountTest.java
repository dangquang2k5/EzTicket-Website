package huce.fit.ezticket_backend.service.payment;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import huce.fit.ezticket_backend.exception.PaymentException;
import java.math.BigDecimal;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.NullSource;
import org.junit.jupiter.params.provider.ValueSource;

class VnpayAmountTest {
    @ParameterizedTest
    @CsvSource({"0.01,1", "100000,10000000", "150000.00,15000000", "100000.25,10000025", "9999999999.99,999999999999"})
    void amountInProviderUnits_supportedAmount_convertsExactly(String value, long expected) {
        assertThat(VnpayGateway.amountInMinorUnits(new BigDecimal(value))).isEqualTo(expected);
    }

    @ParameterizedTest
    @NullSource
    @ValueSource(strings = {"0", "-1", "0.001", "10000000000", "1E40"})
    void amountInProviderUnits_unsupportedAmount_throwsPaymentException(String value) {
        var amount = value == null ? null : new BigDecimal(value);
        assertThatThrownBy(() -> VnpayGateway.amountInMinorUnits(amount))
                .isInstanceOf(PaymentException.class)
                .extracting("errorCode")
                .isEqualTo("INVALID_PAYMENT_AMOUNT");
    }
}
