import {useEffect,useRef,useState,type ReactNode} from 'react';
import {NextLessonAction} from './NextLessonAction';
import {Check} from 'lucide-react';
import {chapterTitles,learningRequest,refreshLearning,type CheckJob} from '../../../api/learning-api';
import {localState} from '../../../api/browser-state.mjs';
import {useLearningProgress} from '../../../hooks/useLearningProgress';
import {useLabCelebration} from '../../school/useLabCelebration';
import {unlocked} from './workshop-check';
import '../../../styles/practice-steps.css';

const finalStages:Record<string,string>={'http-json-basics':'transfer','boot-foundations':'boot-jdbc','task-manager':'a-transfer'};
type Context={courseId:string;courseVersion:string;stageId:string};

export function CodeCompletion({job,token,context,nextHref,nextLabel,onComplete,beforeComplete,disabled=false,supplement,autoSave=false}:{
 job:CheckJob|null;token?:string;context:Context;nextHref?:string;nextLabel?:string;onComplete?:()=>void;
 beforeComplete?:()=>Promise<void>;disabled?:boolean;supplement?:ReactNode;autoSave?:boolean
}){
 const [savedJob,setSavedJob]=useState<string>(),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const attempted=useRef<string|undefined>(undefined),saving=useRef(false);
 const {progress}=useLearningProgress(`/learning/progress/${context.courseId}/${context.courseVersion}`);
 const celebration=useLabCelebration();
 const recorded=progress?.completions.some(c=>c.stageId===context.stageId);
 const practice=context.courseId==='http-json-basics'&&context.courseVersion==='1.1.0'&&['workspace','workspace-http-text'].includes(context.stageId);
 const history=progress?.passedPractices?.includes(context.stageId);
 const done=!!recorded||!!job&&savedJob===job.id;
 const report=job?.report;
 const fresh=job?.status==='passed'&&report?.functionalPassed===true&&!job.stale&&report.assertions.length>0&&report.assertions.every(item=>item.passed);
 const ready=fresh&&!disabled;
 const firstResponseKey='cs-workshop-first-http-response';
 const previousResponse=useRef(history||hasCelebratedResponse());
 function hasCelebratedResponse(){
  try{return localState.getItem(firstResponseKey)==='true'}catch{return false}
 }
 useEffect(()=>{
  if(!autoSave||!ready||!job||attempted.current===job.id)return;
  if(practice){
   attempted.current=job.id;
   if(context.stageId==='workspace-http-text'&&!previousResponse.current&&!history){
    previousResponse.current=true;
    try{localState.setItem(firstResponseKey,'true')}catch{/* Remember it for this visit. */}
    requestAnimationFrame(()=>celebration.play());
   }
   refreshLearning(context.courseId);
  }else if(progress){
   attempted.current=job.id;
   if(!done&&token)void finish();
  }
 },[autoSave,ready,job?.id,progress,token]);

 async function finish(){
  if(!job||!token||!fresh||disabled||saving.current)return false;
  saving.current=true;setBusy(true);setError('');
  try{
   await beforeComplete?.();
   await learningRequest('/understanding-attempts/complete-code',{jobId:job.id},token);
   setSavedJob(job.id);
   if(!recorded&&finalStages[context.courseId]===context.stageId&&progress?.nextCodeStage===context.stageId&&
      progress.completedCount+1===progress.totalCodeStages)celebration.play();
   refreshLearning(context.courseId);onComplete?.();return true;
  }catch(e){setError((e as Error).message);return false}
  finally{saving.current=false;setBusy(false)}
 }

 if(practice&&!ready&&!history)return null;
 const title=ready?unlocked[context.stageId]||'检查全部通过！':done||history?'已有通关记录':'本关尚待通关';
 const detail=ready?(practice||done?'通关已保存。':busy?'正在保存通关进度…':error?'当前代码已通过，通关进度等待保存。':'继续时会保存通关进度。'):
  done||history?'历史通关进度已保留。当前代码以最新检查结果为准。':'当前代码通过功能检查后，即可保存本关进度。';
 return <section className="completion-card workshop-completion" data-state={ready?'passed':'pending'} aria-label="编码完成">
  <div role="status"><h3>{ready&&<Check size={20} aria-hidden="true"/>}{title}</h3><p>{detail}</p>
   {ready&&report&&<p className="workshop-check-summary">本次通过 {report.assertions.length} 项 · {report.assertions.slice(0,3).map(item=>item.name).join('、')}{report.assertions.length>3?'等':''}</p>}
  </div>
  {error&&<p role="alert">{error}</p>}
  {!nextHref&&!done&&fresh&&!practice&&<button type="button" className="button primary" disabled={!token||busy||disabled} onClick={()=>void finish()}>{busy?'正在保存…':'完成本关编码'}</button>}
  {ready&&supplement}
  {ready&&nextHref&&<NextLessonAction success href={nextHref} label={nextLabel} disabled={busy||(!done&&!practice&&!token)} beforeNavigate={done||practice?undefined:finish}/>}
 </section>;
}
