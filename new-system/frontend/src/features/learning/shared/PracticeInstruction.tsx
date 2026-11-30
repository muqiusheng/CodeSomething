import {CircleCheck,MapPin,Target} from 'lucide-react';
import type {ReactNode} from 'react';

export function PracticeTarget({file,children}:{file?:string;children:ReactNode}) {
  return <section className="practice-target" aria-label="本步目标">
    <h3 className="practice-note-heading"><Target size={15} aria-hidden="true"/>本步目标</h3>
    <p className="practice-instruction">{children}</p>
    {file&&<div className="practice-location">
      <span><MapPin size={14} aria-hidden="true"/>修改位置</span><code>{file}</code>
    </div>}
  </section>;
}

export function PracticeExpected({children}:{children:ReactNode}) {
  return <div className="practice-expected">
    <strong><CircleCheck size={15} aria-hidden="true"/>做完应该看到</strong>
    <div>{children}</div>
  </div>;
}
