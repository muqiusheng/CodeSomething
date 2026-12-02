import {TutorReportHelp} from '../../tutor/LessonTutor';
import type {ReactNode} from 'react';
import type {CheckJob} from '../../../api/learning-api';
import {RunExperience} from './RunExperience';
import {Check} from 'lucide-react';
import {NextLessonAction} from './NextLessonAction';
import {compilerLocations,inspectTrial,matchSource,type SourceLocation} from './workshop-check';
import {CheckJobProgress} from './CheckJobProgress';
import {ErrorClinic} from '../../diagnostics/ErrorClinic';
import {diagnoseJava} from '../../diagnostics/error-clinic.mjs';

const previewPolicies = new Set([
 'http-text-v1','server-smoke-v1','task-json-v1','notes-json-v1',
 'boot-start-v1','boot-http-v1','boot-layers-v1','boot-jdbc-v1',
 'a-read-v1','a-create-v1','a-update-delete-v1','a-validation-v1','a-pagination-v1','a-transfer-v1',
]);

export const isChecking=(job:CheckJob|null)=>!!job&&['queued','running','cancelling'].includes(job.status);
export function CheckJobReport({job,action,onLocation,sourcePaths,trialStep,nextHref,nextLabel,workshop=false}:{
 job:CheckJob;action?:ReactNode;onLocation?:(location:SourceLocation)=>void;sourcePaths?:string[];trialStep?:string;nextHref?:string;nextLabel?:string;workshop?:boolean
}) {
 const report=job.report;
 const miniPreview=report&&previewPolicies.has(report.policy);
 const stdout=report?.policy==='console-output-v1'?report.assertions.find(item=>item.name==='控制台输出'&&item.passed):undefined;
 const responseBody=report?.policy==='http-text-v1'?report.assertions.find(item=>item.name==='响应正文'&&item.passed):undefined;
 const startupFailure=job.status==='business_error'&&!!report&&(/^应用启动失败[:：]/.test(report.log)||report.assertions.some(a=>!a.passed&&/启动|探活|监听/.test(a.name)));
 const trial=trialStep?inspectTrial(job,trialStep):null;
 const failures=report?.assertions.filter(item=>!item.passed)||[];
 const diagnosis=report&&['compile_error','business_error','environment_error'].includes(job.status)
  ? diagnoseJava({log:report.log, failedResponses:failures.map(item=>item.actual), sourcePaths, compile:job.status==='compile_error'})
  : null;
 const source=diagnosis?.location;
 const path=source&&matchSource(sourcePaths||[],source.path);
 const jump=path&&source&&onLocation&&!job.stale ? ()=>onLocation({path,line:source.line}) : undefined;
 const diagnostics=workshop&&(job.status==='compile_error'||job.status==='business_error'||trial?.passed===false);
 const locations=job.status==='compile_error'?compilerLocations(report?.log||'').filter(location=>
  location.path!==source?.path||location.line!==source.line):[];
 const compare=trial&&!trial.passed?[{name:'本节观察',expected:trial.expected,actual:trial.actual}]:failures;
 const diagnosticTitle=job.status==='compile_error'?'编译语法有错':startupFailure?'服务没起来':'网页收到的结果跟预期不一样';
 const passedCount=report?.assertions.filter(a=>a.passed).length??0;
 const interrupted=job.status==='timed_out'?'检查超时':job.status==='cancelled'?'检查已取消':job.status==='environment_error'?'环境异常':null;
 const detailSummary=interrupted?`已执行步骤 · ${interrupted}`:report&&job.status==='business_error'&&passedCount===report.assertions.length?'已执行步骤 · 功能未通过':`检查明细 · ${passedCount}/${report?.assertions.length??0} 项通过`;
 return <section className="check-report" aria-label="代码检查报告">
  {trial?.passed&&<section className="completion-card workshop-completion" data-state="passed" aria-label="本节检查通过">
   <div role="status"><h3><Check size={20} aria-hidden="true"/>{trial.title}</h3><p>通过检查 · {trial.expected}</p></div>
   {nextHref&&<NextLessonAction success href={nextHref} label={nextLabel}/>}
  </section>}
  {diagnosis&&<ErrorClinic diagnosis={diagnosis} location={source ? {
   label:(path||source.path).split('/').at(-1)+' · 第 '+source.line+' 行', onClick:jump,
  } : undefined}/>}
  {diagnostics&&<section className="workshop-diagnosis" aria-label="本次运行诊断">
   <h3>{diagnosticTitle}</h3>
   <p>{job.status==='compile_error'?'从第一条报错开始，一次修一处，再运行核对。':startupFailure?'先看看启动日志和端口，找到第一条启动错误后再重试。':'服务已经回话了。先对照第一项不同，从决定这个值的那一行查起。'}</p>
   {locations.length>0&&<ul>{locations.map(location=><li key={location.path+location.line}>{onLocation&&!job.stale&&matchSource(sourcePaths||[],location.path)?
    <button type="button" className="text-button" onClick={()=>onLocation(location)}>{location.path.split('/').at(-1)} · 第 {location.line} 行</button>:
    <span>{location.path} · 第 {location.line} 行</span>}</li>)}</ul>}
   {!startupFailure&&job.status!=='compile_error'&&compare.map((item,index)=><div key={index}><h4>{item.name}</h4><div className="workshop-compare">
    <section className="workshop-compare-expected"><strong>网站期望收到</strong><pre>{item.expected}</pre></section>
    <section className="workshop-compare-actual"><strong>你的代码实际返回</strong><pre>{item.actual||'没有返回内容'}</pre></section>
   </div></div>)}
   <div className="workshop-diagnosis-actions"><button type="button" className="button secondary"
    onClick={event=>event.currentTarget.dispatchEvent(new CustomEvent('workshop-open-clinic',{bubbles:true}))}>打开新手踩坑诊所</button></div>
  </section>}
  {action}
  <CheckJobProgress job={job}/>
  {!diagnostics&&!trial?.passed&&!(action&&job.status==='passed'&&!job.stale)&&!['queued','running','cancelling','awaiting_runner'].includes(job.status)&&<p role="status" className={job.status==='passed'&&!job.stale?'check-pass':''}>{startupFailure?'HTTP 服务没有启动。本次未通过接口检查。':job.message}</p>}
  {job.status==='running'&&job.progress?.phase==='preparing'&&<p className="check-meta">首次使用新的依赖配置，准备时间可能较长。</p>}
  {job.stale&&<p className="check-stale" role="status">{job.freshness==='changed'?'代码已变化：这份结果只对应已保存的旧快照，请重新预览并提交。':'暂时无法读取练习文件：这份结果仅对应已保存快照，当前代码尚未核对。'}</p>}
  {responseBody&&!miniPreview&&<section aria-label="实际 HTTP 响应正文"><h3>实际 HTTP 响应正文</h3><pre className="check-log">{responseBody.actual}</pre></section>}
  {stdout&&<section aria-label="实际控制台输出"><h3>实际控制台输出</h3><pre className="check-log">{stdout.actual}</pre></section>}
  {report&&<><RunExperience key={job.id} assertions={report.assertions} previewPolicy={miniPreview?report.policy:undefined} stale={job.stale} smokeOnly={report.policy==='server-smoke-v1'}/><p className="check-meta">{new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short'}).format(new Date(report.finishedAt))} · {report.policy}</p>
   {report.assertions.length>0&&<details open={job.status!=='passed'}><summary>{detailSummary}</summary><ul className="check-assertions">{report.assertions.map((item,index)=><li key={index} data-passed={item.passed}><strong>{item.passed?'通过':'未通过'} · {item.name}</strong><p>预期：{item.expected}</p>{item.actual.length>500?<details><summary>查看详细输出</summary><pre>{item.actual}</pre></details>:<pre>{item.actual}</pre>}</li>)}</ul></details>}
   {report.log&&<details open={!!interrupted||startupFailure}><summary>编译与运行日志</summary><pre className="check-log">{report.log}</pre></details>}
   <details><summary>本次检查版本</summary><dl className="check-versions"><dt>课程与章节</dt><dd>{report.courseVersion} / {report.stageId}</dd><dt>代码SHA-256</dt><dd>{report.snapshotDigest}</dd><dt>运行镜像</dt><dd>{report.image}</dd><dt>探针SHA-256</dt><dd>{report.harnessDigest||'未启动'}</dd></dl></details>
  </>}
  {(['business_error','environment_error'].includes(job.status))&&<TutorReportHelp id={job.id}/>}
 </section>;
}
