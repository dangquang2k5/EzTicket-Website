# Quy ước unit test EzTicket

Áp dụng hướng dẫn trong `tailieukhung/huong_dan_unit_test.pdf` cho Java với JUnit 5, Mockito và AssertJ. Phạm vi chuẩn hóa là các lớp thuộc profile Maven `unit-tests`, trong các package `service`, `security`, `config`.

## Đặt tên

Tên phương thức dùng mẫu `hanhVi_dieuKien_ketQuaMongDoi`. Mỗi phần viết bằng tiếng Anh theo camelCase, phân cách bằng hai dấu gạch dưới.

| Ví dụ trong dự án | Hành vi | Điều kiện | Kết quả mong đợi |
| --- | --- | --- | --- |
| `login_wrongPassword_returnsUnauthorized` | Đăng nhập | Sai mật khẩu | HTTP 401 |
| `refresh_missingRole_returnsForbidden` | Làm mới phiên | Tài khoản thiếu role | HTTP 403 |
| `applyPayos_underpayment_throwsPaymentException` | Xử lý thanh toán PayOS | Số tiền thấp hơn đơn hàng | Ném lỗi thanh toán |
| `createEvent_permissionRevokedAfterRequest_deniesSameToken` | Tạo sự kiện | Quyền bị thu hồi sau yêu cầu trước | Từ chối yêu cầu dùng lại token |

Tên phải mô tả điều test thực sự kiểm tra. Tránh những tên rộng như `coversAllEndpoints`, `handlesEverything` hoặc tên chỉ nói đến thành công mà không nêu điều kiện.

## Một test, một hành vi

- Tách đăng nhập thành công, sai mật khẩu, tài khoản khóa và thiếu role thành các test riêng.
- Tách các endpoint và các nhánh lỗi độc lập. Lỗi của một test không ngăn JUnit chạy các tình huống còn lại.
- Có thể dùng nhiều assertion để xác nhận cùng một hành vi, chẳng hạn HTTP 403 cùng mã lỗi `ROLE_REQUIRED`.
- Dùng `@ParameterizedTest` khi cùng một quy tắc cần thử nhiều dữ liệu. Ví dụ các URI không được phép, QR sai định dạng hoặc các trạng thái không cho đặt vé. Mỗi dữ liệu được JUnit chạy như một trường hợp riêng.
- Một test về tính lặp an toàn có thể gọi cùng thao tác hai lần. Một test về thu hồi quyền có thể gửi yêu cầu trước và sau khi đổi quyền. Chuỗi thao tác này cùng chứng minh một quy tắc có liên quan đến trạng thái.

## Cách viết khi thêm chức năng

1. Xác định một hành vi và một điều kiện cần kiểm tra, rồi đặt tên theo mẫu trên.
2. **Arrange** — tạo dữ liệu mới và mock các phụ thuộc cần cho tình huống đó. Dùng fixture để tái sử dụng phần tạo dữ liệu, không dùng kết quả từ test khác.
3. **Act** — gọi hành vi đang kiểm tra.
4. **Assert** — kiểm tra kết quả, lỗi và tác động liên quan. Với nhánh từ chối, kiểm tra không ghi dữ liệu hoặc không gọi dịch vụ tiếp theo khi cần.
5. Chạy profile unit test và đọc báo cáo. Khi tách test cũ, đối chiếu cả assertion và coverage để giữ các nhánh đã được kiểm tra.

Ví dụ cấu trúc từ test đăng nhập thiếu role, với fixture và MockMvc của lớp test xác thực.

```java
@Test
void login_missingRole_returnsForbidden() throws Exception {
    // Arrange
    User user = activeBuyer("Password123");
    user.setRole(null);
    when(userRepository.findByEmail(user.getEmail())).thenReturn(Optional.of(user));
    LoginRequest request = new LoginRequest();
    request.setEmail(user.getEmail());
    request.setPassword("Password123");

    // Act + Assert
    mockMvc.perform(post("/api/auth/login")
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(mapper.writeValueAsString(request)))
            .andExpect(status().isForbidden())
            .andExpect(jsonPath("$.errorCode").value("ROLE_REQUIRED"));
}
```

## Chạy kiểm tra

Trong thư mục `ezticket-backend`, dùng JDK 21.

```powershell
.\mvnw.cmd -B -ntp -Punit-tests clean verify
```

Chạy riêng một test bằng tên mới.

```powershell
.\mvnw.cmd -Punit-tests "-Dtest=AuthServiceAndControllerTest#login_missingRole_returnsForbidden" test
```

Báo cáo JUnit nằm tại `ezticket-backend/target/surefire-reports`. Báo cáo coverage nằm tại `ezticket-backend/target/site/jacoco-unit/index.html`. Cấu hình hiện tại yêu cầu line coverage tối thiểu 80% cho `BookingService`, `PaymentTransactionService` và `HmacQrPayloadCodec`.

Profile này có cả test MVC slice như `EventPermissionWebTest` và các test PDF dùng thư mục tạm. Kết quả profile không thay thế kết quả toàn bộ integration test của backend.

## Kết quả chuẩn hóa ngày 11/12/2026

| Hạng mục | Kết quả |
| --- | --- |
| Phạm vi rà soát | 35 lớp trong profile `unit-tests` |
| Phương thức test trước / sau | 162 / 462 |
| Kiểm tra quy tắc tên sau chỉnh sửa | 462/462 tên có đủ hành vi, điều kiện, kết quả |
| Số trường hợp JUnit chạy sau chỉnh sửa | 537, gồm các lần chạy theo dữ liệu của parameterized test |
| Kết quả `clean verify` | 537 thành công, 0 thất bại, 0 lỗi, 0 bỏ qua |
| Số dòng được coverage trước / sau | 3.374 / 3.374 |
| Số nhánh được coverage trước / sau | 1.530 / 1.530 |
| Line coverage `BookingService` | 98,70% |
| Line coverage `PaymentTransactionService` | 90,28% |
| Line coverage `HmacQrPayloadCodec` | 89,36% |

Số trường hợp tăng chủ yếu do tách các test gộp và chuyển bộ dữ liệu thành parameterized test. Hai tình huống VNPay về bổ sung thời điểm yêu cầu và đổi nhà cung cấp thanh toán được viết riêng để giữ các nhánh trước đây được chạy ngầm trong test dài. Đã đối chiếu coverage theo từng lớp với báo cáo trước chỉnh sửa, không có lớp bị giảm coverage.

Lần kiểm tra này chạy profile `unit-tests`. Các integration test ngoài profile chưa được chạy lại trong lần chuẩn hóa này.
