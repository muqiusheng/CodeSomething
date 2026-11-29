import {BookmarkButton,learningBookmarkTarget} from '../bookmarks/BookmarkButton';
import {useBookmarks} from '../bookmarks/BookmarksProvider';
import {localState} from '../../api/browser-state.mjs';
import {PublishedProjects} from './ProjectStudio';
import {useState,useRef,useEffect} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight,Search,Terminal,Database,Server,ClipboardList,Layers3,School,Trophy,Eye,LayoutGrid,List,Clock3,ChevronDown,Check} from 'lucide-react';
import {StackedMetadata} from '../../components/leibox/stacked-metadata/StackedMetadata';
import {ProjectPreviewArt} from './ProjectPreviewArt';
import {groupedLessons,modulesForCourse} from '../learning/journey/catalog';
import {JourneyDirectory} from '../learning/journey/JourneyDirectory';
import {useLearningProgress} from '../../hooks/useLearningProgress';
import {websiteProjects, type WebsiteCourse} from './website-progress';

function ProjectProgress({courseId,version,fallback}:{courseId:string;version:string;fallback:string}){
 const {progress}=useLearningProgress('/learning/progress/'+courseId+'/'+version);
 if(progress?.projectCompleted)return <span className="project-progress-badge"><Check size={14} aria-hidden="true"/>已通关</span>;
 if(progress&&progress.completedCount>0)return <span className="project-progress-count">已完成 {progress.completedCount}/{progress.totalCodeStages} 关</span>;
 return <span><Clock3 size={14} aria-hidden="true"/>{fallback}</span>;
}

const projects = [
 {id:'backend-foundations',name:'HTTP / JSON 基础',tag:'基础项目',desc:'让浏览器打开你写的 Java 程序。它能返回任务数据，也会说明为什么找不到某条任务。',skills:'Java / HTTP / JSON',sessions:'8章 · 可学习',icon:Terminal},
 {id:'sql-foundations',name:'任务数据实验室',tag:'基础项目',desc:'给待办网站准备一张任务表。存下任务后，还能按条件查出来、修改或删除。',skills:'MySQL / SQL / 数据建模',sessions:'6章 · 可学习',icon:Database},
 {id:'boot-foundations',name:'接口启动实验室',tag:'基础项目',desc:'搭一个 Spring Boot 后台，让浏览器请求的任务从数据库里读出来。',skills:'Spring Boot / Maven / JDBC',sessions:'4章 · 可学习',icon:Server},
 {id:'task-manager',name:'个人任务管理',tag:'项目 A',desc:'做出能保存、查找、修改和删除任务的后台，再用现有网页练习接上自己的接口。',skills:'Spring Boot / MySQL / REST',sessions:'6关 · 可学习',icon:ClipboardList},
 {id:'collaboration',name:'学习计划与任务协作',tag:'项目 B',desc:'做一个多人协作网站，让成员登录后看到自己的计划，并按权限分配任务。',skills:'鉴权 / 分页 / 事务 / 部署',sessions:'8关 · 可学习',icon:Layers3},
 {id:'tlias',name:'Tlias教务管理实战',tag:'项目 B',desc:'做一个可登录的教务网站，在网页上管理部门、员工、班级和学员。按资料运行并自查。',skills:'Spring Boot / MyBatis / Vue / Docker',sessions:'14章 · 56小节 · 资料实战',icon:School},
 {id:'independent',name:'独立作品',tag:'作品 C',desc:'选一个自己想解决的问题，做成能运行、能演示的网站，并说清楚它是怎么做出来的。',skills:'自主设计 / 独立实现 / 讲解',sessions:'自主选题 · 可开始',icon:Trophy},
];
const projectTarget=(project:(typeof projects)[number])=>learningBookmarkTarget(project.name,'课外项目库','/projects/'+project.id);
function readFavorites(){try{const value:unknown=JSON.parse(localState.getItem('cs-favorites')||'[]');return Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'):[]}catch{return []}}
export function ProjectBrowser(){const [filter,setFilter]=useState('全部');const [query,setQuery]=useState('');const [layout,setLayout]=useState('list');
 const [expandedProject,setExpandedProject]=useState<string|null>(null);
 const store=useBookmarks();
 const favorites=new Set(store?.items.map(item=>item.id));
 const imported=useRef(false);
 useEffect(()=>{
  if(imported.current||!store||store.loading)return;
  imported.current=true;
  for(const id of readFavorites()){
   const project=projects.find(item=>item.id===id);
   if(!project)continue;
   void store.ensure(projectTarget(project)).then(saved=>{
    if(!saved)return;
    try{localState.setItem('cs-favorites',JSON.stringify(readFavorites().filter(item=>item!==id)));}catch{/* The server copy remains available. */}
   });
  }
 },[store]);
 const visible=projects.filter(p=>(filter==='全部'||p.tag===filter||(filter==='已收藏'&&favorites.has(projectTarget(p).id)))&&`${p.name}${p.skills}`.toLowerCase().includes(query.toLowerCase()));
 return <div className="page project-library"><div className="page-title"><h1>课外项目库</h1><Link className="button secondary" to="/projects/studio">按兴趣选项目<ArrowRight size={15} aria-hidden="true"/></Link></div><div className="filter-row"><div className="segmented">{['全部','基础项目','项目 A','项目 B','作品 C','已收藏'].map(item=><button key={item} className={filter===item?'active':''} aria-pressed={filter===item} onClick={()=>setFilter(item)}>{item}</button>)}</div><div className="project-controls"><label className="search"><Search size={15} aria-hidden="true"/><span className="sr-only">搜索项目</span><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜索项目或技术…"/></label><div className="layout-toggle" role="group" aria-label="项目展示方式"><button aria-label="卡片布局" aria-pressed={layout==='grid'} onClick={()=>setLayout('grid')}><LayoutGrid size={16} aria-hidden="true"/></button><button aria-label="列表布局" aria-pressed={layout==='list'} onClick={()=>setLayout('list')}><List size={17} aria-hidden="true"/></button></div></div></div><div className={`project-grid ${layout==='list'?'project-list':''}`}>{visible.map(p=>{
 const courseId=p.id==='backend-foundations'?'http-json-basics':p.id==='independent'?'portfolio':p.id;
 const version=Object.hasOwn(websiteProjects,courseId)?websiteProjects[courseId as WebsiteCourse].version:undefined;
 const lessonModules=modulesForCourse(courseId);
 const lessonCount=lessonModules.reduce((count,index)=>count+groupedLessons[index].length,0);
 const lessonsOpen=expandedProject===p.id;
 const lessonsId=`project-lessons-${p.id}`;
 return <article key={p.id} className="project-card" data-pointer-surface="hover">{layout==='list'?<Link className="project-row-icon" to={`/projects/${p.id}`} aria-label={`打开${p.name}`}><p.icon size={24} aria-hidden="true"/></Link>:<Link to={`/projects/${p.id}`} className="project-art foundation-project-art project-preview-trigger" aria-label={`打开${p.name}`}><ProjectPreviewArt kind={p.id} Icon={p.icon}/><span className="preview-overlay"><Eye size={17} aria-hidden="true"/>查看章节</span></Link>}<div className="project-info"><div className="project-card-heading"><Link to={`/projects/${p.id}`}><h2>{p.name}</h2></Link><BookmarkButton target={projectTarget(p)}/></div><p>{p.desc}</p><StackedMetadata tags={p.skills.split(' / ')}/><div className="project-foot">{version?<ProjectProgress courseId={courseId} version={version} fallback={p.sessions}/>:<span><Clock3 size={14} aria-hidden="true"/>{p.sessions}</span>}<div className="project-directory-links"><Link to={`/projects/${p.id}`}>查看目录<ArrowRight size={13} aria-hidden="true"/></Link>{lessonCount>0&&<button type="button" className="button secondary project-lessons-toggle" aria-expanded={lessonsOpen} aria-controls={lessonsId} onClick={()=>setExpandedProject(lessonsOpen?null:p.id)}>
  {lessonsOpen?'收起课次':`展开课次 · ${lessonCount} 节`}<ChevronDown size={14} aria-hidden="true"/>
 </button>}</div></div></div>
 {lessonCount>0&&<div className="project-card-lessons" id={lessonsId} hidden={!lessonsOpen}>
  {lessonsOpen&&<JourneyDirectory selection={lessonModules} label={`${p.name}课次`}/>}
 </div>}
 </article>})}</div>{visible.length===0&&<div className="empty-panel"><Search size={30} aria-hidden="true"/><h2>{filter==='已收藏'?'还没有收藏项目':'没有匹配项目'}</h2><button className="button secondary" onClick={()=>{setFilter('全部');setQuery('')}}>查看全部项目</button></div>}<PublishedProjects/></div>
}

