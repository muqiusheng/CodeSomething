import assert from 'node:assert/strict';

const editor='#web-basics-code';
const run='.web-basics-actions button:first-child';
const dialog='.workshop-exercise-modal';
const stages=['db-connect','db-model','sql-read','sql-write','sql-page','sql-transfer'];
const sources=[
 '<main class="card">\n<h1>我的任务</h1>\n<label for="title">任务标题</label>\n<input id="title">\n<button id="add">添加</button>\n<ul id="tasks"></ul>\n</main>',
 '.card {\nmax-width: 340px;\nmargin-inline: auto;\npadding: 20px;\nborder: 1px solid #64748b;\nborder-radius: 12px;\n}\nbutton { background: #315d9b; color: white; }',
 "const title = document.querySelector('#title');\nconst add = document.querySelector('#add');\nadd.addEventListener('click', () => {\n const text = title.value.trim();\n if (text) appendTask(text);\n title.value = '';\n});\nonTaskToggle((row, checkbox) => {\n row.style.textDecoration = checkbox.checked ? 'line-through' : 'none';\n});",
 "const load = document.querySelector('#load');\nload.addEventListener('click', async () => {\n const response = await fetch('/api/tasks');\n if (!response.ok) { showError('找不到任务：' + response.status); return; }\n const tasks = await response.json();\n renderTasks(tasks);\n});",
];
const success=['骨架齐了','卡片居中','添加和勾选都通过了','正常数据和 404 都通过了'];

export async function contentDepth({browser,app,workshop,open,click,visibleText,byText,screenshot,theme,geometry,result}){
 result.scenarios=[];
 const page=await browser.newPage();
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
 for(const [width,height] of [[1440,900],[980,900],[390,844]]) {
  await page.setViewport({width,height,isMobile:width===390,hasTouch:width===390});
  for(const mode of ['light','dark']){
   const label=width+'-'+mode;
   const fit=async()=>assert.ok((await geometry(page)).page<=width+1,JSON.stringify(await geometry(page)));
   await open(page,'/path','a[href="/learn/web-basics"]');
   await theme(page,mode);
   await click(page,'a[href="/learn/web-basics"]');
   await visibleText(page,'.web-basics .back-link','返回从零做网站');
   await click(page,'.web-basics .back-link');
   await page.waitForSelector('.website-path');
   await open(page,workshop,'a[href="/learn/web-basics?from=website"]');
   await click(page,'a[href="/learn/web-basics?from=website"]');
   await visibleText(page,'.web-basics .back-link','返回装上真网页');
   await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.endsWith(':web-basics-workshop-v1')).forEach(key=>localStorage.removeItem(key)));
   await page.reload({waitUntil:'domcontentloaded'});
   await page.waitForSelector(editor);
   await fit();
   const rail=await page.$$eval('.web-basics-stages button',nodes=>nodes.map(el=>el.getBoundingClientRect().top));
   assert.ok(rail.every(top=>top===rail[0]));
   if (width===1440&&mode==='light'){
    await click(page,'.web-basics-hints summary:first-child');
    await visibleText(page,'.web-basics-hints details[open]','main');
    await page.focus(run);
    await page.keyboard.press('Enter');
    await visibleText(page,'.web-basics-output [data-status=retry]','请保留');
    await byText(page,'.web-basics-actions button','恢复默认模板');
    await visibleText(page,'.web-basics-output [role=status]','已重置');
   }
   for(let i=0;i<sources.length;i++){
    const text=i===0&&width===1440&&mode==='light'
     ? sources[i]+'<img src="https://sandbox-probe.invalid/image"><a href="https://sandbox-probe.invalid/">link</a><script src="https://sandbox-probe.invalid/script"></script>'
     : sources[i];
    const forbidden=[];
    const listener=req=>{if(req.url().includes('sandbox-probe.invalid')) forbidden.push(req.url());};
    page.on('request',listener);
    await page.focus(editor);
    await page.keyboard.down('Control');
    await page.keyboard.press('A');
    await page.keyboard.up('Control');
    await page.keyboard.sendCharacter(i===2&&width===1440&&mode==='light'
     ? "try { await globalThis.fetch('https://sandbox-probe.invalid/worker'); throw Error('network ran'); } catch (e) { if (!(e instanceof TypeError)) throw e; }\n"+text
     : text);
    await click(page,run);
    try{await visibleText(page,'.web-basics-output [role=status]',success[i],3500);}catch(cause){
     const currentFrame=await (await page.$('.web-basics iframe')).contentFrame();
     const markup=await currentFrame.$eval('#preview',el=>el.innerHTML);
     const editorText=await page.$eval(editor,el=>el.value);
     throw new Error('关卡 '+(i+1)+' '+label+'，预览 '+markup+'，编辑器 '+editorText,{cause});
    }
    assert.equal(await page.$eval('.web-basics iframe',el=>el.getAttribute('sandbox')),'allow-scripts');
    assert.equal(await page.$eval('.web-basics iframe',el=>el.contentDocument),null);
    const frame=await (await page.$('.web-basics iframe')).contentFrame();
    assert.equal(await frame.$eval('h1',el=>el.textContent),'我的任务');
    assert.equal(await frame.evaluate(()=>getComputedStyle(document.documentElement).colorScheme),mode);
    assert.equal(await frame.evaluate(()=>document.querySelectorAll('img,a,script[src]').length),0);
    assert.deepEqual(forbidden,[]);
    page.off('request',listener);
    if (i===2){
     await frame.type('#title','我的网页任务');
     await frame.click('#add');
     await frame.waitForSelector('#tasks li');
     assert.match(await frame.$eval('#tasks li',row=>row.textContent),/我的网页任务/);
     await frame.click('#tasks input[type=checkbox]');
     await frame.waitForFunction(()=>getComputedStyle(document.querySelector('#tasks li')).textDecorationLine==='line-through');
    }
    if (i===3){
     assert.equal(await frame.$$eval('#tasks li',rows=>rows.length),2);
     await page.select('.web-basics-output select','missing');
     await click(page,run);
     try{await visibleText(page,'.web-basics-output [role=status]',success[i],3500);}catch(cause){
     const currentFrame=await (await page.$('.web-basics iframe')).contentFrame();
     const markup=await currentFrame.$eval('#preview',el=>el.innerHTML);
     const editorText=await page.$eval(editor,el=>el.value);
     throw new Error('关卡 '+(i+1)+' '+label+'，预览 '+markup+'，编辑器 '+editorText,{cause});
    }
     const missingFrame=await (await page.$('.web-basics iframe')).contentFrame();
     assert.match(await missingFrame.$eval('#preview-error',el=>el.textContent),/404/);
    }
    if(i===3||(width===1440&&mode==='light')) {
     if(width===390)await page.$eval('.web-basics-output',el=>el.scrollIntoView({block:'center'}));
     else await page.$eval('.web-basics',el=>el.scrollIntoView({block:'start'}));
     await screenshot(page,'web-'+(i+1)+'-'+label);
    }
    if(i<3)await byText(page,'.web-basics-actions button','下一关');
   }
   await page.reload({waitUntil:'domcontentloaded'});
   await visibleText(page,'.web-basics header','4/4');
   assert.equal(await page.$eval(editor,el=>el.value),sources[3]);
   await fit();
   await click(page,'.web-basics .back-link');
   await page.waitForSelector('.task-website');
   const challenges=await page.$$('#task-website-challenges ~ details summary');
   assert.equal(challenges.length,3);
   for(const node of challenges)await node.click();
   await visibleText(page,'.task-website section:last-child','3 个进阶挑战');
   await fit();
   for(const stage of stages){
    await open(page,'/learn/sql/1.0/'+stage,'.sql-workbench');
    if(width===390)await byText(page,'.sql-view-switch button, .sql-mobile-tabs button, .sql-workbench button','学习内容');
    await visibleText(page,'.workshop-notes','这步给网站加什么记忆');
    await visibleText(page,'.workshop-notes','今天要懂、要改');
    await byText(page,'.workshop-notes summary','先照用的外壳');
    await byText(page,'.workshop-notes summary','复制短语法参考');
    await byText(page,'.chapter-clinic summary','1 分钟亲手搞破坏小实验');
    await byText(page,'.chapter-clinic summary','新手踩坑诊所');
    await visibleText(page,'.chapter-clinic[open]','看结果，再恢复');
    await visibleText(page,'.chapter-clinic[open]','改哪里');
    await fit();
    if(width===1440&&mode==='light'){
     await page.$eval('.sql-reading-pane',el=>{el.scrollTop=0;});
     await screenshot(page,'sql-'+stage);
    }
    if(!['sql-read','sql-write','sql-page'].includes(stage)) continue;
    await page.focus('.embedded-practice-launch');
    await page.keyboard.press('Enter');
    await page.waitForSelector(dialog,{visible:true});
    const box=await page.$eval(dialog,el=>[Math.round(el.getBoundingClientRect().width),el.scrollWidth-el.clientWidth]);
    assert.equal(box[0],Math.min(width-24,820),stage+' '+JSON.stringify(box));
    assert.ok(box[1]<=1,stage+' '+JSON.stringify(box));
    if(stage==='sql-read'){
     await byText(page,dialog+' [aria-label="WHERE"] button','completed = 0');
     await byText(page,dialog+' [aria-label="ORDER BY id"] button','降序 DESC');
     await byText(page,dialog+' [aria-label="LIMIT"] button','2');
     assert.deepEqual(await page.$$eval(dialog+' tr[data-hit=true]',rows=>rows.map(row=>row.cells[0].textContent)),['4','3']);
     await click(page,dialog+' [data-choice="last"]');
    }
    if(stage==='sql-write'){
     await click(page,dialog+' button[data-line="3"]');
     await click(page,dialog+' [data-choice="where"]');
     await byText(page,dialog+' button','检查这一步');
     await visibleText(page,dialog+' .ia-repair','影响 1 行');
    }
    if(stage==='sql-page'){
     for(const id of ['select','from','where','order','limit'])await click(page,dialog+' [data-block="'+id+'"]');
     await byText(page,dialog+' button','检查这一步');
     await visibleText(page,dialog+' [role=status]','SELECT → FROM');
     if(width===1440&&mode==='light')await screenshot(page,'modal-sql-page-order');
     await click(page,dialog+' .embedded-practice-switch button:nth-child(2)');
     await click(page,dialog+' [data-chip="completed = 0"]');
     await click(page,dialog+' [data-chip="2"]');
     await byText(page,dialog+' button','检查这一步');
     await visibleText(page,dialog+' [role=status]','稳定排序');
    }
    await screenshot(page,'modal-'+stage+'-'+label);
    await page.keyboard.press('Escape');
    await page.waitForFunction(selector=>!document.querySelector(selector),{},dialog);
    assert.ok(await page.evaluate(()=>document.activeElement.matches('.embedded-practice-launch')));
   }
   result.scenarios.push({width,height,mode,webStages:4,sqlStages:6,sqlDialogs:3});
  }
 }
 const separate=await browser.createBrowserContext();
 try{
  const isolated=await separate.newPage();
  await isolated.goto(app+'/learn/web-basics',{waitUntil:'domcontentloaded'});
  await visibleText(isolated,'.web-basics header','0/4');
 }finally{await separate.close();}
 const accountKeys=await page.evaluate(()=>Object.keys(localStorage).filter(key=>key.endsWith(':web-basics-workshop-v1')));
 assert.deepEqual(accountKeys,['cs-account:local:web-basics-workshop-v1']);
 assert.deepEqual(errors,[]);
 await page.close();
}

