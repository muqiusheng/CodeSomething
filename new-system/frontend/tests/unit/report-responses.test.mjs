import {test} from 'node:test';
import assert from 'node:assert/strict';
import {previewResponses,reportResponses} from '../../src/features/learning/shared/report-responses.ts';
test('response experience uses actual JSON and does not invent a body for old smoke reports',()=>{
 const rows=reportResponses([{name:'GET /api/tasks/1 状态码',actual:'HTTP 200',passed:true},{name:'GET /api/tasks/1 JSON字段',actual:'{"id":1,"title":"我的接口","completed":"false"}',passed:false}]);
 assert.equal(rows.length,1);assert.equal(rows[0].status,200);assert.equal(rows[0].data.completed,'false');
 assert.equal(reportResponses([{name:'GET /api/tasks/1',actual:'HTTP 200',passed:true}])[0].data,null);
 assert.equal(reportResponses([{name:'编译',actual:'编译成功',passed:true}]).length,0);
});

test('mini web preview keeps raw text and distinguishes an empty or unrecorded body',()=>{
 const status={name:'GET /api/tasks/1 状态码',actual:'HTTP 200',passed:true};
 const format={name:'响应格式',actual:'text/plain; charset=utf-8',passed:true};
 const text={name:'响应正文',actual:'学员写出的文字：[任务]',passed:true};
 assert.deepEqual(previewResponses('http-text-v1',[status,format,text]),[
  {request:'GET /api/tasks/1',status:200,contentType:format.actual,body:text.actual},
 ]);
 assert.equal(previewResponses('http-text-v1',[status,format,{...text,actual:'响应正文为空。',passed:false}])[0].body,'');
 assert.equal(previewResponses('server-smoke-v1',[status])[0].body,undefined);
 assert.deepEqual(previewResponses('server-smoke-v1',[{name:'GET /api/tasks/1',actual:'连接失败',passed:false}]),[]);
});

test('mini web preview reads HTTP and Boot report formats without altering the response',()=>{
 const fixtures=[
  ['server-smoke-v1','GET /api/tasks/2','HTTP 404\r\nContent-Type: application/json\r\n\r\n{"message":"找不到"}',404,'application/json','{"message":"找不到"}'],
  ['boot-start-v1','GET /api/health','HTTP 200; application/json; charset=utf-8; {"status":"ok"}',200,'application/json; charset=utf-8','{"status":"ok"}'],
  ['boot-http-v1','POST /api/echo','HTTP 201 {"completed":"false"}',201,'','{"completed":"false"}'],
 ];
 for(const [policy,name,actual,status,contentType,body] of fixtures){
  assert.deepEqual(previewResponses(policy,[{name,actual,passed:true}]),[{request:name,status,contentType,body}]);
 }
});

test('Boot probe names resolve to real routes and repeated probes keep their own results',()=>{
 const response=(name,actual)=>({name,actual,passed:true});
 assert.deepEqual(previewResponses('boot-start-v1',[response('健康接口','HTTP 200 {"status":"ok"}')]),[
  {request:'GET /api/health',label:'健康接口',status:200,contentType:'',body:'{"status":"ok"}'},
 ]);
 const badType='{"message":"completed 类型错误"}';
 const missing='{"message":"缺少 completed"}';
 assert.deepEqual(previewResponses('boot-http-v1',[
  response('拒绝错误类型或缺字段','HTTP 400 '+badType),
  response('拒绝错误类型或缺字段','HTTP 400 '+missing),
 ]).map(item=>[item.request,item.body]),[['POST /api/echo',badType],['POST /api/echo',missing]]);
 const persisted=previewResponses('boot-jdbc-v1',[
  response('新增与生成键','HTTP 201 {"id":6}'),
  response('重启后持久','HTTP 200 {"id":6}'),
 ]);
 assert.equal(persisted[1].request,'GET /api/tasks/6');
 assert.equal(previewResponses('task-manager',[response('重启后持久','HTTP 200 {"id":6}')]).length,0);
});

test('named Boot Echo probes give each invalid case a distinct label',()=>{
 const results=previewResponses('boot-http-v1',[
  {name:'拒绝错误类型或缺字段',actual:'HTTP 400 {"message":"类型错误"}',passed:true},
  {name:'拒绝错误类型或缺字段',actual:'HTTP 400 {"message":"缺字段"}',passed:true},
 ]);
 assert.deepEqual(results.map(value=>[value.label,JSON.parse(value.body).message]),[
  ['拒绝错误类型','类型错误'],['拒绝缺字段','缺字段'],
 ]);
});

test('Project A preview retains failure responses, paging and actual generated identifiers',()=>{
 const results=previewResponses('a-transfer-v1',[
  {name:'筛选稳定分页第2页',actual:'HTTP 200 {"items":[],"page":2,"size":2,"total":3}',passed:true},
  {name:'新增与生成键',actual:'HTTP 201 {"id":12,"title":"新书签","saved":false}',passed:true},
  {name:'删除204空体',actual:'HTTP 204 ',passed:true},
  {name:'重复删除404',actual:'HTTP 404 {"message":"记录不存在"}',passed:true},
  {name:'写入前校验',actual:'HTTP 500 Server error',passed:false},
  {name:'写入前校验',actual:'HTTP 400 {"message":"标题太长"}',passed:true},
  {name:'去首尾空白',actual:'HTTP 201 {"id":17,"title":"书签","saved":false}',passed:true},
  {name:'迁移重启持久',actual:'HTTP 200 {"id":17,"title":"书签","saved":false}',passed:true},
 ]);
 assert.equal(results[0].request,'GET /api/bookmarks?page=2&size=2&saved=false');
 assert.equal(JSON.parse(results[0].body).total,3);
 assert.deepEqual(results.slice(2,4).map(row=>[row.request,row.status,row.body]),[
  ['DELETE /api/bookmarks/12',204,''],['DELETE /api/bookmarks/12',404,'{"message":"记录不存在"}'],
 ]);
 assert.deepEqual(results.slice(4,6).map(row=>[row.label,row.status]),[['空白标题',500],['标题超长',400]]);
 assert.equal(results[7].request,'GET /api/bookmarks/17');
 assert.equal(previewResponses('a-update-delete-v1',[{name:'更新目标',actual:'HTTP 500 Error',passed:false}])[0].request,'PUT /api/tasks/{id}');
});
