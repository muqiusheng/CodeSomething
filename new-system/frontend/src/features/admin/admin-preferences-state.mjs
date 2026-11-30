export const ADMIN_PREF_VERSION = 2;
export const ALLOWED_PAGE_SIZES = [10, 20, 50, 100];

export const adminOptions = {
  palette: {site: '跟随全站配色', classic: '经典商务蓝'},
  density: {comfortable: '舒适', compact: '紧凑'},
  pageSize: {'10': '10 条', '20': '20 条', '50': '50 条', '100': '100 条'},
  refresh: {normal: '默认', slow: '低频（2 倍间隔）', manual: '仅手动刷新'},
  home: {overview: '概览', users: '用户管理', school: '课内实验', submissions: '评测作业'},
  exportFormat: {word: 'Word (.doc)', markdown: 'Markdown (.md)'},
};

export const adminDefaults = {
  palette: 'site',
  density: 'comfortable',
  pageSize: '10',
  refresh: 'normal',
  home: 'overview',
  exportFormat: 'word',
};

export function readAdminPreferences(raw) {
  try {
    const entries = JSON.parse(raw ?? '{}');
    if (!entries || typeof entries !== 'object') return {...adminDefaults};
    const isV2 = entries.prefVersion === ADMIN_PREF_VERSION;
    return Object.fromEntries(Object.entries(adminDefaults).map(([name, fallback]) => {
      let value = entries[name];
      if (name === 'pageSize' && !isV2 && value === '20') value = '10';
      return [name, typeof value === 'string' && Object.hasOwn(adminOptions[name], value) ? value : fallback];
    }));
  } catch {
    return {...adminDefaults};
  }
}

export function serializeAdminPreferences(preferences) {
  return JSON.stringify({...preferences, prefVersion: ADMIN_PREF_VERSION});
}

export function resolvePageSize(rawSize, fallbackPageSize = '10') {
  const parsed = Number(rawSize);
  if (Number.isSafeInteger(parsed) && ALLOWED_PAGE_SIZES.includes(parsed)) return parsed;
  const fallback = Number(fallbackPageSize);
  return ALLOWED_PAGE_SIZES.includes(fallback) ? fallback : 10;
}
