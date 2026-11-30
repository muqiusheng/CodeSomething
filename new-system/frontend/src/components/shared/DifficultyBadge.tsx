const levels={入门:1,基础:2,进阶:3,实战:4,综合:4} as const;
export type Difficulty=keyof typeof levels;

export function DifficultyBadge({level,to}:{level:Difficulty;to?:Difficulty}) {
  const start=levels[level];
  const end=to?levels[to]:start;
  return <span className="difficulty-badge">
    <span className="difficulty-steps" aria-hidden="true">
      {[1,2,3,4].map(step=><i key={step} data-fill={step<=start?'full':step<=end?'range':undefined}/>)}
    </span>
    {to?level+' → '+to:level}
  </span>;
}
