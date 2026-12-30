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
  maxWidthClass = 'max-w-[560px]',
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        className={`w-full ${maxWidthClass} bg-surface border border-line rounded-xl p-5 shadow-lg my-auto`}
      >
        <div className="mb-4">
          <h2 className={`text-base font-semibold leading-snug ${titleClassName}`}>
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-[13px] text-ink-muted font-medium">{subtitle}</p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
};
