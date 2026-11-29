import {useEffect,useRef,useState} from 'react';
import {checkAnswer,emptyAnswer,ready,type Answer} from './answers';
import {StepExercise} from './StepExercise';
import {Modal} from '../../../components/ui/modal';
import {useWorkspaceView} from '../shared/WorkspaceLayout';
import {localState} from '../../../api/browser-state.mjs';
import type {Step} from './types';
import '../../../styles/interactive-learning.css';

function Exercise({step,onDone}:{step:Step;onDone:()=>void}){
 const [answer,setAnswer]=useState(emptyAnswer);
 const [attempt,setAttempt]=useState<boolean>();
 const explore=step.kind==='anatomy'||step.kind==='flow';
 const complete=explore?checkAnswer(step,answer):attempt===true;
 useEffect(()=>{if(complete)onDone()},[complete,onDone]);
 const eligible=step.kind==='parsons'?answer.order.length>0:
  step.kind==='anatomy'||step.kind==='flow'?false:Boolean(ready(step,answer));
 function update(patch:Partial<Answer>){
  setAttempt(undefined);
  setAnswer(previous=>({...previous,...patch}));
 }
 return <section className="ia embedded-exercise">
  <h3>{step.title}</h3>
  <p>{step.prompt}</p>
  <StepExercise step={step} answer={answer} update={update} checked={explore?complete:attempt!==undefined}/>
  {!explore&&<button type="button" className="button secondary" disabled={!eligible||complete} onClick={()=>setAttempt(checkAnswer(step,answer))}>检查这一步</button>}
  <p role="status">{complete?step.explanation:attempt===false?'再试一次，可以对照上面每一步的输入。':''}</p>
 </section>;
}
export function EmbeddedPractice({steps,stage}:{steps:Step[];stage:string}){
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
  const layout=trigger.current?.closest('.workshop-layout');
  const target=layout?.querySelector<HTMLElement>('.browser-workspace .monaco-editor textarea, .folder-project-workspace .monaco-editor textarea');
  return target?.getClientRects().length?target:layout?.querySelector<HTMLElement>('.workspace-source-modes [aria-pressed=true]')??trigger.current;
 }
 return <>
  <button ref={trigger} type="button" className="embedded-practice-launch" onClick={()=>setOpen(true)}>
   <span><strong>2 分钟原理微演练</strong><small>{steps[0].title}</small></span><span>{completed?'已完成':'可选'}</span>
  </button>
  <Modal open={open} onOpenChange={setOpen} title="2 分钟原理微演练" description="结合本章要修改的代码，先试一次。" className="workshop-exercise-modal" restoreFocus={restoreFocus}>
   {steps.length>1&&<div className="embedded-practice-switch" role="group" aria-label="原理微演练步骤">{steps.map((step,i)=><button type="button" key={step.id} className="button secondary" aria-pressed={index===i} onClick={()=>select(i)}>{step.title}{done.includes(step.id)&&' ✓'}</button>)}</div>}
   <Exercise key={current.id} step={current} onDone={markDone}/>
   <footer className="workshop-exercise-footer"><button type="button" className="button primary" onClick={()=>{
    toEditor.current=true;
    workspace?.select('code');
    setOpen(false);
   }}>回到编辑器写代码</button></footer>
  </Modal>
 </>;
}
