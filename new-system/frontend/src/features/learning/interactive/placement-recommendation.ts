import { lessons, modules } from './catalog.ts';
import type { Familiarity, Goal, LearningState, Mode, Skill } from './types.ts';

type Placement = {
  goal: Goal | '';
  background: Partial<Record<Skill, Familiarity>>;
  results: readonly boolean[];
  mode: Mode;
};

export function placementRecommendation(
  input: Placement,
  state: Pick<LearningState, 'unlocks' | 'progress'>,
) {
  const sql = lessons.find((lesson) => lesson.module === 'sql')!;
  const firstHttp = lessons.find(
    (lesson) => lesson.module === 'http' && !state.progress[lesson.id]?.completed,
  );
  const sqlReady =
    input.goal === 'crud' &&
    input.results[0] &&
    input.results[1] &&
    input.background.http !== 'new' &&
    (input.mode === 'open' || 'http' in state.unlocks || 'sql' in state.unlocks);

  const lesson = sqlReady ? sql : (firstHttp ?? sql);
  let reason = '从尚未通关的第一节 HTTP 互动课开始，循着请求与响应补齐接口基础。';
  if (sqlReady) {
    reason = '你想完成数据库 CRUD，前两题答对，已接触 HTTP，所选模式与解锁进度允许从任务查询开始。';
  } else if (!firstHttp) {
    reason = 'HTTP 互动课均已通关，接下来练习任务表查询，为数据库实战做准备。';
  }
  return { lesson, module: modules.find((module) => module.id === lesson.module)!, reason };
}
