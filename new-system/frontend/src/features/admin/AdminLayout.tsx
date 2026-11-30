import {BrandMark} from '../../components/layout/BrandMark';
import {useEffect, useRef, useState} from 'react';
import {Link, NavLink, Navigate, Route, Routes, useLocation} from 'react-router-dom';
import {
  Activity,
  BookOpen,
  FileClock,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Server,
  Settings,
  UsersRound,
  X,
} from 'lucide-react';
import {ThemeToggle} from '../../components/shared/ThemeControls';
import {PersonalMenu} from '../../components/layout/PersonalMenu';
import {AdminOverview} from './AdminOverview';
import {AdminUsers} from './AdminUsers';
import {AdminSubmissions} from './AdminSubmissions';
import {AdminSchool} from './AdminSchool';
import {AdminRunners} from './AdminRunners';
import {AdminAudit} from './AdminAudit';
import {AdminQuestions} from './AdminQuestions';
import {AdminCommunity} from './AdminCommunity';
import {AdminSettings} from './AdminSettings';
import {useAdminPreferences} from './admin-preferences';
import {localState, scopedKey} from '../../api/browser-state.mjs';
import '../../styles/admin.css';

const views = [
  {key: 'overview', label: '概览', icon: LayoutDashboard, screen: AdminOverview},
  {key: 'users', label: '用户管理', icon: UsersRound, screen: AdminUsers},
  {key: 'submissions', label: '评测作业', icon: Activity, screen: AdminSubmissions},
  {key: 'school', label: '课内实验', icon: GraduationCap, screen: AdminSchool},
  {key: 'community', label: '公告与留言', icon: Megaphone, screen: AdminCommunity},
  {key: 'questions', label: '题库', icon: BookOpen, screen: AdminQuestions},
  {key: 'runners', label: '运行环境', icon: Server, screen: AdminRunners},
  {key: 'audit', label: '审计日志', icon: FileClock, screen: AdminAudit},
  {key: 'settings', label: '设置', icon: Settings, screen: AdminSettings},
];

export function AdminLayout() {
  const {pathname} = useLocation();
  const {home, density} = useAdminPreferences();
  const navigation = useRef<HTMLElement>(null);
  const title = views.find(view => pathname === '/admin/' + view.key)?.label;

  const [menu, setMenu] = useState(false);
  const [sidebarExpanded, setSidebarExpanded] = useState(() => {
    try { return localState.getItem('cs-admin-sidebar') !== 'collapsed'; }
    catch { return true; }
  });
  const [isMobile, setIsMobile] = useState(() => matchMedia('(max-width:640px)').matches);

  useEffect(() => {
    const media = matchMedia('(max-width:640px)');
    const update = () => { setIsMobile(media.matches); setMenu(false); };
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    if (menu && isMobile) document.querySelector<HTMLAnchorElement>('.sidebar a')?.focus({preventScroll: true});
  }, [menu, isMobile, pathname]);

  useEffect(() => {
    if (!menu) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenu(false);
      requestAnimationFrame(() => document.querySelector<HTMLButtonElement>('.mobile-menu')?.focus());
    };
    window.addEventListener('keydown', close, true);
    return () => window.removeEventListener('keydown', close, true);
  }, [menu]);

  useEffect(() => {
    function applyMotion() {
      try { document.documentElement.dataset.motion = localState.getItem('cs-motion') === 'reduce' ? 'reduce' : 'system'; }
      catch { document.documentElement.dataset.motion = 'system'; }
    }
    function syncMotion(event: StorageEvent) {
      if (event.key === scopedKey('cs-motion') || event.key === null) applyMotion();
    }
    applyMotion();
    window.addEventListener('storage', syncMotion);
    return () => window.removeEventListener('storage', syncMotion);
  }, []);

  useEffect(() => {
    document.title = title ? title + ' · 码起步 管理控制台' : '码起步 管理控制台';
    window.scrollTo({top: 0, behavior: 'instant'});
  }, [title]);

  function toggleSidebar() {
    const next = !sidebarExpanded;
    setSidebarExpanded(next);
    try { localState.setItem('cs-admin-sidebar', next ? 'expanded' : 'collapsed'); }
    catch { /* Keep session state when storage is unavailable. */ }
  }

  const sidebar = (
    <aside
      id="admin-sidebar"
      data-expanded={!isMobile && sidebarExpanded}
      inert={isMobile && !menu}
      className="sidebar admin-sidebar"
    >
      <Link className="brand" to="/admin/overview" aria-label="码起步 管理控制台" onClick={() => setMenu(false)}>
        <BrandMark/><span className="brand-name">码起步</span>
      </Link>
      {!isMobile && (
        <button
          type="button"
          className="btn btn-ghost desktop-sidebar-toggle"
          aria-expanded={sidebarExpanded}
          aria-controls="admin-sidebar"
          aria-label={sidebarExpanded ? '收起侧边栏' : '展开侧边栏'}
          title={sidebarExpanded ? '收起侧边栏' : '展开侧边栏'}
          onClick={toggleSidebar}
        >
          {sidebarExpanded ? <PanelLeftClose size={18} aria-hidden="true"/> : <PanelLeftOpen size={18} aria-hidden="true"/>}
          <span className="sidebar-toggle-label" aria-hidden="true">收起侧栏</span>
        </button>
      )}
      <nav ref={navigation} aria-label="管理导航">
        {views.map(({key, label, icon: Icon}) => (
          <NavLink
            key={key}
            to={'/admin/' + key}
            aria-label={label}
            title={label}
            className={({isActive}) => isActive ? 'active' : ''}
            onClick={() => setMenu(false)}
          >
            <Icon size={18} aria-hidden="true"/>
            <span className="nav-label">{label}</span>
          </NavLink>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <PersonalMenu onNavigate={() => setMenu(false)}/>
      </div>
    </aside>
  );

  return (
    <>
      <a className="skip" href="#main">跳到主要内容</a>
      {!isMobile && sidebar}
      <div className="app admin-layout" data-density={density}>
        <header className="topbar">
          <div className="header-left">
            {isMobile && (
              <button
                type="button"
                className="icon-button mobile-menu"
                aria-expanded={menu}
                aria-controls="admin-sidebar"
                aria-label={menu ? '关闭导航' : '打开导航'}
                onClick={() => setMenu(!menu)}
              >
                {menu ? <X size={19} aria-hidden="true"/> : <Menu size={19} aria-hidden="true"/>}
              </button>
            )}
            <div className="shell-title">
              <strong>{title || '管理控制台'}</strong>
              <small>码起步 · 管理控制台</small>
            </div>
          </div>
          <div className="header-right">
            <ThemeToggle/>
            <PersonalMenu compact/>
          </div>
        </header>
        {isMobile && (
          <div className="mobile-nav-slot" data-open={menu}>
            <div>{sidebar}</div>
          </div>
        )}
        <main id="main" className="admin-main" tabIndex={-1}>
          <div className="admin-crumb">
            <Link to="/admin/overview">管理控制台</Link>
            {title && <span aria-current="page">{title}</span>}
          </div>
          <Routes>
            <Route index element={<Navigate replace to={home}/>}/>
            {views.map(({key, screen: Screen}) => <Route key={key} path={key} element={<Screen/>}/>)}
            <Route path="*" element={<><h1>页面不存在</h1><Link to="/admin/overview">返回概览</Link></>}/>
          </Routes>
        </main>
      </div>
    </>
  );
}
