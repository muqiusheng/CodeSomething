package dev.codesomething;

import java.net.URI;
import java.net.http.*;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;

class PublicAccessTest {
    @Test void managedListsDefaultToTenAndAcceptExplicitPageSizes() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            var db = app.getBean(dev.codesomething.storage.LearningDataSource.class).learning("admin");
            db.update("""
                WITH RECURSIVE fixtures(number) AS (SELECT 1 UNION ALL SELECT number+1 FROM fixtures WHERE number<24)
                INSERT INTO users(id,username,password_hash,role,status,created_at,updated_at)
                SELECT 'page-' || number,'page-' || number,'fixture','ROLE_STUDENT','active',?,? FROM fixtures
                """, java.time.Instant.now().toString(), java.time.Instant.now().toString());
            for (String list : java.util.List.of("users", "jobs", "audit", "school/labs", "school/exams", "announcements", "feedback", "questions")) {
                String route = "/admin/" + list;
                String pageKey = switch (list) {
                    case "school/labs" -> "progress";
                    case "school/exams" -> "attempts";
                    default -> null;
                };
                for (int size : new int[]{10, 20, 50}) {
                    var body = adminJson(app, route + (size == 10 ? "" : "?size=" + size), admin);
                    var page = pageKey == null ? body : body.path(pageKey);
                    assertEquals(size, page.path("size").asInt(), route);
                    if ("users".equals(list)) assertEquals(Math.min(size, 25), page.path("items").size());
                }
                for (int invalid : new int[]{0, 101})
                    assertError(400, "INVALID_REQUEST", request(app, "GET", route + "?size=" + invalid, null, admin, null));
            }
        }
    }

    @Test void adminOverviewAddsOperationalCountsWithoutChangingLegacyTotals() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            assertTrue(adminJson(app, "/admin/analytics/overview", admin).path("jobsSummary").path("last7DaysPassRate").isNull());
            var db = app.getBean(dev.codesomething.storage.LearningDataSource.class).learning("admin");
            var now = java.time.Instant.now();
            var days = java.time.temporal.ChronoUnit.DAYS;
            String old = now.minus(9, days).toString();
            String today = now.toString();
            for (var name : java.util.List.of("inactive", "active", "disabled", "new", "lab", "deleted")) {
                String created = "new".equals(name) ? today : old;
                String state = "disabled".equals(name) ? "disabled" : "active";
                db.update("""
                    INSERT INTO users(id,username,password_hash,role,status,created_at,updated_at,email_verified_at,completed_count,deleted_at)
                    VALUES(?,?,'fixture','ROLE_STUDENT',?,?,?,?,?,?)
                    """, name, name, state, created, created, "active".equals(name) ? today : null,
                    "active".equals(name) ? 1 : 0, "deleted".equals(name) ? today : null);
            }
            db.update("INSERT INTO user_activity_hourly VALUES('active',?)", now.truncatedTo(java.time.temporal.ChronoUnit.HOURS).toString());
            db.update("INSERT INTO admin_school_lab_activity VALUES('lab','lab-event','database-systems','lab-03-single-query','grade',1,?)", old);
            var fixtures = java.util.List.of(
                new String[]{"passed", "stage-a", today},
                new String[]{"business_error", "stage-a", today},
                new String[]{"environment_error", "stage-b", today},
                new String[]{"queued", "stage-b", now.minus(2, days).toString()},
                new String[]{"compile_error", "stage-a", old},
                new String[]{"timed_out", "stage-b", now.minus(33, days).toString()});
            int job = 0;
            for (var fixture : fixtures) {
                db.update("""
                    INSERT INTO admin_job_index(user_id,kind,id,submission_id,course_id,stage_id,status,created_at)
                    VALUES('active','java',?,'same-submission','http-json-basics',?,?,?)
                    """, "overview-job-" + job++, fixture[1], fixture[0], fixture[2]);
            }
            db.update("INSERT INTO admin_submission_index VALUES('active','java','same-submission',?)", today);
            for (int index = 0; index < 7; index++) {
                db.update("""
                    INSERT INTO learner_feedback(id,user_id,username,category,title,content,status,created_at,updated_at)
                    VALUES(?,'active','active','feature',?,'test',?,?,?)
                    """, "feedback-" + index, "Feedback " + index, index < 6 ? "pending" : "reviewed",
                    now.minusSeconds(120 - index * 10L).toString(), today);
            }
            var overview = adminJson(app, "/admin/analytics/overview", admin);
            assertEquals(5, overview.path("registered").asInt());
            assertEquals(1, overview.path("submissions").asInt());
            assertEquals(1, overview.path("passed").asInt());
            assertEquals(3, overview.path("graded").asInt());
            assertEquals(1, overview.path("pending").asInt());
            assertEquals(1.0 / 3, overview.path("passRate").asDouble());
            assertEquals(1, overview.path("errors").path("timed_out").asInt());
            assertEquals(6, overview.path("pendingFeedback").asInt());
            var users = overview.path("usersSummary");
            assertEquals(3, users.path("unverified").asInt());
            assertEquals(1, users.path("disabled").asInt());
            assertEquals(2, users.path("inactive7Days").asInt());
            assertEquals(2, users.path("startedLearners").asInt());
            var jobs = overview.path("jobsSummary");
            assertEquals(3, jobs.path("todaySubmitted").asInt());
            assertEquals(4, jobs.path("last7DaysSubmitted").asInt());
            assertEquals(1, jobs.path("last7DaysPassed").asInt());
            assertEquals(2, jobs.path("last7DaysGraded").asInt());
            assertEquals(0.5, jobs.path("last7DaysPassRate").asDouble());
            assertEquals(2, jobs.path("last24hErrors").asInt());
            var stage = jobs.path("topFailedStages").get(0);
            assertEquals("http-json-basics", stage.path("courseId").asText());
            assertEquals("stage-a", stage.path("stageId").asText());
            assertEquals(2, stage.path("failedCount").asInt());
            assertEquals(3, stage.path("totalCount").asInt());
            var queue = overview.path("actionQueue");
            assertEquals(6, queue.path("pendingFeedback").asInt());
            assertEquals(1, queue.path("pendingJobs").asInt());
            assertEquals(3, queue.path("unverifiedUsers").asInt());
            assertEquals(2, queue.path("recentFailedJobs24h").asInt());
            var feedback = queue.path("recentPendingFeedback");
            assertEquals(5, feedback.size());
            assertEquals("feedback-5", feedback.get(0).path("id").asText());
            assertEquals("active", feedback.get(0).path("username").asText());
            assertEquals("feature", feedback.get(0).path("category").asText());
            assertEquals("Feedback 5", feedback.get(0).path("title").asText());
            assertTrue(feedback.get(0).hasNonNull("created_at"));
        }
    }

    @Test void mediaAvatarLifecycleAndPublicCaching() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            var registered = register(app, "media-student");
            String student = token(registered);
            var initial = json.readTree(registered.body());
            String owner = initial.path("userId").asText();
            assertTrue(initial.path("avatarUrl").isNull());
            String route = "/api/v1/auth/avatar";
            var png = image("png");
            assertError(401, "AUTH_REQUIRED", upload(app, route, png, null));
            assertError(400, "INVALID_REQUEST", upload(app, route, "<svg/>".getBytes(java.nio.charset.StandardCharsets.UTF_8), student));
            assertError(400, "INVALID_REQUEST", upload(app, route, java.util.Arrays.copyOf(png, 32), student));
            assertError(413, "FILE_TOO_LARGE", upload(app, route, new byte[2 * 1024 * 1024 + 1], student));
            assertError(413, "FILE_TOO_LARGE", upload(app, route, new byte[6 * 1024 * 1024 + 1], student));
            var created = upload(app, route, png, student);
            assertEquals(200, created.statusCode(), created.body());
            String first = json.readTree(created.body()).path("avatarUrl").asText();
            var publicImage = binaryRequest(app, "GET", first, null);
            assertEquals(200, publicImage.statusCode());
            assertEquals("image/png", publicImage.headers().firstValue("Content-Type").orElseThrow());
            assertEquals("nosniff", publicImage.headers().firstValue("X-Content-Type-Options").orElseThrow());
            assertEquals("default-src 'none'; sandbox", publicImage.headers().firstValue("Content-Security-Policy").orElseThrow());
            assertEquals("public, max-age=31536000, immutable", publicImage.headers().firstValue("Cache-Control").orElseThrow());
            String hash = java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(publicImage.body()));
            assertEquals("\"" + hash + "\"", publicImage.headers().firstValue("ETag").orElseThrow());
            var cropped = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(publicImage.body()));
            assertEquals(256, cropped.getWidth());
            assertEquals(256, cropped.getHeight());
            var head = binaryRequest(app, "HEAD", first, null);
            assertEquals(200, head.statusCode());
            assertEquals(0, head.body().length);
            assertEquals(publicImage.body().length, head.headers().firstValueAsLong("Content-Length").orElseThrow());
            assertEquals(304, binaryRequest(app, "GET", first, "\"different\", W/\"" + hash + "\"").statusCode());
            assertEquals(405, binaryRequest(app, "POST", first, null).statusCode());
            assertError(404, "MEDIA_NOT_FOUND", request(app, "GET", "/api/v1/media/bad-id", null, null, null));
            assertEquals(first, adminJson(app, "/auth/me", student).path("avatarUrl").asText());
            assertEquals(first, json.readTree(login(app, "media-student", "Acceptance-Student-92").body()).path("avatarUrl").asText());
            assertEquals(first, adminJson(app, "/admin/users?keyword=media-student", admin).path("items").get(0).path("avatarUrl").asText());
            assertEquals(first, adminJson(app, "/admin/users/" + owner, admin).path("account").path("avatarUrl").asText());
            assertEquals(201, request(app, "POST", "/api/v1/feedback", """
                {"category":"feature","title":"Avatar test","content":"Feedback retains a profile reference"}
                """, student, null).statusCode());
            var db = app.getBean(dev.codesomething.storage.LearningDataSource.class).learning("admin");
            db.update("""
                INSERT INTO admin_job_index(user_id,kind,id,submission_id,course_id,stage_id,status,created_at)
                VALUES(?,'java','avatar-job','avatar-job','http-json-basics','run-server','passed',?)
                """, owner, java.time.Instant.now().toString());
            assertEquals(first, adminJson(app, "/admin/jobs?userId=" + owner, admin).path("items").get(0).path("avatarUrl").asText());
            assertEquals(first, adminJson(app, "/admin/feedback", admin).path("items").get(0).path("avatarUrl").asText());

            var replacement = upload(app, route, image("jpeg"), student);
            assertEquals(200, replacement.statusCode(), replacement.body());
            String second = json.readTree(replacement.body()).path("avatarUrl").asText();
            assertNotEquals(first, second);
            assertEquals(404, binaryRequest(app, "GET", first, null).statusCode());
            var jpeg = binaryRequest(app, "GET", second, null);
            assertEquals("image/jpeg", jpeg.headers().firstValue("Content-Type").orElseThrow());
            assertEquals(256, javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(jpeg.body())).getWidth());
            var deleted = request(app, "DELETE", route, null, student, null);
            assertEquals(200, deleted.statusCode(), deleted.body());
            assertTrue(json.readTree(deleted.body()).path("avatarUrl").isNull());
            assertEquals(404, binaryRequest(app, "GET", second, null).statusCode());
            String third = json.readTree(upload(app, route, png, student).body()).path("avatarUrl").asText();
            assertEquals(204, request(app, "DELETE", "/admin/users/" + owner, null, admin, null).statusCode());
            assertEquals(404, binaryRequest(app, "GET", third, null).statusCode());
            assertTrue(adminJson(app, "/admin/feedback", admin).path("items").get(0).path("avatarUrl").isNull());
            assertTrue(adminJson(app, "/admin/jobs?userId=" + owner, admin).path("items").get(0).path("avatarUrl").isNull());
            assertEquals(0, db.queryForObject("SELECT count(*) FROM media_assets", Integer.class));
            var adminAvatar = upload(app, route, png, admin);
            assertEquals(200, adminAvatar.statusCode(), adminAvatar.body());
            for (int attempt = 2; attempt <= 10; attempt++) {
                assertError(400, "INVALID_REQUEST", upload(app, route, new byte[0], admin));
            }
            assertError(429, "RATE_LIMIT", upload(app, route, png, admin));
            assertEquals(200, request(app, "DELETE", route, null, admin, null).statusCode());
        }
    }

    @Test void communityImagesAndReadReceiptsSurviveSessionsAndTrackRevisions() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            String student = token(register(app, "announcement-student"));
            String other = token(register(app, "announcement-other"));
            String route = "/api/v1/admin/announcements";
            String learnerRoute = "/api/v1/announcements";
            var png = image("png");
            assertError(403, "ADMIN_REQUIRED", upload(app, route + "/images", png, student));
            assertError(400, "INVALID_REQUEST", upload(app, route + "/images", "<svg/>".getBytes(java.nio.charset.StandardCharsets.UTF_8), admin));
            var jpeg = image("jpeg");
            var jpegWithTrailer = java.util.Arrays.copyOf(jpeg, jpeg.length + 24);
            jpegWithTrailer[jpeg.length] = 0x42;
            var uploaded = upload(app, route + "/images", jpegWithTrailer, admin);
            assertEquals(201, uploaded.statusCode(), uploaded.body());
            var asset = json.readTree(uploaded.body());
            String id = asset.path("id").asText(), url = asset.path("url").asText();
            assertEquals("/api/v1/media/" + id, url);
            assertEquals("image/jpeg", asset.path("contentType").asText());
            var served = binaryRequest(app, "GET", url, null).body();
            assertEquals(asset.path("size").asInt(), served.length);
            assertEquals(0xff, Byte.toUnsignedInt(served[served.length - 2]));
            assertEquals(0xd9, Byte.toUnsignedInt(served[served.length - 1]));
            assertNotNull(javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(served)));
            String orphan = json.readTree(upload(app, route + "/images", png, admin).body()).path("id").asText();
            String draft = """
                {"title":"Announcement","content":"Release notes","imageIds":["%s","%s"]}
                """.formatted(id, id);
            assertError(400, "INVALID_REQUEST", request(app, "POST", route, draft.replace(id, java.util.UUID.randomUUID().toString()), admin, null));
            var created = request(app, "POST", route, draft, admin, null);
            assertEquals(201, created.statusCode(), created.body());
            var announcement = json.readTree(created.body());
            String announcementId = announcement.path("id").asText();
            assertEquals(1, announcement.path("images").size());
            assertEquals(id, announcement.path("images").get(0).path("id").asText());
            assertEquals(url, announcement.path("imageUrl").asText());
            var db = app.getBean(dev.codesomething.storage.LearningDataSource.class).learning("admin");
            db.update("UPDATE media_assets SET created_at=? WHERE id IN (?,?)",
                java.time.Instant.now().minus(java.time.Duration.ofHours(25)).toString(), id, orphan);
            var fresh = upload(app, route + "/images", png, admin);
            assertEquals(201, fresh.statusCode(), fresh.body());
            assertEquals(200, binaryRequest(app, "GET", url, null).statusCode());
            assertEquals(404, binaryRequest(app, "GET", "/api/v1/media/" + orphan, null).statusCode());
            assertEquals(3, adminJson(app, "/admin/audit?action=announcement_image_uploaded", admin).path("total").asInt());

            assertFalse(adminJson(app, learnerRoute, student).get(0).path("read").asBoolean(true));
            assertEquals(204, request(app, "POST", learnerRoute + "/" + announcementId + "/read", null, student, null).statusCode());
            String anotherSession = token(login(app, "announcement-student", "Acceptance-Student-92"));
            assertTrue(adminJson(app, learnerRoute, anotherSession).get(0).path("read").asBoolean());
            assertFalse(adminJson(app, learnerRoute, other).get(0).path("read").asBoolean(true));
            var edited = request(app, "PATCH", route + "/" + announcementId, "{\"title\":\"Updated\"}", admin, null);
            assertEquals(200, edited.statusCode(), edited.body());
            assertEquals(url, json.readTree(edited.body()).path("imageUrl").asText());
            assertFalse(adminJson(app, learnerRoute, student).get(0).path("read").asBoolean(true));
            var shared = request(app, "POST", route, draft.replace("Announcement", "Second announcement"), admin, null);
            assertEquals(201, shared.statusCode(), shared.body());
            String sharedId = json.readTree(shared.body()).path("id").asText();
            var unpublished = request(app, "POST", route, "{\"title\":\"Draft\",\"content\":\"Draft content\",\"status\":\"draft\"}", admin, null);
            String unpublishedId = json.readTree(unpublished.body()).path("id").asText();
            assertError(404, "ANNOUNCEMENT_NOT_FOUND", request(app, "POST", learnerRoute + "/" + unpublishedId + "/read", null, student, null));
            assertEquals(204, request(app, "POST", learnerRoute + "/read-all", null, student, null).statusCode());
            var published = adminJson(app, learnerRoute, student);
            assertEquals(2, published.size());
            for (var item : published) assertTrue(item.path("read").asBoolean());
            var removed = request(app, "PATCH", route + "/" + announcementId, "{\"imageIds\":[]}", admin, null);
            assertEquals(200, removed.statusCode(), removed.body());
            assertTrue(json.readTree(removed.body()).path("imageUrl").isNull());
            assertEquals(200, binaryRequest(app, "GET", url, null).statusCode());
            assertEquals(204, request(app, "DELETE", route + "/" + sharedId, null, admin, null).statusCode());
            assertEquals(404, binaryRequest(app, "GET", url, null).statusCode());
            assertEquals(0, db.queryForObject("SELECT count(*) FROM announcement_reads WHERE announcement_id=?", Integer.class, sharedId));
        }
    }

    private void assertError(int status, String code, HttpResponse<String> response) {
        assertEquals(status, response.statusCode(), response.body());
        assertEquals(code, json.readTree(response.body()).path("code").asText());
    }

    private static byte[] image(String format) throws java.io.IOException {
        var image = new java.awt.image.BufferedImage(700, 400, java.awt.image.BufferedImage.TYPE_INT_RGB);
        var bytes = new java.io.ByteArrayOutputStream();
        assertTrue(javax.imageio.ImageIO.write(image, format, bytes));
        return bytes.toByteArray();
    }

    private static HttpRequest.Builder mediaRequest(ConfigurableApplicationContext app, String path) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + app.getEnvironment().getProperty("local.server.port") + path));
    }

    private HttpResponse<byte[]> binaryRequest(ConfigurableApplicationContext app, String method, String path, String etag) throws Exception {
        var builder = mediaRequest(app, path).method(method, HttpRequest.BodyPublishers.noBody());
        if (etag != null) builder.header("If-None-Match", etag);
        return client.send(builder.build(), HttpResponse.BodyHandlers.ofByteArray());
    }

    private HttpResponse<String> upload(ConfigurableApplicationContext app, String path, byte[] bytes, String token) throws Exception {
        String boundary = "test-image-boundary";
        var body = new java.io.ByteArrayOutputStream();
        body.write(("--" + boundary + "\r\nContent-Disposition: form-data; name=\"file\"; filename=\"image.png\"\r\n"
            + "Content-Type: image/png\r\n\r\n").getBytes(java.nio.charset.StandardCharsets.US_ASCII));
        body.write(bytes);
        body.write(("\r\n--" + boundary + "--\r\n").getBytes(java.nio.charset.StandardCharsets.US_ASCII));
        var builder = mediaRequest(app, path).header("Content-Type", "multipart/form-data; boundary=" + boundary)
            .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()));
        if (token != null) builder.header("Authorization", "Bearer " + token);
        return client.send(builder.build(), HttpResponse.BodyHandlers.ofString());
    }

    @Test void mailHealthAndTestingAreRestrictedAndAudited() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            String learner = token(register(app, "mail-test-learner"));
            String healthPath = "/admin/system/health", sendPath = "/admin/system/mail-test";
            String email = "test-inbox@example.test", body = "{\"email\":\"" + email + "\"}";
            assertEquals(401, request(app, "GET", healthPath, null, null, null).statusCode());
            assertEquals(403, request(app, "GET", healthPath, null, learner, null).statusCode());
            assertEquals(401, request(app, "POST", sendPath, body, null, null).statusCode());
            assertEquals(403, request(app, "POST", sendPath, body, learner, null).statusCode());
            var state = adminJson(app, healthPath, admin).path("mail");
            assertEquals(5, state.size());
            assertEquals("capture", state.path("mode").asText());
            assertTrue(state.path("configured").asBoolean());
            assertEquals("", state.path("from").asText());
            assertEquals("", state.path("target").asText());
            assertEquals(0, state.path("recentFailures24h").asInt(-1));
            assertEquals(400, request(app, "POST", sendPath, "{\"email\":\"a..b@qq.com\"}", admin, null).statusCode());
            for (int count = 0; count < 5; count++) {
                var response = request(app, "POST", sendPath, body, admin, null);
                assertEquals(200, response.statusCode(), response.body());
                assertEquals("captured", json.readTree(response.body()).path("status").asText());
            }
            assertEquals(429, request(app, "POST", sendPath, body, admin, null).statusCode());
            var inbox = (dev.codesomething.auth.VerificationMail.Capture) app.getBean(dev.codesomething.auth.VerificationMail.class);
            assertEquals("码起步邮件配置测试", inbox.latest(email).subject());
            var audit = adminJson(app, "/admin/audit?action=mail_test_sent", admin);
            assertEquals(5, audit.path("total").asInt());
            assertFalse(audit.toString().contains(email));
        }
    }
    @Test void snapshotPruningPreservesJobsAndProtectsPendingAndSharedSource() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            var storage = app.getBean(dev.codesomething.storage.LearningDataSource.class);
            String old = java.time.Instant.now().minusSeconds(25 * 3600).toString();
            String fresh = java.time.Instant.now().toString();
            storage.inLearningTransaction("admin", jdbc -> {
                jdbc.update("INSERT INTO workspace_bindings VALUES('prune-binding','browser','http-json-basics','1.1.0','run-server','hash',?)", old);
                for (String id : java.util.List.of("shared", "single"))
                    jdbc.update("INSERT INTO submissions VALUES(?,'prune-binding','http-json-basics','1.1.0','run-server','digest',x'616263',?)", id, old);
                jdbc.update("""
                    INSERT INTO check_jobs(id,submission_id,binding_id,idempotency_key,status,report,created_at)
                    VALUES('old','shared','prune-binding','old','compile_error','{}',?),
                          ('running','shared','prune-binding','running','running','{}',?),
                          ('fresh','single','prune-binding','fresh','passed','{}',?)
                    """, old, old, fresh);
                jdbc.update("INSERT INTO stage_completions VALUES('keep-java','http-json-basics','1.1.0','run-server','single','fresh',NULL,'digest','rule',?)", fresh);
                jdbc.update("""
                    INSERT INTO sql_attempts(id,course_version,stage_id,mode,source,digest,idempotency_key,status,report,created_at)
                    VALUES('sql-fresh','1.0.0','select','check','SELECT 1','digest','sql-fresh','passed','{}',?)
                    """, fresh);
                jdbc.update("INSERT INTO sql_completions VALUES('keep-sql','1.0.0','select','sql-fresh',NULL,'digest','rule',?)", fresh);
                return null;
            });
            awaitAdmin(app, "/admin/jobs", admin, node -> node.path("total").asInt() == 4);
            var expired = request(app, "POST", "/admin/jobs/prune-snapshots", "{}", admin, null);
            assertEquals(200, expired.statusCode(), expired.body());
            assertEquals(1, json.readTree(expired.body()).path("prunedJobs").asInt());
            assertTrue(adminJson(app, "/admin/jobs/old", admin).path("pruned").asBoolean());
            assertEquals("abc", adminJson(app, "/admin/jobs/running", admin).path("source").asText());
            assertEquals(409, request(app, "POST", "/admin/jobs/old/retry", "{}", admin, null).statusCode());
            var all = request(app, "POST", "/admin/jobs/prune-snapshots", "{\"scope\":\"all\"}", admin, null);
            assertEquals(2, json.readTree(all.body()).path("prunedJobs").asInt());
            assertEquals(4, adminJson(app, "/admin/jobs", admin).path("total").asInt());
            assertEquals(1, storage.learning("admin").queryForObject("SELECT count(*) FROM stage_completions WHERE id='keep-java'", Integer.class));
            assertEquals(1, storage.learning("admin").queryForObject("SELECT count(*) FROM sql_completions WHERE id='keep-sql'", Integer.class));
            assertEquals(0, storage.learning("admin").queryForObject("SELECT length(source) FROM submissions WHERE id='single'", Integer.class));
            assertEquals(2, adminJson(app, "/admin/audit?action=snapshots_pruned", admin).path("total").asInt());
        }
    }
    @Test void scheduledSnapshotSweepUsesDefaultDayAndScansLearnerDatabases() throws Exception {
        try (var app = start("--cs.admin.snapshot-initial-delay-ms=100", "--cs.admin.snapshot-interval-ms=500")) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            token(register(app,"scheduled-prune"));
            String owner = adminJson(app, "/admin/users?keyword=scheduled-prune", admin)
                .path("items").get(0).path("id").asText();
            var storage = app.getBean(dev.codesomething.storage.LearningDataSource.class);
            var now = java.time.Instant.now();
            storage.inLearningTransaction(owner, jdbc -> {
                for (var fixture : java.util.List.of(
                    new String[]{"expired","passed",now.minusSeconds(25 * 3600L).toString()},
                    new String[]{"recent","passed",now.minusSeconds(23 * 3600L).toString()},
                    new String[]{"protected","cancelling",now.minusSeconds(26 * 3600L).toString()})) {
                    jdbc.update("""
                        INSERT INTO sql_attempts(id,course_version,stage_id,mode,source,digest,idempotency_key,status,report,created_at)
                        VALUES(?,'1.0.0','select','check','SELECT 1','digest',?,?,'{}',?)
                        """, fixture[0],fixture[0],fixture[1],fixture[2]);
                }
                return null;
            });
            long deadline = System.nanoTime() + java.util.concurrent.TimeUnit.SECONDS.toNanos(18);
            boolean cleared = false;
            while (!cleared && System.nanoTime() < deadline) {
                var jobs = adminJson(app, "/admin/jobs?userId=" + owner, admin).path("items");
                for (var item : jobs) if ("expired".equals(item.path("id").asText())) cleared = item.path("pruned").asBoolean();
                if (!cleared) Thread.sleep(150);
            }
            assertTrue(cleared, "Scheduled task should prune the expired learner snapshot");
            for (String id : java.util.List.of("recent","protected"))
                assertEquals("SELECT 1", adminJson(app, "/admin/jobs/"+id+"?userId="+owner, admin).path("source").asText());
        }
    }

    @Test void nudgesAreDeliveredAndAcknowledgedOnlyByTheTargetLearner() throws Exception {
        try (var app = start()) {
            String unread = "/api/v1/nudges/unread";
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            var registration = register(app,"nudge-target");
            String learner = token(registration);
            String second = token(register(app,"nudge-second"));
            String target = adminJson(app, "/admin/users?keyword=nudge-target", admin)
                .path("items").get(0).path("id").asText();
            String send = "/admin/users/" + target + "/nudge";
            String payload = """
                {"kind":"lab","title":"实验提醒","message":"记得提交实验。"}
                """;
            assertEquals(401, request(app, "GET", unread, null, null, null).statusCode());
            assertEquals(401, request(app, "GET", "/admin/nudges", null, null, null).statusCode());
            assertEquals(403, request(app, "GET", unread, null, admin, null).statusCode());
            assertEquals(403, request(app, "POST", send, payload, learner, null).statusCode());
            var sent = request(app, "POST", send, payload, admin, null);
            assertEquals(201, sent.statusCode(), sent.body());
            String id = json.readTree(sent.body()).path("id").asText();
            assertEquals(id, adminJson(app, unread, learner).get(0).path("id").asText());
            assertEquals(0, adminJson(app, unread, second).size());
            String ack = "/api/v1/nudges/" + id + "/ack";
            assertEquals(404, request(app, "POST", ack, "{}", second, null).statusCode());
            assertEquals(204, request(app, "POST", ack, "{}", learner, null).statusCode());
            assertEquals(204, request(app, "POST", ack, "{}", learner, null).statusCode());
            assertEquals(0, adminJson(app, unread, learner).size());
            assertFalse(adminJson(app, "/admin/nudges?userId=" + target, admin)
                .get(0).path("acknowledged_at").asText("").isBlank());
            assertEquals(1, adminJson(app, "/admin/audit?action=learner_nudged", admin).path("total").asInt());
        }
    }
    @Test void onboardingPersistsAcrossSessionsWithoutSharingAcrossLearners() throws Exception {
        try (var app=start()) {
            String path="/api/v1/onboarding";
            assertEquals(401,request(app,"GET",path,null,null,null).statusCode());
            String admin=token(login(app,"admin","Initial-Admin-Password-92"));
            assertEquals(403,request(app,"GET",path,null,admin,null).statusCode());
            String first=token(register(app,"tour-first"));
            String second=token(register(app,"tour-second"));
            var defaults=adminJson(app,path,first);
            assertEquals(0,defaults.path("homeTourVersion").asInt(-1));
            assertEquals("",defaults.path("lastSeenChangelog").asText());
            assertEquals(200,request(app,"PATCH",path,"{\"homeTourVersion\":1}",first,null).statusCode());
            assertEquals(200,request(app,"PATCH",path,"{\"workbenchTourVersion\":2,\"lastSeenChangelog\":\"2026.11.26\"}",first,null).statusCode());
            assertEquals(400,request(app,"PATCH",path,"{\"homeTourVersion\":1.5}",first,null).statusCode());
            assertEquals(400,request(app,"PATCH",path,"{\"workbenchTourVersion\":1001}",first,null).statusCode());
            assertEquals(400,request(app,"PATCH",path,"{\"lastSeenChangelog\":\"<invalid>\"}",first,null).statusCode());
            assertEquals(200,request(app,"PATCH",path,"{\"homeTourVersion\":0,\"lastSeenChangelog\":\"2026.9.30\"}",first,null).statusCode());
            String again=token(login(app,"tour-first","Acceptance-Student-92"));
            var saved=adminJson(app,path,again);
            assertEquals(1,saved.path("homeTourVersion").asInt(-1));
            assertEquals(2,saved.path("workbenchTourVersion").asInt(-1));
            assertEquals("2026.11.26",saved.path("lastSeenChangelog").asText());
            assertFalse(saved.path("updatedAt").asText().isBlank());
            assertEquals(0,adminJson(app,path,second).path("workbenchTourVersion").asInt(-1));
        }
    }
    @TempDir Path data;
    private final HttpClient client = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();
    private final String signingKey = newSigningKey();

    private static String newSigningKey() {
        byte[] key = new byte[32];
        new java.security.SecureRandom().nextBytes(key);
        return java.util.Base64.getEncoder().encodeToString(key);
    }

    ConfigurableApplicationContext start(String... extra) {
        var args=new java.util.ArrayList<>(java.util.List.of("--server.port=0", "--cs.data-directory=" + data, "--cs.runner.enabled=false",
                "--cs.public=true", "--cs.runner.mode=docker_only", "--cs.mail.mode=capture", "--cs.mail.check-domain=false",
                "--cs.course-directory=" + Path.of("../course-packs").toAbsolutePath(),
                "--cs.auth.initial-password=Initial-Admin-Password-92",
                "--cs.auth.jwt-secret=" + signingKey));
        for (String option : extra) {
            String key=option.split("=",2)[0]+"=";
            args.removeIf(existing->existing.startsWith(key));
            args.add(option);
        }
        return new SpringApplicationBuilder(CodeSomethingApplication.class).run(args.toArray(String[]::new));
    }

    @Test void publicStartupRejectsAnObviouslyWeakSigningKey() {
        String weakKey = java.util.Base64.getEncoder().encodeToString(new byte[32]);
        var failure = assertThrows(RuntimeException.class, () -> {
            try (var ignored = start("--cs.auth.jwt-secret=" + weakKey)) { }
        });
        while (failure.getCause() instanceof RuntimeException cause) failure = cause;
        assertTrue(failure.getMessage().contains("CS_JWT_SECRET"), failure::toString);
    }

    @Test void bookmarksPersistPerLearnerAndCanBeRemovedIdempotently() throws Exception {
        String root = "/api/v1/bookmarks";
        String id = "school-lab.database-systems.lab-03-single-query.q01";
        String bookmark = """
            {"id":"school-lab.database-systems.lab-03-single-query.q01","category":"school",
             "title":"查询全体学生","source":"数据库原理 · 实验三",
             "href":"/school/database-systems/lab-03-single-query?question=q01"}
            """;
        var firstPassword = "Acceptance-Student-92";
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            String first = token(register(app,"bookmark-one"));
            String second = token(register(app,"bookmark-two"));
            assertEquals(401, request(app, "GET", root, null, null, null).statusCode());
            assertEquals(401, request(app, "POST", root, bookmark, null, null).statusCode());
            assertEquals(403, request(app, "GET", root, null, admin, null).statusCode());
            assertEquals(400, request(app, "POST", root, bookmark.replace(
                "/school/database-systems/lab-03-single-query?question=q01", "//example.org"), first, null).statusCode());
            var created = request(app, "POST", root, bookmark, first, null);
            assertEquals(200, created.statusCode(), created.body());
            var saved = json.readTree(created.body());
            assertEquals(id, saved.path("id").asText());
            assertFalse(saved.path("createdAt").asText().isBlank());
            assertEquals(saved, json.readTree(request(app, "POST", root, bookmark, first, null).body()));
            assertEquals(0, json.readTree(request(app, "GET", root, null, second, null).body()).size());
            assertEquals(204, request(app, "DELETE", root + "/" + id, null, second, null).statusCode());
            assertEquals(saved, json.readTree(request(app, "GET", root, null, first, null).body()).get(0));
        }
        try (var app = start()) {
            String owner = token(login(app, "bookmark-one", firstPassword));
            assertEquals(id, json.readTree(request(app, "GET", root, null, owner, null).body()).get(0).path("id").asText());
            assertEquals(204, request(app, "DELETE", root + "/" + id, null, owner, null).statusCode());
            assertEquals(204, request(app, "DELETE", root + "/" + id, null, owner, null).statusCode());
            assertEquals(0, json.readTree(request(app, "GET", root, null, owner, null).body()).size());
        }
    }

    @Test void labGradingPreservesDraftWhenMysqlIsUnavailableAndDoesNotExposeRules() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            String first = token(register(app,"lab-grade-one"));
            String second = token(register(app,"lab-grade-two"));
            String lab = "/api/school/courses/database-systems/labs/lab-03-single-query";
            String input = """
                {"revision":0,"questionId":"q02","drafts":{"q02":"SELECT Sno FROM student;"}}
                """;
            var details = json.readTree(request(app, "GET", lab, null, first, null).body());
            assertTrue(details.path("grading").asBoolean());
            String debug = lab + "/questions/q02/debug";
            String trace = """
                {"sql":"SELECT Sno FROM student;","mode":"trace","offset":0}
                """;
            assertEquals(401, request(app, "POST", debug, trace, null, null).statusCode());
            assertEquals(403, request(app, "POST", debug, trace, admin, null).statusCode());
            var debugResponse = request(app, "POST", debug, trace, first, null);
            assertEquals(200, debugResponse.statusCode(), debugResponse.body());
            assertEquals("environment_error", json.readTree(debugResponse.body()).path("status").asText());
            assertEquals(0, json.readTree(request(app, "GET", lab, null, first, null).body()).path("work").path("revision").asInt());
            assertFalse(details.path("lab").path("questions").get(1).has("checks"));
            var response = request(app, "POST", lab + "/grade", input, first, null);
            assertEquals(200, response.statusCode(), response.body());
            var execution = json.readTree(response.body()).path("work").path("executions").path("q02");
            assertEquals("unavailable", execution.path("grade").path("status").asText());
            assertEquals("SELECT Sno FROM student;", execution.path("sql").asText());
            assertTrue(execution.path("grade").path("referenceSql").isNull());
            assertEquals(409, request(app, "POST", lab + "/grade", input, first, null).statusCode());
            assertEquals(0, json.readTree(request(app, "GET", lab, null, second, null).body()).path("work").path("revision").asInt());
        }
    }

    @Test void schoolExamKeepsDraftsReportsAndMistakesInsideTheLearnerScope() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            String first = token(register(app,"exam-student-one"));
            String second = token(register(app,"exam-student-two"));
            String root = "/api/school/courses/database-systems/exams";
            String paper = root + "/exam-lab-01";
            assertEquals(401, request(app, "GET", root, null, null, null).statusCode());
            String activity = "/api/school/courses/database-systems/environment/activity";
            assertEquals(401, request(app, "POST", activity, null, null, null).statusCode());
            assertEquals(204, request(app, "POST", activity, null, first, null).statusCode());
            assertEquals(403, request(app, "GET", root, null, admin, null).statusCode());
            var start = request(app, "POST", paper + "/start", """
                {"mode":"exam","minutes":90,"shuffle":true}
                """, first, null);
            assertEquals(200, start.statusCode(), start.body());
            var draft = json.readTree(start.body());
            String id = draft.path("draft").path("id").asText();
            String work = paper + "/drafts/" + id;
            String report = paper + "/attempts/" + id;
            String choice = "exam-lab-01-r3-q01", fill = "exam-lab-01-r3-q20", sql = "exam-lab-01-r3-q21";
            assertEquals(4, draft.path("draft").path("order").path(choice).size());
            assertFalse(draft.path("questions").get(0).has("answer"));
            assertFalse(draft.path("questions").get(20).has("referenceSql"));
            String examSolution = work + "/questions/" + choice + "/solution";
            String shortExamSolution = examSolution.replace("/school/courses/", "/school/");
            assertEquals(404, request(app, "GET", report, null, first, null).statusCode());
            assertEquals(0, json.readTree(request(app, "GET", root + "/mistakes", null, first, null).body()).size());
            assertEquals(403, request(app, "GET", examSolution, null, first, null).statusCode());
            assertEquals(403, request(app, "GET", shortExamSolution, null, first, null).statusCode());
            assertEquals(404, request(app, "GET", examSolution, null, second, null).statusCode());
            String labSolution = "/api/school/database-systems/labs/lab-03-single-query/questions/q01/solution";
            assertEquals(401, request(app, "GET", labSolution, null, null, null).statusCode());
            var labReference = request(app, "GET", labSolution, null, first, null);
            assertEquals(200, labReference.statusCode(), labReference.body());
            assertEquals("SELECT * FROM student;", json.readTree(labReference.body()).path("referenceSql").asText());
            assertFalse(json.readTree(labReference.body()).path("explanation").asText().isBlank());
            assertEquals(404, request(app, "GET", work, null, second, null).statusCode());
            assertEquals(400, request(app, "POST", work + "/questions/" + choice + "/check",
                "{\"answer\":[\"A\"],\"mode\":\"check\",\"offset\":0}", first, null).statusCode());
            var values = java.util.Map.of(choice, java.util.List.of("A"), fill, java.util.List.of("mat_num", "oops"),
                sql, java.util.List.of("SELECT 1;"));
            String save = json.writeValueAsString(java.util.Map.of("revision", 0, "answers", values, "stars", java.util.List.of(choice)));
            var saved = request(app, "POST", work + "/save", save, first, null);
            assertEquals(200, saved.statusCode(), saved.body());
            assertEquals(409, request(app, "POST", work + "/save", save, first, null).statusCode());
            var restored = json.readTree(request(app, "GET", work, null, first, null).body());
            assertEquals(choice, restored.path("draft").path("stars").get(0).asText());
            String submit = json.writeValueAsString(java.util.Map.of("revision", 1, "answers", values, "stars", java.util.List.of(choice)));
            var submitted = request(app, "POST", work + "/submit", submit, first, null);
            assertEquals(200, submitted.statusCode(), submitted.body());
            var snapshot = json.readTree(submitted.body());
            assertEquals(2, snapshot.path("summary").path("scores").path("blank").asInt());
            assertFalse(snapshot.path("summary").path("completeGrading").asBoolean());
            assertEquals("unavailable", snapshot.path("items").get(20).path("status").asText());
            assertEquals(draft.path("questions").get(0).path("options"), snapshot.path("items").get(0).path("question").path("options"));
            assertEquals(404, request(app, "GET", report, null, second, null).statusCode());
            assertEquals(snapshot, json.readTree(request(app, "POST", work + "/submit", submit, first, null).body()));
            assertEquals(0, json.readTree(request(app, "GET", root + "/mistakes", null, second, null).body()).size());
            String mistake = root + "/mistakes/" + fill;
            var corrected = request(app, "POST", mistake + "/check",
                "{\"answer\":[\"mat_num\",\"Stock(mat_num)\"],\"mode\":\"check\",\"offset\":0}", first, null);
            assertEquals(200, corrected.statusCode(), corrected.body());
            assertEquals(4, json.readTree(corrected.body()).path("score").asInt());
            assertTrue(json.readTree(request(app, "GET", root + "/mistakes", null, first, null).body()).valueStream()
                .filter(node -> fill.equals(node.path("item").path("question").path("id").asText())).findFirst().orElseThrow().path("mastered").asBoolean());
            var subset = request(app, "POST", paper + "/start",
                json.writeValueAsString(java.util.Map.of("mode","practice","minutes",0,"shuffle",false,"fromAttempt",id)), first, null);
            assertEquals(200, subset.statusCode(), subset.body());
            String retryId = json.readTree(subset.body()).path("draft").path("id").asText();
            assertNotEquals(id, retryId);
            assertEquals(200, request(app, "GET", report, null, first, null).statusCode());
            assertEquals(200, request(app, "POST", paper + "/drafts/" + retryId + "/submit", """
                {"revision":0,"answers":{"exam-lab-01-r3-q01":["B"]},"stars":[]}
                """, first, null).statusCode());
            var blankRetry = request(app, "POST", paper + "/start", """
                {"mode":"practice","minutes":0,"shuffle":false}
                """, first, null);
            assertEquals(200, blankRetry.statusCode(), blankRetry.body());
            String blankId = json.readTree(blankRetry.body()).path("draft").path("id").asText();
            String practiceSolution = paper + "/drafts/" + blankId + "/questions/" + sql + "/solution";
            var reference = request(app, "GET", practiceSolution, null, first, null);
            assertEquals(200, reference.statusCode(), reference.body());
            assertFalse(json.readTree(reference.body()).path("referenceSql").asText().isBlank());
            assertEquals(200, request(app, "GET", shortExamSolution, null, first, null).statusCode());
            assertEquals(200, request(app, "POST", paper + "/drafts/" + blankId + "/submit", """
                {"revision":0,"answers":{},"stars":[]}
                """, first, null).statusCode());
            var overview = json.readTree(request(app, "GET", root, null, first, null).body());
            assertEquals("实验一 · MySQL 环境与数据库管理", overview.path("labTitles").path("lab-01-workbench").asText());
            var workbench = overview.path("topics").valueStream()
                .filter(node -> node.path("tag").asText().equals("数据独立性")).findFirst().orElseThrow();
            assertEquals(2, workbench.path("points").asInt());
            assertEquals(2, workbench.path("score").asInt());
            assertEquals(100, workbench.path("percent").asInt());
            String debug = work + "/questions/" + sql + "/debug";
            for (int n = 0; n < 20; n++)
                assertEquals(404, request(app, "POST", debug, "{\"answer\":[\"SELECT 1\"],\"mode\":\"run\",\"offset\":0}", first, null).statusCode());
            assertEquals(429, request(app, "POST", debug, "{\"answer\":[\"SELECT 1\"],\"mode\":\"run\",\"offset\":0}", first, null).statusCode());

            String timed = root + "/exam-lab-02";
            var running = request(app, "POST", timed + "/start", "{\"mode\":\"exam\",\"minutes\":60,\"shuffle\":false}", first, null);
            assertEquals(200, running.statusCode(), running.body());
            String timerId = json.readTree(running.body()).path("draft").path("id").asText();
            String timedWork = timed + "/drafts/" + timerId;
            String timerSave = "{\"revision\":0,\"answers\":{\"exam-lab-02-r3-q01\":[\"A\"]},\"stars\":[]}";
            assertEquals(200, request(app, "POST", timedWork + "/save", timerSave, first, null).statusCode());
            String owner = json.readTree(request(app, "GET", "/auth/me", null, first, null).body()).path("userId").asText();
            var sources = app.getBean(dev.codesomething.storage.LearningDataSource.class);
            sources.inLearningTransaction(owner, tx -> tx.update("""
                UPDATE school_exam_drafts SET payload=json_set(payload,'$.startedAt',?)
                WHERE course_id='database-systems' AND id=?
                """, System.currentTimeMillis() - 61 * 60_000L, timerId));
            String late = "{\"revision\":1,\"answers\":{\"exam-lab-02-r3-q01\":[\"B\"]},\"stars\":[]}";
            assertEquals(400, request(app, "POST", timedWork + "/save", late, first, null).statusCode());
            var timedResult = request(app, "POST", timedWork + "/submit", late, first, null);
            assertEquals(200, timedResult.statusCode(), timedResult.body());
            var expired = json.readTree(timedResult.body());
            assertEquals("A", expired.path("items").get(0).path("answer").get(0).asText());
            assertEquals(3600, expired.path("summary").path("elapsedSeconds").asInt());
        }
    }

    @Test void publicLimitsLoginByAddressAndJudgeRequestsByAccount() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            String student = token(register(app,"rate-student"));
            for (int attempt = 0; attempt < 4; attempt++)
                assertEquals(401, login(app, "unknown", "wrong-password").statusCode());
            var deniedLogin = login(app, "admin", "Initial-Admin-Password-92");
            assertEquals(429, deniedLogin.statusCode(), deniedLogin.body());
            assertEquals("RATE_LIMIT", json.readTree(deniedLogin.body()).path("code").asText());

            String job = "{\"submissionId\":\"missing\",\"idempotencyKey\":\"test\"}";
            String workspaceKey = java.util.UUID.randomUUID().toString();
            for (int attempt = 0; attempt < 10; attempt++)
                assertEquals(404, request(app, "POST", "/check-jobs", job, student, null, workspaceKey).statusCode());
            var deniedJob = request(app, "POST", "/check-jobs", job, student, null, workspaceKey);
            assertEquals(429, deniedJob.statusCode(), deniedJob.body());
            assertEquals("RATE_LIMIT", json.readTree(deniedJob.body()).path("code").asText());
        }
    }

    @Test void schoolExamCanAbandonDraftsReopenAndReviewObjectiveQuestionsWithoutUsingSqlQuota() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            String learner = token(register(app,"exam-draft-owner"));
            String other = token(register(app,"exam-draft-neighbor"));
            String course = "/api/school/courses/database-systems";
            String exams = course + "/exams";
            String paper = exams + "/exam-lab-01";
            String practice = """
                {"mode":"practice","minutes":0,"shuffle":false}
                """;
            String exam = """
                {"mode":"exam","minutes":60,"shuffle":false}
                """;
            String id = json.readTree(request(app, "POST", paper + "/start", exam, learner, null).body())
                .path("draft").path("id").asText();
            assertFalse(id.isBlank());
            String work = paper + "/drafts/" + id;
            assertEquals(200, request(app, "POST", work + "/save", """
                {"revision":0,"answers":{},"stars":[]}
                """, learner, null).statusCode());
            assertEquals(404, request(app, "DELETE", work + "?revision=1", null, other, null).statusCode());
            assertEquals(409, request(app, "DELETE", work + "?revision=0", null, learner, null).statusCode());
            assertEquals(204, request(app, "DELETE", work + "?revision=1", null, learner, null).statusCode());
            assertEquals(404, request(app, "GET", work, null, learner, null).statusCode());
            assertEquals(11, json.readTree(request(app, "GET", course, null, learner, null).body()).path("examCount").asInt());
            var fresh = json.readTree(request(app, "POST", paper + "/start", practice, learner, null).body()).path("draft");
            assertNotEquals(id, fresh.path("id").asText());
            assertEquals("practice", fresh.path("mode").asText());
            work = paper + "/drafts/" + fresh.path("id").asText();
            String choiceCheck = work + "/questions/exam-lab-01-r3-q01/check";
            String fillCheck = work + "/questions/exam-lab-01-r3-q20/check";
            for (int n = 0; n < 12; n++) {
                assertEquals(200, request(app, "POST", choiceCheck, """
                    {"answer":["B"],"mode":"check","offset":0}
                    """, learner, null).statusCode());
                assertEquals(200, request(app, "POST", fillCheck, """
                    {"answer":["mat_num","Stock(mat_num)"],"mode":"check","offset":0}
                    """, learner, null).statusCode());
            }
            String sqlCheck = work + "/questions/exam-lab-01-r3-q21/check";
            for (int n = 0; n < 10; n++) {
                assertEquals(200, request(app, "POST", sqlCheck, """
                    {"answer":["SELECT 1"],"mode":"check","offset":0}
                    """, learner, null).statusCode());
            }
            assertEquals(429, request(app, "POST", sqlCheck, """
                {"answer":["SELECT 1"],"mode":"check","offset":0}
                """, learner, null).statusCode());
            assertEquals(200, request(app, "POST", choiceCheck, """
                {"answer":["B"],"mode":"check","offset":0}
                """, learner, null).statusCode());
        }
    }

    @Test void schoolExamPreservesAnswersFromAnOlderMockRevisionForExplicitDiscard() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            String learner = token(register(app,"exam-legacy-draft"));
            String course = "/api/school/courses/database-systems/exams";
            String paper = course + "/exam-mock-01";
            String start = """
                {"mode":"practice","minutes":0,"shuffle":false}
                """;
            var creation = request(app, "POST", paper + "/start", start, learner, null);
            assertEquals(200, creation.statusCode(), creation.body());
            var draft = json.readTree(creation.body()).path("draft");
            String id = draft.path("id").asText();
            String work = paper + "/drafts/" + id;
            assertEquals(4, draft.path("paperRevisions").path("exam-mock-01").asInt());
            String first = draft.path("questionIds").get(0).asText();
            String answer = """
                {"revision":0,"answers":{"%s":["A"]},"stars":[]}
                """.formatted(first);
            assertEquals(200, request(app, "POST", work + "/save", answer, learner, null).statusCode());
            String owner = json.readTree(request(app, "GET", "/auth/me", null, learner, null).body()).path("userId").asText();
            app.getBean(dev.codesomething.storage.LearningDataSource.class).inLearningTransaction(owner, tx -> tx.update("""
                UPDATE school_exam_drafts SET payload=json_remove(payload,'$.paperRevisions')
                WHERE course_id='database-systems' AND id=?
                """, id));
            var outdated = json.readTree(request(app, "GET", work, null, learner, null).body());
            assertTrue(outdated.path("outdated").asBoolean());
            assertEquals(0, outdated.path("questions").size());
            assertEquals("A", outdated.path("draft").path("answers").path(first).get(0).asText());
            assertEquals(409, request(app, "POST", work + "/submit", """
                {"revision":1,"answers":{},"stars":[]}
                """, learner, null).statusCode());
            assertEquals(204, request(app, "DELETE", work + "?revision=1", null, learner, null).statusCode());
            var restarted = json.readTree(request(app, "POST", paper + "/start", start, learner, null).body());
            assertFalse(restarted.path("outdated").asBoolean());
            assertEquals(25, restarted.path("questions").size());
            String freshId = restarted.path("draft").path("id").asText();
            assertNotEquals(id, freshId);
            assertEquals(200, request(app, "POST", paper + "/drafts/" + freshId + "/submit", """
                {"revision":0,"answers":{},"stars":[]}
                """, learner, null).statusCode());
            app.getBean(dev.codesomething.storage.LearningDataSource.class).inLearningTransaction(owner, tx -> tx.update("""
                UPDATE school_exam_mistakes SET payload=json_set(payload,'$.item.question.prompt',?,
                    '$.item.question.options[3].text',?,'$.item.correct',json('["D"]'))
                WHERE course_id='database-systems' AND question_id=?
                """, "旧版题干", "旧版正确选项", first));
            var checked = request(app, "POST", course + "/mistakes/" + first + "/check", """
                {"answer":["D"],"mode":"check","offset":0}
                """, learner, null);
            assertEquals(200, checked.statusCode(), checked.body());
            var result = json.readTree(checked.body());
            assertEquals(2, result.path("score").asInt());
            assertEquals("旧版题干", result.path("question").path("prompt").asText());
            assertEquals("旧版正确选项", result.path("question").path("options").get(3).path("text").asText());
        }
    }

    @Test void administratorsAndLearnersHaveSeparateApiScopes() throws Exception {
        try (var app = start()) {
            String bootstrap = token(login(app, "admin", "Initial-Admin-Password-92"));
            var learnerResponse = register(app,"scope-learner");
            String learner = token(learnerResponse);
            String learnerId = json.readTree(learnerResponse.body()).path("userId").asText();
            assertEquals(200, request(app,"GET","/profiles/me/preferences",null,learner,null).statusCode());
            assertEquals(403, request(app,"GET","/admin/users",null,learner,null).statusCode());
            var denied = request(app,"GET","/profiles/me/preferences",null,bootstrap,null);
            assertEquals(403, denied.statusCode(), denied.body());
            assertEquals("STUDENT_REQUIRED",json.readTree(denied.body()).path("code").asText());

            var delegateResponse = register(app,"scope-delegate");
            String delegateId = json.readTree(delegateResponse.body()).path("userId").asText();
            assertEquals(200,request(app,"PATCH","/admin/users/"+delegateId+"/role","{\"role\":\"ROLE_ADMIN\"}",bootstrap,null).statusCode());
            assertEquals(401,request(app,"GET","/auth/me",null,token(delegateResponse),null).statusCode());
            String delegate = token(login(app,"scope-delegate","Acceptance-Student-92"));
            assertEquals(200,request(app,"GET","/admin/users",null,delegate,null).statusCode());
            assertEquals(403,request(app,"PATCH","/admin/users/"+learnerId+"/role","{\"role\":\"ROLE_ADMIN\"}",delegate,null).statusCode());
            var peerResponse = register(app,"scope-peer");
            String peerId = json.readTree(peerResponse.body()).path("userId").asText();
            assertEquals(200,request(app,"PATCH","/admin/users/"+peerId+"/role","{\"role\":\"ROLE_ADMIN\"}",bootstrap,null).statusCode());
            assertEquals(403,request(app,"PATCH","/admin/users/"+peerId+"/status","{\"status\":\"disabled\"}",delegate,null).statusCode());
            assertEquals(403,request(app,"POST","/admin/users/"+peerId+"/reset-password","{}",delegate,null).statusCode());
            assertEquals(403,request(app,"DELETE","/admin/users/"+peerId,null,delegate,null).statusCode());
            assertEquals(400,request(app,"DELETE","/admin/users/"+delegateId,null,delegate,null).statusCode());
            assertEquals(200,request(app,"PATCH","/admin/users/"+learnerId+"/status","{\"status\":\"disabled\"}",delegate,null).statusCode());
            assertEquals(401,request(app,"GET","/auth/me",null,learner,null).statusCode());
            assertEquals(200,request(app,"PATCH","/admin/users/"+delegateId+"/role","{\"role\":\"ROLE_STUDENT\"}",bootstrap,null).statusCode());
            assertEquals(401,request(app,"GET","/auth/me",null,delegate,null).statusCode());
            String demoted = token(login(app,"scope-delegate","Acceptance-Student-92"));
            assertEquals(403,request(app,"GET","/admin/users",null,demoted,null).statusCode());
            assertEquals(200,request(app,"GET","/profiles/me/preferences",null,demoted,null).statusCode());
            assertEquals(204,request(app,"DELETE","/admin/users/"+peerId,null,bootstrap,null).statusCode());
        }
    }

    @Test void deletingAnAccountRevokesAccessAndAllowsFreshRegistration() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            var registration = register(app,"removed-student");
            String student = token(registration);
            String id = json.readTree(registration.body()).path("userId").asText();
            String accountUrl = "/admin/users/" + id;
            String cookie = registration.headers().firstValue("Set-Cookie").orElseThrow().split(";", 2)[0];
            assertEquals(200, request(app, "GET", "/profiles/me/preferences", null, student, null).statusCode());
            assertEquals(403, request(app, "DELETE", accountUrl, null, student, null).statusCode());
            assertEquals(400, request(app, "DELETE", "/admin/users/admin", null, admin, null).statusCode());
            assertEquals(204, request(app, "DELETE", accountUrl, null, admin, null).statusCode());
            assertEquals(401, request(app, "GET", "/auth/me", null, student, null).statusCode());
            assertEquals(401, request(app, "POST", "/auth/refresh", null, null, cookie).statusCode());
            assertEquals(401, login(app, "removed-student", "Acceptance-Student-92").statusCode());
            assertEquals(404, request(app, "GET", accountUrl, null, admin, null).statusCode());
            var list = request(app, "GET", "/admin/users?keyword=removed-student", null, admin, null);
            assertEquals(0, json.readTree(list.body()).path("total").asInt(-1));
            assertEquals(200, request(app, "GET", "/admin/school", null, admin, null).statusCode());
            var audit = request(app, "GET", "/admin/audit?action=user_deleted", null, admin, null);
            assertEquals(id, json.readTree(audit.body()).path("items").path(0).path("target_id").asText());
            var replacement = register(app,"removed-student");
            assertEquals(200, replacement.statusCode(), replacement.body());
            assertNotEquals(id, json.readTree(replacement.body()).path("userId").asText());
        }
    }

    @Test void verifiedRegistrationOwnsOneSeatAndMailbox() throws Exception {
        try (var app = start()) {
            String email = "shared@example.test";
            String code = emailCode(app,email);
            var first = register(app,"first-learner",email,code);
            token(first);
            assertTrue(json.readTree(first.body()).path("emailVerified").asBoolean());
            var duplicate = register(app,"another-learner","SHARED@example.test",code);
            assertEquals(409,duplicate.statusCode(),duplicate.body());
            assertEquals("EMAIL_ACCOUNT_LIMIT",json.readTree(duplicate.body()).path("code").asText());
            assertEquals(409,sendCode(app,"register","SHARED@example.test",null).statusCode());
            String admin = token(login(app,"admin","Initial-Admin-Password-92"));
            assertEquals(1,adminJson(app,"/admin/registration",admin).path("used").asInt());
        }
    }

    @Test void duplicateUsernamePreservesCode() throws Exception {
        try (var app = start()) {
            token(register(app,"码农.dev+1","existing@example.test",emailCode(app,"existing@example.test")));
            String email = "other@example.test", code = emailCode(app,email);
            var duplicate = register(app,"  码农.DEV+1  ",email,code);
            assertEquals(409,duplicate.statusCode(),duplicate.body());
            assertEquals("ACCOUNT_EXISTS",json.readTree(duplicate.body()).path("code").asText());
            token(register(app,"new-student",email,code));
        }
    }

    @Test void visibleUnicodeUsernamesRoundTripThroughRegistrationAndSessions() throws Exception {
        try (var app = start()) {
            var names = java.util.List.of("码农_#1!", "小王.dev+2", "甲!", "𠮷".repeat(32));
            for (int i = 0; i < names.size(); i++) {
                String name = names.get(i), email = "visible-" + i + "@example.test";
                var registration = register(app, "  " + name + "  ", email, emailCode(app, email));
                token(registration);
                assertEquals(name, json.readTree(registration.body()).path("username").asText());
                String learner = token(login(app, name, "Acceptance-Student-92"));
                var me = request(app, "GET", "/auth/me", null, learner, null);
                assertEquals(200, me.statusCode(), me.body());
                assertEquals(name, json.readTree(me.body()).path("username").asText());
                if (i == 1) {
                    var feedback = request(app, "POST", "/feedback",
                        "{\"category\":\"course\",\"title\":\"实验反馈\",\"content\":\"测试留言\"}", learner, null);
                    assertEquals(201, feedback.statusCode(), feedback.body());
                }
            }
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            var users = adminJson(app, "/admin/users?keyword=%E5%B0%8F%E7%8E%8B.dev%2B", admin);
            assertEquals(1, users.path("total").asInt());
            assertEquals("小王.dev+2", users.path("items").get(0).path("username").asText());
            var feedback = adminJson(app, "/admin/feedback?keyword=%E5%B0%8F%E7%8E%8B.dev%2B", admin);
            assertEquals(1, feedback.path("total").asInt());
            assertEquals("小王.dev+2", feedback.path("items").get(0).path("username").asText());
        }
    }

    @Test void registrationRejectsAmbiguousAndInvisibleUsernames() throws Exception {
        try (var app = start()) {
            String email = "invalid-username@example.test", code = emailCode(app, email);
            for (String name : java.util.List.of("邮箱@冒用", "空 格", "两\n行", "两\t段", "内\u00A0空", "内\u0007控",
                    "双\u202E向", "私\uE000用", "𠮷", "中".repeat(33))) {
                var response = register(app, name, email, code);
                assertEquals(400, response.statusCode(), response.body());
                var error = json.readTree(response.body());
                assertEquals("INVALID_REQUEST", error.path("code").asText());
                assertEquals("username", error.path("details").path("field").asText());
                assertTrue(error.path("message").asText().contains("空格"));
            }
            token(register(app, "有效名", email, code));
        }
    }

    @Test void auditCsvTreatsSymbolLeadingUsernamesAsText() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            for (String name : java.util.List.of("=cmd", "+sum")) {
                String email = "csv-" + name.substring(1) + "@example.test";
                var registration = register(app, name, email, emailCode(app, email));
                token(registration);
                String id = json.readTree(registration.body()).path("userId").asText();
                var promote = request(app, "PATCH", "/admin/users/" + id + "/role",
                    "{\"role\":\"ROLE_ADMIN\"}", admin, null);
                assertEquals(200, promote.statusCode(), promote.body());
                String operator = token(login(app, name, "Acceptance-Student-92"));
                var csv = request(app, "GET", "/admin/audit/export?action=audit_exported", null, operator, null);
                assertEquals(200, csv.statusCode(), csv.body());
                assertTrue(csv.body().contains(",\"'" + name + "\",\"audit_exported\""), csv.body());
                assertFalse(csv.body().contains(",\"" + name + "\","), csv.body());
            }
        }
    }

    HttpResponse<String> sendCode(ConfigurableApplicationContext app,String purpose,String email,String token) throws Exception {
        return request(app,"POST","/auth/"+purpose+"/code",json.writeValueAsString(java.util.Map.of("email",email)),token,null);
    }

    String emailCode(ConfigurableApplicationContext app,String email) throws Exception {
        var sent=sendCode(app,"register",email,null);
        assertEquals(200,sent.statusCode(),sent.body());
        return captured(app,email);
    }

    String captured(ConfigurableApplicationContext app,String email) {
        var mail=(dev.codesomething.auth.VerificationMail.Capture)app.getBean(dev.codesomething.auth.VerificationMail.class);
        var matcher=java.util.regex.Pattern.compile(" [0-9]{6}").matcher(mail.latest(email).body());
        assertTrue(matcher.find());
        return matcher.group().strip();
    }

    @Test void registrationAndPasswordChangeRequireAtLeastNineCharacters() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            String code = emailCode(app,"short-password@example.test");
            var registration = new java.util.HashMap<>(java.util.Map.of("username", "short-password-student",
                "email", "short-password@example.test", "code", code, "password", "Abcd1234"));
            assertEquals(400, request(app, "POST", "/auth/register", json.writeValueAsString(registration), null, null).statusCode());
            registration.put("password", "abcdabcda");
            String student = token(request(app, "POST", "/auth/register", json.writeValueAsString(registration), null, null));
            assertEquals(400, request(app, "POST", "/auth/password",
                "{\"currentPassword\":\"abcdabcda\",\"newPassword\":\"Wxyz9876\"}", student, null).statusCode());
            token(request(app, "POST", "/auth/password",
                "{\"currentPassword\":\"abcdabcda\",\"newPassword\":\"Wxyz98765\"}", student, null));
            token(login(app, "short-password-student", "Wxyz98765"));
        }
    }

    HttpResponse<String> request(ConfigurableApplicationContext app, String method, String path,
                                  String body, String token, String cookie) throws Exception {
        return request(app,method,path,body,token,cookie,null);
    }

    HttpResponse<String> request(ConfigurableApplicationContext app, String method, String path,
                                  String body, String token, String cookie, String workspaceKey) throws Exception {
        var builder = HttpRequest.newBuilder(URI.create("http://127.0.0.1:"
            + app.getEnvironment().getProperty("local.server.port") + (path.startsWith("/api/") ? path : "/api/v1" + path)))
            .header("Content-Type", "application/json");
        if (token != null) builder.header("Authorization", "Bearer " + token);
        if (cookie != null) builder.header("Cookie", cookie);
        if (workspaceKey != null) builder.header("X-CS-Workspace-Authorization","Bearer "+workspaceKey);
        return client.send(builder.method(method, body == null ? HttpRequest.BodyPublishers.noBody()
            : HttpRequest.BodyPublishers.ofString(body)).build(), HttpResponse.BodyHandlers.ofString());
    }

    String token(HttpResponse<String> response) {
        assertEquals(200, response.statusCode(), response.body());
        return json.readTree(response.body()).get("token").asText();
    }

    HttpResponse<String> login(ConfigurableApplicationContext app, String username, String password) throws Exception {
        return request(app, "POST", "/auth/login", json.writeValueAsString(java.util.Map.of("username", username, "password", password)), null, null);
    }

    HttpResponse<String> register(ConfigurableApplicationContext app,String username) throws Exception {
        String email = username+"@example.test";
        return register(app, username,email,emailCode(app,email));
    }

    HttpResponse<String> register(ConfigurableApplicationContext app, String username, String email, String code) throws Exception {
        return request(app, "POST", "/auth/register", json.writeValueAsString(java.util.Map.of(
            "username",username,"password","Acceptance-Student-92","email",email,"code",code)), null, null);
    }

    @Test void adminOverviewCountsTheBootstrapAdministratorSeparately() throws Exception {
        try (var app = start()) {
            String admin = token(login(app, "admin", "Initial-Admin-Password-92"));
            var response = request(app, "GET", "/admin/analytics/overview", null, admin, null);
            assertEquals(200, response.statusCode(), response.body());
            var overview = json.readTree(response.body());
            assertEquals(0, overview.path("registered").asInt(-1));
            assertEquals(1, overview.path("administrators").asInt(-1));
        }
    }

    @Test void adminIndexBackfillsFiftyPhysicalDatabasesAndProjectsNewCommits() throws Exception {
        var primary = fixtureDatabase(data.resolve("codesomething.db"));
        var template = fixtureDatabase(data.resolve("learner-template.db"));
        var learners = new java.util.ArrayList<String>();
        var instant = java.time.Instant.now().minusSeconds(60).toString();
        template.update("INSERT INTO workspace_bindings VALUES('binding','browser','http-json-basics','1.1.0','run-server','hash',?)",instant);
        for (int row=0;row<20;row++) {
            String id = "%08x-0000-0000-0000-000000000000".formatted(row+1);
            template.update("INSERT INTO submissions VALUES(?,'binding','http-json-basics','1.1.0','run-server','digest',?,?)",
                id,"class TaskServer {}".getBytes(java.nio.charset.StandardCharsets.UTF_8),instant);
            template.update("""
                INSERT INTO check_jobs(id,submission_id,binding_id,idempotency_key,status,created_at)
                VALUES(?,?,'binding',?,'passed',?)
                """,id,id,id,instant);
            template.update("""
                INSERT INTO sql_attempts(id,course_version,stage_id,mode,source,digest,idempotency_key,status,created_at)
                VALUES(?,'1.0.0','sql-read','check','SELECT 1','digest',?,'environment_error',?)
                """,id,id,instant);
        }
        template.update("""
            INSERT INTO stage_completions VALUES('done','http-json-basics','1.1.0','run-server',
                '00000001-0000-0000-0000-000000000000','00000001-0000-0000-0000-000000000000',NULL,'digest','rule',?)
            """,instant);
        var physical = java.nio.file.Files.createDirectory(data.resolve("learners"));
        for (int row=0;row<50;row++) {
            String owner=java.util.UUID.randomUUID().toString();
            learners.add(owner);
            java.nio.file.Files.copy(data.resolve("learner-template.db"),physical.resolve(owner+".db"));
            primary.update("""
                INSERT INTO users(id,username,password_hash,role,status,created_at,updated_at)
                VALUES(?,?,'fixture-only','ROLE_STUDENT','active',?,?)
                """,owner,"fixture-"+row,instant,instant);
        }
        try (var app=start("--logging.level.org.flywaydb=WARN")) {
            String admin=token(login(app,"admin","Initial-Admin-Password-92"));
            var overview=adminJson(app,"/admin/analytics/overview",admin);
            assertEquals(50,overview.path("registered").asInt());
            assertEquals(2000,overview.path("submissions").asInt());
            var time=adminJson(app,"/admin/analytics/activity-timeline?hours=24",admin);
            int submissions=0;
            for (var bucket:time) submissions+=bucket.path("submissions").asInt();
            assertEquals(2000,submissions);
            var jobs=adminJson(app,"/admin/jobs?courseId=sql-foundations&keyword=00000001&page=2&size=3",admin);
            assertEquals(50,jobs.path("total").asInt());
            assertEquals(3,jobs.path("items").size());
            var users=adminJson(app,"/admin/users?role=ROLE_STUDENT",admin);
            assertEquals(50,users.path("total").asInt());
            assertEquals(1,users.path("items").get(0).path("completed").asInt());
            assertTrue(adminJson(app,"/admin/system/health",admin).path("database").path("bytes").asLong()>0);

            // A committed judge transition is indexed without a startup rescan.
            var storage=app.getBean(dev.codesomething.storage.LearningDataSource.class);
            String owner=learners.getFirst(), id="00000001-0000-0000-0000-000000000000";
            var tenant=storage.learning(owner);
            tenant.update("UPDATE sql_attempts SET status='timed_out' WHERE id=?",id);
            String filter="/admin/jobs?status=timed_out&userId="+owner;
            var refreshed=awaitAdmin(app,filter,admin,node->node.path("total").asInt()==1);
            assertEquals(owner,refreshed.path("items").get(0).path("user_id").asText());
            tenant.update("DELETE FROM stage_completions");
            awaitAdmin(app,"/admin/users?keyword=fixture-0",admin,node->node.path("items").get(0).path("completed").asInt()==0);

            latency(app,"/admin/analytics/overview",admin);
            latency(app,"/admin/jobs?courseId=sql-foundations&page=25",admin);
            // Index-backed reads still include records when a tenant file is unavailable.
            java.nio.file.Files.move(physical.resolve(owner+".db"),physical.resolve(owner+".offline"));
            assertEquals(2000,adminJson(app,"/admin/jobs",admin).path("total").asInt());
            assertEquals(2000,adminJson(app,"/admin/analytics/overview",admin).path("submissions").asInt());
            assertEquals(1,adminJson(app,filter,admin).path("total").asInt());
        }
    }

    @Test void taskProjectEvidenceOnlyContainsRealPassingSnapshotsForTheCurrentLearner() throws Exception {
        try (var app = start()) {
            String first = token(register(app,"project-card-owner"));
            String second = token(register(app,"project-card-neighbor"));
            String owner = json.readTree(request(app, "GET", "/auth/me", null, first, null).body()).path("userId").asText();
            var storage = app.getBean(dev.codesomething.storage.LearningDataSource.class);
            storage.inLearningTransaction(owner, jdbc -> {
                for (String stage : java.util.List.of("a-read", "a-create", "a-pagination", "a-transfer")) {
                    String now = "2026-12-02T00:00:00Z";
                    String digest = "snapshot-" + stage;
                    jdbc.update("INSERT INTO workspace_bindings VALUES(?,'browser','task-manager','1.0.0',?,'hash',?)", stage, stage, now);
                    jdbc.update("INSERT INTO submissions VALUES(?,?,'task-manager','1.0.0',?,?,?,?)",
                        stage, stage, stage, digest, new byte[]{0}, now);
                    String report = json.writeValueAsString(java.util.Map.of(
                        "snapshotDigest", stage.equals("a-transfer") ? "other-snapshot" : digest,
                        "courseVersion", "1.0.0", "stageId", stage, "functionalPassed", true,
                        "assertions", java.util.List.of(java.util.Map.of("passed", !stage.equals("a-pagination")))));
                    jdbc.update("""
                        INSERT INTO check_jobs(id,submission_id,binding_id,idempotency_key,status,report,created_at,finished_at)
                        VALUES(?,?,?,'attempt',?,?,?,?)
                        """, stage, stage, stage, stage.equals("a-create") ? "business_error" : "passed", report, now, now);
                }
                return null;
            });
            String path = "/api/v1/learning/progress/task-manager/1.0.0";
            var mine = json.readTree(request(app,"GET",path,null,first,null).body());
            assertEquals(0, mine.path("completions").size());
            assertEquals(1, mine.path("projectChecks").size());
            assertEquals("a-read", mine.path("projectChecks").get(0).path("stageId").asText());
            assertEquals("snapshot-a-read", mine.path("projectChecks").get(0).path("snapshotDigest").asText());
            var theirs = json.readTree(request(app,"GET",path,null,second,null).body());
            assertTrue(theirs.path("projectChecks").isArray());
            assertEquals(0, theirs.path("projectChecks").size());
        }
    }

    @Test void adminRetryReusesTheOriginalSnapshotAndDoesNotDuplicateJobs() throws Exception {
        try(var app=start("--cs.runner.enabled=true","--cs.runner.docker=unavailable-acceptance-docker")) {
            String admin=token(login(app,"admin","Initial-Admin-Password-92"));
            var storage=app.getBean(dev.codesomething.storage.LearningDataSource.class);
            String id=java.util.UUID.randomUUID().toString();
            String now=java.time.Instant.now().toString();
            storage.inLearningTransaction("admin",jdbc->{
                jdbc.update("INSERT INTO workspace_bindings VALUES('retry-binding','browser','http-json-basics','1.1.0','run-server','hash',?)",now);
                jdbc.update("INSERT INTO submissions VALUES('retry-snapshot','retry-binding','http-json-basics','1.1.0','run-server','digest',?,?)",
                    "class TaskServer {}".getBytes(java.nio.charset.StandardCharsets.UTF_8),now);
                jdbc.update("""
                    INSERT INTO check_jobs(id,submission_id,binding_id,idempotency_key,status,report,created_at)
                    VALUES(?,'retry-snapshot','retry-binding','original','environment_error','{"log":"original"}',?)
                    """,id,now);
                return null;
            });
            awaitAdmin(app,"/admin/jobs",admin,node->node.path("total").asInt()==1);
            var retry=request(app,"POST","/admin/jobs/"+id+"/retry","{}",admin,null);
            assertEquals(202,retry.statusCode(),retry.body());
            String retryId=json.readTree(retry.body()).path("id").asText();
            assertNotEquals(id,retryId);
            var duplicate=request(app,"POST","/admin/jobs/"+id+"/retry","{}",admin,null);
            assertEquals(202,duplicate.statusCode(),duplicate.body());
            assertEquals(retryId,json.readTree(duplicate.body()).path("id").asText());
            assertFalse(json.readTree(duplicate.body()).path("created").asBoolean());
            awaitAdmin(app,"/admin/jobs",admin,node->node.path("total").asInt()==2);
            assertEquals("original",adminJson(app,"/admin/jobs/"+id,admin).path("report").path("log").asText());
            var result=awaitAdmin(app,"/admin/jobs/"+retryId,admin,node->node.path("status").asText().equals("environment_error"));
            assertEquals("retry-snapshot",result.path("submission_id").asText());
            assertEquals("class TaskServer {}",result.path("source").asText());
        }
    }

    @Test void adminExportsReportsThroughABackgroundArchive() throws Exception {
        try(var app=start()) {
            String admin=token(login(app,"admin","Initial-Admin-Password-92"));
            var account=json.readTree(register(app,"report-student").body());
            String owner=account.path("userId").asText();
            String lab="lab-03-single-query";
            var definition=json.readTree(java.nio.file.Files.readString(Path.of("../course-packs/school/database-systems/labs/"+lab+".json")));
            var drafts=new java.util.LinkedHashMap<String,String>();
            var executions=new java.util.LinkedHashMap<String,Object>();
            for (var question:definition.path("questions")) {
                if (question.path("optional").asBoolean()) continue;
                String id=question.path("id").asText(), sql="SELECT 1;";
                String revision=question.path("gradingRevision").asText("");
                String gradingId=lab+"-"+id+(revision.isEmpty()?"":"-"+revision);
                drafts.put(id,sql);
                executions.put(id,java.util.Map.of("sql",sql,
                    "result",java.util.Map.of("status","ok","elapsedMs",1,"tables",java.util.List.of()),
                    "grade",java.util.Map.of("status","correct","score",10,"question",
                        java.util.Map.of("id",gradingId,"points",10,"blankCount",0))));
            }
            var storage=app.getBean(dev.codesomething.storage.LearningDataSource.class);
            storage.learning(owner).update("INSERT INTO school_lab_drafts VALUES('database-systems',?,1,?)",lab,
                json.writeValueAsString(java.util.Map.of("revision",1,"drafts",drafts,"executions",executions)));
            var response=request(app,"POST","/admin/school/reports",json.writeValueAsString(java.util.Map.of(
                "courseId","database-systems","format","markdown","labId",lab,"userId",owner)),admin,null);
            assertEquals(202,response.statusCode(),response.body());
            String path="/admin/school/reports/"+json.readTree(response.body()).path("id").asText();
            var status=awaitAdmin(app,path,admin,node->"ready".equals(node.path("status").asText()));
            assertEquals(owner,status.path("userId").asText());
            assertEquals(lab,status.path("labId").asText());
            assertEquals(1,adminJson(app,"/admin/school/reports",admin).size());
            int port=app.getEnvironment().getRequiredProperty("local.server.port",Integer.class);
            var download=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+"/api/v1"+path+"/download"))
                .header("Authorization","Bearer "+admin).GET().build();
            var zip=client.send(download,HttpResponse.BodyHandlers.ofByteArray());
            assertEquals(200,zip.statusCode());
            assertEquals("application/zip",zip.headers().firstValue("Content-Type").orElse(""));
            try(var archive=new java.util.zip.ZipInputStream(new java.io.ByteArrayInputStream(zip.body()))) {
                assertEquals(owner+"/"+lab+".md",archive.getNextEntry().getName());
                assertTrue(new String(archive.readAllBytes(),java.nio.charset.StandardCharsets.UTF_8).contains("SELECT 1;"));
                assertNull(archive.getNextEntry());
            }
        }
    }

    @Test void adminIndexBackfillsV25SchoolAnalyticsAndTracksBookmarkChanges() throws Exception {
        String owner=java.util.UUID.randomUUID().toString();
        var primary=fixtureDatabase(data.resolve("codesomething.db"),"25");
        var tenant=fixtureDatabase(java.nio.file.Files.createDirectory(data.resolve("learners")).resolve(owner+".db"),"25");
        String now=java.time.Instant.now().toString();
        primary.update("""
            INSERT INTO users(id,username,password_hash,role,status,created_at,updated_at)
            VALUES(?,'historical-student','fixture-only','ROLE_STUDENT','active',?,?)
            """,owner,now,now);
        tenant.update("INSERT INTO learner_bookmarks VALUES('one','school','实验一','数据库原理','/school/example',1)");
        tenant.update("""
            INSERT INTO school_lab_drafts VALUES('database-systems','lab-03-single-query',1,?)
            ""","""
            {"revision":1,"drafts":{"q01":"SELECT * FROM student;"}, "executions":{"q01":{
                "sql":"SELECT * FROM student;","result":{"status":"ok","elapsedMs":3,"tables":[]},"grade":{
                  "status":"correct","question":{"id":"lab-03-single-query-q01-split"}}}}}
            """);
        tenant.update("""
            INSERT INTO school_exam_attempts VALUES('database-systems','one','exam-lab-01',?,
                '{"score":80,"maxScore":100,"elapsedSeconds":10,"completeGrading":true,"mode":"exam"}')
            """, System.currentTimeMillis());
        tenant.update("INSERT INTO school_exam_drafts VALUES('database-systems','two','exam-lab-02',0,'{}')");
        tenant.update("""
            INSERT INTO school_exam_mistakes VALUES('database-systems','wrong-one',
                '{"paperId":"exam-lab-01","item":{"question":{"prompt":"Example question"}},"count":2,"mastered":false,"updatedAt":1}')
            """);
        tenant.update("""
            INSERT INTO tutor_requests(id,course_id,course_version,stage_id,help_level,question,context_manifest,prompt,
                fingerprint,idempotency_key,status,created_at)
            VALUES('tutor-1','http-json-basics','1','run-server','hint','q','{}','p','f','one','completed',?),
                  ('tutor-2','http-json-basics','1','run-server','hint','q','{}','p','f','two','failed',?)
            """,now,now);
        try (var app=start()) {
            String admin=token(login(app,"admin","Initial-Admin-Password-92"));
            var user=adminJson(app,"/admin/users?keyword=historical-student",admin).path("items").get(0);
            assertEquals(1,user.path("bookmarkCount").asInt());
            assertEquals(80,user.path("examBestScore").asInt());
            assertTrue(user.path("schoolRequired").asInt()>0);
            assertEquals(1,user.path("schoolCompleted").asInt());
            var overview=adminJson(app,"/admin/analytics/overview",admin);
            assertEquals(1,overview.path("examCount").asInt());
            assertEquals(1,overview.path("bookmarkCount").asInt());
            assertEquals(1,overview.path("schoolCompleted").asInt());
            assertEquals(1,overview.path("examDraftCount").asInt());
            assertEquals(2,overview.path("mistakes").get(0).path("mistakes").asInt());
            assertEquals(2,overview.path("tutor").path("total").asInt());
            assertEquals(1,overview.path("tutor").path("succeeded").asInt());
            assertEquals(1,overview.path("tutor").path("failed").asInt());
            assertEquals(1,overview.path("tutor").path("learners").asInt());
            assertEquals(30,adminJson(app,"/admin/analytics/activity-timeline?hours=720",admin).size());
            var storage=app.getBean(dev.codesomething.storage.LearningDataSource.class);
            storage.learning(owner).update("DELETE FROM learner_bookmarks WHERE id='one'");
            awaitAdmin(app,"/admin/analytics/overview",admin,node->node.path("bookmarkCount").asInt(-1)==0);
        }
    }

    private org.springframework.jdbc.core.JdbcTemplate fixtureDatabase(Path file) {
        return fixtureDatabase(file,"18");
    }

    private org.springframework.jdbc.core.JdbcTemplate fixtureDatabase(Path file,String version) {
        var sqlite=new org.sqlite.SQLiteDataSource();
        sqlite.setUrl("jdbc:sqlite:"+file);
        org.flywaydb.core.Flyway.configure().dataSource(sqlite).target(version).load().migrate();
        return new org.springframework.jdbc.core.JdbcTemplate(sqlite);
    }

    tools.jackson.databind.JsonNode adminJson(ConfigurableApplicationContext app,String path,String admin) throws Exception {
        var response=request(app,"GET",path,null,admin,null);
        assertEquals(200,response.statusCode(),response.body());
        return json.readTree(response.body());
    }

    tools.jackson.databind.JsonNode awaitAdmin(ConfigurableApplicationContext app,String path,String admin,
            java.util.function.Predicate<tools.jackson.databind.JsonNode> condition) throws Exception {
        var deadline=java.time.Instant.now().plusSeconds(8);
        var result=adminJson(app,path,admin);
        while (!condition.test(result) && java.time.Instant.now().isBefore(deadline)) {
            Thread.sleep(80);
            result=adminJson(app,path,admin);
        }
        assertTrue(condition.test(result),result.toString());
        return result;
    }

    private void latency(ConfigurableApplicationContext app,String path,String admin) throws Exception {
        for(int i=0;i<10;i++) adminJson(app,path,admin);
        long[] samples=new long[40];
        for(int i=0;i<samples.length;i++) {
            long start=System.nanoTime();
            adminJson(app,path,admin);
            samples[i]=(System.nanoTime()-start)/1_000_000;
        }
        java.util.Arrays.sort(samples);
        long p95=samples[37],max=samples[39];
        System.out.printf("50 physical learner databases %s: p50=%d ms p95=%d ms max=%d ms (%d requests)%n",
            path,samples[19],p95,max,samples.length);
        assertTrue(p95<100,"p95="+p95+"ms");
    }

    @Test void loginCreatesRevocableSession() throws Exception {
        try (var app = start()) {
            assertEquals(401, request(app, "GET", "/profiles/me/preferences", null, null, null).statusCode());
            var guest = request(app, "GET", "/auth/session", null, null, null);
            assertEquals(200, guest.statusCode());
            assertEquals(json.readTree("{\"enabled\":true}"), json.readTree(guest.body()));
            var login = request(app, "POST", "/auth/login",
                "{\"username\":\"admin\",\"password\":\"Initial-Admin-Password-92\"}", null, null);
            String access = token(login);
            assertEquals("ROLE_ADMIN", json.readTree(login.body()).path("role").asText());
            assertTrue(json.readTree(login.body()).path("email").isNull());
            String setCookie = login.headers().firstValue("Set-Cookie").orElseThrow();
            assertTrue(setCookie.contains("HttpOnly") && setCookie.contains("Secure") && setCookie.contains("SameSite=Lax"));
            String cookie = setCookie.split(";", 2)[0];
            var status = request(app, "GET", "/auth/session", null, null, cookie);
            assertEquals(200, status.statusCode());
            assertEquals(json.readTree("{\"enabled\":true,\"role\":\"ROLE_ADMIN\"}"), json.readTree(status.body()));
            assertEquals("no-store", status.headers().firstValue("Cache-Control").orElseThrow());
            assertTrue(status.headers().firstValue("Set-Cookie").isEmpty());
            assertEquals(200, request(app, "GET", "/auth/me", null, access, null).statusCode());
            var refresh = request(app, "POST", "/auth/refresh", null, null, cookie);
            String renewed = token(refresh);
            assertEquals(json.readTree(guest.body()), json.readTree(request(app, "GET", "/auth/session", null, null, cookie).body()));
            assertEquals(401, request(app, "POST", "/auth/refresh", null, null, cookie).statusCode());
            assertEquals(200, request(app, "POST", "/auth/logout", null, renewed, null).statusCode());
            assertEquals(401, request(app, "GET", "/auth/me", null, renewed, null).statusCode());
        }
    }

    @Test void migratedPreferencesAndStudentWorkRemainSeparate() throws Exception {
        var sqlite = new org.sqlite.SQLiteDataSource();
        sqlite.setUrl("jdbc:sqlite:" + data.resolve("codesomething.db"));
        org.flywaydb.core.Flyway.configure().dataSource(sqlite).target("16").load().migrate();
        new org.springframework.jdbc.core.JdbcTemplate(sqlite).update("UPDATE learner_preferences SET daily_minutes=90");
        try (var app = start()) {
            String admin = token(login(app,"admin","Initial-Admin-Password-92"));
            assertEquals(400,register(app,"guest","guest@example.test","invalid-code").statusCode());
            var registered = register(app,"student-one");
            String student = token(registered);
            String second = token(register(app,"student-two"));
            assertEquals(400,register(app,"student-three","student-three@example.test","000000").statusCode());
            assertEquals(403,request(app,"GET","/admin/users",null,student,null).statusCode());
            assertEquals(403,request(app,"POST","/workspace-previews","{}",student,null).statusCode());
            assertEquals(200,request(app,"GET","/admin/analytics/overview",null,admin,null).statusCode());
            assertEquals(200,request(app,"PATCH","/profiles/me/preferences","{\"dailyMinutes\":30}",student,null).statusCode());
            assertEquals(30,minutes(app,student));
            assertEquals(60,minutes(app,second));
            assertEquals(90,new org.springframework.jdbc.core.JdbcTemplate(sqlite)
                .queryForObject("SELECT daily_minutes FROM learner_preferences",Integer.class));
            assertEquals(403,request(app,"GET","/profiles/me/preferences",null,admin,null).statusCode());
            String key="acceptance-browser-draft-client-20261120";
            var opened=request(app,"POST","/browser-workspaces",json.writeValueAsString(java.util.Map.of(
                "courseId","http-json-basics","courseVersion","1.1.0","stageId","run-server","clientKey",key)),student,null);
            assertEquals(200,opened.statusCode(),opened.body());
            String binding="/browser-workspaces/"+json.readTree(opened.body()).path("id").asText();
            assertEquals(200,request(app,"GET",binding,null,student,null,key).statusCode());
            assertEquals(401,request(app,"GET",binding,null,second,null,key).statusCode());
            var id = json.readTree(registered.body()).path("userId").asText();
            var lookup = request(app,"GET","/admin/users?keyword=student-&role=ROLE_STUDENT",null,admin,null);
            assertEquals(2,json.readTree(lookup.body()).path("total").asInt(),lookup.body());
            assertEquals(200,request(app,"PATCH","/admin/users/"+id+"/status","{\"status\":\"disabled\"}",admin,null).statusCode());
            assertEquals(401,request(app,"GET","/auth/me",null,student,null).statusCode());
            assertEquals(401,request(app,"GET","/auth/me",null,"invalid.jwt.signature",null).statusCode());
            assertEquals(200,request(app,"PATCH","/admin/users/"+id+"/status","{\"status\":\"active\"}",admin,null).statusCode());
            var reset = request(app,"POST","/admin/users/"+id+"/reset-password","{}",admin,null);
            assertEquals(200,reset.statusCode(),reset.body());
            String temporary = json.readTree(reset.body()).path("temporaryPassword").asText();
            String temporaryToken = token(login(app,"student-one",temporary));
            assertEquals(403,request(app,"GET","/profiles/me/preferences",null,temporaryToken,null).statusCode());
            String changed = token(request(app,"POST","/auth/password",json.writeValueAsString(java.util.Map.of(
                "currentPassword",temporary,"newPassword","New-Student-Password-72")),temporaryToken,null));
            assertEquals(30,minutes(app,changed));
            assertEquals(401,request(app,"GET","/auth/me",null,temporaryToken,null).statusCode());
            assertEquals(200,request(app,"PATCH","/admin/users/"+id+"/role","{\"role\":\"ROLE_ADMIN\"}",admin,null).statusCode());
            assertEquals(401,request(app,"GET","/auth/me",null,changed,null).statusCode());
            String promoted = token(login(app,"student-one","New-Student-Password-72"));
            assertEquals(200,request(app,"GET","/admin/audit",null,promoted,null).statusCode());
            assertEquals(403,request(app,"GET","/profiles/me/preferences",null,promoted,null).statusCode());
            assertEquals(200,request(app,"PATCH","/admin/users/"+id+"/role","{\"role\":\"ROLE_STUDENT\"}",admin,null).statusCode());
        }
        try (var app=start()) {
            assertEquals(30,minutes(app,token(login(app,"student-one","New-Student-Password-72"))));
        }
    }

    @Test void rejectsWeakRegistrationAndLimitsRepeatedLogin() throws Exception {
        try(var app=start()) {
            assertEquals(400,request(app,"POST","/auth/register",
                "{\"username\":\"valid-user\",\"password\":\"123456\",\"email\":\"user@example.test\"}",null,null).statusCode());
            for(int attempt=0;attempt<5;attempt++) assertEquals(401,login(app,"admin","Incorrect-Password-91").statusCode());
            assertEquals(429,login(app,"admin","Initial-Admin-Password-92").statusCode());
        }
        try(var app=start()) {
            var response=login(app,"admin","Initial-Admin-Password-92");
            assertEquals(429,response.statusCode(),response.body());
            assertEquals("ACCOUNT_LOCKED",json.readTree(response.body()).path("code").asText());
        }
    }

    private int minutes(ConfigurableApplicationContext app,String token) throws Exception {
        var response=request(app,"GET","/profiles/me/preferences",null,token,null);
        assertEquals(200,response.statusCode(),response.body());
        return json.readTree(response.body()).path("dailyMinutes").asInt();
    }

    @Test void supplementalQuestionsRespectPublicationAndRevision() throws Exception {
        try(var app=start()) {
            String admin=token(login(app,"admin","Initial-Admin-Password-92"));
            String student=token(register(app,"quiz-student"));
            String draft="""
                {"topic":"sql","prompt":"Which clause filters rows?","options":["ORDER BY","SELECT","GROUP BY","LIMIT","OFFSET","WHERE"],
                 "answer":5,"explanation":"WHERE filters input rows.","status":"draft","revision":0}
                """;
            assertEquals(403,request(app,"POST","/admin/questions",draft,student,null).statusCode());
            var created=request(app,"POST","/admin/questions",draft,admin,null);
            assertEquals(200,created.statusCode(),created.body());
            String id=json.readTree(created.body()).path("id").asText();
            assertEquals(6,json.readTree(created.body()).path("options").size());
            String binary=draft.replace("Which clause filters rows?","Is WHERE a filter?")
                .replace("[\"ORDER BY\",\"SELECT\",\"GROUP BY\",\"LIMIT\",\"OFFSET\",\"WHERE\"]","[\"Yes\",\"No\"]")
                .replace("\"answer\":5","\"answer\":0");
            assertEquals(200,request(app,"POST","/admin/questions",binary,admin,null).statusCode());
            var matches=adminJson(app,"/admin/questions?keyword=FILTER&size=1&page=2",admin);
            assertEquals(2,matches.path("total").asInt());
            assertEquals(1,matches.path("items").size());
            assertEquals(0,json.readTree(request(app,"GET","/reviews/supplemental",null,student,null).body()).size());
            String publish=draft.replace("\"draft\"","\"published\"").replace("\"revision\":0","\"revision\":1");
            assertEquals(200,request(app,"PATCH","/admin/questions/"+id,publish,admin,null).statusCode());
            assertEquals(409,request(app,"PATCH","/admin/questions/"+id,publish,admin,null).statusCode());
            var list=json.readTree(request(app,"GET","/reviews/supplemental?topic=sql",null,student,null).body());
            assertEquals(1,list.size());
            assertFalse(list.get(0).has("answer"));
            String route="/reviews/supplemental/"+id+"/answer";
            assertEquals(409,request(app,"POST",route,"{\"revision\":1,\"option\":0}",student,null).statusCode());
            assertTrue(json.readTree(request(app,"POST",route,"{\"revision\":2,\"option\":5}",student,null).body()).path("correct").asBoolean());
            assertEquals(200,request(app,"POST",route,"{\"revision\":2,\"option\":1}",student,null).statusCode());
            var stats=adminJson(app,"/admin/questions?status=published",admin).path("items").get(0);
            assertEquals(2,stats.path("attempts").asInt());
            assertEquals(1,stats.path("correct").asInt());
            assertEquals(1,stats.path("learners").asInt());
            String archive=publish.replace("\"published\"","\"archived\"").replace("\"revision\":1","\"revision\":2");
            assertEquals(200,request(app,"PATCH","/admin/questions/"+id,archive,admin,null).statusCode());
            assertEquals(404,request(app,"POST",route,"{\"revision\":3,\"option\":0}",student,null).statusCode());
            assertTrue(request(app,"GET","/admin/audit?action=question_updated",null,admin,null).body().contains(id));
            assertEquals(204,request(app,"DELETE","/admin/questions/"+id,null,admin,null).statusCode());
            assertEquals(0,adminJson(app,"/admin/questions?status=archived",admin).path("total").asInt());
        }
    }

    @Test void invitationRevocationPreservesRegistrationsAndAppearsInFilteredAudit() throws Exception {
        try(var app=start()) {
            String admin=token(login(app,"admin","Initial-Admin-Password-92"));
            var creation=request(app,"POST","/admin/invitations","{\"maxUses\":2,\"hours\":1,\"note\":\"数据库实验\"}",admin,null);
            assertEquals(200,creation.statusCode(),creation.body());
            String code=json.readTree(creation.body()).path("code").asText();
            String student=token(register(app,"invite-linked"));
            var invitation=adminJson(app,"/admin/invitations?status=active",admin).get(0);
            String id=invitation.path("id").asText();
            assertEquals("数据库实验",invitation.path("note").asText());
            assertEquals(0,invitation.path("registered").size());
            assertEquals(403,request(app,"DELETE","/admin/invitations/"+id,null,student,null).statusCode());
            assertEquals(204,request(app,"DELETE","/admin/invitations/"+id,null,admin,null).statusCode());
            assertEquals(400,register(app,"invite-blocked","blocked@example.test",code).statusCode());
            assertEquals(200,login(app,"invite-linked","Acceptance-Student-92").statusCode());
            assertEquals(id,adminJson(app,"/admin/invitations?status=revoked",admin).get(0).path("id").asText());
            var csv=request(app,"GET","/admin/audit/export?action=invite_revoked&operator=admin&keyword="+id,null,admin,null);
            assertEquals(200,csv.statusCode(),csv.body());
            assertTrue(csv.body().contains(id));
            assertFalse(csv.body().contains("invite_created"));
        }
    }

    @Test void publicTutorStreamsOnlyToTheRequestOwner() throws Exception {
        String fixture=Path.of("src/test/resources/fake-app-server.mjs").toAbsolutePath().toString().replace('\\','/');
        try(var app=start("--cs.tutor.public-enabled=true","--cs.tutor.binary=node",
            "--cs.tutor.arguments=[\""+fixture+"\"]")) {
            String admin=token(login(app,"admin","Initial-Admin-Password-92"));
            String student=token(register(app,"tutor-student"));
            var created=request(app,"POST","/tutor/requests","""
                {"courseId":"http-json-basics","courseVersion":"1.1.0","stageId":"json","level":"concept",
                 "question":"How does JSON represent false?","includeLesson":true,"idempotencyKey":"public-tutor"}
                """,student,null);
            assertEquals(200,created.statusCode(),created.body());
            String route="/tutor/requests/"+json.readTree(created.body()).path("id").asText();
            assertEquals(403,request(app,"GET",route+"/events",null,admin,null).statusCode());
            String anotherStudent=token(register(app,"other-tutor-student"));
            assertEquals(404,request(app,"GET",route+"/events",null,anotherStudent,null).statusCode());
            var stream=request(app,"GET",route+"/events",null,student,null);
            assertEquals(200,stream.statusCode(),stream.body());
            assertTrue(stream.headers().firstValue("Content-Type").orElse("").startsWith("text/event-stream"));
            assertTrue(stream.body().contains("event:state") && stream.body().contains("\"status\":\"completed\""),stream.body());
        }
    }
}
