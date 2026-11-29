import {useRef,useState} from 'react';
import {Copy} from 'lucide-react';

export function CopyableCode({code,label='代码示例',buttonLabel='复制代码',collapsed=false}:{code:string;label?:string;buttonLabel?:string;collapsed?:boolean}){
 const [notice,setNotice]=useState('');
 const disclosure=useRef<HTMLDetailsElement>(null);
 async function copy(){
  try{
   await navigator.clipboard.writeText(code);
   setNotice('已复制');
  }catch{
   if(disclosure.current)disclosure.current.open=true;
   setNotice('复制未成功，可选中代码手动复制。');
  }
 }
 const source=<pre tabIndex={0} role="region" aria-label={label}><code>{code}</code></pre>;
 return <div className="copyable-code">
  <div className="copyable-code-tools"><button type="button" className="text-button" onClick={()=>void copy()}><Copy size={14} aria-hidden="true"/>{buttonLabel}</button><span role="status">{notice}</span></div>
  {collapsed?<details ref={disclosure}><summary>查看完整代码</summary>{source}</details>:source}
 </div>;
}
