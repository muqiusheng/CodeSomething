import {useEffect,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {Download} from 'lucide-react';
import {ProjectFileEditor} from '../../components/code/ProjectFileEditor';
import {localState} from '../../api/browser-state.mjs';
import {active,statuses} from '../../api/projects-api';
import {RunExperience} from '../learning/shared/RunExperience';
import {useWorkspaceView} from '../learning/shared/WorkspaceLayout';
import type {Action,Job,Mutate,Phase,Work} from './Portfolio';
import {portfolioRequest} from './portfolio-api';
import {coreInstructions,explanationPromptsFor,skeletonInstructions,type PortfolioTemplate} from './portfolio-workshop';

type Actions={work:Work;busy:boolean;action:Action;mutate:Mutate;notice:(message:string)=>void};
type Preview={id:string;digest:string;phase:string;files:{path:string;bytes:number}[]};
const date=(value:string)=>new Date(value).toLocaleString('zh-CN');
const reportStatuses:Record<string,string>={...statuses,cleanup_failed:'隔离资源清理失败',interrupted:'服务中断，请重新提交',cancelling:'正在停止'};
const helpNames={none:'自述未使用帮助',concept:'使用概念或定位帮助',example:'使用示例或答案帮助'};
const running=(job:Job)=>active(job.status)||job.status==='cancelling';
const emptyFiles:Record<string,string>={};

export function PortfolioPractice({work,milestone,template,busy,action,mutate,corePassed,selectPhase,notice,onOpenRules}:Actions&{
 milestone:'skeleton'|'core'|'integrate'; template:PortfolioTemplate; corePassed:boolean;selectPhase:(phase:Phase)=>void;onOpenRules:()=>void;
}){
 const view=useWorkspaceView();
 function goToCheck(phase:Phase){
  selectPhase(phase);
  view?.select('code');
  requestAnimationFrame(()=>document.querySelector<HTMLSelectElement>('#portfolio-check-phase')?.focus());
 }
 return <section className="portfolio-step">
  {milestone==='integrate'?<>
   <header><h2>接上网页与陌生改动</h2><p>先让真实网页跑通{template.actionVerb}业务，再用同一份工程完成一项扩展需求。</p></header>
   <ol className="portfolio-instructions">
    <li><strong>把自己的网页放进同一个项目</strong><p>在 <code>src/main/resources/static/index.html</code> 保留你的标题、表单和列表，用 <code>http://localhost:8080/</code> 打开页面。可从<Link to="/learn/web-basics">极简网页草稿</Link>取回代码。</p></li>
    <li><strong>先登录，再发业务请求</strong><p>提交登录表单到 <code>POST /api/auth/login</code>。把返回的 token 暂存到当前页面变量，后续 fetch 带上 <code>Authorization: Bearer</code> 请求头。</p></li>
    <li><strong>让列表与{template.stockNoun}一起更新</strong><p>先用 <code>GET /api/resources</code> 显示{template.resource}{template.stockNoun}。{template.actionVerb}成功后，重读{template.resource}列表和自己的{template.record}。{template.cancelVerb}拿到 204 时直接刷新列表，让 400、401、409 的 message 显示在表单旁。</p></li>
    <li><strong>用两位测试用户验证网页</strong><p>从页面实际登录、{template.actionVerb}和{template.cancelVerb}，换用户确认看不到他人的{template.record}。浏览器网络面板能看到请求方法、状态码和响应；先核对这里，再查 Java 或 MySQL。</p></li>
   </ol>
   <section className="portfolio-step">
    <h3>陌生改动 · {template.batchLabel}</h3>
    {!work.transfer?<><p>前置条件：需先通过当前设计版本的「核心业务检查」，才能领取本阶段的陌生改动需求。</p>
     <button className="button primary" disabled={busy||!corePassed} onClick={()=>void action(async()=>{
      await mutate('/transfer',{});goToCheck('transfer');notice('新需求已领取。');
     })}>领取陌生改动</button></>:<>
     <p>{work.transfer}</p>
     <ol><li>画出一批输入对应的{template.resource}和总数量，特别核对同一{template.resource}出现两次时的累计{template.stockNoun}。</li><li>在现有控制器增加批量入口，服务层用一个事务处理整批{template.actionVerb}。先跑「{template.batchFailExample}」的失败测试，再验证{template.stockNoun}和{template.record}都保持原值。</li><li>把原有登录、单笔{template.actionVerb}和重复{template.cancelVerb}各跑一次，再提交陌生改动回归。</li></ol>
     <button className="button secondary" onClick={()=>goToCheck('transfer')}>切到陌生改动检查</button>
    </>}
   </section>
  </>:<>
   <header><h2>{milestone==='skeleton'?'搭骨架与第一条接口':'核心业务与防超卖'}</h2>
    <p>{milestone==='skeleton'?`先启动应用，再登录并从 MySQL 读出两条${template.resource}。`:`沿用刚才的工程，加上${template.actionVerb}、${template.cancelVerb}释放${template.stockNoun}和失败回滚。`}</p></header>
   <ol className="portfolio-instructions">{(milestone==='skeleton'?skeletonInstructions(template):coreInstructions(template)).map(item=><li key={item.title}>
    <strong>{item.title}</strong><code>{item.file}</code><p>{item.instruction}</p>
    <p><b>预期</b> {item.expected}</p><p><b>常见坑</b> {item.pitfall}</p>
   </li>)}</ol>
   <button className="button secondary" onClick={()=>goToCheck('core')}>切到核心业务检查</button>
  </>}
  <div className="portfolio-rule-bar">
   <button type="button" className="button secondary" onClick={onOpenRules}>查看平台评价规则</button>
  </div>
 </section>;
}

export function PortfolioCode({work,phase,setPhase,busy,action,mutate,notice}:Actions&{phase:Phase;setPhase:(phase:Phase)=>void}){
 const key='cs-portfolio-source-'+work.id;
 const [drafts,setDrafts]=useState<Record<string,string>>(()=>{
  try{return JSON.parse(localState.getItem(key)||'{}')??{};}catch{return {};}
 });
 const [starter,setStarter]=useState<Record<string,string>>();
 const [starterError,setStarterError]=useState('');
 const [retry,setRetry]=useState(0);
 const [localFiles,setLocalFiles]=useState(emptyFiles);
 const [mode,setMode]=useState<'browser'|'local'>('browser');
 const [directory,setDirectory]=useState('');
 const [preview,setPreview]=useState<(Preview&{revision:number})|null>(null);
 const [reportOpen,setReportOpen]=useState(work.checks.some(running));
 const submission=useRef<{signature:string;key:string}|undefined>(undefined);
 const browserFiles=Object.keys(drafts).length?drafts:starter??emptyFiles;
 const files=mode==='browser'?browserFiles:localFiles;
 const blocked=busy||work.checks.some(running);
 const serverPreview=mode==='local'&&preview?.phase===phase&&preview.revision===work.revision?preview:null;

 useEffect(()=>{
  if(Object.keys(drafts).length)return;
  let live=true;
  setStarterError('');
  void portfolioRequest<Record<string,string>>('/starter').then(value=>{if(live)setStarter(value);}).catch(failure=>{
   if(live)setStarterError(failure instanceof Error?failure.message:'启动工程暂时不可读。');
  });
  return ()=>{live=false;};
 },[retry]);

 function edit(next:Record<string,string>){
  setPreview(null);
  if(mode==='local'){setLocalFiles(next);return;}
  setDrafts(next);
  try{localState.setItem(key,JSON.stringify(next));}catch{notice('浏览器无法保留代码草稿，请保存到本地目录。');}
 }
 async function run(){
  const captured=serverPreview??await portfolioRequest<Preview>('/'+work.id+'/source-previews',{files,phase});
  const signature=JSON.stringify([phase,work.revision,captured.digest]);
  if(submission.current?.signature!==signature)submission.current={signature,key:crypto.randomUUID()};
  await mutate('/checks',{previewId:captured.id,idempotencyKey:submission.current.key});
  submission.current=undefined;
  setPreview(null);setReportOpen(true);notice('当前快照已提交检查。');
 }

 return <div className="portfolio-code-stack">
  <header className="portfolio-code-header" data-tour="explore-code"><h2>工程代码</h2>
   <div className="workspace-source-modes" role="group" aria-label="代码来源">
    <button type="button" className="button" aria-pressed={mode==='browser'} disabled={busy} onClick={()=>{setMode('browser');setPreview(null);}}>网页直接写</button>
    <button type="button" className="button" aria-pressed={mode==='local'} disabled={busy} onClick={()=>{setMode('local');setPreview(null);}}>读取本地目录</button>
   </div>
  </header>
  {mode==='browser'&&!Object.keys(browserFiles).length?
   starterError?<div role="alert">{starterError} <button className="button secondary" onClick={()=>setRetry(value=>value+1)}>重试起步工程</button></div>:
    <p role="status">正在读取最小工程…</p>:
   <ProjectFileEditor key={mode} files={files} onChange={edit} allowCreate mode={mode}/>}
  {mode==='local'&&<details className="portfolio-server-directory"><summary>读取本机服务可访问的绝对目录</summary>
   <p>如果后端和工程都在这台电脑，可使用绝对路径预览。否则在上方选择本地工程目录。</p>
   <form onSubmit={event=>{event.preventDefault();void action(async()=>{
    const captured=await portfolioRequest<Preview>('/'+work.id+'/previews',{directory,phase});
    setPreview({...captured,revision:work.revision});notice('已捕获快照，请核对文件范围。');
   });}}>
    <label>工程绝对目录<input className="input" required spellCheck={false} value={directory} onChange={event=>{setDirectory(event.target.value);setPreview(null);}}/></label>
    <button className="button secondary" disabled={busy}>预览提交范围</button>
   </form>
   {serverPreview&&<div className="portfolio-preview"><strong>待检查快照</strong><p><code>{serverPreview.digest}</code></p><ul>{serverPreview.files.map(file=><li key={file.path}>{file.path} · {file.bytes} 字节</li>)}</ul></div>}
  </details>}
  <div className="portfolio-code-actions">
   <label htmlFor="portfolio-check-phase">检查阶段</label>
   <select className="select" id="portfolio-check-phase" value={phase} disabled={busy} onChange={event=>{setPhase(event.target.value as Phase);setPreview(null);}}>
    <option value="core">核心业务</option><option value="transfer" disabled={!work.transfer}>陌生改动回归</option>
   </select>
   <button className="button primary" data-workshop-run disabled={blocked||(!Object.keys(files).length&&!serverPreview)} onClick={()=>void action(run)}>运行并检查当前代码</button>
  </div>
  <details className="portfolio-reports" open={reportOpen} onToggle={event=>setReportOpen(event.currentTarget.open)}>
   <summary>检查结果与运行日志{work.checks.length>0&&' · '+work.checks.length+' 次'}</summary>
   {!work.checks.length&&<p>运行后会在这里显示编译、业务检查和日志。</p>}
   {[...work.checks].reverse().map((job,index)=><details key={job.id} open={index===0||undefined}>
    <summary>{job.phase==='core'?'核心业务':'陌生改动'} · {reportStatuses[job.status]||job.status} · {date(job.created_at)}</summary>
    <p>设计版本 {job.design_revision} · 快照 <code>{job.digest}</code></p>
    {job.design_revision!==work.revision&&<p>报告属于旧版设计。</p>}
    {running(job)&&<button className="button secondary" disabled={busy||job.status==='cancelling'} onClick={()=>void action(async()=>{
     await mutate('/checks/'+job.id+'/stop',{});notice('已请求停止，正在清理隔离资源。');
    })}>停止检查</button>}
    {job.report&&<>
     <RunExperience assertions={job.report.assertions} stale={index>0||job.design_revision!==work.revision}/>
     <ul className="portfolio-assertions">{job.report.assertions.map((assertion,index)=><li key={index}>
      <strong>{assertion.passed?'通过':'未通过'} · {assertion.name}</strong><p>预期 {assertion.expected}</p>
      <pre tabIndex={0} role="region" aria-label={assertion.name+'实际结果'}>{assertion.actual}</pre>
     </li>)}</ul>
     <details><summary>运行日志</summary><pre tabIndex={0} role="region" aria-label="检查运行日志">{job.report.log}</pre>
      <p>检查器 <code>{job.report.harnessDigest}</code></p></details>
    </>}
   </details>)}
  </details>
 </div>;
}

function downloadArchive(work:Work){
 const url=URL.createObjectURL(new Blob([JSON.stringify(work,null,2)],{type:'application/json'}));
 const anchor=document.createElement('a');
 anchor.href=url;
 anchor.download='作品档案.json';
 anchor.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function PortfolioArchive({work,template,transfer,busy,action,mutate,notice}:Actions&{template:PortfolioTemplate;transfer?:Job}){
 const explanation=work.explanations.find(item=>item.check_id===transfer?.id);
 const prompts=explanationPromptsFor(template);
 const [answers,setAnswers]=useState({flow:'',failure:'',tradeoff:'',deployment:''});
 const [help,setHelp]=useState<keyof typeof helpNames>('none');
 const [observation,setObservation]=useState('');
 const [nextAction,setNextAction]=useState('');
 return <section className="portfolio-step">
  <header><h2>讲清作品与导出档案</h2><p>结合「{template.title}」最新通过的陌生改动快照，用自己的话回答下面四题，整理成作品讲解记录。</p></header>
  <form className="portfolio-step" onSubmit={event=>{event.preventDefault();void action(async()=>{
   await mutate('/explanations',{checkId:transfer?.id,help,...answers});notice('讲解已保存。');
  });}}>
   {prompts.map(([key,title,tip],index)=><label className="portfolio-design-card" key={key}>
    <strong>{index+1}. {title}</strong><small>{tip}</small>
    {explanation?<span className="portfolio-answer">{explanation.payload[key]}</span>:
     <textarea className="textarea" name={key} disabled={busy} required minLength={20} maxLength={4000} value={answers[key]} onChange={event=>setAnswers({...answers,[key]:event.target.value})}/>}
   </label>)}
   {explanation?<p>{helpNames[explanation.help as keyof typeof helpNames]}</p>:<>
    <label>本次帮助声明<select className="select" value={help} onChange={event=>setHelp(event.target.value as keyof typeof helpNames)}>
     {Object.entries(helpNames).map(([key,label])=><option key={key} value={key}>{label}</option>)}
    </select></label>
    {!transfer&&<p className="portfolio-unlock-hint" role="status">前置解锁条件：需先在右侧通过当前设计版本的「陌生改动回归」检查，才能提交作品讲解。</p>}
    <button className="button primary" disabled={busy||!transfer}>保存讲解</button>
   </>}
  </form>
  <section className="portfolio-step">
   <h3>作品档案</h3>
   <button className="button secondary" onClick={()=>downloadArchive(work)}><Download size={15} aria-hidden="true"/>导出作品档案.json</button>
  </section>
  <details><summary>本机打包与运行说明</summary>
   <p>在自己的作品工程根目录打包并运行，配置环境变量连接独立 MySQL 库：</p>
   <pre tabIndex={0}>{'mvn -DskipTests package\njava -jar target/*.jar --server.port=8080'}</pre>
  </details>
  <section className="portfolio-step">
   <h3>作品复盘与交付总结</h3>
   <p>演示完作品后，记录真实运行观察和下一步完善计划，并可对照<Link to="/learn">续学</Link>、<Link to="/profile">学习画像</Link>与<Link to="/reviews?view=projects">复习</Link>巩固薄弱点。</p>
   <form className="portfolio-step" onSubmit={event=>{event.preventDefault();void action(async()=>{
    await mutate('/visits',{observation,nextAction});setObservation('');setNextAction('');notice('复盘总结已保存。');
   });}}>
    <label>演示与复盘记录<textarea className="textarea" placeholder="记录本次演示中接口响应、并发/回滚验证情况以及遇到的关键问题…" disabled={busy} required minLength={20} maxLength={4000} value={observation} onChange={event=>setObservation(event.target.value)}/></label>
    <label>后续迭代计划<textarea className="textarea" placeholder="例如：补充更多边界测试、优化页面提示或新增候补功能…" disabled={busy} required minLength={5} maxLength={2000} value={nextAction} onChange={event=>setNextAction(event.target.value)}/></label>
    {work.state!=='evidence-ready'&&<p className="portfolio-unlock-hint" role="status">前置解锁条件：完成「核心业务检查」「陌生改动回归」并提交上方「作品讲解」后，即可保存作品复盘总结。</p>}
    <button className="button secondary" disabled={busy||work.state!=='evidence-ready'}>保存复盘总结</button>
   </form>
   {[...work.visits].reverse().map(visit=><article className="portfolio-visit" key={visit.id}>
    <h4>{date(visit.created_at)} · {visit.snapshot.delayed?'间隔复盘':'作品复盘'}</h4>
    <p>{visit.observation}</p><p>后续迭代：{visit.next_action}</p>
    <p>关联复习 {visit.snapshot.reviewCount} 次 · 画像快照 <code>{visit.snapshot.profileSnapshotId}</code></p>
    <details><summary>记录时的学习位置</summary><pre tabIndex={0}>{JSON.stringify(visit.snapshot.learningCursor,null,2)}</pre></details>
    <p>{visit.snapshot.verdict}</p>
   </article>)}
  </section>
 </section>;
}
