# SCRUM-34 · Responsive và triển khai frontend lên Vercel

**26/12/2026** · Chưa xác nhận bản triển khai Vercel.

## Căn cứ hiện có

Đã chạy build, lint và Playwright tại local. [Cấu hình Next.js](../../../ezticket-frontend/next.config.ts) dùng API_PROXY_TARGET hoặc NEXT_PUBLIC_API_URL cho proxy. [Hướng dẫn kiểm thử](../../../tests/k6/README.md) mô tả luồng trình duyệt trong lab.

## Tối ưu danh sách ngày 27/12/2026

Nhánh `perf/optimize-event-loading` bổ sung API thẻ cho trang chủ và /events. Trong lab Docker với 76 sự kiện và 1.352 hạng vé, kích thước JSON giảm từ 919.174 xuống 167.460 byte. Trung vị thời gian gọi API khi máy chủ đã chạy ổn định giảm từ 119 ms trước thay đổi xuống 28 ms với API thẻ. Đã đối chiếu thứ tự, giá thấp nhất, số hạng vé, số lượng và lịch diễn của 76 sự kiện với API đầy đủ.

Ưu tiên triển khai backend trước. Sau khi cập nhật Vercel, đo riêng lần đầu và lần tải lại trong Network, kiểm tra /api/events/cards trả 200, thời gian chờ phản hồi và thời điểm thẻ đầu tiên xuất hiện. Kết quả lab chưa phản ánh mạng, thời gian khởi động Render hay tải ảnh trên web thật.

Đo trên [Vercel](https://ez-ticket-website.vercel.app/) trước khi triển khai nhánh này, hai lần mở đầu không thấy ảnh trong liên kết sự kiện sau 65 giây. Lần thành công nhận HTML ở 178 ms, gọi API cũ ở 437 ms và hiển thị thẻ ở 5,3 giây. Xem [số đo API](SCRUM-31.md). Bản sửa tải sớm API khi mở trực tiếp, ưu tiên ảnh đầu tiên, cho thử lại khi có lỗi và giữ trạng thái đang tải tách biệt với danh sách rỗng.

Kiểm tra bản build bằng Edge với API giả lập và trì hoãn JavaScript 500 ms. Trong một lần so sánh cùng HTML có và không có preload, yêu cầu danh sách bắt đầu tại 21 ms và 696 ms tương ứng. Đây là thời điểm bắt đầu yêu cầu. Sau khi thêm ảnh xem trước, unit frontend đạt 79/79, Playwright đạt 54/54, lint và build thành công.

Thẻ sự kiện chỉ đổi URL ảnh Cloudinary công khai có phiên bản và phần mở rộng phù hợp. Dùng chung một bản giới hạn chiều rộng 960 px, tự chọn định dạng và chất lượng. Nếu tải lỗi sẽ thử ảnh gốc rồi đến ảnh dự phòng. Kiểm tra số lượt biến đổi và băng thông trong hạn mức tài khoản khi triển khai. Không thay URL lưu trong CSDL.

## Lần tải đầu khi máy chủ khởi động ngày 31/12/2026

Frontend local đạt 82 unit test, 65 ca Playwright, lint và build. Đã mô phỏng API phản hồi sau hơn một phút, quá hạn 90 giây và lỗi 503 liên tục với hai lần tự thử lại.

Trang chủ và danh sách dùng chung khung chờ. Sau 5 giây hiển thị thông báo kết nối. Không lưu danh sách của lần truy cập trước. Giới hạn 90 giây bao gồm cả hai lần thử lại khi lỗi tạm thời. Không tự gửi lại lệnh giữ vé hay thanh toán. Xem [cơ chế tải](../ARCHITECTURE.md).

Khi triển khai, đo lần mở đầu sau khi Render ngủ và đối chiếu log khởi động với thời gian chờ trong trình duyệt. Kiểm tra cả trường hợp proxy trả lỗi sớm. Chưa đo trên cloud.

## Đồng bộ danh sách ngày 31/12/2026

Frontend local đạt 82 unit test và 61 ca Playwright, gồm 3 ca mới dùng API giả lập và đồng hồ trình duyệt để kiểm tra làm mới, đổi tab và phục hồi sau lỗi. Lint và build thành công.

Kiểm tra trên hai cửa sổ với một tài khoản giữ vé cuối và một cửa sổ mở danh sách. Sau lần làm mới tiếp theo, đối chiếu ngày, giá và trạng thái. Dùng Network để kiểm tra tab ẩn không phát thêm yêu cầu theo lịch. Khi một lượt tải bị lỗi, xác nhận kết quả cũ vẫn hiển thị cùng cảnh báo. Mỗi lượt tải lại toàn bộ các trang thẻ nên cần đo lưu lượng trên Render trước khi điều chỉnh chu kỳ. Chưa kiểm tra trên cloud.

## Lịch nhiều suất ngày 31/12/2026

Local đạt 73 kiểm thử backend liên quan, 30 ca Newman, 82 unit test frontend và 58 ca Playwright. Lint và build frontend thành công.

Triển khai backend trước để từng suất trên thẻ có id, status, availableQuantity và minPrice. Với API thẻ cũ, giao diện chỉ có thể ước tính theo lịch mở bán và tồn kho chung. Khi kiểm tra sau triển khai, chọn sự kiện có suất đầu đã qua hoặc đã hết vé và hai suất còn vé ở hai tháng khác nhau. Kiểm tra ngày trên trang chủ, thứ tự danh sách, giá trong tháng đã lọc và suất được chọn khi mở chi tiết. Chưa xác nhận trên cloud.

## Giá vé ngày 31/12/2026

Triển khai backend trước frontend để API thẻ trả giá thấp nhất còn mua được. Trang chi tiết tính lại theo suất sau cập nhật WebSocket. Khi kiểm tra trên web, thử giữ vé miễn phí cuối cùng trong khi còn vé trả phí, sau đó đợi hết hạn giữ. Giá trên trang chi tiết phải chuyển sang giá trả phí rồi trở về miễn phí. Danh sách tự cập nhật vào lần làm mới kế tiếp.

Frontend local đạt 81 unit test và 56 ca Playwright. Lint và build thành công. Windows chặn PostgreSQL nhúng nên đã chạy lại trong Docker Linux, đạt 72 kiểm thử backend liên quan. Lab Newman đạt 30 ca API. Chưa xác nhận trên Vercel và Render.

## Việc tiếp theo

### Trạng thái bán vé ngày 30/12/2026

Trang chủ và bộ lọc chỉ tính sự kiện còn vé có thể mua. Triển khai backend trước để thẻ sự kiện nhận được `heldQuantity` và `openTierCount`. Kiểm tra trên cloud khi giữ vé cuối, hết hạn giữ và thanh toán. Trang chi tiết và đặt vé cập nhật theo suất qua WebSocket. Thẻ danh sách phản ánh dữ liệu lần tải gần nhất.

Local đạt 88 kiểm thử backend liên quan và 30 ca Newman. Lint, build và 55 ca Playwright đạt trước khi tinh chỉnh nhãn khi mọi hạng vé đều đóng. Sau tinh chỉnh, 80 unit test frontend, lint hai file vừa sửa và TypeScript đạt.

### Kiểm tra triển khai

Lấy URL API từ [SCRUM-31](SCRUM-31.md). Xác nhận cấu hình trước khi build. Ghi URL frontend công khai để backend cấu hình CORS_ALLOWED_ORIGINS và FRONTEND_URL. Kiểm tra đăng nhập, refresh, WebSocket và giao diện trên điện thoại.
