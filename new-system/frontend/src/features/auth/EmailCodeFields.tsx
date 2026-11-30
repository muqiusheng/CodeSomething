import {useEffect, useRef, useState} from 'react';
import {Mail, ShieldCheck, Send} from 'lucide-react';
import {accountRequest} from '../../api/auth-api';
import {InlineSpinner} from '../../components/shared/LoadingState';

export function EmailCodeFields({purpose, boundEmail, disabled, onFailure, onEmailChange}: {
  purpose: 'register' | 'verify-email' | 'forgot-password';
  boundEmail?: string | null;
  disabled?: boolean;
  onFailure?: () => void;
  onEmailChange?: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [until, setUntil] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) setUntil(0);
    }, 250);
    return () => window.clearInterval(timer);
  }, [until]);

  async function send() {
    if (!input.current?.reportValidity()) return;
    setSending(true);
    setError('');
    setNotice('');
    try {
      const {message} = await accountRequest<{message: string}>(purpose + '/code', {email: input.current.value});
      setNotice(message);
      setRemaining(60);
      setUntil(Date.now() + 60000);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : '邮件发送失败。');
      onFailure?.();
    } finally {
      setSending(false);
    }
  }

  return <>
    <div className="access-field-group">
      <label htmlFor={`access-email-${purpose}`}>邮箱</label>
      <div className="access-email-row">
        <div className="access-input-wrap">
          <Mail className="access-input-icon" size={16} aria-hidden="true"/>
          <input
            id={`access-email-${purpose}`}
            ref={input}
            className="csx-input"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@example.com"
            required
            defaultValue={boundEmail ?? ''}
            readOnly={!!boundEmail}
            maxLength={254}
            spellCheck={false}
            onChange={event => onEmailChange?.(event.currentTarget.value)}
          />
        </div>
        <button
          className="csx-btn csx-btn-outline access-send-btn"
          type="button"
          disabled={disabled || sending || remaining > 0}
          onClick={send}
        >
          {sending ? <InlineSpinner active/> : <Send size={15} aria-hidden="true"/>}
          <span>{remaining ? `${remaining} 秒后重发` : purpose === 'verify-email' ? '发送验证邮件' : '发送验证码'}</span>
        </button>
      </div>
      {notice && <small className="access-code-notice" role="status">{notice}</small>}
      {error && <p className="access-code-error" role="alert">{error}</p>}
    </div>

    <div className="access-field-group">
      <label htmlFor={`access-code-${purpose}`}>6 位邮箱验证码</label>
      <div className="access-input-wrap">
        <ShieldCheck className="access-input-icon" size={16} aria-hidden="true"/>
        <input
          id={`access-code-${purpose}`}
          className="csx-input access-code-input"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="输入 6 位数字验证码"
          required
          pattern="[0-9]{6}"
          maxLength={6}
        />
      </div>
    </div>
  </>;
}
