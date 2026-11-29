import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lessons, modules, placement} from '../../src/features/learning/interactive/catalog.ts';
import {validateCatalog, gradeFill, gradeOrder, award, metrics, lessonAvailable, moduleAvailable, filterRows, recordStep} from '../../src/features/learning/interactive/engine.ts';

test('four progressive lessons and three-question challenges have valid references',()=>{
 assert.deepEqual(validateCatalog(lessons, modules, placement), []);
 assert.equal(lessons.length,4);
 assert.equal(new Set(lessons.flatMap(lesson=>lesson.steps.map(step=>step.kind))).size,6);
 assert.ok(validateCatalog([{...lessons[0],steps:[]}],modules,placement).length);
});

test('typed and chip answers share grading and preserve whitespace inside literals',()=>{
 const step=lessons[2].steps[2];
 assert.equal(gradeFill(step,[' equals ','application/json; charset=utf-8','status']).correct,true);
 assert.match(gradeFill(step,['==','application/json; charset=utf-8','200']).diagnostics.join(' '),/字符内容.*404/);
 assert.equal(gradeFill(step,['equals','application/json; charset= utf-8','status']).correct,false);
 assert.equal(gradeFill(lessons[3].steps[2],['completed=0','2']).correct,true);
});

test('ordering exposes each misplaced and unnecessary row',()=>{
 const step=lessons[2].steps[1];
 const wrong=gradeOrder(step,['branch','path','decoy','write']);
 assert.deepEqual(wrong.positions,['misplaced','misplaced','decoy','misplaced']);
 assert.equal(gradeOrder(step,step.solution).correct,true);
});

test('replays cannot add XP and assisted answers retain their learning credit',()=>{
 const steps=[{misses:0,hints:1},{misses:0,hints:0},{misses:2,hints:2},{misses:0,hints:0}];
 assert.deepEqual(metrics(steps),{xp:100,accuracy:75,combo:1,bestCombo:2,hints:3});
 assert.deepEqual(award(0,true,4),{xp:100,delta:100});
 assert.deepEqual(award(100,true,4),{xp:100,delta:0});
 assert.equal(recordStep(steps,4).length,4);
});

test('guided opens the first lesson, then the sequence, with module skips recorded explicitly',()=>{
 const state={profile:{mode:'guided'},progress:{},unlocks:{}};
 assert.equal(lessonAvailable(lessons[0],state),true);
 assert.equal(lessonAvailable(lessons[2],state),false);
 assert.equal(moduleAvailable('http',state),false);
 assert.equal(lessonAvailable(lessons[3],state),false);
 const passed={...state,progress:{[lessons[0].id]:{completed:true}}};
 assert.equal(lessonAvailable(lessons[1],passed),true);
 const skipped={...passed,unlocks:{sql:'skip_quiz'}};
 assert.equal(lessonAvailable(lessons[3],skipped),true);
 assert.equal(moduleAvailable('sql',skipped),true);
 assert.equal(lessonAvailable(lessons[2],{...state,profile:{mode:'open'}}),true);
});

test('SQL WHERE filters before ORDER BY and LIMIT',()=>{
 const result=filterRows([{id:1,title:'a',completed:false},{id:2,title:'b',completed:true},{id:3,title:'c',completed:false}], '0', 'DESC', 1);
 assert.deepEqual(result.map(row=>[row.id,row.reason]),[[3,'命中'],[1,'超出 LIMIT'],[2,'不满足 WHERE']]);
});

import {serializeAnswer,emptyAnswer} from '../../src/features/learning/interactive/answers.ts';
import {progressCommand,synchronize} from '../../src/features/learning/interactive/progress-sync.ts';

test('skip payload uses the selected id, exact fill text and one-based bug line',()=>{
 const values=modules.map(m=>m.challenge.map(s=>serializeAnswer(s,{
  ...emptyAnswer(),choice:s.answer,line:s.line,values:[s.slots?.[0].answers[0]]
 })));
 assert.equal(gradeFill(modules[1].challenge[0],['COMPLETED = 0']).correct,true);
 assert.deepEqual(values,[['missed','5:boolean','application/json; charset=utf-8'],['completed = 0','three','3:where']]);
});

test('records preserve the latest revision and monotone in-step diagnostics',()=>{
 const record={action:'record',step:0,passed:false,misses:0,hints:2};
 const state={progress:{one:{revision:5,steps:[{misses:3,hints:1}]}}};
 assert.deepEqual(progressCommand(state,'one',record),{...record,revision:5,misses:3});
 assert.deepEqual(progressCommand(state,'new',{action:'restart'}),{revision:0,action:'restart'});
});

test('conflict and server lock read authoritative state without resubmitting the answer',async()=>{
 const latest={progress:{one:{revision:9}}};
 for(const code of ['PROGRESS_CHANGED','LESSON_LOCKED']){
  let writes=0,reads=0;
  const res=await synchronize(async()=>{writes++;throw {code}},async()=>{reads++;return latest});
  assert.equal(res.state,latest);assert.ok(res.issue);assert.equal(writes,1);assert.equal(reads,1);
 }
 await assert.rejects(synchronize(async()=>{throw Error('offline')},async()=>latest),/offline/);
 assert.deepEqual(await synchronize(async()=>latest,()=>assert.fail()),{state:latest,issue:''});
});

test('guided mode still sequences the optional interactive lessons',()=>{
 const state={profile:{mode:'guided'},progress:{},unlocks:{}};
 assert.equal(lessonAvailable(lessons[0],state),true);
 assert.equal(lessonAvailable(lessons[1],state),false);
 assert.equal(lessonAvailable(lessons[3],state),false);
 assert.equal(lessonAvailable(lessons[3],{...state,unlocks:{http:'skip_quiz'}}),true);
 assert.equal(lessonAvailable(lessons[3],{...state,profile:{mode:'open'}}),true);
});
