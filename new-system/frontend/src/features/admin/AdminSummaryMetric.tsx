import type {LucideIcon} from 'lucide-react';
import type {ReactNode} from 'react';
import {Link} from 'react-router-dom';

export type KpiTone = 'primary' | 'success' | 'info' | 'warning' | 'error';

export type KpiCardProps = {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon: LucideIcon;
  tone?: KpiTone;
  badge?: ReactNode;
  ratio?: number | null;
  to?: string;
  onClick?: () => void;
  active?: boolean;
};

export function AdminKpiCard({
  label,
  value,
  hint,
  icon: Icon,
  tone = 'primary',
  badge,
  ratio,
  to,
  onClick,
  active,
}: KpiCardProps) {
  const percent = ratio != null && Number.isFinite(ratio) ? Math.min(100, Math.max(0, ratio * 100)) : null;
  const content = (
    <>
      <div className="admin-kpi-v2-head">
        <span className="admin-kpi-v2-label">{label}</span>
        <span className="admin-kpi-v2-icon" data-tone={tone}>
          <Icon size={16} aria-hidden="true"/>
        </span>
      </div>
      <div className="admin-kpi-v2-main">
        <strong className="admin-kpi-v2-value">{value}</strong>
        {badge && <span className="admin-kpi-v2-badge" data-tone={tone}>{badge}</span>}
      </div>
      {percent !== null && (
        <div className="admin-kpi-v2-bar" aria-hidden="true">
          <span data-tone={tone} style={{width: `${percent}%`}}/>
        </div>
      )}
      {hint && <p className="admin-kpi-v2-hint">{hint}</p>}
    </>
  );

  if (to) {
    return (
      <Link className="admin-kpi-v2 admin-kpi-v2-interactive" data-tone={tone} to={to}>
        {content}
      </Link>
    );
  }
  if (onClick) {
    return (
      <button
        type="button"
        className="admin-kpi-v2 admin-kpi-v2-interactive"
        data-tone={tone}
        data-active={active || undefined}
        aria-pressed={active}
        onClick={onClick}
      >
        {content}
      </button>
    );
  }
  return (
    <div className="admin-kpi-v2" data-tone={tone}>
      {content}
    </div>
  );
}

export function AdminSummaryMetric(props: KpiCardProps) {
  return <AdminKpiCard {...props}/>;
}
