type Pitfall = [symptom:string,cause:string,fix:string];
type Guidance = {before:string;after:string;why:string;experiment?:[change:string,observation:string];pitfalls:[Pitfall,Pitfall] | [Pitfall,Pitfall,Pitfall]};
export const chapterGuidance:Record<string,Guidance> = {
 "db-connect": {
  before:"Java 重启后，暂时没有可靠的地方找回任务。数据库练习区还没确认能用。",
  after:"你能从 MySQL 得到一行回应，并辨认当前连的是哪个库。",
  why:"先用无需建表的查询确认连接，再进入建表。这样出错时能判断是连接问题还是 SQL 问题。",
  experiment:["把 DATABASE() 临时改成 'tasks'，保留 AS current_database，再试运行。","两列看起来都正常，但库名变成你写死的文字。恢复 DATABASE()，确认当前连接实际使用的库，再提交。"],
  pitfalls:[["环境一直没就绪","练习服务还没启动或连接失败。","点「启动教学环境」，等右侧显示可用后再试运行。"],["试运行成功却没完成","试运行只给你看结果。","核对两个列名，提交正式检查并从报告点继续。"]],
 },
 "db-model": {
  before:"数据库连通了，还没有约定一条任务要存什么。",
  after:"tasks 表为编号、标题和完成状态各留一列，编号唯一，新任务默认未完成。",
  why:"先把约束交给数据库，同一个编号只指向一条任务，网页之后才能按编号改对那条。",
  experiment:["在独立的本地临时库建一张 scratch_tasks 表，只设 id INT PRIMARY KEY。连续插入两次编号 7。","第二次会报主键重复。用 SELECT 核对仍只有一行，实验后删除临时表。"],
  pitfalls:[["提示表已经存在","练习库可能已准备了 tasks，或你已试跑过建表。","用 SHOW COLUMNS 核对，不要为重跑而删练习数据。正式检查从独立空库建表。"],["默认值没起作用","显式传 NULL 和省略该字段的含义不同。","插入新行时先省略 completed，查看默认值是否为 0。"]],
 },
 "sql-read": {
  before:"任务已入库，网站还拿不到专门的未完成清单。",
  after:"网站可以拿到未完成任务的编号和标题，结果按编号稳定排列。",
  why:"SELECT 决定返回哪些列，WHERE 决定留下哪些行，ORDER BY 决定留下的行以什么顺序出现。",
  experiment:["先试运行本章查询，记下未完成的编号。临时删掉 WHERE，再运行一次。","已完成行也出现了。把 WHERE completed = 0 加回，核对结果后提交。"],
  pitfalls:[["结果列多了 completed","SELECT * 把所有列都取了出来。","按本章约定只选 id、title。"],["按编号顺序有时对有时不对","看到的恰好顺序并非数据库的承诺。","明确写 ORDER BY id ASC。"]],
 },
 "sql-write": {
  before:"网站只会查任务，按钮还不能改变数据库。",
  after:"任务可以增加、勾选完成和删除，每次只改你点名的数据。",
  why:"把用于核对的 SELECT 条件复用给 UPDATE 或 DELETE，就能先看清这次会影响谁。",
  experiment:["打开本章找茬演练。先看示例 UPDATE 没加 WHERE 的结果，再选择限定 id 的修法。","比较两次受影响的行数。回工程逐条检查 UPDATE、DELETE 都有目标编号。"],
  pitfalls:[["整个列表都成了已完成","UPDATE 前忘了用 WHERE 缩小范围。","先用相同 WHERE 做 SELECT 核对，再在隔离数据中试跑写入。"],["重复试运行报主键冲突","上次试运行已写入 9 号。","用 SELECT 核对练习数据；需要重跑整段时使用可重建的练习数据，正式检查每次重新准备。"]],
 },
 "sql-page": {
  before:"任务一多，网站只能显示整张清单。",
  after:"先把完整清单排稳，再按页取两条，翻页有明确顺序。",
  why:"LIMIT 决定最多拿几条，OFFSET 决定跳过几条。分页前需要固定排序，相同状态用唯一编号打破并列。",
  experiment:["试运行第一页和第二页并记下编号。去掉 ORDER BY 再看两页。","即使这一次碰巧结果一致，无排序查询也没有固定顺序的保证。恢复 completed、id 两级排序。"],
  pitfalls:[["第二页仍出现第一页的任务","把页码直接写成 OFFSET 或漏了排序。","每页两条时第二页要跳过两行，写 OFFSET 2，并核对排序。"],["同状态的多个任务顺序不稳","只按 completed 排序，许多行并列。","在 completed 后补 id ASC，明确同状态下的先后。"]],
 },
 "sql-transfer": {
  before:"同一工程已能保存和分页读取任务。",
  after:"新增一张书签表，网站可以用同一套方法管理另一类记录。",
  why:"保留完整任务脚本，把建表、增改删和筛选复用到名字与状态不同的书签资源。",
  experiment:["在最后的只读查询里故意把 saved 写成 completed，试运行这条查询。","MySQL 提示找不到列。用 SHOW COLUMNS FROM bookmarks 核对并改回 saved。只在已建好书签表的练习环境试。"],
  pitfalls:[["正式检查说没有 bookmarks 表","只提交最后的 SELECT，独立库还未建表。","提交同一脚本里的建表、写入和查询。"],["书签筛选报未知列","复制任务 SQL 时忘了改状态字段。","用 saved，目标表用 bookmarks，旧 tasks 文件继续保留。"]],
 },
 workspace:{
  before:'Java 运行后只能在控制台打印一句话。',
  after:'还是这份 TaskServer.java。浏览器请求一个地址后，就能在页面里看见你写的文字。',
  why:'main 像开门上班，只执行一次。你注册的 Lambda 像接待窗口里的值班员，有请求时才运行。println 给写程序的人看，输出流把字节交给发请求的浏览器。',
  pitfalls:[
   ['第 1 节运行一直不结束','启动了会持续监听的 HTTP 服务。','第 1 节在 main 内只保留自己的打印语句，第 2 节再加入 server.start()。'],
   ['改了文字，预览还是旧句子','改动已经保存，但预览仍对应上一次运行。','改 TaskServer.java 中 taskMessage 的 return，再点「运行并检查」。'],
   ['网页中文乱码','实际编码与响应头声明不一致。','在处理器里使用 getBytes(UTF_8)，并把 Content-Type 设为 text/plain; charset=utf-8。'],
  ],
 },
 request:{
  before:'无论查哪个编号，代码都可能回同一句话。',
  after:'同一个处理器能看见当前路径，分别回答任务 1 和其他编号。',
  why:'把浏览器地址当成柜台号。Java 的 if 就是分流，判断时用 equals 比较字符串内容。编号不同只需换 body，后面的字节发送可以共用。',
  pitfalls:[
   ['路径对了还是走 else','拿完整网址、查询参数或字符串引用来比较。','用 getRequestURI().getPath()，写 path.equals("/api/tasks/1")。'],
   ['提示 body 可能未初始化','有一条分支漏填正文。','在 if 前声明 body，确保 if 和 else 各赋一次值。'],
  ],
 },
 response:{
  before:'找不到任务时也可能收到 HTTP 200。',
  after:'有任务显示 200，没找到显示 404，页面能按状态决定怎么提示。',
  why:'状态码是回执上的处理结果，正文是详细说明。先确定两者，再把正文按 UTF-8 变成字节。HTTP 响应头发送后，接收方就开始按已声明的状态和格式读内容。',
  pitfalls:[
   ['任务 2 仍显示成功','分支选了 404，发送时又填回固定的 200。','把 sendResponseHeaders 第一个参数改成 status。'],
   ['中文只显示半句','长度用了 String.length()，字节和字符的数量不同。','第二个参数传 bytes.length。'],
   ['页面等待很久才结束','输出流没有关闭。','用 try-with-resources 包住 getResponseBody() 和 write(bytes)。'],
  ],
 },
 json:{
  before:'页面收到一段文字，无法稳定识别编号和完成状态。',
  after:'页面按同一份 JSON 约定显示编号、标题和勾选状态。',
  why:'JSON 像有标签的快递盒。字段名告诉页面东西放在哪，值的类型告诉页面怎么用。Java 中 String 可装下一整份 JSON，里面的 false 依然可以是 JSON 布尔值。',
  pitfalls:[
   ['未完成任务显示已完成','completed 变成了非空字符串 "false"。','在 JSON 正文中去掉 false 两边的引号。'],
   ['页面拿到正文却读不出字段','字段拼写、引号或最后一个逗号有误。','核对 body 的 id、title、completed 三个键，最后一个字段后去掉逗号。'],
   ['浏览器把正文当普通文字','发送时媒体类型仍是 text/plain。','在发头之前把 Content-Type 改为 application/json; charset=utf-8。'],
  ],
 },
 'run-server':{
  before:'代码看起来像能工作，浏览器能否收到回复还没有证据。',
  after:'真实运行后能查看路径、状态和响应正文，为后面完整验收打基础。',
  why:'写代码像写菜谱，运行才是按菜谱做了一次。先确认 Java 能编译、服务能启动、网址有响应，再通过具体字段和状态判断业务对不对。',
  pitfalls:[
   ['报告停在编译失败','括号、导入或入口名称有误。','按日志的 TaskServer.java 行号检查括号、import 和 public static void main。'],
   ['服务启动但接口无响应','注册顺序不对，或处理器漏了发送响应。','在 server.start() 前注册路径，检查处理器是否发送状态和正文。'],
   ['结果看起来和修改前一样','运行的是旧快照。','先保存改动，再点「运行并检查」重新生成报告。'],
  ],
 },
 trace:{
  before:'看到错误只能猜，不知道哪一次请求走了哪个分支。',
  after:'能用请求路径、状态和输出找到出错的那几行。',
  why:'Java 打印的日志像经过路口留下的脚印。把打印放在处理器内，每次请求就能看到一条。把日志和网页响应对起来，才能知道先查判断还是先查发送。',
  pitfalls:[
   ['刷新网页，日志只见一条启动信息','打印写在 main 的启动位置。','把路径与状态打印放到 createContext 的处理器内，等分支赋值后再打印。'],
   ['任务 2 日志正确，页面却显示成功','选出的 status 和实际发出的值不一样。','检查 sendResponseHeaders 是否传入刚打印的 status。'],
  ],
 },
 'fix-response':{
  before:'服务能回复，但页面仍可能把错误状态或错误类型当成正常任务。',
  after:'已存在任务和找不到任务各有明确的状态、字段和页面表现。',
  why:'前后端的约定就像 Java 方法声明。约定传布尔值，页面就按布尔值使用。即使手机能看到一段文字，也要把状态码和字段逐项核对。',
  pitfalls:[
   ['1 号任务字段检查未通过','id 写成了 "1"，或 completed 写成了 "false"。','在成功分支的 body 里改回数值 id 和布尔 completed。'],
   ['2 号任务是 404，但没有可读提示','错误分支没给 message 赋值。','在 else 分支发送包含非空 message 的 JSON。'],
   ['接口修好了，报告还是失败','报告对应上一次保存的源码。','回到任务重新运行，再用最新报告核对。'],
  ],
 },
 transfer:{
  before:'同一工程只认识 tasks，给 notes 的请求找不到自己的处理逻辑。',
  after:'任务接口继续可用，新加入的笔记有独立路径、正文和未找到提示。',
  why:'就像给已有类再加一个职责清楚的方法。编号判断和发送响应的写法能复用，任务和笔记各自保留字段约定。',
  pitfalls:[
   ['新增笔记后任务接口失效','把之前的任务处理器整个改成了笔记。','保留 tasks 的 createContext，另注册 /api/notes/。'],
   ['笔记页面缺少归档状态','复制任务正文时还在用 completed。','在笔记成功正文里用 archived，并给出布尔值。'],
  ],
 },
 'boot-start':{
  before:'原生 HTTP 里要自己创建服务器、注册路由、写响应头和字节。',
  after:'Boot 启动 Web 服务，Spring 找到健康接口，把 Java 返回对象变成 JSON。',
  why:'把注解看成贴在 Java 类和方法上的标签。Boot 启动时扫描这些标签，提前记下哪些方法负责哪些请求。你只要写这个方法该返回什么。',
  pitfalls:[
   ['Boot 已启动但 /api/health 返回 404','控制器未被扫描，或者路径写错。','将 HealthController 放在启动类同包或子包，检查 @RestController 和 @GetMapping("/api/health")。'],
   ['启动日志提示端口占用','之前的 TaskServer 或其他 Boot 应用还在监听 8080。','先停止旧进程，或在 application.properties 修改 server.port，同时访问新端口。'],
  ],
 },
 'boot-http':{
  before:'固定健康接口只能回复预先写好的内容。',
  after:'接口能根据路径、问号参数和请求正文接收网页输入，并拒绝坏输入。',
  why:'这和给 Java 方法传参数一样。Spring 要先知道每个值来自哪里，再尝试转成方法声明的类型。请求值写错时，可能在方法运行之前就收到 400 或 415。',
  pitfalls:[
   ['GET 返回 400','id 不是整数，或缺了必填的 name。','用 /api/echo/7?name=Java 复测，检查 int id 和 @RequestParam("name")。'],
   ['POST 返回 415','请求声明为 text/plain，当前方法需要读取 JSON。','把发请求处的 Content-Type 改成 application/json。'],
   ['JSON 到了却触发 400','正文语法有误，或 completed 传成了字符串。','先检查请求正文语法，再确认 completed 是布尔值，并对照输入验证分支。'],
  ],
 },
 'boot-layers':{
  before:'输入处理、业务规则和数据来源挤在同一个 Controller 里。',
  after:'Controller 接待请求，Service 处理业务，Repository 负责取数据。以后换数据库，入口可以沿用。',
  why:'用你会的构造器把依赖交给每个对象。Controller 只需要一个能提供业务结果的 Service。Spring 在启动时按构造器参数把对象组装起来，请求到来后再沿对象引用调用。',
  pitfalls:[
   ['启动提示找不到 Bean','Service 或 Repository 漏了注解，或包不在扫描范围内。','给对应类补 @Service 或 @Repository，放进启动类的包树。'],
   ['改了 Repository，接口标题没变','Controller 直接返回了写死的字符串，或者绕过了注入对象。','检查构造器给字段赋值，并把 Controller 返回值接到 service.title()。'],
  ],
 },
 'boot-jdbc':{
  before:'Repository 从 Java 内存拿任务，重启后临时更改会消失。',
  after:'任务按编号从数据库取出，能作为 Java 对象返回，新写入的任务在重启后继续存在。',
  why:'把 SELECT 当成一张固定表单，问号留给这次的编号。JdbcTemplate 帮你执行语句和处理资源，行映射负责按列取出数据。标题带引号也作为一个值传入，不能改变 SQL 的结构。',
  pitfalls:[
   ['标题带单引号时报 SQL 语法错','把标题拼进了 SQL 字符串。','在 Repository 的 SQL 用 ?，把标题放进 query 或 update 的独立参数。'],
   ['查得到记录，但字段类型或列名报错','SELECT 的列和 Java 行映射对不上。','对照列名调用 getLong、getString、getBoolean，再传给 Task 构造器。'],
   ['接口查不到数据或启动就报错','应用接错练习库，或把数据库故障当作空列表。','先用 SELECT 1 核对连接和库名。这里只在确实查到空列表时返回 404。'],
  ],
 },
 'a-read':{
  before:'Spring Boot 能启动，MySQL 里有 tasks 表，浏览器还读不到表里的任务。',
  after:'浏览器能打开真实任务列表，也能按编号查一条。空表返回 []，不存在的编号得到 404。',
  why:'一次读取沿三层走：Controller 接住地址里的编号，Service 决定找不到时怎么办，Repository 把数据库的一行换成 Task 对象。',
  pitfalls:[
   ['列表是空的','可能连错了库，也可能当前表确实没有数据。','先核对 JDBC 地址和库名，再查同一张 tasks 表，保留空表返回 [] 的分支。'],
   ['未知编号变成了 500','程序把空查询结果当成了一行数据。','在 Service 判断空结果并返回 404；数据库连接失败时看运行日志。'],
  ],
 },
 'a-create':{
  before:'能查看已有任务，浏览器里还没有把新标题存进数据库的入口。',
  after:'POST 会新增一行，返回 201 和 MySQL 分配的新编号，随后能用这个编号读回。',
  why:'请求体只交出标题和完成状态。MySQL 负责分配编号，Java 读取生成键，再把刚保存的任务交回浏览器。',
  pitfalls:[
   ['两次新增都返回相同编号','代码返回了固定编号或读错了生成键。','检查主键自增设置，以及每次 INSERT 所用的 KeyHolder。'],
   ['标题带单引号就写不进去','输入被拼进了 SQL。','让 SQL 保持固定的 VALUES (?, ?) 结构，把标题和状态作为参数绑定。'],
  ],
 },
 'a-update-delete':{
  before:'能新增任务，但已创建的任务无法改标题、勾选或删除。',
  after:'PUT 只改指定编号，DELETE 只删指定编号；成功删除返回 204，再删同一条返回 404。',
  why:'把地址里的编号一路传到 SQL 的 WHERE。浏览器勾选时仍把原来的标题一起发来，因为这个项目的 PUT 更新的是两个字段。',
  pitfalls:[
   ['改一条却影响了其他行','UPDATE 或 DELETE 缺少正确的 WHERE id 条件。','先在练习库核对绑定的编号，再分别读取目标和另一条记录。'],
   ['删除显示成功，网页却报 JSON 错误','204 的正文为空。','收到 204 直接结束读取正文，再刷新列表。'],
  ],
 },
 'a-validation':{
  before:'新增和修改已可用，直接发请求仍可能把空标题或错误类型带到写库代码。',
  after:'写入前拦住无效数据，浏览器收到 400 和统一的 message，可以把原因显示在表单旁。',
  why:'网页上的限制只覆盖从这个页面操作的人。后端还会收到地址工具、旧网页和其他程序发来的请求，所以必须自己检查标题和布尔字段。',
  pitfalls:[
   ['字符串 "false" 被当成了 false','JSON 被提前转换成布尔类型，原始类型信息丢失。','接收 Object，在 Service 先检查 instanceof Boolean，再转换。'],
   ['JSON 写坏后返回另一套错误结构','请求可能还没进入 Controller 就被 Spring 拒绝。','在 ApiErrors 中统一处理正文解析错误和业务错误，检查返回的 message。'],
  ],
 },
 'a-pagination':{
  before:'能读任务并拒绝无效输入，但列表一次返还所有任务。',
  after:'网页可以按完成状态筛选并翻页，同时知道符合筛选条件的总条数。',
  why:'先把符合条件的任务按 id 排好，再取其中一段。总数统计全部符合条件的任务，列表只返回当前页的一段，两处必须用相同筛选。',
  pitfalls:[
   ['翻页时重复看到上一页的任务','查询没有固定排序，或 offset 直接用了 page。','按唯一 id 稳定排序，再用从 0 起算的 page 乘以 size。'],
   ['筛选后仍显示未筛选的总数','COUNT 和列表使用了不同的条件。','让两条查询共用条件与参数，最后一页之后应返回空 items 和正确的 total。'],
  ],
 },
 'a-transfer':{
  before:'任务已经能增删改查、校验和分页。',
  after:'同一工程同时管理任务和书签，书签有自己的接口、数据表、状态和测试。',
  why:'把任务里学到的读取、写入、校验和分页移到新资源。用书签请求和一次重启验证持久化，再用测试和 RUN.md 交代别人怎样重复验证。',
  pitfalls:[
   ['书签响应仍叫 completed','沿用了任务的 Java 字段或行映射。','书签用 saved，检查请求、查询参数与响应，并保留原有任务接口。'],
   ['写书签时任务表也变了','仓储指向了错误的表。','核对 Controller 路径和 Repository 的固定表名，写入前后各读一次任务列表。'],
  ],
 },
};


type WorkshopReading = {analogy:string;flow:string;experiment:[string,string]};
export const workshopReading:Record<string,WorkshopReading>={
 workspace:{analogy:'IP 像小区地址，端口像楼里的房间号。浏览器走到 8080，只有已经开门的 Java 服务才能接住请求。控制台的 println 则像在房间里说话，浏览器听不到。',flow:'先由 main 启动程序并注册门牌。请求来了才执行处理器，处理器写状态、响应头和正文，最后关掉输出流。',experiment:['在本地把浏览器地址中的 8080 改成一个没有服务的端口。回到原端口再刷新。','错误端口连不上。原端口返回文字，证明服务在监听；两个端口都不通时先看控制台有没有启动成功。']},
 request:{analogy:'请求像快递信封，方法写明是来取还是来交，路径写明房间，问号后的条件像附加便条。处理器收到一次，就检查一次信封。',flow:'浏览器发 GET → 处理器读方法和路径并打印 → 路径条件选分支 → 分支决定正文。',experiment:['把判断中 /api/tasks/1 改为 /api/tasks/9，分别请求任务 1 和任务 2。','两次可能都走 else。沿日志找到原始路径，恢复 /api/tasks/1 后再跑。']},
 response:{analogy:'响应像回执。状态码写处理结论，Content-Type 说明用什么方式读，正文才是给对方的数据。门口有人应答，并不代表找到了想要的东西。',flow:'路径分支选择 200 或 404 → 用 UTF-8 计算字节长度 → 写响应头和状态 → 最后发正文。',experiment:['只把未知编号的 404 改成 200。用 F12 的 Network 面板比较状态和正文。','正文仍说没找到，回执却说成功。恢复 404，再打开原始响应核对。']},
 json:{analogy:'JSON 像给前端填写的表单。编号和完成状态有各自的格子和类型，false 是没勾选，"false" 则是格子里的一段文字。',flow:'Java 先拼好 JSON 字符串 → 编为字节 → 浏览器按响应头读正文 → 网页根据字段类型渲染。',experiment:['把 completed:false 改为 completed:"false"，运行一次，再去掉引号。','两份 JSON 都能读，字段类型不同。打开原始响应确认布尔值恢复。']},
 'run-server':{analogy:'F12 的 Network 面板像给请求拍 X 光。网页表面只显示一张卡，里面可以逐项看请求去哪儿、服务回什么状态、正文是什么。',flow:'编译当前快照 → 启动并等待服务 → 发两次请求 → 对照 Network 或网页报告中的状态和正文。',experiment:['本地运行时请求一个拼错的路径，随后访问正确路径。','有 404 表示服务回了话；连接被拒绝说明地址没有可用服务。恢复路径后对照。']},
 trace:{analogy:'日志像给快递贴扫描记录。启动日志只出现一次，处理器里的日志每个请求都会出现，能从路径一路找到选中的分支。',flow:'记下请求路径 → 在进入分支后打印状态 → 查看两个请求的日志 → 回到对应分支确认赋值。',experiment:['暂时把处理器内的 println 移到 main，发两次请求。','只看到一条启动时的日志。移回处理器，再核对两条请求各自的路径与状态。']},
 'fix-response':{analogy:'正式检查像按验收清单收货。包装上的 200、数据里的标题和真假开关，都是独立检查项。',flow:'先检查 1 号任务 → 再检查未知编号 → 对照 Content-Type、字段类型和状态 → 一次修一处并重跑。',experiment:['临时把完成状态写成字符串，运行检查。','从失败项找到期望类型与实际值，再恢复布尔值确认检查重新通过。']},
 transfer:{analogy:'笔记接口像在原店面里开一个新窗口。两个窗口可用同一套回执写法，但各管自己的单子。',flow:'保留 tasks 路径 → 增加 notes 路径 → 写独立字段和 404 → 同时核对两类请求。',experiment:['临时把笔记里的 archived 写成 completed，然后运行。','报告会指出笔记缺少约定字段。改回 archived，再确认原任务接口仍能回答。']},
 'boot-start':{analogy:'pom.xml 像开店所需的设备清单，Application 像开店按钮，Controller 是挂在店里的窗口。Spring 启动后要先找得到窗口，才会有人接单。',flow:'Maven 准备依赖 → main 叫醒 Spring Boot → Spring 从根包寻找 Controller → 由 GetMapping 匹配路径，必要时自动转换 JSON。',experiment:['本地把 Controller 的 package 暂时移到 Application 根包之外，访问 /api/health。','服务器能启动但返回 404。恢复包名后，看见 200 和 status。']},
 'boot-http':{analogy:'GET 像看菜单，POST 像递交点单。编号写在路径上，筛选写在问号后，完整订单放在正文；点单不能靠一次看菜单来代替。',flow:'路由识别方法与路径 → 读取路径编号、查询条件或 JSON 请求体 → 验证输入 → 返回 201 或 400。',experiment:['给 POST 正文的 completed 加双引号，和正常布尔值各发一次。','坏输入应返回 400，合法输入应返回 201。对照失败提示后恢复布尔值。']},
 'boot-layers':{analogy:'Controller 是餐厅前台，负责接单和回话；Service 是后厨，负责规则；Repository 是仓库，只负责取数据。换仓库时前台照常接单。',flow:'请求进入 Controller → Service 决定取什么 → Repository 找数据 → 数据回 Service → Controller 返回。构造器提前接好调用关系。',experiment:['只改 Repository 的标题，重新请求 /api/layers。','如果网页标题跟着变，说明三个类确实接通了；最后恢复正式检查要求的标题。']},
 'boot-jdbc':{analogy:'数据库像有编号的资料柜。SQL 是找资料的固定表格，? 是留给编号或标题的空格。把写着单引号的名字塞进空格时，它仍然是一条数据。',flow:'Service 请求数据 → JdbcTemplate 绑定参数并运行 SQL → RowMapper 把资料装成 Task → Controller 返回结果；写入后用新编号读回。',experiment:["在本地练习库新增标题 O'Reilly，使用返回的编号查一次。再查一个确实不存在的编号。",'单引号应原样读回，未知编号应返回 404。若两次都报连接错误，先查本地数据库端口和配置。']},
};

type TaskStepGuidance = {analogy:string;experiment:[change:string,observation:string];pitfalls:[Pitfall,Pitfall]};
export const taskStepGuidance:Record<string,TaskStepGuidance> = {
 "a-read/lesson-1": {
  analogy:"像开店前按一下门铃。先确认门铃会响，再搬货进店；健康接口只负责确认 Java 能接到请求。",
  experiment:["在本地练习工程把路径临时改成 /api/health-try，重启后仍请求 /api/health。","旧地址应返回 404，说明服务能接请求但路由对不上。恢复原路径并重启，核对 200。"],
  pitfalls:[["启动日志说端口被占用","另一个应用还监听这个端口。","停止自己上一次启动的进程，或改本地端口并同步修改请求地址。"],["应用启动了，健康路径却返回 404","控制器没有被扫描到，或者 URL 拼错。","把 HealthController 放在启动类同包或子包，核对 @GetMapping 的路径。"]],
 },
 "a-read/lesson-2": {
  analogy:"到资料室拿整份登记册。没有登记记录时给你一本空册，网页也需要一个可以正常遍历的空数组。",
  experiment:["用本地独立的空练习库，临时在列表为空时返回 null，再发送 GET /api/tasks。","正文可能为空，网页无法把它当成数组。恢复直接返回查询得到的列表，核对 200 和 []。"],
  pitfalls:[["查询报 tasks 不存在","本地连到了别的库，或还没执行本地建表。","先核对 JDBC 地址，再在练习库执行 SHOW TABLES；网页判题会自己准备表。"],["completed 返回 0 或 1","直接返回了 JDBC 列值，没转成布尔字段。","在 RowMapper 里用 getBoolean，实体用 boolean。"]],
 },
 "a-read/lesson-3": {
  analogy:"整本登记册可以是空的，找具体的第 7 张卡片却只能拿到这一张，或听到一句「没找到」。",
  experiment:["在本地对未知编号暂时返回 200 和空对象，比较它和正常单条请求的状态。","两次状态都成了 200，网页分不出该提示找不到还是渲染详情。恢复 404 分支和 message。"],
  pitfalls:[["查任何编号都得到同一条","SQL 把编号写死，或没有绑定路径参数。","检查 @PathVariable 的 id 最终是否传到 WHERE id = ?。"],["找不到时返回 500","把空查询结果当成一定存在。","先判断空结果，再返回 404 和非空 message。"]],
 },
 "a-create/lesson-1": {
  analogy:"柜台收到一张填好的表，先看标题和勾选框有没有填对，再盖章交给仓库。",
  experiment:["发送两次本地 POST，第二次只把 false 换成带引号的 \"false\"。","第二次应得 400，读回列表确认未多一条。若两次都成功，修正输入类型识别后重试。"],
  pitfalls:[["POST 返回 415","请求没有声明 JSON。","把 Content-Type 设置为 application/json 后再发。"],["服务把 \"false\" 当成布尔值","反序列化自动做了类型转换。","在输入边界检查实际类型，例如接收 Object 再判断 Boolean。"]],
 },
 "a-create/lesson-2": {
  analogy:"寄件柜台收下包裹后打印唯一取件码。要把柜台实际打印的号码交回来，不能在纸上随手写一个。",
  experiment:["本地临时去掉 RETURN_GENERATED_KEYS，用一条标记为测试的任务试一次。","插入可能已成功，但 Java 取不到编号或报错。恢复生成键设置后用列表核对，清理本次测试行再重试。"],
  pitfalls:[["数据库里有行，响应却没有编号","预编译语句未要求返回生成键，或 update 没传 keyHolder。","检查 PreparedStatement 标记和 jdbc.update 的第二参数。"],["带单引号的标题插不进去","把用户输入拼进了 SQL。","用两个 ?，按 title、completed 的顺序绑定。"]],
 },
 "a-create/lesson-3": {
  analogy:"开一张新的收据，当场给你编号。关门再开门后，拿着这张收据还能找到原物品。",
  experiment:["在本地暂时用 ok(...) 替换 201 响应构造，创建一条测试任务，观察状态再按返回编号读取。","这条可能仍然存好了，但创建动作变成了 200。恢复 201，避免重发同一条导致重复，然后重启并按编号读取。"],
  pitfalls:[["返回 201，但按新编号查不到","响应使用了写死的 id，或 GET 使用了另一个库。","先比对 RETURN_GENERATED_KEYS 得到的编号，再核对读写的数据源。"],["应用一重启，测试任务就没了","本地换了库，或启动脚本清理了测试表。","重启前后核对 JDBC 地址和库名，检查初始化脚本是否重建或清空表。"]],
 },
 "a-update-delete/lesson-1": {
  analogy:"凭编号改一张登记卡。卡片上的描述和勾选状态可以改，卡片自己的编号始终用来定位。",
  experiment:["只改动一条自己创建的本地练习任务，把 updated.completed 临时绑定为旧状态再 PUT。","标题变了，状态没变。恢复绑定新状态，重发后 GET 同一编号核对两个字段。"],
  pitfalls:[["请求返回 405","路由只有 GET 或请求工具仍用 POST。","检查 HTTP 方法和 @PutMapping 上的路径。"],["标题改好了，勾选不跟着变","SQL 漏更新 completed，或参数顺序不对。","按 SET title、completed、WHERE id 的顺序对照绑定参数。"]],
 },
 "a-update-delete/lesson-2": {
  analogy:"凭编号从抽屉里取走一张卡，处理成功给个点头就够了，其他抽屉原样保留。",
  experiment:["在本地把成功响应临时改成 200，删除自己创建的一条试验记录。","同样删掉了数据，但状态不符合约定。恢复 204，用另一条临时记录核对空正文与旁边一行仍在。"],
  pitfalls:[["删成功，网页却报 JSON 解析错误","网页尝试把 204 空正文解析成对象。","在请求函数先识别 204，再处理有正文的状态。"],["报告怀疑删错记录","WHERE 的编号没有使用路径参数。","只在个人隔离库准备两条测试行，核对 SQL 的 WHERE id = ? 与绑定值。"]],
 },
 "a-update-delete/lesson-3": {
  analogy:"查、改、删都要取到同一张卡。柜台可以用同一句话说明卡片为什么找不到。",
  experiment:["先记下本地某条测试任务的编号。删除后临时让零行分支也返回 204，再删一次。","第二次被误报成成功。恢复零行的 404 分支，并对同一编号试 GET、PUT 和 DELETE。"],
  pitfalls:[["未知编号更新仍返回 200","只执行了 UPDATE，忽略 JDBC 回传的影响行数。","检查零行分支，通过现有找不到任务逻辑返回 404。"],["404 正文变成框架默认错误页","抛出的未找到异常没有映射成约定的 JSON。","复用本关统一分支，核对 application/json 和 message。"]],
 },
 "a-validation/lesson-1": {
  analogy:"入库前有一道检验口。空白标签、太长的名字和填错类型的勾选项要先退回。",
  experiment:["在独立本地测试库临时拿掉首尾清理，提交只有空格的标题。","只用 isEmpty 时空格可能漏过；如果产生了测试行，按测试编号清理。恢复清理和长度校验后再发。"],
  pitfalls:[["101 个字符最后报 500","先写库，依靠列长度报错。","在 Service 里先限制有效标题在 1 至 100 字符，再调用仓储。"],["缺少 completed 仍通过","使用 primitive boolean 丢掉了字段是否存在的信息。","保留输入缺失与 false 的区别，校验输入确实是 Boolean。"]],
 },
 "a-validation/lesson-2": {
  analogy:"多个柜台各自发现问题，统一交给服务台用相同格式写退回单，前台看到就知道怎么读。",
  experiment:["在本地暂时只保留字段校验的处理，发送一个少右花括号的 POST。","仍可能返回 400，但正文格式漂移。恢复不可读 JSON 的处理，核对两个失败请求都带 message。"],
  pitfalls:[["Advice 完全没生效","类不在 Spring Boot 扫描的包下，或漏加注解。","把 ApiErrors 放到启动类同包或子包，检查 @RestControllerAdvice。"],["未知编号也变成 400","用过宽的异常处理吞了原来的 404。","对明确的输入异常写处理方法，并单独处理找不到任务。"]],
 },
 "a-validation/lesson-3": {
  analogy:"店员收到一张退回单，会把「请补标题」念给顾客听。只念编号 400，顾客还不知道该改哪格。",
  experiment:["联调时暂时把网页失败提示固定为「请求失败」，再提交空标题或用请求工具发送非法数据。","服务器已经给出可读 message，固定提示却没用到。恢复按 message 显示，提交合法标题后清掉旧提示。"],
  pitfalls:[["网页提示 undefined","页面读取 error 字段，但服务返回的是 message。","在 Network 的 Response 核对实际字段，在请求函数读取 message。"],["页面把失败当成功","fetch 收到 400 时仍会兑现 Promise。","在解析后用 response.ok 选择失败路径，合法请求再清空提示。"]],
 },
 "a-pagination/lesson-1": {
  analogy:"从混排卡片中挑出未完成的，再把它们按编号排好。下一次来取，你拿到的先后顺序仍然有依据。",
  experiment:["在本地只读查询里把 ORDER BY id ASC 临时反过来，用同样的筛选条件请求。","结果中的编号顺序颠倒。改回升序，多请求几次核对，再继续加分页。"],
  pitfalls:[["completed=false 却混进完成项","筛选条件没有进入 SQL，或把它和缺省当成同一种输入。","区分 null 与 false，存在时追加 WHERE completed = ?。"],["翻页时前后有重复条目","列表未明确指定唯一排序键。","把 ORDER BY id 放在 LIMIT 前，固定排序后再取当前页。"]],
 },
 "a-pagination/lesson-2": {
  analogy:"货架上先数完所有贴绿标的书，再拿当前这两本。总数不能用手里这两本代替。",
  experiment:["本地暂时让 total 取 items.size()，筛出 3 条并分别看 size=2 的前两页。","total 变成 2 与 1。恢复同条件 COUNT(*)，两页的 total 都应是 3。"],
  pitfalls:[["列表已筛选，总量还是全表","COUNT 列表用的不是同一组 WHERE 条件。","共享筛选条件和参数，排序、LIMIT 和 OFFSET 只留在取页查询。"],["打开第一页却少了最前面两条","把第一页面的 page 当成 1。","约定 page=0 起算，size=2 时第一批 offset=0，下一批 offset=2。"]],
 },
 "a-pagination/lesson-3": {
  analogy:"售票口可以告诉你已经没有第 99 页，但页码得先像个页码，「坏掉」或负一页应该在柜台就被退回。",
  experiment:["在本地临时放开 size=0，比较它与合法但超出总量的一页。","两个请求可能都像空列表，但前者违反参数约定。恢复 1 到 50 范围，分别核对 400 和 200。"],
  pitfalls:[["page=bad 变成 500 或 HTML","类型转换异常未进入统一输入错误处理。","先让框架解析参数，给参数类型转换失败返回 400 JSON。"],["合法大页码算出了负偏移","page * size 以 int 相乘后溢出。","乘法前把 page 转成 long，边界校验通过后再计算。"]],
 },
 "a-transfer/lesson-1": {
  analogy:"同一个图书室新添书签抽屉。抽屉结构相似，任务卡和书签仍要各进自己的抽屉。",
  experiment:["在本地仅把书签读取 SQL 的表名改回 tasks，执行只读查询。","可能报找不到 saved 列。恢复 FROM bookmarks，核对任务和书签各自的状态列。"],
  pitfalls:[["书签返回 completed 字段","直接复用了 Task 的实体或行映射。","使用单独 Bookmark 对象和 saved 布尔属性。"],["本地第一次查询找不到 bookmarks","平台会建练习表，但本地库不会自动补表。","把书签建表语句加入自己的脚本，在确认过的本地练习库执行。"]],
 },
 "a-transfer/lesson-2": {
  analogy:"把登记任务的流程用到登记书签。收件步骤相似，柜台号码、状态名称和存档位置都得换成书签自己的。",
  experiment:["在本地把书签的列表入口临时改成 /api/bookmarks-try，只发 GET 比较新旧路径。","前端约定的 /api/bookmarks 变为 404，但任务列表仍能读。恢复正确路径，分别再测两个列表。"],
  pitfalls:[["书签可新增，筛选却不生效","复制时查询参数或 WHERE 仍使用 completed。","把书签筛选统一为 saved，核对 COUNT 和数据页都用 saved。"],["修改书签后任务标题也变了","书签仓储还引用任务表。","逐条检查书签 SELECT/INSERT/UPDATE/DELETE 的目标表，用两个资源同号的数据核对。"]],
 },
 "a-transfer/lesson-3": {
  analogy:"交付前留两张检查单和一份开店说明。下次改代码时，可以立刻发现本来拦住的空白标题又溜进来了。",
  experiment:["在本地临时放开空白标题，然后只运行 TaskServiceTest。","拒绝空白的断言应失败。恢复代码再跑 mvn test，确认通过后再提交网页检查。"],
  pitfalls:[["本地运行成功，判题却找不到测试契约","TaskService、嵌套 Input 或 title 方法的签名与契约不同。","按本关约定核对 public、参数类型和方法名，保留 TaskServiceTest。"],["别人拿到源码仍无法启动","RUN.md 只写了完成说明。","补环境、建表与配置方法、启动和测试命令、请求如何进到 SQL。"]],
 },
};
