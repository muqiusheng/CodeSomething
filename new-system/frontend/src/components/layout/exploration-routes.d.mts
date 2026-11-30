import type {TourKind} from '../../features/onboarding/tours';
export type WorkspaceSpace = 'explore' | 'school';
export function isExplorePath(pathname:string):boolean;
export function isSharedPersonalPath(pathname:string):boolean;
export function resolveWorkspaceSpace(pathname:string,search?:string,tabSpace?:string|null):WorkspaceSpace;
export function isTaskDestination(href:string):boolean;
export function tourForPath(pathname:string,search?:string):TourKind|null;
