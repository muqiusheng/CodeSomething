package dev.codesomething.admin;

import dev.codesomething.api.ApiException;
import dev.codesomething.auth.AuthController;
import dev.codesomething.auth.AuthService;
import dev.codesomething.media.MediaService;
import dev.codesomething.storage.LearningDataSource;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.JdbcTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import tools.jackson.databind.json.JsonMapper;

@RestController
public class CommunityController {
    private static final Set<String> ANNOUNCEMENT_CATEGORIES = Set.of("feature", "notice", "maintenance", "exam");
    private static final Set<String> ANNOUNCEMENT_STATES = Set.of("draft", "published", "archived");
    private static final Set<String> FEEDBACK_CATEGORIES = Set.of("feature", "bug", "course", "chat");
    private static final Set<String> FEEDBACK_STATES = Set.of("pending", "reviewed", "planned", "replied", "closed");
    private static final String UNREFERENCED_IMAGE = """
        AND id NOT IN (
            SELECT image.value FROM site_announcements a, json_each(a.image_asset_ids) image
            WHERE image.type = 'text'
        )
        """;
    private static final String READ_UPSERT = """
        ON CONFLICT(user_id, announcement_id) DO UPDATE SET
            seen_updated_at = excluded.seen_updated_at, read_at = excluded.read_at
        """;
    private static final JsonMapper JSON = JsonMapper.builder().build();

    private final JdbcTemplate db;
    private final TransactionTemplate transactions;
    private final AuthService auth;
    private final MediaService media;

    public CommunityController(LearningDataSource storage, AuthService auth, MediaService media) {
        this.db = new JdbcTemplate(storage.primary());
        this.transactions = new TransactionTemplate(new JdbcTransactionManager(storage.primary()));
        this.auth = auth;
        this.media = media;
    }

    public record AnnouncementInput(String title, String content, String category, Boolean pinned, String status,
                                    List<String> imageIds) {}
    public record FeedbackCreate(String category, String title, String content) {}
    public record FeedbackReply(String status, String adminReply) {}
    public record Page(List<Map<String, Object>> items, int page, int size, int total) {}

    // --- Learner endpoints ---

    @GetMapping("/api/v1/announcements")
    List<Map<String, Object>> publishedAnnouncements(HttpServletRequest request) {
        var principal = AuthController.optionalPrincipal(request);
        String userId = principal == null ? null : principal.user().userId();
        var rows = db.queryForList("""
            SELECT a.id, a.title, a.content, a.category, a.pinned, a.published_at, a.created_at, a.updated_at,
                   a.image_asset_ids, coalesce(r.seen_updated_at = a.updated_at, 0) AS read
            FROM site_announcements a
            LEFT JOIN announcement_reads r ON r.announcement_id = a.id AND r.user_id = ?
            WHERE a.status = 'published'
            ORDER BY a.pinned DESC, coalesce(a.published_at, a.created_at) DESC, a.created_at DESC
            LIMIT 50
            """, userId);
        rows.forEach(row -> {
            row.put("read", ((Number) row.get("read")).intValue() != 0);
            announcementResponse(row);
        });
        return rows;
    }

    @PostMapping("/api/v1/announcements/{id}/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void readAnnouncement(@PathVariable String id, HttpServletRequest request) {
        int updated = db.update("""
            INSERT INTO announcement_reads(user_id, announcement_id, seen_updated_at, read_at)
            SELECT ?, id, updated_at, ? FROM site_announcements WHERE status = 'published' AND id = ?
            """ + READ_UPSERT, currentLearner(request).id(), Instant.now().toString(), id);
        if (updated == 0) throw announcementNotFound();
    }

    @PostMapping("/api/v1/announcements/read-all")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void readAllAnnouncements(HttpServletRequest request) {
        db.update("""
            INSERT INTO announcement_reads(user_id, announcement_id, seen_updated_at, read_at)
            SELECT ?, id, updated_at, ? FROM site_announcements WHERE status = 'published'
            """ + READ_UPSERT, currentLearner(request).id(), Instant.now().toString());
    }

    @GetMapping("/api/v1/feedback")
    List<Map<String, Object>> myFeedback(HttpServletRequest request) {
        var user = currentLearner(request);
        return db.queryForList("""
            SELECT id, category, title, content, status, admin_reply, replied_at, created_at, updated_at
            FROM learner_feedback
            WHERE user_id = ?
            ORDER BY created_at DESC
            LIMIT 100
            """, user.id());
    }

    @PostMapping("/api/v1/feedback")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> createFeedback(@RequestBody FeedbackCreate input, HttpServletRequest request) {
        var user = currentLearner(request);
        String category = Objects.toString(input.category(), "").strip();
        if (!FEEDBACK_CATEGORIES.contains(category)) {
            throw ApiException.invalid("category", "请选择有效的留言分类。");
        }
        String title = requireText(input.title(), "title", 120, "请填写留言标题（最多 120 字）。");
        String content = requireText(input.content(), "content", 2000, "请填写留言内容（最多 2000 字）。");
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        db.update("""
            INSERT INTO learner_feedback(id, user_id, username, category, title, content, status, admin_reply, replied_by, replied_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 'pending', '', NULL, NULL, ?, ?)
            """, id, user.id(), user.username(), category, title, content, now, now);
        return db.queryForMap("""
            SELECT id, category, title, content, status, admin_reply, replied_at, created_at, updated_at
            FROM learner_feedback WHERE id = ?
            """, id);
    }

    @DeleteMapping("/api/v1/feedback/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteOwnFeedback(@PathVariable String id, HttpServletRequest request) {
        var user = currentLearner(request);
        var rows = db.queryForList("SELECT user_id, status FROM learner_feedback WHERE id = ?", id);
        if (rows.isEmpty() || !user.id().equals(rows.getFirst().get("user_id"))) {
            throw new ApiException(HttpStatus.NOT_FOUND, "FEEDBACK_NOT_FOUND", "留言不存在。", Map.of());
        }
        if (!"pending".equals(rows.getFirst().get("status"))) {
            throw new ApiException(HttpStatus.CONFLICT, "FEEDBACK_ALREADY_HANDLED", "管理员已处理该留言，无法撤回。", Map.of());
        }
        db.update("DELETE FROM learner_feedback WHERE id = ? AND user_id = ?", id, user.id());
    }

    // --- Admin endpoints ---

    @GetMapping("/api/v1/admin/announcements")
    Page adminAnnouncements(@RequestParam(defaultValue = "") String status,
                            @RequestParam(defaultValue = "") String category,
                            @RequestParam(defaultValue = "") String keyword,
                            @RequestParam(defaultValue = "1") int page,
                            @RequestParam(defaultValue = "10") int size) {
        validatePage(page, size);
        String kw = keyword.strip();
        String where = """
            FROM site_announcements
            WHERE (? = '' OR status = ?)
              AND (? = '' OR category = ?)
              AND (? = '' OR instr(lower(title), lower(?)) > 0 OR instr(lower(content), lower(?)) > 0)
            """;
        int total = db.queryForObject("SELECT count(*) " + where, Integer.class,
            status, status, category, category, kw, kw, kw);
        var items = db.queryForList(
            "SELECT id, title, content, category, pinned, status, author_id, published_at, created_at, updated_at, image_asset_ids " + where
                + " ORDER BY pinned DESC, updated_at DESC, id LIMIT ? OFFSET ?",
            status, status, category, category, kw, kw, kw, size, (page - 1L) * size);
        items.forEach(CommunityController::announcementResponse);
        return new Page(items, page, size, total);
    }

    @PostMapping(value = "/api/v1/admin/announcements/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    MediaService.Asset uploadAnnouncementImage(@RequestPart("file") MultipartFile file, HttpServletRequest request) {
        var admin = AuthController.principal(request).user();
        var image = media.prepareAnnouncement(file);
        return transactions.execute(transaction -> {
            db.update("DELETE FROM media_assets WHERE kind = 'announcement' AND julianday(created_at) < julianday(?) "
                + UNREFERENCED_IMAGE, Instant.now().minus(1, ChronoUnit.DAYS).toString());
            var asset = media.save("announcement", admin.userId(), image);
            auth.audit(admin.userId(), "announcement_image_uploaded", "media_asset", asset.id(), "", request.getRemoteAddr());
            return asset;
        });
    }

    @PostMapping("/api/v1/admin/announcements")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String, Object> createAnnouncement(@RequestBody AnnouncementInput input, HttpServletRequest request) {
        var admin = AuthController.principal(request).user();
        String title = requireText(input.title(), "title", 120, "请填写公告标题（最多 120 字）。");
        String content = requireText(input.content(), "content", 4000, "请填写公告内容（最多 4000 字）。");
        String category = Objects.toString(input.category(), "feature").strip();
        if (!ANNOUNCEMENT_CATEGORIES.contains(category)) {
            throw ApiException.invalid("category", "请选择有效的公告分类。");
        }
        String status = Objects.toString(input.status(), "published").strip();
        if (!ANNOUNCEMENT_STATES.contains(status)) {
            throw ApiException.invalid("status", "请选择有效的公告状态。");
        }
        int pinned = Boolean.TRUE.equals(input.pinned()) ? 1 : 0;
        String id = UUID.randomUUID().toString();
        String now = Instant.now().toString();
        String publishedAt = "published".equals(status) ? now : null;
        return transactions.execute(transaction -> {
            var images = validateImageIds(input.imageIds());
            db.update("""
                INSERT INTO site_announcements(id, title, content, category, pinned, status, author_id,
                    published_at, created_at, updated_at, image_asset_ids)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, id, title, content, category, pinned, status, admin.userId(), publishedAt, now, now,
                JSON.writeValueAsString(images));
            auth.audit(admin.userId(), "announcement_created", "announcement", id, status + ":" + title, request.getRemoteAddr());
            return announcementResponse(requireAnnouncement(id));
        });
    }

    @PatchMapping("/api/v1/admin/announcements/{id}")
    Map<String, Object> updateAnnouncement(@PathVariable String id, @RequestBody AnnouncementInput input, HttpServletRequest request) {
        var admin = AuthController.principal(request).user();
        return transactions.execute(transaction -> updateAnnouncement(id, input, admin, request.getRemoteAddr()));
    }

    private Map<String, Object> updateAnnouncement(String id, AnnouncementInput input, AuthService.User admin, String ip) {
        var existing = requireAnnouncement(id);
        String title = input.title() != null ? requireText(input.title(), "title", 120, "请填写公告标题（最多 120 字）。") : (String) existing.get("title");
        String content = input.content() != null ? requireText(input.content(), "content", 4000, "请填写公告内容（最多 4000 字）。") : (String) existing.get("content");
        String category = input.category() != null ? input.category().strip() : (String) existing.get("category");
        if (!ANNOUNCEMENT_CATEGORIES.contains(category)) {
            throw ApiException.invalid("category", "请选择有效的公告分类。");
        }
        String status = input.status() != null ? input.status().strip() : (String) existing.get("status");
        if (!ANNOUNCEMENT_STATES.contains(status)) {
            throw ApiException.invalid("status", "请选择有效的公告状态。");
        }
        int pinned = input.pinned() != null ? (input.pinned() ? 1 : 0) : ((Number) existing.get("pinned")).intValue();
        Instant current = Instant.now();
        String now = current.toString();
        if (now.equals(existing.get("updated_at"))) now = current.plusNanos(1).toString();
        String publishedAt = (String) existing.get("published_at");
        if ("published".equals(status) && (publishedAt == null || publishedAt.isBlank())) {
            publishedAt = now;
        }
        var oldImages = imageIds(existing.get("image_asset_ids"));
        var newImages = input.imageIds() == null ? oldImages : validateImageIds(input.imageIds());
        db.update("""
            UPDATE site_announcements
            SET title = ?, content = ?, category = ?, pinned = ?, status = ?, published_at = ?, updated_at = ?, image_asset_ids = ?
            WHERE id = ?
            """, title, content, category, pinned, status, publishedAt, now, JSON.writeValueAsString(newImages), id);
        removeUnusedImages(oldImages.stream().filter(image -> !newImages.contains(image)).toList());
        auth.audit(admin.userId(), "announcement_updated", "announcement", id, status + ":" + title, ip);
        return announcementResponse(requireAnnouncement(id));
    }

    @DeleteMapping("/api/v1/admin/announcements/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteAnnouncement(@PathVariable String id, HttpServletRequest request) {
        var admin = AuthController.principal(request).user();
        transactions.executeWithoutResult(transaction -> {
            var existing = requireAnnouncement(id);
            db.update("DELETE FROM announcement_reads WHERE announcement_id = ?", id);
            db.update("DELETE FROM site_announcements WHERE id = ?", id);
            removeUnusedImages(imageIds(existing.get("image_asset_ids")));
            auth.audit(admin.userId(), "announcement_deleted", "announcement", id,
                Objects.toString(existing.get("title"), ""), request.getRemoteAddr());
        });
    }

    @GetMapping("/api/v1/admin/feedback")
    Map<String, Object> adminFeedback(@RequestParam(defaultValue = "") String status,
                                      @RequestParam(defaultValue = "") String category,
                                      @RequestParam(defaultValue = "") String keyword,
                                      @RequestParam(defaultValue = "1") int page,
                                      @RequestParam(defaultValue = "10") int size) {
        validatePage(page, size);
        String kw = keyword.strip();
        String where = """
            WHERE (? = '' OR f.status = ?)
              AND (? = '' OR f.category = ?)
              AND (? = '' OR instr(lower(f.username), lower(?)) > 0
                   OR instr(lower(f.title), lower(?)) > 0
                   OR instr(lower(f.content), lower(?)) > 0)
            """;
        int total = db.queryForObject("SELECT count(*) FROM learner_feedback f " + where, Integer.class,
            status, status, category, category, kw, kw, kw, kw);
        int pendingCount = db.queryForObject("SELECT count(*) FROM learner_feedback WHERE status = 'pending'", Integer.class);
        var items = db.queryForList("""
            SELECT f.id, f.user_id, f.username, f.category, f.title, f.content, f.status, f.admin_reply, f.replied_by,
                   f.replied_at, f.created_at, f.updated_at, u.avatar_asset_id
            FROM learner_feedback f LEFT JOIN users u ON u.id = f.user_id AND u.deleted_at IS NULL
            """ + where + " ORDER BY CASE WHEN f.status = 'pending' THEN 0 ELSE 1 END, f.created_at DESC, f.id LIMIT ? OFFSET ?",
            status, status, category, category, kw, kw, kw, kw, size, (page - 1L) * size);
        items.forEach(row -> row.put("avatarUrl", MediaService.url((String) row.remove("avatar_asset_id"))));
        var result = new LinkedHashMap<String, Object>();
        result.put("items", items);
        result.put("page", page);
        result.put("size", size);
        result.put("total", total);
        result.put("pendingCount", pendingCount);
        return result;
    }

    @PatchMapping("/api/v1/admin/feedback/{id}")
    Map<String, Object> replyFeedback(@PathVariable String id, @RequestBody FeedbackReply input, HttpServletRequest request) {
        var admin = AuthController.principal(request).user();
        var existing = requireFeedback(id);
        String reply = input.adminReply() != null ? input.adminReply().strip() : Objects.toString(existing.get("admin_reply"), "");
        if (reply.length() > 2000 || reply.indexOf(0) >= 0) {
            throw ApiException.invalid("adminReply", "回复内容最多 2000 字。");
        }
        String status = input.status() != null && !input.status().isBlank()
            ? input.status().strip()
            : (!reply.isEmpty() ? "replied" : (String) existing.get("status"));
        if (!FEEDBACK_STATES.contains(status)) {
            throw ApiException.invalid("status", "请选择有效的处理状态。");
        }
        String now = Instant.now().toString();
        String repliedBy = !reply.isEmpty() ? admin.username() : (String) existing.get("replied_by");
        String repliedAt = !reply.isEmpty() ? now : (String) existing.get("replied_at");
        db.update("""
            UPDATE learner_feedback
            SET status = ?, admin_reply = ?, replied_by = ?, replied_at = ?, updated_at = ?
            WHERE id = ?
            """, status, reply, repliedBy, repliedAt, now, id);
        auth.audit(admin.userId(), "feedback_replied", "feedback", id, status, request.getRemoteAddr());
        return requireFeedback(id);
    }

    @DeleteMapping("/api/v1/admin/feedback/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void deleteFeedback(@PathVariable String id, HttpServletRequest request) {
        var admin = AuthController.principal(request).user();
        var existing = requireFeedback(id);
        db.update("DELETE FROM learner_feedback WHERE id = ?", id);
        auth.audit(admin.userId(), "feedback_deleted", "feedback", id, Objects.toString(existing.get("username"), ""), request.getRemoteAddr());
    }

    private Map<String, Object> requireAnnouncement(String id) {
        var rows = db.queryForList("""
            SELECT id, title, content, category, pinned, status, author_id, published_at, created_at, updated_at, image_asset_ids
            FROM site_announcements WHERE id = ?
            """, id);
        if (rows.isEmpty()) throw announcementNotFound();
        return rows.getFirst();
    }

    private static ApiException announcementNotFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "ANNOUNCEMENT_NOT_FOUND", "公告不存在。", Map.of());
    }

    private List<String> validateImageIds(List<String> ids) {
        if (ids == null || ids.isEmpty()) return List.of();
        if (ids.size() > 4) throw ApiException.invalid("imageIds", "公告最多可添加 4 张图片。");
        var uniqueIds = new LinkedHashSet<>(ids);
        for (String id : uniqueIds) {
            if (!MediaService.validId(id) || !Boolean.TRUE.equals(db.queryForObject(
                "SELECT EXISTS(SELECT 1 FROM media_assets WHERE id = ? AND kind = 'announcement')", Boolean.class, id))) {
                throw ApiException.invalid("imageIds", "请选择已上传的公告图片。");
            }
        }
        return List.copyOf(uniqueIds);
    }

    private void removeUnusedImages(List<String> ids) {
        if (!ids.isEmpty()) {
            db.update("""
                DELETE FROM media_assets WHERE kind = 'announcement' AND id IN (SELECT value FROM json_each(?))
                """ + UNREFERENCED_IMAGE, JSON.writeValueAsString(ids));
        }
    }

    private static List<String> imageIds(Object encoded) {
        return List.of(JSON.readValue((String) encoded, String[].class));
    }

    private static Map<String, Object> announcementResponse(Map<String, Object> row) {
        var images = imageIds(row.remove("image_asset_ids")).stream()
            .map(id -> Map.of("id", id, "url", MediaService.url(id)))
            .toList();
        row.put("images", images);
        row.put("imageUrl", images.isEmpty() ? null : images.getFirst().get("url"));
        return row;
    }

    private Map<String, Object> requireFeedback(String id) {
        var rows = db.queryForList("""
            SELECT id, user_id, username, category, title, content, status, admin_reply, replied_by, replied_at, created_at, updated_at
            FROM learner_feedback WHERE id = ?
            """, id);
        if (rows.isEmpty()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "FEEDBACK_NOT_FOUND", "留言不存在。", Map.of());
        }
        return rows.getFirst();
    }

    private record LearnerIdentity(String id, String username) {}

    private LearnerIdentity currentLearner(HttpServletRequest request) {
        var principal = AuthController.optionalPrincipal(request);
        if (principal != null) {
            return new LearnerIdentity(principal.user().userId(), principal.user().username());
        }
        return new LearnerIdentity("local", "本机学习者");
    }

    private static void validatePage(int page, int size) {
        if (page < 1 || page > 1000 || size < 1 || size > 100) {
            throw ApiException.invalid("page", "分页参数无效。");
        }
    }

    private static String requireText(String value, String field, int max, String message) {
        if (value == null || value.isBlank() || value.strip().length() > max || value.indexOf(0) >= 0) {
            throw ApiException.invalid(field, message);
        }
        return value.strip();
    }
}
