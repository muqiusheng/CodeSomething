import {suggestEmailDomain} from './email-domains.mjs';

const MIN_PASSWORD_LENGTH = 9;
const MAX_PASSWORD_LENGTH = 24;
const MAX_PASSWORD_BYTES = 72;
const DISALLOWED_USERNAME_CHAR = /[@\p{White_Space}\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]/u;
const textEncoder = new TextEncoder();

// Match the address format accepted by the email-code API.
const EMAIL_ATOM = "[a-z0-9!#$%&'*+/=?^_`{}|~-]+";
const EMAIL_LABEL = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
const CODE_EMAIL = new RegExp(`^${EMAIL_ATOM}(?:\\.${EMAIL_ATOM})*@${EMAIL_LABEL}(?:\\.${EMAIL_LABEL})+$`, 'i');
const EMAIL_DOMAIN_TYPOS = new Map([
  ['gmial.com', 'gmail.com'], ['gamil.com', 'gmail.com'], ['gmail.con', 'gmail.com'], ['gmail.co', 'gmail.com'],
  ['gmail.cm', 'gmail.com'], ['gmil.com', 'gmail.com'], ['gmil.cm', 'gmail.com'],
  ['qq.con', 'qq.com'], ['qq.co', 'qq.com'], ['qq.cmo', 'qq.com'],
  ['163.con', '163.com'], ['163.co', '163.com'], ['126.con', '126.com'],
  ['outlok.com', 'outlook.com'], ['outllook.com', 'outlook.com'], ['outlook.con', 'outlook.com'],
  ['hotmial.com', 'hotmail.com'], ['hotmail.con', 'hotmail.com'],
]);

export function inspectCodeEmail(raw, checkDomain = true) {
  const email = raw.trim();
  if (!email) return {email, error: '请输入邮箱地址。', suggestion: ''};

  const at = email.indexOf('@');
  if (email.length > 254 || at > 64 || !CODE_EMAIL.test(email)) {
    return {email, error: '请输入完整的邮箱地址，例如 name@example.com。', suggestion: ''};
  }

  const domain = checkDomain ? EMAIL_DOMAIN_TYPOS.get(email.slice(at + 1).toLowerCase()) : undefined;
  if (domain) {
    return {
      email,
      error: '邮箱域名可能拼错了，请修改后再发送。',
      suggestion: `${email.slice(0, at + 1)}${domain}`,
    };
  }
  return {email, error: '', suggestion: ''};
}

export function suggestCodeEmail(email) {
  const at = email.lastIndexOf('@');
  if (at < 0) return '';
  const domain = email.slice(at + 1).toLowerCase();
  const correction = EMAIL_DOMAIN_TYPOS.get(domain) ?? suggestEmailDomain(domain);
  return correction ? `${email.slice(0, at + 1)}${correction}` : '';
}

export function validateUsername(raw) {
  const trimmed = String(raw ?? '').trim();
  const chars = Array.from(trimmed);
  const count = chars.length;

  if (count === 0) {
    return {valid: false, trimmed, count, error: '请输入用户名。'};
  }
  if (count < 2 || count > 32) {
    return {
      valid: false,
      trimmed,
      count,
      error: '用户名须为 2 至 32 个字符，支持中英文、数字及常见可见符号。',
    };
  }
  if (chars.some(ch => DISALLOWED_USERNAME_CHAR.test(ch))) {
    return {
      valid: false,
      trimmed,
      count,
      error: '用户名不能包含 @、空格或不可见控制字符，其他中英文、数字和符号均可使用。',
    };
  }
  return {valid: true, trimmed, count, error: ''};
}

export function inspectPassword(password, confirm) {
  const value = String(password ?? '');
  const charCount = Array.from(value).length;
  const byteLength = textEncoder.encode(value).length;
  const minLengthOk = charCount >= MIN_PASSWORD_LENGTH;
  const maxLengthOk = charCount <= MAX_PASSWORD_LENGTH && byteLength <= MAX_PASSWORD_BYTES;
  const hasNonBlank = value.trim().length > 0;
  const hasConfirm = confirm !== undefined;
  const matchOk = !hasConfirm || (confirm.length > 0 && value === confirm);
  const allValid = minLengthOk && maxLengthOk && hasNonBlank && matchOk;

  let error = '';
  if (!hasNonBlank || !minLengthOk) {
    error = `密码至少 ${MIN_PASSWORD_LENGTH} 个字符，最长 ${MAX_PASSWORD_LENGTH} 个字符，且不能全为空格。`;
  } else if (charCount > MAX_PASSWORD_LENGTH) {
    error = `密码最长 ${MAX_PASSWORD_LENGTH} 个字符（当前 ${charCount} 个字符）。`;
  } else if (byteLength > MAX_PASSWORD_BYTES) {
    error = `密码最长 ${MAX_PASSWORD_LENGTH} 个字符，请精简部分特殊字符后重试。`;
  } else if (hasConfirm && value !== confirm) {
    error = '两次输入的密码不一致，请核对后重试。';
  }

  return {minLengthOk, maxLengthOk, hasNonBlank, matchOk, allValid, charCount, error};
}

export function avatarInitial(username) {
  const first = Array.from(String(username ?? '').trim())[0];
  return first ? first.toUpperCase() : 'C';
}
