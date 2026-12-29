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
        'bg-surface border-1.5 rounded-[8px]',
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
            : 'text-ink';

  return (
    <Card accent={accent} className="p-5">
      <div className={`text-[16px] font-bold ${titleColorClass || defaultTitleColor}`}>
        {title}
      </div>
      <div className="mt-1.5 text-[30px] leading-[38px] font-extrabold text-ink tabular-nums">
        {value}
      </div>
      {subtitle && (
        <div className="mt-1 text-[16px] text-ink-muted font-medium">{subtitle}</div>
      )}
    </Card>
  );
};
