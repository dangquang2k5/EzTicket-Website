package huce.fit.ezticket_backend.config;

import jakarta.validation.constraints.AssertTrue;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import org.springframework.validation.annotation.Validated;

import java.net.URI;

@Getter
@Setter
@Component
@Validated
@ConfigurationProperties(prefix = "app.payment.payos")
public class PayosProperties {

    private boolean enabled = false;
    private String clientId = "";
    private String apiKey = "";
    private String checksumKey = "";
    private String baseUrl = "https://api-merchant.payos.vn";
    private String returnUrl = "http://localhost:8080/api/payments/payos/return";
    private String cancelUrl = "http://localhost:8080/api/payments/payos/return";
    private String resultUrl = "http://localhost:3000/payments/result";

    public boolean isReady() {
        return enabled
                && StringUtils.hasText(clientId)
                && StringUtils.hasText(apiKey)
                && StringUtils.hasText(checksumKey)
                && isValidHttpUrl(baseUrl)
                && isValidHttpUrl(returnUrl)
                && isValidHttpUrl(cancelUrl);
    }

    @AssertTrue(message = "PayOS configuration requires client-id, api-key, checksum-key, and valid URLs when enabled=true")
    public boolean isConfigurationValid() {
        if (!enabled) {
            return true;
        }
        return StringUtils.hasText(clientId)
                && StringUtils.hasText(apiKey)
                && StringUtils.hasText(checksumKey)
                && isValidHttpUrl(baseUrl)
                && isValidHttpUrl(returnUrl)
                && isValidHttpUrl(cancelUrl)
                && isValidHttpUrl(resultUrl);
    }

    private boolean isValidHttpUrl(String value) {
        if (!StringUtils.hasText(value)) {
            return false;
        }
        try {
            URI uri = URI.create(value.trim());
            String scheme = uri.getScheme();
            return ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme))
                    && StringUtils.hasText(uri.getHost());
        } catch (IllegalArgumentException ex) {
            return false;
        }
    }
}
