import React, { useEffect, useState } from 'react';
import { ModalShell } from './ui/ModalShell';
import { Button } from './ui/Button';

export interface ConfirmDangerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void | Promise<void>;
  title: string;
  subtitle?: string;
  warningSummary: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /**
   * Wajib isi alasan secara default (Void, Retur, Opname, Hapus sensitif).
   * Tanpa verifikasi PIN Admin sesuai aturan 1 Aktor.
   */
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  presetReasons?: string[];
  isLoading?: boolean;
  errorMessage?: string | null;
}

export const ConfirmDangerModal: React.FC<ConfirmDangerModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  title,
  subtitle = 'Periksa informasi berikut sebelum melanjutkan. Tindakan ini tercatat di log aktivitas.',
  warningSummary,
  confirmLabel = 'Konfirmasi',
  cancelLabel = 'Batal',
  requireReason = true,
  reasonLabel = 'Alasan (wajib)',
  reasonPlaceholder = 'Tulis alasan tindakan ini...',
  presetReasons = [],
  isLoading = false,
  errorMessage = null,
}) => {
  const [selectedPreset, setSelectedPreset] = useState<string>('');
  const [customReason, setCustomReason] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setSelectedPreset('');
      setCustomReason('');
    }
  }, [isOpen]);

  const effectiveReason =
    presetReasons.length > 0
      ? selectedPreset === '__LAINNYA__'
        ? customReason.trim()
        : selectedPreset.trim()
      : customReason.trim();

  const canConfirm = !requireReason || effectiveReason.length > 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm || isLoading) return;
    await onConfirm(effectiveReason);
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={isLoading ? () => {} : onClose}
      title={title}
      subtitle={subtitle}
      titleClassName="text-danger"
      maxWidthClass="max-w-[560px]"
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="bg-danger-soft border-1.5 border-danger-border rounded-[8px] p-4 text-[16px] font-medium text-danger-ink leading-relaxed">
          {warningSummary}
        </div>

        {requireReason && (
          <div>
            <label className="hj-label">{reasonLabel}</label>
            {presetReasons.length > 0 ? (
              <div className="space-y-3">
                <select
                  value={selectedPreset}
                  onChange={(e) => setSelectedPreset(e.target.value)}
                  className="hj-select"
                  disabled={isLoading}
                >
                  <option value="">Pilih alasan...</option>
                  {presetReasons.map((preset) => (
                    <option key={preset} value={preset}>
                      {preset}
                    </option>
                  ))}
                  <option value="__LAINNYA__">Alasan lainnya (ketik manual)...</option>
                </select>

                {selectedPreset === '__LAINNYA__' && (
                  <input
                    type="text"
                    value={customReason}
                    onChange={(e) => setCustomReason(e.target.value)}
                    placeholder={reasonPlaceholder}
                    className="hj-input"
                    autoFocus
                    disabled={isLoading}
                  />
                )}
              </div>
            ) : (
              <input
                type="text"
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder={reasonPlaceholder}
                className="hj-input"
                autoFocus
                disabled={isLoading}
              />
            )}
          </div>
        )}

        {errorMessage && (
          <div className="bg-danger-soft border-1.5 border-danger rounded-[8px] px-4 py-3 text-[16px] font-semibold text-danger-ink">
            {errorMessage}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isLoading}
          >
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            variant="danger"
            disabled={!canConfirm || isLoading}
            isLoading={isLoading}
          >
            {confirmLabel}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
