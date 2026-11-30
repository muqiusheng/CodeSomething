import {localState} from '../../../api/browser-state.mjs';
import {lessons} from './lessons';

const storageKey='web-basics-workshop-v1';
const initial=()=>({drafts:lessons.map(lesson=>String(lesson.starter)),passed:lessons.map(()=>false),stage:0});
type Progress=ReturnType<typeof initial>;

export function webDraftOwner(id?:string, authEnabled?:boolean){
 return id??(authEnabled?'guest':'local');
}

export function readWebProgress(owner:string):Progress {
 try {
  const value=JSON.parse(localState.getItem(storageKey,owner)||'null');
  if(!value)return initial();
  return {
   drafts:lessons.map((lesson,i)=>typeof value.drafts?.[i]==='string'?value.drafts[i].slice(0,8000):lesson.starter),
   passed:lessons.map((_,i)=>value.passed?.[i]===true),
   stage:Number.isInteger(value.stage)&&value.stage>=0&&value.stage<lessons.length?value.stage:0,
  };
 } catch{return initial();}
}

export function saveWebProgress(owner:string,progress:Progress){
 localState.setItem(storageKey,JSON.stringify(progress),owner);
}
