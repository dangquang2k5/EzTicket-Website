# EzTicket · Hướng dẫn làm việc chung

Trả lời bằng tiếng Việt trừ khi người dùng yêu cầu khác. Mở repository từ thư mục gốc. Đây là điểm vào chung cho cả nhóm.

## Bắt đầu một nhiệm vụ

1. Xem `git status -sb` và `git log -1 --oneline`. Giữ phần đang sửa của người khác. Nếu cần biết thay đổi từ lần trước, dùng `git diff --name-status <mốc-đã-biết>...HEAD` và xem riêng diff chưa commit liên quan.
2. Đọc [tổng quan](docs/ai/PROJECT_CONTEXT.md) và [trạng thái](docs/ai/PROJECT_STATUS.md). Dùng bảng dưới để chọn thêm tài liệu. Không nạp toàn bộ docs, lịch sử Git hoặc dữ liệu import mỗi phiên.
3. Đọc hướng dẫn trong module đang sửa, sau đó tìm đúng lớp, route, nơi gọi và kiểm thử liên quan bằng `rg`. Nếu tài liệu lệch phiên bản, ưu tiên mã, migration và cấu hình trên nhánh đang làm. Báo rõ điểm lệch.

Sau khi đồng bộ code, kể cả trong phiên chat cũ, đọc lại mục mới trong [nhật ký](CHANGELOG.md) và [bàn giao](docs/ai/handoffs/README.md) của Scrum đang làm cùng các việc phụ thuộc. Nếu biết commit trước khi pull, dùng `git diff --name-status <commit-cũ> HEAD` để so sánh hai phiên bản. Nếu chưa có mốc, dùng `git log -5 --oneline -- CHANGELOG.md docs/ai` để tìm thay đổi gần đây. Phân biệt việc đã có trong nhánh đang đọc, việc đã vào develop và việc đã triển khai.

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

## Trước khi báo hoàn thành

1. Tự cập nhật tài liệu theo bảng trên trong cùng thay đổi, không chờ người dùng nhắc. Nếu thay quyết định đã thống nhất, ghi lý do và ảnh hưởng vào `DECISIONS.md`. Khi chưa có căn cứ đổi quyết định, ghi câu hỏi mở vào bàn giao.
2. Khi có việc cần chuyển cho thành viên khác, cập nhật `docs/ai/handoffs/SCRUM-<số>.md` theo [mẫu](docs/ai/handoffs/TEMPLATE.md). Ghi rõ phần đã làm, kiểm tra đã chạy, phần chưa xác nhận và bước tiếp theo. Không ghi đè phần của Scrum khác.
3. Với thay đổi ảnh hưởng người dùng, API, dữ liệu hoặc cách chạy dự án, thêm một mục ngắn vào `CHANGELOG.md` dưới “Chưa phát hành”. Khi hoàn thành Scrum hoặc thay đổi ảnh hưởng nhiều thành viên, cập nhật `PROJECT_STATUS.md` và dẫn tới bàn giao. Không cần thêm nhật ký cho sửa chính tả hay thay đổi nội bộ nhỏ.
4. Kiểm tra `git status -sb`, `git diff --check`, file mới và liên kết vừa thêm. Báo tài liệu đã cập nhật, kiểm thử và giới hạn. Nếu người dùng chỉ yêu cầu giải thích hoặc đánh giá, không tự sửa file.
