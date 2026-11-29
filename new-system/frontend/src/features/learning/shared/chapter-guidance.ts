type Pitfall = [symptom:string,cause:string,fix:string];
type Guidance = {before:string;after:string;why:string;pitfalls:[Pitfall,Pitfall] | [Pitfall,Pitfall,Pitfall]};
export const chapterGuidance:Record<string,Guidance> = {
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
