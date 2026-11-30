import {LearningBookmark} from '../../bookmarks/BookmarkButton';
import {localState} from '../../../api/browser-state.mjs';
import {PracticeExpected,PracticeTarget} from '../shared/PracticeInstruction';
import {TaskLink} from '../../../components/layout/NewTabLink';
import {WorkspaceOutline} from '../shared/WorkspaceOutline';
import {WorkspaceLayout} from '../shared/WorkspaceLayout';
import {WorkspaceDivider} from '../shared/WorkspaceDivider';
import {WorkspaceTaskPane} from '../shared/WorkspaceTaskPane';
import {LocalProjectGuide} from '../shared/LocalProjectGuide';
import {WorkspaceToolsModal} from '../shared/WorkspaceToolsModal';
import {ReferenceDrawerModal} from '../shared/ReferenceDrawerModal';
import {useEffect,useRef,useState,type MouseEvent} from 'react';
import {Link,useParams,useSearchParams} from 'react-router-dom';
import {CodeEditor} from '../../../components/code/CodeEditor';
import {LocalDirectorySave} from '../../../components/code/LocalDirectorySave';
import {tliasChapters,tliasStarter,tliasStorageKey,parseTliasDraft,validTliasPath} from './tlias-course';
import '../../../styles/tlias-learning.css';

const material='/materials/tlias/';
export function LocalMaterialLinks({courseId}:{courseId:string}){
 if(!['sql-foundations','boot-foundations','task-manager','collaboration'].includes(courseId))return null;
 return <section className="local-material-links" aria-label="本机资料课程"><p>{courseId==='sql-foundations'?'补充讲义：先读SQL与约束，再结合当前任务练习；多表查询和事务在Tlias实战使用。':'已加入本机JavaWeb资料：Tlias使用独立Boot 3.2.10/MyBatis工程，可在完成项目A后学习。'}</p><div className="button-row">{courseId==='sql-foundations'&&<a href={material+'mysql-basic.pdf#page=14'} target="_blank" rel="noreferrer">阅读MySQL基础讲义</a>}<Link to="/projects/tlias">查看Tlias完整业务实战</Link></div></section>;
}

function readPosition(){try{const id=localState.getItem('cs-tlias-chapter-v1');return tliasChapters.some(c=>c.id===id)?id:'start'}catch{return 'start'}}
function readStep(chapter:string){try{return localState.getItem('cs-tlias-step-v1-'+chapter)||'1'}catch{return '1'}}
function pickTliasFile(fileSpec:string,files:Record<string,string>):string|undefined{
 const keys=Object.keys(files);
 const tokens=fileSpec.split(/[、,，/\s]+/).map(s=>s.trim()).filter(Boolean);
 for(const token of tokens){
  if(token in files)return token;
  const match=keys.find(k=>k===token||k.endsWith('/'+token));
  if(match)return match;
 }
 return undefined;
}
function MaterialReader(){
 const [text,setText]=useState(''),[status,setStatus]=useState(''),[selected,setSelected]=useState('api.txt');
 async function load(name:string){setSelected(name);setText('');setStatus('正在读取资料…');try{const r=await fetch(material+name);if(!r.ok)throw new Error('HTTP '+r.status);const content=await r.text();if(content.trimStart().startsWith('<!doctype'))throw new Error('文件未部署');setText(content);setStatus('')}catch(e){setStatus('资料读取失败：'+(e as Error).message)}}
 return <section className="practice-ref-card tlias-source"><h3>查阅原始接口与表结构</h3><p>以下来自配套资料，可对照参数和响应。网页正文是围绕同一工程重新组织的开发指引。</p><div className="button-row">{[['api.txt','接口文档'],['schema.txt','班级与学员表'],['log-schema.txt','操作日志表']].map(([file,label])=><button type="button" key={file} className="button secondary" aria-pressed={selected===file&&!!text} onClick={()=>void load(file)}>{label}</button>)}</div>{status&&<p role="status">{status}</p>}{text&&<pre className="tlias-original" tabIndex={0} role="region" aria-label="原始资料正文">{text}</pre>}</section>;
}

export function TliasLearning({overview=false}:{overview?:boolean}){
 const {chapter:chapterId}=useParams();const [params,setParams]=useSearchParams();
 const chapterIndex=tliasChapters.findIndex(c=>c.id===chapterId),chapter=tliasChapters[Math.max(0,chapterIndex)];
 const requested=Number(params.get('step')||readStep(chapter.id));const current=Number.isInteger(requested)&&requested>=1&&requested<=chapter.steps.length?requested-1:0;
 const lesson=chapter.steps[current];const [mode,setMode]=useState<'reading'|'coding'>('reading');
 const [draftError,setDraftError]=useState(''),[storageBlocked,setStorageBlocked]=useState(false);
 const [files,setFiles]=useState<Record<string,string>>(()=>{try{return parseTliasDraft(localState.getItem(tliasStorageKey))}catch{return {...tliasStarter}}});
 const [selected,setSelected]=useState(()=>pickTliasFile(lesson.file,files)||'src/main/java/dev/codesomething/tlias/Application.java');
 const [newPath,setNewPath]=useState('src/main/java/dev/codesomething/tlias/HealthController.java');
 const revision=useRef<string|null>(null);const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{try{revision.current=localState.getItem(tliasStorageKey);parseTliasDraft(revision.current)}catch(e){setStorageBlocked(true);setDraftError('原草稿无法读取，已保留原数据。可先编辑并保存到本地目录；浏览器草稿暂不覆盖。'+(e as Error).message)}},[]);
 useEffect(()=>{const update=(e:StorageEvent)=>{if(e.key===tliasStorageKey){setStorageBlocked(true);setDraftError('另一个标签页修改了此工程。当前内容仍保留，请先保存到本地目录，再刷新读取最新草稿。')}};window.addEventListener('storage',update);return()=>window.removeEventListener('storage',update)},[]);
 useEffect(()=>{if(!overview&&chapterIndex>=0)try{localState.setItem('cs-tlias-chapter-v1',chapter.id)}catch{setDraftError('阅读位置暂不能保存；可收藏当前网址继续。')}},[overview,chapter.id,chapterIndex]);
 useEffect(()=>{if(!overview&&chapterIndex>=0)try{localState.setItem('cs-tlias-step-v1-'+chapter.id,String(current+1))}catch{setDraftError('小节位置暂不能保存；可收藏当前网址继续。')}},[overview,chapter.id,chapterIndex,current]);
 useEffect(()=>{
  const match=pickTliasFile(lesson.file,files);
  if(match)setSelected(match);
  const pane=document.querySelector<HTMLElement>('.tlias-layout .tlias-teaching');
  if(pane)pane.scrollTop=0;
 },[chapter.id,current,lesson.file]);
 function change(next:Record<string,string>){setFiles(next);if(storageBlocked)return;try{if(localState.getItem(tliasStorageKey)!==revision.current){setStorageBlocked(true);setDraftError('工程已在其他标签页变化。请先保存当前内容到本地目录，再刷新。');return}const raw=JSON.stringify(next);localState.setItem(tliasStorageKey,raw);revision.current=raw;setDraftError('')}catch{setStorageBlocked(true);setDraftError('浏览器草稿未保存，当前编辑仍在内存中。请保存到本地目录后继续。')}}
 function create(){const name=newPath.trim();if(!validTliasPath(name)){setDraftError('请使用项目内相对路径，如src/main/java/dev/codesomething/tlias/Dept.java；支持Java/XML/SQL/配置/笔记文件。');return}if(!(name in files)){const java=name.endsWith('.java');const packageName=name.replace(/^src\/(main|test)\/java\//,'').split('/').slice(0,-1).join('.');change({...files,[name]:java?`package ${packageName};\n\npublic class ${name.split('/').pop()!.replace('.java','')} {\n}\n`:''})}setSelected(name)}
 function move(index:number,event?:MouseEvent<HTMLButtonElement>){const byKeyboard=!event||event.detail===0;if(!byKeyboard)event?.currentTarget.blur();const next=new URLSearchParams(params);next.set('step',String(index+1));setParams(next);requestAnimationFrame(()=>{const pane=document.querySelector<HTMLElement>('.tlias-layout .tlias-teaching');if(pane)pane.scrollTop=0;if(byKeyboard)heading.current?.focus({preventScroll:true})})}
 if(!overview&&chapterIndex<0)return <div className="page"><h1>没有找到这一章</h1><Link to="/projects/tlias">返回Tlias课程目录</Link></div>;
 if(overview)return <div className="page tlias-overview"><Link className="back-link" to="/projects">← 返回项目</Link><div className="page-title"><h1>Tlias教务管理实战</h1><LearningBookmark title="Tlias教务管理实战" source="课外项目库"/><span className="text-pill">项目 B · 资料实战</span></div><p className="tlias-lead">从最小Boot工程亲手完成部门、员工、班级和学员管理，再加入事务、登录、操作日志、Vue联调与Docker部署。</p><p>建议在完成SQL、Boot基础和项目A后开始；与“学习计划与任务协作”同属完整业务阶段，可按兴趣选择。资料中的MyBatis会在本项目从部门查询开始学习。</p><div className="tlias-summary"><p><strong>{tliasChapters.length}章 · {tliasChapters.reduce((n,c)=>n+c.steps.length,0)}个动手小节</strong><br/>每次约一小时：读本节原理，改当前工程，运行并记录结果；复杂章节可分多天。</p><p><strong>一份工程持续开发</strong><br/>仅预置Maven、启动类和端口；切换章节、回看和刷新均保留自己的草稿。</p></div><div className="button-row"><TaskLink className="button primary" to={'/learn/tlias/'+readPosition()}>开始 / 继续实战</TaskLink><a className="button secondary" href={material+'mysql-basic.pdf'} target="_blank" rel="noreferrer">MySQL基础讲义 · 95页</a></div><p className="tlias-scope">当前提供教学、原始资料和网页工程草稿；运行步骤使用独立Tlias工程，保存到本地后执行Maven/数据库命令。尚未接入网站隔离运行与自动判题；阅读位置不计入能力通过。</p><ol className="tlias-chapters">{tliasChapters.map((c,i)=><li key={c.id}><TaskLink to={'/learn/tlias/'+c.id}><span className="tlias-number">{String(i+1).padStart(2,'0')}</span><div><h2>{c.title}</h2><p>{c.goal}</p><small>{c.steps.length}小节 · {c.steps.map(s=>s.title).join(' / ')}</small></div></TaskLink></li>)}</ol><section className="detail-section"><h2>MySQL资料怎么用</h2><p><a href={material+'mysql-basic.pdf#page=14'} target="_blank" rel="noreferrer">基础篇 · 95页</a>：SQL与约束用于入门实验室；多表查询用于教务关系，事务用于员工与经历一起保存。</p><p><a href={material+'mysql-advanced.pdf#page=8'} target="_blank" rel="noreferrer">进阶篇 · 142页</a>：在业务跑通后按需学习索引、执行计划与锁，带着自己的查询验证。</p><p><a href={material+'mysql-operations.pdf'} target="_blank" rel="noreferrer">运维篇 · 83页</a>：部署后排查日志；主从、分库分表、读写分离为选学，不增加入门门槛。</p></section>{chapter.id==='frontend'&&<p>还没有前端基础时，可先回到<Link to="/learn/task-manager/1.0/a-read?tab=%E4%BB%BB%E5%8A%A1">项目A的可选页面入门实践</Link>练习HTML、事件与fetch；Tlias继续当前工程，联调使用/depts及code/msg/data响应契约。</p>}<MaterialReader/></div>;
 const outline=tliasChapters.flatMap((item,index)=>item.steps.map((step,stepIndex)=>({
  id:item.id+'/'+stepIndex,title:step.title,group:(index+1)+'. '+item.title,
  href:'/learn/tlias/'+item.id+'?step='+(stepIndex+1),done:false,
 })));
 return <div className="page boot-learning tlias-learning"><div className="tlias-top"><Link to="/projects/tlias">← Tlias课程目录</Link><span>第{chapterIndex+1}/{tliasChapters.length}章 · 同一工程</span><Link to="/projects/task-manager">回看项目A</Link></div><WorkspaceOutline items={outline} current={chapter.id+'/'+current} showProgress={false}>
 <WorkspaceLayout className="boot-content workshop-layout tlias-layout" showReport={false}>
 <WorkspaceTaskPane className="tlias-teaching" foldable={false}><div className="bookmark-heading"><h1>{chapter.title}</h1><LearningBookmark title={chapter.title} source="Tlias教务管理实战"/></div><p className="tlias-lead">{chapter.goal}</p><article className="tlias-lesson"><small>小节 {current+1} / {chapter.steps.length}</small><h2 ref={heading} tabIndex={-1}>{lesson.title}</h2><PracticeTarget file={lesson.file}>{lesson.action}</PracticeTarget><ReferenceDrawerModal title={`参考与自查 · ${lesson.title}`} syntax={lesson.sample?<section className="practice-ref-card"><h3>关键语法提示</h3><pre tabIndex={0} role="region" aria-label="关键语法提示"><code>{lesson.sample}</code></pre></section>:undefined} acceptance={<div className="practice-ref-stack"><section className="practice-ref-card"><h3>已有成果与下一章承接</h3><p><strong>开始时：</strong>{chapter.before}</p><p><strong>完成后：</strong>{chapter.after}</p></section><section className="practice-ref-card"><h3>本章自查清单</h3><ul className="practice-ref-list">{chapter.checks.map(c=><li key={c}>{c}</li>)}</ul><p>按自己的真实运行结果自查，平台尚未自动验证本项目。</p></section></div>} clinic={<section className="practice-ref-card"><h3>原理与排查</h3><p>{lesson.why}</p><p>{lesson.pitfall}</p></section>} running={<div className="practice-ref-stack"><section className="practice-ref-card"><h3>对应课程与阅读资料</h3><p>参考章节：{chapter.source}</p>{chapter.reading&&<p><a href={material+chapter.reading.file+'#page='+chapter.reading.page} target="_blank" rel="noreferrer">{chapter.reading.label} ↗</a></p>}<p>建议先亲手搭建并实现当前小节，遇到具体卡点再对照讲义与接口文档。</p></section><MaterialReader/></div>} hasClinic/><PracticeExpected>{lesson.expected}</PracticeExpected><div className="button-row"><button type="button" className="button secondary" disabled={current===0} onClick={e=>move(current-1,e)}>上一小节</button><button type="button" className="button primary" disabled={current===chapter.steps.length-1} onClick={e=>move(current+1,e)}>下一小节</button></div></article>{chapter.id==='frontend'&&<p>还没有前端基础时，可先回到<Link to="/learn/task-manager/1.0/a-read?tab=%E4%BB%BB%E5%8A%A1">项目A的可选页面入门实践</Link>练习HTML、事件与fetch；Tlias继续当前工程，联调使用/depts及code/msg/data响应契约。</p>}<div className="tlias-pagination">{chapterIndex>0&&<Link to={'/learn/tlias/'+tliasChapters[chapterIndex-1].id}>← 上一章</Link>}{chapterIndex<tliasChapters.length-1&&<Link to={'/learn/tlias/'+tliasChapters[chapterIndex+1].id}>下一章：{tliasChapters[chapterIndex+1].title} →</Link>}</div></WorkspaceTaskPane><WorkspaceDivider/><aside className="tlias-project boot-workspace-panel" aria-label="本项目工程"><div className="tlias-project-header" data-tour="explore-code"><h2>我的 Tlias 工程</h2><div className="tlias-code-actions">
 <button type="button" className="button secondary" onClick={()=>setMode(mode==='coding'?'reading':'coding')}>{mode==='coding'?'只读查看':'打开代码草稿'}</button>
 <label className="button secondary">读取本地工程<input name="tlias-directory" className="sr-only" type="file" {...{webkitdirectory:'',directory:''}} onChange={e=>{const list=Array.from(e.target.files||[]);e.target.value='';void (async()=>{try{const next:Record<string,string>={};let total=0;for(const file of list){const path=file.webkitRelativePath.split('/').slice(1).join('/');if(!validTliasPath(path))continue;total+=file.size;if(file.size>65536||total>1048576)throw new Error('单文件最多64KiB，源码合计最多1MiB。');next[path]=await file.text()}if(!Object.keys(next).length)throw new Error('请选包含pom.xml的Tlias工程根目录。');change(next);setSelected(Object.keys(next)[0]);setMode('reading')}catch(e){setDraftError((e as Error).message)}})()}}/></label>
 <WorkspaceToolsModal title="Tlias 工程工具" description="保存与导出当前 Tlias 工程文件，或查看本机运行步骤。">
  <section className="workspace-tool-card">
   <div className="workspace-tool-card-head"><div><h3>导出与保存工程</h3><p>将网页里的 Tlias 源码保存到独立本地目录（如 tlias-learning）。</p></div></div>
   <div className="workspace-tool-actions"><LocalDirectorySave files={files}/></div>
  </section>
  <LocalProjectGuide flat courseId="tlias" configuration={tliasStarter}/>
  <section className="workspace-tool-card">
   <h3>如何运行这个项目</h3>
   <p>保存到独立 <code>tlias-learning</code> 目录。在目录内执行以下命令，数据库章起先配置自己的数据库环境变量。</p>
   <pre tabIndex={0} role="region" aria-label="Tlias运行命令">{'mvn test\nmvn spring-boot:run'}</pre>
   <p>服务端口 <code>8096</code>；请求 <code>http://127.0.0.1:8096/health</code>。这里没有接入网站自动运行按钮；自查按真实响应填写在 <code>RUN.md</code>。</p>
  </section>
 </WorkspaceToolsModal>
 </div></div>{mode==='coding'?<div className="tlias-new-file-row"><label className="tlias-new-file" htmlFor="tlias-new-file-path">新文件路径</label><input id="tlias-new-file-path" name="project-file-path" autoComplete="off" spellCheck={false} value={newPath} onChange={e=>setNewPath(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();create()}}}/><button type="button" className="button secondary tlias-create-file-btn" onClick={create}>创建 / 打开文件</button></div>:null}
 <div className="workspace-files" role="group" aria-label="Tlias工程文件">
  {Object.keys(files).map(path=><button key={path} title={path} aria-pressed={path===selected} onClick={()=>setSelected(path)}>{path.split('/').pop()}</button>)}
 </div>
 <CodeEditor readOnly={mode==='reading'} wordWrap={false} path={selected} value={files[selected]||''}
  onChange={value=>change({...files,[selected]:value})}/>
 {draftError&&<p role="alert">{draftError}</p>}<p className="tlias-scope">阅读位置会续接，不生成平台自动检查或能力证据。</p></aside></WorkspaceLayout></WorkspaceOutline></div>;
}
