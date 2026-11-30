import {DifficultyBadge} from '../../components/shared/DifficultyBadge';
import {TaskLink} from '../../components/layout/NewTabLink';
import {ArrowRight, Check, Circle, Clock3} from 'lucide-react';
import { useLocation} from 'react-router-dom';
import {modulesForCourse} from '../learning/journey/catalog';
import {JourneyDirectory} from '../learning/journey/JourneyDirectory';
import {useAuth} from '../auth/AuthContext';
import {readWebProgress, webDraftOwner} from '../learning/web-basics/draft';
import {taskWebsiteChecks,useTaskWebsiteChecklist} from '../learning/boot/useTaskWebsiteChecklist';
import {tliasChapters} from '../learning/tlias/tlias-course';
import {WebsiteRecipes} from './WebsiteRecipes';
import {useWebsiteProgress} from './useWebsiteProgress';
import {defaultCourseEntryHref,taskApiPassed,websiteCapabilities,type WebsiteCourse} from './website-progress';
import {pathStages, webBasicsPath} from './path-stages';
import '../../styles/website-path.css';

const capabilityLabels=['Java 响应','JSON 接口','数据库','Spring Boot','待办网站','进阶作品'];
const stageBadges=['01','02','03'];
const stageTags=['第一阶段','第二阶段','第三阶段'];

function describeResumeTarget(href:string,webDone:number,pending:boolean):{stageLabel:string;nextTitle:string;cta:string}{
 if(href.startsWith('/learn/web-basics')){
  return {stageLabel:'第一阶段 · 第 1 步',nextTitle:'亲手搭出我的第一个极简网页（已完成 '+webDone+'/4 节）',cta:webDone===0?'从第 1 步开始':'继续第 '+(Math.min(4,webDone+1))+' 节'};
 }
 if(href.includes('http-json')||href.includes('backend-foundations')){
  return {stageLabel:'第一阶段 · 第 2 步',nextTitle:'让 Java 给网页回话（HTTP / JSON 基础）',cta:'继续 Java 接口练习'};
 }
 if(href.includes('/learn/sql')||href.includes('sql-foundations')){
  return {stageLabel:'第一阶段 · 第 3 步',nextTitle:'给网站装上永久记忆（任务数据实验室）',cta:'继续 MySQL 练习'};
 }
 if(href.includes('boot-foundations')){
  return {stageLabel:'第二阶段 · 准备后台引擎',nextTitle:'接口启动实验室（Spring Boot + JDBC）',cta:'继续 Boot 练习'};
 }
 if(href.includes('task-manager')){
  return {stageLabel:'第二阶段 · 拼装待办网站',nextTitle:href.includes('website')?'网页联调工坊 · 把网页接到真实接口':'个人任务管理 · 项目 A 后端接口',cta:'继续拼装网站'};
 }
 if(href.includes('collaboration')){
  return {stageLabel:'第三阶段 · 进阶实战',nextTitle:'项目 B · 多人登录与权限协作',cta:'继续项目 B'};
 }
 if(href.includes('tlias')){
  return {stageLabel:'第三阶段 · 进阶实战',nextTitle:'Tlias · 多表教务后台实战',cta:'继续 Tlias 实战'};
 }
 if(href.includes('portfolio')){
  return {stageLabel:'第三阶段 · 独立作品',nextTitle:'独立作品 C · 手把手作品工坊',cta:'继续我的作品'};
 }
 return {stageLabel:'学习进度',nextTitle:pending?'正在读取你的续学位置…':'亲手搭出我的第一个极简网页',cta:'继续这一步'};
}

export function LearningPath() {
 const {hash} = useLocation();
 const records = useWebsiteProgress();
 const {courses, failures, position, pending, retry, works, resume} = records;
 const {selected} = useTaskWebsiteChecklist();
 const {user,config} = useAuth();
 const webDone = readWebProgress(webDraftOwner(user?.userId,config?.enabled)).passed.filter(Boolean).length;
 const unavailable = failures.size > 0 || Boolean(resume.error && !resume.data);
 const capabilities=websiteCapabilities(courses,works.data,position,failures,resume.data?.session?.courseId,selected.size);
 const litCount = capabilities.filter(item => item.state === '已点亮').length;
 const httpEntryHref = defaultCourseEntryHref('http-json-basics', courses['http-json-basics']);
 const sqlEntryHref = defaultCourseEntryHref('sql-foundations', courses['sql-foundations']);
 const collaborationEntryHref = defaultCourseEntryHref('collaboration',courses.collaboration);
 const tliasEntryHref = records.tlias ? '/learn/tlias/'+records.tlias : defaultCourseEntryHref('tlias');
 const startHref = position?.href ?? (webDone < 4 ? webBasicsPath : httpEntryHref);
 const summary = describeResumeTarget(startHref, webDone, pending);

 function status(id:string) {
  if(id==='web-basics') return {text:webDone+' / 4 节已通过 · 本浏览器',complete:webDone>=4};
  if(id==='portfolio'){
   const ready=works.data?works.data.filter(work=>work.state==='evidence-ready').length:0;
   return works.data?{text:ready+' / '+works.data.length+' 件作品证据齐备',complete:ready>0}:undefined;
  }
  if(id==='tlias') return {text:tliasChapters.find(chapter=>chapter.id===records.tlias)?.title ?? '资料自查 · '+tliasChapters.length+' 章',complete:false};
  if(id==='bridge') return {text:selected.size+' / '+taskWebsiteChecks.length+' 项联调自查',complete:selected.size===taskWebsiteChecks.length};
  if(id==='create'||id==='interact'){
   const required=id==='create'?['a-create']:['a-update-delete','a-validation','a-pagination'];
   const progress=courses['task-manager'];
   if(!progress)return;
   const completed=required.filter(stage=>progress.completions.some(item=>item.stageId===stage)).length;
   return {text:completed+' / '+required.length+' 个正式关卡',complete:completed===required.length};
  }
  const course = courses[(id==='read'?'boot-foundations':id) as WebsiteCourse];
  return course ? {text:course.completedCount+' / '+course.totalCodeStages+' 个正式关卡',complete:course.completedCount>=course.totalCodeStages&&course.totalCodeStages>0}:undefined;
 }

 return <div className="page path-page website-path" data-tour-ready="explore-home">
  <section className="website-command" aria-labelledby="website-path-title">
   <header className="website-command-heading">
    <div><h1 id="website-path-title">从零做网站</h1><p>先搭自己的待办网页，再给它接上 Java 和 MySQL。透视镜与 2 分钟热身小练已融入各对应章节。</p></div>
   </header>
   <div className="website-start" data-tour="explore-start">
    <div className="website-start-info">
     <div className="website-start-eyebrow">
      <span className="website-stage-pill">{summary.stageLabel}</span>
      <span className="website-start-meter">已点亮能力 {litCount} / {capabilities.length}</span>
     </div>
     <h2>{summary.nextTitle}</h2>
     <progress className="website-progress-bar" max={capabilities.length} value={litCount} aria-label="建站能力整体进度"/>
    </div>
    <TaskLink className="button primary website-start-cta" to={startHref}>{summary.cta} <ArrowRight size={17} aria-hidden="true"/></TaskLink>
   </div>
   <details className="website-evidence">
    <summary>查看建站能力记录（{litCount} / {capabilities.length} 已点亮）</summary>
    <ul className="website-milestones" aria-label="建站能力记录">{capabilities.map(({title,detail,state},index)=><li key={title} data-state={state} title={detail?title+' · '+detail:title}>
     {state==='已点亮'?<Check size={14} aria-hidden="true"/>:<Circle size={13} aria-hidden="true"/>}
     <span>{capabilityLabels[index]}</span><small>{state}</small>{detail&&<span className="sr-only">{detail}</span>}
    </li>)}</ul>
   </details>
   {unavailable && <button className="text-button" type="button" onClick={retry}>重新读取学习记录</button>}
  </section>
  <section className="website-map website-stage-map" aria-label="建站路线">
   {pathStages.map((stage,index)=><section className="website-stage" data-stage={index+1} key={stage.title} aria-labelledby={'website-stage-'+index}>
    <header className="website-stage-header" data-tour={index===0?"explore-stages":undefined}>
     <span className="website-stage-badge" aria-hidden="true">{stageBadges[index]}</span>
     <div className="website-stage-title">
      <div className="website-stage-heading-row">
       <h2 id={'website-stage-'+index}>{stageTags[index]} · {stage.title}</h2>
       <DifficultyBadge level={stage.level} to={stage.through}/>
      </div>
      <p>{stage.goal}</p>
     </div>
    </header>
    <ol className="website-stage-grid" role="list">
     {stage.entries.map((entry,entryIndex)=>{
      const progress=status(entry.id);
      const entryHref=entry.id==='http-json-basics'?httpEntryHref:entry.id==='sql-foundations'?sqlEntryHref:
        entry.id==='collaboration'?collaborationEntryHref:entry.id==='tlias'?tliasEntryHref:entry.href;
      const isCurrent=startHref===entryHref||(entry.id==='web-basics'&&startHref.startsWith('/learn/web-basics'));
      return <li key={entry.id} className="website-stage-card" data-complete={progress?.complete||undefined} data-current={isCurrent||undefined}>
       <div className="website-card-head">
        <h3>{index===0?(entryIndex+1)+'. ':''}{entry.title}</h3>
        {progress?.complete&&<span className="website-done-badge"><Check size={12} aria-hidden="true"/>已通关</span>}
       </div>
       <div className="website-station-meta"><DifficultyBadge level={entry.level}/>{'detail' in entry&&<span>{entry.detail}</span>}{'time' in entry&&<span><Clock3 size={14} aria-hidden="true"/>{entry.time}</span>}</div>
       <p>{entry.result}</p>
       {progress&&<small className="website-card-progress">{progress.text}</small>}
       <div className="website-station-actions"><TaskLink className={`button ${isCurrent?'primary':'secondary'}`} to={entryHref}>{entry.action}<ArrowRight size={15} aria-hidden="true"/></TaskLink></div>
       {('links' in entry||'course' in entry)&&<details className="website-stage-details">
        <summary>{'links' in entry?'配套关卡与网页步骤':'详细章节与逐课练习'}</summary>
        {'links' in entry&&<ul>{entry.links.map(([label,href])=><li key={href}><TaskLink to={href}>{label}</TaskLink></li>)}</ul>}
        {'course' in entry&&<JourneyDirectory newTabs selection={modulesForCourse(entry.course)} from="/path" label={entry.title+'逐课练习'}/>}
       </details>}
      </li>;
     })}
    </ol>
    {index===1&&<details className="website-recipe-details" open={hash==='#website-recipes'||undefined}>
     <summary>选做 · 换张表就是另一个网站 <DifficultyBadge level="实战"/></summary>
     <WebsiteRecipes hideHeading finished={taskApiPassed(courses['task-manager']) && selected.size===taskWebsiteChecks.length}/>
    </details>}
   </section>)}
  </section>
 </div>;
}
