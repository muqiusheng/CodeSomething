import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const app=process.env.CS_EXPLORATION_URL ?? 'http://127.0.0.1:5178';
const output=fileURLToPath(new URL('../../../../docs/acceptance/exploration-navigation/',import.meta.url));
const driver=process.env.CS_PUPPETEER_CORE ??
  'D:/Document/codex/杂项/skill-workbench/video-browser-runtime/node_modules/hyperframes/node_modules/puppeteer-core';
const {launch}=createRequire(import.meta.url)(driver);
const browser=await launch({
  executablePath:process.env.CS_CHROME_BIN ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  headless:true,
});
await mkdir(output,{recursive:true});
const result={browser:await browser.version(),layouts:[],themes:[],errors:[],apiErrors:[],interactions:[],celebration:[],typography:null};
const page=await browser.newPage();
page.setDefaultTimeout(12000);

function watch(tab) {
  tab.on('pageerror',error=>result.errors.push({path:new URL(tab.url()).pathname,error:error.message}));
  tab.on('console',message=>{if(message.type()==='error') result.errors.push({url:message.location().url,error:message.text()});});
  tab.on('response',response=>{
    if(response.url().startsWith(app+'/api/')&&response.status()>=400)
      result.apiErrors.push({path:new URL(response.url()).pathname,status:response.status()});
  });
}
watch(page);

async function control(tab,root,text) {
  const handle=await tab.waitForFunction((root,text)=>
    [...document.querySelectorAll(root)].find(node=>node.getClientRects().length&&node.textContent.includes(text)),{},root,text);
  return handle.asElement();
}
async function goto(tab,href,selector) {
  if(tab.url().startsWith(app+'/') && await tab.$('#main')) {
    await tab.evaluate(href=>{
      const state={...history.state,idx:(history.state?.idx ?? 0)+1,key:crypto.randomUUID()};
      history.pushState(state,'',href);
      dispatchEvent(new PopStateEvent('popstate',{state}));
    },href);
    await tab.waitForFunction(href=>location.pathname+location.search===href,{},href);
  } else {
    await tab.goto(app+href,{waitUntil:'domcontentloaded'});
  }
  await tab.waitForSelector(selector,{visible:true});
}
async function skip(tab,kind) {
  await tab.waitForSelector('dialog[data-onboarding-tour="'+kind+'"][open]');
  await (await control(tab,'dialog[data-onboarding-tour] button','跳过导览')).click();
  await tab.waitForSelector('dialog[data-onboarding-tour][open]',{hidden:true});
}
async function demoDirectory() {
  await page.evaluate(async()=>{
    const root=await navigator.storage.getDirectory();
    const demo=await root.getDirectoryHandle('demo',{create:true});
    const pom=await demo.getFileHandle('pom.xml',{create:true});
    const writer=await pom.createWritable();
    await writer.write('<project/>');
    await writer.close();
    const request=indexedDB.open('cs-local-project-roots',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('roots');
    await new Promise((resolve,reject)=>{
      request.onerror=reject;
      request.onsuccess=()=>{
        const db=request.result;
        const transaction=db.transaction('roots','readwrite');
        transaction.objectStore('roots').put(demo,'cs-folder-project-boot-foundations-1.0.0');
        transaction.oncomplete=()=>{db.close();resolve();};
        transaction.onerror=reject;
      };
    });
  });
}

async function shot(tab,name) {
  await tab.screenshot({path:join(output,name+'.png')});
}
async function newTab(tab,selector,path) {
  const popup=new Promise(resolve=>tab.once('popup',resolve));
  await tab.click(selector);
  const opened=await popup;
  watch(opened);
  await opened.waitForFunction(path=>location.pathname===path,{},path);
  assert.equal(await opened.evaluate(()=>window.opener===null),true);
  return opened;
}

async function checkToolbar(name,selector,frameWidth) {
  await page.waitForSelector(selector,{visible:true});
  const geometry=await page.$eval(selector,bar=>{
    const bounds=bar.getBoundingClientRect();
    const header=document.querySelector('.lesson-header-bar')?.getBoundingClientRect();
    const controls=[...bar.querySelectorAll('button, [role=tab]')].filter(node=>node.getClientRects().length);
    const outside=controls.filter(node=>{
      const box=node.getBoundingClientRect();
      return box.top<bounds.top-1 || box.bottom>bounds.bottom+1 ||
        box.left<bounds.left-1 || box.right>bounds.right+1;
    }).map(node=>node.textContent.trim());
    const overlaps=controls.flatMap((node,index)=>{
      const a=node.getBoundingClientRect();
      return controls.slice(index+1).filter(other=>{
        const b=other.getBoundingClientRect();
        return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1 &&
          Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1;
      }).map(other=>node.textContent.trim()+' / '+other.textContent.trim());
    });
    return {height:Math.round(bounds.height),width:Math.round(bounds.width),
      outside,overlaps,documentOverflow:document.documentElement.scrollWidth-innerWidth,
      headerGap:header?Math.round(bounds.top-header.bottom):null};
  });
  result.layouts.push({name,frameWidth,...geometry});
  assert.deepEqual(geometry.outside,[],name+' clipped controls');
  assert.deepEqual(geometry.overlaps,[],name+' overlapping controls');
  assert.ok(geometry.documentOverflow<=1,name+' document overflow');
  assert.ok(geometry.headerGap===null||geometry.headerGap>=0,name+' header overlap');
}

async function appearance(theme,palette) {
  await page.evaluate((theme,palette)=>{window.csAppearance.setPalette(palette);window.csAppearance.setTheme(theme);},theme,palette);
}

async function contrast(palette,theme,selectors) {
  const measured=await page.evaluate(selectors=>{
    const canvas=Object.assign(document.createElement('canvas'),{width:1,height:1});
    const paint=canvas.getContext('2d',{willReadFrequently:true});
    function color(value) {
      paint.clearRect(0,0,1,1);
      paint.fillStyle=value;
      paint.fillRect(0,0,1,1);
      return Array.from(paint.getImageData(0,0,1,1).data,x=>x/255);
    }
    const composite=(fg,bg)=>fg.slice(0,3).map((v,i)=>v*fg[3]+bg[i]*(1-fg[3]));
    const luminance=rgb=>rgb.reduce((total,v,i)=>total+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4),0);
    return selectors.map(selector=>{
      const element=[...document.querySelectorAll(selector)].find(node=>node.getClientRects().length);
      if(!element) throw Error('Missing contrast sample '+selector);
      const stack=[];
      for(let node=element;node;node=node.parentElement) stack.push(getComputedStyle(node).backgroundColor);
      const bg=stack.reverse().reduce((base,value)=>composite(color(value),base),[1,1,1]);
      const fg=composite(color(getComputedStyle(element).color),bg);
      const a=luminance(bg),b=luminance(fg);
      return {selector,ratio:+((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2)};
    });
  },selectors);
  result.themes.push({palette,theme,measured,viewport:await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)});
}

const task='?tab='+encodeURIComponent('任务');
const workshops=[
  ['http','/learn/http-json/1.1/workspace'+task+'&step=console','.workspace-toolbar'],
  ['web','/learn/web-basics','.web-basics-actions'],
  ['sql','/learn/sql/1.0/sql-read'+task,'.sql-source-modes'],
  ['boot','/learn/boot-foundations/1.0/boot-start'+task,'.workspace-toolbar'],
  ['project-a','/learn/task-manager/1.0/a-read'+task,'.workspace-toolbar'],
  ['project-b','/learn/collaboration/1.0/b-login'+task,'.folder-workspace-toolbar'],
  ['tlias','/learn/tlias/start','.tlias-project-header'],
];

try {
  await page.setViewport({width:1440,height:900});
  await goto(page,'/learn','#home-explore-title');
  assert.equal(await page.$$eval('#site-sidebar a[target=_blank]',links=>links.length),1);
  assert.equal(await page.$('dialog[data-onboarding-tour^=explore]'),null);
  await (await control(page,'.home-explore button','打开网站透视镜')).click();
  await page.type('#lens-task-title','QA 透视镜任务');
  await page.click('.lens-add button');
  await page.waitForFunction(()=>document.querySelector('.lens-feedback')?.textContent==='已添加任务');
  await shot(page,'1440-home-lens');
  await page.keyboard.press('Escape');
  await page.waitForSelector('.home-lens-modal',{hidden:true});
  await page.$eval('.home-explore',element=>element.scrollIntoView({block:'end'}));
  await shot(page,'1440-home-explore');
  await page.evaluate(()=>window.scrollTo(0,0));
  await shot(page,'1440-home');
  const pathTab=await newTab(page,'#site-sidebar a[href="/path"]','/path');
  await pathTab.setViewport({width:1440,height:900});
  await pathTab.waitForSelector('dialog[data-onboarding-tour=explore-home][open]');
  await shot(pathTab,'1440-explore-tour');
  await (await control(pathTab,'dialog[data-onboarding-tour] button','下一步')).click();
  await pathTab.waitForSelector('dialog[data-tour-target=explore-navigation]');
  await shot(pathTab,'1440-explore-navigation-tour');
  await (await control(pathTab,'dialog[data-onboarding-tour] button','下一步')).click();
  await (await control(pathTab,'dialog[data-onboarding-tour] button','完成导览')).click();
  await pathTab.waitForSelector('dialog[open]',{hidden:true});
  assert.equal(await pathTab.$('#site-sidebar [aria-label="主导航"]'),null);
  assert.equal(await pathTab.$('.explore-top-nav'),null);
  assert.equal(await pathTab.$$eval('#site-sidebar nav[aria-label="课外探索"] a',links=>links.length),4);
  assert.ok(!(await pathTab.$eval('main',node=>node.innerText)).includes('\u2605'));
  await pathTab.evaluate(()=>window.scrollTo(0,0));
  await shot(pathTab,'1440-explore-home');
  const workTab=await newTab(pathTab,'.website-stage-card a[href="/learn/web-basics"]','/learn/web-basics');
  await workTab.setViewport({width:1440,height:900});
  await skip(workTab,'explore-workbench');
  await workTab.reload({waitUntil:'domcontentloaded'});
  await workTab.waitForSelector('.web-basics-lesson-title');
  await workTab.waitForFunction(()=>!document.querySelector('dialog[data-onboarding-tour][open]'));
  await workTab.click('.workshop-outline-list li:nth-of-type(2) button');
  await workTab.waitForFunction(()=>document.querySelector('.web-basics-lesson-title h2')?.textContent.includes('加样式'));
  assert.equal(new URL(workTab.url()).pathname,'/learn/web-basics');
  await workTab.close();
  await pathTab.click('#site-sidebar nav[aria-label="课外探索"] a[href="/projects"]');
  await pathTab.waitForSelector('.project-library');
  assert.equal(new URL(pathTab.url()).pathname,'/projects');
  await pathTab.close();
  assert.equal(new URL(page.url()).pathname,'/learn');
  result.interactions.push('首页透视镜添加任务、课外新标签、三步路线导览、工作台导览、目录和一级导航同页');

  const workId=await page.evaluate(async()=>{
    const works=await fetch('/api/v1/portfolio').then(response=>response.json());
    return Array.isArray(works)?works[0]?.id:null;
  });
  if(workId) workshops.push(['portfolio','/portfolio/'+workId+'?step=practice&milestone=skeleton','.portfolio-code-header']);
  await demoDirectory();
  await page.evaluate(()=>localStorage.setItem('cs-workspace-mode-boot-foundations-1.0.0','browser'));
  for(const [width,height] of [[1280,800],[1440,900]]) {
    await page.setViewport({width,height});
    for(const [name,href,selector] of workshops) {
      console.log(width,name);
      await goto(page,href,selector);
      if(await page.$('dialog[data-onboarding-tour=explore-workbench][open]')) await skip(page,'explore-workbench');
      await checkToolbar(name,selector,width);
      if(['http','boot','project-a'].includes(name)) {
        await (await control(page,'.workspace-source-modes button','本地 IDEA')).click();
        await checkToolbar(name+'-local','.folder-workspace-toolbar',width);
        if(name==='boot') {
          await page.waitForSelector('.folder-workspace-toolbar .project-save');
          await page.waitForSelector('.folder-workspace-toolbar .project-run');
          await checkToolbar('boot-connected','.folder-workspace-toolbar',width);
          const fileSelector='.project-file-drawer[data-open=true] .project-file-row button[title="pom.xml"]';
          if(!await page.$(fileSelector)) await page.click('.project-tree-trigger');
          await page.waitForSelector(fileSelector,{visible:true});
          await page.focus(fileSelector);
          await page.keyboard.press('Enter');
          await page.waitForSelector('.project-open-tab button[title="pom.xml"]',{visible:true});
          await checkToolbar('boot-file-tabs','.project-tab-toolbar',width);
          await shot(page,width+'-boot-connected');
        }
        await (await control(page,'.folder-workspace-toolbar button','工程工具')).click();
        await page.waitForSelector('.workspace-tools-modal',{visible:true});
        await page.keyboard.press('Escape');
        await (await control(page,'.workspace-source-modes button','网页直接写')).click();
        await page.waitForSelector('.workspace-toolbar',{visible:true});
      }
      if(['http','sql','boot','project-a'].includes(name)) {
        const reference=await page.$('.practice-ref-trigger');
        if(reference) {
          await reference.click();
          await page.waitForSelector('.practice-ref-modal',{visible:true});
          await page.keyboard.press('Escape');
        }
      }
      await shot(page,width+'-'+name);
    }
  }
  const databaseLab='.school-lab-list a[href^="/school/database-systems/"]';
  await goto(page,'/school',databaseLab);
  await shot(page,'1440-school');
  const school=await page.$eval(databaseLab,element=>element.getAttribute('href'));
  const lab=await newTab(page,databaseLab,school.split('?')[0]);
  await lab.waitForSelector('.school-workspace',{visible:true});
  assert.equal(await lab.$('dialog[data-onboarding-tour^=explore]'),null);
  await lab.setRequestInterception(true);
  lab.on('request',request=>new URL(request.url()).pathname==='/api/v1/onboarding'&&request.method()==='PATCH'
    ?request.respond({status:200,contentType:'application/json',body:JSON.stringify({homeTourVersion:0,workbenchTourVersion:1,lastSeenChangelog:'',updatedAt:'2026-11-30T00:00:00Z'})})
    :request.continue());
  await goto(lab,school+'?guide=workbench','.school-workspace');
  await skip(lab,'workbench');
  assert.ok(!(new URL(lab.url()).searchParams.has('guide')));
  result.interactions.push('课内实验新开标签页，手动导览可随链接进入');
  await shot(lab,'1440-school-lab');
  await lab.close();

  const palettes=['emerald','indigo','terracotta','ocean','graphite','forest','rose','amber','cupcake-synthwave'];
  await goto(page,'/path','.difficulty-badge');
  for(const theme of ['light','dark']) {
    for(const palette of palettes) {
      await appearance(theme,palette);
      await contrast(palette,theme,['.difficulty-badge','.website-start-cta','.website-stage-card .button.secondary',
        '.website-stage-title p','#site-sidebar nav[aria-label="课外探索"] .active','#site-sidebar nav[aria-label="课外探索"] a:not(.active)']);
    }
  }
  await shot(page,'1440-exploration-dark');
  await goto(page,'/learn/web-basics','.practice-target');
  result.typography=await page.$eval('.practice-target .practice-instruction',element=>{
    const style=getComputedStyle(element);
    return {fontSize:parseFloat(style.fontSize),lineHeight:parseFloat(style.lineHeight)};
  });
  assert.deepEqual(result.typography,{fontSize:13.5,lineHeight:22.275});
  for(const theme of ['light','dark']) {
    for(const palette of palettes) {
      await appearance(theme,palette);
      await contrast(palette,theme,['.practice-target h3','.practice-location code','.workshop-lines code',
        '.workshop-lines dd','.practice-expected strong','.practice-expected>div','.web-basics-actions .primary']);
    }
  }
  await goto(page,'/learn/boot-foundations/1.0/boot-start'+task,'.workspace-toolbar');
  for(const theme of ['light','dark']) {
    for(const palette of palettes) {
      await appearance(theme,palette);
      await contrast(palette,theme,['.workspace-toolbar .workspace-source-modes .button',
        '.workspace-toolbar .workspace-tools-trigger','.workspace-toolbar .workspace-primary-actions .primary']);
    }
  }
  const failedContrast=result.themes.flatMap(({measured,palette,theme})=>measured.filter(item=>item.ratio<4.5).map(item=>({palette,theme,...item})));
  assert.deepEqual(failedContrast,[]);
  assert.ok(result.themes.every(entry=>entry.viewport<=1));

  await goto(page,'/settings','.lab-celebration-setting');
  await appearance('dark','emerald');
  for(const remaining of ['经典多彩纸屑','暖橙冰蓝','星光几何彩带','清新绿金']) {
    console.log('celebration',remaining);
    await (await control(page,'.lab-celebration-option',remaining)).click();
    await page.waitForSelector('.lab-celebration');
    const span=await page.waitForFunction(()=>{
      const canvas=document.querySelector('.lab-celebration');
      if(!canvas) return false;
      const {width,height}=canvas;
      const data=canvas.getContext('2d').getImageData(0,0,width,height).data;
      let minX=width,maxX=0,minY=height,maxY=0;
      for(let y=0;y<height;y+=2) for(let x=0;x<width;x+=2) {
        if(data[(y*width+x)*4+3]<80) continue;
        minX=Math.min(x,minX);maxX=Math.max(x,maxX);minY=Math.min(y,minY);maxY=Math.max(y,maxY);
      }
      const w=(maxX-minX)/width,h=(maxY-minY)/height;
      return w>=2/3&&h>=2/3 ? {w,h} : null;
    },{polling:80,timeout:3200});
    result.celebration.push({palette:remaining,...await span.jsonValue()});
    if(remaining==='经典多彩纸屑') await shot(page,'1440-celebration');
  }
  await (await control(page,'.lab-celebration-option','关闭彩带')).click();
  await page.waitForSelector('.lab-celebration',{hidden:true});
  await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}]);
  await (await control(page,'.lab-celebration-option','经典多彩纸屑')).click();
  assert.equal(await page.$('.lab-celebration'),null);
  result.interactions.push('四种彩带预览覆盖、关闭彩带、减少动效');

  await page.setViewport({width:390,height:844});
  await goto(page,'/path','.difficulty-badge');
  await page.click('.mobile-menu');
  await page.waitForSelector('.mobile-nav-slot nav[aria-label="课外探索"] a',{visible:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await shot(page,'390-explore-nav');
  const account=await browser.createBrowserContext();
  const student=await account.newPage();
  watch(student);
  let progress={homeTourVersion:0,workbenchTourVersion:0,lastSeenChangelog:'',updatedAt:'2026-11-30T00:00:00Z'};
  const patches=[];
  await student.setRequestInterception(true);
  student.on('request',request=>{
    const pathname=new URL(request.url()).pathname;
    const respond=body=>request.respond({status:200,contentType:'application/json',body:JSON.stringify(body)});
    if(pathname==='/api/v1/auth/config') return respond({enabled:true,registrationOpen:false});
    if(pathname==='/api/v1/auth/refresh') return respond({userId:'qa-exploration',username:'QA',
      email:null,role:'ROLE_STUDENT',passwordChangeRequired:false,emailVerified:false,token:'qa-session',expiresIn:1800});
    if(pathname==='/api/v1/nudges/unread') return respond([]);
    if(pathname==='/api/v1/onboarding') {
      if(request.method()==='PATCH') {
        const patch=JSON.parse(request.postData());
        patches.push(patch);
        progress={...progress,...patch};
      }
      return respond(progress);
    }
    return request.continue();
  });
  await student.setViewport({width:1440,height:900});
  await goto(student,'/learn','#home-explore-title');
  await student.waitForSelector('dialog[data-onboarding-tour=home][open]');
  assert.equal(await student.$('dialog[data-onboarding-tour^=explore]'),null);
  await (await control(student,'dialog[data-onboarding-tour] button','直接开始学习')).click();
  await student.waitForFunction(()=>!document.querySelector('dialog[data-onboarding-tour][open]'));
  await goto(student,'/path','.difficulty-badge');
  await skip(student,'explore-home');
  await goto(student,'/learn/web-basics','.practice-target');
  await skip(student,'explore-workbench');
  assert.deepEqual(patches.filter(patch=>!patch.lastSeenChangelog),[{homeTourVersion:1}]);
  await (await control(student,'#onboarding-trigger','')).click();
  await (await control(student,'[role=tab]','新手指南')).click();
  await (await control(student,'.onboarding-actions button','重看课外工作台导览')).click();
  await skip(student,'explore-workbench');
  assert.deepEqual(patches.filter(patch=>!patch.lastSeenChangelog),[{homeTourVersion:1}]);
  result.interactions.push('用浏览器会话夹具验证已登录首页只显示课内导览，课外导览可重看且不发 PATCH');
  await account.close();
  assert.deepEqual(result.apiErrors,[]);
  assert.deepEqual(result.errors,[]);
} finally {
  await writeFile(join(output,'results.json'),JSON.stringify(result,null,2)+'\n');
  await browser.close();
}
