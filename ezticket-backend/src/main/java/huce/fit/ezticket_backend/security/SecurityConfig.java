package huce.fit.ezticket_backend.security;

import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.env.Environment;
import org.springframework.http.HttpMethod;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import java.util.List;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private static final String[] DOCUMENTATION_PATHS = {
            "/v3/api-docs", "/v3/api-docs/**", "/v3/api-docs.yaml", "/swagger-ui.html", "/swagger-ui/**"
    };

    private final JwtAuthenticationFilter jwtAuthenticationFilter;

    // Tiêu chuẩn 1: Mã hóa mật khẩu bằng BCrypt
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration config) throws Exception {
        return config.getAuthenticationManager();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http, Environment environment) throws Exception {
        boolean documentation = environment.matchesProfiles("(local | dev | test) & !prod & !production")
                && environment.getProperty("springdoc.api-docs.enabled", Boolean.class, false);
        http
                .cors(cors -> {})
                .csrf(csrf -> csrf.disable())
                .exceptionHandling(errors -> errors
                        .authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED))
                        .accessDeniedHandler((request, response, denied) -> response.setStatus(HttpStatus.FORBIDDEN.value())))
                .sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> {
                    if (documentation) {
                        auth.requestMatchers(HttpMethod.GET, DOCUMENTATION_PATHS).permitAll();
                    }
                    auth
                        // Do not expose the UI, even via the underlying WebJar or an authenticated session.
                        .requestMatchers(DOCUMENTATION_PATHS).denyAll()
                        .requestMatchers("/webjars/swagger-ui/**").denyAll()
                        .dispatcherTypeMatchers(jakarta.servlet.DispatcherType.ERROR).permitAll()
                        // Các endpoint hồ sơ yêu cầu đăng nhập (profile, đổi mật khẩu, thông tin user)
                        .requestMatchers(HttpMethod.GET, "/api/users/me", "/api/auth/me").authenticated()
                        .requestMatchers(HttpMethod.PUT, "/api/users/profile", "/api/users/change-password",
                                "/api/auth/profile", "/api/auth/change-password").authenticated()
                        // Các endpoint auth công khai (đăng ký, đăng nhập, refresh token, đăng xuất, quên mật khẩu)
                        .requestMatchers("/api/auth/**").permitAll()
                        .requestMatchers("/ws-ezticket", "/ws-ezticket/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/payments/config", "/api/payments/vnpay/return", "/api/payments/vnpay/ipn", "/api/payments/payos/return").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/payments/payos/webhook").permitAll()
                        .requestMatchers("/api/payments/**").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/events/**", "/api/categories/**").permitAll()
                        // Tiêu chuẩn 4: Guards ngăn tài khoản thường truy cập endpoint quản trị viên
                        .requestMatchers("/api/admin/**").hasRole("ADMIN")
                        // <!-- SCRUM-29: [GĐ2] soát vé chỉ trên Web Admin (C-06) -->
                        .requestMatchers("/api/tickets/verify", "/api/tickets/*/check-in").hasRole("ADMIN")
                        .requestMatchers("/api/tickets/**").authenticated()
                        .anyRequest().authenticated();
                })
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class);

        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${app.cors.allowed-origins:http://localhost:3000}") List<String> origins) {
        CorsConfiguration cors = new CorsConfiguration();
        List<String> sanitizedOrigins = origins == null
                ? List.of("http://localhost:3000")
                : origins.stream().map(String::trim).filter(s -> !s.isEmpty()).toList();
        cors.setAllowedOrigins(sanitizedOrigins.isEmpty() ? List.of("http://localhost:3000") : sanitizedOrigins);
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "X-Requested-With"));
        cors.setAllowCredentials(true);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cors);
        return source;
    }
}
