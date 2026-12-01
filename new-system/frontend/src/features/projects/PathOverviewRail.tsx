import { Check, Circle } from 'lucide-react';
import { pathStages } from './path-stages';

export type StageOverviewState = {
  doneCount: number;
  totalCount: number;
  status: 'complete' | 'active' | 'upcoming';
  summaryText: string;
};

type CapabilityItem = {
  title: string;
  detail?: string;
  state: string;
};

type PathOverviewRailProps = {
  stageStates: StageOverviewState[];
  capabilities: CapabilityItem[];
  capabilityLabels: string[];
  litCount: number;
};

/**
 * 顶部三阶段全景路线条与能力明细折叠栏，帮助学员一眼看清完整学习全貌与当前所处位置。
 */
export function PathOverviewRail({
  stageStates,
  capabilities,
  capabilityLabels,
  litCount,
}: PathOverviewRailProps) {
  return (
    <div className="website-roadmap" aria-label="建站路线全景">
      <div className="website-roadmap-head">
        <span className="website-roadmap-kicker">全貌路线图 · 3 步做出完整网站</span>
        <span className="website-start-meter">
          已点亮建站能力 {litCount} / {capabilities.length}
        </span>
      </div>

      <ol className="website-roadmap-track" role="list">
        {pathStages.map((stage, index) => {
          const info = stageStates[index];
          return (
            <li
              key={stage.id}
              className="website-roadmap-step"
              data-stage={index + 1}
              data-state={info?.status ?? 'upcoming'}
            >
              <a className="website-roadmap-node" href={'#website-stage-section-' + (index + 1)}>
                <div className="website-roadmap-node-top">
                  <span className="website-roadmap-badge" aria-hidden="true">
                    {info?.status === 'complete' ? <Check size={14} /> : `0${index + 1}`}
                  </span>
                  <span className="website-roadmap-count">{info?.summaryText}</span>
                </div>
                <strong className="website-roadmap-title">{stage.shortTitle}</strong>
                <span className="website-roadmap-outcome">{stage.outcome}</span>
              </a>
            </li>
          );
        })}
      </ol>

      <div className="website-roadmap-footer">
        <progress
          className="website-progress-bar"
          max={capabilities.length}
          value={litCount}
          aria-label="建站能力整体进度"
        />
        <details className="website-evidence">
          <summary>
            查看建站能力明细（{litCount} / {capabilities.length} 已点亮）
          </summary>
          <ul className="website-milestones" aria-label="建站能力记录">
            {capabilities.map(({ title, detail, state }, index) => (
              <li
                key={title}
                data-state={state}
                title={detail ? `${title} · ${detail}` : title}
              >
                {state === '已点亮' ? (
                  <Check size={14} aria-hidden="true" />
                ) : (
                  <Circle size={13} aria-hidden="true" />
                )}
                <span>{capabilityLabels[index]}</span>
                <small>{state}</small>
                {detail && <span className="sr-only">{detail}</span>}
              </li>
            ))}
          </ul>
        </details>
      </div>
    </div>
  );
}
