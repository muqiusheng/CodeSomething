import type {Step} from './types';
import type {Props} from './steps/shared';
import {CodeAnatomyStep} from './steps/CodeAnatomyStep';
import {VisualFlowStep} from './steps/VisualFlowStep';
import {PredictOutputStep} from './steps/PredictOutputStep';
import {SpotBugStep} from './steps/SpotBugStep';
import {CodeFillBlankStep} from './steps/CodeFillBlankStep';
import {ParsonsOrderStep} from './steps/ParsonsOrderStep';
export function StepExercise({step,...props}:Props<Step>){
 switch(step.kind){
 case 'anatomy':return <CodeAnatomyStep step={step} {...props}/>;
 case 'flow':return <VisualFlowStep step={step} {...props}/>;
 case 'predict':return <PredictOutputStep step={step} {...props}/>;
 case 'bug':return <SpotBugStep step={step} {...props}/>;
 case 'fill':return <CodeFillBlankStep step={step} {...props}/>;
 case 'parsons':return <ParsonsOrderStep step={step} {...props}/>;
 }
}
