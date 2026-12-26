# SCRUM-33 · Dashboard doanh thu và xuất Excel

**26/12/2026** · Đã kiểm tra tại local trên bản làm việc sau a02b90e của docs/unit-test-specification. Chưa xác nhận merge.

## Căn cứ hiện có

[Dashboard](../../../ezticket-frontend/src/app/admin/page.tsx) tính doanh thu theo dòng đơn đã thanh toán. [Trang khách tham dự](../../../ezticket-frontend/src/app/admin/attendees/page.tsx) lọc theo ngày, sự kiện và suất. [Controller](../../../ezticket-backend/src/main/java/huce/fit/ezticket_backend/controller/AdminReportsController.java) kiểm tra quyền theo [hợp đồng API](../API_CONTRACT.md). Maven clean verify đã chạy trên Docker, gồm 19 bài AdminReportsIntegrationTest đạt. Đã tải Excel trên Edge trong lab riêng.

## Việc tiếp theo

Kiểm tra CI và trạng thái PR. Khi [SCRUM-36](SCRUM-36.md) chuẩn bị demo, đối chiếu file Excel với tổng số vé theo suất, kể cả khi danh sách có nhiều trang.
