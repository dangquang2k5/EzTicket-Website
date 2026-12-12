package huce.fit.ezticket_backend.service.payment;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

class DemoPaymentPolicyTest {
    @Test
    void enabled_withoutLocalOptIn_returnsFalse() {
        assertThat(new DemoPaymentPolicy(new MockEnvironment()).enabled()).isFalse();
    }

    @Test
    void enabled_withLocalOptIn_returnsTrue() {
        var environment = new MockEnvironment().withProperty("app.payment.demo-enabled", "true");
        assertThat(new DemoPaymentPolicy(environment).enabled()).isTrue();
    }
}
