import {DifficultyBadge} from '../../../components/shared/DifficultyBadge';
import {PracticeExpected,PracticeTarget} from '../shared/PracticeInstruction';
import {CodeXml} from 'lucide-react';
import {WorkspaceOutline} from '../shared/WorkspaceOutline';
import {WorkspaceLayout} from '../shared/WorkspaceLayout';
import {WorkspaceTaskPane} from '../shared/WorkspaceTaskPane';
import {WorkspaceDivider} from '../shared/WorkspaceDivider';
import {useEffect,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {CircleAlert,PanelTop} from 'lucide-react';
import {readWebProgress,saveWebProgress,webDraftOwner} from './draft';
import {useAuth} from '../../auth/AuthContext';
import {useTheme} from '../../../theme/theme';
import {taskWebsitePath} from '../boot/useTaskWebsiteChecklist';
import {CodeEditor} from '../../../components/code/CodeEditor';
import {WebsiteLens} from '../../projects/WebsiteLens';
import {lessons} from './lessons';
import {previewDocument} from './preview';
import '../../../styles/chapter-guidance.css';
import '../../../styles/web-basics.css';

export function WebBasics(){
 const {user,config}=useAuth();
 const owner=webDraftOwner(user?.userId,config?.enabled);
 return <Workshop key={owner} owner={owner}/>;
}

function Workshop({owner}:{owner:string}){
 const [params]=useSearchParams();
 const fromBridge=params.get('from')==='website';
 const [progress,setProgress]=useState(()=>readWebProgress(owner));
 const {drafts,passed,stage}=progress;
 const lesson=lessons[stage];
 const {resolved}=useTheme();
 const [missing,setMissing]=useState(false);
 const [run,setRun]=useState<{token:string;source:string}|null>(null);
 const [pending,setPending]=useState(false);
 const [message,setMessage]=useState('');
 const [status,setStatus]=useState<'passed'|'retry'>();
 const [storageError,setStorageError]=useState(false);
 const frame=useRef<HTMLIFrameElement>(null);
 const heading=useRef<HTMLHeadingElement>(null);
 const stageChanged=useRef(false);

 useEffect(()=>{
  try{saveWebProgress(owner,progress);setStorageError(false);}
  catch{setStorageError(true);}
 },[progress,owner]);

 useEffect(()=>{
  if (stageChanged.current) {
   stageChanged.current=false;
   const pane=document.querySelector<HTMLElement>('.web-basics-notes');
   if(pane)pane.scrollTop=0;
  }
 },[stage]);

 useEffect(()=>{
  if (!run || !pending) return;
  function receive(event:MessageEvent){
   if (event.source!==frame.current?.contentWindow || event.origin!=='null') return;
   const value=event.data;
   if (value?.type!=='web-basics-result' || value.token!==run?.token ||
    typeof value.passed!=='boolean' || typeof value.message!=='string') return;
   setPending(false);
   setStatus(value.passed?'passed':'retry');
   setMessage(value.message.slice(0,300));
   if (value.passed) setProgress(current=>({...current,passed:current.passed.map((done,i)=>i===stage||done)}));
  }
  window.addEventListener('message',receive);
  const timer=window.setTimeout(()=>{
   setPending(false);setStatus('retry');setMessage('预览没有回应。检查刚写的代码，再运行一次。');
  },5500);
  return ()=>{window.removeEventListener('message',receive);window.clearTimeout(timer);};
 },[run,pending,stage]);

 function syncTheme(){
  if (run) frame.current?.contentWindow?.postMessage({type:'web-basics-theme',token:run.token,theme:resolved},'*');
 }
 useEffect(syncTheme,[run,resolved]);

 function choose(index:number){
  if (index===stage) return;
  stageChanged.current=true;
  setProgress(current=>({...current,stage:index}));
  setRun(null);setPending(false);setMessage('');setStatus(undefined);setMissing(false);
 }
 function edit(value:string){
  setProgress(current=>({...current,drafts:current.drafts.map((draft,i)=>i===stage?value:draft)}));
 }
 function execute(){
  const token=crypto.randomUUID();
  const dark=resolved==='dark';
  const html=drafts[0],css=stage>0?drafts[1]:'';
  const code=stage===2?drafts[2]:stage===3?drafts[2]+'\n'+drafts[3]:'';
  setStatus(undefined);setMessage('正在运行并检验…');setPending(true);
  setRun({token,source:previewDocument({html,css,code,stage:stage+1,token,dark,missing})});
 }
 function reset(){
  edit(lesson.starter);setRun(null);setPending(false);setStatus(undefined);setMessage('已恢复本节默认模板。');
 }

 return <article className="page boot-learning web-basics">
  <Link className="back-link" to={fromBridge?taskWebsitePath:'/path'}>{fromBridge?'← 返回装上真网页':'← 返回从零做网站'}</Link>
  <header>
   <h1>亲手搭出我的第一个极简网页</h1>
   <p>我的极简待办页 · 约 1 小时 · 已通过 {passed.filter(Boolean).length}/4 节 · 草稿保存在当前浏览器</p>
  </header>
  <WorkspaceOutline current={String(stage)} items={lessons.map((item,index)=>({
   id:String(index),title:item.title,done:passed[index],onSelect:()=>choose(index),
  }))}>
  <WorkspaceLayout className="boot-content workshop-layout web-basics-grid" showReport={false}>
   <WorkspaceTaskPane className="web-basics-card web-basics-notes project-workshop-pane practice-flow" foldable={false}>
    <details className="chapter-lens-card">
     <summary>30 秒网站透视镜 · 先看看网页和后端怎么联动</summary>
     <div className="chapter-lens-body"><WebsiteLens compact/></div>
    </details>
    <div className="web-basics-lesson-title"><h2 id="web-lesson-title" ref={heading} tabIndex={-1}>{lesson.title}</h2><DifficultyBadge level={lesson.level}/></div>
    {stage>0&&!passed[stage-1]&&<p className="web-basics-preview-note" role="status">当前为自由预览模式，建议先通过第 {stage} 节后再回看运行效果。</p>}
    <PracticeTarget file={lesson.editor==='HTML'?'HTML · 待办页':lesson.editor==='CSS'?'CSS · 待办页样式':'JavaScript · 待办页交互'}>{lesson.connection}</PracticeTarget>
    <details className="practice-before"><summary>改动前</summary><p>{lesson.before}</p></details>
    <h3 className="practice-note-heading"><CodeXml size={15} aria-hidden="true"/>关键代码提示</h3>
    <dl className="workshop-lines">{lesson.lines.map(([line,meaning])=><div key={line}><dt><code>{line}</code></dt><dd>{meaning}</dd></div>)}</dl>
    <div className="web-basics-hints">{lesson.hints.map((hint,i)=><details key={hint}><summary>提示 {i+1}</summary><p>{hint}</p></details>)}</div>
    <PracticeExpected>{lesson.after}</PracticeExpected>
    {stage===lessons.length-1&&passed[stage]&&<p>接下来 <Link to="/projects/backend-foundations">让 Java 给网页回话</Link>。</p>}
   </WorkspaceTaskPane>
   <WorkspaceDivider/>
   <div className="boot-workspace-panel web-basics-code project-workshop-pane">
   <section className="web-basics-card web-basics-editor" aria-labelledby="web-lesson-title">
    <span className="web-basics-editor-label" data-tour="explore-code">{lesson.editor} 编辑器</span>
    <CodeEditor
     path={`todo-stage-${stage+1}.${lesson.editor==='HTML'?'html':lesson.editor==='CSS'?'css':'js'}`}
     value={drafts[stage]}
     onChange={value=>edit(value)}
     wordWrap={false}
    />
    <div className="web-basics-actions">
     <button className="button primary" type="button" onClick={execute} disabled={pending}>运行预览并检验</button>
     <button className="button secondary" type="button" onClick={reset}>恢复默认模板</button>
     {passed[stage]&&stage<lessons.length-1&&<button className="button secondary" type="button" onClick={()=>choose(stage+1)}>下一关</button>}
     {passed[stage]&&stage===lessons.length-1&&<Link className="button secondary" to={taskWebsitePath}>在联调工坊继续用这张网页</Link>}
    </div>
    <p role="status" data-status={status} className="web-basics-feedback">{status==='retry'&&<CircleAlert size={18} aria-hidden="true"/>}{message}</p>
    {storageError&&<p role="alert">浏览器暂时无法保存进度。</p>}
   </section>
   <section className="web-basics-card web-basics-output" aria-labelledby="web-preview-title">
    <h2 id="web-preview-title">网页预览</h2>
    {stage===3&&<label>模拟接口响应 <select value={missing?'missing':'ok'} onChange={event=>setMissing(event.target.value==='missing')}>
     <option value="ok">200 · 正常数据</option><option value="missing">404 · 找不到任务</option>
    </select></label>}
    <div className="web-basics-frame">
     {run?<iframe key={run.token} ref={frame} title="待办网页沙箱预览" sandbox="allow-scripts" srcDoc={run.source} onLoad={syncTheme}/>
      :<div className="web-basics-preview-empty"><PanelTop size={28} aria-hidden="true"/><p><strong>网页还未运行</strong><br/>点击「运行预览并检验」，在这里查看效果。</p></div>}
    </div>
   </section>
   </div>
  </WorkspaceLayout>
  </WorkspaceOutline>
 </article>;
}

