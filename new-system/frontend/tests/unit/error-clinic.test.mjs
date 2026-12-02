import {test} from 'node:test';
import assert from 'node:assert/strict';
import {diagnoseSql, diagnoseJava} from '../../src/features/diagnostics/error-clinic.mjs';

const sqlCases = [
  [1064, 'You have an error in your SQL syntax; check the manual near SELECT'],
  [1054, "Unknown column 'missing' in 'field list'"],
  [1146, "Table 'practice.missing' doesn't exist"],
  [1055, 'this is incompatible with sql_mode=only_full_group_by'],
  [1062, "Duplicate entry '1' for key 'PRIMARY'"],
  [1044, "Access denied for user 'student'@'%' to database 'other'"],
  [1046, 'No database selected'],
  [1451, 'Cannot delete or update a parent row: a foreign key constraint fails'],
  [1452, 'Cannot add or update a child row: a foreign key constraint fails'],
  [1060, "Duplicate column name 'id'"],
  [1050, "Table 'tasks' already exists"],
  [1136, "Column count doesn't match value count at row 1"],
  [1292, "Incorrect datetime value: '2026-13-12' for column 'day'"],
  [1242, 'Subquery returns more than 1 row'],
];

for (const [code, message] of sqlCases) {
  test('MySQL ' + code + ' recognizes structured, CLI and legacy messages', () => {
    const structured = diagnoseSql('仅提供错误码', code);
    assert.equal(structured.id, String(code));
    assert.ok(structured.reason);
    assert.ok(structured.actions.length >= 1 && structured.actions.length <= 2);
    assert.deepEqual(diagnoseSql('mysql: [Warning] example\nERROR ' + code + ' (HY000) at line 1: ' + message), structured);
    assert.deepEqual(diagnoseSql(message, 0), structured);
  });
}

test('SQL unknown or unrelated feedback falls back and explicit codes win', () => {
  assert.equal(diagnoseSql(''), null);
  assert.equal(diagnoseSql('Produced 1064 rows.'), null);
  assert.equal(diagnoseSql('ERROR 9999: Unknown column'), null);
  assert.equal(diagnoseSql('Unknown column', 9999), null);
  assert.equal(diagnoseSql('ERROR 1054: Unknown column', 1064).id, '1064');
});

const compileCases = [
  ['java-symbol', 'cannot find symbol'],
  ['java-semicolon', "';' expected"],
  ['java-bracket', "')' expected"],
  ['java-bracket', 'reached end of file while parsing'],
  ['java-filename', 'class Server is public, should be declared in a file named Server.java'],
  ['java-main', 'Unable to find main class'],
];

for (const [id, message] of compileCases) {
  test('javac and Maven locate ' + message, () => {
    const javac = diagnoseJava({compile:true, log:'TaskServer.java:7: error: ' + message});
    const maven = diagnoseJava({compile:true, log:'\x1b[31m[ERROR]\x1b[0m C:\\work\\src\\main\\java\\TaskServer.java:[7,21] ' + message});
    assert.equal(javac.id, id);
    assert.deepEqual(javac.location, {path:'TaskServer.java', line:7});
    assert.equal(maven.id, id);
    assert.deepEqual(maven.location, {path:'work/src/main/java/TaskServer.java', line:7});
  });
}

test('compiler takes the first recognized diagnostic and its own line', () => {
  const result = diagnoseJava({compile:true, log:'Server.java:3: warning: unchecked conversion\nServer.java:5: error: cannot find symbol\nServer.java:8: error: \';\' expected'});
  assert.equal(result.id, 'java-symbol');
  assert.equal(result.location.line, 5);
});

const runtimeCases = [
  ['java-main', 'Error: Main method not found in class web.Server'],
  ['java-port', 'Web server failed to start. Port 8080 was already in use.'],
  ['java-port', 'java.net.BindException: Address already in use'],
  ['java-port', '本机8080端口已占用，保留原进程并使用备用隔离环境。'],
  ['java-sql-connection', 'Caused by: com.mysql.cj.jdbc.exceptions.CommunicationsException: Communications link failure'],
  ['java-null', 'java.lang.NullPointerException: Cannot invoke method'],
  ['java-http-400', 'org.springframework.http.converter.HttpMessageNotReadableException: JSON parse error'],
  ['java-http-400', 'org.springframework.web.bind.MethodArgumentNotValidException'],
  ['java-http-404', 'org.springframework.web.servlet.resource.NoResourceFoundException: No static resource.'],
];

for (const [id, log] of runtimeCases) {
  test('runtime log recognizes ' + log, () => {
    const result = diagnoseJava({log});
    assert.equal(result.id, id);
    assert.ok(result.reason);
    assert.ok(result.actions.length >= 1 && result.actions.length <= 2);
    assert.equal(result.location, undefined);
  });
}

for (const code of [400, 404, 500]) {
  test('failed HTTP response recognizes ' + code, () => {
    assert.equal(diagnoseJava({failedResponses:['HTTP ' + code + '; application/json; {}']}).id, 'java-http-' + code);
    assert.equal(diagnoseJava({failedResponses:['HTTP/1.1 ' + code + ' response']}).id, 'java-http-' + code);
  });
}

test('HTTP 500 uses the project stack frame after the matching exception', () => {
  const path = 'src/main/java/learn/tasks/Service.java';
  const log = [
    'java.lang.NullPointerException: Cannot invoke method',
    '\tat java.base/java.util.Objects.requireNonNull(Objects.java:233)',
    '\tat org.example.Service.call(Service.java:11)',
    '\tat learn.tasks.Service$Inner.lookup(Service.java:42)',
  ].join('\n');
  const result = diagnoseJava({log, sourcePaths:[path], failedResponses:['HTTP 500']});
  assert.equal(result.id, 'java-null');
  assert.deepEqual(result.location, {path, line:42});
  assert.equal(diagnoseJava({log, sourcePaths:['src/main/java/other/Service.java']}).location, undefined);
  assert.equal(diagnoseJava({log, sourcePaths:[path, 'module/' + path]}).location, undefined);
  assert.equal(diagnoseJava({log:'NullPointerException\nnext log entry\n\tat learn.tasks.Service.run(Service.java:5)', sourcePaths:[path]}).location, undefined);
});

test('a JDBC cause takes precedence over generic HTTP 500', () => {
  const path = 'src/main/java/learn/tasks/Repository.java';
  const result = diagnoseJava({
    log:'Caused by: java.sql.SQLTransientConnectionException: no connection\n\tat learn.tasks.Repository.load(Repository.java:14)',
    sourcePaths:[path], failedResponses:['HTTP 500'],
  });
  assert.equal(result.id, 'java-sql-connection');
  assert.deepEqual(result.location, {path, line:14});
});

test('unmatched Java errors, normal status and body numbers fall back', () => {
  assert.equal(diagnoseJava(), null);
  assert.equal(diagnoseJava({compile:true, log:'Server.java:3: error: incompatible types'}), null);
  assert.equal(diagnoseJava({log:'java.lang.IllegalStateException', failedResponses:['HTTP 200\n{"id":404}','expected 500 rows','HTTP 418']}), null);
});
