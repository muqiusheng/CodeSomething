package dev.codesomething.school;

import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Component;

/** Read-only adapter for the learner's existing school records and published definitions. */
@Component
public class SchoolKnowledgeReadFacade {
    public record References(Set<String> labIds, Set<String> examTags) {}
    public record Scoring(String labId, List<String> tags, int earnedPoints, int totalPoints) {}
    public record Mistake(String questionId, String paperId, String paperTitle, String promptPreview,
                          int count, String labId, List<String> tags) {}
    public record LabProgress(String labId, String title, int completed, int total, int reviewCount, boolean started) {}
    public record UnscoredAnswer(String labId, List<String> tags) {}
    public record Evidence(List<Scoring> scores, List<Mistake> mistakes, Map<String, LabProgress> labs,
                           List<UnscoredAnswer> unscoredAnswers) {}

    private final SchoolCourseCatalog courses;
    private final SchoolDraftStore drafts;
    private final ExamCatalog exams;
    private final ExamStore results;

    SchoolKnowledgeReadFacade(SchoolCourseCatalog courses, SchoolDraftStore drafts, ExamCatalog exams, ExamStore results) {
        this.courses = courses;
        this.drafts = drafts;
        this.exams = exams;
        this.results = results;
    }

    public References references(String courseId) {
        var labs = courses.course(courseId).labs().stream().map(SchoolCourseCatalog.LabOutline::id)
            .collect(Collectors.toUnmodifiableSet());
        var tags = exams.pack(courseId).papers().stream().flatMap(paper -> paper.questions().stream())
            .flatMap(question -> question.tags().stream()).collect(Collectors.toUnmodifiableSet());
        return new References(labs, tags);
    }

    public Evidence evidence(String courseId, Set<String> labIds) {
        var course = courses.course(courseId);
        var labs = new HashMap<String, LabProgress>();
        for (String labId : labIds) {
            var lab = courses.lab(course, labId);
            var work = drafts.read(courseId, lab);
            boolean grading = courses.hasLabChecks(course, lab);
            int completed = 0, total = 0, review = 0;
            boolean started = false;
            for (var question : lab.questions()) {
                String sql = work.drafts().get(question.id());
                var execution = work.executions().get(question.id());
                boolean current = execution != null && Objects.equals(sql, execution.sql());
                started |= (sql != null && !sql.isBlank()) || current;
                if (!question.optional()) {
                    total++;
                    if (current && execution.completed(grading)) completed++;
                }
                if (current && execution.grade() != null && Set.of("wrong", "partial").contains(execution.grade().status()))
                    review++;
            }
            labs.put(labId, new LabProgress(labId, courses.outline(course, labId).title(), completed, total, review, started));
        }
        var scores = results.latestScoring(courseId).stream()
            .map(score -> new Scoring(score.labId(), score.tags(), score.score(), score.points())).toList();
        var mistakes = results.mistakes(courseId).stream().filter(mistake -> !mistake.mastered())
            .sorted(Comparator.comparingLong(ExamStore.Mistake::updatedAt).reversed()
                .thenComparing(mistake -> mistake.item().question().id()))
            .map(mistake -> {
                var question = mistake.item().question();
                String preview = question.prompt().strip().replaceAll("\\s+", " ");
                if (preview.codePointCount(0, preview.length()) > 120)
                    preview = preview.substring(0, preview.offsetByCodePoints(0, 120)) + "…";
                return new Mistake(question.id(), mistake.paperId(), mistake.paperTitle(), preview,
                    mistake.count(), question.labId(), question.tags());
            }).toList();
        var questions = exams.pack(courseId).questions();
        var answered = new ArrayList<>(results.unscoredAnswers(courseId).stream()
            .map(answer -> new UnscoredAnswer(answer.labId(), answer.tags())).toList());
        results.drafts(courseId).stream().flatMap(draft -> draft.answers().entrySet().stream())
            .filter(answer -> answer.getValue().stream().anyMatch(value -> !value.isBlank()))
            .map(answer -> questions.get(answer.getKey())).filter(Objects::nonNull)
            .map(question -> new UnscoredAnswer(question.labId(), question.tags())).forEach(answered::add);
        return new Evidence(scores, mistakes, Map.copyOf(labs), List.copyOf(answered));
    }
}
