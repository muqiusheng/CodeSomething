/** Original project-specific lessons. Published checkpoints and learner code keep their identity. */
export type LessonUnit={id:string;title:string;file:string;instruction:string;expected:string;sample?:string};
export type ChapterPlan={title:string;before:string;after:string;lessons:LessonUnit[]};
type Unit=[title:string,instruction:string,expected:string,sample?:string,file?:string];
function chapter(title:string,file:string,before:string,after:string,units:Unit[]):ChapterPlan{return {title,before,after,lessons:units.map(([title,instruction,expected,sample,lessonFile],i)=>({id:'lesson-'+(i+1),title,file:lessonFile??file,instruction,expected,sample}))}}
const http:Record<string,ChapterPlan>={
 workspace:chapter('创建任务接口','TaskServer.java','只有main、端口与服务启动代码。','写出的第一个响应会在后续请求、状态和JSON章节持续完善。',[
 ['认识工程入口','找到main和server.start()。main只在启动时执行；请求到来后执行的是处理器。先不要改端口。','能分别指出启动入口与待添加的请求入口。'],
 ['注册请求路径','在start之前写server.createContext，路径为/api/tasks/，第二个参数是接收exchange的lambda。先只写空的花括号。','处理器与main在同一个类里，花括号配对。','server.createContext("/api/tasks/", exchange -> {\n    // 在这里处理一次请求\n});'],
 ['准备第一条数据','在处理器内定义String body，用Java文本块描述id、title、completed三个字段。id=1，title为学习 HTTP，completed=false。先区分Java字符串和其中的JSON。','body是字符串；字符串内部的id是数字，completed是布尔值。'],
 ['把文字变成字节','调用body.getBytes(StandardCharsets.UTF_8)保存为bytes。中文不一定一个字符一个字节，因此长度使用bytes.length。','准备好了按UTF-8发送的byte[]。','byte[] bytes = body.getBytes(StandardCharsets.UTF_8);'],
 ['发送并关闭响应','给响应头设置Content-Type为application/json; charset=utf-8，再发送200和字节数。用try-with-resources获取输出流并write(bytes)。','运行并检查后，两次探针请求都收到响应；后章再细分不同编号。','try (var output = exchange.getResponseBody()) {\n    output.write(bytes);\n}'],
 ]),
 request:chapter('让接口识别资源','TaskServer.java的createContext处理器','已有一个可以返回任务数据的处理器。','保留同一个处理器，下一章补上每个分支的状态码。',[
 ['读出本次请求','在处理器第一行保存exchange.getRequestMethod()和getRequestURI().getPath()。方法和路径是两件事，不用完整URL比较路径。','能在代码中分别找到GET和/api/tasks/1的来源。'],
 ['识别1号任务','在已有body赋值外加if(path.equals("/api/tasks/1"))，只在该分支保留任务数据。equals比较字符串内容。','1号路径仍返回原来的任务对象。','String path = exchange.getRequestURI().getPath();'],
 ['处理其他编号','else分支给body赋包含非空message的JSON。把发送字节的公共部分放在if/else之后，避免发送两次。','2号路径得到错误说明，而不是1号数据。'],
 ['改变输入再核对','运行同一个工程，比较结果中的1号与2号请求。先保持JSON字段不变，下一章再让未找到返回404。','两次请求走了不同分支，原任务功能仍在。'],
 ]),
 response:chapter('用状态码表达结果','TaskServer.java的路径分支和发送响应位置','能区分1号任务和未知编号，但状态码可能相同。','下一章只修改JSON字段类型，保留200与404。',[
 ['先列两条接口约定','写下已存在资源应该成功、未知资源应该未找到。状态码描述处理结果，message解释原因，二者不能相互替代。','1号预期200，2号预期404。'],
 ['为分支准备状态','在if前声明int status，成功分支赋200，else赋404。每条可能路径都必须给status和body赋值。','Java编译器不再报告变量可能未初始化。'],
 ['把状态传给发送方法','将sendResponseHeaders中的固定数字换为status。getResponseHeaders().set设置JSON内容类型，在发送头之前执行。','状态来自当前分支，正文继续使用当前body。','exchange.sendResponseHeaders(status, bytes.length);'],
 ['做一次错误对照','暂时把404改为200，预测未知编号结果，再还原为404并运行。烟测收到响应不等于完整契约通过，完整检查章会核对状态。','能说明为什么HTTP可响应与业务正确是两种检查。'],
 ]),
 json:chapter('定义任务的数据格式','TaskServer.java的body','接口已有成功/失败分支及状态码。','固定数据约定后进入运行与排错，继续同一份源码。',[
 ['给三个字段定类型','在任务响应上标出id:number、title:string、completed:boolean。双引号会把false变成字符串，前端不能按布尔值使用它。','知道未完成是false，不是"false"。'],
 ['亲手写任务JSON','只修改已有成功分支的body，保留id=1、title=学习 HTTP。检查JSON双引号、冒号和逗号，最后一个字段后不加逗号。','JSON对象包含三个字段且类型符合约定。'],
 ['保留错误数据结构','未知资源仍返回含message的对象。不要因为整理任务数据而删除else或把错误对象当任务返回。','成功对象与错误对象各有用途。'],
 ['做一次类型实验','先预测给false加引号后前端会收到什么，再还原并运行。完整检查章将逐字段验证，烟测只证明接口能回答。','能从原始JSON中识别字符串、数字和布尔值。'],
 ]),
 'run-server':chapter('把自己写的接口跑起来','TaskServer.java','前四章已经在同一个文件中加入路径、分支、状态和JSON。','本章验证能编译、能响应；完整业务契约在后续检查章验证。',[
 ['确认运行的是你的源码','先查看右侧文件，找到createContext、body、sendResponseHeaders和输出流。若沿用旧草稿，直接从现有代码继续，不重置。','你能指出哪几行产生当前接口响应。'],
 ['保存这次代码','在IDE改一行注释并保存所有文件，回到网站重新读取本地文件、保存快照。保存不会自动启动Java。','网站显示本次读取的文件范围与快照摘要。'],
 ['执行编译和启动','在网页连接自己的工程后，点击“提交验证”。先观察排队/运行状态；编译失败先看文件行号，连接失败再看是否注册路径与发送响应。','报告区展示本次实际编译、请求和响应。'],
 ['体验你做出的接口','在“我的接口作品”中切换1号与2号请求，查看实际JSON和任务卡片。比较标题、完成状态和未知资源说明。','知道这个Java程序已经能给网页返回任务数据。'],
 ['改一点，再运行一次','在body里临时改标题，重新运行，观察作品卡变化；看完恢复学习 HTTP并再运行。旧报告只能展示上次快照。','亲眼看到网页结果随你编写的Java改变。'],
 ['留下编码记录','本章烟测通过即可完成本关编码。下一章沿自己的代码追踪处理过程，选择题可按需补充。','继续学习入口可用，源文件仍是这一份。'],
 ]),
 trace:chapter('沿自己的代码追踪请求','TaskServer.java','接口已经可以编译和响应。','恢复约定数据后，在完整检查章核对所有分支。',[
 ['预测处理顺序','不运行，先从main、createContext、path、if、body到write按执行时机排序。createContext注册处理器，不代表立刻收到请求。','能区分一次启动与每次请求。'],
 ['加入观察点','在处理器里打印path与status。日志不要打印密码、令牌；当前任务没有这些敏感字段。','每次请求对应一条自己的观察日志。','System.out.println(path + " -> " + status);'],
 ['从日志回到代码','运行后展开编译与运行日志，对照1号和2号请求，找到status在哪个分支赋值。两条日志不等于两次服务启动。','能用运行证据解释控制流。'],
 ['练习一次定位','设想未知编号也显示任务标题，先检查path判断和else赋值，不先改输出流。保留任务约定进入完整检查。','知道数据错误应沿赋值链定位。'],
 ]),
 'fix-response':chapter('完成任务接口契约','TaskServer.java','已有可响应的接口和自己的追踪日志。','保留任务资源，下一章在同工程扩展笔记资源。',[
 ['从成功路径开始','核对1号任务status=200，id为数字1，title为学习 HTTP，completed为布尔false。按字段逐项查，不一次重写整份文件。','1号请求的状态和三个字段各有明确依据。'],
 ['再验证失败路径','2号及其他未知路径使用404和非空message。发送响应的公共代码必须使用分支选出的status。','错误资源不会伪装为成功任务。'],
 ['检查编码和响应头','设置application/json并用UTF-8计算实际字节长度。头、状态、JSON正文分别检查，避免只看页面有文字就算成功。','中文标题无乱码且JSON能被解析。'],
 ['逐条修正报告','运行并展开失败断言；一次修一个问题再运行。代码变化后先前的通过结果会变旧。','所有当前契约断言通过，并能指出修复位置。'],
 ['小迁移预演','在纸上设计一个notes资源，列出它与tasks不同的字段。先保留当前任务代码，下一章添加路由而非覆盖任务处理器。','准备好笔记id/title/archived字段及404约定。'],
 ]),
 transfer:chapter('在任务工程扩展笔记','TaskServer.java新增/api/notes/处理器','任务接口已通过完整检查。','两个资源留在同一工程，为Boot项目中的Controller做准备。',[
 ['保留已有任务处理器','找到现有/api/tasks/注册位置。在同一个server上再注册/api/notes/，不要删除tasks或创建另一套main。','工程内同时存在两个资源入口。'],
 ['写笔记的成功分支','笔记1返回数字id=1、字符串title=第一条笔记、布尔archived=false。借鉴发送流程，字段含义由笔记决定。','tasks的completed与notes的archived没有混用。'],
 ['补笔记错误分支','未知笔记返回404和非空message；各处理器只关闭自己的输出流，不能关闭整个服务。','笔记2得到未找到信息。'],
 ['做完整回看','运行迁移检查并核对两类资源代码仍在。回到任务章只换检查目标，不回滚现在的工程。','新增功能与前面成果保存在同一份源码。'],
 ]),
};
const sql:Record<string,ChapterPlan>={
 'db-connect':chapter('建立数据库工程','01-db-connect.sql','工程先只有SQL文件导航，练习库由平台启动。','后续建表、查询和写入分别成为同目录下的脚本。',[
 ['认识库和表','数据库是表的容器，表才保存行。先点击启动教学环境；暂时没有自己的tasks表是正常状态。','环境状态可用；不把网页连接成功当成已建表。'],
 ['写第一条查询','亲手输入SELECT 1 AS connected;，通过试运行看一行常量。不需要FROM，因为这次不是读表。','返回字段名connected，值为1。','SELECT 1 AS connected;'],
 ['识别当前数据库','在同一SELECT中加入DATABASE() AS current_database。正式检查换临时库，不要把库名写死到答案里。','结果同时说明查询可用及当前库名。'],
 ['核对列名和结果','检查输出第一列叫 connected 且值为 1，第二列叫 current_database 且为当前库名。','知道输出列名来自 AS，库名来自当前连接。'],
 ['保存并正式检查','试运行用于探索，不生成章节完成。当前脚本保存在工程，点击提交正式检查核对本章输出，再完成编码。','脚本可回看，下一章新增建表脚本。'],
 ]),
 'db-model':chapter('为任务建立表结构','02-db-model.sql','已确认可连接数据库；还没有自己设计的任务表。','建表脚本保留，后续查询脚本使用相同字段。',[
 ['把任务翻译成字段','任务编号、标题、完成状态分别用id、title、completed。先决定编号主键、标题必填和完成默认值。','能解释每个字段存什么及是否允许为空。'],
 ['创建主键和标题','写CREATE TABLE tasks，id INT PRIMARY KEY，title VARCHAR(100) NOT NULL。每列之间有逗号。','同一编号不能重复；标题不能为NULL。','CREATE TABLE tasks (\n    id INT PRIMARY KEY,\n    title VARCHAR(100) NOT NULL\n    -- 继续补完成状态\n);'],
 ['补布尔默认值','加入completed BOOLEAN NOT NULL DEFAULT 0。MySQL用0/1表示布尔；默认值只影响未提供该列的新行。','省略completed写入时默认未完成。'],
 ['读约束和默认值','在可用的练习表执行 SHOW COLUMNS FROM tasks;，先找到 Key、Null、Default 三列。','能指出主键、必填字段和 completed 的默认值。','SHOW COLUMNS FROM tasks;'],
 ['观察表再检查','用SHOW COLUMNS FROM tasks;试查结构。表已存在时不要反复执行建表；正式检查使用独立空库，不会删除练习表。','正式报告展示实际表结构，已写脚本继续保留。'],
 ]),
 'sql-read':chapter('从表里读取任务','03-sql-read.sql','已有任务表；正式检查会准备约定数据。','查询脚本成为后续写入前核对影响范围的工具。',[
 ['先只取需要的列','写SELECT id,title FROM tasks;。字段列表决定结果包含什么，FROM决定数据从哪张表来。','返回编号和标题，不额外返回completed。'],
 ['加入未完成条件','用WHERE completed=0过滤。先预测哪几行保留，再试运行；条件不是给所有行改值。','结果不再包含已完成任务。'],
 ['让结果稳定','使用ORDER BY id ASC。没有排序时数据库不承诺返回顺序，不依赖某次碰巧的排列。','编号按升序显示。'],
 ['对照返回的列与行','核对只有 id 和 title 两列，把结果中的编号与未完成任务对一遍。','列数由 SELECT 决定，行数由 WHERE 决定。','SELECT id, title FROM tasks WHERE completed=0 ORDER BY id ASC;'],
 ['做一次反向查询','试着改成completed=1观察差异，再恢复本章未完成查询并正式提交。保留建表脚本。','能用一次条件变化解释结果集变化。'],
 ]),
 'sql-write':chapter('安全地修改任务','04-sql-write.sql','已经会按条件读取任务。','保留增改删脚本，分页章继续查看结果。',[
 ['先预测影响行','用SELECT检查id=1与id=2，写下新增9、完成1、删除2后的最终数据。WHERE首先是安全边界。','能在运行前说出哪些行会变、哪些保持原样。'],
 ['新增一条任务','写INSERT INTO tasks(id,title,completed) VALUES(...)，加入9号整理笔记，状态0。一次只调通新增。','新增行可以查询到；重复执行会触发主键冲突。'],
 ['只完成目标任务','写UPDATE tasks SET completed=1 WHERE id=1;。先用同样WHERE做SELECT，防止漏条件影响全表。','只有1号完成状态改变。'],
 ['确认更新范围','用 SELECT 核对 1 号已完成，并检查其他已有任务的状态。','只有目标行发生变化。','SELECT id, completed FROM tasks ORDER BY id;'],
 ['删除并回看全部数据','DELETE用WHERE id=2，最后查询所有行。练习库会被试运行改变；正式检查每次从固定数据开始。','2号消失，其他原任务未被误改。'],
 ['再做一组安全练习','在草稿副本中练习只改9号标题，观察后恢复本章约定。错误变式是学习过程，正式结果以当前脚本为准。','知道如何把查询条件复用到写入。'],
 ]),
 'sql-page':chapter('把任务分成稳定的小页','05-sql-page.sql','能够查询、筛选与修改任务。','分页方法随后迁移到同工程中的书签表。',[
 ['先列完整排序','按completed升序，再按唯一id升序。相同完成状态必须有第二排序字段。','每条任务在排序中都有稳定位置。'],
 ['只取第一页','LIMIT 2 OFFSET 0表示跳过0条后取2条。先观察第一页，LIMIT不是任务编号。','最多返回两行。'],
 ['算出第二页','偏移量=(页码-1)×每页条数；每页2条的第二页偏移2。只改OFFSET，对照两页是否重叠。','本章最终查询使用LIMIT 2 OFFSET 2。'],
 ['把两页摆在一起','比较 OFFSET 0 与 OFFSET 2 的编号，按完整排序数一遍第二页从第几条开始。','第二页从排好序的第 3 条开始。','ORDER BY completed ASC, id ASC\nLIMIT 2 OFFSET 2'],
 ['换数据再验证','正式检查会用另一组数据核对顺序。不要按样本编号硬编码IN列表，恢复id/title/completed字段顺序后提交。','分页由规则计算，换数据仍正确。'],
 ]),
 'sql-transfer':chapter('在数据库工程新增书签','06-sql-transfer.sql','任务表相关脚本完整保留。','得到同时包含tasks与bookmarks的数据库脚本工程。',[
 ['设计新资源而非改旧表','新建bookmarks表，id主键、title必填、saved必填默认0。tasks表和脚本保留。','书签状态saved与任务状态completed分别表达。'],
 ['建立三条书签','插入1号Java文档、2号SQL手册、3号接口笔记。先核对插入数据，再做状态更新。','三个编号与标题可分别读取。'],
 ['更新和删除','只把1号saved改为1，删除2号。复用前章的WHERE安全方法，不整表更新。','剩余1号已保存、3号未保存。'],
 ['筛选未保存的书签','先查全表，确认 1 号保留且已保存、2 号已经删除，再只读 saved=0 的编号和标题。','只剩 3 号符合筛选条件。','SELECT id, title FROM bookmarks WHERE saved=0 ORDER BY id;'],
 ['交付完整脚本','最后查询未保存书签的id和title并按id排序。正式检查从空库执行整个当前脚本，需包含建表及前面的写入。','只返回3号接口笔记，六个SQL文件一起保存。'],
 ]),
};
export const httpMicroLessons = [
 {id:'console',stage:'workspace',proof:'workspace',title:'打印第一句话',file:'TaskServer.java · main',instruction:'在 main 的花括号里加一行 System.out.println。把引号内文字换成你自己的第一句话，按 Ctrl+Enter 运行。',expected:'实际控制台输出出现你写的文字，程序正常结束。',sample:'System.out.println("你好，这是我的网站");'},
 {id:'text',stage:'workspace',proof:'workspace-http-text',title:'浏览器看到纯文本',file:'TaskServer.java · main 和请求处理器',instruction:'保留同一个类。在 main 注册 /api/tasks/ 处理器，再启动 HttpServer。把你写的欢迎词按 UTF-8 编码，发送 200 与字节数，再写入响应流。',expected:'结果区的迷你网页收到 HTTP 200、text/plain 和你写的文字。',sample:'byte[] bytes = text.getBytes(StandardCharsets.UTF_8);'},
 {id:'request-log',stage:'request',title:'打印每次请求日志',file:'TaskServer.java · 处理器开头',instruction:'把 println 放进 createContext 的处理器，打印本次方法和路径。运行并展开日志，连续比较平台发来的两次请求。',expected:'日志包含 GET /api/tasks/1 和 GET /api/tasks/2。若只打印一次，看看 println 是否还在 main。',sample:'System.out.println(exchange.getRequestMethod() + " " + exchange.getRequestURI().getPath());'},
 {id:'routes',stage:'request',title:'用 if/else 区分两个网址',file:'TaskServer.java · 路径分支',instruction:'读取请求路径。用 equals 判断 /api/tasks/1，两个分支各赋一段不同的正文。把共同的发送代码留在分支后。',expected:'切换任务 1 和任务 2，实际正文不同。',sample:'String path = exchange.getRequestURI().getPath();'},
 {id:'object',stage:'json',title:'把文字改成结构化 JSON',file:'TaskServer.java · 正文',instruction:'只换两个分支的正文。成功对象写 id、title 和 completed，找不到的对象写 message。id 和 false 不加引号，键名和文字加双引号。',expected:'原始响应可读为 JSON，任务 1 有数字 id、文字 title 和布尔 completed。',sample:'{"id":1,"title":"学习 HTTP","completed":false}'},
 {id:'content-type',stage:'response',title:'声明 Content-Type 防乱码',file:'TaskServer.java · 编码与响应头',instruction:'用 StandardCharsets.UTF_8 取字节，在发响应前设置 JSON Content-Type。用 bytes.length 计算长度；正文里保留中文标题。',expected:'响应头含 application/json，字节按 UTF-8 发送，中文标题完整。',sample:'exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");'},
 {id:'status',stage:'response',title:'区分 200 和 404',file:'TaskServer.java · 两个分支',instruction:'在 if 前声明 status。任务 1 分支赋 200，找不到的分支赋 404；把固定的响应码换成 status。',expected:'任务 1 显示 200，任务 2 显示 404 和错误说明。',sample:'exchange.sendResponseHeaders(status, bytes.length);'},
 {id:'boolean',stage:'json',title:'改坏布尔值再修好',file:'TaskServer.java · completed 字段',instruction:'先给 false 加双引号，运行观察原始 JSON，再去掉引号重跑。在 F12 的 Network 面板中也可以对照响应。',expected:'第一次收到文字 "false"，恢复后收到布尔值 false；最终代码保留布尔值。'},
 {id:'trace',stage:'trace',proof:'run-server',title:'用日志追踪请求走到哪一行',file:'TaskServer.java · 两条分支',instruction:'给成功分支和找不到分支各加一条写有路径与状态的日志。在报告里对照两次请求，指出状态码由哪一行赋值。',expected:'两个路径仍分别返回 200 和 404，日志能指回设定状态的分支。',sample:'System.out.println(path + " -> " + status);'},
 {id:'contract',stage:'fix-response',proof:'fix-response',title:'跑通完整任务接口检查',file:'TaskServer.java · 任务处理器',instruction:'先核对 1 号任务的三个字段和类型，再核对未知编号的 404 和非空消息。提交后按报告一次修正一处。',expected:'任务接口的正式检查全部通过。'},
 {id:'notes',stage:'transfer',proof:'transfer',title:'在同一工程新增笔记接口',file:'TaskServer.java · 新的 /api/notes/ 处理器',instruction:'保留任务处理器，再注册 /api/notes/。给笔记独立的文字、编号和 archived 布尔字段，处理不存在的编号后运行正式检查。',expected:'笔记入口可用，原来的任务入口仍能回答，找不到的资源返回 404。'},
 {id:'recap',stage:'transfer',title:'第 1 站复盘总结',file:'TaskServer.java',instruction:'打开复述卡，拿最近一次任务或笔记响应作证据，按自己的话向同学讲三句。',expected:'能指着代码讲清网站收到什么、怎么选择分支、把什么还给网页。'},
] satisfies (LessonUnit & {stage:string;proof?:string})[];

const boot:Record<string,ChapterPlan>={
 'boot-start':chapter('启动与健康','pom.xml 和同一个 Java 根包','已有 Maven 配置和最小启动类。','保留第一个健康接口，下一章增加接收参数的接口。',[
 ['从 pom.xml 找到启动入口','在 pom.xml 找到 Web 依赖，再打开 Application.java，把 main、SpringApplication.run 和根包连成一条线。在 IDEA 启动并在控制台找到端口；网页可查看运行日志。','能指出哪个类启动了服务器，控制台显示实际启动端口。'],
 ['写第一个返回文字的 @GetMapping','在 Application 同包新建 HealthController 并加 @RestController。增加 GET /api/hello，先返回一句自己的文字。在本地打开该路径核对。','/api/hello 返回 200 与你写的文字，旧启动类保留。','@GetMapping("/api/hello")'],
 ['返回 Java 对象，验收健康接口','保留 hello 路由，再加 /api/health。方法返回 Map 或 record，status 写字符串 ok；观察原始响应和 Content-Type 后运行正式检查。','GET /api/health 返回 200 和 {"status":"ok"}。','return Map.of("status", "ok");'],
 ]),
 'boot-http':chapter('接收网页参数','EchoController.java','保留启动类和健康接口。','沿用参数接口，再增加任务业务的三层调用。',[
 ['用 @PathVariable 读编号','新建同包 EchoController。把 /api/echo/{id} 的 id 交给 int 参数，先在本地请求 7 和 9，观察返回值随网址变化。','两次请求读到不同编号。','@GetMapping("/api/echo/{id}")'],
 ['用 @RequestParam 读问号后的条件','在同一 GET 方法增加 name 查询参数。分别打开 ?name=Java 和 ?name=Spring；保持路径编号相同。','编号不变，name 跟着问号后的值变化。','@RequestParam String name'],
 ['用 @RequestBody 接住 POST JSON','保留 GET，再增加 POST /api/echo；读取请求体中的 title 和 completed。先发送一份合法 JSON，观察字段是否原样返回。','POST 能读到正文里的两个字段，GET 依旧可用。','@PostMapping("/api/echo")'],
 ['拦住坏输入，验收 201 与 400','检查必需字段及 completed 是否真的是 Boolean。合法输入返回 201，缺字段或字符串假布尔值返回 400。运行正式检查后逐条对照。','合法输入与两类坏输入得到各自状态和正文。'],
 ]),
 'boot-layers':chapter('三层分工','TaskController / TaskService / TaskRepository','已有健康与 echo 接口。','保留同一调用链，下一章换成真实数据。',[
 ['先看代码全塞 Controller 会多乱','临时在同包建 /api/layers，把固定任务标题和响应组装放在同一个方法里。标出哪行负责接请求、哪行提供数据。','简单接口可运行，能指出待搬走的两种职责。'],
 ['拆出 Repository 和 Service','建 Repository 提供标题，建 Service 负责把数据交给控制器。先各自写一个方法，把固定值留在 Repository。','数据来源只剩一处，打印两个方法的输出能对上同一标题。'],
 ['用构造器注入接通三层','把 Repository 注入 Service，再把 Service 注入 Controller。保留两条旧接口，把 /api/layers 的标题交给 Service 取。','正式结果为构造器注入；改 Repository 的值就能在 HTTP 响应中看到变化，最后恢复约定。','TaskService(TaskRepository repository) { this.repository = repository; }'],
 ]),
 'boot-jdbc':chapter('接上 MySQL','TaskRepository、TaskService 和 TaskController','已有通畅的三层调用。','保留 tasks，独立验证 bookmarks；项目 A 继续扩展数据库网站。',[
 ['连上数据库跑通第一条 SELECT','在 Repository 接入 JdbcTemplate。先用 SELECT 1 核对连接，再读 tasks 的三个字段。网页运行使用隔离库；IDEA 使用本地练习配置。','能区分连接失败和查询成功，实际查询读到练习库中的任务。','SELECT id, title, completed FROM tasks'],
 ['用 ? 占位符按编号查','把编号作为参数传给 JdbcTemplate，SQL 写 WHERE id = ?。轮流查询两个编号，对照各自数据。','SQL 字符串保持不变，返回的行随参数变化。','SELECT id, title, completed FROM tasks WHERE id = ?'],
 ['用 RowMapper 把一行装进 Task','把 ResultSet 的 id、title、completed 分别取出，封装成 Task。沿 Repository → Service → Controller 核对 JSON 类型。','一行数据对应一个 Task，completed 在响应里是布尔值。','(rs, rowNum) -> new Task(rs.getLong("id"), rs.getString("title"), rs.getBoolean("completed"))'],
 ['查不到返回 404，保留连接故障','让空结果触发 404。换一个确实不存在的编号，再临时使用错误的本地连接端口。恢复配置后比较这两种结果。','缺记录得到 404；数据库连不上时可看到连接故障。'],
 ['INSERT 后取回生成编号','用参数化 INSERT 写入任务，并让 PreparedStatement 返回生成键。传入 GeneratedKeyHolder，再用返回编号 GET 一次。','新增返回 201 和数据库编号，带单引号的标题可原样读回。'],
 ['独立扩展 bookmarks，完成本章验收','保留 tasks，再给 bookmarks 独立的入口和映射，使用 saved 字段。在 IDEA 本地运行并请求 /api/bookmarks/1。回网页运行 JDBC 正式检查。','本地书签有 saved；正式报告核对 tasks 的查询、写入和重启持久化。'],
 ]),
};
const tasks:Record<string,ChapterPlan>={
 'a-read':chapter('读取任务','', '从最小 Maven 工程和自己的启动类开始。','保留读取路径，在同一工程加入 POST。',[
  ['搭起工程与健康检查','从现有启动类和 pom.xml 开始，在根包下新建健康控制器。注册 GET /api/health，启动应用后发一次 GET。','看到 200 和 {"status":"ok"}。在本机先确认服务启动，再接数据库。',undefined,'pom.xml / Application.java / HealthController.java'],
  ['查全部任务，空表返回 []','在练习库核对 tasks 的 id、title、completed。在仓储用 JdbcTemplate 映射每一行，服务交给 GET /api/tasks 返回。用空的独立练习库核对空列表。','有行时返回 200 和任务数组，空表时仍是 200，正文是 []。',undefined,'Task.java / TaskRepository.java / TaskService.java / TaskController.java'],
  ['按编号查单条，找不到返回 404','在同一控制器接收路径 id，仓储在 SELECT 加 WHERE id = ?。查不到时走 404 分支，返回可读 message。','用存在的编号得到一条任务，用未知编号得到 404；原列表仍可读。',undefined,'TaskController.java / TaskRepository.java'],
 ]),
 'a-create':chapter('新增与生成编号','', '同一工程能读取列表和单条任务。','保留创建与读取，在同一资源上加修改和删除。',[
  ['接住 POST 请求体与字段校验','在原控制器增加 POST /api/tasks，用输入对象接收 title、completed。进写库方法前确认标题可用、状态是 JSON 布尔值；第四章再补齐反例和统一提示。','合法输入进入创建逻辑，非法输入在写库之前停下。编号从数据库取得。',undefined,'TaskController.java / TaskService.java'],
  ['写入 MySQL 并取回新编号','写参数化 INSERT，按 SQL 的顺序绑定标题和状态。用 RETURN_GENERATED_KEYS 和 GeneratedKeyHolder 读取新增行的主键。','临时用测试请求连续创建两条，数据库给出不同编号，含单引号的标题可原样保存。',undefined,'TaskRepository.java'],
  ['返回 201，重启后按编号读回','用创建结果构造 201 响应。记录新编号，停止并重启本机应用，保持同一个练习 MySQL，再用原 GET 按编号查一遍。','本地重启后仍读到同一条任务。网页正式检查会核对 201、新编号、写后读取及数据库中的实际行。',undefined,'TaskController.java / 原有 GET /api/tasks/{id}'],
 ]),
 'a-update-delete':chapter('修改、删除与 404','', '同一工程支持读取和新增。','下一章收拢新增和更新的校验及错误响应。',[
  ['用 PUT 更新标题与完成状态','在原控制器增加 PUT /api/tasks/{id}。绑定新标题、新状态及路径编号，写 UPDATE ... WHERE id = ?。更新后从同一个编号读回。','响应 200，读取可见新标题和状态，另一个编号的数据保持原样。',undefined,'TaskController.java / TaskService.java / TaskRepository.java'],
  ['用 DELETE 删除一行并返回 204','在同一资源添加 DELETE /api/tasks/{id}。用路径编号限定 SQL，受影响一行时返回 204 空正文。用两条自己新增的练习记录核对。','目标记录查不到，另一条仍在。浏览器对 204 无需解析 JSON。',undefined,'TaskController.java / TaskRepository.java'],
  ['统一未知编号的 404','让单条 GET 查无数据，以及 PUT、DELETE 影响零行时，复用同一种找不到任务的处理。用未分配编号和重复删除各试一次。','三个入口对不存在的编号都返回 404，已删除任务不会再次显示删除成功。',undefined,'TaskService.java / TaskController.java'],
 ]),
 'a-validation':chapter('校验与统一错误','', '读取、新增、修改和删除已打通。','下一章用同样的边界检查处理分页参数。',[
  ['拦住空白、超长与非法布尔值','在写入入口先判断类型，再清理标题首尾空白、检查长度 1 至 100。completed 缺失或为字符串都要拒绝，并把有效的清理后标题交给仓储。','空白、101 字符和字符串 "false" 都返回 400，库中行数不变；有效标题会去掉首尾空白。',undefined,'TaskService.java / 创建与修改的请求输入'],
  ['用全局异常处理器统一错误 JSON','在同一根包下加 ApiErrors，用 @RestControllerAdvice 收拢非法字段与不可读 JSON。给 400 返回同一种含 message 的 JSON，保留 404 的状态。','发送合法 JSON 但字段错误，再发送语法破损的 JSON，两个 400 响应都带非空 message。',undefined,'ApiErrors.java'],
  ['核对 400 能直接展示给网页','对照状态、Content-Type 和 message，用请求工具核对 400；如果已接网页，在失败分支读取 message 并写入状态区，再提交一个合法标题。','错误能提示怎么改，成功后提示会清除，非法请求没有增加任务。',undefined,'ApiErrors.java / 网页请求函数（联调时）'],
 ]),
 'a-pagination':chapter('稳定分页与筛选','', '任务 CRUD 和输入校验已经可用。','同一套查询和校验思路将用于新增书签。',[
  ['按 completed 筛选，固定 ORDER BY id','在列表请求接收可选 completed。仓储构建有筛选和无筛选两种查询，参数绑定状态，排序统一使用 id。','先准备完成与未完成混合记录，多查几次，状态吻合且始终按编号升序。',undefined,'TaskController.java / TaskRepository.java'],
  ['算 offset 与 COUNT(*)，拼装分页','page 从 0 开始，偏移量取 page × size。用相同筛选条件查总量与当前页，返回 items、total、page、size。','例如三个匹配项且 size=2，三页分别有 2、1、0 项，total 都是 3。',undefined,'TaskService.java / TaskRepository.java / 分页响应对象'],
  ['拦住非法 page 和 size','在进仓储前拒绝负页码、越界页大小和非整数参数。确认 size 范围 1 至 50，偏移用 long 计算，转换和业务错误都接到已建的错误处理。','page=-1、page=bad、size=0、size=51 返回 400；合法超出末页返回空 items。',undefined,'TaskController.java / TaskService.java / ApiErrors.java'],
 ]),
 'a-transfer':chapter('独立迁移：书签接口','', '待办接口、错误处理和分页都已就绪。','保留任务和书签，继续给同一任务接口接上真实网页。',[
  ['保留任务接口，新增书签表与实体','保留 tasks 及原控制器。在自己的练习库和建表文件增加 bookmarks，定义 id、title、saved，给新表单独的行映射。平台检查环境会预建两张表。','两表都能查询，任务仍返回 completed，书签使用布尔字段 saved。',undefined,'本地建表脚本 / Bookmark.java / 书签仓储'],
  ['复现书签读取、新增与修改删除','先通 /api/bookmarks 的分页列表和单条查询，再依次实现 POST、PUT、DELETE。复用输入约束、生成编号和状态码约定，SQL 只访问 bookmarks。','书签可筛选、翻页及增改删，未知编号得到 404；在书签写入前后查询同一条任务，结果一致。',undefined,'书签控制器 / 服务 / 仓储'],
  ['写 JUnit 测试，接到装上真网页','按契约公开 TaskService、嵌套 Input(String title, Object saved) 和 title(Input)，用 JUnit 覆盖空白拒绝、清理空白。补 RUN.md 的环境、启动、测试和数据流，再提交本关；随后继续网页联调。','mvn test 可复现，书签的回归检查通过。打开「装上真网页」继续用同一工程的任务接口。',undefined,'TaskServiceTest.java / RUN.md'],
 ]),
};
const collaboration:Record<string,ChapterPlan>={
 'b-login':chapter('从空工程实现登录会话','HealthController / AuthController / SessionService','项目B是新工程，不自动填入现成登录代码。','会话标识随后成为权限和数据归属的依据。',[
 ['启动并认识账号数据','先创建健康接口。根据本章契约认识alice/bob/eve/admin的测试身份，不把这些练习账号当生产认证方案。','能够启动，知道每种账号的用途。'],
 ['先接收登录输入','定义账号密码输入，在登录路由接收。校验缺失和错误凭据；错误时不能发放令牌或泄露密码。','正确与错误输入走不同分支。'],
 ['创建服务端会话','生成不可预测会话标识，将用户与过期时间保存在服务端。响应按契约返回令牌，后续从请求头读取。','令牌不是直接使用用户名。'],
 ['实现注销与过期','注销删除或撤销服务端会话，受保护请求每次核对有效性。已撤销令牌再次请求应失败。','会话可以被服务端真正撤销。'],
 ['测试完整登录链','依次核对未登录→登录→访问→注销→旧令牌再访问。下一章继续使用这份认证代码增加授权。','知道登录成功不代表所有操作都获准。'],
 ]),
 'b-roles':chapter('在会话上增加对象权限','SessionService / AuthorizationService / 计划与任务Controller','能够识别当前登录用户。','下一章持久化计划与成员关系，继续沿用权限边界。',[
 ['写一张权限草图','区分负责人、成员、局外人和审计管理员。角色只是入口条件，还要核对当前对象属于哪个计划。','能描述谁可读、谁可写、谁仅可审计。'],
 ['从会话取身份','统一通过服务端会话得到用户；请求体里的userId不可信，不允许它覆盖真实操作者。','改请求体不能冒充别人。'],
 ['按计划校验成员','查询plan_id与user_id成员关系，再检查负责人或分配人。操作任务时同时用plan_id和task_id定位。','改URL中的计划编号不能越权。'],
 ['测试拒绝路径','用负责人、成员、外部账号和管理员分别核对。403表示无权限，404按契约处理当前计划内不存在的对象。','成功与拒绝的证据成对出现。'],
 ]),
 'b-plans':chapter('建立计划和成员的数据关系','PlanService / Repository / 数据表初始化','已有认证和权限判断，数据库关系需要完整落地。','后续筛选、分页与事务基于同一组表。',[
 ['先设计关系','users与plans通过memberships关联，计划保存owner_id。用外键约束说明任务的assignee必须是成员。','能画出计划、用户、成员和任务的对应关系。'],
 ['实现创建计划','参数化写入plans并取得新编号，不复用固定样本编号。标题等输入先校验再写库。','每个新计划有独立身份。'],
 ['自动加入负责人','同一次事务中写membership。计划成功却缺少负责人关系属于半成品，失败必须回滚。','创建者同时成为合法成员。'],
 ['建立任务和审计关联','任务引用当前计划及成员，审计记录操作者与动作，不复制密码或令牌。复用前章授权方法。','数据与权限使用相同归属关系。'],
 ['以失败验证关系','故意分配给非成员并观察拒绝，核对数据库约束与Service校验如何配合。再运行完整检查。','不是只有正常请求才能工作。'],
 ]),
 'b-pagination':chapter('按当前计划筛选和分页','计划任务列表Controller / Repository','计划、成员和任务已有真实数据关系。','事务章继续使用同一个任务集合。',[
 ['先限定归属','所有列表查询先带plan_id和当前用户权限。不能先取全站任务再在浏览器隐藏其他计划。','跨计划数据不会进入响应。'],
 ['组合筛选条件','按契约加入完成状态、负责人等筛选；只为提供的条件追加占位符和参数。','筛选不覆盖权限条件。'],
 ['分页和总数同条件','COUNT与items查询共用同一组WHERE，排序包含唯一键。页码和size先校验再计算偏移。','total与items代表同一个权限范围。'],
 ['用两种身份回归','不同成员与外部用户分别检查。空页不代表没有任何任务，可能只是偏移超过末页。','页面数据与账号、计划和筛选一致。'],
 ]),
 'b-transaction':chapter('让批量分配全部成功或回滚','批量Controller / TaskService / Repository','已经能定位计划、成员和单条任务。','错误与日志章将统一呈现失败原因。',[
 ['先定义原子单位','把一批任务看成一个业务操作：任意一条非法，不能留下前几条成功结果。列出空批次、重复编号和非成员情况。','能写出失败后数据库应保持的状态。'],
 ['先验证整批输入','检查数量、重复、每个任务属于当前计划以及所有目标成员。认证和权限也必须在写入之前。','越权与非法输入不会部分执行。'],
 ['建立事务边界','在Spring管理的Service公开方法上使用@Transactional。不要在Controller循环调用多个独立提交的方法。','整批写入位于同一事务内。'],
 ['验证失败回滚','让中间一项故意非法，比较前后数据与审计；异常不能被吞掉后继续提交。恢复输入再检查成功批次。','成功全部生效，失败全部回滚。'],
 ]),
 'b-errors-logs':chapter('统一异常与可追踪日志','全局异常处理器 / 请求过滤器 / Service','接口已覆盖正常与权限/事务失败路径。','测试章用这些稳定结果写自动化断言。',[
 ['列出错误分类','输入错400、未登录401、权限403、未知404、业务冲突按契约处理。数据库故障不能伪装成空列表成功。','失败状态各有原因。'],
 ['收口异常响应','在全局异常处理器统一返回约定错误结构；Controller不再到处复制try/catch。message解释恢复方式。','同类失败具有一致字段。'],
 ['加入请求标识','为请求生成或传递受控requestId，日志记录路径、状态和耗时。将标识关联到错误响应，便于定位。','从页面错误能找到对应日志。'],
 ['过滤敏感数据','不记录原始密码、Authorization和完整敏感请求体。测试异常请求后查看日志，保留前章事务回滚。','可追踪不以泄露凭据为代价。'],
 ]),
 'b-tests':chapter('用真实API测试保护工程','src/test/java/.../*Test.java / RUN.md','登录、权限、事务和错误返回已经实现。','部署章依靠测试判断运行环境是否改变行为。',[
 ['把用户流程写成用例','按登录→建计划→建任务→筛选→批量→注销设计一次正常流程。测试应访问真实HTTP接口而非只断言常量。','用例与业务功能一一对应。'],
 ['每次操作都断言','检查状态、字段类型、数据变化与令牌撤销。断言失败必须让测试失败，不要捕获后只打印。','故意改坏业务会被JUnit抓住。'],
 ['补越权和回滚用例','用外部账号访问计划、用非法批次验证无部分写入；测试数据独立准备，不能依赖执行顺序。','边界有可重复的自动化证据。'],
 ['运行并说明测试范围','创建运行说明，描述哪些真实请求被测、哪些部署观察还需人工核对。提交检查要求真实JUnit执行。','测试结果可以解释，不等同于开放讲解已通过。'],
 ]),
 'b-deploy':chapter('把同一工程接上前端并部署','RUN.md / 同一工程源码与测试','业务和自动化测试都已留在当前工程。','形成可演示的协作项目，之后进入独立作品。',[
 ['整理启动契约','确认端口、环境变量、数据库连接和初始化方式。按自己工程的pom.xml构建，不把凭据写入RUN.md。','别人知道需要哪些运行参数。'],
 ['连接业务前端','使用本项目提供的协作前端，从登录开始操作真实API。不是把检查通过截图当成可用业务。','账号切换、列表与操作结果来自你的后端。'],
 ['验证重启持久化','按可选本机部署命令启动，新增记录后停止再启动。使用同一实例名保留数据；不手动删卷。','重启后业务记录仍在，过期会话按规则处理。'],
 ['做最后一次完整演示','展示登录、权限拒绝、分页和批量失败回滚，再运行测试。记录部署命令和停止方式，保留整个工程。','能说明这个项目解决的问题以及失败如何恢复。'],
 ]),
};
const generated:Record<string,ChapterPlan>={
 read:chapter('创建题材资源读取','ResourceController.java','每个题材只有最小启动配置和空Controller，旧工程继续保留。','下一章在同一集合增加写入校验，不重新导入骨架。',[
 ['把题材映射到契约','在上方完成要求确认真实资源路径。所有题材仍用id/title/completed，不能按题材擅自替换字段。','知道页面题材与运行接口的对应关系。'],
 ['创建内存集合','在Controller中准备按编号保存记录的Map，放入本题材约定的1号初始记录。集合属于工程状态，不在每次GET中重建。','重复请求读取同一个集合。'],
 ['实现列表与单条','按要求写@GetMapping，列表返回集合内容；单条用@PathVariable查找，缺少时用404和message。','两个读取接口共享同一份记录。'],
 ['运行并保留成果','提交当前源码核对字段与状态；看过参考实现就记录示例帮助。进入下一章继续修改同一个Controller。','读取代码不会被下一章起步文件替换。'],
 ]),
 validate:chapter('在现有资源上新增记录','ResourceController.java的POST方法','读取功能和内存集合已完成。','archive扩展继续保留这套读取与写入。',[
 ['继续原集合','保留GET方法和字段，在同一Controller添加POST。编号由服务分配，不能每次返回固定id。','新增后原GET可以读取。'],
 ['先完整校验','title先判断类型与空白，再trim与长度；completed必须是真布尔，缺字段、错误类型返回400。','非法输入还没到集合写入位置就被拒绝。'],
 ['保证分配与写入一致','对共享集合及编号更新做合适同步，创建成功201返回新记录。错误不消耗业务记录。','连续新增得到独立记录。'],
 ['比较失败前后状态','先读列表，提交非法输入，再读列表确认没变化；按真实题材约定运行检查。','正例和反例一起验证。'],
 ]),
 transfer:chapter('在同工程扩展archive资源','ResourceController.java新增archive集合与路由','原资源的读取和新增已完成并保留。','交付两个互相隔离的资源及自己的数据流说明。',[
 ['划清两个集合','按完成要求中的archive路径添加新集合与独立编号。保留原资源，不从空启动类重新开始。','两类资源状态有独立归属。'],
 ['实现archive读取','为新集合实现列表、单条与404。先完成读，再加写入；字段继续为id/title/completed。','新路径不会读到原集合。'],
 ['复用输入规则','为archive新增接口复用同样校验原则，但将有效数据写到archive集合。共享规则不等于共享数据。','新增archive不改变原资源数量。'],
 ['双资源回归与讲解','两个资源分别新增、读取，核对隔离与重启后内存清空。提交代码后可补充讲解数据流。','能说清哪些能力复用、哪些状态隔离。'],
 ]),
};
const portfolio:Record<string,ChapterPlan>={
 core:chapter('从设计实现预约作品','作品Controller / Service / Repository / JUnit / RUN.md','已有题材与设计，同一作品从最小Application开始。','通过核心后领取陌生需求，在同一工程继续扩展。',[
 ['先固定最小业务流程','根据设计写登录→看资源→预约→查看本人记录→取消。将资源、库存、用户与预约状态映射为表和关系。','知道先实现什么以及成功后数据如何变化。'],
 ['先完成可读取的资源','亲手创建健康接口、会话入口和资源列表；按契约准备初始资源。初始化不得在每次启动时清空已有数据。','可以读取持久数据，界面显示真实资源。'],
 ['实现单次预约','接收resourceId和quantity，校验正整数与资源存在，事务中原子扣减库存并写预约。以当前会话确定用户。','成功201，库存不足409且不超卖。'],
 ['实现本人查询与取消','只查询当前用户；取消核对归属并原子恢复库存，重复取消不能重复加库存。','他人记录不可见，库存有一致边界。'],
 ['补并发和持久测试','测试争抢最后库存、非法数量、重复取消与重启后数据。RUN.md解释事务和约束，提交核心检查。','作品包含功能、测试和可说明的取舍。'],
 ]),
 transfer:chapter('承接作品完成陌生需求','原预约Service与新增批量接口','核心实现已通过，现有类、数据模型与测试全部保留。','功能通过后为同一快照留下开放讲解与回访。',[
 ['分析已领取的变更','逐条阅读真实迁移要求，列哪些接口、事务和测试受影响。当前自动契约是2—5项批量预约。','改动建立在已有设计而非替换整个作品。'],
 ['先写失败场景测试','覆盖任一资源不存在、数量无效、库存不足、同资源重复项累计超量。失败后所有库存与预约保持原样。','测试描述整批原子性。'],
 ['复用核心服务规则','整批在单一事务边界完成；累计同资源数量再校验，沿用会话、权限和取消规则。','核心与迁移使用一致业务约束。'],
 ['回归并说明取舍','提交迁移与核心回归，解释失败如何回滚、如何防并发超卖。留下帮助声明和实际讲解，不自动宣称独立能力。','当前作品、报告与讲解绑定同一快照。'],
 ]),
};
export const curriculum:Record<string,Record<string,ChapterPlan>>={'http-json-basics':http,'sql-foundations':sql,'boot-foundations':boot,'task-manager':tasks,collaboration,generated,portfolio};
export function curriculumFor(course:string,stage:string):ChapterPlan{return curriculum[course]?.[stage]||{title:'继续当前工程',before:'保留已有源码。',after:'按当前任务要求继续开发。',lessons:[]}}
export function resolveLesson(lessons:LessonUnit[],id:string|null){return Math.max(0,lessons.findIndex(l=>l.id===id))}
