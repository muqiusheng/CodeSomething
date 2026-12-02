import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {execFile,spawn} from 'node:child_process';
import {cp,mkdtemp,mkdir,readFile,readdir,rm,stat,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {basename,dirname,join,relative,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {contentDepth} from './content-depth-stage-1.mjs';

const exec=promisify(execFile);
const system=fileURLToPath(new URL('../../../../',import.meta.url));
const frontend=join(system,'frontend');
const depth=process.argv.includes('--content-depth-stage-1');
const output=join(system,'docs/acceptance',depth?'content-depth-stage-1':'task-website');
const build=depth?'content-depth-stage-1-build':'task-website-qa-build';
const root=resolve(tmpdir());
const scratch=await mkdtemp(join(root,'maqibu-task-website-'));
const data=join(scratch,'platform');
const sample=join(scratch,'task-project');
const mysql='cs-task-website-'+randomUUID().slice(0,8);
const password=randomUUID();
const backend='http://127.0.0.1:5488',app='http://127.0.0.1:5478';
const workshop='/projects/task-manager?tab=website';
const javaHome=process.env.CS_JAVA_HOME||'C:/Program Files (x86)/jdk/jdk21';
const java=join(javaHome,'bin/java.exe');
const mavenHome=process.env.CS_MAVEN_HOME||'D:/Download/apache-maven-3.9.14';
const puppeteer=createRequire(import.meta.url)(process.env.CS_PUPPETEER_CORE||
 'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core');
const children=[];
const result={viewports:[],modals:[],runs:[]};
const editor='.browser-workspace .monaco-editor textarea';
const preview='.workspace-results .mini-web-preview';
const capability='.website-milestones li:nth-child(5)';
const route=(stage,course='task-manager')=>'/learn/'+course+'/1.0/'+stage;
const reference=(course,stage)=>join(system,'course-packs',course,'1.0.0',stage,'reference');
const pause=ms=>new Promise(done=>setTimeout(done,ms));
let browser,containerStarted=false;

function start(command,args,cwd,env){
 const child=spawn(command,args,{cwd,env:{...process.env,...env},windowsHide:true,stdio:['ignore','pipe','pipe']});
 children.push(child);
 child.output='';
 for(const stream of [child.stdout,child.stderr])stream.on('data',data=>{child.output=(child.output+data).slice(-5000)});
 return child;
}
async function stop(child){
 if(child.exitCode!==null||child.signalCode!==null)return;
 await new Promise(done=>{child.once('exit',done);if(!child.kill())done()});
}
async function ready(url,child){
 for(let i=0;i<240;i++){
  if(child.exitCode!==null)break;
  if(await fetch(url).then(r=>r.ok).catch(()=>false))return;
  await pause(250);
 }
 throw Error('Service unavailable: '+url+' '+child.output);
}
async function api(path,body,token){
 const response=await fetch(backend+'/api/v1'+path,{
  method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token&&{Authorization:'Bearer '+token})},
  body:body===undefined?undefined:JSON.stringify(body),
 });
 const value=await response.json();
 assert.ok(response.ok,path+' '+response.status+' '+JSON.stringify(value));
 return value;
}
async function click(page,selector){
 await page.waitForSelector(selector,{visible:true});
 await page.click(selector);
}
async function visibleText(page,selector,content,timeout=24000){
 try{await page.waitForFunction((selector,content)=>Array.from(document.querySelectorAll(selector))
  .some(el=>el.getClientRects().length&&el.textContent.includes(content)),{timeout},selector,content)}catch(error){
  const found=await page.$$eval(selector,nodes=>nodes.map(node=>node.textContent));
  throw Error(selector+' should contain '+content+'; found '+JSON.stringify(found),{cause:error});
 }
}
async function byText(page,selector,content){
 await visibleText(page,selector,content);
 for(const node of await page.$$(selector)){
  if(await node.evaluate((e,value)=>e.getClientRects().length&&e.textContent.trim()===value,content)){
   await node.click();return;
  }
 }
 throw Error('Missing control '+content);
}
async function screenshot(page,name){
 await page.screenshot({path:join(output,name+'.png')});
}
async function open(page,path,selector){
 await page.goto(app+path,{waitUntil:'domcontentloaded'});
 if(!selector)return;
 try{await page.waitForSelector(selector,{visible:true})}catch(error){
  const current=await page.evaluate(()=>document.body.innerText.slice(0,1200));
  throw Error(path+' missing '+selector+'; page shows '+current,{cause:error});
 }
}
async function theme(page,mode){await page.evaluate(mode=>window.csAppearance.setTheme(mode),mode)}
async function geometry(page){return page.evaluate(()=>({page:document.documentElement.scrollWidth,width:innerWidth}))}

async function exercise(page,stage,width,mode){
 const dialog='.workshop-exercise-modal';
 await click(page,'.embedded-practice-launch');
 await page.waitForSelector(dialog,{visible:true});
 const box=await page.$eval(dialog,el=>({width:Math.round(el.getBoundingClientRect().width),overflow:el.scrollWidth-el.clientWidth}));
 assert.equal(box.width,Math.min(width-24,820),JSON.stringify(box));
 assert.ok(box.overflow<=1,stage+" "+JSON.stringify(box));
 if(stage==='boot-start'){
  const code=await page.$eval(dialog+' .ia-anatomy-comparison .ia-code-scroll',scroll=>{
   const last=scroll.querySelector('.ia-line:last-child');
   const content=last.getBoundingClientRect();
   return {padding:scroll.getBoundingClientRect().bottom-content.bottom,remaining:Math.min(innerHeight,scroll.closest('.workshop-exercise-modal').getBoundingClientRect().bottom)-content.bottom,scroll:scroll.scrollHeight-scroll.clientHeight};
  });
  assert.ok(code.padding>=6&&code.remaining>=8&&code.scroll<=1,JSON.stringify(code));
  result.bootCode=code;
 }
 const steps=await page.$$(dialog+' .embedded-practice-switch button');
 if(steps.length>1){await steps[1].click();await steps[0].click()}
 await screenshot(page,'modal-'+stage+'-'+width+'-'+mode);
 await page.keyboard.press('Escape');
 await page.waitForFunction(()=>!document.querySelector('.workshop-exercise-modal'));
 assert.ok(await page.evaluate(()=>document.activeElement.matches('.embedded-practice-launch')));
 result.modals.push({stage,viewport:width,mode,...box});
}

async function readProject(directory){
 const files={};
 for(const entry of await readdir(directory,{recursive:true,withFileTypes:true})){
  if(!entry.isFile())continue;
  const file=join(entry.parentPath,entry.name);
  const name=relative(directory,file).replaceAll('\\','/');
  if(name==='pom.xml'||name==='RUN.md'||name.startsWith('src/'))files[name]=await readFile(file,'utf8');
 }
 return files;
}

async function runStage(page,course,stage,verify,{mutant=false,complete=false}={}){
 const context={courseId:course,courseVersion:'1.0.0',stageId:stage};
 const clientKey=await page.evaluate(course=>{
  const key='cs-browser-project-'+course+'-1.0.0-key';
  let id=localStorage.getItem(key);
  if(!id){id=crypto.randomUUID();localStorage.setItem(key,id)}
  return id;
 },course);
 const opened=await api('/browser-workspaces',{...context,clientKey});
 const files=await readProject(reference(course,stage));
 if(mutant){
  const filename=Object.keys(files).find(name=>name.endsWith('/TaskController.java'));
  const before=files[filename];
  files[filename]=before.replace('return service.get(resource,id);','throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.NOT_FOUND,"验收用失败响应");');
  assert.notEqual(files[filename],before);
 }
 const saved=await api('/browser-workspaces/'+opened.id+'/draft',{expectedRevision:opened.revision,files},opened.token);
 await open(page,route(stage,course),editor);
 const run='.workspace-primary-actions > button.primary';
 await page.waitForFunction(selector=>Array.from(document.querySelectorAll(selector)).some(e=>!e.disabled&&/运行/.test(e.textContent)),{},run);
 const posted=page.waitForResponse(r=>r.url().endsWith('/api/v1/check-jobs')&&r.request().method()==='POST',{timeout:30000});
 await click(page,run);
 const queued=await (await posted).json();
 assert.ok(queued.id,JSON.stringify(queued));
 let job=queued;
 for(let attempt=0;attempt<540&&['queued','running','cancelling'].includes(job.status);attempt++){
  await pause(500);
  job=await api('/jobs/'+queued.id,undefined,opened.token);
 }
 assert.equal(job.status,mutant?'business_error':'passed',stage+' '+JSON.stringify(job));
 assert.equal(job.report.snapshotDigest,saved.digest);
 await page.waitForSelector(preview,{visible:true});
 await verify();
 assert.equal(await page.$('.workspace-results[data-floating]'),null);
 assert.ok(await page.$eval(preview,e=>!!e.closest('.browser-workspace')));
 await page.$eval(preview,e=>e.scrollIntoView({block:'start'}));
 await screenshot(page,'run-'+stage+(mutant?'-failure':''));
 if(complete)assert.equal((await api('/understanding-attempts/complete-code',{jobId:job.id},opened.token)).passed,true);
 result.runs.push({stage,status:job.status,assertions:job.report.assertions.length,recorded:complete});
 console.log(stage,job.status);
}

function seedPrerequisites(){
 const code=[
  'import datetime, sqlite3, sys',
  'db=sqlite3.connect(sys.argv[1])',
  'now=datetime.datetime.now(datetime.timezone.utc).isoformat()',
  'for course,version,stage in [("http-json-basics","1.1.0","run-server"),("http-json-basics","1.1.0","fix-response"),("http-json-basics","1.1.0","transfer"),("boot-foundations","1.0.0","boot-jdbc")]:',
  ' db.execute("INSERT INTO stage_completions VALUES(?,?,?,?,?,?,NULL,?,?,?)",("fixture-"+stage,course,version,stage,"fixture","fixture","fixture","fixture",now))',
  'db.execute("INSERT INTO sql_completions VALUES(?,?,?,?,NULL,?,?,?)",("fixture-sql","1.0.0","sql-transfer","fixture","fixture","fixture",now))',
  'db.commit()',
 ].join('\n');
 return exec('python',['-c',code,join(data,'codesomething.db')]);
}

async function install(clipboard){
 await cp(reference('task-manager','a-pagination'),sample,{recursive:true});
 const resources=join(sample,'src/main/resources/static');
 await mkdir(resources,{recursive:true});
 await writeFile(join(resources,'index.html'),clipboard,'utf8');
 const mavenBoot=(await readdir(join(mavenHome,'boot'))).find(name=>/^plexus-classworlds-.*\.jar$/.test(name));
 await exec(java,[
  '-Dmaven.home='+mavenHome,'-Dclassworlds.conf='+join(mavenHome,'bin/m2.conf'),'-Dmaven.multiModuleProjectDirectory='+sample,
  '-cp',join(mavenHome,'boot',mavenBoot),'org.codehaus.plexus.classworlds.launcher.Launcher',
  '-B','-ntp','-o','-s',join(system,'tooling/maven-settings.xml'),'-Dmaven.repo.local='+join(system,'runtime/maven-repository'),'-DskipTests','package',
 ],{cwd:sample,timeout:150000,windowsHide:true});

 await exec('docker',['run','-d','--pull=never','--name',mysql,'--label','codesomething.task-website-qa=1',
  '-p','127.0.0.1::3306','-e','MYSQL_ROOT_PASSWORD='+password,'-e','MYSQL_DATABASE=cs_lab',
  '-e','MYSQL_USER=learner','-e','MYSQL_PASSWORD='+password,'mysql:8.4'],{windowsHide:true});
 containerStarted=true;
 const sql='CREATE TABLE tasks(id BIGINT PRIMARY KEY AUTO_INCREMENT,title VARCHAR(100) NOT NULL,completed BOOLEAN NOT NULL);'
  +"INSERT INTO tasks(title,completed) VALUES('学习 HTTP',false),('复习 SQL',true),('练习 JDBC',false),('阅读 Java',true),('完成项目',false);";
 let started=false;
 for(let i=0;i<120;i++){
  try{
   const process=await exec('docker',['exec',mysql,'cat','/proc/1/comm'],{windowsHide:true});
   if(process.stdout.trim()==='mysqld'){
    await exec('docker',['exec','-e','MYSQL_PWD='+password,mysql,'mysql','-uroot','--default-character-set=utf8mb4','cs_lab','-e',sql],{windowsHide:true});
    started=true;break;
   }
  }catch{}
  await pause(500);
 }
 assert.ok(started,'MySQL did not start or seed');
 const {stdout}=await exec('docker',['port',mysql,'3306/tcp'],{windowsHide:true});
 const port=stdout.trim().match(/^127\.0\.0\.1:(\d+)$/)?.[1];
 assert.ok(port,stdout);
 return {
  SPRING_DATASOURCE_URL:'jdbc:mysql://127.0.0.1:'+port+'/cs_lab?useSSL=false&allowPublicKeyRetrieval=true&characterEncoding=UTF-8',
  SPRING_DATASOURCE_USERNAME:'learner',SPRING_DATASOURCE_PASSWORD:password,
 };
}

async function checkWebsite(page,clipboard){
 const env=await install(clipboard);
 async function serve(){
  const child=start(java,['-jar','target/boot-lab.jar','--server.address=127.0.0.1','--server.port=8080'],sample,env);
  await ready('http://127.0.0.1:8080/api/health',child);
  return child;
 }
 let server=await serve();
 await page.goto('http://localhost:8080/index.html',{waitUntil:'domcontentloaded'});
 await visibleText(page,'#tasks','学习 HTTP');
 if(depth){
  for(const [width,height] of [[1440,900],[980,900],[390,844]]){
   await page.setViewport({width,height,isMobile:width===390,hasTouch:width===390});
   for(const mode of ['light','dark']){
    await page.emulateMediaFeatures([{name:'prefers-color-scheme',value:mode},{name:'prefers-reduced-motion',value:'reduce'}]);
    assert.ok((await geometry(page)).page<=width+1);
    assert.ok(await page.$eval('main',el=>parseFloat(getComputedStyle(el).borderRadius)>=12));
    await screenshot(page,'real-website-'+width+'-'+mode);
   }
  }
  await page.setViewport({width:1440,height:900});
  await page.emulateMediaFeatures([{name:'prefers-color-scheme',value:'light'}]);
 }
 const observed=[];
 page.on('response',response=>{
  const url=new URL(response.url());
  if(url.pathname.startsWith('/api/tasks'))observed.push([response.request().method(),url.pathname+url.search,response.status()]);
 });
 await visibleText(page,'#page-info','共 5 条');
 await page.type('#title','我的联调任务');
 await click(page,'#add-form button');
 await visibleText(page,'#tasks','我的联调任务');
 await visibleText(page,'#page-info','第 2 / 2 页');
 await screenshot(page,'real-website-created');
 await stop(server);
 server=await serve();
 await page.reload({waitUntil:'domcontentloaded'});
 await visibleText(page,'#page-info','第 1 / 2 页');
 await click(page,'#next');
 await visibleText(page,'#tasks','我的联调任务');
 await click(page,'#tasks input[type=checkbox]');
 await visibleText(page,'#feedback','任务已更新');
 assert.equal(await page.$eval('#tasks input[type=checkbox]',e=>e.checked),true);
 page.once('dialog',dialog=>void dialog.accept('联调任务已改名'));
 await click(page,'#tasks button[aria-label^=修改]');
 await visibleText(page,'#tasks','联调任务已改名');
 await page.select('#filter','true');
 await visibleText(page,'#page-info','共 3 条');
 await visibleText(page,'#tasks','联调任务已改名');
 await screenshot(page,'real-website-filtered');
 const id=await page.$$eval('#tasks li',rows=>rows.find(row=>row.textContent.includes('联调任务已改名')).querySelector('button[aria-label^=删除]').getAttribute('aria-label').match(/\d+$/)[0]);
 if(depth){
  await page.type('#task-id',id);
  await click(page,'#lookup-form button');
  await visibleText(page,'#feedback','联调任务已改名');
  await page.$eval('#task-id',el=>{el.value='';});
 }
 page.once('dialog',dialog=>void dialog.accept());
 await click(page,'#tasks button[aria-label="删除任务 '+id+'"]');
 await visibleText(page,'#feedback','任务已删除');
 await visibleText(page,'#page-info','共 2 条');
 assert.doesNotMatch(await page.$eval('#tasks',e=>e.textContent),/联调任务已改名/);
 await click(page,'#add-form button');
 await visibleText(page,'#error','HTTP 400');
 await screenshot(page,'real-website-validation');
 await page.type('#task-id',id);
 await click(page,'#lookup-form button');
 await visibleText(page,'#error','HTTP 404');
 if(depth)await screenshot(page,'real-website-not-found');
 for(const [method,status] of [['POST',201],['PUT',200],['DELETE',204]])
  assert.ok(observed.some(row=>row[0]===method&&row[2]===status));
 assert.ok(observed.some(row=>row[0]==='GET'&&row[1].includes('completed=true')&&row[2]===200));
 result.website=observed;
 result.restartPersisted=true;
}

try{
 await mkdir(data,{recursive:true});
 await mkdir(output,{recursive:true});
 const apiServer=start(java,['-jar',join(system,'runtime',build,'codesomething-backend-0.12.0.jar'),'--server.address=127.0.0.1'],system,{
  JAVA_HOME:javaHome,PATH:join(javaHome,'bin')+';'+process.env.PATH,
  CS_PUBLIC:'false',CS_DATA_DIRECTORY:data,CS_BACKEND_PORT:'5488',CS_FRONTEND_ORIGIN:app,
  CS_RUNNER_MODE:'local_first',CS_CHECK_TIMEOUT_SECONDS:'180',
 });
 const ui=start(process.execPath,['node_modules/vite/bin/vite.js',...(depth?['preview']:[]),'--host','127.0.0.1','--port','5478','--strictPort'],frontend,{CS_BACKEND_URL:backend});
 await ready(backend+'/api/v1/health',apiServer);
 await ready(app+'/api/v1/auth/config',ui);
 await seedPrerequisites();
 browser=await puppeteer.launch({executablePath:process.env.CS_CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 result.browser=await browser.version();
 await browser.defaultBrowserContext().overridePermissions(app,['clipboard-read','clipboard-sanitized-write']);
 const page=await browser.newPage();
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 if(depth){
  await contentDepth({browser,app,workshop,open,click,visibleText,byText,screenshot,theme,geometry,result});
  await open(page,workshop,'.task-website');
  await page.bringToFront();
  await click(page,'.task-website-template button');
  await visibleText(page,'.task-website-template [role=status]','已复制');
  const clipboard=await page.evaluate(()=>navigator.clipboard.readText());
  const original=await readFile(join(frontend,'src/features/learning/boot/task-website-template.html'),'utf8');
  assert.equal(clipboard.replaceAll('\r\n','\n'),original.replaceAll('\r\n','\n'));
  await page.setViewport({width:1440,height:900});
  await checkWebsite(page,clipboard);
  result.complete=true;
 }else{
 for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
  await page.setViewport({width,height,isMobile:width===390,hasTouch:width===390});
  for(const mode of ['light','dark']){
   await open(page,route('a-read'),'.workshop-notes');
   await theme(page,mode);
   await visibleText(page,'.workshop-notes','关键代码提示');
   const ratio=await page.$eval('.workshop-layout',el=>el.querySelector('.workspace-task-pane').getBoundingClientRect().width/el.clientWidth);
   const size=await geometry(page);
   assert.ok(size.page<=size.width+1,JSON.stringify(size));
   if(width>=1024)assert.ok(ratio>.39&&ratio<.45,JSON.stringify({width,ratio}));
   if(width>=1024)await page.waitForSelector(editor,{visible:true});
   await screenshot(page,'workspace-'+width+'-'+mode);
   if(width===390)await click(page,'.workspace-view-switch button:nth-child(2)');
   await click(page,'.workspace-toolbar .workspace-source-modes button:last-child');
   await click(page,'.folder-workspace-toolbar .workspace-source-modes button:first-child');
   await page.waitForSelector(editor,{visible:true});
   for(const stage of ['a-create','a-validation','a-pagination']){
    await open(page,route(stage),'.workshop-notes');
    await exercise(page,stage,width,mode);
   }
   await open(page,workshop,'.task-website');
   assert.ok((await geometry(page)).page<=width+1);
   await screenshot(page,'workshop-'+width+'-'+mode);
   result.viewports.push({width,height,mode,ratio});
  }
 }
 await page.setViewport({width:1440,height:900});
 await theme(page,'light');
 await open(page,route('boot-start','boot-foundations'),'.workshop-notes');
 await exercise(page,'boot-start',1440,'light');
 await open(page,route('a-update-delete'),'.workshop-notes');
 await exercise(page,'a-update-delete',1440,'light');
 await open(page,'/projects/task-manager','.task-website-entry');
 await click(page,'.task-website-entry a');
 await page.waitForSelector('.task-website');
 await click(page,'.task-website-heading a.button');
 await page.waitForSelector('.folder-workspace-toolbar .workspace-source-modes button:last-child[aria-pressed=true]');
 await byText(page,'.folder-workspace-toolbar .workspace-source-modes button','网页直接写');
 await page.waitForSelector(editor,{visible:true});
 await open(page,workshop,'.task-website');
 await page.bringToFront();
 await click(page,'.task-website-template button');
 await visibleText(page,'.task-website-template [role=status]','已复制');
 const clipboard=await page.evaluate(()=>navigator.clipboard.readText());
 const original=await readFile(join(frontend,'src/features/learning/boot/task-website-template.html'),'utf8');
 assert.equal(clipboard.replaceAll('\r\n','\n'),original.replaceAll('\r\n','\n'));
 await click(page,'.task-website-step:nth-of-type(2) summary');
 await visibleText(page,'.task-website-step:nth-of-type(2) dl','相对地址');
 await click(page,'.task-website-checks label:first-child span');
 await page.reload({waitUntil:'domcontentloaded'});
 await visibleText(page,'.task-website-progress','1/4');
 await open(page,'/path','.website-evidence');
 await page.click('.website-evidence summary');
 await visibleText(page,capability,'接口待通过（平台） · 本机网页自查 1/4');
 assert.equal(await page.$eval(capability,e=>e.dataset.state),'进行中');
 await screenshot(page,'capability-pending');
 const samplePage=await browser.newPage();
 await samplePage.setViewport({width:1440,height:900});
 await checkWebsite(samplePage,clipboard);
 await samplePage.close();

 const check=(label,content)=>async()=>{
  await byText(page,preview+' .experience-requests button',label);
  await visibleText(page,preview,content);
 };
 await runStage(page,'task-manager','a-read',check('读取单条与JSON类型','验收用失败响应'),{mutant:true});
 for(const [stage,label,content] of [
  ['a-read','列表','学习 HTTP'],
  ['a-create','新增与生成键','HTTP 201'],
  ['a-update-delete','删除204空体','操作成功'],
  ['a-validation','空白标题','请检查输入'],
  ['a-pagination','筛选稳定分页第1页','筛选结果共 3 条'],
  ['a-transfer','连续生成不同编号','已收藏'],
 ]){
  await runStage(page,'task-manager',stage,check(label,content),{complete:true});
 }
 await runStage(page,'boot-foundations','boot-http',async()=>{
  for(const label of ['拒绝错误类型','拒绝缺字段']){
   await byText(page,preview+' .experience-requests button',label);
   await visibleText(page,preview,'HTTP 400');
  }
  const labels=await page.$$eval(preview+' .experience-requests button',nodes=>nodes.map(el=>el.textContent));
  assert.equal(labels.length,new Set(labels).size);
 });
 await open(page,workshop,'.task-website-checks');
 assert.equal(await page.$$eval('.task-website-checks input:checked',nodes=>nodes.length),1);
 for(const box of await page.$$('.task-website-checks input:not(:checked)')){
  await box.focus();await page.keyboard.press('Space');
 }
 await page.reload({waitUntil:'domcontentloaded'});
 await visibleText(page,'.task-website-progress','4/4');
 await page.$eval('.task-website-checks',e=>e.scrollIntoView({block:'start'}));
 await screenshot(page,'workshop-self-check');
 await click(page,'.task-website-checks a');
 await visibleText(page,capability,'接口已通过（平台） · 本机网页联调已自查 4/4');
 assert.equal(await page.$eval(capability,e=>e.dataset.state),'已点亮');
 await page.$eval(capability,e=>e.scrollIntoView({block:'center'}));
 await screenshot(page,'capability-verified');
 for(const [path,needle] of [
  ['/projects/collaboration','协作'],['/projects/tlias','Tlias'],['/projects/independent','作品'],
  ['/school','实验'],['/bookmarks','收藏'],['/feedback','留言'],
 ]){
  await open(page,path);
  await visibleText(page,'#main',needle);
 }
 result.complete=true;
 }
}catch(error){
 result.failure=error.stack;
 throw error;
}finally{
 await browser?.close();
 await Promise.all(children.map(stop));
 if(containerStarted){
  const {stdout}=await exec('docker',['inspect','--format','{{index .Config.Labels "codesomething.task-website-qa"}}',mysql]);
  assert.equal(stdout.trim(),'1');
  await exec('docker',['rm','-fv',mysql]);
 }
 const files=await readdir(scratch,{recursive:true,withFileTypes:true});
 let bytes=0;
 for(const entry of files.filter(entry=>entry.isFile()))bytes+=(await stat(join(entry.parentPath,entry.name))).size;
 result.temporary={path:scratch,bytes,mysql:containerStarted?mysql:undefined};
 await writeFile(join(output,'results.json'),JSON.stringify(result,null,2)+'\n');
 assert.equal(dirname(scratch),root);
 assert.ok(basename(scratch).startsWith('maqibu-task-website-'));
 console.log('Cleaning '+scratch+' ('+bytes+' bytes)');
 await rm(scratch,{recursive:true,force:true,maxRetries:5,retryDelay:250});
 result.cleaned=true;
 await writeFile(join(output,'results.json'),JSON.stringify(result,null,2)+'\n');
}
