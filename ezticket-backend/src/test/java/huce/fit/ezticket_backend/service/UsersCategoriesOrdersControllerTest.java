package huce.fit.ezticket_backend.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.controller.CategoriesController;
import huce.fit.ezticket_backend.controller.OrdersController;
import huce.fit.ezticket_backend.controller.UsersController;
import huce.fit.ezticket_backend.dto.auth.ChangePasswordRequest;
import huce.fit.ezticket_backend.dto.auth.UpdateProfileRequest;
import huce.fit.ezticket_backend.dto.booking.HoldTicketRequest;
import huce.fit.ezticket_backend.dto.booking.HoldTicketResponse;
import huce.fit.ezticket_backend.dto.category.CategoryReq;
import huce.fit.ezticket_backend.dto.order.OrderResponse;
import huce.fit.ezticket_backend.entity.Category;
import huce.fit.ezticket_backend.entity.Order;
import huce.fit.ezticket_backend.entity.Ticket;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.OrderStatus;
import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.exception.BookingException;
import huce.fit.ezticket_backend.exception.GlobalExceptionHandler;
import huce.fit.ezticket_backend.repository.CategoryRepository;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.TicketRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import huce.fit.ezticket_backend.service.booking.BookingService;
import huce.fit.ezticket_backend.service.booking.OrderExpiryService;
import huce.fit.ezticket_backend.service.booking.OrderService;
import huce.fit.ezticket_backend.service.booking.PaymentService;
import huce.fit.ezticket_backend.service.mail.OrderMailService;
import huce.fit.ezticket_backend.service.pdf.TicketPdfService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@ExtendWith(MockitoExtension.class)
class UsersCategoriesOrdersControllerTest {

    private static final Clock CLOCK =
            Clock.fixed(Instant.parse("2026-12-07T15:00:00Z"), ZoneId.of("Asia/Ho_Chi_Minh"));

    @Mock UserRepository userRepository;
    @Mock OrderRepository orderRepository;
    @Mock CategoryRepository categoryRepository;
    @Mock EventRepository eventRepository;
    @Mock BookingService bookingService;
    @Mock OrderService orderService;
    @Mock OrderExpiryService orderExpiryService;
    @Mock PaymentService paymentService;
    @Mock TicketRepository ticketRepository;
    @Mock TicketPdfService ticketPdfService;
    @Mock OrderMailService orderMailService;
    @Mock PlatformTransactionManager transactionManager;

    private final ObjectMapper mapper = new ObjectMapper();
    private PasswordEncoder passwordEncoder;
    private UsersService usersService;
    private CategoriesService categoriesService;
    private OrdersService ordersService;
    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        usersService = new UsersService(userRepository, orderRepository, categoryRepository, eventRepository, passwordEncoder);
        ReflectionTestUtils.setField(usersService, "holdTtlSeconds", 600L);
        ReflectionTestUtils.setField(usersService, "cloudinaryApiKey", "cloud-key");
        ReflectionTestUtils.setField(usersService, "vnpayEnabled", true);
        ReflectionTestUtils.setField(usersService, "payosEnabled", true);

        categoriesService = new CategoriesService(categoryRepository, eventRepository, event -> {});

        lenient().when(transactionManager.getTransaction(any())).thenReturn(mock(TransactionStatus.class));
        ordersService = new OrdersService(
                bookingService,
                orderService,
                orderExpiryService,
                paymentService,
                orderRepository,
                ticketRepository,
                ticketPdfService,
                orderMailService,
                new TransactionTemplate(transactionManager),
                CLOCK);

        mockMvc = MockMvcBuilders.standaloneSetup(
                        new UsersController(usersService),
                        new CategoriesController(categoriesService),
                        new OrdersController(ordersService))
                .setCustomArgumentResolvers(new PageableHandlerMethodArgumentResolver())
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void getProfile_existingBuyer_returnsEmail() throws Exception {
        User buyer = buyerFixture();

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(buyer));
        var userAuth = new UsernamePasswordAuthenticationToken(
                "buyer@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        mockMvc.perform(get("/api/users/me").principal(userAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("buyer@ezticket.vn"));
    }

    @Test
    void updateProfile_paddedFields_returnsNormalizedProfile() throws Exception {
        User buyer = buyerFixture();

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(buyer));
        var userAuth = new UsernamePasswordAuthenticationToken(
                "buyer@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        mockMvc.perform(put("/api/users/profile")
                        .principal(userAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new UpdateProfileRequest("  Buyer Updated ", "  ", " TP.HCM "))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Buyer Updated"))
                .andExpect(jsonPath("$.address").value("TP.HCM"));
        assertThat(buyer.getPhone()).isNull();
    }

    @Test
    void changePassword_wrongCurrentPassword_returnsBadRequest() throws Exception {
        User buyer = buyerFixture();

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(buyer));
        var userAuth = new UsernamePasswordAuthenticationToken(
                "buyer@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        mockMvc.perform(put("/api/users/change-password")
                        .principal(userAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new ChangePasswordRequest("Wrong123", "NewPass123"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("WRONG_PASSWORD"));
    }

    @Test
    void changePassword_correctCurrentPassword_savesNewHash() throws Exception {
        User buyer = buyerFixture();

        when(userRepository.findByEmail("buyer@ezticket.vn")).thenReturn(Optional.of(buyer));
        var userAuth = new UsernamePasswordAuthenticationToken(
                "buyer@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        mockMvc.perform(put("/api/users/change-password")
                        .principal(userAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new ChangePasswordRequest("OldPass123", "NewPass123"))))
                .andExpect(status().isOk());
        assertThat(passwordEncoder.matches("NewPass123", buyer.getPasswordHash())).isTrue();
    }

    @Test
    void listUsers_existingOrders_includesOrderCounts() throws Exception {
        User buyer = buyerFixture();
        User admin = User.builder().id(1L).email("admin@ezticket.vn").fullName("Admin").role(UserRole.ADMIN).status(UserStatus.ACTIVE).build();
        when(userRepository.findAll()).thenReturn(List.of(admin, buyer));
        List<Object[]> countRows = new ArrayList<>();
        countRows.add(new Object[]{10L, 4L});
        when(orderRepository.countOrdersGroupedByUserId()).thenReturn(countRows);
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));

        mockMvc.perform(get("/api/admin/users").principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[1].orderCount").value(4));
    }

    @Test
    void updateUserStatus_lockingSelf_returnsBadRequest() throws Exception {
        User admin = User.builder().id(1L).email("admin@ezticket.vn").fullName("Admin").role(UserRole.ADMIN).status(UserStatus.ACTIVE).build();
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        when(userRepository.findById(1L)).thenReturn(Optional.of(admin));
        mockMvc.perform(put("/api/admin/users/1/status")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "LOCKED"))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errorCode").value("CANNOT_LOCK_SELF"));
    }

    @Test
    void updateUserStatus_lockingBuyer_returnsLockedStatus() throws Exception {
        User buyer = buyerFixture();
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        when(userRepository.findById(10L)).thenReturn(Optional.of(buyer));
        mockMvc.perform(put("/api/admin/users/10/status")
                        .principal(adminAuth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(Map.of("status", "LOCKED"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("LOCKED"));
    }

    @Test
    void getSettings_configuredGateways_returnsEnabledProviders() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        mockMvc.perform(get("/api/admin/settings").principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.cloudinaryConfigured").value(true))
                .andExpect(jsonPath("$.data.activePaymentGateways[0]").value("PayOS VietQR (Ngân hàng 24/7)"))
                .andExpect(jsonPath("$.data.activePaymentGateways[1]").value("Cổng thanh toán VNPay"));
    }

    @Test
    void getStats_availableSystem_returnsOperationalStatus() throws Exception {
        var adminAuth = new UsernamePasswordAuthenticationToken(
                "admin@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_ADMIN")));
        mockMvc.perform(get("/api/admin/stats").principal(adminAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.systemStatus").value("OPERATIONAL"));
    }

    @Test
    void listCategories_existingEvents_includesEventCounts() throws Exception {
        Category music = Category.builder().id(1L).name("Am nhac").slug("am-nhac").build();
        when(categoryRepository.findAllByOrderByCreatedAtDescIdDesc()).thenReturn(List.of(music));
        List<Object[]> catCounts = new ArrayList<>();
        catCounts.add(new Object[]{1L, 3L});
        when(eventRepository.countPublicEventsGroupedByCategoryId()).thenReturn(catCounts);

        mockMvc.perform(get("/api/categories"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].eventCount").value(3));
    }

    @Test
    void getCategory_existingId_returnsCategory() throws Exception {
        Category music = Category.builder().id(1L).name("Am nhac").slug("am-nhac").build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(music));
        mockMvc.perform(get("/api/categories/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.slug").value("am-nhac"));
    }

    @Test
    void createCategory_duplicateSlug_returnsConflict() throws Exception {
        when(categoryRepository.existsBySlug("am-nhac")).thenReturn(true);
        mockMvc.perform(post("/api/admin/categories")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new CategoryReq("Nhac moi", "am-nhac", "desc"))))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("SLUG_EXISTS"));
    }

    @Test
    void updateCategory_existingId_returnsUpdatedName() throws Exception {
        Category music = Category.builder().id(1L).name("Am nhac").slug("am-nhac").build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(music));
        when(categoryRepository.findAll()).thenReturn(List.of(music));
        when(categoryRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));
        mockMvc.perform(put("/api/admin/categories/1")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(new CategoryReq("Am nhac Moi", "am-nhac", "updated"))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.name").value("Am nhac Moi"));
    }

    @Test
    void deleteCategory_categoryInUse_returnsConflict() throws Exception {
        Category music = Category.builder().id(1L).name("Am nhac").slug("am-nhac").build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(music));
        when(eventRepository.countByCategoryId(1L)).thenReturn(2L);
        mockMvc.perform(delete("/api/admin/categories/1"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.errorCode").value("CATEGORY_IN_USE"));
    }

    @Test
    void deleteCategory_unusedCategory_deletesCategory() throws Exception {
        Category music = Category.builder().id(1L).name("Am nhac").slug("am-nhac").build();
        when(categoryRepository.findById(1L)).thenReturn(Optional.of(music));
        when(eventRepository.countByCategoryId(1L)).thenReturn(0L);
        mockMvc.perform(delete("/api/admin/categories/1"))
                .andExpect(status().isOk());
        verify(categoryRepository).delete(music);
    }

    @Test
    void createCategory_blankName_throwsAuthException() throws Exception {
        assertThatThrownBy(() -> categoriesService.createCategory(new CategoryReq("  ", "slug", null)))
                .isInstanceOf(AuthException.class);
    }

    @Test
    void hold_validRequest_returnsCreatedOrder() throws Exception {
        var auth = new UsernamePasswordAuthenticationToken(
                "buyer@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        var holdRes = new HoldTicketResponse(55L, "ORD-55", null, new BigDecimal("100000"), null, null);
        when(bookingService.hold(eq("buyer@ezticket.vn"), any())).thenReturn(holdRes);

        HoldTicketRequest holdReq = new HoldTicketRequest(List.of(new HoldTicketRequest.Item(1L, 1)));
        mockMvc.perform(post("/api/bookings/hold")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(mapper.writeValueAsString(holdReq)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.data.orderId").value(55));
    }

    @Test
    void listMine_defaultSort_returnsOrdersPage() throws Exception {
        var auth = new UsernamePasswordAuthenticationToken(
                "buyer@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        OrderResponse orderRes = OrderResponse.builder().id(55L).orderCode("ORD-55").status("PAID").build();
        PageRequest pageable = PageRequest.of(0, 10, org.springframework.data.domain.Sort.by(
                org.springframework.data.domain.Sort.Order.desc("createdAt"),
                org.springframework.data.domain.Sort.Order.desc("id")));
        when(orderService.listMine("buyer@ezticket.vn", null, pageable))
                .thenReturn(new PageImpl<>(List.of(orderRes), pageable, 1));

        mockMvc.perform(get("/api/orders/my").principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.content[0].orderCode").value("ORD-55"));
    }

    @Test
    void getDetail_owner_returnsOrder() throws Exception {
        var auth = new UsernamePasswordAuthenticationToken(
                "buyer@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        OrderResponse orderRes = OrderResponse.builder().id(55L).orderCode("ORD-55").status("PAID").build();
        when(orderService.getDetail(55L, "buyer@ezticket.vn", false)).thenReturn(orderRes);
        mockMvc.perform(get("/api/orders/55").principal(auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.orderCode").value("ORD-55"));
    }

    @Test
    void cancelOrder_reasonProvided_returnsOk() throws Exception {
        var auth = new UsernamePasswordAuthenticationToken(
                "buyer@ezticket.vn", "pw", List.of(new SimpleGrantedAuthority("ROLE_USER")));
        OrderResponse orderRes = OrderResponse.builder().id(55L).orderCode("ORD-55").status("PAID").build();
        when(orderService.cancel(55L, "buyer@ezticket.vn", false, "Doi y")).thenReturn(orderRes);
        mockMvc.perform(post("/api/orders/55/cancel")
                        .principal(auth)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"reason\":\"Doi y\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void resendOrderEmail_paidOrder_sendsPdfsToOverrideRecipient() throws Exception {
        Order paidOrder = Order.builder()
                .id(55L)
                .orderCode("ORD-55")
                .status(OrderStatus.PAID)
                .user(User.builder().email("buyer@ezticket.vn").build())
                .build();
        when(orderRepository.findForMail(55L)).thenReturn(Optional.of(paidOrder));
        when(ticketRepository.findByOrderId(55L)).thenReturn(List.of(Ticket.builder().id(101L).build()));
        mockMvc.perform(post("/api/admin/orders/55/resend-email")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"custom@ezticket.vn\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.recipientEmail").value("custom@ezticket.vn"))
                .andExpect(jsonPath("$.data.ticketCount").value(1));
        verify(ticketPdfService).getPdfBytes(101L);
        verify(orderMailService).sendOrderConfirmationStrict(55L, List.of(101L), "custom@ezticket.vn", null);
    }

    @Test
    void resendOrderEmail_unpaidOrder_throwsBookingException() throws Exception {
        Order unpaidOrder = Order.builder().id(56L).orderCode("ORD-56").status(OrderStatus.HOLDING).build();
        when(orderRepository.findForMail(56L)).thenReturn(Optional.of(unpaidOrder));
        assertThatThrownBy(() -> ordersService.resendOrderEmail(56L, null))
                .isInstanceOf(BookingException.class);
    }

    @Test
    void getOrdersSummary_mixedStatuses_returnsCountsAndPaidRevenue() throws Exception {
        List<Object[]> summaryRows = new ArrayList<>();
        summaryRows.add(new Object[]{OrderStatus.PAID, 3L, new BigDecimal("500000")});
        summaryRows.add(new Object[]{OrderStatus.HOLDING, 2L, new BigDecimal("200000")});
        summaryRows.add(new Object[]{OrderStatus.EXPIRED, 1L, new BigDecimal("100000")});
        summaryRows.add(new Object[]{OrderStatus.CANCELLED, 1L, new BigDecimal("100000")});
        when(orderRepository.summarizeByStatus()).thenReturn(summaryRows);
        Map<String, Object> summary = ordersService.getOrdersSummary();
        assertThat(summary.get("total")).isEqualTo(7L);
        assertThat(summary.get("paid")).isEqualTo(3L);
        assertThat(summary.get("totalRevenue")).isEqualTo(500000L);
    }

    @Test
    void expireOverdue_noExpiredOrders_returnsZero() throws Exception {
        assertThat(ordersService.expireOverdue(LocalDateTime.now(CLOCK))).isZero();
    }

    private User buyerFixture() {
        return User.builder().id(10L).fullName("Buyer Test").email("buyer@ezticket.vn")
                .passwordHash(passwordEncoder.encode("OldPass123"))
                .phone("0901112223").address("Ha Noi")
                .role(UserRole.USER).status(UserStatus.ACTIVE).build();
    }
}
