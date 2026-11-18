package huce.fit.ezticket_backend.config;

import huce.fit.ezticket_backend.entity.Category;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.EventShowing;
import huce.fit.ezticket_backend.entity.TicketType;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.EventStatus;
import huce.fit.ezticket_backend.entity.enums.TicketTypeStatus;
import huce.fit.ezticket_backend.entity.enums.UserRole;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.repository.CategoryRepository;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.TicketTypeRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDateTime;
import java.util.List;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * SCRUM-20: Nap du lieu mau khi ung dung khoi dong.
 * Co lap transaction tung muc bang TransactionTemplate (M-09) de loi constraint o 1 ban ghi
 * khong danh dau rollback-only cho toan bo qua trinh seed.
 */
@Component
@ConditionalOnProperty(name = "app.seed.enabled", havingValue = "true", matchIfMissing = true)
public class DataSeeder implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataSeeder.class);

    private final UserRepository userRepository;
    private final CategoryRepository categoryRepository;
    private final EventRepository eventRepository;
    private final TicketTypeRepository ticketTypeRepository;
    private final PasswordEncoder passwordEncoder;
    private final Clock bookingClock;
    private final TransactionTemplate txTemplate;

    private final boolean enabled;
    private final String adminEmail;
    private final String adminPassword;
    private final String adminName;

    public DataSeeder(
            UserRepository userRepository,
            CategoryRepository categoryRepository,
            EventRepository eventRepository,
            TicketTypeRepository ticketTypeRepository,
            PasswordEncoder passwordEncoder,
            Clock bookingClock,
            boolean enabled,
            String adminEmail,
            String adminPassword,
            String adminName) {
        this(userRepository, categoryRepository, eventRepository, ticketTypeRepository,
                passwordEncoder, bookingClock, null, enabled, adminEmail, adminPassword, adminName);
    }

    @Autowired
    public DataSeeder(
            UserRepository userRepository,
            CategoryRepository categoryRepository,
            EventRepository eventRepository,
            TicketTypeRepository ticketTypeRepository,
            PasswordEncoder passwordEncoder,
            Clock bookingClock,
            PlatformTransactionManager transactionManager,
            @Value("${app.seed.enabled:true}") boolean enabled,
            @Value("${app.seed.admin-email:}") String adminEmail,
            @Value("${app.seed.admin-password:}") String adminPassword,
            @Value("${app.seed.admin-name:EzTicket Admin}") String adminName) {
        this.userRepository = userRepository;
        this.categoryRepository = categoryRepository;
        this.eventRepository = eventRepository;
        this.ticketTypeRepository = ticketTypeRepository;
        this.passwordEncoder = passwordEncoder;
        this.bookingClock = bookingClock;
        if (transactionManager != null) {
            TransactionTemplate tpl = new TransactionTemplate(transactionManager);
            tpl.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
            this.txTemplate = tpl;
        } else {
            this.txTemplate = null;
        }
        this.enabled = enabled;
        this.adminEmail = adminEmail == null ? "" : adminEmail.trim();
        this.adminPassword = adminPassword == null ? "" : adminPassword;
        this.adminName = adminName == null || adminName.isBlank() ? "EzTicket Admin" : adminName.trim();
    }

    @Override
    public void run(String... args) {
        if (!enabled) {
            log.info("DataSeeder: bo qua nap du lieu mau (app.seed.enabled=false)");
            return;
        }
        try {
            User admin = seedAdmin();
            if (admin == null) {
                log.error("DataSeeder: KHONG tao duoc Admin seed (email={}), bo qua seed category/event",
                        adminEmail);
                return;
            }
            seedCategories();
            seedEvents(admin);
            log.info("DataSeeder: nap du lieu mau hoan tat");
        } catch (Exception e) {
            // Khong de seed lam sap app (AC-7).
            log.error("DataSeeder: loi khong mong doi khi nap du lieu mau: {}", e.getMessage(), e);
        }
    }

    User seedAdmin() {
        if (adminEmail.isBlank() || adminPassword.isBlank()) {
            log.error("DataSeeder: thieu cau hinh app.seed.admin-email hoac app.seed.admin-password, "
                    + "khong the tao Admin seed");
            return null;
        }
        try {
            return inIsolatedTx(() -> userRepository.findByEmail(adminEmail)
                    .orElseGet(() -> userRepository.save(User.builder()
                            .fullName(adminName)
                            .email(adminEmail)
                            .passwordHash(passwordEncoder.encode(adminPassword))
                            .role(UserRole.ADMIN)
                            .status(UserStatus.ACTIVE)
                            .build())));
        } catch (Exception e) {
            log.error("DataSeeder: loi khi tao Admin seed: {}", e.getMessage(), e);
            return null;
        }
    }

    void seedCategories() {
        List<Category> defaults = List.of(
                Category.builder().name("Âm nhạc").slug("am-nhac")
                        .description("Các sự kiện âm nhạc, liveshow, hòa nhạc").build(),
                Category.builder().name("Thể thao").slug("the-thao")
                        .description("Giải đấu, trận bóng đá, sự kiện thể thao").build(),
                Category.builder().name("Hội thảo & Workshop").slug("hoi-thao-workshop")
                        .description("Hội thảo, workshop, khóa học kỹ năng").build());
        for (Category category : defaults) {
            try {
                inIsolatedTx(() -> {
                    if (categoryRepository.existsBySlug(category.getSlug())) {
                        log.info("DataSeeder: category '{}' da ton tai, bo qua", category.getSlug());
                        return null;
                    }
                    categoryRepository.save(category);
                    log.info("DataSeeder: da tao category '{}'", category.getSlug());
                    return null;
                });
            } catch (Exception e) {
                log.error("DataSeeder: loi khi tao category '{}': {}",
                        category.getSlug(), e.getMessage(), e);
            }
        }
    }

    void seedEvents(User admin) {
        LocalDateTime now = LocalDateTime.now(bookingClock);
        List<EventSeed> defaults = List.of(
                new EventSeed("am-nhac", "Lễ hội Âm nhạc Mùa Hè",
                        "le-hoi-am-nhac-mua-he",
                        "Lễ hội âm nhạc mùa hè với sự tham gia của nhiều nghệ sĩ nổi tiếng trong và ngoài nước.",
                        "https://images.unsplash.com/photo-1470229722913-7c0e2dbbafd3?auto=format&fit=crop&w=1200&q=80",
                        "Sân vận động Mỹ Đình", "Hà Nội", now.plusDays(30), 8,
                        new BigDecimal("1500000"), new BigDecimal("500000"), 500, 2000),
                new EventSeed("the-thao", "Giải Bóng đá Sinh viên Toàn quốc",
                        "giai-bong-da-sinh-vien-toan-quoc",
                        "Giải bóng đá sinh viên toàn quốc: vòng chung kết giữa 8 đội mạnh nhất cả nước.",
                        "https://images.unsplash.com/photo-1518604666860-9ed391f76460?auto=format&fit=crop&w=1200&q=80",
                        "Sân Thống Nhất", "TP. Hồ Chí Minh", now.plusDays(45), 4,
                        new BigDecimal("300000"), new BigDecimal("100000"), 1000, 5000),
                new EventSeed("hoi-thao-workshop", "Hội thảo Công nghệ & Đổi mới Sáng tạo",
                        "hoi-thao-cong-nghe-doi-moi-sang-tao",
                        "Hội thảo công nghệ quy tụ các diễn giả đầu ngành về AI, chuyển đổi số và khởi nghiệp.",
                        "https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80",
                        "Trung tâm Hội nghị Quốc gia", "Hà Nội", now.plusDays(60), 9,
                        new BigDecimal("800000"), new BigDecimal("200000"), 300, 1000),
                new EventSeed("am-nhac", "Đêm nhạc Acoustic Bên Hồ",
                        "dem-nhac-acoustic-ben-ho",
                        "Đêm nhạc acoustic lãng mạn bên hồ với guitar, piano và giọng ca trẻ đầy cảm xúc.",
                        "https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1200&q=80",
                        "Nhà hát Lớn Hà Nội", "Hà Nội", now.plusDays(35), 3,
                        new BigDecimal("600000"), new BigDecimal("250000"), 200, 800),
                new EventSeed("hoi-thao-workshop", "Workshop Khởi nghiệp & Marketing Số",
                        "workshop-khoi-nghiep-marketing-so",
                        "Workshop thực chiến về khởi nghiệp, marketing số và bán hàng đa kênh cho người mới.",
                        "https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1200&q=80",
                        "SECC Saigon Exhibition", "TP. Hồ Chí Minh", now.plusDays(50), 6,
                        new BigDecimal("500000"), new BigDecimal("150000"), 250, 700));
        for (EventSeed seed : defaults) {
            try {
                inIsolatedTx(() -> {
                    seedEvent(admin, seed);
                    return null;
                });
            } catch (Exception e) {
                log.error("DataSeeder: loi khi tao event '{}': {}", seed.slug, e.getMessage(), e);
            }
        }
    }

    private void seedEvent(User admin, EventSeed seed) {
        if (eventRepository.existsBySlug(seed.slug)) {
            log.info("DataSeeder: event '{}' da ton tai, bo qua", seed.slug);
            return;
        }
        Category category = categoryRepository.findAll().stream()
                .filter(c -> seed.categorySlug.equals(c.getSlug()))
                .findFirst()
                .orElseThrow(() -> new IllegalStateException(
                        "Khong tim thay category '" + seed.categorySlug + "' de tao event '" + seed.slug + "'"));
        LocalDateTime endTime = seed.startTime.plusHours(seed.durationHours);
        Event event = Event.builder()
                .category(category)
                .title(seed.title)
                .slug(seed.slug)
                .description(seed.description)
                .bannerUrl(seed.bannerUrl)
                .venue(seed.venue)
                .city(seed.city)
                .startTime(seed.startTime)
                .endTime(endTime)
                .status(EventStatus.OPEN)
                .createdBy(admin)
                .build();
        event.getShowings().add(EventShowing.builder().event(event)
                .startTime(seed.startTime).endTime(endTime).build());
        event = eventRepository.save(event);
        seedTicketType(event, "VIP", seed.vipPrice, seed.vipQuantity, 2);
        seedTicketType(event, "Standard", seed.standardPrice, seed.standardQuantity, 4);
        log.info("DataSeeder: da tao event '{}' kem 2 hang ve", seed.slug);
    }

    private void seedTicketType(Event event, String name, BigDecimal price, int totalQuantity, int maxPerOrder) {
        if (ticketTypeRepository.existsByShowingIdAndName(event.getShowings().getFirst().getId(), name)) {
            log.info("DataSeeder: ticket-type '{}' cua event '{}' da ton tai, bo qua", name, event.getSlug());
            return;
        }
        ticketTypeRepository.save(TicketType.builder()
                .event(event)
                .showing(event.getShowings().getFirst())
                .name(name)
                .price(price)
                .totalQuantity(totalQuantity)
                .soldQuantity(0)
                .maxPerOrder(maxPerOrder)
                .status(TicketTypeStatus.OPEN)
                .build());
    }

    private <T> T inIsolatedTx(Supplier<T> work) {
        if (txTemplate == null) {
            return work.get();
        }
        return txTemplate.execute(status -> work.get());
    }

    private record EventSeed(
            String categorySlug, String title, String slug, String description,
            String bannerUrl, String venue, String city, LocalDateTime startTime, int durationHours,
            BigDecimal vipPrice, BigDecimal standardPrice, int vipQuantity, int standardQuantity) {
    }
}
