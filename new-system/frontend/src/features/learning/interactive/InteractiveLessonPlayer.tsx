import { useRef, useState } from 'react';
import { ArrowLeft, Check, CircleAlert, Flame, Lightbulb, LoaderCircle, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import { academyPath } from './catalog';
import type { Lesson, Progress, Step } from './types';
import { metrics } from './engine';
import { checkAnswer, emptyAnswer, type Answer } from './answers';
import { progressCommand } from './progress-sync';
import { saveProgress } from './interactive-api';
import { StepExercise } from './StepExercise';
import { LessonSummaryCard } from './LessonSummaryCard';
import type { Academy } from './useAcademy';

type Review = { index: number; revision: number; answer: Answer };
type Pass = (progress: Progress, answer: Answer, immediate: boolean) => void;

function completionLabel(step: Step) {
  if (step.kind === 'anatomy') return '已读懂全部要点 · 继续下一关';
  if (step.kind === 'flow' && step.template === 'http-pipeline') return '已观察全部请求往返 · 继续下一关';
  return undefined;
}

export function InteractiveLessonPlayer({ lesson, api }: { lesson: Lesson; api: Academy }) {
  const state = api.data!;
  const progress = state.progress[lesson.id];
  const current = progress?.currentStep ?? 0;
  const [review, setReview] = useState<Review | null>(null);
  const [earned, setEarned] = useState<number>();
  const activeReview = review?.revision === progress?.revision ? review : null;
  const index = activeReview?.index ?? current;
  const session = metrics(progress?.steps.slice(0, current) ?? []);

  async function restart() {
    const updated = await api.submit(() =>
      saveProgress(lesson.id, progressCommand(state, lesson.id, { action: 'restart' })),
    );
    if (updated) {
      setReview(null);
      setEarned(undefined);
    }
  }

  const pass: Pass = (saved, answer, immediate) => {
    setReview(immediate ? null : { index, revision: saved.revision, answer });
    if (index + 1 === lesson.steps.length) setEarned(saved.xp - (progress?.xp ?? 0));
  };

  if (index >= lesson.steps.length && progress) {
    return (
      <LessonSummaryCard
        lesson={lesson}
        progress={progress}
        earned={earned}
        busy={api.busy}
        restart={restart}
      />
    );
  }

  return (
    <div className="ia-player">
      <header className="ia-hud">
        <Link to={academyPath}>
          <ArrowLeft size={16} aria-hidden="true" />
          返回基础学院
        </Link>
        <div
          className="ia-segments"
          role="progressbar"
          aria-label="本节进度"
          aria-valuenow={current}
          aria-valuemax={lesson.steps.length}
        >
          {lesson.steps.map((step, position) => (
            <i key={step.id} data-done={position < current} data-current={position === index} />
          ))}
        </div>
        <b className="ia-combo" data-level={Math.min(2, session.combo)} key={session.combo}>
          <Flame size={16} aria-hidden="true" />
          {session.combo} 连击
        </b>
        <b>
          <Zap size={15} aria-hidden="true" />
          {session.xp} XP
        </b>
      </header>
      <Exercise
        key={index}
        api={api}
        lesson={lesson}
        index={index}
        review={activeReview}
        combo={session.combo}
        onPass={pass}
        next={() => setReview(null)}
      />
    </div>
  );
}

function Exercise({
  lesson,
  index,
  api,
  review,
  combo,
  onPass,
  next,
}: {
  lesson: Lesson;
  index: number;
  api: Academy;
  review: Review | null;
  combo: number;
  onPass: Pass;
  next: () => void;
}) {
  const [answer, setAnswer] = useState(emptyAnswer);
  const [attempt, setAttempt] = useState<Answer>();
  const [saving, setSaving] = useState<'check' | 'hint'>();
  const localMisses = useRef(0);
  const latestAnswer = useRef(answer);
  const state = api.data!;
  const record = state.progress[lesson.id]?.steps[index] ?? { misses: 0, hints: 0 };
  const step = lesson.steps[index];
  const exploreLabel = completionLabel(step);
  const canContinue = Boolean(exploreLabel && checkAnswer(step, answer));
  const incorrect = attempt === answer;
  const hintLimit = step.hints.length;
  let action = exploreLabel ? '完成探索后继续' : '检查答案';
  if (canContinue && exploreLabel) action = exploreLabel;
  if (incorrect) action = '再试一次';
  if (saving === 'check') action = '正在保存…';

  function update(patch: Partial<Answer>) {
    if (review) return;
    if (step.kind === 'bug' && patch.line !== undefined && patch.line !== step.line) localMisses.current++;
    latestAnswer.current = { ...latestAnswer.current, ...patch };
    setAnswer(latestAnswer.current);
    setAttempt(undefined);
  }

  async function save(action: 'check' | 'hint') {
    if (api.busy) return;
    const snapshot = latestAnswer.current;
    const passed = action === 'check' && checkAnswer(step, snapshot);
    const misses = localMisses.current;
    setSaving(action);
    try {
      const updated = await api.submit(() =>
        saveProgress(
          lesson.id,
          progressCommand(state, lesson.id, {
            action: 'record',
            step: index,
            passed,
            misses: record.misses + misses + Number(action === 'check' && !passed),
            hints: record.hints + Number(action === 'hint'),
          }),
        ),
      );
      if (!updated) return;
      localMisses.current -= misses;
      if (passed) onPass(updated.progress[lesson.id], snapshot, Boolean(exploreLabel));
      else if (action === 'check' && snapshot === latestAnswer.current) setAttempt(snapshot);
    } finally {
      setSaving(undefined);
    }
  }

  return (
    <article className="ia-card ia-exercise">
      <header className="ia-exercise-heading">
        <small>
          {lesson.title} · 第 {index + 1} / {lesson.steps.length} 关
        </small>
        <h1>{step.title}</h1>
        <p>{step.prompt}</p>
      </header>
      <div className="ia-step" data-step={step.id}>
        <StepExercise
          step={step}
          answer={review?.answer ?? answer}
          checked={incorrect || Boolean(review)}
          update={update}
        />
      </div>
      {record.hints > 0 && (
        <aside className="ia-hints" aria-label="已展开提示">
          {step.hints.slice(0, record.hints).map((hint, position) => (
            <p key={hint}>
              <b>提示 {position + 1}</b> {hint}
            </p>
          ))}
        </aside>
      )}
      <footer
        className="ia-dock"
        data-feedback={review || canContinue ? 'success' : incorrect ? 'warning' : undefined}
      >
        <div className="ia-dock-feedback" role="status">
          {review && (
            <>
              <strong>
                <Check size={18} aria-hidden="true" />
                答对了{combo > 1 ? ' · ' + combo + ' 连击' : ''}
              </strong>
              <p>{step.explanation}</p>
            </>
          )}
          {canContinue && !review && <p>{step.explanation}</p>}
          {incorrect && !review && (
            <>
              <strong>
                <CircleAlert size={18} aria-hidden="true" />
                再试一次
              </strong>
              <p>{step.kind === 'bug' ? step.guidance : step.hints[0]}</p>
            </>
          )}
        </div>
        {!review && (
          <button
            className="ia-hint-button"
            disabled={api.busy || record.hints >= hintLimit}
            onClick={() => void save('hint')}
            aria-label={'展开提示 ' + Math.min(record.hints + 1, hintLimit) + ' / ' + hintLimit}
          >
            {saving === 'hint' ? (
              <LoaderCircle size={16} aria-hidden="true" />
            ) : (
              <Lightbulb size={16} aria-hidden="true" />
            )}
            需要提示？（已看 {record.hints}/{hintLimit}）
          </button>
        )}
        {review ? (
          <button className="button primary" onClick={next}>
            {index + 1 === lesson.steps.length ? '查看通关结算' : '继续下一关'}
          </button>
        ) : (
          <button
            className="button primary"
            disabled={api.busy || Boolean(exploreLabel && !canContinue)}
            onClick={() => {
              if (incorrect) setAttempt(undefined);
              else void save('check');
            }}
          >
            {saving === 'check' && <LoaderCircle size={16} aria-hidden="true" />}
            {action}
          </button>
        )}
      </footer>
    </article>
  );
}
