import {useId} from 'react';
import {diagnoseSql, type Diagnosis} from './error-clinic.mjs';
import '../../styles/error-clinic.css';

export function ErrorClinic({diagnosis, location, raw}: {
  diagnosis: Diagnosis;
  location?: {label: string; onClick?: () => void};
  raw?: string;
}) {
  const title = useId();
  return <section className="error-clinic" aria-labelledby={title}>
    <strong id={title}>高频报错大白话诊所</strong>
    <p>{diagnosis.reason}</p>
    <ul>{diagnosis.actions.map(action => <li key={action}>{action}</li>)}</ul>
    {location && (location.onClick
      ? <button type="button" onClick={location.onClick}>定位到 {location.label}</button>
      : <p>{location.label}</p>)}
    {raw && <details><summary>MySQL 原始报错</summary><pre>{raw}</pre></details>}
  </section>;
}

export function SqlErrorFeedback({raw, code, line, advice}: {
  raw: string;
  code?: number;
  line?: number;
  advice?: string;
}) {
  const diagnosis = diagnoseSql(raw, code);
  const label = line && line > 0 ? 'SQL 第 ' + line + ' 行' : undefined;
  return <div role="alert">
    {diagnosis ? <ErrorClinic diagnosis={diagnosis} location={label ? {label} : undefined} raw={raw}/>
      : <div className="error-clinic">
        <strong>{label || 'SQL 执行出错'}</strong>
        {advice && <p>{advice}</p>}
        {raw && <details><summary>MySQL 原始报错</summary><pre>{raw}</pre></details>}
      </div>}
  </div>;
}
