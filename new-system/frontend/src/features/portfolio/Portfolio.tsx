import {DifficultyBadge} from '../../components/shared/DifficultyBadge';
import {TaskLink} from '../../components/layout/NewTabLink';
import {useCallback,useEffect,useRef,useState} from 'react';
import {Link,useLocation,useNavigate,useParams,useSearchParams} from 'react-router-dom';
import {ArrowRight} from 'lucide-react';
import {refreshLearning,type CheckReport} from '../../api/learning-api';
import {localState} from '../../api/browser-state.mjs';
import {useScopedRead} from '../../hooks/useScopedRead';
import {PageSkeleton} from '../../components/shared/LoadingState';
import {Modal} from '../../components/ui/modal';
import {LearningBookmark} from '../bookmarks/BookmarkButton';
import {keepJourney,lessonById,lessonHref} from '../learning/journey/catalog';
import {WorkspaceOutline} from '../learning/shared/WorkspaceOutline';
import {WorkspaceLayout} from '../learning/shared/WorkspaceLayout';
import {WorkspaceTaskPane} from '../learning/shared/WorkspaceTaskPane';
import {WorkspaceDivider} from '../learning/shared/WorkspaceDivider';
import {active} from '../../api/projects-api';
import {findTemplate,portfolioTemplates,templateDesign} from './portfolio-workshop';
import {designPrompts,parseDesign,serializeDesign} from './portfolio-design';
import {PortfolioPractice,PortfolioArchive,PortfolioCode} from './PortfolioSteps';
import {ProjectCardExport} from './ProjectCardExport';
import {portfolioProjectCard} from './project-card';
import {portfolioRequest} from './portfolio-api';
import '../../styles/project-studio.css';
import '../../styles/portfolio.css';

export type Job={design_revision:number;id:string;phase:string;digest:string;status:string;report:CheckReport|null;created_at:string};
type Explanation={id:string;check_id:string;digest:string;help:string;payload:Record<string,string>;created_at:string};
type Visit={id:string;observation:string;next_action:string;snapshot:{profileSnapshotId:string;reviewCount:number;learningCursor:unknown[];delayed:boolean;verdict:string};created_at:string};
export type Work={route:string;step:string;id:string;theme:string;ruleVersion:string;design:string;revision:number;createdAt:string;state:string;independence:string;contract:string;transfer:string|null;checks:Job[];explanations:Explanation[];visits:Visit[];prerequisites:{title:string;route:string}[]};
export type Action=(fn:()=>Promise<void>)=>Promise<void>;
export type Mutate=(path:string,body:unknown)=>Promise<Work>;
export type Phase='core'|'transfer';
export const stateName:Record<string,string>={draft:'设计草稿','in-progress':'正在实践','evidence-ready':'工程证据齐备'};

const milestones=[
 {id:'blueprint',step:'design',title:'定边界与画蓝图'},
 {id:'skeleton',step:'practice',title:'搭骨架与第一条接口'},
 {id:'core',step:'practice',title:'核心业务与防超卖'},
 {id:'integrate',step:'explain',title:'接上网页与陌生改动'},
 {id:'archive',step:'archive',title:'讲清作品与导出档案'},
] as const;
type Milestone=typeof milestones[number]['id'];
const running=(job:Job)=>active(job.status)||job.status==='cancelling';

function readLocal(key:string){
 try{return JSON.parse(localState.getItem(key)||'null')}catch{return null;}
}
function writeLocal(key:string,value:unknown){
 try{localState.setItem(key,JSON.stringify(value));return true;}catch{return false;}
}

export function Portfolio(){
 const {id}=useParams();
 const navigate=useNavigate();
 const [search]=useSearchParams();
 const lesson=lessonById.get(search.get('journey')||'');
 const journeyLesson=lesson?.courseId==='portfolio'?lesson:undefined;
 const withLesson=(path:string)=>journeyLesson?path+'?'+keepJourney(search,{step:search.get('step')||'design'}):path;
 const [error,setError]=useState('');
 const [notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 const readList=useCallback(()=>portfolioRequest<Work[]>(''),[]);
 const readWork=useCallback(()=>portfolioRequest<Work>('/'+id),[id]);
 const {data:works,error:listError,reload:reloadList}=useScopedRead(id?null:'/portfolio',readList,{persist:true});
 const {data:work,error:workError,reload,setData:setWork}=useScopedRead(id?'/portfolio/'+id:null,readWork,{persist:true});
 const readError=workError||listError;

 useEffect(()=>{
  if(!work?.checks.some(running)||busy)return;
  const timer=window.setInterval(()=>void reload(),1500);
  return ()=>window.clearInterval(timer);
 },[work,reload,busy]);

 const mutate:Mutate=async(path,body)=>{
  const next=await portfolioRequest<Work>('/'+id+path,body);
  setWork(next);
  refreshLearning('portfolio');
  return next;
 };

 const action:Action=async fn=>{
  if(lock.current)return;
  lock.current=true;
  setBusy(true);
  setError('');
  setNotice('');
  try{await fn()}catch(failure){setError(failure instanceof Error?failure.message:'操作失败，请重试。')}
  finally{lock.current=false;setBusy(false);}
 };

 return <div className={'page project-studio portfolio-workspace'+(id?' boot-learning':'')}>
  <header className="portfolio-page-header">
   <h1>{id?work?.theme??'作品工坊':'独立作品 C · 手把手作品工坊'}</h1>
   <div className="portfolio-header-actions">
    {work&&<LearningBookmark title={work.theme} source="独立作品" href={work.route}/>}
    {work&&<ProjectCardExport key={work.id} markdown={portfolioProjectCard(work)}/>}
    {id&&<Link className="button secondary" to={withLesson('/portfolio')}>全部作品</Link>}
    {journeyLesson&&<Link className="button secondary" to={lessonHref(journeyLesson.id)}>返回第 {journeyLesson.number} 节 · {journeyLesson.title}</Link>}
   </div>
  </header>
  <div role="alert" className={error||readError?'studio-error':''}>{error||readError}
   {readError&&<button className="button secondary" onClick={()=>void (id?reload():reloadList())}>重新加载</button>}
  </div>
  <div role="status" aria-live="polite">{busy?'正在处理…':notice}</div>
  {!id&&<PortfolioStart works={works} loading={!readError&&!works} busy={busy} create={(theme,templateId,key)=>action(async()=>{
   const next=await portfolioRequest<Work>('',{theme,domain:'reservation',idempotencyKey:key});
   writeLocal('cs-portfolio-template-'+next.id,templateId);
   refreshLearning('portfolio');
   navigate(withLesson('/portfolio/'+next.id),{state:{templateId}});
  })}/>}
  {id&&!work&&!readError&&<PageSkeleton variant="course" label="正在读取作品…"/>}
  {work&&<WorkEditor key={work.id} work={work} busy={busy} action={action} mutate={mutate} notice={setNotice}/>}
 </div>;
}

function PortfolioStart({works,loading,busy,create}:{works?:Work[]|null;loading:boolean;busy:boolean;create:(theme:string,templateId:string,key:string)=>Promise<void>}){
 const [templateId,setTemplateId]=useState<string>(portfolioTemplates[0].id);
 const [theme,setTheme]=useState<string>(portfolioTemplates[0].title);
 const creationKey=useRef(crypto.randomUUID());
 return <>
  <p className="studio-intro">选一个有限资源题材，从画蓝图开始，亲手做出可运行、可演示的网站。</p>
  <form className="portfolio-start" onSubmit={event=>{event.preventDefault();void create(theme.trim(),templateId,creationKey.current);}}>
   <fieldset disabled={busy}>
    <legend>选择起步模板</legend>
    <div className="portfolio-templates">{portfolioTemplates.map(template=><label className="portfolio-template" key={template.id}>
     <span className="portfolio-template-heading"><input type="radio" name="portfolio-template" checked={template.id===templateId} onChange={()=>{
      setTemplateId(template.id);setTheme(template.title);creationKey.current=crypto.randomUUID();
     }}/><strong>{template.title}</strong></span>
     <span className="portfolio-template-meta"><DifficultyBadge level="综合"/><small>{template.label}</small></span><span>{template.features}</span><small>{template.tables}</small>
    </label>)}</div>
    <div className="portfolio-create-row"><label>作品题材<input className="input" required minLength={2} maxLength={80} value={theme} onChange={event=>{
     setTheme(event.target.value);creationKey.current=crypto.randomUUID();
    }}/></label><button className="button primary">创建作品并打开工坊 <ArrowRight size={16} aria-hidden="true"/></button></div>
   </fieldset>
  </form>
  <section className="portfolio-work-list" aria-labelledby="portfolio-archive-title"><h2 id="portfolio-archive-title">我的作品档案</h2>
   {loading?<PageSkeleton variant="cards" label="正在读取作品…"/>:works?.length===0?<p className="portfolio-no-works">还没有作品。</p>:works?.map(work=>{
    const entryRoute=work.state==='draft'?`/portfolio/${work.id}?step=design&milestone=blueprint`:work.route;
    return <TaskLink className="studio-history-row" to={entryRoute} key={work.id}>
     <span><strong>{work.theme}</strong><small className="portfolio-row-detail">{work.checks.length} 次检查 · {work.visits.length} 次复盘</small></span>
     <span>{stateName[work.state]}<ArrowRight size={15} aria-hidden="true"/></span>
    </TaskLink>;
   })}
  </section>
 </>;
}

function WorkEditor({work,busy,action,mutate,notice}:{work:Work;busy:boolean;action:Action;mutate:Mutate;notice:(message:string)=>void}){
 const [search,setSearch]=useSearchParams();
 const location=useLocation();
 const positionQueue=useRef(Promise.resolve());
 const currentRevision=(job?:Job)=>job?.design_revision===work.revision;
 const core=work.checks.filter(job=>job.phase==='core').at(-1);
 const transfer=work.checks.filter(job=>job.phase==='transfer').at(-1);
 const corePassed=currentRevision(core)&&core?.status==='passed';
 const transferPassed=currentRevision(transfer)&&transfer?.status==='passed';
 const skeletonDone=corePassed||Boolean(currentRevision(core)&&core?.report?.assertions.some(item=>item.name==='应用可启动'&&item.passed)&&core.report.assertions.some(item=>item.name==='初始资源与容量'&&item.passed));
 const done=[Boolean(work.design.trim()),skeletonDone,corePassed,transferPassed,work.state==='evidence-ready'&&work.visits.length>0];
 const forceDraftBlueprint=work.state==='draft'&&!work.design.trim()&&!search.get('milestone');
 const step=forceDraftBlueprint?'design':(search.get('step')||(work.state==='draft'?'design':work.step));
 const savedPractice=readLocal('cs-portfolio-practice-'+work.id);
 const current=milestones.find(item=>item.id===search.get('milestone')&&item.step===step)?.id
  ??(search.get('journey')==='71'?'integrate':search.get('journey')==='72'?'archive':forceDraftBlueprint?'blueprint':step==='practice'?(savedPractice==='core'||skeletonDone?'core':'skeleton'):step==='explain'?'integrate':step==='archive'?'archive':'blueprint');
 const [phase,setPhase]=useState<Phase>(current==='integrate'&&work.transfer?'transfer':'core');
 const template=findTemplate(location.state?.templateId??readLocal('cs-portfolio-template-'+work.id),work.theme);
 const [rulesOpen,setRulesOpen]=useState(false);

 function select(id:Milestone){
  const target=milestones.find(item=>item.id===id)!;
  if(target.step==='practice')writeLocal('cs-portfolio-practice-'+work.id,id);
  if(id==='skeleton'||id==='core')setPhase('core');
  if(id==='integrate'&&work.transfer)setPhase('transfer');
  setSearch(keepJourney(search,{step:target.step,milestone:id}),{replace:true});
  positionQueue.current=positionQueue.current.then(async()=>{
   await portfolioRequest('/'+work.id+'/position',{step:target.step});
   refreshLearning('portfolio');
  }).catch(()=>notice('续学位置保存失败，可重新选择该里程碑。'));
 }

 return <>
  <div className="portfolio-overview">
   <span className="portfolio-status-pill" data-state={work.state}>{stateName[work.state]||work.state}</span>
   <span className="portfolio-status-pill">{work.independence}</span>
   {work.prerequisites.length>0&&<div className="portfolio-prereqs">
    <span>前置参考：</span>
    {work.prerequisites.map(item=><Link key={item.route} to={item.route}>{item.title}</Link>)}
   </div>}
  </div>
  <WorkspaceOutline current={current} items={milestones.map((item,index)=>({id:item.id,title:item.title,done:done[index],onSelect:()=>select(item.id)}))}>
   <WorkspaceLayout className="boot-content workshop-layout portfolio-grid" showReport={false}>
    <WorkspaceTaskPane className="project-workshop-pane portfolio-task" foldable={false}>
     {current==='blueprint'&&<Blueprint work={work} template={template} busy={busy} action={action} mutate={mutate} notice={notice} onOpenRules={()=>setRulesOpen(true)}/>}
     {(current==='skeleton'||current==='core'||current==='integrate')&&<PortfolioPractice milestone={current} work={work}
      template={template} busy={busy} action={action} mutate={mutate} corePassed={corePassed} selectPhase={setPhase} notice={notice} onOpenRules={()=>setRulesOpen(true)}/>}
     {current==='archive'&&<PortfolioArchive work={work} template={template} transfer={transferPassed?transfer:undefined} busy={busy} action={action} mutate={mutate} notice={notice}/>}
    </WorkspaceTaskPane>
    <WorkspaceDivider/>
    <div className="boot-workspace-panel project-workshop-pane portfolio-code">
     <PortfolioCode work={work} phase={phase} setPhase={setPhase} busy={busy} action={action} mutate={mutate} notice={notice}/>
    </div>
   </WorkspaceLayout>
  </WorkspaceOutline>
  <Modal open={rulesOpen} onOpenChange={setRulesOpen} title="平台评价规则" description="查看核心功能检查、陌生改动与作品复盘的验收标准。" className="workspace-tools-modal">
   <section className="workspace-tool-card">
    <h3>当前作品评价契约</h3>
    <p className="portfolio-contract">{work.contract || '核心检查需覆盖应用可启动、初始资源与容量、认证登录、并发防超卖与本人取消恢复余量；陌生改动需在原有工程上实现批量事务与回归验证。'}</p>
   </section>
  </Modal>
 </>;
}

function Blueprint({work,template,busy,action,mutate,notice,onOpenRules}:{work:Work;template:ReturnType<typeof findTemplate>;busy:boolean;action:Action;mutate:Mutate;notice:(message:string)=>void;onOpenRules:()=>void}){
 const key='cs-portfolio-draft-'+work.id;
 const [draft]=useState(()=>{
  const saved=readLocal(key);
  if(typeof saved?.design==='string'&&Number.isInteger(saved.revision))return saved as {design:string;revision:number};
  return {design:work.design,revision:work.revision};
 });
 const [fields,setFields]=useState(()=>parseDesign(draft.design));
 const [revision,setRevision]=useState(draft.revision);
 const markdown=serializeDesign(fields);
 const dirty=markdown!==work.design;
 const stale=revision!==work.revision;
 useEffect(()=>{
  if(!writeLocal(key,{design:markdown,revision}))notice('浏览器无法保留设计草稿，请先保存设计。');
 },[key,markdown,revision,notice]);

 return <section className="portfolio-step portfolio-blueprint">
  <header><h2>定边界与画蓝图</h2><p>先定一条能做完的业务主线，再列出用到的表和接口。</p></header>
  <div className="portfolio-blueprint-tools">
   <button className="button secondary" type="button" disabled={busy} onClick={()=>{
    if(designPrompts.some(({key})=>fields[key])&&!window.confirm('用推荐示例替换当前四块设计内容？'))return;
    setFields({...templateDesign(template),legacy:fields.legacy});
   }}>填入推荐起步模板</button><small>{template.title}</small>
  </div>
  <form className="portfolio-step" onSubmit={event=>{event.preventDefault();void action(async()=>{
   const next=await mutate('/design',{design:markdown,revision});
   setFields(parseDesign(next.design));setRevision(next.revision);notice('设计已保存。');
  });}}>
   <div className="portfolio-design-fields">{designPrompts.map(({key,title,hint},index)=><label className="portfolio-design-card" key={key}>
    <strong>{index+1}. {title}</strong><small>{hint}</small>
    <textarea className="textarea" disabled={busy} value={fields[key]} onChange={event=>setFields({...fields,[key]:event.target.value})}/>
   </label>)}</div>
   {fields.legacy!==''&&<label className="portfolio-design-card"><strong>旧版设计笔记</strong><small>原文完整保留，可在这里继续编辑。</small>
    <textarea className="textarea" disabled={busy} value={fields.legacy} onChange={event=>setFields({...fields,legacy:event.target.value})}/></label>}
   {stale&&<p role="alert">服务端有新版本。可读取最新设计，或核对后将当前草稿合并到新版本。</p>}
   <div className="studio-actions">
    <button className="button primary" disabled={busy||!dirty||stale||!markdown.trim()||markdown.length>12000}>保存设计</button>
    {stale&&<><button type="button" className="button secondary" disabled={busy} onClick={()=>{if(window.confirm('用服务端设计替换当前草稿？')){setFields(parseDesign(work.design));setRevision(work.revision);}}}>读取已保存设计</button>
     <button type="button" className="button secondary" disabled={busy} onClick={()=>{if(window.confirm('确认已核对最新设计，并将当前草稿用于下一次保存？'))setRevision(work.revision);}}>保留当前草稿</button></>}
   </div>
   <small>{dirty?'有未提交的草稿':'已同步'} · 版本 {revision} · {markdown.length} / 12000 字符</small>
  </form>
  <div className="portfolio-rule-bar">
   <button type="button" className="button secondary" onClick={onOpenRules}>查看平台评价规则</button>
  </div>
 </section>;
}
