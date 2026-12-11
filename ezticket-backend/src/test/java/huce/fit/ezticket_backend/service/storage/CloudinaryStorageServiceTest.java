package huce.fit.ezticket_backend.service.storage;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import huce.fit.ezticket_backend.dto.event.BannerUploadDto;
import huce.fit.ezticket_backend.entity.Event;
import huce.fit.ezticket_backend.entity.Organizer;
import huce.fit.ezticket_backend.exception.AuthException;
import huce.fit.ezticket_backend.repository.EventRepository;
import huce.fit.ezticket_backend.repository.OrganizerRepository;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.mock.web.MockMultipartFile;

class CloudinaryStorageServiceTest {

    @TempDir
    Path tempDir;

    @Test
    void uploadBanner_emptyFile_throwsAuthException() throws Exception {
        EventRepository events = mock(EventRepository.class);
        OrganizerRepository organizers = mock(OrganizerRepository.class);
        Path cacheFile = tempDir.resolve("cache.json");

        CloudinaryStorageService service = new CloudinaryStorageService(
                events, organizers, new ObjectMapper(), "", "", "", cacheFile.toString());

        MockMultipartFile empty = new MockMultipartFile("file", "a.png", "image/png", new byte[0]);
        assertThatThrownBy(() -> service.uploadBannerIfAbsent(empty))
                .isInstanceOf(AuthException.class)
                .hasMessageContaining("hợp lệ");
    }

    @Test
    void uploadBanner_nonImageFile_throwsAuthException() throws Exception {
        EventRepository events = mock(EventRepository.class);
        OrganizerRepository organizers = mock(OrganizerRepository.class);
        Path cacheFile = tempDir.resolve("cache.json");

        CloudinaryStorageService service = new CloudinaryStorageService(
                events, organizers, new ObjectMapper(), "", "", "", cacheFile.toString());
        MockMultipartFile pdf = new MockMultipartFile("file", "doc.pdf", "application/pdf", "abc".getBytes(StandardCharsets.UTF_8));
        assertThatThrownBy(() -> service.uploadBannerIfAbsent(pdf))
                .isInstanceOf(AuthException.class)
                .hasMessageContaining("JPG, PNG, WEBP");
    }

    @Test
    void uploadBanner_matchingDatabaseImage_returnsExistingUrl() throws Exception {
        EventRepository events = mock(EventRepository.class);
        OrganizerRepository organizers = mock(OrganizerRepository.class);
        Path cacheFile = tempDir.resolve("banner-cache.json");

        byte[] content = "fake-jpeg-bytes-for-concert-banner".getBytes(StandardCharsets.UTF_8);
        String sha256 = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        String expectedPublicId = "ticketbox_banners/img_" + sha256.substring(0, 32);
        String existingUrl = "https://res.cloudinary.com/dnomlcn3p/image/upload/v1780365181/" + expectedPublicId + ".jpg";

        when(events.findFirstByBannerUrlContaining(expectedPublicId))
                .thenReturn(Optional.of(Event.builder().bannerUrl(existingUrl).build()));

        CloudinaryStorageService service = new CloudinaryStorageService(
                events, organizers, new ObjectMapper(), "", "", "", cacheFile.toString());

        MockMultipartFile file = new MockMultipartFile("file", "concert.jpg", "image/jpeg", content);

        // Lần 1: khớp từ DB -> trả về link Cloudinary sẵn có (reused = true) và ghi cache
        BannerUploadDto first = service.uploadBannerIfAbsent(file);
        assertThat(first.isReused()).isTrue();
        assertThat(first.getUrl()).isEqualTo(existingUrl);
        assertThat(first.getPublicId()).isEqualTo(expectedPublicId);
        verify(events, times(1)).findFirstByBannerUrlContaining(expectedPublicId);
    }

    @Test
    void uploadBanner_previouslyUploadedImage_reusesCache() throws Exception {
        EventRepository events = mock(EventRepository.class);
        OrganizerRepository organizers = mock(OrganizerRepository.class);
        Path cacheFile = tempDir.resolve("banner-cache.json");

        byte[] content = "fake-jpeg-bytes-for-concert-banner".getBytes(StandardCharsets.UTF_8);
        String sha256 = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(content));
        String expectedPublicId = "ticketbox_banners/img_" + sha256.substring(0, 32);
        String existingUrl = "https://res.cloudinary.com/dnomlcn3p/image/upload/v1780365181/" + expectedPublicId + ".jpg";

        when(events.findFirstByBannerUrlContaining(expectedPublicId))
                .thenReturn(Optional.of(Event.builder().bannerUrl(existingUrl).build()));

        CloudinaryStorageService service = new CloudinaryStorageService(
                events, organizers, new ObjectMapper(), "", "", "", cacheFile.toString());

        MockMultipartFile file = new MockMultipartFile("file", "concert.jpg", "image/jpeg", content);
        service.uploadBannerIfAbsent(file);
        BannerUploadDto second = service.uploadBannerIfAbsent(file);
        assertThat(second.isReused()).isTrue();
        assertThat(second.getUrl()).isEqualTo(existingUrl);
        verify(events, times(1)).findFirstByBannerUrlContaining(anyString());
        verify(organizers, never()).findFirstByLogoUrlContaining(anyString());
    }

    @Test
    void uploadImage_legacyOrganizerMd5Cache_reusesLogoWithoutDatabaseLookup() throws Exception {
        EventRepository events = mock(EventRepository.class);
        OrganizerRepository organizers = mock(OrganizerRepository.class);
        ObjectMapper mapper = new ObjectMapper();
        Path cacheFile = tempDir.resolve("org-cache.json");

        byte[] logoBytes = "legacy-organizer-logo-png-bytes".getBytes(StandardCharsets.UTF_8);
        String md5 = HexFormat.of().formatHex(MessageDigest.getInstance("MD5").digest(logoBytes));
        String legacyCloudinaryUrl = "https://res.cloudinary.com/dnomlcn3p/image/upload/v1780365184/ticketbox_organizers/lxlpuye4akgwctrhtgpu.png";

        Files.writeString(
                cacheFile,
                mapper.writeValueAsString(Map.of("ticketbox_organizers:md5:" + md5, legacyCloudinaryUrl)),
                StandardCharsets.UTF_8
        );

        CloudinaryStorageService service = new CloudinaryStorageService(
                events, organizers, mapper, "", "", "", cacheFile.toString());

        MockMultipartFile file = new MockMultipartFile("file", "logo.png", "image/png", logoBytes);
        BannerUploadDto dto = service.uploadImageIfAbsent(file, CloudinaryStorageService.ORGANIZERS_FOLDER);

        assertThat(dto.isReused()).isTrue();
        assertThat(dto.getUrl()).isEqualTo(legacyCloudinaryUrl);
        assertThat(dto.getPublicId()).startsWith("ticketbox_organizers/img_");
        verify(events, never()).findFirstByBannerUrlContaining(anyString());
        verify(organizers, never()).findFirstByLogoUrlContaining(anyString());
    }

    @Test
    void uploadBanner_oversizedFile_throwsFileTooLarge() throws Exception {
        EventRepository events = mock(EventRepository.class);
        OrganizerRepository organizers = mock(OrganizerRepository.class);
        ObjectMapper mapper = new ObjectMapper();
        Path cacheFile = tempDir.resolve("corrupt-cache.json");
        CloudinaryStorageService service = new CloudinaryStorageService(
                events, organizers, mapper, "", "", "", cacheFile.toString());

        byte[] oversized = new byte[10 * 1024 * 1024 + 1];
        MockMultipartFile bigFile = new MockMultipartFile("file", "huge.jpg", "image/jpeg", oversized);
        assertThatThrownBy(() -> service.uploadBannerIfAbsent(bigFile))
                .isInstanceOf(AuthException.class)
                .hasFieldOrPropertyWithValue("errorCode", "FILE_TOO_LARGE");
    }

    @Test
    void uploadImage_corruptCacheAndUnknownFolder_reusesDatabaseBanner() throws Exception {
        EventRepository events = mock(EventRepository.class);
        OrganizerRepository organizers = mock(OrganizerRepository.class);
        ObjectMapper mapper = new ObjectMapper();
        Path cacheFile = tempDir.resolve("corrupt-cache.json");
        Files.writeString(cacheFile, "{not-valid-json", StandardCharsets.UTF_8);

        CloudinaryStorageService service = new CloudinaryStorageService(
                events, organizers, mapper, "", "", "", cacheFile.toString());

        byte[] orgBytes = "organizer-logo-from-db".getBytes(StandardCharsets.UTF_8);
        String sha256 = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(orgBytes));
        String hashId = "img_" + sha256.substring(0, 32);
        String bannerPublicId = CloudinaryStorageService.BANNERS_FOLDER + "/" + hashId;
        String orgPublicId = CloudinaryStorageService.ORGANIZERS_FOLDER + "/" + hashId;
        String bannerUrl = "https://res.cloudinary.com/dnomlcn3p/image/upload/v1/" + bannerPublicId + ".png";
        String orgUrl = "https://res.cloudinary.com/dnomlcn3p/image/upload/v1/" + orgPublicId + ".png";

        when(events.findFirstByBannerUrlContaining(bannerPublicId))
                .thenReturn(Optional.of(Event.builder().bannerUrl(bannerUrl).build()));
        MockMultipartFile validOrg = new MockMultipartFile("file", "org.png", "image/png", orgBytes);
        BannerUploadDto result = service.uploadImageIfAbsent(validOrg, "unknown_folder");
        assertThat(result.getPublicId()).isEqualTo(bannerPublicId);
        assertThat(result.getUrl()).isEqualTo(bannerUrl);
    }

    @Test
    void uploadImage_corruptCacheAndMatchingOrganizer_reusesDatabaseLogo() throws Exception {
        EventRepository events = mock(EventRepository.class);
        OrganizerRepository organizers = mock(OrganizerRepository.class);
        ObjectMapper mapper = new ObjectMapper();
        Path cacheFile = tempDir.resolve("corrupt-cache.json");
        Files.writeString(cacheFile, "{not-valid-json", StandardCharsets.UTF_8);

        CloudinaryStorageService service = new CloudinaryStorageService(
                events, organizers, mapper, "", "", "", cacheFile.toString());

        byte[] orgBytes = "organizer-logo-from-db".getBytes(StandardCharsets.UTF_8);
        String sha256 = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(orgBytes));
        String hashId = "img_" + sha256.substring(0, 32);
        String bannerPublicId = CloudinaryStorageService.BANNERS_FOLDER + "/" + hashId;
        String orgPublicId = CloudinaryStorageService.ORGANIZERS_FOLDER + "/" + hashId;
        String bannerUrl = "https://res.cloudinary.com/dnomlcn3p/image/upload/v1/" + bannerPublicId + ".png";
        String orgUrl = "https://res.cloudinary.com/dnomlcn3p/image/upload/v1/" + orgPublicId + ".png";

        when(events.findFirstByBannerUrlContaining(bannerPublicId))
                .thenReturn(Optional.of(Event.builder().bannerUrl(bannerUrl).build()));
        when(events.findFirstByBannerUrlContaining(orgPublicId)).thenReturn(Optional.empty());
        when(organizers.findFirstByLogoUrlContaining(orgPublicId))
                .thenReturn(Optional.of(Organizer.builder().logoUrl(orgUrl).build()));
        MockMultipartFile validOrg = new MockMultipartFile("file", "org.png", "image/png", orgBytes);
        BannerUploadDto matchedOrg = service.uploadImageIfAbsent(validOrg, CloudinaryStorageService.ORGANIZERS_FOLDER);
        assertThat(matchedOrg.isReused()).isTrue();
        assertThat(matchedOrg.getUrl()).isEqualTo(orgUrl);
    }
}
