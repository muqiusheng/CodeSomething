import {useEffect, useId, useState} from 'react';
import {AlertCircle, ArrowRight, Check, Circle, CircleDot, FileText, GitFork, Star, X} from 'lucide-react';
import {Link} from 'react-router-dom';
import {TaskLink} from '../../components/layout/NewTabLink';
import {PageSkeleton} from '../../components/shared/LoadingState';
import {CONFIDENCE_META, MAX_NOTE_CODE_POINTS, STATUS_META, validateNoteDraft} from './graph-layout.mjs';
import {
  fetchKnowledgeNode,
  saveKnowledgeNodeNote,
  type ConfidenceLevel,
  type KnowledgeGroup,
  type KnowledgeNode,
  type KnowledgeNodeDetail,
  type KnowledgeNoteResponse,
  type NodeStatus,
} from './knowledge-api';

type Props = {
  graphId: string;
  node: KnowledgeNode;
  group?: KnowledgeGroup;
  overlay: boolean;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onNoteSaved: (saved: KnowledgeNoteResponse) => void;
};

function StatusBadge({status}: {status: NodeStatus}) {
  const meta = STATUS_META[status];
  const Icon = status === 'mastered'
    ? Check
    : status === 'in_progress'
      ? CircleDot
      : status === 'weak'
        ? AlertCircle
        : status === 'ready'
          ? ArrowRight
          : Circle;
  return (
    <span className="kg-status-chip is-drawer" data-status={status}>
      <Icon size={14} aria-hidden="true"/>
      <span>{meta.label}</span>
    </span>
  );
}

const STAGE_STATE_LABELS: Record<string, string> = {
  verified: '已通过',
  assisted: '借助示例通过',
  'needs-review': '待巩固复习',
  disputed: '存在异议',
  unverified: '未完成',
};

export function KnowledgeNodeDrawer({graphId, node, group, overlay, onClose, onSelectNode, onNoteSaved}: Props) {
  const titleId = useId();
  const noteFieldId = useId();
  const [detail, setDetail] = useState<KnowledgeNodeDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadTick, setReloadTick] = useState(0);

  const [noteText, setNoteText] = useState('');
  const [pinned, setPinned] = useState(node.pinned);
  const [confidence, setConfidence] = useState<ConfidenceLevel>(node.confidence);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saveSuccess, setSaveSuccess] = useState('');

  useEffect(() => {
    setSaveError('');
    setSaveSuccess('');
  }, [graphId, node.id]);

  useEffect(() => {
    setPinned(node.pinned);
    setConfidence(node.confidence);
  }, [node.id, node.pinned, node.confidence]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    setDetail(null);

    fetchKnowledgeNode(graphId, node.id)
      .then(result => {
        if (!active) return;
        setDetail(result);
        setNoteText(result.node.note || '');
        setPinned(Boolean(result.node.pinned));
        setConfidence(result.node.confidence || 'unset');
      })
      .catch(error => {
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : '读取节点详情失败。');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [graphId, node.id, reloadTick]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const activeNode = detail?.node ?? node;
  const validation = validateNoteDraft(noteText, confidence);
  const actions = detail?.actions ?? [node.primaryAction];

  async function persistNote(nextNote: string, nextPinned: boolean, nextConfidence: ConfidenceLevel) {
    const check = validateNoteDraft(nextNote, nextConfidence);
    if (!check.valid) {
      setSaveError(check.error || '输入内容无效。');
      return;
    }
    setSaving(true);
    setSaveError('');
    setSaveSuccess('');
    try {
      const saved = await saveKnowledgeNodeNote(graphId, node.id, {
        note: check.trimmed,
        pinned: nextPinned,
        confidence: nextConfidence,
      });
      setNoteText(saved.note);
      setPinned(saved.pinned);
      setConfidence(saved.confidence);
      setDetail(prev => prev
        ? {
            ...prev,
            node: {
              ...prev.node,
              note: saved.note,
              pinned: saved.pinned,
              confidence: saved.confidence,
              hasNote: saved.note.length > 0,
              noteUpdatedAt: saved.updatedAt,
            },
          }
        : prev);
      onNoteSaved(saved);
      setSaveSuccess('已保存复盘记录');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '保存失败，请重试。');
    } finally {
      setSaving(false);
    }
  }

  function handleFormSubmit(event: React.FormEvent) {
    event.preventDefault();
    void persistNote(noteText, pinned, confidence);
  }

  const content = (
    <aside
      className={`card kg-drawer ${overlay ? 'is-overlay' : ''}`}
      role={overlay ? 'dialog' : 'complementary'}
      aria-modal={overlay || undefined}
      aria-labelledby={titleId}
    >
      <header className="kg-drawer-header">
        <div className="kg-drawer-title-wrap">
          <div className="kg-drawer-badges">
            <StatusBadge status={activeNode.status}/>
            {group && <span className="pill">{group.title}</span>}
          </div>
          <h2 id={titleId}>{activeNode.title}</h2>
        </div>
        <div className="kg-drawer-head-actions">
          <button
            type="button"
            className="btn button secondary kg-pin-toggle"
            aria-pressed={pinned}
            aria-label={pinned ? '取消重点标星' : '标星为重点复习'}
            title={pinned ? '取消重点标星' : '标星为重点复习'}
            disabled={saving}
            onClick={() => {
              const nextPinned = !pinned;
              setPinned(nextPinned);
              if (!loading) {
                void persistNote(noteText, nextPinned, confidence);
              }
            }}
          >
            <Star size={15} className={pinned ? 'is-active' : ''} aria-hidden="true"/>
            <span>{pinned ? '已标星' : '标星'}</span>
          </button>
          <button
            type="button"
            className="icon-button kg-close-btn"
            aria-label="关闭节点详情"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true"/>
          </button>
        </div>
      </header>

      <div className="kg-drawer-body">
        <section className="kg-drawer-section">
          <p className="kg-drawer-summary">{activeNode.summary}</p>
          <div className="kg-evidence-banner">
            <div className="kg-evidence-row">
              <strong>真实学习证据</strong>
              {activeNode.scorePercent != null && (
                <span className="kg-score-strong">{activeNode.scorePercent}%</span>
              )}
            </div>
            <p>{activeNode.evidenceSummary}</p>
            {activeNode.scorePercent != null && (
              <div className="kg-progress-track" aria-hidden="true">
                <div
                  className="kg-progress-fill"
                  data-status={activeNode.status}
                  style={{width: `${activeNode.scorePercent}%`}}
                />
              </div>
            )}
          </div>
          <div className="kg-drawer-actions">
            {actions.map((action, index) => (
              <TaskLink
                key={`${action.kind}-${action.href}-${index}`}
                to={action.href}
                className={`btn button ${index === 0 ? 'primary' : 'secondary'}`}
              >
                <span>{action.label}</span>
                <ArrowRight size={15} aria-hidden="true"/>
              </TaskLink>
            ))}
          </div>
        </section>

        {loading && (
          <section className="kg-drawer-section">
            <PageSkeleton variant="cards" label="正在读取节点证据与笔记…"/>
          </section>
        )}

        {loadError && !loading && (
          <div className="note kg-drawer-alert" role="alert">
            <p>{loadError}</p>
            <button type="button" className="btn button secondary" onClick={() => setReloadTick(n => n + 1)}>
              重试
            </button>
          </div>
        )}

        {detail && (
          <>
            {(detail.prerequisites.length > 0 || detail.dependents.length > 0 || detail.related.length > 0) && (
              <section className="kg-drawer-section">
                <h3 className="kg-section-title">
                  <GitFork size={15} aria-hidden="true"/>
                  <span>知识脉络</span>
                </h3>
                {detail.prerequisites.length > 0 && (
                  <div className="kg-lineage-group">
                    <span className="kg-lineage-label">前置依赖</span>
                    <div className="kg-chip-row">
                      {detail.prerequisites.map(ref => (
                        <button
                          key={ref.id}
                          type="button"
                          className="kg-ref-chip"
                          data-status={ref.status}
                          onClick={() => onSelectNode(ref.id)}
                        >
                          <span className="kg-ref-dot" aria-hidden="true">{STATUS_META[ref.status].symbol}</span>
                          <span>{ref.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {detail.dependents.length > 0 && (
                  <div className="kg-lineage-group">
                    <span className="kg-lineage-label">后续解锁</span>
                    <div className="kg-chip-row">
                      {detail.dependents.map(ref => (
                        <button
                          key={ref.id}
                          type="button"
                          className="kg-ref-chip"
                          data-status={ref.status}
                          onClick={() => onSelectNode(ref.id)}
                        >
                          <span className="kg-ref-dot" aria-hidden="true">{STATUS_META[ref.status].symbol}</span>
                          <span>{ref.title}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
                {detail.related.length > 0 && (
                  <div className="kg-lineage-group">
                    <span className="kg-lineage-label">关联扩展</span>
                    <div className="kg-chip-row">
                      {detail.related.map(ref => (
                        <button
                          key={`${ref.id}-${ref.label}`}
                          type="button"
                          className="kg-ref-chip"
                          data-status={ref.status}
                          onClick={() => onSelectNode(ref.id)}
                        >
                          <span className="kg-ref-dot" aria-hidden="true">{STATUS_META[ref.status].symbol}</span>
                          <span>{ref.title}</span>
                          {ref.label && <small>· {ref.label}</small>}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {(detail.evidence.labs.length > 0 ||
              detail.evidence.examTags.length > 0 ||
              detail.evidence.stages.length > 0 ||
              detail.evidence.mistakes.length > 0) && (
              <section className="kg-drawer-section">
                <h3 className="kg-section-title">关联成绩与题目明细</h3>

                {detail.evidence.labs.length > 0 && (
                  <ul className="kg-detail-list">
                    {detail.evidence.labs.map(lab => (
                      <li key={lab.labId} className="kg-detail-item">
                        <div>
                          <strong>{lab.title}</strong>
                          <small>
                            必做已完成 {lab.completed}/{lab.total}
                            {lab.reviewCount > 0 ? ` · 待复查 ${lab.reviewCount} 题` : ''}
                          </small>
                        </div>
                        <TaskLink className="kg-inline-link" to={lab.href}>去实验</TaskLink>
                      </li>
                    ))}
                  </ul>
                )}

                {detail.evidence.stages.length > 0 && (
                  <ul className="kg-detail-list">
                    {detail.evidence.stages.map(stage => (
                      <li key={stage.stageId} className="kg-detail-item">
                        <div>
                          <strong>{stage.title}</strong>
                          <small>
                            {STAGE_STATE_LABELS[stage.state] || stage.state} · {stage.retention}
                            {stage.businessErrors > 0 ? ` · 业务错误 ${stage.businessErrors} 次` : ''}
                          </small>
                        </div>
                        <TaskLink className="kg-inline-link" to={stage.href}>打开关卡</TaskLink>
                      </li>
                    ))}
                  </ul>
                )}

                {detail.evidence.examTags.length > 0 && (
                  <div className="kg-tag-grid">
                    {detail.evidence.examTags.map(tag => (
                      <div key={tag.tag} className="kg-tag-stat">
                        <span className="kg-tag-name">{tag.tag}</span>
                        <span className="kg-tag-score">
                          {tag.totalPoints > 0
                            ? `${tag.earnedPoints}/${tag.totalPoints} (${tag.percent ?? 0}%)`
                            : '未作答'}
                          {tag.mistakeCount > 0 ? ` · ${tag.mistakeCount} 错` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {detail.evidence.mistakes.length > 0 && (
                  <div className="kg-mistakes-box">
                    <div className="kg-mistakes-head">
                      <strong>关联未掌握错题（{detail.evidence.mistakes.length}）</strong>
                      <Link to={detail.evidence.mistakes[0].href} className="kg-inline-link">打开错题本</Link>
                    </div>
                    <ul className="kg-mistake-list">
                      {detail.evidence.mistakes.map(mistake => (
                        <li key={mistake.questionId} className="kg-mistake-item">
                          <span className="kg-mistake-meta">{mistake.paperTitle} · 错 {mistake.count} 次</span>
                          <p>{mistake.promptPreview}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </section>
            )}

            <section className="kg-drawer-section">
              <h3 className="kg-section-title">
                <FileText size={15} aria-hidden="true"/>
                <span>个人复盘笔记</span>
              </h3>
              <p className="kg-note-disclaimer">个人手感和笔记仅用于自我复盘，不会覆盖上面真实的测验掌握状态。</p>
              <form className="kg-note-form" onSubmit={handleFormSubmit}>
                <fieldset className="kg-confidence-group">
                  <legend>自我把握程度</legend>
                  <div className="kg-confidence-options">
                    {(['unset', 'shaky', 'solid'] as ConfidenceLevel[]).map(level => (
                      <label key={level} className="kg-confidence-pill" data-active={confidence === level}>
                        <input
                          type="radio"
                          name={`confidence-${node.id}`}
                          value={level}
                          checked={confidence === level}
                          onChange={() => {
                            setConfidence(level);
                            setSaveSuccess('');
                          }}
                        />
                        <span>{CONFIDENCE_META[level].label}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>

                <div className="kg-note-field">
                  <div className="kg-note-label-row">
                    <label htmlFor={noteFieldId}>用大白话写下自己的理解或易错提醒</label>
                    <span className="kg-char-count" data-over={!validation.valid}>
                      {validation.length}/{MAX_NOTE_CODE_POINTS}
                    </span>
                  </div>
                  <textarea
                    id={noteFieldId}
                    rows={4}
                    value={noteText}
                    placeholder="例如：外键必须指向父表的主键或唯一键，删除父表记录前要先处理子表。"
                    onChange={event => {
                      setNoteText(event.target.value);
                      setSaveError('');
                      setSaveSuccess('');
                    }}
                  />
                </div>

                {saveError && <p className="kg-form-error" role="alert">{saveError}</p>}
                {saveSuccess && <p className="kg-form-success" role="status">{saveSuccess}</p>}

                <div className="kg-note-footer">
                  <button type="submit" className="btn button primary" disabled={saving || !validation.valid}>
                    {saving ? '保存中…' : '保存笔记与手感'}
                  </button>
                  {detail.node.noteUpdatedAt && (
                    <small className="kg-note-time">
                      上次更新：{new Date(detail.node.noteUpdatedAt).toLocaleString('zh-CN')}
                    </small>
                  )}
                </div>
              </form>
            </section>
          </>
        )}
      </div>
    </aside>
  );

  if (!overlay) return content;

  return (
    <div
      className="kg-drawer-backdrop"
      onClick={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      {content}
    </div>
  );
}
