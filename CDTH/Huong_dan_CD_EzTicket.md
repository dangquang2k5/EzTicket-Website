# Thực hành CD cho EzTicket sau khi CI trên develop đã đạt

Mục tiêu đầu tiên là tạo một bản backend mà máy chủ có thể tải về. Ví dụ này dùng GitHub Container Registry (GHCR) để lưu Docker image. Giai đoạn sau dùng Render, Neon, Redis và Vercel theo phương án đề xuất cho nhóm.

## 1. Tạo nhánh từ bản đã merge

Mở Git Bash hoặc CMD tại thư mục `EzTicket_Website`. Chạy lần lượt từng dòng. Nếu Git báo lỗi ở một dòng, xử lý lỗi đó trước khi chạy tiếp.

```bash
git status -sb
git fetch origin develop
git switch --no-track -c feature/publish-backend origin/develop
git log -1 --oneline
```

Lệnh `switch` tạo nhánh local từ bản mới nhất đã tải về của `develop`. Nếu bạn đã tạo nhánh này trước đó, dùng `git switch feature/publish-backend` để mở lại. Tại thời điểm viết hướng dẫn, commit đưa PR #33 vào `develop` là `814d675`.

## 2. Thêm job vào workflow

Trong VS Code hoặc IntelliJ, mở thư mục gốc dự án và mở `.github/workflows/ci.yml`. Tìm hai dòng `  build:` và `  frontend:`. Xuống cuối file, sau dòng `if-no-files-found: ignore` cuối cùng. Thêm một dòng trống rồi dán nguyên khối sau, bao gồm hai dấu cách trước `publish_backend:`.

```yaml
  publish_backend:
    name: Publish backend to GHCR
    needs: [build, frontend]
    if: github.event_name == 'push' && github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    permissions:
      contents: read
      packages: write
    env:
      IMAGE: ghcr.io/dangquang2k5/ezticket-backend:${{ github.sha }}
    steps:
      - name: Checkout release commit
        uses: actions/checkout@v6
        with:
          persist-credentials: false

      - name: Build backend image
        run: |
          docker build \
            --label "org.opencontainers.image.source=$GITHUB_SERVER_URL/$GITHUB_REPOSITORY" \
            --label "org.opencontainers.image.revision=$GITHUB_SHA" \
            --tag "$IMAGE" ./ezticket-backend

      - name: Log in to GHCR
        env:
          GHCR_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GITHUB_ACTOR" --password-stdin

      - name: Push backend image
        run: |
          docker push "$IMAGE"
          echo "Published $IMAGE" >> "$GITHUB_STEP_SUMMARY"
```

Lưu bằng **Ctrl + S**. Kiểm tra ba job cùng cấp trong `jobs`. Toàn bộ đoạn trên nằm trong file YAML. Các lệnh `docker` trong đó do runner Ubuntu của GitHub chạy.

| Dòng | Ý nghĩa trong EzTicket |
|---|---|
| `needs: [build, frontend]` | GitHub đợi cả job Java và job Next.js thành công trong cùng lần chạy. |
| `if` | Chỉ một lần push vào `main`, gồm cả push do merge PR, được phát hành. |
| `contents: read`, `packages: write` | Job này được đọc mã nguồn và ghi package. GitHub cấp sẵn `GITHUB_TOKEN` khi chạy. Giữ nguyên biểu thức trong YAML. |
| `IMAGE` | Phần sau dấu hai chấm là SHA đầy đủ của commit trên `main`. Mỗi commit có tên phiên bản riêng. |
| `./ezticket-backend` | Docker tìm Dockerfile, pom.xml và src/main trong đúng thư mục backend. |
| `docker push` | Gửi image lên GHCR. Dòng tiếp theo ghi tên đầy đủ vào Summary để bạn sao chép sang Render. |

Tài liệu tham khảo gồm [điều kiện chạy job](https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax#jobsjob_idneeds) và [xác thực GHCR bằng GitHub Actions](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry).

## 3. Kiểm tra và tạo PR vào develop

Tại thư mục gốc, chạy hai lệnh đầu để đọc phần vừa thêm và phát hiện lỗi khoảng trắng.

```bash
git diff -- .github/workflows/ci.yml
git diff --check
```

Nếu Git mở màn hình xem diff, nhấn `q` để thoát. Bạn có thể kiểm tra Dockerfile tại máy bằng `docker build -t ezticket-backend:check ./ezticket-backend` khi Docker Desktop đang chạy. Lần chạy này chỉ build image trên máy.

```bash
git add -- .github/workflows/ci.yml
git diff --cached --name-only
git commit -m "ci: publish backend image to GHCR after main checks pass" -- .github/workflows/ci.yml
git push -u origin feature/publish-backend
```

Mở [PR vào develop](https://github.com/dangquang2k5/EzTicket-Website/compare/develop...feature/publish-backend?expand=1). Xem **Files changed** để xác nhận chỉ có workflow. Chọn **Create pull request** và kiểm tra **Checks**.

| Hành động | build | frontend | Publish backend to GHCR |
|---|---|---|---|
| Mở PR vào develop hoặc main | Chạy | Chạy | Skipped |
| Merge vào develop | Chạy | Chạy | Skipped |
| Merge vào main và hai job đạt | Đạt | Đạt | Chạy |
| Push vào main và có job CI lỗi | Xem log | Xem log | Skipped |

Giữ hai check bắt buộc trong ruleset là `build` và `frontend`. Khi PR đạt và nhóm chấp thuận, merge vào `develop`.

## 4. Phát hành lần đầu từ main

Mở [so sánh develop với main](https://github.com/dangquang2k5/EzTicket-Website/compare/main...develop?expand=1). Kiểm tra **base** là `main`, **compare** là `develop`. PR này phát hành toàn bộ thay đổi đã tích hợp kể từ lần cập nhật main trước. Xem danh sách commit và file với nhóm trước khi quyết định phát hành.

1. Khi nhóm đã chọn phiên bản, bấm **Create pull request**. Đợi CI và các điều kiện của nhóm đạt rồi merge.
2. Mở [Actions của EzTicket](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml). Chọn lần chạy có nhánh `main` và sự kiện `push`. Kiểm tra cả ba job đều xanh.
3. Trong **Summary**, sao chép tên image ở dòng **Published**. Phần tag phải khớp SHA của commit trên `main` ở lần chạy đó. Mã của commit merge có thể khác mã trên nhánh tính năng.
4. Từ trang repo, xem **Packages** ở cột phải hoặc [Packages của tài khoản](https://github.com/dangquang2k5?tab=packages). Mở `ezticket-backend`, đối chiếu tag. Lưu link Actions, link package và ảnh kết quả vào hồ sơ đồ án. [Hướng dẫn xem package](https://docs.github.com/en/packages/learn-github-packages/viewing-packages)

| Hiện tượng | Cách xử lý |
|---|---|
| GitHub báo Invalid workflow file | Mở số dòng GitHub báo, kiểm tra thụt lề. `publish_backend` cùng cấp với `frontend`. |
| Đang xem PR và job phát hành xám | Đúng với điều kiện trong YAML. Lần kiểm chứng phát hành là push vào main. |
| Đã merge main mà job phát hành vẫn xám | Xem event, nhánh và kết quả hai job trước. Mở đúng run của commit chứa workflow mới. |
| Docker push trả 403 | Xem `packages: write` trong job. Nếu package cùng tên đã tồn tại, mở **Package settings → Manage Actions access**, kiểm tra repo EzTicket-Website có quyền ghi. [Quyền package](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility) |

## 5. Dùng image trên cloud

Phần này mô tả phương án Render và Vercel. Nhóm cần tài khoản dịch vụ khi bắt đầu bước này. Việc phát hành image và việc chạy website có hai kết quả kiểm chứng riêng.

1. Chuẩn bị PostgreSQL Neon dành cho demo và Redis mà backend trên cloud truy cập được. Lấy thông tin kết nối tại trang quản lý của từng dịch vụ. Dùng URL JDBC cho Spring Boot. [Kết nối Neon](https://neon.com/docs/connect/connect-from-any-app)
2. Tạo project Vercel cho thư mục `ezticket-frontend` để lấy tên miền production. Nếu dùng Actions quản lý phát hành, cấu hình để Vercel chỉ phát hành production qua workflow đã chọn.
3. Trên Render chọn **New → Web Service → Existing Image**, dán đầy đủ tên image đã ghi trong Summary. GHCR mặc định tạo package riêng tư. Với package riêng tư, thêm credential GHCR trên Render bằng tài khoản có quyền đọc và token classic có `read:packages`. Nhập token trực tiếp vào mục credential. [Triển khai image trên Render](https://render.com/docs/deploying-an-image)
4. Điền biến môi trường cho backend, bắt đầu triển khai và xem log Flyway, Spring Boot. Kiểm tra `https://<ten-backend>/api/categories` trả 200 với `success=true` và `data` là danh sách. Database demo mới có thể trả danh sách rỗng.
5. Đặt `NEXT_PUBLIC_API_URL` trong môi trường production của Vercel thành địa chỉ gốc HTTPS của Render, ví dụ `https://ten-backend.onrender.com`. Frontend tự nối `/api/...`. Build lại frontend sau khi đặt biến.
6. Next.js chuyển các yêu cầu đăng nhập, gia hạn và đăng xuất từ miền web sang backend qua [rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites). Trên Vercel để trống `API_PROXY_TARGET` để dùng `NEXT_PUBLIC_API_URL`. Chỉ đặt riêng biến này nếu máy chủ Next.js cần URL backend khác. Kiểm tra DevTools → Network trên tên miền web. Đăng nhập và `POST /api/auth/refresh` phải trả `200`, đăng xuất phải trả `204`. Sau khi đăng xuất, gia hạn phải trả `401`. Để trang mở hơn 15 phút rồi kiểm tra lịch sử vé và cập nhật tồn vé trực tiếp.

| Biến tại Render | Giá trị cần điền |
|---|---|
| `SPRING_PROFILES_ACTIVE` | `prod` |
| `DEMO_PAYMENT_ENABLED` | `false`. Profile production chặn giả lập ngay cả khi cờ được bật nhầm. Nếu chưa cấu hình cổng thật, kiểm tra bằng vé miễn phí. |
| `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM`, `MAIL_SMTP_AUTH` | Dùng cấu hình SMTP của nhà cung cấp. Với SMTP yêu cầu đăng nhập, đặt `MAIL_SMTP_AUTH=true`. |
| `PORT`, `SERVER_PORT` | Đặt cả hai là `8080` để khớp với Spring Boot. [Cấu hình cổng](https://render.com/docs/web-services#port-binding) |
| `DB_URL` | Dạng `jdbc:postgresql://<host>/<database>?sslmode=require` theo thông tin kết nối Neon |
| `DB_USERNAME`, `DB_PASSWORD` | Tài khoản database demo |
| `REDIS_HOST`, `REDIS_PORT`, `REDIS_USERNAME`, `REDIS_PASSWORD`, `REDIS_SSL` | Theo dịch vụ Redis, bật SSL nếu endpoint yêu cầu TLS |
| `JWT_SECRET` | Chuỗi Base64 của khóa ngẫu nhiên ít nhất 32 byte cho JWT |
| `TICKET_QR_SECRET` | Khóa riêng ổn định để ký và kiểm tra QR vé |
| `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` | Địa chỉ HTTPS của frontend, gồm giao thức và tên miền, bỏ dấu gạch chéo cuối |
| `TICKET_PDF_DIR` | Thư mục ghi được trên ổ lưu trữ bền vững nếu cần giữ PDF khi đổi container |

## 6. Nối triển khai tự động sau khi có URL thật

- Tạo job triển khai backend phụ thuộc `publish_backend`. Với Render, dùng API hoặc deploy hook có tham số `imgURL` đã mã hóa URL để chọn đúng tag SHA. Lưu hook trong **Settings → Secrets and variables → Actions**. Xác nhận lần deploy đúng phiên bản đã thành công trước khi kiểm tra API, vì URL có thể vẫn phản hồi từ bản cũ. [Render Deploy Hooks](https://render.com/docs/deploy-hooks)
- Tạo job frontend chờ backend sẵn sàng. Dùng cùng commit và project Vercel đã chọn. Cấu hình `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` cho workflow. Chạy `vercel pull`, `vercel build --prod`, rồi `vercel deploy --prebuilt --prod` theo hướng dẫn tích hợp. [Vercel và GitHub Actions](https://vercel.com/kb/guide/how-can-i-use-github-actions-with-vercel)
- Nghiệm thu bằng một bản phát hành từ main, ghi lại commit, tag GHCR, deployment backend và frontend, URL demo và kết quả đăng nhập. Lưu phiên bản trước để có thể triển khai lại sau khi kiểm tra tương thích với schema Flyway.
