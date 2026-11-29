import {localState} from '../../../api/browser-state.mjs';
import {useWorkspaceView} from './WorkspaceLayout';
import {useEffect,useState,useRef,type ReactNode} from 'react';
import {ArrowLeft,ArrowRight,Target,BookOpen,MapPin} from 'lucide-react';
import {curriculumFor,resolveLesson} from './curriculum';
import {useSearchParams} from 'react-router-dom';
import {ChapterGuidance} from './ChapterGuidance';
import {CopyableCode} from './CopyableCode';
import {LessonContent} from '../journey/LessonContent';
import {lessonById} from '../journey/catalog';
import '../../../styles/practice-steps.css';

export type PracticeStep={title:string;instruction:string;expected:string;id?:string;file?:string;sample?:string};
/** Operation notes are intentionally separate from server-verified completion. */
export function PracticeSteps({scope,goal,steps,courseId,stageId,onOpenWorkspace,core,runReference,defaultLessonId}:{scope:string;goal:string;steps?:PracticeStep[];courseId?:string;stageId?:string;onOpenWorkspace?:()=>void;core?:(step:number,select:(step:number)=>void)=>ReactNode;runReference?:ReactNode;defaultLessonId?:string}){
 const workspaceView=useWorkspaceView();
 const plan=courseId&&stageId?curriculumFor(courseId,stageId):null;
 const units=plan?.lessons.length?plan.lessons:steps||[];
 const key=(plan?'cs-practice-lessons-v2-':'cs-practice-steps-')+scope;
 const [params,setParams]=useSearchParams();
 const journeyLesson=lessonById.get(params.get('journey')||defaultLessonId||'');
 const matchingLesson=journeyLesson?.courseId===courseId&&journeyLesson?.stage===stageId?journeyLesson:undefined;
 const [index,setIndex]=useState(()=>{try{const saved=params.get('lesson')||localState.getItem(key);if(plan)return resolveLesson(plan.lessons,saved);const n=Number(saved);return Number.isInteger(n)&&n>=0&&n<units.length?n:0}catch{return 0}});
 const currentPanel=useRef<HTMLDivElement>(null);
 const [warning,setWarning]=useState('');
 useEffect(()=>{const lesson=params.get('lesson');if(plan&&lesson)setIndex(resolveLesson(plan.lessons,lesson))},[params.get('lesson')]);
 useEffect(()=>{try{localState.setItem(key,plan?units[index]?.id||'':String(index))}catch{setWarning('步骤位置未能保存，刷新后可手动回到这一步。')}},[key,index]);
 const current=units[Math.min(index,units.length-1)];
 function move(next:number){setIndex(next);if(plan){const search=new URLSearchParams(params);search.set('lesson',units[next].id!);setParams(search,{replace:true})}requestAnimationFrame(()=>{currentPanel.current?.focus({preventScroll:true});currentPanel.current?.scrollIntoView({block:'nearest',behavior:'instant'})})}
 const overview=<section className="practice-goal" aria-label="工程增量概览"><h3><Target size={16} aria-hidden="true"/>本章目标</h3>{plan&&<p><strong>开始时</strong>{plan.before}</p>}<p><strong>本章做出</strong>{goal}</p>{plan&&<p><strong>接下来</strong>{plan.after}</p>}</section>;
 const taskProject=courseId==='task-manager';
 const enhanced=courseId==='http-json-basics'||courseId==='boot-foundations'||taskProject;
 const guidance=enhanced&&stageId&&<ChapterGuidance key={stageId} stage={stageId} section="extras"/>;
 const notes=enhanced&&stageId&&<ChapterGuidance stage={stageId} section="practice" lessonId={matchingLesson?.id}/>;
 const webMode=enhanced&&workspaceView?.mode!=='local';
 const reference=runReference&&<details className="practice-run-reference">
  <summary>{webMode?'网页运行说明':'本地运行与配置参考'}</summary>{webMode?<p>点击「运行并检查」提交当前快照。本章需要的端口和练习数据库由运行环境准备。</p>:runReference}
 </details>;
 if(matchingLesson)return <section className="practice-steps" aria-label="当前全流程课次">{notes||((matchingLesson.id!=='01'&&matchingLesson.id!=='02')&&overview)}{taskProject&&guidance}<LessonContent lesson={matchingLesson} workspaceMode={workspaceView?.mode} embedded from={params.get('from')||undefined} onOpenWorkspace={onOpenWorkspace||(()=>{workspaceView?.select('code');requestAnimationFrame(()=>document.querySelector('[data-local-reader],.local-project-guide,.browser-workspace')?.scrollIntoView({block:'start'}))})}/>{!taskProject&&guidance}{reference}</section>;
 if(!current)return null;
 const webHttp=courseId==='http-json-basics'&&workspaceView?.mode==='browser';
 const webRunNotes:Record<string,string>={
  'lesson-2':'在网页代码区改一行注释。草稿会自动保存。要运行这版代码，点击「运行并检查」。',
  'lesson-3':'点击「运行并检查」。编译失败先看文件行号，服务不响应时检查路径是否注册、响应是否发出。',
  'lesson-4':'在「我的迷你网页预览」切换任务 1 与任务 2，对照状态、原始响应和网页里的任务卡。',
 };
 const instruction=webHttp&&stageId==='run-server'&&current.id?webRunNotes[current.id]??current.instruction:current.instruction;
 return <section className="practice-steps" aria-label="逐步实践">{notes||overview}{taskProject&&guidance}{enhanced&&<h2>现在轮到你动手</h2>}{core?.(index,move)}<div ref={currentPanel} className="practice-current" role="group" tabIndex={-1} aria-label="当前操作指引"><div className="practice-current-heading"><BookOpen size={18} aria-hidden="true"/><strong>{core?'当前操作':'核心操作步骤'}</strong><span>第{index+1}节 / 共{units.length}节</span></div><h2>{current.title}</h2>{(courseId!=='http-json-basics'||stageId!=='workspace')&&current.file&&<p className="practice-file"><MapPin size={14} aria-hidden="true"/><span>修改位置：{current.file}</span><button type="button" className="text-button" onClick={()=>onOpenWorkspace?onOpenWorkspace():document.querySelector('[data-local-reader], .local-project-guide, .code-editor-toolbar')?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}>查看工程</button></p>}<p className="practice-instruction">{instruction}</p>{current.sample&&<details className="practice-sample"><summary>看一小段语法提示</summary>{enhanced?<CopyableCode key={current.sample} code={current.sample} label="本节语法提示"/>:<pre tabIndex={0} role="region" aria-label="本节语法提示"><code>{current.sample}</code></pre>}<p>提示只说明写法，当前功能由你补齐。</p></details>}<p className="practice-expected"><strong>做完观察</strong>{current.expected}</p><div className="practice-step-actions"><button type="button" className="btn button secondary" disabled={index===0} onClick={()=>move(index-1)}><ArrowLeft size={14} aria-hidden="true"/>上一步操作</button>{index<units.length-1?<button type="button" className="btn button primary" onClick={()=>move(index+1)}>下一步操作<ArrowRight size={14} aria-hidden="true"/></button>:<button type="button" className="btn button primary" onClick={()=>onOpenWorkspace?onOpenWorkspace():document.querySelector('[data-local-reader], .local-project-guide, .code-editor-toolbar')?.scrollIntoView({block:'center',behavior:'smooth'})}>{workspaceView?.mode==='browser'?'去网页编辑并运行':'去读取工程并检查'}<ArrowRight size={14} aria-hidden="true"/></button>}</div><small>按自己的节奏操作，可以随时暂停；小节位置自动保存。</small></div>
 {!taskProject&&guidance}{reference}{warning&&<p role="status">{warning}</p>}</section>;
}
