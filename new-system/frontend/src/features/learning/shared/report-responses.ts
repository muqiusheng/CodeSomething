export type ActualResponse={label:string;status:number|null;raw:string;data:unknown;passed:boolean};
export function reportResponses(assertions:{name:string;actual:string;passed:boolean}[]):ActualResponse[]{
 const groups=new Map<string,ActualResponse>();
 for(const a of assertions){
  const request=a.name.match(/(?:GET|POST|PUT|DELETE|PATCH)\s+\S+/)?.[0];
  const status=a.actual.match(/^HTTP\s+(\d{3})/);
  if(!request&&!status)continue;
  const label=request||a.name;
  const row=groups.get(label)||{label,status:null,raw:'',data:null,passed:true};
  row.passed&&=a.passed;
  if(status)row.status=Number(status[1]);
  const start=a.actual.search(/[\[{]/);
  if(start>=0){const raw=a.actual.slice(start);try{row.data=JSON.parse(raw);row.raw=raw}catch{if(!row.raw)row.raw=raw}}
  groups.set(label,row);
 }
 return [...groups.values()];
}

export type PreviewResponse = {
 request:string;
 label?:string;
 status:number;
 contentType:string;
 body:string|undefined;
};

// Published Boot runners record the probe name alongside HTTP status and body.
const bootProbeRequests:Record<string,Record<string,string>>={
 'boot-start-v1':{'健康接口':'GET /api/health'},
 'boot-http-v1':{'路径与查询参数':'GET /api/echo/7?name=Java','DTO与201':'POST /api/echo','拒绝错误类型或缺字段':'POST /api/echo'},
 'boot-layers-v1':{'三层组件调用':'GET /api/layers'},
 'boot-jdbc-v1':{
  '读取单条与JSON类型':'GET /api/tasks/1','未知编号404':'GET /api/tasks/99999','列表':'GET /api/tasks',
  '新增与生成键':'POST /api/tasks','连续生成不同编号':'POST /api/tasks',
 },
};

const taskPolicies=new Set(['a-read-v1','a-create-v1','a-update-delete-v1','a-validation-v1','a-pagination-v1','a-transfer-v1']);
const validationLabels=['空白标题','标题超长','缺少状态字段','状态字段类型错误','JSON 格式错误'];

function taskProbe(name:string,base:string,field:string,createdId:number|undefined,lastId:number|undefined){
 const target=createdId??'{id}';
 const known:Record<string,string>={
  '读取单条与JSON类型':'GET '+base+'/1','未知编号404':'GET '+base+'/99999',
  '列表':'GET '+base,'空集合':'GET '+base,
  '新增与生成键':'POST '+base,'连续生成不同编号':'POST '+base,'去首尾空白':'POST '+base,
  '写入前校验':'POST '+base,'写入后读取':'GET '+base+'/'+target,
  '更新目标':'PUT '+base+'/'+target,'其他记录不变':'GET '+base+'/1','更新未知编号':'PUT '+base+'/99999',
  '删除204空体':'DELETE '+base+'/'+target,'重复删除404':'DELETE '+base+'/'+target,
  '迁移重启持久':'GET '+base+'/'+(lastId??'{id}'),
 };
 const page=name.match(/^筛选稳定分页第(\d+)页$/)?.[1];
 const invalid=name.match(/^拒绝非法分页(.+)$/)?.[1];
 if(page!==undefined)return 'GET '+base+'?page='+page+'&size=2&'+field+'=false';
 if(invalid)return 'GET '+base+'?'+invalid;
 return known[name];
}

function responseId(body:string|undefined){
 try{
  const id=JSON.parse(body??'null')?.id;
  if(Number.isSafeInteger(id)&&id>0)return id as number;
 }catch{/* No usable identifier was recorded. */}
}

export function previewResponses(policy:string, assertions:{name:string;actual:string;passed:boolean}[]):PreviewResponse[]{
 const requests=new Map<string,PreviewResponse>();
 let createdTaskId:number|undefined,trimmedId:number|undefined;
 let invalidEcho=0,invalidTask=0;
 const task=taskPolicies.has(policy);
 const resource=policy==='a-transfer-v1'?'bookmarks':'tasks';
 for(const [index,{name,actual}] of assertions.entries()){
  const match=actual.match(/^HTTP\s+(\d{3})(?=$|[\s;])/);
  const alias=bootProbeRequests[policy]?.[name]||
   (task?taskProbe(name,'/api/'+resource,resource==='bookmarks'?'saved':'completed',createdTaskId,trimmedId):undefined);
  const savedTask=policy==='boot-jdbc-v1'&&createdTaskId!==undefined&&['写入后读取','重启后持久'].includes(name);
  const probe=alias||(savedTask?'GET /api/tasks/'+createdTaskId:undefined);
  const request=probe||name.match(/^(?:GET|POST|PUT|DELETE|PATCH|HEAD|OPTIONS)\s+\/\S+/)?.[0];
  if(!request)continue;
  const key=probe?name+index:request;
  let response=requests.get(key);
  const isBody=name.endsWith('JSON字段');
  const isType=name.endsWith('内容类型');
  if(match&&!isBody&&!isType){
   let label=name;
   if(policy==='boot-http-v1'&&name==='拒绝错误类型或缺字段'){
    const occurrence=invalidEcho++;
    label=['拒绝错误类型','拒绝缺字段'][occurrence]??'无效输入 '+(occurrence+1);
   }
   if(task&&name==='写入前校验'){
    const occurrence=invalidTask++;
    label=validationLabels[occurrence]??'无效输入 '+(occurrence+1);
   }
   response??={request,...(probe&&{label}),status:Number(match[1]),contentType:'',body:undefined};
   response.status=Number(match[1]);
   requests.set(key,response);
   const tail=actual.slice(match[0].length);
   const envelope=tail.match(/^\r?\nContent-Type: ?([^\r\n]*)\r?\n\r?\n([\s\S]*)$/i)
    ??tail.match(/^;\s*([^;\r\n]*(?:;\s*[a-z0-9_-]+=[^;\r\n]+)*); ([\s\S]*)$/i);
   if(envelope){
    response.contentType=envelope[1];
    response.body=envelope[2];
   }else if(tail.startsWith(' ')){
    response.body=tail.slice(1);
   }
  }
  if((task||policy==='boot-jdbc-v1')&&name==='新增与生成键')createdTaskId=responseId(response?.body);
  if(task&&name==='去首尾空白')trimmedId=responseId(response?.body);
  if(response&&isType)response.contentType=actual;
  if(response&&isBody)response.body=actual;
 }
 if(policy==='http-text-v1'){
  const response=requests.get('GET /api/tasks/1');
  if(response){
   response.contentType=assertions.find(item=>item.name==='响应格式')?.actual??'';
   const content=assertions.find(item=>item.name==='响应正文');
   if(content)response.body=content.passed?content.actual:'';
  }
 }
 return [...requests.values()];
}
