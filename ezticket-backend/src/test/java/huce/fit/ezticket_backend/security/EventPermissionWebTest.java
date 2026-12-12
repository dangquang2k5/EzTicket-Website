package huce.fit.ezticket_backend.security;

import huce.fit.ezticket_backend.controller.EventsController;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.service.EventsService;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(EventsController.class)
@Import(SecurityConfig.class)
class EventPermissionWebTest {
    @Autowired MockMvc mvc;
    @MockBean UserRepository users;
    @MockBean JwtUtils jwt;
    @MockBean EventsService events;

    @Test
    void createEvent_scheduledEventWithoutShowingCreatePermission_returnsForbidden() throws Exception {
        when(jwt.isTokenType("test-token", "access")).thenReturn(true);
        when(jwt.getEmailFromToken("test-token")).thenReturn("editor@example.test");
        when(users.findActiveAuthorities("editor@example.test")).thenReturn(List.of("ROLE_ADMIN", "event.create"));
        mvc.perform(post("/api/admin/events").header("Authorization", "Bearer test-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Concert\",\"startTime\":\"2099-01-01T19:00:00\"}"))
                .andExpect(status().isForbidden());
        verifyNoInteractions(events);
    }

    @Test
    void createEvent_anonymousRequest_returnsUnauthorized() throws Exception {
        var request = post("/api/admin/events").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Concert\",\"organizerName\":\"EzTicket\"}");
        mvc.perform(request).andExpect(status().isUnauthorized());
        verifyNoInteractions(events);
    }

    @Test
    void createEvent_userRole_returnsForbidden() throws Exception {
        String email = "admin@example.test";
        when(jwt.isTokenType("test-token", "access")).thenReturn(true);
        when(jwt.getEmailFromToken("test-token")).thenReturn(email);
        when(users.findActiveAuthorities(email)).thenReturn(List.of("ROLE_USER"));
        var request = post("/api/admin/events").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Concert\",\"organizerName\":\"EzTicket\"}");
        request.header("Authorization", "Bearer test-token");
        mvc.perform(request).andExpect(status().isForbidden());
        verifyNoInteractions(events);
    }

    @Test
    void createEvent_adminWithCreatePermission_returnsCreated() throws Exception {
        String email = "admin@example.test";
        when(jwt.isTokenType("test-token", "access")).thenReturn(true);
        when(jwt.getEmailFromToken("test-token")).thenReturn(email);
        when(users.findActiveAuthorities(email)).thenReturn(List.of("ROLE_ADMIN", "event.create"));
        var request = post("/api/admin/events").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Concert\",\"organizerName\":\"EzTicket\"}");
        request.header("Authorization", "Bearer test-token");
        mvc.perform(request).andExpect(status().isCreated());
        verify(events, times(1)).createEvent(any(), eq(email), eq(false));
    }

    @Test
    void createEvent_adminWithoutCreatePermission_returnsForbidden() throws Exception {
        String email = "admin@example.test";
        when(jwt.isTokenType("test-token", "access")).thenReturn(true);
        when(jwt.getEmailFromToken("test-token")).thenReturn(email);
        when(users.findActiveAuthorities(email)).thenReturn(List.of("ROLE_ADMIN"));
        var request = post("/api/admin/events").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Concert\",\"organizerName\":\"EzTicket\"}");
        request.header("Authorization", "Bearer test-token");
        mvc.perform(request).andExpect(status().isForbidden());
        verifyNoInteractions(events);
    }

    @Test
    void createEvent_permissionRevokedAfterRequest_deniesSameToken() throws Exception {
        String email = "admin@example.test";
        when(jwt.isTokenType("test-token", "access")).thenReturn(true);
        when(jwt.getEmailFromToken("test-token")).thenReturn(email);
        when(users.findActiveAuthorities(email)).thenReturn(
                List.of("ROLE_ADMIN", "event.create"), List.of("ROLE_ADMIN"));
        var request = post("/api/admin/events").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"Concert\",\"organizerName\":\"EzTicket\"}");
        request.header("Authorization", "Bearer test-token");
        mvc.perform(request).andExpect(status().isCreated());
        mvc.perform(request).andExpect(status().isForbidden());
        verify(events, times(1)).createEvent(any(), eq(email), eq(false));
    }
}
