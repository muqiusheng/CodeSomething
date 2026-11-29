import {apiFetch} from '../../../api/auth-api';
import type {LearningState, Mode, Skill, Familiarity, Goal, ProgressCommand, ModuleId} from './types';

const root='/api/v1/interactive';
export class InteractiveError extends Error {
 constructor(readonly status:number, readonly code:string, message:string){super(message)}
}
async function request(path:string,method='GET',body?:unknown):Promise<LearningState>{
 const response=await apiFetch(root+path,{method,cache:'no-store',signal:AbortSignal.timeout(12000),
  ...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})});
 if(!response.ok){
  const detail=await response.json().catch(()=>({}));
  throw new InteractiveError(response.status,detail.code,detail.message||'学院暂时无法保存，请重试。');
 }
 return response.json();
}
export const readState=()=>request('/state');
export const savePlacement=(data:{background:Record<Skill,Familiarity>;goal:Goal;results:boolean[];mode:Mode})=>request('/onboarding','PUT',data);
export const switchMode=(mode:Mode)=>request('/unlock-mode','PATCH',{mode});
export const saveProgress=(id:string,command:ProgressCommand)=>request('/lessons/'+encodeURIComponent(id)+'/progress','POST',command);
export const skipModule=(id:ModuleId,answers:string[])=>request('/modules/'+id+'/skip-unlock','POST',{answers});
