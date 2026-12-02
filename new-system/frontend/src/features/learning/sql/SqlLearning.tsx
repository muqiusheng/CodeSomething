import {WebsiteStationNav} from '../../projects/WebsiteStationNav';
import {LearningBookmark} from '../../bookmarks/BookmarkButton';
import {useCourseRead} from '../../../hooks/useCourseRead';
import {useLearningProgress} from '../../../hooks/useLearningProgress';
import {useScopedRead} from '../../../hooks/useScopedRead';
import {PageSkeleton} from '../../../components/shared/LoadingState';
import {localState} from '../../../api/browser-state.mjs';
import {TutorProvider} from '../../tutor/TutorSession';
import {LessonTutorDrawer,TutorReportHelp} from '../../tutor/LessonTutor';
import {NextLessonAction} from '../shared/NextLessonAction';
import {LocalProjectGuide} from '../shared/LocalProjectGuide';
import {CourseSyllabus,ChapterBridge} from '../shared/CourseSyllabus';
import {PracticeSteps} from '../shared/PracticeSteps';
import {WorkspaceToolsModal} from '../shared/WorkspaceToolsModal';
import {WarmupPracticeBanner} from '../interactive/WarmupPracticeBanner';
import {TaskLink} from '../../../components/layout/NewTabLink';
import {WorkspaceOutline} from '../shared/WorkspaceOutline';
import {SqlErrorFeedback} from '../../diagnostics/ErrorClinic';
import {isJourneyWorkspace,saveStudyTab} from '../journey/study-position';
import {keepJourney,lessonHref,nextMainLesson} from '../journey/catalog';
import {CodeEditor} from '../../../components/code/CodeEditor';
import {LocalDirectorySave} from '../../../components/code/LocalDirectorySave';
import {useEffect,useState} from 'react';
import {Link,useParams,useSearchParams} from 'react-router-dom';
import {ArrowRight,Check,Play,RotateCcw,Square,Upload} from 'lucide-react';
import {learningRequest,previewPosition,refreshLearning,requiredChapter,saveLearningPosition} from '../../../api/learning-api';
import {Modal} from '../../../components/ui/modal';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '../../../components/ui/tabs';
import '../../../styles/sql-learning.css';

const coursePath='/courses/sql-foundations/versions/1.0.0';
const route=(stage:string)=>'/learn/sql/1.0/'+stage;
type SqlChapter={stageId:string;title:string;minutes:number;goal:string;concepts:{title:string;body:string;example?:string}[];starter:string;task:string;steps:string[];requirements:string[];pitfall:string;question:{prompt:string;options:string[];answer:number;explanation:string}};
type SqlCourse={title:string;subtitle:string;description:string;outcomes:string[];prerequisites:string[];chapters:SqlChapter[]};
type Environment={status:string;message:string;version:string;database:string};
type Table={columns:string[];rows:string[][]};
type Report={message:string;snapshotDigest:string;image:string;seedDigest:string;ruleVersion:string;finishedAt:string;result:Table|null;assertions:{name:string;passed:boolean;expected:Table;actual:Table}[]};
type Attempt={id:string;stageId:string;mode:string;sql:string;digest:string;status:string;report:Report|null;understanding:{passed:number}[]};
type Rule={ruleVersion:string;questions:{id:string;prompt:string;options:string[]}[]};
const running=(a:Attempt|null)=>!!a&&['queued','running','cancelling'].includes(a.status);
const statusNames:Record<string,string>={queued:'等待检查',running:'执行中',cancelling:'正在停止',cancelled:'已停止',passed:'功能通过',executed:'试运行完成',business_error:'结果不符合约定',sql_error:'SQL执行错误',environment_error:'环境不可用',timeout:'执行超时',output_limit:'结果过多'};
function ResultTable({table,label}:{table:Table|null;label:string}){return !table||!table.columns.length?<p className="sql-empty-result">没有返回结果集。</p>:<div className="sql-table-scroll" role="region" tabIndex={0} aria-label={label}><table><caption>{label} · {table.rows.length}行</caption><thead><tr>{table.columns.map((c,i)=><th scope="col" key={i}>{c}</th>)}</tr></thead><tbody>{table.rows.map((row,i)=><tr key={i}>{row.map((v,j)=><td key={j}>{v}</td>)}</tr>)}</tbody></table>{!table.rows.length&&<p>没有符合条件的记录。</p>}</div>}

const readEnvironment=()=>learningRequest<Environment>('/sql/environment');

export function SqlLearning({project=false}:{project?:boolean}) {
 const [web,setWeb]=useState(true);
 const [importName,setImportName]=useState('');
 const {stage='db-connect'}=useParams();
 const [params,setParams]=useSearchParams();const tab=params.get('tab')||'任务';
 const [mobilePane,setMobilePane]=useState<'reading'|'code'>(()=>tab==='任务'?'code':'reading');
 const [focusRequested,setFocusRequested]=useState(false);
 const {data:course,error:courseError,reload:retryCourse}=useCourseRead<SqlCourse>(coursePath);
 const {progress,error:progressError,reload:retryProgress}=useLearningProgress('/learning/progress/sql-foundations/1.0.0');
 const {data:env,error:environmentError,setData:setEnv,reload:retryEnvironment}=useScopedRead('/sql/environment',readEnvironment);
 const [error,setError]=useState(''),[notice,setNotice]=useState('');
 const [starting,setStarting]=useState(false),[reset,setReset]=useState<{target:string;token:string;consequence:string}|null>(null);
 const [sql,setSql]=useState(''),[attempt,setAttempt]=useState<Attempt|null>(null),[busy,setBusy]=useState(false),[answers,setAnswers]=useState<Record<string,number>>({}),[practiceAnswer,setPracticeAnswer]=useState<number|null>(null),[verified,setVerified]=useState(false);
 const [history,setHistory]=useState<Attempt[]>([]);
 const chapter=course?.chapters.find(c=>c.stageId===stage),key='cs-sql-1.0.0-'+stage;
 useEffect(()=>{if(error)document.querySelector<HTMLElement>('.sql-error')?.focus()},[error]);
 useEffect(()=>{if(project||!course)return;let active=true;const c=course.chapters.find(x=>x.stageId===stage);if(!c)return;let draft:string|null=null;try{draft=localState.getItem(key)}catch{};setSql(draft??'');try{setImportName(localState.getItem(key+'-filename')||'')}catch{setImportName('')};setPracticeAnswer(null);setAnswers({});setVerified(false);
  void learningRequest<Attempt[]>('/sql/attempts?stageId='+stage).then(async history=>{if(!active)return;setHistory(history);const selected=params.get('attempt');const last=selected?await learningRequest<Attempt>('/sql/attempts/'+selected):history[0]||null;if(!active)return;if(last&&last.stageId!==stage)throw new Error('此快照属于其他SQL关卡。');setAttempt(last);let latest=draft;try{latest=localState.getItem(key)}catch{};if(latest===null&&last)setSql(last.sql);if(last&&!history.some(a=>a.id===last.id))setHistory([last,...history])}).catch(e=>{if(active)setError(e.message)});
  return()=>{active=false};
 },[course,stage,project,key]);
 const {data:rule,error:ruleError,reload:retryRule}=useCourseRead<Rule>(project?null:'/sql/rules/'+stage);
 const fromJourney=isJourneyWorkspace(params,'sql-foundations',stage);
 const required=requiredChapter(course?.chapters||[],stage,progress?.nextCodeStage);
 const positionReady=!!progress&&!!chapter;
 function changeTab(value:string){if(fromJourney)saveStudyTab(params,value);setParams(keepJourney(params,{tab:value}));}
 useEffect(()=>{
  const pane=document.querySelector<HTMLElement>('.sql-reading-pane');
  if(pane)pane.scrollTop=0;
 },[tab,stage]);
 useEffect(()=>{if(!positionReady||required||project||fromJourney)return;let active=true;void saveLearningPosition({courseId:'sql-foundations',courseVersion:'1.0.0',stageId:stage},tab==='教学'?'teaching':tab==='任务'?'task':'report',()=>active).then(s=>{if(active)setNotice(s)}).catch(e=>{if(active)setError(e.message)});return()=>{active=false}},[positionReady,required,stage,tab,project,fromJourney]);
 useEffect(()=>{if(!starting&&env?.status!=='starting')return;let active=true;const id=setInterval(()=>{void learningRequest<Environment>('/sql/environment').then(e=>{if(active){setEnv(e);if(!['not_checked','starting'].includes(e.status))setStarting(false)}}).catch(e=>{if(active){setError(e.message);setStarting(false)}})},650);return()=>{active=false;clearInterval(id)}},[starting,env?.status]);
 useEffect(()=>{if(!running(attempt))return;let active=true;const id=setInterval(()=>{void learningRequest<Attempt>('/sql/attempts/'+attempt!.id).then(a=>{if(active)setAttempt(a)}).catch(e=>{if(active)setError(e.message)})},350);return()=>{active=false;clearInterval(id)}},[attempt?.id,attempt?.status]);
 const projectScripts=Object.fromEntries((course?.chapters||[]).flatMap((c,i)=>{try{const value=c.stageId===stage?sql:localState.getItem('cs-sql-1.0.0-'+c.stageId);return value!==null?[[String(i+1).padStart(2,'0')+'-'+c.stageId+'.sql',value]]:[]}catch{return []}}));
 const edit=(value:string)=>{setSql(value);setVerified(false);try{localState.setItem(key,value)}catch{setNotice('浏览器无法保存草稿，请下载或复制SQL。')}};
 async function action(work:()=>Promise<void>){setBusy(true);setError('');try{await work()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 async function submit(mode:string,source=sql){await action(async()=>{const a=await learningRequest<Attempt>('/sql/attempts',{courseVersion:'1.0.0',stageId:stage,mode,sql:source,idempotencyKey:crypto.randomUUID()});setAttempt(a);setHistory(h=>[a,...h].slice(0,20));setVerified(false);setMobilePane('reading');changeTab('检查报告')})}
 function focusEditor(){
  setMobilePane('code');
  setFocusRequested(true);
 }
 useEffect(()=>{
  if(!focusRequested||mobilePane!=='code')return;
  const code=document.getElementById('sql-current-code');
  code?.scrollIntoView({block:'nearest'});
  code?.focus({preventScroll:true});
  setFocusRequested(false);
 },[focusRequested,mobilePane]);
 const environmentReady=env?.status==='ready';
 const changed=!!attempt&&attempt.sql!==sql;
 const expectedFilename=String((course?.chapters.findIndex(c=>c.stageId===stage)??0)+1).padStart(2,'0')+'-'+stage+'.sql';
 const complete=progress?.completions.some(c=>c.stageId===stage),index=course?.chapters.findIndex(c=>c.stageId===stage)??-1,next=course?.chapters[index+1];
 const nextLesson=nextMainLesson(params,'sql-foundations',stage);
 const nextHref=nextLesson?lessonHref(nextLesson.id):next?route(next.stageId):'/projects/sql-foundations';
 const resetModal=<Modal open={!!reset} onOpenChange={open=>{if(!open&&!busy)setReset(null)}} title="重置教学练习数据" description={reset?.consequence||'恢复初始数据'}><p>目标数据库：<strong>{reset?.target}</strong></p><div className="sql-actions"><button className="button secondary" disabled={busy} onClick={()=>setReset(null)}>取消</button><button className="button sql-danger" disabled={busy} onClick={()=>void action(async()=>{const r=await learningRequest<{message:string}>('/sql/environment/reset',{target:reset!.target,token:reset!.token});setNotice(r.message);setReset(null)})}>确认重置cs_practice</button></div></Modal>;
 const environmentStatus=starting||env?.status==='starting'?'正在连接 MySQL…':environmentReady?'MySQL 就绪 · cs_practice':environmentError?'MySQL 连接失败':env?'MySQL 未就绪':'正在读取环境…';
 const environment=<div className="sql-environment-bar" role="group" aria-label="MySQL 环境">
  <span role="status" data-ready={environmentReady} title={environmentError||env?.message}><i aria-hidden="true"/>{environmentStatus}</span>
  <button className="button secondary" disabled={busy||starting||env?.status==='starting'} onClick={()=>void action(async()=>{setStarting(true);try{setEnv(await learningRequest<Environment>('/sql/environment/start',{}))}catch(e){setStarting(false);throw e}})}>{environmentReady?'检查连接':'启动 MySQL'}</button>
  <button className="button secondary" disabled={busy||!environmentReady} onClick={()=>void action(async()=>{setReset(await learningRequest('/sql/environment/reset-preview',{}))})}><RotateCcw size={14} aria-hidden="true"/>重置数据</button>
  <WorkspaceToolsModal title="SQL 工程工具" description="将本地 SQL 脚本保存到电脑文件夹，或查看本地练习库说明。">
   <section className="workspace-tool-card">
    <div className="workspace-tool-card-head">
     <div><h3>保存全部 SQL 脚本</h3><p>将各章已写的 SQL 脚本按章节文件名导出到本地文件夹。</p></div>
    </div>
    <div className="workspace-tool-actions">
     <LocalDirectorySave files={projectScripts}/>
    </div>
   </section>
   <LocalProjectGuide flat courseId="sql-foundations"/>
  </WorkspaceToolsModal>
 </div>;
 if(!course)return <div className="page narrow"><h1>任务数据实验室</h1>{courseError?<p role="alert">{courseError}</p>:<PageSkeleton variant="course" label="正在读取课程…"/>}{courseError&&<button className="button secondary" onClick={retryCourse}>重试</button>}</div>;
 if(!project&&!chapter)return <div className="page narrow"><h1>未找到此SQL章节</h1><Link to="/projects/sql-foundations">查看课程目录</Link></div>;
 return <TutorProvider key={stage} scope={{courseId:'sql-foundations',courseVersion:'1.0.0',stageId:stage}} sqlReportId={attempt?.stageId===stage&&attempt.report?attempt.id:undefined}><div className={`page sql-page ${project?'':'sql-workbench'}`}>{project?<WebsiteStationNav station={2}/>:<Link className="back-link" to="/projects/sql-foundations">← 任务数据实验室</Link>}
  <div className={project?"page-title":"page-title lesson-header-bar"}><div className="header-title-group"><span className="sql-eyebrow">{project?'基础项目 · 6章':`第${index+1}章 · ${chapter!.minutes}分钟`}</span><div className="bookmark-heading"><h1>{project?course.title:chapter!.title}</h1><LearningBookmark title={project?course.title:chapter!.title} source={project?"课外项目库":course.title}/></div></div>{!project&&<div className="header-action-group"><LessonTutorDrawer/><span className="text-pill" role="status">{required?previewPosition:complete?'编码已完成':`${progress?.completedCount??0}/6关达标`}</span></div>}</div>
  {ruleError&&<p role="alert">{ruleError} <button className="button secondary" onClick={retryRule}>重试</button></p>}{progressError&&<p role="alert">{progressError} <button className="button secondary" onClick={retryProgress}>重试进度</button></p>}{error&&<p className="sql-error" role="alert" tabIndex={-1}>{error}<button className="button text" onClick={()=>setError('')}>关闭提示</button></p>}
  {project?<><p className="sql-lead">{course.description}</p><div className="sql-project-outcomes"><h2>你会做出什么</h2><ul>{course.outcomes.map(o=><li key={o}>{o}</li>)}</ul><p>{course.prerequisites.join('；')}。可自由查看所有章节。</p><TaskLink className="button primary" to={route(progress?.nextCodeStage||'db-connect')}>{progress?.projectCompleted?'回看课程':'开始或继续 SQL 学习'}<ArrowRight size={16} aria-hidden="true"/></TaskLink></div><CourseSyllabus courseId="sql-foundations" route={route}/>{progress?.projectCompleted&&<div className="note"><Check aria-hidden="true"/><p>SQL六关均已达标。可以回看证据；可以继续接口启动实验室，学习Spring Boot。</p></div>}</>:<>

  <div className="sql-pane-switch" role="group" aria-label="SQL工作区视图">
   <button className="btn button secondary" aria-pressed={mobilePane==='reading'&&tab!=='检查报告'} onClick={()=>{setMobilePane('reading');if(tab==='检查报告')changeTab('任务')}}>学习内容</button>
   <button className="btn button secondary" aria-pressed={mobilePane==='code'} onClick={()=>setMobilePane('code')}>编写 SQL</button>
   <button className="btn button secondary" aria-pressed={mobilePane==='reading'&&tab==='检查报告'} onClick={()=>{setMobilePane('reading');changeTab('检查报告')}}>检查报告</button>
  </div>
  <WorkspaceOutline current={stage} items={course.chapters.map(item=>({
   id:item.stageId,title:item.title,href:route(item.stageId),done:!!progress?.completions.some(entry=>entry.stageId===item.stageId),
  }))}>
  <div className="sql-workspace" data-pane={mobilePane}><div className="sql-reading-pane workshop-reading" data-tour="explore-task"><Tabs value={tab} onValueChange={changeTab}><TabsList className="tabs" aria-label="SQL学习环节">{['教学','任务','检查报告'].map(t=><TabsTrigger key={t} value={t}>{t==='任务'?'动手实践':t}</TabsTrigger>)}</TabsList>
   <TabsContent value="教学"><article className="sql-teaching"><WarmupPracticeBanner lessonId="sql-01-visual-where"/><ChapterBridge courseId="sql-foundations" stageId={stage}/><p className="sql-lead">{chapter!.goal}</p>{chapter!.concepts.map((c,i)=><section key={c.title}><span className="sql-eyebrow">概念 {i+1}</span><h2>{c.title}</h2><p>{c.body}</p>{c.example&&<pre><code>{c.example}</code></pre>}</section>)}<details className="supplementary-practice"><summary>选择题补充（可选）</summary><section><h2>随堂练习</h2><fieldset><legend>{chapter!.question.prompt}</legend>{chapter!.question.options.map((o,i)=><label className="sql-option" key={o}><input type="radio" name="practice" checked={practiceAnswer===i} onChange={()=>setPracticeAnswer(i)}/>{o}</label>)}</fieldset>{practiceAnswer!==null&&<p role="status">{practiceAnswer===chapter!.question.answer?'判断正确。':'再想一想。'}{chapter!.question.explanation} 随堂练习不计正式完成。</p>}</section></details><button className="button secondary" onClick={()=>changeTab('任务')}>开始SQL实践<ArrowRight size={16} aria-hidden="true"/></button></article></TabsContent>
   <TabsContent value="任务"><PracticeSteps key={stage} scope={'sql-'+stage} onOpenWorkspace={focusEditor}
    courseId="sql-foundations" stageId={stage} goal={chapter!.task} fallbackFile={expectedFilename}
    acceptanceItems={chapter!.requirements} localGuide={<LocalProjectGuide flat courseId="sql-foundations"/>}/></TabsContent>
   <TabsContent value="检查报告"><section className="sql-report" aria-labelledby="sql-report-title">{history.length>0&&<label className="sql-history">历史SQL快照<select aria-label="选择历史SQL快照" value={attempt?.id||''} onChange={e=>void action(async()=>{setAttempt(await learningRequest('/sql/attempts/'+e.target.value));setVerified(false)})}>{history.map(a=><option value={a.id} key={a.id}>{a.id.slice(0,8)} · {a.mode==='check'?'正式检查':'试运行'}</option>)}</select></label>}<h2 id="sql-report-title">{attempt?statusNames[attempt.status]||attempt.status:'还没有SQL检查'}</h2>{attempt?<>   {attempt.mode==='check'&&attempt.status==='passed'&&<section className="code-completion completion-card" data-state={changed?'pending':'passed'}><div role="status"><h3>{complete&&!changed&&<Check size={20} aria-hidden="true"/>}{complete?(changed?'已有通关记录':'本关编码已完成'):(changed?'当前脚本有修改':'SQL 检查通过')}</h3><p>{changed?'重新提交当前脚本以核对结果。':complete?'本章查询已达标，通关进度已保存。':'本次提交达到了 SQL 要求。继续时会保存通关进度。'}</p></div>{!changed&&<NextLessonAction href={nextHref} variant="secondary" label={next?`第 ${index+2} 节 ${next.title}`:undefined} disabled={busy} beforeNavigate={complete?undefined:async()=>{
 setBusy(true);try{await learningRequest('/sql/complete-code',{attemptId:attempt.id,currentSql:sql});refreshLearning('sql-foundations');return true}
 catch(e){setError((e as Error).message);return false}finally{setBusy(false)}
 }}/>}</section>}
{attempt.status==='sql_error'&&attempt.report?.message
 ? <SqlErrorFeedback raw={attempt.report.message}/>
 : <p role="status">{(attempt.status==='passed'?'SQL执行通过。概念巩固可选。':attempt.report?.message)||(running(attempt)?'正在使用真实MySQL执行，请稍候…':'本次检查已停止。')}</p>}
<span className="text-pill">{attempt.mode==='check'?'正式检查':'试运行 · 不计完成'}</span>{running(attempt)&&<button className="button secondary" disabled={busy||attempt.status==='cancelling'} onClick={()=>void action(async()=>setAttempt(await learningRequest('/sql/attempts/'+attempt.id+'/cancel',{})))}><Square size={14} aria-hidden="true"/>停止检查</button>}{changed&&<p className="sql-stale" role="status">编辑器与本报告SQL不同。此报告保留历史结果，验证当前SQL前请重新检查。</p>}<details><summary>本次SQL快照</summary><pre><code>{attempt.sql}</code></pre><p className="snapshot-digest">SHA-256 <code>{attempt.digest}</code></p></details>{attempt.report?.assertions?.map((a,i)=><section className="sql-assertion" key={i}><h3>{a.passed?'通过':'未通过'} · {a.name}</h3><div className="sql-result-pair"><ResultTable table={a.expected} label="预期结果"/><ResultTable table={a.actual} label="实际结果"/></div></section>)}{attempt.report?.result&&<details open={!attempt.report.assertions?.length}><summary>本次SQL原始返回</summary><ResultTable table={attempt.report.result} label="本次SQL返回"/></details>}{attempt.report?.image&&<details><summary>检查环境与规则</summary><p className="snapshot-digest">镜像 <code>{attempt.report.image}</code></p><p className="snapshot-digest">种子 <code>{attempt.report.seedDigest}</code></p><p>理解规则：{attempt.report.ruleVersion}</p></details>}
   {['environment_error','business_error','sql_error'].includes(attempt.status)&&<TutorReportHelp id={attempt.id}/>}
   {attempt.mode==='check'&&attempt.status==='passed'&&rule&&<details className="supplementary-practice"><summary>选择题补充（可选）</summary><section className="sql-understanding"><h2>验证理解</h2><p>换一个情境补充巩固；答题不影响编码任务完成与续学。</p>{rule.questions.map(q=><fieldset key={q.id}><legend>{q.prompt}</legend>{q.options.map((o,i)=><label className="sql-option" key={o}><input type="radio" name={q.id} checked={answers[q.id]===i} onChange={()=>setAnswers({...answers,[q.id]:i})}/>{o}</label>)}</fieldset>)}<button className="button secondary" disabled={busy||changed||rule.questions.some(q=>answers[q.id]===undefined)} onClick={()=>void action(async()=>{const r=await learningRequest<{passed:boolean;message:string}>('/sql/understanding',{attemptId:attempt.id,courseVersion:'1.0.0',stageId:stage,ruleVersion:rule.ruleVersion,currentSql:sql,answers,idempotencyKey:crypto.randomUUID()});setVerified(r.passed);setNotice(r.message);setAttempt(await learningRequest('/sql/attempts/'+attempt.id));refreshLearning('sql-foundations')})}>提交理解验证</button>{(verified||attempt.understanding.some(u=>u.passed===1))&&<p className="sql-success"><Check size={16} aria-hidden="true"/>概念巩固记录已保存。</p>}</section></details>}</>:<p>在代码区写入或导入 SQL，再点「试运行」或「运行并检查」，结果会显示在这里。</p>}<div className="sql-actions"><button className="button secondary" onClick={()=>{setMobilePane('code');changeTab('任务')}}>返回代码区</button></div></section></TabsContent>
  </Tabs></div><aside className="sql-code-pane" data-tour="explore-code" aria-label="SQL脚本工作区">{environment}
  {environmentError&&<p className="sql-meta" role="alert">{environmentError} <button className="text-button" onClick={retryEnvironment}>重试</button></p>}
  <div className="segmented sql-source-modes" role="group" aria-label="SQL 编写方式">
  <button type="button" aria-pressed={web} className={web?'active':''} onClick={()=>setWeb(true)}>网页直接写</button>
  <button type="button" aria-pressed={!web} className={!web?'active':''} onClick={()=>setWeb(false)}>导入 .sql</button>
 </div>{!web&&<label className="button secondary sql-upload"><Upload size={14} aria-hidden="true"/>选择 .sql 文件<input type="file" accept=".sql,text/plain" onChange={e=>{const file=e.target.files?.[0];if(!file)return;void action(async()=>{if(file.size>8192)throw new Error('SQL 文件最多 8 KiB。');edit(await file.text());setImportName(file.name);try{localState.setItem(key+'-filename',file.name)}catch{}});e.target.value=''}}/></label>}
 <div id="sql-current-code" role="region" tabIndex={-1} aria-label="当前SQL代码"><CodeEditor sqlWorkbench wordWrap={false} readOnly={!web} key={stage} path={importName||expectedFilename} value={sql} onChange={value=>{if(new TextEncoder().encode(value).length>8192){setError('SQL最多8KiB，请缩短后保存。');return}edit(value)}}/></div>{importName&&<p className="sql-meta">导入来源：{importName} · 本章参考文件：{expectedFilename}；工程导出按章节文件名保存。</p>}<p id="sql-editor-help" className="sql-meta">{web?'直接在这里写 SQL，草稿会保存在此浏览器。':'选择本地 .sql 文件后，可以在下方核对内容。'} 脚本最多 8 KiB，正式检查使用独立数据库。</p><div className="sql-actions"><button className="button primary" disabled={busy||running(attempt)||!sql.trim()} onClick={()=>void submit('check')}><Check size={15} aria-hidden="true"/>运行并检查</button><button className="button secondary" disabled={busy||running(attempt)||!sql.trim()} onClick={()=>void submit('practice')}><Play size={15} aria-hidden="true"/>试运行</button><button className="button secondary" disabled={busy||running(attempt)||!environmentReady} title={!environmentReady?'请先启动 MySQL':undefined} onClick={()=>void submit('practice','SELECT id,title,completed FROM tasks ORDER BY id;')}>查看数据</button></div></aside></div></WorkspaceOutline><p className="sql-position" role="status">{required?'':notice}</p></>}{resetModal}
 </div></TutorProvider>;
}
