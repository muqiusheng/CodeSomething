import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const system=fileURLToPath(new URL('../../../../',import.meta.url));
const frontend=join(system,'frontend');
const evidence=join(system,'docs/acceptance/experience-refinement');
const temporaryRoot=resolve(tmpdir());
const scratch=await mkdtemp(join(temporaryRoot,'maqibu-experience-'));
const javaHome=process.env.CS_JAVA_HOME||'C:/Program Files (x86)/jdk/jdk21';
const jar=process.env.CS_EXPERIENCE_JAR||join(system,'backend/target/codesomething-backend-0.12.0.jar');
const puppeteer=createRequire(import.meta.url)(process.env.CS_PUPPETEER_CORE||
 'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core');
const backend='http://127.0.0.1:5688';
const app='http://127.0.0.1:5678';
const children=[];
const apiRequests=[];
const conflicts=[];
const evidenceData={browser:'',workspaces:[],previews:[],notes:[],cleanup:null};
const previewMessage='预览中 · 正式续学位置保持不变';
const editor='.code-editor-area .monaco-editor';
const modal='.workshop-exercise-modal';
const sleep=ms=>new Promise(done=>setTimeout(done,ms));

function start(command,args,cwd,env){
 const child=spawn(command,args,{cwd,env:{...process.env,...env},windowsHide:true,stdio:['ignore','pipe','pipe']});
 child.log='';
 for(const stream of [child.stdout,child.stderr]) stream.on('data',chunk=>{child.log=(child.log+chunk).slice(-4000)});
 children.push(child);
 return child;
}
async function ready(url,child){
 for(let attempt=0;attempt<240&&child.exitCode===null;attempt++){
  if(await fetch(url).then(response=>response.ok).catch(()=>false))return;
  await sleep(250);
 }
 throw Error('服务未启动 '+url+' '+child.log);
}
async function stop(child){
 if(child.exitCode!==null||child.signalCode!==null)return;
 await new Promise(done=>{child.once('exit',done);if(!child.kill())done()});
}

let browser,page;
const route=(kind,stage)=>'/learn/'+kind+'/'+(kind==='http-json'?'1.1':'1.0')+'/'+stage;
async function open(path,selector='main h1'){
 await page.goto(app+path,{waitUntil:'domcontentloaded'});
 await page.waitForSelector(selector,{visible:true});
}
async function click(selector){
 await page.waitForSelector(selector,{visible:true});
 await page.$eval(selector,element=>element.scrollIntoView({block:'center',inline:'nearest'}));
 await page.click(selector);
}
async function has(selector,message){
 try {
  await page.waitForFunction((selector,message)=>[...document.querySelectorAll(selector)].some(el=>
   el.getClientRects().length&&el.innerText.includes(message)),{timeout:12000},selector,message);
 } catch(error) {
  throw Error(selector+' 未找到「'+message+'」', {cause:error});
 }
}
async function press(selector,label){
 await has(selector,label);
 for(const control of await page.$$(selector)){
  if(await control.evaluate((element,label)=>element.getClientRects().length&&element.innerText.includes(label),label)){
   await control.evaluate(element=>element.scrollIntoView({block:'center',inline:'nearest'}));
   await control.click();
   return;
  }
 }
 throw Error('未找到按钮 '+label);
}
async function shot(name){
 await page.screenshot({path:join(evidence,name+'.png')});
}
async function checkEditor(kind,width,height){
 if(width===390&&kind==='project-a')await click('.workspace-view-switch button:nth-child(2)');
 const selector=kind==='sql'?'.sql-code-pane '+editor:'.browser-workspace '+editor;
 await page.waitForSelector(selector,{visible:true});
 const geometry=await page.$eval(selector,el=>{
  const box=el.getBoundingClientRect();
  const pane=el.closest('.workshop-layout')?.querySelector('.workspace-task-pane');
  return {
   editorHeight:Math.round(box.height),
   shellHeight:Math.round(el.closest('.code-editor-shell').getBoundingClientRect().height),
   taskWidth:Math.round(pane?.getBoundingClientRect().width||0),
   sidebar: document.querySelector('#site-sidebar')?.getAttribute('data-expanded')??null,
   pageWidth: document.documentElement.scrollWidth,
  };
 });
 assert.ok(geometry.editorHeight>=280,kind+' '+width+' '+JSON.stringify(geometry));
 assert.ok(geometry.pageWidth<=width+1,kind+' '+width+' '+JSON.stringify(geometry));
 if(width===980){
  assert.equal(geometry.sidebar,'false',kind);
  if(kind!=='sql')assert.ok(geometry.taskWidth>=320,kind+' '+JSON.stringify(geometry));
 }
 if(width===980&&kind!=='sql'){
  const resultToggle='.browser-workspace .workspace-results-toggle';
  await click(resultToggle);
  await click(resultToggle);
  assert.ok(await page.$eval(selector,el=>el.getBoundingClientRect().height)>=280,kind);
  await page.evaluate(()=>document.querySelector('.browser-workspace').scrollTop=0);
 }
 evidenceData.workspaces.push({kind,width,height,...geometry});
 await shot(kind+'-'+width);
}
async function preview(kind,stage,width){
 const startIndex=apiRequests.length;
 const old=await fetch(app+'/api/v1/learning/continue').then(response=>response.json());
 await open(route(kind,stage));
 await has('[role=status]',previewMessage);
 if(width===390&&kind!=='http-json'&&kind!=='sql') {
  const task=await page.$('.workspace-view-switch button:first-child');
  if(task) await task.click();
 }
 if(!(width===390&&kind==='sql')){
  await press('[role=tab]','教学');
  await has('[role=status]',previewMessage);
  await press('[role=tab]','动手实践');
 }else{
  await press('.sql-pane-switch button','检查报告');
  await has('.sql-report','在代码区写入或导入 SQL');
  await press('.sql-pane-switch button','编写 SQL');
 }
 await sleep(350);
 const current=await fetch(app+'/api/v1/learning/continue').then(response=>response.json());
 assert.equal(current.session?.revision,old.session?.revision,kind+' '+stage+' '+width);
 const writes=apiRequests.slice(startIndex).filter(request=>request.method==='PUT'&&request.path==='/api/v1/learning/sessions/local');
 assert.deepEqual(writes,[],kind+' '+stage+' '+width);
 evidenceData.previews.push({kind,stage,width,sessionWrites:writes.length});
}
async function exercise(kind,stage,width){
 await open(route(kind,stage));
 if(width===390)await click('.workspace-view-switch button:first-child');
 await click('.practice-reference > summary');
 await click('details:has(> .embedded-practice-launch) > summary');
 await click('.embedded-practice-launch');
 await page.waitForSelector(modal,{visible:true});
 if(stage==='boot-start'){
  const statements=await page.$$eval(modal+' .ia-anatomy-comparison > :last-child .ia-line code',nodes=>nodes.map(el=>el.innerText.trim()));
  for(const [annotation,expected] of [['@SpringBootApplication','class Application'],['@RestController','class HealthController'],['@GetMapping','health()']]){
   const index=statements.findIndex(line=>line.startsWith(annotation));
   assert.ok(index>=0&&statements[index+1].includes(expected),JSON.stringify(statements));
  }
  for(const annotation of ['boot','controller','mapping'])await click(modal+' [data-spot='+annotation+']');
  await has(modal,'3 / 3');
 }else if(stage==='json'){
  await has(modal,'点击下面有问题的那一行代码');
  await has(modal,'带引号的文字 "false"');
  await click(modal+' .ia-line button, '+modal+' button.ia-line');
 }else{
  await has(modal,'点选填入');
  await press(modal+' button','键盘手打');
  await press(modal+' button','点选填入');
  await click(modal+' .embedded-practice-switch button:nth-child(2)');
  await click(modal+' [data-spot=name]');
  await has(modal+' [data-spot=name]','末尾缺少 ?name=');
  await has(modal,'路径里的 7 是有效编号');
  const selected=await page.$$eval(modal+' .embedded-practice-switch button',buttons=>buttons.map(button=>({
   current:button.getAttribute('aria-pressed')==='true',background:getComputedStyle(button).backgroundColor,
  })));
  assert.equal(selected.filter(button=>button.current).length,1);
  assert.notEqual(selected[0].background,selected[1].background);
 }
 await shot('exercise-'+stage+'-'+width);
 await page.keyboard.press('Escape');
 await page.waitForFunction(selector=>!document.querySelector(selector),{},modal);
 evidenceData.notes.push('微演练 '+stage+' '+width);
}
async function lens(width){
 await open('/path','.website-tools button');
 await click('.website-tools button');
 await page.waitForSelector('.website-lens',{visible:true});
 await press('.lens-add button','添加任务');
 await has('.lens-trace','浏览器提前拦下了空输入，请求没发给 Java');
 assert.equal(await page.$('.lens-request'),null);
 await page.$eval('.lens-site',element=>element.scrollIntoView({block:'start'}));
 await shot('lens-empty-'+width);
 await page.type('#lens-task-title','学习查询');
 await press('.lens-add button','添加任务');
 await has('.lens-parameters','0=未完成，1=已完成');
 await press('.lens-missing','试试找 99 号任务');
 await has('.lens-request','404');
 const highlight=await page.$eval('.lens-code-line[data-hit=true]',el=>({
  height:el.getBoundingClientRect().height,lineHeight:parseFloat(getComputedStyle(el).lineHeight),
  color:getComputedStyle(el).backgroundColor,
  fragments:[...el.querySelectorAll('[data-token]')].flatMap(token=>[...token.getClientRects()]).every(rect=>
   rect.left>=el.getBoundingClientRect().left-1&&rect.right<=el.getBoundingClientRect().right+1&&
   rect.top>=el.getBoundingClientRect().top-2&&rect.bottom<=el.getBoundingClientRect().bottom+2),
 }));
 assert.notEqual(highlight.color,'rgba(0, 0, 0, 0)');
 assert.ok(highlight.fragments,JSON.stringify(highlight));
 await page.$eval('.lens-code-line[data-hit=true]',element=>element.scrollIntoView({block:'center'}));
 await shot('lens-404-'+width);
 evidenceData.notes.push({lens:width,highlight});
}
try{
 const api=start(join(javaHome,'bin/java.exe'),['-jar',jar,'--server.address=127.0.0.1'],system,{
  JAVA_HOME:javaHome,PATH:join(javaHome,'bin')+';'+process.env.PATH,CS_PUBLIC:'false',
  CS_DATA_DIRECTORY:join(scratch,'data'),CS_BACKEND_PORT:'5688',CS_FRONTEND_ORIGIN:app,CS_RUNNER_MODE:'local_first',
 });
 const ui=start(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5678','--strictPort'],frontend,{CS_BACKEND_URL:backend});
 await ready(backend+'/api/v1/health',api);
 await ready(app+'/api/v1/auth/config',ui);
 browser=await puppeteer.launch({executablePath:process.env.CS_CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 evidenceData.browser=await browser.version();
 page=await browser.newPage();
 page.on('request',request=>{
  const url=new URL(request.url());
  if(url.origin===app&&url.pathname.startsWith('/api/'))apiRequests.push({method:request.method(),path:url.pathname});
 });
 page.on('response',response=>{
  if(response.status()===409)conflicts.push({url:response.url(),method:response.request().method()});
 });
 await mkdir(evidence,{recursive:true});
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 for(const [width,height] of [[980,900],[1440,900],[390,844]]){
  console.log('Chromium '+width+'×'+height);
  await page.setViewport({width,height,isMobile:width===390,hasTouch:width===390});
  for(const [kind,path] of [['http',route('http-json','workspace')],['sql',route('sql','db-connect')],
   ['boot',route('boot-foundations','boot-start')],['project-a',route('task-manager','a-read')]]){
   await open(path);
   if(kind==='sql'){
    await has('.sql-code-pane','启动教学环境');
    assert.equal(await page.$eval('.sql-source-modes button:first-child',el=>el.getAttribute('aria-pressed')),'true');
   }
   if(kind==='boot'&&width===980)await has('.workshop-notes','+ Java文件');
   await checkEditor(kind,width,height);
  }
  for(const [kind,stage] of [['http-json','transfer'],['sql','sql-read'],['boot-foundations','boot-http'],['task-manager','a-create']]){
   await preview(kind,stage,width);
  }
  for(const [kind,stage] of [['boot-foundations','boot-start'],['http-json','json'],['boot-foundations','boot-http']]){
   await exercise(kind,stage,width);
  }
  await open(route('task-manager','a-read')+'?tab='+encodeURIComponent('教学'));
  await has('.lesson-teaching','从输入到输出');
  await has('.lesson-teaching pre','GET /api/tasks/7');
  assert.doesNotMatch(await page.$eval('.lesson-teaching pre',e=>e.innerText),/POST/);
  await page.$eval('.lesson-teaching pre',e=>e.scrollIntoView({block:'center'}));
  await shot('a-read-teaching-'+width);
  await lens(width);
 }
 await page.setViewport({width:980,height:900});
 await open('/learn');
 await click('main a[href="/path"]');
 await page.waitForSelector('.website-stations');
 for(const [index,project] of ['backend-foundations','sql-foundations','boot-foundations','task-manager'].entries()){
  await click('.website-stations a[href="/projects/'+project+'"]');
  await has('.website-station-nav',['第 2 步 · Java 请求','第 3 步 · MySQL','模块 A · Spring Boot','项目 A · 分段拼装'][index]);
  assert.equal(await page.$eval('#project-lessons',details=>details.open),false);
  await click('#project-lessons > summary');
  await page.waitForSelector('#project-lessons[open] .journey-directory',{visible:true});
  if(index===1){
   assert.ok(await page.$eval('.sql-project-outcomes .primary',el=>el.getBoundingClientRect().bottom<=innerHeight));
   await shot('sql-entry-980');
  }
  await click('.website-station-nav a[href="/path"]');
  await page.waitForSelector('.website-stations');
 }
 await click('.website-stations a[href="/projects/task-manager?tab=website"]');
 await page.waitForSelector('.task-website');
 await press('.local-environment-check > summary','本地环境体检');
 await press('.local-environment-fixes details:nth-child(3) > summary','MySQL 连不上');
 await has('.local-environment-fixes details:nth-child(3)','13318');
 await has('.task-website-checks','回「从零做网站」查看进度');
 await has('.task-website-next','继续通过对应的接口检查');
 await page.$eval('.task-website-checks',element=>element.scrollIntoView({block:'center'}));
 await shot('task-website-980');
 await open('/projects','.project-library');
 await click('[aria-label="卡片布局"]');
 assert.equal(await page.$eval('.project-library .project-grid',el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);
 assert.equal(await page.$$eval('.project-library .artifact-heading svg',nodes=>new Set(nodes.map(el=>el.getAttribute('class'))).size),7);
 await shot('project-library-980');
 await click('[aria-label="列表布局"]');
 await page.waitForSelector('.project-list');
 await open(route('http-json','workspace')+'?tab='+encodeURIComponent('教学'));
 assert.equal(await page.$$eval('.chapter-next-action button,.lesson-actions button',nodes=>nodes.filter(el=>
  el.getClientRects().length&&/开始|实践/.test(el.innerText)).length),1);
 await open(route('http-json','workspace')+'?journey=01','.browser-workspace '+editor);
 const source='public class TaskServer { public static void main(String[] args) { System.out.println("体验验收"); } }';
 await page.focus('.browser-workspace '+editor+' textarea');
 await page.keyboard.down('Control');
 await page.keyboard.press('a');
 await page.keyboard.up('Control');
 const input=await page.createCDPSession();
 try{await input.send('Input.insertText',{text:source});}finally{await input.detach()}
 await has('.browser-workspace .view-lines','体验验收');
 await page.waitForFunction(()=>!document.querySelector('.workspace-primary-actions > button')?.disabled);
 await click('.workspace-primary-actions > button');
 await page.waitForFunction(()=>document.querySelector('.workspace-results')?.innerText.includes('体验验收'),{timeout:75000});
 await shot('http-println-980');
 await open(route('http-json','run-server'),'.workspace-starter-notice');
 await has('.browser-workspace .view-lines','体验验收');
 await has('.workspace-starter-notice','createContext');
 await shot('run-server-hint-980');
 await open(route('sql','db-connect'));
 const imported=join(scratch,'first.sql');
 await writeFile(imported,'SELECT 1;');
 await press('.sql-source-modes button','导入 .sql');
 await (await page.waitForSelector('.sql-upload input')).uploadFile(imported);
 await has('.sql-editor-heading','first.sql');
 await press('.sql-source-modes button','网页直接写');
 await has('.sql-code-pane .monaco-editor .view-lines','SELECT');
 assert.ok(apiRequests.some(request=>request.method==='PUT'&&request.path==='/api/v1/learning/sessions/local'),'正式章节应能保存位置');
 assert.deepEqual(conflicts,[]);
 evidenceData.complete=true;
} catch(error) {
 evidenceData.error=error.message;
 throw error;
} finally {
 await browser?.close();
 await Promise.all(children.map(stop));
 if(dirname(scratch)===temporaryRoot){
  console.log('清理 Chromium 验收临时目录 '+scratch);
  await rm(scratch,{recursive:true,force:true,maxRetries:5,retryDelay:200});
  evidenceData.cleanup=scratch;
 }
 await mkdir(evidence,{recursive:true});
 await writeFile(join(evidence,'results.json'),JSON.stringify({...evidenceData,conflicts},null,2)+'\n');
}
