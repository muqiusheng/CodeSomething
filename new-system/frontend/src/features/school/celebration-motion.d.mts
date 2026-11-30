type Particle={x:number;vx:number;vy:number;size:number;angle:number;spin:number;flip:number;delay:number};
export function celebrationBurst(width:number,height:number,preview:boolean,random?:()=>number):{
  gravity:number;drag:number;particles:Particle[];
};
