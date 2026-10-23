# Import Ticketbox vào EzTicket PostgreSQL

Script: `ezticket-backend/scripts/import-ticketbox.ps1`; dữ liệu đầu vào: `importDataTicketBox/ticketbox_merged.json` (69 sự kiện, 404 suất, 1.336 hạng vé). Thư mục dữ liệu nguồn được giữ nguyên.

Từ thư mục gốc EzTicket, bật Docker và chạy:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\ezticket-backend\scripts\import-ticketbox.ps1 -JavaHome 'C:\Users\Quang\.jdks\temurin-21.0.12.1'
```

Thay đường dẫn JDK 21 cho đúng máy. Script đọc `.env` từ backend, build JAR, chạy các migration Flyway còn thiếu đến V6 và import trong transaction. Nếu đã build JAR mới, có thể thêm `-SkipBuild`. Nếu Neon mới có V1, đọc [hướng dẫn nâng cấp V1 → V6](NANG-CAP-NEON-TU-V1.md) trước để cấu hình lịch sử Flyway đúng.

Chạy lại không nhân đôi dữ liệu hay đặt lại số vé đã bán. Không chạy `import.js` cũ cho PostgreSQL vì file đó dành cho Firebase/Cloudinary.

Để dùng file khác, truyền `-DataFile 'C:\duong-dan\du-lieu.json'`. Script chỉ đọc file đầu vào, không ghi vào thư mục chứa dữ liệu.

Chi tiết ánh xạ, dữ liệu thiếu ID, lịch quá hạn, kiểm thử và cách xem giao diện: [ORGANIZERS-SHOWINGS.md](ORGANIZERS-SHOWINGS.md).
