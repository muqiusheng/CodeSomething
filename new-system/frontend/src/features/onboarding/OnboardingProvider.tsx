import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {useLocation,useNavigate} from 'react-router-dom';
import {tourForPath} from '../../components/layout/exploration-routes.mjs';
import {currentAccess} from '../../api/auth-api';
import {localState} from '../../api/browser-state.mjs';
import {emptyProgress,hasUnreadUpdates,initialCenterTab,mergeProgress,readExploreProgress,saveExploreTour,shouldOfferTour,type CenterTab,type Progress} from './onboarding-state.mjs';
import {requestOnboarding,type ProgressPatch} from './onboarding-api';
import {LATEST_CHANGELOG_VERSION} from './changelog';
import {tours,type TourKind} from './tours';
import {TourOverlay} from './TourOverlay';
import {OnboardingCenter} from './OnboardingCenter';
import '../../styles/onboarding.css';

function pageHasSchoolReplay(pathname:string,search:string) {
  return tourForPath(pathname)==='workbench' && new URLSearchParams(search).get('guide')==='workbench';
}

const cacheKey='cs-onboarding-v1';
type Cached={progress:Progress;pending:ProgressPatch};
function readCache(owner:string):Cached {
  try {
    const data=JSON.parse(localState.getItem(cacheKey,owner) ?? 'null');
    if (data?.progress && data.pending) return data;
  } catch { /* The server remains the source on browsers without storage. */ }
  return {progress:emptyProgress,pending:{}};
}
function writeCache(owner:string,data:Cached) {
  try {localState.setItem(cacheKey,JSON.stringify(data),owner);} catch { /* Keep the change in memory. */ }
}

type Controls={openCenter:()=>void;unread:boolean;workbenchReplayPending:boolean;tourActive:boolean;tourPending:boolean};
const Context=createContext<Controls|null>(null);
export function useOnboarding() {return useContext(Context);}

export function OnboardingProvider({owner,signedIn,children}:{owner:string;signedIn:boolean;children:ReactNode}) {
  const navigate=useNavigate();
  const {pathname,search,hash}=useLocation();
  const schoolReplay=pageHasSchoolReplay(pathname,search);
  const page=tourForPath(pathname,search);
  const [exploreProgress,setExploreProgress]=useState(()=>readExploreProgress(owner));
  const [cache,setCache]=useState(()=>readCache(owner));
  const latest=useRef(cache);
  const [ready,setReady]=useState(false);
  const [settled,setSettled]=useState(!signedIn);
  const [centerTab,setCenterTab]=useState<CenterTab|null>(null);
  const center=centerTab!==null;
  const [active,setActive]=useState<{kind:TourKind;path:string}|null>(null);
  const [replay,setReplay]=useState<TourKind|null>(null);
  const writing=useRef(false);
  const sameOwner=useCallback(()=>(currentAccess().user?.userId ?? 'local')===owner,[owner]);

  const commit=useCallback((next:Cached)=>{
    latest.current=next;
    writeCache(owner,next);
    setCache(next);
  },[owner]);

  const flush=useCallback(async ()=>{
    if (!sameOwner()||writing.current||!Object.keys(latest.current.pending).length) return;
    writing.current=true;
    const patch=latest.current.pending;
    let synced=false;
    try {
      const saved=await requestOnboarding(patch);
      if (!sameOwner()) return;
      const current=latest.current;
      const pending={...current.pending};
      if ((pending.homeTourVersion ?? 0)<=saved.homeTourVersion) delete pending.homeTourVersion;
      if ((pending.workbenchTourVersion ?? 0)<=saved.workbenchTourVersion) delete pending.workbenchTourVersion;
      if (!hasUnreadUpdates(saved.lastSeenChangelog,pending.lastSeenChangelog ?? '')) delete pending.lastSeenChangelog;
      commit({progress:mergeProgress(current.progress,saved),pending});
      synced=true;
    } catch { /* Keep the optimistic progress and retry when the connection returns. */ }
    finally {writing.current=false;}
    if (synced && latest.current.pending!==patch && Object.keys(latest.current.pending).length) void flush();
  },[commit,sameOwner]);

  useEffect(()=>{
    if (active && (active.path!==pathname || active.kind!==page)) setActive(null);
  },[active,page,pathname]);

  useEffect(()=>{
    const controller=new AbortController();
    let inFlight=false;
    async function refresh() {
      if (controller.signal.aborted || inFlight) return;
      inFlight=true;
      try {
        const progress=await requestOnboarding(undefined,controller.signal);
        if (!controller.signal.aborted && sameOwner())
          commit({progress:mergeProgress(latest.current.progress,progress),pending:latest.current.pending});
      } catch { /* Keep the cached account value if the read is interrupted or unavailable. */ }
      finally {
        inFlight=false;
        if (!controller.signal.aborted && sameOwner()) {
          setReady(!!latest.current.progress.updatedAt);
          setSettled(true);
          void flush();
        }
      }
    }
    const sync=()=>void refresh();
    // The first StrictMode effect can be cleaned up before a request is needed.
    queueMicrotask(sync);
    window.addEventListener('online',sync);
    window.addEventListener('focus',sync);
    return ()=>{controller.abort();window.removeEventListener('online',sync);window.removeEventListener('focus',sync);};
  },[commit,flush,sameOwner]);

  useEffect(()=>{
    if (!page || center || active?.path===pathname) return;
    const tour=tours[page];
    const manual=replay===page || schoolReplay;
    const field=page==='explore-home'?'exploreHome':'exploreWorkbench';
    const automatic='field' in tour
      ? signedIn && ready && shouldOfferTour(cache.progress[tour.field],tour.version)
      : shouldOfferTour(Math.max(exploreProgress[field] ?? 0,readExploreProgress(owner)[field] ?? 0),tour.version);
    if (!manual && !automatic) return;
    let frame=0;
    function check() {
      if (frame) return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        if (document.querySelector('[aria-modal="true"],[role="dialog"][data-state="open"],dialog[open]')) return;
        if (!document.querySelector('[data-tour-ready="'+page+'"]')) return;
        if (manual) setReplay(null);
        setActive({kind:page!,path:pathname});
        if (schoolReplay) {
          const query=new URLSearchParams(search);
          query.delete('guide');
          navigate({pathname,search:query.toString(),hash},{replace:true});
        }
      });
    }
    const observer=new MutationObserver(check);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-tour-ready','data-state','open']});
    check();
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);};
  },[active,cache.progress,center,exploreProgress,hash,navigate,owner,page,pathname,ready,replay,schoolReplay,search,signedIn]);

  function update(patch:ProgressPatch) {
    const current=latest.current;
    commit({progress:mergeProgress(current.progress,patch),pending:{...current.pending,...patch}});
    void flush();
  }

  function start(kind:TourKind) {
    setCenterTab(null);
    setReplay(kind);
    if (kind===page) return;
    if (kind==='home') navigate('/learn');
    if (kind==='workbench') navigate('/school');
    if (kind==='explore-home') navigate('/path');
    if (kind==='explore-workbench') navigate('/learn/web-basics');
  }

  const unread=ready&&hasUnreadUpdates(cache.progress.lastSeenChangelog,LATEST_CHANGELOG_VERSION);
  const currentTour=page ? tours[page] : null;
  const currentTourField: 'homeTourVersion' | 'workbenchTourVersion' | null =
    page==='home' ? 'homeTourVersion' : page==='workbench' ? 'workbenchTourVersion' : null;
  const currentManual=!!(page && (replay===page || schoolReplay));
  const currentField=page==='explore-home'?'exploreHome':'exploreWorkbench';
  const currentAutomatic=currentTour
    ? (currentTourField
        ? signedIn && ready && shouldOfferTour(cache.progress[currentTourField],currentTour.version)
        : shouldOfferTour(Math.max(exploreProgress[currentField] ?? 0,readExploreProgress(owner)[currentField] ?? 0),currentTour.version))
    : false;
  const waitingTourStatus=!!(currentTourField && signedIn && !settled);
  const tourActive=!!(active?.path===pathname && active.kind===page);
  const tourPending=center || waitingTourStatus || currentManual || currentAutomatic;

  return <Context.Provider value={{openCenter:()=>setCenterTab(initialCenterTab(unread)),unread,workbenchReplayPending:replay==='workbench',tourActive,tourPending}}>
    {children}
    <OnboardingCenter tab={centerTab} onTabChange={setCenterTab} unread={unread} replay={start}
      onReadUpdates={()=>{if (hasUnreadUpdates(latest.current.progress.lastSeenChangelog,LATEST_CHANGELOG_VERSION))
        update({lastSeenChangelog:LATEST_CHANGELOG_VERSION});}}/>
    {active?.path===pathname && active.kind===page && <TourOverlay kind={active.kind} onFinish={()=>{
      const tour=tours[active.kind];
      setActive(null);
      if ('field' in tour) {
        if (latest.current.progress[tour.field]<tour.version) update({[tour.field]:tour.version});
      } else {
        const field=active.kind==='explore-home'?'exploreHome':'exploreWorkbench';
        const saved=saveExploreTour(owner,field,tour.version);
        setExploreProgress(previous=>({...previous,...saved}));
      }
    }}/>}
  </Context.Provider>;
}
