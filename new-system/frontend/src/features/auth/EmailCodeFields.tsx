import {useEffect, useRef, useState} from 'react';
import {Mail, ShieldCheck, Send} from 'lucide-react';
import {accountRequest, AuthRequestError} from '../../api/auth-api';
import {InlineSpinner} from '../../components/shared/LoadingState';
import {inspectCodeEmail, suggestCodeEmail} from './account-validation.mjs';

export function EmailCodeFields({purpose, boundEmail, disabled, onFailure, onEmailChange}: {
  purpose: 'register' | 'verify-email' | 'forgot-password';
  boundEmail?: string | null;
  disabled?: boolean;
  onFailure?: () => void;
  onEmailChange?: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const codeInput = useRef<HTMLInputElement>(null);
  const cooldowns = useRef(new Map<string, number>());
  const rejectedDomain = useRef<{email: string; message: string} | null>(null);
  const [until, setUntil] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<{email: string; message: string} | null>(null);
  const [formatError, setFormatError] = useState('');
  const [suggestion, setSuggestion] = useState('');

  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((until - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) setUntil(0);
    }, 250);
    return () => window.clearInterval(timer);
  }, [until]);

  function showCooldown(deadline: number) {
    setRemaining(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    setUntil(deadline > Date.now() ? deadline : 0);
  }

  function editEmail(field: HTMLInputElement) {
    rejectedDomain.current = null;
    field.setCustomValidity(inspectCodeEmail(field.value).error);
    setFormatError('');
    setSuggestion('');
    setNotice(null);
    setError('');
    if (codeInput.current) codeInput.current.value = '';
    showCooldown(cooldowns.current.get(field.value.trim().toLowerCase()) ?? 0);
    onEmailChange?.(field.value);
  }

  function checkEmail(field: HTMLInputElement) {
    const result = inspectCodeEmail(field.value, !boundEmail);
    const rejected = rejectedDomain.current;
    if (rejected?.email === result.email) {
      result.error = rejected.message;
      result.suggestion = boundEmail ? '' : suggestCodeEmail(result.email);
    }
    field.setCustomValidity(result.error);
    setFormatError(result.error);
    setSuggestion(result.suggestion);
    return result;
  }

  function useSuggestion() {
    const field = input.current;
    if (!field) return;
    field.value = suggestion;
    editEmail(field);
    field.focus();
  }

  async function send() {
    const field = input.current;
    if (!field || disabled || sending || remaining > 0) return;
    const {email, error: invalidEmail} = checkEmail(field);
    if (invalidEmail || !field.validity.valid) {
      field.focus();
      return;
    }
    setSending(true);
    setError('');
    setNotice(null);
    try {
      const {message} = await accountRequest<{message: string}>(purpose + '/code', {email});
      setNotice({email, message});
      setSuggestion('');
      const deadline = Date.now() + 60000;
      cooldowns.current.set(email.toLowerCase(), deadline);
      showCooldown(deadline);
    } catch (failure) {
      if (failure instanceof AuthRequestError && failure.code === 'EMAIL_DOMAIN_INVALID') {
        rejectedDomain.current = {email, message: failure.message};
        checkEmail(field);
      } else {
        setError(failure instanceof Error ? failure.message : '邮件发送失败。');
      }
      onFailure?.();
    } finally {
      setSending(false);
    }
  }

  const feedbackId = `access-email-feedback-${purpose}`;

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
            readOnly={!!boundEmail || sending}
            maxLength={254}
            spellCheck={false}
            aria-invalid={formatError ? true : undefined}
            aria-describedby={formatError || suggestion || notice || error ? feedbackId : undefined}
            onChange={event => editEmail(event.currentTarget)}
            onBlur={event => {
              if (!boundEmail && !sending && event.currentTarget.value) checkEmail(event.currentTarget);
            }}
            onInvalid={event => checkEmail(event.currentTarget)}
          />
        </div>
        <button
          className="csx-btn access-email-button access-send-btn"
          type="button"
          disabled={disabled || sending || remaining > 0}
          onClick={send}
        >
          {sending ? <InlineSpinner active/> : <Send size={15} aria-hidden="true"/>}
          <span>{remaining ? `${remaining} 秒后重发` :
            purpose === 'verify-email' ? '发送验证邮件' : '发送验证码'}</span>
        </button>
      </div>
      {(formatError || suggestion || notice || error) && <div id={feedbackId} className="access-email-feedback">
        {formatError && <p className="access-code-error" role="alert">{formatError}</p>}
        {suggestion && <button type="button" className="csx-btn access-email-button access-email-correction"
          disabled={sending || disabled} onClick={useSuggestion}>
          改为 {suggestion}
        </button>}
        {notice && <small className="access-code-notice" role="status">
          {notice.message} 请核对收件地址：<b>{notice.email}</b>
        </small>}
        {error && <p className="access-code-error" role="alert">{error}</p>}
      </div>}
    </div>

    <div className="access-field-group">
      <label htmlFor={`access-code-${purpose}`}>6 位邮箱验证码</label>
      <div className="access-input-wrap">
        <ShieldCheck className="access-input-icon" size={16} aria-hidden="true"/>
        <input
          id={`access-code-${purpose}`}
          ref={codeInput}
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
