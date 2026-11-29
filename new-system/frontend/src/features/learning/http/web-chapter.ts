import type {Chapter} from '../../../api/learning-api';
/** Presentation adapter: immutable 1.1.0 course packages and past evidence retain their identity. */
export function webChapter(chapter:Chapter):Chapter{
 if(chapter.stageId==='workspace')return {...chapter,title:'从零写出第一个任务接口',goal:'从最小启动文件开始，在同一工程中逐步实现任务接口',concepts:[
  {title:'打开网页就能写第一行 Java',body:'在任务页打开 TaskServer.java。本节先跑通 println，下一节在同一个 TaskServer.java 里加入 HTTP 服务。需要用 IDEA 时，可在代码区切换并连接自己的工程目录。'},
  {title:'在同一份代码上继续加功能',body:'每章沿用同一份网页草稿，或沿用你连接的本地目录。返回旧章节时，任务要求会变化，当前代码保持最新。',example:'同一份源码\n└── TaskServer.java'},
  {title:'每次运行都有自己的结果',body:'点「运行并检查」时，网站先保存网页代码，再运行这份快照。连接 IDEA 时会重新读取本地文件。改完再运行，就能把结果和这次改动对起来。'},
 ]};
 if(chapter.stageId==='run-server')return {...chapter,title:'运行并验证第一个接口',taskSummary:'用自己逐步写好的 TaskServer.java 运行检查，再追踪响应是怎样产生的。',concepts:[
  {...chapter.concepts[0],items:['文件：TaskServer.java','入口：public static void main','运行方式：点「运行并检查」，查看自己的实际响应']},
  {title:'从编译到接口响应',body:'点击提交验证后，系统优先在本机编译Java、启动本次快照程序并发送请求；本机环境不可用时使用备用隔离环境。编译问题显示文件与行号，接口检查显示预期与实际结果。'},
  {title:'观察请求与响应',body:'先看状态码，再看响应头和JSON内容。页面结果来自真实Java程序；修改源码后重新运行，比较变化。',example:'请求：GET /api/tasks/1\n观察：状态码、Content-Type、JSON响应'},
 ]};
 if(chapter.mode==='code')return {...chapter,taskSummary:chapter.stageId==='fix-response'?'修复 JSON 类型和找不到任务时的状态码，再重新运行检查。':chapter.stageId==='transfer'?'在当前工程中扩展笔记资源，复用请求、分支和JSON处理的方法；保留前面实现的任务接口。':chapter.taskSummary};
 return chapter;
}
