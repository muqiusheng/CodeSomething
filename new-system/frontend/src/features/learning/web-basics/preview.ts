import {validateStageOneChecklist} from './validate.ts';

type Action = [kind: string, value: string, extra?: string];
type EventData = { name: string; value: string; checked?: boolean; missing?: boolean; sample?: string };

// The worker has no DOM. It sends a small set of commands to the preview.
function learnerRuntime() {
 const listeners = new Map<string, () => unknown>();
 let toggle: ((row: {style: Record<string,string>}, checkbox: {checked:boolean}) => unknown) | undefined;
 let input = '';
 let missing = false;
 let sample = '读一页文档';
 let actions: Action[] = [];
 const select = (selector:string) => ({
  get value() { return input; },
  set value(value:string) { input = String(value); actions.push(['input', input]); },
  addEventListener(type:string, callback:() => unknown) {
   if (type === 'click') listeners.set(selector, callback);
  },
 });
 const api = {
  document:{querySelector:select, getElementById:(id:string)=>select('#'+id)},
  appendTask:(title:string)=>actions.push(['append',String(title)]),
  onTaskToggle:(callback:typeof toggle)=>{toggle=callback;},
  fetch:async (path:string)=>{
   const ok = path === '/api/tasks' && !missing;
   return {ok,status:ok ? 200 : 404,json:async()=>ok
    ? [{title:sample,completed:false},{title:'完成第一个网页',completed:true}]
    : {message:'找不到任务'}};
  },
  renderTasks:(rows:{title:string;completed?:boolean}[])=>{
   actions.push(['clear','']);
   for (const row of rows.slice(0,30)) actions.push(['append',String(row.title),row.completed?'done':'']);
  },
  showError:(text:string)=>actions.push(['error',String(text)]),
 };

 return {
  api,
  async run(event:EventData) {
   actions=[];
   input=event.value;
   missing=Boolean(event.missing);
   sample=event.sample||'读一页文档';
   if (event.name==='toggle') {
    const style:Record<string,string>={};
    await toggle?.({style},{checked:Boolean(event.checked)});
    for (const [key,value] of Object.entries(style)) actions.push(['style',key,String(value)]);
   } else {
    await listeners.get(event.name)?.();
   }
   return actions;
  },
 };
}

function renderPreview(config:{html:string;css:string;code:string;stage:number;token:string;nonce:string;dark:boolean;missing:boolean;runtime:string}, validate: typeof validateStageOneChecklist) {
 const result=(message:string, passed=false)=>parent.postMessage({type:'web-basics-result',token:config.token,message,passed},'*');
 const root=document.querySelector<HTMLElement>('#preview')!;
 window.addEventListener('message',event=>{
  const data=event.data;
  if (event.source===parent && data?.type==='web-basics-theme' && data.token===config.token && ['light','dark'].includes(data.theme)){
   document.documentElement.style.colorScheme=data.theme;
  }
 });
 const parsed=document.createElement('template');
 parsed.innerHTML=config.html;
 const tags=new Set(['main','div','section','form','header','footer','article','h1','h2','h3','p','label','input','button','ul','ol','li','span']);
 function copy(source:Node, target:HTMLElement) {
  for (const node of source.childNodes) {
   if (node.nodeType===Node.TEXT_NODE) target.append(document.createTextNode(node.textContent||''));
   if (node.nodeType!==Node.ELEMENT_NODE) continue;
   const original=node as Element;
   if (!tags.has(original.localName) || original.namespaceURI!=='http://www.w3.org/1999/xhtml') continue;
   const element=document.createElement(original.localName);
   for (const attr of ['id','class','for','placeholder','aria-label','type']) {
    const value=original.getAttribute(attr);
    if (value===null) continue;
    if (attr==='id' && ['preview','load','preview-error'].includes(value)) continue;
    if (attr==='type' && !['text','search','button'].includes(value.toLowerCase())) continue;
    element.setAttribute(attr,value);
   }
   if (element instanceof HTMLButtonElement && !element.getAttribute('type')) element.type='button';
   if (element instanceof HTMLFormElement) element.addEventListener('submit', e => e.preventDefault());
   copy(node,element);
   target.append(element);
  }
 }
 copy(parsed.content,root);
 const styles=document.createElement('style');
 styles.nonce=config.nonce;
 styles.textContent=config.css;
 document.head.append(styles);
 const card=root.querySelector<HTMLElement>('.card');
 const title=root.querySelector<HTMLInputElement>('input#title');
 const list=root.querySelector<HTMLUListElement | HTMLOListElement>('ul#tasks, ol#tasks');
 const add=root.querySelector<HTMLButtonElement>('button#add');
 const heading=root.querySelector('h1, h2, h3');
 const visible=(element:Element|null)=>Boolean(element && getComputedStyle(element).display!=='none' && getComputedStyle(element).visibility!=='hidden');
 const hasForLabel = Boolean(title && root.querySelector('label[for="title"]')?.textContent?.trim());
 const hasWrapLabel = Boolean(title?.closest('label')?.textContent?.trim());
 const labelled=Boolean(title?.labels?.length || hasForLabel || hasWrapLabel || title?.getAttribute('aria-label')?.trim());
 const stageOne = validate({
  hasHeading: Boolean(heading?.textContent?.trim() && visible(heading)),
  hasTitleInput: Boolean(title && visible(title)),
  hasTitleLabel: labelled,
  hasAddButton: Boolean(add && visible(add) && (add.textContent || '').includes('添加')),
  hasTasksList: Boolean(list),
  isTasksListEmpty: Boolean(list && list.children.length === 0),
 });
 if (!stageOne.passed) {
  result(stageOne.message);
  return;
 }
 if (config.stage===1) {result(stageOne.message,true);return;}
 if (config.stage===2) {
  const style=card && getComputedStyle(card);
  const button=add && getComputedStyle(add);
  const rect=card?.getBoundingClientRect();
  const outer=root.getBoundingClientRect();
  const max=style?.maxWidth;
  const centered=rect && Math.abs((rect.left+rect.right)-(outer.left+outer.right))<4;
  const colored=button && button.backgroundColor!=='rgba(0, 0, 0, 0)' && button.backgroundColor!=='rgb(239, 239, 239)' &&
   button.backgroundColor!==getComputedStyle(document.createElement('button')).backgroundColor;
  if (style && max && max!=='none' && centered && parseFloat(style.paddingTop)>=8 && parseFloat(style.paddingLeft)>=8 &&
   parseFloat(style.borderTopWidth)>0 && parseFloat(style.borderTopLeftRadius)>=4 && colored && button.backgroundColor!==button.color) {
   result('卡片居中、有留白和圆角边框，按钮也上色了。',true);
  } else {
   result('再检查卡片的最大宽度、居中、内边距、圆角边框和按钮背景色。');
  }
  return;
 }
 if (!add || !title || !list) return;
 const error=document.createElement('p');
 error.id='preview-error';
 error.setAttribute('role','alert');
 root.append(error);
 const load=document.createElement('button');
 load.id='load';
 load.type='button';
 load.textContent='读取任务';
 if (config.stage===4) add.after(load);

 const previous=config.code;
 const program='const runtime = ('+config.runtime+')();\n'+
  'const {document,appendTask,onTaskToggle,fetch,renderTasks,showError} = runtime.api;\n'+
  'onmessage = async ({data}) => { try { postMessage({id:data.id, actions:await runtime.run(data.event)}); } catch (error) { postMessage({id:data.id,error:String(error)}); }};\n'+
  'Promise.resolve().then(async () => { '+previous+'\n}).then(() => postMessage({ready:true}), error => postMessage({error:String(error)}));';
 const url=URL.createObjectURL(new Blob([program],{type:'text/javascript'}));
 const worker=new Worker(url);
 URL.revokeObjectURL(url);
 let sequence=0;
 let reported=false;
 let pending: {id:number;resolve:()=>void;reject:(reason:Error)=>void;timer:number;row?:HTMLElement} | undefined;

 function append(text:string, done:boolean){
  const row=document.createElement('li');
  const label=document.createElement('label');
  const checkbox=document.createElement('input');
  checkbox.type='checkbox';
  checkbox.checked=done;
  label.append(checkbox,document.createTextNode(' '+text));
  row.append(label);
  list!.append(row);
  checkbox.addEventListener('change',()=>{last=send('toggle',checkbox.checked,row);observe(last);});
 }
 function apply(actions:Action[],row?:HTMLElement){
  if (!Array.isArray(actions)) return;
  for (const action of actions.slice(0,60)) {
   if (!Array.isArray(action) || typeof action[0]!=='string' || typeof action[1]!=='string') continue;
   const [kind,value,extra]=action;
   if (kind==='input') title!.value=value.slice(0,300);
   if (kind==='append') append(value.slice(0,300),extra==='done');
   if (kind==='clear') list!.replaceChildren();
   if (kind==='error') error.textContent=value.slice(0,300);
   if (kind==='style' && row && typeof extra==='string' && ['textDecoration','color','opacity'].includes(value)){
    row.style.setProperty(value==='textDecoration'?'text-decoration':value,extra.slice(0,100));
   }
  }
 }
 let missing=config.missing;
 let sample='';
 function send(name:string,checked?:boolean,row?:HTMLElement) {
  if (pending) return Promise.reject(new Error('请等上一次操作结束。'));
  return new Promise<void>((resolve,reject)=>{
   const id=++sequence;
   const timer=window.setTimeout(()=>{pending=undefined;worker.terminate();reject(new Error('执行超时，请检查循环和回调。'));},1200);
   pending={id,resolve,reject,timer,row};
   worker.postMessage({id,event:{name,value:title!.value,checked,missing,sample}});
  });
 }
 let last=Promise.resolve();
 function observe(promise:Promise<void>) {
  void promise.catch(reason=>{if (reported) error.textContent=String(reason.message);});
 }
 add.addEventListener('click',()=>{last=send('#add');observe(last);});
 load.addEventListener('click',()=>{error.textContent='';last=send('#load');observe(last);});

 const startup=window.setTimeout(()=>{worker.terminate();result('执行超时，请检查是否有无限循环。');},1700);
 worker.onerror=event=>{
  clearTimeout(startup);
  result('JavaScript 无法运行：'+event.message);
 };
 worker.onmessage=async ({data})=>{
  if (data?.id===pending?.id && pending) {
   const current=pending;
   pending=undefined;
   clearTimeout(current.timer);
   if (data.error) current.reject(new Error(String(data.error)));
   else {apply(data.actions,current.row);current.resolve();}
  } else if (data?.ready && !reported) {
   clearTimeout(startup);
   try {
    if (config.stage===3) {
     const probe='临时检查 '+config.token.slice(0,8);
     title.value=probe;
     add.click();
     await last;
     const row=list.lastElementChild as HTMLElement|null;
     const checkbox=row?.querySelector<HTMLInputElement>('input[type=checkbox]');
     if (list.children.length!==1 || !row?.textContent?.includes(probe) || !checkbox) throw new Error('点「添加」后还没有出现刚输入的任务。');
     checkbox.click();
     await last;
     const style=getComputedStyle(row);
     const gray=/^rgb\((\d+), \1, \1\)$/.test(style.color) && style.color!==getComputedStyle(list).color;
     if (!style.textDecorationLine.includes('line-through') && Number(style.opacity)>=1 && !gray) throw new Error('添加成功了，再让任务在勾选后变灰或划线。');
     row.remove();
     title.value='';
     result('添加和勾选都通过了。可以在预览里添加自己的任务。',true);
    } else {
     missing=false;
     sample='模拟任务 '+config.token.slice(0,8);
     load.click();
     await last;
     if (list.children.length!==2 || !list.children[0].textContent?.includes(sample) || !list.children[1].textContent?.includes('完成第一个网页')) throw new Error('接口成功了，列表还没显示响应里的两条任务。');
     missing=true;
     load.click();
     await last;
     if (!/404|找不到|不存在|未找到/.test(error.textContent||'')) throw new Error('试试检查 response.ok，并在收到 404 时显示提示。');
     missing=config.missing;
     sample='';
     list.replaceChildren();
     load.click();
     await last;
     result('正常数据和 404 都通过了。可以切换响应再试一次。',true);
    }
   } catch (reason) {
    missing=config.missing;
    sample='';
    result(reason instanceof Error?reason.message:'没有收到有效的运行结果。');
   }
   reported=true;
  } else if (data?.error && !reported) {
   clearTimeout(startup);
   reported=true;
   result('JavaScript 无法运行：'+String(data.error));
  }
 };
}

export function previewDocument(options:{html:string;css:string;code:string;stage:number;token:string;dark:boolean;missing:boolean}) {
 const nonce=options.token.replaceAll('-','');
 const config=JSON.stringify({...options,nonce,runtime:learnerRuntime.toString()}).replaceAll('<','\\u003c');
 return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+
  '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'nonce-'+nonce+'\'; style-src \'nonce-'+nonce+'\'; worker-src blob:; base-uri \'none\'; form-action \'none\'">'+
  '<meta name="viewport" content="width=device-width, initial-scale=1">'+
  '<style nonce="'+nonce+'">:root{color-scheme:'+(options.dark?'dark':'light')+';font:16px/1.5 system-ui,sans-serif}*{box-sizing:border-box}body{margin:0;padding:14px;overflow-wrap:anywhere}input,button{font:inherit;max-width:100%;margin:2px}input[type=checkbox]{width:auto}button{cursor:pointer}button:focus-visible,input:focus-visible{outline:2px solid #4e8ddc;outline-offset:2px}li label{color:inherit;text-decoration:inherit}#preview-error{color:light-dark(#a51b26,#ffa6aa)}</style>'+
  '</head><body><div id="preview"></div><script nonce="'+nonce+'">('+renderPreview.toString()+')('+config+','+validateStageOneChecklist.toString()+');</script></body></html>';
}

