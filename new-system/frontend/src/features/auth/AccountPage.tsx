import {useEffect, useId, useRef, useState, type FormEvent, type PointerEvent} from 'react';
import {Link, Navigate, useLocation, useNavigate, useSearchParams} from 'react-router-dom';
import {AlertCircle, ArrowLeft, Check, Eye, EyeOff, LockKeyhole, Mail, User as UserIcon} from 'lucide-react';
import {accountRequest, changePassword, credentials, logout, refreshRegistration} from '../../api/auth-api';
import {BrandMark} from '../../components/layout/BrandMark';
import {InlineSpinner} from '../../components/shared/LoadingState';
import {ThemeToggle} from '../../components/shared/ThemeControls';
import {useAuth} from './AuthContext';
import {EmailCodeFields} from './EmailCodeFields';
import {inspectPassword, validateUsername} from './account-validation.mjs';
import {safeDestination} from './safe-destination';

type Mode = 'login' | 'register' | 'password' | 'forgot-password';
type BadgeState = 'idle' | 'typing' | 'privacy' | 'peek' | 'ready' | 'error';

const MIN_PASSWORD_LENGTH = 9;
const MAX_PASSWORD_LENGTH = 24;
const MAX_PASSWORD_BYTES = 72;

function PasswordInput({
  id,
  name,
  label,
  value,
  onChange,
  autoComplete,
  placeholder,
  minLength,
  maxLength = MAX_PASSWORD_LENGTH,
  ariaDescribedBy,
  inputRef,
  onFocusChange,
  onVisibilityChange,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete: string;
  placeholder?: string;
  minLength?: number;
  maxLength?: number;
  ariaDescribedBy?: string;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onFocusChange?: (focused: boolean) => void;
  onVisibilityChange?: (visible: boolean) => void;
}) {
  const [visible, setVisible] = useState(false);

  function toggleVisibility() {
    const next = !visible;
    setVisible(next);
    onVisibilityChange?.(next);
  }

  return (
    <div className="access-field-group">
      <label htmlFor={id}>{label}</label>
      <div className="access-input-wrap access-input-password">
        <LockKeyhole className="access-input-icon" size={16} aria-hidden="true"/>
        <input
          id={id}
          ref={inputRef}
          className="csx-input"
          name={name}
          type={visible ? 'text' : 'password'}
          autoComplete={autoComplete}
          placeholder={placeholder}
          value={value}
          onChange={event => onChange(event.currentTarget.value)}
          onFocus={() => onFocusChange?.(true)}
          onBlur={() => onFocusChange?.(false)}
          required
          minLength={minLength}
          maxLength={maxLength}
          aria-describedby={ariaDescribedBy}
        />
        <button
          type="button"
          className="access-eye-btn"
          aria-label={visible ? `隐藏${label}` : `显示${label}`}
          aria-pressed={visible}
          onPointerDown={event => event.preventDefault()}
          onClick={toggleVisibility}
        >
          {visible ? <EyeOff size={16} aria-hidden="true"/> : <Eye size={16} aria-hidden="true"/>}
        </button>
      </div>
    </div>
  );
}

export function AccountPage({mode}: {mode: Mode}) {
  const {user, config} = useAuth();
  const [parameters] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const panelRef = useRef<HTMLElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  const [pending, setPending] = useState<'submit' | 'logout' | null>(null);
  const busy = pending !== null;
  const [error, setError] = useState('');

  const [loginByUsername, setLoginByUsername] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [registerEmail, setRegisterEmail] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordFocusCount, setPasswordFocusCount] = useState(0);
  const [passwordPeeking, setPasswordPeeking] = useState(false);

  const uid = useId();
  const destination = safeDestination(parameters.get('redirect'), user?.role);
  const redirect = '?redirect=' + encodeURIComponent(destination);
  const registration = mode === 'register';
  const forgot = mode === 'forgot-password';
  const changing = mode === 'password';
  const needsConfirm = registration || forgot || changing;
  const paused = registration && !config?.registrationOpen;

  const refreshQuota = () => { void refreshRegistration().catch(() => {}); };

  useEffect(() => {
    setError('');
    setPassword('');
    setConfirmPassword('');
    setCurrentPassword('');
    setPasswordFocusCount(0);
    setPasswordPeeking(false);
  }, [mode]);

  useEffect(() => {
    if (!registration) return;
    refreshQuota();
    const timer = window.setInterval(refreshQuota, 15000);
    return () => window.clearInterval(timer);
  }, [registration]);

  if (!config?.enabled) return <Navigate replace to="/learn"/>;
  if (changing && !user) return <Navigate replace to={'/login' + redirect}/>;
  if (!changing && user) return <Navigate replace to={user.passwordChangeRequired ? '/change-password' + redirect : destination}/>;

  const title = registration ? '创建学习账户' : changing ? '修改密码' : forgot ? '找回密码' : '码起步';
  const subtitle = changing && user?.passwordChangeRequired
    ? '首次使用临时密码登录后，请设置新密码。'
    : forgot
      ? '通过已验证邮箱重置登录密码。'
      : registration
        ? '每个邮箱限注册 1 个账号。'
        : '';

  const usernameCheck = validateUsername(username);
  const passwordCheck = inspectPassword(password, needsConfirm ? confirmPassword : undefined);
  const confirmMismatch = needsConfirm && confirmPassword.length > 0 && password !== confirmPassword;

  const hasAnyInput = Boolean(loginIdentifier || username || registerEmail || currentPassword || password || confirmPassword);
  const formReady = mode === 'login'
    ? Boolean(loginIdentifier.trim() && password.length > 0)
    : registration
      ? Boolean(usernameCheck.valid && passwordCheck.allValid)
      : forgot
        ? passwordCheck.allValid
        : Boolean(currentPassword.length > 0 && passwordCheck.allValid);

  const badgeState: BadgeState = error
    ? 'error'
    : passwordFocusCount > 0
      ? (passwordPeeking ? 'peek' : 'privacy')
      : formReady
        ? 'ready'
        : hasAnyInput
          ? 'typing'
          : 'idle';

  function triggerShake() {
    const panel = panelRef.current;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'reduce';
    if (!panel || reduced) return;
    panel.animate(
      [
        {transform: 'translateX(0)'},
        {transform: 'translateX(-6px)'},
        {transform: 'translateX(5px)'},
        {transform: 'translateX(-3px)'},
        {transform: 'translateX(0)'},
      ],
      {duration: 300, easing: 'ease-out'},
    );
  }

  function handlePointerMove(event: PointerEvent<HTMLElement>) {
    const el = panelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--ax', `${(event.clientX - rect.left).toFixed(1)}px`);
    el.style.setProperty('--ay', `${(event.clientY - rect.top).toFixed(1)}px`);
  }

  function selectLoginTab(useUsername: boolean) {
    if (loginByUsername === useUsername) return;
    setLoginByUsername(useUsername);
    setLoginIdentifier('');
    setError('');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const rawData = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;

    if (registration && !usernameCheck.valid) {
      setError(usernameCheck.error);
      triggerShake();
      usernameRef.current?.focus();
      return;
    }
    if (needsConfirm && !passwordCheck.allValid) {
      setError(passwordCheck.error);
      triggerShake();
      if (!passwordCheck.minLengthOk || !passwordCheck.maxLengthOk || !passwordCheck.hasNonBlank) {
        passwordRef.current?.focus();
      } else {
        confirmRef.current?.focus();
      }
      return;
    }

    setPending('submit');
    setError('');
    try {
      if (changing) {
        await changePassword({
          currentPassword: rawData.currentPassword || '',
          newPassword: rawData.newPassword || '',
        });
        navigate(destination, {replace: true});
      } else if (forgot) {
        await accountRequest('forgot-password', {
          email: (rawData.email || '').trim(),
          code: (rawData.code || '').trim(),
          newPassword: rawData.newPassword || '',
        });
        navigate('/login' + redirect, {replace: true, state: {resetComplete: true}});
      } else if (registration) {
        await credentials('register', {
          email: (rawData.email || '').trim(),
          code: (rawData.code || '').trim(),
          username: usernameCheck.trimmed,
          password: rawData.password || '',
        });
      } else {
        const identifier = loginIdentifier.trim();
        await credentials('login', loginByUsername
          ? {username: identifier, password: rawData.password || ''}
          : {email: identifier, password: rawData.password || ''});
      }
    } catch (failure) {
      if (registration) refreshQuota();
      setError(failure instanceof Error ? failure.message : '请求失败，请重试。');
      triggerShake();
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="access-page">
      <div className="access-backdrop" aria-hidden="true">
        <div className="access-grid-mesh"/>
        <div className="access-orb access-orb-1"/>
        <div className="access-orb access-orb-2"/>
      </div>

      <header className="access-header">
        <a className="access-wordmark" href="/">
          <ArrowLeft size={15} aria-hidden="true"/>
          <span>返回介绍页</span>
        </a>
        <div className="access-header-tools">
          <ThemeToggle/>
        </div>
      </header>

      <main className="access-shell">
        <section
          ref={panelRef}
          className="access-panel"
          data-badge-state={badgeState}
          onPointerMove={handlePointerMove}
          aria-labelledby="account-title"
        >
          <div className="access-hero-head">
            <div className="access-brand-stage" data-state={badgeState}>
              <BrandMark/>
            </div>
            <h1 id="account-title">{title}</h1>
            {subtitle && <p className="access-subtitle">{subtitle}</p>}
          </div>

          {mode === 'login' && (
            <div className="access-mode-tabs" role="tablist" aria-label="选择登录方式">
              <button
                type="button"
                role="tab"
                data-login-tab="email"
                aria-selected={!loginByUsername}
                onClick={() => selectLoginTab(false)}
              >
                邮箱登录
              </button>
              <button
                type="button"
                role="tab"
                data-login-tab="username"
                aria-selected={loginByUsername}
                onClick={() => selectLoginTab(true)}
              >
                使用用户名登录
              </button>
            </div>
          )}

          {mode === 'login' && location.state?.resetComplete && (
            <p className="access-status-banner" role="status">
              <Check size={15} aria-hidden="true"/>
              <span>密码已重置，请使用新密码登录。</span>
            </p>
          )}
          {paused && (
            <p className="access-alert-banner" role="alert">试用名额已满，暂停注册。</p>
          )}

          <form className="access-fields" onSubmit={submit} aria-busy={busy}>
            {(registration || forgot) && (
              <EmailCodeFields
                key={mode}
                purpose={registration ? 'register' : 'forgot-password'}
                disabled={busy || paused}
                onFailure={registration ? refreshQuota : undefined}
                onEmailChange={registration ? setRegisterEmail : undefined}
              />
            )}

            {mode === 'login' && (
              <div className="access-field-group">
                <label htmlFor={`${uid}-identifier`}>{loginByUsername ? '用户名' : '邮箱'}</label>
                <div className="access-input-wrap">
                  {loginByUsername
                    ? <UserIcon className="access-input-icon" size={16} aria-hidden="true"/>
                    : <Mail className="access-input-icon" size={16} aria-hidden="true"/>}
                  <input
                    id={`${uid}-identifier`}
                    className="csx-input"
                    name={loginByUsername ? 'username' : 'email'}
                    type={loginByUsername ? 'text' : 'email'}
                    autoComplete={loginByUsername ? 'username' : 'email'}
                    placeholder={loginByUsername ? '输入用户名' : 'name@example.com'}
                    value={loginIdentifier}
                    onChange={event => { setLoginIdentifier(event.currentTarget.value); if (error) setError(''); }}
                    spellCheck={false}
                    required
                    maxLength={loginByUsername ? 32 : 254}
                  />
                </div>
              </div>
            )}

            {registration && (
              <div className="access-field-group">
                <label htmlFor={`${uid}-reg-username`}>用户名</label>
                <div className="access-input-wrap">
                  <UserIcon className="access-input-icon" size={16} aria-hidden="true"/>
                  <input
                    id={`${uid}-reg-username`}
                    ref={usernameRef}
                    className="csx-input"
                    name="username"
                    autoComplete="username"
                    placeholder="支持中英文、数字与常见符号"
                    value={username}
                    onChange={event => { setUsername(event.currentTarget.value); if (error) setError(''); }}
                    spellCheck={false}
                    required
                    maxLength={32}
                    aria-describedby={username.length > 0 && !usernameCheck.valid ? `${uid}-username-err` : undefined}
                  />
                </div>
                {username.length > 0 && !usernameCheck.valid && (
                  <small id={`${uid}-username-err`} className="access-field-error">{usernameCheck.error}</small>
                )}
              </div>
            )}

            {changing && (
              <PasswordInput
                id={`${uid}-current-password`}
                name="currentPassword"
                label="当前密码"
                value={currentPassword}
                onChange={v => { setCurrentPassword(v); if (error) setError(''); }}
                autoComplete="current-password"
                placeholder="输入当前密码"
                maxLength={MAX_PASSWORD_BYTES}
                onFocusChange={focused => setPasswordFocusCount(c => Math.max(0, c + (focused ? 1 : -1)))}
                onVisibilityChange={setPasswordPeeking}
              />
            )}

            {!forgot && !changing && (
              <PasswordInput
                id={`${uid}-password`}
                name="password"
                label="密码"
                value={password}
                onChange={v => { setPassword(v); if (error) setError(''); }}
                autoComplete={registration ? 'new-password' : 'current-password'}
                placeholder={registration ? `${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} 个字符` : '输入密码'}
                minLength={registration ? MIN_PASSWORD_LENGTH : undefined}
                maxLength={registration ? MAX_PASSWORD_LENGTH : MAX_PASSWORD_BYTES}
                ariaDescribedBy={registration ? `${uid}-password-note` : undefined}
                inputRef={passwordRef}
                onFocusChange={focused => setPasswordFocusCount(c => Math.max(0, c + (focused ? 1 : -1)))}
                onVisibilityChange={setPasswordPeeking}
              />
            )}

            {(changing || forgot) && (
              <PasswordInput
                id={`${uid}-new-password`}
                name="newPassword"
                label="新密码"
                value={password}
                onChange={v => { setPassword(v); if (error) setError(''); }}
                autoComplete="new-password"
                placeholder={`${MIN_PASSWORD_LENGTH}–${MAX_PASSWORD_LENGTH} 个字符`}
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={MAX_PASSWORD_LENGTH}
                ariaDescribedBy={`${uid}-password-note`}
                inputRef={passwordRef}
                onFocusChange={focused => setPasswordFocusCount(c => Math.max(0, c + (focused ? 1 : -1)))}
                onVisibilityChange={setPasswordPeeking}
              />
            )}

            {needsConfirm && (
              <PasswordInput
                id={`${uid}-confirm-password`}
                name="confirmPassword"
                label="确认密码"
                value={confirmPassword}
                onChange={v => { setConfirmPassword(v); if (error) setError(''); }}
                autoComplete="new-password"
                placeholder="再次输入密码"
                minLength={MIN_PASSWORD_LENGTH}
                maxLength={MAX_PASSWORD_LENGTH}
                ariaDescribedBy={`${uid}-password-note`}
                inputRef={confirmRef}
                onFocusChange={focused => setPasswordFocusCount(c => Math.max(0, c + (focused ? 1 : -1)))}
                onVisibilityChange={setPasswordPeeking}
              />
            )}

            {needsConfirm && (
              <small
                id={`${uid}-password-note`}
                className={confirmMismatch ? 'access-field-error' : 'access-field-hint'}
              >
                {confirmMismatch ? '两次输入的密码不一致' : `密码至少 ${MIN_PASSWORD_LENGTH} 个字符，最长 ${MAX_PASSWORD_LENGTH} 个字符`}
              </small>
            )}

            {error && (
              <div role="alert" className="csx-alert csx-alert-error access-form-error">
                <AlertCircle size={16} aria-hidden="true"/>
                <span>{error}</span>
              </div>
            )}

            {mode === 'login' && (
              <div className="access-aux-links">
                <Link to={'/register' + redirect}>立即注册</Link>
                <span className="access-aux-sep" aria-hidden="true">|</span>
                <Link to={'/forgot-password' + redirect}>忘记密码</Link>
              </div>
            )}

            <button className="csx-btn csx-btn-primary access-submit-btn" disabled={busy || paused} type="submit">
              <InlineSpinner active={pending === 'submit'}/>
              <span>
                {pending === 'submit'
                  ? '正在提交…'
                  : changing
                    ? '保存新密码'
                    : registration
                      ? '注册'
                      : forgot
                        ? '重置密码'
                        : '登录'}
              </span>
            </button>
          </form>

          {mode !== 'login' && (
            <footer className="access-panel-footer">
              {registration && (
                <p className="access-alternate">已有账户？ <Link to={'/login' + redirect}>去登录</Link></p>
              )}
              {forgot && (
                <p className="access-alternate"><Link to={'/login' + redirect}>返回登录</Link></p>
              )}
              {changing && !user?.passwordChangeRequired && (
                <p className="access-alternate"><Link to={destination}>取消修改</Link></p>
              )}
              {changing && user?.passwordChangeRequired && (
                <button
                  type="button"
                  className="csx-btn csx-btn-ghost access-logout-btn"
                  disabled={busy}
                  onClick={() => {
                    setPending('logout');
                    setError('');
                    void logout().catch(failure => {
                      setPending(null);
                      setError(failure instanceof Error ? failure.message : '无法退出，请重试。');
                    });
                  }}
                >
                  <InlineSpinner active={pending === 'logout'}/>
                  {pending === 'logout' ? '正在退出…' : '退出登录'}
                </button>
              )}
            </footer>
          )}
        </section>
      </main>
    </div>
  );
}
