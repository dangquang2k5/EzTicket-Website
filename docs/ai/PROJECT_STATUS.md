# Trạng thái bàn giao

31/12/2026 · Nhánh `perf/optimize-event-loading` đã đo và điều chỉnh [heap và CodeCache trong Docker](handoffs/SCRUM-31.md). Chưa triển khai lên Render.

31/12/2026 · Nhánh `perf/optimize-event-loading` đã điều chỉnh [lần tải đầu khi Render khởi động](handoffs/SCRUM-34.md). Chưa triển khai.

31/12/2026 · Nhánh `perf/optimize-event-loading` bổ sung [tự cập nhật thẻ sự kiện](handoffs/SCRUM-34.md) trên trang chủ và danh sách. Chưa triển khai.

31/12/2026 · Nhánh `perf/optimize-event-loading` đã đồng bộ [ngày diễn, lọc tháng và liên kết suất](handoffs/SCRUM-34.md). Chưa triển khai.

31/12/2026 · Nhánh `perf/optimize-event-loading` tính [giá khởi điểm theo vé khả dụng](handoffs/SCRUM-34.md). Chưa triển khai.

30/12/2026 · Nhánh `perf/optimize-event-loading` đã sửa [trạng thái bán vé theo tồn kho](handoffs/SCRUM-34.md). Đã kiểm tra local, chưa triển khai.

30/12/2026 · Trên nhánh perf/optimize-event-loading đã thêm [Gmail API cho SCRUM-28](handoffs/SCRUM-28.md). Chưa triển khai hoặc gửi bằng tài khoản Google thật.

Ngày 27/12/2026, nhánh tối ưu bổ sung cấu hình tài nguyên cho Docker và prod, giảm công việc nền và dùng ảnh xem trước. Xem [số đo và cấu hình triển khai](handoffs/SCRUM-31.md).

Trên nhánh `perf/optimize-event-loading`, trang chủ và danh sách sự kiện tải sớm API thẻ rút gọn. Xem [kết quả đo trong lab và cách kiểm tra sau triển khai](handoffs/SCRUM-34.md) và [thời gian phản hồi bản cũ trên Render](handoffs/SCRUM-31.md). Chưa triển khai thay đổi này.

Mốc đối chiếu ban đầu ngày 20/12/2026 là `origin/develop` tại `fd209d8` (PR #43). Đây là hiện trạng mã trong Git. Trạng thái Jira, lần chạy CI gần nhất và phiên bản đang phục vụ trên cloud cần kiểm tra riêng.

| Phạm vi | Đã thấy trên nhánh chung |
|---|---|
| Sự kiện và đặt vé | Nhiều suất, kho theo hạng, giữ chỗ có hạn và cập nhật tồn qua STOMP |
| Giao dịch | VNPay, PayOS, xác nhận miễn phí, thanh toán mô phỏng có điều kiện, QR, PDF và email |
| Phân quyền | Flyway đến V12, USER/ADMIN, quyền chi tiết và nhật ký RBAC |
| Giao diện | Trang khách, hồ sơ, đơn, vé, trang quản trị và quét vé |
| Tự động hóa | Workflow backend, frontend, Newman, xuất bản image và triển khai backend. Có bộ k6 riêng. |

## Kiểm thử trên docs/unit-test-specification

Bản làm việc ngày 26/12/2026 sau a02b90e đã thêm V13 cho bật/tắt danh mục và tích hợp phần báo cáo SCRUM-33 từ f64803a với phân quyền hiện tại. Trang /admin dùng giá dòng đơn và ngày thanh toán. Trang /admin/attendees lọc khách theo sự kiện, suất và ngày thanh toán, tải Excel toàn bộ kết quả. Chưa merge vào develop.

Đã đối chiếu origin/develop tại a275a97, migration cuối ở nhánh đích là V12. Đã sửa dữ liệu S05 của Newman, kiểm tra mở bán từ nháp, kiểm soát quyền đọc báo cáo và loại đơn thiếu xác nhận thanh toán khỏi doanh thu quản trị.

[Đặc tả Word 2.7](../testing/UNIT_TEST_CASES.docx) có 118/118 ca đạt. Giữ nguyên mã, bỏ UT-065 và UT-099 theo phạm vi đã chốt. Maven clean verify trên Docker đạt 805/805, JaCoCo đạt 87,06% dòng. Profile unit-tests riêng đạt 594/594 và qua ngưỡng JaCoCo. Node đạt 75/75, Playwright đạt 52/52 với API giả lập. Lint và build Next.js đạt. Newman đạt 30/30 ca với 60 request trong lab Docker. Bộ kiểm thử logic k6 đạt 29/29. Chưa xác nhận GitHub Actions hoặc Neon.

Đợt rà soát quyền ngày 26/12 đã tách số đếm danh mục công khai khỏi tổng số quản trị. Kiểm thử HTTP xác nhận giới hạn theo chủ đơn, chủ vé và quyền đọc trạng thái thanh toán. Dùng lại token khi thu hồi từng quyền của báo cáo, danh sách khách, xuất Excel và bật/tắt danh mục. Chạy lại Maven và Newman sau khi sửa. Kết quả frontend và k6 từ lượt trước đó.

Sau khi thêm [email giao dịch](handoffs/SCRUM-28.md), backend đạt 609/609 unit test trên Windows và 820/820 ca trong lượt Maven clean verify trên Docker Linux. Đã xác nhận ba luồng qua Mailpit. Chưa gửi thư thật.

## Kiểm thử trên lab Docker ngày 26/12/2026

- [Hướng dẫn chạy](../../tests/k6/README.md). K6 gửi 5.250 yêu cầu GET ngoài lượt làm nóng, không có lỗi HTTP. Với 50 VU, p95 của danh sách, chi tiết và tồn kho lần lượt là 26,63 ms, 11,86 ms và 11,07 ms. Kết quả chỉ áp dụng cho máy thử và dữ liệu mẫu.
- Hai lượt tranh vé cuối độc lập đều có 1/20 yêu cầu giữ thành công và 19 phản hồi 409. Gửi xác nhận miễn phí lặp vẫn chỉ bán và cấp một vé.
- Edge kết nối Next.js và Spring Boot thật, dùng PostgreSQL, Redis và Mailpit riêng. Đã kiểm tra giữ 600 giây, cập nhật qua WebSocket từ 5 xuống 4 vé, xác nhận miễn phí, tải PDF, lọc khách và tải Excel. Lần chạy cuối kiểm tra thêm QR của khách, soát vé thành công rồi từ chối quét lặp với 409 ALREADY_USED và giữ nguyên giờ vào cổng. Dùng chuỗi QR, chưa kiểm tra camera hoặc cổng thanh toán bên ngoài.

## Bàn giao giữa ba thành viên

Xem [nhật ký](../../CHANGELOG.md) và [quy trình nhận việc](handoffs/README.md). Các mục dưới đây phản ánh thông tin trong repo ngày 26/12/2026. Kiểm tra Jira, PR và môi trường thực tế trước khi xác nhận hoàn thành.

| Scrum | Mốc cần phối hợp |
|---|---|
| [28 · Email](handoffs/SCRUM-28.md) | Nhánh tối ưu hỗ trợ Gmail API và giữ Mailpit local. Chưa xác nhận gửi qua Gmail thật |
| [33 · Báo cáo](handoffs/SCRUM-33.md) | Đã kiểm tra trong bản làm việc, chưa xác nhận merge |
| [31 · Backend](handoffs/SCRUM-31.md) | Xác nhận phiên bản chạy trên Cloud và địa chỉ API cho frontend |
| [34 · Frontend](handoffs/SCRUM-34.md) | Xác nhận URL Vercel, CORS và WebSocket cùng SCRUM-31 |
| [36 · Demo](handoffs/SCRUM-36.md) | Đã nhập sự kiện và hạng vé vào Neon V12 ngày 26/12. Chưa xác minh kết nối Render và hiển thị trên web |
| [32 · SRS và slide](handoffs/SCRUM-32.md) | Chốt tài liệu theo phiên bản đã kiểm chứng |
