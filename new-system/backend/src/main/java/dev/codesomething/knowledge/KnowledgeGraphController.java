package dev.codesomething.knowledge;

import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.JsonNode;

@RestController
@RequestMapping("/api/v1/knowledge-graph")
class KnowledgeGraphController {
    private final KnowledgeGraphService knowledge;

    KnowledgeGraphController(KnowledgeGraphService knowledge) {
        this.knowledge = knowledge;
    }

    @GetMapping
    Map<String, List<KnowledgeGraphService.Card>> list() {
        return Map.of("graphs", knowledge.cards());
    }

    @GetMapping("/{graphId}")
    KnowledgeGraphService.GraphDetail graph(@PathVariable String graphId) {
        return knowledge.graph(graphId);
    }

    @GetMapping("/{graphId}/nodes/{nodeId}")
    KnowledgeGraphService.NodeDetail node(@PathVariable String graphId, @PathVariable String nodeId) {
        return knowledge.node(graphId, nodeId);
    }

    @PutMapping("/{graphId}/nodes/{nodeId}/note")
    KnowledgeGraphService.Note note(@PathVariable String graphId, @PathVariable String nodeId, @RequestBody JsonNode input) {
        return knowledge.saveNote(graphId, nodeId, input);
    }
}
