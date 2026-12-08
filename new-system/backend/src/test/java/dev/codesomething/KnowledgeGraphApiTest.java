package dev.codesomething;

import dev.codesomething.auth.VerificationMail;
import dev.codesomething.storage.LearningDataSource;
import jakarta.servlet.Filter;
import java.nio.file.Path;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;

class KnowledgeGraphApiTest {
    private static final String ROOT = "/api/v1/knowledge-graph";
    private static final String DATABASE = ROOT + "/database-systems";
    private static final String OUTSIDE = ROOT + "/web-journey";
    private static final String LAB = "lab-01-workbench";
    private static final String NOTE = DATABASE + "/nodes/primary-key";
    private static final String NOTE_BODY = """
        {"note":"  主键标识一行数据。  ","pinned":true,"confidence":"solid"}
        """;
    private static final String NOW = "2026-01-01T00:00:00Z";
    private final JsonMapper json = JsonMapper.builder().build();

    @TempDir Path data;

    @Test void listsRealGraphsAndRequiresOwnershipForNotesAndEvidence() throws Exception {
        try (var app = start(true)) {
            var mvc = mvc(app);
            assertEquals("AUTH_REQUIRED", call(mvc, get(ROOT), 401).path("code").asText());
            assertEquals("AUTH_REQUIRED", call(mvc, put(NOTE + "/note").contentType(MediaType.APPLICATION_JSON)
                .content(NOTE_BODY), 401).path("code").asText());

            var admin = auth(mvc, "/login", Map.of("username", "admin", "password", "Initial-Admin-Password-92"));
            assertEquals("STUDENT_REQUIRED", call(mvc, get(ROOT).header("Authorization", bearer(admin)), 403).path("code").asText());
            var first = register(app, mvc, "graph-student-a");
            var second = register(app, mvc, "graph-student-b");

            var graphs = call(mvc, get(ROOT).header("Authorization", bearer(first)), 200).path("graphs");
            assertEquals(3, graphs.size());
            assertEquals("database-systems", graphs.get(0).path("id").asText());
            assertEquals("information-security", graphs.get(1).path("id").asText());
            assertEquals("web-journey", graphs.get(2).path("id").asText());
            assertEquals(28, graphs.get(0).path("totalNodes").asInt());
            assertEquals(26, graphs.get(1).path("totalNodes").asInt());
            assertEquals(27, graphs.get(2).path("totalNodes").asInt());

            var saved = call(mvc, note(NOTE_BODY).header("Authorization", bearer(first)), 200);
            assertEquals("主键标识一行数据。", saved.path("note").asText());
            assertEquals("database-systems", saved.path("graphId").asText());
            assertEquals("primary-key", saved.path("nodeId").asText());
            assertTrue(saved.path("pinned").asBoolean());
            assertDoesNotThrow(() -> Instant.parse(saved.path("updatedAt").asText()));

            var firstDb = app.getBean(LearningDataSource.class).learning(first.path("userId").asText());
            score(firstDb, "latest", 1, "one", LAB, List.of("主键"), 10);
            var firstNode = call(mvc, get(NOTE).header("Authorization", bearer(first)), 200).path("node");
            assertEquals("mastered", firstNode.path("status").asText());
            assertEquals("solid", firstNode.path("confidence").asText());
            assertTrue(firstNode.path("hasNote").asBoolean());
            assertEquals(saved.path("updatedAt"), firstNode.path("noteUpdatedAt"));
            var secondNode = call(mvc, get(NOTE).header("Authorization", bearer(second)), 200).path("node");
            assertEquals("not_started", secondNode.path("status").asText());
            assertEquals("", secondNode.path("note").asText());
            assertTrue(secondNode.path("noteUpdatedAt").isNull());
            assertFalse(secondNode.path("pinned").asBoolean());
            assertEquals("unset", secondNode.path("confidence").asText());

            var cleared = call(mvc, note("""
                {"note":" ","pinned":false,"confidence":"shaky"}
                """).header("Authorization", bearer(first)), 200);
            assertEquals("", cleared.path("note").asText());
            firstNode = call(mvc, get(NOTE).header("Authorization", bearer(first)), 200).path("node");
            assertEquals("mastered", firstNode.path("status").asText());
            assertEquals("shaky", firstNode.path("confidence").asText());
            assertFalse(firstNode.path("hasNote").asBoolean());

            for (var invalid : List.of(
                "{\"note\":42,\"pinned\":false,\"confidence\":\"unset\"}",
                "{\"note\":\"\",\"pinned\":\"false\",\"confidence\":\"unset\"}",
                "{\"note\":\"\",\"confidence\":\"unset\"}",
                "{\"note\":\"\",\"pinned\":false,\"confidence\":\"confident\"}",
                json.writeValueAsString(Map.of("note", "字".repeat(1001), "pinned", false, "confidence", "unset")))) {
                assertEquals("INVALID_REQUEST", call(mvc, note(invalid).header("Authorization", bearer(first)), 400)
                    .path("code").asText());
            }
            assertEquals("KNOWLEDGE_GRAPH_NOT_FOUND", call(mvc, get(ROOT + "/missing")
                .header("Authorization", bearer(first)), 404).path("code").asText());
            assertEquals("KNOWLEDGE_NODE_NOT_FOUND", call(mvc, put(DATABASE + "/nodes/missing/note")
                .header("Authorization", bearer(first)).contentType(MediaType.APPLICATION_JSON).content(NOTE_BODY),
                404).path("code").asText());
        }
    }

    @Test void schoolProjectionCombinesCurrentLabWorkWithLatestScoresAndRanksPinnedWeakNodes() throws Exception {
        try (var app = start(false)) {
            var mvc = mvc(app);
            var db = app.getBean(JdbcTemplate.class);
            var empty = call(mvc, get(DATABASE), 200);
            assertEquals("ready", find(empty, "relational-model").path("status").asText());
            assertEquals("not_started", find(empty, "primary-key").path("status").asText());
            assertTrue(find(empty, "relational-model").path("scorePercent").isNull());
            assertEquals(34, empty.path("edges").size());

            db.update("INSERT INTO school_exam_attempts VALUES('database-systems','pending','exam-lab-01',1,'{}')");
            var pendingAnswer = (tools.jackson.databind.node.ObjectNode) json.readTree(item("pending-answer", LAB, List.of("主键"), 0));
            pendingAnswer.put("status", "pending_review");
            pendingAnswer.putArray("answer").add("作答内容");
            db.update("INSERT INTO school_exam_attempt_items VALUES('database-systems','pending','pending-answer',?)",
                json.writeValueAsString(pendingAnswer));
            var pending = call(mvc, get(NOTE), 200);
            assertEquals("in_progress", pending.at("/node/status").asText());
            assertTrue(pending.at("/node/scorePercent").isNull());

            score(db, "old", 1, "one", LAB, List.of("主键", "候选键"), 1);
            score(db, "latest", 2, "one", LAB, List.of("主键", "候选键"), 10);
            score(db, "relation", 3, "two", LAB, List.of("关系模型"), 7);
            var graded = call(mvc, get(DATABASE), 200);
            assertEquals("mastered", find(graded, "primary-key").path("status").asText());
            assertEquals("in_progress", find(graded, "relational-model").path("status").asText());
            assertEquals("ready", find(graded, "fk-integrity").path("status").asText());
            assertEquals("relational-model", graded.at("/graph/recommendedNext/nodeId").asText());

            var lab = json.readTree(Path.of("../course-packs/school/database-systems/labs", LAB + ".json").toFile());
            var question = lab.path("questions").get(0);
            String id = question.path("id").asText();
            String gradingId = LAB + "-" + id;
            if (question.hasNonNull("gradingRevision")) gradingId += "-" + question.path("gradingRevision").asText();
            var current = Map.of("sql", "SELECT 1", "grade", json.readTree(item(gradingId, LAB, List.of(), 10)));
            var reviewQuestion = lab.path("questions").get(1);
            String reviewId = reviewQuestion.path("id").asText();
            String reviewGradingId = LAB + "-" + reviewId;
            if (reviewQuestion.hasNonNull("gradingRevision")) reviewGradingId += "-" + reviewQuestion.path("gradingRevision").asText();
            var review = Map.of("sql", "SELECT 2", "grade", json.readTree(item(reviewGradingId, LAB, List.of(), 5)));
            db.update("INSERT INTO school_lab_drafts(course_id,lab_id,revision,payload) VALUES(?,?,1,?)",
                "database-systems", LAB, json.writeValueAsString(Map.of("revision", 1,
                    "drafts", Map.of(id, "SELECT 1", reviewId, "SELECT 2"), "executions", Map.of(id, current, reviewId, review))));
            var detail = call(mvc, get(NOTE), 200);
            assertEquals(1, detail.at("/evidence/labs/0/completed").asInt());
            assertEquals(1, detail.at("/evidence/labs/0/reviewCount").asInt());
            int total = detail.at("/evidence/labs/0/total").asInt();
            assertEquals(Math.round(1100f / (10 + total)), detail.at("/node/scorePercent").asInt());
            assertEquals(10, detail.at("/evidence/examTags/0/earnedPoints").asInt());
            assertEquals("weak", detail.at("/node/status").asText());

            for (int index = 0; index < 9; index++) mistake(db, "foreign-" + index, "外键", false);
            mistake(db, "gone", "外键", true);
            var weak = call(mvc, get(DATABASE), 200);
            assertEquals("fk-integrity", weak.at("/graph/recommendedNext/nodeId").asText());
            assertEquals(9, find(weak, "fk-integrity").path("mistakeCount").asInt());
            var foreign = call(mvc, get(DATABASE + "/nodes/fk-integrity"), 200);
            assertEquals(8, foreign.at("/evidence/mistakes").size());
            assertEquals("/school/database-systems/exams/mistakes", foreign.at("/actions/0/href").asText());
            call(mvc, note(NOTE_BODY), 200);
            var pinned = call(mvc, get(DATABASE), 200);
            assertEquals(1, pinned.at("/graph/stats/pinnedCount").asInt());
            // A pinned weak node with unmet prerequisites cannot outrank a node with more mistakes.
            assertEquals("fk-integrity", pinned.at("/graph/recommendedNext/nodeId").asText());
            db.update("DELETE FROM school_lab_drafts");
            mistake(db, "primary", "主键", false);
            pinned = call(mvc, get(DATABASE), 200);
            assertEquals("primary-key", pinned.at("/graph/recommendedNext/nodeId").asText());
            assertEquals("solid", find(pinned, "primary-key").path("confidence").asText());
            assertEquals("weak", find(pinned, "primary-key").path("status").asText());
        }
    }

    @Test void outsideUsesTheExistingLearnerStatesWithoutWritingProfileSnapshots() throws Exception {
        try (var app = start(false)) {
            var mvc = mvc(app);
            var db = app.getBean(JdbcTemplate.class);
            var empty = call(mvc, get(OUTSIDE + "/nodes/run-server"), 200);
            assertEquals("unverified", empty.at("/evidence/stages/0/state").asText());
            assertEquals("ready", empty.at("/node/status").asText());
            assertTrue(empty.at("/node/scorePercent").isNull());

            complete(db, "run-server");
            complete(db, "fix-response");
            complete(db, "transfer");
            db.update("INSERT INTO learner_corrections VALUES(?,?,?,?,?,?)",
                "assistance", "fix-response", "assisted", "看过示例", "assist-key", NOW);
            db.update("""
                INSERT INTO learner_reviews(id,stage_id,variant,rule_version,status,help,passed,created_at,finished_at,due_at)
                VALUES ('review','transfer',0,'test','completed','none',0,?,?,?)
                """, NOW, NOW, NOW);

            var verified = call(mvc, get(OUTSIDE + "/nodes/run-server"), 200);
            assertEquals("verified", verified.at("/evidence/stages/0/state").asText());
            assertEquals("mastered", verified.at("/node/status").asText());
            var assisted = call(mvc, get(OUTSIDE + "/nodes/fix-response"), 200);
            assertEquals("assisted", assisted.at("/evidence/stages/0/state").asText());
            assertEquals("in_progress", assisted.at("/node/status").asText());
            assertEquals(100, assisted.at("/node/scorePercent").asInt());
            var review = call(mvc, get(OUTSIDE + "/nodes/transfer"), 200);
            assertEquals("needs-review", review.at("/evidence/stages/0/state").asText());
            assertEquals("变式待巩固", review.at("/evidence/stages/0/retention").asText());
            assertEquals("weak", review.at("/node/status").asText());
            assertEquals("transfer", call(mvc, get(OUTSIDE), 200).at("/graph/recommendedNext/nodeId").asText());
            db.update("INSERT INTO learner_corrections VALUES(?,?,?,?,?,?)",
                "dispute", "run-server", "dispute", "对判定有异议", "dispute-key", NOW);
            var disputed = call(mvc, get(OUTSIDE + "/nodes/run-server"), 200);
            assertEquals("disputed", disputed.at("/evidence/stages/0/state").asText());
            assertEquals("weak", disputed.at("/node/status").asText());
            assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM learner_mastery_snapshots", Integer.class));
            assertEquals(0, db.queryForObject("SELECT COUNT(*) FROM learner_evidence", Integer.class));
        }
    }

    private void score(JdbcTemplate db, String attempt, int date, String id, String lab, List<String> tags, int score) {
        db.update("INSERT INTO school_exam_attempts VALUES('database-systems',?,'exam-lab-01',?,'{}')", attempt, date);
        db.update("INSERT INTO school_exam_attempt_items VALUES('database-systems',?,?,?)", attempt, id,
            item(id, lab, tags, score));
    }

    private String item(String id, String lab, List<String> tags, int score) {
        return json.writeValueAsString(Map.of("question", Map.of("id", id, "kind", "choice", "points", 10, "labId", lab,
            "prompt", "题目 " + id, "tags", tags, "blankCount", 0), "score", score,
            "status", score == 10 ? "correct" : score == 0 ? "wrong" : "partial"));
    }

    private void mistake(JdbcTemplate db, String id, String tag, boolean mastered) {
        db.update("INSERT INTO school_exam_mistakes VALUES('database-systems',?,?)", id,
            json.writeValueAsString(Map.of("item", json.readTree(item(id, LAB, List.of(tag), 0)), "paperId", "exam-lab-01",
                "paperTitle", "实验一试卷", "attemptId", "latest", "count", 2, "mastered", mastered, "updatedAt", 42)));
    }

    private void complete(JdbcTemplate db, String stage) {
        db.update("INSERT INTO workspace_bindings VALUES(?,'.','http-json-basics','1.1.0',?,'hash',?)", stage, stage, NOW);
        db.update("INSERT INTO submissions(id,binding_id,course_id,course_version,stage_id,digest,source,created_at) "
            + "VALUES(?,?,'http-json-basics','1.1.0',?,'digest',X'00',?)", stage, stage, stage, NOW);
        db.update("INSERT INTO check_jobs(id,submission_id,binding_id,idempotency_key,status,created_at) VALUES(?,?,?,?,'passed',?)",
            stage, stage, stage, stage, NOW);
        db.update("INSERT INTO stage_completions VALUES(?,'http-json-basics','1.1.0',?,?,?,NULL,'digest','test',?)",
            stage, stage, stage, stage, NOW);
    }

    private JsonNode find(JsonNode detail, String id) {
        for (var node : detail.path("nodes")) if (node.path("id").asText().equals(id)) return node;
        throw new AssertionError("Missing node: " + id);
    }

    private ConfigurableApplicationContext start(boolean publicMode) {
        byte[] key = new byte[48];
        new SecureRandom().nextBytes(key);
        return new SpringApplicationBuilder(CodeSomethingApplication.class).run("--server.port=0",
            "--cs.data-directory=" + data, "--cs.course-directory=" + Path.of("../course-packs").toAbsolutePath(),
            "--cs.runner.enabled=false", "--cs.public=" + publicMode,
            "--cs.runner.mode=" + (publicMode ? "docker_only" : "local_first"), "--cs.mail.mode=capture",
            "--cs.mail.check-domain=false", "--cs.auth.initial-password=Initial-Admin-Password-92",
            "--cs.auth.jwt-secret=" + Base64.getEncoder().encodeToString(key));
    }

    private MockMvc mvc(ConfigurableApplicationContext app) {
        return MockMvcBuilders.webAppContextSetup((WebApplicationContext) app)
            .addFilters(app.getBeanProvider(Filter.class).orderedStream().toArray(Filter[]::new)).build();
    }

    private JsonNode register(ConfigurableApplicationContext app, MockMvc mvc, String name) throws Exception {
        String email = name + "@example.test";
        auth(mvc, "/register/code", Map.of("email", email));
        var mail = (VerificationMail.Capture) app.getBean(VerificationMail.class);
        var code = java.util.regex.Pattern.compile(" [0-9]{6}").matcher(mail.latest(email).body());
        assertTrue(code.find());
        return auth(mvc, "/register", Map.of("username", name, "email", email, "code", code.group().strip(),
            "password", "Acceptance-Student-92"));
    }

    private JsonNode auth(MockMvc mvc, String path, Map<String, String> body) throws Exception {
        return call(mvc, post("/api/v1/auth" + path).contentType(MediaType.APPLICATION_JSON)
            .content(json.writeValueAsString(body)), 200);
    }

    private String bearer(JsonNode auth) { return "Bearer " + auth.path("token").asText(); }

    private MockHttpServletRequestBuilder note(String body) {
        return put(NOTE + "/note").contentType(MediaType.APPLICATION_JSON).content(body);
    }

    private JsonNode call(MockMvc mvc, MockHttpServletRequestBuilder request, int status) throws Exception {
        var response = mvc.perform(request).andReturn().getResponse();
        String body = response.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertEquals(status, response.getStatus(), body);
        return json.readTree(body);
    }
}
