import {AlertCircle, ArrowRight, Check, Circle, CircleDot, FileText, Star} from 'lucide-react';
import {STATUS_META} from './graph-layout.mjs';
import type {KnowledgeGroup, KnowledgeNode, NodeStatus} from './knowledge-api';

type Props = {
  groups: KnowledgeGroup[];
  nodes: KnowledgeNode[];
  matchedIds: Set<string>;
  selectedNodeId: string | null;
  recommendedNodeId: string | null;
  onSelectNode: (nodeId: string) => void;
  onClearFilters: () => void;
};

function ListStatusIcon({status}: {status: NodeStatus}) {
  switch (status) {
    case 'mastered':
      return <Check size={13} aria-hidden="true"/>;
    case 'in_progress':
      return <CircleDot size={13} aria-hidden="true"/>;
    case 'weak':
      return <AlertCircle size={13} aria-hidden="true"/>;
    case 'ready':
      return <ArrowRight size={13} aria-hidden="true"/>;
    default:
      return <Circle size={12} aria-hidden="true"/>;
  }
}

export function KnowledgeGraphList({
  groups,
  nodes,
  matchedIds,
  selectedNodeId,
  recommendedNodeId,
  onSelectNode,
  onClearFilters,
}: Props) {
  const sortedGroups = [...groups].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  const groupedSections = sortedGroups
    .map(group => {
      const groupNodes = nodes
        .filter(node => node.groupId === group.id)
        .sort((a, b) => a.layer - b.layer || a.order - b.order || a.id.localeCompare(b.id));
      const visibleNodes = groupNodes.filter(node => matchedIds.has(node.id));
      const mastered = groupNodes.filter(node => node.status === 'mastered').length;
      return {group, total: groupNodes.length, mastered, visibleNodes};
    })
    .filter(section => section.visibleNodes.length > 0);

  if (groupedSections.length === 0) {
    return (
      <section className="card kg-empty-state">
        <h2>没有符合条件的知识点</h2>
        <p>试试更换筛选条件或清空搜索关键词。</p>
        <button type="button" className="btn button secondary" onClick={onClearFilters}>
          清除筛选条件
        </button>
      </section>
    );
  }

  return (
    <div className="kg-list-view" aria-label="知识点分组清单">
      {groupedSections.map(({group, total, mastered, visibleNodes}) => (
        <section key={group.id} className="card kg-group-section" aria-labelledby={`kg-group-${group.id}`}>
          <header className="kg-group-header">
            <div>
              <h2 id={`kg-group-${group.id}`}>{group.title}</h2>
              <p>{group.description}</p>
            </div>
            <span className="pill kg-group-count">已掌握 {mastered}/{total}</span>
          </header>
          <div className="kg-list-grid">
            {visibleNodes.map(node => {
              const statusMeta = STATUS_META[node.status];
              const isSelected = selectedNodeId === node.id;
              const isRecommended = recommendedNodeId === node.id;
              return (
                <button
                  key={node.id}
                  type="button"
                  className="kg-list-card"
                  data-status={node.status}
                  data-selected={isSelected}
                  data-recommended={isRecommended}
                  aria-pressed={isSelected}
                  onClick={() => onSelectNode(node.id)}
                >
                  <div className="kg-node-top">
                    <span className="kg-status-chip" data-status={node.status}>
                      <ListStatusIcon status={node.status}/>
                      <span>{statusMeta.label}</span>
                    </span>
                    <span className="kg-node-markers">
                      {node.scorePercent != null && <span className="kg-score-pill">{node.scorePercent}%</span>}
                      {node.mistakeCount > 0 && <span className="kg-mistake-pill">{node.mistakeCount}错</span>}
                      {node.pinned && <Star size={13} className="kg-pin-icon" aria-hidden="true"/>}
                      {node.hasNote && <FileText size={13} className="kg-note-icon" aria-hidden="true"/>}
                    </span>
                  </div>
                  <strong className="kg-list-title">{node.title}</strong>
                  <p className="kg-list-summary">{node.summary}</p>
                  <span className="kg-list-evidence">{node.evidenceSummary}</span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
