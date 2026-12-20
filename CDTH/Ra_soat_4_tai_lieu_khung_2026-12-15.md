# Rà soát EzTicket theo 4 tài liệu khung ngày 15/12/2026

**Kết luận** — Cả bốn phần đều đã có triển khai cốt lõi. Có thể trình diễn quy trình từ phân quyền, kiểm thử đến phát hành backend. Cần đồng bộ hồ sơ kiểm thử và làm rõ một số khác biệt với bài mẫu trước khi kết luận đạt toàn bộ.

Mốc kiểm tra là [main sau PR #44, d957266](https://github.com/dangquang2k5/EzTicket-Website/commit/d957266). Nội dung các file được Git theo dõi trên máy trùng với mốc này. Dùng bảng này thay cho nhận định tiến độ ngày 13/12. Giữ lại bản cũ để đối chiếu lịch sử.

## 1. Kết quả theo tài liệu

| Tài liệu và trang | Đã đối chiếu | Giới hạn hoặc việc còn lại |
|---|---|---|
| [RBAC](../tailieukhung/huong_dan_phan_quyen_rbac.pdf), tr. 5–10, 14 | Migration V11 tạo bảng quyền, vai trò, hai bảng gán và nhật ký. V12 yêu cầu tài khoản có vai trò. Mặc định USER có 8 quyền, ADMIN có đủ 37 quyền. Khách chưa đăng nhập. Bộ lọc JWT lấy quyền đang hiệu lực từ CSDL. Có kiểm tra chủ sở hữu đơn, vé, PDF, soát vé và thu hồi quyền với token cũ. | Đạt phạm vi hai vai trò đã chọn. Nhật ký ghi tài khoản SQL. Nếu nhiều người dùng chung tài khoản triển khai, cần liên kết migration với PR để biết ai duyệt thay đổi. Chưa chứng minh từng quyền đều có cặp ca cho phép và từ chối riêng. |
| RBAC, tr. 11–13 | Giới hạn một vai trò cho mỗi tài khoản, cấp và thu hồi bằng SQL theo thiết kế nhóm. | Phân cấp vai trò, nhiều vai trò đồng thời và phân tách theo tổ chức là nội dung nâng cao ngoài phạm vi đã chọn. |
| [Unit test](../tailieukhung/huong_dan_unit_test.pdf), tr. 5–17 | JUnit 5, Mockito, test tham số, ca biên, ngoại lệ, cách đặt tên hành vi – điều kiện – kết quả, JaCoCo và CI. Frontend đã tách nhiều ca kiểm tra phiên đăng nhập. | Profile Maven chứa cả kiểm thử lát cắt Spring MVC như EventPermissionWebTest. Khi báo cáo cần ghi rõ phạm vi. Không thể kết luận mọi test chỉ kiểm tra một hành vi chỉ từ số lượng đạt. |
| [API](../tailieukhung/huong_dan_kiem_thu_api.pdf), tr. 6–11, 13 | Postman có collection và environment. Newman tự động chạy 30 mã ca, kiểm tra JSON, Content-Type, xác thực và quyền. Runner dùng Compose riêng, phục hồi quyền sau từng nhóm SQL và dọn volume. Có Swagger/OpenAPI và integration test Java, bao gồm ca lỗi HTTP 500. | Bộ Postman là chuỗi nghiệp vụ có dùng chung token và ID. Ví dụ API-06 đăng ký trùng cần có tài khoản A từ API-05. Nếu yêu cầu chạy từng ca riêng, bổ sung khởi tạo dữ liệu cho ca phụ thuộc. |
| API, tr. 12 | Có báo cáo k6 cho danh sách, chi tiết sự kiện và tồn vé, gồm p95, p99, số request/giây và tỷ lệ lỗi. | Kết quả đo trên môi trường thử nghiệm cũ. CI kiểm tra logic của bộ chạy k6. Không suy ra năng lực Render Free từ số đo này. |
| [CI/CD](../tailieukhung/huong_dan_cicd_github.pdf), tr. 8–17 | Workflow chạy kiểm thử backend, lint, build, unit và E2E frontend, Newman. Push main thành công mới xuất bản GHCR và deploy Render. Kiểm tra digest rồi gọi GET /api/categories. README có badge develop. Người thực hiện xác nhận cả 5 job xanh sau khi chạy lại. | Bài mẫu tr. 17 nói mọi push. Hiện chỉ push main/develop và PR hướng vào hai nhánh đó. Push feature chưa có PR sẽ không chạy. Chưa kiểm tra trực tiếp cấu hình bảo vệ nhánh, log GitHub hoặc trạng thái Vercel của lần phát hành. |

## 2. Kết quả và nguồn minh chứng

| Nguồn | Kết quả | Cách diễn giải |
|---|---|---|
| Chạy lại Maven offline với profile unit-tests | 550/550 đạt, 37 file báo cáo Surefire, 0 bỏ qua | JaCoCo đo 79,31% dòng và 56,22% nhánh trên phạm vi báo cáo backend. |
| Kiểm tra ngưỡng trong [pom.xml](../ezticket-backend/pom.xml) | BookingService 98,70%, PaymentTransactionService 90,46%, HmacQrPayloadCodec 89,36% dòng | Cả ba lớp vượt ngưỡng 80% áp dụng riêng từng lớp. Không áp dụng 80% cho toàn dự án. |
| Chạy lại unit frontend và bộ chạy k6 | Frontend 72/72, bộ chạy k6 29/29 | 29 ca kiểm tra logic chạy và tổng hợp kết quả k6. |
| Báo cáo Newman cục bộ trong `tests/postman/reports/n9ee8c78eb68c/` | 6 file XML có đủ API-01 đến API-30, 60 mục testcase, 0 failure và 0 error | Đây là báo cáo đã có. Không dùng để tự điền kết quả chạy tay từng bước trên Postman. |
| Báo cáo cục bộ `tests/k6/reports/2026-12-14T15-32-20-230b4288540f/results.csv` | 6/6 kịch bản kể cả làm nóng đạt. Ở 50 người dùng ảo trong 30 giây, p95 danh sách 27,01 ms, chi tiết 17,27 ms, tồn vé 11,50 ms. Tỷ lệ lỗi cả ba bằng 0. | Số đo ngày 14/12. Chạy lại trên bản nộp nếu cần so sánh hiệu năng sau thay đổi. |

Lần rà soát này không chạy lại toàn bộ integration test, Playwright, Newman, tải k6 hay triển khai production. Báo cáo trong thư mục build và reports có thể bị bỏ qua khi đẩy Git. Khi nộp đồ án, lưu bản đã che dữ liệu nhạy cảm cùng mã commit tương ứng.

## 3. Danh sách chốt đồ án theo thứ tự ưu tiên

1. **Đồng bộ bảng API.** [Bảng Word](Bang_kiem_thu_API_EzTicket.docx) còn 30/30 dòng ghi “Chưa chạy”. Ghi riêng nguồn Postman thủ công và Newman tự động. Lấy artifact `newman-api-reports` của lần chạy main để gắn kết quả với bản nộp.
2. **Lưu minh chứng CI/CD.** Lưu đường dẫn lần chạy sau PR #44, kết quả năm job, artifact `backend-unit-coverage`, `ezticket-openapi`, phần Summary có SHA, digest, Render live và smoke test. Xác nhận quy tắc bắt buộc build, frontend, API tests trên main và develop. Lưu trạng thái Vercel riêng nếu báo cáo có triển khai frontend.
3. **Ghi rõ phạm vi áp dụng bài mẫu.** Nếu cần đúng mọi push, mở rộng trigger push và giữ điều kiện phát hành chỉ trên main. Nếu chọn chạy trên PR và hai nhánh chính, mô tả rõ lựa chọn này. GHCR thay Docker Hub, các job nằm chung một YAML và Java thay .NET vẫn đáp ứng chức năng tương ứng.
4. **Tăng minh chứng khi cần.** Đối chiếu thao tác cho phép và từ chối với [bảng RBAC](Bang_phan_quyen_RBAC_EzTicket.docx). Ưu tiên quyền quản trị nhạy cảm. Có thể diễn tập [rollback](Huong_dan_CD_EzTicket.md) trên môi trường thử nghiệm. Bài mẫu trang 17 không đặt diễn tập rollback làm điều kiện hoàn thành.

## 4. Đường dẫn kiểm tra

- [Migration V11](../ezticket-backend/src/main/resources/db/migration/V11__role_permissions.sql), [V12](../ezticket-backend/src/main/resources/db/migration/V12__require_account_role.sql), [bộ lọc JWT](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/security/JwtAuthenticationFilter.java), [test phân quyền](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/RolePermissionsIntegrationTest.java).
- [Unit frontend](../ezticket-frontend/tests/unit/frontend-logic.test.mts), [Newman](../tests/postman/run-newman.cjs), [Swagger](../ezticket-backend/SWAGGER.md), [k6](../tests/k6/README.md).
- [Workflow](../.github/workflows/ci.yml), [GitHub Actions trên main](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml?query=branch%3Amain).
