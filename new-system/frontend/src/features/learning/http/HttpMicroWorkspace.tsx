import {PracticeExpected,PracticeTarget} from '../shared/PracticeInstruction';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {LearningBookmark} from '../../bookmarks/BookmarkButton';
import {LessonTutorDrawer} from '../../tutor/LessonTutor';
import {TutorProvider} from '../../tutor/TutorSession';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '../../../components/ui/tabs';
import {chapterRoute,foundationProjectRoute,previewPosition,type CheckJob,type Chapter,type FoundationProject,type LearningProgress} from '../../../api/learning-api';
import {firstMain} from '../journey/LessonContent';
import {ChapterTeaching,ChapterQuestion} from './LessonBlocks';
import {httpMicroLessons} from '../shared/curriculum';
import {ChapterGuidance,StationRecap} from '../shared/ChapterGuidance';
import {CopyableCode} from '../shared/CopyableCode';
import {ReferenceDrawerModal} from '../shared/ReferenceDrawerModal';
import {embeddedPractice} from '../interactive/embedded-practice';
import {chapterGuidance} from '../shared/chapter-guidance';
import {WorkspaceOutline} from '../shared/WorkspaceOutline';
import {WorkspaceLayout,useWorkspaceView} from '../shared/WorkspaceLayout';
import {WorkspaceTaskPane} from '../shared/WorkspaceTaskPane';
import {WorkspaceDivider} from '../shared/WorkspaceDivider';
import {LocalFirstWorkspace} from '../shared/LocalFirstWorkspace';
import {keepJourney,lessonHref} from '../journey/catalog';
import {saveStudyTab} from '../journey/study-position';
import {localState} from '../../../api/browser-state.mjs';
import {CheckJobReport} from '../shared/CheckJobReport';
import {UnderstandingVerification} from '../shared/UnderstandingVerification';

const href=(item:typeof httpMicroLessons[number])=>chapterRoute(item.id==='trace'?'run-server':item.stage)+'?tab=任务&step='+item.id;
const group=(index:number)=>index<2?'从 Java 到网页':index<9?'读请求、写响应':'交付接口';

function HttpMicroTask({item,index,nextHref,onRecap,recapDone}:{item:typeof httpMicroLessons[number];index:number;nextHref:string;onRecap:()=>void;recapDone:boolean}){
 const view=useWorkspaceView();
 const lessonKey=item.id==='console'?'01':item.id;
 const hasGuidance=Boolean(chapterGuidance[item.stage]);
 const hasPractice=Boolean(embeddedPractice[item.stage]);
 const syntax=(item.sample||hasGuidance)?<div className="practice-ref-stack">
  {item.sample&&<section className="practice-ref-card"><h3>本节语法提示</h3><CopyableCode code={item.sample}/></section>}
  {hasGuidance&&<ChapterGuidance stage={item.stage} section="syntax" lessonId={lessonKey}/>}
 </div>:undefined;
 const acceptance=hasGuidance?<ChapterGuidance stage={item.stage} section="acceptance" lessonId={lessonKey}/>:undefined;
 const clinic=hasGuidance?<ChapterGuidance stage={item.stage} section="clinic" lessonId={lessonKey}/>:undefined;
 return <article className="lesson-teaching http-micro-task practice-flow">
  <section className="practice-current">
   <div className="practice-current-heading"><strong>第 {index+1} 节 / 共 12 节</strong></div>
   <PracticeTarget file={item.file}>{item.instruction}</PracticeTarget>
   <ChapterGuidance stage={item.stage} section="practice" lessonId={lessonKey}/>
   <ReferenceDrawerModal title={`参考与验收 · ${item.title}`} syntax={syntax} acceptance={acceptance} clinic={clinic} hasClinic={hasGuidance} hasPractice={hasPractice}/>
   <PracticeExpected>{item.expected}</PracticeExpected>
   {item.id!=='recap'&&<button type="button" className="button secondary workshop-code-jump" onClick={()=>{view?.select('code');requestAnimationFrame(()=>document.querySelector<HTMLElement>('.workshop-frame .workspace-primary-actions button, .workshop-frame .folder-workspace-toolbar button')?.focus({preventScroll:true}));}}>去代码区</button>}
   {item.id==='recap'&&<><StationRecap station="http"/><button type="button" className="button primary" disabled={recapDone} onClick={onRecap}>{recapDone?'已完成复盘':'我已完成三句话复盘'}</button> <Link className="button secondary" to={nextHref}>回到项目目录</Link></>}
  </section>
 </article>;
}

export function HttpMicroWorkspace({chapter,project,progress,progressError,retryProgress,requiredStage}:{
 chapter:Chapter;project:FoundationProject;progress:LearningProgress|null;progressError:string;retryProgress:()=>unknown;requiredStage:string|null
}){
 const [params,setParams]=useSearchParams();
 const [job,setJob]=useState<CheckJob|null>(null);
 const [token,setToken]=useState<string>();
 const verifyRef=useRef<(()=>Promise<void>)|null>(null);
 const [trialDone,setTrialDone]=useState<string[]>(()=>{
  try{return JSON.parse(localState.getItem('cs-http-micro-completed')||'[]')}catch{return []}
 });
 const pathStage=chapter.stageId==='run-server'?'trace':chapter.stageId;
 const sameStage=httpMicroLessons.filter(item=>item.stage===pathStage);
 const item=sameStage.find(item=>item.id===params.get('step'))||
  (params.get('journey')==='02'?sameStage.find(item=>item.id==='text'):undefined)||sameStage[0]||httpMicroLessons[0];
 const index=httpMicroLessons.indexOf(item);
 const next=httpMicroLessons[index+1];
 const nextHref=next?(params.get('journey')==='01'?lessonHref('02'):href(next)):foundationProjectRoute;
 const tab=params.get('tab')||'任务';
 useEffect(()=>{
  const pane=document.querySelector<HTMLElement>('.http-micro-page .workshop-reading');
  if(pane)pane.scrollTop=0;
 },[tab,item.id]);
 const context={courseId:project.courseId,courseVersion:project.courseVersion,stageId:item.proof||'run-server'};
 const onJob=useCallback((value:CheckJob|null,_identity:string,access?:string)=>{
  setJob(value?.report?.stageId===context.stageId||!value?.report?value:null);
  setToken(access);
 },[context.stageId]);
 const onTrial=useCallback(()=>{
  setTrialDone(current=>{
   if(current.includes(item.id))return current;
   const updated=[...current,item.id];
   try{localState.setItem('cs-http-micro-completed',JSON.stringify(updated))}catch{/* Keep the current tab usable. */}
   return updated;
  });
 },[item.id]);
 const completed=new Set([...progress?.completions.map(entry=>entry.stageId)||[],...progress?.passedPractices||[]]);
 const items=httpMicroLessons.map((entry,i)=>({
  id:entry.id,title:entry.title,href:href(entry),group:group(i),
  done:entry.proof?completed.has(entry.proof):trialDone.includes(entry.id),
 }));
 function changeTab(value:string){
  saveStudyTab(params,value);
  setParams(keepJourney(params,{...(params.get('step')?{step:item.id}:{}),tab:value}));
 }
 return <TutorProvider key={item.id} scope={context} job={job} submissionId={job?.submissionId} token={token}>
  <div className="page boot-learning http-micro-page">
   <header className="lesson-header-bar lesson-page-heading">
    <div className="header-title-group"><Link className="back-link" to={foundationProjectRoute}>{project.title}</Link><h1>{item.title}</h1></div>
    <div className="header-action-group"><LearningBookmark title={item.title} source={project.title}/><LessonTutorDrawer/>
     {requiredStage&&item.proof&&<span className="text-pill">{previewPosition}</span>}
    </div>
   </header>
   {progressError&&<p role="alert">{progressError} <button className="button secondary" onClick={()=>void retryProgress()}>重试进度</button></p>}
   <WorkspaceOutline items={items} current={item.id}>
    <WorkspaceLayout className="boot-content workshop-layout" initialView={tab==='任务'&&index<2?'code':'task'} practice={tab==='任务'}>
     <WorkspaceTaskPane className="coding-reading-pane workshop-reading" foldable={false}>
      <Tabs value={tab} onValueChange={changeTab}>
       <TabsList className="tabs" aria-label="课程内容"><TabsTrigger value="教学">教学</TabsTrigger><TabsTrigger value="任务" data-workshop-practice>动手实践</TabsTrigger>{(job?.report||chapter.mode==='code'||tab==='理解验证'||tab==='检查报告')&&<TabsTrigger value="检查报告">检查报告</TabsTrigger>}{tab==='理解验证'&&<TabsTrigger value="理解验证">补充巩固</TabsTrigger>}</TabsList>
       <TabsContent value="教学"><ChapterTeaching key={chapter.stageId} chapter={chapter} onPractice={()=>changeTab('任务')}/><details className="supplementary-practice"><summary>选择题补充（可选）</summary><ChapterQuestion chapter={chapter}/></details></TabsContent>
       <TabsContent value="任务"><HttpMicroTask item={item} index={index} nextHref={nextHref} onRecap={onTrial} recapDone={trialDone.includes('recap')}/></TabsContent>
       <TabsContent value="检查报告">{job?<CheckJobReport job={job}/>:<p>在右侧运行代码后查看本次检查报告。</p>}</TabsContent>
       {chapter.mode==='code'&&<TabsContent value="理解验证"><UnderstandingVerification stageId={context.stageId} courseVersion={context.courseVersion} job={job} token={token} completion={progress?.completions.find(entry=>entry.stageId===context.stageId)} requiredStage={requiredStage} nextStage={next?.stage}/></TabsContent>}
      </Tabs>
     </WorkspaceTaskPane>
     <WorkspaceDivider/>
     <div className="boot-workspace-panel"><LocalFirstWorkspace key={item.id} context={context}
      onJobChange={onJob} onContinue={chapter.mode==='code'?()=>changeTab('理解验证'):undefined} verifyRef={verifyRef}
      nextHref={nextHref} nextLabel={next?.title} starterOverride={item.id==='console'?{'TaskServer.java':firstMain}:undefined}
      trial={item.proof||item.id==='recap'?undefined:{step:item.id,onPass:onTrial}} practiceOnly={item.id==='recap'}/></div>
    </WorkspaceLayout>
   </WorkspaceOutline>
  </div>
 </TutorProvider>;
}
