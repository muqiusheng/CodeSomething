import type {User} from '../../api/auth-api';

export function safeDestination(value: string | null, role?: User['role']) {
  if (value?.startsWith('/') && !value.startsWith('//') && !/[\\\x00-\x20]/.test(value)) {
    const url = new URL(value, window.location.origin);
    const adminPath = /^\/admin(?:\/|$)/i.test(url.pathname);
    if (url.origin === window.location.origin && !/^\/(?:index\.html|app\.html)?$/i.test(url.pathname)
      && !/^\/(login|register|forgot-password|change-password)(?:\/|$)/i.test(url.pathname)
      && (!role || adminPath === (role === 'ROLE_ADMIN')))
      return url.pathname + url.search + url.hash;
  }
  return role === 'ROLE_ADMIN' ? '/admin' : '/learn';
}
