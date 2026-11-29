import { useState } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleAlert } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { academyPath, lessonPath, modeLabel, placement, skillLabels } from './catalog';
import { emptyAnswer, checkAnswer, ready, type Answer } from './answers';
import { StepExercise } from './StepExercise';
import { savePlacement } from './interactive-api';
import { placementRecommendation } from './placement-recommendation';
import { useAcademy, type Academy } from './useAcademy';
import { Status } from './AcademyOverview';
import type { Familiarity, Goal, Mode, Skill } from './types';

const skills = Object.keys(skillLabels) as Skill[];
const modes = ['guided', 'open'] as const;
const familiarity = [
  ['new', '刚接触'],
  ['seen', '见过'],
  ['used', '用过'],
] as const;
const goals = { endpoint: '做出第一个接口', crud: '完成数据库 CRUD 项目' };

export default function PlacementWizard() {
  const api = useAcademy();
  return (
    <div className="page ia ia-reader">
      <Link to={academyPath}>← 基础闯关学院</Link>
      <Status api={api} />
      {api.data && <Wizard api={api} />}
    </div>
  );
}

function Wizard({ api }: { api: Academy }) {
  const state = api.data!;
  const profile = state.profile;
  const navigate = useNavigate();
  const [stage, setStage] = useState(0);
  const [index, setIndex] = useState(0);
  const [round, setRound] = useState(0);
  const [answer, setAnswer] = useState(emptyAnswer);
  const [background, setBackground] = useState<Partial<Record<Skill, Familiarity>>>(profile.background);
  const [goal, setGoal] = useState<Goal | ''>(profile.goal || '');
  const [results, setResults] = useState<boolean[]>([]);
  const [missedLine, setMissedLine] = useState(false);
  const [result, setResult] = useState<boolean | null>(null);
  const [mode, setMode] = useState<Mode>(profile.mode);
  const step = placement[index];
  const recommendation = placementRecommendation({ background, goal, results, mode }, state);

  function openQuestion(next: number) {
    setIndex(next);
    setAnswer(emptyAnswer());
    setMissedLine(false);
    setResult(null);
    setRound((value) => value + 1);
    setStage(1);
  }

  function back() {
    if (stage === 2) openQuestion(placement.length - 1);
    else if (index > 0) openQuestion(index - 1);
    else setStage(0);
  }

  function update(patch: Partial<Answer>) {
    if (result !== null) return;
    setAnswer((previous) => ({ ...previous, ...patch }));
    if (step.kind === 'bug' && patch.line !== undefined && patch.line !== step.line) setMissedLine(true);
  }

  function submitQuestion() {
    const correct = checkAnswer(step, answer) && !missedLine;
    setResults((previous) => [...previous.slice(0, index), correct]);
    setResult(correct);
  }

  async function finish() {
    if (!goal) return;
    const saved = await api.submit(() =>
      savePlacement({
        background: background as Record<Skill, Familiarity>,
        goal,
        results,
        mode,
      }),
    );
    if (saved) navigate(lessonPath(saved.profile.recommendedLessonId));
  }

  return (
    <section className="ia-card ia-placement">
      <small>起点定位 · {stage + 1} / 3</small>
      {stage === 0 && (
        <>
          <h1>从你熟悉的地方开始</h1>
          <p>选出四项熟悉度和这次想做成的事，再试三道微测。</p>
          <div className="ia-columns">
            {skills.map((skill) => (
              <fieldset key={skill}>
                <legend>{skillLabels[skill]}</legend>
                <div className="ia-modes">
                  {familiarity.map(([value, label]) => (
                    <button
                      key={value}
                      data-skill={skill + '-' + value}
                      aria-pressed={background[skill] === value}
                      onClick={() => setBackground((previous) => ({ ...previous, [skill]: value }))}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
            ))}
          </div>
          <fieldset>
            <legend>我的目标</legend>
            <div className="ia-choices">
              {(Object.keys(goals) as Goal[]).map((value) => (
                <button key={value} aria-pressed={goal === value} onClick={() => setGoal(value)}>
                  {goals[value]}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="ia-actions">
            <button
              className="button primary"
              disabled={!goal || !skills.every((skill) => background[skill])}
              onClick={() => {
                setResults([]);
                openQuestion(0);
              }}
            >
              开始微测
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
        </>
      )}
      {stage === 1 && (
        <>
          <small>
            微测 {index + 1} / {placement.length}
          </small>
          <h1>{step.title}</h1>
          <p>{step.prompt}</p>
          <div className="ia-step">
            <StepExercise key={round} step={step} answer={answer} update={update} checked={result !== null} />
          </div>
          {result !== null && (
            <div className={result ? 'ia-good ia-inline' : 'ia-warning ia-inline'} role="status">
              {result ? <Check size={18} aria-hidden="true" /> : <CircleAlert size={18} aria-hidden="true" />}
              {result ? '答对了' : '本题存在定位或选择偏差，已记入起点画像。'}
            </div>
          )}
          <div className="ia-actions">
            <button className="button secondary" onClick={back}>
              <ArrowLeft size={16} aria-hidden="true" />
              上一步
            </button>
            {result === null ? (
              <button className="button primary" disabled={!ready(step, answer)} onClick={submitQuestion}>
                提交本题
              </button>
            ) : (
              <button
                className="button primary"
                onClick={() => {
                  if (index === placement.length - 1) setStage(2);
                  else openQuestion(index + 1);
                }}
              >
                {index === placement.length - 1 ? '查看起点画像' : '继续下一题'}
              </button>
            )}
          </div>
        </>
      )}
      {stage === 2 && (
        <>
          <h1>选择你的闯关方式</h1>
          <p>
            {goal && goals[goal]} · 微测首次答对 {results.filter(Boolean).length} / {placement.length} 题
          </p>
          <p>
            已有练习经验 ·{' '}
            {skills
              .filter((skill) => background[skill] === 'used')
              .map((skill) => skillLabels[skill])
              .join('、') || '从基础开始'}
          </p>
          <p>
            建议先练 ·{' '}
            {placement
              .filter((_, position) => !results[position])
              .map((question) => question.tag)
              .join('、') || '将基础知识串成完整工程'}
          </p>
          <div className="ia-columns" role="group" aria-label="闯关方式">
            {modes.map((value) => (
              <button
                className="ia-mode-card"
                key={value}
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
              >
                <strong>{modeLabel[value]}</strong>
                <small>
                  {value === 'guided'
                    ? '按关卡前进，熟悉的模块可参加三题跳级。'
                    : '所有关卡开放，按推荐前置或个人兴趣选学。'}
                </small>
              </button>
            ))}
          </div>
          <aside className="ia-note ia-recommendation" aria-live="polite">
            <small>
              推荐第一课 · {recommendation.module.title} · {recommendation.lesson.minutes} 分钟
            </small>
            <h2>{recommendation.lesson.title}</h2>
            <p>{recommendation.reason}</p>
          </aside>
          <div className="ia-actions">
            <button className="button secondary" disabled={api.busy} onClick={back}>
              <ArrowLeft size={16} aria-hidden="true" />
              上一步
            </button>
            <button className="button primary" disabled={api.busy} onClick={() => void finish()}>
              保存并进入推荐课
            </button>
          </div>
        </>
      )}
    </section>
  );
}
