import {useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight} from 'lucide-react';
import type {LearningProgress} from '../../../api/learning-api';
import {lessonHref} from '../journey/catalog';
import {webPractice} from '../journey/electives';
import {CopyableCode} from '../shared/CopyableCode';
import {taskApiPassed} from '../../projects/website-progress';
import {taskWebsiteChecks,taskWebsitePath,useTaskWebsiteChecklist} from './useTaskWebsiteChecklist';
import template from './task-website-template.html?raw';
import '../../../styles/task-website.css';

const sections={
 frame:{title:'画出网页骨架',lines:[
  ['<form id="add-form">','用表单把标题和添加按钮放在一起。点击按钮或按回车，浏览器都会触发 submit。'],
  ['<label for="title">…</label> / <input id="title">','for 对应输入框的 id，点标签也能把光标移到输入框。'],
  ['<ul id="tasks" aria-label="任务列表"></ul>','先留一个空的列表容器。数据回来以后，JavaScript 才往里面放任务。'],
  ['<span id="page-info" role="status"></span>','给页码和总条数留位置。查找结果和操作成功也有各自的反馈位置。'],
  ['<p id="error" role="alert"></p>','请求出错时在网页上显示原因，辅助技术也能读到这条提示。'],
 ]},
 read:{title:'读取数据库任务并画出列表',lines:[
  ["new URLSearchParams({page: String(target), size: String(size)})",'把页码和页大小拼成查询参数。用户选择状态时再加 completed。'],
  ["await request('/api/tasks?' + query)",'request 里面调用 fetch。这个相对地址会从打开网页的同一个 Spring Boot 服务读取任务。'],
  ['const rows = paged ? result.items : result;','前几关返回数组，分页关把当前页放在 items 里。两种返回值都可以画出任务。'],
  ['Math.ceil(result.total / result.size) - 1','用总条数和页大小算出最后一页的下标。网页页码从 1 展示，接口仍从 0 开始。'],
  ['tasks.replaceChildren(...rows.map(taskRow));','把每条任务变成一个列表项，再整批替换旧列表。标题以文字节点显示。'],
 ]},
 create:{title:'让添加按钮真正写入数据库',lines:[
  ["byId('add-form').addEventListener('submit', …)",'提交表单时运行这一段。event.preventDefault() 保留当前页面，让 JavaScript 接手。'],
  ["await send('/api/tasks', 'POST', {title: title.value, completed: false});",'把标题和布尔值交给任务新增接口。send 设置 JSON 请求头，并将对象转为正文。'],
  ["title.value = '';",'等后端确认写入成功后才清空标题。失败时输入保留，方便就地修改。'],
  ['await loadTasks(0, true);','重新向数据库请求列表，展示新编号所在的末页。页面展示的是再次读取到的数据。'],
 ]},
 update:{title:'勾选、改标题、删除并看懂错误',lines:[
  ["checkbox.addEventListener('change', …)",'取出勾选后的布尔值，并连同原标题发给 PUT。改标题时则保留原来的完成状态。'],
  ["await send('/api/tasks/' + task.id, 'PUT', {title: newTitle, completed});",'用 URL 里的编号指定要改哪一条。项目约定一次提交两个字段。'],
  ["await request('/api/tasks/' + id, {method: 'DELETE'});",'用 DELETE 找到同一个编号。收到 204 直接结束，接着刷新列表。'],
  ['if (!response.ok) { … }','fetch 收到 400 或 404 依然会返回响应。判断 ok 后读出 message，把具体原因写到页面上。'],
  ['if (response.status === 204) return;','204 只有状态，没有 JSON。成功查询、新增或修改时才继续读 JSON。'],
  ['try { await action(); } catch (error) { … }','把成功、连接失败和后端返回的错误留在同一个页面。请求期间暂时禁用按钮，避免误点两次。'],
 ]},
};

export function FrontendBridge({progress}:{progress:LearningProgress}){
 const {selected,update}=useTaskWebsiteChecklist();
 const [storageError,setStorageError]=useState('');
 const passed=taskApiPassed(progress);
 const resumeStage=progress.nextCodeStage??'a-transfer';

 return <article className="page narrow task-website">
  <Link className="back-link" to="/projects/task-manager">← 项目 A 目录</Link>
  <header className="task-website-heading">
   <h1>装上真网页</h1>
   <p>把一个 HTML 文件放进你正在做的项目 A。打开自己的站点，就能用按钮读写 MySQL 里的任务。</p>
   <Link className="button secondary" to={'/learn/task-manager/1.0/'+resumeStage+'?mode=local'}>去本地 IDEA 工作区 <ArrowRight size={16} aria-hidden="true"/></Link>
  </header>

  <section aria-labelledby="task-website-install">
   <h2 id="task-website-install">把网页放在 Java 工程里</h2>
   <ol className="task-website-install">
    <li>在 IDEA 打开你原来的项目。如果代码写在网页里，先用「工程操作 → 保存到本地目录」把工程保存到一个空目录，再用 IDEA 打开它。</li>
    <li>在当前工程里新建 <code>src/main/resources/static/index.html</code>，粘贴下方模板。</li>
    <li>按项目里的 <code>RUN.md</code> 或本地 IDEA 工作区说明连上自己的 MySQL，然后启动 Spring Boot。</li>
    <li>打开 <a href="http://localhost:8080/index.html" target="_blank" rel="noreferrer">http://localhost:8080/index.html</a>。如果改过端口，把 8080 换成自己的端口。</li>
   </ol>
   <details className="task-website-mysql">
    <summary>本机 MySQL 连不上怎么查</summary>
    <ul>
     <li>先确认本机 MySQL 服务已启动。用项目练习脚本时，先打开 Docker Desktop，再运行 <code>start-boot-practice.ps1</code>。</li>
     <li>核对应用数据库连接串里的端口。练习脚本使用 <code>13318</code>，本机安装的 MySQL 常用 <code>3306</code>。</li>
     <li>如果提示端口已被占用，先核对当前在用的 MySQL 实例。换端口后，同步修改项目连接串，再重启 Spring Boot。</li>
    </ul>
   </details>
   <p>页面和 Java 接口用相同的协议、主机和端口，这就叫同源。<code>fetch('/api/tasks')</code> 会用当前网页的地址找到 Java 接口。</p>
   <div className="task-website-template"><CopyableCode code={template} label="完整 index.html" buttonLabel="复制完整 HTML" collapsed/></div>
  </section>

  <section aria-labelledby="task-website-explain">
   <h2 id="task-website-explain">四步读懂这份网页</h2>
   {Object.entries(sections).map(([id,section],index)=><details className="task-website-step task-website-code-step" key={id} open={index===0?true:undefined}>
    <summary>{index+1}. {section.title}</summary>
    <dl className="workshop-lines">{section.lines.map(([line,description])=>
     <div key={line}><dt><code tabIndex={0}>{line}</code></dt><dd>{description}</dd></div>)}</dl>
   </details>)}
   <details className="task-website-step"><summary>想先动手练一小段？打开 6 节网页基础练习</summary>
    <ol>{webPractice.map(([title],index)=><li key={title}><Link to={lessonHref('web-'+(index+1),taskWebsitePath)}>{title}</Link></li>)}</ol>
   </details>
  </section>

  <section className="task-website-checks" aria-labelledby="task-website-check-title">
   <h2 id="task-website-check-title">本机联调自查</h2>
   <p>接口由平台自动验证，网页联调由你在自己浏览器完成自查。做完一项再勾选，记录保存在当前账号的这个浏览器。</p>
   <p className="task-website-progress"><span>{passed?'增删改查接口已通过':'增删改查接口待通过'} · 平台记录</span><span role="status">本机网页自查 {selected.size}/{taskWebsiteChecks.length}</span></p>
   {!passed&&<p className="task-website-next">可以先照着装网页。要验证完整的新增、修改和删除，回项目 A 继续通过对应的接口检查，再回来逐项自查。</p>}
   <ul>{taskWebsiteChecks.map(({id,label})=><li key={id}><label>
    <input type="checkbox" checked={selected.has(id)} onChange={event=>{
     try{update(id,event.target.checked);setStorageError('')}
     catch{setStorageError('浏览器暂时无法保存自查记录。请检查网站数据权限后重试。')}
    }}/><span>{label}</span>
   </label></li>)}</ul>
   {storageError&&<p role="alert">{storageError}</p>}
   <Link className="button secondary" to="/path">回「从零做网站」查看进度 <ArrowRight size={16} aria-hidden="true"/></Link>
  </section>
 </article>;
}
