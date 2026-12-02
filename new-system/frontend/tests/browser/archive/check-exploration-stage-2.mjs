import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';

const base=process.env.CS_EXPLORATION_URL||'http://127.0.0.1:5779';
const useRunner=process.env.CS_EXPLORATION_RUNNER==='true';
const output=process.env.CS_EXPLORATION_OUTPUT||'new-system/docs/acceptance/exploration-stage-2';
const driver=process.env.CS_PUPPETEER_CORE||'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const {launch}=createRequire(import.meta.url)(driver);
const browser=await launch({executablePath:process.env.CS_CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage();
const errors=[];
const verified=[];
await mkdir(output,{recursive:true});
await page.setViewport({width:1440,height:1000});
await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
page.on('pageerror',error=>errors.push(error.message));
page.setDefaultTimeout(16000);

async function open(route,selector){
 await page.goto(base+route,{waitUntil:'domcontentloaded'});
 await page.waitForSelector(selector,{visible:true});
}
async function theme(value){await page.evaluate(value=>window.csAppearance.setTheme(value),value);}
async function shot(name,fullPage=false){await page.screenshot({path:join(output,name+'.png'),fullPage});}
async function overflow(){assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
async function press(selector,label){
 const handle=await page.waitForFunction((selector,label)=>Array.from(document.querySelectorAll(selector)).find(item=>item.textContent.trim()===label),{},selector,label);
 await handle.asElement().click();
}
async function fill(selector,value){
 await page.$eval(selector,(element,value)=>{
  const proto=element instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto,'value').set.call(element,value);
  element.dispatchEvent(new Event('input',{bubbles:true}));
 },value);
}
async function checkRun(){
 await page.click('.web-basics-actions .primary');
 await page.waitForFunction(()=>Boolean(document.querySelector('.web-basics-feedback[data-status]')));
 assert.equal(await page.$eval('.web-basics-feedback',element=>element.dataset.status),'passed',
  await page.$eval('.web-basics-feedback',element=>element.textContent));
}

const html='<main class="card">\n<h1>小周的待办清单</h1><label for="title">今天要做什么</label>\n<input id="title"><button id="add">添加</button><ul id="tasks"></ul>\n</main>';
const css='.card { max-width: 340px; margin-inline: auto; padding: 20px; border: 1px solid #64748b; border-radius: 12px; } button { background: #315d9b; color: white; }';
const clickCode=`const title=document.querySelector('#title');
const add=document.querySelector('#add');
add.addEventListener('click',()=>{const text=title.value.trim();if(text)appendTask(text);title.value='';});
onTaskToggle((row,checkbox)=>{row.style.textDecoration=checkbox.checked?'line-through':'none';});`;
const fetchCode=`const load=document.querySelector('#load');
load.addEventListener('click',async()=>{const response=await fetch('/api/tasks');
if(!response.ok){showError('找不到任务：'+response.status);return;}
renderTasks(await response.json());});`;

try{
 await open('/path','.website-stage');
 assert.deepEqual(await page.$$eval('.website-stage-grid',lists=>lists.map(list=>list.children.length)),[3,4,3]);
 assert.equal(await page.$eval('.website-stage-card a.button',link=>link.pathname),'/learn/web-basics');
 if(!(await fetch(base+'/api/v1/portfolio').then(response=>response.json())).length){
  assert.equal(await page.$eval('.website-start .primary',link=>link.pathname),'/learn/web-basics');
 }
 assert.deepEqual(await page.$$eval('.website-stage-card',cards=>cards.map(card=>card.querySelectorAll('a.button').length)),Array(10).fill(1));
 assert.equal(await page.$('.website-recipe-details[open]'),null);
 for(const mode of ['light','dark']){await theme(mode);await overflow();await shot('path-'+mode,true);}
 verified.push('3 stages, Web Basics first, one action per card, elective recipe collapsed');

 await page.click('.website-stage-card a.button');
 await page.waitForSelector('#web-basics-code');
 for(const [index,source] of [html,css,clickCode,fetchCode].entries()){
  await fill('#web-basics-code',source);
  await checkRun();
  const iframe=await page.$('.web-basics-frame iframe');
  const preview=await iframe.contentFrame();
  assert.equal(await preview.$eval('h1',element=>element.textContent),'小周的待办清单');
  if(index<3)await press('.web-basics-actions button','下一关');
 }
 await page.select('.web-basics-output select','missing');
 await checkRun();
 await page.select('.web-basics-output select','ok');
 await checkRun();
 for(const mode of ['light','dark']){await theme(mode);await overflow();await shot('web-basics-'+mode);}
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForSelector('#web-basics-code');
 assert.equal(await page.$eval('#web-basics-code',textarea=>textarea.value),fetchCode);
 await press('.web-basics-actions button','恢复默认模板');
 assert.notEqual(await page.$eval('#web-basics-code',textarea=>textarea.value),fetchCode);
 await page.click('.web-basics-actions a');
 await page.waitForSelector('.task-website-template .copyable-code');
 const source=await page.$eval('[aria-label="我的 index.html"]',element=>element.textContent);
 assert.ok(source.includes('小周的待办清单')&&source.includes(css)&&source.includes("fetch("));
 for(const [feature,expected] of [['read','disabled'],['create',"method: 'POST'"],['full',"byId('previous')"]]){
  await page.select('.task-website-template select',feature);
  await page.waitForSelector('[data-website-feature='+feature+']');
  const value=await page.$eval('[aria-label="我的 index.html"]',element=>element.textContent);
  assert.ok(value.includes('小周的待办清单')&&value.includes(expected));
 }
 await theme('light');
 await shot('website-bridge-light',true);
 const personalPage=await browser.newPage();
 personalPage.setDefaultTimeout(10000);
 const data=[{id:1,title:'数据库中已有的条目',completed:false}];
 const traffic=[];
 let personalHtml='';
 await personalPage.setRequestInterception(true);
 personalPage.on('pageerror',error=>errors.push(error.message));
 personalPage.on('request',request=>{
  const url=new URL(request.url());
  if(url.pathname==='/qa-personal-bridge')return request.respond({status:200,contentType:'text/html',body:personalHtml});
  if(!url.pathname.startsWith('/api/tasks'))return request.respond({status:404});
  traffic.push(request.method());
  const method=request.method();
  if(method==='POST')data.push({...JSON.parse(request.postData()),id:2});
  if(method==='PUT')Object.assign(data[0],JSON.parse(request.postData()));
  if(method==='DELETE'){data.shift();return request.respond({status:204});}
  const rows=url.searchParams.has('page')?{items:data,total:data.length,page:0,size:5}:data;
  return request.respond({status:method==='POST'?201:200,contentType:'application/json',body:JSON.stringify(rows)});
 });
 for(const feature of ['read','create','full']){
  await page.select('.task-website-template select',feature);
  await page.waitForSelector('[data-website-feature='+feature+']');
  personalHtml=await page.$eval('[aria-label="我的 index.html"]',element=>element.textContent);
  await personalPage.goto(base+'/qa-personal-bridge',{waitUntil:'domcontentloaded'});
  await personalPage.waitForFunction(()=>document.querySelector('#tasks').textContent.includes('数据库中已有的条目'));
  assert.equal(await personalPage.$eval('h1',element=>element.textContent),'小周的待办清单');
  if(feature==='read')assert.ok(await personalPage.$eval('#add',button=>button.disabled));
  if(feature==='create'){
   await personalPage.type('#title','Browser-added task');
   await personalPage.click('#add');
   await personalPage.waitForFunction(()=>document.querySelector('#tasks').textContent.includes('Browser-added task'));
  }
  if(feature==='full'){
   await personalPage.click('#tasks input[type=checkbox]');
   await personalPage.waitForFunction(()=>document.querySelector('#tasks input').checked);
   assert.match(await personalPage.$eval('#page-info',element=>element.textContent),/共 2 条/);
   personalPage.once('dialog',dialog=>void dialog.accept());
   await personalPage.click('[aria-label="删除任务 1"]');
   await personalPage.waitForFunction(()=>!document.querySelector('#tasks').textContent.includes('数据库中已有的条目'));
  }
 }
 await personalPage.close();
 assert.ok(['GET','POST','PUT','DELETE'].every(method=>traffic.includes(method)));
 verified.push('Copied personal HTML runs in a separate page against a test task API: read, add, toggle, delete and pagination');
 verified.push('4 sandbox chapters, 200/404, custom HTML/CSS reused in all bridge modes, reboot and one-click restore');

 await open('/portfolio','.portfolio-template');
 assert.equal(await page.$$('.portfolio-template').then(cards=>cards.length),3);
 await page.click('.portfolio-template:nth-child(2) input');
 assert.match(await page.$eval('.portfolio-create-row input',input=>input.value),/会议室/);
 await fill('.portfolio-create-row input','小周的学习空间预约站');
 for(const mode of ['light','dark']){await theme(mode);await overflow();await shot('portfolio-create-'+mode);}
 await page.click('.portfolio-create-row .primary');
 await page.waitForSelector('.portfolio-grid .monaco-editor',{visible:true});
 const id=new URL(page.url()).pathname.split('/').at(-1);
 const endpoint=base+'/api/v1/portfolio/'+id;
 const apiWork=async()=>await fetch(endpoint).then(response=>response.json());
 assert.equal((await apiWork()).theme,'小周的学习空间预约站');
 assert.equal(await page.$$('.portfolio-workspace .workshop-outline-list ol button').then(items=>items.length),5);
 assert.equal(await page.$$('.portfolio-design-fields textarea').then(items=>items.length),4);
 await press('.portfolio-blueprint-tools button','填入推荐起步模板');
 assert.match(await page.$eval('.portfolio-design-fields textarea',input=>input.value),/学生登录后选择房间与时段/);
 await press('.portfolio-task button','保存设计');
 await page.waitForFunction(()=>document.querySelector('.portfolio-workspace [role=status]')?.textContent==='设计已保存。');
 const saved=await apiWork();
 assert.equal(saved.design.match(/^## /gm).length,4);
 await page.reload({waitUntil:'domcontentloaded'});
 await page.waitForSelector('.portfolio-grid .monaco-editor',{visible:true});
 assert.match(await page.$eval('.portfolio-design-fields textarea',input=>input.value),/学生登录后选择房间与时段/);
 await page.click('.portfolio-reports > summary');
 await page.waitForFunction(()=>document.querySelector('.portfolio-code .view-lines')?.textContent.includes('SpringApplication'));
 await page.setViewport({width:1440,height:1270});
 for(const mode of ['light','dark']){
  await theme(mode);
  await overflow();
  const columns=await page.$$eval('.portfolio-workspace .workshop-outline,.portfolio-task,.portfolio-code',nodes=>nodes.map(node=>{
   const {left,right,top}=node.getBoundingClientRect();return {left,right,top};
  }));
  assert.equal(columns.length,3);
  assert.ok(columns[0].right<=columns[1].left&&columns[1].right<=columns[2].left&&Math.max(...columns.map(col=>col.top))-Math.min(...columns.map(col=>col.top))<=2);
  await shot('portfolio-workshop-'+mode);
 }
 await page.setViewport({width:1440,height:1000});
 if(!useRunner){
  const checkResponse=page.waitForResponse(response=>response.url()===endpoint+'/checks'&&response.request().method()==='POST');
  const sourceResponse=page.waitForResponse(response=>response.url()===endpoint+'/source-previews'&&response.request().method()==='POST');
  await press('.portfolio-code-actions button','运行并检查当前代码');
  assert.equal((await sourceResponse).status(),200);
  assert.equal((await checkResponse).status(),503);
  await page.waitForFunction(()=>document.querySelector('.studio-error')?.textContent.includes('未启用隔离检查'));
  verified.push('Real source preview and check submission, runner-disabled response is visible');
 }
 await press('.portfolio-code-header button','读取本地目录');
 await page.waitForSelector('input[name=project-directory]');
 await press('.portfolio-code-header button','网页直接写');
 await page.waitForSelector('.portfolio-grid .monaco-editor',{visible:true});
 for(const [index,heading,serverStep] of [[1,'搭骨架与第一条接口','practice'],[2,'核心业务与防超卖','practice'],[3,'接上网页与陌生改动','explain'],[4,'讲清作品与导出档案','archive']]){
  await page.click('.workshop-outline-list li:nth-child('+(index+1)+') button');
  await page.waitForFunction(heading=>document.querySelector('.portfolio-task h2')?.textContent===heading,{},heading);
  const deadline=Date.now()+5000;
  while((await apiWork()).step!==serverStep&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,100));
  assert.equal((await apiWork()).step,serverStep);
 }
 assert.equal(await page.$$('.portfolio-task form:first-of-type .portfolio-design-card').then(items=>items.length),4);
 if(useRunner){
  async function complete(phase){
   if(await page.$eval('.portfolio-code-header button[aria-pressed=true]',button=>button.textContent)!=='读取本地目录'){
    await press('.portfolio-code-header button','读取本地目录');
   }
   const folder=await page.$('input[name=project-directory]');
   await folder.uploadFile(resolve('new-system/tooling/fixtures/r8-reservation'));
   await page.waitForFunction(()=>document.querySelector('.portfolio-code .workspace-files')?.textContent.includes('ReservationService'));
   assert.equal(await page.$eval('#portfolio-check-phase',select=>select.value),phase);
   const response=page.waitForResponse(response=>response.url()===endpoint+'/checks'&&response.request().method()==='POST');
   await press('.portfolio-code-actions button','运行并检查当前代码');
   assert.equal((await response).status(),200);
   const deadline=Date.now()+250000;
   let job;
   while(Date.now()<deadline){
    job=(await apiWork()).checks.at(-1);
    if(job?.phase===phase&&!['queued','running','cancelling'].includes(job.status))break;
    await new Promise(resolve=>setTimeout(resolve,1000));
   }
   assert.equal(job?.status,'passed',JSON.stringify({status:job?.status,log:job?.report?.log?.slice(-600),failed:job?.report?.assertions?.filter(item=>!item.passed).map(item=>item.name)}));
   assert.ok(job.report.assertions.length>0);
   await page.waitForFunction(()=>document.querySelector('.portfolio-reports > details > summary')?.textContent.includes('功能通过'));
   return job;
  }
  await page.click('.workshop-outline-list li:nth-child(3) button');
  const core=await complete('core');
  await page.click('.workshop-outline-list li:nth-child(4) button');
  await press('.portfolio-task button','领取陌生改动');
  await page.waitForFunction(()=>document.querySelector('#portfolio-check-phase')?.value==='transfer');
  const transfer=await complete('transfer');
  assert.equal(transfer.digest,core.digest);
  await theme('dark');
  await shot('portfolio-report-dark');
  await page.click('.workshop-outline-list li:nth-child(5) button');
  const answers=[
   '网页登录后携带令牌提交预约，控制器验证参数，服务层调用数据库更新余量，最后返回预约编号。',
   '两个事务争抢同一资源时只允许一个更新成功，批次后续失败会回滚前面的已扣减库存和预约。',
   '资源和用户通过主键关联预约表，使用状态约束区分有效和取消，并在事务中合并库存和状态更改。',
   '使用 Java 21 启动独立 MySQL 整合测试，核对重复取消、并发预约与批量回滚，参考仓库测试夹具。',
  ];
  for(const [index,name] of ['flow','failure','tradeoff','deployment'].entries()){
   const field='.portfolio-task textarea[name='+name+']';
   await page.waitForSelector(field,{visible:true});
   await fill(field,answers[index]);
  }
  await press('.portfolio-task button','保存讲解');
  await page.waitForFunction(()=>document.querySelector('.portfolio-answer'));
  assert.equal((await apiWork()).explanations[0].check_id,transfer.id);
  assert.equal((await apiWork()).state,'evidence-ready');
  await fill('.portfolio-task form:has(button.secondary) label:first-child textarea','隔离浏览器验收，检查续学与作品档案已经关联到当前作品。课堂使用后仍需真实回访。');
  await fill('.portfolio-task form:has(button.secondary) label:nth-child(2) textarea','下一次用不同题材重复验证。');
  await press('.portfolio-task button','记录本次回访');
  await page.waitForSelector('.portfolio-visit');
  assert.equal((await apiWork()).visits.length,1);
  assert.equal(await page.$$('.workshop-outline-list button[data-done=true]').then(items=>items.length),5);
  await page.evaluate(()=>{
   const original=HTMLAnchorElement.prototype.click;
   HTMLAnchorElement.prototype.click=function(){
    if(this.download==='作品档案.json')window.qaArchive=fetch(this.href).then(response=>response.json());
    else original.call(this);
   };
  });
  await press('.portfolio-task button','导出作品档案.json');
  const archive=await page.evaluate(()=>window.qaArchive);
  assert.equal(archive.id,id);
  assert.equal(archive.visits.length,1);
  verified.push('Docker + MySQL: folder import, core '+core.report.assertions.length+' assertions, transfer '+transfer.report.assertions.length+' assertions, explanation, five milestones and acceptance visit and JSON export');
 }

 const legacy='旧版作品说明\n\n## 一段自由笔记\n保留原始设计。';
 const old=await fetch(base+'/api/v1/portfolio',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({theme:'旧版作品',domain:'reservation',idempotencyKey:crypto.randomUUID()})}).then(response=>response.json());
 const oldSaved=await fetch(base+'/api/v1/portfolio/'+old.id+'/design',{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({design:legacy,revision:old.revision})}).then(response=>response.json());
 assert.equal(oldSaved.design,legacy);
 await open('/portfolio/'+old.id,'.portfolio-task textarea');
 assert.equal(await page.$eval('.portfolio-design-fields textarea',textarea=>textarea.value),'');
 assert.equal(await page.$eval('.portfolio-task form > .portfolio-design-card textarea',textarea=>textarea.value),legacy);
 verified.push('Real backend: create, starter, structured Markdown save and reload, legacy text, four persisted step values, editor mode switch and three aligned desktop columns');
 await page.setViewport({width:390,height:844});
 for(const [route,selector] of [['/path','.website-stage'],['/learn/web-basics','.web-basics-notes'],['/portfolio','.portfolio-template'],['/portfolio/'+id+'?step=design','.portfolio-task']]){
  await open(route,selector);await overflow();
  if(route==='/learn/web-basics'){
   await press('.workspace-view-switch button','💻 代码编写');
   await page.waitForSelector('#web-basics-code',{visible:true});
  }
  if(route.startsWith('/portfolio/')){
   await press('.workspace-view-switch button','💻 代码编写');
   await page.waitForSelector('.portfolio-code-actions .primary',{visible:true});
  }
 }
 verified.push('Four routes at mobile 390px without horizontal page overflow');
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({browser:await browser.version(),verified,output},null,2));
}finally{
 await writeFile(join(output,'results.json'),JSON.stringify({browser:await browser.version(),verified,errors},null,2));
 await browser.close();
}
