import {useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {useAuth} from '../../auth/AuthContext';
import {readWebProgress,webDraftOwner} from '../web-basics/draft';
import {extendWebsiteDraft,type WebsiteFeature} from './extend-website-draft';
import {ArrowRight,ChevronDown} from 'lucide-react';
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
 const {user,config}=useAuth();
 const [params,setParams]=useSearchParams();
 const requested=params.get('feature');
 const feature:WebsiteFeature=requested==='read'||requested==='create'?requested:'full';
 const {drafts,passed:miniPassed}=readWebProgress(webDraftOwner(user?.userId,config?.enabled));
 const personal=extendWebsiteDraft(template,drafts[0],drafts[1],feature);

 const resumeStage=progress.nextCodeStage??'a-transfer';

 return <article className="page narrow task-website" data-tour-ready="explore-workbench">
  <Link className="back-link" to="/projects/task-manager">← 项目 A 目录</Link>
  <header className="task-website-heading">
   <h1>网页联调工坊</h1>
   <p>把第一阶段的待办网页放进项目 A。沿用自己的标题、输入框和样式，用真实接口读写 MySQL。</p>
   <div className="task-website-actions" data-tour="explore-outline">
    <Link className="button primary" to={'/learn/task-manager/1.0/'+resumeStage+'?mode=local'}>去本地 IDEA 工作区 <ArrowRight size={16} aria-hidden="true"/></Link>
    <Link className="button secondary" to="/learn/web-basics?from=website">回到我的极简待办页</Link>
   </div>
  </header>

  <div className="task-website-columns">
   <div className="task-website-main" data-tour="explore-task">
    <section aria-labelledby="task-website-install">
     <h2 id="task-website-install">把网页放在 Java 工程里</h2>
     <ol className="task-website-install">
      <li>在 IDEA 打开你原来的项目。如果代码写在网页里，先用「工程工具 → 保存到本地目录」把工程保存到一个空目录，再用 IDEA 打开它。</li>
      <li>在当前工程里新建 <code>src/main/resources/static/index.html</code>，粘贴右侧的承接版本。</li>
      <li>按项目里的 <code>RUN.md</code> 或本地 IDEA 工作区说明连上自己的 MySQL，然后启动 Spring Boot。</li>
      <li>打开 <a href="http://localhost:8080/index.html" target="_blank" rel="noreferrer">http://localhost:8080/index.html</a>。如果改过端口，把 8080 换成自己的端口。</li>
     </ol>
     <details className="task-website-mysql task-website-disclosure">
      <summary><span>本机 MySQL 连不上怎么查</span><ChevronDown size={16} className="disclosure-chevron" aria-hidden="true"/></summary>
      <ul>
       <li>先确认本机 MySQL 服务或 Docker MySQL 容器已启动，端口处于监听状态。</li>
       <li>核对应用数据库连接串里的端口（如本地独立安装常用 <code>3306</code>，练习实例常用 <code>13318</code>），确保配置与实际端口一致。</li>
       <li>如果提示端口已被占用，先核对当前在用的 MySQL 实例。换端口后，同步修改项目连接串，再重启 Spring Boot。</li>
      </ul>
     </details>
     <p>页面和 Java 接口用相同的协议、主机和端口，这就叫同源。<code>fetch('/api/tasks')</code> 会用当前网页的地址找到 Java 接口。</p>
    </section>

    <section aria-labelledby="task-website-explain">
     <h2 id="task-website-explain">四步读懂这份网页</h2>
     {Object.entries(sections).map(([id,section],index)=><details className="task-website-step task-website-code-step task-website-disclosure" key={id} open={index===0?true:undefined}>
      <summary><span>{index+1}. {section.title}</span><ChevronDown size={16} className="disclosure-chevron" aria-hidden="true"/></summary>
      <dl className="workshop-lines">{section.lines.map(([line,description])=>
       <div key={line}><dt><code tabIndex={0}>{line}</code></dt><dd>{description}</dd></div>)}</dl>
     </details>)}
     <details className="task-website-step task-website-disclosure"><summary><span>打开 6 节本地进阶网页练习</span><ChevronDown size={16} className="disclosure-chevron" aria-hidden="true"/></summary>
      <ol className="task-website-practice-cards">{webPractice.map(([title],index)=><li key={title}>
       <Link className="task-website-practice-card" to={lessonHref('web-'+(index+1),taskWebsitePath)}>
        <span className="task-website-practice-num" aria-hidden="true">0{index+1}</span>
        <span className="task-website-practice-title">{title}</span>
        <ArrowRight size={15} aria-hidden="true"/>
       </Link>
      </li>)}</ol>
     </details>
    </section>

    <section aria-labelledby="task-website-challenges">
     <h2 id="task-website-challenges">给你的网站加点自己的特色 · 3 个进阶挑战</h2>
     <details className="task-website-step task-website-disclosure">
      <summary><span>1. 改网页 · 还有几条任务没完成？</span><ChevronDown size={16} className="disclosure-chevron" aria-hidden="true"/></summary>
      <p><strong>目标</strong> 在任务列表顶部显示「还有 X 条未完成」。</p>
      <p><strong>改哪里</strong> 在 <code>ul#tasks</code> 前放一个带 <code>role="status"</code> 的段落。在 <code>loadTasks</code> 更新列表后，用现有 <code>request</code> 读取 <code>/api/tasks?completed=false&amp;page=0&amp;size=1</code>，把响应的 <code>total</code> 写进段落。新增、更新和删除成功后都会重读列表。早期数组接口可以先按完成状态计数。</p>
      <p><strong>验收</strong> 准备超过一页的未完成任务。翻页或切换筛选时总数一致，添加加 1，勾选完成减 1，删除未完成任务再减 1。</p>
     </details>
     <details className="task-website-step task-website-disclosure">
      <summary><span>2. 改外观 · 给网站换上自己的风格</span><ChevronDown size={16} className="disclosure-chevron" aria-hidden="true"/></summary>
      <p><strong>目标</strong> 换成自己的名字和主色。</p>
      <p><strong>改哪里</strong> 修改 <code>&lt;title&gt;</code> 和 <code>&lt;h1&gt;</code>，在样式的 <code>:root</code> 修改 <code>--accent</code> 和 <code>--on-accent</code>。<code>light-dark()</code> 里前面是浅色值，后面是深色值。</p>
      <p><strong>验收</strong> 浏览器标签与页面标题都变了。浅深两种模式下按钮文字清楚，按 Tab 能看见焦点，手机上按钮能换行。</p>
     </details>
     <details className="task-website-step task-website-disclosure">
      <summary><span>3. 全链路改造 · 给任务加高／中／低优先级</span><ChevronDown size={16} className="disclosure-chevron" aria-hidden="true"/></summary>
      <p><strong>目标</strong> 同一个字段能从下拉框存进 MySQL，读取后显示为任务标签。</p>
      <ol className="task-website-install">
       <li><strong>MySQL。</strong> 在自己的练习库执行 <code>ALTER TABLE tasks ADD COLUMN priority VARCHAR(6) NOT NULL DEFAULT 'medium';</code>，用 <code>SELECT id, priority FROM tasks;</code> 核对旧任务都显示 <code>medium</code>，并把建表脚本同步补上此列。</li>
       <li><strong>Java 实体和仓储。</strong> 给 <code>Task</code> 加 <code>String priority</code>。让仓储的列表、编号查询都选出 priority，行映射读取 <code>rs.getString("priority")</code>。在 INSERT、UPDATE SQL 增加占位符并按顺序绑定参数。</li>
       <li><strong>Java 接口。</strong> 给 POST 和 PUT 的请求对象加 priority，只接受 <code>high</code>、<code>medium</code>、<code>low</code>。POST 省略时用 medium，PUT 省略时保留原值，非法值返回 400。列表、详情和写入后的 JSON 都带 priority。</li>
       <li><strong>网页。</strong> 在新增表单放一个带标签的 <code>&lt;select&gt;</code>，默认「中」，提交时带上它的值。到 <code>taskRow</code> 给每条任务显示优先级标签和修改控件。改标题或勾选时同时传当前优先级，单独改优先级时保留标题和完成状态。</li>
      </ol>
      <p><strong>验收</strong> 旧任务显示「中」。新建高、中、低各一条，改一条优先级，刷新后值仍在。发送非法值要显示 400，原来的改名、勾选、筛选、分页都能使用。</p>
     </details>
    </section>
   </div>

   <aside className="task-website-side" aria-label="承接代码与联调自查">
    <div className="task-website-template" data-tour="explore-code" data-website-feature={feature}>
     <h3>承接我写的网页</h3>
     <label>已实现的接口 <select value={feature} onChange={event=>{const next=new URLSearchParams(params);next.set('feature',event.target.value);setParams(next,{replace:true});}}>
      <option value="read">只读展示</option><option value="create">读取与新增存库</option><option value="full">完整交互</option>
     </select></label>
     {personal?<><p>已读取本浏览器的 HTML 和 CSS。下面的版本把练习里的模拟请求换成同源接口，并保留你自己的页面内容。</p>
      <CopyableCode code={personal} label="我的 index.html" buttonLabel="复制我的 HTML" collapsed/>
     </>:<p>{miniPassed[0]?'草稿结构有改动。请检查 main.card、标题及 title、add、tasks，再回这里生成承接版本。':'保存第一节的网页骨架后，这里会显示你自己的承接版本。'}</p>}
     <details className="task-website-disclosure"><summary><span>查看完整参考模板</span><ChevronDown size={16} className="disclosure-chevron" aria-hidden="true"/></summary><CopyableCode code={template} label="完整 index.html" buttonLabel="复制完整 HTML" collapsed/></details>
    </div>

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
   </aside>
  </div>
  <p className="task-website-recipe-link"><Link className="button secondary" to="/path#website-recipes">换张表就是另一个网站 <ArrowRight size={16} aria-hidden="true"/></Link></p>
 </article>;
}
