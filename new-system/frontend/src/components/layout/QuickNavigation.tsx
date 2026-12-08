// shadcn/ui Command composition, adapted to the project's CSS. See command.source.json.
import {useState,useEffect,useRef} from 'react';
import {useNavigate,useLocation} from 'react-router-dom';
import {Command} from 'cmdk';
import {Bookmark,Search,ArrowUpRight,GraduationCap,Home,Folder,Compass,RotateCcw,Trophy,Settings,UserRound,MessageSquarePlus,Network} from 'lucide-react';
import {Modal} from '../ui/modal';
import {BookOpenCheck} from 'lucide-react';
import {newTab} from './NewTabLink';
import {useOnboarding} from '../../features/onboarding/OnboardingProvider';
const destinations=[['首页','/learn',Home,'学习 工作台 home'],['课内课程','/school',GraduationCap,'课内实验 课内实战 校园 课程作业 数据库原理 信息安全技术 school'],['复习与错题','/reviews',RotateCcw,'备考 考试 review'],['知识图谱','/graph',Network,'图谱 知识点 依赖 复习 数据库 信息安全 graph'],['我的收藏','/bookmarks',Bookmark,'稍后再看 书签 收藏 bookmarks'],['留言板','/feedback',MessageSquarePlus,'反馈 建议 留言 管理员 feedback'],['从零做网站','/path',Compass,'课外探索 学习路径 建站 HTTP Java SQL'],['项目库','/projects',Folder,'课外项目 实战 projects'],['独立作品','/portfolio',Trophy,'portfolio'],['互动微练','/learn/foundations',BookOpenCheck,'HTTP SQL Spring Boot'],['个人中心','/profile',UserRound,'学习画像 profile'],['设置','/settings',Settings,'settings']] as const;
const optionalPaths=new Set<string>(['/path','/projects','/portfolio','/learn/foundations']);
export function QuickNavigation({explore=false}:{explore?:boolean}){
 const entries=explore
  ? destinations.filter(([,path])=>optionalPaths.has(path)||['/learn','/graph','/bookmarks','/profile','/settings'].includes(path))
  : destinations.filter(([,path])=>!optionalPaths.has(path));const [open,setOpen]=useState(false);const onboarding=useOnboarding();const navigate=useNavigate();const location=useLocation();const trigger=useRef<HTMLButtonElement>(null);
 useEffect(()=>{function key(e:KeyboardEvent){if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[data-onboarding-tour][open]')){e.preventDefault();setOpen(previous=>!previous)}}document.addEventListener('keydown',key);return()=>document.removeEventListener('keydown',key)},[]);
 useEffect(()=>setOpen(false),[location.pathname]);
 return <><button className="quick-trigger" ref={trigger} onClick={()=>setOpen(true)} aria-label="快捷导航"><Search size={14} aria-hidden="true"/><span>快速前往</span><kbd>Ctrl K</kbd></button><Modal open={open} onOpenChange={value=>{setOpen(value);if(!value)requestAnimationFrame(()=>trigger.current?.focus())}} title="快速前往" description="输入页面名称，或用方向键选择后按 Enter。" className="command-modal"><Command label="页面导航" loop><div className="command-input"><Search size={17} aria-hidden="true"/><Command.Input aria-label="搜索页面" placeholder="搜索页面或课程…" autoFocus/></div><Command.List><Command.Empty>没有找到匹配页面</Command.Empty><Command.Group heading="学习空间">{entries.map(([name,path,Icon,keyword])=><Command.Item key={path} value={`${name} ${keyword}`} onSelect={()=>{setOpen(false);const shared=explore&&['/graph','/bookmarks','/profile','/settings'].includes(path);if(explore&&path==='/learn'){try{sessionStorage.setItem('cs-tab-space','school');}catch{}}navigate(shared?`${path}?space=explore`:path);requestAnimationFrame(()=>document.getElementById('main')?.focus())}}><Icon size={17} aria-hidden="true"/><span>{explore&&path==='/learn'?'返回课内学习':name}</span></Command.Item>)}
 {!explore&&<Command.Item value="课外探索 建站 项目库 互动微练" onSelect={()=>{setOpen(false);window.open('/path',newTab.target,newTab.rel.replace(' ',','));}}><Compass size={17} aria-hidden="true"/><span>课外探索（新标签页）</span><ArrowUpRight size={14} aria-hidden="true"/></Command.Item>}{onboarding&&<Command.Item value="新手指南与新功能 导览 更新 onboarding" onSelect={()=>{setOpen(false);requestAnimationFrame(onboarding.openCenter)}}><BookOpenCheck size={17} aria-hidden="true"/><span>新手指南与新功能</span></Command.Item>}</Command.Group></Command.List><div className="command-footer"><span>↑ ↓ 选择</span><span>Enter 前往</span><span>Esc 关闭</span></div></Command></Modal></>}

