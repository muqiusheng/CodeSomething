import {TaskLink} from '../../../components/layout/NewTabLink';
import { Link } from 'react-router-dom';
import { ArrowRight, Braces, Check, Clock3, Database, Flame, LockKeyhole } from 'lucide-react';
import { LearningBookmark } from '../../bookmarks/BookmarkButton';
import { academyPath, lessonPath, lessons, modeLabel, modules, skipPath } from './catalog';
import { lessonAvailable } from './engine';
import { switchMode } from './interactive-api';
import { useAcademy, type Academy } from './useAcademy';
import type { LearningState, ModuleId } from './types';
import '../../../styles/interactive-learning.css';

export const placementPath = academyPath + '/placement';

export function nextLesson(state: LearningState, module?: ModuleId) {
  const available = lessons.filter(
    (lesson) => (!module || lesson.module === module) && lessonAvailable(lesson, state),
  );
  const unfinished = available.filter((lesson) => !state.progress[lesson.id]?.completed);
  return (
    available.find((lesson) => {
      const progress = state.progress[lesson.id];
      return progress && progress.currentStep < lesson.steps.length;
    }) ??
    unfinished.find((lesson) => lesson.id === state.profile.recommendedLessonId) ??
    unfinished[0]
  );
}

function completedCount(state: LearningState) {
  return lessons.filter((lesson) => state.progress[lesson.id]?.completed).length;
}

export function Status({ api }: { api: Academy }) {
  const message = api.notice || api.error;
  if (message) {
    return (
      <div className="ia-warning ia-status-message" role="status">
        {message} <button onClick={() => void api.reload()}>重新读取</button>
      </div>
    );
  }
  return api.data ? null : <p role="status">正在读取闯关记录…</p>;
}

export function Totals({ state }: { state: LearningState }) {
  const { xp, streakDays, bestCombo } = state.profile;
  const stats = [
    ['互动 XP', xp],
    ['连续天数', streakDays],
    ['最高连击', bestCombo],
    ['互动课通关', completedCount(state) + ' / ' + lessons.length],
  ];
  return (
    <dl className="ia-stats">
      {stats.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ModeControls({ api }: { api: Academy }) {
  return (
    <div className="ia-modes" role="group" aria-label="解锁模式">
      {(['guided', 'open'] as const).map((mode) => (
        <button
          key={mode}
          disabled={api.busy}
          aria-pressed={api.data?.profile.mode === mode}
          onClick={() => void api.submit(() => switchMode(mode))}
        >
          {modeLabel[mode]}
        </button>
      ))}
    </div>
  );
}

export function FocusCard({ api }: { api: Academy }) {
  const state = api.data;
  if (!state) return <Status api={api} />;
  const next = nextLesson(state);
  const positioned = Boolean(state.profile.completedAt || Object.keys(state.progress).length);
  const start = lessons.find((lesson) => lesson.id === state.profile.recommendedLessonId);
  return (
    <section className="ia-card ia-focus">
      <div className="ia-focus-main">
        <small>
          {positioned
            ? '下一步 · ' + (state.profile.completedAt ? '已完成起点定位' : '互动热身')
            : '下一步 · 起点定位'}
        </small>
        <h2>{positioned ? (next?.title ?? '基础互动课已全部通关') : '找到适合你的第一课'}</h2>
        {positioned && next ? (
          <p className="ia-inline">
            <Clock3 size={16} aria-hidden="true" />
            {next.minutes} 分钟 · {modules.find((module) => module.id === next.module)?.title}
          </p>
        ) : (
          <p>
            {positioned
              ? '从下方模块回练，或进入对应的专业实战。'
              : '用四项自评和三道微测，找到一起步就能做起来的课程。'}
          </p>
        )}
        {(!positioned || next) && (
          <TaskLink className="button primary" to={positioned && next ? lessonPath(next.id) : placementPath}>
            {positioned ? '继续闯关' : '开始起点定位'}
            <ArrowRight size={16} aria-hidden="true" />
          </TaskLink>
        )}
      </div>
      <div className="ia-focus-status">
        <Totals state={state} />
        <div className="ia-actions">
          <ModeControls api={api} />
          {positioned && <Link to={placementPath}>重新定位</Link>}
        </div>
        {state.profile.completedAt && (
          <small>
            定位起点 · {start?.title} · 微测 {state.profile.results.filter(Boolean).length}/3
          </small>
        )}
      </div>
      <Status api={api} />
    </section>
  );
}

export function UnlockActions({
  module,
  api,
  prerequisite,
  opened,
}: {
  module: ModuleId;
  api: Academy;
  prerequisite?: string;
  opened?: () => void;
}) {
  const first = nextLesson(api.data!, module) ?? nextLesson(api.data!);
  return (
    <div className="ia-actions ia-unlock-actions">
      <TaskLink className="button primary" to={lessonPath(prerequisite ?? first?.id ?? lessons[0].id)}>
        去前置互动关
      </TaskLink>
      <TaskLink className="button secondary" to={skipPath(module)}>
        3 题跳级解锁
      </TaskLink>
      <button
        className="button secondary"
        disabled={api.busy}
        onClick={async () => {
          if (await api.submit(() => switchMode('open'))) opened?.();
        }}
      >
        切换自由探索模式
      </button>
    </div>
  );
}

export function ModuleMap({ api }: { api: Academy }) {
  const state = api.data;
  if (!state) return null;
  const recommended = nextLesson(state);
  return (
    <div className="ia-map">
      {modules.map((module) => {
        const group = lessons.filter((lesson) => lesson.module === module.id);
        const count = group.filter((lesson) => state.progress[lesson.id]?.completed).length;
        const Icon = module.id === 'http' ? Braces : Database;
        return (
          <article key={module.id} className="ia-card ia-module">
            <header>
              <span className="ia-symbol">
                <Icon size={22} aria-hidden="true" />
              </span>
              <div>
                <small>{group.length} 节互动课</small>
                <h2>{module.title}</h2>
              </div>
            </header>
            <p>{module.description}</p>
            <div className="ia-module-progress">
              <progress value={count} max={group.length} aria-label={module.title + '通关进度'} />
              <small>
                {count}/{group.length} 已通关
              </small>
            </div>
            <ol className="ia-nodes">
              {group.map((lesson, index) => {
                const progress = state.progress[lesson.id];
                const available = lessonAvailable(lesson, state);
                const href = lessonPath(lesson.id);
                let label = available ? '可开始' : '未解锁';
                if (progress?.completed) label = '已通关 · 最佳正确率 ' + progress.bestAccuracy + '%';
                else if (lesson === recommended) label = '当前推荐';
                return (
                  <li
                    key={lesson.id}
                    data-recommended={lesson === recommended}
                    data-completed={Boolean(progress?.completed)}
                  >
                    <span className="ia-node" aria-hidden="true">
                      {progress?.completed ? <Check /> : available ? index + 1 : <LockKeyhole />}
                    </span>
                    <div>
                      <TaskLink to={href}>{lesson.title}</TaskLink>
                      <small>
                        {label} · {lesson.minutes} 分钟
                      </small>
                      {!available && (
                        <TaskLink className="ia-node-unlock" to={skipPath(module.id)}>
                          跳级解锁
                        </TaskLink>
                      )}
                    </div>
                    <LearningBookmark title={lesson.title} source={module.title} href={href} compact />
                  </li>
                );
              })}
            </ol>
            <TaskLink className="ia-bridge" to={module.bridge}>
              <span>
                <strong>{module.bridgeTitle}</strong>
                <small>打开实战项目目录</small>
              </span>
              <ArrowRight size={16} aria-hidden="true" />
            </TaskLink>
          </article>
        );
      })}
    </div>
  );
}

export function AcademyProfileCard() {
  const api = useAcademy();
  return (
    <section className="ia-card ia-profile">
      <h2>
        <Flame size={20} aria-hidden="true" />
        基础闯关记录
      </h2>
      {api.data && (
        <>
          <Totals state={api.data} />
          <p>{modeLabel[api.data.profile.mode]} · 与正式代码检查通关独立统计</p>
        </>
      )}
      <Status api={api} />
      <Link to={academyPath}>查看闯关地图 →</Link>
    </section>
  );
}
