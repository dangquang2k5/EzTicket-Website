package huce.fit.ezticket_backend.service;

import huce.fit.ezticket_backend.dto.auth.AuthResponse;
import huce.fit.ezticket_backend.dto.auth.ChangePasswordRequest;
import huce.fit.ezticket_backend.dto.auth.UpdateProfileRequest;
import huce.fit.ezticket_backend.dto.user.UserDto;
import huce.fit.ezticket_backend.entity.User;
import huce.fit.ezticket_backend.entity.enums.UserStatus;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.CategoryRepository;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.OrderRepository;
import huce.fit.ezticket_backend.repository.UserRepository;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class UsersService {

    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final CategoryRepository categoryRepository;
    private final EventRepository eventRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.booking.hold-ttl-seconds:600}")
    private long holdTtlSeconds = 600;

    @Value("${cloudinary.api-key:}")
    private String cloudinaryApiKey = "";

    @Value("${app.payment.vnpay.enabled:false}")
    private boolean vnpayEnabled = false;

    @Value("${app.payment.payos.enabled:false}")
    private boolean payosEnabled = false;

    @Transactional(readOnly = true)
    public AuthResponse getCurrentUser(String email) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Người dùng không tồn tại"));
        return toAuthResponse(user);
    }

    @Transactional(readOnly = true)
    public List<UserDto> listUsers() {
        List<User> users = userRepository.findAll();
        if (users.isEmpty()) {
            return List.of();
        }
        Map<Long, Long> orderCounts = new HashMap<>();
        for (Object[] row : orderRepository.countOrdersGroupedByUserId()) {
            if (row != null && row.length >= 2 && row[0] instanceof Number uid && row[1] instanceof Number cnt) {
                orderCounts.put(uid.longValue(), cnt.longValue());
            }
        }
        return users.stream()
                .map(u -> toDto(u, orderCounts.getOrDefault(u.getId(), 0L)))
                .toList();
    }

    @Transactional
    public AuthResponse updateProfile(String email, UpdateProfileRequest request) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Người dùng không tồn tại"));

        if (request.getFullName() != null && !request.getFullName().isBlank()) {
            user.setFullName(request.getFullName().trim());
        }
        if (request.getPhone() != null) {
            String cleanPhone = request.getPhone().trim();
            user.setPhone(cleanPhone.isEmpty() ? null : cleanPhone);
        }
        if (request.getAddress() != null) {
            String cleanAddress = request.getAddress().trim();
            user.setAddress(cleanAddress.isEmpty() ? null : cleanAddress);
        }
        userRepository.save(user);
        return toAuthResponse(user);
    }

    @Transactional
    public void changePassword(String email, ChangePasswordRequest request) {
        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Người dùng không tồn tại"));

        if (!passwordEncoder.matches(request.getCurrentPassword(), user.getPasswordHash())) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "WRONG_PASSWORD", "Mật khẩu hiện tại không đúng");
        }

        user.setPasswordHash(passwordEncoder.encode(request.getNewPassword()));
        userRepository.save(user);
    }

    @Transactional
    public void updateStatus(Long id, UserStatus status, String actorEmail) {
        if (status == null) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_STATUS", "Trạng thái không hợp lệ");
        }
        User user = userRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Người dùng không tồn tại"));
        if (actorEmail != null && user.getEmail().equals(actorEmail)) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "CANNOT_LOCK_SELF", "Không thể thay đổi trạng thái tài khoản của chính mình");
        }
        user.setStatus(status);
        userRepository.save(user);
    }

    @Transactional
    public Map<String, Object> updateStatusFromRaw(Long id, String rawStatus, String actorEmail) {
        if (rawStatus == null || rawStatus.isBlank()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_STATUS", "Trạng thái không hợp lệ");
        }
        UserStatus newStatus;
        try {
            newStatus = UserStatus.valueOf(rawStatus.trim().toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_STATUS", "Trạng thái không hợp lệ: " + rawStatus);
        }
        User user = userRepository.findById(id)
                .orElseThrow(() -> new AuthException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Người dùng không tồn tại"));
        if (actorEmail != null && user.getEmail().equals(actorEmail)) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "CANNOT_LOCK_SELF", "Không thể thay đổi trạng thái tài khoản của chính mình");
        }
        user.setStatus(newStatus);
        userRepository.save(user);
        return Map.of("id", user.getId(), "email", user.getEmail(), "status", newStatus.name());
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getSystemStats() {
        return Map.of(
                "totalCategories", categoryRepository.count(),
                "totalUsers", userRepository.count(),
                "totalOrders", orderRepository.count(),
                "totalEvents", eventRepository.count(),
                "systemStatus", "OPERATIONAL"
        );
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getPortalSettings() {
        Map<String, Object> info = new LinkedHashMap<>();
        info.put("holdTtlSeconds", holdTtlSeconds);
        info.put("countdownMinutes", Math.max(1, (int) Math.round(holdTtlSeconds / 60.0)));
        info.put("timezone", "Asia/Ho_Chi_Minh (UTC+07:00)");
        info.put("qrAlgorithm", "HMAC-SHA256");
        info.put("cloudinaryConfigured", cloudinaryApiKey != null && !cloudinaryApiKey.isBlank());
        List<String> gateways = new ArrayList<>();
        if (payosEnabled) {
            gateways.add("PayOS VietQR (Ngân hàng 24/7)");
        } else {
            gateways.add("VietQR Ngân hàng");
        }
        if (vnpayEnabled) {
            gateways.add("Cổng thanh toán VNPay");
        }
        gateways.add("Xác nhận vé miễn phí (0₫)");
        info.put("activePaymentGateways", gateways);
        info.put("totalCategories", categoryRepository.count());
        info.put("totalUsers", userRepository.count());
        info.put("totalOrders", orderRepository.count());
        info.put("totalEvents", eventRepository.count());
        info.put("systemStatus", "OPERATIONAL");
        return info;
    }

    private AuthResponse toAuthResponse(User user) {
        return AuthResponse.builder()
                .email(user.getEmail())
                .role(user.getRole().name())
                .fullName(user.getFullName())
                .phone(user.getPhone())
                .address(user.getAddress())
                .build();
    }

    private UserDto toDto(User user, long orderCount) {
        return UserDto.builder()
                .id(user.getId())
                .fullName(user.getFullName())
                .email(user.getEmail())
                .phone(user.getPhone())
                .address(user.getAddress())
                .role(user.getRole())
                .status(user.getStatus())
                .orderCount(orderCount)
                .createdAt(user.getCreatedAt())
                .updatedAt(user.getUpdatedAt())
                .build();
    }
}
