import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildReview, reportReviewEntries, reviewMarkdown} from '../../src/features/school/exams/exam-review-export.ts';
import {portfolioProjectCard, taskProjectCard} from '../../src/features/portfolio/project-card.ts';

const sqlEntry = {
  paperId:'paper-1', paperTitle:'模拟卷一', mastered:false,
  item:{
    question:{id:'q1', kind:'sql', labId:'joins', tags:['外连接'], prompt:'找出全部学生。\n\n### 涉及数据表：student\n表结构', points:10, options:[]},
    score:5, status:'partial', answer:['SELECT \x60\x60\x60 FROM student;'], referenceSql:'SELECT * FROM student;',
    correct:[], acceptedBlanks:[], explanation:'保留左侧记录。',
    checks:[{label:'结果比对', status:'failed', score:3, points:5, message:'核对连接类型',
      diff:{missing:[['1']], extra:[], columnsDiffer:false, orderDiffers:true}}],
  },
};
const blankItem = {
  ...sqlEntry.item,
  question:{...sqlEntry.item.question, id:'q2', kind:'blank', labId:'grouping', prompt:'补全查询。'},
  score:0, answer:['COUNT', ''], referenceSql:null, acceptedBlanks:[['SUM'], ['GROUP BY']], checks:[],
};

test('review notes group by paper and topic and exclude mastered items only in pending mode', () => {
  const entries = [sqlEntry, {...sqlEntry, paperId:'paper-2', paperTitle:'专项卷二', item:blankItem, mastered:true}];
  const titles = {joins:'连接查询', grouping:'分组汇总'};
  const pending = buildReview(entries,'pending',titles);
  assert.deepEqual(pending.map(group => group.title), ['模拟卷一 · 连接查询']);
  const markdown = reviewMarkdown(pending,'pending');
  for (const text of ['题干摘要','我的错误 SQL','核心错因与检查点','缺失 1 行','行顺序不同','参考 SQL','保留左侧记录。','\x60\x60\x60\x60sql']) {
    assert.ok(markdown.includes(text), text);
  }
  assert.doesNotMatch(markdown, /表结构|专项卷二/);
  const all = reviewMarkdown(buildReview(entries,'all',titles),'all');
  assert.match(all, /专项卷二 · 分组汇总/);
  assert.match(all, /已掌握/);
  assert.match(all, /第 2 空：未填写/);
  assert.match(all, /第 2 空：GROUP BY/);
});

test('report review keeps its own submitted answer and uses current mastery without exporting pending grades', () => {
  const report = {summary:{paperId:'historical',title:'历史卷'}, items:[
    sqlEntry.item, {...blankItem, status:'unavailable'}, {...blankItem, score:10},
  ]};
  const newerMistake = {...sqlEntry, mastered:true, item:{...sqlEntry.item, answer:['SELECT NEWER']}};
  const entries = reportReviewEntries(report,[newerMistake]);
  assert.equal(entries.length,1);
  assert.equal(entries[0].mastered,true);
  assert.equal(entries[0].item.answer[0],sqlEntry.item.answer[0]);
  assert.equal(entries[0].paperTitle,'历史卷');
});

const section = (text, heading) => text.split('## '+heading+'\n\n')[1].split('\n\n## ')[0];
test('project A only credits recorded passing snapshots and keeps personal claims in the recap', () => {
  const markdown = taskProjectCard({
    courseId:'task-manager', courseVersion:'1.0.0', completedCount:6,
    completions:[
      {courseId:'task-manager',courseVersion:'1.0.0',stageId:'a-read',jobId:'real-job',snapshotDigest:'read-digest'},
      {courseId:'other-course',courseVersion:'1.0.0',stageId:'a-pagination',jobId:'other-job',snapshotDigest:'other-digest'},
      {courseId:'task-manager',courseVersion:'1.0.0',stageId:'a-transfer',jobId:'',snapshotDigest:'no-job'},
    ],
    projectChecks:[{stageId:'a-create',snapshotDigest:'real-create'}],
  }, ['待办系统','我试了新增','<img src=x> 我也做了页码']);
  assert.match(section(markdown,'已验证接口与能力'), /read-digest[\s\S]*real-create/);
  assert.doesNotMatch(section(markdown,'已验证接口与能力'), /书签|分页|other-digest/);
  assert.match(section(markdown,'待完成'), /分页/);
  assert.match(markdown, /&lt;img src=x&gt; 我也做了页码/);
});

test('project C exports only passing capabilities from the latest current-revision snapshot', () => {
  const checks = [{id:'core', design_revision:2, status:'passed', digest:'current-snapshot', report:{
    functionalPassed:true, snapshotDigest:'current-snapshot',
    assertions:[{name:'应用可启动',passed:true},{name:'批量成功',passed:true},{name:'失败整批回滚',passed:false}],
  }}];
  const work = {theme:'预约站', revision:2, design:'第一版自己的笔记', checks, explanations:[
    {check_id:'core', digest:'current-snapshot', payload:{flow:'用表单发请求',tradeoff:'用事务保护余量'}},
    {check_id:'old', digest:'old-snapshot', payload:{flow:'过期讲解'}},
  ]};
  const markdown = portfolioProjectCard(work);
  assert.match(section(markdown,'已验证接口与能力'), /GET \/api\/health/);
  assert.doesNotMatch(section(markdown,'已验证接口与能力'), /batch/);
  assert.match(section(markdown,'待完成'), /POST \/api\/reservations\/batch/);
  assert.match(markdown,/第一版自己的笔记[\s\S]*用表单发请求/);
  assert.doesNotMatch(markdown,/过期讲解/);
  for (const updated of [{...work,revision:3}, {...work,checks:[...checks,{...checks[0],status:'business_error'}]}]) {
    assert.match(section(portfolioProjectCard(updated),'已验证接口与能力'), /暂无符合条件/);
    assert.doesNotMatch(portfolioProjectCard(updated), /用表单发请求/);
  }
});
