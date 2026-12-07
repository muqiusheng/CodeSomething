import {useState} from 'react';
import {errorMessage} from '../school-api';
import type {RubricPoint} from './exam-api';

export function RubricForm({rubric,onSubmit,disabled}:{
  rubric:RubricPoint[]; onSubmit:(selection:number[])=>Promise<void>; disabled?:boolean;
}) {
  const [selection,setSelection] = useState<number[]>([]);
  const [pending,setPending] = useState(false);
  const [error,setError] = useState('');
  const score = selection.reduce((sum,index)=>sum+rubric[index].points,0);
  async function submit() {
    setError('');
    setPending(true);
    try {await onSubmit(selection);}
    catch (error) {setError(errorMessage(error));}
    finally {setPending(false);}
  }
  return <fieldset className="exam-rubric exam-screen" disabled={pending||disabled}>
    <legend>对照参考答案勾选采分点自评</legend>
    {rubric.map((point,index)=><label key={index}>
      <input className="checkbox checkbox-sm" type="checkbox" checked={selection.includes(index)}
        onChange={event=>setSelection(previous=>event.target.checked ? [...previous,index] : previous.filter(value=>value!==index))}/>
      <span>{point.label}（{point.points} 分）</span>
    </label>)}
    <div className="exam-actions"><button className="button primary" type="button" onClick={()=>void submit()}>
      {pending?'正在保存…':'确认自评 · '+score+' 分'}
    </button></div>
    {error && <p className="note" role="alert">{error}</p>}
  </fieldset>;
}
