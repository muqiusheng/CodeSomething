import { useEffect } from 'react';
import { ArrowRight, RotateCcw, Terminal, Trophy } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLabCelebration } from '../../school/useLabCelebration';
import { academyPath, lessonPath, lessons, modules } from './catalog';
import { metrics } from './engine';
import type { Lesson, Progress } from './types';

export function LessonSummaryCard({
  lesson,
  progress,
  earned,
  restart,
  busy,
}: {
  lesson: Lesson;
  progress: Progress;
  earned?: number;
  restart: () => void;
  busy: boolean;
}) {
  const celebration = useLabCelebration();
  const result = metrics(progress.steps);
  const next = lessons[lessons.indexOf(lesson) + 1];
  const module = modules.find((item) => item.id === lesson.module)!;
  const stats = [
    ['本次 XP', earned ?? progress.xp],
    ['首次正确率', result.accuracy + '%'],
    ['最高连击', result.bestCombo],
  ];

  useEffect(() => {
    if (!earned) return;
    const frame = requestAnimationFrame(() => celebration.play());
    return () => cancelAnimationFrame(frame);
  }, [earned]);

  return (
    <section className="ia-card ia-summary">
      <span className="ia-trophy">
        <Trophy size={32} aria-hidden="true" />
      </span>
      <h1>{lesson.title} · 已通关</h1>
      <strong className="ia-badge ia-good">
        {earned === undefined
          ? '本节已获 ' + progress.xp + ' XP'
          : earned > 0
            ? '首次通关 +' + earned + ' XP'
            : '重练完成 · +0 XP'}
      </strong>
      <dl className="ia-stats">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="ia-summary-notes">
        <h2>本节掌握</h2>
        <div className="ia-chips">
          {Array.from(new Set(lesson.steps.map((step) => step.tag))).map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
        <p>
          <strong>易错回顾</strong> · {progress.mistakes.join('、') || '本次全部一次答对'}
        </p>
      </div>
      <div className="ia-actions">
        {next && (
          <Link className="button primary" to={lessonPath(next.id)}>
            继续下一节互动课
            <ArrowRight size={16} aria-hidden="true" />
          </Link>
        )}
        <button className="button secondary" disabled={busy} onClick={restart}>
          <RotateCcw size={15} aria-hidden="true" />
          重练刷新正确率
        </button>
        <Link className={next ? 'button secondary' : 'button primary'} to={academyPath}>
          返回学院
        </Link>
      </div>
      <Link className="ia-bridge" to={module.bridge}>
        <Terminal size={20} aria-hidden="true" />
        <span>
          <strong>{module.bridgeTitle}</strong>
          <small>去专业实战区真实运行代码</small>
        </span>
        <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </section>
  );
}
