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

export type ButtonSize = 'md' | 'lg';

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
    'bg-primary text-white border-1.5 border-primary hover:bg-primary-hover active:bg-primary-hover',
  success:
    'bg-success text-white border-1.5 border-success hover:bg-success-hover active:bg-success-hover',
  dark:
    'bg-sidebar text-white border-1.5 border-sidebar hover:bg-slate-800 active:bg-slate-800',
  warning:
    'bg-warning text-white border-1.5 border-warning hover:bg-warning-hover active:bg-warning-hover',
  danger:
    'bg-danger text-white border-1.5 border-danger hover:bg-danger-hover active:bg-danger-hover',
  outline:
    'bg-surface text-ink border-1.5 border-ink hover:bg-slate-100 active:bg-slate-200',
  'outline-primary':
    'bg-surface text-primary border-1.5 border-primary hover:bg-primary-soft/50 active:bg-primary-soft',
  'outline-danger':
    'bg-surface text-danger border-1.5 border-danger hover:bg-danger-soft/60 active:bg-danger-soft',
};

const sizeClasses: Record<ButtonSize, string> = {
  md: 'min-h-[48px] h-[50px] px-5 text-[17px]',
  lg: 'min-h-[54px] h-[56px] px-6 text-[18px]',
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
        'inline-flex items-center justify-center gap-2.5 rounded-[8px] font-bold transition-colors select-none',
        'focus:outline-none focus:ring-2 focus:ring-primary/30',
        sizeClasses[size],
        isDisabled
          ? 'bg-slate-200 text-slate-500 border-1.5 border-slate-300 cursor-not-allowed'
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
