package huce.fit.ezticket_backend.service.payment;

import huce.fit.ezticket_backend.exception.PaymentException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

/** Require an explicit opt-in and never let a demo flag override a production profile. */
@Component
public record DemoPaymentPolicy(boolean enabled) {
    @Autowired
    public DemoPaymentPolicy(Environment environment) {
        this(!environment.acceptsProfiles(Profiles.of("prod", "production"))
                && environment.getProperty("app.payment.demo-enabled", Boolean.class, false));
    }

    public void requireEnabled() {
        if (!enabled) {
            throw new PaymentException(HttpStatus.FORBIDDEN, "DEMO_PAYMENT_DISABLED",
                    "Thanh toán giả lập đang tắt. Vui lòng chọn cổng thanh toán được hỗ trợ.");
        }
    }
}
