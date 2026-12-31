import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeftRight,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../services/api';
import type {
  ApiResponse,
  PaginationMeta,
  ProductReturnItem,
  StockAlertItem,
  StockMovementItem,
} from '../types';
import { formatQtyUnit, formatTanggalIndo } from '../utils/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, SummaryStatCard } from '../components/ui/Card';
import {
  StockAdjustmentModal,
  type StockModalMode,
} from '../components/inventory/StockAdjustmentModal';

interface AlertSummary {
  barang_aktif: number;
  hampir_habis: number;
  stok_habis: number;
  total_kategori: number;
}

interface AlertsApiData {
  items: StockAlertItem[];
  summary: AlertSummary;
}

interface MovementsApiData {
  items: StockMovementItem[];
  pagination: PaginationMeta;
}

interface ReturnsApiData {
  items: ProductReturnItem[];
  pagination: PaginationMeta;
}

const DEFAULT_SUMMARY: AlertSummary = {
  barang_aktif: 0,
  hampir_habis: 0,
  stok_habis: 0,
  total_kategori: 0,
};

const PAGE_LIMIT = 20;

const MONTHS = [
  { value: '', label: 'Semua bulan' },
  { value: '1', label: 'Januari' },
  { value: '2', label: 'Februari' },
  { value: '3', label: 'Maret' },
  { value: '4', label: 'April' },
  { value: '5', label: 'Mei' },
  { value: '6', label: 'Juni' },
  { value: '7', label: 'Juli' },
  { value: '8', label: 'Agustus' },
  { value: '9', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' },
];

/**
 * Halaman Stok & Retur (`12`, `23`, `23a`):
 * - 3 kartu ringkasan: Barang aktif, Hampir habis, Stok habis
 * - 3 tab: `Peringatan stok`, `Mutasi stok`, `Riwayat retur`
 * - Modal Sesuaikan Stok / Opname (`24`) & Catat Retur (`24a`) tanpa PIN Admin
 */
export const Inventory: React.FC = () => {
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<'alerts' | 'movements' | 'returns'>('alerts');

  const [summary, setSummary] = useState<AlertSummary>(DEFAULT_SUMMARY);
  const [alerts, setAlerts] = useState<StockAlertItem[]>([]);
  const [isLoadingAlerts, setIsLoadingAlerts] = useState(true);

  const [movements, setMovements] = useState<StockMovementItem[]>([]);
  const [movPagination, setMovPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    total_pages: 1,
  });
  const [movPage, setMovPage] = useState(1);
  const [movType, setMovType] = useState('');
  const [isLoadingMov, setIsLoadingMov] = useState(false);

  const [returns, setReturns] = useState<ProductReturnItem[]>([]);
  const [retPagination, setRetPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    total_pages: 1,
  });
  const [retPage, setRetPage] = useState(1);
  const [retType, setRetType] = useState('');
  const [isLoadingRet, setIsLoadingRet] = useState(false);

  // Filter umum
  const [searchDraft, setSearchDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [alertStatusFilter, setAlertStatusFilter] = useState('');
  const [selectedMonth, setSelectedMonth] = useState('');
  const [selectedYear, setSelectedYear] = useState(String(new Date().getFullYear()));

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<StockModalMode>('opname');
  const [modalProductId, setModalProductId] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchDraft.trim());
      setMovPage(1);
      setRetPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  useEffect(() => {
    if (!feedbackMsg) return;
    const timer = window.setTimeout(() => setFeedbackMsg(null), 5000);
    return () => window.clearTimeout(timer);
  }, [feedbackMsg]);

  const loadAlerts = useCallback(async () => {
    setIsLoadingAlerts(true);
    setErrorMsg(null);
    try {
      const params: Record<string, string> = {};
      if (searchQuery) params.search = searchQuery;
      if (alertStatusFilter) params.status_stok = alertStatusFilter;

      const res = await api.get<ApiResponse<AlertsApiData>>('/inventory/alerts', {
        params,
      });
      setAlerts(res.data.data.items || []);
      const nextSummary = res.data.data.summary || DEFAULT_SUMMARY;
      setSummary({
        ...DEFAULT_SUMMARY,
        ...nextSummary,
      });
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsLoadingAlerts(false);
    }
  }, [searchQuery, alertStatusFilter]);

  const loadMovements = useCallback(async () => {
    setIsLoadingMov(true);
    setErrorMsg(null);
    try {
      const params: Record<string, string | number> = {
        page: movPage,
        limit: PAGE_LIMIT,
      };
      if (searchQuery) params.search = searchQuery;
      if (movType) params.tipe = movType;
      if (selectedMonth) {
        params.month = Number(selectedMonth);
        params.year = Number(selectedYear);
      }

      const res = await api.get<ApiResponse<MovementsApiData>>('/inventory/movements', {
        params,
      });
      setMovements(res.data.data.items || []);
      setMovPagination(
        res.data.data.pagination || {
          page: 1,
          limit: PAGE_LIMIT,
          total: 0,
          total_pages: 1,
        }
      );
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsLoadingMov(false);
    }
  }, [movPage, searchQuery, movType, selectedMonth, selectedYear]);

  const loadReturns = useCallback(async () => {
    setIsLoadingRet(true);
    setErrorMsg(null);
    try {
      const params: Record<string, string | number> = {
        page: retPage,
        limit: PAGE_LIMIT,
      };
      if (searchQuery) params.search = searchQuery;
      if (retType) params.tipe_retur = retType;
      if (selectedMonth) {
        params.month = Number(selectedMonth);
        params.year = Number(selectedYear);
      }

      const res = await api.get<ApiResponse<ReturnsApiData>>('/inventory/returns', {
        params,
      });
      setReturns(res.data.data.items || []);
      setRetPagination(
        res.data.data.pagination || {
          page: 1,
          limit: PAGE_LIMIT,
          total: 0,
          total_pages: 1,
        }
      );
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsLoadingRet(false);
    }
  }, [retPage, searchQuery, retType, selectedMonth, selectedYear]);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  useEffect(() => {
    if (activeTab === 'movements') void loadMovements();
    if (activeTab === 'returns') void loadReturns();
  }, [activeTab, loadMovements, loadReturns]);

  const openModal = (mode: StockModalMode, productId: number | null = null) => {
    setModalMode(mode);
    setModalProductId(productId);
    setModalOpen(true);
  };

  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];

  return (
    <div className="p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold text-ink leading-tight">
          Stok &amp; Retur
        </h1>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline-primary"
            size="lg"
            leftIcon={<SlidersHorizontal className="w-4 h-4" aria-hidden="true" />}
            onClick={() => openModal('opname')}
          >
            Sesuaikan Stok
          </Button>
          <Button
            variant="danger"
            size="lg"
            leftIcon={<RotateCcw className="w-4 h-4" aria-hidden="true" />}
            onClick={() => openModal('return')}
          >
            Catat Retur
          </Button>
        </div>
      </div>

      {/* 4 Kartu Ringkasan (seragam dengan Daftar Barang) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <SummaryStatCard
          title="Total Barang"
          value={`${summary.barang_aktif} jenis`}
          accent="primary"
        />
        <SummaryStatCard
          title="Hampir Habis"
          value={`${summary.hampir_habis} barang`}
          accent={summary.hampir_habis > 0 ? 'warning' : 'success'}
          titleColorClass="text-warning"
        />
        <SummaryStatCard
          title="Stok Habis"
          value={`${summary.stok_habis} barang`}
          accent={summary.stok_habis > 0 ? 'danger' : 'success'}
          titleColorClass="text-danger"
        />
        <SummaryStatCard
          title="Kategori"
          value={`${summary.total_kategori} kategori`}
        />
      </div>

      {feedbackMsg && (
        <div className="bg-success-soft border border-success rounded-xl px-4 py-3 text-sm font-bold text-green-900">
          {feedbackMsg}
        </div>
      )}
      {errorMsg && (
        <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-bold text-red-900">
          {errorMsg}
        </div>
      )}

      {/* Tab & Filter */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'alerts', label: 'Peringatan Stok', icon: AlertTriangle },
                { id: 'movements', label: 'Mutasi Stok', icon: ArrowLeftRight },
                { id: 'returns', label: 'Riwayat Retur', icon: RotateCcw },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={[
                    'h-10 px-4 rounded-lg text-sm font-semibold border transition-colors inline-flex items-center gap-1.5',
                    activeTab === tab.id
                      ? 'bg-sidebar text-white border-sidebar'
                      : 'bg-surface text-ink border-line hover:bg-slate-100',
                  ].join(' ')}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="relative flex-1 min-w-[240px] max-w-[380px]">
            <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              className="hj-input pl-9"
              placeholder={
                activeTab === 'alerts'
                  ? 'Cari nama barang atau merek...'
                  : 'Cari barang, nota, atau alasan...'
              }
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
            />
          </div>
        </div>

        {/* Sub-filter sesuai tab */}
        <div className="flex flex-wrap items-center gap-3">
          {activeTab === 'alerts' && (
            <select
              className="hj-select w-auto min-w-[220px]"
              value={alertStatusFilter}
              onChange={(e) => setAlertStatusFilter(e.target.value)}
            >
              <option value="">Semua peringatan stok</option>
              <option value="HABIS">Stok habis (0)</option>
              <option value="HAMPIR_HABIS">Hampir habis saja</option>
            </select>
          )}

          {activeTab === 'movements' && (
            <select
              className="hj-select w-auto min-w-[220px]"
              value={movType}
              onChange={(e) => {
                setMovType(e.target.value);
                setMovPage(1);
              }}
            >
              <option value="">Semua sumber mutasi</option>
              <option value="MASUK_KULAKAN">Penerimaan PO</option>
              <option value="KELUAR_PENJUALAN">Penjualan</option>
              <option value="RETUR_PELANGGAN">Retur pelanggan</option>
              <option value="RETUR_PEMASOK">Retur pemasok</option>
              <option value="OPNAME">Opname</option>
              <option value="VOID">Void transaksi</option>
            </select>
          )}

          {activeTab === 'returns' && (
            <select
              className="hj-select w-auto min-w-[220px]"
              value={retType}
              onChange={(e) => {
                setRetType(e.target.value);
                setRetPage(1);
              }}
            >
              <option value="">Semua jenis retur</option>
              <option value="PELANGGAN">Dari pelanggan</option>
              <option value="PEMASOK">Ke pemasok</option>
            </select>
          )}

          {(activeTab === 'movements' || activeTab === 'returns') && (
            <>
              <select
                className="hj-select w-auto min-w-[180px]"
                value={selectedMonth}
                onChange={(e) => {
                  setSelectedMonth(e.target.value);
                  setMovPage(1);
                  setRetPage(1);
                }}
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>

              {selectedMonth && (
                <select
                  className="hj-select w-auto min-w-[120px]"
                  value={selectedYear}
                  onChange={(e) => {
                    setSelectedYear(e.target.value);
                    setMovPage(1);
                    setRetPage(1);
                  }}
                >
                  {yearOptions.map((yr) => (
                    <option key={yr} value={String(yr)}>
                      {yr}
                    </option>
                  ))}
                </select>
              )}
            </>
          )}
        </div>
      </Card>

      {/* Tab 1: Peringatan Stok */}
      {activeTab === 'alerts' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-sm font-semibold text-slate-600">
                  <th className="py-3 px-4">Barang</th>
                  <th className="py-3 px-4 text-right">Stok Saat Ini</th>
                  <th className="py-3 px-4 text-right">Batas Minimum</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {isLoadingAlerts ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 font-medium">
                      Memuat daftar peringatan stok...
                    </td>
                  </tr>
                ) : alerts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-success font-medium">
                      Semua stok barang aman.
                    </td>
                  </tr>
                ) : (
                  alerts.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 align-middle">
                        <div className="text-[15px] font-semibold text-slate-900">{item.nama}</div>
                        <div className="mt-0.5 text-xs text-slate-500 leading-snug">
                          {item.kategori_nama || 'Tanpa kategori'}
                          {item.merek ? ` · ${item.merek}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle text-right text-sm font-semibold tabular-nums">
                        <span
                          className={
                            item.status_stok === 'HABIS' ? 'text-danger' : 'text-warning'
                          }
                        >
                          {formatQtyUnit(item.stok_saat_ini, item.satuan_dasar)}
                        </span>
                      </td>
                      <td className="py-3 px-4 align-middle text-right text-sm font-medium tabular-nums text-slate-500">
                        {formatQtyUnit(item.stok_minimum, item.satuan_dasar)}
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <Badge
                          variant={item.status_stok === 'HABIS' ? 'danger' : 'warning'}
                        >
                          {item.status_stok === 'HABIS' ? 'Habis' : 'Hampir habis'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="xs"
                            leftIcon={<SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() => openModal('opname', item.id)}
                          >
                            Opname
                          </Button>
                          <Button
                            variant="primary"
                            size="xs"
                            leftIcon={<Plus className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() =>
                              navigate('/kulakan', {
                                state: { preselectProductId: item.id },
                              })
                            }
                          >
                            Buat PO
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Tab 2: Mutasi Stok */}
      {activeTab === 'movements' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-sm font-semibold text-slate-600">
                  <th className="py-3 px-4">Waktu</th>
                  <th className="py-3 px-4">Barang</th>
                  <th className="py-3 px-4">Sumber Mutasi</th>
                  <th className="py-3 px-4 text-right">Masuk</th>
                  <th className="py-3 px-4 text-right">Keluar</th>
                  <th className="py-3 px-4">Catatan / Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {isLoadingMov ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 font-medium">
                      Memuat mutasi stok...
                    </td>
                  </tr>
                ) : movements.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 font-medium">
                      Belum ada riwayat mutasi stok untuk filter ini.
                    </td>
                  </tr>
                ) : (
                  movements.map((mv) => (
                    <tr key={mv.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 align-middle whitespace-nowrap text-[13.5px] text-slate-700 tabular-nums">
                        {formatTanggalIndo(mv.created_at, {
                          shortMonth: true,
                          withTime: true,
                        })}
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <div className="text-[15px] font-semibold text-slate-900">{mv.nama_barang || '—'}</div>
                        <div className="mt-0.5 text-xs text-slate-500 leading-snug">
                          Oleh: {mv.dicatat_oleh || 'Sistem'}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <Badge
                          variant={
                            mv.tipe === 'MASUK_KULAKAN' || mv.tipe === 'RETUR_PELANGGAN'
                              ? 'success'
                              : mv.tipe === 'OPNAME'
                                ? 'primary'
                                : mv.tipe === 'VOID'
                                  ? 'warning'
                                  : 'neutral'
                          }
                        >
                          {mv.sumber_mutasi}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 align-middle text-right text-sm font-semibold text-success tabular-nums">
                        {mv.masuk > 0
                          ? `+ ${formatQtyUnit(mv.masuk, mv.satuan_dasar || '')}`
                          : '—'}
                      </td>
                      <td className="py-3 px-4 align-middle text-right text-sm font-semibold text-danger tabular-nums">
                        {mv.keluar > 0
                          ? `− ${formatQtyUnit(mv.keluar, mv.satuan_dasar || '')}`
                          : '—'}
                      </td>
                      <td className="py-3 px-4 align-middle text-xs text-slate-500 leading-snug max-w-[300px]">
                        {mv.catatan || '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {movPagination.total_pages > 1 && (
            <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-slate-200 bg-slate-50/80">
              <span className="text-xs text-slate-500">
                Halaman {movPagination.page} dari {movPagination.total_pages} (
                {movPagination.total} mutasi)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={movPagination.page <= 1}
                  onClick={() => setMovPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={movPagination.page >= movPagination.total_pages}
                  onClick={() =>
                    setMovPage((p) => Math.min(movPagination.total_pages, p + 1))
                  }
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Tab 3: Riwayat Retur */}
      {activeTab === 'returns' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-sm font-semibold text-slate-600">
                  <th className="py-3 px-4">No. Retur &amp; Waktu</th>
                  <th className="py-3 px-4">Jenis</th>
                  <th className="py-3 px-4">Barang</th>
                  <th className="py-3 px-4 text-right">Jumlah</th>
                  <th className="py-3 px-4">Referensi &amp; Alasan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {isLoadingRet ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 font-medium">
                      Memuat riwayat retur...
                    </td>
                  </tr>
                ) : returns.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 font-medium">
                      Belum ada riwayat retur barang.
                    </td>
                  </tr>
                ) : (
                  returns.map((ret) => (
                    <tr key={ret.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 align-middle whitespace-nowrap">
                        <div className="text-[13.5px] font-medium text-slate-800 tabular-nums">
                          {ret.no_retur}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {formatTanggalIndo(ret.created_at, {
                            shortMonth: true,
                            withTime: true,
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <Badge
                          variant={
                            ret.tipe_retur === 'PELANGGAN' ? 'success' : 'danger'
                          }
                        >
                          {ret.jenis_retur_label}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 align-middle text-[15px] font-semibold text-slate-900">
                        {ret.nama_barang || '—'}
                      </td>
                      <td
                        className={[
                          'py-3 px-4 align-middle text-right text-sm font-semibold tabular-nums',
                          ret.tipe_retur === 'PELANGGAN' ? 'text-success' : 'text-danger',
                        ].join(' ')}
                      >
                        {ret.tipe_retur === 'PELANGGAN' ? '+ ' : '− '}
                        {formatQtyUnit(ret.qty, ret.satuan_dasar || '')}
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <div className="text-xs font-medium text-slate-700 leading-snug">{ret.alasan}</div>
                        <div className="mt-0.5 text-xs text-slate-500 leading-snug">
                          {ret.no_nota ? `Nota: ${ret.no_nota} · ` : ''}
                          {ret.nama_pemasok ? `Pemasok: ${ret.nama_pemasok} · ` : ''}
                          Dicatat: {ret.dicatat_oleh || 'Admin'}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {retPagination.total_pages > 1 && (
            <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-slate-200 bg-slate-50/80">
              <span className="text-xs text-slate-500">
                Halaman {retPagination.page} dari {retPagination.total_pages} (
                {retPagination.total} retur)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={retPagination.page <= 1}
                  onClick={() => setRetPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={retPagination.page >= retPagination.total_pages}
                  onClick={() =>
                    setRetPage((p) => Math.min(retPagination.total_pages, p + 1))
                  }
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Modal Sesuaikan Stok / Catat Retur */}
      <StockAdjustmentModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        initialMode={modalMode}
        preselectedProductId={modalProductId}
        onSuccess={(msg, mode) => {
          setFeedbackMsg(msg);
          void loadAlerts();
          if (mode === 'opname' && activeTab === 'movements') {
            void loadMovements();
          } else if (mode === 'return') {
            if (activeTab === 'returns') void loadReturns();
            if (activeTab === 'movements') void loadMovements();
          }
        }}
      />
    </div>
  );
};

export default Inventory;
