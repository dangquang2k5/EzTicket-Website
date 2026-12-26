# Kiểm thử tải API EzTicket bằng k6

k6 chạy nhiều người dùng ảo (VU) cùng lúc để đo tốc độ phản hồi, số yêu cầu mỗi giây và tỷ lệ lỗi. Ở bài này, mỗi VU gửi một yêu cầu GET, chờ phản hồi, nghỉ 1 giây rồi lặp lại. Vì thế 50 VU không đồng nghĩa với 50 yêu cầu mỗi giây.

## Chạy từ thư mục gốc dự án

Mở Docker Desktop ở chế độ Linux containers. Dùng Node.js 22 trở lên. Lần đầu Docker cần kết nối mạng để tải image [Grafana k6](https://grafana.com/docs/k6/latest/get-started/running-k6/) và dựng lab. Bộ chạy chỉ dùng thư viện có sẵn của Node.js nên có thể chạy ngay, không cần cài k6 trên Windows hay chạy `npm install`.

**Chạy thử** để kiểm tra cả ba API với 3 VU trong 5 giây.

```powershell
npm.cmd --prefix tests/k6 run smoke
```

**Đo đầy đủ** để lấy số liệu làm báo cáo. Dự kiến khoảng 3–5 phút tùy tốc độ khởi động Docker và backend.

```powershell
npm.cmd --prefix tests/k6 test
```

Trên Linux hoặc macOS dùng `npm` thay `npm.cmd`. Có thể gọi trực tiếp `node tests/k6/run.js --smoke` hoặc `node tests/k6/run.js` trên cả ba hệ điều hành.

Mỗi lần chạy sẽ tạo một dự án Compose có tên `ezticket-k6-<mã ngẫu nhiên>` dựa trên [cấu hình lab](../postman/compose.yaml). Backend, PostgreSQL, Redis, Mailpit và các volume thuộc riêng lượt đo. Sau khi backend nạp đủ dữ liệu mẫu, k6 gọi `http://api:8080` trên mạng nội bộ của lab. Website ở cổng 8080 và lab Postman ở cổng 18080 trên máy bạn có thể tiếp tục hoạt động.

## Tranh vé cuối và đặt vé trên trình duyệt

Chạy riêng từ gốc dự án với Docker Desktop, Node.js 22 trở lên và cổng 3217 trống. Cài dependencies frontend bằng `npm.cmd --prefix ezticket-frontend ci` nếu máy chưa có. Windows dùng Edge. Trên Linux, cài Chromium bằng Playwright của frontend.

```powershell
npm.cmd --prefix tests/k6 run live
```

- [live.mjs](live.mjs) dựng một lab riêng với Spring Boot, PostgreSQL, Redis và Mailpit. Next.js chạy từ bản sao tạm, dùng mã nguồn và CSS hiện tại, không chép file môi trường của ứng dụng.
- [last-ticket.js](last-ticket.js) đăng ký 20 tài khoản. Mỗi tài khoản gửi một yêu cầu giữ vé trong cùng lượt k6. Chỉ đạt khi một yêu cầu trả 201 và 19 yêu cầu trả 409 do tranh chấp hoặc hết vé. Kiểm tra tồn qua API và đơn trong PostgreSQL. Gửi xác nhận miễn phí hai lần phải chỉ cấp một vé.
- Trình duyệt dùng sự kiện khác. Kiểm tra đăng nhập, giữ vé, TTL Redis, WebSocket, xác nhận miễn phí, vé cá nhân, PDF, lọc danh sách khách và tải Excel. Dùng chuỗi QR nhận từ API chi tiết vé của chủ vé để thử soát vé và quét lặp. Không cần camera.
- Lệnh trả mã khác 0 nếu kiểm tra thất bại. Khi kết thúc bình thường hoặc gặp lỗi kiểm thử, chương trình dọn lab và thư mục tạm. Nếu máy bị tắt giữa chừng, tra tên dự án `ezticket-live-...` trong log trước khi dọn. Không dùng dữ liệu Neon hay cổng thanh toán bên ngoài.

## Thứ tự đo

| Lượt | API | Số VU | Thời gian |
| --- | --- | ---: | ---: |
| Làm nóng | Mỗi VU gọi một API bên dưới | 3 | 10 giây |
| 1 | `GET /api/events?page=0&size=12` | 5 | 30 giây |
| 2 | `GET /api/events?page=0&size=12` | 20 | 30 giây |
| 3 | `GET /api/events?page=0&size=12` | 50 | 30 giây |
| 4 | `GET /api/events/by-slug/{slug}` | 50 | 30 giây |
| 5 | `GET /api/events/{id}/inventory` | 50 | 30 giây |

Các lượt chạy lần lượt. Bước làm nóng giúp JVM và cơ sở dữ liệu thực hiện truy vấn trước khi đo. Dòng làm nóng được ghi riêng. Chỉ cộng 5 lượt chính khi lập bảng kết quả. Nếu một lượt không đạt, chương trình lưu số liệu đã có và dừng trước lượt tiếp theo.

Script lưu ID và slug sự kiện, ID suất và quan hệ giữa từng hạng vé với suất tương ứng khi khởi động lab. Mỗi VU lần lượt chọn các sự kiện khác nhau khi gọi chi tiết hoặc tồn vé.

- Cả ba API phải trả HTTP 200 và JSON hợp lệ. Mỗi sự kiện, suất và hạng vé phải khớp dữ liệu ban đầu theo ID. Thứ tự trong mảng có thể thay đổi.
- Mỗi hạng vé phải xuất hiện đúng một lần trong danh sách tổng và một lần ở đúng suất. Trạng thái và các số lượng phải khớp giữa hai nơi.
- Khi suất và hạng vé đang mở bán, số vé còn phải bằng tổng trừ số đã bán và số đang giữ. Hạng đã đóng hoặc hết vé phải trả số còn bằng 0. Các số lượng phải là số nguyên không âm và không được vượt sức chứa.

CI chạy các test logic này trong job **API tests (Newman)**. Chạy thủ công lệnh smoke hoặc bài đo đầy đủ để lấy số liệu hiệu năng thực tế.

## Tiêu chí đánh giá

| Chỉ số | Mục tiêu cho mỗi lượt đo | Ý nghĩa |
| --- | --- | --- |
| p95 | Dưới 500 ms | Khoảng 95% yêu cầu hoàn thành trong thời gian này hoặc nhanh hơn. |
| Lỗi HTTP | Dưới 1% | Phản hồi khác 200 và lỗi kết nối đều được tính. |
| Kiểm tra đạt | Trên 99% | Mỗi yêu cầu được kiểm tra mã HTTP và dữ liệu trả về. |
| HTTP 200 sai dữ liệu | 0 | Phản hồi thành công phải đúng dữ liệu dự kiến. |
| Đúng dưới 300 ms | Chỉ để theo dõi | Tỷ lệ yêu cầu có dữ liệu đúng và phản hồi dưới 300 ms theo ví dụ trong tài liệu khung. |

Đây là các ngưỡng thử nghiệm của EzTicket. Có thể xem cách k6 đánh giá [thresholds](https://grafana.com/docs/k6/latest/using-k6/thresholds/). Bước chạy thử và làm nóng yêu cầu mọi kiểm tra đều đạt, chưa dùng ngưỡng tốc độ. Thời gian nghỉ 1 giây ảnh hưởng số yêu cầu mỗi giây, được tách khỏi thời gian phản hồi HTTP.

## Đọc báo cáo

Mở đường dẫn `index.html` được in cuối màn hình. Mỗi lần chạy có một thư mục riêng trong `tests/k6/reports/`. Nếu muốn mở báo cáo mới nhất bằng PowerShell, chạy từ thư mục gốc.

```powershell
$report = Get-ChildItem -Path 'tests/k6/reports/*/index.html' -File | Sort-Object LastWriteTime -Descending | Select-Object -First 1
Invoke-Item -LiteralPath $report.FullName
```

| File | Dùng để làm gì |
| --- | --- |
| `index.html` | Xem biểu đồ p95, bảng kết quả, tài nguyên và điều kiện đo trong trình duyệt. |
| `results.csv` | Nhập bảng số liệu vào Excel. Các cột `failureRate`, `checkRate` và `under300` là tỷ lệ từ 0 đến 1. |
| `summary.json` | Tra cứu cấu hình, số liệu từng lượt và mẫu tài nguyên của từng container. |
| `warmup.json`, `list-5.json`, … | Xem [báo cáo gốc của k6](https://grafana.com/docs/k6/latest/results-output/end-of-test/custom-summary/) cho từng lượt, gồm chỉ số và kết quả từng ngưỡng. |

Đọc bảng từ 5 đến 20 rồi 50 VU để xem p95 và p99 thay đổi thế nào. So sánh ba API ở cùng mức 50 VU. Cột Req/s là số yêu cầu mỗi giây do k6 đo. RAM hiển thị theo MiB. CPU 100% tương ứng khoảng một lõi logic và có thể vượt 100%. Mẫu `docker stats` được lấy khoảng 4 giây một lần nên có thể bỏ lỡ đỉnh ngắn.

Bộ tạo tải và ứng dụng dùng chung máy. Ghi lại lượng dữ liệu, CPU, RAM và các ứng dụng chạy đồng thời khi so sánh các lần đo. Nên lặp lại cùng cấu hình để đánh giá độ ổn định. Kết quả chỉ áp dụng cho các API đọc trên dữ liệu mẫu của lab. Kiểm thử tranh mua vé, thanh toán và đo trên hạ tầng triển khai cần kịch bản riêng.

## Khi cần sửa kịch bản

- [scenarios.js](scenarios.js) khai báo các mức tải, đường dẫn và điều kiện kiểm tra dữ liệu.
- [load-public.js](load-public.js) là script chạy trong k6. Hàm `default` gửi yêu cầu và kiểm tra phản hồi. `options.thresholds` chứa các ngưỡng.
- [run.js](run.js) quản lý vòng đời lab, chạy từng lượt, thu mẫu tài nguyên và dọn dữ liệu tạm.
- [report.js](report.js) kiểm tra kết quả rồi xuất HTML, CSV và JSON.
- [runner.test.js](runner.test.js) kiểm tra logic trên bằng `npm.cmd --prefix tests/k6 run test:unit`. Các bài test này chạy được khi Docker đang tắt.

Nếu phải dừng giữa chừng, bấm `Ctrl+C` một lần và đợi chương trình dọn lab. Nếu Docker bị tắt đột ngột, đối chiếu đúng tên `ezticket-k6-...` đã in ở đầu lượt chạy với `docker compose ls -a` trước khi dọn riêng lab đó. Các báo cáo được giữ ở máy và được Git bỏ qua. Lưu cả thư mục của lượt đo nếu muốn giữ các liên kết từ HTML tới dữ liệu gốc.
