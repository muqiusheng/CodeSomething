import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Predict } from '../types';
import { codeLanguage } from './syntax';
import { CodeSurface } from './CodeSurface';
import { Choices, type Props } from './shared';

function useReducedMotion() {
  const media = '(prefers-reduced-motion: reduce)';
  const read = () => matchMedia(media).matches || document.documentElement.dataset.motion === 'reduce';
  const [reduced, setReduced] = useState(read);
  useEffect(() => {
    const query = matchMedia(media);
    const update = () => setReduced(read());
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    query.addEventListener('change', update);
    update();
    return () => {
      observer.disconnect();
      query.removeEventListener('change', update);
    };
  }, []);
  return reduced;
}

function Trace({ step }: { step: Predict }) {
  const reduced = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (reduced || !playing || index >= step.trace.length - 1) return;
    const timer = setTimeout(() => setIndex(index + 1), 450);
    return () => clearTimeout(timer);
  }, [index, playing, reduced, step.trace.length]);
  const current = playing && reduced ? 0 : index;
  const trace = step.trace[current];
  return (
    <>
      <CodeSurface label={step.fileLabel} lines={step.code} language={codeLanguage(step.code[0] ?? '')} active={trace?.line} />
      <div className="ia-note ia-trace" aria-label="执行轨迹">
        <div className="ia-trace-header">
          <strong>执行轨迹</strong>
          <button
            onClick={() => {
              setIndex(0);
              setPlaying(true);
            }}
          >
            <RotateCcw size={14} aria-hidden="true" />
            重播执行过程
          </button>
        </div>
        <ol>
          {step.trace.map((entry, position) => (
            <li key={position}>
              <button
                aria-pressed={current === position}
                onClick={() => {
                  setPlaying(false);
                  setIndex(position);
                }}
              >
                第 {entry.line} 行<span>{entry.note}</span>
              </button>
            </li>
          ))}
        </ol>
        {!reduced && trace && <p aria-live="polite">{trace.note}</p>}
      </div>
    </>
  );
}

export function PredictOutputStep({ step, answer, update, checked }: Props<Predict>) {
  const correct = checked && answer.choice === step.answer;
  return (
    <>
      <p className="ia-badge ia-input-condition">{step.input}</p>
      {correct ? (
        <Trace step={step} />
      ) : (
        <>
          <CodeSurface label={step.fileLabel} lines={step.code} language={codeLanguage(step.code[0] ?? '')} />
          <Choices choices={step.choices} answer={answer} update={update} />
        </>
      )}
      {checked && !correct && (
        <p role="status">
          {step.choices.find((choice) => choice.id === answer.choice)?.feedback ||
            '沿条件判断跟踪实际执行的分支。'}
        </p>
      )}
    </>
  );
}
