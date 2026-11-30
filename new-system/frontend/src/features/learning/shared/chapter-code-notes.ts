type LineNote = [code:string, explanation:string];
type CodeNotes = {file:string; shell:LineNote[]; core:LineNote[]; ref?:string};
export const chapterCodeNotes:Record<string,CodeNotes>={
 "db-connect": {
  file:"01-db-connect.sql",
  core:[["SELECT 1 AS connected","让 MySQL 回一个常量 1，并把列名叫 connected，先证明 SQL 跑得起来。"],["DATABASE() AS current_database","问当前连接正在使用哪个数据库。括号里不用填库名。"]],
  shell:[[",","同一条 SELECT 的两个输出列用逗号分开。"],[";","标记脚本中的一条语句到此结束。"]],
  ref:"SELECT 1 AS connected, DATABASE() AS current_database;",
 },
 "db-model": {
  file:"02-db-model.sql",
  core:[["id INT PRIMARY KEY","编号存整数，主键拒绝相同编号。"],["title VARCHAR(100) NOT NULL","最多 100 个字符，列不能是 NULL。空字符串需要应用另行校验。"],["completed BOOLEAN NOT NULL DEFAULT 0","状态必须有值，插入时省略这一列就填 0。"]],
  shell:[["CREATE TABLE tasks ( … );","括号里是列定义，列与列之间用逗号分隔。"]],
  ref:"CREATE TABLE example (id INT PRIMARY KEY);",
 },
 "sql-read": {
  file:"03-sql-read.sql",
  core:[["SELECT id, title","只在结果中放编号和标题。"],["WHERE completed = 0","每行问一次「完成状态是 0 吗」，满足才留下。"],["ORDER BY id ASC","让编号从小到大。"]],
  shell:[["FROM tasks","沿用上一章的表名；写在 SELECT 和 WHERE 之间。"]],
  ref:"SELECT id, title FROM tasks WHERE completed = 0 ORDER BY id ASC;",
 },
 "sql-write": {
  file:"04-sql-write.sql",
  core:[["INSERT INTO tasks (id, title, completed) VALUES (9, '整理笔记', 0);","按列的顺序给 9 号任务填入三个值。"],["UPDATE tasks SET completed = 1 WHERE id = 1;","SET 说明改什么，WHERE 找到要改的 1 号。"],["DELETE FROM tasks WHERE id = 2;","删除 2 号整条记录。"]],
  shell:[["SELECT id, title, completed FROM tasks ORDER BY id;","沿用读表查询查看最终状态，不把这条查询当作写入操作。"]],
  ref:"SELECT id FROM tasks WHERE id = 1;\nUPDATE tasks SET completed = 1 WHERE id = 1;",
 },
 "sql-page": {
  file:"05-sql-page.sql",
  core:[["ORDER BY completed ASC, id ASC","先按完成状态分组，同组再按唯一编号从小到大。"],["LIMIT 2 OFFSET 2","跳过排好的两行，最多取两行。"]],
  shell:[["SELECT id, title, completed FROM tasks","使用上一章的任务表和三列，排序之前先写清读取对象。"]],
  ref:"SELECT id, title, completed FROM tasks\nORDER BY completed ASC, id ASC\nLIMIT 2 OFFSET 2;",
 },
 "sql-transfer": {
  file:"06-sql-transfer.sql",
  core:[["saved BOOLEAN NOT NULL DEFAULT 0","为书签定义「是否保存」，默认还没保存。"],["UPDATE bookmarks SET saved = 1 WHERE id = 1;","只把 1 号书签标成已保存。"],["DELETE FROM bookmarks WHERE id = 2;","按编号删除 2 号书签。"],["SELECT id, title FROM bookmarks WHERE saved = 0 ORDER BY id;","最后只读仍未保存的书签，按编号排序。"]],
  shell:[["CREATE TABLE bookmarks ( … );","沿用任务表的列定义写法，表名换成 bookmarks。"],["INSERT INTO bookmarks (id, title, saved) VALUES …;","沿用任务表的写入顺序，先准备三条可核对的数据。"]],
  ref:"SELECT id, title FROM bookmarks WHERE saved = 0 ORDER BY id;",
 },
 'workspace-console':{
  file:'TaskServer.java · main 方法',
  shell:[
   ['public class TaskServer {','public 类的名字要和文件名一致。这个练习的文件名是 TaskServer.java，所以先保留 TaskServer。'],
   ['public static void main(String[] args) {','运行器从这里开始。static 让 Java 能直接调用入口，args 暂时用不到，先保留原样。'],
  ],
  core:[
   ['System.out.println("写你自己的第一句话");','System.out 是程序的控制台输出，println 会写出括号里的文字并换行。今天把引号里的句子换成你自己的。'],
   ['}','打印语句放在 main 的结束括号之前。执行到这个括号，程序就结束。'],
  ],
 },
 workspace:{
  file:'TaskServer.java',
  shell:[
   ['public static void main(String[] args)', 'Java 运行这个类时先找 main。把本节的语句写在它的大括号里。下一小节仍用这个入口。'],
   ['var server = HttpServer.create(new InetSocketAddress(8080), 0);','第 2 节才加这一行。8080 是服务的门牌号，浏览器访问时要用同一端口。InetSocketAddress 把监听地址和端口交给服务器，0 让系统选用默认的等待队列长度。'],
   ['server.start();','create 先创建服务器，createContext 先登记路径，start 最后开始接请求。第 1 节先让程序打印后退出。'],
   ['try (var out = request.getResponseBody()) {','out 是发给浏览器的输出流。try 括号里打开的流会在这段代码执行完后自动关闭，浏览器就知道这次正文写完了。'],
  ],
  core:[
   ['server.createContext("/api/tasks/1", request -> {','第 2 节把这个网址交给大括号里的代码。Lambda 可以读成「收到一次请求，就用交给我的 request 执行这一段」。main 负责登记，处理器随每次请求运行。'],
   ['byte[] bytes = body.getBytes(StandardCharsets.UTF_8);','把你写的 body 文字按 UTF-8 编成字节，发送长度用 bytes.length。中文的字符数和字节数可能不同。让响应头也声明 UTF-8，浏览器就能按同一种编码读回文字。'],
   ['return yourMessage;','在你实现的 taskMessage 里决定回给浏览器哪句话。修改文字后点「运行并检查」，就能用结果区确认这次响应。'],
  ],
 },
 request:{
  file:'TaskServer.java · 请求处理器',
  shell:[['server.createContext("/api/tasks/", request -> {','登记任务路径的公共前缀，处理器每收到一次请求都会重新运行。']],
  core:[
   ['String path = request.getRequestURI().getPath();','取出地址的路径部分，例如 /api/tasks/2。主机、端口和问号后面的查询参数都在别处。'],
   ['if (path.equals("/api/tasks/1")) {','用 equals 比较字符串内容。命中就沿用已经写好的任务正文。'],
   ['} else {','其他编号给自己的 body 赋找不到的说明。两个分支最后走同一个发送流程。'],
  ],
 },
 response:{
  file:'TaskServer.java · 设置状态并发送',
  shell:[['byte[] bytes = body.getBytes(StandardCharsets.UTF_8);','沿用前面编码的方式，bytes 已经装好本次要发给浏览器的完整正文。']],
  core:[
   ['int status;','分支前声明状态码。在任务存在的分支赋 200，其他分支赋 404。否则发送时可能还没有一个确定的值。'],
   ['request.getResponseHeaders().set("Content-Type", contentType);','先给正文贴上类型标签。发送响应头之后浏览器就按已经收到的标签处理。'],
   ['request.sendResponseHeaders(status, bytes.length);','发送分支选中的状态和实际字节数。固定写 200 会让浏览器把找不到也当作成功。'],
  ],
 },
 json:{
  file:'TaskServer.java · 成功分支的 body',
  shell:[['String body;','Java 变量用 String 装下整份 JSON。JSON 里的数字和布尔值仍各有自己的类型。']],
  core:[
   ['"id": 1','数字没有双引号，网页可以直接按编号显示或比较。'],
   ['"title": "你的任务标题"','文字需要双引号。字段之间用逗号，最后一项后面直接合上大括号。'],
   ['"completed": false','布尔值 false 表示待完成。网页如果用真假判断，非空的字符串 "false" 会被当成真。'],
  ],
 },
 'run-server':{
  file:'TaskServer.java · 编译并观察实际请求',
  shell:[['public static void main(String[] args) throws Exception','运行器先找这一个入口，再启动你的程序并发出测试请求。']],
  core:[
   ['server.createContext("/api/tasks/", request -> {','如果现在只有打印语句，先在 main 里创建 HttpServer，用 createContext 注册路径，再启动服务。'],
   ['out.write(bytes);','这一行真正把本次正文送出去。改正文再运行，比较预览是否跟着变化。'],
   ['server.start();','检查这行在注册路径之后。编译成功只说明 Java 能读懂程序，要收到响应还得把服务启动起来。'],
  ],
 },
 trace:{
  file:'TaskServer.java · 请求处理器中的观察点',
  shell:[['server.start();','这一行每次启动只执行一次，适合放启动提示。']],
  core:[
   ['String path = request.getRequestURI().getPath();','每次请求的路径都可能不同，把它留作日志里的第一段。'],
   ['System.out.println(path + " -> " + status);','把日志放在分支赋值之后、发送之前。如果两条记录不同，就能沿对应路径找到哪一段做了决定。'],
  ],
 },
 'fix-response':{
  file:'TaskServer.java · 对照成功与未找到分支',
  shell:[['try (var out = request.getResponseBody()) {','编码和输出流程继续共用，先定位失败报告里指出的分支和字段。']],
  core:[
   ['status = 200;','成功分支检查编号、标题、完成状态是否符合约定。'],
   ['status = 404;','其他编号分支给出未找到状态和可读的 message。'],
   ['request.sendResponseHeaders(status, bytes.length);','确认发送的是刚刚选出的 status。修完再运行，用最新的报告验证。'],
  ],
 },
 transfer:{
  file:'TaskServer.java · 新增笔记处理器',
  shell:[['server.createContext("/api/tasks/", taskHandler);','保留已有任务路径及处理逻辑。taskHandler 代表你已经写好的处理器。']],
  core:[
   ['server.createContext("/api/notes/", noteHandler);','为笔记登记另一个路径。noteHandler 是你要新增的处理器，可以沿用此前分支和发送的思路。'],
   ['"archived": false','笔记字段表达归档状态。同样使用布尔值，字段名用笔记约定的 archived。'],
   ['status = 404;','找不到笔记时返回说明，最后两条路径都跑一遍，确保原任务仍能访问。'],
  ],
 },
 'boot-start':{
  file:'Application.java 与 HealthController.java',
  shell:[
   ['@SpringBootApplication','启动类上的总开关之一。Spring 从它所在的包往下找组件，控制器放在同包或子包时会被扫描到。'],
   ['SpringApplication.run(Application.class, args);','main 把启动类和参数交给 Spring。工程有 Web 依赖时，Spring 会准备内嵌服务器和请求分发。'],
  ],
  core:[
   ['@RestController','给类贴上「接网页请求」的标签，并让方法的返回值成为响应正文。Web 项目中的 JSON 转换器会把返回的 Map 转成 JSON。'],
   ['@GetMapping("/api/health")','给下面的方法登记 GET 地址。路径一字不同时会找不到对应方法。'],
   ['return Map.of("status", yourStatus);','Map 的键成为 JSON 字段名，值由你决定。改值后再运行，查看健康卡片和实际正文。'],
  ],
 },
 'boot-http':{
  file:'EchoController.java · GET 和 POST 方法参数',
  shell:[['@RestController','沿用健康接口的组件标记。把新方法放在扫描得到的控制器中。']],
  core:[
   ['@PathVariable("id") int id','匹配 /api/echo/{id} 的路径格子。访问 /api/echo/7 时，Spring 把文字 7 转成 int，转不了通常会收到 400。'],
   ['@RequestParam("name") String name','取问号后 name=Java 的值。默认必填，地址没带 name 时通常在进入方法前就返回 400。'],
   ['@RequestBody Map<String, Object> input','POST 把 JSON 放在请求正文。Spring 看请求的 Content-Type 选择读法，纯文本去读 JSON 可能得到 415。进入方法后你再查字段是否存在、类型是否正确。'],
  ],
 },
 'boot-layers':{
  file:'TaskController.java、TaskService.java、TaskRepository.java',
  shell:[['@Service / @Repository','把业务类和数据类标成 Spring 能扫描的组件。下面的构造器才有可交付的对象。']],
  core:[
   ['TaskService(TaskRepository repository)','像普通 Java 构造器一样接收参数。Spring 在创建 Service 时找到 Repository，并把它传进来，随后由你存入字段。'],
   ['return repository.title();','Service 决定从哪里取标题。将来可替换 Repository 的实现，而 Controller 不用知道数据怎么取得。'],
   ['return Map.of("title", service.title());','Controller 接到 GET 后调用 Service。改仓库中的返回值，顺着这三层看它怎么来到网页上。'],
  ],
 },
 'boot-jdbc':{
  file:'TaskRepository.java · 查询方法与行映射',
  shell:[['TaskRepository(JdbcTemplate jdbc)','构造器接收 Spring 准备的数据库工具。连接设置和 SQL 执行资源由框架负责，查询要什么仍由你决定。']],
  core:[
   ['String sql = "SELECT id,title,completed FROM tasks WHERE id = ?";','问号给一个值预留位置。SQL 结构写在固定字符串内，输入作为参数交给数据库驱动。'],
   ['jdbc.query(sql, (rs, rowNum) -> { /* 读这一行 */ }, id);','最后的 id 绑定到问号。每次读到一行，Lambda 就收到这行的 rs 和行号。空结果由业务层判断，连接失败查看运行日志。'],
   ['rs.getLong("id"); rs.getString("title"); rs.getBoolean("completed");','三个列分别读成编号、文字和布尔值，传给你写的 Task 构造器。列名必须和 SELECT 对得上。'],
  ],
 },
 'a-read':{
  file:'TaskController.java、TaskService.java、TaskRepository.java',
  shell:[['@RestController / @Service / @Repository','让 Spring 找到这三类对象，用构造器把它们接起来。']],
  core:[
   ['@GetMapping / @GetMapping("/{id}")','带编号的地址查一条，不带编号的地址查列表；两个方法共用任务路径。'],
   ['@PathVariable long id','把地址最后一段交给 Java 的 id 参数，这个值一路传到仓储。'],
   ['SELECT id, title, completed FROM tasks WHERE id = ?','只查询目标行，单独绑定 id。列表去掉 WHERE，再加 ORDER BY id。'],
   ['new Task(rs.getLong("id"), rs.getString("title"), rs.getBoolean("completed"))','把当前 SQL 行变成 Java 对象，三个字段分别是编号、标题和布尔值。'],
   ['throw new ResponseStatusException(HttpStatus.NOT_FOUND, "任务不存在");','Service 只在确实找不到时给网页 404，空列表仍然是正常的 200。'],
  ],
 },
 'a-create':{
  file:'TaskController.java、TaskService.java、TaskRepository.java',
  shell:[['@PostMapping / @RequestBody','把 POST 送到新增方法，再从正文里读取 JSON。']],
  core:[
   ['INSERT INTO tasks (title, completed) VALUES (?, ?)','只填入标题和状态。数据库负责生成 id。问号接收参数，标题里的引号仍是普通文字。'],
   ['connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)','建写入语句时请 JDBC 一并取回 MySQL 生成的主键。'],
   ['jdbc.update(statementCreator, keyHolder);','这次写入用独立的 keyHolder 接住生成键。先确认写入和取键成功，再返回结果。'],
   ['keyHolder.getKey().longValue()','把本次生成的编号放到返回的任务里，网页可以立刻按新编号查回。'],
   ['return ResponseEntity.status(HttpStatus.CREATED).body(created);','201 表示新建成功，正文是刚写入的任务。'],
  ],
 },
 'a-update-delete':{
  file:'TaskController.java、TaskService.java、TaskRepository.java',
  shell:[['@PutMapping("/{id}") / @DeleteMapping("/{id}")','Spring 按方法和路径分发。两个动作都通过路径拿编号。']],
  core:[
   ['UPDATE tasks SET title = ?, completed = ? WHERE id = ?','前两个参数是新值，最后一个参数限定目标。只勾选时也发送原标题。'],
   ['DELETE FROM tasks WHERE id = ?','只删指定行。对照现有数据确认目标，避免误碰其他记录。'],
   ['throw new ResponseStatusException(HttpStatus.NOT_FOUND, "任务不存在");','目标不存在就返回 404，包括成功删除后再删同一编号。'],
   ['return ResponseEntity.noContent().build();','删除成功以 204 结束。没有正文，网页可以直接重新读列表。'],
  ],
 },
 'a-validation':{
  file:'TaskService.java、ApiErrors.java',
  shell:[['@RestControllerAdvice / @ExceptionHandler','让解析错误和业务错误走同一个响应出口，表单就能用同一套代码显示原因。']],
  core:[
   ['String title = input.title().strip();','确认标题存在后去掉首尾空白，再检查空字符串和 100 字符上限。'],
   ['input.completed() instanceof Boolean','确认收到的是 JSON 的 true 或 false；缺字段和字符串 "false" 都要拒绝。'],
   ['throw new ResponseStatusException(HttpStatus.BAD_REQUEST, message);','在新增和修改动 SQL 之前报错，避免非法数据进入表。'],
   ['ResponseEntity.badRequest().body(Map.of("message", message))','状态告诉浏览器请求有问题，message 给出排查线索。正文解析失败时也使用这个形状。'],
  ],
 },
 'a-pagination':{
  file:'TaskController.java、TaskService.java、TaskRepository.java',
  shell:[['@RequestParam(defaultValue = "0") int page','URL 没传 page 就用 0。size 默认 10，completed 可省略。']],
  core:[
   ['if (page < 0 || size < 1 || size > 50) { /* 返回 400 */ }','先验证页号和页大小，再去查询，避免发送超范围的请求。'],
   ['long offset = (long) page * size;','第 0 页不跳过任何记录。第 1 页跳过一页，先转 long 可避免 int 乘法溢出。'],
   ['ORDER BY id LIMIT ? OFFSET ?','先按唯一 id 固定顺序，再拿 size 条、跳过 offset 条。没有匹配数据的页返回空列表。'],
   ['SELECT COUNT(*) FROM tasks WHERE completed = ?','当请求带 completed 时，总数与列表使用同一个筛选；COUNT 本身不切页。'],
   ['new Page(items, page, size, total)','网页按 items 画本页，并用 total 与 size 判断还有没有下一页。'],
  ],
 },
 'a-transfer':{
  file:'书签 Controller 与 Repository、TitleTest.java、RUN.md',
  shell:[['@RequestMapping("/api/bookmarks")','给书签独立入口。在同一个工程里保留任务原有的 /api/tasks。']],
  core:[
   ['SELECT id, title, saved FROM bookmarks WHERE id = ?','查询书签表和 saved 列，避免动到任务表或返回 completed。'],
   ['@RequestParam(required = false) Boolean saved','把同一套筛选分页方式迁到书签，响应仍提供 items、page、size 和 total。'],
   ['TaskService.Input(String title, Object saved)','保留本关约定的公开校验测试入口。测试可调用 title(input) 来观察空标题与去空白。'],
   ['assertThrows(ResponseStatusException.class, () -> service.title(blankInput));','让测试亲自调用校验并检查失败，再用另一条断言核对合法标题去掉首尾空格。'],
   ['mvn test','把测试、启动和接口复现步骤写进 RUN.md，供下一位使用者照着运行同一工程。'],
  ],
 },
};


export const workshopLineNotes: Record<string,LineNote[]> = {
 text:[
  ['server.createContext("/api/tasks/", exchange -> { … })','先把路径交给服务登记。浏览器每发一次请求，花括号才执行一次。'],
  ['exchange.sendResponseHeaders(200, bytes.length)','状态 200 告诉浏览器请求成功，长度要按 UTF-8 编码后的字节数计算。'],
  ['try (var output = exchange.getResponseBody())','把字节写进输出流，退出代码块时关闭这次响应，浏览器便知道正文已经收完。'],
 ],
 'request-log':[['exchange.getRequestURI().getPath()','只取路径部分，GET 方法和问号后的查询条件各有自己的位置。'],['System.out.println(method + " " + path)','放在处理器里会为每次请求打印一条。放在 main 里只会在启动时打印一次。']],
 'content-type':[['Content-Type: application/json; charset=utf-8','告诉客户端正文是 JSON 并按 UTF-8 读；此行本身不会转换字符串。'],['text.getBytes(StandardCharsets.UTF_8)','这里才把 Java 文字转为 UTF-8 字节。中文常占多个字节，所以用 bytes.length。']],
 'boot-start':[['<artifactId>spring-boot-starter-web</artifactId>','把 Web 服务所需的依赖交给 Maven。启动位置仍是自己的 Application.main。'],['return Map.of("status", "ok")','Java 返回的是对象。Spring 按 Web 接口规则将它转换为 JSON。']],
 'boot-http':[['@PathVariable int id','从 /api/echo/7 的路径槽里取 7。'],['@RequestParam String name','从 ?name=Java 的查询条件里取 Java。'],['@RequestBody','读取 JSON 正文。保留原始字段类型才能分辨 true 和 "true"。']],
 'boot-layers':[['TaskService(TaskRepository repository)','构造器声明自己需要仓库。Spring 创建 Service 时交给它已准备好的 Repository。'],['return repository.title()','Service 指定要取什么；Controller 不需要知道数据存在哪里。']],
 'boot-jdbc':[['WHERE id = ?','SQL 结构固定。把编号交给 JdbcTemplate 绑定，数据不会被当成 SQL 语句。'],['rs.getBoolean("completed")','RowMapper 每次只处理当前一行，把数据库里的完成状态转换成 Java 布尔值。'],['keyHolder.getKey()','读取数据库为这条 INSERT 分配的编号。用这个编号 GET 验证刚写入的记录。']],
};

export const taskStepCodeNotes:Record<string,Pick<CodeNotes,"core"|"shell"|"ref">> = {
 "a-read/lesson-1": {
  core:[['@GetMapping("/api/health")','收到这个 GET 时运行健康检查方法。'],['return Map.of("status", "ok");','Spring 把 Map 写成 JSON，浏览器可以看到 status 字段。']],
  shell:[['@RestController','告诉 Spring 该类的方法可直接返回响应数据。'],['class HealthController { … }','与 Application 放在同一个根包，Spring 启动时会扫描它。']],
  ref:'curl.exe -i http://localhost:8080/api/health',
 },
 "a-read/lesson-2": {
  core:[['SELECT id, title, completed FROM tasks ORDER BY id','读取三列并固定列表顺序。'],['rs.getBoolean("completed")','把数据库状态准确映射成 JSON 布尔值。'],['return repository.findAll();','让空列表通过原有链路返回，Spring 会将它写成 []。']],
  shell:[['record Task(long id, String title, boolean completed) {}','用三种 Java 类型明确响应中三个字段的类型。'],['jdbc.query(sql, rowMapper)','JdbcTemplate 查每一行，交给同一个映射函数。']],
  ref:'SELECT id, title, completed FROM tasks ORDER BY id;',
 },
 "a-read/lesson-3": {
  core:[['@GetMapping("/{id}")','同一个资源下的编号路径与列表路径分开。'],['WHERE id = ?','由 JDBC 绑定 URL 提取的编号。'],['ResponseEntity.status(404).body(Map.of("message", "任务不存在"))','用状态说明未找到，用 message 说明原因。']],
  shell:[['@PathVariable("id") long id','把路径中的编号读进 Java 方法参数。'],['@RequestMapping("/api/tasks")','在类上统一资源路径，方法只写相对路径。']],
  ref:'curl.exe -i http://localhost:8080/api/tasks/99999',
 },
 "a-create/lesson-1": {
  core:[['@PostMapping','在已有 /api/tasks 资源下新增 POST 方法。'],['@RequestBody TaskInput input','让 Spring 读取请求体，而不是从 URL 中取标题。'],['input.completed() instanceof Boolean','先核对是否为 JSON 布尔值，非法输入不进仓储。']],
  shell:[['record TaskInput(String title, Object completed) {}','输入只接可提交字段，编号由数据库负责。']],
  ref:'{"title":"读 Java","completed":false}',
 },
 "a-create/lesson-2": {
  core:[['connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS)','让 JDBC 在插入后带回主键。'],['statement.setString(1, title);','第一个问号只接标题，单引号也作为普通字符。'],['statement.setBoolean(2, completed);','第二个问号接真实布尔状态。'],['Objects.requireNonNull(keyHolder.getKey()).longValue()','把 JDBC 返回的数字变成可查询的编号。']],
  shell:[['var keyHolder = new GeneratedKeyHolder();','为本次写入单独准备一个收集生成键的对象。'],['jdbc.update(connection -> { … }, keyHolder);','返回已经绑定参数的语句，JdbcTemplate 执行并填入生成键。']],
  ref:'INSERT INTO tasks (title, completed) VALUES (?, ?);',
 },
 "a-create/lesson-3": {
  core:[['Task created = service.create(input);','用数据库生成的编号和有效字段得到新任务。'],['return ResponseEntity.status(HttpStatus.CREATED).body(created);','标记 201 并返回实体，新编号随 JSON 交给浏览器。']],
  shell:[['GET /api/tasks/{id}','在重启之前记下编号，重启后继续用原有读取入口。']],
  ref:'curl.exe -i http://localhost:8080/api/tasks/7',
 },
 "a-update-delete/lesson-1": {
  core:[['@PutMapping("/{id}")','把修改请求和指定的任务编号绑定。'],['UPDATE tasks SET title = ?, completed = ? WHERE id = ?','前两个参数是新值，第三个参数限定目标行。'],['jdbc.update(sql, title, completed, id)','按问号从左到右传入值。']],
  shell:[['@PathVariable("id") long id, @RequestBody TaskInput input','URL 确定改谁，正文说明改成什么。']],
  ref:'UPDATE tasks SET title = ?, completed = ? WHERE id = ?;',
 },
 "a-update-delete/lesson-2": {
  core:[['DELETE FROM tasks WHERE id = ?','数据库只操作匹配编号的一行。'],['int affected = jdbc.update(sql, id);','保留行数，给未知编号分支使用。'],['return ResponseEntity.noContent().build();','成功响应 204，无需构造 JSON。']],
  shell:[['@DeleteMapping("/{id}")','沿用同一资源路径，根据 HTTP 方法进入删除。']],
  ref:'DELETE FROM tasks WHERE id = ?;',
 },
 "a-update-delete/lesson-3": {
  core:[['if (affected == 0) throw new TaskNotFound(id);','写操作影响零行时，转到统一的资源未找到分支。'],['result.orElseThrow(() -> new TaskNotFound(id))','查单条为空时，复用同一异常。'],['return ResponseEntity.status(404).body(Map.of("message", error.getMessage()));','三类请求用同样的状态和正文结构。']],
  shell:[['@ExceptionHandler(TaskNotFound.class)','把指定的未找到异常交给这段响应代码。']],
  ref:'curl.exe -i -X DELETE http://localhost:8080/api/tasks/99999',
 },
 "a-validation/lesson-1": {
  core:[['String title = input.title() == null ? "" : input.title().strip();','先处理缺失，再清掉首尾空白。'],['title.isBlank() || title.length() > 100','在写库之前拦住空白与超长。'],['input.completed() instanceof Boolean','同时拒绝字符串、其他类型与缺失值。']],
  shell:[['throw new IllegalArgumentException("标题需要 1 至 100 个字符");','失败原因交给错误响应层，让网页可以解释。']],
  ref:'{"title":"  ","completed":"false"}',
 },
 "a-validation/lesson-2": {
  core:[['@RestControllerAdvice','让一个类处理多个控制器的错误。'],['@ExceptionHandler(HttpMessageNotReadableException.class)','请求体语法损坏时，控制器方法还没运行，需要从这里转换。'],['return ResponseEntity.badRequest().body(Map.of("message", reason));','统一 400 和可读的 message。']],
  shell:[['@ExceptionHandler(IllegalArgumentException.class)','在另一个处理方法处理字段校验失败；404 走自己的方法。']],
  ref:'ResponseEntity.badRequest().body(Map.of("message", "请检查请求内容"))',
 },
 "a-validation/lesson-3": {
  core:[['const body = await response.json();','对有正文的 JSON 响应读取服务端字段。'],['if (!response.ok) showError(body.message);','失败时把服务端给的原因呈现在页面上。'],['errorNode.textContent = message;','按文字显示错误，状态区可以让读屏读到。']],
  shell:[['if (response.status === 204) return;','删除成功的空正文要先分流，再复用 JSON 处理。']],
  ref:'{"message":"标题需要 1 至 100 个字符"}',
 },
 "a-pagination/lesson-1": {
  core:[['WHERE completed = ?','只留下请求指定的状态，布尔值走参数绑定。'],['ORDER BY id ASC','让查询始终按唯一编号排序。'],['completed == null','缺省时使用不带筛选条件的查询。']],
  shell:[['@RequestParam(required = false) Boolean completed','包装类型允许区分缺省和 false。']],
  ref:'SELECT id, title, completed FROM tasks WHERE completed = ? ORDER BY id;',
 },
 "a-pagination/lesson-2": {
  core:[['long offset = (long) page * size;','页码从零起，先转更宽类型再乘。'],['SELECT COUNT(*) FROM tasks WHERE completed = ?','计数使用相同筛选，不带 LIMIT。'],['ORDER BY id LIMIT ? OFFSET ?','从排序后的匹配结果取当前页。'],['new TaskPage(items, total, page, size)','把当前数据、总量和分页输入一起交给网页。']],
  shell:[['record TaskPage(List<Task> items, long total, int page, int size) {}','固定分页 JSON 的四个字段。']],
  ref:'{"items":[],"total":3,"page":2,"size":2}',
 },
 "a-pagination/lesson-3": {
  core:[['page < 0 || size < 1 || size > 50','在计算偏移和访问数据库之前检查边界。'],['@ExceptionHandler(MethodArgumentTypeMismatchException.class)','把 page=bad 归入清晰的 400 输入提示。']],
  shell:[['@RequestParam(defaultValue = "0") int page','没有给页码便取第一页；非整数参数交给框架的转换错误。']],
  ref:'curl.exe -i "http://localhost:8080/api/tasks?page=0&size=51"',
 },
 "a-transfer/lesson-1": {
  core:[['id BIGINT PRIMARY KEY AUTO_INCREMENT','新表单独生成书签编号。'],['saved BOOLEAN NOT NULL DEFAULT 0','书签使用自己的状态列。'],['record Bookmark(long id, String title, boolean saved) {}','实体映射也用 saved，原任务实体保持 completed。']],
  shell:[['CREATE TABLE IF NOT EXISTS bookmarks ( … );','在自己的练习库创建独立表，平台判题会预建。']],
  ref:'SELECT id, title, saved FROM bookmarks ORDER BY id;',
 },
 "a-transfer/lesson-2": {
  core:[['@RequestMapping("/api/bookmarks")','给书签独立资源路径，保留原任务入口。'],['WHERE saved = ? ORDER BY id LIMIT ? OFFSET ?','沿用分页套路，更换状态条件。'],['UPDATE bookmarks SET title = ?, saved = ? WHERE id = ?','写入只影响自己的表和指定行。']],
  shell:[['@GetMapping("/{id}") / @PostMapping / @PutMapping("/{id}") / @DeleteMapping("/{id}")','沿用查单条和写操作的 HTTP 方法。']],
  ref:'curl.exe -i "http://localhost:8080/api/bookmarks?page=0&size=2&saved=false"',
 },
 "a-transfer/lesson-3": {
  core:[['@Test','把每种可验证的预期变成一个测试方法。'],['assertThrows(IllegalArgumentException.class, () -> service.title(new TaskService.Input("  ", false)));','校验全空白会被拦住，异常类型按你的校验实现选择。'],['assertEquals("Java", service.title(new TaskService.Input("  Java  ", false)));','合法输入的首尾空白会被清理。']],
  shell:[['public record Input(String title, Object saved) {}','保留 TaskService 中约定的公开输入形状，平台用它回归验证。']],
  ref:'mvn test -Dtest=TaskServiceTest',
 },
};
