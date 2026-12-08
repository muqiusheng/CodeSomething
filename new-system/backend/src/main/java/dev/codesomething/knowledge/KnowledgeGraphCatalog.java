package dev.codesomething.knowledge;

import dev.codesomething.api.ApiException;
import dev.codesomething.profile.LearnerController;
import dev.codesomething.school.SchoolKnowledgeReadFacade;
import java.io.IOException;
import java.nio.file.*;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.FileTime;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

@Component
class KnowledgeGraphCatalog {
    record Group(String id, String title, Integer order, String description) {}
    record Sources(String schoolCourseId, List<String> schoolLabIds, List<String> examTags, List<String> stageIds) {}
    record Link(String label, String href, String kind) {}
    record Node(String id, String title, String summary, String groupId, Integer layer, Integer order,
                Sources sources, List<Link> links) {}
    record Edge(String id, String source, String target, String relation, String label) {
        boolean prerequisite() { return "prerequisite".equals(relation); }
    }
    record Graph(String id, String title, String category, Integer order, String summary, String courseId,
                 List<Group> groups, List<Node> nodes, List<Edge> edges) {}

    private record FileVersion(long size, FileTime modified) {}
    private record Cached(FileVersion version, Graph graph) {}

    private static final Map<String, LearnerController.Skill> SKILLS = LearnerController.skills().stream()
        .collect(Collectors.toUnmodifiableMap(LearnerController.Skill::stageId, skill -> skill));

    private final Path directory;
    private final JsonMapper json;
    private final SchoolKnowledgeReadFacade school;
    private final Map<Path, Cached> cache = new HashMap<>();

    KnowledgeGraphCatalog(@Value("${cs.course-directory:course-packs}") String directory, JsonMapper json,
                          SchoolKnowledgeReadFacade school) {
        this.directory = Path.of(directory).toAbsolutePath().resolve("knowledge-graph");
        this.json = json;
        this.school = school;
    }

    static LearnerController.Skill skill(String stageId) {
        return SKILLS.get(stageId);
    }

    List<Graph> all() {
        try (var files = Files.list(directory)) {
            return files.filter(Files::isRegularFile).filter(path -> path.toString().endsWith(".json"))
                .map(this::load).sorted(Comparator.comparing(Graph::order).thenComparing(Graph::id)).toList();
        } catch (NoSuchFileException e) {
            return List.of();
        } catch (IOException e) {
            throw new IllegalStateException("Cannot read knowledge graph directory", e);
        }
    }

    Graph get(String id) {
        if (id != null && id.matches("[a-z0-9][a-z0-9-]*")) {
            var file = directory.resolve(id + ".json");
            if (Files.isRegularFile(file)) return load(file);
        }
        throw new ApiException(HttpStatus.NOT_FOUND, "KNOWLEDGE_GRAPH_NOT_FOUND", "找不到这张知识图谱。", Map.of());
    }

    private synchronized Graph load(Path file) {
        try {
            var attrs = Files.readAttributes(file, BasicFileAttributes.class);
            var version = new FileVersion(attrs.size(), attrs.lastModifiedTime());
            var current = cache.get(file);
            if (current != null && current.version().equals(version)) return current.graph();
            var graph = json.readValue(file.toFile(), Graph.class);
            validate(file.getFileName().toString(), graph);
            var ordered = new Graph(graph.id(), graph.title(), graph.category(), graph.order(), graph.summary(),
                graph.courseId(), graph.groups().stream().sorted(Comparator.comparingInt(Group::order).thenComparing(Group::id)).toList(),
                graph.nodes().stream().sorted(Comparator.comparing(Node::layer).thenComparing(Node::order)
                    .thenComparing(Node::id)).toList(), List.copyOf(graph.edges()));
            cache.put(file, new Cached(version, ordered));
            return ordered;
        } catch (Exception e) {
            throw new IllegalStateException("Invalid knowledge graph " + file.getFileName() + ": " + e.getMessage(), e);
        }
    }

    private void validate(String filename, Graph graph) {
        require(graph != null && (graph.id() + ".json").equals(filename), "id must match filename");
        require(nonBlank(graph.id(), graph.title(), graph.summary(), graph.courseId())
            && graph.order() != null && graph.category() != null && Set.of("school", "outside").contains(graph.category()),
            "missing graph metadata");
        require(graph.groups() != null && !graph.groups().isEmpty() && graph.nodes() != null
            && !graph.nodes().isEmpty() && graph.edges() != null, "groups, nodes and edges are required");
        var groups = new HashSet<String>();
        for (var group : graph.groups()) {
            require(group != null && nonBlank(group.id(), group.title(), group.description())
                && group.order() != null && groups.add(group.id()), "invalid or duplicate group");
        }

        boolean courseGraph = graph.category().equals("school");
        var references = courseGraph ? school.references(graph.courseId()) : null;
        var nodes = new HashSet<String>();
        var usedStages = new HashSet<String>();
        for (var node : graph.nodes()) {
            require(node != null && nonBlank(node.id(), node.title(), node.summary(), node.groupId())
                && nodes.add(node.id()) && groups.contains(node.groupId()) && node.layer() != null && node.layer() >= 0
                && node.order() != null, "invalid or duplicate node: " + node);
            var sources = node.sources();
            require(sources != null && validList(sources.schoolLabIds()) && validList(sources.examTags())
                && validList(sources.stageIds()), "invalid source lists: " + node.id());
            if (courseGraph) {
                require(graph.courseId().equals(sources.schoolCourseId()) && sources.stageIds().isEmpty()
                    && (!sources.examTags().isEmpty() || !sources.schoolLabIds().isEmpty())
                    && references.labIds().containsAll(sources.schoolLabIds())
                    && references.examTags().containsAll(sources.examTags()), "unknown school evidence reference: " + node.id());
            } else {
                require(sources.schoolCourseId() == null && sources.schoolLabIds().isEmpty() && sources.examTags().isEmpty()
                    && !sources.stageIds().isEmpty() && SKILLS.keySet().containsAll(sources.stageIds()),
                    "unknown stage reference: " + node.id());
                usedStages.addAll(sources.stageIds());
            }
            require(node.links() != null && !node.links().isEmpty(), "missing node links: " + node.id());
            for (var link : node.links())
                require(link != null && nonBlank(link.label(), link.href(), link.kind())
                    && link.href().matches("/[a-zA-Z0-9][a-zA-Z0-9./_-]*")
                    && Arrays.stream(link.href().split("/")).noneMatch(Set.of(".", "..")::contains),
                    "invalid node link: " + node.id());
        }
        if ("web-journey".equals(graph.id()))
            require(usedStages.equals(SKILLS.keySet()), "web journey must cover all formal stages");

        var edges = new HashSet<String>();
        for (var edge : graph.edges())
            require(edge != null && nonBlank(edge.id(), edge.source(), edge.target(), edge.relation(), edge.label())
                && edges.add(edge.id()) && nodes.contains(edge.source()) && nodes.contains(edge.target())
                && !edge.source().equals(edge.target()) && Set.of("prerequisite", "applies_to", "related").contains(edge.relation()),
                "invalid or duplicate edge: " + edge);
        validateAcyclic(nodes, graph.edges());
    }

    static void validateAcyclic(Set<String> ids, List<Edge> edges) {
        var outgoing = new HashMap<String, List<String>>();
        var incoming = new HashMap<String, Integer>();
        ids.forEach(id -> incoming.put(id, 0));
        for (var edge : edges) {
            if (!edge.prerequisite()) continue;
            outgoing.computeIfAbsent(edge.source(), ignored -> new ArrayList<>()).add(edge.target());
            incoming.merge(edge.target(), 1, Integer::sum);
        }
        var ready = new ArrayDeque<String>();
        incoming.forEach((id, count) -> { if (count == 0) ready.add(id); });
        int visited = 0;
        while (!ready.isEmpty()) {
            var source = ready.remove();
            visited++;
            for (String target : outgoing.getOrDefault(source, List.of()))
                if (incoming.merge(target, -1, Integer::sum) == 0) ready.add(target);
        }
        require(visited == ids.size(), "prerequisite cycle");
    }

    private static boolean validList(List<String> values) {
        return values != null && values.stream().allMatch(value -> nonBlank(value))
            && new HashSet<>(values).size() == values.size();
    }

    private static boolean nonBlank(String... values) {
        return Arrays.stream(values).allMatch(value -> value != null && !value.isBlank());
    }

    private static void require(boolean valid, String message) {
        if (!valid) throw new IllegalStateException(message);
    }
}
