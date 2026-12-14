package huce.fit.ezticket_backend.config;

import com.fasterxml.jackson.databind.JavaType;
import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.headers.Header;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.BooleanSchema;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.MapSchema;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.parameters.QueryParameter;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springdoc.core.customizers.PropertyCustomizer;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.access.prepost.PreAuthorize;

import java.time.LocalDateTime;
import java.util.List;

@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "springdoc.api-docs.enabled", havingValue = "true")
public class OpenApiConfig {

    private static final String BEARER = "bearerAuth";

    @Bean
    OpenAPI ezTicketApi() {
        var jwt = new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")
                .description("Dán giá trị accessToken từ POST /api/auth/login. Swagger UI tự thêm tiền tố Bearer.");
        return new OpenAPI()
                .info(new Info().title("EzTicket API").version("1.0")
                        .description("Tra cứu sự kiện, đặt vé và quản trị EzTicket. Đăng nhập trong nhóm Xác thực, "
                                + "sau đó chọn Authorize để thử các API có biểu tượng khóa. "
                                + "Try it out gửi yêu cầu thật đến máy chủ hiện tại."))
                .servers(List.of(new Server().url("/").description("Máy chủ đang mở Swagger UI")))
                .components(new Components().addSecuritySchemes(BEARER, jwt));
    }

    @Bean
    PropertyCustomizer localDateTimeSchema() {
        // LocalDateTime is sent without a UTC offset. Keep OffsetDateTime as RFC 3339 date-time.
        return (property, type) -> {
            if (type.getType() == LocalDateTime.class
                    || type.getType() instanceof JavaType javaType && javaType.hasRawClass(LocalDateTime.class)) {
                property.setFormat(null);
                property.setDescription("Ngày giờ Việt Nam (Asia/Ho_Chi_Minh), không kèm độ lệch múi giờ.");
                property.setExample("2026-08-01T09:00:00");
            }
            return property;
        };
    }

    @Bean
    OpenApiCustomizer apiSchemas() {
        // Add map schemas after Springdoc has copied the base document for the requested locale.
        return api -> {
            var components = api.getComponents();
            components.addSchemas("ApiError", new ObjectSchema()
                    .addProperty("success", new BooleanSchema().example(false))
                    .addProperty("message", new StringSchema().example("Dữ liệu không hợp lệ"))
                    .addProperty("errorCode", new StringSchema().description("Mã lỗi nghiệp vụ hoặc xác thực"))
                    .addProperty("errors", new MapSchema().additionalProperties(new StringSchema()))
                    .addProperty("timestamp", new StringSchema().description("Thời điểm theo giờ Việt Nam"))
                    .addProperty("path", new StringSchema().description("Đường dẫn của yêu cầu")));

            // Springdoc sees @Size(max = 10) but misses @NotEmpty on the basket.
            Schema<?> hold = components.getSchemas().get("HoldTicketRequest");
            if (hold != null) {
                hold.getProperties().get("items").setMinItems(1);
            }

            // The Jackson representation of Page.sort and Page.pageable.sort is a summary object.
            components.addSchemas("SortObject", new ObjectSchema()
                    .addProperty("sorted", new BooleanSchema())
                    .addProperty("unsorted", new BooleanSchema())
                    .addProperty("empty", new BooleanSchema()));
            for (Schema<?> schema : components.getSchemas().values()) {
                if (schema.getProperties() == null) {
                    continue;
                }
                Schema<?> sort = schema.getProperties().get("sort");
                if (sort != null && sort.getItems() != null
                        && "#/components/schemas/SortObject".equals(sort.getItems().get$ref())) {
                    schema.addProperty("sort", new Schema<>().$ref("#/components/schemas/SortObject"));
                }
            }
        };
    }

    @Bean
    OperationCustomizer controllerResponses() {
        return (operation, handler) -> {
            var status = handler.getMethodAnnotation(ApiStatus.class);
            var responses = operation.getResponses();
            if (status != null) {
                // Springdoc infers the DTO from ResponseEntity, but not status codes set inside a method.
                if (status.success() != 200) {
                    ApiResponse inferred = responses.remove("200");
                    if (status.success() == 201 && inferred != null) {
                        responses.addApiResponse("201", inferred.description("Tạo thành công"));
                    } else if (status.success() == 204) {
                        responses.addApiResponse("204", new ApiResponse().description("Thành công, không có nội dung"));
                    } else if (status.success() == 303) {
                        responses.addApiResponse("303", redirect());
                    }
                }
                for (int code : status.errors()) {
                    responses.addApiResponse(String.valueOf(code), errorResponse(code));
                }
            }
            if (operation.getRequestBody() != null) {
                responses.addApiResponse("415", errorResponse(415));
            }
            if (responses.entrySet().stream().anyMatch(entry -> entry.getKey().startsWith("2")
                    && entry.getValue().getContent() != null
                    && !entry.getValue().getContent().containsKey("application/pdf"))) {
                responses.addApiResponse("406", new ApiResponse().description("Không hỗ trợ định dạng phản hồi trong Accept"));
            }
            if (handler.hasMethodAnnotation(PreAuthorize.class)) {
                requireJwt(operation);
            }
            return operation;
        };
    }

    @Bean
    OpenApiCustomizer pathDocumentation() {
        return api -> api.getPaths().forEach((path, item) -> {
            // Public and admin category URLs share the same controller methods.
            if (path.startsWith("/api/admin/")) {
                item.readOperations().forEach(OpenApiConfig::requireJwt);
            }
            // The gateway sends a signed set of query parameters as a MultiValueMap.
            if (path.equals("/api/payments/vnpay/ipn") || path.equals("/api/payments/vnpay/return")) {
                Operation callback = item.getGet();
                for (String field : List.of("TmnCode", "TxnRef", "Amount", "ResponseCode",
                        "TransactionStatus", "TransactionNo", "SecureHash")) {
                    callback.addParametersItem(new QueryParameter().name("vnp_" + field)
                            .required(true).schema(new StringSchema()));
                }
                callback.addParametersItem(new QueryParameter().name("vnp_PayDate").schema(new StringSchema())
                        .description("Bắt buộc khi giao dịch thành công, theo định dạng yyyyMMddHHmmss."));
                if (path.endsWith("/return")) {
                    callback.getResponses().addApiResponse("303", redirect());
                }
            }
        });
    }

    private static void requireJwt(Operation operation) {
        operation.setSecurity(List.of(new SecurityRequirement().addList(BEARER)));
        ApiResponses responses = operation.getResponses();
        responses.putIfAbsent("401", new ApiResponse().description("Thiếu access token, token hết hạn hoặc tài khoản bị khóa"));
        responses.putIfAbsent("403", errorResponse(403).description(
                "Không đủ quyền hoặc không sở hữu tài nguyên. Spring Security có thể trả về nội dung trống."));
    }

    private static ApiResponse redirect() {
        return new ApiResponse().description("Chuyển trình duyệt về trang kết quả thanh toán")
                .addHeaderObject("Location", new Header().description("URL kết quả").schema(new StringSchema()));
    }

    private static ApiResponse errorResponse(int code) {
        String message = switch (code) {
            case 400 -> "Dữ liệu hoặc trạng thái yêu cầu không hợp lệ";
            case 401 -> "Thông tin đăng nhập hoặc refresh token không hợp lệ";
            case 403 -> "Tài khoản bị khóa hoặc chưa có vai trò hợp lệ";
            case 404 -> "Không tìm thấy tài nguyên";
            case 409 -> "Dữ liệu trùng hoặc xung đột trạng thái";
            case 415 -> "Kiểu nội dung yêu cầu không được hỗ trợ";
            case 502 -> "Dịch vụ bên ngoài trả về lỗi";
            case 503 -> "Dịch vụ tạm thời không khả dụng";
            case 504 -> "Quá thời gian chờ dịch vụ bên ngoài";
            default -> throw new IllegalArgumentException("Missing API error description for " + code);
        };
        return new ApiResponse().description(message).content(new Content().addMediaType("application/json",
                new MediaType().schema(new Schema<>().$ref("#/components/schemas/ApiError"))));
    }
}
