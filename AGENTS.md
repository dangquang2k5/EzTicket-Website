# EzTicket · Hướng dẫn làm việc chung

Trả lời bằng tiếng Việt trừ khi người dùng yêu cầu khác. Mở repository từ thư mục gốc. Đây là điểm vào chung cho cả nhóm.

## Bắt đầu một nhiệm vụ

1. Xem `git status -sb` và `git log -1 --oneline`. Giữ phần đang sửa của người khác. Nếu cần biết thay đổi từ lần trước, dùng `git diff --name-status <mốc-đã-biết>...HEAD` và xem riêng diff chưa commit liên quan.
2. Đọc [tổng quan](docs/ai/PROJECT_CONTEXT.md) và [trạng thái](docs/ai/PROJECT_STATUS.md). Dùng bảng dưới để chọn thêm tài liệu. Không nạp toàn bộ docs, lịch sử Git hoặc dữ liệu import mỗi phiên.
3. Đọc hướng dẫn trong module đang sửa, sau đó tìm đúng lớp, route, nơi gọi và kiểm thử liên quan bằng `rg`. Nếu tài liệu lệch phiên bản, ưu tiên mã, migration và cấu hình trên nhánh đang làm. Báo rõ điểm lệch.

| Công việc | Đọc tiếp |
|---|---|
| Tìm module, luồng liên dịch vụ, WebSocket | [Kiến trúc](docs/ai/ARCHITECTURE.md) |
| Đặt vé, tồn kho, thanh toán, QR | [Nghiệp vụ](docs/ai/BUSINESS_RULES.md) |
| Schema, entity, vai trò và quyền | [CSDL](docs/ai/DATABASE.md) |
| Đổi endpoint, DTO, kết nối giao diện | [API](docs/ai/API_CONTRACT.md) |
| Quy ước, CI và cách kiểm tra | [Phát triển](docs/ai/CODING_STANDARDS.md) |
| Thay đổi một quyết định cũ | [Quyết định](docs/ai/DECISIONS.md) |

## Khi chỉnh sửa

- Xem [backend](ezticket-backend/AGENTS.md) hoặc [frontend](ezticket-frontend/AGENTS.md) theo phạm vi. Với luồng xuyên hai module, kiểm tra cả hai đầu.
- Giữ migration đã áp dụng. Không đưa khóa, token, dữ liệu khách hoặc nội dung .env vào Git hay tài liệu. Không thao tác trên Neon thật hoặc sửa thư mục importDataEzticket, importDataTicketBox nếu nhiệm vụ không yêu cầu rõ.
- Không tự commit, push, merge hay triển khai khi người dùng chưa yêu cầu.
- Khi hành vi thay đổi, cập nhật đúng mục liên quan trong docs/ai cùng thay đổi mã. Chỉ cập nhật trạng thái chung khi có thay đổi cần bàn giao. Nêu phạm vi, kết quả đã kiểm tra và phần chưa xác nhận. Không ghi kết quả dự kiến thành kết quả đã chạy.
