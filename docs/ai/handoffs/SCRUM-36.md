# SCRUM-36 · Dữ liệu và kịch bản demo

**26/12/2026** · Đã kiểm tra dữ liệu trên Neon theo cấu hình backend local. Chưa xác nhận Render dùng cùng CSDL. Bản làm việc trên `docs/unit-test-specification` sau `a02b90e`.

## Đã nhập và kiểm tra

- Hai CSDL cùng Flyway V12. Đã sao lưu riêng năm bảng danh mục, ban tổ chức, sự kiện, suất và hạng vé ở máy thực hiện, ngoài Git. Dữ liệu lấy từ PostgreSQL local, không chạy lại script nhập JSON cũ.
- Đã bổ sung 71 sự kiện, 408 suất, 1.342 hạng vé, 57 ban tổ chức và 2 danh mục trong một giao dịch. Giữ lịch mới hơn của 5 sự kiện có cùng slug và giữ các bản ghi khác trên Neon. Không chuyển người dùng, đơn hoặc vé. Loại 18 lượt bán thử từ local và giữ 156 hạng đã hết vé theo nguồn.
- Đọc lại sau commit xác nhận 78 sự kiện, 415 suất, 1.356 hạng vé. Đủ 76 slug local, gồm 69 sự kiện Ticketbox. Không có hạng lệch suất hoặc sự kiện. Dữ liệu cũ của năm bảng giữ nguyên. Tại lúc kiểm tra có 33 sự kiện còn suất tương lai mở bán, 11 hạng miễn phí.

## Căn cứ hiện có

Có [hướng dẫn nhập dữ liệu](../../TICKETBOX-IMPORT.md) và [kịch bản kiểm thử local](../../../tests/k6/README.md). Kết quả lab sử dụng dữ liệu thử riêng.

## Việc tiếp theo

Đối chiếu CSDL và nhánh Neon mà Render sử dụng với môi trường vừa nhập trước khi demo. Kiểm tra suất tương lai và tài khoản thử trên web. Diễn tập giữ vé, nhận PDF, check-in, quét lặp và [xuất Excel](SCRUM-33.md). Bàn giao kịch bản cho [SCRUM-32](SCRUM-32.md).
