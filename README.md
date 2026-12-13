# EzTicket

[![EzTicket CI trên develop](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/dangquang2k5/EzTicket-Website/actions/workflows/ci.yml?query=branch%3Adevelop)

Để chạy cả website bằng Docker Desktop, chuẩn bị `ezticket-backend/.env` theo [hướng dẫn local](docs/CHAY-LOCAL-DOCKER.md) và dừng backend trong IntelliJ nếu đang dùng cổng 8080. Từ thư mục gốc chạy:

```sh
cd ezticket-backend
docker compose --profile backend up -d --build
docker compose logs -f backend
```

Khi log hiển thị `Started EzticketBackendApplication`, mở [trang web](http://localhost:3000) và [API danh mục](http://localhost:8080/api/categories). Để quay lại chạy backend bằng IntelliJ, dùng `docker compose stop backend`.
