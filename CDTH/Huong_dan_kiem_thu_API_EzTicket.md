# Hướng dẫn kiểm thử API EzTicket bằng Postman

Ngày soạn 12/12/2026. Căn cứ `tailieukhung/huong_dan_kiem_thu_api.pdf`, bảng 30 ca `CDTH/Bang_kiem_thu_API_EzTicket.docx` và mã nguồn tại commit `861f204`.

Phạm vi hướng dẫn bao gồm toàn bộ các phần của tài liệu khung kiểm thử API, áp dụng cho Spring Boot Java 21 của EzTicket. Các script dưới đây là mẫu để đưa vào Postman. Kết quả thực tế phải được ghi sau khi gửi request và đối chiếu dữ liệu.

## 1. Lộ trình và tiêu chí hoàn thành

| Thứ tự | Nội dung tài liệu khung | Việc làm với EzTicket | Bằng chứng cần lưu |
| --- | --- | --- | --- |
| 1 | Phần 1–2, tổng quan và Postman | Chuẩn bị môi trường, Collection, tài khoản và biến | Môi trường, commit, ngày chạy, Collection export |
| 2 | Phần 2, chức năng và script | Chạy 30 ca trong bảng, đối chiếu status, header, body và trạng thái dữ liệu | Bảng có kết quả và response/ảnh theo mã ca |
| 3 | Phần 5, xác thực/phân quyền | Kiểm tra USER/ADMIN, chủ sở hữu, token cũ sau đổi quyền | Ma trận quyền có kết quả cho phép/từ chối |
| 4 | Phần 2.5 và 7, tự động hóa | Chạy lại nhóm request bằng Runner hoặc Newman | Báo cáo chạy Collection |
| 5 | Phần 3, Swagger | Bổ sung OpenAPI và thử endpoint bằng Swagger UI | Đặc tả JSON và ảnh thử endpoint |
| 6 | Phần 4 và 7, integration test/CI | Đối chiếu các ca với test Java và chạy pipeline | Báo cáo JUnit, liên kết lần chạy CI |
| 7 | Phần 6, hiệu năng | Đo API đọc bằng k6, phân tích số liệu | Kịch bản, cấu hình máy, số liệu p95 và tỷ lệ lỗi |

Tài liệu tập trung kiểm thử chức năng/tích hợp và giới thiệu bảo mật/hiệu năng. Các ví dụ 500 ms, 50 người dùng ảo và 30 giây là ví dụ trong tài liệu. Chọn tiêu chí phù hợp mục tiêu đồ án và ghi trước khi đo. Kiểm tra 429 áp dụng khi hệ thống đã có rate limiting.

Repo hiện có integration test và bước chạy test trong GitHub Actions. Cấu hình hiện tại kích hoạt khi push vào main/develop hoặc mở Pull Request hướng đến hai nhánh đó. Push một nhánh feature riêng chưa thuộc điều kiện push này. Repo hiện chưa tích hợp Swagger UI, Collection Postman và kịch bản k6. Hướng dẫn này chỉ ra cách bổ sung và nghiệm thu các phần đó.

## 2. Bật môi trường kiểm thử

1. Chọn dữ liệu local dành cho kiểm thử. Ghi tên database và commit đang chạy. Các API tạo đơn, thanh toán, hủy, check-in và các câu SQL ở cuối hướng dẫn đều thay đổi dữ liệu.
2. Bật Docker Desktop. Trong CMD mở tại thư mục backend, chạy các lệnh dưới đây để khởi động các container theo cấu hình local đang có.

```cmd
cd /d C:\Users\Quang\Desktop\EzTicket_Website\ezticket-backend
docker compose up -d
docker compose ps
```

3. Mở IntelliJ. Chọn cấu hình `EzticketBackendApplication`, JDK 21, working directory `ezticket-backend`, rồi Run. Chờ dòng `Started EzticketBackendApplication`. Cấu hình kết nối nằm trong `.env` local theo `docs/CHAY-LOCAL-DOCKER.md`.
4. Mở Postman Desktop và gửi GET `http://localhost:8080/api/categories`. Nếu nhận response HTTP thì backend đã tiếp nhận request. Với môi trường sẵn sàng, endpoint này trả 200.
5. Sau mỗi lần sửa code backend, Stop/Run lại trước khi kiểm thử. Ghi commit bằng `git rev-parse --short HEAD` tại thư mục repo.

Dùng Postman bản web cần Desktop Agent có thể gọi localhost. Nếu gặp lỗi kết nối, đối chiếu cổng 8080 và log backend trước khi xử lý dữ liệu test.

## 3. Tạo Collection và biến môi trường

1. Trong Postman, tạo Collection tên `EzTicket API`. Tạo các folder `00 Setup`, `01 Public`, `02 Auth`, `03 Booking`, `04 Payment Tickets`, `05 Admin`, `06 RBAC SQL`.
2. Tạo Environment `EzTicket Local`, khai báo các biến trong bảng. Chọn môi trường này ở vùng chọn environment trước khi Send.
3. Collection có thể để No Auth. Từng request cần đăng nhập đặt Authorization → Bearer Token và nhập biến token tương ứng. Các ca thiếu token chọn No Auth và kiểm tra không còn header Authorization tự nhập.
4. Với request có JSON, chọn Body → raw → JSON. Postman sẽ đặt Content-Type phù hợp. Nhấn Save sau khi sửa request hoặc script.

| Biến | Giá trị ban đầu / cách lấy |
| --- | --- |
| baseUrl | http://localhost:8080 |
| runId | Một mã mới cho mỗi lượt, ví dụ t20261212a |
| emailA | api.a.{{runId}}@example.test |
| emailB | api.b.{{runId}}@example.test |
| passwordA, passwordB | Mật khẩu tài khoản test, ví dụ Password123! |
| adminEmail, adminPassword | Tài khoản ADMIN của môi trường test |
| tokenUserA, tokenUserB, tokenAdmin | Để trống, script đăng nhập sẽ lưu |
| categoryId | ID danh mục lấy từ GET /api/categories |
| eventId, eventSlug, showingId | Lấy sau khi tạo sự kiện OPEN dành cho test |
| ticketTypeId | Hạng vé miễn phí còn chỗ của suất trên |
| scarcityTierId | Hạng riêng có tổng tồn 1, maxPerOrder 4, chưa bán/chưa giữ |
| orderId | Đơn A mới tạo để thử đọc và hủy |
| freeOrderId | Đơn miễn phí A mới tạo để thử thanh toán và vé |
| ticketCode | Vé được phát hành từ freeOrderId |
| draftEventId | Sự kiện DRAFT riêng chưa có suất, phục vụ API-30 |
| userAId, adminId | Lấy bằng truy vấn tài khoản trong database test |

Để tránh khác biệt cách xử lý biến lồng, điền emailA và emailB thành email hoàn chỉnh sau khi chọn runId, ví dụ `api.a.t20261212a@example.test`. Dùng cùng email đó cho SQL. Giá trị runId giữ nguyên trong một lượt và thay khi tạo bộ dữ liệu mới.

## 4. Học cách đọc kết quả với API-01

1. Trong folder `01 Public`, tạo HTTP Request tên `API-01 Categories guest`.
2. Chọn GET, URL `{{baseUrl}}/api/categories`, Authorization No Auth. Bấm Send.
3. Quan sát Status, Time, Headers và Body. Kết quả mong đợi là 200, Content-Type chứa `application/json`, `data` là mảng.
4. Mở Scripts → Post-response, dán script sau, Save rồi Send lại. Đọc tab Test Results.

```javascript
pm.test("API-01 status và dữ liệu danh mục hợp lệ", function () {
    pm.response.to.have.status(200);
    pm.expect(pm.response.headers.get("Content-Type"))
        .to.include("application/json");
    const body = pm.response.json();
    pm.expect(body.success).to.eql(true);
    pm.expect(body.data).to.be.an("array");
});
```

Nếu data rỗng, ca đọc danh mục vẫn có thể đạt. Để tạo sự kiện, bạn cần ít nhất một danh mục có thật. Lưu ảnh hoặc response theo mã API-01, rồi ghi kết quả vào bảng 30 ca.

## 5. Đăng ký, đăng nhập và token

### 5.1. Tạo USER A và USER B

Tạo POST `{{baseUrl}}/api/auth/register`, No Auth. Đây là API-05. Body cho A như dưới đây. Gửi một lần rồi đổi tên/email để đăng ký B trong folder Setup.

```json
{
  "fullName": "API User A",
  "email": "{{emailA}}",
  "password": "{{passwordA}}"
}
```

Mong đợi 201 và body văn bản “Đăng ký tài khoản thành công”. Role USER được kiểm tra bằng lần đăng nhập sau đó hoặc truy vấn CSDL. Response đăng nhập của EzTicket có field trực tiếp ở gốc JSON, ví dụ `role`, `email`, `accessToken`. Các API danh mục, đơn và vé chủ yếu có dữ liệu nằm trong `data`. Kiểm tra response của endpoint trước khi viết đường dẫn JSON.

```javascript
pm.test("API-05 đăng ký thành công", function () {
    pm.response.to.have.status(201);
    pm.expect(pm.response.text()).to.eql("Đăng ký tài khoản thành công");
});
```

API-06 gửi lại email đã đăng ký, mong đợi 409 và `errorCode = EMAIL_EXISTS`. API-07 dùng request khác với email `invalid-email`, hoặc bỏ fullName, mong đợi 400. Tách các request để mỗi ca có script đúng status mong đợi.

### 5.2. Đăng nhập A và lưu token

Tạo POST `{{baseUrl}}/api/auth/login`, No Auth, body sau.

```json
{"email":"{{emailA}}","password":"{{passwordA}}"}
```

Scripts → Post-response cho API-08 như sau. Trước khi Send có thể xóa tokenUserA cũ để tránh dùng nhầm nếu đăng nhập thất bại.

```javascript
pm.environment.unset("tokenUserA");
pm.test("API-08 đăng nhập A", function () {
    pm.response.to.have.status(200);
    const body = pm.response.json();
    pm.expect(body.role).to.eql("USER");
    pm.expect(body.email).to.eql(pm.environment.get("emailA").toLowerCase());
    pm.expect(body.accessToken).to.be.a("string").and.not.empty;
    pm.environment.set("tokenUserA", body.accessToken);
});
```

Tạo hai request đăng nhập khác cho B và ADMIN, đổi biến email/mật khẩu, tên token và role mong đợi tương ứng. Đăng nhập ADMIN chỉ đạt khi response role ADMIN. API-09 dùng sai mật khẩu ở request riêng, mong đợi 401 và INVALID_CREDENTIALS.

### 5.3. Chuẩn bị ADMIN và ID tài khoản

Nếu đã có ADMIN test, dùng tài khoản đó. Nếu cần tài khoản test riêng, đăng ký một tài khoản bằng API rồi cấp ADMIN trong database test theo quy trình SQL của dự án. Ví dụ với email `api.admin.t20261212a@example.test` đã được đăng ký, chạy trong công cụ SQL kết nối database test, sau đó đăng nhập lại.

```sql
BEGIN;
UPDATE user_roles
SET role_code = 'ADMIN'
WHERE user_id = (SELECT id FROM users WHERE email = 'api.admin.t20261212a@example.test');
COMMIT;

SELECT u.id, u.email, u.status, ur.role_code
FROM users u JOIN user_roles ur ON ur.user_id = u.id
WHERE u.email IN ('api.admin.t20261212a@example.test',
                 'api.a.t20261212a@example.test', 'api.b.t20261212a@example.test');
```

Kiểm tra số dòng UPDATE và kết quả SELECT. Điền adminId, userAId từ kết quả thực tế. Câu SQL dùng để chuẩn bị dữ liệu kiểm thử local. Chính sách cấp/thu hồi quyền triển khai chính thức vẫn được quản lý bằng migration SQL trong repo như phương án đã thống nhất.

### 5.4. Chứng minh 401, 403 và 200

API-10 GET `{{baseUrl}}/api/users/me` No Auth phải trả 401. API-11 cùng endpoint với Bearer `{{tokenUserA}}` trả 200, field email ở gốc JSON bằng emailA.

API-12 tạo ba request GET `{{baseUrl}}/api/admin/dashboard`. Request guest No Auth mong đợi 401, request USER dùng tokenUserA mong đợi 403, request ADMIN dùng tokenAdmin mong đợi 200. Gắn script status tương ứng, ví dụ ca USER như sau.

```javascript
pm.test("API-12 USER bị từ chối dashboard", function () {
    pm.response.to.have.status(403);
});
```

Security filter có thể trả 401/403 với body rỗng. Chỉ gọi `pm.response.json()` ở ca có hợp đồng response JSON. Với lỗi nghiệp vụ có JSON, thêm kiểm tra errorCode khi đã xác định mã mong đợi.

## 6. Chuẩn bị sự kiện, suất và hạng vé riêng

1. Gửi GET `/api/categories`, chọn data[i].id và điền categoryId. Nếu danh mục trống, dùng ADMIN gọi POST `/api/admin/categories` với body `{"name":"API Test","slug":"api-test-{{runId}}"}`, mong đợi 201, lưu data.id.
2. Dùng ADMIN gửi POST `{{baseUrl}}/api/admin/events` với body dưới đây. Đặt ngày giờ ở tương lai theo giờ Việt Nam. Ví dụ dưới dùng năm 2099 để tiện chạy nhiều lần, bạn có thể thay bằng lịch test thực tế.

```json
{
  "title": "API Test {{runId}}",
  "slug": "api-test-{{runId}}",
  "categoryId": {{categoryId}},
  "organizerName": "EzTicket API Test",
  "venue": "Test Hall",
  "city": "Ha Noi",
  "status": "OPEN",
  "startTime": "2099-01-10T19:00:00",
  "endTime": "2099-01-10T22:00:00"
}
```

Lưu ID, slug và suất từ response 201 với script sau. ADMIN cần còn đầy đủ quyền khi chạy phần chuẩn bị.

```javascript
pm.test("Setup tạo sự kiện có suất", function () {
    pm.response.to.have.status(201);
    const event = pm.response.json().data;
    pm.expect(event.id).to.be.a("number");
    pm.expect(event.showings).to.be.an("array").and.not.empty;
    pm.environment.set("eventId", event.id);
    pm.environment.set("eventSlug", event.slug);
    pm.environment.set("showingId", event.showings[0].id);
});
```

3. ADMIN gửi POST `{{baseUrl}}/api/admin/showings/{{showingId}}/ticket-types`. Body tạo hạng miễn phí như sau.

```json
{"name":"API Free","price":0,"totalQuantity":100,"maxPerOrder":4,"status":"OPEN"}
```

Mong đợi 201. Lưu data.id vào ticketTypeId. Tạo một hạng riêng tên `API Scarcity`, price 0, totalQuantity 1, maxPerOrder 4 rồi lưu data.id vào scarcityTierId. Hạng này phục vụ riêng API-15, không đặt vé trước.

```javascript
pm.test("Setup tạo hạng vé miễn phí", function () {
    pm.response.to.have.status(201);
    const tier = pm.response.json().data;
    pm.expect(tier.id).to.be.a("number");
    pm.expect(tier.price).to.eql(0);
    pm.environment.set("ticketTypeId", tier.id);
});
```

Khi tạo hạng khan hiếm, đổi biến lưu thành scarcityTierId. Dùng GET `/api/admin/events/{{eventId}}/showings` để kiểm tra lại dữ liệu đã tạo.

API-02 GET `/api/events` cần dữ liệu có cả OPEN và DRAFT để chứng minh bộ lọc. API-03 dùng `/api/events/by-slug/{{eventSlug}}`, đối chiếu data.id và data.slug. API-04 dùng slug chắc chắn chưa tồn tại như `missing-{{runId}}`, mong đợi 404.

## 7. Giữ vé, sở hữu, hủy và thanh toán

### 7.1. API-13 tạo đơn A và API-14/15 thử đầu vào lỗi

USER A gửi POST `{{baseUrl}}/api/bookings/hold`, body sau, mong đợi 201. Mọi ID phải là số và tham chiếu tài nguyên có thật.

```json
{"items":[{"ticketTypeId":{{ticketTypeId}},"quantity":1}]}
```

```javascript
pm.test("API-13 giữ vé thành công", function () {
    pm.response.to.have.status(201);
    const order = pm.response.json().data;
    pm.expect(order.status).to.eql("HOLDING");
    pm.expect(order.orderId).to.be.a("number");
    pm.environment.set("orderId", order.orderId);
});
```

API-14 tạo request khác quantity 0, mong đợi 400. API-15 dùng scarcityTierId, quantity 2. Với tồn khả dụng 1 và maxPerOrder 4, mong đợi 409 TICKET_SOLD_OUT. Đối chiếu trước rằng suất/hạng đang OPEN và chưa có tranh chấp khóa. Nếu dùng quantity vượt maxPerOrder, kết quả có thể là lỗi số lượng trước khi đến kiểm tra tồn kho.

### 7.2. API-16/17/18 kiểm tra chủ đơn và hủy

API-16 dùng GET `{{baseUrl}}/api/orders/{{orderId}}`, tạo bốn request riêng theo bảng.

| Người gọi | Token | Mong đợi |
| --- | --- | --- |
| Khách | No Auth | 401 |
| A, chủ đơn | tokenUserA | 200 và data.id bằng orderId |
| B | tokenUserB | 403 |
| ADMIN | tokenAdmin | 200 và data.id bằng orderId |

API-17 B gửi POST `/api/orders/{{orderId}}/cancel`, body `{"reason":"API ownership test"}`, mong đợi 403. Sau đó A gọi GET chi tiết, kiểm tra đơn vẫn HOLDING. API-18 A gửi hủy trên đơn HOLDING còn hạn, mong đợi 200 và data.status CANCELLED. Đọc inventory của sự kiện trước/sau để kiểm tra phần giữ của đơn được giải phóng. Nếu hệ thống đang có người dùng khác thao tác, đối chiếu thêm dữ liệu đơn để xác định đúng tác động.

### 7.3. API-20 trước, rồi API-19 thanh toán miễn phí

Tạo đơn A mới bằng request giữ vé, lưu `data.orderId` vào freeOrderId. Chạy kiểm tra B trước khi A xác nhận để chứng minh B không làm thay đổi đơn chưa thanh toán.

1. API-20 B POST `/api/payments/orders/{{freeOrderId}}/confirm-free`, mong đợi 403. A GET chi tiết xác nhận vẫn HOLDING.
2. API-19 A gọi cùng endpoint, body có thể để none. Mong đợi 200, data.orderStatus PAID, data.paymentStatus SUCCEEDED, data.totalAmount 0.

```javascript
pm.test("API-19 xác nhận đơn miễn phí", function () {
    pm.response.to.have.status(200);
    const data = pm.response.json().data;
    pm.expect(data.orderId).to.eql(Number(pm.environment.get("freeOrderId")));
    pm.expect(data.orderStatus).to.eql("PAID");
    pm.expect(data.paymentStatus).to.eql("SUCCEEDED");
    pm.expect(data.totalAmount).to.eql(0);
});
```

Nếu đơn hết hạn, tạo đơn mới rồi chạy lại ca từ đầu. API thanh toán miễn phí yêu cầu tổng tiền bằng 0. Nhóm này kiểm chứng luồng miễn phí. Luồng VNPay/PayOS cần bộ ca riêng với cấu hình sandbox, chữ ký callback, số tiền khớp, callback lặp và dữ liệu không hợp lệ. Chỉ đánh dấu từng luồng khi có bằng chứng của chính luồng đó.

## 8. Vé, PDF và check-in

API-21 A GET `{{baseUrl}}/api/tickets/my`. Kiểm tra 200 và data.content là mảng vé. Khi A là tài khoản mới chỉ có một đơn đã thanh toán, có thể chọn vé đó để lưu ticketCode và showingId. Nếu đã có nhiều đơn, đối chiếu vé bằng ID đơn trong database test trước khi lưu. PDF được sinh ở bước nền sau thanh toán, có thể cần chờ ngắn rồi đọc lại.

```javascript
pm.test("API-21 danh sách vé có cấu trúc hợp lệ", function () {
    pm.response.to.have.status(200);
    const page = pm.response.json().data;
    pm.expect(page.content).to.be.an("array").and.not.empty;
    page.content.forEach(function (ticket) {
        pm.expect(ticket.code).to.be.a("string");
        pm.expect(ticket.showingId).to.be.a("number");
    });
});
```

GET `/api/tickets/{{ticketCode}}` bằng A để kiểm tra buyerEmail bằng emailA và showingId đúng. Gọi danh sách bằng B và kiểm tra không chứa mã vé A. API-22 A GET `/api/tickets/{{ticketCode}}/pdf`, kiểm tra 200, Content-Type application/pdf, file bắt đầu `%PDF-` và mở đọc được tên người giữ vé/sự kiện. B gọi cùng đường dẫn phải nhận 403. Dùng chức năng lưu response thành file để giữ bằng chứng PDF.

API-24 POST `/api/tickets/{{ticketCode}}/check-in` dùng body dưới. Thử USER A trước, mong đợi 403 và vé vẫn VALID khi đọc lại chi tiết. Sau đó ADMIN gửi cùng dữ liệu, mong đợi 200 và data.status USED. Gửi ADMIN lần hai là ca bổ sung, mong đợi 409. Dùng vé VALID của đúng suất và sự kiện chưa kết thúc.

```json
{"showingId":{{showingId}},"gate":"API Gate A"}
```

Để kiểm tra endpoint verify, A đọc chi tiết vé trước khi check-in, lấy qrContent. ADMIN POST `/api/tickets/verify` với `{"qrContent":"<giá trị thật>","eventId":<ID thật>,"showingId":<ID thật>}`, mong đợi 200 khi vé còn VALID. USER gọi cùng request phải nhận 403. Dùng request riêng cho QR sai và suất không khớp.

## 9. Quản trị và các ca thay đổi quyền

### 9.1. API-23 tạo sự kiện và API-25 tự khóa

API-23 POST `/api/admin/events`, body DRAFT sau. Thử guest rồi USER đều không tạo dữ liệu, lần lượt 401/403. ADMIN trả 201. Dùng slug riêng khi tạo lại để tránh nhầm lỗi trùng dữ liệu. Lưu data.id vào draftEventId cho API-30.

```json
{
  "title":"API Draft {{runId}}",
  "slug":"api-draft-{{runId}}",
  "categoryId":{{categoryId}},
  "organizerName":"API Test",
  "status":"DRAFT"
}
```

API-25 ADMIN PUT `/api/admin/users/{{adminId}}/status`, body `{"status":"LOCKED"}`, mong đợi 400 CANNOT_LOCK_SELF. Kiểm tra tài khoản vẫn ACTIVE.

### 9.2. Chuẩn bị SQL và khôi phục

Mở SQL console của database test. Postman gửi HTTP, còn phần đổi role/quyền của giai đoạn 1 được thao tác qua SQL. Ghi lại role, status và các quyền ban đầu bằng SELECT. Các thay đổi phải COMMIT trước khi gửi HTTP, vì backend đọc qua kết nối khác. Sau mỗi ca chạy SQL khôi phục ngay, rồi thử lại API để xác nhận quyền đã trở về.

```sql
SELECT u.id, u.email, u.status, ur.role_code
FROM users u JOIN user_roles ur ON ur.user_id=u.id
WHERE u.email IN ('api.a.t20261212a@example.test', 'api.admin.t20261212a@example.test');

SELECT role_code, permission_code FROM role_permissions
WHERE role_code='ADMIN' ORDER BY permission_code;
```

Thay các email dưới đây bằng email thực tế của lượt kiểm thử. Chỉ chạy câu khôi phục về ACTIVE/ADMIN khi kết quả ban đầu xác nhận đúng trạng thái đó.

| Ca | Chuẩn bị thay đổi trong CSDL test | Gửi HTTP bằng token đã lấy trước thay đổi | Khôi phục |
| --- | --- | --- | --- |
| API-26 | UPDATE user_roles SET role_code='USER' WHERE user_id=(SELECT id FROM users WHERE email='api.admin.t20261212a@example.test'); COMMIT; | GET /api/admin/dashboard nhận 403 | UPDATE đúng tài khoản về ADMIN, COMMIT; gọi dashboard nhận 200 |
| API-27 | UPDATE users SET status='LOCKED' WHERE email='api.a.t20261212a@example.test'; COMMIT; | A GET /api/tickets/my nhận 401 | UPDATE đúng tài khoản về ACTIVE, COMMIT; kiểm tra lại token nếu còn hạn |
| API-28 | Thu hồi event.create của ADMIN | POST /api/admin/events với body DRAFT hợp lệ nhận 403, không có sự kiện mới | Cấp lại quyền đã tồn tại ban đầu |
| API-29 | Thu hồi showing.read.all của ADMIN, giữ showing.update | PUT /api/admin/showings/{{showingId}} với body sửa giờ hợp lệ nhận 200 | Cấp lại quyền đã tồn tại ban đầu |
| API-30 | Thu hồi showing.create của ADMIN, giữ event.update/showing.update | PUT sửa giờ sự kiện có một suất nhận 200; PUT tạo suất đầu tiên cho draftEventId nhận 403 | Cấp lại quyền đã tồn tại ban đầu |

SQL thu hồi một quyền, chạy từng quyền riêng cho từng ca, ví dụ API-28 như sau.

```sql
BEGIN;
DELETE FROM role_permissions
WHERE role_code='ADMIN' AND permission_code='event.create';
COMMIT;
```

SQL khôi phục quyền đó nếu quyền đã được gán trước khi thử.

```sql
BEGIN;
INSERT INTO role_permissions(role_code, permission_code)
VALUES ('ADMIN','event.create') ON CONFLICT DO NOTHING;
COMMIT;
```

API-29 thay mã quyền trong hai câu SQL thành `showing.read.all`. PUT suất với `{"startTime":"2099-01-11T19:00:00","endTime":"2099-01-11T22:00:00"}`. Response phải là biên nhận thao tác, thiếu ticketTypes và checkedInCount. Dùng script sau.

```javascript
pm.test("API-29 sửa suất khi thiếu quyền đọc chi tiết", function () {
    pm.response.to.have.status(200);
    const data = pm.response.json().data;
    pm.expect(data.id).to.eql(Number(pm.environment.get("showingId")));
    pm.expect(data).to.not.have.property("ticketTypes");
    pm.expect(data).to.not.have.property("checkedInCount");
});
```

API-30 thu hồi `showing.create`. PUT `/api/admin/events/{{eventId}}` với giờ hợp lệ phải sửa được suất duy nhất. PUT `/api/admin/events/{{draftEventId}}` cùng cặp giờ mong đợi 403, kiểm tra draft vẫn chưa có suất và giờ không bị lưu. Khi sửa eventId, dùng sự kiện có đúng một suất để đi vào nhánh sửa lịch này.

Sau cùng SELECT kiểm tra bảng gán quyền đã trở về trạng thái ban đầu. Xem `rbac_audit` để đối chiếu role/quyền cũ, mới, thời điểm và tài khoản CSDL thực thi. Ghi đúng người kiểm thử trong biên bản.

### 9.3. Bổ sung ma trận quyền để bao phủ tài liệu

Trang 11 yêu cầu mỗi role/permission có ca cho phép và từ chối. Bảng 30 ca là bộ kiểm thử ban đầu. Lập thêm một dòng cho từng mã trong 37 quyền ở V11, nêu endpoint, dữ liệu hợp lệ, quyền đi kèm, kết quả cho phép/từ chối và bằng chứng.

Ví dụ category.create có ca ADMIN tạo thành công và ca ADMIN bị thu hồi category.create nhận 403. Với quyền all/own, dùng tài nguyên người khác để chứng minh quyền all, vì quyền own có thể vẫn cho truy cập tài nguyên của chính mình. Với API đòi nhiều quyền, giữ các quyền còn lại và chỉ thu hồi đúng quyền đang thử. Quyền xem dữ liệu công khai có thể được truy cập qua endpoint công khai theo thiết kế.

## 10. Chạy lại tự động bằng Runner và Newman

### 10.1. Collection Runner

1. Chạy từng request bằng Send trước, xác nhận script mô tả đúng mong đợi.
2. Trong Collection, chọn Run. Chọn Environment EzTicket Local, một iteration cho lượt đầu.
3. Chọn nhóm request đã có dữ liệu và script đầy đủ. Nhóm thay đổi quyền bằng SQL chạy riêng với bước SQL được chuẩn bị/khôi phục theo từng ca.
4. Cho các request đăng nhập chạy trước nhóm cần token. Khi chạy một folder độc lập, chuẩn bị lại dữ liệu đầu vào của folder đó.
5. Kiểm tra cả số request gửi thành công và số assertion PASS/FAIL. Request thiếu script chưa chứng minh được tiêu chí nghiệp vụ.
6. Lưu kết quả lượt chạy và cập nhật bảng. Lần chạy mới dùng runId mới hoặc chuẩn bị lại dữ liệu. Vé đã USED, đơn đã CANCELLED và email đã đăng ký có điều kiện khác lần đầu.

Để chạy chuỗi dữ liệu tự động, thêm request Setup tạo sự kiện/hạng/đơn và script lưu biến trước request nghiệp vụ. Khi phát hành PDF cần chờ nền, dùng polling có số lần tối đa và báo FAIL nếu hết thời gian. Tách dữ liệu cho nhóm hủy và nhóm thanh toán như hướng dẫn ở trên.

### 10.2. Newman từ CMD

Theo ví dụ Newman trong tài liệu khung, export Collection ở định dạng JSON v2.1 và Environment thành file riêng. Tạo thư mục `api-tests` tại repo rồi lưu các bản export đã loại mật khẩu/token trước khi đưa vào Git. File environment dùng thật để local hoặc truyền bí mật qua cấu hình CI. Newman hiện hỗ trợ Collection v2.1, cần chọn đúng định dạng export.

Sau khi cài Node.js và Newman, từ thư mục repo chạy các lệnh dưới. Tên file và thư mục là vị trí đề xuất cho các file bạn export ở bước này.

```cmd
npm install -g newman
newman run api-tests\EzTicket.postman_collection.json -e api-tests\EzTicket.Local.postman_environment.json --bail --reporters cli,junit --reporter-junit-export api-tests\reports\newman.xml
```

Chọn chỉ nhóm đã tự chuẩn bị dữ liệu qua tham số `--folder "<tên folder thực tế>"` khi chưa tự động hóa đủ bước Setup/cleanup. Trước khi chạy, backend và database test phải sẵn sàng. Lưu exit code và báo cáo. Phải xử lý các assertion thất bại trước khi coi lượt chạy đạt.

### 10.3. Đưa vào CI khi Collection đã lặp lại được

Workflow hiện có bước chạy JUnit/integration test. Để chạy thêm Newman, bổ sung một job có các bước checkout, cài Java/Node, tạo PostgreSQL/Redis dành riêng cho job, cấu hình biến môi trường test, seed dữ liệu, bật backend nền, chờ endpoint sẵn sàng, chạy Newman và tải báo cáo JUnit. Cuối job dừng backend và dọn dữ liệu test. Không trỏ job vào database local cá nhân.

Chỉ đặt các ca SQL vào job khi đã viết được bước chuẩn bị và khôi phục quyền ngay cả khi test thất bại. Có thể giữ các ca này ở integration test Java với database cô lập, rồi đối chiếu mã ca trong bảng. Đánh giá kết quả từng pipeline qua GitHub Actions. Các lỗi integration về tranh mua/rollback/múi giờ từng xuất hiện cần được xử lý để bước toàn bộ backend đạt.

## 11. Hoàn thiện mục Swagger/OpenAPI

Repo đang dùng Spring Boot 3.3.5, chưa khai báo springdoc trong pom.xml. Để làm phần 3 của tài liệu, cần các bước sau.

1. Thêm dependency `org.springdoc:springdoc-openapi-starter-webmvc-ui` bản tương thích Spring Boot 3.3.x theo bảng tương thích springdoc 2.x.
2. Bổ sung cấu hình OpenAPI tiêu đề EzTicket, mô tả JWT Bearer và yêu cầu xác thực trên các operation được bảo vệ. Các operation công khai cần thể hiện đúng việc cho phép khách.
3. Cho phép truy cập các đường dẫn tài liệu `/v3/api-docs/**`, `/swagger-ui/**`, `/swagger-ui.html` theo cấu hình môi trường local/test. Đặt matcher tài liệu trước anyRequest trong SecurityConfig.
4. Chạy lại backend, mở `http://localhost:8080/swagger-ui/index.html`, đọc endpoint/DTO, dùng Authorize với access token rồi Try it out.
5. Thử ít nhất một GET công khai, một POST hợp lệ và một API bị thiếu quyền. Đối chiếu response thực tế với schema. Lưu `/v3/api-docs` làm đặc tả và bằng chứng thao tác.

Các bước này là hướng dẫn triển khai tiếp theo. Khi áp dụng cần chạy lại test để xác minh cấu hình bảo vệ endpoint và mô tả schema phù hợp.

## 12. Integration test Java tương ứng phần 4

EzTicket dùng `@SpringBootTest` với cổng ngẫu nhiên và `TestRestTemplate` để gọi HTTP. PostgreSQL/Redis dành cho test được khởi tạo bởi lớp support. Hãy đối chiếu bảng API với các test hiện có như RolePermissionsIntegrationTest, BookingIntegrationTest, PaymentRollbackIntegrationTest và các test thanh toán.

Mỗi ca bổ sung cần chuẩn bị dữ liệu riêng, gọi API, assert status/header/body và kiểm tra tác động CSDL. Với từ chối quyền, xác nhận dữ liệu không bị thay đổi. Với giao dịch thanh toán, kiểm tra rollback, xử lý lặp và số lượng vé phát hành.

Các lệnh dưới dùng trong CMD tại thư mục backend. Lệnh đầu chỉ chạy nhóm RBAC/schema, lệnh sau chạy toàn bộ backend.

```cmd
set "JAVA_HOME=C:\Users\Quang\.jdks\temurin-21.0.12.1"
set "PATH=%JAVA_HOME%\bin;%PATH%"
mvnw.cmd -B -ntp "-Dtest=RolePermissionsIntegrationTest,FlywaySchemaTest,SchemaUpgradeV6Test" test
mvnw.cmd -B -ntp clean verify
```

Trên máy này, lần chạy tích hợp trước dùng Docker Linux vì Windows chặn thực thi PostgreSQL nhúng. Nếu gặp lại lỗi executable/Device Guard, chạy test trong môi trường Linux hoặc runner Ubuntu đã cấu hình. Dùng kết quả thực tế để xác nhận, không đánh dấu PASS khi chỉ build được code. Lượt unit-tests gần nhất đạt 537 ca. Nhóm RBAC/schema và một regression bảo mật đã đạt 12 ca trong lượt ngày 11/12/2026. Hai con số thuộc hai lượt và phạm vi riêng.

## 13. Hiệu năng, bảo mật và phản hồi lỗi

### 13.1. k6 cho API đọc

Sau khi có k6 CLI, lưu đoạn sau vào `api-tests/load-public.js`. Khởi động backend, dùng dữ liệu sự kiện đại diện, chạy warm-up rồi đo. Ngưỡng p95 500 ms và lỗi dưới 1% dưới đây là tiêu chí minh họa để bạn thống nhất cho đồ án.

```javascript
import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
    vus: 5,
    duration: '30s',
    thresholds: {
        http_req_failed: ['rate<0.01'],
        http_req_duration: ['p(95)<500'],
        checks: ['rate>0.99'],
    },
};

export default function () {
    const baseUrl = __ENV.BASE_URL || 'http://localhost:8080';
    const response = http.get(`${baseUrl}/api/events?page=0&size=12`);
    check(response, {
        'status 200': (r) => r.status === 200,
        'JSON response': (r) => {
            try {
                return Array.isArray(r.json().data);
            } catch (error) {
                return false;
            }
        },
    });
    sleep(1);
}
```

```cmd
k6 run api-tests\load-public.js
k6 run --vus 20 --duration 30s api-tests\load-public.js
k6 run --vus 50 --duration 30s api-tests\load-public.js
```

Ghi CPU/RAM, lượng dữ liệu, số VU, thời lượng, requests/giây, tỷ lệ lỗi, p95 và nhận xét. Chỉ tăng tải khi lần trước ổn định. Kiểm thử tranh mua là kịch bản riêng có khẳng định không bán vượt tồn và không phát hành trùng vé.

### 13.2. Rate limiting và mã lỗi

Mã nguồn hiện chưa có cơ chế rate limiting rõ ràng. Trang 11 hướng dẫn kiểm tra 429 khi API có giới hạn request. Ghi trạng thái mục này là chưa áp dụng. Nếu đồ án yêu cầu chống lạm dụng, thiết kế giới hạn cho login/reset/booking rồi bổ sung ca dưới ngưỡng và vượt ngưỡng với điều kiện ổn định.

Bổ sung kiểm thử JSON sai cú pháp, thiếu field, số lượng âm/0, ID không tồn tại, token sai/hết hạn, sai quyền, QR bị sửa và chữ ký callback thanh toán sai. Khi gặp HTTP 500, ghi lỗi và log để điều tra. Ca kiểm tra xử lý sự cố có kiểm soát chỉ thực hiện trong môi trường test với lỗi được chủ động giả lập.

## 14. Lưu bằng chứng, cleanup và checklist nghiệm thu

Mỗi dòng kết quả ghi mã ca, thời điểm, môi trường/database, commit, điều kiện chuẩn bị, request, kết quả mong đợi, response thực tế, tác động CSDL, kết luận và đường dẫn bằng chứng. Đặt tên như `API-16-userB-403.png`. Khi chia sẻ, loại access token, cookie và mật khẩu khỏi ảnh/file. Kết quả một lượt là PASS khi tất cả assertion và đối chiếu dữ liệu liên quan đều đúng.

Cleanup theo thứ tự khôi phục role/status/quyền đã đổi, hủy đơn HOLDING do test tạo, rồi xử lý các tài nguyên test theo điều kiện nghiệp vụ. Vé đã thanh toán và đã check-in cần giữ theo quy tắc lưu trữ nghiệp vụ. Có thể phục hồi snapshot hoặc tạo lại database dành riêng cho lượt kiểm thử khi cần chạy từ đầu, sau khi đã lưu báo cáo. Kiểm tra đúng database trước thao tác dọn dữ liệu.

| Mục nghiệm thu | Tình trạng cần điền |
| --- | --- |
| 30 ca có dữ liệu đúng và kết quả thực tế | Chưa chạy / Đạt / Không đạt, kèm bằng chứng |
| Ma trận 37 quyền có cả ca cho phép và từ chối | Điền từng dòng quyền đã kiểm tra |
| Cấu trúc JSON, Content-Type và dữ liệu quan trọng được assert | Danh sách request có script |
| Runner/Newman chạy lặp với dữ liệu chuẩn bị và cleanup | Báo cáo lượt chạy thực tế |
| Swagger mô tả và gọi thử đúng API | Đặc tả export và ảnh |
| Integration test và pipeline CI đạt | Báo cáo, commit và liên kết workflow |
| k6 có tiêu chí và kết quả đo | Cấu hình đo, p95, tỷ lệ lỗi, nhận xét |
| Rate limiting | Chưa áp dụng hoặc kết quả test sau khi triển khai |
| Dữ liệu/quyền sau test được khôi phục | SELECT và kiểm tra API sau cleanup |

## 15. Lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| Could not send request / ECONNREFUSED | Backend đã Started chưa, baseUrl có cổng 8080 đúng không, Postman có truy cập localhost không |
| URL hiện biến màu đỏ hoặc ID thành chuỗi rỗng | Đã chọn đúng Environment, đã chạy request lưu ID, biến có đúng tên không |
| 401 dù đã đăng nhập | Bearer token đúng biến, access token còn hạn, tài khoản ACTIVE và còn role |
| 403 với ADMIN | Kiểm tra role trong CSDL và permission đang được thử, các ca SQL trước đã khôi phục chưa |
| 400 khi dán JSON | Body raw JSON, dấu ngoặc/nháy đúng, biến ID là số có giá trị |
| 409 EMAIL_EXISTS khi chạy lại | Dùng email theo runId mới cho ca tạo, giữ email cũ cho ca trùng email |
| Thanh toán/check-in sai trạng thái | Đơn còn HOLDING và còn hạn, tổng tiền đúng, vé còn VALID, showingId khớp |
| JSON parse error trong script lỗi 401/403 | Filter có thể trả body rỗng, chỉ assert status cho hợp đồng đó |
| Runner PASS nhưng kết quả nghiệp vụ sai | Kiểm tra request có script và assert dữ liệu/tác động CSDL, không chỉ status |

## Nguồn đối chiếu

- `tailieukhung/huong_dan_kiem_thu_api.pdf`, trang 5–14.
- `CDTH/Bang_kiem_thu_API_EzTicket.docx`, `CDTH/Bang_phan_quyen_RBAC_EzTicket.docx`.
- Backend controller/DTO, SecurityConfig, migrations V11/V12, lớp support và integration test.
- `.github/workflows/ci.yml`, `docs/CHAY-LOCAL-DOCKER.md`.
- Postman Scripts — https://learning.postman.com/docs/tests-and-scripts/write-scripts/test-scripts/
- Collection Runner — https://learning.postman.com/docs/tests-and-scripts/running-collections/intro-to-collection-runs/intro-to-collection-runs-overview/
- Newman — https://learning.postman.com/docs/reference/newman-cli/command-line-integration-with-newman/
- springdoc — https://springdoc.org/faq.html
- k6 — https://grafana.com/docs/k6/latest/get-started/running-k6/
