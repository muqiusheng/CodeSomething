import { useReducer, useState, type FormEvent } from 'react';
import { ArrowDown, Braces, Database, Globe2, RefreshCw } from 'lucide-react';
import { tokenize, type Language } from '../learning/interactive/steps/syntax';
import { demoTasks, runDemo, type DemoAction } from './website-demo';

function HighlightedCode({ lines, language, active }: { lines: string[]; language: Language; active?: number }) {
  return (
    <pre className="lens-code" translate="no"><code>{lines.map((line, index) => (
      <span key={index} className="lens-code-line" data-hit={index === active}>
        {index === active && <span className="sr-only">执行行 </span>}
        {tokenize(line, language).map((token, part) => (
          <span key={part} data-token={token.kind}>{token.text}</span>
        ))}
      </span>
    ))}</code></pre>
  );
}

export function WebsiteLens({compact=false}:{compact?:boolean}={}) {
  const [trace, dispatch] = useReducer((previous: ReturnType<typeof runDemo>, action: Parameters<typeof runDemo>[1]) =>
    runDemo(previous.rows, action), undefined, () => runDemo(demoTasks, { type: 'list' }));
  const [title, setTitle] = useState('');
  const [error, setError] = useState(false);
  function show(action:DemoAction) {
    setError(false);
    dispatch(action);
  }
  const message = trace.type === 'missing' ? '找不到该任务 · 404'
    : trace.type === 'add' ? '已添加任务' : trace.type === 'toggle' ? '已更新任务状态' : '已读取 ' + trace.rows.length + ' 条任务';

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!title.trim()) {
      setError(true);
      event.currentTarget.querySelector('input')?.focus();
      return;
    }
    show({ type: 'add', title });
    setTitle('');
  }

  return (
    <section className="website-lens" aria-labelledby={compact?undefined:"website-lens-title"}>
      {!compact&&<div className="lens-heading">
        <h2 id="website-lens-title">网站透视镜</h2>
        <p>内置演示 · 30 秒看懂网站怎么跑</p>
      </div>}
      <div className="lens-layout">
        <section className="lens-browser" aria-label="待办网站演示">
          <div className="lens-browser-bar">
            <button type="button" className="button secondary lens-refresh" onClick={() => show({ type: 'list' })}>
              <RefreshCw size={16} aria-hidden="true" /><span>刷新列表</span>
            </button>
            <code translate="no"><span className="sr-only">模拟浏览器地址 </span>todo.example/tasks</code>
          </div>
          <div className="lens-site">
            <h3>我的待办网站</h3>
            <form className="lens-add" onSubmit={add}>
              <label htmlFor="lens-task-title">新任务标题</label>
              <div className="lens-add-controls">
                <input className="input" id="lens-task-title" name="task-title" autoComplete="off" value={title} maxLength={80} placeholder="例如：学 Java"
                  aria-invalid={error || undefined} aria-describedby={error ? 'lens-title-error' : undefined}
                  onChange={event => { setTitle(event.target.value); setError(false); }} />
                <button className="button primary" type="submit">添加任务</button>
              </div>
              {error && <p id="lens-title-error" role="alert">请先写一个任务标题。</p>}
            </form>
            <ul className="lens-task-list" aria-label="待办列表">
              {trace.rows.map(task => (
                <li key={task.id}>
                  <label>
                    <input type="checkbox" checked={task.completed} onChange={() => show({ type: 'toggle', id: task.id })} />
                    <span>{task.title}</span>
                  </label>
                </li>
              ))}
            </ul>
            <button type="button" className="button secondary lens-missing" onClick={() => show({ type: 'missing' })}>
              试试找 99 号任务
            </button>
            {!error && <p className="lens-feedback" role="status" data-error={trace.status === 404}>{message}</p>}
            <p className="lens-demo-scope">在此页模拟请求和存表，数据只留在本次演示中。</p>
          </div>
        </section>
        <ol className="lens-trace" aria-label="本次操作的数据流">
          <li className="lens-layer">
            <h3><Globe2 size={17} aria-hidden="true" /> 浏览器发出的请求 <span>门面</span></h3>
            {error?<p role="status">浏览器提前拦下了空输入，请求没发给 Java。</p>:<><div className="lens-request">
              <code translate="no"><strong>{trace.method}</strong> {trace.path}</code>
              <span className="lens-response-code" data-error={trace.status === 404}>响应 {trace.status}</span>
            </div>
            <div className="lens-request-body">{trace.body
              ? <><span>请求体：</span><code>{JSON.stringify(trace.body)}</code></> : <span>请求体：无</span>}</div>
            <p>{trace.explanation}</p></>}
          </li>
          <li className="lens-layer">
            <ArrowDown className="lens-flow-arrow" size={14} aria-hidden="true" />
            <h3><Braces size={17} aria-hidden="true" /> Java 执行的代码 <span>大脑</span></h3>
            {error?<p>Java 没有执行代码。</p>:<HighlightedCode language="java" lines={trace.java} active={trace.line} />}
          </li>
          <li className="lens-layer">
            <ArrowDown className="lens-flow-arrow" size={14} aria-hidden="true" />
            <h3><Database size={17} aria-hidden="true" /> 数据库里的任务 <span>永久记忆</span></h3>
            {error?<p>这次没有执行 SQL，任务保持原样。</p>:<HighlightedCode language="sql" lines={trace.sql.split('\n')} />}
            {!error&&trace.parameters&&<p className="lens-parameters">SQL 参数 <code>{trace.parameters}</code>{(trace.type==='add'||trace.type==='toggle')&&' · 完成状态：0=未完成，1=已完成'}</p>}
            <div className="lens-table-wrap">
              <table className="lens-table">
                <caption><code translate="no">tasks</code><span>{error ? '本次未查询' : trace.status === 404 ? '查询命中 0 行' : '本次命中 ' + trace.highlighted.length + ' 行'}</span></caption>
                <thead><tr><th scope="col">编号</th><th scope="col">标题</th><th scope="col">状态</th></tr></thead>
                <tbody>{trace.rows.map(task => (
                  <tr key={task.id} data-hit={!error&&trace.highlighted.includes(task.id)}>
                    <td>{task.id}</td><td>{task.title}</td>
                    <td>{task.completed ? '已完成' : '待完成'}{!error&&trace.highlighted.includes(task.id) && <small>命中</small>}</td>
                  </tr>
                ))}</tbody>
              </table>
            </div>
          </li>
        </ol>
      </div>
    </section>
  );
}
