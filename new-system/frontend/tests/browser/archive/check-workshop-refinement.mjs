import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const system=fileURLToPath(new URL('../../../../',import.meta.url));
const frontend=join(system,'frontend');
const outputs=join(system,'docs/acceptance/coding-workspace-refinement');
const root=resolve(tmpdir());
const data=await mkdtemp(join(root,'maqibu-workshop-refinement-'));
const processes=[];
const javaHome=process.env.CS_JAVA_HOME||'C:/Program Files (x86)/jdk/jdk21';
const browserPackage=process.env.CS_PUPPETEER_CORE||
 'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const puppeteer=createRequire(import.meta.url)(browserPackage);
const backend='http://127.0.0.1:5388',app='http://127.0.0.1:5378';
const boot=stage=>'/learn/boot-foundations/1.0/'+stage+'?tab='+encodeURIComponent('任务');
const http='/learn/http-json/1.1/workspace?journey=02&tab='+encodeURIComponent('任务');
const editor='.browser-workspace .monaco-editor textarea';
const result={viewports:[],runs:[],modals:[]};

function start(command,args,cwd,env){
 const child=spawn(command,args,{cwd,env:{...process.env,...env},windowsHide:true,stdio:['ignore','pipe','pipe']});
 processes.push(child);
 child.output='';
 for(const stream of [child.stdout,child.stderr])stream.on('data',value=>child.output=(child.output+value).slice(-2200));
 return child;
}
async function ready(url,child){
 for(let i=0;i<200;i++){
  if(child.exitCode!==null)break;
  if(await fetch(url).then(r=>r.ok).catch(()=>false))return;
  await new Promise(r=>setTimeout(r,200));
 }
 throw Error('Service unavailable: '+url+' '+child.output);
}
async function click(page,selector){
 await page.waitForSelector(selector,{visible:true});
 await page.click(selector);
}
async function text(page,selector,needle,timeout=24000){
 await page.waitForFunction((selector,needle)=>Array.from(document.querySelectorAll(selector))
  .some(node=>node.getClientRects().length&&node.textContent.includes(needle)),{timeout},selector,needle);
}
async function screenshot(page,name){
 await page.screenshot({path:join(outputs,name+'.png')});
}
async function open(page,route){
 await page.goto(app+route,{waitUntil:'domcontentloaded'});
 await page.waitForSelector(editor,{visible:true});
}
async function setCode(page,code){
 await page.focus(editor);
 await page.keyboard.down('Control');
 await page.keyboard.press('a');
 await page.keyboard.up('Control');
 const session=await page.createCDPSession();
 try{await session.send('Input.insertText',{text:code});}finally{await session.detach()}
}
async function run(page,needle){
 const selector='.workspace-primary-actions > button';
 await page.waitForFunction(selector=>{const el=document.querySelector(selector);return el&&!el.disabled},{},selector);
 await click(page,selector);
 await text(page,'.workspace-results .mini-web-preview',needle,110000);
 assert.equal(await page.$('.workspace-results[data-floating="true"]'),null);
 assert.ok(await page.$eval('.workspace-results .mini-web-preview',e=>e.closest('.browser-workspace')!==null));
 result.runs.push(needle);
}
async function exercise(page,name,width){
 const launcher='.embedded-practice-launch';
 await click(page,'.practice-reference > summary');
 await click(page,'details:has(> .embedded-practice-launch) > summary');
 await click(page,launcher);
 const dialog='.workshop-exercise-modal';
 await page.waitForSelector(dialog,{visible:true});
 const geometry=await page.$eval(dialog,e=>({
  width:Math.round(e.getBoundingClientRect().width),
  modes:[...e.querySelectorAll('.ia-line code')].map(el=>getComputedStyle(el).whiteSpace),
  columns:getComputedStyle(e.querySelector('.ia-anatomy-comparison')||e).gridTemplateColumns,
  scroll:e.scrollWidth-e.clientWidth,
 }));
 assert.ok(geometry.modes.length&&geometry.modes.every(mode=>mode==='pre'),JSON.stringify(geometry));
 assert.ok(geometry.width>=Math.min(width-26,760)&&geometry.width<=860,JSON.stringify(geometry));
 assert.ok(geometry.scroll<=1,JSON.stringify(geometry));
 if(name==='boot-start'&&width>640)assert.equal(geometry.columns.split(' ').length,2);
 await screenshot(page,'modal-'+name+'-'+width);
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('.workshop-exercise-modal'));
 assert.ok(await page.evaluate(()=>document.activeElement.matches('.embedded-practice-launch')));
 if(name==='boot-start'&&width===1440){
  await click(page,'.practice-reference > summary');
 await click(page,'details:has(> .embedded-practice-launch) > summary');
 await click(page,launcher);
  for(const spot of await page.$$(dialog+' .ia-hotspot'))await spot.click();
  await text(page,dialog,'3 / 3');
  await click(page,dialog+' .workshop-exercise-footer button');
  await page.waitForFunction(()=>!document.querySelector('.workshop-exercise-modal'));
  assert.ok(await page.evaluate(()=>document.activeElement.closest('.monaco-editor')));
  await text(page,launcher,'已完成');
 }
 result.modals.push({name,viewport:width,...geometry,modes:geometry.modes.length});
}
let browser;
try{
 const api=start(join(javaHome,'bin/java.exe'),['-jar','backend/target/codesomething-backend-0.12.0.jar','--server.address=127.0.0.1'],system,{
  JAVA_HOME:javaHome,PATH:join(javaHome,'bin')+';'+process.env.PATH,CS_PUBLIC:'false',CS_DATA_DIRECTORY:data,
  CS_BACKEND_PORT:'5388',CS_FRONTEND_ORIGIN:app,CS_RUNNER_MODE:'local_first',
 });
 const ui=start(process.execPath,['node_modules/vite/bin/vite.js','--host','127.0.0.1','--port','5378','--strictPort'],frontend,{CS_BACKEND_URL:backend});
 await ready(backend+'/api/v1/health',api);
 await ready(app+'/api/v1/auth/config',ui);
 browser=await puppeteer.launch({executablePath:process.env.CS_CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 result.browser=await browser.version();
 await mkdir(outputs,{recursive:true});
 const page=await browser.newPage();
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
  await page.setViewport({width,height,isMobile:width===390,hasTouch:width===390});
  for(const theme of ['light','dark'])for(const [station,route] of [['http',http],['boot',boot('boot-start')]]){
   await open(page,route);
   await page.evaluate(theme=>window.csAppearance.setTheme(theme),theme);
   await page.waitForFunction(theme=>document.querySelector('.browser-workspace .monaco-editor')?.classList.contains(theme==='dark'?'vs-dark':'vs'),{},theme);
   assert.ok(await page.$('.workspace-toolbar .workspace-source-modes [aria-pressed=true]'));
   assert.equal(await page.$('.workshop-layout .workspace-task-fold'),null);
   assert.equal(await page.$('.workspace-results[data-floating]'),null);
   const layout=await page.$eval('.workshop-layout',el=>{
    const task=el.querySelector('.workspace-task-pane');
    return {page:document.documentElement.scrollWidth,viewport:innerWidth,ratio:task.getBoundingClientRect().width/el.clientWidth};
   });
   assert.ok(layout.page<=layout.viewport+1,JSON.stringify(layout));
   if(width>=1024)assert.ok(layout.ratio>.39&&layout.ratio<.45,JSON.stringify(layout));
   await screenshot(page,station+'-'+width+'-'+theme);
   if(width===390)await click(page,'.workspace-view-switch button:first-child');
   await text(page,'.workshop-notes','关键代码提示');
   const instruction=await page.$eval('.workspace-task-pane',e=>e.innerText);
   assert.doesNotMatch(instruction,/New Project|重启后显示新句|打开 IDEA/);
   result.viewports.push({station,width,height,theme,ratio:layout.ratio});
  }
 }
 await exercise(page,'boot-start',390);
 await page.setViewport({width:1440,height:900,isMobile:false,hasTouch:false});
 await page.evaluate(()=>window.csAppearance.setTheme('light'));
 for(const stage of ['boot-start','boot-http']){
  await open(page,boot(stage));
  await exercise(page,stage,1440);
 }
 await open(page,http);
 for(const [selector,key,property] of [
  ['.workshop-layout > .workspace-divider','ArrowRight','--brief-width'],
  ['.browser-workspace > .dock-divider','ArrowUp','--results-dock-height'],
 ]){
  await page.focus(selector);
  const original=Number(await page.$eval(selector,e=>e.getAttribute('aria-valuenow')));
  await page.keyboard.press(key);
  const changed=Number(await page.$eval(selector,e=>e.getAttribute('aria-valuenow')));
  assert.ok(changed>original,selector+' '+original+' -> '+changed);
  await page.$eval(selector,(e,property)=>e.parentElement.style.removeProperty(property),property);
 }
 result.keyboardSplit=true;
 await click(page,'.workspace-toolbar .workspace-source-modes button:last-child');
 await page.waitForSelector('.folder-workspace-toolbar .workspace-source-modes [aria-pressed=true]');
 await click(page,'.folder-workspace-toolbar .workspace-source-modes button:first-child');
 await page.waitForSelector(editor,{visible:true});
 await setCode(page,`import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
public class TaskServer {
 public static void main(String[] args) throws Exception {
  var server=HttpServer.create(new InetSocketAddress(8080),0);
  server.createContext("/api/tasks/1",request->{
   var bytes="我的网页已经收到 Java 的回复".getBytes(StandardCharsets.UTF_8);
   request.getResponseHeaders().set("Content-Type","text/plain; charset=utf-8");
   request.sendResponseHeaders(200,bytes.length);
   try(var out=request.getResponseBody()){out.write(bytes);}
  });
  server.start();
 }
}`);
 await run(page,'我的网页已经收到 Java 的回复');
 await screenshot(page,'http-inline-result');
 await click(page,'.workspace-results-mode');
 assert.ok(await page.$('.workspace-results[data-floating="true"]'));
 await screenshot(page,'result-expanded-on-request');
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('.workspace-results[data-floating="true"]'));
 await open(page,boot('boot-start'));
 await click(page,'.workspace-files button:nth-last-child(3)');
 await page.type('.workspace-new-file input','HealthController');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>document.querySelector('.workspace-files .active')?.textContent.includes('HealthController'));
 const health=await readFile(join(system,'course-packs/boot-foundations/1.0.0/boot-start/reference/src/main/java/dev/codesomething/lab/HealthController.java'),'utf8');
 await setCode(page,health);
 await run(page,'服务运行中');
 await screenshot(page,'boot-inline-result');
 await open(page,boot('boot-http'));
 for(const name of ['ApiErrors','EchoController']){
  await click(page,'.workspace-files button:nth-last-child(3)');
  await page.type('.workspace-new-file input',name);
  await page.keyboard.press('Enter');
  await page.waitForFunction(name=>document.querySelector('.workspace-files .active')?.textContent.includes(name),{},name);
  const content=await readFile(join(system,'course-packs/boot-foundations/1.0.0/boot-http/reference/src/main/java/dev/codesomething/lab',name+'.java'),'utf8');
  await setCode(page,content);
 }
 await run(page,'后台回显');
 await text(page,'.mini-web-echo','Java');
 await screenshot(page,'boot-echo-inline-result');
 result.complete=true;
} catch(error){
 result.failure=error.message;
 throw error;
} finally {
 await browser?.close();
 await Promise.all(processes.map(child=>new Promise(resolve=>{
  if(child.exitCode!==null||child.signalCode!==null){resolve();return}
  child.once('exit',resolve);
  if(!child.kill())resolve();
 })));
 const owned=dirname(data)===root&&basename(data).startsWith('maqibu-workshop-refinement-');
 if(owned)await rm(data,{recursive:true,force:true,maxRetries:5,retryDelay:200});
 result.cleaned=owned;
 await mkdir(outputs,{recursive:true});
 await writeFile(join(outputs,'results.json'),JSON.stringify(result,null,2)+'\n');
}
