import {useState} from 'react';
import {Circle, CircleAlert, CircleCheck, Globe, Activity, ArrowRight, Layers} from 'lucide-react';
import {previewResponses,type PreviewResponse} from './report-responses';

type Props={policy:string;assertions:{name:string;actual:string;passed:boolean}[];stale?:boolean};

function ResponseFields({values}:{values:Record<string,unknown>}){
 return <dl className="mini-web-fields">{Object.entries(values).map(([key,val])=>
  <div key={key}><dt>{key}</dt><dd>{typeof val==='string'?val:JSON.stringify(val)}</dd></div>)}</dl>;
}

function EchoPreview({request,item}:{request:string;item:Record<string,unknown>}){
 const [method,address]=request.split(' ');
 const url=new URL(address,'https://preview.invalid');
 const entries=Object.fromEntries(url.searchParams);
 const id=url.pathname.match(/^\/api\/echo\/([^/]+)$/)?.[1];
 if(id)entries.id=id;
 return <div className="mini-web-echo">
  <section><h3>网页请求</h3><code>{method} {url.pathname}</code>
   {Object.keys(entries).length>0?<ResponseFields values={entries}/>:<p>本次报告记录了请求地址。</p>}
  </section>
  <ArrowRight size={17} aria-hidden="true"/>
  <section><h3>后台回显</h3><ResponseFields values={item}/></section>
 </div>;
}

function PreviewBody({response,taskProject}:{response:PreviewResponse;taskProject:boolean}){
 let data:unknown;
 try{if(response.body!==undefined)data=JSON.parse(response.body)}catch{/* Plain text remains readable. */}
 const item=data&&typeof data==='object'&&!Array.isArray(data)?data as Record<string,unknown>:null;
 if(response.status===204&&response.body==='')return <p>操作成功，接口按约定返回空正文。</p>;
 if(response.status===400){
  return <div className="mini-web-message"><CircleAlert aria-hidden="true"/><div><h3>请检查输入</h3>{response.body&&<p>{typeof item?.message==='string'?item.message:response.body}</p>}</div></div>;
 }
 if(response.status===404){
  return <div className="mini-web-message"><CircleAlert aria-hidden="true"/><div><h3>{response.request.includes('/api/tasks')?'找不到该任务':response.request.includes('/api/bookmarks')?'找不到该书签':'找不到这个地址'}</h3>{response.body&&<p>{typeof item?.message==='string'?item.message:response.body}</p>}</div></div>;
 }
 const address=response.request.split(' ')[1]??'';
 if(address==='/api/health'&&item){
  const healthy=response.status===200&&item.status==='ok';
  const Icon=healthy?Activity:CircleAlert;
  return <article className="mini-web-health" data-healthy={healthy}>
   <Icon size={22} aria-hidden="true"/>
   <div><h3>{healthy?'服务运行中':'健康检查待核对'}</h3><p>{healthy?'健康接口已响应。':'查看本次服务返回的健康状态。'}</p>
    <ResponseFields values={item}/>
   </div>
  </article>;
 }
 if(address.startsWith('/api/echo')&&item)return <EchoPreview request={response.request} item={item}/>;
 if(address==='/api/layers'&&typeof item?.title==='string')return <article className="mini-web-task">
  <Layers size={22} aria-hidden="true"/><div><p>任务服务</p><h3>{item.title}</h3></div>
 </article>;
 if(response.body===undefined)return <p>此报告只记录了状态码。</p>;
 if(response.body==='')return <p>响应正文为空。</p>;
 if(data===undefined||response.contentType.startsWith('text/plain')){
  return <p className="mini-web-text">{response.body}</p>;
 }
 const rows=Array.isArray(data)?data:Array.isArray(item?.items)?item.items:[data];
 const page=Array.isArray(item?.items)&&typeof item.page==='number'&&typeof item.size==='number'&&typeof item.total==='number'
  ?<p className="mini-web-page">第 {item.page+1} 页 · 每页 {item.size} 条 · 筛选结果共 {item.total} 条 · 本页 {rows.length} 条</p>:null;
 if(rows.length===0)return <>{page}<p>接口返回了空列表。</p></>;
 return <>{page}<div className="mini-web-cards">{rows.map((row,index)=>{
  if(row&&typeof row==='object'&&typeof row.title==='string'){
   const completed=typeof row.completed==='boolean'?row.completed:!taskProject&&'completed' in row?Boolean(row.completed):undefined;
   const archived=typeof row.archived==='boolean'?row.archived:undefined;
   const saved=typeof row.saved==='boolean'?row.saved:undefined;
   const Icon=completed||saved?CircleCheck:Circle;
   const state=completed!==undefined?(completed?'已完成':'待完成'):archived!==undefined?(archived?'已归档':'未归档'):saved!==undefined?(saved?'已收藏':'未收藏'):'接口记录';
   return <article className="mini-web-task" key={index}>
    <Icon size={22} aria-hidden="true"/>
    <div><h3>{completed?<s>{row.title}</s>:row.title}</h3>
     <p>{['string','number'].includes(typeof row.id)&&<>编号 {String(row.id)} · </>}{state}</p>
     {taskProject&&(['completed','saved'] as const).filter(field=>field in row&&typeof row[field]!=='boolean').map(field=><p key={field} className="mini-web-type-note"><code>{field}</code> 收到 <code>{JSON.stringify(row[field])}</code>，状态字段应为布尔值。</p>)}
     {!taskProject&&typeof row.completed==='string'&&<p className="mini-web-type-note"><code>completed</code> 收到的是字符串 <code>{JSON.stringify(row.completed)}</code>。{completed?'网页把非空字符串当成真，所以勾成了已完成。':'网页把空字符串当成假。'}请让 Java 返回布尔值 <code>true</code> 或 <code>false</code>。</p>}
    </div>
   </article>;
  }
  if(row&&typeof row==='object')return <ResponseFields key={index} values={row}/>;
  return <p key={index}>{String(row)}</p>;
 })}</div></>;
}

export function MiniWebPreview({policy,assertions,stale}:Props){
 const responses=previewResponses(policy,assertions);
 const [selected,select]=useState(0);
 if(!responses.length)return null;
 const index=Math.min(selected,responses.length-1);
 const response=responses[index];
 const json=response.contentType.includes('json')||/^[\s]*[\[{]/.test(response.body??'');
 return <section className="run-experience mini-web-preview" aria-label="我的迷你网页预览">
  <header><div><Globe size={18} aria-hidden="true"/><h2>我的迷你网页预览</h2></div><span>{stale?'上次运行快照':'本次真实运行'}</span></header>
  {responses.length>1&&<div className="experience-requests" role="group" aria-label="查看实际请求">{responses.map((item,i)=><button key={item.request+i} type="button" aria-pressed={i===index} onClick={()=>select(i)}>{item.label||item.request}</button>)}</div>}
  <div className="mini-web-window">
   <div className="mini-web-address"><Globe size={15} aria-hidden="true"/><code>{response.request}</code><span data-success={response.status<400}>HTTP {response.status}</span></div>
   <div className="mini-web-body" aria-live="polite"><PreviewBody response={response} taskProject={policy.startsWith('a-')}/></div>
  </div>
  {response.body!==undefined&&<details key={index}><summary>{json?'对照原始 JSON':'对照原始响应'}</summary><pre tabIndex={0} role="region" aria-label="原始响应正文">{response.body||'空正文'}</pre></details>}
 </section>;
}
