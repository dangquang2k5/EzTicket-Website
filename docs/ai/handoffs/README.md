# Nhận việc và bàn giao theo Scrum

## Khi nhận code

1. Mở thư mục gốc, chạy `git status -sb` và ghi lại `git rev-parse --short HEAD` trước khi đồng bộ. Giữ nguyên công việc chưa commit. Nếu đang ở nhánh tính năng, đồng bộ theo quy trình của nhóm. Khi đang ở develop và cây làm việc sạch, dùng `git pull --ff-only origin develop`.
2. So sánh bằng `git diff --name-status <commit-cũ> HEAD`. Xem [nhật ký](../../../CHANGELOG.md), [trạng thái](../PROJECT_STATUS.md) và file của Scrum cần tiếp tục. Khi không biết mốc cũ, dùng `git log -5 --oneline -- CHANGELOG.md docs/ai`.
3. Mở phiên AI mới hoặc yêu cầu AI đọc lại [AGENTS.md](../../../AGENTS.md). Nếu tài liệu nói đã có thay đổi nhưng nhánh hiện tại thiếu mã, kiểm tra nhánh và PR trước khi sửa. Thay đổi chưa được đưa vào nhánh vừa pull sẽ chưa xuất hiện trên máy bạn.

## Khi bàn giao

- Dùng file sẵn có hoặc sao chép [TEMPLATE.md](TEMPLATE.md) thành `SCRUM-<số>.md`. Ví dụ trên PowerShell từ gốc repo, khi chưa có file đích, chạy `Copy-Item docs/ai/handoffs/TEMPLATE.md docs/ai/handoffs/SCRUM-37.md`.
- Cập nhật file của việc mình phụ trách. Nếu phụ thuộc việc khác, liên kết sang file đó. Chỉ sửa mục liên quan trong tài liệu chung. Ghi mốc đã xác minh và phân biệt kết quả local với CI hoặc Cloud.
- Kiểm tra file mới bằng `git status -sb`. Đưa code, test và tài liệu liên quan vào cùng PR. Khi có xung đột nhật ký, giữ các mục còn đúng của cả hai nhánh.
- Sau khi merge, đối chiếu commit thực tế trước khi ghi trạng thái đã gộp. Không ghi mật khẩu, cookie, token, chuỗi kết nối hay dữ liệu khách. Chỉ ghi tên biến cấu hình và URL công khai đã xác nhận.

## Công việc liên quan

[SCRUM-31](SCRUM-31.md) · [SCRUM-32](SCRUM-32.md) · [SCRUM-33](SCRUM-33.md) · [SCRUM-34](SCRUM-34.md) · [SCRUM-36](SCRUM-36.md)
