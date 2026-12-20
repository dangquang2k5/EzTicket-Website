# Quy tắc nghiệp vụ

## Giữ chỗ

- HoldTicketRequest nhận 1–10 dòng. Mỗi hạng xuất hiện một lần, số lượng nguyên dương trong max_per_order. Tài khoản phải hoạt động. Cùng sự kiện và cùng suất, sự kiện mở, suất chưa bắt đầu và còn mở bán, hạng còn bán được.
- BookingService sắp xếp ID, lấy khóa qua TicketInventoryLock rồi thực hiện giao dịch với findByIdForUpdateNowait. Khả dụng bằng tổng trừ đã bán trừ số đang được giữ còn hạn. Kiểm tra trên máy chủ dù giao diện đã hiển thị tồn.
- Hạn mặc định 600 giây qua BOOKING_HOLD_TTL_SECONDS. Đơn HOLDING có hold_expires_at. Thời hạn đơn và thời hạn khóa bảo vệ đoạn xử lý đồng thời là hai khái niệm khác nhau.
- UI dùng serverTime và expiresAt. Kiểm tra OrderExpiryService, OrderExpiryScheduler và InventoryBroadcaster khi tồn không trở lại sau hủy hoặc hết hạn.

## Thanh toán và phát hành

- Giá lấy từ hạng lúc đặt. Dùng BigDecimal, lưu unit_price, subtotal và tổng đơn. Sử dụng Clock theo Asia/Ho_Chi_Minh cho nghiệp vụ thời gian.
- Đơn 0 đồng đi qua confirm-free. Cổng thanh toán phụ thuộc cấu hình. Không dùng trang chuyển hướng của trình duyệt làm bằng chứng thanh toán. Kiểm tra chữ ký, tham chiếu, số tiền và trạng thái giao dịch tại backend.
- PaymentTransactionService khóa đơn và các hạng. Bảo toàn tính nguyên tử khi cập nhật PAID, tăng sold_quantity và cấp đủ vé. Callback lặp không được tăng số bán hay phát hành lại. REVIEW_REQUIRED cần đối soát.
- Trạng thái đơn gồm PENDING, HOLDING, PAID, CANCELLED, EXPIRED. Trạng thái giao dịch gồm PENDING, SUCCEEDED, FAILED, REVIEW_REQUIRED. Không suy ra trạng thái vé chỉ từ trạng thái đơn.
- Vé có VALID, USED, EXPIRED, CANCELLED. Phân biệt xác minh QR với thao tác ghi check-in. Bảo vệ truy cập vé/PDF theo chủ sở hữu và quyền. Không ghi nội dung QR thật vào log hay dữ liệu mẫu.

Khi cần kiểm tra cạnh tranh ở vé cuối, callback trùng hoặc quét đồng thời, xem [ma trận kiểm thử](../testing/SCRUM-35-test-matrix.md) và đối chiếu test hiện tại.
