# Giao việc triển khai CD cho backend EzTicket

**Mục tiêu** — Khi code được merge vào `main` và CI thành công, GitHub Actions tự triển khai đúng Docker image vừa xuất bản lên Render. Chỉ báo thành công sau khi xác nhận phiên bản mới đã chạy và API danh mục trả về dữ liệu hợp lệ.

| Hạng mục | Nội dung |
|---|---|
| Nhánh làm việc | `feature/continuous-deployment`, tạo từ `develop` |
| Pull request đầu tiên | `feature/continuous-deployment` → `develop` |
| Workflow cần sửa | [GitHub Actions của EzTicket](../.github/workflows/ci.yml) |
| Phạm vi | Backend trên Render, kiểm tra sau triển khai và hướng dẫn rollback |
| Ngoài phạm vi | Email, thanh toán, triển khai frontend và thay đổi quy tắc bảo vệ nhánh |

## 1. Phân công và chuẩn bị

| Người phụ trách | Việc cần làm |
|---|---|
| Trưởng nhóm | Cấp quyền push nhánh, cấu hình GitHub Actions, kiểm tra Render có quyền đọc image GHCR, review PR và quyết định phát hành |
| Người nhận việc | Tạo nhánh, viết job triển khai và smoke test, cập nhật hướng dẫn rollback, kiểm tra workflow và mở PR |
| Cả hai | Xác nhận kết quả sau khi phát hành lên `main`, lưu minh chứng và đối chiếu phiên bản |

Trưởng nhóm vào **GitHub → Settings → Secrets and variables → Actions** để tạo các giá trị sau.

| Tên | Nơi lưu | Giá trị |
|---|---|---|
| `RENDER_DEPLOY_HOOK_URL` | Secrets → New repository secret | URL lấy từ **Render → Web Service backend → Settings → Deploy Hook** |
| `RENDER_BACKEND_URL` | Variables → New repository variable | URL HTTPS công khai của backend, không kèm dấu `/` cuối hoặc đường dẫn API |

Người nhận việc chỉ cần biết tên biến. Không đưa giá trị hook, token hoặc nội dung file `.env` vào commit, log, ảnh chụp hay PR.

## 2. Tạo nhánh trên máy người nhận việc

### 2.1. Mở dự án

Nếu chưa có dự án, mở Git Bash và chạy hai lệnh dưới đây. Nếu đã có, mở terminal tại thư mục gốc chứa `.github` và bỏ qua bước clone.

```bash
git clone https://github.com/dangquang2k5/EzTicket-Website.git
cd EzTicket-Website
```

### 2.2. Kiểm tra trước khi chuyển nhánh

```bash
git status
git fetch origin
git branch -a
```

- Nếu có thay đổi chưa lưu, hãy commit trên nhánh đang làm hoặc cất tạm bằng `git stash push -u -m "WIP before CD"`. Chỉ khôi phục stash sau khi trở về nhánh cũ.
- Nếu đã có `origin/feature/continuous-deployment`, xác nhận với nhóm ai đang phụ trách. Nếu tiếp quản nhánh đó, chạy `git switch --track origin/feature/continuous-deployment` khi chưa có nhánh local, rồi bỏ qua bước tạo mới. Nếu nhánh local đã tồn tại, dùng `git switch feature/continuous-deployment`.

### 2.3. Tạo và đẩy nhánh mới

Khi tên nhánh chưa được sử dụng, chạy lần lượt từng lệnh. Nếu một lệnh báo lỗi, dừng lại để kiểm tra trước khi chạy tiếp.

```bash
git switch develop
git pull --ff-only origin develop
git switch -c feature/continuous-deployment origin/develop --no-track
git status --short --branch
git push -u origin feature/continuous-deployment
```

Lệnh tạo nhánh lấy trực tiếp commit của `origin/develop`. Kiểm tra dòng đầu của `git status` hiển thị `## feature/continuous-deployment` trước khi push. Sau khi push, chạy `git branch -vv` để xác nhận nhánh đang theo dõi `origin/feature/continuous-deployment`.

**Lưu ý về CI** — Workflow hiện tại chỉ nhận push lên `main`, `develop` và PR hướng vào hai nhánh này. Push riêng lên feature khi chưa mở PR sẽ không kích hoạt workflow. Mở PR nháp vào `develop` nếu muốn chạy CI sớm.

## 3. Yêu cầu kỹ thuật

### 3.1. Triển khai đúng image

1. Giữ nguyên các job `build`, `frontend`, `api_tests` và `publish_backend`. Thêm job `deploy_backend` với `needs: publish_backend`.
2. Chỉ chạy khi `publish_backend` thành công và sự kiện là push lên `refs/heads/main`, không phải xóa nhánh. Bỏ qua triển khai trên PR và `develop`.
3. Lấy image từ `needs.publish_backend.outputs.image`. Image phải có tag là SHA đầy đủ của commit vừa kiểm thử. Không build lại hoặc lấy tag `latest`.
4. Kiểm tra các biến bắt buộc trước khi gửi yêu cầu. Dùng [Render Deploy Hook](https://render.com/docs/deploy-hooks) với tham số `imgURL` đã mã hóa URL, giữ nguyên các tham số sẵn có của hook.
5. Nếu Render từ chối yêu cầu hoặc thiếu cấu hình, dừng job và ghi lý do đã loại bỏ thông tin bí mật. Tránh để hai lần triển khai production chạy chồng nhau.

### 3.2. Xác nhận phiên bản và kiểm tra API

Render có thể vẫn phục vụ bản cũ trong lúc bản mới khởi động. Một phản hồi HTTP 200 ngay sau khi gọi hook chưa đủ để kết luận thành công.

1. Xác nhận đúng lần triển khai đã thành công trước khi kiểm tra API. Có thể theo dõi mã lần deploy qua Render API hoặc đối chiếu SHA do backend đang chạy trả về với `github.sha`. Ghi rõ cách chọn trong PR. Nếu cần quyền API bổ sung, báo trưởng nhóm tạo secret trước khi nghiệm thu.
2. Gọi `GET {RENDER_BACKEND_URL}/api/categories`. API công khai này không cần đăng nhập.
3. Yêu cầu HTTP `200`, JSON có `success` bằng `true` và `data` là mảng. Mảng rỗng vẫn hợp lệ.
4. Khi dịch vụ đang khởi động, đề xuất thử lại mỗi 15 giây và giới hạn tổng thời gian chờ ở 10 phút. Dừng sớm nếu Render xác nhận deploy thất bại.
5. Ghi SHA, tên image, kết quả deploy và smoke test vào GitHub Actions Summary. Nếu quá hạn, sai phiên bản hoặc API không đạt, job phải báo lỗi.

### 3.3. Hướng dẫn rollback

Cập nhật [hướng dẫn CD](Huong_dan_CD_EzTicket.md) để người khác có thể thực hiện các bước sau.

1. Tìm lần phát hành thành công gần nhất trong GitHub Actions và ghi lại tag SHA hoặc digest của image trên GHCR.
2. Kiểm tra phiên bản cũ có tương thích với schema hiện tại nếu lần phát hành mới có migration Flyway.
3. Triển khai lại image cũ trên Render, xác nhận phiên bản và kiểm tra lại API danh mục.
4. Ghi lại lý do, phiên bản trước và sau rollback, thời điểm và kết quả. Chỉ diễn tập trên production khi trưởng nhóm đã đồng ý.

## 4. Tiêu chí nghiệm thu

| Tình huống | Kết quả cần đạt |
|---|---|
| Push feature khi chưa mở PR | Workflow hiện tại không chạy |
| PR vào develop hoặc main, hoặc push vào develop | CI chạy, publish và deploy bị bỏ qua |
| Một trong ba job CI lỗi trên main | Không publish hoặc deploy |
| Publish GHCR thất bại | Không gọi Render |
| Push main, CI và publish đều đạt | Render nhận đúng image theo SHA |
| Hook bị từ chối hoặc Render báo deploy lỗi | Job thất bại, log không lộ khóa |
| Bản cũ còn trả HTTP 200 | Không báo thành công cho bản mới |
| Đúng bản mới và API danh mục hợp lệ | Smoke test đạt, workflow xanh |
| Hết thời gian chờ hoặc API trả sai cấu trúc | Job thất bại và nêu rõ nguyên nhân |

Kiểm tra các tình huống lỗi bằng mô phỏng hoặc môi trường thử nghiệm. Không cố tình làm hỏng production để lấy minh chứng.

## 5. Commit và bàn giao

Chạy tại thư mục gốc sau khi sửa workflow và hướng dẫn rollback.

```bash
git status
git add .github/workflows/ci.yml CDTH/Huong_dan_CD_EzTicket.md
git diff --cached --check
git diff --cached
git commit -m "feat: automate backend deployment to Render with smoke tests"
git push
```

Nếu có thêm script kiểm tra, thêm từng file liên quan trước khi commit. Trên GitHub chọn **Pull requests → New pull request**.

| Trường | Nội dung |
|---|---|
| Base | `develop` |
| Compare | `feature/continuous-deployment` |
| Title | `feat: Automate backend deployment to Render with smoke tests` |
| Description | Liệt kê file đã sửa, tên biến cần cấu hình, cách xác nhận SHA, kết quả kiểm thử và cách rollback |

**Trước khi merge vào develop**

- [ ] Kiểm tra cú pháp workflow và đính kèm link CI của PR.
- [ ] Xác nhận các job kiểm thử đạt, publish và deploy được bỏ qua đúng điều kiện.
- [ ] Gửi trưởng nhóm review, ghi rõ phần nào chưa thể kiểm tra trên production.

**Sau khi trưởng nhóm phát hành qua PR từ develop vào main**

- [ ] Lưu link lần chạy GitHub Actions trên `main` và kết quả smoke test.
- [ ] Đối chiếu SHA giữa GitHub Actions, GHCR và phiên bản chạy trên Render.
- [ ] Kiểm tra lại website trên Vercel và lưu minh chứng đã che thông tin nhạy cảm.
