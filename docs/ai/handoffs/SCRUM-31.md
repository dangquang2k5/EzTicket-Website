# SCRUM-31 · Triển khai backend và tối ưu JVM

**26/12/2026** · Chưa xác nhận phiên bản trên Cloud.

## Căn cứ hiện có

[Workflow](../../../.github/workflows/ci.yml) có bước triển khai Render và kiểm tra API danh mục. Đối chiếu [Dockerfile](../../../ezticket-backend/Dockerfile) và [cấu hình Spring](../../../ezticket-backend/src/main/resources/application.yaml). Các kết quả Docker local nằm trong [trạng thái chung](../PROJECT_STATUS.md).

## Đo JVM ngày 31/12/2026

Docker Linux, Java 21, profile prod, 1 CPU, 512 MiB, không thêm swap. Lab Postman riêng, PostgreSQL và Redis cục bộ. Tạo 76 sự kiện giả, mỗi sự kiện có 3 suất và mỗi suất có 6 hạng vé. Mỗi lượt khởi động lại API, chờ phản hồi thành công, đọc thêm 5 lần rồi đo 8 luồng, mỗi luồng 20 lần GET `/api/events/cards?page=0&size=100`. Mọi phản hồi đo đều thành công và đủ 76 sự kiện, 1.368 hạng vé. Đo đỉnh bộ nhớ bằng memory.peak trước khi dừng API.

| Serial GC, giới hạn heap và CodeCache (MiB) | Spring khởi động (s) | Bộ nhớ đỉnh (MiB) | p50 (ms) | p95 (ms) |
|---|---:|---:|---:|---:|
| C1, 128 và 48 (cũ) | 12,50 / 13,30 | 342,3 / 339,8 | 101 / 115 | 233 / 279 |
| C1, 128 và 96 | 12,72 / 13,87 | 343,9 / 343,1 | 141 / 151 | 284 / 269 |
| C1, 160 và 96 | 14,26 / 13,16 | 350,4 / 349,9 | 105 / 118 | 173 / 210 |
| Biên dịch phân tầng mặc định, 128 và 96 | 20,81 | 412,3 | 205 | 497 |
| Image cuối, C1, 31,25% và 96 | 13,21 | 350,4 | 109 | 221 |

Đo lại ba cấu hình C1 theo thứ tự ngược. Mỗi cặp số là hai lần đo riêng. Không lượt nào báo đầy CodeCache. Mục tiêu tăng giới hạn là dự phòng cho nhiều luồng nghiệp vụ hơn do từng có cảnh báo khi chạy kiểm thử. Phương án 160 và 96 giảm p95 trong hai lần đo nhưng tăng khoảng 8–10 MiB bộ nhớ đỉnh và không cải thiện nhất quán thời gian khởi động. Tải nền của máy có thể khác giữa các lượt. Chưa đo thanh toán đồng thời, tải kéo dài hay mức tiêu thụ trên Render.

Dockerfile đặt `JAVA_TOOL_OPTIONS=-XX:TieredStopAtLevel=1 -XX:+UseSerialGC -XX:ReservedCodeCacheSize=96m -XX:MaxRAMPercentage=31.25`. Kiểm tra biến cùng tên có ghi đè trên Render trước khi triển khai. Nếu cần quay lại cấu hình cũ, đặt `JAVA_TOOL_OPTIONS=-XX:TieredStopAtLevel=1 -XX:+UseSerialGC` rồi triển khai lại. Theo dõi bộ nhớ, cảnh báo CodeCache, GC và p95. IntelliJ không tự nhận cờ từ Dockerfile.

Lượt xác nhận image cuối dùng cùng bốn cờ với Dockerfile và thêm cờ ghi số đo. Java báo MaxHeapSize 167772160 byte và ReservedCodeCacheSize 100663296 byte. CodeCache dùng tối đa 21.138 KiB với tải đọc này. Tổng cộng 1.280 yêu cầu đo ở tám lượt, không tính làm nóng.

Maven clean verify trong container riêng với Java 21, Serial GC, C1 và CodeCache 96 MiB đạt 827/827, không bỏ qua ca nào. Không thấy cảnh báo đầy CodeCache hoặc dừng biên dịch trong log. Lượt kiểm thử này dùng heap tự động, không giới hạn container Maven ở 512 MiB. Chỉ các lượt đo API dùng giới hạn đó.

## Đo bản đang chạy ngày 27/12/2026

Trên [Render](https://ezticket-backend.onrender.com), lần gọi trực tiếp /api/categories và /api/events?page=0&size=100 đầu tiên đều hết hạn 55 giây dù TLS hoàn tất dưới 0,21 giây. Lần tiếp theo danh sách trả 200 sau 13,72 giây và danh mục sau 0,58 giây. Khi mở lại [trang chủ](https://ez-ticket-website.vercel.app/), trình duyệt đo riêng yêu cầu danh sách khoảng 4,65 giây. Đây là API cũ. Cần đối chiếu thời điểm khởi động, log truy vấn và kết nối CSDL trước khi kết luận nguyên nhân.

## Thử nghiệm giới hạn tài nguyên ngày 27/12/2026

Nhánh perf/optimize-event-loading. Trong Docker dùng 1 CPU, 512 MiB và profile prod, chạy 10 yêu cầu tuần tự đến /api/events/cards với 76 sự kiện, 1.352 hạng vé. Đo mỗi cấu hình một lượt, bỏ ba yêu cầu đầu khi tính trung vị. Lượt đầu nạp dữ liệu mô phỏng sau khi khởi động, lượt sau dùng lại database. Đây là so sánh tham khảo trong lab, tải máy và cache PostgreSQL có thể khác nhau.

| Chỉ số | Trước chỉnh tài nguyên | Sau |
|---|---:|---:|
| Thời gian Spring Boot báo khởi động | 22,331 giây | 14,685 giây |
| Bộ nhớ container sau 10 lần đọc | 389,6 MiB | 333,6 MiB |
| Trung vị API thẻ | 89 ms | 28 ms |

Tám luồng đọc thêm 80 lần trên cấu hình mới đều nhận HTTP 200 với đủ sự kiện và số hạng vé. P50 là 271 ms, P95 là 617 ms. Chưa đo tải thanh toán thực trên Render.

- Dockerfile đặt JAVA_TOOL_OPTIONS dùng Serial GC và TieredStopAtLevel=1, ưu tiên thời gian khởi động. Nếu tải dài hạn tăng hoặc máy có nhiều CPU, đo lại thông lượng và thời gian dừng GC. Có thể ghi đè JAVA_TOOL_OPTIONS bằng biến môi trường. Khi chạy trực tiếp bằng IntelliJ, Dockerfile không áp dụng.
- Kiểm tra SPRING_PROFILES_ACTIVE=prod. HikariCP giữ tối thiểu 1 kết nối chờ, tối đa 6 kết nối, thu hồi kết nối dư sau khoảng 120 giây. Redisson có tối thiểu 1 kết nối lệnh chờ, tối đa 8. Pub/sub giữ nguyên. Có thể đặt SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE, SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE, APP_REDISSON_MINIMUMIDLE và APP_REDISSON_POOLSIZE nếu cần điều chỉnh.
- Khi triển khai theo dõi thời gian chờ pool, Redis timeout, bộ nhớ và log tác vụ hết hạn. Tiến trình đang chạy vẫn truy vấn mỗi 30 giây, có thể giữ Neon hoạt động. Không cài ping định kỳ để giữ Render thức.

Maven clean verify trong Docker đạt 825/825, Newman đạt 30 ca với 61 request. Trong lab prod, sau khi lùi lịch một sự kiện giả, tác vụ định kỳ đã đóng đủ 6 suất và chuyển sự kiện sang ENDED. Pool PostgreSQL từ 6 kết nối sau đợt đọc song song về 1 khi nghỉ.

## Việc tiếp theo

Xác nhận commit, giới hạn RAM, JVM flags, phiên bản Flyway và kết nối PostgreSQL, Redis trên môi trường đích. Ghi URL API công khai sau khi xác nhận. Phối hợp [SCRUM-34](SCRUM-34.md) kiểm tra origin và WebSocket.
