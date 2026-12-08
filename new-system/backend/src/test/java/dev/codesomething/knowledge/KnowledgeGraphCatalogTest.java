package dev.codesomething.knowledge;

import dev.codesomething.profile.LearnerController;
import dev.codesomething.school.SchoolKnowledgeReadFacade;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.json.JsonMapper;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class KnowledgeGraphCatalogTest {
    @TempDir Path root;

    @Test void reloadsChangedFilesAndRejectsInvalidReferences() throws Exception {
        var school = mock(SchoolKnowledgeReadFacade.class);
        when(school.references("database-systems"))
            .thenReturn(new SchoolKnowledgeReadFacade.References(Set.of("real-lab"), Set.of("real-tag")));
        var catalog = new KnowledgeGraphCatalog(root.toString(), JsonMapper.builder().build(), school);
        var file = Files.createDirectories(root.resolve("knowledge-graph")).resolve("sample.json");
        String definition = """
            {"id":"sample","title":"Sample","category":"school","order":1,"summary":"First","courseId":"database-systems",
             "groups":[{"id":"group","title":"Group","order":1,"description":"Group summary"}],
             "nodes":[{"id":"node","title":"Node","summary":"Node summary","groupId":"group","layer":0,"order":1,
                       "sources":{"schoolCourseId":"database-systems","schoolLabIds":["real-lab"],
                                  "examTags":["real-tag"],"stageIds":[]},
                       "links":[{"label":"Study","href":"/school/database-systems/exams","kind":"exam"}]}],"edges":[]}
            """;
        Files.writeString(file, definition);
        assertEquals("First", catalog.get("sample").summary());
        Files.writeString(file, definition.replace("First", "Updated file"));
        assertEquals("Updated file", catalog.all().getFirst().summary());

        for (String invalid : java.util.List.of(
            definition.replace("\"sample\"", "\"wrong-filename\""),
            definition.replace("\"groupId\":\"group\"", "\"groupId\":\"missing\""),
            definition.replace("real-lab", "missing-lab"),
            definition.replace("real-tag", "missing-tag"),
            definition.replace("\"edges\":[]", """
                "edges":[{"id":"loop","source":"node","target":"node","relation":"related","label":"self"}]
                """),
            definition.replace("\"edges\":[]", """
                "edges":[{"id":"broken","source":"node","target":"missing","relation":"related","label":"broken"}]
                """))) {
            Files.writeString(file, invalid);
            assertThrows(IllegalStateException.class, () -> catalog.get("sample"));
        }
        String outside = definition.replace("\"school\"", "\"outside\"")
            .replace("\"schoolCourseId\":\"database-systems\"", "\"schoolCourseId\":null")
            .replace("[\"real-lab\"]", "[]").replace("[\"real-tag\"]", "[]")
            .replace("\"stageIds\":[]", "\"stageIds\":[\"missing-stage\"]");
        Files.writeString(file, outside);
        assertThrows(IllegalStateException.class, () -> catalog.get("sample"));
    }

    @Test void prerequisiteCyclesAreRejectedButRelatedCyclesAreAllowed() {
        var edges = java.util.List.of(
            new KnowledgeGraphCatalog.Edge("a-b", "a", "b", "prerequisite", "先学"),
            new KnowledgeGraphCatalog.Edge("b-a", "b", "a", "related", "关联"));
        assertDoesNotThrow(() -> KnowledgeGraphCatalog.validateAcyclic(Set.of("a", "b"), edges));
        assertThrows(IllegalStateException.class, () -> KnowledgeGraphCatalog.validateAcyclic(Set.of("a", "b"),
            java.util.List.of(edges.getFirst(),
                new KnowledgeGraphCatalog.Edge("b-a", "b", "a", "prerequisite", "先学"))));
    }

    @Test void formalStageIdsAreUnique() {
        assertEquals(27, LearnerController.skills().stream()
            .map(LearnerController.Skill::stageId).collect(Collectors.toSet()).size());
    }
}
