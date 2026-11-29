import type {Step, Bug, Fill, Predict, SqlControls} from './types.ts';
import {gradeFill,gradeOrder} from './engine.ts';

export type QuizStep = Predict | Bug | Fill;
export type Answer = {
 choice:string; line:number; values:string[]; order:string[]; seen:string[];
 controls:SqlControls; adjusted:boolean;
};
export const emptyAnswer=():Answer=>({choice:'',line:0,values:[],order:[],seen:[],
 controls:{where:'all',order:'ASC',limit:5},adjusted:false});

export function serializeAnswer(step:QuizStep, answer:Answer) {
 if(step.kind==='bug') return answer.line+':'+answer.choice;
 if(step.kind==='fill') return answer.values[0] ?? '';
 return answer.choice;
}
export function checkAnswer(step:Step,a:Answer) {
 switch(step.kind){
 case 'anatomy': return step.lines.every(l=>!l.hotspot||a.seen.includes(l.hotspot.id));
 case 'parsons': return gradeOrder(step,a.order).correct;
 case 'fill': return gradeFill(step,a.values).correct;
 case 'bug': return step.line===a.line && a.choice===step.answer;
 case 'predict': return a.choice===step.answer;
 case 'flow': return step.template==='http-pipeline'?step.required.every(id=>a.seen.includes(id)):a.adjusted&&a.choice===step.answer;
 }
}
export function ready(step:QuizStep,a:Answer){
 return step.kind==='fill'?step.slots.every((_,i)=>a.values[i]?.trim()):
 Boolean(a.choice)&&(step.kind!=='bug'||a.line>0);
}
