import { useState } from 'react';
import { Check, ScanLine } from 'lucide-react';
import type { Anatomy } from '../types';
import { CodeSurface, Syntax } from './CodeSurface';
import { codeLanguage } from './syntax';
import type { Props } from './shared';

export function CodeAnatomyStep({ step, answer, update }: Props<Anatomy>) {
  const [active, setActive] = useState('');
  const spots = step.lines.flatMap((line) => (line.hotspot ? [line.hotspot] : []));
  const language = codeLanguage(step.lines[0]?.text ?? '');
  const current = spots.find((spot) => spot.id === active);

  function renderLine(text: string, index: number) {
    const spot = step.lines[index].hotspot;
    if (!spot) return <Syntax text={text} language={language} />;
    const start = text.indexOf(spot.token);
    const seen = answer.seen.includes(spot.id);
    return (
      <>
        <Syntax text={text.slice(0, start)} language={language} />
        <button
          className="ia-hotspot"
          data-spot={spot.id}
          data-seen={seen}
          aria-pressed={active === spot.id}
          onClick={() => {
            setActive(spot.id);
            if (!seen) update({ seen: [...answer.seen, spot.id] });
          }}
        >
          {spot.token}
          {seen && <Check size={13} aria-hidden="true" />}
        </button>
        <Syntax text={text.slice(start + spot.token.length)} language={language} />
      </>
    );
  }

  const annotated = <CodeSurface label={step.fileLabel} lines={step.lines.map((line) => line.text)} language={language} render={renderLine} />;
  return (
    <div className="ia-anatomy">
      {step.comparison ? <div className="ia-anatomy-comparison">
        <CodeSurface label={step.comparison.label} lines={step.comparison.lines} />
        {annotated}
      </div> : annotated}
      <aside className="ia-note ia-anatomy-card" aria-live="polite">
        <h3>
          <ScanLine size={17} aria-hidden="true" />
          代码解剖
        </h3>
        <small>
          已点亮 {answer.seen.length} / {spots.length} 处
        </small>
        <progress value={answer.seen.length} max={spots.length} aria-label="已探索的代码热区" />
        {current ? (
          <>
            <strong className="ia-badge">{current.role}</strong>
            <p>{current.meaning}</p>
            <p>{current.application}</p>
          </>
        ) : (
          <p>点亮代码中的词块，查看它的含义和在项目里的用法。</p>
        )}
      </aside>
    </div>
  );
}
