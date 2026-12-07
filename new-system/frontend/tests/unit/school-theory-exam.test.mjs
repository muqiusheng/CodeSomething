import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createServer} from 'vite';
import {buildReview, reportReviewEntries, reviewMarkdown} from '../../src/features/school/exams/exam-review-export.ts';

const question = {id:'essay',kind:'subjective',points:12,prompt:'分析访问决定。\n列出两条依据。',labId:'ch-04',tags:['BLP'],options:[],blankCount:0};
const item = {question,answer:['先比较密级。'],score:4,status:'partial',explanation:'第四章 P21。',
  correct:[],acceptedBlanks:[],checks:[],referenceAnswer:'比较密级。\n比较范畴集合。',
  rubric:[{points:4,label:'密级'},{points:8,label:'范畴'}]};

test('subjective practice and exam use text input and only practice exposes a solution action',async t=>{
  Object.defineProperty(globalThis,'window',{configurable:true,value:{addEventListener(){},csAppearance:{paletteIds:[]}}});
  t.after(()=>{delete globalThis.window;});
  const vite = await createServer({configFile:false,optimizeDeps:{noDiscovery:true},server:{middlewareMode:true,watch:null,ws:false},appType:'custom'});
  try {
    const {ExamQuestion} = await vite.ssrLoadModule('/src/features/school/exams/ExamQuestion.tsx');
    const {RubricForm} = await vite.ssrLoadModule('/src/features/school/exams/RubricForm.tsx');
    const props = {question,answer:item.answer,onAnswer:()=>{},endpoint:'/question'};
    const exam = renderToStaticMarkup(createElement(ExamQuestion,{...props,allowCheck:false}));
    assert.match(exam,/<textarea[^>]*maxlength="8192"/i);
    assert.match(exam,/先比较密级/u);
    assert.doesNotMatch(exam,/type="radio"|核对答案|参考答案|采分点/u);
    const practice = renderToStaticMarkup(createElement(ExamQuestion,{...props,allowCheck:true}));
    assert.match(practice,/核对答案与解析/u);
    const rubric = renderToStaticMarkup(createElement(RubricForm,{rubric:item.rubric,onSubmit:async()=>{}}));
    assert.equal((rubric.match(/type="checkbox"/g)??[]).length,2);
    assert.match(rubric,/确认自评 · 0 分/u);
  } finally {
    await vite.close();
  }
});

test('pending self-assessments stay out of review errors, graded essays export their rubric and answer',()=>{
  const entries = reportReviewEntries({summary:{paperId:'paper',title:'专项卷'},items:[
    {...item,status:'pending_review',score:0,question:{...question,id:'pending'}},item,
  ]},[]);
  assert.equal(entries.length,1);
  const groups = buildReview(entries,'all',{'ch-04':'访问控制'},true);
  assert.equal(groups[0].title,'访问控制');
  const markdown = reviewMarkdown(groups,'all');
  for (const value of ['先比较密级。','列出两条依据。','采分点','范畴（8 分）','比较范畴集合。','第四章 P21。']) {
    assert.ok(markdown.includes(value),value);
  }
});
