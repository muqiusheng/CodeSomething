import {useEffect, useRef, useState} from 'react';
import {accountRequest} from '../../api/auth-api';
import {InlineSpinner} from '../../components/shared/LoadingState';

export function EmailCodeFields({purpose, boundEmail, disabled, onFailure}: {
  purpose:'register'|'verify-email'|'forgot-password'; boundEmail?:string|null; disabled?:boolean; onFailure?:()=>void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [until,setUntil] = useState(0);
  const [remaining,setRemaining] = useState(0);
  const [sending,setSending] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0,Math.ceil((until-Date.now())/1000));
      setRemaining(seconds);
      if (!seconds) setUntil(0);
    },250);
    return () => window.clearInterval(timer);
  },[until]);
  async function send() {
    if (!input.current?.reportValidity()) return;
    setSending(true); setError(''); setNotice('');
    try {
      const {message} = await accountRequest<{message:string}>(purpose+'/code',{email:input.current.value});
      setNotice(message); setRemaining(60); setUntil(Date.now()+60000);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '邮件发送失败。');
      onFailure?.();
    } finally { setSending(false); }
  }
  return <>
    <label>邮箱<input ref={input} className="csx-input" name="email" type="email" autoComplete="email" required
      defaultValue={boundEmail ?? ''} readOnly={!!boundEmail} maxLength={254} spellCheck={false}/></label>
    <button className="csx-btn csx-btn-outline" type="button" disabled={disabled || sending || remaining>0} onClick={send}>
      <InlineSpinner active={sending}/>{remaining ? remaining+' 秒后可重发' : purpose==='verify-email' ? '发送验证邮件' : '发送验证码'}
    </button>
    {notice && <small role="status">{notice}</small>}
    {error && <p role="alert">{error}</p>}
    <label>验证码<input className="csx-input" name="code" inputMode="numeric" autoComplete="one-time-code" required pattern="[0-9]{6}" maxLength={6}/></label>
  </>;
}
