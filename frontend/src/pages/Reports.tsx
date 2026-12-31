import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  CreditCard,
  Download,
  Printer,
  Receipt,
  Search,
  Store,
  User,
  Wallet,
  XCircle,
} from 'lucide-react';
import { api, downloadCsvFromApi, getApiErrorMessage } from '../services/api';
import type {
  ApiResponse,
  CashierShift,
  PaginationMeta,
  PaymentMethod,
  SalesSummaryReportData,
  ShiftReportListData,
  StockMovementItem,
  StockSummaryReportData,
  StockSummaryReportItem,
  Transaction,
} from '../types';
import {
  formatDecimal,
  formatJam,
  formatQtyUnit,
  formatRupiah,
  formatTanggalIndo,
} from '../utils/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, SummaryStatCard } from '../components/ui/Card';
import { ConfirmDangerModal } from '../components/ConfirmDangerModal';
import { ReprintReceiptModal } from '../components/ReprintReceiptModal';
import { ExportStockSummaryModal } from '../components/reports/ExportStockSummaryModal';

type ReportTab = 'summary' | 'stock' | 'transactions' | 'shifts';
type PeriodPreset = 'today' | 'yesterday' | '7d' | 'month' | 'custom';

interface TransactionsListApiData {
  items: Transaction[];
  pagination: PaginationMeta;
}

interface MovementsApiData {
  items: StockMovementItem[];
  pagination: PaginationMeta;
}

const VOID_PRESET_REASONS = [
  'Pelanggan membatalkan pembelian',
  'Salah input barang atau jumlah',
  'Salah pilih metode pembayaran',
];

const PAGE_LIMIT = 15;

function toYmd(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function resolvePresetRange(
  preset: PeriodPreset,
  customStart: string,
  customEnd: string,
  now: Date
): { startDate: string; endDate: string; periodLabel: string } {
  const todayYmd = toYmd(now);

  if (preset === 'today') {
    return {
      startDate: todayYmd,
      endDate: todayYmd,
      periodLabel: formatTanggalIndo(now, { shortMonth: true }),
    };
  }

  if (preset === 'yesterday') {
    const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yestYmd = toYmd(yest);
    return {
      startDate: yestYmd,
      endDate: yestYmd,
      periodLabel: formatTanggalIndo(yest, { shortMonth: true }),
    };
  }

  if (preset === '7d') {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6);
    const startYmd = toYmd(start);
    return {
      startDate: startYmd,
      endDate: todayYmd,
      periodLabel: `${formatTanggalIndo(start, { shortMonth: true })} – ${formatTanggalIndo(now, { shortMonth: true })}`,
    };
  }

  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    return {
      startDate: toYmd(start),
      endDate: toYmd(end),
      periodLabel: `${formatTanggalIndo(start, { shortMonth: true })} – ${formatTanggalIndo(end, { shortMonth: true })}`,
    };
  }

  const effStart = customStart || todayYmd;
  const effEnd = customEnd && customEnd >= effStart ? customEnd : effStart;
  return {
    startDate: effStart,
    endDate: effEnd,
    periodLabel:
      effStart === effEnd
        ? formatTanggalIndo(effStart, { shortMonth: true })
        : `${formatTanggalIndo(effStart, { shortMonth: true })} – ${formatTanggalIndo(effEnd, { shortMonth: true })}`,
  };
}

function formatMethodLabel(method: PaymentMethod): string {
  if (method === 'TUNAI') return 'Tunai';
  if (method === 'TRANSFER') return 'Transfer';
  if (method === 'QRIS') return 'QRIS';
  return 'Tempo';
}

function formatRangeSuffix(startDate: string, endDate: string): string {
  return startDate === endDate ? startDate : `${startDate}_sd_${endDate}`;
}

/**
 * Halaman Laporan Desktop Detail (4 Tab + Ekspor CSV Siap Excel):
 * 1. Uang Masuk (4 kartu ringkasan, proporsi metode bayar, tabel ringkasan harian)
 * 2. Barang Masuk & Keluar (rekap + expandable kronologi mutasi + 2 ekspor CSV)
 * 3. Daftar Nota (filter cari/metode/status + expandable rincian barang + ekspor CSV)
 * 4. Catatan Tutup Kasir (tabel lengkap rata kanan + ekspor CSV)
 */
export const Reports: React.FC = () => {
  const now = useMemo(() => new Date(), []);
  const todayYmd = useMemo(() => toYmd(now), [now]);

  const [activeTab, setActiveTab] = useState<ReportTab>('summary');

  // Filter waktu 1-klik terpadu untuk semua tab (default: Hari Ini)
  const [periodPreset, setPeriodPreset] = useState<PeriodPreset>('today');
  const [customStartDate, setCustomStartDate] = useState<string>(todayYmd);
  const [customEndDate, setCustomEndDate] = useState<string>(todayYmd);

  const { startDate, endDate, periodLabel } = useMemo(
    () => resolvePresetRange(periodPreset, customStartDate, customEndDate, now),
    [periodPreset, customStartDate, customEndDate, now]
  );

  // === Tab 1: Uang Masuk ===
  const [summaryData, setSummaryData] = useState<SalesSummaryReportData | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  // === Tab 2: Barang Masuk & Keluar ===
  const [stockSearchDraft, setStockSearchDraft] = useState<string>('');
  const [stockSearch, setStockSearch] = useState<string>('');
  const [onlyMoved, setOnlyMoved] = useState<boolean>(false);
  const [stockItems, setStockItems] = useState<StockSummaryReportItem[]>([]);
  const [stockStats, setStockStats] = useState({
    barangBergerak: 0,
    totalMasuk: 0,
    totalKeluar: 0,
  });
  const [isLoadingStock, setIsLoadingStock] = useState(false);
  const [stockError, setStockError] = useState<string | null>(null);
  const [stockFeedback, setStockFeedback] = useState<string | null>(null);
  const [isExportStockOpen, setIsExportStockOpen] = useState(false);
  const [isExportingMovements, setIsExportingMovements] = useState(false);

  // Expandable row mutasi per barang
  const [expandedProductId, setExpandedProductId] = useState<number | null>(null);
  const [movementsByProduct, setMovementsByProduct] = useState<
    Record<number, StockMovementItem[]>
  >({});
  const [loadingMovementId, setLoadingMovementId] = useState<number | null>(null);
  const [movementErrorByProduct, setMovementErrorByProduct] = useState<
    Record<number, string>
  >({});

  // === Tab 3: Daftar Nota ===
  const [txSearchDraft, setTxSearchDraft] = useState<string>('');
  const [txSearch, setTxSearch] = useState<string>('');
  const [txMethod, setTxMethod] = useState<string>('ALL');
  const [txStatus, setTxStatus] = useState<string>('ALL');
  const [txPage, setTxPage] = useState<number>(1);
  const [txItems, setTxItems] = useState<Transaction[]>([]);
  const [txPagination, setTxPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    total_pages: 1,
  });
  const [isLoadingTx, setIsLoadingTx] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [txFeedback, setTxFeedback] = useState<string | null>(null);
  const [isExportingTx, setIsExportingTx] = useState(false);

  // Expandable row rincian nota
  const [expandedTxId, setExpandedTxId] = useState<number | null>(null);
  const [txDetailCache, setTxDetailCache] = useState<Record<number, Transaction>>({});
  const [loadingTxDetailId, setLoadingTxDetailId] = useState<number | null>(null);
  const [txDetailErrorById, setTxDetailErrorById] = useState<Record<number, string>>({});

  const [reprintTarget, setReprintTarget] = useState<Transaction | null>(null);
  const [voidTarget, setVoidTarget] = useState<Transaction | null>(null);
  const [isVoiding, setIsVoiding] = useState(false);
  const [voidError, setVoidError] = useState<string | null>(null);

  // === Tab 4: Catatan Tutup Kasir ===
  const [shiftStatus, setShiftStatus] = useState<string>('ALL');
  const [shiftPage, setShiftPage] = useState<number>(1);
  const [shiftItems, setShiftItems] = useState<CashierShift[]>([]);
  const [shiftSummary, setShiftSummary] = useState({
    shift_selesai: 0,
    shift_aktif: 0,
    total_selisih: 0,
  });
  const [shiftPagination, setShiftPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    total_pages: 1,
  });
  const [isLoadingShifts, setIsLoadingShifts] = useState(false);
  const [shiftError, setShiftError] = useState<string | null>(null);
  const [shiftFeedback, setShiftFeedback] = useState<string | null>(null);
  const [isExportingShifts, setIsExportingShifts] = useState(false);

  useEffect(() => {
    setMovementsByProduct({});
    setMovementErrorByProduct({});
    setExpandedProductId(null);
    setTxPage(1);
    setShiftPage(1);
  }, [startDate, endDate]);

  useEffect(() => {
    const timer = window.setTimeout(() => setStockSearch(stockSearchDraft.trim()), 250);
    return () => window.clearTimeout(timer);
  }, [stockSearchDraft]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setTxSearch(txSearchDraft.trim());
      setTxPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [txSearchDraft]);

  useEffect(() => {
    if (!stockFeedback) return;
    const timer = window.setTimeout(() => setStockFeedback(null), 5000);
    return () => window.clearTimeout(timer);
  }, [stockFeedback]);

  useEffect(() => {
    if (!shiftFeedback) return;
    const timer = window.setTimeout(() => setShiftFeedback(null), 5000);
    return () => window.clearTimeout(timer);
  }, [shiftFeedback]);

  // === Fetch Tab 1: Uang Masuk ===
  const loadSummary = useCallback(async () => {
    setIsLoadingSummary(true);
    setSummaryError(null);
    try {
      const res = await api.get<ApiResponse<SalesSummaryReportData>>('/reports/summary', {
        params: { start_date: startDate, end_date: endDate },
      });
      setSummaryData(res.data.data);
    } catch (err) {
      setSummaryError(getApiErrorMessage(err));
    } finally {
      setIsLoadingSummary(false);
    }
  }, [startDate, endDate]);

  // === Fetch Tab 2: Barang Masuk & Keluar ===
  const loadStockSummary = useCallback(async () => {
    setIsLoadingStock(true);
    setStockError(null);
    try {
      const params: Record<string, string | number | boolean> = {
        start_date: startDate,
        end_date: endDate,
      };
      if (stockSearch) params.search = stockSearch;
      if (onlyMoved) params.only_moved = true;

      const res = await api.get<ApiResponse<StockSummaryReportData>>(
        '/reports/stock-summary',
        { params }
      );
      const data = res.data.data;
      const items = data.items || [];
      setStockItems(items);
      const fallbackMasuk = Number(
        items.reduce((acc, it) => acc + it.total_masuk, 0).toFixed(3)
      );
      const fallbackKeluar = Number(
        items.reduce((acc, it) => acc + it.total_keluar, 0).toFixed(3)
      );
      setStockStats({
        barangBergerak: data.summary?.jumlah_barang_bergerak ?? 0,
        totalMasuk: data.summary?.total_masuk_semua ?? fallbackMasuk,
        totalKeluar: data.summary?.total_keluar_semua ?? fallbackKeluar,
      });
    } catch (err) {
      setStockError(getApiErrorMessage(err));
    } finally {
      setIsLoadingStock(false);
    }
  }, [startDate, endDate, stockSearch, onlyMoved]);

  // === Fetch Tab 3: Daftar Nota ===
  const loadTransactions = useCallback(async () => {
    setIsLoadingTx(true);
    setTxError(null);
    try {
      const params: Record<string, string | number> = {
        page: txPage,
        limit: PAGE_LIMIT,
        start_date: startDate,
        end_date: endDate,
      };
      if (txSearch) params.search = txSearch;
      if (txMethod !== 'ALL') params.metode_bayar = txMethod;
      if (txStatus !== 'ALL') params.status = txStatus;

      const res = await api.get<ApiResponse<TransactionsListApiData>>(
        '/reports/transactions',
        { params }
      );
      setTxItems(res.data.data.items || []);
      setTxPagination(
        res.data.data.pagination || {
          page: 1,
          limit: PAGE_LIMIT,
          total: 0,
          total_pages: 1,
        }
      );
    } catch (err) {
      setTxError(getApiErrorMessage(err));
    } finally {
      setIsLoadingTx(false);
    }
  }, [txPage, startDate, endDate, txSearch, txMethod, txStatus]);

  // === Fetch Tab 4: Catatan Tutup Kasir ===
  const loadShifts = useCallback(async () => {
    setIsLoadingShifts(true);
    setShiftError(null);
    try {
      const params: Record<string, string | number> = {
        page: shiftPage,
        limit: PAGE_LIMIT,
        start_date: startDate,
        end_date: endDate,
      };
      if (shiftStatus !== 'ALL') params.status = shiftStatus;

      const res = await api.get<ApiResponse<ShiftReportListData>>('/reports/shifts', {
        params,
      });
      setShiftItems(res.data.data.items || []);
      setShiftSummary(
        res.data.data.summary || {
          shift_selesai: 0,
          shift_aktif: 0,
          total_selisih: 0,
        }
      );
      setShiftPagination(
        res.data.data.pagination || {
          page: 1,
          limit: PAGE_LIMIT,
          total: 0,
          total_pages: 1,
        }
      );
    } catch (err) {
      setShiftError(getApiErrorMessage(err));
    } finally {
      setIsLoadingShifts(false);
    }
  }, [shiftPage, startDate, endDate, shiftStatus]);

  useEffect(() => {
    if (activeTab === 'summary') void loadSummary();
  }, [activeTab, loadSummary]);

  useEffect(() => {
    if (activeTab === 'stock') void loadStockSummary();
  }, [activeTab, loadStockSummary]);

  useEffect(() => {
    if (activeTab === 'transactions') void loadTransactions();
  }, [activeTab, loadTransactions]);

  useEffect(() => {
    if (activeTab === 'shifts') void loadShifts();
  }, [activeTab, loadShifts]);

  // Expandable row mutasi barang (Tab 2)
  const handleToggleProductRow = async (productId: number) => {
    if (expandedProductId === productId) {
      setExpandedProductId(null);
      return;
    }
    setExpandedProductId(productId);
    if (movementsByProduct[productId]) return;

    setLoadingMovementId(productId);
    setMovementErrorByProduct((prev) => {
      const next = { ...prev };
      delete next[productId];
      return next;
    });

    try {
      const res = await api.get<ApiResponse<MovementsApiData>>('/inventory/movements', {
        params: {
          product_id: productId,
          start_date: startDate,
          end_date: endDate,
          limit: 50,
        },
      });
      setMovementsByProduct((prev) => ({
        ...prev,
        [productId]: res.data.data.items || [],
      }));
    } catch (err) {
      setMovementErrorByProduct((prev) => ({
        ...prev,
        [productId]: getApiErrorMessage(err, 'Gagal memuat rincian mutasi barang.'),
      }));
    } finally {
      setLoadingMovementId(null);
    }
  };

  // Expandable row rincian nota (Tab 3)
  const handleToggleTxRow = async (txId: number) => {
    if (expandedTxId === txId) {
      setExpandedTxId(null);
      return;
    }
    setExpandedTxId(txId);
    if (txDetailCache[txId]?.items) return;

    setLoadingTxDetailId(txId);
    setTxDetailErrorById((prev) => {
      const next = { ...prev };
      delete next[txId];
      return next;
    });

    try {
      const res = await api.get<ApiResponse<Transaction>>(`/transactions/${txId}`);
      setTxDetailCache((prev) => ({
        ...prev,
        [txId]: res.data.data,
      }));
    } catch (err) {
      setTxDetailErrorById((prev) => ({
        ...prev,
        [txId]: getApiErrorMessage(err, 'Gagal memuat rincian barang pada nota.'),
      }));
    } finally {
      setLoadingTxDetailId(null);
    }
  };

  // Ekspor Detail Mutasi CSV (Tab 2)
  const handleExportMovementsCsv = async () => {
    setIsExportingMovements(true);
    setStockError(null);
    const filename = `mutasi-barang-${formatRangeSuffix(startDate, endDate)}.csv`;
    try {
      await downloadCsvFromApi(
        '/reports/stock-movements/export',
        {
          start_date: startDate,
          end_date: endDate,
          search: stockSearch || undefined,
        },
        filename
      );
      setStockFeedback(`File "${filename}" berhasil diunduh.`);
    } catch (err) {
      setStockError(getApiErrorMessage(err, 'Gagal mengekspor detail mutasi CSV.'));
    } finally {
      setIsExportingMovements(false);
    }
  };

  // Ekspor Daftar Nota CSV (Tab 3)
  const handleExportTransactionsCsv = async () => {
    setIsExportingTx(true);
    setTxError(null);
    const filename = `laporan-penjualan-${formatRangeSuffix(startDate, endDate)}.csv`;
    try {
      await downloadCsvFromApi(
        '/reports/transactions/export',
        {
          start_date: startDate,
          end_date: endDate,
          search: txSearch || undefined,
          metode_bayar: txMethod !== 'ALL' ? txMethod : undefined,
          status: txStatus !== 'ALL' ? txStatus : undefined,
        },
        filename
      );
      setTxFeedback(`File "${filename}" berhasil diunduh.`);
    } catch (err) {
      setTxError(getApiErrorMessage(err, 'Gagal mengekspor daftar nota CSV.'));
    } finally {
      setIsExportingTx(false);
    }
  };

  // Ekspor Riwayat Shift CSV (Tab 4)
  const handleExportShiftsCsv = async () => {
    setIsExportingShifts(true);
    setShiftError(null);
    const filename = `riwayat-shift-${formatRangeSuffix(startDate, endDate)}.csv`;
    try {
      await downloadCsvFromApi(
        '/reports/shifts/export',
        {
          start_date: startDate,
          end_date: endDate,
          status: shiftStatus !== 'ALL' ? shiftStatus : undefined,
        },
        filename
      );
      setShiftFeedback(`File "${filename}" berhasil diunduh.`);
    } catch (err) {
      setShiftError(getApiErrorMessage(err, 'Gagal mengekspor riwayat shift CSV.'));
    } finally {
      setIsExportingShifts(false);
    }
  };

  // Konfirmasi Void tanpa PIN Admin
  const handleConfirmVoid = async (reason: string) => {
    if (!voidTarget) return;
    setIsVoiding(true);
    setVoidError(null);
    try {
      await api.post(`/transactions/${voidTarget.id}/void`, { alasan: reason });
      const voidedId = voidTarget.id;
      const nota = voidTarget.no_nota;
      setVoidTarget(null);
      setTxDetailCache((prev) => {
        const next = { ...prev };
        delete next[voidedId];
        return next;
      });
      setMovementsByProduct({});
      setTxFeedback(`Nota ${nota} dibatalkan. Alasan: ${reason}.`);
      void loadTransactions();
      if (summaryData) void loadSummary();
    } catch (err) {
      setVoidError(getApiErrorMessage(err, 'Gagal membatalkan nota.'));
    } finally {
      setIsVoiding(false);
    }
  };

  const totalPenjualan = summaryData?.total_penjualan ?? 0;
  const jumlahNota = summaryData?.jumlah_nota ?? 0;
  const totalDiskon = summaryData?.total_diskon ?? 0;
  const sisaBonBaru = summaryData?.rekap_penerimaan.belum_diterima ?? 0;
  const voidCount = summaryData?.nota_dibatalkan.jumlah_nota ?? 0;

  const tunaiVal = summaryData?.penjualan_per_metode.tunai ?? 0;
  const transferVal = summaryData?.penjualan_per_metode.transfer ?? 0;
  const qrisVal = summaryData?.penjualan_per_metode.qris ?? 0;
  const bonVal = summaryData?.penjualan_per_metode.bon_tempo ?? 0;

  const countTunai = summaryData?.jumlah_nota_per_metode?.tunai ?? 0;
  const countTransfer = summaryData?.jumlah_nota_per_metode?.transfer ?? 0;
  const countQris = summaryData?.jumlah_nota_per_metode?.qris ?? 0;
  const countBon = summaryData?.jumlah_nota_per_metode?.bon_tempo ?? 0;

  const pct = (val: number) =>
    totalPenjualan > 0 ? ((val / totalPenjualan) * 100).toFixed(1) : '0.0';

  const dailyRows = summaryData?.daily_breakdown || [];

  return (
    <div className="p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink leading-tight">Laporan</h1>
        <span className="text-[13px] font-semibold text-ink-secondary bg-surface border border-line rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
          <Calendar className="w-4 h-4 shrink-0 text-primary" aria-hidden="true" />
          <span>Periode: {periodLabel}</span>
        </span>
      </div>

      {/* 4 Kartu/Tab Navigasi Utama */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {(
          [
            { id: 'summary', label: 'Uang Masuk', icon: Wallet },
            { id: 'stock', label: 'Barang Masuk & Keluar', icon: ArrowLeftRight },
            { id: 'transactions', label: 'Daftar Nota', icon: Receipt },
            { id: 'shifts', label: 'Catatan Tutup Kasir', icon: CreditCard },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={[
                'min-h-[56px] px-4 py-3 rounded-xl text-[15px] font-semibold border transition-colors flex items-center justify-center gap-2',
                isActive
                  ? 'bg-primary text-white border-primary shadow-sm'
                  : 'bg-surface text-ink border-line hover:bg-slate-100 hover:border-primary/40',
              ].join(' ')}
            >
              <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filter Waktu 1-Klik Ringkas */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'today', label: 'Hari Ini' },
              { id: 'yesterday', label: 'Kemarin' },
              { id: '7d', label: '7 Hari' },
              { id: 'month', label: 'Bulan Ini' },
              { id: 'custom', label: 'Pilih Tanggal' },
            ] as const
          ).map((preset) => {
            const active = periodPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => setPeriodPreset(preset.id)}
                className={[
                  'h-9 px-3.5 rounded-lg text-[13px] font-semibold border transition-colors inline-flex items-center gap-1.5',
                  active
                    ? 'bg-sidebar text-white border-sidebar'
                    : 'bg-surface text-ink border-line hover:bg-slate-100',
                ].join(' ')}
              >
                {preset.id === 'custom' && (
                  <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>

        {periodPreset === 'custom' && (
          <Card className="p-3.5">
            <div className="flex flex-wrap items-end gap-3.5">
              <div>
                <label className="hj-label" htmlFor="report-start-date">
                  Dari Tanggal
                </label>
                <input
                  id="report-start-date"
                  type="date"
                  className="hj-input min-w-[180px] tabular-nums"
                  value={customStartDate}
                  onChange={(e) => {
                    const next = e.target.value;
                    setCustomStartDate(next);
                    if (next && customEndDate && next > customEndDate) {
                      setCustomEndDate(next);
                    }
                  }}
                />
              </div>
              <div>
                <label className="hj-label" htmlFor="report-end-date">
                  Sampai Tanggal
                </label>
                <input
                  id="report-end-date"
                  type="date"
                  className="hj-input min-w-[180px] tabular-nums"
                  value={customEndDate}
                  min={customStartDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                />
              </div>
            </div>
          </Card>
        )}
      </div>

      {/* ================================================================= */}
      {/* TAB 1: UANG MASUK                                                  */}
      {/* ================================================================= */}
      {activeTab === 'summary' && (
        <div className="space-y-4">
          {summaryError && (
            <div className="bg-danger-soft border border-danger rounded-lg px-3.5 py-2.5 text-sm font-semibold text-danger-ink">
              {summaryError}
            </div>
          )}

          {/* 4 Kartu Ringkasan Atas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <SummaryStatCard
              title="Total Penjualan"
              value={isLoadingSummary ? '...' : formatRupiah(totalPenjualan)}
              accent="primary"
            />
            <SummaryStatCard
              title="Nota Selesai"
              value={isLoadingSummary ? '...' : `${jumlahNota} nota`}
              accent="success"
            />
            <SummaryStatCard
              title="Total Diskon"
              value={isLoadingSummary ? '...' : formatRupiah(totalDiskon)}
            />
            <SummaryStatCard
              title="Sisa Bon Baru / Batal"
              value={isLoadingSummary ? '...' : formatRupiah(sisaBonBaru)}
              subtitle={`${voidCount} nota dibatalkan`}
              accent={sisaBonBaru > 0 ? 'warning' : 'none'}
            />
          </div>

          {/* Rincian per Metode Bayar */}
          <Card className="p-5 space-y-3.5">
            <h2 className="text-base font-semibold text-ink">
              Rincian per Metode Bayar
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                { label: 'Tunai', val: tunaiVal, cnt: countTunai, bar: 'bg-success', text: 'text-success', border: 'border-success' },
                { label: 'Transfer', val: transferVal, cnt: countTransfer, bar: 'bg-primary', text: 'text-primary', border: 'border-primary' },
                { label: 'QRIS', val: qrisVal, cnt: countQris, bar: 'bg-primary', text: 'text-primary', border: 'border-primary' },
                { label: 'Tempo / Bon', val: bonVal, cnt: countBon, bar: 'bg-warning', text: 'text-warning', border: 'border-warning' },
              ].map((m) => (
                <div
                  key={m.label}
                  className={`bg-surface border ${m.border} rounded-xl shadow-sm p-4 h-full flex flex-col justify-start`}
                >
                  <div className={`text-sm font-medium ${m.text}`}>{m.label}</div>
                  <div className="mt-1 text-xl leading-tight font-bold text-ink tabular-nums">
                    {isLoadingSummary ? '...' : formatRupiah(m.val)}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-500 font-normal tabular-nums">
                    {m.cnt} nota · {pct(m.val)}%
                  </div>
                  <div className="mt-2.5 h-1.5 w-full bg-slate-200 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${m.bar}`}
                      style={{ width: `${Math.min(100, Number(pct(m.val)))}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Tabel Ringkasan Harian */}
          <Card className="overflow-hidden">
            <div className="px-4 py-3 border-b border-line flex items-center justify-between gap-3">
              <h2 className="text-[15px] font-semibold text-ink">Ringkasan Harian</h2>
              <span className="text-xs font-medium text-ink-muted">
                {dailyRows.length} hari aktif
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-line text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-3.5">Tanggal</th>
                    <th className="py-2.5 px-3.5 text-right">Jumlah Nota</th>
                    <th className="py-2.5 px-3.5 text-right">Tunai</th>
                    <th className="py-2.5 px-3.5 text-right">Transfer</th>
                    <th className="py-2.5 px-3.5 text-right">QRIS</th>
                    <th className="py-2.5 px-3.5 text-right">Tempo</th>
                    <th className="py-2.5 px-3.5 text-right">Total Harian</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {isLoadingSummary ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-ink-muted font-medium">
                        Memuat ringkasan harian...
                      </td>
                    </tr>
                  ) : dailyRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-ink-muted font-medium">
                        Belum ada penjualan pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    dailyRows.map((d) => (
                      <tr key={d.tanggal} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3.5 font-medium text-ink whitespace-nowrap">
                          {formatTanggalIndo(d.tanggal, { shortMonth: true })}
                        </td>
                        <td className="py-2.5 px-3.5 text-right tabular-nums text-ink-secondary">
                          {d.jumlah_nota}
                        </td>
                        <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap">
                          {formatRupiah(d.tunai)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap">
                          {formatRupiah(d.transfer)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap">
                          {formatRupiah(d.qris)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap">
                          {formatRupiah(d.tempo)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                          {formatRupiah(d.total)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {dailyRows.length > 0 && (
                  <tfoot>
                    <tr className="bg-slate-50 border-t border-line text-sm font-bold text-ink">
                      <td className="py-2.5 px-3.5">TOTAL</td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums">{jumlahNota}</td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap">
                        {formatRupiah(tunaiVal)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap">
                        {formatRupiah(transferVal)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap">
                        {formatRupiah(qrisVal)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap">
                        {formatRupiah(bonVal)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums whitespace-nowrap text-primary">
                        {formatRupiah(totalPenjualan)}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 2: BARANG MASUK & KELUAR                                       */}
      {/* ================================================================= */}
      {activeTab === 'stock' && (
        <div className="space-y-4">
          {stockFeedback && (
            <div className="bg-success-soft border border-success rounded-lg px-3.5 py-2.5 text-sm font-semibold text-green-900">
              {stockFeedback}
            </div>
          )}
          {stockError && (
            <div className="bg-danger-soft border border-danger rounded-lg px-3.5 py-2.5 text-sm font-semibold text-danger-ink">
              {stockError}
            </div>
          )}

          {/* Strip Ringkasan */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SummaryStatCard
              title="Barang Bergerak"
              value={isLoadingStock ? '...' : `${stockStats.barangBergerak} barang`}
            />
            <SummaryStatCard
              title="Total Masuk"
              value={isLoadingStock ? '...' : `+${formatDecimal(stockStats.totalMasuk)}`}
              accent="success"
            />
            <SummaryStatCard
              title="Total Keluar"
              value={isLoadingStock ? '...' : `−${formatDecimal(stockStats.totalKeluar)}`}
              accent="danger"
            />
          </div>

          <Card className="p-4 space-y-3.5">
            {/* Bar Kontrol: Cari, Toggle, & 2 Tombol Ekspor CSV */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
                <div className="relative flex-1 min-w-[200px] max-w-[340px]">
                  <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    className="hj-input pl-9"
                    placeholder="Cari nama barang..."
                    value={stockSearchDraft}
                    onChange={(e) => setStockSearchDraft(e.target.value)}
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setOnlyMoved((prev) => !prev)}
                  className={[
                    'h-10 px-3.5 rounded-lg text-[13px] font-semibold border transition-colors whitespace-nowrap',
                    onlyMoved
                      ? 'bg-primary text-white border-primary'
                      : 'bg-surface text-ink border-slate-300 hover:bg-slate-100',
                  ].join(' ')}
                >
                  {onlyMoved ? 'Hanya yang bergerak: Ya' : 'Hanya yang bergerak'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline-primary"
                  size="sm"
                  leftIcon={<Download className="w-4 h-4" />}
                  onClick={() => setIsExportStockOpen(true)}
                >
                  Ekspor Rekap CSV
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  leftIcon={<Download className="w-4 h-4" />}
                  isLoading={isExportingMovements}
                  loadingText="Mengunduh..."
                  onClick={() => void handleExportMovementsCsv()}
                >
                  Ekspor Detail Mutasi CSV
                </Button>
              </div>
            </div>

            {/* Tabel Rekap + Expandable Sub-Tabel Kronologi */}
            <div className="overflow-x-auto border border-line rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-line text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-3.5">Nama Barang</th>
                    <th className="py-2.5 px-3.5">Kategori</th>
                    <th className="py-2.5 px-3.5 text-right">Masuk (+)</th>
                    <th className="py-2.5 px-3.5 text-right">Keluar (−)</th>
                    <th className="py-2.5 px-3.5 text-right">Stok Sekarang</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {isLoadingStock ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-ink-muted font-medium">
                        Memuat data barang masuk &amp; keluar...
                      </td>
                    </tr>
                  ) : stockItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-ink-muted font-medium">
                        Tidak ada barang yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    stockItems.map((item) => {
                      const isExpanded = expandedProductId === item.product_id;
                      const movements = movementsByProduct[item.product_id] || [];
                      const isLoadingMov = loadingMovementId === item.product_id;
                      const movError = movementErrorByProduct[item.product_id];

                      return (
                        <React.Fragment key={item.product_id}>
                          <tr
                            onClick={() => void handleToggleProductRow(item.product_id)}
                            className={[
                              'cursor-pointer transition-colors',
                              isExpanded ? 'bg-primary-soft/35' : 'hover:bg-slate-50',
                            ].join(' ')}
                          >
                            <td className="py-2.5 px-3.5 align-middle">
                              <div className="flex items-center gap-1.5 font-semibold text-ink">
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 text-primary shrink-0" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" />
                                )}
                                <span>{item.nama_barang}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5 align-middle whitespace-nowrap text-sm text-slate-700 font-normal">
                              {item.kategori_nama || '—'}
                            </td>
                            <td className="py-2.5 px-3.5 align-middle text-right tabular-nums whitespace-nowrap">
                              {item.total_masuk > 0 ? (
                                <span className="font-semibold text-success">
                                  +{formatQtyUnit(item.total_masuk, item.satuan_dasar)}
                                </span>
                              ) : (
                                <span className="text-ink-muted">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 align-middle text-right tabular-nums whitespace-nowrap">
                              {item.total_keluar > 0 ? (
                                <span className="font-semibold text-danger">
                                  −{formatQtyUnit(item.total_keluar, item.satuan_dasar)}
                                </span>
                              ) : (
                                <span className="text-ink-muted">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3.5 align-middle text-right font-bold text-ink tabular-nums whitespace-nowrap">
                              {formatQtyUnit(item.stok_sekarang, item.satuan_dasar)}
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={5} className="p-3">
                                <div className="bg-surface border border-line rounded-lg overflow-hidden">
                                  <div className="px-3.5 py-2 border-b border-line bg-slate-50 text-xs font-semibold text-ink">
                                    Kronologi Mutasi — {item.nama_barang} ({periodLabel})
                                  </div>

                                  {isLoadingMov ? (
                                    <div className="p-4 text-sm text-ink-muted font-medium">
                                      Memuat rincian mutasi...
                                    </div>
                                  ) : movError ? (
                                    <div className="p-4 text-sm text-danger font-semibold">
                                      {movError}
                                    </div>
                                  ) : movements.length === 0 ? (
                                    <div className="p-4 text-sm text-ink-muted">
                                      Tidak ada pergerakan stok pada periode ini.
                                    </div>
                                  ) : (
                                    <table className="w-full text-left border-collapse text-[13px]">
                                      <thead>
                                        <tr className="border-b border-line text-xs font-semibold text-slate-600 bg-slate-50/50">
                                          <th className="py-2 px-3">Tanggal &amp; Jam</th>
                                          <th className="py-2 px-3">Aktivitas</th>
                                          <th className="py-2 px-3 text-right">Perubahan</th>
                                          <th className="py-2 px-3">Keterangan</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-slate-100">
                                        {movements.map((mv) => (
                                          <tr key={mv.id}>
                                            <td className="py-2 px-3 tabular-nums whitespace-nowrap text-ink-secondary">
                                              {formatTanggalIndo(mv.created_at, {
                                                shortMonth: true,
                                                withTime: true,
                                              })}
                                            </td>
                                            <td className="py-2 px-3 whitespace-nowrap">
                                              <Badge
                                                variant={
                                                  mv.qty_perubahan > 0
                                                    ? 'success'
                                                    : mv.qty_perubahan < 0
                                                      ? 'danger'
                                                      : 'neutral'
                                                }
                                              >
                                                {mv.sumber_mutasi}
                                              </Badge>
                                            </td>
                                            <td
                                              className={[
                                                'py-2 px-3 text-right font-bold tabular-nums whitespace-nowrap',
                                                mv.qty_perubahan > 0
                                                  ? 'text-success'
                                                  : mv.qty_perubahan < 0
                                                    ? 'text-danger'
                                                    : 'text-ink-muted',
                                              ].join(' ')}
                                            >
                                              {mv.qty_perubahan > 0
                                                ? `+${formatQtyUnit(mv.qty_perubahan, item.satuan_dasar)}`
                                                : mv.qty_perubahan < 0
                                                  ? `−${formatQtyUnit(Math.abs(mv.qty_perubahan), item.satuan_dasar)}`
                                                  : formatQtyUnit(0, item.satuan_dasar)}
                                            </td>
                                            <td className="py-2 px-3 text-ink-secondary">
                                              {mv.catatan || '—'}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="text-xs font-medium text-ink-muted">
              {stockItems.length} barang ditampilkan · Klik baris untuk melihat kronologi mutasi
            </div>
          </Card>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 3: DAFTAR NOTA                                                 */}
      {/* ================================================================= */}
      {activeTab === 'transactions' && (
        <div className="space-y-4">
          {/* Strip Ringkasan Daftar Nota */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SummaryStatCard
              title="Total Nota"
              value={isLoadingTx ? '...' : `${txPagination.total} nota`}
              accent="primary"
            />
            <SummaryStatCard
              title="Nota Halaman Ini"
              value={isLoadingTx ? '...' : `${txItems.length} nota`}
            />
            <SummaryStatCard
              title="Total Nilai Halaman Ini"
              value={
                isLoadingTx
                  ? '...'
                  : formatRupiah(
                      txItems
                        .filter((t) => t.status !== 'BATAL')
                        .reduce((acc, t) => acc + Number(t.total_akhir || 0), 0)
                    )
              }
              accent="success"
            />
          </div>

          <Card className="p-4 space-y-3.5">
            {txFeedback && (
              <div className="bg-success-soft border border-success rounded-lg px-3.5 py-2.5 text-sm font-semibold text-green-900">
                {txFeedback}
              </div>
            )}
            {txError && (
              <div className="bg-danger-soft border border-danger rounded-lg px-3.5 py-2.5 text-sm font-semibold text-danger-ink">
                {txError}
              </div>
            )}

            {/* Bar Filter Nota + Ekspor CSV */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[260px]">
                <div className="relative flex-1 min-w-[200px] max-w-[300px]">
                  <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    className="hj-input pl-9"
                    placeholder="Cari No. Nota atau pelanggan..."
                    value={txSearchDraft}
                    onChange={(e) => setTxSearchDraft(e.target.value)}
                  />
                </div>

                <select
                  aria-label="Filter metode bayar"
                  className="hj-select w-auto min-w-[155px]"
                  value={txMethod}
                  onChange={(e) => {
                    setTxMethod(e.target.value);
                    setTxPage(1);
                  }}
                >
                  <option value="ALL">Semua metode</option>
                  <option value="TUNAI">Tunai</option>
                  <option value="TRANSFER">Transfer</option>
                  <option value="QRIS">QRIS</option>
                  <option value="TEMPO">Tempo / Bon</option>
                </select>

                <select
                  aria-label="Filter status nota"
                  className="hj-select w-auto min-w-[155px]"
                  value={txStatus}
                  onChange={(e) => {
                    setTxStatus(e.target.value);
                    setTxPage(1);
                  }}
                >
                  <option value="ALL">Semua status</option>
                  <option value="LUNAS">Selesai</option>
                  <option value="TEMPO">Belum lunas</option>
                  <option value="BATAL">Dibatalkan</option>
                </select>
              </div>

              <Button
                variant="primary"
                size="sm"
                leftIcon={<Download className="w-4 h-4" />}
                isLoading={isExportingTx}
                loadingText="Mengunduh..."
                onClick={() => void handleExportTransactionsCsv()}
              >
                Ekspor Daftar Nota CSV
              </Button>
            </div>

            {/* Tabel Detail Daftar Nota */}
            <div className="overflow-x-auto border border-line rounded-lg">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-line text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-3.5">No. Nota</th>
                    <th className="py-2.5 px-3.5">Tanggal &amp; Jam</th>
                    <th className="py-2.5 px-3.5">Pelanggan</th>
                    <th className="py-2.5 px-3.5">Metode</th>
                    <th className="py-2.5 px-3.5 text-right">Diskon</th>
                    <th className="py-2.5 px-3.5 text-right">Total</th>
                    <th className="py-2.5 px-3.5">Status</th>
                    <th className="py-2.5 px-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {isLoadingTx ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-ink-muted font-medium">
                        Memuat daftar nota...
                      </td>
                    </tr>
                  ) : txItems.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 text-center text-ink-muted font-medium">
                        Belum ada nota yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    txItems.map((tx) => {
                      const isExpanded = expandedTxId === tx.id;
                      const detailTx = txDetailCache[tx.id];
                      const isLoadingDetail = loadingTxDetailId === tx.id;
                      const detailErr = txDetailErrorById[tx.id];

                      return (
                        <React.Fragment key={tx.id}>
                          <tr
                            onClick={() => void handleToggleTxRow(tx.id)}
                            className={[
                              'cursor-pointer transition-colors',
                              isExpanded ? 'bg-primary-soft/35' : 'hover:bg-slate-50',
                            ].join(' ')}
                          >
                            <td className="py-2.5 px-3.5 align-middle whitespace-nowrap">
                              <div className="flex items-center gap-1.5 font-semibold text-ink tabular-nums">
                                {isExpanded ? (
                                  <ChevronUp className="w-4 h-4 text-primary shrink-0" />
                                ) : (
                                  <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" />
                                )}
                                <span>{tx.no_nota}</span>
                              </div>
                            </td>
                            <td className="py-2.5 px-3.5 align-middle whitespace-nowrap tabular-nums text-ink-secondary">
                              {formatTanggalIndo(tx.tanggal_transaksi, {
                                shortMonth: true,
                                withTime: true,
                              })}
                            </td>
                            <td className="py-2.5 px-3.5 align-middle text-ink">
                              {tx.customer?.nama || 'Umum'}
                            </td>
                            <td className="py-2.5 px-3.5 align-middle text-ink whitespace-nowrap">
                              {formatMethodLabel(tx.metode_bayar)}
                            </td>
                            <td className="py-2.5 px-3.5 align-middle text-right tabular-nums whitespace-nowrap text-ink-muted">
                              {tx.diskon > 0 ? formatRupiah(tx.diskon) : '—'}
                            </td>
                            <td className="py-2.5 px-3.5 align-middle text-right font-bold text-ink tabular-nums whitespace-nowrap">
                              {formatRupiah(tx.total_akhir)}
                            </td>
                            <td className="py-2.5 px-3.5 align-middle whitespace-nowrap">
                              {tx.status === 'LUNAS' && (
                                <Badge variant="success">Selesai</Badge>
                              )}
                              {tx.status === 'TEMPO' && (
                                <Badge variant="warning">Belum Lunas</Badge>
                              )}
                              {tx.status === 'BATAL' && (
                                <Badge variant="danger">Dibatalkan</Badge>
                              )}
                            </td>
                            <td
                              className="py-2.5 px-3.5 align-middle whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {tx.status === 'BATAL' ? (
                                <div className="flex justify-end">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => void handleToggleTxRow(tx.id)}
                                  >
                                    {isExpanded ? 'Tutup' : 'Rincian'}
                                  </Button>
                                </div>
                              ) : (
                                <div className="flex items-center justify-end gap-1.5">
                                  <Button
                                    variant="outline-primary"
                                    size="sm"
                                    leftIcon={<Printer className="w-4 h-4" aria-hidden="true" />}
                                    onClick={() => setReprintTarget(tx)}
                                  >
                                    Cetak Ulang
                                  </Button>
                                  <Button
                                    variant="outline-danger"
                                    size="sm"
                                    leftIcon={<XCircle className="w-4 h-4" aria-hidden="true" />}
                                    onClick={() => {
                                      setVoidError(null);
                                      setVoidTarget(tx);
                                    }}
                                  >
                                    Batalkan
                                  </Button>
                                </div>
                              )}
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr className="bg-slate-50/70">
                              <td colSpan={8} className="p-3">
                                <div className="bg-surface border border-line rounded-lg p-3.5 space-y-3">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-ink">
                                      Rincian Barang — {tx.no_nota}
                                    </span>
                                    <span className="text-xs font-medium text-ink-muted inline-flex items-center gap-1.5 flex-wrap">
                                      <span>{formatMethodLabel(tx.metode_bayar)} ·</span>
                                      <span className="inline-flex items-center gap-1">
                                        {tx.tipe_pembeli === 'RESELLER' ? (
                                          <Store className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                        ) : (
                                          <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                        )}
                                        <span>
                                          {tx.tipe_pembeli === 'RESELLER'
                                            ? 'Reseller'
                                            : 'Eceran'}
                                        </span>
                                      </span>
                                      {tx.customer?.nama ? <span>· {tx.customer.nama}</span> : null}
                                    </span>
                                  </div>

                                  {isLoadingDetail ? (
                                    <div className="py-3 text-sm text-ink-muted font-medium">
                                      Memuat rincian barang...
                                    </div>
                                  ) : detailErr ? (
                                    <div className="py-2 text-sm text-danger font-semibold">
                                      {detailErr}
                                    </div>
                                  ) : !detailTx?.items || detailTx.items.length === 0 ? (
                                    <div className="py-2 text-sm text-ink-muted">
                                      Tidak ada rincian barang.
                                    </div>
                                  ) : (
                                    <>
                                      <div className="border border-line rounded-lg overflow-hidden">
                                        <table className="w-full text-left border-collapse text-[13px]">
                                          <thead>
                                            <tr className="bg-slate-50 border-b border-line text-xs font-semibold text-slate-600">
                                              <th className="py-2 px-3">Nama Barang</th>
                                              <th className="py-2 px-3 text-right">
                                                Qty &amp; Satuan
                                              </th>
                                              <th className="py-2 px-3 text-right">
                                                Harga Satuan
                                              </th>
                                              <th className="py-2 px-3 text-right">
                                                Subtotal
                                              </th>
                                            </tr>
                                          </thead>
                                          <tbody className="divide-y divide-slate-100">
                                            {detailTx.items.map((it) => (
                                              <tr key={it.id}>
                                                <td className="py-2 px-3 font-medium text-ink">
                                                  {it.nama_barang || 'Barang'}
                                                </td>
                                                <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap">
                                                  {formatQtyUnit(it.qty, it.nama_satuan)}
                                                </td>
                                                <td className="py-2 px-3 text-right tabular-nums whitespace-nowrap">
                                                  {formatRupiah(it.harga_saat_transaksi)}
                                                </td>
                                                <td className="py-2 px-3 text-right font-semibold tabular-nums whitespace-nowrap">
                                                  {formatRupiah(it.subtotal)}
                                                </td>
                                              </tr>
                                            ))}
                                          </tbody>
                                        </table>
                                      </div>

                                      <div className="flex flex-wrap items-start justify-between gap-4 text-[13px]">
                                        <div className="space-y-1 text-ink-secondary">
                                          {detailTx.metode_bayar === 'TUNAI' && (
                                            <div className="tabular-nums">
                                              Bayar: {formatRupiah(detailTx.uang_diterima)}{' '}
                                              · Kembali:{' '}
                                              {formatRupiah(detailTx.kembalian)}
                                            </div>
                                          )}
                                          {detailTx.sisa_tagihan > 0 && (
                                            <div className="font-semibold text-warning tabular-nums">
                                              Sisa Bon: {formatRupiah(detailTx.sisa_tagihan)}
                                            </div>
                                          )}
                                          {tx.status === 'BATAL' && tx.void_reason && (
                                            <div className="text-danger font-semibold">
                                              Alasan Batal: {tx.void_reason}
                                            </div>
                                          )}
                                        </div>

                                        <div className="text-right space-y-0.5 tabular-nums">
                                          <div className="text-ink-muted">
                                            Subtotal: {formatRupiah(detailTx.subtotal)}
                                          </div>
                                          {detailTx.diskon > 0 && (
                                            <div className="text-danger font-semibold">
                                              Diskon: −{formatRupiah(detailTx.diskon)}
                                            </div>
                                          )}
                                          <div className="text-base font-bold text-ink">
                                            Total: {formatRupiah(detailTx.total_akhir)}
                                          </div>
                                        </div>
                                      </div>
                                    </>
                                  )}

                                  {tx.status !== 'BATAL' && (
                                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                                      <Button
                                        variant="outline-primary"
                                        size="sm"
                                        leftIcon={<Printer className="w-4 h-4" aria-hidden="true" />}
                                        onClick={() => setReprintTarget(detailTx || tx)}
                                      >
                                        Cetak Ulang
                                      </Button>
                                      <Button
                                        variant="outline-danger"
                                        size="sm"
                                        leftIcon={<XCircle className="w-4 h-4" aria-hidden="true" />}
                                        onClick={() => {
                                          setVoidError(null);
                                          setVoidTarget(tx);
                                        }}
                                      >
                                        Batalkan
                                      </Button>
                                    </div>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-medium text-ink-muted">
                {txPagination.total} nota ditemukan · Klik baris untuk melihat rincian
              </span>

              {txPagination.total_pages > 1 && (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={txPagination.page <= 1}
                    onClick={() => setTxPage((p) => Math.max(1, p - 1))}
                  >
                    Sebelumnya
                  </Button>
                  <span className="px-2 text-[13px] font-semibold text-ink tabular-nums">
                    {txPagination.page} / {txPagination.total_pages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={txPagination.page >= txPagination.total_pages}
                    onClick={() =>
                      setTxPage((p) => Math.min(txPagination.total_pages, p + 1))
                    }
                  >
                    Berikutnya
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* ================================================================= */}
      {/* TAB 4: CATATAN TUTUP KASIR                                         */}
      {/* ================================================================= */}
      {activeTab === 'shifts' && (
        <div className="space-y-4">
          {shiftFeedback && (
            <div className="bg-success-soft border border-success rounded-lg px-3.5 py-2.5 text-sm font-semibold text-green-900">
              {shiftFeedback}
            </div>
          )}
          {shiftError && (
            <div className="bg-danger-soft border border-danger rounded-lg px-3.5 py-2.5 text-sm font-semibold text-danger-ink">
              {shiftError}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <select
              aria-label="Filter status shift"
              className="hj-select w-auto min-w-[170px]"
              value={shiftStatus}
              onChange={(e) => {
                setShiftStatus(e.target.value);
                setShiftPage(1);
              }}
            >
              <option value="ALL">Semua shift</option>
              <option value="TUTUP">Selesai</option>
              <option value="BUKA">Aktif</option>
            </select>

            <Button
              variant="primary"
              size="sm"
              leftIcon={<Download className="w-4 h-4" />}
              isLoading={isExportingShifts}
              loadingText="Mengunduh..."
              onClick={() => void handleExportShiftsCsv()}
            >
              Ekspor Riwayat Shift CSV
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SummaryStatCard
              title="Shift Selesai"
              value={`${shiftSummary.shift_selesai} shift`}
            />
            <SummaryStatCard
              title="Shift Aktif"
              value={`${shiftSummary.shift_aktif} shift`}
              accent="success"
            />
            <SummaryStatCard
              title="Total Selisih"
              value={formatRupiah(shiftSummary.total_selisih, { showPlus: true })}
              accent={shiftSummary.total_selisih === 0 ? 'success' : 'danger'}
            />
          </div>

          <Card className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-line text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <th className="py-2.5 px-3">Waktu Buka</th>
                    <th className="py-2.5 px-3">Waktu Tutup</th>
                    <th className="py-2.5 px-3 text-right">Modal Awal</th>
                    <th className="py-2.5 px-3 text-right">Penjualan Tunai</th>
                    <th className="py-2.5 px-3 text-right">Pengeluaran Laci</th>
                    <th className="py-2.5 px-3 text-right">Target Laci</th>
                    <th className="py-2.5 px-3 text-right">Uang Fisik</th>
                    <th className="py-2.5 px-3 text-right">Selisih</th>
                    <th className="py-2.5 px-3">Catatan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-[13px]">
                  {isLoadingShifts ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-ink-muted font-medium">
                        Memuat catatan tutup kasir...
                      </td>
                    </tr>
                  ) : shiftItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-ink-muted font-medium">
                        Belum ada catatan tutup kasir pada periode ini.
                      </td>
                    </tr>
                  ) : (
                    shiftItems.map((sh) => {
                      const isClosed = sh.status === 'TUTUP';
                      const selisihVal = sh.selisih ?? 0;
                      return (
                        <tr key={sh.id} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3 whitespace-nowrap tabular-nums text-ink">
                            {formatTanggalIndo(sh.waktu_buka, { shortMonth: true })}{' '}
                            {formatJam(sh.waktu_buka)}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                            {sh.waktu_tutup ? (
                              <span className="text-ink-secondary">
                                {formatTanggalIndo(sh.waktu_tutup, { shortMonth: true })}{' '}
                                {formatJam(sh.waktu_tutup)}
                              </span>
                            ) : (
                              <Badge variant="success">Aktif</Badge>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                            {formatRupiah(sh.modal_awal)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap font-semibold text-ink">
                            {formatRupiah(sh.total_penjualan_tunai)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap text-ink-muted">
                            {formatRupiah(sh.total_pengeluaran_laci)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap font-semibold text-ink">
                            {formatRupiah(sh.target_uang_laci)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                            {sh.uang_fisik_laci !== null
                              ? formatRupiah(sh.uang_fisik_laci)
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap font-bold">
                            {!isClosed ? (
                              <span className="text-ink-muted">—</span>
                            ) : (
                              <span
                                className={
                                  selisihVal === 0 ? 'text-success' : 'text-danger'
                                }
                              >
                                {formatRupiah(selisihVal, { showPlus: selisihVal > 0 })}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-ink-secondary max-w-[200px]">
                            {sh.catatan_selisih || '—'}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-t border-line bg-slate-50">
              <span className="text-xs font-medium text-ink-muted">
                {shiftPagination.total} shift · {periodLabel}
              </span>

              {shiftPagination.total_pages > 1 && (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={shiftPagination.page <= 1}
                    onClick={() => setShiftPage((p) => Math.max(1, p - 1))}
                  >
                    Sebelumnya
                  </Button>
                  <span className="px-2 text-[13px] font-semibold text-ink tabular-nums">
                    {shiftPagination.page} / {shiftPagination.total_pages}
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={shiftPagination.page >= shiftPagination.total_pages}
                    onClick={() =>
                      setShiftPage((p) => Math.min(shiftPagination.total_pages, p + 1))
                    }
                  >
                    Berikutnya
                  </Button>
                </div>
              )}
            </div>
          </Card>
        </div>
      )}

      {/* Modal Ekspor Rekap Barang CSV */}
      <ExportStockSummaryModal
        isOpen={isExportStockOpen}
        onClose={() => setIsExportStockOpen(false)}
        startDate={startDate}
        endDate={endDate}
        periodLabel={periodLabel}
        search={stockSearch}
        onlyMoved={onlyMoved}
        onExported={(msg) => setStockFeedback(msg)}
      />

      {/* Dialog Cetak Ulang Nota + IPC Printer Thermal */}
      <ReprintReceiptModal
        isOpen={Boolean(reprintTarget)}
        onClose={() => setReprintTarget(null)}
        transaction={reprintTarget}
        onPrinted={(msg) => setTxFeedback(msg)}
      />

      {/* Dialog Konfirmasi Batalkan Nota Tanpa PIN Admin */}
      <ConfirmDangerModal
        isOpen={Boolean(voidTarget)}
        onClose={() => {
          setVoidTarget(null);
          setVoidError(null);
        }}
        title="Batalkan nota?"
        warningSummary={
          voidTarget ? (
            <>
              <div className="font-bold tabular-nums">
                {voidTarget.no_nota} · {formatMethodLabel(voidTarget.metode_bayar)} ·{' '}
                {formatRupiah(voidTarget.total_akhir)}
              </div>
              <div>
                Stok dikembalikan dan penjualan dikoreksi. Nota tetap tersimpan sebagai
                Dibatalkan.
              </div>
            </>
          ) : null
        }
        requireReason={true}
        reasonLabel="Alasan pembatalan (wajib)"
        reasonPlaceholder="Tulis alasan pembatalan nota..."
        presetReasons={VOID_PRESET_REASONS}
        confirmLabel="Batalkan Nota"
        cancelLabel="Kembali"
        isLoading={isVoiding}
        errorMessage={voidError}
        onConfirm={handleConfirmVoid}
      />
    </div>
  );
};

export default Reports;
