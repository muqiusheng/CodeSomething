import {PracticeExpected,PracticeTarget} from '../shared/PracticeInstruction';
import {TaskLink} from '../../../components/layout/NewTabLink';
import {Link} from 'react-router-dom';
import {type JourneyLesson, groupedLessons, lessonHref, mainLessons, workspaceHref} from './catalog';
import {firstResponse} from './foundations';
import {saveStudyPosition} from './study-position';
import type {WorkspaceMode} from '../shared/WorkspaceLayout';
import {CopyableCode} from '../shared/CopyableCode';
import {taskWebsitePath} from '../boot/useTaskWebsiteChecklist';
import '../../../styles/journey.css';

export const firstMain = `public class TaskServer {
    public static void main(String[] args) {
        System.out.println("今天我写出了第一个程序");
    }
}`;

const sendJson = `$body = @{ title = '我的一条任务'; completed = $false } | ConvertTo-Json
$response = Invoke-WebRequest -Method Post -Uri 'http://127.0.0.1:8080/api/tasks' -ContentType 'application/json; charset=utf-8' -Body $body
$response.StatusCode
$response.Content`;

const login = `$credentials = @{ username = '你的练习账号'; password = '课程提供的练习密码' } | ConvertTo-Json
$login = Invoke-RestMethod -Method Post -Uri 'http://127.0.0.1:5195/api/auth/login' -ContentType 'application/json; charset=utf-8' -Body $credentials
$headers = @{ Authorization = "Bearer $($login.token)" }
Invoke-WebRequest -Uri 'http://127.0.0.1:5195/api/auth/me' -Headers $headers`;

const collaborationRun = String.raw`mvn -DskipTests package
java -jar target/boot-lab.jar --server.port=5195`;

export const composeExample = `services:
  db:
    image: mysql:8.4
    environment:
      MYSQL_DATABASE: cs_lab
      MYSQL_USER: learner
      MYSQL_PASSWORD: \${PRACTICE_DB_PASSWORD:?Set PRACTICE_DB_PASSWORD}
      MYSQL_ROOT_PASSWORD: \${PRACTICE_ROOT_PASSWORD:?Set PRACTICE_ROOT_PASSWORD}
    volumes:
      - mysql-data:/var/lib/mysql
      - ./schema.sql:/docker-entrypoint-initdb.d/01-schema.sql:ro
    healthcheck:
      test: [CMD, mysqladmin, ping, -h, localhost]
      interval: 5s
      timeout: 3s
      retries: 20
  app:
    image: eclipse-temurin:21-jdk-jammy
    command: [java, -jar, /app.jar, --server.address=0.0.0.0, --server.port=8080]
    ports: ["127.0.0.1:5197:8080"]
    volumes:
      - ./compose-app.jar:/app.jar:ro
    environment:
      SPRING_DATASOURCE_URL: jdbc:mysql://db:3306/cs_lab?allowPublicKeyRetrieval=true&useSSL=false
      SPRING_DATASOURCE_USERNAME: learner
      SPRING_DATASOURCE_PASSWORD: \${PRACTICE_DB_PASSWORD:?Set PRACTICE_DB_PASSWORD}
    depends_on:
      db:
        condition: service_healthy
volumes:
  mysql-data:`;

const checkpoints = new Set(['11','14','15','16','18','20','21','22','24','27','30','38','41','42','44','45','46','48','51','52','53','54','56','57','58','64']);

export const lessonLabel = (lesson: JourneyLesson) => lesson.elective?`补练 ${lesson.number}`:`第 ${lesson.number} 节`;

export function LessonContent({lesson, embedded=false, from, onOpenWorkspace,workspaceMode}:{lesson:JourneyLesson;embedded?:boolean;from?:string;onOpenWorkspace?:()=>void;workspaceMode?:WorkspaceMode}){
 const web=embedded&&workspaceMode!=='local'&&lesson.courseId==='http-json-basics';
 const bootWeb=embedded&&workspaceMode!=='local'&&lesson.courseId==='boot-foundations';
 const browser=web||bootWeb;
 const browserNotes:Record<string,{action:string;result:string}> = {
  '03':{action:'在处理器里打印本次请求的方法和路径，再点「运行并检查」。',result:'日志中出现测试请求的路径。启动消息只在程序启动时执行。'},
  '04':{action:'保存原句，在 taskMessage 的返回值末尾加「（新版）」，再点「运行并检查」。',result:'最新响应显示新版文字，先前的报告对应旧快照。'},
  '05':{action:'继续用网页里的 TaskServer.java。改返回的文字，再运行同一份文件。',result:'迷你网页显示这次返回的文字，当前草稿仍可继续编辑。'},
  '06':{action:'核对 main 的名字、参数和类名。留意编译与启动日志，然后运行当前版本。',result:'报告显示程序是否启动以及探针是否收到响应。'},
 };
 const browserNote=browserNotes[lesson.id];
 const browserFirstProgram=web&&lesson.id==='01';
 const browserFirstResponse=web&&lesson.id==='02';
 const example = lesson.id==='01'?firstMain:lesson.id==='02'?firstResponse:undefined;
 const showRequest = !bootWeb && /POST|PUT|DELETE|令牌|token|PowerShell/.test(lesson.run) && !['sql-foundations','http-json-basics'].includes(lesson.courseId);
 const sequence=lesson.elective?groupedLessons[lesson.module]:mainLessons;
 const next=sequence[sequence.indexOf(lesson)+1];
 const finishTaskWebsite=!lesson.elective&&lesson.stage==='a-transfer'&&next?.courseId!=='task-manager';
 return <div className="journey-lesson-content">
  {embedded&&<header><p>{lessonLabel(lesson)}</p><h2>{lesson.title}</h2></header>}
  <details className="journey-start practice-before"><summary>改动前</summary><p>{bootWeb?'在右侧打开本章要修改的 Java 文件，沿用当前网页工程。':browserFirstProgram?'在代码区打开 TaskServer.java，找到 main 方法。':browserFirstResponse?'打开上一节写的 TaskServer.java。这一节让 Java 回答浏览器的一次请求。':web?'在网页代码区继续修改同一个 TaskServer.java。':lesson.start}</p></details>
  <section className="journey-task" aria-label="这节要写的代码">
   <PracticeTarget file={lesson.file}>{browserFirstProgram?'在 main 的花括号里写一句 System.out.println，把引号里的文字换成你自己的话。旧草稿里如果还有创建和启动 HTTP 服务器的语句，先把它们注释掉。':browserFirstResponse?'按示例在同一个类里创建 HTTP 服务、注册路径，然后补上 taskMessage 方法，返回你自己的句子。':browser&&browserNote?browserNote.action:bootWeb&&lesson.stage==='boot-start'&&/Initializr|启动类的 main/.test(lesson.action)?'打开工程中的 pom.xml 和 Application.java，核对 Web 依赖和启动入口，然后按本章拆解编写健康接口。':bootWeb?lesson.action.replace('由 IDEA 导入 Spring 注解和 java.util.Map。','在文件开头导入用到的 Spring 注解和 java.util.Map。'):lesson.action}</PracticeTarget>
   {example&&<details open={lesson.id==='01'||undefined}><summary>{lesson.id==='01'?'查看要输入的代码':'展开第一个可运行的 HTTP 示例'}</summary><CopyableCode key={example} code={example}/></details>}
   {lesson.id==='62'&&<details open><summary>compose.yaml 起步示例</summary><pre tabIndex={0} aria-label="Compose 示例"><code>{composeExample}</code></pre></details>}
  </section>
  <section aria-label="运行和核对">
   <h2>怎么运行</h2><p>{browserFirstProgram?'点「运行并检查」，在运行结果里看你写的那句话。':browserFirstResponse?'点「运行并检查」，在迷你网页预览里看你的句子。改完后再运行一次，对照前后变化。':browser?'点「运行并检查」，对照本章探针的实际响应和日志。改动后再次运行，就能看到新结果。':lesson.run}</p>
   {lesson.courseId==='collaboration'&&lesson.stage!=='b-deploy'&&<details open={lesson.id==='49'||undefined}><summary>在本地启动项目 B 进行验证</summary><p>在项目 B 根目录打包并启动应用（先配置本地数据库连接环境变量 <code>SPRING_DATASOURCE_URL</code>、<code>SPRING_DATASOURCE_USERNAME</code>、<code>SPRING_DATASOURCE_PASSWORD</code>）。也可以直接在代码区点击「运行并检查」提交隔离检查。</p><pre tabIndex={0} aria-label="项目 B 启动命令"><code>{collaborationRun}</code></pre></details>}
   {showRequest&&<details><summary>在 PowerShell 发请求的示例</summary><p>端口以当前程序为准。把地址、方法和输入换成本节给出的值。对照本节预期判断结果。</p><pre tabIndex={0} aria-label="PowerShell 请求示例"><code>{lesson.courseId==='collaboration'?login:lesson.stage==='boot-http'?sendJson.replace('/api/tasks','/api/echo'):sendJson}</code></pre></details>}
   <PracticeExpected>{browserFirstResponse?'预览显示你写的句子和实际 HTTP 状态。改一句再运行，预览会随这次响应更新。':browser&&browserNote?browserNote.result:lesson.result}</PracticeExpected>
   {lesson.id==='02'&&!browserFirstResponse&&<p>点「运行并检查」让网站请求这个接口，自动核对状态码、纯文本格式和正文。想自己用浏览器体验时，可再从 IDEA 启动。</p>}
   {lesson.id==='01'&&!browserFirstProgram&&<p>保存 TaskServer.java 后，在本节工程工作区点「运行并检查」。系统会运行 main，检查程序是否正常退出并打印了非空文字。</p>}
   {checkpoints.has(lesson.id)&&<p><strong>正式验证</strong> {lesson.id==='11'?'先按上面的步骤核对 200 和 404，再到工作区提交。这里的检查验证服务能持续响应请求。':'在工程工作区提交本章检查。'}通过后点「完成本关编码」保存进度，再继续。{lesson.courseId==='sql-foundations'&&'SQL 关使用「提交正式检查」。'}</p>}
  </section>
  <details className="journey-troubleshoot"><summary>卡住时先查这里</summary><p>{browser?'从运行结果展开检查明细或日志，定位报错的文件和行号。修正后再次运行核对。':lesson.troubleshoot}</p></details>
  <div className="journey-actions">
   {embedded&&onOpenWorkspace&&<button type="button" className="btn button primary" onClick={onOpenWorkspace}>转到当前代码</button>}
   {embedded?<Link className="btn button secondary" to={lessonHref(lesson.id,from)} onClick={()=>saveStudyPosition(lesson)}>回到全流程课程</Link>:<TaskLink className="btn button primary" data-tour="explore-code" to={workspaceHref(lesson,from)} onClick={()=>saveStudyPosition(lesson,true)}>{lesson.courseId==='portfolio'?'打开作品工作台':'打开本节工程工作区'}</TaskLink>}
   {embedded&&finishTaskWebsite&&<Link className="btn button secondary" to={taskWebsitePath}>装上真网页</Link>}
   {embedded&&!finishTaskWebsite&&next&&!['01','02'].includes(lesson.id)&&<Link className="btn button secondary" to={lessonHref(next.id,from)} onClick={()=>saveStudyPosition(next)}>继续下一节</Link>}
   {lesson.id==='13'&&<Link className="btn button secondary" to="/learn/http-json/1.1/fix-response?tab=任务&journey=12">提交修正后的任务接口</Link>}
  </div>
 </div>;
}
