import {useEffect, useMemo, useState} from 'react';
import {ArrowRight, Compass, LayoutGrid, Network, Search, Star, X} from 'lucide-react';
import {Link, useLocation, useSearchParams} from 'react-router-dom';
import {resolveWorkspaceSpace} from '../../components/layout/exploration-routes.mjs';
import {TaskLink} from '../../components/layout/NewTabLink';
import {PageSkeleton} from '../../components/shared/LoadingState';
import {computeGraphLayout, filterGraphNodes, STATUS_META} from './graph-layout.mjs';
import {
  useKnowledgeGraph,
  useKnowledgeGraphs,
  type KnowledgeNoteResponse,
  type NodeStatus,
} from './knowledge-api';
import {KnowledgeGraphCanvas} from './KnowledgeGraphCanvas';
import {KnowledgeGraphList} from './KnowledgeGraphList';
import {KnowledgeNodeDrawer} from './KnowledgeNodeDrawer';
import '../../styles/knowledge-graph.css';

type StatusFilter = 'all' | NodeStatus;
type ViewMode = 'graph' | 'list';

export function KnowledgeGraphPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const [isMobile, setIsMobile] = useState(() => matchMedia('(max-width: 640px)').matches);
  const [isOverlayDrawer, setIsOverlayDrawer] = useState(() => matchMedia('(max-width: 1023px)').matches);
  const [manualView, setManualView] = useState<ViewMode | null>(null);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [groupFilter, setGroupFilter] = useState<string>('all');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [focusRequest, setFocusRequest] = useState<{nodeId: string; seq: number} | null>(null);

  useEffect(() => {
    const mobileQuery = matchMedia('(max-width: 640px)');
    const drawerQuery = matchMedia('(max-width: 1023px)');
    const syncMobile = () => setIsMobile(mobileQuery.matches);
    const syncDrawer = () => setIsOverlayDrawer(drawerQuery.matches);
    mobileQuery.addEventListener('change', syncMobile);
    drawerQuery.addEventListener('change', syncDrawer);
    return () => {
      mobileQuery.removeEventListener('change', syncMobile);
      drawerQuery.removeEventListener('change', syncDrawer);
    };
  }, []);

  let tabSpace: string | null = null;
  try { tabSpace = sessionStorage.getItem('cs-tab-space'); } catch { /* Ignore storage error. */ }
  const inExplore = resolveWorkspaceSpace(location.pathname, location.search, tabSpace) === 'explore';

  const {data: cards, error: cardsError, reload: reloadCards} = useKnowledgeGraphs();
  const requestedGraphId = searchParams.get('graph');
  const activeGraphId = useMemo(() => {
    if (!cards || cards.length === 0) return requestedGraphId;
    if (requestedGraphId && cards.some(card => card.id === requestedGraphId)) return requestedGraphId;
    return inExplore && cards.some(card => card.id === 'web-journey') ? 'web-journey' : cards[0].id;
  }, [cards, requestedGraphId, inExplore]);

  const {data: detail, error: detailError, reload: reloadDetail, setData: setDetailData} = useKnowledgeGraph(activeGraphId);

  const requestedNodeId = searchParams.get('node');
  const selectedNode = useMemo(
    () => (detail && requestedNodeId ? detail.nodes.find(item => item.id === requestedNodeId) ?? null : null),
    [detail, requestedNodeId],
  );

  const viewMode: ViewMode = manualView ?? (isMobile ? 'list' : 'graph');

  const layout = useMemo(
    () => (detail ? computeGraphLayout(detail) : null),
    [detail],
  );

  const matchedIds = useMemo(
    () => (detail
      ? filterGraphNodes(detail.nodes, {status: statusFilter, groupId: groupFilter, query, pinnedOnly})
      : new Set<string>()),
    [detail, statusFilter, groupFilter, query, pinnedOnly],
  );

  const hasActiveFilter = statusFilter !== 'all' || groupFilter !== 'all' || pinnedOnly || query.trim().length > 0;

  function updateQueryParams(mutator: (next: URLSearchParams) => void, replace = false) {
    const next = new URLSearchParams(searchParams);
    mutator(next);
    setSearchParams(next, {replace});
  }

  function handleSelectGraph(graphId: string) {
    setStatusFilter('all');
    setGroupFilter('all');
    setPinnedOnly(false);
    setQuery('');
    setFocusRequest(null);
    updateQueryParams(next => {
      next.set('graph', graphId);
      next.delete('node');
    });
  }

  function handleSelectNode(nodeId: string, centerOnCanvas = false) {
    updateQueryParams(next => {
      if (activeGraphId) next.set('graph', activeGraphId);
      next.set('node', nodeId);
    });
    if (centerOnCanvas) {
      setFocusRequest(prev => ({nodeId, seq: (prev?.seq ?? 0) + 1}));
    }
  }

  function handleClearSelection() {
    if (!requestedNodeId) return;
    updateQueryParams(next => {
      next.delete('node');
    }, true);
  }

  function clearFilters() {
    setStatusFilter('all');
    setGroupFilter('all');
    setPinnedOnly(false);
    setQuery('');
  }

  function handleNoteSaved(saved: KnowledgeNoteResponse) {
    if (!detail) return;
    const nextNodes = detail.nodes.map(item =>
      item.id === saved.nodeId
        ? {...item, pinned: saved.pinned, confidence: saved.confidence, hasNote: saved.note.length > 0}
        : item,
    );
    const pinnedCount = nextNodes.filter(item => item.pinned).length;
    setDetailData({
      ...detail,
      graph: {
        ...detail.graph,
        stats: {...detail.graph.stats, pinnedCount},
      },
      nodes: nextNodes,
    });
    void reloadDetail();
    void reloadCards();
  }

  const selectedGroup = detail && selectedNode
    ? detail.groups.find(group => group.id === selectedNode.groupId)
    : undefined;

  return (
    <div className="page kg-page">
      <header className="kg-page-header">
        <div>
          <div className="kg-heading-row">
            <span className="kg-title-icon"><Network size={21} aria-hidden="true"/></span>
            <div>
              <h1>知识图谱</h1>
              <p>用地铁图看清知识先后顺序，状态全部由你的真实实验、试卷与编程关卡成绩实时计算。</p>
            </div>
          </div>
        </div>
        <div className="kg-header-links">
          <Link className="btn button secondary" to={inExplore ? '/path' : '/school'}>
            {inExplore ? '回到建站路线' : '回到课内课程'}
          </Link>
          <Link className="btn button secondary" to="/reviews">复习与错题</Link>
        </div>
      </header>

      {cardsError && (
        <div className="note" role="alert">
          <p>{cardsError}</p>
          <button type="button" className="btn button secondary" onClick={() => void reloadCards()}>重试</button>
        </div>
      )}

      {!cards && !cardsError && (
        <PageSkeleton variant="cards" label="正在读取知识图谱目录…"/>
      )}

      {cards && cards.length > 0 && (
        <section className="kg-switcher" aria-label="切换知识图谱">
          {cards.map(card => {
            const active = card.id === activeGraphId;
            return (
              <button
                key={card.id}
                type="button"
                className="card kg-graph-card"
                data-active={active}
                aria-pressed={active}
                onClick={() => handleSelectGraph(card.id)}
              >
                <div className="kg-graph-card-top">
                  <span className="pill" data-category={card.category}>
                    {card.category === 'school' ? '课内课程' : '课外项目'}
                  </span>
                  <span className="kg-graph-progress-text">{card.progressPercent}%</span>
                </div>
                <strong>{card.title}</strong>
                <p>{card.summary}</p>
                <div className="kg-progress-track" aria-hidden="true">
                  <div className="kg-progress-fill" data-status="mastered" style={{width: `${card.progressPercent}%`}}/>
                </div>
                <div className="kg-graph-card-meta">
                  <span>已掌握 {card.masteredCount}/{card.totalNodes}</span>
                  {card.weakCount > 0 && <span className="kg-meta-weak">待巩固 {card.weakCount}</span>}
                  {card.readyCount > 0 && <span className="kg-meta-ready">可开始 {card.readyCount}</span>}
                </div>
              </button>
            );
          })}
        </section>
      )}

      {detailError && (
        <div className="note" role="alert">
          <p>{detailError}</p>
          <button type="button" className="btn button secondary" onClick={() => void reloadDetail()}>重新读取图谱</button>
        </div>
      )}

      {!detail && !detailError && activeGraphId && (
        <PageSkeleton variant="cards" label="正在加载知识脉络与掌握证据…"/>
      )}

      {detail && layout && (
        <>
          {detail.graph.recommendedNext && (
            <section className="card kg-recommend-banner" aria-label="系统推荐下一步">
              <div className="kg-recommend-body">
                <span className="kg-recommend-tag">
                  <Compass size={14} aria-hidden="true"/>
                  <span>建议下一步</span>
                </span>
                <div>
                  <strong>{detail.graph.recommendedNext.title}</strong>
                  <p>{detail.graph.recommendedNext.reason}</p>
                </div>
              </div>
              <div className="kg-recommend-actions">
                <button
                  type="button"
                  className="btn button secondary"
                  onClick={() => {
                    if (viewMode === 'list') setManualView('graph');
                    handleSelectNode(detail.graph.recommendedNext!.nodeId, true);
                  }}
                >
                  在图上定位
                </button>
                <TaskLink className="btn button primary" to={detail.graph.recommendedNext.actionHref}>
                  <span>立即去练</span>
                  <ArrowRight size={15} aria-hidden="true"/>
                </TaskLink>
              </div>
            </section>
          )}

          <section className="card kg-filter-bar" aria-label="筛选与视图切换">
            <div className="kg-status-filters" role="group" aria-label="按掌握状态筛选">
              <button
                type="button"
                className="kg-filter-pill"
                data-active={statusFilter === 'all'}
                onClick={() => setStatusFilter('all')}
              >
                全部 ({detail.graph.stats.totalNodes})
              </button>
              <button
                type="button"
                className="kg-filter-pill"
                data-status="weak"
                data-active={statusFilter === 'weak'}
                onClick={() => setStatusFilter(prev => prev === 'weak' ? 'all' : 'weak')}
              >
                {STATUS_META.weak.label} ({detail.graph.stats.weakCount})
              </button>
              <button
                type="button"
                className="kg-filter-pill"
                data-status="in_progress"
                data-active={statusFilter === 'in_progress'}
                onClick={() => setStatusFilter(prev => prev === 'in_progress' ? 'all' : 'in_progress')}
              >
                {STATUS_META.in_progress.label} ({detail.graph.stats.inProgressCount})
              </button>
              <button
                type="button"
                className="kg-filter-pill"
                data-status="ready"
                data-active={statusFilter === 'ready'}
                onClick={() => setStatusFilter(prev => prev === 'ready' ? 'all' : 'ready')}
              >
                {STATUS_META.ready.label} ({detail.graph.stats.readyCount})
              </button>
              <button
                type="button"
                className="kg-filter-pill"
                data-status="mastered"
                data-active={statusFilter === 'mastered'}
                onClick={() => setStatusFilter(prev => prev === 'mastered' ? 'all' : 'mastered')}
              >
                {STATUS_META.mastered.label} ({detail.graph.stats.masteredCount})
              </button>
              <button
                type="button"
                className="kg-filter-pill"
                data-status="not_started"
                data-active={statusFilter === 'not_started'}
                onClick={() => setStatusFilter(prev => prev === 'not_started' ? 'all' : 'not_started')}
              >
                {STATUS_META.not_started.label} ({detail.graph.stats.notStartedCount})
              </button>
            </div>

            <div className="kg-filter-tools">
              <label className="kg-search-box">
                <Search size={15} aria-hidden="true"/>
                <input
                  type="search"
                  aria-label="搜索知识点"
                  placeholder="搜索知识点或证据…"
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="kg-search-clear"
                    aria-label="清空搜索"
                    onClick={() => setQuery('')}
                  >
                    <X size={14} aria-hidden="true"/>
                  </button>
                )}
              </label>

              <select
                className="kg-group-select"
                aria-label="按章节或阶段筛选"
                value={groupFilter}
                onChange={event => setGroupFilter(event.target.value)}
              >
                <option value="all">全部阶段 / 章节</option>
                {detail.groups.map(group => (
                  <option key={group.id} value={group.id}>{group.title}</option>
                ))}
              </select>

              <button
                type="button"
                className="kg-filter-pill"
                data-active={pinnedOnly}
                aria-pressed={pinnedOnly}
                onClick={() => setPinnedOnly(prev => !prev)}
              >
                <Star size={14} aria-hidden="true"/>
                <span>仅看标星 ({detail.graph.stats.pinnedCount})</span>
              </button>

              {hasActiveFilter && (
                <button type="button" className="btn button secondary kg-reset-btn" onClick={clearFilters}>
                  重置
                </button>
              )}

              <div className="kg-view-toggle" role="group" aria-label="切换显示模式">
                <button
                  type="button"
                  className="kg-view-btn"
                  data-active={viewMode === 'graph'}
                  aria-pressed={viewMode === 'graph'}
                  onClick={() => setManualView('graph')}
                >
                  <Network size={14} aria-hidden="true"/>
                  <span>图谱视图</span>
                </button>
                <button
                  type="button"
                  className="kg-view-btn"
                  data-active={viewMode === 'list'}
                  aria-pressed={viewMode === 'list'}
                  onClick={() => setManualView('list')}
                >
                  <LayoutGrid size={14} aria-hidden="true"/>
                  <span>清单视图</span>
                </button>
              </div>
            </div>
          </section>

          <div className={`kg-workspace ${selectedNode && !isOverlayDrawer ? 'has-drawer' : ''}`}>
            {viewMode === 'graph' ? (
              <KnowledgeGraphCanvas
                graphId={detail.graph.id}
                layout={layout}
                selectedNodeId={selectedNode?.id ?? null}
                matchedIds={matchedIds}
                hasActiveFilter={hasActiveFilter}
                recommendedNodeId={detail.graph.recommendedNext?.nodeId ?? null}
                focusRequest={focusRequest}
                onSelectNode={nodeId => handleSelectNode(nodeId)}
                onClearSelection={handleClearSelection}
              />
            ) : (
              <KnowledgeGraphList
                groups={detail.groups}
                nodes={detail.nodes}
                matchedIds={matchedIds}
                selectedNodeId={selectedNode?.id ?? null}
                recommendedNodeId={detail.graph.recommendedNext?.nodeId ?? null}
                onSelectNode={nodeId => handleSelectNode(nodeId)}
                onClearFilters={clearFilters}
              />
            )}

            {selectedNode && (
              <KnowledgeNodeDrawer
                graphId={detail.graph.id}
                node={selectedNode}
                group={selectedGroup}
                overlay={isOverlayDrawer}
                onClose={handleClearSelection}
                onSelectNode={nodeId => handleSelectNode(nodeId, viewMode === 'graph')}
                onNoteSaved={handleNoteSaved}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
