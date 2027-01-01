# Quy tắc nghiệp vụ

Thẻ sự kiện hiển thị và sắp xếp theo suất gần nhất còn đặt được. Lọc tháng theo giờ Việt Nam, chỉ xét các suất còn đặt được trong tháng đó khi sự kiện vẫn bán vé. Giá khởi điểm và bộ lọc miễn phí khi đó cũng tính trong tháng đã chọn. Nếu toàn sự kiện không còn suất đặt được, dùng các suất tương lai chưa hủy để tra lịch, ưu tiên ngày gần nhất. Nếu tất cả đã qua, dùng suất cuối chưa hủy. Khi không có lịch hợp lệ, giữ ngày bao quát của sự kiện và không đưa vào bộ lọc tháng.

Giá khởi điểm trên thẻ sự kiện tính trên mọi suất đang bán. Trang chi tiết tính riêng theo suất đã chọn. Loại các hạng đóng, đã bán hết hoặc đang được giữ hết. Bộ lọc “Vé miễn phí” chỉ nhận sự kiện còn vé giá 0. Khi không còn vé khả dụng, hiển thị dấu “—” ở giá khởi điểm. Khi chưa có hạng vé, hiển thị “Đang cập nhật”.

Khi suất còn trong lịch bán và lượng khả dụng bằng 0, hiển thị “Tạm hết vé” nếu có vé đang giữ còn hạn, “Hết vé” nếu không còn vé giữ. Sự kiện chưa có hạng vé hiển thị “Chưa mở bán”. Không dùng riêng salesOpen để kết luận khách có thể mua vé.

## Tạo sự kiện

- Khi tạo sự kiện ở trạng thái OPEN, mọi suất phải bắt đầu sau thời điểm hiện tại và phải có ít nhất một hạng vé có tên. DRAFT có thể lưu khi chưa có lịch và chưa có hạng vé. Khi chuyển sang OPEN, cần ít nhất một suất tương lai và một hạng vé. Giữ nguyên các suất đã qua của sự kiện nhiều suất.

## Báo cáo quản trị

- Trang /admin tính doanh thu từ số lượng và đơn giá lưu trên dòng đơn PAID có paymentStatus SUCCEEDED. Đơn cũ thiếu dòng dùng totalAmount cho tổng doanh thu. Giá hiện tại của hạng vé không được dùng để xếp hạng doanh thu.
- Lọc ngày và nhóm tháng theo paidAt giờ Việt Nam. Đơn thiếu ngày thanh toán không được gán sang ngày tạo. Sức chứa và số bán loại suất CANCELLED. Khi lọc theo ngày, số bán đếm số lượng từ dòng đơn thành công trong ngày, kể cả vé miễn phí. Bộ lọc sự kiện chỉ áp dụng cho bảng hiệu suất.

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

## Danh mục và báo cáo quản trị

- Khi tắt danh mục, danh sách công khai ẩn danh mục và các sự kiện liên quan. Chi tiết, suất và tồn kho công khai trả 404. Giữ mới trả 400 CATEGORY_DISABLED. Không hủy đơn hay vé cũ. Khi bật lại, từng sự kiện giữ trạng thái trước đó. Thay đổi được phát qua kênh tồn kho sau commit.
- Doanh thu tính từ dòng đơn PAID có payment_status SUCCEEDED, bao gồm vé miễn phí giá 0. Lọc theo paid_at, không thay bằng ngày tạo đơn. Số vé bán và sức chứa phản ánh tồn kho hiện tại, loại suất đã hủy.
- Excel dùng cùng bộ lọc với danh sách khách và xuất mọi trang, mỗi vé một dòng. Không xuất nội dung hay chữ ký QR.
