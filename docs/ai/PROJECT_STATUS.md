# Trạng thái bàn giao

Mốc đối chiếu ban đầu ngày 20/12/2026 là `origin/develop` tại `fd209d8` (PR #43). Đây là hiện trạng mã trong Git. Trạng thái Jira, lần chạy CI gần nhất và phiên bản đang phục vụ trên cloud cần kiểm tra riêng.

| Phạm vi | Đã thấy trên nhánh chung |
|---|---|
| Sự kiện và đặt vé | Nhiều suất, kho theo hạng, giữ chỗ có hạn và cập nhật tồn qua STOMP |
| Giao dịch | VNPay, PayOS, xác nhận miễn phí, thanh toán mô phỏng có điều kiện, QR, PDF và email |
| Phân quyền | Flyway đến V12, USER/ADMIN, quyền chi tiết và nhật ký RBAC |
| Giao diện | Trang khách, hồ sơ, đơn, vé, trang quản trị và quét vé |
| Tự động hóa | Workflow backend, frontend, Newman, xuất bản image và triển khai backend. Có bộ k6 riêng. |

**Điểm cần đối chiếu khi tiếp tục SCRUM-33** — Trang admin ở mốc này gọi events, orders và users. Không tìm thấy mapping xuất Excel khách tham dự trong controller của mốc này. Có nhánh `feature/SCRUM-33-admin-dashboard-excel` riêng. Xem diff và hợp đồng API trước khi tích hợp. Không suy ra tính năng đã merge từ tên nhánh hay lịch sử trò chuyện.

## Bàn giao giữa ba thành viên

Mỗi người cập nhật phần mình phụ trách khi có thay đổi đáng kể. Ghi mã việc, nhánh hoặc PR, hành vi đã đổi, việc còn lại và kết quả đã xác nhận. Dùng mục riêng theo mã việc để tránh sửa cùng dòng. Khi merge, gộp kết quả vào bảng và bỏ ghi chú đã hết hiệu lực. Không ghi tên người phụ trách hoặc phần trăm nếu chưa xác nhận.

Để xem thay đổi kể từ mốc trên, chạy `git diff --name-status fd209d8...HEAD` tại gốc và `git status -sb` cho phần chưa commit. Khi cập nhật mốc, thay cả lệnh ví dụ.
