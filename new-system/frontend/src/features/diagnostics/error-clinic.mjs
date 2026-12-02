const sqlRules = [
  [1064, /you have an error in your SQL syntax|SQL syntax error/i, 'MySQL 读到这里时，发现语句写法不合规则。', '从报错里的 near 往前看，检查逗号、括号和引号。', '核对关键字的拼写和顺序。'],
  [1054, /unknown column/i, '这条语句引用了当前找不到的列。', '对照表结构核对列名。', '用了表别名时，检查列前面的别名是否正确。'],
  [1146, /table .+ doesn['’]t exist/i, '当前数据库里找不到这张表。', '核对选中的数据库和表名，包括大小写。', '确认建表步骤已成功运行。'],
  [1055, /only_full_group_by|isn['’]t in GROUP BY/i, '分组后，每组可能有多个不同的值，MySQL 不知道该显示哪一个。', '找出查询中既没参与分组、也没做统计的列。', '想清楚结果的每一行应该代表什么。'],
  [1062, /duplicate entry/i, '本次写入的值和已有记录的主键或唯一值撞了。', '看原报错指出的是哪个键。', '查查已有记录里是否有相同值。'],
  [1044, /access denied for user .+ to database/i, '当前账号没有权限访问语句指定的数据库。', '核对工作台当前选中的练习库及 USE 指向的库名。', '在对象列表确认账号能访问哪些库。'],
  [1046, /no database selected/i, '这次执行还没选定数据库。', '确认题目要求使用哪个库，再检查工作台的库选择或 USE。'],
  [1451, /cannot delete or update a parent row/i, '其他表还有记录引用这一行，MySQL 拦住了删除或修改。', '看报错中的外键名，找到引用这行的表。', '核对引用记录和本次操作的目标。'],
  [1452, /cannot add or update a child row/i, '写入的外键值在它关联的表里找不到对应记录。', '对照外键定义确认它引用哪张表、哪一列。', '核对要写入的值在关联表里是否存在。'],
  [1060, /duplicate column name/i, '同一个结果或表定义里出现了重复列名。', '检查列定义或查询别名是否重名。', '改表时先看这一列是否已经存在。'],
  [1050, /table .+ already exists/i, '当前库里已经有一张同名表。', '检查建表语句是否重复运行。', '先核对已有表的结构和数据。'],
  [1136, /column count doesn['’]t match value count/i, '要写入的列和提供的值数不一样。', '逐行数一下列清单和值清单，尤其是多行插入。', '检查是否有多余逗号或漏填的值。'],
  [1292, /incorrect (?:datetime|date|time|decimal|integer|double|numeric) value|truncated incorrect/i, '有个值转不成 MySQL 需要的日期、时间或数字。', '对照报错中的值和目标列的类型。', '检查日期格式、非法日期或意外混入数字中的文字。'],
  [1242, /subquery returns more than 1 row/i, '这个位置只接收一个值，但子查询找到了多行。', '单独运行子查询，看看它返回几行。', '核对题意是要比较一个值，还是判断是否属于一组值。'],
];

function diagnosis(id, reason, actions, location) {
  return {id: String(id), reason, actions, ...(location && {location})};
}

export function diagnoseSql(raw, code) {
  const displayedCode = /(?:^|\n)\s*(?:ERROR|MySQL(?: 错误)?)\s+(\d{4})\b/i.exec(raw)?.[1];
  const knownCode = code > 0 ? code : Number(displayedCode);
  const rule = knownCode
    ? sqlRules.find(([id]) => id === knownCode)
    : sqlRules.find(([, pattern]) => pattern.test(raw));
  if (!rule) return null;
  const [id,,reason,...actions] = rule;
  return diagnosis(id, reason, actions);
}

const mainRule = ['java-main', /main method not found|unable to find (?:a suitable )?main class|no main manifest attribute|main method .*must be static|找不到.*main 方法|缺少启动入口/i, 'Java 没找到可运行的程序入口。', '在启动类检查 main 的方法名、修饰符和参数。', '运行打包文件时，核对打包配置里选中的启动类。'];
const badRequest = ['服务没能读懂请求数据，或者数据没通过检查。', '打开控制器，对照请求里的字段名、类型和必填项。', '发送 JSON 时，检查请求体格式和 Content-Type。'];
const notFound = ['服务回了 404，这次请求没有找到对应的路径或记录。', '对照请求方法和完整路径，检查路由前缀和拼写。', '如果路由已匹配，再核对请求里的编号能否查到记录。'];

const compileRules = [
  ['java-symbol', /cannot find symbol|找不到符号/i, '编译器找不到你写的变量、方法或类。', '核对名字的拼写和大小写。', '检查它是否已在当前作用范围内声明，或已正确导入。'],
  ['java-semicolon', /['‘];['’]\s+expected|需要\s*['‘];/i, '编译器在这里等一个分号。', '检查报错行及上一行的语句结尾。'],
  ['java-bracket', /['‘][(){}\[\]]['’]\s+expected|需要\s*['‘][(){}\[\]]|reached end of file while parsing/i, '编译器读到的括号不成对，或代码块没有收尾。', '从报错行往前找，逐对检查小括号和大括号。', '遇到文件末尾报错，先检查方法和类的结束位置。'],
  ['java-filename', /is public, should be declared in a file named|应在名为.+的文件中声明/i, 'public 类的名字和所在文件的名字对不上。', '对照 public 类名和 .java 文件名，连同大小写一起核对。'],
  mainRule,
];

const runtimeRules = [
  mainRule,
  ['java-port', /address already in use|port\s+\d+\s+(?:was|is|already)\b.*in use|端口已占用/i, '程序想用的端口已经被占着，服务没能启动。', '检查是否已有同一个项目在运行。', '核对应用的端口配置和检查要求。'],
  ['java-sql-connection', /Communications link failure|CJCommunicationsException|SQL(?:NonTransient|Transient)ConnectionException|CannotGetJdbcConnectionException|failed to configure a DataSource|access denied for user .+@|No suitable driver/i, '应用没有成功连上数据库。', '从数据源配置核对库名、地址和端口。', '确认 MySQL 已启动，账号有访问权限。'],
  ['java-null', /\bNullPointerException\b/i, '代码对一个空值调用了方法或读取了属性。', '从日志里的项目源码行查哪个变量是 null。', '往前追踪它的来源，例如查询结果、请求参数或初始化。'],
  ['java-http-400', /HttpMessageNotReadableException|MethodArgumentNotValidException|MissingServletRequestParameterException|MethodArgumentTypeMismatchException|JSON parse error/i, ...badRequest],
  ['java-http-404', /NoResourceFoundException|NoHandlerFoundException/i, ...notFound],
];
const httpRules = [
  [404, ...notFound],
  [400, ...badRequest],
  [500, '服务接到了请求，但处理到一半出错了。', '打开运行日志，从异常原因和项目源码行往上查。', '先检查请求数据传到业务逻辑和数据库时的值。'],
];

const fileLine = /((?:[\w.$\p{L}-]+[/\\])*[\w.$\p{L}-]+\.java):\[?([1-9]\d*)/u;
const stackFrame = /^\s*at\s+(?:[\w.@-]+\/)?((?:[\w$]+\.)*)[\w$]+\.[\w$<>]+\(([\w$-]+\.java):([1-9]\d*)\)/;

function runtimeLocation(lines, start, sourcePaths) {
  for (let index = start + 1; index < lines.length; index++) {
    const frame = stackFrame.exec(lines[index]);
    if (!frame) break;
    const [, packageName, file, number] = frame;
    const path = packageName.replaceAll('.', '/') + file;
    const matches = sourcePaths.filter(source => source === path || source.endsWith('/' + path));
    if (matches.length === 1) return {path: matches[0], line: Number(number)};
  }
}

export function diagnoseJava({log = '', failedResponses = [], sourcePaths = [], compile = false} = {}) {
  const lines = log.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, '').split(/\r?\n/);
  if (compile) {
    for (const line of lines) {
      const at = fileLine.exec(line);
      const message = at ? line.slice(at.index + at[0].length) : line;
      const rule = compileRules.find(([, pattern]) => pattern.test(message));
      if (!rule) continue;
      const [id,,reason,...actions] = rule;
      const location = at && {path: at[1].replaceAll('\\', '/'), line: Number(at[2])};
      return diagnosis(id, reason, actions, location);
    }
    return null;
  }

  for (const [id, pattern, reason, ...actions] of runtimeRules) {
    const matches = lines.flatMap((line, index) => pattern.test(line) ? [index] : []);
    if (!matches.length) continue;
    const location = matches.reverse().map(index => runtimeLocation(lines, index, sourcePaths)).find(Boolean);
    return diagnosis(id, reason, actions, location);
  }
  for (const actual of failedResponses) {
    const code = /^\s*HTTP(?:\/\d(?:\.\d)?)?\s+(400|404|500)\b/i.exec(actual)?.[1];
    const rule = httpRules.find(([status]) => String(status) === code);
    if (!rule) continue;
    const [status, reason, ...actions] = rule;
    return diagnosis('java-http-' + status, reason, actions);
  }
  return null;
}
