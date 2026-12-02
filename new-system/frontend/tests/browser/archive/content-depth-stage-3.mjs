import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const base=process.env.CS_STAGE3_URL||'http://127.0.0.1:5297';
const output=fileURLToPath(new URL('../../../../docs/acceptance/content-depth-stage-3/',import.meta.url));
const driver=process.env.CS_PUPPETEER_CORE||
 'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const {launch}=createRequire(import.meta.url)(driver);
const browser=await launch({executablePath:process.env.CS_CHROME_BIN||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
const page=await browser.newPage();
const project='/learn/task-manager/1.0/';
const failure='/learn/http-json/1.1/workspace?step=text';
const recipes={
 tasks:['tasks(id, title, completed)','添加任务'],
 posts:['posts(id, title, content, published)','写文章'],
 books:['books(id, title, author, borrowed)','标记借出'],
 expenses:['expenses(id, title, amount, category)','记一笔'],
};
const palettes=['emerald','indigo','terracotta','ocean','graphite','forest','rose','amber','cupcake-synthwave'];
const evidence={browser:await browser.version(),layouts:[],contrast:[],diagnostics:[],steps:[],recipes:[],flows:[]};
await mkdir(output,{recursive:true});
page.setDefaultTimeout(20000);
await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);

async function open(path,selector){
 await page.goto(base+path,{waitUntil:'domcontentloaded'});
 await page.waitForSelector(selector,{visible:true});
}
async function shot(name){await page.screenshot({path:join(output,name+'.png')})}
async function theme(palette,mode){
 await page.evaluate((palette,mode)=>{
  window.csAppearance.setPalette(palette);
  window.csAppearance.setTheme(mode);
 },palette,mode);
 await page.waitForFunction((palette,mode)=>document.documentElement.dataset.palette===palette&&document.documentElement.dataset.theme===mode,{},palette,mode);
}
async function scroll(selector,block='center'){
 await page.$eval(selector,(element,block)=>element.scrollIntoView({block,behavior:'instant'}),block);
}
async function textIncludes(selector,text){
 await page.waitForFunction((selector,text)=>document.querySelector(selector)?.textContent.includes(text),{},selector,text);
}
async function checkWidth(width){
 assert.ok(await page.evaluate(width=>document.documentElement.scrollWidth<=width, width),'document has horizontal overflow');
}
async function switchRecipe(id){
 await page.click('.website-recipe-options label:has(input[value="'+id+'"])');
 await verifyRecipe(id);
}
async function verifyRecipe(id){
 const recipe=await page.$eval('.website-recipes',el=>({
  selected:el.querySelector('input:checked')?.value,
  table:el.querySelector('.website-recipe-columns code')?.textContent,
  endpoints:[...el.querySelectorAll('.website-recipe-columns li code')].map(code=>code.textContent),
  actions:el.querySelector('.website-recipe-columns section:last-child p')?.textContent,
 }));
 assert.equal(recipe.selected,id);
 assert.equal(recipe.table,recipes[id][0]);
 assert.ok(recipe.actions.includes(recipes[id][1]));
 assert.deepEqual(recipe.endpoints,['GET /api/'+id,'POST /api/'+id,'PUT /api/'+id+'/{id}','DELETE /api/'+id+'/{id}']);
 return recipe;
}
async function measureContrast(selectors){
 return page.evaluate(selectors=>{
  const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
  const ctx=canvas.getContext('2d');
  function rgba(color){
   ctx.clearRect(0,0,1,1);
   ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
   return Array.from(ctx.getImageData(0,0,1,1).data);
  }
  function over(front,back){
   const alpha=front[3]/255;
   return front.slice(0,3).map((value,i)=>value*alpha+back[i]*(1-alpha));
  }
  function luminance(rgb){
   const values=rgb.map(n=>n/255).map(n=>n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4);
   return values[0]*0.2126+values[1]*0.7152+values[2]*0.0722;
  }
  return Object.fromEntries(selectors.map(selector=>{
   const el=document.querySelector(selector);
   if(!el)throw new Error('Missing contrast target '+selector);
   const chain=[];
   for(let node=el;node;node=node.parentElement)chain.unshift(node);
   const background=chain.reduce((base,node)=>over(rgba(getComputedStyle(node).backgroundColor),base),[255,255,255]);
   const a=luminance(over(rgba(getComputedStyle(el).color),background)),b=luminance(background);
   return [selector,(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)];
  }));
 },selectors);
}
async function verifyContrast(selectors,surface){
 for(const palette of palettes){
  for(const mode of ['light','dark']){
   await theme(palette,mode);
   const values=await measureContrast(selectors);
   assert.ok(Object.values(values).every(value=>value>=4.5),JSON.stringify({surface,palette,mode,values}));
   evidence.contrast.push({surface,palette,mode,values});
  }
 }
}

try{
 for(const [width,height] of [[1440,900],[980,900],[390,844]]){
  await page.setViewport({width,height});
  for(const palette of ['emerald','indigo']){
   for(const mode of ['light','dark']){
    const tag=width+'-'+palette+'-'+mode;
    await open(project+'a-update-delete?lesson=lesson-2','.practice-expected');
    await theme(palette,mode);
    await page.waitForSelector('.browser-workspace');
    if(width>=980)await page.waitForSelector('.code-editor-area .view-lines .view-line',{visible:true});
    const layout=await page.evaluate(()=>{
     const outline=document.querySelector('.workshop-outline');
     const reading=document.querySelector('.workshop-reading');
     const editor=document.querySelector('.browser-workspace');
     const notice=editor.querySelector('.workspace-toolbar-notice');
     const toolbar=editor.querySelector('.workspace-toolbar');
     const rows=[...reading.querySelectorAll('.workshop-shell,.chapter-clinic,.practice-run-reference')];
     const expected=getComputedStyle(reading.querySelector('.practice-expected'));
     const line=getComputedStyle(reading.querySelector('.workshop-lines>div'));
     const launch=getComputedStyle(reading.querySelector('.embedded-practice-launch'));
     const surface=getComputedStyle(outline).backgroundColor;
     const colors=[expected.backgroundColor,line.backgroundColor,launch.backgroundColor];
     return {width:innerWidth,pageWidth:document.documentElement.scrollWidth,
      tops:[outline,reading,editor].map(el=>el.getBoundingClientRect().top),
      lessonCount:outline.querySelectorAll('nav ol a').length,
      progress:outline.querySelector('progress').max,
      rows:rows.map(el=>{const css=getComputedStyle(el);return [css.borderTopWidth,css.borderLeftWidth,css.borderRadius,css.backgroundColor]}),
      expectedBorder:expected.borderTopWidth,lineBorder:line.borderTopWidth,
      noticeAfterToolbar:toolbar.nextElementSibling===notice,
      noticeHeight:notice.offsetHeight,noticeWrap:notice.scrollWidth>notice.clientWidth,
      surface,colors,motion:matchMedia('(prefers-reduced-motion: reduce)').matches};
    });
    await checkWidth(width);
    assert.equal(layout.lessonCount,18);assert.equal(layout.progress,6);
    assert.ok(layout.rows.length>=6&&layout.rows.every(row=>row.join()===['1px','0px','0px','rgba(0, 0, 0, 0)'].join()),JSON.stringify(layout.rows));
    assert.equal(layout.expectedBorder,'1px');assert.equal(layout.lineBorder,'1px');
    assert.ok(layout.colors.every(color=>color!==layout.surface));
    assert.ok(layout.noticeAfterToolbar&&layout.motion);
    if(width>=980){
     assert.ok(Math.max(...layout.tops)-Math.min(...layout.tops)<=1,JSON.stringify(layout));
     assert.ok(!layout.noticeWrap&&layout.noticeHeight<=26,JSON.stringify(layout));
    }else{
     await page.click('.workshop-outline-drawer');
     await page.waitForSelector('.workshop-outline-list',{visible:true});
     await page.click('.workshop-outline-drawer');
    }
    await shot('project-a-'+tag);
    await scroll('.practice-expected');
    if(palette==='emerald'&&mode==='light'||palette==='indigo'&&mode==='dark')await shot('practice-'+tag);
    await open('/learn/http-json/1.1/workspace?step=console','.workshop-frame');
    if(width<=640)await page.click('.workspace-view-switch button:first-child');
    await page.waitForSelector('.practice-expected',{visible:true});
    assert.equal(await page.$eval('.workshop-code-jump',el=>el.getClientRects().length>0),width<=640);
    if(width<=640){
     await page.click('.workshop-code-jump');
     await page.waitForSelector('.code-editor-area',{visible:true});
    }
    await open('/path','.website-recipes');
    await switchRecipe(mode==='dark'?'books':'posts');
    await checkWidth(width);
    const columns=await page.$eval('.website-recipe-columns',el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(columns,width>=980?3:1);
    await scroll('#website-recipes-title','start');
    await shot('recipes-'+tag);
    evidence.layouts.push({tag,...layout,recipeColumns:columns,codeJumpVisible:width<=640});
   }
  }
 }

 await page.setViewport({width:1440,height:900});
 await open(project+'a-read?lesson=lesson-1','.practice-current');
 const links=await page.$$eval('.workshop-outline-list ol a',els=>els.map(el=>({href:el.href,title:el.querySelector('.workshop-outline-label').textContent})));
 const groups=await page.$$eval('.workshop-outline-group',els=>els.map(el=>el.textContent));
 assert.equal(groups.length,6);
 assert.equal(links.length,18);
 assert.equal(new Set(links.map(link=>link.href)).size,18);
 for(const [index,link] of links.entries()){
  await page.click('.workshop-outline-list ol li:nth-child('+(index+1)+') a');
  await textIncludes('.practice-current h2',link.title);
  assert.equal(await page.$eval('.workshop-outline-list a[aria-current=step]',el=>el.href),link.href);
  const details=await page.$$eval('.workshop-reading details',els=>els.map(el=>el.querySelector('summary')?.textContent));
  for(const caption of ['30 秒生活类比','先照用的外壳','复制短语法参考','1 分钟亲手搞破坏小实验','新手踩坑诊所','网页运行说明'])assert.ok(details.includes(caption),link.title+': '+caption);
  const step=await page.$eval('.workshop-reading',el=>({
   code:[...el.querySelectorAll('.workshop-notes>.workshop-lines code')].map(el=>el.textContent).join('\n'),
   analogy:[...el.querySelectorAll('summary')].find(el=>el.textContent==='30 秒生活类比').parentElement.querySelector('p').textContent,
   experiment:[...el.querySelectorAll('summary')].find(el=>el.textContent.includes('搞破坏')).parentElement.textContent,
   clinic:el.querySelector('[data-pitfall-clinic]').textContent,
  }));
  assert.ok(step.code&&step.analogy&&step.experiment.includes('恢复')&&step.clinic.includes('改哪里'),link.title);
  evidence.steps.push({title:link.title,...step});
 }
 for(const key of ['code','analogy','experiment','clinic'])assert.equal(new Set(evidence.steps.map(step=>step[key])).size,18,key);
 assert.equal(await page.$$eval('.station-recap li',els=>els.length),3);
 await scroll('.station-recap');
 await shot('project-a-recap');
 await open(project+'a-read?lesson=lesson-1','.practice-current');
 await page.waitForSelector('.code-editor-area .monaco-editor textarea',{visible:true});
 await page.focus('.code-editor-area .monaco-editor textarea');
 await page.keyboard.down('Control');
 await page.keyboard.press('Home');
 await page.keyboard.up('Control');
 const cdp=await page.createCDPSession();
 await cdp.send('Input.insertText',{text:'// stage3-draft-continuity\n'});
 await cdp.detach();
 await textIncludes('.view-lines','stage3-draft-continuity');
 await textIncludes('.workspace-status','已保存到服务器');
 await page.click('.practice-step-actions .primary');
 await textIncludes('.practice-current h2',links[1].title);
 await textIncludes('.view-lines','stage3-draft-continuity');
 await page.click('.workshop-outline-list li:nth-child(4) a');
 await textIncludes('.practice-current h2',links[3].title);
 await textIncludes('.view-lines','stage3-draft-continuity');
 await page.click('.workshop-outline-list li:nth-child(2) a');
 await textIncludes('.view-lines','stage3-draft-continuity');
 await open(project+'a-read','.practice-current');
 await textIncludes('.practice-current h2',links[1].title);
 await textIncludes('.view-lines','stage3-draft-continuity');
 evidence.flows.push('目录逐项访问 18 步，代码、类比、实验和诊所均各不相同；同一草稿跨步、跨关、回看和刷新保持，恢复小步。');

 const experiment='details:has(>summary)';
 await page.focus('.workshop-notes .workshop-shell summary');
 await page.keyboard.press('Enter');
 assert.ok(await page.$eval('.workshop-notes .workshop-shell',el=>el.open));
 const target=await page.evaluate(experiment=>{
  const details=[...document.querySelectorAll(experiment)].find(el=>el.querySelector('summary')?.textContent.includes('搞破坏'));
  details.querySelector('summary').focus();
  return details.querySelector('summary').textContent;
 },experiment);
 assert.ok(target.includes('搞破坏'));
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>[...document.querySelectorAll('details[open]')].some(el=>el.querySelector('summary')?.textContent.includes('搞破坏')));
 await scroll('.chapter-clinic[open]');
 await shot('project-a-break-it');
 await verifyContrast(['.practice-expected strong','.practice-expected','.workshop-lines dt code','.workshop-lines dd','.workspace-toolbar-notice button','.workshop-shell summary'],'workbench');

 await open('/projects/task-manager?tab=website','.task-website-recipe-link a');
 await page.click('.task-website-recipe-link a');
 await page.waitForSelector('.website-recipes',{visible:true});
 assert.equal(await page.evaluate(()=>location.hash),'#website-recipes');
 await page.waitForFunction(()=>document.activeElement.id==='website-recipes-title');
 evidence.recipes.push(await verifyRecipe('tasks'));
 await page.focus('.website-recipe-options input[value="tasks"]');
 await page.keyboard.press('ArrowRight');
 evidence.recipes.push(await verifyRecipe('posts'));
 await page.keyboard.press('ArrowRight');
 evidence.recipes.push(await verifyRecipe('books'));
 await page.keyboard.press('ArrowRight');
 evidence.recipes.push(await verifyRecipe('expenses'));
 await page.keyboard.press('ArrowRight');
 await verifyRecipe('tasks');
 await verifyContrast(['.website-recipe-options input:checked+span','.website-recipe-columns code','.website-recipe-columns p','.website-recipe-footer .button'],'recipes');
 await page.focus('.website-recipe-footer a');
 await page.keyboard.press('Enter');
 await page.waitForFunction(()=>location.pathname==='/portfolio');
 await textIncludes('main h1','作品');
 evidence.flows.push('网页工坊链接定位并聚焦配方标题；原生单选支持方向键连续切换并循环；Enter 打开独立作品。');

 await open(failure,'.code-editor-area .monaco-editor textarea');
 await theme('emerald','light');
 const editor='.code-editor-area .monaco-editor textarea';
 await page.focus(editor);
 await page.keyboard.down('Control');
 await page.keyboard.press('a');
 await page.keyboard.up('Control');
 const input=await page.createCDPSession();
 try{
  await input.send('Input.insertText',{text:String.raw`import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
public class TaskServer {
 public static void main(String[] args) throws Exception {
  var server=HttpServer.create(new InetSocketAddress(8080),0);
  server.createContext("/api/tasks/",exchange->{
   byte[] body="{}".getBytes(java.nio.charset.StandardCharsets.UTF_8);
   exchange.getResponseHeaders().set("Content-Type","application/json; charset=utf-8");
   exchange.sendResponseHeaders(200,body.length);
   try(var out=exchange.getResponseBody()){out.write(body);}
  });
  server.start();
 }
}`});
 }finally{await input.detach()}
 await page.click('.browser-workspace [data-workshop-run]');
 await page.waitForSelector('.workshop-compare-actual',{visible:true,timeout:50000});
 await textIncludes('.workshop-compare-expected','网站期望收到');
 await textIncludes('.workshop-compare-actual','你的代码实际返回');
 const diagnostics=await page.$eval('.workshop-compare',el=>el.innerText);
 for(const [width,height] of [[1440,900],[980,900],[390,844]]){
  await page.setViewport({width,height});
  if(width<=640)await page.click('.workspace-view-switch button:last-child');
  await page.waitForSelector('.workshop-compare-actual',{visible:true});
  for(const [palette,mode] of [['emerald','light'],['emerald','dark'],['indigo','light'],['indigo','dark']]){
   await theme(palette,mode);
   await checkWidth(width);
   await scroll('.workshop-compare');
   const styles=await page.$$eval('.workshop-compare section',els=>els.map(el=>{
    const css=getComputedStyle(el),box=el.getBoundingClientRect();
    return {background:css.backgroundColor,border:css.borderColor,borderWidth:css.borderTopWidth,top:box.top};
   }));
   assert.equal(styles[0].borderWidth,'1px');assert.equal(styles[1].borderWidth,'1px');
   assert.notEqual(styles[0].background,styles[1].background);assert.notEqual(styles[0].border,styles[1].border);
   assert.equal(styles[0].top===styles[1].top,width>640);
   const tag=width+'-'+palette+'-'+mode;
   evidence.diagnostics.push({tag,styles});
   await shot('diagnostic-'+tag);
  }
 }
 await verifyContrast(['.workshop-compare-expected strong','.workshop-compare-expected pre','.workshop-compare-actual strong','.workshop-compare-actual pre'],'diagnostic');
 evidence.flows.push('运行真实 Java HTTP 错误示例，期望实际并列比较。'+diagnostics);
 console.log(JSON.stringify({layoutCount:evidence.layouts.length,diagnosticCount:evidence.diagnostics.length,contrastCount:evidence.contrast.length,stepCount:evidence.steps.length,flows:evidence.flows},null,2));
}finally{
 await writeFile(join(output,'results.json'),JSON.stringify(evidence,null,2)+'\n');
 await browser.close();
}
