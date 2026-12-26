# Chạy EzTicket: Docker cho frontend, IntelliJ cho backend

Sau khi thiết lập lần đầu, mỗi lần dùng bạn chỉ cần bật Docker Desktop, chạy `EzticketBackendApplication` trong IntelliJ rồi mở [http://localhost:3000](http://localhost:3000).

## Các thành phần

| Thành phần | Chạy ở đâu | Địa chỉ |
| --- | --- | --- |
| Frontend Next.js | Container `ezticket-frontend` | http://localhost:3000 |
| PostgreSQL | Container `ezticket-postgres` | localhost:5432 |
| Redis | Container `ezticket-redis` | localhost:6379 |
| Mailpit | Container `ezticket-mailpit` | http://localhost:8025 |
| Backend Spring Boot | IntelliJ trên Windows | http://localhost:8080 |

Frontend được build sẵn trong image nên lúc mở Docker không cần chạy `npm run dev` hoặc giữ một Terminal Node.js trên Windows.

## Thiết lập lần đầu

1. Bật Docker Desktop và chờ Docker Engine sẵn sàng.
2. Nếu trước đó đã chạy frontend bằng `npm run dev`, bấm Ctrl+C trong Terminal đó để nhả cổng 3000.
3. Từ PowerShell, chạy:

   ```powershell
   cd C:\Users\Quang\Desktop\EzTicket_Website\ezticket-backend
   docker compose up -d --build
   docker compose ps
   ```

   Lần đầu cần Internet để tải image Node.js, các npm dependency và font dùng khi build Next.js. Những lần khởi động container sau dùng lại image đã build.

4. Kiểm tra bốn container đang chạy. Frontend chuyển sang `healthy` khi trang đăng nhập phản hồi.
5. Chuẩn bị `ezticket-backend/.env` theo `.env.example`. Khi dùng compose local, các biến kết nối là:

   ```dotenv
   DB_URL=jdbc:postgresql://localhost:5432/ezticket_db
   DB_USERNAME=postgres
   DB_PASSWORD=password
   REDIS_HOST=localhost
   REDIS_PORT=6379
   REDIS_SSL=false
   MAIL_PROVIDER=smtp
   MAIL_HOST=localhost
   MAIL_PORT=1025
   MAIL_SMTP_AUTH=false
   DEMO_PAYMENT_ENABLED=false
   ```

   `JWT_SECRET` phải có giá trị Base64 phù hợp với mã JWT của dự án. Trên máy Quang, `.env` local đã được tạo; giữ lại khóa hiện có. Các file `.env` không được đưa vào image frontend và không được commit.

6. Trong IntelliJ, chọn cấu hình chạy `EzticketBackendApplication`, JDK 21 và **Working directory** là thư mục `ezticket-backend`. Bấm Run, chờ dòng `Started EzticketBackendApplication`.
7. Mở [http://localhost:3000](http://localhost:3000). Có thể đăng ký rồi đăng nhập để kiểm tra kết nối frontend/backend.

Nếu bạn mới mở dự án trong IntelliJ nhưng chưa bấm Run thì backend chưa hoạt động. Trang web có thể vẫn mở, còn đăng nhập và các thao tác gọi API cần backend chạy.

## Kiểm tra đăng nhập, thanh toán và email

Frontend gửi đăng nhập, gia hạn và đăng xuất qua đường dẫn `/api/auth/...` cùng tên miền web. Next.js chuyển yêu cầu tới backend. Cookie gia hạn vẫn dùng `HttpOnly` và `SameSite=Strict`. WebSocket và các API nghiệp vụ tiếp tục dùng `NEXT_PUBLIC_API_URL`.

- Khi chạy Next.js trên máy, đích chuyển tiếp mặc định là `NEXT_PUBLIC_API_URL` hoặc `http://localhost:8080`.
- Docker Compose dùng `http://host.docker.internal:8080` để frontend gọi backend IntelliJ trên máy. Khi chạy cả hai container trên cùng mạng, có thể đặt `API_PROXY_TARGET=http://backend:8080` trong `ezticket-backend/.env`. Bỏ dòng này khi quay lại IntelliJ. Sau khi đổi đích, build lại frontend.
- Trong DevTools → Network, kiểm tra đăng nhập và gia hạn trả `200`, đăng xuất trả `204`. Sau khi đăng xuất, gia hạn phải trả `401`.

Thanh toán giả lập mặc định tắt. Vé miễn phí vẫn có thể được phát hành. Nếu chưa bật VNPay hoặc PayOS thì vé có giá chưa thể thanh toán. Khi cần demo riêng trên máy, đặt `DEMO_PAYMENT_ENABLED=true` trong `ezticket-backend/.env` và khởi động lại backend. Các lựa chọn ví và thẻ sẽ có nhãn **Demo**. Đặt lại `false` sau khi thử. Profile `prod` và `production` luôn chặn thanh toán giả lập.

Sau khi tạo liên kết VNPay hoặc mã PayOS, mỗi đơn chỉ dùng một cổng. Nếu chưa trả tiền, chọn **Hủy giữ chỗ & chọn lại**, sau đó tạo đơn mới để đổi cổng. Nếu đã chuyển tiền, giữ mã đơn và kiểm tra lịch sử thanh toán trước khi thao tác tiếp.

Với Mailpit, mở [hộp thư cục bộ](http://localhost:8025) để kiểm tra thư xác nhận cùng PDF hoặc thư đặt lại mật khẩu. Compose local của backend cố định SMTP qua Mailpit. Khi chạy IntelliJ, `MAIL_PROVIDER=brevo` trong `.env` sẽ gửi thư thật nếu bật email và cấu hình hợp lệ. Để thử với Mailpit, đặt `MAIL_PROVIDER=smtp` trong biến môi trường của cấu hình chạy rồi khởi động lại. Xem [cấu hình gửi thư](../README.md).

## Những lần sử dụng tiếp theo

1. Bật Docker Desktop, chờ Engine và các container khởi động.
2. Chạy backend trong IntelliJ.
3. Mở http://localhost:3000.

Cả ba service có `restart: always`: các container đã tạo sẽ khởi động lại khi Docker daemon khởi động. Nếu trước đó bạn bấm Stop container, chính sách này vẫn cho container chạy lại vào lần Docker daemon khởi động sau. Nếu Docker Engine vẫn đang chạy, bấm Start trong Docker Desktop hoặc dùng `docker compose up -d` để mở lại ngay. Hành vi này theo [restart policy của Docker](https://docs.docker.com/engine/containers/start-containers-automatically/).

Nếu bạn dùng `docker compose down` hoặc xóa container thì Docker không còn container để tự bật lại. Chạy `docker compose up -d` trong thư mục backend để tạo lại. Dữ liệu PostgreSQL/Redis nằm trong named volume; không dùng tùy chọn xóa volume khi chỉ muốn dừng ứng dụng.

## Sau khi sửa code frontend

Image chạy bản build tại thời điểm bạn tạo image. Để đưa code mới vào container:

```powershell
cd C:\Users\Quang\Desktop\EzTicket_Website\ezticket-backend
docker compose up -d --build frontend
```

Nếu cần xem thay đổi ngay trong lúc lập trình, có thể dừng riêng container frontend rồi dùng chế độ dev trên Windows:

```powershell
# Trong thư mục backend:
docker compose stop frontend

# Sang frontend:
cd ..\ezticket-frontend
npm.cmd run dev
```

Khi quay lại chạy Docker, dừng dev server bằng Ctrl+C rồi chạy `docker compose up -d frontend` từ thư mục backend. Hai cách chạy đều dùng cổng 3000 nên chỉ bật một cách tại một thời điểm.

## Vì sao API URL vẫn là localhost:8080?

API client hiện tại được gọi trong trình duyệt của bạn. Do đó `http://localhost:8080` trỏ tới Spring Boot trên Windows, dù HTML/JavaScript do Docker phục vụ. Không đổi địa chỉ này thành tên container PostgreSQL/Redis.

`NEXT_PUBLIC_API_URL` được truyền bằng build argument trong compose và nhúng vào JavaScript lúc `next build`. Nếu đổi địa chỉ backend, sửa build argument rồi build lại frontend. File `.env.local` trên Windows không được copy vào image; không cần thêm secret backend vào cấu hình frontend. Cách đóng gói standalone dựa trên [Next.js output tracing](https://nextjs.org/docs/app/api-reference/config/next-config-js/output).

## Kiểm tra và xử lý lỗi

Từ thư mục backend:

```powershell
docker compose ps
docker compose logs --tail 80 frontend
docker compose restart frontend
```

| Hiện tượng | Kiểm tra |
| --- | --- |
| Cổng 3000 đã được sử dụng | Dừng dev server đang chạy trên Windows trước khi bật container frontend |
| Mở trang được nhưng đăng nhập không kết nối | Backend trong IntelliJ đã Run thành công ở cổng 8080 chưa |
| Đăng nhập gặp lỗi CORS | Mở đúng http://localhost:3000 và giữ origin đó trong cấu hình CORS backend |
| Sửa giao diện nhưng web vẫn là bản cũ | Build lại service frontend bằng lệnh ở trên |
| Docker mở nhưng container chưa có | Chạy lại `docker compose up -d` trong thư mục backend |
| Build lỗi tải package/font | Kiểm tra kết nối Internet của Docker rồi build lại |

Từ SCRUM-23, trang sự kiện và đặt vé lấy dữ liệu thật, có cập nhật tồn trực tiếp. Xem [hướng dẫn SCRUM-23](SCRUM-23.md) để thử hai cửa sổ. Sau khi cập nhật backend, cần Stop/Run lại IntelliJ để nạp các class mới. VNPay vẫn cần cấu hình merchant/public IPN để thực hiện thanh toán Sandbox thật.
