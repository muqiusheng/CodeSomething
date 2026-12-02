import {LearningBookmark} from '../../bookmarks/BookmarkButton';
import {useCourseRead} from '../../../hooks/useCourseRead';
import {useLearningProgress} from '../../../hooks/useLearningProgress';
import {PageSkeleton} from '../../../components/shared/LoadingState';
import {localState} from '../../../api/browser-state.mjs';
import {useAuth} from '../../auth/AuthContext';
import {WebsiteStationNav} from '../../projects/WebsiteStationNav';
import {FrontendBridge} from './FrontendBridge';
import {TaskProjectExport} from './TaskProjectExport';
import {taskWebsitePath} from './useTaskWebsiteChecklist';
import {CodeCompletion} from '../shared/CodeCompletion';
import {TutorProvider} from '../../tutor/TutorSession';
import {LessonTutorDrawer} from '../../tutor/LessonTutor';
import {TaskLink} from '../../../components/layout/NewTabLink';
import {WorkspaceOutline} from '../shared/WorkspaceOutline';
import {WorkspaceLayout} from '../shared/WorkspaceLayout';
import {WorkspaceTaskPane} from '../shared/WorkspaceTaskPane';
import {WorkspaceDivider} from '../shared/WorkspaceDivider';
import {CourseSyllabus,ChapterBridge} from '../shared/CourseSyllabus';
import {PracticeSteps} from '../shared/PracticeSteps';
import {curriculumFor,resolveLesson} from '../shared/curriculum';
import {isJourneyWorkspace,saveStudyTab} from '../journey/study-position';
import {keepJourney,lessonHref,nextMainLesson} from '../journey/catalog';
import {useRef,useEffect,useState,useCallback} from 'react';
import {Link,useParams,useSearchParams} from 'react-router-dom';
import {courseDisplayText,milestoneTitles,previewPosition,refreshLearning,requiredChapter,saveLearningPosition,type CheckJob} from '../../../api/learning-api';
import {ChapterGuidance,StationRecap} from '../shared/ChapterGuidance';
import {WarmupPracticeBanner} from '../interactive/WarmupPracticeBanner';
import {LocalEnvironmentCheck} from '../shared/LocalEnvironmentCheck';
import {LocalFirstWorkspace} from '../shared/LocalFirstWorkspace';
import {UnderstandingVerification} from '../shared/UnderstandingVerification';
import {CheckJobReport} from '../shared/CheckJobReport';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '../../../components/ui/tabs';
import '../../../styles/sql-learning.css';
import '../../../styles/boot-learning.css';
type Chapter={stageId:string;title:string;minutes:number;goal:string;concepts:{title:string;body:string}[];task:string;steps:string[];requirements:string[];pitfall:string;example:string;starterFiles:{path:string;content:string}[]};
type Course={title:string;subtitle:string;description:string;prerequisites:string[];outcomes:string[];chapters:Chapter[]};
export function BootLearning({project=false,course:givenCourse}:{project?:boolean;course?:string}) {
 const {config}=useAuth();
 const verifyRef=useRef<(()=>Promise<void>)|null>(null);
 const params=useParams(),courseId=givenCourse||params.course||'boot-foundations';
 const [search,setSearch]=useSearchParams(),rawTab=search.get('tab')||'任务',tab=rawTab==='理解验证'?'检查报告':rawTab;
 const {data:course,error:courseError,reload:retryCourse}=useCourseRead<Course>('/courses/'+courseId+'/versions/1.0.0');
 const {progress,error:progressError,reload:retryProgress}=useLearningProgress('/learning/progress/'+courseId+'/1.0.0');
 const error=courseError||progressError;
 const taskProject=courseId==='task-manager';
 const [notice,setNotice]=useState('');
 const [job,setJob]=useState<CheckJob|null>(null),[token,setToken]=useState<string|undefined>();
 const passedJob = taskProject && job?.status === 'passed' ? job.id : undefined;
 useEffect(()=>{if(passedJob)refreshLearning('task-manager');},[passedJob]);
 const route=(stage:string)=>'/learn/'+courseId+'/1.0/'+stage;
 const stage=params.stage||course?.chapters[0]?.stageId||'';
 const chapter=course?.chapters.find(c=>c.stageId===stage);
 const fromJourney=isJourneyWorkspace(search,courseId,stage);
 const required=requiredChapter(course?.chapters||[],stage,progress?.nextCodeStage);
 const positionReady=!!progress&&!!chapter;
 function changeTab(value:string){if(fromJourney)saveStudyTab(search,value);setSearch(keepJourney(search,{...(search.get('lesson')?{lesson:search.get('lesson')!}:{}),...(taskProject&&search.get('mode')==='local'?{mode:'local'}:{}),tab:value}));}
 useEffect(()=>{
  const pane=document.querySelector<HTMLElement>('.boot-learning .workshop-reading');
  if(pane)pane.scrollTop=0;
 },[tab,stage]);
 useEffect(()=>{if(project||!positionReady||required||fromJourney)return;let active=true;void saveLearningPosition({courseId,courseVersion:'1.0.0',stageId:stage},tab==='教学'?'teaching':tab==='任务'?'task':'report',()=>active).then(value=>{if(active)setNotice(value)}).catch(e=>{if(active)setNotice(e instanceof Error?e.message:'位置保存失败')});return()=>{active=false}},[project,courseId,stage,tab,positionReady,required,fromJourney]);
 const onJob=useCallback((value:CheckJob|null,_identity:string,auth?:string)=>{setJob(value);setToken(auth)},[]);
 if(error&&(!course||!progress))return <div className="page narrow"><h1>课程暂时无法读取</h1><p role="alert">{error}</p><button className="button secondary" onClick={()=>{if(courseError)void retryCourse();if(progressError)void retryProgress();}}>重试</button></div>;
 if(!course||!progress)return <div className="page narrow"><PageSkeleton variant="course" label="正在读取课程…"/></div>;
 if(project&&taskProject&&search.get('tab')==='website')return <FrontendBridge progress={progress}/>;
 if(project)return <div className="page narrow boot-project">{courseId!=='collaboration'?<WebsiteStationNav station={taskProject?4:3}/>:<Link className="back-link" to="/projects">← 返回项目</Link>}<div className="bookmark-heading"><h1>{course.title}</h1><LearningBookmark title={course.title} source="课外项目库"/></div><p className="project-subtitle">{course.subtitle}</p><p>{courseDisplayText(course.description)}</p><section className="detail-section"><h2>完成后你会得到</h2><ul>{course.outcomes.map(o=><li key={o}>{courseDisplayText(o)}</li>)}</ul><h2>开始前</h2>{course.prerequisites.map(p=><p key={p}>{courseDisplayText(p)}</p>)}<p className="text-pill">{progress.completedCount}/{progress.totalCodeStages}关已通过检查</p><TaskLink className="button primary" to={route(progress.nextCodeStage||course.chapters[0].stageId)}>进入学习</TaskLink>{courseId==='boot-foundations'&&<LocalEnvironmentCheck/>}</section>{taskProject&&<section className="detail-section task-website-entry"><h2>装上真网页</h2><p>把待办网页接到自己做的任务接口，在浏览器里新增、修改、删除和翻页。</p><TaskLink className="button secondary" to={taskWebsitePath}>打开网页联调工坊</TaskLink> <TaskProjectExport progress={progress}/><LocalEnvironmentCheck/></section>}<CourseSyllabus courseId={courseId} route={route}/></div>;
 if(!chapter)return <div className="page narrow"><h1>此章节不存在</h1><Link to={'/projects/'+courseId}>返回课程目录</Link></div>;
 const index=course.chapters.indexOf(chapter),completion=progress.completions.find(c=>c.stageId===stage);
 const next=course.chapters[index+1];
 const readingTasks=stage==='a-read';
 const teachingExample=readingTasks
  ? 'GET /api/tasks\n200 OK · 空表时返回 []\n\nGET /api/tasks/7\n200 OK · 查到时返回 {"id":7,"title":"读代码","completed":false}\n\nGET /api/tasks/999\n404 Not Found · {"message":"任务不存在"}'
  : chapter.example;
 const nextLesson=nextMainLesson(search,courseId,stage);
 const websiteNext=taskProject&&!next&&nextLesson?.courseId!==courseId;
 const nextHref=websiteNext?taskWebsitePath:nextLesson?lessonHref(nextLesson.id):next?route(next.stageId):courseId==='boot-foundations'?'/learn/task-manager/1.0/a-read':'/projects/'+courseId;
 const nextLabel=websiteNext?'网页联调工坊':next?milestoneTitles[next.stageId]||next.title:courseId==='boot-foundations'?'项目 A · 读取任务':undefined;
 const context={courseId,courseVersion:'1.0.0',stageId:stage};
 const steps=curriculumFor(courseId,stage).lessons;
 const micro=courseId==='boot-foundations'||taskProject;
 const hasUnitOutline=micro||courseId==='collaboration';
 const taskUnits=taskProject&&(!fromJourney||search.has('lesson'));
 const lessonId=search.get('lesson')||(hasUnitOutline?localState.getItem('cs-practice-lessons-v2-'+courseId+stage):null);
 const unitIndex=resolveLesson(steps,lessonId);
 const unit=steps[unitIndex];
 function selectLesson(nextId:string){
  try{localState.setItem('cs-practice-lessons-v2-'+courseId+stage,nextId);}catch{/* keep URL state */}
  setSearch(keepJourney(search,{lesson:nextId,tab,...(taskProject&&search.get('mode')==='local'?{mode:'local'}:{})}),{replace:true});
 }
 const outlineItems=course.chapters.flatMap(c=>{
  const done=progress.completions.some(entry=>entry.stageId===c.stageId);
  const title=milestoneTitles[c.stageId]||c.title;
  const plan=curriculumFor(courseId,c.stageId);
  return hasUnitOutline&&plan.lessons.length?plan.lessons.map(step=>({
   id:c.stageId+'/'+step.id,title:step.title,group:plan.title,done,href:route(c.stageId)+'?'+new URLSearchParams({lesson:step.id,...(taskProject&&search.get('mode')==='local'?{mode:'local'}:{})}),
  })):[{id:c.stageId,title,done,href:route(c.stageId)}];
 });
 const currentOutline=taskProject&&!taskUnits?'':hasUnitOutline&&unit?stage+'/'+unit.id:stage;
 const nextUnit=micro&&!taskProject?steps[unitIndex+1]:undefined;
 const continueHref=nextUnit?route(stage)+'?lesson='+nextUnit.id:nextHref;
 const continueLabel=nextUnit?.title||nextLabel;
 const usesLocalDatabase=stage==='boot-jdbc'||courseId==='task-manager';
 return <TutorProvider key={courseId+stage} scope={{courseId,courseVersion:'1.0.0',stageId:stage}} job={job} submissionId={job?.submissionId} token={token}><div className="page boot-learning"><header className="lesson-header-bar lesson-page-heading"><div className="header-title-group"><Link className="back-link" to={'/projects/'+courseId}>{course.title}</Link><h1>{milestoneTitles[stage]||chapter.title}</h1></div><div className="header-action-group"><LearningBookmark title={milestoneTitles[stage]||chapter.title} source={course.title}/><LessonTutorDrawer/>{taskProject&&<Link className="button secondary" to={taskWebsitePath+(stage==='a-read'?'&feature=read':stage==='a-create'?'&feature=create':'')}>网页联调工坊</Link>}<span className="text-pill" role="status">{required?previewPosition:completion?'本关已达标':`${index+1}/${course.chapters.length}章`}</span><p className="boot-position" role="status">{required?'':notice}</p></div></header>
 {error&&<p role="alert">{error}</p>}
 <WorkspaceOutline items={outlineItems} current={currentOutline} formalProgress={taskProject?{completed:progress.completedCount,total:progress.totalCodeStages}:undefined}><div className="boot-layout"><WorkspaceLayout className="boot-content workshop-layout" initialView={(taskProject&&search.get('mode')==='local')||courseId==='boot-foundations'?'code':'task'} practice={tab==='任务'}>
 <WorkspaceTaskPane className="coding-reading-pane workshop-reading" foldable={false}><Tabs value={tab} onValueChange={changeTab}><TabsList className="tabs" aria-label="学习环节">{['教学','任务','检查报告'].map(t=><TabsTrigger key={t} value={t} data-workshop-practice={t==='任务'||undefined}>{t==='任务'?'动手实践':t}</TabsTrigger>)}</TabsList>
 <TabsContent value="教学"><article className="lesson-teaching">{courseId==='boot-foundations'&&<WarmupPracticeBanner lessonId={stage==='boot-jdbc'?'sql-01-visual-where':'http-03-java-to-endpoint'}/>}<ChapterBridge courseId={courseId} stageId={stage}/><ChapterGuidance key={stage} stage={stage} lessonId={taskUnits?unit?.id:undefined} section="lesson"/>{!readingTasks&&<p>每章都在同一份工程上继续，保留前面写好的功能。</p>}<h2>本章要解决的问题</h2><p>{chapter.goal}</p>{chapter.concepts.map((c,i)=><section className="teaching-section" key={c.title}><h2>{i+1}. {c.title}</h2><p>{c.body}</p></section>)}<section className="teaching-section"><h2>从输入到输出</h2><pre tabIndex={0} role="region" aria-label="代码与命令，可横向滚动"><code>{teachingExample}</code></pre><p>{readingTasks?'先猜会返回什么，再用自己库里存在和不存在的编号各查一次。':'先预测结果，再运行代码核对。改变输入时，沿数据流定位变化发生在哪一层。'}</p></section><section className="teaching-section"><h2>容易混淆的地方</h2><p>{readingTasks?'没有任务时，列表仍然返回 200 和 []。只有按编号找某一条且确实不存在时，才返回 404。':courseDisplayText(chapter.pitfall)}</p><button className="button primary" onClick={()=>changeTab('任务')}>开始编程任务</button></section></article></TabsContent>
 <TabsContent value="任务"><section className="lesson-teaching workshop-task-article"><PracticeSteps key={courseId+stage} scope={courseId+stage} courseId={courseId} stageId={stage} goal={chapter.goal}
  codeHint={courseId==='collaboration'?chapter.example:undefined} preferUnit={courseId==='boot-foundations'||taskUnits||courseId==='collaboration'} currentLessonId={hasUnitOutline?unit?.id:undefined} onSelectLesson={selectLesson} acceptanceItems={chapter.requirements}
  runReference={config?.enabled?<p>用右侧的「运行并检查」提交快照。本章使用的数据库与端口由隔离环境准备。</p>:courseId==='collaboration'?<>
   <p>在本机独立工程目录运行。配置环境变量 <code>SPRING_DATASOURCE_URL</code>、<code>SPRING_DATASOURCE_USERNAME</code>、<code>SPRING_DATASOURCE_PASSWORD</code> 指向自己的 MySQL 练习库，执行 <code>mvn test</code> 与 <code>mvn spring-boot:run</code>（默认端口 <code>5196</code>）。</p>
  </>:usesLocalDatabase?<>
   <p>在工程根目录配置环境变量 <code>SPRING_DATASOURCE_URL</code>、<code>SPRING_DATASOURCE_USERNAME</code>、<code>SPRING_DATASOURCE_PASSWORD</code> 连接你的本机 MySQL 练习库（或本地练习实例端口 <code>13318</code>），再执行以下命令启动：</p>
   <pre><code>{'mvn test\nmvn spring-boot:run'}</code></pre>
  </>:<>
   <p>在工程根目录运行。默认端口 <code>8080</code>，可通过 <code>server.port</code> 调整。</p>
   <pre><code>mvn spring-boot:run</code></pre>
  </>}/>{micro&&stage==='boot-jdbc'&&unit?.id==='lesson-6'&&<StationRecap station="boot"/>}{taskUnits&&stage==='a-transfer'&&unit?.id==='lesson-3'&&<><StationRecap station="task"/><TaskProjectExport progress={progress}/></>}</section></TabsContent>
 <TabsContent value="检查报告">{job?<CheckJobReport job={job} action={<CodeCompletion job={job} context={context} token={token} nextHref={nextHref} nextLabel={nextLabel} beforeComplete={()=>verifyRef.current?.()??Promise.resolve()}/>}/>:<p>尚未提交本关检查。在任务页保存快照并运行检查后，这里显示报告。</p>}<details className="supplementary-practice"><summary>选择题补充（可选）</summary><UnderstandingVerification courseId={courseId} courseVersion="1.0.0" stageId={stage} job={job} token={token} completion={completion} requiredStage={required} nextStage={course.chapters[index+1]?.stageId}/></details></TabsContent></Tabs></WorkspaceTaskPane>
 <WorkspaceDivider/><div className="boot-workspace-panel"><LocalFirstWorkspace key={courseId+stage} context={{courseId,courseVersion:'1.0.0',stageId:stage}} onJobChange={onJob} onContinue={()=>changeTab('检查报告')} verifyRef={verifyRef} nextLabel={continueLabel} nextHref={continueHref}/></div>
 </WorkspaceLayout></div></WorkspaceOutline></div></TutorProvider>;
}
