# Rà soát EzTicket trước khi triển khai CD

Ngày 12/12/2026 · Bản đối chiếu `origin/develop` tại `814d675` sau PR #33. Nội dung đã commit trên nhánh đang mở `feature/cicd` tại `9c5dbdc` trùng bản này.

## Kết quả sau khi sửa trên `feature/cicd`

Đã xử lý bảy mục trong báo cáo trên bản làm việc local. Maven đạt 544/544 unit test và 654/654 ca trong bộ đầy đủ, bao gồm năm ca với profile `prod` và `test` cùng hoạt động. JaCoCo đạt ngưỡng đã cấu hình. Frontend cài sạch từ lockfile, lint và build thành công. Đã build cả hai Docker image.

| Vấn đề | Thay đổi và kết quả kiểm tra |
|---|---|
| Thanh toán giả lập | Mặc định tắt. Khi chủ động đặt `DEMO_PAYMENT_ENABLED=true` ở local, API trả `demoEnabled=true` và giao diện có nhãn **Demo**. Khi chạy `prod`, cả ba đường thanh toán giả lập trả `403` dù bật cờ. Đơn chưa thu tiền vẫn giữ chỗ. Vé miễn phí vẫn được phát hành. |
| Đổi cổng | Mỗi đơn chờ chỉ có một cổng. Đổi cổng bị từ chối với `409 PAYMENT_PROVIDER_LOCKED`. Mất liên kết PayOS trong Redis cũng không thay mã giao dịch gốc. Đã kiểm tra hai chiều bằng unit test và kiểm tra khóa trên trình duyệt sau khi tải lại trang. Nếu chưa thanh toán và muốn đổi, hãy hủy rồi đặt lại. |
| Gia hạn phiên | Next.js chuyển tiếp yêu cầu xác thực cùng tên miền web. Trên hai host local khác nhau, đăng nhập và gia hạn đều trả `200`, đăng xuất trả `204`, gia hạn sau đăng xuất trả `401`. WebSocket vẫn cập nhật số vé từ 4 xuống 3. |
| Thư viện | Next.js và ESLint Config Next lên 16.5.1, websocket-driver lên 0.8.3, bỏ gói CLI shadcn không dùng. Cả `npm audit` và `npm audit --omit=dev` báo 0 cảnh báo tại thời điểm kiểm tra. |
| Mailpit | Với cấu hình local mặc định, hộp thư nhận thư xác nhận có PDF và thư đặt lại mật khẩu. Đã đăng nhập thành công bằng mật khẩu mới của tài khoản thử nghiệm. |
| Playwright | Edge 34/34 và Chromium 34/34. Chạy riêng bài đo chân trang trên Chromium thêm 6 lượt đều đạt, giữ nguyên giới hạn 1 px. |
| CI frontend | Đã thêm `npm run test:unit` sau lint. Đạt 10/10 trên Node 22 Linux và Node 24 Windows. GitHub Actions sẽ xác nhận lại khi nhánh được đưa lên PR. |

Xem [hướng dẫn chạy local](../docs/CHAY-LOCAL-DOCKER.md) và [cấu hình CD](Huong_dan_CD_EzTicket.md). Các phép thử dùng dữ liệu tạm. Chưa triển khai Vercel/Render hoặc đối soát giao dịch với VNPay/PayOS bên ngoài.

---

**Báo cáo gốc trước khi sửa** — Các mục 1–5 bên dưới lưu lại tình trạng tại commit `814d675` để đối chiếu. Số dòng tham chiếu trong bản gốc có thể thay đổi sau khi sửa.

## 1. Kết quả kiểm tra

| Hạng mục | Kết quả | Phạm vi |
|---|---|---|
| Backend unit test | Đạt 538/538 | JDK 21 trên Linux, UTC, Maven `-Punit-tests clean verify`. JaCoCo đạt ngưỡng 80% dòng cho ba lớp trong [pom.xml](../ezticket-backend/pom.xml#L274). |
| Backend đầy đủ | Đạt 643/643 | Maven `clean verify`, 0 lỗi, 0 bỏ qua. Bộ này đã bao gồm unit test. Các nhóm kiểm tra QR, đồng thời và rollback thanh toán đều đạt. |
| Frontend | Lint đạt, unit test đạt 10/10 | Cài sạch từ lockfile bằng `npm ci` trên bản sao tạm, Node 24 trên Windows. CI dùng Node 22. |
| Next.js | Lần đầu lỗi, lần hai đạt | Lần đầu dừng với `SecurityFatalError`. Lần sau cùng mã nguồn build được. Cảnh báo phụ thuộc vẫn tồn tại. |
| Playwright | Edge 30/31, Chromium 30/31 | Cùng lỗi đo chân trang trên Windows. Đây là hai lần chạy cục bộ, tách biệt với trạng thái GitHub Actions. |
| Docker | Đạt | Kiểm tra cấu hình Compose, build hai image, mở trang sự kiện của frontend và khởi động backend với PostgreSQL 17, Redis 7, Mailpit. Flyway chạy thành công 12 migration trên DB trống. |
| Công cụ nhập dữ liệu | Kiểm tra tĩnh đạt | Kiểm tra cú pháp hai tệp JavaScript và đọc được các tệp JSON. Chưa thực hiện nhập dữ liệu lên Firebase hoặc Cloudinary. |

## 2. Việc cần xử lý trước khi công khai

| Ưu tiên | Phát hiện và bằng chứng | Cách xử lý và điều kiện đạt |
|---|---|---|
| Trước khi bán vé thật | **Thanh toán giả lập vẫn hoạt động trong cấu hình sản xuất.** Theo mã nguồn, [ví và thẻ](../ezticket-frontend/src/app/booking/%5Bslug%5D/booking-client.tsx#L612) đi qua [PaymentsService](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/PaymentsService.java#L139) tới dịch vụ giả lập. Luồng này có thể [ghi PAID và phát vé](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/PaymentTransactionService.java#L452). [Luồng sandbox cũ](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/booking/PaymentService.java#L24) cũng cần được tách. Chưa thực hiện giao dịch có tiền. | Chỉ cho phép giả lập trong môi trường demo rõ ràng. Chặn ở backend và ẩn tùy chọn tương ứng ở frontend. Viết test với profile `prod` chứng minh đơn có tiền chưa được cổng xác nhận sẽ không chuyển sang `PAID` hoặc phát vé. Giữ luồng vé miễn phí riêng. |
| Trước khi bật nhiều cổng | **Có nguy cơ mất liên kết với giao dịch cũ khi đổi cổng.** [VNPay](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/VnpayCheckoutService.java#L73) và [PayOS](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/PayosCheckoutService.java#L102) có thể thay mã tham chiếu hiện tại. Các bộ xử lý [VNPay](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/VnpayNotificationService.java#L28) và [PayOS](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/payment/PayosWebhookService.java#L32) dùng mã đó để tìm đơn. Đây là rủi ro từ mã nguồn, chưa tái hiện trên cổng thật. | Giữ lịch sử từng lần thanh toán hoặc chặn đổi cổng khi đang chờ. Kiểm thử thông báo thành công đến muộn và thông báo lặp. Mọi khoản thu phải đối soát được, mỗi đơn chỉ phát vé một lần. |
| Trước khi đưa web lên cloud | **Gia hạn phiên lỗi khi khác site.** Trên Edge, web và API cùng dùng `127.0.0.1` khác cổng cho kết quả đăng nhập/gia hạn `200/200`. Đổi web sang `localhost`, giữ API ở `127.0.0.1` cho kết quả `200/401`. Cả hai origin đều được phép trong CORS. Cookie [SameSite=Strict](../ezticket-backend/src/main/java/huce/fit/ezticket_backend/service/AuthService.java#L115) không đi cùng yêu cầu khác site dù frontend [đã dùng credentials](../ezticket-frontend/src/lib/api.ts#L28). [MDN giải thích quy tắc này](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch#including_credentials). | Ưu tiên hai tên miền con HTTPS cùng tên miền gốc. Nếu dùng proxy cùng origin, sửa [đích localhost](../ezticket-frontend/next.config.ts#L16) và kiểm tra cả WebSocket. Đặt đúng URL API khi build. Kiểm tra gia hạn trả `200` và vẫn đăng nhập sau 15 phút trên staging. |
| Trước khi công khai | **Thư viện frontend cần cập nhật.** Với [phiên bản hiện tại](../ezticket-frontend/package.json#L23), `npm audit --omit=dev` báo 12 gói gồm 2 critical, 2 high và 8 moderate. Hai gói critical là [cross-spawn](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) qua `shadcn` và [websocket-driver](https://github.com/advisories/GHSA-c4gv-fww2-jp3r) qua `sockjs-client`. [Next.js 16.4.2](https://github.com/advisories/GHSA-mfr8-8qww-v76h) cũng có cảnh báo. | Kiểm tra gói thực sự dùng khi chạy ứng dụng, nâng cấp tương thích, cập nhật lockfile rồi cài sạch, chạy lại audit, build, unit test và Playwright. [Báo cáo npm](https://docs.npmjs.com/cli/v11/commands/npm-audit/) phản ánh cây phụ thuộc. Chưa xác định từng cảnh báo có ảnh hưởng tới bản triển khai hay không. |

## 3. Việc có thể sửa ngay trên nhánh phát triển

| Vấn đề | Đã kiểm chứng | Cách sửa đề xuất |
|---|---|---|
| [Playwright đo chân trang](../ezticket-frontend/tests/e2e/audit-regressions.spec.ts#L297) | Khi chọn vé ở màn 390 × 844, Edge lỗi 5/6 lần chạy lặp. Trong ba lần đo chẩn đoán, đáy chân trang ban đầu ở 844 px, đỉnh thanh đặt vé ở 775 px. Sau 50 ms, [khoảng đệm](../ezticket-frontend/src/app/events/%5Bslug%5D/event-detail-client.tsx#L146) tăng từ 0 lên 96 px và đáy chân trang về 748 px. | Dùng `expect.poll` để cuộn và đo lại đến khi bố cục đạt, vẫn yêu cầu đủ hai phần tử và vẫn giữ sai số tối đa 1 px. Thử trên bản sao tạm đã đạt 6/6 lần bằng Chromium. Chưa áp dụng vào repo. |
| [Cấu hình SMTP](../ezticket-backend/src/main/resources/application.yaml#L77) với [Mailpit](../ezticket-backend/docker-compose.yml#L31) | Hai lần thử với cấu hình SMTP mặc định đều gặp `MailAuthenticationException`, Mailpit nhận 0 thư dù PDF đã tạo xong. | Chỉ đặt `SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH=false` cho backend dùng Mailpit cục bộ. Khi thử, Mailpit nhận thư xác nhận kèm một PDF và thư đặt lại mật khẩu. Cấu hình SMTP thật theo nhà cung cấp. |
| [CI frontend](../.github/workflows/ci.yml#L62) thiếu unit test | Có [script test:unit](../ezticket-frontend/package.json#L13), nhưng workflow hiện chạy cài gói, lint, build và E2E. | Thêm `- run: npm run test:unit` sau lint và trước build. Kiểm tra log của PR có 10 ca hiện tại. |

## 4. Những luồng đã chạy qua dịch vụ thật trên máy

Dùng hai image vừa build và dữ liệu tạm. Profile backend là `prod`, bật riêng seed để tạo admin thử nghiệm và dùng khóa ngẫu nhiên. Đã dọn các container cùng mạng tạm sau khi chạy.

- Đăng ký trả `201`, đăng nhập USER và ADMIN trả `200`. Admin tạo sự kiện và hạng vé miễn phí thành công.
- Giữ vé trả `201`, xác nhận đơn miễn phí trả `200` và trạng thái `PAID`. Xem vé, tải PDF có chữ ký tệp `%PDF` và xác minh nội dung QR đều trả `200`.
- USER bị từ chối soát vé với `403`. ADMIN soát lần đầu trả `200`, soát trùng trả `409`.
- Trang sự kiện đang mở nhận dữ liệu WebSocket và cập nhật từ 4 vé xuống 3 vé sau một yêu cầu giữ vé khác.
- Với cấu hình Mailpit đã điều chỉnh, đặt lại mật khẩu qua email và đăng nhập bằng mật khẩu mới đều thành công.

## 5. Giới hạn và kiểm tra tiếp theo

- [Profile prod](../ezticket-backend/src/main/resources/application-prod.yaml#L9) mặc định tắt seed. Với DB mới, cần có cách khởi tạo tài khoản quản trị trước khi bàn giao. Không dùng tài khoản mẫu trên môi trường công khai.
- Nếu nâng cấp DB đã có sự kiện từ trước V8, thử trên bản sao và đối chiếu lịch. [V8](../ezticket-backend/src/main/resources/db/migration/V8__reschedule_events_distribution.sql#L18) thay ngày và mở lại một số trạng thái. [V9](../ezticket-backend/src/main/resources/db/migration/V9__sync_past_events_status.sql#L7) đồng bộ trạng thái quá hạn. Thử nghiệm DB trống chưa đánh giá tác động lên dữ liệu cũ.
- [Bài test mua đồng thời](../ezticket-backend/src/test/java/huce/fit/ezticket_backend/booking/ConcurrentBookingTest.java#L30) cho chờ khóa 10 giây. [Mặc định](../ezticket-backend/src/main/resources/application.yaml#L131) là 0 giây và có thể trả `TICKET_BUSY`. Cần đo tải trên cấu hình định triển khai để kết luận về khả năng phục vụ khi mở bán.
- Chưa chạy Postman đầy đủ, chưa kiểm thử thanh toán với cổng bên ngoài, SMTP thật, Cloudinary, Neon, tên miền và hạ tầng hosting thực tế. Không thay đổi mã nguồn ứng dụng, workflow, dữ liệu đang dùng hoặc phát hành image lên GHCR trong đợt rà soát này.
