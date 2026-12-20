# Quy ước phát triển và kiểm tra

## Làm việc theo nhóm

- Tách nhánh từ develop đã đồng bộ. Xem trạng thái Git trước khi chuyển nhánh. Với việc độc lập đang sửa dở, ưu tiên worktree riêng hoặc tách thay đổi theo file và hunk.
- Mỗi PR mô tả hành vi thay đổi, ảnh hưởng tới API, CSDL, cấu hình và cách đã xác minh. Dùng commit có phạm vi rõ như `feat(SCRUM-42): thêm bộ lọc lịch diễn` khi nhóm yêu cầu commit.
- Cùng thay đổi API thì thống nhất request, response, phân quyền và cách xử lý lỗi giữa backend và frontend. Cập nhật [API](API_CONTRACT.md) và bộ Newman nếu bị ảnh hưởng. Khi thay schema cập nhật [CSDL](DATABASE.md). Khi đổi nguyên tắc hệ thống ghi lý do vào [quyết định](DECISIONS.md).
- Dùng tên, cấu trúc package, quy ước lỗi và định dạng của module đang sửa. Tránh sửa hàng loạt file khác chức năng. Chỉ lưu tên biến môi trường và giá trị mẫu vô hại trong tài liệu.

## Chọn lệnh theo phạm vi cần xác minh

| Thư mục | Lệnh | Mục đích |
|---|---|---|
| ezticket-backend | `.\mvnw.cmd -B -ntp -Punit-tests clean verify` | Unit và ngưỡng JaCoCo |
| ezticket-backend | `.\mvnw.cmd -B -ntp clean verify` | Toàn bộ backend và đóng gói |
| ezticket-frontend | `npm ci` | Cài từ lockfile khi cần |
| ezticket-frontend | `npm run lint`, `npm run test:unit`, `npm run build` | Kiểm tra tĩnh, unit, production build |
| ezticket-frontend | `npm run test:e2e` | Playwright, xem playwright.config.ts để chọn server |
| Gốc repo | `npm --prefix tests/postman test` | [Newman trên lab Docker](../../tests/postman/README.md) |
| Gốc repo | `npm --prefix tests/k6 run test:unit` | [Logic k6](../../tests/k6/README.md) |

Linux/macOS dùng `./mvnw`. Hai lệnh clean verify chạy lần lượt vì dùng chung target. Đối chiếu [workflow](../../.github/workflows/ci.yml) để biết điều kiện chạy từng job. Phân biệt kết quả local với GitHub Actions và kết quả triển khai.
