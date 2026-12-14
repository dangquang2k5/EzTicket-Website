# Dùng Swagger UI với EzTicket

Swagger UI lấy danh sách API từ chính backend đang chạy. Mở một nhóm, chọn một API rồi xem **Parameters**, **Request body** và **Responses**. Bấm **Try it out** rồi **Execute** sẽ gửi yêu cầu thật. Nên dùng lab riêng để thử tạo tài khoản, giữ vé hoặc sửa dữ liệu.

## 1. Khởi động một môi trường

Bật Docker Desktop. Mỗi khối lệnh dưới đây bắt đầu từ thư mục gốc của repo. Chọn một trong hai cách.

### Lab Postman trên cổng 18080

Lab dùng PostgreSQL, Redis và dữ liệu thử riêng. Lệnh sau cũng cập nhật lab cũ lên bản backend có Swagger, giữ các volume hiện có.

```sh
docker compose -f tests/postman/compose.yaml up -d --build
```

Đợi [API danh mục](http://127.0.0.1:18080/api/categories) trả dữ liệu rồi mở [Swagger UI của lab](http://127.0.0.1:18080/swagger-ui/index.html). Nếu cần tài khoản ADMIN thử, xem mục **Chạy thủ công trong Postman** của [hướng dẫn lab](../tests/postman/README.md).

### Backend của website trên cổng 8080

Dùng khi đã có `ezticket-backend/.env` và muốn kiểm tra dữ liệu của website. Dừng backend trong IntelliJ trước nếu đang dùng cổng 8080.

```sh
cd ezticket-backend
docker compose --profile backend up -d --build backend
docker compose logs -f backend
```

Khi thấy `Started EzticketBackendApplication`, bấm `Ctrl+C` để thoát phần xem log rồi mở [Swagger UI của website](http://localhost:8080/swagger-ui/index.html).

Nếu chạy Java bằng IntelliJ, đặt **Active profiles** thành `local` hoặc đặt biến môi trường `SPRING_PROFILES_ACTIVE=local`, rồi chạy lại backend. Khi chạy bằng `.\mvnw.cmd spring-boot:run` hoặc hai cấu hình Compose trên, profile mặc định là `local`. Cách chạy bằng Java cần JDK 21, PostgreSQL, Redis và các biến môi trường của backend.

## 2. Thử đăng nhập và phân quyền

Giữ nguyên máy chủ trong **Servers**. Bắt đầu với một trang Swagger vừa mở. Mỗi lần gọi, xem mã thực tế ở **Server response**. Bảng **Responses** bên dưới mô tả các kết quả có thể xảy ra.

| Bước | Thao tác | Kết quả mong đợi |
| --- | --- | --- |
| 1 | Trong **Danh mục**, chạy `GET /api/categories` bằng **Try it out → Execute**. | `200` và danh sách `data`. |
| 2 | Trong **Tài khoản và quản trị**, chạy `GET /api/admin/dashboard` khi chưa đăng nhập. | `401` do chưa gửi JWT. |
| 3 | Trong **Xác thực**, mở `POST /api/auth/register`, bấm **Try it out**. Thay email mẫu bằng email thử mới, dùng mật khẩu thử riêng rồi bấm **Execute**. | `201` và thông báo dạng văn bản. Gửi lại cùng email sẽ nhận `409` và mã `EMAIL_EXISTS`. |
| 4 | Gọi `POST /api/auth/login` với đúng email và mật khẩu vừa tạo. | `200`. Sao chép giá trị của trường `accessToken`, bỏ dấu ngoặc kép. |
| 5 | Bấm **Authorize** ở đầu trang. Dán riêng giá trị vừa sao chép vào **Value**, chọn **Authorize → Close**. | Swagger UI tự thêm tiền tố `Bearer` cho các API có biểu tượng khóa. |
| 6 | Gọi `GET /api/users/me`. | `200` và thông tin tài khoản có vai trò `USER`. |
| 7 | Gọi lại `GET /api/admin/dashboard`. | `403` do USER thiếu quyền quản trị. Nếu đã đăng nhập ADMIN có quyền `dashboard.read`, kết quả là `200`. |

Để thử `POST /api/auth/refresh`, để trống ô cookie. Trình duyệt tự gửi cookie HttpOnly do bước đăng nhập tạo. Hãy dùng cùng địa chỉ trong suốt quá trình. Nếu đổi từ `127.0.0.1` sang `localhost`, cần đăng nhập lại. Để dùng token mới, vào **Authorize → Logout** rồi dán token mới.

Khi kết thúc, gọi `POST /api/auth/logout` để xóa cookie và chọn **Authorize → Logout** để xóa JWT khỏi giao diện. Swagger UI cũng quên JWT khi tải lại trang. Khi lưu ảnh minh chứng, che mật khẩu, token và phần **Curl** chứa thông tin xác thực.

### Thử tạo sự kiện, suất diễn và hạng vé trong lab

Dùng tài khoản ADMIN thử có đủ quyền. Các lệnh này ghi dữ liệu nên hãy chọn đúng lab trước khi bấm **Execute**.

1. Lấy một `id` có thật từ `GET /api/categories`. Thay `categoryId` trong mẫu `POST /api/admin/events` bằng giá trị vừa lấy. API tạo bản nháp và trả `201`. Lưu `data.id` làm `eventId`.
2. Gọi `POST /api/admin/events/{eventId}/showings` với mẫu có trạng thái `OPEN`. Lưu `data.id` làm `showingId`.
3. Gọi `POST /api/admin/showings/{showingId}/ticket-types` với mẫu hạng vé. Mỗi lần chạy lại trên cùng suất, hãy chọn tên hạng khác để tránh trùng.

### Phân biệt các lỗi định dạng

| HTTP | Khi nào xảy ra | Cách điều chỉnh |
| --- | --- | --- |
| 400 | Thiếu phần `file` khi tải banner hoặc `sort` sai | Chọn tệp, dùng `sort=createdAt,desc` cho đơn hoặc `sort=id,desc` cho vé. |
| 406 | `Accept` chỉ yêu cầu kiểu phản hồi API không hỗ trợ | Dùng `application/json` để giữ vé, `text/plain` khi đăng ký và đổi mật khẩu hoặc để `*/*`. Lỗi 406 không có nội dung. |
| 415 | `Content-Type` của dữ liệu gửi lên không phù hợp | Dùng JSON khi đăng nhập. Tải banner bằng `multipart/form-data` và để công cụ tự tạo boundary. |

Các trường thời gian kiểu `LocalDateTime` dùng giờ Việt Nam và không kèm múi giờ. Các trường có độ lệch như `+07:00` vẫn được mô tả là `date-time`.

## 3. Tải đặc tả

| Môi trường | Định dạng JSON | Định dạng YAML |
| --- | --- | --- |
| Lab Postman | [Mở JSON](http://127.0.0.1:18080/v3/api-docs) | [Mở YAML](http://127.0.0.1:18080/v3/api-docs.yaml) |
| Website local | [Mở JSON](http://localhost:8080/v3/api-docs) | [Mở YAML](http://localhost:8080/v3/api-docs.yaml) |

Có thể mở JSON rồi dùng `Ctrl+S` hoặc tải từ lab trong PowerShell bằng lệnh sau.

```powershell
Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:18080/v3/api-docs' -OutFile "$HOME\Downloads\ezticket.openapi.json"
```

Trong GitHub Actions, chọn lượt chạy **EzTicket CI** có job **build** thành công. Mục **Artifacts** có tệp `ezticket-openapi` chứa đặc tả do kiểm thử tích hợp xuất ra cho đúng phiên bản code đó.

## 4. Khi sửa hoặc thêm API

Backend dùng Spring Boot 3.3.5 và Springdoc 2.6.0. Khi nâng phiên bản Spring Boot, xem [bảng tương thích của Springdoc](https://springdoc.org/v2/faq.html#what-is-the-compatibility-matrix-of-springdoc-openapi-with-spring-boot).

- Ghi `@Tag` ở controller, `@Operation` ở phương thức, dùng `@Schema` trên DTO để giải thích trường và cung cấp dữ liệu mẫu.
- Dùng `@ApiStatus` cho mã thành công khác 200 và các lỗi nghiệp vụ. Với nội dung đặc biệt như tệp PDF, khai báo kiểu dữ liệu trong `@Operation.responses`.
- Quyền thực tế do `SecurityConfig` và `@PreAuthorize` kiểm soát. `OpenApiConfig` mô tả JWT cho phương thức có `@PreAuthorize` và đường dẫn `/api/admin/**`. Khi thêm API công khai, cập nhật danh sách `withoutBearer` trong `OpenApiIntegrationTest`.
- Chạy kiểm thử từ thư mục `ezticket-backend` bằng JDK 21. Bộ test dùng PostgreSQL và Redis riêng.

```powershell
.\mvnw.cmd "-Dtest=HttpContractIntegrationTest,OpenApiIntegrationTest,ProductionOpenApiIntegrationTest" test
```

Kiểm tra `target/openapi/ezticket.openapi.json` sau khi test đạt. Maven xóa thư mục `target` khi chạy `clean`. Muốn lưu minh chứng lâu dài, sao chép tệp ra ngoài thư mục này.

## 5. Nếu trang tài liệu trả 401 hoặc 403

Kiểm tra profile trong log khởi động và xác nhận đã build lại đúng backend. Tài liệu chỉ bật với `local`, `dev` hoặc `test`. Profile `prod` hay `production` luôn chặn tài liệu, kể cả khi có JWT của ADMIN. File JAR chạy riêng không chọn profile cũng tắt Swagger mặc định. Khi triển khai, giữ nguyên cấu hình chặn trên production.
