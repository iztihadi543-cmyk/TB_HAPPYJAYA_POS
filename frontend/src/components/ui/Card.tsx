import React from 'react';

export interface CardProps {
  children: React.ReactNode;
  className?: string;
  accent?: 'none' | 'success' | 'warning' | 'danger' | 'primary';
}

const accentBorderClasses: Record<NonNullable<CardProps['accent']>, string> = {
  none: 'border-line',
  success: 'border-success',
  warning: 'border-warning',
  danger: 'border-danger',
  primary: 'border-primary',
};

export const Card: React.FC<CardProps> = ({
  children,
  className = '',
  accent = 'none',
}) => {
  return (
    <div
      className={[
        'bg-surface border rounded-xl shadow-sm',
        accentBorderClasses[accent],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </div>
  );
};

export interface SummaryStatCardProps {
  title: string;
  value: string;
  subtitle?: string;
  accent?: CardProps['accent'];
  titleColorClass?: string;
}

export const SummaryStatCard: React.FC<SummaryStatCardProps> = ({
  title,
  value,
  subtitle,
  accent = 'none',
  titleColorClass,
}) => {
  const defaultTitleColor =
    accent === 'success'
      ? 'text-success'
      : accent === 'warning'
        ? 'text-warning'
        : accent === 'danger'
          ? 'text-danger'
          : accent === 'primary'
            ? 'text-primary'
            : 'text-slate-600';

  return (
    <Card accent={accent} className="p-4 h-full flex flex-col justify-start">
      <div className={`text-sm font-medium ${titleColorClass || defaultTitleColor}`}>
        {title}
      </div>
      <div className="mt-1 text-xl leading-tight font-bold text-ink tabular-nums">
        {value}
      </div>
      {subtitle && (
        <div className="mt-0.5 text-xs text-slate-500 font-normal">
          {subtitle}
        </div>
      )}
    </Card>
  );
};
