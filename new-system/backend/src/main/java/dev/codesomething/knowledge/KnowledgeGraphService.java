package dev.codesomething.knowledge;

import dev.codesomething.api.ApiException;
import dev.codesomething.profile.LearnerController;
import dev.codesomething.school.SchoolKnowledgeReadFacade;
import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.context.annotation.DependsOn;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;
import static dev.codesomething.knowledge.KnowledgeGraphCatalog.*;

@Service
@DependsOn("flyway")
class KnowledgeGraphService {
    record Stats(int totalNodes, long masteredCount, long inProgressCount, long weakCount, long readyCount,
                 long notStartedCount, int progressPercent, long pinnedCount) {}
    record Recommendation(String nodeId, String title, String reason, String actionHref) {}
    record Card(String id, String title, String category, String summary, int totalNodes, long masteredCount,
                long inProgressCount, long weakCount, long readyCount, long notStartedCount, int progressPercent,
                Recommendation recommendedNext) {}
    record GraphHeader(String id, String title, String category, String summary, String courseId,
                       Stats stats, Recommendation recommendedNext) {}
    record ListedNode(String id, String title, String summary, String groupId, int layer, int order, String status,
                      Integer scorePercent, int mistakeCount, String evidenceSummary, List<String> prerequisiteIds,
                      List<String> dependentIds, boolean pinned, String confidence, boolean hasNote, Link primaryAction) {}
    record GraphDetail(GraphHeader graph, List<Group> groups, List<ListedNode> nodes, List<Edge> edges) {}
    record NodeRef(String id, String title, String status) {}
    record RelatedRef(String id, String title, String status, String label) {}
    record Note(String graphId, String nodeId, String note, boolean pinned, String confidence, String updatedAt) {}
    record NodeDetail(Map<String, Object> node, List<NodeRef> prerequisites, List<NodeRef> dependents,
                      List<RelatedRef> related, KnowledgeGraphEvidence.Details evidence, List<Link> actions) {}

    private static final Set<String> CONFIDENCE = Set.of("unset", "shaky", "solid");

    private final KnowledgeGraphCatalog catalog;
    private final SchoolKnowledgeReadFacade school;
    private final LearnerController learner;
    private final JdbcTemplate jdbc;

    KnowledgeGraphService(KnowledgeGraphCatalog catalog, SchoolKnowledgeReadFacade school,
                          LearnerController learner, JdbcTemplate jdbc) {
        this.catalog = catalog;
        this.school = school;
        this.learner = learner;
        this.jdbc = jdbc;
    }

    List<Card> cards() {
        return catalog.all().stream().map(graph -> {
            var detail = view(graph);
            var stats = detail.stats();
            return new Card(graph.id(), graph.title(), graph.category(), graph.summary(), stats.totalNodes(),
                stats.masteredCount(), stats.inProgressCount(), stats.weakCount(), stats.readyCount(),
                stats.notStartedCount(), stats.progressPercent(), detail.recommendation());
        }).toList();
    }

    GraphDetail graph(String graphId) {
        var graph = catalog.get(graphId);
        var view = view(graph);
        return new GraphDetail(new GraphHeader(graph.id(), graph.title(), graph.category(), graph.summary(),
            graph.courseId(), view.stats(), view.recommendation()), graph.groups(), view.listedNodes(), graph.edges());
    }

    NodeDetail node(String graphId, String nodeId) {
        var graph = catalog.get(graphId);
        var definition = requireNode(graph, nodeId);
        var view = view(graph);
        var node = view.listed(definition);
        var note = view.notes.get(nodeId);
        var nodeDetail = new LinkedHashMap<String, Object>();
        nodeDetail.put("id", node.id());
        nodeDetail.put("title", node.title());
        nodeDetail.put("summary", node.summary());
        nodeDetail.put("groupId", node.groupId());
        nodeDetail.put("layer", node.layer());
        nodeDetail.put("order", node.order());
        nodeDetail.put("status", node.status());
        nodeDetail.put("scorePercent", node.scorePercent());
        nodeDetail.put("mistakeCount", node.mistakeCount());
        nodeDetail.put("evidenceSummary", node.evidenceSummary());
        nodeDetail.put("prerequisiteIds", node.prerequisiteIds());
        nodeDetail.put("dependentIds", node.dependentIds());
        nodeDetail.put("pinned", node.pinned());
        nodeDetail.put("confidence", node.confidence());
        nodeDetail.put("hasNote", node.hasNote());
        nodeDetail.put("primaryAction", node.primaryAction());
        nodeDetail.put("note", note == null ? "" : note.note());
        nodeDetail.put("noteUpdatedAt", note == null ? null : note.updatedAt());

        var related = graph.edges().stream().filter(edge -> !edge.prerequisite()
            && (edge.source().equals(nodeId) || edge.target().equals(nodeId))).map(edge -> {
                var other = view.reference(edge.source().equals(nodeId) ? edge.target() : edge.source());
                return new RelatedRef(other.id(), other.title(), other.status(), edge.label());
            }).toList();
        return new NodeDetail(nodeDetail, node.prerequisiteIds().stream().map(view::reference).toList(),
            node.dependentIds().stream().map(view::reference).toList(), related, view.evidence.get(nodeId).details(),
            view.actions(definition));
    }

    Note saveNote(String graphId, String nodeId, JsonNode input) {
        requireNode(catalog.get(graphId), nodeId);
        if (input == null || !input.isObject()) throw ApiException.invalid("note", "请提供笔记设置。");
        if (!input.path("note").isTextual()) throw ApiException.invalid("note", "笔记必须是文本。");
        String note = input.path("note").asText().strip();
        if (note.codePointCount(0, note.length()) > 1000) throw ApiException.invalid("note", "笔记最多 1000 字。");
        if (!input.path("pinned").isBoolean()) throw ApiException.invalid("pinned", "标星必须是布尔值。");
        String confidence = input.path("confidence").asText("");
        if (!input.path("confidence").isTextual() || !CONFIDENCE.contains(confidence))
            throw ApiException.invalid("confidence", "请选择 unset、shaky 或 solid。");
        boolean pinned = input.path("pinned").asBoolean();
        String updatedAt = Instant.now().toString();
        jdbc.update("""
            INSERT INTO learner_knowledge_notes(graph_id, node_id, note, pinned, confidence, updated_at)
            VALUES (?, ?, ?, ?, ?, ?)
            ON CONFLICT(graph_id, node_id) DO UPDATE SET note=excluded.note, pinned=excluded.pinned,
                confidence=excluded.confidence, updated_at=excluded.updated_at
            """, graphId, nodeId, note, pinned ? 1 : 0, confidence, updatedAt);
        return new Note(graphId, nodeId, note, pinned, confidence, updatedAt);
    }

    private GraphView view(Graph graph) {
        var notes = jdbc.query("""
            SELECT node_id, note, pinned, confidence, updated_at FROM learner_knowledge_notes WHERE graph_id=?
            """, (row, index) -> new Note(graph.id(), row.getString("node_id"), row.getString("note"),
            row.getBoolean("pinned"), row.getString("confidence"), row.getString("updated_at")), graph.id())
            .stream().collect(Collectors.toMap(Note::nodeId, note -> note));

        var evidence = new HashMap<String, KnowledgeGraphEvidence.Projection>();
        if (graph.category().equals("school")) {
            var labs = graph.nodes().stream().flatMap(node -> node.sources().schoolLabIds().stream()).collect(Collectors.toSet());
            var records = school.evidence(graph.courseId(), labs);
            graph.nodes().forEach(node -> evidence.put(node.id(), KnowledgeGraphEvidence.school(graph.courseId(), node.sources(), records)));
        } else {
            var records = new HashMap<String, LearnerController.Knowledge>();
            for (var node : graph.nodes()) {
                var stages = node.sources().stageIds().stream()
                    .map(stage -> records.computeIfAbsent(stage, id -> learner.knowledge(skill(id)))).toList();
                evidence.put(node.id(), KnowledgeGraphEvidence.outside(stages));
            }
        }
        return new GraphView(graph, notes, evidence);
    }

    private static Node requireNode(Graph graph, String id) {
        return graph.nodes().stream().filter(node -> node.id().equals(id)).findFirst().orElseThrow(() ->
            new ApiException(HttpStatus.NOT_FOUND, "KNOWLEDGE_NODE_NOT_FOUND", "找不到这个知识节点。", Map.of()));
    }

    private static class GraphView {
        private final Graph graph;
        private final Map<String, Note> notes;
        private final Map<String, KnowledgeGraphEvidence.Projection> evidence;
        private final Map<String, Node> nodes;
        private final Map<String, List<String>> prerequisites = new HashMap<>();
        private final Map<String, List<String>> dependents = new HashMap<>();
        private final Map<String, String> states = new HashMap<>();

        GraphView(Graph graph, Map<String, Note> notes, Map<String, KnowledgeGraphEvidence.Projection> evidence) {
            this.graph = graph;
            this.notes = notes;
            this.evidence = evidence;
            this.nodes = graph.nodes().stream().collect(Collectors.toMap(Node::id, node -> node));
            for (var edge : graph.edges()) {
                if (!edge.prerequisite()) continue;
                prerequisites.computeIfAbsent(edge.target(), id -> new ArrayList<>()).add(edge.source());
                dependents.computeIfAbsent(edge.source(), id -> new ArrayList<>()).add(edge.target());
            }
            graph.nodes().forEach(node -> state(node.id()));
        }

        private String state(String id) {
            String existing = states.get(id);
            if (existing != null) return existing;
            var item = evidence.get(id);
            Integer score = item.score();
            String status;
            if (item.mistakeCount() > 0 || item.reviewRequired() || (score != null && score < 60)) status = "weak";
            else if (item.canMaster() && score != null && score >= 85) status = "mastered";
            else if (item.started()) status = "in_progress";
            else status = prerequisitesMet(id) ? "ready" : "not_started";
            states.put(id, status);
            return status;
        }

        private boolean prerequisitesMet(String id) {
            return prerequisites.getOrDefault(id, List.of()).stream().map(this::state)
                .allMatch(state -> state.equals("mastered") || state.equals("in_progress"));
        }

        private boolean pinned(String id) { return notes.containsKey(id) && notes.get(id).pinned(); }

        private List<Link> actions(Node node) {
            var links = new ArrayList<>(node.links());
            var item = evidence.get(node.id());
            if (item.mistakeCount() > 0) {
                links.addFirst(new Link("去刷相关错题", "/school/" + graph.courseId() + "/exams/mistakes", "mistakes"));
            } else if (item.reviewRequired() || item.details().stages().stream().anyMatch(stage -> stage.state().equals("assisted"))) {
                for (int i = 0; i < links.size(); i++) {
                    if (links.get(i).kind().equals("review")) {
                        links.addFirst(links.remove(i));
                        break;
                    }
                }
            }
            return List.copyOf(links);
        }

        ListedNode listed(Node definition) {
            String id = definition.id();
            var item = evidence.get(id);
            var note = notes.get(id);
            return new ListedNode(id, definition.title(), definition.summary(), definition.groupId(), definition.layer(),
                definition.order(), state(id), item.score(), item.mistakeCount(), item.summary(),
                prerequisites.getOrDefault(id, List.of()), dependents.getOrDefault(id, List.of()), pinned(id),
                note == null ? "unset" : note.confidence(), note != null && !note.note().isEmpty(),
                actions(definition).getFirst());
        }

        List<ListedNode> listedNodes() { return graph.nodes().stream().map(this::listed).toList(); }

        NodeRef reference(String id) { return new NodeRef(id, nodes.get(id).title(), state(id)); }

        Stats stats() {
            var counts = states.values().stream().collect(Collectors.groupingBy(status -> status, Collectors.counting()));
            long mastered = counts.getOrDefault("mastered", 0L);
            int total = nodes.size();
            return new Stats(total, mastered, counts.getOrDefault("in_progress", 0L), counts.getOrDefault("weak", 0L),
                counts.getOrDefault("ready", 0L), counts.getOrDefault("not_started", 0L),
                KnowledgeGraphEvidence.percent((int) mastered, total), nodes.keySet().stream().filter(this::pinned).count());
        }

        private int priority(Node node) {
            return switch (state(node.id())) {
                case "weak" -> pinned(node.id()) && prerequisitesMet(node.id()) ? 0 : 1;
                case "in_progress" -> 2;
                case "ready" -> 3;
                default -> 4;
            };
        }

        Recommendation recommendation() {
            return graph.nodes().stream().filter(node -> priority(node) < 4)
                .min(Comparator.comparingInt(this::priority)
                    .thenComparingInt(node -> -evidence.get(node.id()).mistakeCount())
                    .thenComparingInt(node -> Objects.requireNonNullElse(evidence.get(node.id()).score(), 101))
                    .thenComparing(Node::layer).thenComparing(Node::order).thenComparing(Node::id))
                .map(node -> new Recommendation(node.id(), node.title(), reason(node), actions(node).getFirst().href()))
                .orElse(null);
        }

        private String reason(Node node) {
            var item = evidence.get(node.id());
            if (item.mistakeCount() > 0) return "有 %d 道未掌握错题，建议优先巩固".formatted(item.mistakeCount());
            if (item.reviewRequired()) return "有关卡待复习或存在异议，建议先回顾相关记录";
            return switch (state(node.id())) {
                case "weak" -> "当前得分率为 %d%%，建议优先巩固".formatted(item.score());
                case "in_progress" -> "已有学习记录，可以继续练习";
                default -> "前置知识已就绪，可以开始学习";
            };
        }
    }
}
