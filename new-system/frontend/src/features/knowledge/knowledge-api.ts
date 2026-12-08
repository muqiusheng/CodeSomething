import {useScopedRead} from '../../hooks/useScopedRead';
import {apiFetch} from '../../api/auth-api';

export type NodeStatus = 'mastered' | 'in_progress' | 'weak' | 'ready' | 'not_started';
export type ConfidenceLevel = 'unset' | 'shaky' | 'solid';
export type EdgeRelation = 'prerequisite' | 'applies_to' | 'related';

export type KnowledgeLink = {
  label: string;
  href: string;
  kind: string;
};

export type KnowledgeRecommendation = {
  nodeId: string;
  title: string;
  reason: string;
  actionHref: string;
};

export type KnowledgeGraphCard = {
  id: string;
  title: string;
  category: 'school' | 'outside';
  summary: string;
  totalNodes: number;
  masteredCount: number;
  inProgressCount: number;
  weakCount: number;
  readyCount: number;
  notStartedCount: number;
  progressPercent: number;
  recommendedNext: KnowledgeRecommendation | null;
};

export type KnowledgeGraphStats = {
  totalNodes: number;
  masteredCount: number;
  inProgressCount: number;
  weakCount: number;
  readyCount: number;
  notStartedCount: number;
  progressPercent: number;
  pinnedCount: number;
};

export type KnowledgeGraphHeader = {
  id: string;
  title: string;
  category: 'school' | 'outside';
  summary: string;
  courseId: string;
  stats: KnowledgeGraphStats;
  recommendedNext: KnowledgeRecommendation | null;
};

export type KnowledgeGroup = {
  id: string;
  title: string;
  order: number;
  description: string;
};

export type KnowledgeNode = {
  id: string;
  title: string;
  summary: string;
  groupId: string;
  layer: number;
  order: number;
  status: NodeStatus;
  scorePercent: number | null;
  mistakeCount: number;
  evidenceSummary: string;
  prerequisiteIds: string[];
  dependentIds: string[];
  pinned: boolean;
  confidence: ConfidenceLevel;
  hasNote: boolean;
  primaryAction: KnowledgeLink;
};

export type KnowledgeEdge = {
  id: string;
  source: string;
  target: string;
  relation: EdgeRelation;
  label: string;
};

export type KnowledgeGraphDetail = {
  graph: KnowledgeGraphHeader;
  groups: KnowledgeGroup[];
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
};

export type KnowledgeNodeRef = {
  id: string;
  title: string;
  status: NodeStatus;
};

export type KnowledgeRelatedRef = KnowledgeNodeRef & {
  label: string;
};

export type KnowledgeExamTagEvidence = {
  tag: string;
  earnedPoints: number;
  totalPoints: number;
  percent: number | null;
  mistakeCount: number;
};

export type KnowledgeLabEvidence = {
  labId: string;
  title: string;
  completed: number;
  total: number;
  reviewCount: number;
  href: string;
};

export type KnowledgeStageEvidence = {
  stageId: string;
  courseId: string;
  title: string;
  state: string;
  retention: string;
  businessErrors: number;
  href: string;
};

export type KnowledgeMistakeEvidence = {
  questionId: string;
  paperId: string;
  paperTitle: string;
  promptPreview: string;
  count: number;
  href: string;
};

export type KnowledgeNodeDetail = {
  node: KnowledgeNode & {
    note: string;
    noteUpdatedAt: string | null;
  };
  prerequisites: KnowledgeNodeRef[];
  dependents: KnowledgeNodeRef[];
  related: KnowledgeRelatedRef[];
  evidence: {
    examTags: KnowledgeExamTagEvidence[];
    labs: KnowledgeLabEvidence[];
    stages: KnowledgeStageEvidence[];
    mistakes: KnowledgeMistakeEvidence[];
  };
  actions: KnowledgeLink[];
};

export type KnowledgeNoteSave = {
  note: string;
  pinned: boolean;
  confidence: ConfidenceLevel;
};

export type KnowledgeNoteResponse = KnowledgeNoteSave & {
  graphId: string;
  nodeId: string;
  updatedAt: string;
};

async function requestJson<T>(url: string, init?: RequestInit, timeoutMs = 8000): Promise<T> {
  const response = await apiFetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(timeoutMs),
    ...init,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.message || '读取知识图谱失败，请稍后重试。');
  }
  return body as T;
}

export async function fetchKnowledgeGraphs(): Promise<KnowledgeGraphCard[]> {
  const payload = await requestJson<{graphs: KnowledgeGraphCard[]}>('/api/v1/knowledge-graph');
  return payload.graphs ?? [];
}

export function fetchKnowledgeGraph(graphId: string): Promise<KnowledgeGraphDetail> {
  return requestJson<KnowledgeGraphDetail>(`/api/v1/knowledge-graph/${encodeURIComponent(graphId)}`);
}

export function fetchKnowledgeNode(graphId: string, nodeId: string): Promise<KnowledgeNodeDetail> {
  return requestJson<KnowledgeNodeDetail>(
    `/api/v1/knowledge-graph/${encodeURIComponent(graphId)}/nodes/${encodeURIComponent(nodeId)}`,
  );
}

export function saveKnowledgeNodeNote(
  graphId: string,
  nodeId: string,
  body: KnowledgeNoteSave,
): Promise<KnowledgeNoteResponse> {
  return requestJson<KnowledgeNoteResponse>(
    `/api/v1/knowledge-graph/${encodeURIComponent(graphId)}/nodes/${encodeURIComponent(nodeId)}/note`,
    {
      method: 'PUT',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(body),
    },
    10000,
  );
}

export function useKnowledgeGraphs() {
  return useScopedRead<KnowledgeGraphCard[]>('/knowledge-graph', fetchKnowledgeGraphs, {
    staleTime: 20_000,
    refreshOnFocus: true,
  });
}

export function useKnowledgeGraph(graphId: string | null) {
  return useScopedRead<KnowledgeGraphDetail>(
    graphId ? `/knowledge-graph/${graphId}` : null,
    () => fetchKnowledgeGraph(graphId!),
    {
      staleTime: 20_000,
      refreshOnFocus: true,
    },
  );
}
