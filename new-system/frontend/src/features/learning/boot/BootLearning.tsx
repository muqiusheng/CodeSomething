import {LearningBookmark} from '../../bookmarks/BookmarkButton';
import {useCourseRead} from '../../../hooks/useCourseRead';
import {useLearningProgress} from '../../../hooks/useLearningProgress';
import {PageSkeleton} from '../../../components/shared/LoadingState';
import {useAuth} from '../../auth/AuthContext';
import {WebsiteStationNav} from '../../projects/WebsiteStationNav';
import {FrontendBridge} from './FrontendBridge';
import {taskWebsitePath} from './useTaskWebsiteChecklist';
import {CodeCompletion} from '../shared/CodeCompletion';
import {TutorProvider} from '../../tutor/TutorSession';
import {LessonTutorDrawer} from '../../tutor/LessonTutor';
import {WorkspaceLayout} from '../shared/WorkspaceLayout';
import {WorkspaceTaskPane} from '../shared/WorkspaceTaskPane';
import {WorkspaceDivider} from '../shared/WorkspaceDivider';
import {CourseSyllabus,ChapterBridge} from '../shared/CourseSyllabus';
import {PracticeSteps} from '../shared/PracticeSteps';
import {curriculumFor} from '../shared/curriculum';
import {isJourneyWorkspace,saveStudyTab} from '../journey/study-position';
import {keepJourney,lessonHref,nextMainLesson} from '../journey/catalog';
import {useRef,useEffect,useState,useCallback} from 'react';
import {Link,useParams,useSearchParams,useNavigate} from 'react-router-dom';
import {courseDisplayText,milestoneTitles,previewPosition,requiredChapter,saveLearningPosition,type CheckJob} from '../../../api/learning-api';
import {ChapterGuidance} from '../shared/ChapterGuidance';
import {LocalFirstWorkspace} from '../shared/LocalFirstWorkspace';
import {UnderstandingVerification} from '../shared/UnderstandingVerification';
import {CheckJobReport} from '../shared/CheckJobReport';
import {Tabs,TabsList,TabsTrigger,TabsContent} from '../../../components/ui/tabs';
import {Check} from 'lucide-react';
import '../../../styles/sql-learning.css';
import '../../../styles/boot-learning.css';
type Chapter={stageId:string;title:string;minutes:number;goal:string;concepts:{title:string;body:string}[];task:string;steps:string[];requirements:string[];pitfall:string;example:string;starterFiles:{path:string;content:string}[]};
type Course={title:string;subtitle:string;description:string;prerequisites:string[];outcomes:string[];chapters:Chapter[]};
export function BootLearning({project=false,course:givenCourse}:{project?:boolean;course?:string}) {
 const {config}=useAuth();
 const verifyRef=useRef<(()=>Promise<void>)|null>(null);
 const params=useParams(),navigate=useNavigate(),courseId=givenCourse||params.course||'boot-foundations';
 const [search,setSearch]=useSearchParams(),rawTab=search.get('tab')||'任务',tab=rawTab==='理解验证'?'检查报告':rawTab;
 const {data:course,error:courseError,reload:retryCourse}=useCourseRead<Course>('/courses/'+courseId+'/versions/1.0.0');
 const {progress,error:progressError,reload:retryProgress}=useLearningProgress('/learning/progress/'+courseId+'/1.0.0');
 const error=courseError||progressError;
 const taskProject=courseId==='task-manager';
 const workshop=taskProject||courseId==='boot-foundations';
 const [notice,setNotice]=useState('');
 const [job,setJob]=useState<CheckJob|null>(null),[token,setToken]=useState<string|undefined>();
 const route=(stage:string)=>'/learn/'+courseId+'/1.0/'+stage;
 const stage=params.stage||course?.chapters[0]?.stageId||'';
 const chapter=course?.chapters.find(c=>c.stageId===stage);
 const fromJourney=isJourneyWorkspace(search,courseId,stage);
 const required=requiredChapter(course?.chapters||[],stage,progress?.nextCodeStage);
 const positionReady=!!progress&&!!chapter;
 function changeTab(value:string){if(fromJourney)saveStudyTab(search,value);setSearch(keepJourney(search,{tab:value}));}
 useEffect(()=>{if(project||!positionReady||required||fromJourney)return;let active=true;void saveLearningPosition({courseId,courseVersion:'1.0.0',stageId:stage},tab==='教学'?'teaching':tab==='任务'?'task':'report',()=>active).then(value=>{if(active)setNotice(value)}).catch(e=>{if(active)setNotice(e instanceof Error?e.message:'位置保存失败')});return()=>{active=false}},[project,courseId,stage,tab,positionReady,required,fromJourney]);
 const onJob=useCallback((value:CheckJob|null,_identity:string,auth?:string)=>{setJob(value);setToken(auth)},[]);
 if(error&&(!course||!progress))return <div className="page narrow"><h1>课程暂时无法读取</h1><p role="alert">{error}</p><button className="button secondary" onClick={()=>{if(courseError)void retryCourse();if(progressError)void retryProgress();}}>重试</button></div>;
 if(!course||!progress)return <div className="page narrow"><PageSkeleton variant="course" label="正在读取课程…"/></div>;
 if(project&&taskProject&&search.get('tab')==='website')return <FrontendBridge progress={progress}/>;
 if(project)return <div className="page narrow boot-project">{workshop?<WebsiteStationNav station={taskProject?4:3}/>:<Link className="back-link" to="/projects">← 返回项目</Link>}<div className="bookmark-heading"><h1>{course.title}</h1><LearningBookmark title={course.title} source="课外项目库"/></div><p className="project-subtitle">{course.subtitle}</p><p>{courseDisplayText(course.description)}</p><section className="detail-section"><h2>完成后你会得到</h2><ul>{course.outcomes.map(o=><li key={o}>{courseDisplayText(o)}</li>)}</ul><h2>开始前</h2>{course.prerequisites.map(p=><p key={p}>{courseDisplayText(p)}</p>)}<p className="text-pill">{progress.completedCount}/{progress.totalCodeStages}关已通过检查</p><Link className="button primary" to={route(progress.nextCodeStage||course.chapters[0].stageId)}>进入学习</Link></section>{taskProject&&<section className="detail-section task-website-entry"><h2>装上真网页</h2><p>把待办网页接到自己做的任务接口，在浏览器里新增、修改、删除和翻页。</p><Link className="button secondary" to={taskWebsitePath}>打开网页联调工坊</Link></section>}<CourseSyllabus courseId={courseId} route={route}/></div>;
 if(!chapter)return <div className="page narrow"><h1>此章节不存在</h1><Link to={'/projects/'+courseId}>返回课程目录</Link></div>;
 const index=course.chapters.indexOf(chapter),completion=progress.completions.find(c=>c.stageId===stage);
 const next=course.chapters[index+1];
 const readingTasks=stage==='a-read';
 const teachingExample=readingTasks
  ? 'GET /api/tasks\n200 OK · 空表时返回 []\n\nGET /api/tasks/7\n200 OK · 查到时返回 {"id":7,"title":"读代码","completed":false}\n\nGET /api/tasks/999\n404 Not Found · {"message":"任务不存在"}'
  : chapter.example;
 const nextLesson=nextMainLesson(search,courseId,stage);
 const websiteNext=taskProject&&!next&&nextLesson?.courseId!==courseId;
 const nextHref=websiteNext?taskWebsitePath:nextLesson?lessonHref(nextLesson.id):next?route(next.stageId):'/projects/'+courseId;
 const nextLabel=websiteNext?'装上真网页':next?milestoneTitles[next.stageId]||next.title:undefined;
 const context={courseId,courseVersion:'1.0.0',stageId:stage};
 const steps=curriculumFor(courseId,stage).lessons;
 const usesLocalDatabase=stage==='boot-jdbc'||courseId==='task-manager';
 return <TutorProvider key={courseId+stage} scope={{courseId,courseVersion:'1.0.0',stageId:stage}} job={job} submissionId={job?.submissionId} token={token}><div className="page boot-learning"><header className="lesson-header-bar lesson-page-heading"><div className="header-title-group"><Link className="back-link" to={'/projects/'+courseId}>{course.title}</Link><h1>{milestoneTitles[stage]||chapter.title}</h1></div><div className="header-action-group"><LearningBookmark title={milestoneTitles[stage]||chapter.title} source={course.title}/><LessonTutorDrawer/>{taskProject&&<Link className="button secondary" to={taskWebsitePath}>装上真网页</Link>}<span className="text-pill" role="status">{required?previewPosition:completion?'本关已达标':`${index+1}/${course.chapters.length}章`}</span><details className="coding-chapters"><summary>章节目录</summary><nav className="boot-chapters" aria-label="课程章节">{course.chapters.map((c,i)=><Link key={c.stageId} to={route(c.stageId)} aria-current={c.stageId===stage?'step':undefined}><span className="chapter-order">{progress.completions.some(x=>x.stageId===c.stageId)?<><Check className="chapter-completion-icon" size={15} aria-hidden="true"/><span className="sr-only">已完成</span></>:i+1}</span>{milestoneTitles[c.stageId]||c.title}</Link>)}</nav></details><p className="boot-position" role="status">{required?'':notice}</p></div></header>
 <label className="boot-chapter-select">章节<select value={stage} onChange={e=>navigate(route(e.target.value))}>{course.chapters.map(c=><option key={c.stageId} value={c.stageId}>{progress.completions.some(x=>x.stageId===c.stageId)?'✓ ':''}{milestoneTitles[c.stageId]||c.title}</option>)}</select></label>
 {error&&<p role="alert">{error}</p>}
 <div className="boot-layout"><WorkspaceLayout className={'boot-content'+(workshop?' workshop-layout':'')} initialView={(taskProject&&search.get('mode')==='local')||courseId==='boot-foundations'?'code':'task'} practice={tab==='任务'}>
 <WorkspaceTaskPane className="coding-reading-pane" foldable={!workshop}><Tabs value={tab} onValueChange={changeTab}><TabsList className="tabs" aria-label="学习环节">{['教学','任务','检查报告'].map(t=><TabsTrigger key={t} value={t}>{t==='任务'?'动手实践':t}</TabsTrigger>)}</TabsList>
 <TabsContent value="教学"><article className="lesson-teaching"><ChapterBridge courseId={courseId} stageId={stage}/>{workshop&&<ChapterGuidance key={stage} stage={stage} section="lesson"/>}{!readingTasks&&<p>每章都在同一份工程上继续，保留前面写好的功能。</p>}<h2>本章要解决的问题</h2><p>{chapter.goal}</p>{chapter.concepts.map((c,i)=><section className="teaching-section" key={c.title}><h2>{i+1}. {c.title}</h2><p>{c.body}</p></section>)}<section className="teaching-section"><h2>从输入到输出</h2><pre tabIndex={0} role="region" aria-label="代码与命令，可横向滚动"><code>{teachingExample}</code></pre><p>{readingTasks?'先猜会返回什么，再用自己库里存在和不存在的编号各查一次。':'先预测结果，再运行代码核对。改变输入时，沿数据流定位变化发生在哪一层。'}</p></section><section className="teaching-section"><h2>容易混淆的地方</h2><p>{readingTasks?'没有任务时，列表仍然返回 200 和 []。只有按编号找某一条且确实不存在时，才返回 404。':courseDisplayText(chapter.pitfall)}</p><button className="button primary" onClick={()=>changeTab('任务')}>开始编程任务</button></section></article></TabsContent>
 <TabsContent value="任务"><section className="lesson-teaching"><PracticeSteps key={courseId+stage} scope={courseId+stage} courseId={courseId} stageId={stage} goal={chapter.goal}
  core={(current,select)=><section className="boot-core-steps" aria-labelledby="boot-steps-title"><h3 id="boot-steps-title">核心操作步骤</h3>
   <ol className="boot-task-steps" role="list">{steps.map((step,index)=><li key={step.id}>
    <button type="button" aria-current={index===current?'step':undefined} onClick={()=>select(index)}>
     <span className="boot-step-number" aria-hidden="true">{index+1}</span>
     {step.title}
    </button>
   </li>)}</ol>
  </section>}
  runReference={config?.enabled?<p>用右侧的「运行并检查」提交快照。本章使用的数据库与端口由隔离环境准备。</p>:courseId==='collaboration'?<>
   <p>部署演示默认端口 <code>5196</code>。</p>
   <pre><code>&amp; ./new-system/tooling/deploy-r7.ps1 -Action start -ProjectDirectory 你的工程绝对路径</code></pre>
  </>:usesLocalDatabase?<>
   <p>本地 MySQL 端口 <code>13318</code>，配置由练习脚本生成。</p>
   <pre><code>{'& ./new-system/tooling/start-boot-practice.ps1\n& ./new-system/runtime/boot-practice/run.ps1 -ProjectDirectory 你的工程绝对路径'}</code></pre>
  </>:<>
   <p>在工程根目录运行。默认端口 <code>8080</code>，可通过 <code>server.port</code> 调整。</p>
   <pre><code>mvn spring-boot:run</code></pre>
  </>}/></section></TabsContent>
 <TabsContent value="检查报告">{job?<CheckJobReport job={job} action={<CodeCompletion job={job} context={context} token={token} nextHref={nextHref} nextLabel={nextLabel} beforeComplete={()=>verifyRef.current?.()??Promise.resolve()}/>}/>:<p>尚未提交本关检查。在任务页保存快照并运行检查后，这里显示报告。</p>}<details className="supplementary-practice"><summary>选择题补充（可选）</summary><UnderstandingVerification courseId={courseId} courseVersion="1.0.0" stageId={stage} job={job} token={token} completion={completion} requiredStage={required} nextStage={course.chapters[index+1]?.stageId}/></details></TabsContent></Tabs></WorkspaceTaskPane>
 <WorkspaceDivider/><div className="boot-workspace-panel"><LocalFirstWorkspace key={courseId+stage} context={{courseId,courseVersion:'1.0.0',stageId:stage}} onJobChange={onJob} onContinue={()=>changeTab('检查报告')} verifyRef={verifyRef} nextLabel={nextLabel} nextHref={nextHref}/>{!workshop&&job?.status==='passed'&&<button className="button primary" onClick={()=>changeTab('检查报告')}>补充巩固（可选）</button>}</div>
 </WorkspaceLayout></div></div></TutorProvider>;
}
