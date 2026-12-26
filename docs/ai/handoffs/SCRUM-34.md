# SCRUM-34 · Responsive và triển khai frontend lên Vercel

**26/12/2026** · Chưa xác nhận bản triển khai Vercel.

## Căn cứ hiện có

Đã chạy build, lint và Playwright tại local. [Cấu hình Next.js](../../../ezticket-frontend/next.config.ts) dùng API_PROXY_TARGET hoặc NEXT_PUBLIC_API_URL cho proxy. [Hướng dẫn kiểm thử](../../../tests/k6/README.md) mô tả luồng trình duyệt trong lab.

## Việc tiếp theo

Lấy URL API từ [SCRUM-31](SCRUM-31.md). Xác nhận cấu hình trước khi build. Ghi URL frontend công khai để backend cấu hình CORS_ALLOWED_ORIGINS và FRONTEND_URL. Kiểm tra đăng nhập, refresh, WebSocket và giao diện trên điện thoại.
