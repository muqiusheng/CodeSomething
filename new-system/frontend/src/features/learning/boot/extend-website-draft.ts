export type WebsiteFeature = 'read'|'create'|'full';

const earlyScript = (feature:WebsiteFeature)=>`
const list = document.querySelector('#tasks');
const error = document.querySelector('#error');
const input = document.querySelector('#title');
async function request(options) {
  const response = await fetch('/api/tasks', options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || '请求失败：' + response.status);
  }
  return response.json();
}
async function loadTasks() {
  const data = await request();
  const rows = Array.isArray(data) ? data : data.items;
  list.replaceChildren(...rows.map(task => {
    const row = document.createElement('li');
    row.textContent = task.title;
    return row;
  }));
  error.textContent = '';
}
${feature==='create'?`document.querySelector('#add-form').addEventListener('submit', async event => {
  event.preventDefault();
  try {
    await request({method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({title: input.value, completed: false})});
    input.value = '';
    await loadTasks();
  } catch (failure) { error.textContent = failure.message; }
});`:''}
loadTasks().catch(failure => { error.textContent = failure.message; });
`;

export function extendWebsiteDraft(template:string,html:string,css:string,feature:WebsiteFeature){
 const parser=new DOMParser();
 // Parse the learner's source as inert text. It is never mounted in this application.
 const fragment=document.createElement('template');
 fragment.innerHTML=html;
 const shell=fragment.content.querySelector('main.card');
 const input=shell?.querySelector<HTMLInputElement>('input#title');
 const add=shell?.querySelector<HTMLButtonElement>('button#add');
 const list=shell?.querySelector('ul#tasks');
 if(!shell?.querySelector('h1')||!input||!add||!list||input.closest('form')||add.closest('form'))return null;

 const output=parser.parseFromString(template,'text/html');
 const originalForm=output.querySelector<HTMLFormElement>('#add-form')!;
 const form=originalForm.cloneNode(false) as HTMLFormElement;
 const label=shell.querySelector('label[for="title"]');
 if(label)form.append(label);
 input.replaceWith(form);
 add.type='submit';
 form.append(input,add);
 output.title=shell.querySelector('h1')!.textContent||output.title;
 if(feature==='full'){
  for(const selector of ['#controls .row','#lookup-form','#feedback','#error']){
   const element=output.querySelector(selector);
   if(element)shell.append(element);
  }
  const paging=output.querySelector('#previous')?.parentElement;
  if(paging)list.after(paging);
  const controls=output.querySelector('#controls')!.cloneNode(false) as HTMLFieldSetElement;
  controls.append(...shell.childNodes);
  shell.append(controls);
 }else{
  shell.append(output.querySelector('#error')!);
  if(feature==='read')add.disabled=true;
  output.querySelector('script')!.textContent=earlyScript(feature);
 }
 output.body.querySelector('main')!.replaceWith(shell);
 const style=output.createElement('style');
 style.textContent=css.replace(/<\/style/gi,'<\\/style');
 output.head.append(style);
 return '<!doctype html>\n'+output.documentElement.outerHTML;
}
