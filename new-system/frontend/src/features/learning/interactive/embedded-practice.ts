import {lessons} from './catalog';
import type {Anatomy, Bug, Fill, Predict, Step} from './types';

function intro(id:string,title:string,prompt:string,explanation:string){
 return {id,title,prompt,tag:title,explanation,hints:[prompt,explanation,explanation] as [string,string,string]};
}
function hotspot(id:string, text:string, token:string, role:string, meaning:string, application:string){
 return {text,hotspot:{id,token,role,meaning,application}};
}

const bootStart:Anatomy={
 ...intro('embedded-boot-start','原生 HTTP 与 Boot，谁做了哪一步？','对照原生写法与 Boot 写法，点开三个注解。','启动应用、寻找控制器和匹配路径，是三个独立动作。Boot 配置 Web 环境，Spring MVC 找到处理方法并把返回对象交给 JSON 转换器。'),
 kind:'anatomy',
 fileLabel:'Boot 启动类与 HealthController.java',
 comparison:{label:'原生 HTTP · TaskServer.java',lines:[
  '// 导入 HttpServer 与 InetSocketAddress',
  '// 静态导入 StandardCharsets.UTF_8',
  '',
  'class TaskServer {',
  '  public static void main(String[] args)',
  '      throws Exception {',
  '    var address =',
  '        new InetSocketAddress(8080);',
  '    var server =',
  '        HttpServer.create(address, 0);',
  '    server.createContext("/api/health",',
  '        exchange -> {',
  '      String body = "{\"status\":\"ok\"}";',
  '      byte[] bytes = body.getBytes(UTF_8);',
  '      var headers = exchange.getResponseHeaders();',
  '      headers.set("Content-Type",',
  '          "application/json");',
  '      exchange.sendResponseHeaders(',
  '          200, bytes.length);',
  '      try (var out =',
  '          exchange.getResponseBody()) {',
  '        out.write(bytes);',
  '      }',
  '    });',
  '    server.start();',
  '  }',
  '}',
 ]},
 lines:[
  {text:'// Application.java'},
  hotspot('boot','@SpringBootApplication','@SpringBootApplication','应用入口','启用配置和组件扫描。Spring Web 与 SpringApplication.run 配置并启动内嵌 Web 服务器。','放在启动类上，控制器一般放在同包或子包。'),
  {text:'public class Application {'},
  {text:'  public static void main(String[] args) {'},
  {text:'    SpringApplication.run(Application.class, args);'},
  {text:'  }'},
  {text:'}'},
  {text:''},
  {text:'// HealthController.java'},
  hotspot('controller','@RestController','@RestController','响应正文','让 Spring 找到该控制器，返回的 Java 对象可以交给 JSON 转换器。','加在 HealthController 类上。'),
  {text:'public class HealthController {'},
  hotspot('mapping','  @GetMapping("/api/health")','@GetMapping','请求匹配','GET 和路径都匹配时，Spring 才调用下面的方法。','同 HTTP 工程中的 createContext 对照。'),
  {text:'  public Map<String, String> health() {'},
  {text:'    return Map.of("status", "ok");'},
  {text:'  }'},
  {text:'}'},
 ],
};

const bootParameters:Fill={
 ...intro('embedded-boot-http','给参数找对入口','请把三个注解放到对应的数据旁边。','/api/echo/7?name=Java 中，7 来自路径，Java 来自查询参数。POST 正文通过 JSON 转换器读取。'),
 kind:'fill',
 fileLabel:'EchoController.java',
 template:'@GetMapping("/api/echo/{id}")\nvoid get({{path}}("id") int id, {{query}}("name") String name) {}\n\n@PostMapping("/api/echo")\nvoid post({{body}} Map<String,Object> input) {}',
 slots:[
  {id:'path',label:'绑定路径中的 id',answers:['@PathVariable']},
  {id:'query',label:'读取问号后的 name',answers:['@RequestParam']},
  {id:'body',label:'读取请求体 JSON',answers:['@RequestBody']},
 ],
 chips:['@RequestParam','@RequestBody','@PathVariable'],
};

const parameterErrors:Anatomy={
 ...intro('embedded-boot-http-debug','400 和 415 应该先看哪里？','点开触发错误的输入，找出需要改的请求位置。','400 通常说明参数或正文无法读取，415 表示服务器没有为当前媒体类型找到合适的读取方式。'),
 kind:'anatomy',
 fileLabel:'请求示例',
 lines:[
  hotspot('id','GET /api/echo/abc?name=Java','abc','400 · 路径值转不成 int','Spring 找到了路由，但 abc 无法转成 Java 整数。','把地址里的 abc 改成 7，核对 @PathVariable 参数类型。'),
  hotspot('name','GET /api/echo/7  ← 末尾缺少 ?name=','末尾缺少 ?name=','400 · 缺少查询参数','路径里的 7 是有效编号。URL 到这里就结束了，没有问号后的 name 参数。','在地址末尾加 ?name=Java，或者明确设置参数默认值。'),
  hotspot('body','Content-Type: text/plain','text/plain','415 · 正文类型不匹配','接口接收 JSON Map，当前请求把正文标记成纯文本。','请求头改为 application/json，并确保正文是合法 JSON。'),
 ],
};

const bootLayers:Predict={
 ...intro('embedded-boot-layers','标题到底从哪一层出来？','请求 GET /api/layers，Repository 的标题刚改为「读代码」。预测返回什么，再看调用顺序。','前台接请求，Service 组织业务，Repository 取数据。Spring 先按构造器依赖组装它们，请求到来时才执行这些业务方法。'),
 kind:'predict',
 fileLabel:'TaskController → TaskService → TaskRepository',
 code:[
  'TaskController(TaskService service) { this.service = service; }',
  'Map<String,String> layers() { return Map.of("title", service.title()); }',
  'TaskService(TaskRepository repo) { this.repo = repo; }',
  'String title() { return repo.title(); } // Service',
  'String title() { return "读代码"; } // Repository',
 ],
 input:'GET /api/layers',
 choices:[{id:'repo',label:'{"title":"读代码"}'},{id:'controller',label:'只有 Controller 运行，返回空对象'},{id:'constructor',label:'每次请求都要重新构造三个对象'}],
 answer:'repo',
 trace:[{line:1,note:'启动时 Spring 把已有 Service 交给 Controller。'},{line:3,note:'创建 Service 时，Spring 将 Repository 交给它。'},{line:2,note:'GET 到来，Controller 调用 Service 并等待标题。'},{line:4,note:'Service 请求 Repository 取标题。'},{line:5,note:'Repository 返回读代码，标题沿调用链回到响应。'}],
};

const bootJdbcBug:Bug={
 ...intro('embedded-boot-jdbc-bug','标题带单引号，查询为什么报错？','选出出错的行，再选修法。','把 SQL 写成固定模板，把输入单独传给 JDBC。即使标题含引号，它也只是一个值。'),
 kind:'bug',
 fileLabel:'TaskRepository.java',
 symptom:"查询 O'Reilly 时，数据库报 SQL 语法错误。",
 code:['String title = inputTitle;',`String sql = "SELECT id, title FROM tasks WHERE title = '" + title + "'";`,'return jdbc.queryForList(sql);'],
 line:2,guidance:'标题内容被拼进了 SQL 语句，单引号会改变 SQL 对字符串边界的判断。',
 choices:[{id:'parameter',label:'把标题位置写成 ?，调用时单独传入 title'},{id:'quotes',label:'拒绝所有带单引号的书名'},{id:'number',label:'把 title 强行转成数字'}],
 answer:'parameter',
 corrected:'String sql = "SELECT id, title FROM tasks WHERE title = ?";\nreturn jdbc.queryForList(sql, title);',
 result:'书名完整传入。占位符将数据与 SQL 指令分开，也避免用户输入改变查询结构。',
};
const bootJdbcRow:Fill={
 ...intro('embedded-boot-jdbc-row','从编号查到一行，再交给 Java','补齐 WHERE 占位符、传入的变量和布尔列读取方法。','id 作为独立参数绑定到 ?。行映射逐列读取，最后把 completed 保留成 Java 布尔值供网页使用。'),
 kind:'fill',
 fileLabel:'TaskRepository.java',
 template:'jdbc.query("SELECT id,title,completed FROM tasks WHERE id = {{mark}}",\n  (rs, rowNum) -> new Task(rs.getLong("id"), rs.getString("title"),\n                         rs.{{column}}("completed")), {{value}});',
 slots:[
  {id:'mark',label:'SQL 占位符',answers:['?'],literal:true},
  {id:'column',label:'读取布尔值的方法',answers:['getBoolean']},
  {id:'value',label:'路径传入的任务编号',answers:['id']},
 ],
 chips:['getString','id','?','getBoolean','1'],
};

const taskMethods:Fill={
 ...intro('embedded-task-methods','给四种按钮配上请求动作','选出查看、添加、保存修改和删除对应的方法。','GET 读取，POST 创建，PUT 按本项目约定同时提交 title 和 completed，DELETE 删除目标。PATCH 常用于只交出变化字段；项目 A 的实际更新接口用 PUT。'),
 kind:'fill',
 fileLabel:'任务网页 → /api/tasks',
 template:'{{read}} /api/tasks     查看列表\n{{create}} /api/tasks    添加任务\n{{update}} /api/tasks/6  保存标题和完成状态\n{{remove}} /api/tasks/6  删除任务',
 slots:[
  {id:'read',label:'查看列表',answers:['GET']},
  {id:'create',label:'添加任务',answers:['POST']},
  {id:'update',label:'保存修改',answers:['PUT'],misconceptions:{PATCH:'PATCH 可做部分更新，但本项目用 PUT 接收两个字段。'}},
  {id:'remove',label:'删除任务',answers:['DELETE']},
 ],
 chips:['POST','PATCH','GET','DELETE','PUT'],
};
const taskStatuses:Fill={
 ...intro('embedded-task-statuses','让网页看懂四种状态码','填入这个项目四次操作的响应状态。','200 带查询或更新结果，201 带刚创建的记录，204 没有正文，404 表示目标不存在。'),
 kind:'fill',
 fileLabel:'任务接口状态',
 template:'GET    /api/tasks/6  拿到任务 → {{found}}\nPOST   /api/tasks    新任务已写入 → {{created}}\nDELETE /api/tasks/6  删成功，空正文 → {{removed}}\nDELETE /api/tasks/6  再删时已找不到 → {{missing}}',
 slots:[
  {id:'found',label:'查到任务',answers:['200']},
  {id:'created',label:'新增成功',answers:['201']},
  {id:'removed',label:'删除成功',answers:['204']},
  {id:'missing',label:'找不到目标',answers:['404']},
 ],
 chips:['204','404','201','200'],
};
const taskValidationBug:Bug={
 ...intro('embedded-task-validation','谁能拦住绕过表单的请求？','表单限制了标题，但别人直接发送空白标题。找出过早执行的行，再选择修法。','浏览器表单只管当前网页。Service 必须在调用仓储前验证标题和状态，非法输入立即退出并返回 400。'),
 kind:'bug',
 fileLabel:'TaskService.java',
 symptom:'直接发送 {"title":"  ","completed":false} 后，数据库多了一条空白记录。',
 code:['String title = input.title().strip();','var saved = repository.create(title, input.completed());','if (title.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);','return saved;'],
 line:2,guidance:'这一行已经写数据库，下一行的检查来得太晚。',
 choices:[{id:'before',label:'先验标题和状态，检查通过后再写库'},{id:'required',label:'只在网页输入框加 required'},{id:'hide',label:'列表跳过空白任务'}],
 answer:'before',
 corrected:'if (title.isEmpty()) throw new ResponseStatusException(HttpStatus.BAD_REQUEST);\nreturn repository.create(title, input.completed());',
 result:'空白标题在写库前收到 400，统一错误处理可以附上可读原因。',
};
const taskValidationMessage:Fill={
 ...intro('embedded-task-validation-message','把 400 的原因送到表单旁','补齐服务端的状态与错误字段，再在网页读取同一字段。','response.ok 会在 400 时为 false。网页读取后端的 message，就能告诉用户标题哪里出了问题。'),
 kind:'fill',
 fileLabel:'ApiErrors.java → index.html',
 template:'HTTP {{status}}\n{ "{{key}}": "标题不能为空" }\n\nif (!response.ok) {\n  feedback.textContent = error.{{field}};\n}',
 slots:[
  {id:'status',label:'非法输入的状态',answers:['400']},
  {id:'key',label:'JSON 里的错误字段',answers:['message']},
  {id:'field',label:'网页读取的字段',answers:['message']},
 ],
 chips:['400','404','message','title'],
};
const taskPagination:Fill={
 ...intro('embedded-task-pagination','先选好整副牌，再从中抽一页','未完成任务编号是 1、3、5。按 id 升序，每页 2 条，查询第 1 页（从 0 起算），补齐 SQL 与预期结果。','第 0 页是 1、3，第 1 页只有 5。先把符合条件的任务按 id 排好，再跳过 2 条。COUNT 共用 WHERE，统计的是全部 3 条。'),
 kind:'fill',
 fileLabel:'TaskRepository.java',
 template:'SELECT id FROM tasks WHERE completed = false\n{{order}} id LIMIT 2 OFFSET {{offset}};\nSELECT COUNT(*) FROM tasks WHERE {{filter}};\n\n接口给网页：items 只有编号 {{id}}，total = {{total}}',
 slots:[
  {id:'order',label:'固定排序的 SQL 关键字',answers:['ORDER BY']},
  {id:'offset',label:'要跳过几条',answers:['2']},
  {id:'filter',label:'COUNT 的筛选条件',answers:['completed = false'],compactSqlCondition:true},
  {id:'id',label:'这页的任务编号',answers:['5']},
  {id:'total',label:'整组符合条件的总条数',answers:['3']},
 ],
 chips:['ORDER BY','LIMIT','2','completed = false','5','3','1'],
};

const fromAcademy=(...ids:string[])=>ids.map(id=>lessons.flatMap(lesson=>lesson.steps).find(step=>step.id===id)!);
const routes=fromAcademy('request-predict','request-flow');
const json=fromAcademy('json-type','json-anatomy');
const response=fromAcademy('endpoint-order','endpoint-fill');

export const embeddedPractice:Record<string,Step[]> = {
 request:routes,
 response,
 json,
 'sql-read':fromAcademy('sql-filter'),
 'sql-write':fromAcademy('sql-update'),
 'sql-page':fromAcademy('sql-order','sql-fill'),
 trace:response,
 'fix-response':json,
 'boot-start':[bootStart],
 'boot-http':[bootParameters,parameterErrors],
 'boot-layers':[bootLayers],
 'boot-jdbc':[bootJdbcBug,bootJdbcRow],
 'a-create':[taskMethods,taskStatuses],
 'a-update-delete':[taskMethods,taskStatuses],
 'a-validation':[taskValidationBug,taskValidationMessage],
 'a-pagination':[taskPagination],
};
