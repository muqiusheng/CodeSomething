package dev.codesomething.school;

import dev.codesomething.api.ApiException;
import dev.codesomething.storage.LearningDataSource;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
class ExamStore {
    record Draft(String id, String paperId, String title, String mode, int minutes, long startedAt, long revision,
                 List<String> questionIds, Map<String, List<String>> order, Map<String, List<String>> answers,
                 List<String> stars, Map<String, Integer> paperRevisions) {}
    record Summary(String id, String paperId, String title, String mode, int score, int maxScore, String level,
                   Map<String, Integer> scores, long elapsedSeconds, long submittedAt, boolean completeGrading) {}
    record Item(ExamCatalog.VisibleQuestion question, List<String> answer, int score, String status, String explanation,
                List<String> correct, List<List<String>> acceptedBlanks, String referenceSql, List<ExamSqlRunner.CheckResult> checks,
                ExamSqlScript.Diagnostic sqlError, String referenceAnswer, List<ExamCatalog.RubricPoint> rubric) {
        Item(ExamCatalog.VisibleQuestion question, List<String> answer, int score, String status, String explanation,
             List<String> correct, List<List<String>> acceptedBlanks, String referenceSql, List<ExamSqlRunner.CheckResult> checks,
             ExamSqlScript.Diagnostic sqlError) {
            this(question, answer, score, status, explanation, correct, acceptedBlanks, referenceSql, checks, sqlError, null, null);
        }

        Item selfGraded(List<Integer> selection) {
            if (!question.kind().equals("subjective") || answer.stream().allMatch(String::isBlank))
                throw ApiException.invalid("question", "请先完成主观题作答。");
            int earned = ExamRules.rubricScore(rubric, selection);
            String result = earned == question.points() ? "correct" : earned > 0 ? "partial" : "wrong";
            return new Item(question, answer, earned, result, explanation, correct, acceptedBlanks, referenceSql,
                checks, sqlError, referenceAnswer, rubric);
        }
        Item(ExamCatalog.VisibleQuestion question, List<String> answer, int score, String status, String explanation,
             List<String> correct, List<List<String>> acceptedBlanks, String referenceSql, List<ExamSqlRunner.CheckResult> checks) {
            this(question, answer, score, status, explanation, correct, acceptedBlanks, referenceSql, checks, null);
        }
    }
    record Attempt(Summary summary, List<Item> items) {}
    record Mistake(String paperId, String paperTitle, String attemptId, Item item, int count, boolean mastered, long updatedAt) {}
    record TopicScoring(String labId, List<String> tags, int points, int score) {}

    private final JdbcTemplate jdbc;
    private final LearningDataSource sources;
    private final JsonMapper json;

    ExamStore(JdbcTemplate jdbc, LearningDataSource sources, JsonMapper json) {
        this.jdbc = jdbc;
        this.sources = sources;
        this.json = json;
    }

    List<Draft> drafts(String course) {
        return jdbc.query("SELECT payload FROM school_exam_drafts WHERE course_id=?",
            (row, i) -> json.readValue(row.getString(1), Draft.class), course);
    }

    Draft draft(String course, String id) {
        return jdbc.query("SELECT payload FROM school_exam_drafts WHERE course_id=? AND id=?",
            (row, i) -> json.readValue(row.getString(1), Draft.class), course, id).stream().findFirst().orElseThrow(ExamCatalog::missing);
    }

    Draft start(String course, Draft draft) {
        jdbc.update("INSERT INTO school_exam_drafts(course_id,id,paper_id,revision,payload) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING",
            course, draft.id(), draft.paperId(), draft.revision(), json.writeValueAsString(draft));
        return drafts(course).stream().filter(d -> d.paperId().equals(draft.paperId())).findFirst().orElseThrow(ExamStore::conflict);
    }

    Draft save(String course, Draft draft) {
        if (jdbc.update("UPDATE school_exam_drafts SET revision=?,payload=? WHERE course_id=? AND id=? AND revision=?",
            draft.revision(), json.writeValueAsString(draft), course, draft.id(), draft.revision() - 1) != 1) throw conflict();
        return draft;
    }

    void abandon(String course, String paper, String id, long revision) {
        if (jdbc.update("DELETE FROM school_exam_drafts WHERE course_id=? AND paper_id=? AND id=? AND revision=?",
            course, paper, id, revision) != 1) throw conflict();
    }

    List<Summary> history(String course) {
        return jdbc.query("SELECT payload FROM school_exam_attempts WHERE course_id=? ORDER BY submitted_at DESC,id DESC",
            (row, i) -> json.readValue(row.getString(1), Summary.class), course);
    }

    List<TopicScoring> latestScoring(String course) {
        return jdbc.query("""
            WITH ranked AS (
                SELECT i.rowid AS item_rowid, ROW_NUMBER() OVER (
                    PARTITION BY i.question_id ORDER BY a.submitted_at DESC, a.rowid DESC
                ) AS rank
                FROM school_exam_attempt_items i
                JOIN school_exam_attempts a ON a.course_id=i.course_id AND a.id=i.attempt_id
                WHERE i.course_id=? AND (json_extract(i.payload, '$.status') IN ('correct', 'partial', 'wrong')
                    OR (json_extract(i.payload, '$.question.kind')='subjective' AND json_extract(i.payload, '$.status')='unanswered'))
            )
            SELECT json_extract(i.payload, '$.question.labId'), json_extract(i.payload, '$.question.tags'),
                json_extract(i.payload, '$.question.points'), json_extract(i.payload, '$.score')
            FROM ranked JOIN school_exam_attempt_items i ON i.rowid=ranked.item_rowid WHERE rank=1
            """, (row, i) -> new TopicScoring(row.getString(1), List.of(json.readValue(row.getString(2), String[].class)),
                row.getInt(3), row.getInt(4)), course);
    }

    record UnscoredAnswer(String labId, List<String> tags) {}

    List<UnscoredAnswer> unscoredAnswers(String course) {
        return jdbc.query("""
            SELECT DISTINCT json_extract(i.payload, '$.question.labId'),
                json_extract(i.payload, '$.question.tags')
            FROM school_exam_attempt_items i
            WHERE i.course_id=? AND json_extract(i.payload, '$.status') IN ('pending_review', 'unavailable')
                AND EXISTS (SELECT 1 FROM json_each(i.payload, '$.answer')
                    WHERE type='text' AND length(trim(value)) > 0)
            """, (row, index) -> new UnscoredAnswer(row.getString(1),
                List.of(json.readValue(row.getString(2), String[].class))), course);
    }

    static Attempt scored(Summary previous, List<Item> items) {
        var scores = new LinkedHashMap<String, Integer>();
        previous.scores().keySet().forEach(kind -> scores.put(kind, 0));
        items.forEach(item -> scores.merge(item.question().kind(), item.score(), Integer::sum));
        int score = scores.values().stream().mapToInt(Integer::intValue).sum();
        int max = previous.maxScore();
        boolean pending = items.stream().anyMatch(item -> item.status().equals("pending_review"));
        boolean unavailable = items.stream().anyMatch(item -> item.status().equals("unavailable"));
        String level = pending ? "待主观题自评" : unavailable ? "SQL 判题待补"
            : score * 100 >= max * 85 ? "优秀" : score * 100 >= max * 60 ? "及格" : "待提升";
        return new Attempt(new Summary(previous.id(), previous.paperId(), previous.title(), previous.mode(), score,
            max, level, scores, previous.elapsedSeconds(), previous.submittedAt(), !pending && !unavailable), items);
    }

    Optional<Attempt> findAttempt(String course, String id, String paper) {
        return findAttempt(jdbc, course, id, paper);
    }

    private Optional<Attempt> findAttempt(JdbcTemplate tx, String course, String id, String paper) {
        return tx.query("""
            SELECT a.payload, i.payload FROM school_exam_attempts a
            LEFT JOIN school_exam_attempt_items i ON i.course_id=a.course_id AND i.attempt_id=a.id
            WHERE a.course_id=? AND a.id=? AND a.paper_id=? ORDER BY i.rowid
            """, rows -> {
                if (!rows.next()) return Optional.empty();
                var summary = json.readValue(rows.getString(1), Summary.class);
                var items = new ArrayList<Item>();
                do {
                    var payload = rows.getString(2);
                    if (payload != null) items.add(json.readValue(payload, Item.class));
                } while (rows.next());
                return Optional.of(new Attempt(summary, List.copyOf(items)));
            }, course, id, paper);
    }

    Attempt submit(String course, Draft draft, Attempt report, Map<String, ExamCatalog.Paper> origins) {
        return sources.inLearningTransaction(LearningDataSource.owner(), tx -> {
            if (tx.update("DELETE FROM school_exam_drafts WHERE course_id=? AND id=? AND revision=?",
                course, draft.id(), draft.revision()) != 1) throw conflict();
            var summary = report.summary();
            tx.update("INSERT INTO school_exam_attempts(course_id,id,paper_id,submitted_at,payload) VALUES(?,?,?,?,?)",
                course, summary.id(), summary.paperId(), summary.submittedAt(), json.writeValueAsString(summary));
            for (var item : report.items()) {
                tx.update("INSERT INTO school_exam_attempt_items(course_id,attempt_id,question_id,payload) VALUES(?,?,?,?)",
                    course, summary.id(), item.question().id(), json.writeValueAsString(item));
                if (Set.of("unavailable", "pending_review").contains(item.status())) continue;
                var prior = findMistake(tx, course, item.question().id());
                if (item.score() < item.question().points()) {
                    var origin = origins.get(item.question().id());
                    updateMistake(tx, course, new Mistake(origin.id(), origin.title(), summary.id(), item,
                        prior.map(Mistake::count).orElse(0) + 1, false, summary.submittedAt()));
                } else if (prior.isPresent()) {
                    var old = prior.get();
                    updateMistake(tx, course, new Mistake(old.paperId(), old.paperTitle(), old.attemptId(),
                        old.item(), old.count(), true, summary.submittedAt()));
                }
            }
            return report;
        });
    }

    Attempt selfGrade(String course, String paper, String attemptId, String questionId, List<Integer> selection,
                      ExamCatalog.Paper origin) {
        return sources.inLearningTransaction(LearningDataSource.owner(), tx -> {
            var report = findAttempt(tx, course, attemptId, paper).orElseThrow(ExamCatalog::missing);
            var old = report.items().stream().filter(item -> item.question().id().equals(questionId)).findFirst()
                .orElseThrow(ExamCatalog::missing);
            var item = old.selfGraded(selection);
            if (!old.status().equals("pending_review")) {
                if (old.score() == item.score()) return report;
                throw conflict();
            }
            var result = scored(report.summary(), report.items().stream().map(i -> i == old ? item : i).toList());
            tx.update("UPDATE school_exam_attempt_items SET payload=? WHERE course_id=? AND attempt_id=? AND question_id=?",
                json.writeValueAsString(item), course, attemptId, questionId);
            tx.update("UPDATE school_exam_attempts SET payload=? WHERE course_id=? AND id=?",
                json.writeValueAsString(result.summary()), course, attemptId);

            var latest = tx.queryForList("""
                SELECT a.id FROM school_exam_attempts a
                JOIN school_exam_attempt_items i ON i.course_id=a.course_id AND i.attempt_id=a.id
                WHERE a.course_id=? AND i.question_id=? AND json_extract(i.payload, '$.status') <> 'pending_review'
                ORDER BY a.submitted_at DESC, a.rowid DESC LIMIT 1
                """, String.class, course, questionId);
            if (!latest.isEmpty() && latest.getFirst().equals(attemptId)) {
                var prior = findMistake(tx, course, questionId);
                long time = System.currentTimeMillis();
                if (item.score() < item.question().points()) {
                    updateMistake(tx, course, new Mistake(origin == null ? paper : origin.id(),
                        origin == null ? result.summary().title() : origin.title(), attemptId, item,
                        prior.map(Mistake::count).orElse(0) + 1, false, time));
                } else prior.ifPresent(mistake -> updateMistake(tx, course, new Mistake(mistake.paperId(),
                    mistake.paperTitle(), mistake.attemptId(), mistake.item(), mistake.count(), true, time)));
            }
            return result;
        });
    }

    List<Mistake> mistakes(String course) {
        return jdbc.query("SELECT payload FROM school_exam_mistakes WHERE course_id=?",
            (row, i) -> json.readValue(row.getString(1), Mistake.class), course);
    }

    Mistake mistake(String course, String id) {
        return findMistake(jdbc, course, id).orElseThrow(ExamCatalog::missing);
    }

    Mistake mastery(String course, String id, boolean mastered) {
        return mastery(course, id, mastered, null);
    }

    Mistake mastery(String course, String id, boolean mastered, String expectedAttempt) {
        return sources.inLearningTransaction(LearningDataSource.owner(), tx -> {
            var old = findMistake(tx, course, id).orElseThrow(ExamCatalog::missing);
            if (expectedAttempt != null && !old.attemptId().equals(expectedAttempt)) throw conflict();
            var next = new Mistake(old.paperId(), old.paperTitle(), old.attemptId(), old.item(), old.count(), mastered, System.currentTimeMillis());
            updateMistake(tx, course, next);
            return next;
        });
    }

    private Optional<Mistake> findMistake(JdbcTemplate tx, String course, String id) {
        return tx.query("SELECT payload FROM school_exam_mistakes WHERE course_id=? AND question_id=?",
            (row, i) -> json.readValue(row.getString(1), Mistake.class), course, id).stream().findFirst();
    }

    private void updateMistake(JdbcTemplate tx, String course, Mistake item) {
        tx.update("""
            INSERT INTO school_exam_mistakes(course_id,question_id,payload) VALUES(?,?,?)
            ON CONFLICT(course_id,question_id) DO UPDATE SET payload=excluded.payload
            """, course, item.item().question().id(), json.writeValueAsString(item));
    }

    static ApiException conflict() {
        return new ApiException(HttpStatus.CONFLICT, "SCHOOL_EXAM_REVISION", "当前作答已在另一页面保存或交卷。请复制未保存内容后重新载入。", Map.of());
    }
}
