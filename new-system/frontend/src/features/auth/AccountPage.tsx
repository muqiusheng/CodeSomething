import {safeDestination} from './safe-destination';
import {InlineSpinner} from '../../components/shared/LoadingState';
import {BrandMark} from '../../components/layout/BrandMark';
import {useEffect, useState, type FormEvent} from 'react';
import {Link, Navigate, useNavigate, useLocation, useSearchParams} from 'react-router-dom';
import {accountRequest, refreshRegistration, credentials, changePassword, logout} from '../../api/auth-api';
import {EmailCodeFields} from './EmailCodeFields';
import {ThemeToggle} from '../../components/shared/ThemeControls';
import {useAuth} from './AuthContext';

type Mode = 'login' | 'register' | 'password' | 'forgot-password';
const MIN_PASSWORD_LENGTH = 9;

export function AccountPage({mode}: {mode: Mode}) {
  const {user, config} = useAuth();
  const [parameters] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [pending, setPending] = useState<'submit' | 'logout' | null>(null);
  const busy = pending !== null;
  const [error, setError] = useState('');
  const destination = safeDestination(parameters.get('redirect'), user?.role);
  const redirect = '?redirect=' + encodeURIComponent(destination);
  const registration = mode === 'register';
  const forgot = mode === 'forgot-password';
  const paused = registration && !config?.registrationOpen;
  const refreshQuota = () => { void refreshRegistration().catch(() => {}); };
  useEffect(() => {
    if (!registration) return;
    refreshQuota();
    const timer = window.setInterval(refreshQuota,15000);
    return () => window.clearInterval(timer);
  },[registration]);
  const changing = mode === 'password';
  const title = registration ? '创建学习账户' : changing ? '修改密码' : forgot ? '找回密码' : '登录码起步';

  if (!config?.enabled) return <Navigate replace to="/learn"/>;
  if (changing && !user) return <Navigate replace to={'/login' + redirect}/>;
  if (!changing && user) return <Navigate replace to={user.passwordChangeRequired ? '/change-password' + redirect : destination}/>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string,string>;
    setPending('submit');
    setError('');
    try {
      if (changing) {
        await changePassword(data);
        navigate(destination, {replace: true});
      } else if (mode === 'forgot-password') {
        await accountRequest(mode,data);
        navigate('/login'+redirect,{replace:true,state:{resetComplete:true}});
      } else {
        await credentials(mode, data);
      }
    } catch (failure) {
      if (registration) refreshQuota();
      setError(failure instanceof Error ? failure.message : '请求失败，请重试。');
    } finally { setPending(null); }
  }

  return <div className="access-page">
    <header className="access-header">
      <a className="access-wordmark" href="/"><BrandMark/>码起步</a>
      <ThemeToggle/>
    </header>
    <main className="access-shell">
      <section className="access-panel" aria-labelledby="account-title">
        <h1 id="account-title">{title}</h1>
        {mode==='login' && location.state?.resetComplete && <p role="status">密码已重置，请使用新密码登录。</p>}
        {paused && <p role="alert">试用名额已满，暂停注册。</p>}
        {registration && <p>每个邮箱仅限注册 1 个账号。完成注册后占用一个试用名额。</p>}
        {forgot && <p>已验证邮箱的学员可在这里找回密码。管理员请沿用原有改密流程。</p>}
        {mode==='login' && <p>完成课内实验、回顾错题与考前复习，也可按兴趣选学课外项目。</p>}
        {changing && user?.passwordChangeRequired && <p>首次使用临时密码登录后，请设置新密码。</p>}
        <form className="access-fields" onSubmit={submit} aria-busy={busy}>
          {(registration || forgot) && <EmailCodeFields purpose={registration ? 'register' : 'forgot-password'} disabled={busy || paused} onFailure={registration ? refreshQuota : undefined}/>}
          {!changing && !forgot && <label>用户名<input className="csx-input" name="username" autoComplete="username" spellCheck={false} required maxLength={32} pattern={registration ? '[A-Za-z0-9_\\-]{3,32}' : undefined}/></label>}
          {!forgot && <label>{changing ? '当前密码' : '密码'}<input className="csx-input" name={changing ? 'currentPassword' : 'password'} autoComplete={registration ? 'new-password' : 'current-password'} type="password" required minLength={registration ? MIN_PASSWORD_LENGTH : undefined} maxLength={72} aria-describedby={registration ? 'password-requirements' : undefined}/></label>}
          {(changing || forgot) && <label>新密码<input className="csx-input" name="newPassword" autoComplete="new-password" type="password" required minLength={MIN_PASSWORD_LENGTH} maxLength={72} aria-describedby="password-requirements"/></label>}
          {(registration || changing || forgot) && <small id="password-requirements">至少{MIN_PASSWORD_LENGTH}个字符，最多72字节。</small>}
          {error && <div role="alert" className="csx-alert csx-alert-error">{error}</div>}
          <button className="csx-btn csx-btn-primary" disabled={busy || paused} type="submit"><InlineSpinner active={pending === 'submit'}/>{pending === 'submit' ? '正在提交…' : changing ? '保存新密码' : registration ? '注册' : forgot ? '重置密码' : '登录'}</button>
        </form>
        {mode==='login' && <Link to={'/forgot-password'+redirect}>忘记密码？</Link>}
        {forgot && <Link to={'/login'+redirect}>返回登录</Link>}
        {!changing && !forgot && <p className="access-alternate">{registration ? '已有账户？' : '首次使用？'} <Link to={(registration ? '/login' : '/register') + redirect}>{registration ? '去登录' : '创建账户'}</Link></p>}
        {changing && !user?.passwordChangeRequired && <Link to={destination}>取消修改</Link>}
        {changing && user?.passwordChangeRequired && <button type="button" className="csx-btn csx-btn-ghost" disabled={busy} onClick={() => {
          setPending('logout');setError('');
          void logout().catch(failure => {setPending(null);setError(failure instanceof Error ? failure.message : '无法退出，请重试。');});
        }}><InlineSpinner active={pending === 'logout'}/>{pending === 'logout' ? '正在退出…' : '退出登录'}</button>}
      </section>
    </main>
  </div>;
}
