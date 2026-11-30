import {useEffect,useRef,useState,type ReactNode} from 'react';
import {checkAnswer,emptyAnswer,ready,type Answer} from './answers';
import {StepExercise} from './StepExercise';
import {Modal} from '../../../components/ui/modal';
import {useWorkspaceView} from '../shared/WorkspaceLayout';
import {localState} from '../../../api/browser-state.mjs';
import type {Step} from './types';
import '../../../styles/interactive-learning.css';

function Exercise({step,onDone,onReturn,children}:{step:Step;onDone:()=>void;onReturn:()=>void;children?:ReactNode}){
 const [answer,setAnswer]=useState(emptyAnswer);
 const [attempt,setAttempt]=useState<boolean>();
 const observational=step.kind==='anatomy'||(step.kind==='flow'&&step.template==='http-pipeline');
 const observed=observational&&checkAnswer(step,answer);
 const complete=attempt===true;
 useEffect(()=>{if(complete||observed)onDone()},[complete,observed,onDone]);
 const eligible=step.kind==='anatomy'?observed:
  step.kind==='flow'?(step.template==='http-pipeline'?observed:answer.adjusted&&Boolean(answer.choice)):
  step.kind==='parsons'?answer.order.length>0:Boolean(ready(step,answer));
 function update(patch:Partial<Answer>){
  setAttempt(undefined);
  setAnswer(previous=>({...previous,...patch}));
 }
 return <>
  <div className="workshop-exercise-body">
   {children}
   <section className="ia embedded-exercise">
    <h3>{step.title}</h3>
    <p>{step.prompt}</p>
    <StepExercise step={step} answer={answer} update={update} checked={attempt!==undefined}/>
    <p role="status">{complete?step.explanation:attempt===false?'再试一次，可以对照上面每一步的输入。':''}</p>
   </section>
  </div>
  <footer className="workshop-exercise-footer">
   <button type="button" className="button secondary" onClick={onReturn}>回到编辑器写代码</button>
   <button type="button" className="button primary" disabled={!eligible||complete} onClick={()=>setAttempt(checkAnswer(step,answer))}>检查这一步</button>
  </footer>
 </>;
}
export function EmbeddedPractice({steps,stage,onReturnToEditor}:{steps:Step[];stage:string;onReturnToEditor?:()=>void}){
 const [index,select]=useState(0);
 const [open,setOpen]=useState(false);
 const key='cs-workshop-exercise-'+stage;
 const [done,setDone]=useState<string[]>(()=>{
  try{return JSON.parse(localState.getItem(key)||'[]')}catch{return []}
 });
 const trigger=useRef<HTMLButtonElement>(null);
 const toEditor=useRef(false);
 const workspace=useWorkspaceView();
 const completed=steps.every(step=>done.includes(step.id));
 const current=steps[index];
 function markDone(){
  if(done.includes(current.id))return;
  const next=[...done,current.id];
  setDone(next);
  try{localState.setItem(key,JSON.stringify(next))}catch{/* Progress stays visible for this visit. */}
 }
 function restoreFocus(){
  if(!toEditor.current)return trigger.current;
  toEditor.current=false;
  if(onReturnToEditor){
   onReturnToEditor();
   return null;
  }
  const layout=trigger.current?.closest('.workshop-layout');
  const target=layout?.querySelector<HTMLElement>('.browser-workspace .monaco-editor textarea, .folder-project-workspace .monaco-editor textarea');
  return target?.getClientRects().length?target:layout?.querySelector<HTMLElement>('.workspace-source-modes [aria-pressed=true]')??trigger.current;
 }
 function returnToEditor(){
  toEditor.current=true;
  workspace?.select('code');
  setOpen(false);
 }
 return <>
  <button ref={trigger} type="button" className="embedded-practice-launch" onClick={()=>setOpen(true)}>
   <span><strong>2 分钟原理微演练</strong><small>{steps[0].title}</small></span><span>{completed?'已完成':'可选'}</span>
  </button>
  <Modal open={open} onOpenChange={setOpen} title="2 分钟原理微演练" description="结合本章要修改的代码，先试一次。" className="workshop-exercise-modal" restoreFocus={restoreFocus}>
   <Exercise key={current.id} step={current} onDone={markDone} onReturn={returnToEditor}>
    {steps.length>1&&<div className="embedded-practice-switch" role="group" aria-label="原理微演练步骤">{steps.map((step,i)=><button type="button" key={step.id} className="button secondary" aria-pressed={index===i} onClick={()=>select(i)}>{step.title}{done.includes(step.id)&&' ✓'}</button>)}</div>}
   </Exercise>
  </Modal>
 </>;
}
