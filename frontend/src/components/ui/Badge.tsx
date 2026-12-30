import React from 'react';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'primary' | 'neutral';

export interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const badgeStyles: Record<BadgeVariant, string> = {
  success: 'bg-success text-white',
  warning: 'bg-warning text-white',
  danger: 'bg-danger text-white',
  primary: 'bg-primary text-white',
  neutral: 'bg-slate-600 text-white',
};

export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  children,
  className = '',
}) => {
  return (
    <span
      className={[
        'inline-flex items-center justify-center px-2.5 py-0.5 rounded-md text-xs font-semibold leading-snug whitespace-nowrap',
        badgeStyles[variant],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </span>
  );
};
