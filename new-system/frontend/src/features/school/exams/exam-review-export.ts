import {markdownCode, markdownText} from '../../../components/shared/markdown-export.ts';
import type {Attempt, Item, Mistake} from './exam-api';
import {isDuplicateSqlErrorCheck, sqlItemDiagnostic} from './exam-state.mjs';

export type ReviewEntry = {paperId: string; paperTitle: string; item: Item; mastered: boolean};
export type ReviewScope = 'pending' | 'all';
export const reviewTitle = '考前错题复习单';
export const reviewScopes = {pending: '仅未掌握错题', all: '全部错题'};

export function reportReviewEntries(report: Attempt, mistakes: Mistake[]): ReviewEntry[] {
  const mastery = new Map(mistakes.map(mistake => [mistake.item.question.id, mistake.mastered]));
  return report.items.filter(item => item.score < item.question.points && item.status !== 'unavailable' && item.status !== 'pending_review').map(item => ({
    paperId: report.summary.paperId,
    paperTitle: report.summary.title,
    item,
    mastered: mastery.get(item.question.id) ?? false,
  }));
}

export function buildReview(entries: ReviewEntry[], scope: ReviewScope, labTitles: Record<string, string>, byChapter = false) {
  const groups = new Map<string, {title: string; questions: ReturnType<typeof reviewQuestion>[]}>();
  for (const entry of entries) {
    if (scope === 'pending' && entry.mastered) continue;
    const {paperId, paperTitle, item} = entry;
    const key = byChapter ? item.question.labId : JSON.stringify([paperId, item.question.labId]);
    const topic = labTitles[item.question.labId] ?? item.question.tags.join('、');
    const group = groups.get(key) ?? {title: byChapter ? topic : [paperTitle, topic].filter(Boolean).join(' · '), questions: []};
    group.questions.push(reviewQuestion(entry));
    groups.set(key, group);
  }
  const sections = [...groups].map(([key, group]) => ({key, ...group}));
  return byChapter ? sections.sort((left,right)=>left.key.localeCompare(right.key)) : sections;
}

function reviewQuestion({item, mastered}: ReviewEntry) {
  const {question} = item;
  const sql = question.kind === 'sql' || question.kind === 'blank';
  const display = (value: string) => question.kind === 'boolean' ? value === 'true' ? '对' : '错'
    : question.options.find(option => option.id === value)?.text ?? value;
  const diagnostic = sqlItemDiagnostic(item);
  const checks = item.checks.filter(check => check.status !== 'passed' && !isDuplicateSqlErrorCheck(check, diagnostic)).map(check => {
    const diff = check.diff;
    const differences = diff ? [
      diff.missing.length ? '缺失 ' + diff.missing.length + ' 行' : '',
      diff.extra.length ? '多余 ' + diff.extra.length + ' 行' : '',
      diff.columnsDiffer ? '列名或列数不同' : '',
      diff.orderDiffers ? '行顺序不同' : '',
    ].filter(Boolean) : [];
    return [check.label + ' ' + check.score + '/' + check.points + ' 分', check.advice || check.message, ...differences].filter(Boolean).join(' · ');
  });
  if (diagnostic) checks.unshift([diagnostic.line > 0 ? '第 ' + diagnostic.line + ' 行' : '执行错误',
    diagnostic.raw, diagnostic.advice].filter(Boolean).join(' · '));
  if (!checks.length) checks.push(item.status === 'unanswered' ? '未作答' : '对照参考答案与解析核对考点。');
  const numberedBlanks = (blanks: string[][]) => blanks.map((values, index) =>
    '第 ' + (index + 1) + ' 空：' + (values.filter(Boolean).join(' / ') || '未填写')).join('\n');
  return {
    id: question.id,
    summary: question.prompt.split('\n\n### 涉及数据表', 1)[0].trim(),
    status: (mastered ? '已掌握' : '待攻克') + ' · ' + item.score + '/' + question.points + ' 分',
    answer: question.kind === 'blank' && item.answer.some(value => value.trim()) ? numberedBlanks(item.answer.map(value => [value]))
      : item.answer.map(display).join('\n').trim() || '未作答',
    rubric: item.rubric ?? [],
    reference: item.referenceAnswer || item.referenceSql || (item.acceptedBlanks.length ? numberedBlanks(item.acceptedBlanks) : item.correct.map(display).join('、')) || '暂无参考答案',
    answerLabel: question.kind === 'blank' ? '我的 SQL 填空' : sql ? '我的错误 SQL' : '我的作答',
    referenceLabel: question.kind === 'blank' ? '参考 SQL 填空' : sql ? '参考 SQL' : '参考答案',
    explanation: item.explanation || '暂无解析。',
    checks,
    language: question.kind === 'sql' ? 'sql' : '',
  };
}

export function reviewMarkdown(groups: ReturnType<typeof buildReview>, scope: ReviewScope) {
  return ['# ' + reviewTitle, reviewScopes[scope], ...(!groups.length ? ['当前范围没有错题。'] : []),
    ...groups.flatMap(group => ['## ' + markdownText(group.title),
      ...group.questions.flatMap((question, index) => [
        '### 第 ' + (index + 1) + ' 题 · ' + question.status,
        '**题干摘要**\n\n' + markdownText(question.summary),
        '**' + question.answerLabel + '**\n\n' + markdownCode(question.answer, question.language),
        '**核心错因与检查点**\n\n' + question.checks.map(check => '- ' + markdownText(check.replace(/\s+/g, ' '))).join('\n'),
        '**' + question.referenceLabel + '**\n\n' + markdownCode(question.reference, question.language),
        ...(question.rubric.length ? ['**采分点**\n\n'+question.rubric.map(point=>'- '+markdownText(point.label)+'（'+point.points+' 分）').join('\n')] : []),
        '**解析**\n\n' + markdownText(question.explanation),
      ]),
    ]),
  ].join('\n\n') + '\n';
}
