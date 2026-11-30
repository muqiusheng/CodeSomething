import { CircleAlert } from 'lucide-react';
import type { Bug } from '../types';
import { codeLanguage } from './syntax';
import { CodeSurface, Syntax } from './CodeSurface';
import { Choices, type Props } from './shared';

export function SpotBugStep({ step, answer, update, checked }: Props<Bug>) {
  const language = codeLanguage(step.code[0] ?? '');
  const located = answer.line === step.line;
  const repaired = checked && located && answer.choice === step.answer;
  return (
    <>
      <div className="ia-warning ia-symptom">
        <CircleAlert size={18} aria-hidden="true" />
        <span>{step.symptom}</span>
      </div>
      <p>点击下面有问题的那一行代码。</p>
      <CodeSurface
        label={step.fileLabel}
        lines={step.code}
        language={language}
        active={answer.line || undefined}
        locked={located}
        note={answer.line > 0 && !located ? step.guidance : undefined}
        onLine={(line) => update({ line, choice: '' })}
      />
      {located && !repaired && (
        <div className="ia-repair">
          <h3>选择修复方案</h3>
          <Choices choices={step.choices} answer={answer} update={update} />
        </div>
      )}
      {repaired && (
        <div className="ia-note ia-repair">
          <h3>修复前后</h3>
          <div className="ia-diff">
            <code data-diff="remove">
              − <Syntax text={step.code[step.line - 1]} language={language} />
            </code>
            <code data-diff="add">
              + <Syntax text={step.corrected} language={language} />
            </code>
          </div>
          <p>{step.result}</p>
        </div>
      )}
      {checked && located && !repaired && (
        <p role="status">
          {step.choices.find((choice) => choice.id === answer.choice)?.feedback || step.guidance}
        </p>
      )}
    </>
  );
}
