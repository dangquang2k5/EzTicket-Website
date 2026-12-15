# EzTicket đã làm được gì theo 4 tài liệu khung?

Đối chiếu ngày **13/12/2026** trên [`develop` tại a6ab3ae](https://github.com/dangquang2k5/EzTicket-Website/commit/a6ab3ae2fe5c1a736ea97c86f6eb8102dfe37e6f), sau [PR #35](https://github.com/dangquang2k5/EzTicket-Website/pull/35). Nhánh `main` đang ở `c5acc8c`. Mã nguồn backend và frontend trên `develop` trùng với bản đã kiểm thử sau đợt sửa lỗi `83dd53e`.

| Tài liệu khung | Đã làm được | Việc còn lại |
| --- | --- | --- |
| [Phân quyền RBAC](../tailieukhung/huong_dan_phan_quyen_rbac.pdf) | Đã triển khai mô hình hai vai trò, 37 quyền, kiểm tra tại API và theo chủ sở hữu. Bảng RBAC ghi 10/10 ca đạt. | Bổ sung dẫn chứng cho phép và từ chối theo từng quyền. |
| [Unit test](../tailieukhung/huong_dan_unit_test.pdf) | Đã có quy tắc đặt tên, mock, test tham số, coverage và chạy trong CI. Nhóm unit backend đạt 544/544, frontend đạt 10/10. | Tách một số ca frontend đang gộp nhiều hành vi. Ghi rõ phạm vi coverage và những test dùng Spring MVC. |
| [Kiểm thử API](../tailieukhung/huong_dan_kiem_thu_api.pdf) | Đã gọi API bằng test Java tự động, có dữ liệu riêng và kiểm tra quyền. Đã lập bảng 30 ca Postman. | Cả 30 ca trong bảng vẫn ghi **Chưa chạy**. Cần thực hành Postman, lưu báo cáo, bổ sung Swagger và đo tải nếu làm đủ các mục. |
| [CI/CD trên GitHub](../tailieukhung/huong_dan_cicd_github.pdf) | Đã có CI hai phần, Docker, badge và job phát hành backend lên GitHub Container Registry (GHCR) trong `develop`. | Xác minh quy tắc trên `main`, chạy lần phát hành thật và lưu bằng chứng. Đưa web lên cloud là bước mở rộng trong kế hoạch EzTicket. |

Các PDF là hướng dẫn thực hành. Bảng phân biệt mục tiêu kỹ thuật, công cụ minh họa và phạm vi mà nhóm đã chọn cho EzTicket. Kết quả trên máy và kết quả GitHub Actions được ghi riêng.

## 1. Phân quyền RBAC

| Nội dung trong PDF | Kết quả đối chiếu |
| --- | --- |
| Tài khoản, vai trò, quyền, trang 5–7 | Mỗi tài khoản có đúng một vai trò. Khi đăng ký, tài khoản nhận `USER`. Theo dữ liệu khởi tạo, `USER` có 8 quyền và `ADMIN` có cả 37 quyền, gồm 8 quyền trên. Khách là trạng thái chưa đăng nhập. |
| JWT và kiểm tra từng thao tác, trang 8–10 | Backend lấy quyền hiện tại của tài khoản đang hoạt động từ CSDL khi xử lý access token. Các API quản trị kiểm tra vai trò và quyền cụ thể. Thu hồi quyền có hiệu lực ở yêu cầu tiếp theo dù JWT cũ còn hạn. |
| Quyền trên từng bản ghi, trang 14 | Ví dụ với đơn của A, khách nhận 401, A nhận 200, B nhận 403 và ADMIN đủ quyền nhận 200. B không được hủy đơn của A. Đã kiểm tra cả tải PDF và soát vé. |
| Ghi lịch sử, trang 14 | Trigger ghi thay đổi `user_roles` và `role_permissions` vào `rbac_audit`, gồm thời gian, thao tác, dữ liệu cũ và mới. `changed_by` lưu tài khoản CSDL. Nếu dùng chung tài khoản triển khai, đối chiếu thêm người duyệt PR migration. |
| Mở rộng, trang 11–13 | Nhóm chọn cấp và thu hồi bằng migration SQL. Nhiều vai trò cho một người, phân cấp vai trò, màn hình quản trị quyền và phân tách theo tổ chức chưa nằm trong phạm vi đã chọn. |

**Ví dụ đã kiểm chứng.** Khi ADMIN vẫn có `showing.update` nhưng mất `showing.read.all`, API cho phép sửa suất và trả kết quả rút gọn. Bài test kiểm tra cả việc ẩn các trường chi tiết và dữ liệu lồng trong sự kiện.

**Điểm có thể cải thiện trên giao diện.** [Trang quản trị](../ezticket-frontend/src/app/admin/layout.tsx#L15) kiểm tra vai trò ADMIN. Nếu nhóm thu hồi từng quyền bằng SQL, giao diện có thể vẫn hiển thị thao tác mà API từ chối. Đồng bộ nút với từng quyền là cải tiến trải nghiệm, còn quyết định cho phép vẫn phải do backend thực hiện.

**Phần cần bổ sung.** Trang 11 của tài liệu API khuyến nghị kiểm tra cả hai chiều cho từng vai trò và quyền. [Bảng RBAC](Bang_phan_quyen_RBAC_EzTicket.docx) ghi 10 tình huống đạt. [Test tích hợp phân quyền](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/RolePermissionsIntegrationTest.java) có các ca thu hồi riêng `event.create`, `showing.create`, `showing.update` và `showing.read.all`. Chưa có bảng chứng minh đủ 37 quyền theo cả hai chiều. Nên liên kết các test hiện có trước, sau đó chỉ viết thêm cho các trường hợp còn trống.

Ví dụ với `category.update`, dùng dữ liệu test để kiểm tra ADMIN sửa được danh mục, thu hồi riêng quyền này rồi dùng lại token, xác nhận 403 và dữ liệu không đổi, sau đó khôi phục quyền. Với quyền `*.all`, cần thử trên dữ liệu của người khác để tránh được phép nhờ `*.own`.

Xem [migration V11](../ezticket-backend/src/main/resources/db/migration/V11__role_permissions.sql), [ràng buộc V12](../ezticket-backend/src/main/resources/db/migration/V12__require_account_role.sql), [bộ lọc JWT](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/security/JwtAuthenticationFilter.java), [truy vấn quyền](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/repository/UserRepository.java) và [kiểm tra quyền trên đơn hàng](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/controller/OrdersController.java).

## 2. Unit test

| Nội dung trong PDF | Kết quả đối chiếu |
| --- | --- |
| Bố cục và tên test, trang 5–7, 17 | Quét 36 file thuộc nhóm `service`, `security`, `config` thấy 468/468 phương thức test có tên ba phần. Ví dụ `createEvent_adminWithoutCreatePermission_returnsForbidden`. Một số phương thức nhận nhiều bộ dữ liệu nên Maven báo 544 lượt chạy. |
| Test nghiệp vụ, service và controller, trang 8–15 | EzTicket dùng JUnit 5, Mockito, AssertJ và MockMvc cho Java. Có kiểm tra kết quả đúng, dữ liệu biên, ngoại lệ và trường hợp không được phép gọi tiếp một dịch vụ. xUnit và Moq là ví dụ dành cho .NET trong PDF. |
| Đo coverage và chạy CI, trang 16 | JaCoCo kiểm tra tối thiểu **80% số dòng của từng lớp** `BookingService`, `PaymentTransactionService` và `HmacQrPayloadCodec`. Đã đạt ngưỡng. Không suy ra toàn dự án đạt 80%. GitHub Actions lưu báo cáo coverage và kết quả test. |
| Một hành vi cho mỗi test, trang 17 | Backend có [quy ước viết test](../docs/testing/UNIT-TEST-CONVENTIONS.md) và các ca tách theo điều kiện. Kiểm tra tên tự động chỉ xác nhận cấu trúc tên. Một số ca frontend còn gộp hành vi độc lập. |

**Ví dụ cần tách ở frontend.** [Ca tại dòng 99](../ezticket-frontend/tests/unit/frontend-logic.test.mts#L99) kiểm tra cả bỏ dấu tiếng Việt, định dạng tiền và ngày giờ. [Ca tại dòng 171](../ezticket-frontend/tests/unit/frontend-logic.test.mts#L171) gộp xác định URL, đọc kết quả API và trích xuất lỗi. [Ca tại dòng 261](../ezticket-frontend/tests/unit/frontend-logic.test.mts#L261) gộp kiểm tra suất, chọn vé và cập nhật tồn vé. Tách theo hành vi giúp báo cáo chỉ ra chính xác chức năng nào lỗi. Có thể giữ nhiều assertion nếu cùng chứng minh một hành vi.

| Lần kiểm tra | Kết quả | Phạm vi |
| --- | --- | --- |
| Maven `-Punit-tests clean verify` | 544/544 | Có 6 ca [EventPermissionWebTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/security/EventPermissionWebTest.java) dùng `@WebMvcTest` để kiểm tra lớp web. Khi báo cáo nên gọi đây là nhóm chạy bằng profile `unit-tests`. |
| Maven `clean verify` | 654/654 | Đã gồm 544 ca trên. 110 ca còn lại có kiểm thử tích hợp, CSDL, đồng thời và các nhóm khác. |
| Frontend `npm run test:unit` | 10/10 | Đã chạy lại trên Node 24 trong lần đối chiếu này. Node có cảnh báo cách nhận diện module của `utils.ts`, không có test lỗi hoặc bỏ qua. |
| Playwright | 34/34 trên từng trình duyệt | Cùng bộ 34 ca trên Chromium và Edge. CI hiện chạy Chromium. |

Kết quả Maven và Playwright lấy từ log đã chạy trên máy cùng [báo cáo sau sửa lỗi](Ra_soat_truoc_CD_EzTicket.md). Các số 537, 538 và 643 trong tài liệu cũ thuộc các lần chạy trước. Xem [cấu hình Maven](../ezticket-backend/pom.xml#L245), [test backend](../ezticket-backend/src/test/java/huce/fit/ezticket_backend) và [test frontend](../ezticket-frontend/tests/unit/frontend-logic.test.mts).

## 3. Kiểm thử API

| Nội dung trong PDF | Hiện có | Cần hoàn thiện |
| --- | --- | --- |
| Postman, trang 6–7 | Có [hướng dẫn](Huong_dan_kiem_thu_API_EzTicket.md) và [bảng 30 ca](Bang_kiem_thu_API_EzTicket.docx). Cột kết quả ghi **Chưa chạy** ở cả 30 dòng. | Ghi đúng commit đang chạy, thay thông tin mẫu `feature/rbac` trong bảng. Dùng môi trường test, chạy từng ca, ghi status, nội dung phản hồi, dữ liệu thay đổi và kết luận. |
| Chạy lặp lại, trang 7, 13 | Có script mẫu trong hướng dẫn. Chưa thấy file Collection, Environment xuất ra hoặc báo cáo Runner/Newman trong repo. | Lưu Collection và mẫu Environment đã bỏ mật khẩu, token. Chạy lại các ca ổn định bằng Runner hoặc Newman. Kế hoạch nhóm có bước nối Newman vào CI sau này. |
| Swagger, trang 8 | Chưa thấy Springdoc/OpenAPI hoặc Swagger UI trong backend. | Nếu thực hành đủ mục này, bật ở local/test, mô tả JWT, thử API công khai và API cần quyền, lưu đặc tả cùng kết quả. |
| Integration test, trang 9–10, 13 | Spring Boot chạy trên cổng riêng, gọi HTTP thật qua `TestRestTemplate`, dùng PostgreSQL và Redis riêng, dọn dữ liệu giữa các ca. CI chạy cùng bộ Maven đầy đủ. | Tận dụng test đã có. Đối chiếu thêm cấu trúc JSON, kiểu nội dung và tác động lên dữ liệu cho các ca còn thiếu. |
| Xác thực và phân quyền, trang 11 | Đã có ca 401, 403, chủ sở hữu, thay đổi trạng thái tài khoản và thu hồi quyền. | Hoàn thiện đối chiếu 37 quyền ở mục 1. Chỉ nghiệm thu 429 khi có cơ chế giới hạn tần suất gọi API. |
| Hiệu năng, trang 12 | Đã test tranh mua vé và xử lý đồng thời. Hướng dẫn có mẫu k6, chưa thấy báo cáo đo tải. | Chạy thử trên môi trường test, ghi số người dùng ảo, thời lượng, thời gian phản hồi p95 và tỷ lệ lỗi. Test giữ đúng số vé khi tranh mua giải đáp một câu hỏi khác với đo tốc độ API. |

### Những ca đã có code để tham khảo khi chạy Postman

| Mã trong bảng 30 ca | Tình huống tương ứng | Nơi đối chiếu |
| --- | --- | --- |
| API-02, 05, 23, 25 | Sự kiện công khai, đăng ký mặc định USER, tạo sự kiện theo vai trò và ngăn ADMIN tự khóa | [RolePermissionsIntegrationTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/RolePermissionsIntegrationTest.java#L114) |
| API-13 đến 15 | Giữ chỗ, số lượng bằng 0 và số lượng vượt tồn vé | [BookingIntegrationTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/BookingIntegrationTest.java) |
| API-16, 17, 22, 24 | Xem và hủy đơn, tải PDF, soát vé theo chủ sở hữu hoặc quyền | [RolePermissionsIntegrationTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/RolePermissionsIntegrationTest.java#L139) |
| API-19, 20 | Đơn miễn phí và kiểm tra chủ đơn | [Scrum30RegressionIntegrationTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/Scrum30RegressionIntegrationTest.java) |
| API-28 đến 30 | Thu hồi quyền tạo sự kiện, đọc suất và tạo suất | [RolePermissionsIntegrationTest](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/RolePermissionsIntegrationTest.java#L29) |

Đây là các tình huống liên quan trong Java. Chỉ điền kết quả Postman sau khi chạy trên môi trường đã ghi. Khi thử đơn miễn phí, chạy API-20 bằng B trước API-19 bằng A để đơn vẫn đang chờ xác nhận. Chỉ thay đổi quyền trên CSDL test và khôi phục sau mỗi ca.

Xem [môi trường HTTP](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/support/IntegrationTestSupport.java) và [chuẩn bị dữ liệu](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/support/DatabaseTestSupport.java).

## 4. CI/CD trên GitHub

| Nội dung trong PDF | Đã làm | Còn thiếu hoặc cần xác minh |
| --- | --- | --- |
| CI, trang 8–12 | [Workflow](../.github/workflows/ci.yml) có `build` chạy Maven Java 21 và `frontend` chạy Node 22, lint, unit, build, Playwright. | Chạy khi push vào `main`, `develop` hoặc PR nhắm tới hai nhánh này. Nếu cần đúng nghĩa “mọi push” ở trang 17, cần mở rộng bộ lọc. Push riêng lên feature khi chưa có PR hiện chưa kích hoạt CI. |
| Secrets, trang 10 | Job phát hành đọc `secrets.GITHUB_TOKEN` và có `packages: write`. [GitHub cấp token tự động cho từng job](https://docs.github.com/en/actions/concepts/security/github_token). | Với GHCR hiện tại không cần tự thêm khóa Docker Hub. Khi tự động triển khai dịch vụ ngoài mới cần cấp thông tin workflow sử dụng, ví dụ deploy hook của Render và `VERCEL_TOKEN`. Mật khẩu CSDL và khóa JWT thuộc cấu hình backend trên nền tảng chạy ứng dụng. |
| Docker và CD, trang 13–15 | Có [Docker Compose](../ezticket-backend/docker-compose.yml), Dockerfile cho [backend](../ezticket-backend/Dockerfile) và [frontend](../ezticket-frontend/Dockerfile). [Job phát hành](../.github/workflows/ci.yml#L82) chờ cả hai job CI, chỉ chạy khi push vào `main`, gắn tag theo SHA và kiểm tra mã digest của image. | PR #35 đã vào `develop`. Tại thời điểm kiểm tra, `main` chưa chứa workflow mới. Chưa có bằng chứng phát hành thật từ `main` bằng job này. |
| Quy tắc nhánh và badge, trang 16 | [README](../README.md) có badge của `develop`. Nhóm đã báo tạo quy tắc trên GitHub. | Cần xác nhận quy tắc đang áp dụng cho `main` và bắt buộc hai check `build`, `frontend`. Job xuất bản bị bỏ qua trên PR theo thiết kế. |
| Bài thực hành, trang 17 | Nhóm dùng GHCR và đặt CI, CD trong cùng `ci.yml` với `needs`. PDF minh họa Docker Hub và file CD riêng. | Mốc nghiệm thu là quan sát quy trình PR → CI đạt → merge vào `main` → đẩy image thành công. Lưu liên kết Actions, SHA và digest. Nếu giảng viên yêu cầu đúng công cụ hoặc tên file mẫu, ghi nhận khác biệt này. |

**Mốc mở rộng của đồ án.** Trang 17 xếp triển khai lên máy chủ vào phần mở rộng. Theo [kế hoạch của EzTicket](Ke_hoach_CI_CD_EzTicket.md), cần thêm PostgreSQL Neon, Redis, backend Render và frontend Vercel. Workflow hiện chưa có job triển khai hai dịch vụ đó. Để nghiệm thu web, lưu URL HTTPS, kiểm tra `GET /api/categories`, đăng nhập, gia hạn phiên, đặt vé miễn phí và xác định cách quay lại phiên bản trước.

## Thứ tự đề xuất từ hiện trạng này

1. **Kiểm tra bản sắp phát hành.** Xem [Actions của develop](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml?query=branch%3Adevelop) ở `a6ab3ae`. Hai job CI cần đạt. Nếu `Publish backend to GHCR` hiển thị `Skipped` trên nhánh này thì đúng với cấu hình. Kiểm tra quy tắc bảo vệ `main`.
2. **Hoàn tất bài thực hành GHCR.** Đọc mục 4 trong [hướng dẫn CD](Huong_dan_CD_EzTicket.md). Tại thời điểm đối chiếu, [develop so với main](https://github.com/dangquang2k5/EzTicket-Website/compare/main...develop) có 83 commit mới, 449 file thay đổi. Xem toàn bộ phạm vi với nhóm trước khi phát hành. Khi đã chọn bản, tạo PR vào `main`, đợi CI đạt rồi merge. Kiểm tra [lượt push trên main](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml?query=branch%3Amain) có ba job đạt và image mang SHA của commit trên `main`.
3. **Hoàn thiện bộ kiểm thử API.** Dùng [hướng dẫn Postman](Huong_dan_kiem_thu_API_EzTicket.md) mục 2–5 để chạy nhóm đọc dữ liệu, đăng ký và đăng nhập trước. Tiếp tục với đơn, vé và phân quyền. Lưu kết quả từng ca, đối chiếu ma trận quyền, rồi thực hành Runner hoặc Newman, Swagger và k6.
4. **Nếu cần web demo trực tuyến**, thực hiện mục 5–6 trong [hướng dẫn CD](Huong_dan_CD_EzTicket.md). Có thể chuẩn bị môi trường này trong khi hoàn thiện kiểm thử API.

Phạm vi xác minh gồm bốn PDF, mã nguồn, tài liệu CDTH, log kiểm thử trên máy và commit các nhánh GitHub. Chưa xác minh trực tiếp giao diện Rulesets, các lượt Actions mới nhất, tài khoản Postman hoặc tài nguyên cloud của nhóm. Các mục thiếu minh chứng có thể đã được làm ngoài repo.
