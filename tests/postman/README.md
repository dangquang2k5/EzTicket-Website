# Kiểm thử API EzTicket

Mở Docker Desktop với Linux containers. Các lệnh dưới đây chạy từ thư mục `tests/postman`. Trên PowerShell, dùng `npm.cmd` nếu Windows chặn `npm.ps1`.

## Chạy tự động bằng Newman

Cần Node.js 22 trở lên và Docker Compose v2 trở lên. Lần đầu trên máy mới hoặc khi `package-lock.json` thay đổi, chạy cả hai lệnh. Những lần sau chỉ cần `npm test`.

```sh
npm ci --ignore-scripts
npm test
```

Newman nằm trong `node_modules` của thư mục này. Có thể đóng Postman và để website hoặc lab thủ công tiếp tục chạy. Lần đầu Docker cần tải các image và biên dịch backend.

1. [run-newman.cjs](run-newman.cjs) tạo một dự án Docker riêng tên `ezticket-newman-<runId>`. Backend dùng cổng trống trên `127.0.0.1`. PostgreSQL, Redis, Mailpit, khóa và dữ liệu vé đều thuộc lượt chạy đó.
2. Khi API danh mục có dữ liệu, Newman chạy nhóm 01–09 theo thứ tự. 54 request này bao gồm các ca API-01 đến API-25, các bước chuẩn bị và kiểm tra sau thao tác.
3. Nhóm 10–14 chạy thêm 6 request cho API-26 đến API-30. Chương trình đổi quyền hoặc trạng thái trong lab, gửi lại token đã cấp và khôi phục sau từng nhóm. API-30a và API-30b dùng chung một lần thu hồi quyền.
4. Khi hoàn tất hoặc gặp lỗi kiểm thử, chương trình dọn các container, volume và image backend của lượt chạy. Các báo cáo trên máy được giữ lại.

### Đọc kết quả

Kết quả mong đợi là **30 ca API, 61 request, 61 assertion đạt**. API-02 kiểm tra cả hai dạng danh sách sự kiện. Các mã 400, 401, 403, 404 và 409 là kết quả đúng ở những ca kiểm tra từ chối yêu cầu. Một request bị bỏ qua, thiếu assertion hoặc trả sai kết quả sẽ làm lệnh thất bại.

Mở `reports/<runId>/` theo đường dẫn cuối màn hình. Có 6 báo cáo JUnit XML, gồm `API-01-25.xml` và một file cho mỗi ca từ `API-26.xml` đến `API-30.xml`. Nếu có lỗi, tìm tên request đầu tiên thất bại và thẻ `failure` hoặc `system-err`. Các nhóm sau có thể chưa chạy.

Trong [GitHub Actions](../../.github/workflows/ci.yml), job **API tests (Newman)** chạy cùng các job backend và frontend. Tải **newman-api-reports** trong **Artifacts** của lượt chạy. Job xuất image lên GHCR cần cả ba job đạt và chỉ xuất khi push lên `main`. Muốn yêu cầu kiểm thử API đạt trước khi merge, thêm check này vào ruleset của nhánh sau lần chạy đầu tiên trên GitHub.

## Chạy thủ công trong Postman

Lab thủ công có tên `ezticket-api-lab`, dùng cổng `18080` và giữ dữ liệu giữa các lượt. Nếu đã nhập hai file và thiết lập lab, có thể tiếp tục dùng các biến của bạn. Nhập lại Collection khi cần cập nhật script. Không ghi đè Environment đang có mật khẩu.

```sh
docker compose -f compose.yaml up -d --build
docker compose -f compose.yaml ps -a
```

1. Đợi [API danh mục](http://127.0.0.1:18080/api/categories) trả về dữ liệu. Container `init` kết thúc với mã 0 là bình thường.
2. Trong Postman chọn **Import**, chọn [Collection](EzTicket.postman_collection.json) và [Environment mẫu](EzTicket_Lab.postman_environment.json), rồi chọn **EzTicket Lab**.
3. Đặt `runId` mới cho mỗi lần chạy, ví dụ `t03` nếu chưa dùng. Dùng 2–16 chữ thường hoặc chữ số. Giữ `baseUrl` bằng `http://127.0.0.1:18080`, bật biến `sqlCase` và để trống giá trị.
4. Đặt `passwordA` và `passwordB` bằng hai mật khẩu thử riêng, từ 8 đến 72 ký tự. Lấy mật khẩu ADMIN thử bằng `docker compose -f compose.yaml exec -T api cat /lab/admin` và điền vào `adminPassword` ở máy bạn. Giữ nguyên `adminEmail` là `admin.api@example.test`. Không chia sẻ token, mật khẩu hay lưu chúng vào file mẫu.
5. Mở **Run collection**, chọn duy nhất nhóm 01–09, chạy 1 lượt theo thứ tự với delay 300 ms. Chọn lưu giá trị biến sau khi chạy nếu muốn làm tiếp các ca SQL. Kiểm tra đã có token của A và ADMIN, `eventId`, `draftEventId`, `showingId` và đúng `runId`.

### API-26 đến API-30 bằng PowerShell

Nếu đã dùng `npm test` thì chương trình thực hiện toàn bộ phần này. Các lệnh sau phục vụ thao tác từng ca trong Postman. Chỉ chạy trong lab thủ công của bạn vì quyền ADMIN thay đổi cho toàn bộ lab.

| Ca | Thay đổi trước khi gửi | Request cần gửi với token cấp trước thay đổi | Kết quả mong đợi |
| --- | --- | --- | --- |
| 26 | Hạ ADMIN thử xuống USER | API-26 xem dashboard | 403 |
| 27 | Khóa đúng A theo `runId` | API-27 xem vé của A | 401 |
| 28 | Thu hồi `event.create` | API-28 tạo sự kiện | 403, không phát sinh sự kiện |
| 29 | Thu hồi `showing.read.all`, giữ `showing.update` | API-29 sửa suất | 200, suất chuyển sang ngày 11/01/2099, kết quả không có dữ liệu soát vé |
| 30 | Thu hồi `showing.create` | API-30a rồi API-30b | 200 khi sửa suất có sẵn, 403 khi tạo suất đầu tiên cho bản nháp |

**Bước 1.** Đặt `$rid` trùng `runId` trong Postman và `$caseId` trùng số ca muốn chạy. Gửi API-12c với ADMIN hoặc API-11 với A cho ca 27 và kiểm tra HTTP 200 trước khi thay đổi. Nếu cần, đăng nhập lại bằng S03 hoặc API-08 ngay lúc này.

```powershell
$rid = 't03'
$caseId = 26
Get-Content -Raw -Encoding UTF8 .\rbac.sql | docker compose -f compose.yaml exec -T db psql -X -q -U ezlab -d ezticket_api_lab -v rid=$rid -v case_id=$caseId -v phase=apply -f -
```

**Bước 2.** Chờ `apply OK`. Nếu áp dụng thất bại, kiểm tra lại dữ liệu và dừng ca đó. Khi áp dụng thành công, đặt giá trị `sqlCase` trong Postman bằng số ca, ví dụ `26`. Bật ô chọn cạnh biến. Gửi đúng request trong bảng bằng token cũ. Riêng ca 30, gửi cả hai request trước khi khôi phục.

**Bước 3.** Sau khi áp dụng thành công, luôn chạy khối sau ngay cả khi HTTP trả sai. Giữ nguyên cửa sổ PowerShell, `$rid` và `$caseId`.

```powershell
Get-Content -Raw -Encoding UTF8 .\rbac.sql | docker compose -f compose.yaml exec -T db psql -X -q -U ezlab -d ezticket_api_lab -v rid=$rid -v case_id=$caseId -v phase=restore -f -
```

Kiểm tra `restore OK` và `$LASTEXITCODE` bằng 0. [rbac.sql](rbac.sql) kiểm tra dữ liệu của ca 28–30 sau khi đã khôi phục quyền. Nếu thấy lỗi sau `restore OK`, kiểm tra kết quả nghiệp vụ trước khi tiếp tục. Xóa **giá trị** của `sqlCase`, giữ nguyên biến. Đổi `$caseId` ở bước 1 cho ca kế tiếp.

Kết thúc thực hành, dùng `docker compose -f compose.yaml stop` để dừng lab thủ công và giữ dữ liệu.
