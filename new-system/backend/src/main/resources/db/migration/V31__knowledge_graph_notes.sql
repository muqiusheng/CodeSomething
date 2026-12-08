CREATE TABLE learner_knowledge_notes (
    graph_id TEXT NOT NULL,
    node_id TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    pinned INTEGER NOT NULL DEFAULT 0 CHECK (pinned IN (0, 1)),
    confidence TEXT NOT NULL DEFAULT 'unset' CHECK (confidence IN ('unset', 'shaky', 'solid')),
    updated_at TEXT NOT NULL,
    PRIMARY KEY (graph_id, node_id)
);
