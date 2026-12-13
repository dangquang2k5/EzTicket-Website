# EzTicket frontend

Frontend dùng Next.js 16, React và TypeScript. Backend Spring Boot mặc định chạy tại `http://localhost:8080`.

Trang chi tiết và đặt vé đã hỗ trợ ban tổ chức, nhiều suất diễn và tồn vé độc lập theo suất. Xem [tài liệu organizers/showings và dữ liệu Ticketbox](../docs/ORGANIZERS-SHOWINGS.md).

## Chạy bằng Docker, backend bằng IntelliJ

Xem [hướng dẫn chạy local bằng Docker](../docs/CHAY-LOCAL-DOCKER.md) để thiết lập một lần, sau đó bật Docker Desktop và chạy backend trong IntelliJ là có thể mở http://localhost:3000.

Từ thư mục `ezticket-backend`:

```powershell
docker compose up -d --build
```

Docker build frontend theo `Dockerfile`, chạy Next.js standalone và phục vụ cổng 3000. Sau khi sửa frontend, dùng `docker compose up -d --build frontend` để cập nhật image.

## Chạy chế độ dev trên Windows

Dừng container frontend nếu nó đang dùng cổng 3000. Từ thư mục `ezticket-frontend`:

```powershell
npm.cmd ci
if (-not (Test-Path .env.local)) { Copy-Item .env.example .env.local }
npm.cmd run dev
```

`NEXT_PUBLIC_API_URL` trong `.env.local` mặc định là `http://localhost:8080`.

Mở http://localhost:3000. Backend cần đang chạy để đăng ký, đăng nhập và sử dụng API vé.

## Kiểm tra trước khi bàn giao

```powershell
npm.cmd run lint
npm.cmd run build
```

## Tồn vé realtime — SCRUM-23

Danh sách sự kiện, trang chi tiết và đặt vé lấy dữ liệu thật từ backend. Các trang chi tiết/đặt vé nhận cập nhật tồn qua STOMP/SockJS, tự đồng bộ lại khi kết nối lại. Giữ vé và checkout VNPay gọi API thật; giao diện quản trị hiện có vẫn sử dụng dữ liệu mẫu.

Xem [hướng dẫn SCRUM-23](../docs/SCRUM-23.md) để thử với hai cửa sổ và đọc hợp đồng payload.

Khi frontend đang chạy ở localhost:3000, có thể kiểm tra bằng trình duyệt headless:

```powershell
npm.cmd run test:e2e
```

Windows mặc định dùng Edge có sẵn. Với hệ điều hành khác, cài Chromium bằng `npx playwright install chromium`; xem hướng dẫn SCRUM-23 để đổi trình duyệt hoặc URL chạy test.
