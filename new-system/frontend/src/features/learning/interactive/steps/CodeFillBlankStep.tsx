import { useState } from 'react';
import { Check, X } from 'lucide-react';
import type { Fill } from '../types';
import { gradeFill } from '../engine';
import { CodeSurface, Syntax } from './CodeSurface';
import { selectSlot, setSlot } from './fill-slots';
import { codeLanguage } from './syntax';
import type { Props } from './shared';

export function CodeFillBlankStep({ step, answer, update, checked }: Props<Fill>) {
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(0);
  const { diagnostics } = gradeFill(step, answer.values);
  const language = codeLanguage(step.template);

  function fill(index: number, value: string, advance = false) {
    const next = setSlot(answer.values, step.slots.length, index, value);
    update({ values: next.values });
    setActive(advance ? next.active : index);
  }

  function renderLine(line: string) {
    return line.split(/(\{\{\w+\}\})/).map((part, key) => {
      const index = step.slots.findIndex((slot) => '{{' + slot.id + '}}' === part);
      if (index < 0) return <Syntax key={key} text={part} language={language} />;
      const slot = step.slots[index];
      const value = answer.values[index] ?? '';
      const outcome = checked ? (diagnostics[index] ? 'wrong' : 'correct') : undefined;
      return (
        <span className="ia-slot" key={key} data-outcome={outcome}>
          {typed ? (
            <input
              aria-label={slot.label}
              name={slot.id}
              autoComplete="off"
              spellCheck={false}
              value={value}
              onChange={(event) => fill(index, event.target.value)}
            />
          ) : (
            <button
              aria-label={slot.label + (value ? '：' + value : '')}
              title={value && active === index ? '再次点击清除' : '选择此槽位'}
              aria-pressed={active === index}
              onClick={() => {
                const selection = selectSlot(index, active, value);
                setActive(selection.active);
                if (selection.clear) fill(index, '');
              }}
            >
              {value || slot.label}
            </button>
          )}
          {outcome === 'correct' && <Check size={14} aria-label="正确" />}
          {outcome === 'wrong' && <X size={14} aria-label="有误" />}
        </span>
      );
    });
  }

  return (
    <>
      <div className="ia-template">
        <CodeSurface
            label={step.fileLabel}
          language={language}
          lines={step.template.split('\n')}
          render={renderLine}
          tools={
            <div className="ia-modes" aria-label="填空方式" role="group">
              <button aria-pressed={!typed} onClick={() => setTyped(false)}>
                点选填入
              </button>
              <button aria-pressed={typed} onClick={() => setTyped(true)}>
                键盘手打
              </button>
            </div>
          }
        />
      </div>
      {checked && diagnostics.some(Boolean) && (
        <ul className="ia-diagnostics">
          {diagnostics.map(
            (diagnostic, index) =>
              diagnostic && (
                <li key={step.slots[index].id} className="ia-warning">
                  <strong>{step.slots[index].label}</strong> {diagnostic}
                </li>
              ),
          )}
        </ul>
      )}
      {!typed && (
        <div className="ia-chips">
          {step.chips.map((chip) => {
            const used = answer.values.includes(chip);
            return (
              <button
                key={chip}
                data-chip={chip}
                data-used={used}
                aria-label={used ? chip + '，已使用，可再次填入' : chip}
                onClick={() => fill(active, chip, true)}
              >
                {used && <Check size={13} aria-hidden="true" />}
                {chip}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
