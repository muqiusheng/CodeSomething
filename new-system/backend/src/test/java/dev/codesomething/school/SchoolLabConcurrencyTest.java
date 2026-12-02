package dev.codesomething.school;

import dev.codesomething.storage.LearningDataSource;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.*;

class SchoolLabConcurrencyTest {
    @TempDir Path data;

    @Test
    void savesDuringGradingAndMergesTheResultWithoutOverwritingNewerDrafts() throws Exception {
        var constructor = LearningDataSource.class.getDeclaredConstructor(String.class, Path.class, boolean.class);
        constructor.setAccessible(true);
        var source = constructor.newInstance("jdbc:sqlite:" + data.resolve("primary.db"), data, true);
        var json = JsonMapper.builder().build();
        var catalog = new SchoolCourseCatalog("../course-packs", json);
        var store = new SchoolDraftStore(new JdbcTemplate(source), json);
        String courseId = "database-systems";
        var course = catalog.course(courseId);
        var lab = catalog.lab(course, course.labs().getFirst().id());
        var otherLab = catalog.lab(course, course.labs().get(1).id());
        String question = lab.questions().getFirst().id();
        String otherQuestion = lab.questions().get(1).id();
        String otherLabQuestion = otherLab.questions().getFirst().id();
        String alice = UUID.randomUUID().toString();
        String bob = UUID.randomUUID().toString();
        var entered = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var poolFull = new AtomicBoolean();
        var grader = new ExamSqlRunner(catalog, null) {
            @Override Grade grade(String id, ExamCatalog.Question definition, String sql) {
                assertEquals(alice, LearningDataSource.owner());
                if (poolFull.get()) return new Grade("unavailable", 0, List.of(), null, null, true);
                entered.countDown();
                try {
                    assertTrue(release.await(10, TimeUnit.SECONDS));
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    throw new AssertionError(e);
                }
                return new Grade("graded", 10, List.of());
            }
        };
        var controller = new SchoolCourseController(catalog, store, null, null, null, null, grader);
        try (var owner = LearningDataSource.asOwner(alice)) {
            controller.save(courseId, lab.id(), new SchoolCourseController.SaveRequest(0, Map.of(otherQuestion, "SELECT 1")));
        }
        try (var owner = LearningDataSource.asOwner(bob)) {
            controller.save(courseId, lab.id(), new SchoolCourseController.SaveRequest(0, Map.of(question, "SELECT 9")));
        }
        try (var workers = Executors.newFixedThreadPool(2)) {
            var grading = workers.submit(() -> {
                try (var owner = LearningDataSource.asOwner(alice)) {
                    return controller.grade(courseId, lab.id(), new SchoolCourseController.GradeRequest(
                        1, Map.of(question, "SELECT 2", otherQuestion, "SELECT 1"), question, null, null));
                }
            });
            try {
                assertTrue(entered.await(2, TimeUnit.SECONDS));
                var saving = workers.submit(() -> {
                    try (var owner = LearningDataSource.asOwner(alice)) {
                        controller.save(courseId, lab.id(), new SchoolCourseController.SaveRequest(1, Map.of(otherQuestion, "SELECT 3")));
                        controller.save(courseId, otherLab.id(), new SchoolCourseController.SaveRequest(0, Map.of(otherLabQuestion, "SELECT 4")));
                    }
                    try (var owner = LearningDataSource.asOwner(bob)) {
                        controller.save(courseId, lab.id(), new SchoolCourseController.SaveRequest(1, Map.of(question, "SELECT 5")));
                    }
                });
                saving.get(2, TimeUnit.SECONDS);
                assertFalse(grading.isDone());
            } finally {
                release.countDown();
            }
            var graded = grading.get(3, TimeUnit.SECONDS).work();
            assertEquals(Map.of(question, "SELECT 2", otherQuestion, "SELECT 3"), graded.drafts());
            assertEquals("correct", graded.executions().get(question).grade().status());
            try (var owner = LearningDataSource.asOwner(alice)) {
                assertEquals(graded, store.read(courseId, lab));
                assertEquals(Map.of(otherLabQuestion, "SELECT 4"), store.read(courseId, otherLab).drafts());
                poolFull.set(true);
                var unavailable = controller.grade(courseId, lab.id(), new SchoolCourseController.GradeRequest(
                    graded.revision(), graded.drafts(), question, null, null));
                assertTrue(unavailable.poolFull());
                assertEquals("unavailable", unavailable.results().get(question).status());
                assertEquals(graded.drafts(), unavailable.work().drafts());
                assertEquals(graded.executions(), unavailable.work().executions());
            }
            try (var owner = LearningDataSource.asOwner(bob)) {
                var saved = store.read(courseId, lab);
                assertEquals(Map.of(question, "SELECT 5"), saved.drafts());
                assertTrue(saved.executions().isEmpty());
            }
        }
    }
}
