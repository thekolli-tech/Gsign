import React from 'react';

export interface GlassCardProps {
  children: React.ReactNode;
  className?: string;
  elevated?: boolean;
  subtle?: boolean;
  interactive?: boolean;
  onClick?: () => void;
}

export const GlassCard: React.FC<GlassCardProps> = ({
  children,
  className = '',
  elevated = false,
  subtle = false,
  interactive = false,
  onClick,
}) => {
  const baseClass = elevated
    ? 'glass-panel-elevated'
    : subtle
      ? 'glass-surface-subtle'
      : 'glass-panel';

  const interactiveClass = interactive
    ? 'transition-all duration-200 hover:-translate-y-0.5 hover:shadow-glass cursor-pointer'
    : '';

  return (
    <div
      onClick={onClick}
      className={`rounded-2xl ${baseClass} ${interactiveClass} ${className}`.trim()}
    >
      {children}
    </div>
  );
};

export interface GlassPageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const GlassPageHeader: React.FC<GlassPageHeaderProps> = ({
  title,
  subtitle,
  icon,
  badge,
  actions,
  className = '',
}) => (
  <GlassCard
    className={`p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}
  >
    <div className="flex items-start sm:items-center gap-3.5 min-w-0">
      {icon && (
        <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-brand-500/15 to-brand-600/5 border border-brand-500/20 text-brand-600 dark:text-brand-400 flex items-center justify-center shrink-0">
          {icon}
        </div>
      )}
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-white truncate">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>}
  </GlassCard>
);

export type GlassBadgeTone = 'brand' | 'success' | 'warning' | 'danger' | 'neutral';

const BADGE_TONES: Record<GlassBadgeTone, string> = {
  brand:
    'bg-brand-500/10 text-brand-700 dark:text-brand-300 border-brand-500/20',
  success:
    'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20',
  warning:
    'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20',
  danger:
    'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20',
  neutral:
    'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/15',
};

export const GlassBadge: React.FC<{
  children: React.ReactNode;
  tone?: GlassBadgeTone;
  className?: string;
}> = ({ children, tone = 'neutral', className = '' }) => (
  <span
    className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border backdrop-blur-xs ${BADGE_TONES[tone]} ${className}`}
  >
    {children}
  </span>
);

export const GlassStatCard: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  tone?: GlassBadgeTone;
  accentColor?: string;
  onClick?: () => void;
}> = ({ label, value, hint, icon, tone = 'brand', accentColor, onClick }) => (
  <GlassCard
    interactive={Boolean(onClick)}
    onClick={onClick}
    className="p-5 flex flex-col justify-between gap-3"
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">{label}</p>
        <p className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white mt-1.5 tabular-nums">
          {value}
        </p>
        {hint && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">{hint}</p>
        )}
      </div>
      {icon && (
        <div
          className={`h-8 w-8 rounded-full border flex items-center justify-center shrink-0 ${BADGE_TONES[tone]}`}
        >
          {icon}
        </div>
      )}
    </div>
    <div className="h-1.5 w-full rounded-full bg-slate-200/60 dark:bg-white/10 overflow-hidden">
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{
          width: '48%',
          background: accentColor || 'linear-gradient(90deg, #8ee3ea 0%, #98a8f8 100%)',
        }}
      />
    </div>
  </GlassCard>
);

export const GlassEmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <GlassCard subtle className="p-10 text-center flex flex-col items-center justify-center gap-3">
    <div className="h-12 w-12 rounded-2xl bg-brand-500/10 border border-brand-500/20 text-brand-600 dark:text-brand-400 flex items-center justify-center">
      {icon}
    </div>
    <div className="max-w-sm space-y-1">
      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h3>
      <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{description}</p>
    </div>
    {action && <div className="pt-1">{action}</div>}
  </GlassCard>
);
