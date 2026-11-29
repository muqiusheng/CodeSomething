import type {LearningState,ProgressCommand} from './types.ts';

export function progressCommand(state:LearningState,id:string,command:Omit<ProgressCommand,'revision'>):ProgressCommand{
 const progress=state.progress[id];
 const prior=command.step===undefined?undefined:progress?.steps[command.step];
 return {...command,revision:progress?.revision??0,...(command.action==='record'?{
  misses:Math.max(prior?.misses??0,command.misses??0),hints:Math.max(prior?.hints??0,command.hints??0)
 }:{})};
}
export async function synchronize(write:()=>Promise<LearningState>,read:()=>Promise<LearningState>){
 try{return {state:await write(),issue:''}}
 catch(error){
  const code=(error as {code?:string}).code;
  if(code!=='PROGRESS_CHANGED'&&code!=='LESSON_LOCKED')throw error;
  return {state:await read(),issue:code==='PROGRESS_CHANGED'?'另一页已更新进度，已恢复到最新位置。':'本节已锁定，请选择解锁方式。'};
 }
}
