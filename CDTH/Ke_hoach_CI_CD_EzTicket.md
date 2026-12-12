# Kế hoạch CI/CD cho EzTicket

**Mục tiêu nghiệm thu.** Mỗi pull request vào `develop` hoặc `main` hiển thị kết quả kiểm tra backend và frontend. Khi một bản được hợp nhất vào `main` và vượt qua CI, GitHub Actions phát hành đúng phiên bản đó. Nhóm mở được website qua HTTPS, xem được danh mục lấy từ API và xác định được commit đang chạy.

## Hiện trạng và lựa chọn triển khai

| Thành phần | Căn cứ trong dự án | Lựa chọn cho kế hoạch |
|---|---|---|
| CI | `.github/workflows/ci.yml` chạy trên push vào `main`, `develop` và PR có đích là hai nhánh này. | Giữ hai job `build` và `frontend`. Nếu nhóm cần đúng bài thực hành “mọi push” ở trang 17, mở rộng bộ lọc push sang nhánh tính năng và cân nhắc lượt chạy trùng khi đã mở PR. |
| Backend | Spring Boot, Java 21, Maven, Flyway. Lần kiểm tra gần nhất của profile unit có 537 lượt đạt. Một lần chạy toàn bộ trước đó ghi nhận 9 ca lỗi, cũng xuất hiện trên bản trước RBAC. | Chạy lại full suite trên Linux để xác định trạng thái commit hiện tại. Đóng gói Spring Boot thành Docker image và triển khai lên Render, một phương án trong proposal cùng với Koyeb và Azure. |
| Frontend | Next.js đã có Dockerfile cho local. CI dùng Node 22, chạy lint, unit test, build và Playwright. | Triển khai thư mục `ezticket-frontend` lên Vercel theo proposal. Truyền `NEXT_PUBLIC_API_URL` là địa chỉ gốc HTTPS của backend tại thời điểm build. |
| Dữ liệu | Proposal chọn Neon cho PostgreSQL. Luồng giữ vé còn dùng Redis. Compose hiện tại phục vụ local, backend chạy từ IntelliJ. | Dùng database Neon riêng cho demo và một Redis mà backend cloud kết nối được. Dành dữ liệu độc lập cho CI. |
| Phát hành | Trong repo hiện có một workflow CI. | Đề xuất GHCR làm nơi lưu image backend, gắn tag theo commit SHA. Vercel phát hành frontend từ cùng commit. Render và GHCR là lựa chọn lập kế hoạch, nhóm có thể xác nhận trước khi tạo dịch vụ. |

## Thứ tự làm và tiêu chí hoàn thành

| Bước | Công việc cụ thể | Khi nào đánh dấu xong |
|---|---|---|
| 1. Ghi nhận kết quả CI hiện tại | Mở hoặc cập nhật PR từ `feature/rbac-unit-tests` vào `develop`. Mở tab **Checks**, ghi SHA và link lần chạy. Trong job `build`, xem riêng bước unit và bước full Maven. Trong job `frontend`, xem lint, build, Playwright. | Có kết quả hai job cho cùng commit và danh sách lỗi thực tế nếu có. Chỉ push lên nhánh tính năng hiện tại sẽ chưa kích hoạt workflow nếu chưa có PR phù hợp. |
| 2. Làm CI chạy đạt | Đối chiếu Surefire với 9 ca cũ thuộc giữ vé đồng thời, rollback thanh toán/Redis và múi giờ. Tái hiện từng nhóm lỗi trên Linux với dữ liệu test riêng, sửa nguyên nhân rồi chạy lại full suite. Nếu frontend lỗi, xem bước thất bại và tải trace Playwright khi có. | Cả hai job đạt trong cùng lần chạy. Lưu link và báo cáo JaCoCo, Surefire. Giữ các ca đã phát hiện lỗi trong bộ kiểm thử. |
| 3. Bảo vệ nhánh | Sau khi GitHub đã ghi nhận tên các check, yêu cầu PR và hai check backend/frontend thành công trước khi merge vào `main`. Áp dụng cho `develop` nếu đây là nhánh tích hợp của nhóm. Thêm badge CI trỏ đúng nhánh vào README gốc. | Có ảnh quy tắc và một PR minh họa check đang chờ hoặc thất bại sẽ chặn merge. Badge mở đúng workflow. |
| 4. Đóng gói backend | Thêm `ezticket-backend/Dockerfile` để build JAR bằng Java 21 và chạy ứng dụng từ image. Kiểm tra cấu hình cổng của nền tảng, kết nối PostgreSQL/Redis và khởi động Flyway trên DB thử. Rà soát nơi lưu PDF vé khi container được thay mới. | Chạy được backend bằng image độc lập với IntelliJ. API danh mục trả 200 sau khi khởi động. Ghi được phiên bản image đã thử. |
| 5. Chuẩn bị môi trường demo | Tạo hoặc dùng lại dự án Vercel, dịch vụ backend, Neon và Redis dành cho demo. Cấu hình `DB_URL`, thông tin DB, `REDIS_*`, `JWT_SECRET`, `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS`. Dùng profile `prod`, kiểm tra cookie HTTPS và URL callback cho các cổng thanh toán dùng trong demo. Lưu secret của ứng dụng trên nền tảng chạy ứng dụng. GitHub chỉ giữ thông tin workflow cần để phát hành. | Có URL web và API, frontend được build với đúng URL API. Đăng nhập từ trình duyệt và tải lại trang thành công. Dịch vụ gửi mail, thanh toán dùng cấu hình demo phù hợp nếu nhóm trình diễn các luồng này. |
| 6. Nối CD sau CI | Trong cùng workflow, thêm job phát hành với `needs: [build, frontend]` và điều kiện sự kiện là push vào `main`. Có thể tách logic triển khai vào reusable workflow. Build và push image backend theo SHA, triển khai đúng image lên Render, chờ API sẵn sàng rồi phát hành frontend của cùng SHA lên Vercel. Cấu hình để push Git không tự kích hoạt một lượt production deploy riêng vượt qua điều kiện CI. | PR chỉ chạy kiểm tra. Push vào `main` bị lỗi CI thì job phát hành được bỏ qua. Khi thành công, đối chiếu được SHA của workflow, image backend và bản frontend. |
| 7. Kiểm tra và lưu minh chứng | Sau deploy, gọi API `GET /api/categories`, kiểm tra HTTP 200 và mảng `data`. Mở web, kiểm tra trình duyệt gọi API demo và hiển thị được danh mục. Lưu link Actions, image, hai deployment, web demo và ảnh kết quả. Ghi cách trở về bản frontend và image backend trước đó, kiểm tra tương thích schema Flyway trước khi quay lại. | Có một lần phát hành thật với đầy đủ minh chứng, người khác mở được URL demo. Ghi rõ phiên bản đã chạy và kết quả từng kiểm tra. |
| 8. Quay lại Postman | Khi tiếp tục phần kiểm thử API, hoàn thiện collection theo bảng 30 ca. Chọn các ca quan trọng ổn định và chạy bằng Newman với tài khoản, dữ liệu test riêng. Nối vào CI trước bước phát hành sau khi collection chạy lặp lại được. | Có báo cáo Newman và kết quả từng ca đã thực hiện. Trước thời điểm đó, các ca Postman giữ trạng thái chờ kiểm thử. |

## Liên hệ với tài liệu khung

- Trang 8–12 hướng dẫn workflow CI, biến môi trường, secrets và ví dụ Java/Node. Áp dụng ở bước 1, 2 và 5.
- Trang 13–15 hướng dẫn đóng gói, đẩy image và triển khai sau CI. Áp dụng ở bước 4 và 6, dùng cloud theo proposal của nhóm.
- Trang 16–17 hướng dẫn bảo vệ nhánh, badge và bài thực hành pipeline hoàn chỉnh. Áp dụng ở bước 3 và 7.

Tài liệu đối chiếu trong repo gồm `tailieukhung/huong_dan_cicd_github.pdf`, `CDTH/thông lần 1/PROJECT PROPOSAL - Nhóm 5-fomat.docx`, `.github/workflows/ci.yml` và `docs/CHAY-LOCAL-DOCKER.md`.
