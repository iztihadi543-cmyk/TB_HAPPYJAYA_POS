import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  ChevronRight,
  Clock,
  CreditCard,
  Package,
  Plus,
  Receipt,
  ShoppingCart,
  Truck,
  Wallet,
} from 'lucide-react';
import maskotLogo from '../assets/maskot-happy-jaya.png';
import { api, getApiErrorMessage } from '../services/api';
import { useShiftStore } from '../stores/useShiftStore';
import type {
  ApiResponse,
  Customer,
  DashboardSummaryData,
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
import { ReceiveDebtPaymentModal } from '../components/customers/ReceiveDebtPaymentModal';

function formatCompactRupiah(val: number): string {
  const num = Number(val || 0);
  if (num <= 0) return 'Rp 0';
  if (num >= 1_000_000) {
    const jt = num / 1_000_000;
    const formatted = jt >= 10 ? jt.toFixed(0) : jt.toFixed(1).replace('.', ',');
    return `${formatted} jt`;
  }
  if (num >= 1_000) {
    return `${Math.round(num / 1_000)} rb`;
  }
  return formatRupiah(num);
}

/**
 * Halaman Beranda:
 * - Baris 1: 4 Kartu KPI Utama
 * - Baris 2: 4 Kartu Aksi Cepat
 * - Baris 3: Grafik Batang Penjualan 7 Hari Terakhir + Barang Hampir Habis
 * - Baris 4: Bon / Tempo Jatuh Tempo (modal Terima Cicilan langsung) + Transaksi Terakhir
 * - Baris 5: Ringkasan Stok per Kategori
 */
export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { activeShift, setActiveShift } = useShiftStore();

  const [data, setData] = useState<DashboardSummaryData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Modal Terima Cicilan langsung dari Beranda
  const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null);
  const [loadingPayCustomerId, setLoadingPayCustomerId] = useState<number | null>(null);

  const loadDashboard = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.get<ApiResponse<DashboardSummaryData>>('/dashboard');
      const payload = res.data.data;
      setData(payload);
      setActiveShift(payload.active_shift);
    } catch (err) {
      setErrorMsg(
        getApiErrorMessage(err, 'Gagal memuat ringkasan Beranda dari server lokal.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [setActiveShift]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (!feedbackMsg) return;
    const timer = window.setTimeout(() => setFeedbackMsg(null), 5000);
    return () => window.clearTimeout(timer);
  }, [feedbackMsg]);

  const handleOpenReceiveDebt = async (customerId: number | null) => {
    if (!customerId) {
      navigate('/pelanggan');
      return;
    }
    setLoadingPayCustomerId(customerId);
    try {
      const res = await api.get<ApiResponse<Customer>>(`/customers/${customerId}`);
      setPayingCustomer(res.data.data);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal memuat data pelanggan.'));
      navigate('/pelanggan');
    } finally {
      setLoadingPayCustomerId(null);
    }
  };

  const currentShift = data ? data.active_shift : activeShift;
  const sales7Days = data?.penjualan_7_hari || [];
  const maxSale7Days = Math.max(1, ...sales7Days.map((d) => d.total));
  const recentTx = data?.transaksi_terakhir || [];
  const categoryStocks = data?.stok_per_kategori || [];
  const lowStockCount = data?.barang_hampir_habis.total_count ?? 0;
  const dueDebtCount = data?.bon_jatuh_tempo.total_count ?? 0;

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      {/* Topbar Beranda */}
      <header className="shrink-0 bg-surface border-b border-line px-5 py-3 min-h-[64px] flex flex-wrap items-center justify-between gap-3 z-10">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-white border border-line p-1 flex items-center justify-center shrink-0 shadow-sm">
            <img
              src={maskotLogo}
              alt="Logo Happy Jaya"
              className="w-full h-full object-contain"
            />
          </div>
          <h1 className="text-lg font-bold text-ink tracking-tight leading-tight">
            HAPPY JAYA
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-medium text-ink-muted mr-1 inline-flex items-center gap-1.5">
            <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{formatTanggalIndo(new Date(), { withDayName: true })}</span>
          </span>

          {currentShift ? (
            <Badge variant="success" className="h-9 px-3">
              Kasir Buka ({formatJam(currentShift.waktu_buka)})
            </Badge>
          ) : (
            <Button
              type="button"
              variant="warning"
              size="sm"
              onClick={() => navigate('/buka-shift', { state: { from: '/' } })}
            >
              Buka Shift Kasir
            </Button>
          )}

          <Button
            type="button"
            variant="outline"
            leftIcon={<CreditCard className="w-4 h-4" aria-hidden="true" />}
            onClick={() => navigate('/tutup-kasir')}
          >
            Tutup Kasir
          </Button>

          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            onClick={() => navigate('/kasir')}
          >
            Mulai Transaksi Kasir
          </Button>
        </div>
      </header>

      {/* Area Konten Beranda */}
      <div className="flex-1 p-5 space-y-5">
          {feedbackMsg && (
            <div className="bg-success-soft border border-success rounded-xl px-4 py-3 text-sm font-semibold text-green-900 flex items-center justify-between gap-3">
              <span>{feedbackMsg}</span>
              <button
                type="button"
                onClick={() => setFeedbackMsg(null)}
                className="font-bold underline shrink-0"
              >
                Tutup
              </button>
            </div>
          )}

          {errorMsg ? (
            <Card className="p-6 border-danger bg-danger-soft/60 space-y-3">
              <div className="text-[18px] font-bold text-danger-ink">{errorMsg}</div>
              <Button variant="outline" onClick={() => void loadDashboard()}>
                Muat Ulang Beranda
              </Button>
            </Card>
          ) : isLoading && !data ? (
            <Card className="p-8 text-center text-[16px] font-semibold text-ink-muted">
              Memuat ringkasan harian Toko Bangunan Happy Jaya...
            </Card>
          ) : (
            <>
              {/* BARIS 1: 4 Kartu KPI Utama */}
              <section
                aria-label="Ringkasan Harian"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
              >
                <SummaryStatCard
                  title="Penjualan Hari Ini"
                  value={formatRupiah(data?.penjualan_hari_ini.total ?? 0)}
                  accent="primary"
                />
                <SummaryStatCard
                  title="Uang Tunai di Laci"
                  value={formatRupiah(data?.uang_tunai_di_laci.total ?? 0)}
                />
                <SummaryStatCard
                  title="Transfer & QRIS"
                  value={formatRupiah(data?.transfer_qris_hari_ini.total ?? 0)}
                />
                <SummaryStatCard
                  title="Total Bon / Utang"
                  value={formatRupiah(data?.total_bon_aktif.total ?? 0)}
                  accent="warning"
                  titleColorClass="text-warning"
                />
              </section>

              {/* BARIS 2: 4 Kartu Aksi Cepat */}
              <section
                aria-label="Aksi Cepat"
                className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
              >
                {[
                  {
                    title: 'Kasir',
                    desc: 'Mulai transaksi baru',
                    icon: ShoppingCart,
                    iconBg: 'bg-primary-soft text-primary',
                    path: '/kasir',
                  },
                  {
                    title: 'Terima Cicilan',
                    desc: `${dueDebtCount} bon perlu ditagih`,
                    icon: Wallet,
                    iconBg: 'bg-warning-soft text-warning',
                    path: '/pelanggan',
                  },
                  {
                    title: 'Buat PO',
                    desc: `${lowStockCount} barang di bawah batas`,
                    icon: Truck,
                    iconBg: 'bg-danger-soft text-danger',
                    path: '/kulakan',
                  },
                  {
                    title: 'Tutup Kasir',
                    desc: 'Hitung uang laci',
                    icon: CreditCard,
                    iconBg: 'bg-success-soft text-success',
                    path: '/tutup-kasir',
                  },
                ].map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.title}
                      type="button"
                      onClick={() => navigate(action.path)}
                      className="bg-surface border border-line rounded-xl shadow-sm p-4 flex items-center justify-between gap-3 text-left hover:border-primary hover:bg-slate-50/70 transition-colors group"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${action.iconBg}`}
                        >
                          <Icon className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[15px] font-bold text-ink truncate">
                            {action.title}
                          </div>
                          <div className="text-xs font-medium text-slate-500 truncate mt-0.5">
                            {action.desc}
                          </div>
                        </div>
                      </div>
                      <ChevronRight
                        className="w-4 h-4 text-slate-400 group-hover:text-primary shrink-0 transition-colors"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </section>

              {/* BARIS 3: Grafik Batang 7 Hari + Barang Hampir Habis */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Kiri: Penjualan 7 Hari Terakhir */}
                <Card className="lg:col-span-7 p-5 flex flex-col">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <h2 className="text-base font-bold text-ink">
                      Penjualan 7 Hari Terakhir
                    </h2>
                    <span className="text-xs font-medium text-slate-500">
                      Hari ini disorot biru tua
                    </span>
                  </div>

                  {sales7Days.length === 0 ? (
                    <div className="flex-1 flex items-center justify-center py-10 text-sm text-slate-500">
                      Belum ada data penjualan 7 hari terakhir.
                    </div>
                  ) : (
                    <div className="flex-1 flex items-end justify-between gap-2.5 sm:gap-4 pt-6 pb-1 min-h-[220px]">
                      {sales7Days.map((day) => {
                        const heightPct =
                          day.total > 0 ? Math.max(8, Math.round((day.total / maxSale7Days) * 100)) : 3;
                        return (
                          <div
                            key={day.tanggal}
                            title={`${day.label_hari} (${day.tanggal}): ${formatRupiah(day.total)} · ${day.jumlah_nota} nota`}
                            className="flex-1 flex flex-col items-center justify-end h-full min-w-0 group"
                          >
                            <div
                              className={[
                                'text-[11px] font-semibold tabular-nums mb-1.5 whitespace-nowrap',
                                day.is_today ? 'text-primary font-bold' : 'text-slate-500',
                              ].join(' ')}
                            >
                              {formatCompactRupiah(day.total)}
                            </div>
                            <div className="w-full max-w-[52px] h-[150px] flex items-end">
                              <div
                                style={{ height: `${heightPct}%` }}
                                className={[
                                  'w-full rounded-t-lg transition-all',
                                  day.is_today
                                    ? 'bg-primary'
                                    : day.total > 0
                                      ? 'bg-blue-200 group-hover:bg-blue-300'
                                      : 'bg-slate-200',
                                ].join(' ')}
                              />
                            </div>
                            <div
                              className={[
                                'mt-2 text-xs font-semibold',
                                day.is_today ? 'text-primary font-bold' : 'text-slate-600',
                              ].join(' ')}
                            >
                              {day.label_hari}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </Card>

                {/* Kanan: Barang Hampir Habis */}
                <Card className="lg:col-span-5 p-5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-base font-bold text-danger inline-flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Barang Hampir Habis ({lowStockCount})</span>
                      </h2>
                      {lowStockCount > 0 && (
                        <button
                          type="button"
                          onClick={() => navigate('/kulakan')}
                          className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold bg-danger-soft text-danger border border-danger/30 hover:bg-red-100 transition-colors"
                        >
                          Perlu PO
                        </button>
                      )}
                    </div>

                    {!data || data.barang_hampir_habis.items.length === 0 ? (
                      <div className="mt-3 py-4 px-3.5 bg-success-soft/60 border border-success rounded-lg text-sm font-medium text-green-900">
                        Semua stok barang masih aman di atas batas minimal.
                      </div>
                    ) : (
                      <div className="mt-3 divide-y divide-slate-200 max-h-[210px] overflow-y-auto pr-1">
                        {data.barang_hampir_habis.items.map((item) => (
                          <div
                            key={item.id}
                            className="py-2.5 flex items-center justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-semibold text-ink truncate">
                                {item.nama}
                              </div>
                              <div className="text-xs font-medium text-slate-500 tabular-nums">
                                Min {formatQtyUnit(item.stok_minimum, item.satuan_dasar)}
                              </div>
                            </div>
                            <Badge
                              variant={item.stok_saat_ini <= 0 ? 'danger' : 'warning'}
                              className="shrink-0 tabular-nums"
                            >
                              {item.stok_saat_ini <= 0
                                ? 'Stok habis'
                                : `Sisa ${formatQtyUnit(item.stok_saat_ini, item.satuan_dasar)}`}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-4">
                    <Button
                      type="button"
                      variant="primary"
                      fullWidth
                      leftIcon={<Truck className="w-4 h-4" aria-hidden="true" />}
                      onClick={() => navigate('/kulakan')}
                    >
                      Pesan Barang ke Pemasok
                    </Button>
                  </div>
                </Card>
              </section>

              {/* BARIS 4: Bon Jatuh Tempo + Transaksi Terakhir */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Kiri: Bon / Tempo Jatuh Tempo */}
                <Card accent="warning" className="lg:col-span-6 p-5 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-warning inline-flex items-center gap-1.5">
                      <Clock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Bon / Tempo Jatuh Tempo</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate('/pelanggan')}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Lihat semua
                    </button>
                  </div>

                  {!data || data.bon_jatuh_tempo.items.length === 0 ? (
                    <div className="mt-3 py-5 px-3.5 bg-canvas border border-line rounded-lg text-sm font-medium text-ink-secondary">
                      Tidak ada bon / tempo pelanggan yang belum lunas saat ini.
                    </div>
                  ) : (
                    <div className="mt-3 divide-y divide-slate-200 max-h-[260px] overflow-y-auto pr-1">
                      {data.bon_jatuh_tempo.items.map((debt) => (
                        <div
                          key={debt.transaction_id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-ink truncate">
                                {debt.nama_pelanggan}
                              </span>
                              <Badge
                                variant={
                                  debt.status_jatuh_tempo === 'TERLAMBAT' ||
                                  debt.status_jatuh_tempo === 'HARI_INI'
                                    ? 'danger'
                                    : debt.status_jatuh_tempo === 'BESOK'
                                      ? 'warning'
                                      : 'primary'
                                }
                              >
                                {debt.label_jatuh_tempo}
                              </Badge>
                            </div>
                            <div className="mt-0.5 text-sm font-semibold text-warning tabular-nums">
                              Sisa {formatRupiah(debt.sisa_tagihan)}
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="primary"
                            size="xs"
                            leftIcon={<Wallet className="w-3.5 h-3.5" aria-hidden="true" />}
                            isLoading={loadingPayCustomerId === debt.customer_id}
                            loadingText="Memuat..."
                            onClick={() => void handleOpenReceiveDebt(debt.customer_id)}
                            className="shrink-0"
                          >
                            Terima Cicilan
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>

                {/* Kanan: Transaksi Terakhir */}
                <Card className="lg:col-span-6 p-5 flex flex-col">
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h2 className="text-base font-bold text-ink inline-flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                      <span>Transaksi Terakhir</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate('/laporan')}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Lihat semua
                    </button>
                  </div>

                  {recentTx.length === 0 ? (
                    <div className="py-5 px-3.5 bg-canvas border border-line rounded-lg text-sm font-medium text-ink-secondary">
                      Belum ada transaksi tercatat.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-slate-200 rounded-lg">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50/80 border-b border-slate-200 text-xs font-semibold text-slate-600">
                            <th className="py-2.5 px-3">No. Nota</th>
                            <th className="py-2.5 px-3">Jam</th>
                            <th className="py-2.5 px-3">Pelanggan</th>
                            <th className="py-2.5 px-3 text-right">Total</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {recentTx.map((tx) => (
                            <tr key={tx.id} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-medium text-slate-800 tabular-nums whitespace-nowrap">
                                {tx.no_nota}
                              </td>
                              <td className="py-2.5 px-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                                {formatJam(tx.tanggal_transaksi)}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700 truncate max-w-[140px]">
                                {tx.pelanggan_nama}
                              </td>
                              <td className="py-2.5 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                                {formatRupiah(tx.total_akhir)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </Card>
              </section>

              {/* BARIS 5: Ringkasan Stok per Kategori */}
              <section aria-label="Ringkasan Stok per Kategori">
                <Card className="p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-ink inline-flex items-center gap-1.5">
                      <Package className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                      <span>Ringkasan Stok per Kategori</span>
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigate('/barang')}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      Kelola barang
                    </button>
                  </div>

                  {categoryStocks.length === 0 ? (
                    <div className="text-sm text-slate-500">
                      Belum ada kategori terdaftar.
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
                      {categoryStocks.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => navigate('/barang')}
                          className="bg-slate-50/80 border border-slate-200 rounded-xl p-3.5 text-left hover:border-primary hover:bg-primary-soft/30 transition-colors"
                        >
                          <div className="text-2xl font-bold text-ink tabular-nums leading-tight">
                            {cat.jumlah_barang}
                          </div>
                          <div className="mt-1 text-xs font-semibold text-slate-700 leading-snug line-clamp-2">
                            {cat.nama}
                          </div>
                          <div className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                            {formatDecimal(cat.total_stok)} unit stok
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </Card>
              </section>
            </>
          )}
      </div>

      {/* Modal Terima Cicilan langsung dari Beranda */}
      <ReceiveDebtPaymentModal
        isOpen={Boolean(payingCustomer)}
        onClose={() => setPayingCustomer(null)}
        customer={payingCustomer}
        onPaid={(msg) => {
          setFeedbackMsg(msg);
          void loadDashboard();
        }}
      />
    </div>
  );
};

export default Dashboard;
