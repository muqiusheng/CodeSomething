export type ClinicLocation = {path:string; line:number};
export type Diagnosis = {id:string; reason:string; actions:string[]; location?:ClinicLocation};
export function diagnoseSql(raw:string, code?:number):Diagnosis|null;
export function diagnoseJava(input?:{log?:string; failedResponses?:string[]; sourcePaths?:string[]; compile?:boolean}):Diagnosis|null;
