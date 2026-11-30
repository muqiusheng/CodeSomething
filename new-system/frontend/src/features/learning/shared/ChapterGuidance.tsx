import {CodeXml} from 'lucide-react';
import {EmbeddedPractice} from '../interactive/EmbeddedPractice';
import {embeddedPractice} from '../interactive/embedded-practice';
import {chapterCodeNotes,taskStepCodeNotes,workshopLineNotes} from './chapter-code-notes';
import {CopyableCode} from './CopyableCode';
import {chapterGuidance,taskStepGuidance,workshopReading} from './chapter-guidance';
import {curriculumFor} from './curriculum';
import '../../../styles/chapter-guidance.css';

export function ChapterGuidance({stage,section,lessonId,onReturnToEditor}:{stage:string;lessonId?:string;onReturnToEditor?:()=>void;section:'lesson'|'practice'|'reference'|'syntax'|'acceptance'|'clinic'}){
 const content=chapterGuidance[stage];
 if(!content)return null;
 const stepKey=stage+'/'+lessonId;
 const taskStep=taskStepGuidance[stepKey];
 const taskNotes=taskStepCodeNotes[stepKey];
 const taskPlan=taskStep?curriculumFor('task-manager',stage):undefined;
 const taskIndex=taskPlan?.lessons.findIndex(lesson=>lesson.id===lessonId)??-1;
 const taskLesson=taskPlan?.lessons[taskIndex];
 const reading=workshopReading[stage];
 const experiment=taskStep?.experiment??reading?.experiment??content.experiment;
 const steps=embeddedPractice[stage];
 const pitfalls=taskStep?.pitfalls??content.pitfalls;
 const clinic=<div className="practice-ref-card" data-pitfall-clinic>
  <h3>新手踩坑诊所</h3>
  <div className="practice-ref-pitfalls">{pitfalls.map(([symptom,cause,fix])=><section key={symptom}>
   <h4>{symptom}</h4>
   <p><strong>原因</strong> {cause}</p>
   <p><strong>改哪里</strong> {fix}</p>
  </section>)}</div>
 </div>;
 if(section==='lesson')return <section className="chapter-guidance"><h2>为什么这样做</h2><p>{content.why}</p>{(taskStep||reading)&&<><h3>30 秒生活类比</h3><p>{taskStep?.analogy??reading?.analogy}</p><h3>从输入到输出</h3><p>{taskLesson?.expected??reading?.flow}</p></>}</section>;
 const firstProgram=stage==='workspace'&&lessonId==='01';
 const notes=taskNotes&&taskLesson?{...taskNotes,file:taskLesson.file}:chapterCodeNotes[firstProgram?'workspace-console':stage];
 const expandedLines=taskNotes?undefined:workshopLineNotes[lessonId||stage]||workshopLineNotes[stage];
 const before=taskPlan?.lessons[taskIndex-1]?.expected??taskPlan?.before??(firstProgram?'目前只有类和 main 方法。':content.before);
 if(section==='practice')return notes&&<section className="chapter-guidance workshop-notes">
   <h3 className="practice-note-heading"><CodeXml size={15} aria-hidden="true"/>关键代码提示</h3>
   <dl className="workshop-lines">{notes.core.map(([code,text])=><div key={code}><dt><code>{code}</code></dt><dd>{text}</dd></div>)}</dl>
 </section>;
 if(section==='syntax'){
  if(!notes)return null;
  return <div className="practice-ref-stack">
   {expandedLines&&<section className="practice-ref-card"><h3>关键代码逐行拆解</h3><dl className="workshop-lines">{expandedLines.map(([code,note])=><div key={code}><dt><code>{code}</code></dt><dd>{note}</dd></div>)}</dl></section>}
   <section className="practice-ref-card"><h3>先照用的外壳</h3><dl className="workshop-lines">{notes.shell.map(([code,text])=><div key={code}><dt><code>{code}</code></dt><dd>{text}</dd></div>)}</dl></section>
   <section className="practice-ref-card"><h3>复制短语法参考</h3><CopyableCode code={notes.ref??notes.core[0][0]}/></section>
  </div>;
 }
 if(section==='acceptance'){
  return <div className="practice-ref-stack">
   <section className="practice-ref-card"><h3>改动前的状态</h3><p>{before}</p>{firstProgram&&<p>本节先跑通 <code>println</code>，下一节在同一个 <code>TaskServer.java</code> 里加上 HTTP 服务。</p>}{stage==='boot-start'&&<p>在网页模式下，点击右侧文件栏 <code>+ Java文件</code> 新建 <code>HealthController.java</code>，把它放在和 <code>Application.java</code> 相同的包里。</p>}</section>
   {(taskStep||reading)&&<section className="practice-ref-card"><h3>{taskStep?'30 秒生活类比':'30 秒生活类比与流程'}</h3><p>{taskStep?.analogy??reading?.analogy}</p>{!taskStep&&reading&&<p>{reading.flow}</p>}</section>}
  </div>;
 }
 if(section==='clinic'){
  return <div className="practice-ref-stack">
   {steps&&<section className="practice-ref-card"><h3>原理微演练</h3><EmbeddedPractice key={stage} stage={stage} steps={steps} onReturnToEditor={onReturnToEditor}/></section>}
   {experiment&&<section className="practice-ref-card"><h3>1 分钟亲手搞破坏小实验</h3><p><strong>试一下</strong> {experiment[0]}</p><p><strong>看结果，再恢复</strong> {experiment[1]}</p></section>}
   {clinic}
  </div>;
 }
 return <div className="practice-ref-stack">
  <section className="practice-ref-card"><h3>改动前的状态</h3><p>{before}</p></section>
  {(taskStep||reading)&&<section className="practice-ref-card"><h3>{taskStep?'30 秒生活类比':'30 秒生活类比与流程'}</h3><p>{taskStep?.analogy??reading?.analogy}</p>{!taskStep&&reading&&<p>{reading.flow}</p>}</section>}
  {notes&&<>
   {expandedLines&&<section className="practice-ref-card"><h3>关键代码逐行拆解</h3><dl className="workshop-lines">{expandedLines.map(([code,note])=><div key={code}><dt><code>{code}</code></dt><dd>{note}</dd></div>)}</dl></section>}
   <section className="practice-ref-card"><h3>先照用的外壳</h3><dl className="workshop-lines">{notes.shell.map(([code,text])=><div key={code}><dt><code>{code}</code></dt><dd>{text}</dd></div>)}</dl></section>
   <section className="practice-ref-card"><h3>复制短语法参考</h3><CopyableCode code={notes.ref??notes.core[0][0]}/></section>
  </>}
  {steps&&<section className="practice-ref-card"><h3>原理微演练</h3><EmbeddedPractice key={stage} stage={stage} steps={steps} onReturnToEditor={onReturnToEditor}/></section>}
  {experiment&&<section className="practice-ref-card"><h3>1 分钟亲手搞破坏小实验</h3><p><strong>试一下</strong> {experiment[0]}</p><p><strong>看结果，再恢复</strong> {experiment[1]}</p></section>}
  {clinic}
 </div>;
}


export function StationRecap({station}:{station:'http'|'boot'|'task'}){
 const sentences=station==='http'?[
  '浏览器会发来什么？指着一次真实 GET，讲清端口、路径和想找的编号。',
  'Java 怎么决定往哪走？指着 if/else，讲清 1 号任务与未知编号为什么不同。',
  '网页收到了什么？用报告说出状态码、Content-Type 和一个 JSON 字段的类型。',
 ]:station==='boot'?[
  'Spring Boot 怎么接住网页请求？用健康接口或 echo 说明路由和输入来自哪里。',
  '前台、后厨、仓库各做了什么？指着自己的 Controller、Service 和 Repository 各举一个动作。',
  '数据怎样回来？从 ? 绑定、RowMapper 到 JSON，拿一条查询或新增读回的真实结果作证据。',
 ]:[
  '我在网页点了什么？拿自己的新增操作举例，说出按钮发给 Java 的方法、路径和请求体。',
  'Java 怎样把它留下来？指着控制器、校验和写库代码，说出 201 的编号从哪里来，并用重启后读回的结果举证。',
  '我怎么知道查、改、删都对？挑一条成功响应和一条 400 或 404，再用 MySQL 或网页结果核对目标行。',
 ];
 return <section className="station-recap"><h3>{station==='task'?'3 句话讲清我的完整待办网站':'三句话讲清我的网站'}</h3><p>先试着不看讲义讲一遍，再打开近一次结果对照。</p><ol>{sentences.map(sentence=><li key={sentence}>{sentence}</li>)}</ol></section>;
}
