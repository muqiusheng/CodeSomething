import {PracticeExpected,PracticeTarget} from './PracticeInstruction';
import {localState} from '../../../api/browser-state.mjs';
import {useWorkspaceView} from './WorkspaceLayout';
import {useEffect,useState,useRef,type MouseEvent,type ReactNode} from 'react';
import {ArrowLeft,ArrowRight} from 'lucide-react';
import {curriculumFor,resolveLesson} from './curriculum';
import {useSearchParams} from 'react-router-dom';
import {ChapterGuidance} from './ChapterGuidance';
import {CopyableCode} from './CopyableCode';
import {ReferenceDrawerModal} from './ReferenceDrawerModal';
import {LessonContent} from '../journey/LessonContent';
import {lessonById} from '../journey/catalog';
import {embeddedPractice} from '../interactive/embedded-practice';
import {chapterGuidance} from './chapter-guidance';
import '../../../styles/practice-steps.css';

export type PracticeStep={title:string;instruction:string;expected:string;id?:string;file?:string;sample?:string};
/** Operation notes are intentionally separate from server-verified completion. */
export function PracticeSteps({scope,goal,steps,courseId,stageId,onOpenWorkspace,onSelectLesson,fallbackFile,codeHint,references,acceptanceItems,localGuide,runReference,defaultLessonId,preferUnit=false,currentLessonId}:{scope:string;goal:string;steps?:PracticeStep[];courseId?:string;stageId?:string;onOpenWorkspace?:()=>void;onSelectLesson?:(lessonId:string)=>void;fallbackFile?:string;codeHint?:string;references?:ReactNode;acceptanceItems?:string[];localGuide?:ReactNode;runReference?:ReactNode;defaultLessonId?:string;preferUnit?:boolean;currentLessonId?:string}){
 const workspaceView=useWorkspaceView();
 const plan=courseId&&stageId?curriculumFor(courseId,stageId):null;
 const units=plan?.lessons.length?plan.lessons:steps||[];
 const key=(plan?'cs-practice-lessons-v2-':'cs-practice-steps-')+scope;
 const [params,setParams]=useSearchParams();
 const journeyLesson=lessonById.get(params.get('journey')||defaultLessonId||'');
 const matchingLesson=!preferUnit&&journeyLesson?.courseId===courseId&&journeyLesson?.stage===stageId?journeyLesson:undefined;
 const [selectedIndex,setIndex]=useState(()=>{try{const saved=params.get('lesson')||(preferUnit?null:localState.getItem(key));if(plan)return resolveLesson(plan.lessons,saved);const n=Number(saved);return Number.isInteger(n)&&n>=0&&n<units.length?n:0}catch{return 0}});
 const index=plan&&currentLessonId?resolveLesson(plan.lessons,currentLessonId):selectedIndex;
 const currentPanel=useRef<HTMLDivElement>(null);
 const [warning,setWarning]=useState('');
 useEffect(()=>{const lesson=params.get('lesson');if(plan&&(lesson||preferUnit))setIndex(resolveLesson(plan.lessons,lesson))},[params.get('lesson')]);
 useEffect(()=>{try{localState.setItem(key,plan?units[index]?.id||'':String(index))}catch{setWarning('步骤位置未能保存，刷新后可手动回到这一步。')}},[key,index]);
 function openWorkspace(){
  if(onOpenWorkspace){onOpenWorkspace();return}
  workspaceView?.select('code');
  requestAnimationFrame(()=>document.querySelector<HTMLElement>('[data-workshop-run], [data-local-reader], .local-project-guide, .code-editor-toolbar')?.scrollIntoView({block:'nearest',behavior:'instant'}));
 }
 const current=units[Math.min(index,units.length-1)];
 function scrollPaneTop(){
  const pane=currentPanel.current?.closest<HTMLElement>('.workshop-reading, .coding-reading-pane, .sql-reading-pane, .workspace-task-pane');
  if(pane)pane.scrollTop=0;
 }
 function move(next:number,event?:MouseEvent<HTMLButtonElement>){
  const byKeyboard=!event||event.detail===0;
  if(!byKeyboard)event?.currentTarget.blur();
  setIndex(next);
  if(plan&&units[next]?.id){
   if(onSelectLesson){
    onSelectLesson(units[next].id!);
   }else{
    const search=new URLSearchParams(params);
    search.set('lesson',units[next].id!);
    setParams(search,{replace:true});
   }
  }
  requestAnimationFrame(()=>{
   scrollPaneTop();
   if(byKeyboard)currentPanel.current?.focus({preventScroll:true});
  });
 }
 const sql=courseId==='sql-foundations';
 const taskProject=courseId==='task-manager';
 const enhanced=courseId==='http-json-basics'||courseId==='boot-foundations'||taskProject||sql;
 const lessonId=matchingLesson?.id??currentLessonId??units[index]?.id;
 const notes=enhanced&&stageId&&<ChapterGuidance stage={stageId} section="practice" lessonId={lessonId}/>;
 const webMode=enhanced&&!sql&&workspaceView?.mode!=='local';
 const hasGuidance=Boolean(enhanced&&stageId&&chapterGuidance[stageId]);
 const syntaxTab=(current?.sample||codeHint||hasGuidance)?<div className="practice-ref-stack">
  {current?.sample&&<section className="practice-ref-card"><h3>本节语法提示</h3><CopyableCode key={current.sample} code={current.sample} label="本节语法提示"/></section>}
  {codeHint&&<section className="practice-ref-card"><h3>关键代码提示</h3><pre><code>{codeHint}</code></pre></section>}
  {hasGuidance&&stageId&&<ChapterGuidance key={stageId+'/'+lessonId+'-syntax'} stage={stageId} section="syntax" lessonId={lessonId} onReturnToEditor={onOpenWorkspace}/>}
 </div>:undefined;
 const acceptanceTab=(acceptanceItems?.length||references||hasGuidance||(!enhanced&&plan))?<div className="practice-ref-stack">
  {acceptanceItems&&acceptanceItems.length>0&&<section className="practice-ref-card"><h3>完整验收条件</h3><ul className="practice-ref-list">{acceptanceItems.map(item=><li key={item}>{item}</li>)}</ul></section>}
  {!enhanced&&plan&&<section className="practice-ref-card"><h3>工程承接</h3><p><strong>改动前：</strong>{plan.before}</p><p><strong>完成后：</strong>{plan.after}</p></section>}
  {hasGuidance&&stageId&&<ChapterGuidance key={stageId+'/'+lessonId+'-acc'} stage={stageId} section="acceptance" lessonId={lessonId} onReturnToEditor={onOpenWorkspace}/>}
  {references&&<section className="practice-ref-card">{references}</section>}
 </div>:undefined;
 const clinicTab=hasGuidance&&stageId?<ChapterGuidance key={stageId+'/'+lessonId+'-clinic'} stage={stageId} section="clinic" lessonId={lessonId} onReturnToEditor={onOpenWorkspace}/>:undefined;
 const runningTab=(runReference||localGuide)?<div className="practice-ref-stack">
  {runReference&&<section className="practice-ref-card"><h3>{webMode?'网页运行说明':'本地运行与配置参考'}</h3>{webMode?<p>点击「运行并检查」提交当前快照。本章需要的端口和练习数据库由运行环境准备。</p>:runReference}</section>}
  {localGuide&&<section className="practice-ref-card">{localGuide}</section>}
 </div>:undefined;
 const modalTitle=current?`参考与验收 · ${current.title}`:'参考与验收';
 const hasEmbedded=Boolean(stageId&&embeddedPractice[stageId]);
 if(matchingLesson)return <section className="practice-steps practice-flow" aria-label="当前全流程课次"><LessonContent lesson={matchingLesson} workspaceMode={workspaceView?.mode} embedded from={params.get('from')||undefined} onOpenWorkspace={onOpenWorkspace||(()=>{workspaceView?.select('code');requestAnimationFrame(()=>document.querySelector('[data-local-reader],.local-project-guide,.browser-workspace')?.scrollIntoView({block:'start'}))})}/><ReferenceDrawerModal title={`参考与验收 · ${matchingLesson.title}`} syntax={syntaxTab} acceptance={acceptanceTab} clinic={clinicTab} running={runningTab} hasClinic={hasGuidance} hasPractice={hasEmbedded}/></section>;
 if(!current)return null;
 const webHttp=courseId==='http-json-basics'&&workspaceView?.mode==='browser';
 const webRunNotes:Record<string,string>={
  'lesson-2':'在网页代码区改一行注释。草稿会自动保存。要运行这版代码，点击「运行并检查」。',
  'lesson-3':'点击「运行并检查」。编译失败先看文件行号，服务不响应时检查路径是否注册、响应是否发出。',
  'lesson-4':'在「我的迷你网页预览」切换任务 1 与任务 2，对照状态、原始响应和网页里的任务卡。',
 };
 const instruction=webHttp&&stageId==='run-server'&&current.id?webRunNotes[current.id]??current.instruction:current.instruction||goal;
 const file=current.file||fallbackFile;
 return <section className="practice-steps practice-flow" aria-label="逐步实践">
  <div ref={currentPanel} className="practice-current" role="group" tabIndex={-1} aria-label="当前操作指引">
   <div className="practice-current-heading"><span>第 {index+1} 节 / 共 {units.length} 节 · {current.title}</span></div>
   <PracticeTarget file={file}>{instruction}</PracticeTarget>
   {notes}
   <ReferenceDrawerModal title={modalTitle} syntax={syntaxTab} acceptance={acceptanceTab} clinic={clinicTab} running={runningTab} hasClinic={hasGuidance} hasPractice={hasEmbedded}/>
   <PracticeExpected>{current.expected}</PracticeExpected>
   <div className="practice-step-actions">
    <button type="button" className="button secondary" disabled={index===0} onClick={e=>move(index-1,e)}><ArrowLeft size={14} aria-hidden="true"/>上一步</button>
    {index<units.length-1?<button type="button" className="button secondary" onClick={e=>move(index+1,e)}>下一步<ArrowRight size={14} aria-hidden="true"/></button>:
     <button type="button" className="button secondary" onClick={openWorkspace}>去代码区<ArrowRight size={14} aria-hidden="true"/></button>}
   </div>
  </div>
  {warning&&<p role="status">{warning}</p>}
 </section>;
}
