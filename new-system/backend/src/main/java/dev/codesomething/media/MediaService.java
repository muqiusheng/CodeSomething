package dev.codesomething.media;

import dev.codesomething.api.ApiException;
import dev.codesomething.storage.LearningDataSource;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

@Service
public class MediaService {
    private static final String PREFIX = "/api/v1/media/";
    private static final Pattern ID = Pattern.compile("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    private static final Set<String> TYPES = Set.of("image/png", "image/jpeg", "image/webp", "image/gif");
    private final JdbcTemplate db;

    public MediaService(LearningDataSource storage) {
        db = new JdbcTemplate(storage.primary());
    }

    public record Asset(String id, String url, String contentType, int size) {}
    public record Image(String contentType, byte[] data) {}
    record Metadata(String contentType, int size, String sha256) {}

    public static String url(String id) {
        return id == null || id.isEmpty() ? null : PREFIX + id;
    }

    public static boolean validId(String id) {
        return id != null && ID.matcher(id).matches();
    }

    public Image prepareAvatar(MultipartFile file) {
        return ImageUploads.prepare(file, true);
    }

    public Image prepareAnnouncement(MultipartFile file) {
        return ImageUploads.prepare(file, false);
    }

    public Asset save(String kind, String owner, Image image) {
        String id = UUID.randomUUID().toString();
        byte[] data = image.data();
        db.update("""
            INSERT INTO media_assets(id, kind, owner_id, content_type, bytes_size, sha256, data, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """, id, kind, owner, image.contentType(), data.length, sha256(data), data, Instant.now().toString());
        return new Asset(id, url(id), image.contentType(), data.length);
    }

    Metadata metadata(String id) {
        if (!validId(id)) throw notFound();
        return db.query("SELECT content_type, bytes_size, sha256 FROM media_assets WHERE id = ?",
            (row, i) -> new Metadata(row.getString(1), row.getInt(2), row.getString(3)), id)
            .stream().filter(meta -> TYPES.contains(meta.contentType())).findFirst().orElseThrow(MediaService::notFound);
    }

    byte[] data(String id, String sha256) {
        return db.query("SELECT data FROM media_assets WHERE id = ? AND sha256 = ?",
            (row, i) -> row.getBytes(1), id, sha256).stream().findFirst().orElseThrow(MediaService::notFound);
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "MEDIA_NOT_FOUND", "图片不存在。", Map.of());
    }

    private static String sha256(byte[] data) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(data));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
