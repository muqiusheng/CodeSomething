import type {CheckJob} from '../../../api/learning-api';

export type WorkshopTrial = {step:string;onPass:()=>void};
export type SourceLocation = {path:string;line:number};

export function compilerLocations(log:string):SourceLocation[]{
 const seen=new Set<string>();
 return Array.from(log.matchAll(/((?:[\w.$\-]+[/\\])*[\w.$\-]+\.java)(?::\[?(\d+))/g),match=>{
  const path=match[1].replaceAll('\\','/'),line=Number(match[2]);
  return {path,line};
 }).filter(location=>{
  const key=location.path+':'+location.line;
  if(seen.has(key))return false;
  seen.add(key);
  return true;
 });
}

export function matchSource(files:string[],path:string){
 const candidates=files.filter(file=>file===path||file.endsWith('/'+path)||path.endsWith('/'+file));
 if(candidates.length===1)return candidates[0];
 const named=files.filter(file=>file.split('/').at(-1)===path.split('/').at(-1));
 return named.length===1?named[0]:undefined;
}

export const unlocked:Record<string,string>={
 workspace:'你的 Java 已经能打印自己写的第一句话了！',
 'workspace-http-text':'你的 Java 已经能回答浏览器请求了！',
 'run-server':'你的代码已经能启动服务，让浏览器收到实际响应！',
 'fix-response':'你的任务接口会正确回答「找到了」和「没找到」！',
 transfer:'你的同一个网站已经能同时处理任务和笔记！',
 'boot-start':'你的 Spring Boot 网站已经能返回健康状态了！',
 'boot-http':'你的网站已经会读网页参数，并拦住格式有误的请求！',
 'boot-layers':'你的网站前台、业务和数据已经能分工合作了！',
 'boot-jdbc':'你的网站已经能把任务写进 MySQL，并在重启后找回来！',
 'a-read':'你的任务网站已经能从数据库读出列表和单条任务了！',
 'a-create':'你的任务网站已经能新增任务并拿回编号了！',
 'a-update-delete':'你的任务网站已经能修改和删除指定任务了！',
 'a-validation':'你的任务网站已经能拦下错误输入、保护数据库了！',
 'a-pagination':'你的任务网站已经能按条件筛选和翻页了！',
 'a-transfer':'你的任务网站已经能独立管理书签了！',
};

export function inspectTrial(job:CheckJob,step:string){
 if(job.report?.policy!=='server-smoke-v1'||job.status!=='passed'||job.stale)return null;
 const rows=job.report.assertions.filter(item=>/^GET \/api\/tasks\/[12]$/.test(item.name));
 const [one,two]=['1','2'].map(id=>{
  const raw=rows.find(item=>item.name.endsWith('/'+id))?.actual||'';
  const [head,...rest]=raw.split(/\r?\n\r?\n/);
  return {head,body:rest.join('\n\n')};
 });
 const actual=rows.map(item=>item.name+'\n'+item.actual).join('\n\n');
 const log=job.report.log;
 let object:Record<string,unknown>|null=null;
 try{object=JSON.parse(one.body)}catch{/* Earlier steps can deliberately return plain text. */}
 const rules:Record<string,[boolean,string,string]>={
  'request-log':[/\bGET\s+\/api\/tasks\/1\b/.test(log)&&/\bGET\s+\/api\/tasks\/2\b/.test(log),'日志里能找到两次 GET 请求','日志同时包含 GET /api/tasks/1 和 GET /api/tasks/2'],
  routes:[!!one.body&&!!two.body&&one.body!==two.body,'你的代码已经能根据网址给出不同回执','任务 1 和任务 2 返回不同的非空正文'],
  object:[typeof object?.id==='number'&&typeof object.title==='string'&&typeof object.completed==='boolean','你的网页已经收到结构化的任务数据','JSON 中 id 是数字，title 是文字，completed 是布尔值'],
  'content-type':[/Content-Type:\s*application\/json\s*;\s*charset\s*=\s*utf-8/i.test(one.head)&&!!one.body&&!one.body.includes('\uFFFD'),'你的网页已经知道怎样读这份中文 JSON','Content-Type 声明 JSON 与 UTF-8，正文无乱码替换字符'],
  status:[one.head.startsWith('HTTP 200')&&two.head.startsWith('HTTP 404'),'你的接口已经能分清找到和没找到','任务 1 返回 200，任务 2 返回 404'],
  boolean:[object?.completed===false,'你的网页现在能把未完成读成布尔值 false','任务 1 的 completed 是布尔值 false'],
 };
 const rule=rules[step];
 if(!rule)return null;
 return {passed:rule[0],title:rule[1],expected:rule[2],actual:step==='request-log'?log:actual};
}
