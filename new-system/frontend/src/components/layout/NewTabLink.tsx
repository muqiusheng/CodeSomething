import {useId} from 'react';
import {ArrowUpRight} from 'lucide-react';
import {Link,type LinkProps} from 'react-router-dom';
import {isTaskDestination} from './exploration-routes.mjs';

export const newTab = {target:'_blank', rel:'noopener noreferrer'} as const;

export function NewTabLink({children, 'aria-describedby':description, ...props}:LinkProps) {
  const hint=useId();
  return <Link {...props} {...newTab} aria-describedby={[description,hint].filter(Boolean).join(' ')}>
    {children}<ArrowUpRight className="new-tab-icon" size={14} aria-hidden="true"/>
    <span id={hint} hidden>在新标签页打开</span>
  </Link>;
}

export function TaskLink(props:LinkProps) {
  const href=typeof props.to==='string'?props.to:props.to.pathname ?? '';
  return isTaskDestination(href)?<NewTabLink {...props}/>:<Link {...props}/>;
}
