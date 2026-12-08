const exploration = /^\/(?:path\/?$|(?:projects|portfolio)(?:\/|$)|learn\/(?:web-basics|foundations|http-json|sql|boot-foundations|task-manager|collaboration|tlias|journey)(?:\/|$))/;
const exploreWorkbench = /^\/(?:learn\/(?:web-basics\/?$|foundations\/(?:lesson|skip)\/[^/]+\/?$|(?:http-json|sql|boot-foundations|task-manager|collaboration|tlias|journey)\/[^/])|portfolio\/[^/]+\/?$|projects\/generated\/[^/]+\/?$)/;
const schoolWorkbench = /^\/school\/[^/]+\/(?!(?:exams)(?:\/|$))[^/]+\/?$/;
const examPaper = /^\/school\/[^/]+\/exams\/(?!mistakes(?:\/|$))[^/]+\/?$/;
const sharedPersonal = /^\/(?:graph|bookmarks|profile|settings|change-password)(?:\/|$)/;

export function isExplorePath(pathname) {
  return exploration.test(pathname);
}

export function isSharedPersonalPath(pathname) {
  return sharedPersonal.test(pathname);
}

export function resolveWorkspaceSpace(pathname, search = '', tabSpace = null) {
  if (isExplorePath(pathname)) return 'explore';
  if (isSharedPersonalPath(pathname)) {
    const param = new URLSearchParams(search || '').get('space');
    if (param === 'explore') return 'explore';
    if (param === 'school') return 'school';
    if (tabSpace === 'explore') return 'explore';
  }
  return 'school';
}

export function isTaskDestination(href) {
  const [pathname,query] = href.split('#',1)[0].split('?');
  if (/^\/projects\/task-manager\/?$/.test(pathname) && new URLSearchParams(query).get('tab')==='website') return true;
  return exploreWorkbench.test(pathname) || schoolWorkbench.test(pathname) || examPaper.test(pathname);
}

export function tourForPath(pathname,search) {
  if (pathname === '/' || /^\/learn\/?$/.test(pathname)) return 'home';
  if (schoolWorkbench.test(pathname)) return 'workbench';
  if (/^\/path\/?$/.test(pathname)) return 'explore-home';
  const bridge = /^\/projects\/task-manager\/?$/.test(pathname) && new URLSearchParams(search).get('tab')==='website';
  return bridge || exploreWorkbench.test(pathname) ? 'explore-workbench' : null;
}
