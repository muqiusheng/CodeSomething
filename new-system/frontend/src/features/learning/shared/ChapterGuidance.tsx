import {EmbeddedPractice} from '../interactive/EmbeddedPractice';
import {embeddedPractice} from '../interactive/embedded-practice';
import {chapterCodeNotes} from './chapter-code-notes';
import {CopyableCode} from './CopyableCode';
import {chapterGuidance} from './chapter-guidance';
import '../../../styles/chapter-guidance.css';

export function ChapterGuidance({stage,section,lessonId}:{stage:string;lessonId?:string;section:'lesson'|'practice'|'extras'}){
 const content=chapterGuidance[stage];
 if(!content)return null;
 const steps=embeddedPractice[stage];
 const clinic=<details className="chapter-clinic">
  <summary>新手踩坑诊所</summary>
  <div>{content.pitfalls.map(([symptom,cause,fix])=><section key={symptom}>
   <h3>{symptom}</h3>
   <p><strong>原因</strong> {cause}</p>
   <p><strong>改哪里</strong> {fix}</p>
  </section>)}</div>
 </details>;
 if(section==='extras')return <div className="chapter-guidance">
  {steps&&<EmbeddedPractice key={stage} stage={stage} steps={steps}/>}
  {clinic}
 </div>;
 if(section==='lesson')return <section className="chapter-guidance"><h2>为什么这样做</h2><p>{content.why}</p></section>;
 const firstProgram=stage==='workspace'&&lessonId==='01';
 const notes=chapterCodeNotes[firstProgram?'workspace-console':stage];
 const before=firstProgram?'目前只有类和 main 方法。':content.before;
 const after=firstProgram?'运行后，控制台显示你自己写的第一句话。':content.after;
 return <section className="chapter-guidance workshop-notes">
  <h2>这步做完网站多什么</h2>
  <dl className="chapter-change"><div><dt>改动前</dt><dd>{before}</dd></div><div><dt>改动后</dt><dd>{after}</dd></div></dl>
  {firstProgram&&<p>本节先跑通 <code>println</code>，下一节在同一个 <code>TaskServer.java</code> 里加上 HTTP 服务。</p>}
  {stage==='boot-start'&&<p>在网页模式下，点击右侧文件栏 <code>+ Java文件</code> 新建 <code>HealthController.java</code>，把它放在和 <code>Application.java</code> 相同的包里。</p>}
  {notes&&<>
   <h2>今天的代码拆解</h2><p className="workshop-source-file">{notes.file}</p>
   <h3>今天要懂、要改</h3>
   <dl className="workshop-lines">{notes.core.map(([code,text])=><div key={code}><dt><code tabIndex={0}>{code}</code></dt><dd>{text}</dd></div>)}</dl>
   <details className="workshop-shell"><summary>先照用的外壳</summary>
    <dl className="workshop-lines">{notes.shell.map(([code,text])=><div key={code}><dt><code tabIndex={0}>{code}</code></dt><dd>{text}</dd></div>)}</dl>
   </details>
   <details className="workshop-shell"><summary>复制短语法参考</summary>
    <CopyableCode code={notes.core[0][0]}/>
   </details>
  </>}
 </section>;
}
