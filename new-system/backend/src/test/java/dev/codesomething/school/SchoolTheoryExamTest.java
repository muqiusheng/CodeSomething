package dev.codesomething.school;

import dev.codesomething.api.ApiException;
import dev.codesomething.storage.LearningDataSource;
import java.nio.file.Path;
import java.text.Normalizer;
import java.util.*;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

class SchoolTheoryExamTest {
    private static final String COURSE = "information-security";
    private static final String PAPER = "exam-ch-01";
    private final JsonMapper json = JsonMapper.builder().build();
    private final SchoolCourseCatalog courses = new SchoolCourseCatalog("../course-packs", json);
    private final ExamCatalog catalog = new ExamCatalog("../course-packs", json, courses);

    @TempDir Path data;

    @Test void validatesAllPapersAndChapterCoverageWithoutLeakingSolutions() {
        var course = courses.course(COURSE);
        assertTrue(course.theory());
        assertTrue(course.labs().isEmpty());
        var chapters = course.chapters().stream().map(SchoolCourseCatalog.LabOutline::id).collect(Collectors.toSet());
        assertEquals(8, chapters.size());
        var pack = catalog.pack(COURSE);
        assertEquals(10, pack.papers().size());
        assertEquals(chapters, pack.papers().stream().filter(paper -> paper.group().equals("specialty"))
            .map(ExamCatalog.Paper::labId).collect(Collectors.toSet()));
        assertEquals(2, pack.papers().stream().filter(paper -> paper.group().equals("mock")).count());
        var prompts = new HashSet<String>();
        for (var paper : pack.papers()) {
            assertEquals(100, paper.questions().stream().mapToInt(ExamCatalog.Question::points).sum());
            assertTrue(paper.questions().size() >= 15);
            var kinds = paper.questions().stream().map(ExamCatalog.Question::kind).collect(Collectors.toSet());
            assertEquals(Set.of("choice", "boolean", "subjective"), kinds);
            if (paper.group().equals("mock"))
                assertEquals(chapters, paper.questions().stream().map(ExamCatalog.Question::labId).collect(Collectors.toSet()));
            for (var question : paper.questions()) {
                assertTrue(prompts.add(Normalizer.normalize(question.prompt(), Normalizer.Form.NFKC).toLowerCase(Locale.ROOT)
                    .replaceAll("(?U)[\\s\\p{P}]+", "")));
                if (question.kind().equals("subjective")) {
                    assertFalse(question.referenceAnswer().isBlank());
                    assertEquals(question.points(), question.rubric().stream().mapToInt(ExamCatalog.RubricPoint::points).sum());
                }
                var visible = json.valueToTree(ExamCatalog.visible(question, List.of()));
                for (var key : List.of("answer", "referenceAnswer", "rubric", "explanation")) assertFalse(visible.has(key));
            }
        }
    }

    @Test void selfAssessmentUpdatesTheOwnedV23AttemptAndMistakes() throws Exception {
        var constructor = LearningDataSource.class.getDeclaredConstructor(String.class, Path.class, boolean.class);
        constructor.setAccessible(true);
        var source = constructor.newInstance("jdbc:sqlite:" + data.resolve("primary.db"), data, true);
        var store = new ExamStore(new JdbcTemplate(source), source, json);
        var controller = new SchoolExamController(catalog, store, null);
        var learner = UUID.randomUUID().toString();
        String attemptId;
        String questionId;
        try (var owner = LearningDataSource.asOwner(learner)) {
            var index = catalog.pack(COURSE).questions();
            var practice = controller.start(COURSE, PAPER, new SchoolExamController.Start("practice", 0, true, null, null));
            var subjective = practice.questions().stream().filter(q -> q.kind().equals("subjective")).findFirst().orElseThrow();
            questionId = subjective.id();
            assertEquals(index.get(questionId).referenceAnswer(), controller.solution(COURSE, PAPER, practice.draft().id(), questionId).referenceAnswer());
            var answer = List.of("课件复习答案\n".repeat(90));
            var checked = controller.check(COURSE, PAPER, practice.draft().id(), questionId,
                new SchoolExamController.Input(answer, null, 0, json.valueToTree(List.of(0, 1))));
            assertEquals(8, checked.score());
            controller.abandon(COURSE, PAPER, practice.draft().id(), 0);
            var exam = controller.start(COURSE, PAPER, new SchoolExamController.Start("exam", 60, true, null, null));
            attemptId = exam.draft().id();
            var forbidden = assertThrows(ApiException.class, () -> controller.solution(COURSE, PAPER, attemptId, questionId));
            assertEquals(HttpStatus.FORBIDDEN, forbidden.status);
            var objective = exam.questions().getFirst();
            var belief = exam.questions().stream().filter(q -> q.kind().equals("boolean")).findFirst().orElseThrow();
            var answers = Map.of(objective.id(), List.of(index.get(objective.id()).answer()),
                belief.id(), List.of(index.get(belief.id()).answer()), questionId, answer);
            var saved = controller.save(COURSE, PAPER, attemptId, new SchoolExamController.Save(0, answers, List.of()));
            assertEquals(answer, controller.work(COURSE, PAPER, attemptId).draft().answers().get(questionId));
            var attempt = controller.submit(COURSE, PAPER, attemptId, new SchoolExamController.Save(saved.revision(), answers, List.of()));
            assertEquals(objective.points() + belief.points(), attempt.summary().score());
            assertFalse(attempt.summary().completeGrading());
            assertEquals("待主观题自评", attempt.summary().level());
            assertEquals(List.of("pending_review", "unanswered", "unanswered"),
                attempt.items().stream().filter(item -> item.question().kind().equals("subjective")).map(ExamStore.Item::status).toList());
            assertEquals(index.get(questionId).rubric(), controller.solution(COURSE, PAPER, attemptId, questionId).rubric());
            assertThrows(ApiException.class, () -> controller.selfGrade(COURSE, PAPER, attemptId, questionId,
                new SchoolExamController.SelfGrade(json.valueToTree(List.of(0, 0)))));
            assertThrows(ApiException.class, () -> controller.selfGrade(COURSE, PAPER, attemptId, questionId,
                new SchoolExamController.SelfGrade(json.valueToTree(List.of(0.5)))));
            assertThrows(ApiException.class, () -> controller.selfGrade(COURSE, PAPER, attemptId, questionId,
                new SchoolExamController.SelfGrade(json.valueToTree(List.of(4)))));
            var selection = new SchoolExamController.SelfGrade(json.valueToTree(List.of(0, 2)));
            var result = controller.selfGrade(COURSE, PAPER, attemptId, questionId, selection);
            assertEquals(16, result.summary().score());
            assertEquals(8, result.summary().scores().get("subjective"));
            assertTrue(result.summary().completeGrading());
            assertEquals(result, controller.report(COURSE, PAPER, attemptId));
            assertEquals(result, controller.selfGrade(COURSE, PAPER, attemptId, questionId, selection));
            assertEquals(1, store.mistake(COURSE, questionId).count());
            assertEquals(8, store.mistake(COURSE, questionId).item().score());
            assertTrue(controller.overview(COURSE).topics().stream().anyMatch(t -> t.points() == 16 && t.score() == 8));
            controller.recheck(COURSE, questionId, new SchoolExamController.Input(answer, null, 0, json.valueToTree(List.of(0, 1, 2, 3))));
            assertTrue(store.mistake(COURSE, questionId).mastered());
        }
        try (var owner = LearningDataSource.asOwner(UUID.randomUUID().toString())) {
            var forbidden = assertThrows(ApiException.class, () -> controller.selfGrade(COURSE, PAPER, attemptId, questionId,
                new SchoolExamController.SelfGrade(json.valueToTree(List.of(0)))));
            assertEquals(HttpStatus.NOT_FOUND, forbidden.status);
        }
    }
}
