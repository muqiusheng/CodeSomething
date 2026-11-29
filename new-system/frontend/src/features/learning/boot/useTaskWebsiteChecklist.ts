import {useSyncExternalStore} from 'react';
import {localState} from '../../../api/browser-state.mjs';
import {useAuth} from '../../auth/AuthContext';

export const taskWebsitePath='/projects/task-manager?tab=website';

export const taskWebsiteChecks=[
 {id:'read',label:'从浏览器打开自己的网页，能看见 MySQL 中的真实任务。'},
 {id:'restart',label:'从网页新增一条任务，重启 Spring Boot 再刷新，这条任务仍然在。'},
 {id:'change',label:'能勾选完成、修改标题，并删除选中的任务。'},
 {id:'error',label:'提交空标题或查找不存在的编号，网页会说清楚出了什么问题。'},
] as const;

type CheckId=typeof taskWebsiteChecks[number]['id'];
const storageKey='task-website-checks-v1';
const changeEvent='cs-task-website-checks';

function read(owner:string){
 try{return localState.getItem(storageKey,owner)??''}catch{return ''}
}

function subscribe(listener:()=>void){
 window.addEventListener('storage',listener);
 window.addEventListener(changeEvent,listener);
 return ()=>{
  window.removeEventListener('storage',listener);
  window.removeEventListener(changeEvent,listener);
 };
}

export function useTaskWebsiteChecklist(){
 const {user,config}=useAuth();
 const owner=user?.userId??(config?.enabled?'guest':'local');
 const stored=useSyncExternalStore(subscribe,()=>read(owner));
 const selected=new Set(taskWebsiteChecks.filter(item=>stored.split(',').includes(item.id)).map(item=>item.id));

 function update(id:CheckId,checked:boolean){
  const current=new Set(read(owner).split(','));
  if(checked)current.add(id);else current.delete(id);
  const next=taskWebsiteChecks.filter(item=>current.has(item.id)).map(item=>item.id).join(',');
  localState.setItem(storageKey,next,owner);
  window.dispatchEvent(new Event(changeEvent));
 }

 return {selected,update};
}
