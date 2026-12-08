import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AlertCircle, ArrowRight, Check, Circle, CircleDot, Compass, FileText, LocateFixed, Maximize2, Minus, Plus, Star} from 'lucide-react';
import {collectLineage, EDGE_RELATION_META, STATUS_META, type GraphLayout} from './graph-layout.mjs';
import type {NodeStatus} from './knowledge-api';

type Props = {
  graphId: string;
  layout: GraphLayout;
  selectedNodeId: string | null;
  matchedIds: Set<string>;
  hasActiveFilter: boolean;
  recommendedNodeId: string | null;
  focusRequest: {nodeId: string; seq: number} | null;
  onSelectNode: (nodeId: string) => void;
  onClearSelection: () => void;
};

type Transform = {x: number; y: number; scale: number};

const MIN_SCALE = 0.45;
const MAX_SCALE = 1.5;

function StatusIcon({status}: {status: NodeStatus}) {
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

export function KnowledgeGraphCanvas({
  graphId,
  layout,
  selectedNodeId,
  matchedIds,
  hasActiveFilter,
  recommendedNodeId,
  focusRequest,
  onSelectNode,
  onClearSelection,
}: Props) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState<Transform>({x: 16, y: 16, scale: 0.9});
  const [panning, setPanning] = useState(false);
  const dragState = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const lineage = useMemo(
    () => collectLineage(selectedNodeId, layout.edges.map(item => item.edge)),
    [selectedNodeId, layout.edges],
  );

  const fitToView = useCallback(() => {
    const el = viewportRef.current;
    if (!el || layout.width <= 0 || layout.height <= 0) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (vw <= 0 || vh <= 0) return;
    const padding = 28;
    const rawScale = Math.min((vw - padding * 2) / layout.width, (vh - padding * 2) / layout.height);
    const scale = Math.max(0.54, Math.min(1, Number(rawScale.toFixed(3))));
    const scaledW = layout.width * scale;
    const scaledH = layout.height * scale;
    const x = scaledW < vw ? Math.round((vw - scaledW) / 2) : 20;
    const y = scaledH < vh ? Math.round((vh - scaledH) / 2) : 18;
    setTransform({x, y, scale});
  }, [layout.width, layout.height]);

  const centerOnNode = useCallback((nodeId: string, preferredScale?: number) => {
    const el = viewportRef.current;
    const placed = layout.nodes.find(item => item.id === nodeId);
    if (!el || !placed) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    if (vw <= 0 || vh <= 0) return;
    setTransform(previous => {
      const nextScale = preferredScale ?? Math.max(previous.scale, 0.88);
      const cx = placed.x + placed.width / 2;
      const cy = placed.y + placed.height / 2;
      return {
        scale: nextScale,
        x: Math.round(vw / 2 - cx * nextScale),
        y: Math.round(vh / 2 - cy * nextScale),
      };
    });
  }, [layout.nodes]);

  useEffect(() => {
    fitToView();
  }, [graphId, fitToView]);

  useEffect(() => {
    if (!focusRequest) return;
    centerOnNode(focusRequest.nodeId);
  }, [focusRequest, centerOnNode]);

  function zoomBy(delta: number) {
    const el = viewportRef.current;
    if (!el) return;
    const vw = el.clientWidth;
    const vh = el.clientHeight;
    setTransform(prev => {
      const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number((prev.scale + delta).toFixed(2))));
      if (nextScale === prev.scale) return prev;
      const ratio = nextScale / prev.scale;
      const cx = vw / 2;
      const cy = vh / 2;
      return {
        scale: nextScale,
        x: Math.round(cx - (cx - prev.x) * ratio),
        y: Math.round(cy - (cy - prev.y) * ratio),
      };
    });
  }

  function handlePointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    dragState.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: transform.x,
      originY: transform.y,
      moved: false,
    };
  }

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const current = dragState.current;
    if (!current || !current.active || current.pointerId !== event.pointerId) return;
    const dx = event.clientX - current.startX;
    const dy = event.clientY - current.startY;
    if (!current.moved && Math.hypot(dx, dy) >= 5) {
      current.moved = true;
      setPanning(true);
    }
    if (current.moved) {
      setTransform(prev => ({...prev, x: Math.round(current.originX + dx), y: Math.round(current.originY + dy)}));
    }
  }

  function handlePointerUp(event: React.PointerEvent<HTMLDivElement>) {
    const current = dragState.current;
    if (!current || current.pointerId !== event.pointerId) return;
    if (current.moved) {
      suppressClickRef.current = true;
      requestAnimationFrame(() => {
        suppressClickRef.current = false;
      });
    } else if (event.target === viewportRef.current || (event.target as HTMLElement)?.dataset?.canvasBackdrop === 'true') {
      onClearSelection();
    }
    dragState.current = null;
    setPanning(false);
  }

  function handleWheel(event: React.WheelEvent<HTMLDivElement>) {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    const el = viewportRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;
    const step = event.deltaY < 0 ? 0.1 : -0.1;
    setTransform(prev => {
      const nextScale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, Number((prev.scale + step).toFixed(2))));
      if (nextScale === prev.scale) return prev;
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: Math.round(pointerX - (pointerX - prev.x) * ratio),
        y: Math.round(pointerY - (pointerY - prev.y) * ratio),
      };
    });
  }

  const orderedEdges = useMemo(() => {
    if (!selectedNodeId) return layout.edges;
    return [...layout.edges].sort((a, b) => {
      const ah = lineage.highlightedEdges.has(a.id) ? 1 : 0;
      const bh = lineage.highlightedEdges.has(b.id) ? 1 : 0;
      return ah - bh;
    });
  }, [layout.edges, selectedNodeId, lineage.highlightedEdges]);

  return (
    <section className="card kg-canvas-shell" aria-label="知识图谱画布">
      <div className="kg-canvas-toolbar">
        <div className="kg-canvas-hint">
          <span>拖动空白处平移 · Ctrl + 滚轮缩放 · 点击节点查看依赖与证据</span>
        </div>
        <div className="kg-canvas-controls" role="group" aria-label="画布缩放与定位">
          {recommendedNodeId && (
            <button
              type="button"
              className="btn button secondary kg-tool-btn"
              onClick={() => {
                onSelectNode(recommendedNodeId);
                centerOnNode(recommendedNodeId);
              }}
            >
              <Compass size={15} aria-hidden="true"/>
              <span>定位推荐</span>
            </button>
          )}
          <button
            type="button"
            className="btn button secondary kg-tool-btn"
            aria-label="缩小画布"
            title="缩小画布"
            onClick={() => zoomBy(-0.12)}
            disabled={transform.scale <= MIN_SCALE}
          >
            <Minus size={15} aria-hidden="true"/>
          </button>
          <span className="kg-zoom-readout" aria-live="polite">{Math.round(transform.scale * 100)}%</span>
          <button
            type="button"
            className="btn button secondary kg-tool-btn"
            aria-label="放大画布"
            title="放大画布"
            onClick={() => zoomBy(0.12)}
            disabled={transform.scale >= MAX_SCALE}
          >
            <Plus size={15} aria-hidden="true"/>
          </button>
          <button
            type="button"
            className="btn button secondary kg-tool-btn"
            aria-label="适应画布大小"
            title="适应画布大小"
            onClick={fitToView}
          >
            <Maximize2 size={15} aria-hidden="true"/>
            <span>适应画面</span>
          </button>
          {selectedNodeId && (
            <button
              type="button"
              className="btn button secondary kg-tool-btn"
              aria-label="居中当前选中节点"
              title="居中当前选中节点"
              onClick={() => centerOnNode(selectedNodeId)}
            >
              <LocateFixed size={15} aria-hidden="true"/>
            </button>
          )}
        </div>
      </div>

      <div
        ref={viewportRef}
        className={`kg-viewport ${panning ? 'is-panning' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        data-canvas-backdrop="true"
      >
        <div
          className="kg-stage"
          style={{
            width: layout.width,
            height: layout.height,
            transform: `translate(${transform.x}px, ${transform.y}px) scale(${transform.scale})`,
          }}
          data-canvas-backdrop="true"
        >
          {layout.mode === 'swimlane' && layout.lanes.map((lane, index) => (
            <div
              key={lane.id}
              className="kg-swimlane"
              style={{left: lane.x, top: lane.y, width: lane.width, height: lane.height}}
              data-even={index % 2 === 1}
              data-canvas-backdrop="true"
            >
              <div className="kg-swimlane-header" style={{width: lane.headerWidth}} data-canvas-backdrop="true">
                <span className="kg-swimlane-index">阶段 {index + 1}</span>
                <strong>{lane.title}</strong>
                <small>{lane.nodeCount} 个能力点</small>
              </div>
            </div>
          ))}

          {layout.mode === 'layered' && layout.columns.map((col, index) => (
            <div
              key={col.layer}
              className="kg-layer-column"
              style={{left: col.x, top: col.y, width: col.width, height: layout.height - col.y * 2}}
              data-canvas-backdrop="true"
            >
              <div className="kg-layer-header" title={col.fullLabel} data-canvas-backdrop="true">
                <span className="kg-layer-step">第 {index + 1} 阶</span>
                <strong>{col.label}</strong>
              </div>
            </div>
          ))}

          <svg
            className="kg-edge-layer"
            width={layout.width}
            height={layout.height}
            viewBox={`0 0 ${layout.width} ${layout.height}`}
            aria-hidden="true"
          >
            <defs>
              <marker id={`kg-arrow-${graphId}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" className="kg-arrow-fill"/>
              </marker>
              <marker id={`kg-arrow-active-${graphId}`} viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" className="kg-arrow-fill is-active"/>
              </marker>
            </defs>
            {orderedEdges.map(edge => {
              const highlighted = selectedNodeId ? lineage.highlightedEdges.has(edge.id) : false;
              const isDirect = selectedNodeId ? (edge.source === selectedNodeId || edge.target === selectedNodeId) : false;
              const dimmed = Boolean(selectedNodeId && !highlighted);
              const displayLabel = edge.label && edge.label.length > 10 ? `${edge.label.slice(0, 9)}…` : edge.label;
              const labelWidth = displayLabel ? Math.max(54, displayLabel.length * 11 + 16) : 0;
              return (
                <g
                  key={edge.id}
                  className="kg-edge-group"
                  data-relation={edge.relation}
                  data-highlighted={highlighted}
                  data-dimmed={dimmed}
                >
                  <path
                    d={edge.d}
                    fill="none"
                    className="kg-edge-path"
                    markerEnd={
                      edge.relation === 'related'
                        ? undefined
                        : `url(#${highlighted ? `kg-arrow-active-${graphId}` : `kg-arrow-${graphId}`})`
                    }
                  />
                  {isDirect && displayLabel && (
                    <g transform={`translate(${edge.labelX}, ${edge.labelY})`}>
                      <rect
                        x={-labelWidth / 2}
                        y={-10}
                        width={labelWidth}
                        height={20}
                        rx={10}
                        className="kg-edge-label-bg"
                      />
                      <text textAnchor="middle" dominantBaseline="central" className="kg-edge-label-text">
                        {displayLabel}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>

          {layout.nodes.map(placed => {
            const {node} = placed;
            const statusMeta = STATUS_META[node.status];
            const isSelected = selectedNodeId === node.id;
            const isLineage = !isSelected && lineage.highlightedNodes.has(node.id);
            const isFilterMatch = !hasActiveFilter || matchedIds.has(node.id);
            const isDimmed = (Boolean(selectedNodeId) && !lineage.highlightedNodes.has(node.id)) || !isFilterMatch;
            const isRecommended = recommendedNodeId === node.id;
            const lineageRole = isSelected
              ? 'selected'
              : lineage.ancestors.has(node.id)
                ? 'ancestor'
                : lineage.descendants.has(node.id)
                  ? 'descendant'
                  : lineage.directRelated.has(node.id)
                    ? 'related'
                    : 'none';

            return (
              <button
                key={node.id}
                type="button"
                className="kg-node"
                style={{left: placed.x, top: placed.y, width: placed.width, height: placed.height}}
                data-node-id={node.id}
                data-status={node.status}
                data-selected={isSelected}
                data-lineage={lineageRole}
                data-highlighted={isLineage}
                data-dimmed={isDimmed}
                data-recommended={isRecommended}
                aria-pressed={isSelected}
                aria-label={`${node.title}，状态：${statusMeta.label}${node.scorePercent != null ? `，得分 ${node.scorePercent}%` : ''}${node.mistakeCount > 0 ? `，未掌握错题 ${node.mistakeCount} 道` : ''}${node.pinned ? '，已标星' : ''}`}
                onClick={() => {
                  if (suppressClickRef.current) return;
                  onSelectNode(node.id);
                }}
              >
                <div className="kg-node-top">
                  <span className="kg-status-chip" data-status={node.status}>
                    <StatusIcon status={node.status}/>
                    <span>{statusMeta.shortLabel}</span>
                  </span>
                  <span className="kg-node-markers">
                    {node.scorePercent != null && (
                      <span className="kg-score-pill">{node.scorePercent}%</span>
                    )}
                    {node.mistakeCount > 0 && (
                      <span className="kg-mistake-pill" title={`${node.mistakeCount} 道未掌握错题`}>
                        {node.mistakeCount}错
                      </span>
                    )}
                    {node.pinned && (
                      <Star size={13} className="kg-pin-icon" aria-hidden="true"/>
                    )}
                    {node.hasNote && (
                      <FileText size={13} className="kg-note-icon" aria-hidden="true"/>
                    )}
                  </span>
                </div>
                <strong className="kg-node-title">{node.title}</strong>
                {isRecommended && <span className="kg-recommended-dot">推荐下一步</span>}
              </button>
            );
          })}
        </div>
      </div>

      <footer className="kg-legend" aria-label="图例说明">
        <div className="kg-legend-group">
          {(['weak', 'in_progress', 'ready', 'mastered', 'not_started'] as NodeStatus[]).map(status => (
            <span key={status} className="kg-legend-item">
              <span className="kg-status-chip" data-status={status}>
                <StatusIcon status={status}/>
                <span>{STATUS_META[status].label}</span>
              </span>
            </span>
          ))}
        </div>
        <div className="kg-legend-edges">
          {(['prerequisite', 'applies_to', 'related'] as const).map(rel => (
            <span key={rel} className="kg-edge-legend" data-relation={rel}>
              <span className="kg-edge-sample" aria-hidden="true"/>
              <span>{EDGE_RELATION_META[rel].label}</span>
            </span>
          ))}
        </div>
      </footer>
    </section>
  );
}
