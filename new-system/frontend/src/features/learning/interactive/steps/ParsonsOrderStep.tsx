import { GripVertical, X } from 'lucide-react';
import type { Parsons } from '../types';
import { gradeOrder } from '../engine';
import { codeLanguage } from './syntax';
import { Syntax } from './CodeSurface';
import type { Props } from './shared';

const labels = {
  correct: '位置正确',
  decoy: '无需使用的干扰行',
  misplaced: '顺序有误',
};

export function ParsonsOrderStep({ step, answer, update, checked }: Props<Parsons>) {
  const { order } = answer;
  const language = codeLanguage(step.blocks.find((block) => block.id === step.solution[0])?.code ?? '');
  const { positions } = gradeOrder(step, order);

  function move(id: string, index: number) {
    if (!step.blocks.some((block) => block.id === id)) return;
    const next = order.filter((key) => key !== id);
    next.splice(index, 0, id);
    update({ order: next });
  }

  return (
    <div className="ia-columns ia-parsons">
      <section>
        <h3>代码积木池</h3>
        {step.blocks
          .filter((block) => !order.includes(block.id))
          .map((block) => (
            <button
              className="ia-block"
              data-block={block.id}
              key={block.id}
              draggable
              onDragStart={(event) => event.dataTransfer.setData('text/plain', block.id)}
              onClick={() => move(block.id, order.length)}
            >
              <GripVertical size={16} aria-hidden="true" />
              <code>
                <Syntax text={block.code} language={language} />
              </code>
            </button>
          ))}
        {order.length === step.blocks.length && <p>积木已全部移入执行区。</p>}
      </section>
      <section
        className="ia-target"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          move(event.dataTransfer.getData('text/plain'), order.length);
        }}
      >
        <h3>执行顺序</h3>
        {!order.length && <p>点击或拖入第一行代码。</p>}
        {order.map((id, index) => {
          const outcome = checked ? positions[index] : undefined;
          return (
            <div
              className="ia-order-row"
              key={id}
              data-outcome={outcome}
              draggable
              onDragStart={(event) => event.dataTransfer.setData('text/plain', id)}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                move(event.dataTransfer.getData('text/plain'), index);
              }}
            >
              <div className="ia-block-code">
                <span>{index + 1}</span>
                <code>
                  <Syntax
                    text={step.blocks.find((block) => block.id === id)?.code ?? ''}
                    language={language}
                  />
                </code>
              </div>
              <div className="ia-order-tools">
                {outcome && <strong className="ia-badge">{labels[outcome]}</strong>}
                <button
                  aria-label={`第 ${index + 1} 行上移`}
                  disabled={index === 0}
                  onClick={() => move(id, index - 1)}
                >
                  ↑
                </button>
                <button
                  aria-label={`第 ${index + 1} 行下移`}
                  disabled={index === order.length - 1}
                  onClick={() => move(id, index + 1)}
                >
                  ↓
                </button>
                <button onClick={() => update({ order: order.filter((key) => key !== id) })}>
                  <X size={13} aria-hidden="true" />
                  移除
                </button>
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
