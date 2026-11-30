import {useRef, useState} from 'react';
import {Link} from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BellRing,
  GraduationCap,
  Megaphone,
  MessageSquareText,
  RefreshCw,
  UsersRound,
} from 'lucide-react';
import {query} from '../../api/admin-api';
import {chapterTitles} from '../../api/learning-api';
import {feedbackCategories} from '../../api/community-api';
import {AdminKpiCard} from './AdminSummaryMetric';
import {DataState, Pager, Status, formatNumber, formatTime, useAdminData} from './admin-controls';
import {percent, type Mistake, type Paper} from './AdminSchool';

export type Overview = {
  registration: {used: number; total: number; remaining: number; registrationOpen: boolean};
  registered: number;
  activeToday: number;
  active7Days: number;
  active30Days: number;
  newToday: number;
  new7Days?: number;
  schoolCompleted: number;
  examCount: number;
  examDraftCount: number;
  examAverage: number | null;
  examPassRate: number | null;
  bookmarkCount: number;
  submissions: number;
  passRate: number | null;
  pending: number;
  pendingFeedback?: number;
  publishedAnnouncements?: number;
  errors: Record<string, number>;
  labFunnel: {courseId: string; labId: string; title: string; started: number; completed: number}[];
  papers: Paper[];
  mistakes: Mistake[];
  bookmarks: {category: string; id: string; title: string; href: string; bookmarks: number}[];
  tutor: {total: number; succeeded: number; failed: number; learners: number};
  usersSummary?: {
    unverified: number;
    disabled: number;
    inactive7Days: number;
    startedLearners: number;
  };
  jobsSummary?: {
    todaySubmitted: number;
    last7DaysSubmitted: number;
    last7DaysPassed: number;
    last7DaysGraded: number;
    last7DaysPassRate: number | null;
    last24hErrors: number;
    topFailedStages: {courseId: string; stageId: string; failedCount: number; totalCount: number}[];
  };
  actionQueue?: {
    pendingFeedback: number;
    pendingJobs: number;
    unverifiedUsers: number;
    recentFailedJobs24h: number;
    recentPendingFeedback: {id: string; username: string; category: string; title: string; created_at: string}[];
  };
};

const series = [
  ['submissions', '课外提交'],
  ['school', '课内判分与交卷'],
  ['active', '活跃学员'],
  ['registrations', '新增注册'],
] as const;

const courseLabels: Record<string, string> = {
  'http-json-basics': 'HTTP / JSON',
  'sql-foundations': 'SQL',
  'boot-foundations': 'Spring Boot',
  'task-manager': '项目 A',
  collaboration: '项目 B',
  portfolio: '独立作品',
};

type Point = {time: string} & Record<(typeof series)[number][0], number>;

export type Health = {
  docker: {status: string; version?: string; latencyMs?: number};
  database: {bytes: number; walBytes: number; journalMode: string};
  diskFreeBytes: number;
  mysqlPoolLimit: number;
  mysqlPool?: {active: number; normal: number; peak: number; idleMinutes: number};
  mail?: {mode: 'smtp' | 'https' | 'capture' | 'disabled'; configured: boolean; from: string; target: string; recentFailures24h: number};
  tutor: {status: string; message?: string; latencyMs?: string; recentErrors?: number};
};

export const size = (bytes: number) => bytes >= 1024 ** 3
  ? (bytes / 1024 ** 3).toFixed(2) + ' GiB'
  : (bytes / 1024 ** 2).toFixed(2) + ' MiB';

export function AdminOverview() {
  const [hours, setHours] = useState(24);
  const overview = useAdminData<Overview>('/analytics/overview', 20000);
  const health = useAdminData<Health>('/system/health', 30000);
  const timeline = useAdminData<Point[]>('/analytics/activity-timeline' + query({hours}), 30000);
  const data = overview.data;
  const pool = health.data?.mysqlPool;

  const pendingFeedback = data?.actionQueue?.pendingFeedback ?? data?.pendingFeedback ?? 0;
  const pendingJobs = data?.actionQueue?.pendingJobs ?? data?.pending ?? 0;
  const unverifiedUsers = data?.actionQueue?.unverifiedUsers ?? data?.usersSummary?.unverified ?? 0;
  const recentErrors24h = data?.actionQueue?.recentFailedJobs24h ?? data?.jobsSummary?.last24hErrors ?? 0;
  const totalActionItems = pendingFeedback + pendingJobs + recentErrors24h;

  const startedLearners = data?.usersSummary?.startedLearners ?? 0;
  const startedRatio = data?.registered ? startedLearners / data.registered : null;
  const recentPassRate = data?.jobsSummary?.last7DaysPassRate ?? data?.passRate ?? null;
  const topFailedStages = data?.jobsSummary?.topFailedStages ?? [];
  const recentPendingFeedback = data?.actionQueue?.recentPendingFeedback ?? [];

  return <>
    <div className="admin-heading">
      <div className="admin-heading-copy">
        <div className="admin-heading-badges">
          <h1>管理控制台</h1>
          {health.data && <Status value={health.data.docker.status}/>}
        </div>
        <p className="admin-heading-sub">聚焦近 7 日活跃、开练转化、判题异常与待处理事项。</p>
      </div>
      <div className="admin-tools">
        <Link className="csx-btn csx-btn-primary" to="/admin/community?tab=announcements">
          <Megaphone size={15} aria-hidden="true"/>发布全站公告
        </Link>
        <Link className="csx-btn csx-btn-outline" to="/admin/community?tab=feedback">
          <MessageSquareText size={15} aria-hidden="true"/>用户留言板
          {pendingFeedback > 0 && <span className="admin-tab-pill">{pendingFeedback}</span>}
        </Link>
        <button
          className="csx-btn csx-btn-ghost"
          type="button"
          onClick={() => { overview.refresh(); health.refresh(); timeline.refresh(); }}
        >
          <RefreshCw size={15} aria-hidden="true"/>刷新
        </button>
      </div>
    </div>

    <DataState loading={!data} error={overview.error} retry={overview.refresh} variant="inline"/>

    {data && (
      <section className="admin-kpi-row" aria-label="核心运营指标">
        <AdminKpiCard
          label="近 7 天活跃学员"
          value={formatNumber(data.active7Days ?? 0)}
          icon={UsersRound}
          tone="primary"
          badge={`今日 ${formatNumber(data.activeToday)}`}
          ratio={data.registered ? (data.active7Days ?? 0) / data.registered : null}
          hint={`注册 ${formatNumber(data.registered)} / 名额 ${formatNumber(data.registration.total)}${!data.registration.registrationOpen ? ' · 已暂停' : ''}`}
          to="/admin/users?window=active-7"
        />
        <AdminKpiCard
          label="已开练学员"
          value={formatNumber(startedLearners)}
          icon={GraduationCap}
          tone="success"
          badge={startedRatio == null ? undefined : percent(startedRatio)}
          ratio={startedRatio}
          hint={`课内通关 ${formatNumber(data.schoolCompleted ?? 0)} 次 · 模考 ${formatNumber(data.examCount ?? 0)} 次`}
          to="/admin/school"
        />
        <AdminKpiCard
          label="近 7 天判题通过率"
          value={percent(recentPassRate)}
          icon={Activity}
          tone="info"
          badge={data.jobsSummary ? `7日 ${formatNumber(data.jobsSummary.last7DaysSubmitted)} 份` : undefined}
          ratio={recentPassRate}
          hint={`今日提交 ${formatNumber(data.jobsSummary?.todaySubmitted ?? 0)} · 累计 ${formatNumber(data.submissions)}`}
          to="/admin/submissions"
        />
        <AdminKpiCard
          label="待处理事项"
          value={formatNumber(totalActionItems)}
          icon={BellRing}
          tone={totalActionItems > 0 ? 'warning' : 'success'}
          badge={totalActionItems > 0 ? '需关注' : '已清零'}
          hint={`留言 ${formatNumber(pendingFeedback)} · 24h 异常 ${formatNumber(recentErrors24h)} · 排队 ${formatNumber(pendingJobs)}`}
          to={pendingFeedback > 0 ? '/admin/community?tab=feedback&status=pending' : '/admin/submissions'}
        />
      </section>
    )}

    <div className="admin-overview-split">
      <section className="admin-card">
        <div className="admin-section-heading">
          <h2>学习活动趋势</h2>
          <label>
            时间范围{' '}
            <select
              className="csx-select csx-select-sm"
              value={hours}
              onChange={event => setHours(Number(event.target.value))}
            >
              <option value={24}>近 24 小时</option>
              <option value={168}>近 7 天</option>
              <option value={720}>近 30 天</option>
            </select>
          </label>
        </div>
        <ul className="admin-chart-legend">
          {series.map(([key, name]) => <li key={key}><i data-series={key} aria-hidden="true"/>{name}</li>)}
        </ul>
        <DataState loading={!timeline.data} error={timeline.error} retry={timeline.refresh} variant="inline"/>
        {timeline.data && <SubmissionChart key={hours} points={timeline.data}/>}
      </section>

      <section className="admin-card">
        <div className="admin-section-heading">
          <h2>待我处理</h2>
          <Link className="admin-section-link" to="/admin/community?tab=feedback">
            全部留言<ArrowRight size={14} aria-hidden="true"/>
          </Link>
        </div>
        {data && (
          <>
            <div className="admin-action-list">
              <Link className="admin-action-item" data-alert={pendingFeedback > 0 || undefined} to="/admin/community?tab=feedback&status=pending">
                <span className="admin-action-item-copy"><i className="admin-action-dot" aria-hidden="true"/>待回复用户留言</span>
                <span className="admin-action-item-meta">{formatNumber(pendingFeedback)} 条<ArrowRight size={13} aria-hidden="true"/></span>
              </Link>
              <Link className="admin-action-item" data-alert={recentErrors24h > 0 || undefined} to="/admin/submissions">
                <span className="admin-action-item-copy"><i className="admin-action-dot" aria-hidden="true"/>近 24 小时异常作业</span>
                <span className="admin-action-item-meta">{formatNumber(recentErrors24h)} 份<ArrowRight size={13} aria-hidden="true"/></span>
              </Link>
              <Link className="admin-action-item" data-alert={pendingJobs > 0 || undefined} to="/admin/submissions?status=pending">
                <span className="admin-action-item-copy"><i className="admin-action-dot" aria-hidden="true"/>排队或运行中作业</span>
                <span className="admin-action-item-meta">{formatNumber(pendingJobs)} 份<ArrowRight size={13} aria-hidden="true"/></span>
              </Link>
              <Link className="admin-action-item" data-alert={unverifiedUsers > 0 || undefined} to="/admin/users?emailVerified=false">
                <span className="admin-action-item-copy"><i className="admin-action-dot" aria-hidden="true"/>未验证邮箱学员</span>
                <span className="admin-action-item-meta">{formatNumber(unverifiedUsers)} 人<ArrowRight size={13} aria-hidden="true"/></span>
              </Link>
            </div>

            <div className="admin-divider"/>
            <div className="admin-section-heading">
              <h3>最新待处理留言</h3>
              <span className="admin-snapshot-retention">在线公告 {formatNumber(data.publishedAnnouncements ?? 0)} 条</span>
            </div>
            {recentPendingFeedback.length > 0 ? (
              <ul className="admin-pending-feedback">
                {recentPendingFeedback.slice(0, 4).map(item => (
                  <li key={item.id}>
                    <Link to="/admin/community?tab=feedback&status=pending">
                      <strong>{item.title}</strong>
                      <small>{item.username} · {feedbackCategories[item.category as keyof typeof feedbackCategories] || item.category} · {formatTime(item.created_at)}</small>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : <p className="admin-empty">当前没有待处理的用户留言。</p>}
          </>
        )}
      </section>
    </div>

    {data && (
      <div className="admin-overview-bottom">
        <section className="admin-card">
          <div className="admin-section-heading">
            <h2>高频卡点关卡（近 30 天）</h2>
            <Link className="admin-section-link" to="/admin/submissions">
              排查作业<ArrowRight size={14} aria-hidden="true"/>
            </Link>
          </div>
          {topFailedStages.length > 0 ? (
            <ul className="admin-stage-list">
              {topFailedStages.map(stage => {
                const failPct = stage.totalCount > 0 ? Math.round((stage.failedCount / stage.totalCount) * 100) : 0;
                const stageName = chapterTitles[stage.stageId] || stage.stageId;
                const courseName = courseLabels[stage.courseId] || stage.courseId;
                return (
                  <li className="admin-stage-item" key={stage.courseId + '/' + stage.stageId}>
                    <div className="admin-stage-row">
                      <Link to={'/admin/submissions' + query({courseId: stage.courseId})}>
                        <AlertTriangle size={13} aria-hidden="true" style={{verticalAlign: '-2px', marginRight: 5}}/>
                        {stageName}（{courseName}）
                      </Link>
                      <span>失败 {formatNumber(stage.failedCount)} / {formatNumber(stage.totalCount)}（{failPct}%）</span>
                    </div>
                    <div className="admin-bar-track is-error" aria-hidden="true">
                      <span style={{width: `${Math.min(100, failPct)}%`}}/>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <>
              <p className="admin-empty">近 30 天暂无集中失败关卡。</p>
              <div className="admin-divider"/>
              <div className="admin-section-heading">
                <h3>课内实验推进</h3>
                <Link className="admin-section-link" to="/admin/school">详情<ArrowRight size={14} aria-hidden="true"/></Link>
              </div>
              {data.labFunnel?.length ? (
                <ul className="admin-funnel-list">
                  {data.labFunnel.slice(0, 5).map(lab => {
                    const ratio = lab.started > 0 ? Math.round((lab.completed / lab.started) * 100) : 0;
                    return (
                      <li key={lab.courseId + '/' + lab.labId}>
                        <div className="admin-funnel-head">
                          <strong>{lab.title}</strong>
                          <span>通关 {lab.completed} / {lab.started}（{ratio}%）</span>
                        </div>
                        <div className="admin-bar-track" aria-hidden="true"><span style={{width: `${ratio}%`}}/></div>
                      </li>
                    );
                  })}
                </ul>
              ) : <p className="admin-empty">暂无实验记录。</p>}
            </>
          )}
        </section>

        <section className="admin-card">
          <div className="admin-section-heading">
            <h2>系统健康与课内推进</h2>
            <Link className="admin-section-link" to="/admin/runners">
              运行环境<ArrowRight size={14} aria-hidden="true"/>
            </Link>
          </div>
          <DataState loading={!health.data} error={health.error} retry={health.refresh} variant="inline"/>
          {health.data && (
            <dl className="admin-facts">
              <div><dt>Docker 引擎</dt><dd><Status value={health.data.docker.status}/></dd></div>
              <div><dt>MySQL 练习池</dt><dd>{pool?.peak === 0 ? '未启用' : !pool || pool.active < 0 ? '待检测' : `${pool.active} / ${pool.peak}`}</dd></div>
              <div><dt>AI 辅导</dt><dd><Status value={health.data.tutor.status}/></dd></div>
              <div><dt>邮件发信</dt><dd>{health.data.mail?.configured ? `已配置（24h 失败 ${health.data.mail.recentFailures24h}）` : '未启用'}</dd></div>
              <div><dt>SQLite / 可用磁盘</dt><dd>{size(health.data.database.bytes)} · {size(health.data.diskFreeBytes)}</dd></div>
            </dl>
          )}
          {topFailedStages.length > 0 && data.labFunnel?.length > 0 && (
            <>
              <div className="admin-divider"/>
              <div className="admin-section-heading">
                <h3>课内实验通关</h3>
                <Link className="admin-section-link" to="/admin/school">查看全部<ArrowRight size={14} aria-hidden="true"/></Link>
              </div>
              <ul className="admin-funnel-list">
                {data.labFunnel.slice(0, 4).map(lab => {
                  const ratio = lab.started > 0 ? Math.round((lab.completed / lab.started) * 100) : 0;
                  return (
                    <li key={lab.courseId + '/' + lab.labId}>
                      <div className="admin-funnel-head">
                        <strong>{lab.title}</strong>
                        <span>通关 {lab.completed} / {lab.started}（{ratio}%）</span>
                      </div>
                      <div className="admin-bar-track" aria-hidden="true"><span style={{width: `${ratio}%`}}/></div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>
    )}
  </>;
}

function SubmissionChart({points}: {points: Point[]}) {
  const bars = useRef<Array<HTMLButtonElement | null>>([]);
  const [hover, setHover] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const max = Math.max(0, ...points.flatMap(point => series.map(([key]) => point[key] ?? 0)));
  const ceiling = Math.max(2, Math.ceil(max / 2) * 2);
  const active = hover ?? focused ?? selected;
  const point = active == null ? undefined : points[active];
  const visible = points.slice((page - 1) * pageSize, page * pageSize);

  return <>
    <div className="admin-chart">
      <div className="admin-chart-readout">
        {point ? <div className="admin-chart-tooltip" role="tooltip" id="submission-tooltip">
          <strong>{formatTime(point.time)}</strong><span>{series.map(([key, name]) => name + ' ' + formatNumber(point[key] ?? 0)).join(' · ')}</span>
        </div> : <span>{max === 0 ? '此时段暂无活动' : '悬停或点击柱组查看明细'}</span>}
      </div>
      <div className="admin-chart-ticks" aria-hidden="true"><span>{formatNumber(ceiling)}</span><span>{formatNumber(ceiling / 2)}</span><span>0</span></div>
      <div className="admin-chart-grid" aria-hidden="true"><i/><i/><i/></div>
      <div className="admin-chart-scroller" role="group" aria-label="活动趋势，使用左右方向键查看">
        <div className="admin-chart-bars" style={{gridTemplateColumns: `repeat(${points.length},minmax(22px,1fr))`}}>
          {points.map((item, index) => <button key={item.time} type="button" className="admin-chart-bar"
            aria-label={`${formatTime(item.time)}，${series.map(([key, name]) => name + ' ' + (item[key] ?? 0)).join('，')}`}
            aria-pressed={selected === index} data-active={active === index}
            tabIndex={index === (focused ?? selected ?? 0) ? 0 : -1}
            ref={element => {bars.current[index] = element;}}
            onPointerEnter={event => {if (event.pointerType !== 'touch') setHover(index);}}
            onPointerLeave={() => setHover(null)}
            onFocus={() => setFocused(index)}
            onBlur={() => setFocused(null)}
            onClick={() => setSelected(current => current === index ? null : index)}
            onKeyDown={event => {
              if (event.key === 'Escape') {setSelected(null); setHover(null); setFocused(null); return;}
              const delta = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
              if (delta) {event.preventDefault(); bars.current[index + delta]?.focus();}
            }}>
            {series.map(([key]) => <span key={key} data-series={key} style={{height: `${(item[key] ?? 0) * 100 / ceiling}%`}}/>)}
          </button>)}
        </div>
      </div>
    </div>
    <div className="admin-axis"><span>{formatTime(points[0]?.time)}</span><span>{formatTime(points.at(-1)?.time)}</span></div>
    <details className="admin-chart-data"><summary>查看趋势明细表</summary>
      <div className="admin-timeline-table">
        <table className="csx-table"><thead><tr><th scope="col">时间</th>{series.map(([key, name]) => <th scope="col" key={key}>{name}</th>)}</tr></thead><tbody>
          {visible.map(item => <tr key={item.time}><td>{formatTime(item.time)}</td>{series.map(([key]) => <td key={key}>{item[key] ?? 0}</td>)}</tr>)}
        </tbody></table>
      </div>
      <Pager
        data={{items: visible, page, size: pageSize, total: points.length}}
        setPage={setPage}
        pageSize={pageSize}
        setPageSize={next => { setPageSize(next); setPage(1); }}
      />
    </details>
  </>;
}
