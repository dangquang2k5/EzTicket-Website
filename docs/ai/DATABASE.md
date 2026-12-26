# PostgreSQL và Flyway

Nguồn đối chiếu là [chuỗi SQL](../../ezticket-backend/src/main/resources/db/migration/) theo thứ tự phiên bản. Bảng dưới mô tả 14 bảng nghiệp vụ qua V13. Lịch sử Flyway trên từng môi trường có thể khác. Xem SQL gốc để biết kiểu, mặc định, index và hành vi xóa.

| Bảng | Cột và liên kết |
|---|---|
| users | id, full_name, email, password_hash, phone, address, status, created_at, updated_at |
| roles | code, gồm USER và ADMIN |
| permissions | code, mã quyền chi tiết |
| user_roles | user_id → users.id là khóa chính, role_code → roles.code |
| role_permissions | Khóa ghép role_code → roles.code và permission_code → permissions.code |
| rbac_audit | id, changed_at, changed_by, relation_name, operation, old_assignment, new_assignment |
| categories | id, name, slug, description, is_active, created_at, updated_at |
| organizers | id, name, logo_url, description, contact_email, contact_phone, created_at |
| events | id, category_id → categories, organizer_id → organizers, created_by → users, title, slug, description, banner_url, venue, address, city, start_time, end_time, status, created_at, updated_at |
| event_showings | id, event_id → events, start_time, end_time, status, created_at |
| ticket_types | id, event_id → events, showing_id → event_showings, name, zone, description, price, total_quantity, sold_quantity, max_per_order, status, created_at, updated_at |
| orders | id, user_id → users, order_code, total_amount, status, hold_expires_at, paid_at, payment_method, payment_ref, payment_request_ref, payment_requested_at, payment_status, payment_response_code, payment_transaction_status, created_at, updated_at |
| order_items | id, order_id → orders, ticket_type_id → ticket_types, quantity, unit_price, subtotal, created_at |
| tickets | id, ticket_code, order_id → orders, order_item_id → order_items, ticket_type_id → ticket_types, user_id → users, event_id → events, holder_name, qr_payload, qr_signature, pdf_url, status, checked_in_at, checked_in_by → users, check_in_gate, created_at |

## Lịch sử cần đọc theo thay đổi

- V1–V4 tạo mô hình ban đầu, bổ sung check-in, index giữ chỗ và trường thanh toán.
- V5 thêm ban tổ chức và suất. Khóa ngoại ghép (showing_id, event_id) giữ hạng vé đúng sự kiện. Tên hạng duy nhất trong từng suất.
- V6 kiểm tra giá không âm và cập nhật trigger lịch. Xóa suất cuối đưa sự kiện về DRAFT, xóa mốc thời gian. V7 bỏ color và các cột định danh import cũ.
- V8–V9 điều chỉnh lịch và trạng thái dữ liệu. V10 bổ sung index khóa ngoại.
- V13 thêm categories.is_active BOOLEAN NOT NULL DEFAULT TRUE. Giữ nguyên dữ liệu và trạng thái của sự kiện khi đổi trạng thái danh mục.
- V11 bỏ users.role, tạo mô hình quyền và ghi lịch sử thay đổi. V12 có khóa ngoại ngược trì hoãn tới commit từ users.id tới user_roles.user_id. Tạo tài khoản cùng phân vai trong một giao dịch. Đổi vai trò bằng cập nhật dòng user_roles.

Flyway quản lý schema, cấu hình chính đặt ddl-auto là none. Thêm migration `V<số tiếp theo>__<mô_tả>.sql` sau khi kiểm tra nhánh đích để tránh hai thành viên dùng cùng số. Kiểm tra cả nâng cấp dữ liệu cũ và khởi tạo mới khi có yêu cầu xác minh.
