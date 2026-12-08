import type {ConfidenceLevel, EdgeRelation, KnowledgeEdge, KnowledgeGraphDetail, KnowledgeNode, NodeStatus} from './knowledge-api';

export const STATUS_ORDER: readonly NodeStatus[];
export const STATUS_META: Record<NodeStatus, {
  key: NodeStatus;
  label: string;
  shortLabel: string;
  symbol: string;
  description: string;
}>;
export const CONFIDENCE_META: Record<ConfidenceLevel, {key: ConfidenceLevel; label: string}>;
export const EDGE_RELATION_META: Record<EdgeRelation, {key: EdgeRelation; label: string}>;
export const MAX_NOTE_CODE_POINTS: number;

export type PlacedNode = {
  id: string;
  node: KnowledgeNode;
  x: number;
  y: number;
  width: number;
  height: number;
  layer: number;
  colIndex: number;
};

export type PlacedEdge = {
  id: string;
  edge: KnowledgeEdge;
  source: string;
  target: string;
  relation: EdgeRelation;
  label: string;
  d: string;
  labelX: number;
  labelY: number;
};

export type GraphLane = {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  x: number;
  y: number;
  width: number;
  height: number;
  headerWidth: number;
  nodeCount: number;
};

export type GraphColumn = {
  layer: number;
  x: number;
  y: number;
  width: number;
  label: string;
  fullLabel: string;
  nodeCount: number;
};

export type GraphLayout = {
  mode: 'layered' | 'swimlane';
  width: number;
  height: number;
  lanes: GraphLane[];
  columns: GraphColumn[];
  nodes: PlacedNode[];
  edges: PlacedEdge[];
};

export function computeGraphLayout(detail: Pick<KnowledgeGraphDetail, 'groups' | 'nodes' | 'edges'>): GraphLayout;

export function collectLineage(nodeId: string | null, edges: KnowledgeEdge[]): {
  ancestors: Set<string>;
  descendants: Set<string>;
  directRelated: Set<string>;
  highlightedNodes: Set<string>;
  highlightedEdges: Set<string>;
};

export function filterGraphNodes(
  nodes: KnowledgeNode[],
  options?: {
    status?: NodeStatus | 'all';
    groupId?: string;
    query?: string;
    pinnedOnly?: boolean;
  },
): Set<string>;

export function countCodePoints(text: string): number;

export function validateNoteDraft(
  note: string,
  confidence: ConfidenceLevel,
): {
  valid: boolean;
  trimmed: string;
  length: number;
  error: string | null;
};
