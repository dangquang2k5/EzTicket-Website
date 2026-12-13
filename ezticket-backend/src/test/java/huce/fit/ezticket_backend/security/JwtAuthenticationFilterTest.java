package huce.fit.ezticket_backend.security;

import huce.fit.ezticket_backend.entity.enums.*;
import huce.fit.ezticket_backend.repository.UserRepository;
import jakarta.servlet.FilterChain;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.*;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import java.util.List;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class JwtAuthenticationFilterTest {
    @Mock JwtUtils jwt;
    @Mock UserRepository users;
    @Mock FilterChain chain;
    @InjectMocks JwtAuthenticationFilter filter;
    private MockHttpServletRequest request;
    private MockHttpServletResponse response;

    @BeforeEach void setup() {
        SecurityContextHolder.clearContext();
        request = new MockHttpServletRequest("GET", "/api/tickets/my");
        response = new MockHttpServletResponse();
    }
    @AfterEach void clearSecurityContext() { SecurityContextHolder.clearContext(); }

    private void accessToken() {
        request.addHeader("Authorization", "Bearer signed-token");
        when(jwt.isTokenType("signed-token", "access")).thenReturn(true);
        when(jwt.getEmailFromToken("signed-token")).thenReturn("buyer@test.local");
    }

    @ParameterizedTest @EnumSource(UserRole.class)
    void authenticate_activeAccount_usesCurrentDatabaseRole(UserRole role) throws Exception {
        accessToken();
        when(users.findActiveAuthorities("buyer@test.local"))
                .thenReturn(List.of("ROLE_" + role.name(), "order.read.own"));
        filter.doFilter(request, response, chain);
        var authentication = SecurityContextHolder.getContext().getAuthentication();
        assertThat(authentication.getName()).isEqualTo("buyer@test.local");
        assertThat(authentication.getAuthorities()).extracting("authority").containsExactlyInAnyOrder("ROLE_" + role.name(), "order.read.own");
        verify(jwt, never()).getRoleFromToken(anyString());
        verify(chain).doFilter(request, response);
    }

    @Test void authenticate_lockedAccount_leavesRequestUnauthenticated() throws Exception {
        accessToken();
        when(users.findActiveAuthorities("buyer@test.local")).thenReturn(List.of());
        filter.doFilter(request, response, chain);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        verify(chain).doFilter(request, response);
    }

    @Test void authenticate_deletedAccount_leavesRequestUnauthenticated() throws Exception {
        accessToken();
        when(users.findActiveAuthorities("buyer@test.local")).thenReturn(List.of());
        filter.doFilter(request, response, chain);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    @Test void authenticate_refreshToken_leavesRequestUnauthenticated() throws Exception {
        request.addHeader("Authorization", "Bearer refresh-token");
        when(jwt.isTokenType("refresh-token", "access")).thenReturn(false);
        filter.doFilter(request, response, chain);
        verifyNoInteractions(users);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
    }

    @Test void authenticate_tokenExpiresDuringParsing_continuesWithoutServerError() throws Exception {
        request.addHeader("Authorization", "Bearer signed-token");
        when(jwt.isTokenType("signed-token", "access")).thenReturn(true);
        when(jwt.getEmailFromToken("signed-token")).thenThrow(new io.jsonwebtoken.MalformedJwtException("invalid during reparse"));
        filter.doFilter(request, response, chain);
        assertThat(SecurityContextHolder.getContext().getAuthentication()).isNull();
        verify(chain).doFilter(request, response);
        verifyNoInteractions(users);
    }

    @Test void authenticate_missingToken_skipsDatabaseLookup() throws Exception {
        filter.doFilter(request, response, chain);
        verifyNoInteractions(jwt, users);
        verify(chain).doFilter(request, response);
    }
}
