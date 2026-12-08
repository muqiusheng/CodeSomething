package dev.codesomething.knowledge;

import dev.codesomething.profile.LearnerController;
import dev.codesomething.school.SchoolKnowledgeReadFacade;
import java.util.*;
import static dev.codesomething.knowledge.KnowledgeGraphCatalog.*;

final class KnowledgeGraphEvidence {
    record ExamTag(String tag, int earnedPoints, int totalPoints, Integer percent, int mistakeCount) {}
    record Lab(String labId, String title, int completed, int total, int reviewCount, String href) {}
    record Stage(String stageId, String courseId, String title, String state, String retention, int businessErrors, String href) {}
    record Mistake(String questionId, String paperId, String paperTitle, String promptPreview, int count, String href) {}
    record Details(List<ExamTag> examTags, List<Lab> labs, List<Stage> stages, List<Mistake> mistakes) {}
    record Projection(Integer score, int mistakeCount, boolean started, boolean reviewRequired, boolean canMaster,
                      String summary, Details details) {}

    private KnowledgeGraphEvidence() {}

    static Projection school(String course, Sources sources, SchoolKnowledgeReadFacade.Evidence evidence) {
        String base = "/school/" + course;
        var labs = sources.schoolLabIds().stream().map(evidence.labs()::get).toList();
        var labDetails = labs.stream().map(lab -> new Lab(lab.labId(), lab.title(), lab.completed(), lab.total(),
            lab.reviewCount(), base + "/" + lab.labId())).toList();
        var tags = sources.examTags();
        // Theory papers use chapter IDs as labId. Only actual experiment bindings constrain the score.
        var scores = evidence.scores().stream()
            .filter(score -> !Collections.disjoint(score.tags(), tags))
            .filter(score -> sources.schoolLabIds().isEmpty() || sources.schoolLabIds().contains(score.labId()))
            .toList();
        var matchingMistakes = evidence.mistakes().stream()
            .filter(mistake -> !Collections.disjoint(mistake.tags(), tags))
            .filter(mistake -> sources.schoolLabIds().isEmpty() || sources.schoolLabIds().contains(mistake.labId()))
            .toList();
        var examDetails = tags.stream().map(tag -> {
            var items = scores.stream().filter(score -> score.tags().contains(tag)).toList();
            int earned = items.stream().mapToInt(SchoolKnowledgeReadFacade.Scoring::earnedPoints).sum();
            int total = items.stream().mapToInt(SchoolKnowledgeReadFacade.Scoring::totalPoints).sum();
            int mistakes = (int) matchingMistakes.stream().filter(mistake -> mistake.tags().contains(tag)).count();
            return new ExamTag(tag, earned, total, percent(earned, total), mistakes);
        }).toList();
        var mistakes = matchingMistakes.stream().limit(8).map(mistake -> new Mistake(mistake.questionId(),
            mistake.paperId(), mistake.paperTitle(), mistake.promptPreview(), mistake.count(), base + "/exams/mistakes")).toList();

        // Count each graded exam item once, even if it matches multiple tags.
        int examEarned = scores.stream().mapToInt(SchoolKnowledgeReadFacade.Scoring::earnedPoints).sum();
        int examTotal = scores.stream().mapToInt(SchoolKnowledgeReadFacade.Scoring::totalPoints).sum();
        int labEarned = labs.stream().filter(SchoolKnowledgeReadFacade.LabProgress::started)
            .mapToInt(SchoolKnowledgeReadFacade.LabProgress::completed).sum();
        int labTotal = labs.stream().filter(SchoolKnowledgeReadFacade.LabProgress::started)
            .mapToInt(SchoolKnowledgeReadFacade.LabProgress::total).sum();
        int reviewCount = labDetails.stream().mapToInt(Lab::reviewCount).sum();
        boolean answered = evidence.unscoredAnswers().stream()
            .filter(answer -> sources.schoolLabIds().isEmpty() || sources.schoolLabIds().contains(answer.labId()))
            .anyMatch(answer -> !Collections.disjoint(answer.tags(), tags));

        var summary = new ArrayList<String>();
        if (examTotal > 0) summary.add("考题得分 %d/%d（%d%%）".formatted(examEarned, examTotal, percent(examEarned, examTotal)));
        else if (answered) summary.add("试卷已作答，暂无评分");
        if (labTotal > 0) summary.add("实验题已完成 %d/%d".formatted(labEarned, labTotal));
        if (reviewCount > 0) summary.add("待复查实验题 %d 道".formatted(reviewCount));
        if (!matchingMistakes.isEmpty()) summary.add("未掌握错题 %d 道".formatted(matchingMistakes.size()));

        return new Projection(percent(examEarned + labEarned, examTotal + labTotal), matchingMistakes.size(),
            examTotal > 0 || answered || labs.stream().anyMatch(SchoolKnowledgeReadFacade.LabProgress::started), false,
            examTotal > 0 || labEarned > 0, summary.isEmpty() ? "暂无答题或实验记录" : String.join(" · ", summary),
            new Details(examDetails, labDetails, List.of(), mistakes));
    }

    static Projection outside(List<LearnerController.Knowledge> evidence) {
        var stages = evidence.stream().map(item -> new Stage(item.skill().stageId(), item.skill().courseId(),
            item.skill().title(), item.state(), item.retention(), item.businessErrors(), item.skill().route())).toList();
        int completed = (int) evidence.stream().filter(item -> hasEvidence(item, "completion")).count();
        int businessErrors = stages.stream().mapToInt(Stage::businessErrors).sum();
        long assisted = stages.stream().filter(stage -> stage.state().equals("assisted")).count();
        boolean review = stages.stream().anyMatch(stage -> Set.of("needs-review", "disputed").contains(stage.state()));
        boolean hasCheck = completed > 0 || businessErrors > 0;
        boolean started = hasCheck || evidence.stream().anyMatch(item -> hasEvidence(item, "help") || hasEvidence(item, "review"));
        boolean allVerified = stages.stream().allMatch(stage -> stage.state().equals("verified"));

        var summary = new ArrayList<String>();
        if (hasCheck) summary.add("编程关卡已完成 %d/%d".formatted(completed, stages.size()));
        if (assisted > 0) summary.add("借助示例通过 %d 关".formatted(assisted));
        if (businessErrors > 0) summary.add("业务错误 %d 次".formatted(businessErrors));
        if (review) summary.add("有关卡待复习或存在异议");
        if (summary.isEmpty() && started) summary.add("已有辅导或复习记录");
        return new Projection(hasCheck ? percent(completed, stages.size()) : null, 0, started, review, allVerified,
            summary.isEmpty() ? "暂无编程或复习记录" : String.join(" · ", summary),
            new Details(List.of(), List.of(), stages, List.of()));
    }

    private static boolean hasEvidence(LearnerController.Knowledge item, String type) {
        return item.evidence().stream().anyMatch(event -> event.type().equals(type));
    }

    static Integer percent(int earned, int total) {
        return total == 0 ? null : Math.clamp(Math.round(earned * 100.0f / total), 0, 100);
    }
}
