import {createContext,useContext,useEffect,useRef,useState,type ReactNode} from 'react';

const views = [['task','📖','任务要求'],['code','💻','代码编写'],['report','📋','结果报告']] as const;
type View = typeof views[number][0];
export type WorkspaceMode = 'browser' | 'local';
const Context = createContext<{select:(view:View)=>void;reportVisible:boolean;mode:WorkspaceMode|undefined;setMode:(mode:WorkspaceMode)=>void}|null>(null);
export const useWorkspaceView = () => useContext(Context);

export function WorkspaceLayout({className,children,practice=true,initialView='task',showReport=true}:{className:string;children:ReactNode;practice?:boolean;initialView?:View;showReport?:boolean}){
 const container=useRef<HTMLDivElement>(null);
 const [view,select]=useState<View>(initialView);
 const [mode,setMode]=useState<WorkspaceMode>();
 const [compact,setCompact]=useState(()=>matchMedia('(width <= 640px)').matches);
 useEffect(()=>{
  const media=matchMedia('(width <= 640px)');
  const update=()=>setCompact(media.matches);
  media.addEventListener('change',update);
  return ()=>media.removeEventListener('change',update);
 },[]);
 useEffect(()=>{
  const layout=container.current;
  if(!layout)return;
  function openClinic(){
   select('task');
   const taskTab=layout?.querySelector<HTMLButtonElement>('[data-workshop-practice]');
   if(taskTab?.getAttribute('aria-selected')!=='true')taskTab?.click();
   requestAnimationFrame(()=>{
    layout?.dispatchEvent(new CustomEvent('workshop-show-clinic-modal'));
    const clinic=layout?.querySelector<HTMLDetailsElement>('[data-pitfall-clinic]');
    if(!clinic)return;
    clinic.closest<HTMLDetailsElement>('.practice-reference')?.setAttribute('open','');
    clinic.open=true;
    clinic.querySelector('summary')?.focus({preventScroll:true});
    clinic.scrollIntoView({block:'start',behavior:'instant'});
   });
  }
  function runShortcut(event:KeyboardEvent){
   if(event.key!=='Enter'||!event.ctrlKey||event.altKey||event.metaKey||event.shiftKey||event.isComposing||event.repeat)return;
   if(!(event.target instanceof HTMLElement)||!layout?.contains(event.target))return;
   if(event.target.closest('dialog[open], [role=dialog]')||event.target.closest('input,select,textarea,[contenteditable]')&&!event.target.closest('.monaco-editor'))return;
   const button=layout.querySelector<HTMLButtonElement>('[data-workshop-run]:not(:disabled)');
   if(!button||!button.getClientRects().length)return;
   event.preventDefault();event.stopPropagation();button.click();
  }
  layout.addEventListener('workshop-open-clinic',openClinic);
  if(layout.classList.contains('workshop-layout'))window.addEventListener('keydown',runShortcut,true);
  return ()=>{
   layout.removeEventListener('workshop-open-clinic',openClinic);
   window.removeEventListener('keydown',runShortcut,true);
  };
 },[]);
 return <Context.Provider value={{select,reportVisible:compact&&view==='report',mode,setMode}}>
  <div ref={container} className={className} data-workspace-view={view} data-practice={practice}>
   <div className="workspace-view-switch" role="group" aria-label="工作台视图">
    {views.filter(([id])=>showReport||id!=='report').map(([id,icon,title])=><button type="button" key={id} aria-pressed={view===id} onClick={()=>select(id)}><span aria-hidden="true">{icon}</span> {title}</button>)}
   </div>{children}
  </div>
 </Context.Provider>;
}
