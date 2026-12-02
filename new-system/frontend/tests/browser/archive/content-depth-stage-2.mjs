import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const layoutOnly=process.argv.includes('--layout-only');
const base=process.env.CS_STAGE2_URL||'http://127.0.0.1:5287';
const output=fileURLToPath(new URL('../../../../docs/acceptance/content-depth-stage-2/',import.meta.url));
const driver=process.env.CS_PUPPETEER_CORE||
 'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const {launch}=createRequire(import.meta.url)(driver);
const browser=await launch({executablePath:process.env.CS_CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const evidence={browser:await browser.version(),layouts:[],runs:[]};
const http='/learn/http-json/1.1/workspace?step=console';
const response='/learn/http-json/1.1/workspace?step=text';
const editor='.browser-workspace .monaco-editor textarea';
const runButton='.browser-workspace .workspace-primary-actions > button';
const stations=[
 ['http',http,12],
 ['boot','/learn/boot-foundations/1.0/boot-start?lesson=lesson-1',16],
 ['project-a','/learn/task-manager/1.0/a-read',18],
];
const page=await browser.newPage();
page.setDefaultTimeout(22000);
await mkdir(output,{recursive:true});
if(layoutOnly){
 const previous=await readFile(join(output,'results.json'),'utf8').then(JSON.parse).catch(()=>null);
 evidence.runs=previous?.runs||[];
}

async function open(path){
 await page.goto(base+path,{waitUntil:'domcontentloaded'});
 await page.waitForSelector('.workshop-frame',{visible:true});
}
async function shot(name){await page.screenshot({path:join(output,name+'.png')})}
async function waitText(selector,text,timeout=30000){
 try{await page.waitForFunction((selector,text)=>document.querySelector(selector)?.textContent.includes(text),{timeout},selector,text)}
 catch(error){throw new Error(`Missing ${selector} with ${text}: ${await page.evaluate(()=>document.querySelector('.workspace-output')?.innerText||'')}`,{cause:error})}
}
async function setCode(code){
 await page.waitForFunction(selector=>{
  const target=document.querySelector(selector);
  if(!target?.getClientRects().length)return false;
  target.focus();
  return document.activeElement===target;
 },{},editor);
 await page.keyboard.down('Control');
 await page.keyboard.press('a');
 await page.keyboard.up('Control');
 const client=await page.createCDPSession();
 try{await client.send('Input.insertText',{text:code});}finally{await client.detach()}
}
async function runCode(code,shortcut=false){
 await setCode(code);
 if(shortcut){
  await page.keyboard.down('Control');
  await page.keyboard.press('Enter');
  await page.keyboard.up('Control');
 }
 else await page.click(runButton);
}
async function useTheme(dark){
 const label=dark?'切换到深色模式':'切换到浅色模式';
 const toggle=await page.$(`button[aria-label="${label}"]`);
 if(toggle)await toggle.click();
}
async function layout(name,count,width,height,dark){
 const measured=await page.evaluate(()=>{
  const frame=document.querySelector('.workshop-frame');
  const rail=frame.querySelector('.workshop-outline');
  const panel=frame.querySelector('.code-editor-area');
  const tabs=frame.querySelector('.workshop-reading .tabs');
  const reading=frame.querySelector('.workshop-reading');
  const rootWidth=document.documentElement.scrollWidth;
  const tabBefore=tabs.getBoundingClientRect();
  reading.scrollTop=reading.scrollHeight;
  const tabAfter=tabs.getBoundingClientRect();
  const hit=document.elementFromPoint(tabAfter.right-8,tabAfter.top+5);
  const state={theme:document.documentElement.dataset.theme,width:innerWidth,rootWidth,rail:Math.round(rail.getBoundingClientRect().width),
   editor:Math.round(panel.getBoundingClientRect().height),count:rail.querySelectorAll('ol a').length,
   expanded:frame.dataset.outlineExpanded,scroll:reading.scrollTop,
   before:tabBefore.top,after:tabAfter.top,tabWidth:tabAfter.width,readingWidth:reading.clientWidth,
   opaque:getComputedStyle(tabs).backgroundColor===getComputedStyle(rail).backgroundColor&&getComputedStyle(tabs).backgroundColor!=='rgba(0, 0, 0, 0)',
   topHit:hit===tabs||tabs.contains(hit),sidebar:document.querySelector('button[aria-label="展开侧边栏"]')!==null};
  return state;
 });
 assert.equal(measured.count,count,name);
 assert.equal(measured.theme,dark?'dark':'light');
 assert.ok(measured.rootWidth<=width+1,JSON.stringify(measured));
 if(width>=980){
  assert.equal(measured.rail,width>=1280?232:56);
  assert.ok(measured.editor>=280,JSON.stringify(measured));
  assert.ok(measured.scroll>0&&Math.abs(measured.before-measured.after)<2&&measured.opaque&&measured.topHit,JSON.stringify(measured));
  assert.ok(Math.abs(measured.tabWidth-measured.readingWidth)<=2,JSON.stringify(measured));
  if(width===980)assert.ok(measured.sidebar);
 }
 evidence.layouts.push({name,width,height,dark,...measured});
 await shot(`${name}-${width}-${dark?'dark':'light'}`);
 if(width>=980){
  await page.click('.workshop-outline-heading button');
  const rail=await page.$eval('.workshop-outline',el=>Math.round(el.getBoundingClientRect().width));
  assert.equal(rail,width>=1280?56:232);
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForSelector('.workshop-outline-heading button',{visible:true});
  assert.equal(await page.$eval('.workshop-outline',el=>Math.round(el.getBoundingClientRect().width)),rail);
  await page.click('.workshop-outline-heading button');
 }else{
  await page.click('.workshop-outline-drawer');
  await page.waitForSelector('.workshop-outline-list',{visible:true});
  await page.click('.workshop-outline-drawer');
  await page.waitForSelector('.workspace-view-switch',{visible:true});
 }
}

const javaText=(type='text/plain')=>`import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
public class TaskServer {
    public static void main(String[] args) throws Exception {
        var server = HttpServer.create(new InetSocketAddress(8080), 0);
        server.createContext("/api/tasks/", exchange -> {
            byte[] bytes = "你好，码起步".getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "${type}; charset=utf-8");
            exchange.sendResponseHeaders(200, bytes.length);
            try (var output = exchange.getResponseBody()) { output.write(bytes); }
        });
        server.start();
    }
}`;
const javaProject=String.raw`import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
public class TaskServer {
    public static void main(String[] args) throws Exception {
        var server = HttpServer.create(new InetSocketAddress(8080), 0);
        for (String resource : new String[]{"tasks", "notes"}) {
            server.createContext("/api/" + resource + "/", exchange -> {
                String path = exchange.getRequestURI().getPath();
                boolean found = path.equals("/api/" + resource + "/1");
                int status = found ? 200 : 404;
                System.out.println(exchange.getRequestMethod() + " " + path + " -> " + status);
                String body = !found ? "{\"message\":\"找不到\"}" : resource.equals("tasks")
                    ? "{\"id\":1,\"title\":\"学习 HTTP\",\"completed\":false}"
                    : "{\"id\":1,\"title\":\"第一条笔记\",\"archived\":false}";
                byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                exchange.getResponseHeaders().set("Content-Type", "application/json; charset=utf-8");
                exchange.sendResponseHeaders(status, bytes.length);
                try (var output = exchange.getResponseBody()) { output.write(bytes); }
            });
        }
        server.start();
    }
}`;

try{
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 for(const [width,height] of [[1440,900],[980,900],[390,844]]){
  await page.setViewport({width,height});
  for(const dark of [false,true]){
   for(const [name,path,count] of stations){
    await open(path);
    await useTheme(dark);
    await page.waitForSelector('.code-editor-area');
    if(width<641&&name!=='http')await page.$eval('.workspace-view-switch button:nth-child(2)',button=>button.click());
    await page.waitForSelector('.monaco-editor',{visible:true});
    await layout(name,count,width,height,dark);
   }
  }
 }
 await page.setViewport({width:1440,height:900});
 await open(http);
 await page.waitForSelector('.browser-workspace .dock-divider',{visible:true});
 const dockSelector='.browser-workspace .workspace-dock-results';
 const before=await page.$eval(dockSelector,el=>el.getBoundingClientRect().height);
 const drag=await page.$eval('.browser-workspace .dock-divider',el=>{
  const box=el.getBoundingClientRect();
  return {x:box.x+box.width/2,y:box.y+box.height/2};
 });
 await page.mouse.move(drag.x,drag.y);
 await page.mouse.down();
 await page.mouse.move(drag.x,drag.y+45,{steps:5});
 await page.mouse.up();
 const after=await page.$eval(dockSelector,el=>el.getBoundingClientRect().height);
 assert.ok(after<before-15,{before,after});
 await page.focus('.browser-workspace .dock-divider');
 await page.keyboard.press('ArrowUp');
 const keyboard=await page.$eval(dockSelector,el=>el.getBoundingClientRect().height);
 assert.ok(keyboard>after,{after,keyboard});
 evidence.resultResize={before,after,keyboard};
 if(!layoutOnly){
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
  await page.setViewport({width:1440,height:900});
  await open('/learn/http-json/1.1/transfer?step=recap');
  await waitText('.station-recap','三句话讲清我的网站');
  await open('/learn/boot-foundations/1.0/boot-jdbc?lesson=lesson-6');
  await waitText('.station-recap','三句话讲清我的网站');
  await open(http);
  await useTheme(false);
  await page.click('.sidebar .personal-trigger');
  await page.waitForSelector('.personal-menu-panel');
  const neutral=await page.$eval('.personal-guide',el=>getComputedStyle(el).borderTopWidth);
  assert.equal(neutral,'0px');
  await shot('personal-menu-theme');
  await page.focus('.personal-guide');
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(()=>document.activeElement.getAttribute('role')),'menuitem');
  await page.keyboard.press('Escape');
  await runCode('public class TaskServer { public static void main(String[] args) { bad } }',true);
  await waitText('.workshop-diagnosis','编译语法有错');
  await page.waitForSelector('.workshop-diagnosis li button',{visible:true});
  await shot('compile-diagnostic');
  await page.click('.workshop-diagnosis li button');
  await page.waitForSelector('.monaco-editor .code-diagnostic-line');
  await runCode('public class TaskServer { public static void main(String[] args) { System.out.println("第一句话"); } }');
  await waitText('.workshop-completion[data-state=passed]','第一句话');
  await page.waitForFunction(()=>document.querySelector('.workshop-outline [aria-current=step]')?.dataset.done==='true');
  evidence.runs.push('真实 javac 编译失败、行号定位、真实控制台运行通过、目录绿勾');
  await open(response);
  await runCode(javaText('application/json'));
  await waitText('.workshop-diagnosis','网页收到的结果跟预期不一样');
  await waitText('.workshop-compare','网站期望收到');
  await page.$eval('.workshop-compare',el=>el.scrollIntoView({block:'nearest'}));
  await shot('http-expected-actual');
  await page.click('.workshop-diagnosis-actions button');
  await page.waitForSelector('.workshop-reading [data-pitfall-clinic][open]',{visible:true});
  await runCode(javaText());
  await waitText('.workshop-completion[data-state=passed]','你的 Java 已经能回答浏览器请求了！');
  await page.waitForSelector('canvas.lab-celebration');
  await shot('http-first-response-celebration');
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await page.waitForSelector('canvas.lab-celebration',{hidden:true});
  await page.waitForFunction(()=>document.querySelector('.workshop-outline [aria-current=step]')?.dataset.done==='true');
  await shot('http-pass-reduced-motion');
  assert.equal(await page.$eval('.workshop-outline progress',el=>el.value),2);
  await page.focus('main');
  await page.keyboard.press('Enter');
  await page.waitForFunction(()=>location.search.includes('step=request-log'));
  await waitText('h1','打印每次请求日志');
  evidence.runs.push('真实 HTTP 类型失败、预期实际对照、诊所跳转、首次纯文本响应通过、彩带、减少动效消除彩带、Enter 续关');
  await runCode(javaProject);
  await waitText('.workshop-completion','日志里能找到两次 GET 请求');
  await page.waitForFunction(()=>document.querySelector('.workshop-outline [aria-current=step]')?.dataset.done==='true');
  assert.equal(await page.$('canvas.lab-celebration'),null);
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'no-preference'}]);
  for(const [stage,step] of [['run-server','trace'],['fix-response','contract'],['transfer','notes']]){
   await open(`/learn/http-json/1.1/${stage}?step=${step}`);
   await runCode(javaProject);
   await waitText('.workshop-completion[data-state=passed]','通关已保存',45000);
   await page.waitForFunction(()=>document.querySelector('.workshop-outline [aria-current=step]')?.dataset.done==='true');
   if(step==='notes'){
    await page.waitForSelector('canvas.lab-celebration');
    await shot('http-station-complete');
   }else assert.equal(await page.$('canvas.lab-celebration'),null);
  }
  evidence.runs.push('HTTP 日志微课、三道正式关真实通过、进度自动保存、整站最后正式关彩带');
  await page.goto(base+'/settings',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.lab-celebration-setting');
  const choices=await page.$$('.lab-celebration-setting button');
  assert.equal(choices.length,5);
  await choices[3].click();
  await page.waitForSelector('canvas.lab-celebration');
  await choices[4].click();
  await page.waitForSelector('canvas.lab-celebration',{hidden:true});
  await shot('celebration-settings');
  evidence.runs.push('设置页四种彩带和关闭选项，样式可预览，关闭立即取消动画');
 }
}finally{
 await writeFile(join(output,'results.json'),JSON.stringify(evidence,null,2)+'\n');
 await browser.close();
}
