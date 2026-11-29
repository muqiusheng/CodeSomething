import { ArrowRight } from 'lucide-react';
import type { Flow, SqlControls } from '../types';
import { filterRows } from '../engine';
import { CodeSurface, Syntax } from './CodeSurface';
import { Choices, type Props } from './shared';

function HttpPipeline({ step, answer, update }: Props<Extract<Flow, { template: 'http-pipeline' }>>) {
  const id = answer.seen.at(-1);
  const current = step.experiments.find((experiment) => experiment.id === id);
  const observed = step.required.filter((request) => answer.seen.includes(request)).length;
  return (
    <>
      <div className="ia-choices ia-requests" aria-label="选择浏览器请求" role="group">
        {step.experiments.map((experiment) => (
          <button
            key={experiment.id}
            data-request={experiment.id}
            aria-pressed={id === experiment.id}
            onClick={() =>
              update({ seen: [...answer.seen.filter((key) => key !== experiment.id), experiment.id] })
            }
          >
            <span className="ia-method" data-method={experiment.method}>
              {experiment.method}
            </span>
            <code>{experiment.path}</code>
            {answer.seen.includes(experiment.id) && (
              <span className="ia-request-seen" aria-label="已观察">
                ✓
              </span>
            )}
          </button>
        ))}
      </div>
      {current ? (
        <ol className="ia-pipeline" key={id}>
          <li>
            <small>浏览器请求</small>
            <code>
              <Syntax language="http" text={current.method + ' ' + current.path} />
            </code>
            <ArrowRight size={17} aria-hidden="true" />
          </li>
          <li>
            <small>Java 路由分支</small>
            <code>
              <Syntax text={current.branch} />
            </code>
            <ArrowRight size={17} aria-hidden="true" />
          </li>
          <li>
            <small>HTTP 响应</small>
            <CodeSurface
              language="json"
              lines={JSON.stringify(JSON.parse(current.body), null, 2).split('\n')}
              tools={
                <span className="ia-badge" data-http-status={current.status < 400 ? 'ok' : 'warning'}>
                  {current.status}
                </span>
              }
            />
          </li>
        </ol>
      ) : (
        <p className="ia-note">选择一个请求，观察它经过哪个路由，以及浏览器收到的响应。</p>
      )}
      <small aria-live="polite">
        已观察 {observed} / {step.required.length} 个必看请求
      </small>
    </>
  );
}

function SqlOptions<T extends string | number>({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  selected: T;
  onSelect: (value: T) => void;
}) {
  return (
    <div className="ia-sql-options" role="group" aria-label={label}>
      <span>{label}</span>
      <div className="ia-modes">
        {options.map(([value, text]) => (
          <button key={value} aria-pressed={value === selected} onClick={() => onSelect(value)}>
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}

function SqlFilter({
  step,
  answer,
  update,
  checked,
}: Props<Extract<Flow, { template: 'sql-table-filter' }>>) {
  const { where, order, limit } = answer.controls;
  const query = [
    'SELECT * FROM tasks',
    ...(where === 'all' ? [] : ['WHERE completed = ' + where]),
    'ORDER BY id ' + order + ' LIMIT ' + limit + ';',
  ];
  function change(patch: Partial<SqlControls>) {
    update({ controls: { ...answer.controls, ...patch }, adjusted: true });
  }
  return (
    <>
      <div className="ia-sql-controls">
        <SqlOptions
          label="WHERE"
          selected={where}
          options={[
            ['all', '全部'],
            ['0', 'completed = 0'],
            ['1', 'completed = 1'],
          ]}
          onSelect={(value) => change({ where: value })}
        />
        <SqlOptions
          label="ORDER BY id"
          selected={order}
          options={[
            ['ASC', '升序 ASC'],
            ['DESC', '降序 DESC'],
          ]}
          onSelect={(value) => change({ order: value })}
        />
        <SqlOptions
          label="LIMIT"
          selected={limit}
          options={[1, 2, 3, 5].map((value) => [value, String(value)])}
          onSelect={(value) => change({ limit: value })}
        />
      </div>
      <CodeSurface language="sql" lines={query} />
      <div className="ia-table-scroll" tabIndex={0} role="region" aria-label="tasks 实时结果">
        <table>
          <caption>tasks · 实时结果</caption>
          <thead>
            <tr>
              {['id', 'title', 'completed', '筛选结果'].map((header) => (
                <th key={header} scope="col">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filterRows(step.rows, where, order, limit).map((row) => (
              <tr key={row.id} data-hit={row.reason === '命中'}>
                <td>{row.id}</td>
                <td>{row.title}</td>
                <td>{Number(row.completed)}</td>
                <td>
                  <span className="ia-badge">{row.reason}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>{step.question}</h3>
      <Choices choices={step.choices} answer={answer} update={update} />
      {checked && !answer.adjusted && <p role="status">先调整查询条件，观察表格变化。</p>}
    </>
  );
}

export function VisualFlowStep({ step, ...props }: Props<Flow>) {
  if (step.template === 'http-pipeline') return <HttpPipeline step={step} {...props} />;
  return <SqlFilter step={step} {...props} />;
}
