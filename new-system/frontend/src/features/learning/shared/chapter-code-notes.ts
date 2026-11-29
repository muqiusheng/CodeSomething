type LineNote = [code:string, explanation:string];
type CodeNotes = {file:string; shell:LineNote[]; core:LineNote[]};
export const chapterCodeNotes:Record<string,CodeNotes>={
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
