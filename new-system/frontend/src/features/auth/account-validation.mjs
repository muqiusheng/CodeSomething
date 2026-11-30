const MIN_PASSWORD_LENGTH = 9;
const MAX_PASSWORD_LENGTH = 24;
const MAX_PASSWORD_BYTES = 72;
const DISALLOWED_USERNAME_CHAR = /[@\p{White_Space}\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]/u;
const textEncoder = new TextEncoder();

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
