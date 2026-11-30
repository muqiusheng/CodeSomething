import {InlineSpinner} from '../../components/shared/LoadingState';
import {localState} from '../../api/browser-state.mjs';
import {Link,useLocation} from 'react-router-dom';
import {useEffect, useState} from 'react';
import {Check} from 'lucide-react';
import {usePreferences, updatePreferences, type LearningPreferences} from '../../api/api';
import {MotionSettings} from '../../components/shared/WorkspaceExtras';
import {TutorConnection} from './TutorConnection';
import {CelebrationOptions} from '../school/CelebrationOptions';
import {useLabCelebration} from '../school/useLabCelebration';
import {ThemeSettings} from '../../components/shared/ThemeControls';
import '../../styles/settings.css';

import {EmailCodeFields} from '../auth/EmailCodeFields';
import {AvatarManagerCard} from '../auth/AvatarManagerCard';
import {useAuth} from '../auth/AuthContext';
import {verifyEmail} from '../../api/auth-api';

function AccountSecurity() {
  const {user} = useAuth();
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  if (user?.role !== 'ROLE_STUDENT') return null;
  return <section id="account" tabIndex={-1} className="profile-panel settings-section-anchor">
    <div className="section-heading"><h2>账号与邮箱安全</h2><span className="text-pill" role="status">{user.emailVerified?'已验证':'未验证'}</span></div>
    {user.emailVerified ? <p>{user.email}</p> : <>
      <p>验证邮箱后，可以通过邮件找回密码。</p>
      <form className="access-fields account-security-form" onSubmit={async event => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setBusy(true);setError('');
        try { await verifyEmail({email:String(data.get('email')),code:String(data.get('code'))}); }
        catch (e) { setError(e instanceof Error ? e.message : '验证失败。'); }
        finally {setBusy(false);}
      }}>
        <EmailCodeFields purpose="verify-email" boundEmail={user.email?.trim()} disabled={busy}/>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="csx-btn csx-btn-primary" disabled={busy}><InlineSpinner active={busy}/>验证邮箱</button>
      </form></>}
  </section>;
}

function localDuration() {try {const value=localState.getItem('cs-duration');return value&&['30','60','90'].includes(value)?value:'60';} catch {return '60';}}

export function SettingsPage() {
 const location=useLocation();useEffect(()=>{if(location.hash){requestAnimationFrame(()=>{document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'});document.getElementById(location.hash.slice(1))?.focus({preventScroll:true})})}},[location.hash]);
  const celebration=useLabCelebration();
  const [duration, setDuration] = useState(localDuration);
  const {data:saved,error:readError,setData:setSaved}=usePreferences();
  const loading=!saved&&!readError;
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [writeFailed, setWriteFailed] = useState(false);
  const connected=!!saved&&!writeFailed;
  useEffect(()=>{if(saved)setDuration(String(saved.dailyMinutes));},[saved]);

  async function saveDuration() {
    setSaving(true); setStatus('');
    let cached=false;
    try {localState.setItem('cs-duration', duration);cached=true;} catch { /* Report actual persistence below. */ }
    try {
      const result = await updatePreferences({dailyMinutes: Number(duration)});
      setSaved(result); setWriteFailed(false); setStatus('已保存到本机数据库');
    } catch {
      setWriteFailed(true);
      if(cached)window.dispatchEvent(new CustomEvent('learning-duration',{detail:duration}));
      setStatus(cached?'未保存到本机数据库，已保存在此浏览器。可再次保存以重试。':'保存失败，请再次保存以重试。');
    } finally {setSaving(false);}
  }
  async function saveMotion(motion: string) {
    setSaving(true);
    try {
      const result = await updatePreferences({motion: motion as LearningPreferences['motion']});
      setSaved(result); setWriteFailed(false);
    } catch (error) {setWriteFailed(true); throw error;} finally {setSaving(false);}
  }

  return <div className="page narrow">
    <Link className="back-link" to="/profile">← 个人中心</Link><div className="page-title"><h1>设置</h1></div>
    <AvatarManagerCard variant="learner"/>
    <AccountSecurity/>
    <div id="appearance" tabIndex={-1} className="settings-section-anchor"><ThemeSettings/></div>
    <section id="learning" tabIndex={-1} className="profile-panel settings-section-anchor">
      <div className="section-heading"><h2>学习偏好</h2><span className="text-pill">{loading ? '正在连接…' : connected ? '本机数据库' : '浏览器本地'}</span></div>
      <form onSubmit={event => {event.preventDefault(); void saveDuration();}}>
        <label className="field-label" htmlFor="duration">每日计划时长</label>
        <select name="duration" id="duration" disabled={loading || saving} value={duration} onChange={event => {setDuration(event.target.value); setStatus('');}}>
          <option value="30">30 分钟</option><option value="60">60 分钟</option><option value="90">90 分钟</option>
        </select>
        <button className="button primary" type="submit" disabled={loading || saving}>{saving ? '保存中…' : '保存偏好'}{saving?<InlineSpinner/>:<Check size={15} aria-hidden="true"/>}</button>
        <span className="save-status" role="status">{status}</span>
      </form>
    </section>
    <div id="model" tabIndex={-1} className="settings-section-anchor"><TutorConnection/></div>
    <section className="profile-panel"><div className="section-heading"><h2>课外项目与 IDE</h2><span className="text-pill">本地工程与网页检查</span></div><p>课内数据库实验可直接在网页编写、运行和判分。课外项目可按需选学。本机工程模式可用 IDE 编辑同一份源码，网页可连接授权目录并提交检查。</p></section>
    <section className="profile-panel"><div className="section-heading"><h2>通关彩带</h2></div>
      <p>选择一种配色，预览从左右两角喷出的通关彩带。开启减少动效时直接显示通关结果。</p>
      <CelebrationOptions {...celebration}/>
    </section>
    <MotionSettings value={saved?.motion} onSave={saveMotion} disabled={loading || saving}/>
  </div>;
}
