package huce.fit.ezticket_backend.service.storage;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.dto.event.BannerUploadDto;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Organizer;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.OrganizerRepository;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Hạ tầng lưu trữ ảnh lên Cloudinary vào đúng thư mục ticketbox_banners / ticketbox_organizers
 * có chống trùng lặp (Deduplication theo SHA-256):
 * 1) Tính mã băm SHA-256 của nội dung file ảnh -> định danh cố định public_id theo nội dung ảnh.
 * 2) Kiểm tra cache cục bộ & các link đã có trong bảng events / organizers: nếu đã tồn tại thì dùng lại ngay link Cloudinary.
 * 3) Khi gọi Cloudinary Upload API, truyền overwrite=false & unique_filename=false: nếu ảnh đã tồn tại trên Cloudinary,
 *    Cloudinary không lưu bản sao mới mà trả về ngay secure_url hiện có (existing=true).
 */
@Slf4j
@Service
public class CloudinaryStorageService {

    public static final String BANNERS_FOLDER = "ticketbox_banners";
    public static final String ORGANIZERS_FOLDER = "ticketbox_organizers";

    private static final Set<String> ALLOWED_FOLDERS = Set.of(BANNERS_FOLDER, ORGANIZERS_FOLDER);
    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
            "image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"
    );
    private static final long MAX_BYTES = 10L * 1024L * 1024L;

    private final EventRepository eventRepository;
    private final OrganizerRepository organizerRepository;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;
    private final Path cacheFilePath;
    private final Map<String, String> cacheKeyToUrl = new ConcurrentHashMap<>();
    private final Set<String> syncedRemoteFolders = ConcurrentHashMap.newKeySet();

    private final String envCloudName;
    private final String envApiKey;
    private final String envApiSecret;

    public CloudinaryStorageService(
            EventRepository eventRepository,
            OrganizerRepository organizerRepository,
            ObjectMapper objectMapper,
            @Value("${cloudinary.cloud-name:}") String envCloudName,
            @Value("${cloudinary.api-key:}") String envApiKey,
            @Value("${cloudinary.api-secret:}") String envApiSecret,
            @Value("${cloudinary.cache-file:./storage/cloudinary-banner-cache.json}") String cacheFile) {
        this.eventRepository = eventRepository;
        this.organizerRepository = organizerRepository;
        this.objectMapper = objectMapper;
        this.envCloudName = envCloudName != null ? envCloudName.trim() : "";
        this.envApiKey = envApiKey != null ? envApiKey.trim() : "";
        this.envApiSecret = envApiSecret != null ? envApiSecret.trim() : "";
        this.cacheFilePath = Path.of(cacheFile);
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
        loadLocalCache();
    }

    public BannerUploadDto uploadBannerIfAbsent(MultipartFile file) {
        return uploadImageIfAbsent(file, BANNERS_FOLDER);
    }

    public BannerUploadDto uploadImageIfAbsent(MultipartFile file, String requestedFolder) {
        if (file == null || file.isEmpty()) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "EMPTY_FILE", "Vui lòng chọn tệp hình ảnh hợp lệ.");
        }
        if (file.getSize() > MAX_BYTES) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "FILE_TOO_LARGE", "Kích thước ảnh tối đa là 10MB.");
        }
        String contentType = file.getContentType() != null ? file.getContentType().toLowerCase() : "";
        if (!ALLOWED_MIME_TYPES.contains(contentType)) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "INVALID_FILE_TYPE", "Chỉ chấp nhận định dạng ảnh JPG, PNG, WEBP hoặc GIF.");
        }

        String folder = (requestedFolder != null && ALLOWED_FOLDERS.contains(requestedFolder.trim()))
                ? requestedFolder.trim()
                : BANNERS_FOLDER;

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new AuthException(HttpStatus.BAD_REQUEST, "FILE_READ_ERROR", "Không thể đọc dữ liệu tệp ảnh.");
        }

        String sha256 = sha256Hex(bytes);
        String md5 = md5Hex(bytes);
        String publicId = "img_" + sha256.substring(0, 32);
        String fullPublicId = folder + "/" + publicId;
        String shaCacheKey = folder + ":" + sha256;
        String md5CacheKey = folder + ":md5:" + md5;

        // 1. Kiểm tra cache cục bộ theo mã băm SHA-256 hoặc MD5 (etag)
        String cachedUrl = lookupCachedUrl(shaCacheKey, md5CacheKey, sha256);
        if (cachedUrl != null) {
            return BannerUploadDto.builder()
                    .url(cachedUrl)
                    .publicId(fullPublicId)
                    .reused(true)
                    .build();
        }

        // 2. Kiểm tra các link Cloudinary đã lưu trong bảng events / organizers
        String dbExistingUrl = findExistingUrlInDatabase(fullPublicId);
        if (dbExistingUrl != null) {
            rememberUrls(dbExistingUrl, shaCacheKey, md5CacheKey);
            return BannerUploadDto.builder()
                    .url(dbExistingUrl)
                    .publicId(fullPublicId)
                    .reused(true)
                    .build();
        }

        // 3. Nạp thông tin xác thực Cloudinary (từ .env hoặc importDataTicketBox/cloudinary-config.json)
        CloudinaryCredentials creds = resolveCredentials();
        if (creds == null) {
            throw new AuthException(HttpStatus.SERVICE_UNAVAILABLE, "CLOUDINARY_NOT_CONFIGURED",
                    "Chưa cấu hình tài khoản Cloudinary (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET).");
        }

        // 4. Đồng bộ danh mục etag (MD5) của các ảnh đã có sẵn trên Cloudinary trong thư mục này (tối đa 1 lần/thư mục)
        syncRemoteFolderEtagsOnce(folder, creds);
        String remoteMatchedUrl = lookupCachedUrl(shaCacheKey, md5CacheKey, sha256);
        if (remoteMatchedUrl != null) {
            rememberUrls(remoteMatchedUrl, shaCacheKey, md5CacheKey);
            return BannerUploadDto.builder()
                    .url(remoteMatchedUrl)
                    .publicId(fullPublicId)
                    .reused(true)
                    .build();
        }

        // 5. Gọi Cloudinary Upload API với overwrite=false & unique_filename=false:
        //    Nếu ảnh có cùng public_id đã nằm trên Cloudinary, Cloudinary KHÔNG upload trùng mà trả ngay link cũ (existing=true).
        long timestamp = System.currentTimeMillis() / 1000L;
        TreeMap<String, String> signedParams = new TreeMap<>();
        signedParams.put("folder", folder);
        signedParams.put("overwrite", "false");
        signedParams.put("public_id", publicId);
        signedParams.put("timestamp", String.valueOf(timestamp));
        signedParams.put("unique_filename", "false");

        String signature = signParams(signedParams, creds.apiSecret());
        String filename = file.getOriginalFilename() != null && !file.getOriginalFilename().isBlank()
                ? file.getOriginalFilename().replaceAll("[^a-zA-Z0-9._-]", "_")
                : publicId + ".jpg";

        try {
            String boundary = "----EzTicketBoundary" + UUID.randomUUID().toString().replace("-", "");
            byte[] multipartBody = buildMultipartBody(boundary, signedParams, creds.apiKey(), signature, filename, contentType, bytes);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.cloudinary.com/v1_1/" + creds.cloudName() + "/image/upload"))
                    .timeout(Duration.ofSeconds(25))
                    .header("Content-Type", "multipart/form-data; boundary=" + boundary)
                    .POST(HttpRequest.BodyPublishers.ofByteArray(multipartBody))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Cloudinary upload failed with HTTP {}", response.statusCode());
                throw new AuthException(HttpStatus.BAD_GATEWAY, "CLOUDINARY_UPLOAD_FAILED",
                        "Tải ảnh lên Cloudinary thất bại (HTTP " + response.statusCode() + ").");
            }

            JsonNode json = objectMapper.readTree(response.body());
            String secureUrl = json.path("secure_url").asText("");
            boolean existingOnCloudinary = json.path("existing").asBoolean(false);
            String returnedEtag = json.path("etag").asText("").trim().toLowerCase();
            if (secureUrl.isBlank()) {
                throw new AuthException(HttpStatus.BAD_GATEWAY, "CLOUDINARY_INVALID_RESPONSE",
                        "Cloudinary không trả về đường dẫn secure_url hợp lệ.");
            }

            if (!returnedEtag.isBlank() && !returnedEtag.equals(md5)) {
                rememberUrls(secureUrl, shaCacheKey, md5CacheKey, folder + ":md5:" + returnedEtag);
            } else {
                rememberUrls(secureUrl, shaCacheKey, md5CacheKey);
            }
            return BannerUploadDto.builder()
                    .url(secureUrl)
                    .publicId(json.path("public_id").asText(fullPublicId))
                    .reused(existingOnCloudinary)
                    .build();
        } catch (AuthException ex) {
            throw ex;
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
            throw new AuthException(HttpStatus.GATEWAY_TIMEOUT, "CLOUDINARY_INTERRUPTED", "Quá trình tải ảnh lên Cloudinary bị gián đoạn.");
        } catch (Exception ex) {
            log.warn("Loi ket noi Cloudinary: {}", ex.getMessage());
            throw new AuthException(HttpStatus.BAD_GATEWAY, "CLOUDINARY_ERROR", "Không thể kết nối tới Cloudinary để tải ảnh lên.");
        }
    }

    private String lookupCachedUrl(String... keys) {
        for (String key : keys) {
            String url = cacheKeyToUrl.get(key);
            if (url != null && url.startsWith("https://res.cloudinary.com/")) {
                return url;
            }
        }
        return null;
    }

    private void syncRemoteFolderEtagsOnce(String folder, CloudinaryCredentials creds) {
        if (!syncedRemoteFolders.add(folder)) {
            return;
        }
        try {
            String basicAuth = Base64.getEncoder().encodeToString(
                    (creds.apiKey() + ":" + creds.apiSecret()).getBytes(StandardCharsets.UTF_8));
            String body = objectMapper.writeValueAsString(Map.of(
                    "expression", "folder=" + folder,
                    "max_results", 500
            ));
            HttpRequest req = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.cloudinary.com/v1_1/" + creds.cloudName() + "/resources/search"))
                    .timeout(Duration.ofSeconds(6))
                    .header("Authorization", "Basic " + basicAuth)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8))
                    .build();
            HttpResponse<String> resp = httpClient.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
            if (resp.statusCode() >= 200 && resp.statusCode() < 300) {
                JsonNode root = objectMapper.readTree(resp.body());
                JsonNode resources = root.path("resources");
                boolean added = false;
                if (resources.isArray()) {
                    for (JsonNode item : resources) {
                        String etag = item.path("etag").asText("").trim().toLowerCase();
                        String secureUrl = item.path("secure_url").asText("").trim();
                        if (!etag.isBlank() && secureUrl.startsWith("https://res.cloudinary.com/")) {
                            cacheKeyToUrl.putIfAbsent(folder + ":md5:" + etag, secureUrl);
                            added = true;
                        }
                    }
                }
                if (added) {
                    persistCacheQuietly();
                }
            }
        } catch (InterruptedException ex) {
            Thread.currentThread().interrupt();
        } catch (Exception ex) {
            log.debug("Bo qua dong bo etag thu muc Cloudinary {}: {}", folder, ex.getMessage());
        }
    }

    private String findExistingUrlInDatabase(String fullPublicId) {
        String eventMatch = eventRepository.findFirstByBannerUrlContaining(fullPublicId)
                .map(Event::getBannerUrl)
                .orElse(null);
        if (eventMatch != null) return eventMatch;

        return organizerRepository.findFirstByLogoUrlContaining(fullPublicId)
                .map(Organizer::getLogoUrl)
                .orElse(null);
    }

    private CloudinaryCredentials resolveCredentials() {
        if (!envCloudName.isBlank() && !envApiKey.isBlank() && !envApiSecret.isBlank()) {
            return new CloudinaryCredentials(envCloudName, envApiKey, envApiSecret);
        }
        Path[] candidates = new Path[]{
                Path.of("importDataTicketBox", "cloudinary-config.json"),
                Path.of("..", "importDataTicketBox", "cloudinary-config.json")
        };
        for (Path p : candidates) {
            if (Files.isRegularFile(p)) {
                try {
                    JsonNode node = objectMapper.readTree(Files.readString(p, StandardCharsets.UTF_8));
                    String cloudName = node.path("cloud_name").asText("").trim();
                    String apiKey = node.path("api_key").asText("").trim();
                    String apiSecret = node.path("api_secret").asText("").trim();
                    if (!cloudName.isBlank() && !"YOUR_CLOUD_NAME".equals(cloudName) && !apiKey.isBlank() && !apiSecret.isBlank()) {
                        return new CloudinaryCredentials(cloudName, apiKey, apiSecret);
                    }
                } catch (Exception e) {
                    log.warn("Khong doc duoc file cau hinh Cloudinary tai {}: {}", p, e.getMessage());
                }
            }
        }
        return null;
    }

    private void loadLocalCache() {
        if (!Files.isRegularFile(cacheFilePath)) return;
        try {
            Map<String, String> loaded = objectMapper.readValue(
                    Files.readString(cacheFilePath, StandardCharsets.UTF_8),
                    new TypeReference<Map<String, String>>() {}
            );
            if (loaded != null) {
                cacheKeyToUrl.putAll(loaded);
            }
        } catch (Exception e) {
            log.warn("Bo qua cache Cloudinary cu do khong doc duoc: {}", e.getMessage());
        }
    }

    private synchronized void rememberUrls(String secureUrl, String... cacheKeys) {
        for (String key : cacheKeys) {
            if (key != null && !key.isBlank()) {
                cacheKeyToUrl.put(key, secureUrl);
            }
        }
        persistCacheQuietly();
    }

    private synchronized void persistCacheQuietly() {
        try {
            if (cacheFilePath.getParent() != null) {
                Files.createDirectories(cacheFilePath.getParent());
            }
            Files.writeString(
                    cacheFilePath,
                    objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(cacheKeyToUrl),
                    StandardCharsets.UTF_8
            );
        } catch (Exception e) {
            log.warn("Khong luu duoc cache Cloudinary xuong dia: {}", e.getMessage());
        }
    }

    private static String sha256Hex(byte[] data) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(data));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private static String md5Hex(byte[] data) {
        try {
            MessageDigest md = MessageDigest.getInstance("MD5");
            return HexFormat.of().formatHex(md.digest(data));
        } catch (Exception e) {
            throw new IllegalStateException("MD5 unavailable", e);
        }
    }

    private static String signParams(TreeMap<String, String> params, String apiSecret) {
        StringBuilder sb = new StringBuilder();
        for (Map.Entry<String, String> entry : params.entrySet()) {
            if (sb.length() > 0) sb.append('&');
            sb.append(entry.getKey()).append('=').append(entry.getValue());
        }
        sb.append(apiSecret);
        try {
            MessageDigest sha1 = MessageDigest.getInstance("SHA-1");
            return HexFormat.of().formatHex(sha1.digest(sb.toString().getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-1 unavailable", e);
        }
    }

    private static byte[] buildMultipartBody(
            String boundary,
            TreeMap<String, String> params,
            String apiKey,
            String signature,
            String filename,
            String contentType,
            byte[] fileBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream(fileBytes.length + 1024);
        for (Map.Entry<String, String> entry : params.entrySet()) {
            writeField(out, boundary, entry.getKey(), entry.getValue());
        }
        writeField(out, boundary, "api_key", apiKey);
        writeField(out, boundary, "signature", signature);

        out.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("Content-Disposition: form-data; name=\"file\"; filename=\"" + filename + "\"\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("Content-Type: " + contentType + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(fileBytes);
        out.write("\r\n".getBytes(StandardCharsets.UTF_8));
        out.write(("--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));
        return out.toByteArray();
    }

    private static void writeField(ByteArrayOutputStream out, String boundary, String name, String value) throws IOException {
        out.write(("--" + boundary + "\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(("Content-Disposition: form-data; name=\"" + name + "\"\r\n\r\n").getBytes(StandardCharsets.UTF_8));
        out.write(value.getBytes(StandardCharsets.UTF_8));
        out.write("\r\n".getBytes(StandardCharsets.UTF_8));
    }

    private record CloudinaryCredentials(String cloudName, String apiKey, String apiSecret) {}
}
