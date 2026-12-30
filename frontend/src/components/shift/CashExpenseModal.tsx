import React, { useEffect, useState } from 'react';
import type { CashierShift } from '../../types';
import { useShiftStore } from '../../stores/useShiftStore';
import {
  formatJam,
  formatRibuanInput,
  formatRupiah,
  parseRupiahInput,
} from '../../utils/format';
import { ModalShell } from '../ui/ModalShell';
import { Button } from '../ui/Button';
import { ImageUploadBox } from '../ImageUploadBox';

const EXPENSE_CATEGORIES = [
  'Operasional toko',
  'Konsumsi / air minum',
  'Bensin / ongkir kurir',
  'ATK & perlengkapan',
  'Lainnya',
];

export interface CashExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeShift: CashierShift;
  onRecorded?: (message: string) => void;
}

/**
 * Modal Catat Pengeluaran Laci (`26a Modal Catat Pengeluaran Laci.jpg`):
 * Terhubung ke `POST /api/shifts/expenses` via `useShiftStore`.
 */
export const CashExpenseModal: React.FC<CashExpenseModalProps> = ({
  isOpen,
  onClose,
  activeShift,
  onRecorded,
}) => {
  const recordExpense = useShiftStore((s) => s.recordExpense);

  const [nominalStr, setNominalStr] = useState('');
  const [kategori, setKategori] = useState(EXPENSE_CATEGORIES[0]);
  const [alasan, setAlasan] = useState('');
  const [buktiFile, setBuktiFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNominalStr('');
      setKategori(EXPENSE_CATEGORIES[0]);
      setAlasan('');
      setBuktiFile(null);
      setErrorMsg(null);
    }
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const nominal = parseRupiahInput(nominalStr);
    if (nominal <= 0) {
      setErrorMsg('Jumlah pengeluaran harus lebih dari Rp 0.');
      return;
    }
    if (!alasan.trim()) {
      setErrorMsg('Alasan pengeluaran laci wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      await recordExpense({
        nominal,
        alasan: alasan.trim(),
        kategori,
        buktiFile,
      });
      onRecorded?.(
        `Pengeluaran laci sebesar ${formatRupiah(nominal)} berhasil dicatat.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal mencatat pengeluaran laci.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Catat pengeluaran laci"
      maxWidthClass="max-w-[600px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-primary-soft border border-blue-200 rounded-xl px-4 py-3 text-sm font-medium text-ink tabular-nums">
          Shift aktif sejak {formatJam(activeShift.waktu_buka)} · Target uang laci saat
          ini {formatRupiah(activeShift.target_uang_laci)}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="expense-nominal" className="hj-label">
              Jumlah pengeluaran (Rp)
            </label>
            <input
              id="expense-nominal"
              type="text"
              inputMode="numeric"
              value={nominalStr}
              onChange={(e) =>
                setNominalStr(
                  e.target.value.trim() ? formatRibuanInput(e.target.value) : ''
                )
              }
              placeholder="0"
              className="hj-input tabular-nums"
              autoFocus
              disabled={isSubmitting}
            />
          </div>

          <div>
            <label htmlFor="expense-kategori" className="hj-label">
              Kategori
            </label>
            <select
              id="expense-kategori"
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
              className="hj-select"
              disabled={isSubmitting}
            >
              {EXPENSE_CATEGORIES.map((kat) => (
                <option key={kat} value={kat}>
                  {kat}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="expense-alasan" className="hj-label">
            Alasan (wajib)
          </label>
          <input
            id="expense-alasan"
            type="text"
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            placeholder="Contoh: Beli perlengkapan kebersihan"
            className="hj-input"
            disabled={isSubmitting}
          />
        </div>

        <ImageUploadBox
          buttonLabel="Unggah Bukti"
          helperText="Opsional"
          selectedFile={buktiFile}
          onSelectFile={setBuktiFile}
        />

        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-danger-ink">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSubmitting}
          >
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            loadingText="Menyimpan..."
          >
            Simpan Pengeluaran
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
