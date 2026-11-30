export const card = '<main class="card">\n  <!-- 在这里添加网页内容 -->\n</main>';
export const cssStart = '.card {\n  /* 在这里设置宽度、留白和边框 */\n}\nbutton {\n  /* 在这里设置主色 */\n}';
export const clickStart = "const title = document.querySelector('#title');\nconst add = document.querySelector('#add');\n// 监听点击，再把输入框里的标题放进任务列表。";
export const fetchStart = "const load = document.querySelector('#load');\n// 监听点击，读取接口返回的数据或显示错误。";

export const lessons = [
 {
  level:'入门', title:'写出待办页骨架', connection:'把网页起个自己的名字。保留 title、add、tasks 三个 ID，后面还会用到。', editor:'HTML', starter:card,
  before:'画面只有一块空白。', after:'看见网站标题、输入框、「添加」按钮和待填的任务列表。',
  lines:[
   ['<h1>我的任务</h1>','网页的主标题。把文字放在开始和结束标签之间。'],
   ['<label for="title">任务标题</label>','给输入框起一个能看见的名字。for 要对上输入框的 id。'],
   ['<input id="title">','任务标题写在这个框里。id 让下一关的代码知道要找谁。'],
   ['<button id="add">添加</button>','浏览器会画出可点击的按钮，第三关再让它添加任务。'],
   ['<ul id="tasks"></ul>','给任务预留一个列表。现在保持空白。'],
  ],
  hints:['把五个元素放在 <main> 和 </main> 之间。','检查输入框、按钮和列表的 ID 依次为 title、add、tasks。','标题和按钮之间放 label 与 input，按钮后面放空 ul。'],
 },
 {
  level:'入门', title:'给同一个网页加样式', connection:'运行时会把这节 CSS 加到你第 1 节写的 HTML，原来的标题、按钮和列表都还在。', editor:'CSS', starter:cssStart,
  before:'标签已经齐全，页面还是浏览器默认样式。', after:'内容收在居中的卡片里，添加按钮有一眼能认出的主色。',
  lines:[
   ['max-width: 340px;','限制卡片最宽的尺寸，窄屏还能缩。'],
   ['margin-inline: auto;','宽度够用时，左右空白平分，卡片就会居中。'],
   ['padding: 20px;','把内容和卡片边线隔开。'],
   ['border: 1px solid #64748b;','画出卡片边界。'],
   ['border-radius: 12px;','把四个尖角变圆。'],
   ['background: #315d9b; color: white;','给 button 设置主色和清楚的文字。'],
  ],
  hints:['卡片用 .card，按钮用 button。','先做宽度和居中，再看留白与边框。','每条属性用冒号接值，末尾加分号。'],
 },
 {
  level:'基础', title:'让添加按钮工作', connection:'这节直接读取原来的输入框，把条目放进原来的列表。刷新后消失是因为现在还没有数据库。', editor:'JavaScript', starter:clickStart,
  before:'按钮能点，任务列表没有变化。', after:'点「添加」后出现任务，勾选那一条会变灰或划线。',
  lines:[
   ["add.addEventListener('click', () => {","告诉浏览器每次点击 add 时执行大括号里的动作。"],
   ['const text = title.value.trim();','读取输入框此刻的文字，去掉两头空白。'],
   ["if (text) appendTask(text);","标题有值才添一行。工坊提供 appendTask 画出带复选框的任务。"],
   ['title.value = "";','清空输入框，方便接着写下一条。'],
   ["onTaskToggle((row, checkbox) => {","工坊把刚被勾选的复选框和对应任务行交给你。"],
   ["row.style.textDecoration = checkbox.checked ? 'line-through' : 'none';","打勾就划线，再取消就去掉线。"],
  ],
  hints:['把读取、添加和清空放进 click 回调。','使用 appendTask(text) 追加行，使用 onTaskToggle 注册勾选回调。','两个回调都要用 }); 结尾。给取消勾选也设一个样式值。'],
 },
 {
  level:'基础', title:'用 fetch 读取模拟接口', connection:'网页负责发请求和展示结果。这里先模拟响应；联调工坊会沿用你的 HTML 和 CSS，由 Java 查询 MySQL 后返回数据。', editor:'JavaScript', starter:fetchStart,
  before:'任务只能靠你从输入框一个个添加。', after:'点「读取任务」就能看到接口给的任务，遇到 404 会告诉你原因。',
  lines:[
   ["load.addEventListener('click', async () => {","请求要等结果，给点击回调加 async。"],
   ["const response = await fetch('/api/tasks');","向工坊模拟接口要任务，等它给回响应。"],
   ["if (!response.ok) { showError('找不到任务：' + response.status); return; }","收到 404 时，把原因放到页面，再结束这次点击。"],
   ['const tasks = await response.json();','把响应正文读成可以逐项处理的数组。'],
   ['renderTasks(tasks);','工坊提供这个函数，把数组里每个任务的 title 画到列表。'],
  ],
  hints:['预览里可以切换正常响应和 404，两种都要试。','fetch 先给响应，response.json() 再给数据。两个步骤都要 await。','先判断 response.ok，失败时 showError 并 return，成功时 renderTasks。'],
 },
] as const;

