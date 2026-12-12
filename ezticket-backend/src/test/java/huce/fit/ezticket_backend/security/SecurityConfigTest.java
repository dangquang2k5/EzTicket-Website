package huce.fit.ezticket_backend.security;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;

class SecurityConfigTest {

    @Test
    void passwordEncoder_validPassword_producesMatchingBcryptHash() throws Exception {
        SecurityConfig config = new SecurityConfig(mock(JwtAuthenticationFilter.class));
        var encoder = config.passwordEncoder();
        assertThat(encoder).isInstanceOf(BCryptPasswordEncoder.class);

        String hash = encoder.encode("Secret123");
        assertThat(hash).isNotEqualTo("Secret123");
        assertThat(encoder.matches("Secret123", hash)).isTrue();
    }

    @Test
    void passwordEncoder_wrongPassword_doesNotMatchHash() throws Exception {
        SecurityConfig config = new SecurityConfig(mock(JwtAuthenticationFilter.class));
        var encoder = config.passwordEncoder();
        String hash = encoder.encode("Secret123");
        assertThat(encoder.matches("Wrong", hash)).isFalse();
    }

    @Test
    void authenticationManager_springConfigurationProvided_returnsConfiguredManager() throws Exception {
        SecurityConfig config = new SecurityConfig(mock(JwtAuthenticationFilter.class));
        AuthenticationConfiguration authConfig = mock(AuthenticationConfiguration.class);
        AuthenticationManager expected = mock(AuthenticationManager.class);
        when(authConfig.getAuthenticationManager()).thenReturn(expected);

        assertThat(config.authenticationManager(authConfig)).isSameAs(expected);
    }

    @Test
    void corsConfigurationSource_paddedOrigins_returnsSanitizedSecureConfiguration() throws Exception {
        SecurityConfig config = new SecurityConfig(mock(JwtAuthenticationFilter.class));
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/events");

        CorsConfigurationSource customSource = config.corsConfigurationSource(
                List.of(" https://ezticket.vn ", "  ", "http://localhost:3000"));
        CorsConfiguration custom = customSource.getCorsConfiguration(request);
        assertThat(custom).isNotNull();
        assertThat(custom.getAllowedOrigins()).containsExactly("https://ezticket.vn", "http://localhost:3000");
        assertThat(custom.getAllowCredentials()).isTrue();
        assertThat(custom.getAllowedMethods()).contains("GET", "POST", "PUT", "DELETE", "OPTIONS");
        assertThat(custom.getAllowedHeaders()).contains("Authorization", "Content-Type");
    }

    @Test
    void corsConfigurationSource_nullOrigins_usesLocalhostDefault() throws Exception {
        SecurityConfig config = new SecurityConfig(mock(JwtAuthenticationFilter.class));
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/events");
        CorsConfiguration fallbackNull = config.corsConfigurationSource(null).getCorsConfiguration(request);
        assertThat(fallbackNull).isNotNull();
        assertThat(fallbackNull.getAllowedOrigins()).containsExactly("http://localhost:3000");
    }

    @Test
    void corsConfigurationSource_blankOrigins_usesLocalhostDefault() throws Exception {
        SecurityConfig config = new SecurityConfig(mock(JwtAuthenticationFilter.class));
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/events");
        CorsConfiguration fallbackBlank = config.corsConfigurationSource(Arrays.asList("   ", ""))
                .getCorsConfiguration(request);
        assertThat(fallbackBlank).isNotNull();
        assertThat(fallbackBlank.getAllowedOrigins()).containsExactly("http://localhost:3000");
    }
}
