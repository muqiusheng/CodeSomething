import assert from 'node:assert/strict';
import {mkdir, readdir, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join, relative} from 'node:path';
import {fileURLToPath} from 'node:url';

const local = process.env.CS_BATCH2_LOCAL_URL || 'http://127.0.0.1:5278';
const publicApp = process.env.CS_BATCH2_PUBLIC_URL || 'http://127.0.0.1:5279';
const evidence = fileURLToPath(new URL('../../../../docs/acceptance/coding-workspace/', import.meta.url));
const packs = fileURLToPath(new URL('../../../../course-packs/', import.meta.url));
const driver = process.env.CS_PUPPETEER_CORE ||
  'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const puppeteer = createRequire(import.meta.url)(driver);
const browser = await puppeteer.launch({
  executablePath: process.env.CS_CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless: true,
});
const result = {browser:await browser.version(), viewports:[], interactions:[], runs:[], contrasts:[]};
const task = '&tab=' + encodeURIComponent('任务');
const workspace = '/learn/http-json/1.1/workspace?journey=';
const boot = '/learn/boot-foundations/1.0/';
const editor = '.browser-workspace .monaco-editor textarea';
const runButton = '.browser-workspace .workspace-primary-actions > button';
const exercise = '.workshop-exercise-modal';
const launcher = '.workspace-task-pane .embedded-practice-launch';
const clinic = '.workspace-task-pane .chapter-clinic';
const preview = '.workspace-results .mini-web-preview';

async function pageFor(){
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  page.setDefaultTimeout(25000);
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  return page;
}
async function clickText(page,scope,text){
  const handle = await page.evaluateHandle((scope,text)=>[...document.querySelectorAll(scope)]
    .find(e=>e.getClientRects().length && e.textContent.trim()===text),scope,text);
  const button=handle.asElement();
  assert.ok(button,'Missing visible control: '+text);
  await button.click();
  await handle.dispose();
}
async function shot(page,name){
  await page.screenshot({path:join(evidence,name+'.png')});
}
async function open(page,url,selector){
  await page.goto(url,{waitUntil:'domcontentloaded'});
  await page.waitForSelector(selector,{visible:true});
}
async function setCode(page,code){
  await page.waitForSelector(editor);
  await page.focus(editor);
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  const client=await page.createCDPSession();
  try{await client.send('Input.insertText',{text:code});}finally{await client.detach();}
}
async function visibleText(page,selector,text,timeout=25000){
  await page.waitForFunction((s,t)=>[...document.querySelectorAll(s)].some(e=>e.getClientRects().length&&e.textContent.includes(t)),{timeout},selector,text);
}
async function run(page, selector, text){
  await page.waitForFunction(s=>{const e=document.querySelector(s);return e&&!e.disabled;},{},runButton);
  await page.click(runButton);
  await visibleText(page,selector,text,120000);
  result.runs.push(text);
}
async function checkWidth(page){
  const measurements=await page.evaluate(()=>({viewport:innerWidth,page:document.documentElement.scrollWidth,
    title:document.querySelector('.shell-title strong')?.getBoundingClientRect().width}));
  assert.ok(measurements.page<=measurements.viewport+1,JSON.stringify(measurements));
  return measurements;
}
async function contrast(page,palette,theme){
  return page.evaluate(({palette,theme})=>{
    Object.assign(document.documentElement.dataset,{palette,theme});
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    function color(css){
      ctx.clearRect(0,0,1,1);ctx.fillStyle=css;ctx.fillRect(0,0,1,1);
      return [...ctx.getImageData(0,0,1,1).data];
    }
    function blend([r,g,b,a], background){
      return [r,g,b].map((c,i)=>c*a/255+background[i]*(1-a/255));
    }
    function light(rgb){
      return rgb.map(c=>c/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4)
        .reduce((sum,c,i)=>sum+c*[.2126,.7152,.0722][i],0);
    }
    return [...document.querySelectorAll('.workspace-source-modes button,.chapter-guidance summary,.chapter-clinic h3,.chapter-clinic p,.mini-web-address span,.mini-web-text')]
      .filter(e=>e.getClientRects().length>0).map(e=>{
        const chain=[];
        for(let p=e;p;p=p.parentElement)chain.unshift(p);
        const background=chain.reduce((base,p)=>blend(color(getComputedStyle(p).backgroundColor),base),[255,255,255]);
        const ink=blend(color(getComputedStyle(e).color),background);
        const values=[light(ink),light(background)].sort((a,b)=>b-a);
        return {label:e.textContent.trim().slice(0,22),ratio:(values[0]+.05)/(values[1]+.05)};
      });
  },{palette,theme});
}
async function showClinic(page){
  await page.click(clinic+' summary');
  assert.ok(await page.$eval(clinic,e=>e.open&&e.textContent.includes('改哪里')));
  await page.click(clinic+' summary');
}
async function showExercise(page){
  await page.click(launcher);
  await page.waitForSelector(exercise,{visible:true});
}
async function fileMap(dir,base=dir){
  const entries=await readdir(dir,{withFileTypes:true});
  const files={};
  for(const entry of entries){
    const path=join(dir,entry.name);
    if(entry.isDirectory())Object.assign(files,await fileMap(path,base));
    else files[relative(base,path).replaceAll('\\','/')]=await readFile(path,'utf8');
  }
  return files;
}
async function login(page){
  await open(page,publicApp+'/login','input[name=username]');
  await page.type('input[name=username]','batch2-fixture');
  await page.type('input[name=password]','Academy-QA-Student-27');
  const responsePromise=page.waitForResponse(response=>response.url().endsWith('/api/v1/auth/login')&&response.ok());
  await page.click('button[type=submit]');
  await responsePromise;
  await page.waitForFunction(()=>location.pathname!=='/login');
}

await mkdir(evidence,{recursive:true});
try{
  const page=await pageFor();
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.setViewport({width:1440,height:900});
  await open(page,local+workspace+'01'+task,editor);
  await setCode(page,'public class TaskServer { public static void main(String[] args) { System.out.println("BATCH2-控制台"); } }');
  await run(page,'.workspace-results [aria-label="实际控制台输出"]','BATCH2-控制台');
  await open(page,local+workspace+'02'+task,editor);
  await visibleText(page,'.browser-workspace .view-lines','BATCH2-控制台');
  const responseCode=`import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
public class TaskServer {
 public static void main(String[] args) throws Exception {
  var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 8080), 0);
  server.createContext("/api/tasks/", exchange -> {
   var bytes = "BATCH2-我写出的第一个网页".getBytes(StandardCharsets.UTF_8);
   exchange.getResponseHeaders().set("Content-Type", "text/plain; charset=utf-8");
   exchange.sendResponseHeaders(200, bytes.length);
   try (var out = exchange.getResponseBody()) { out.write(bytes); }
  });
  server.start();
 }
}`;
  await setCode(page,responseCode);
  await run(page,preview,'BATCH2-我写出的第一个网页');
  await page.$eval('.workspace-results .workspace-output', e=>e.scrollTop=e.querySelector('.mini-web-preview').offsetTop-e.offsetTop);
  await page.$eval(preview,e=>e.scrollIntoView({block:'nearest'}));
  await page.click('.workspace-results-mode');
  await shot(page,'http-text-1440-light');
  for(const palette of ['emerald','indigo','terracotta','ocean','graphite','forest','rose','amber','cupcake-synthwave']){
    for(const theme of ['light','dark']){
      const samples=await contrast(page,palette,theme);
      assert.ok(samples.length>=4,JSON.stringify(samples));
      const lowest=samples.sort((a,b)=>a.ratio-b.ratio)[0];
      assert.ok(lowest.ratio>=4.5,JSON.stringify({palette,theme,lowest}));
      result.contrasts.push({palette,theme,lowest,samples:samples.length});
    }
  }
  await page.evaluate(()=>Object.assign(document.documentElement.dataset,{palette:'emerald',theme:'light'}));
  await page.keyboard.press('Escape');
  await page.focus('.workspace-source-modes button:last-child');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.folder-project-workspace',{visible:true});
  await assert.doesNotReject(async()=>visibleText(page,'.practice-steps','绿色三角'));
  await shot(page,'idea-mode-1440-light');
  await clickText(page,'.workspace-source-modes button','网页直接写');
  await visibleText(page,'.browser-workspace .view-lines','BATCH2-我写出的第一个网页');
  await page.reload({waitUntil:'domcontentloaded'});
  await visibleText(page,'.browser-workspace .view-lines','BATCH2-我写出的第一个网页');
  await page.bringToFront();
  await page.browserContext().overridePermissions(local,['clipboard-read','clipboard-sanitized-write']);
  await page.click('.practice-steps .journey-task details summary');
  await clickText(page,'.practice-steps button','复制代码');
  await visibleText(page,'.copyable-code-tools','已复制');
  assert.match(await page.evaluate(()=>navigator.clipboard.readText()),/class TaskServer/);

  const jsonCode=responseCode.replace('var bytes = "BATCH2-我写出的第一个网页".getBytes(StandardCharsets.UTF_8);',[
    'var found = exchange.getRequestURI().getPath().equals("/api/tasks/1");',
    String.raw`var body = found ? "{\"id\":1,\"title\":\"BATCH2 任务卡\",\"completed\":\"false\"}" : "{\"message\":\"BATCH2 没有这条记录\"}";`,
    'var bytes = body.getBytes(StandardCharsets.UTF_8);',
  ].join('\n')).replace('text/plain; charset=utf-8','application/json; charset=utf-8').replace('sendResponseHeaders(200','sendResponseHeaders(found ? 200 : 404');
  await open(page,local+'/learn/http-json/1.1/run-server?tab=任务',editor);
  await setCode(page,jsonCode);
  await run(page,preview,'BATCH2 任务卡');
  await visibleText(page,preview+' s','BATCH2 任务卡');
  await visibleText(page,preview,'网页把非空字符串当成真');
  await clickText(page,preview+' button','GET /api/tasks/2');
  await visibleText(page,preview,'BATCH2 没有这条记录');
  await visibleText(page,preview,'HTTP 404');
  await page.click(preview+' summary');
  await visibleText(page,preview+' pre','BATCH2 没有这条记录');
  await page.click('.workspace-results-mode');
  await shot(page,'http-json-404-1440-light');
  await page.keyboard.press('Escape');
  const reopened=page.waitForResponse(response=>response.url().endsWith('/api/v1/browser-workspaces')&&response.ok());
  await open(page,local+workspace+'01'+task,editor);
  const current=(await (await reopened).json()).files.find(file=>file.path==='TaskServer.java');
  assert.match(current.content,/BATCH2 任务卡/);
  await visibleText(page,'.check-stale','旧快照');

  const stations=[
    ['request',async()=>{
      await clickText(page,exercise+' .embedded-practice-switch button','让三条请求走一遍');
      for(const handle of await page.$$(exercise+' [data-request]'))await handle.click();
      await visibleText(page,exercise,'3 / 3');
    }],
    ['json',async()=>{
      await page.click(exercise+' [data-line="4"]');
      await page.waitForSelector(exercise+' .ia-choices button',{visible:true});
    }],
    ['trace',async()=>{
      await page.focus(exercise+' [data-block]');
      await page.keyboard.press('Enter');
      await page.waitForSelector(exercise+' .ia-order-row',{visible:true});
    }],
  ];
  for(const [stage,practice] of stations){
    await open(page,local+'/learn/http-json/1.1/'+stage+'?tab=任务',launcher);
    await showClinic(page);
    await showExercise(page);
    await practice();
    await checkWidth(page);
    await shot(page,'http-'+stage+'-exercise');
    result.interactions.push(stage);
  }

  const fresh=await pageFor();
  for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
    await fresh.setViewport({width,height,isMobile:width===390,hasTouch:width===390});
    for(const theme of ['light','dark']){
      await open(fresh,local+workspace+'02'+task,editor);
      await fresh.evaluate(theme=>window.csAppearance.setTheme(theme),theme);
      assert.ok(await fresh.$eval('.workspace-source-modes [aria-pressed=true]',e=>e.textContent.includes('网页直接写')));
      await checkWidth(fresh);
      await fresh.waitForFunction(theme=>{
        const editor=document.querySelector('.browser-workspace .monaco-editor');
        return editor?.classList.contains(theme==='dark'?'vs-dark':'vs');
      },{},theme);
      await shot(fresh,'http-workspace-'+width+'-'+theme);
      await open(fresh,local+'/path','.shell-title strong');
      await fresh.evaluate(theme=>window.csAppearance.setTheme(theme),theme);
      const title=await fresh.$eval('.shell-title strong',e=>({text:e.textContent,scroll:e.scrollWidth,width:e.clientWidth}));
      assert.equal(title.text,'从零做网站');
      assert.ok(title.scroll<=title.width+1,JSON.stringify(title));
      await checkWidth(fresh);
      if(width===390)await shot(fresh,'path-title-390-'+theme);
      result.viewports.push({width,height,theme});
    }
  }
  await open(fresh,local+workspace+'02'+task,editor);
  await setCode(fresh,responseCode);
  await run(fresh,preview,'BATCH2-我写出的第一个网页');
  assert.equal(await fresh.$eval('.guided-coding-layout',e=>e.dataset.workspaceView),'report');
  await shot(fresh,'http-text-390-mobile');
  await fresh.close();

  const account=await pageFor();
  await account.setViewport({width:1440,height:900});
  await login(account);
  for(const lesson of ['01','02']){
    await open(account,publicApp+workspace+lesson+task,editor);
    await account.waitForFunction(s=>!document.querySelector(s)?.disabled,{},runButton);
  }
  result.publicDefaults=true;
  const interactions=[
    ['boot-start',async()=>{
      for(const hotspot of await account.$$(exercise+' .ia-hotspot'))await hotspot.click();
      await visibleText(account,exercise,'3 / 3');
    }],
    ['boot-http',async()=>{
      for(const chip of ['@PathVariable','@RequestParam','@RequestBody'])await account.click(exercise+' [data-chip="'+chip+'"]');
      await clickText(account,exercise+' .embedded-exercise > button','检查这一步');
      await visibleText(account,exercise,'Java 来自查询参数');
    }],
    ['boot-layers',async()=>{
      await account.click(exercise+' [data-choice=repo]');
      await clickText(account,exercise+' .embedded-exercise > button','检查这一步');
      await visibleText(account,exercise,'Spring 先按构造器依赖');
    }],
    ['boot-jdbc',async()=>{
      await account.click(exercise+' [data-line="2"]');
      await account.click(exercise+' [data-choice=parameter]');
      await clickText(account,exercise+' .embedded-exercise > button','检查这一步');
      await visibleText(account,exercise,'把 SQL 写成固定模板');
    }],
  ];
  for(const [stage,practice] of interactions){
    await open(account,publicApp+boot+stage+'?tab=任务',launcher);
    await showClinic(account);
    await showExercise(account);
    await practice();
    await checkWidth(account);
    await shot(account,stage+'-exercise-1440');
    result.interactions.push(stage);
  }
  await open(account,publicApp+boot+'boot-start?tab=任务',editor);
  const files=await fileMap(join(packs,'boot-foundations/1.0.0/boot-start/reference'));
  const code=Object.entries(files).find(([path])=>path.endsWith('HealthController.java'));
  await clickText(account,'.workspace-files button','＋ Java文件');
  await account.waitForSelector('.workspace-new-file input',{visible:true});
  await account.type('.workspace-new-file input','HealthController');
  await account.keyboard.press('Enter');
  await visibleText(account,'.workspace-files','HealthController.java');
  await setCode(account,code[1]);
  await run(account,preview,'GET /api/health');
  await visibleText(account,preview,'HTTP 200');
  await account.click('.workspace-results-mode');
  await shot(account,'boot-health-1440-light');
  await page.bringToFront();
  assert.deepEqual(errors,[]);
  result.complete=true;
} catch(error){
  result.failure=error.message;
  throw error;
} finally {
  await browser.close();
  await writeFile(join(evidence,'browser-results.json'),JSON.stringify(result,null,2)+'\n');
}
