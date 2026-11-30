import {Check} from 'lucide-react';
import {celebrations,celebrationPalettes,type CelebrationStyle} from './useLabCelebration';

export function CelebrationOptions({style,choose}:{style:CelebrationStyle;choose:(next:CelebrationStyle)=>void}){
 return <div className="lab-celebration-setting" role="group" aria-label="彩带样式">
  {(Object.keys(celebrations) as CelebrationStyle[]).map(option=><button key={option} type="button"
   className="btn btn-outline lab-celebration-option" aria-pressed={style===option} onClick={()=>choose(option)}>
   <span className="lab-celebration-swatches" aria-hidden="true">
    {option==='off'?<span className="lab-celebration-off">—</span>:
     celebrationPalettes[option].map(color=><i key={color} style={{backgroundColor:color}}/>)}
   </span>
   <span>{celebrations[option]}</span>
   {style===option&&<Check size={15} aria-hidden="true"/>}
  </button>)}
 </div>;
}
