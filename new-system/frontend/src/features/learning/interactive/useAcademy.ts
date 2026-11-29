import {useRef,useState} from 'react';
import {useScopedRead} from '../../../hooks/useScopedRead';
import {readState} from './interactive-api';
import {synchronize} from './progress-sync';
import type {LearningState} from './types';

export function useAcademy(){
 const {data,error,reload,setData}=useScopedRead('interactive/state',readState,{persist:true,refreshOnFocus:true});
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const pending=useRef(false);
 async function submit(write:()=>Promise<LearningState>){
  if(pending.current)return;
  pending.current=true;setBusy(true);setNotice('');
  try{
   const result=await synchronize(write,readState);setData(result.state);
   if(result.issue)setNotice(result.issue);
   else return result.state;
  }catch(e){setNotice(e instanceof TypeError?'连接中断，答案仍在本页。请联网后重试。':(e as Error).message)}
  finally{pending.current=false;setBusy(false)}
 }
 return {data,error,reload,busy,notice,submit};
}
export type Academy=ReturnType<typeof useAcademy>;
