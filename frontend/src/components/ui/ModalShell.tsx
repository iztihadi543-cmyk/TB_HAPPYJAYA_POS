import React, { useEffect } from 'react';

export interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  titleClassName?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const ModalShell: React.FC<ModalShellProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  titleClassName = 'text-ink',
  maxWidthClass = 'max-w-[600px]',
  children,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidthClass} bg-surface border-1.5 border-line rounded-[8px] p-6 my-auto`}
      >
        <div className="mb-5">
          <h2 className={`text-[24px] font-extrabold leading-tight ${titleClassName}`}>
            {title}
          </h2>
          {subtitle && (
            <p className="mt-1 text-[16px] text-ink-muted font-medium">{subtitle}</p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
};
