import React, { useEffect, useState } from 'react';
import { downloadCsvFromApi, getApiErrorMessage } from '../../services/api';
import { ModalShell } from '../ui/ModalShell';
import { Button } from '../ui/Button';

export interface ActiveProductExportFilters {
  search?: string;
  category_id?: number | 'ALL';
  status_stok?: string;
  low_stock?: boolean;
}

export interface ExportProductsCsvModalProps {
  isOpen: boolean;
  onClose: () => void;
  totalAllCount: number;
  filteredCount: number;
  activeFilters: ActiveProductExportFilters;
  onExported?: (message: string) => void;
}

function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const INCLUDED_COLUMNS = [
  'No',
  'Nama Barang',
  'Kategori',
  'Merek',
  'Satuan Dasar',
  'Stok Saat Ini',
  'Stok Minimum',
  'Harga Eceran (Rp)',
  'Harga Reseller (Rp)',
  'Min Qty Reseller',
];

/**
 * Modal Ekspor Daftar Barang ke CSV (`10 Ekspor CSV.jpg`):
 * Mengunduh langsung dari `GET /api/products/export` ber-UTF-8 BOM (\uFEFF).
 */
export const ExportProductsCsvModal: React.FC<ExportProductsCsvModalProps> = ({
  isOpen,
  onClose,
  totalAllCount,
  filteredCount,
  activeFilters,
  onExported,
}) => {
  const [scope, setScope] = useState<'all' | 'filtered'>('filtered');
  const [filename, setFilename] = useState<string>('');
  const [isDownloading, setIsDownloading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasActiveFilter = Boolean(
    activeFilters.search?.trim() ||
      (activeFilters.category_id && activeFilters.category_id !== 'ALL') ||
      (activeFilters.status_stok && activeFilters.status_stok !== 'ALL') ||
      activeFilters.low_stock
  );

  useEffect(() => {
    if (isOpen) {
      setScope(hasActiveFilter ? 'filtered' : 'all');
      setFilename(`daftar-barang-tb-happy-jaya-${getTodayYmd()}.csv`);
      setErrorMsg(null);
    }
  }, [isOpen, hasActiveFilter]);

  const handleDownload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDownloading) return;
    setErrorMsg(null);
    setIsDownloading(true);

    try {
      const params: Record<string, string | number | boolean | undefined> = {};
      if (scope === 'filtered') {
        if (activeFilters.search?.trim()) params.search = activeFilters.search.trim();
        if (activeFilters.category_id && activeFilters.category_id !== 'ALL') {
          params.category_id = activeFilters.category_id;
        }
        if (activeFilters.low_stock) {
          params.low_stock = true;
        } else if (activeFilters.status_stok && activeFilters.status_stok !== 'ALL') {
          params.status_stok = activeFilters.status_stok;
        }
      }

      const safeFilename =
        filename.trim() || `daftar-barang-tb-happy-jaya-${getTodayYmd()}.csv`;
      await downloadCsvFromApi('/products/export', params, safeFilename);
      onExported?.(`File CSV "${safeFilename}" berhasil diunduh.`);
      onClose();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal mengekspor daftar barang ke CSV.'));
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={isDownloading ? () => {} : onClose}
      title="Ekspor daftar barang"
      maxWidthClass="max-w-[580px]"
    >
      <form onSubmit={handleDownload} className="space-y-4">
        <div>
          <label className="hj-label">Data yang diekspor</label>
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setScope('all')}
              disabled={isDownloading}
              className={[
                'h-10 px-3.5 rounded-lg border text-sm font-bold transition-colors',
                scope === 'all'
                  ? 'bg-primary text-white border-primary'
                  : 'bg-surface text-ink border-line hover:border-primary',
              ].join(' ')}
            >
              Semua barang ({totalAllCount})
            </button>
            <button
              type="button"
              onClick={() => setScope('filtered')}
              disabled={isDownloading}
              className={[
                'h-10 px-3.5 rounded-lg border text-sm font-bold transition-colors',
                scope === 'filtered'
                  ? 'bg-primary text-white border-primary'
                  : 'bg-surface text-ink border-line hover:border-primary',
              ].join(' ')}
            >
              Yang ditampilkan ({filteredCount})
            </button>
          </div>
        </div>

        <div>
          <div className="hj-label">Kolom yang disertakan (UTF-8 BOM)</div>
          <div className="grid grid-cols-2 gap-y-2 gap-x-4 bg-canvas border border-line rounded-xl p-4">
            {INCLUDED_COLUMNS.map((col) => (
              <div
                key={col}
                className="flex items-center gap-2.5 text-sm font-medium text-ink"
              >
                <span className="w-5 h-5 rounded-[4px] bg-primary text-white text-[14px] font-bold inline-flex items-center justify-center shrink-0">
                  ✓
                </span>
                <span>{col}</span>
              </div>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="export-csv-filename" className="hj-label">
            Nama file
          </label>
          <input
            id="export-csv-filename"
            type="text"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            className="hj-input"
            disabled={isDownloading}
          />
        </div>

        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-danger-ink">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            size="lg"
            fullWidth
            onClick={onClose}
            disabled={isDownloading}
          >
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isDownloading}
            loadingText="Mengunduh CSV..."
          >
            Simpan File CSV
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
