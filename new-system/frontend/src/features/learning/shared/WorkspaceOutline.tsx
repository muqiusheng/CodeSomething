import {useEffect,useId,useRef,useState,type ReactNode} from 'react';
import {Check,ChevronDown,PanelLeftClose,PanelLeftOpen} from 'lucide-react';
import {Link} from 'react-router-dom';
import {localState} from '../../../api/browser-state.mjs';

type OutlineEntry = {id:string;title:string;done:boolean;group?:string};
export type OutlineItem = OutlineEntry & ({href:string;onSelect?:never;disabled?:never}|{href?:never;onSelect:()=>void;disabled?:boolean});
const wideQuery='(min-width: 1280px)';

export function WorkspaceOutline({items,current,children,formalProgress,showProgress=true}:{items:OutlineItem[];current:string;children:ReactNode;formalProgress?:{completed:number;total:number};showProgress?:boolean}){
 const [wide,setWide]=useState(()=>matchMedia(wideQuery).matches);
 const [preferences,setPreferences]=useState(()=>({
  wide:localState.getItem('cs-workshop-outline-wide')!=='false',
  medium:localState.getItem('cs-workshop-outline-medium')==='true',
 }));
 const [drawer,setDrawer]=useState(false);
 const listId=useId();
 const list=useRef<HTMLElement>(null);
 const bucket=wide?'wide':'medium';
 const expanded=preferences[bucket];
 const count=formalProgress?.completed??items.filter(item=>item.done).length;
 const total=formalProgress?.total??items.length;
 const active=items.find(item=>item.id===current);
 useEffect(()=>{
  const media=matchMedia(wideQuery);
  function update(){setWide(media.matches)}
  media.addEventListener('change',update);
  return ()=>media.removeEventListener('change',update);
 },[]);
 useEffect(()=>{setDrawer(false)},[current]);
 useEffect(()=>{
  const nav=list.current;
  const selected=nav?.querySelector('[aria-current=step]');
  if(!nav||!selected||!nav.clientHeight)return;
  const bounds=nav.getBoundingClientRect(),target=selected.getBoundingClientRect();
  if(target.top<bounds.top)nav.scrollTop+=target.top-bounds.top;
  if(target.bottom>bounds.bottom)nav.scrollTop+=target.bottom-bounds.bottom;
 },[current,drawer,expanded]);
 function toggle(){
  setPreferences({...preferences,[bucket]:!expanded});
  localState.setItem('cs-workshop-outline-'+bucket,String(!expanded));
 }
 if(!items.length)return children;
 return <div className="workshop-frame" data-tour-ready="explore-workbench" data-outline-expanded={expanded} data-drawer-open={drawer}>
  <aside className="workshop-outline" data-tour="explore-outline" aria-label="章节与关卡">
   <div className="workshop-outline-heading">
    <span>章节与关卡</span>
    <button type="button" className="btn btn-ghost school-directory-toggle" aria-label={expanded?'收起章节目录':'展开章节目录'}
     title={expanded?'收起章节目录':'展开章节目录'} aria-expanded={expanded} aria-controls={listId} onClick={toggle}>
     {expanded?<PanelLeftClose size={18} aria-hidden="true"/>:<PanelLeftOpen size={18} aria-hidden="true"/>}
    </button>
   </div>
   <button type="button" className="workshop-outline-drawer button secondary" aria-expanded={drawer} aria-controls={listId} onClick={()=>setDrawer(!drawer)}>
    <span>章节目录{active&&' · '+active.title}</span><ChevronDown size={16} aria-hidden="true"/>
   </button>
   <nav ref={list} id={listId} className="workshop-outline-list" aria-label="章节目录">
    {showProgress&&<div className="workshop-outline-progress">
     <span role="status">{formalProgress?'正式关卡':'已通关'} {count} / {total}</span>
     <progress className="progress progress-success" aria-label="本站进度" max={total} value={count}/>
    </div>}
    <ol role="list">{items.map((item,index)=>{
     const state={
      'aria-current':current===item.id?'step' as const:undefined,
      'aria-label':index+1+' '+item.title+(item.done&&!formalProgress?'，已通关':''),
      'data-done':item.done&&!formalProgress,
      title:item.title,
     };
     const label=<><span className="workshop-outline-number" aria-hidden="true">{item.done&&!formalProgress?<Check size={15}/>:index+1}</span>
      <span className="workshop-outline-label">{item.title}</span></>;
     return <li key={item.id}>
      {item.group&&item.group!==items[index-1]?.group&&<p className="workshop-outline-group">{item.group}{formalProgress&&item.done&&<span> · 已通关</span>}</p>}
      {item.href!==undefined?<Link {...state} to={item.href} onClick={()=>setDrawer(false)}>{label}</Link>:
       <button {...state} type="button" disabled={item.disabled} onClick={()=>{item.onSelect();setDrawer(false)}}>{label}</button>}
     </li>;
    })}</ol>
   </nav>
  </aside>
  {children}
 </div>;
}
