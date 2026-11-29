import type { Answer } from '../answers';
import type { Choice } from '../types';

export type Props<T> = {
  step: T;
  answer: Answer;
  update: (change: Partial<Answer>) => void;
  checked: boolean;
};

export function Choices({
  choices,
  answer,
  update,
}: {
  choices: Choice[];
} & Pick<Props<unknown>, 'answer' | 'update'>) {
  return (
    <div className="ia-choices">
      {choices.map((choice, index) => (
        <button
          className="ia-choice"
          key={choice.id}
          data-choice={choice.id}
          aria-pressed={answer.choice === choice.id}
          onClick={() => update({ choice: choice.id })}
        >
          <span aria-hidden="true">{String.fromCharCode(65 + index)}</span>
          {choice.label}
        </button>
      ))}
    </div>
  );
}
