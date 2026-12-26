# SCRUM-31 · Triển khai backend và tối ưu JVM

**26/12/2026** · Chưa xác nhận phiên bản trên Cloud.

## Căn cứ hiện có

[Workflow](../../../.github/workflows/ci.yml) có bước triển khai Render và kiểm tra API danh mục. Đối chiếu [Dockerfile](../../../ezticket-backend/Dockerfile) và [cấu hình Spring](../../../ezticket-backend/src/main/resources/application.yaml). Các kết quả Docker local nằm trong [trạng thái chung](../PROJECT_STATUS.md).

## Việc tiếp theo

Xác nhận commit, giới hạn RAM, JVM flags, phiên bản Flyway và kết nối PostgreSQL, Redis trên môi trường đích. Ghi URL API công khai sau khi xác nhận. Phối hợp [SCRUM-34](SCRUM-34.md) kiểm tra origin và WebSocket.
