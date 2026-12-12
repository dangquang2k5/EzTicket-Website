package huce.fit.ezticket_backend.config;

import jakarta.validation.constraints.AssertTrue;
import java.net.URI;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

@Component
@ConfigurationProperties(prefix = "app.payment.vnpay")
@Validated
@Getter
@Setter
public class VnpayProperties {
    private boolean enabled;
    private String tmnCode = "";
    private String hashSecret = "";
    private String payUrl = "https://sandbox.vnpayment.vn/paymentv2/vpcpay.html";
    private String returnUrl = "http://localhost:8080/api/payments/vnpay/return";
    private String resultUrl = "http://localhost:3000/payments/result";
    private boolean allowReturnConfirm;

    @AssertTrue(message = "Enabled VNPay requires an 8-character merchant code, hash secret and valid HTTP(S) URLs")
    public boolean isConfigurationValid() {
        if (!enabled) {
            return true;
        }
        return tmnCode != null && tmnCode.matches("[A-Za-z0-9]{8}")
                && hashSecret != null && !hashSecret.isBlank()
                && validUrl(payUrl) && validUrl(returnUrl) && validUrl(resultUrl);
    }

    public boolean isReady() {
        return enabled && isConfigurationValid();
    }

    private boolean validUrl(String value) {
        try {
            URI uri = URI.create(value);
            return uri.getHost() != null
                    && uri.getRawQuery() == null
                    && uri.getFragment() == null
                    && uri.getUserInfo() == null
                    && ("https".equals(uri.getScheme())
                    || ("http".equals(uri.getScheme())
                    && ("localhost".equals(uri.getHost()) || "127.0.0.1".equals(uri.getHost()))));
        } catch (RuntimeException e) {
            return false;
        }
    }
}
