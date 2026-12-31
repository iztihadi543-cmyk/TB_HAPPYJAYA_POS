import React from 'react';

export type ButtonVariant =
  | 'primary'
  | 'success'
  | 'dark'
  | 'warning'
  | 'danger'
  | 'outline'
  | 'outline-primary'
  | 'outline-danger';

export type ButtonSize = 'xs' | 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leftIcon?: React.ReactNode;
  fullWidth?: boolean;
  isLoading?: boolean;
  loadingText?: string;
  children: React.ReactNode; // Wajib teks Bahasa Indonesia (dilarang tombol ikon saja)
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-white border border-primary hover:bg-primary-hover active:bg-primary-hover',
  success:
    'bg-success text-white border border-success hover:bg-success-hover active:bg-success-hover',
  dark:
    'bg-sidebar text-white border border-sidebar hover:bg-slate-800 active:bg-slate-800',
  warning:
    'bg-warning text-white border border-warning hover:bg-warning-hover active:bg-warning-hover',
  danger:
    'bg-danger text-white border border-danger hover:bg-danger-hover active:bg-danger-hover',
  outline:
    'bg-surface text-ink border border-slate-300 hover:bg-slate-100 active:bg-slate-200',
  'outline-primary':
    'bg-surface text-primary border border-primary hover:bg-primary-soft/50 active:bg-primary-soft',
  'outline-danger':
    'bg-surface text-danger border border-danger hover:bg-danger-soft/60 active:bg-danger-soft',
};

const sizeClasses: Record<ButtonSize, string> = {
  xs: 'min-h-[32px] h-8 px-2.5 gap-1.5 text-xs font-medium',
  sm: 'min-h-[34px] h-9 px-3 gap-2 text-[13px] font-semibold',
  md: 'min-h-[40px] h-10 px-4 gap-2 text-sm font-semibold',
  lg: 'min-h-[44px] h-[44px] px-5 gap-2 text-[15px] font-semibold',
};

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  leftIcon,
  fullWidth = false,
  isLoading = false,
  loadingText,
  disabled,
  className = '',
  type = 'button',
  children,
  ...rest
}) => {
  const isDisabled = Boolean(disabled || isLoading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={[
        'inline-flex items-center justify-center rounded-lg transition-colors select-none whitespace-nowrap',
        'focus:outline-none focus:ring-2 focus:ring-primary/25',
        sizeClasses[size],
        isDisabled
          ? 'bg-slate-200 text-slate-500 border border-slate-300 cursor-not-allowed'
          : variantClasses[variant],
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {leftIcon && <span className="shrink-0">{leftIcon}</span>}
      <span>{isLoading ? loadingText || 'Memproses...' : children}</span>
    </button>
  );
};
