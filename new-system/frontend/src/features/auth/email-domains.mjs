// Common personal email domains and legacy aliases. Custom domains use the same DNS check.
const COMMON_EMAIL_DOMAINS = new Set([
  'qq.com', 'foxmail.com', 'vip.qq.com',
  '163.com', '126.com', 'yeah.net', '188.com', 'vip.163.com', 'vip.126.com',
  'sina.com', 'sina.cn', 'vip.sina.com', 'sohu.com', 'sogou.com', '139.com', '189.cn', 'wo.cn',
  '21cn.com', '21cn.net', '263.net', 'aliyun.com', 'tom.com',
  'gmail.com', 'googlemail.com',
  'outlook.com', 'outlook.de', 'outlook.es', 'outlook.fr', 'outlook.it', 'outlook.jp',
  'hotmail.com', 'hotmail.ca', 'hotmail.co.uk', 'hotmail.com.br', 'hotmail.de', 'hotmail.es', 'hotmail.fr', 'hotmail.it',
  'live.com', 'live.com.au', 'live.co.uk', 'live.de', 'live.fr', 'live.nl', 'msn.com',
  'icloud.com', 'me.com', 'mac.com',
  'yahoo.com', 'yahoo.co.in', 'yahoo.co.jp', 'yahoo.co.uk', 'yahoo.com.au', 'yahoo.com.hk', 'yahoo.com.sg',
  'yahoo.com.tw', 'yahoo.de', 'yahoo.fr', 'ymail.com', 'rocketmail.com', 'aol.com', 'aim.com',
  'proton.me', 'protonmail.com', 'protonmail.ch', 'pm.me',
  'tuta.com', 'tuta.io', 'tutamail.com', 'tutanota.com', 'tutanota.de', 'keemail.me',
  'fastmail.com', 'fastmail.fm', 'gmx.com', 'gmx.de', 'gmx.net', 'mail.com', 'email.com', 'web.de',
  'zoho.com', 'zoho.eu', 'zohomail.com', 'yandex.com', 'yandex.kz', 'yandex.ru', 'mail.ru', 'bk.ru', 'inbox.ru', 'list.ru',
  'naver.com', 'daum.net', 'hanmail.net', 'nate.com', 'rediffmail.com', 'orange.fr', 'laposte.net',
  'comcast.net', 'verizon.net', 'att.net', 'sbcglobal.net', 'btinternet.com', 'virginmedia.com',
]);

function oneEditAway(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  if (a.length > b.length) [a, b] = [b, a];
  let index = 0;
  while (index < a.length && a[index] === b[index]) index++;

  if (a.length < b.length) return a.slice(index) === b.slice(index + 1);
  if (a.slice(index + 1) === b.slice(index + 1)) return true;
  return a[index] === b[index + 1] && a[index + 1] === b[index] &&
    a.slice(index + 2) === b.slice(index + 2);
}

export function suggestEmailDomain(domain) {
  if (COMMON_EMAIL_DOMAINS.has(domain)) return '';
  const dot = domain.indexOf('.');
  if (dot < 0) return '';
  const brand = domain.slice(0, dot);
  const suffix = domain.slice(dot + 1);

  const candidates = new Map();
  for (const known of COMMON_EMAIL_DOMAINS) {
    const knownDot = known.indexOf('.');
    const knownBrand = known.slice(0, knownDot);
    const knownSuffix = known.slice(knownDot + 1);
    const sameBrand = brand === knownBrand;
    const sameSuffix = suffix === knownSuffix;
    if (!sameBrand && (knownBrand.length < 4 || !oneEditAway(brand, knownBrand))) continue;
    if (!sameSuffix && !oneEditAway(suffix, knownSuffix)) continue;
    const score = Number(!sameBrand) + Number(!sameSuffix);
    const matches = candidates.get(score) ?? [];
    matches.push(known);
    candidates.set(score, matches);
  }
  const best = candidates.get(1) ?? candidates.get(2) ?? [];
  return best.length === 1 ? best[0] : '';
}
