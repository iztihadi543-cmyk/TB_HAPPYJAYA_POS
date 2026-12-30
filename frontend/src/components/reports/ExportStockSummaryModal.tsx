import React, { useEffect, useState } from 'react';
import { downloadCsvFromApi, getApiErrorMessage } from '../../services/api';
import { Button } from '../ui/Button';
import { ModalShell } from '../ui/ModalShell';

export interface ExportStockSummaryModalProps {
  isOpen: boolean;
  onClose: () => void;
  startDate: string;
  endDate: string;
  periodLabel: string;
  search: string;
  onlyMoved: boolean;
  onExported: (message: string) => void;
}

/**
 * Modal Ekspor Rekap Barang Masuk & Keluar (`GET /api/reports/stock-summary/export`, UTF-8 BOM).
 */
export const ExportStockSummaryModal: React.FC<ExportStockSummaryModalProps> = ({
  isOpen,
  onClose,
  startDate,
  endDate,
  periodLabel,
  search,
  onlyMoved,
  onExported,
}) => {
  const [filename, setFilename] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const effectiveEnd = endDate || startDate;
    const suffix =
      startDate === effectiveEnd ? startDate : `${startDate}_sd_${effectiveEnd}`;
    setFilename(`rekap-barang-${suffix}.csv`);
    setErrorMsg(null);
  }, [isOpen, startDate, endDate]);

  const handleExport = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = filename.trim();
    if (!cleanedName) {
      setErrorMsg('Nama file wajib diisi.');
      return;
    }

    const finalFilename = cleanedName.toLowerCase().endsWith('.csv')
      ? cleanedName
      : `${cleanedName}.csv`;

    setIsExporting(true);
    setErrorMsg(null);
    try {
      await downloadCsvFromApi(
        '/reports/stock-summary/export',
        {
          start_date: startDate,
          end_date: endDate || startDate,
          search: search || undefined,
          only_moved: onlyMoved ? true : undefined,
        },
        finalFilename
      );
      onExported(`File "${finalFilename}" berhasil diunduh.`);
      onClose();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal mengekspor rekap barang ke CSV.'));
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={isExporting ? () => {} : onClose}
      title="Ekspor Rekap Barang (CSV)"
      maxWidthClass="max-w-[500px]"
    >
      <form onSubmit={handleExport} className="space-y-4">
        <div className="bg-primary-soft border border-blue-200 rounded-lg px-3.5 py-2.5 text-[13px] text-ink leading-relaxed">
          <div className="font-semibold">
            Periode: {periodLabel}
            {onlyMoved ? ' · Hanya yang bergerak' : ''}
            {search ? ` · Cari: "${search}"` : ''}
          </div>
          <div className="text-ink-muted mt-0.5">
            Kolom: No, Nama Barang, Kategori, Satuan, Total Masuk, Total Keluar,
            Selisih Periode, Stok Sekarang.
          </div>
        </div>

        <div>
          <label className="hj-label" htmlFor="export-stock-filename">
            Nama file
          </label>
          <input
            id="export-stock-filename"
            type="text"
            className="hj-input"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            disabled={isExporting}
          />
        </div>

        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-lg px-3.5 py-2.5 text-[13px] font-semibold text-danger-ink">
            {errorMsg}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isExporting}
          >
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isExporting}
            loadingText="Mengunduh..."
          >
            Unduh CSV
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
