import {FolderProjectWorkspace} from './FolderProjectWorkspace';
import {useEffect,useState,type ComponentProps,type ReactNode} from 'react';
import {learningRequest} from '../../../api/learning-api';
import {BrowserWorkspace} from './BrowserWorkspace';
import {WorkspaceSubmission} from './WorkspaceSubmission';
import {LocalProjectGuide} from './LocalProjectGuide';
import {localState} from '../../../api/browser-state.mjs';
import {recallDirectory} from './local-project-files.mjs';
import {useWorkspaceView,type WorkspaceMode} from './WorkspaceLayout';
import {Link,useSearchParams} from 'react-router-dom';
import {useAuth} from '../../auth/AuthContext';

export function LocalFirstWorkspace({practiceFooter,starterOverride,...props}:ComponentProps<typeof BrowserWorkspace>&{practiceFooter?:ReactNode;starterOverride?:Record<string,string>}){
 const {config}=useAuth();
 const workspace=useWorkspaceView();
 const http=props.context.courseId==='http-json-basics';
 const taskProject=props.context.courseId==='task-manager';
 const unified=http||taskProject||props.context.courseId==='boot-foundations';
 const [search]=useSearchParams();
 const openLocal=taskProject&&search.get('mode')==='local';
 const projectKey=props.context.courseId+'-'+props.context.courseVersion;
 const preference='cs-workspace-mode-'+projectKey;
 const [mode,setMode]=useState<WorkspaceMode>(()=>openLocal?'local':'browser');
 const [chosen,setChosen]=useState(openLocal);
 useEffect(()=>{
   if(!unified||chosen||openLocal||localState.getItem(preference)==='browser')return;
   let active=true;
   void (async()=>{
     const handle=await recallDirectory('cs-folder-project-'+projectKey);
     const available=handle&&await handle.queryPermission({mode:'readwrite'})==='granted';
     if(active)setMode(available?'local':'browser');
   })().catch(()=>{if(active)setMode('browser')});
   return()=>{active=false};
 },[chosen,openLocal,unified,preference,projectKey]);
 useEffect(()=>{if(unified)workspace?.setMode(mode)},[unified,mode,workspace?.setMode]);
 function select(next:WorkspaceMode){
   setChosen(true);
   setMode(next);
   if(next==='browser')localState.setItem(preference,next);
 }
 const connected=()=>localState.setItem(preference,'local');
 const [configuration,setConfiguration]=useState<Record<string,string>>(props.context.courseId==='http-json-basics'?{'TaskServer.java':`import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;

public class TaskServer {
    public static void main(String[] args) throws Exception {
        var server = HttpServer.create(new InetSocketAddress("0.0.0.0", 8080), 0);
        // 在这里按章节注册路径、读取请求、返回响应。
        server.start();
    }
}
`}:{});
 useEffect(()=>{let active=true;if(props.context.courseId!=='http-json-basics')void learningRequest<{starterFiles:{path:string;content:string}[]}>('/courses/'+props.context.courseId+'/versions/'+props.context.courseVersion+'/stages/'+props.context.stageId).then(data=>{if(active)setConfiguration(Object.fromEntries(data.starterFiles.map(f=>[f.path,f.content])))}).catch(()=>{});return()=>{active=false}},[props.context.courseId,props.context.stageId,props.context.courseVersion]);
 const query=new URLSearchParams(window.location.search);
 const guide=<LocalProjectGuide flat courseId={props.context.courseId} configuration={starterOverride??configuration} practiceOnly={practiceFooter!==undefined}/>;
 if(unified&&!(query.get('submission')&&query.get('job'))){
  const browserProps=practiceFooter?{...props,context:{...props.context,stageId:'run-server'},onJobChange:undefined,verifyRef:undefined,nextHref:undefined,onContinue:undefined}:props;
  const modeControl=<div className="workspace-source-modes" role="group" aria-label="代码编写方式">
    <button type="button" className="button secondary" aria-pressed={mode==='browser'} onClick={()=>select('browser')}>网页直接写</button>
    <button type="button" className="button secondary" aria-pressed={mode==='local'} onClick={()=>select('local')}>本地 IDEA</button>
   </div>;
  return <div className="local-first-workspace http-workspace-switcher" data-local-reader>
   {mode==='browser'?<>
    {practiceFooter&&<p className="http-workspace-trial">本节可以试运行。正式记录在<Link to="/learn/http-json/1.1/run-server?tab=任务">「运行第一个接口」</Link>提交。</p>}
    <BrowserWorkspace {...browserProps} modeControl={modeControl} toolbarNotice={taskProject?<p className="workspace-toolbar-notice">网页检查使用平台练习库。本机 MySQL 或网页联调请<button type="button" className="text-button" onClick={()=>select('local')}>切换到本地 IDEA</button></p>:undefined} starterOverride={starterOverride} practiceOnly={!!practiceFooter||props.practiceOnly||!!props.trial}/>
   </>:<FolderProjectWorkspace {...props} modeControl={modeControl} practiceFooter={practiceFooter} onConnected={connected} guide={guide}/>}
  </div>;
 }
 if(config?.enabled&&!practiceFooter&&(!query.has('submission')||!query.has('job')))
  return <BrowserWorkspace starterOverride={starterOverride} key={props.context.courseId+props.context.courseVersion} {...props}/>;
 return <div className="local-first-workspace" data-local-reader>{!practiceFooter&&query.get('submission')&&query.get('job')?<>{guide}<WorkspaceSubmission key={props.context.courseId+props.context.stageId} context={props.context} onJobChange={props.onJobChange} nextHref={props.nextHref} evidence={{submissionId:query.get('submission')!,jobId:query.get('job')!}}/></>:<FolderProjectWorkspace key={props.context.courseId+props.context.courseVersion} {...props} practiceFooter={practiceFooter} guide={guide}/>}</div>;
}
