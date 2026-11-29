import {useState} from 'react';
import {Link,useParams} from 'react-router-dom';
import {academyPath,modules} from './catalog';
import {ready,checkAnswer,emptyAnswer,serializeAnswer} from './answers';
import {StepExercise} from './StepExercise';
import {InteractiveError,skipModule} from './interactive-api';
import {useAcademy} from './useAcademy';
import {Status} from './AcademyOverview';
export default function SkipChallengePage(){
 const {moduleId}=useParams(),module=modules.find(m=>m.id===moduleId),api=useAcademy();
 const [answers,setAnswers]=useState(()=>Array.from({length:3},emptyAnswer)),[failed,setFailed]=useState(false),[passed,setPassed]=useState(false);
 if(!module)return <div className="page"><h1>找不到这个挑战</h1><Link to={academyPath}>返回学院</Link></div>;
 const m=module;
 async function submit(){
 const values=m.challenge.map((s,i)=>serializeAnswer(s,answers[i]));
 const result=await api.submit(async()=>{try{return await skipModule(m.id,values)}catch(e){
 if(e instanceof InteractiveError&&e.code==='CHALLENGE_INCOMPLETE')setFailed(true);throw e}});
 if(result)setPassed(true);
 }
 return <div className="page ia ia-reader"><Link to={academyPath}>← 返回基础学院</Link><h1>{m.title} · 跳级挑战</h1><Status api={api}/>
 {passed?<section className="ia-card ia-summary"><h2>三题全对，模块已解锁</h2><div className="ia-actions"><Link to={academyPath}>返回关卡地图</Link><Link to={m.bridge}>专业实战 · {m.bridgeTitle} →</Link></div></section>:<>
 {m.challenge.map((s,i)=><section className="ia-card" key={s.id} data-quiz={i}><small>挑战 {i+1} / 3</small><h2>{s.title}</h2><p>{s.prompt}</p>
 <StepExercise step={s} answer={answers[i]} update={patch=>setAnswers(prev=>prev.map((a,j)=>j===i?{...a,...patch}:a))} checked={failed}/>
 {failed&&<strong>{checkAnswer(s,answers[i])?'本题正确':'需要重答'}</strong>}</section>)}
 <button className="button primary" disabled={api.busy||!api.data||!m.challenge.every((s,i)=>ready(s,answers[i]))} onClick={()=>void submit()}>{failed?'重新提交挑战':'提交三题挑战'}</button></>}</div>
}
