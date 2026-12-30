import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, getApiErrorMessage } from '../services/api';
import { useShiftStore } from '../stores/useShiftStore';
import type { ApiResponse, DashboardSummaryData } from '../types';
import {
  formatJam,
  formatQtyUnit,
  formatRupiah,
  formatTanggalIndo,
} from '../utils/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, SummaryStatCard } from '../components/ui/Card';

/**
 * Halaman Beranda (`02 Beranda.jpg`):
 * - Topbar: status shift (`Kasir Buka`), tombol `Tutup Kasir`, tombol biru `+ Mulai Transaksi Kasir`
 * - 4 Kartu Ringkasan angka besar (tanpa grafik rumit)
 * - Kartu `Barang Hampir Habis` (tombol ke `/kulakan`) & `Bon / Tempo Jatuh Tempo` (tombol ke `/pelanggan`)
 */
export const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { activeShift, setActiveShift } = useShiftStore();

  const [data, setData] = useState<DashboardSummaryData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const currentShift = data ? data.active_shift : activeShift;

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      {/* Topbar Beranda */}
      <header className="bg-surface border-b border-line px-5 py-3 min-h-[58px] flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink tracking-tight">Beranda</h1>

        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[13px] font-medium text-ink-muted mr-1">
            {formatTanggalIndo(new Date(), { withDayName: true })}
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
            onClick={() => navigate('/tutup-kasir')}
          >
            Tutup Kasir
          </Button>

          <Button
            type="button"
            variant="primary"
            onClick={() => navigate('/kasir')}
          >
            + Mulai Transaksi Kasir
          </Button>
        </div>
      </header>

      {/* Konten Utama Beranda */}
      <div className="p-5 space-y-4">
        {errorMsg ? (
          <Card className="p-6 border-danger bg-danger-soft/60 space-y-3">
            <div className="text-[18px] font-bold text-danger-ink">{errorMsg}</div>
            <Button variant="outline" onClick={() => void loadDashboard()}>
              Muat Ulang Beranda
            </Button>
          </Card>
        ) : isLoading && !data ? (
          <Card className="p-8 text-center text-[18px] font-semibold text-ink-muted">
            Memuat ringkasan harian Toko Bangunan Happy Jaya...
          </Card>
        ) : (
          <>
            {/* 4 Kartu Ringkasan Utama */}
            <section
              aria-label="Ringkasan Harian"
              className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5"
            >
              <SummaryStatCard
                title="Penjualan Hari Ini"
                value={formatRupiah(data?.penjualan_hari_ini.total ?? 0)}
                subtitle={`${data?.penjualan_hari_ini.jumlah_nota ?? 0} Nota`}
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
                subtitle={`${data?.total_bon_aktif.jumlah_pelanggan ?? 0} Pelanggan`}
                accent="warning"
                titleColorClass="text-warning"
              />
            </section>

            {/* 2 Panel Bawah: Barang Hampir Habis & Bon / Tempo Jatuh Tempo */}
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              {/* Kiri: Barang Hampir Habis */}
              <Card className="p-4">
                <h2 className="text-[15px] font-semibold text-danger leading-snug">
                  Barang Hampir Habis ({data?.barang_hampir_habis.total_count ?? 0})
                </h2>

                {!data || data.barang_hampir_habis.items.length === 0 ? (
                  <div className="mt-3 py-4 px-3.5 bg-success-soft/60 border border-success rounded-lg text-sm font-medium text-green-900">
                    Semua stok barang masih aman di atas batas minimal.
                  </div>
                ) : (
                  <div className="mt-2 divide-y divide-slate-200">
                    {data.barang_hampir_habis.items.map((item) => (
                      <div
                        key={item.id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink truncate">
                            {item.nama}
                          </div>
                          <div className="text-xs font-medium text-ink-muted tabular-nums">
                            Min {formatQtyUnit(item.stok_minimum, item.satuan_dasar)}
                          </div>
                        </div>
                        <div className="text-sm font-bold text-danger tabular-nums shrink-0">
                          {item.stok_saat_ini <= 0
                            ? 'Stok habis'
                            : `Sisa ${formatQtyUnit(item.stok_saat_ini, item.satuan_dasar)}`}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-4">
                  <Button
                    type="button"
                    variant="primary"
                    fullWidth
                    onClick={() => navigate('/kulakan')}
                  >
                    Pesan Barang ke Pemasok
                  </Button>
                </div>
              </Card>

              {/* Kanan: Bon / Tempo Jatuh Tempo */}
              <Card accent="warning" className="p-4">
                <h2 className="text-[15px] font-semibold text-warning leading-snug">
                  Bon / Tempo Jatuh Tempo
                </h2>

                {!data || data.bon_jatuh_tempo.items.length === 0 ? (
                  <div className="mt-3 py-4 px-3.5 bg-canvas border border-line rounded-lg text-sm font-medium text-ink-secondary">
                    Tidak ada bon / tempo pelanggan yang belum lunas saat ini.
                  </div>
                ) : (
                  <div className="mt-2 divide-y divide-slate-200">
                    {data.bon_jatuh_tempo.items.map((debt) => (
                      <div
                        key={debt.transaction_id}
                        className="py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-ink truncate">
                            {debt.nama_pelanggan}
                          </div>
                          <div className="text-xs font-medium text-ink-muted tabular-nums">
                            Sisa {formatRupiah(debt.sisa_tagihan)} — {debt.label_jatuh_tempo}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          onClick={() => navigate('/pelanggan')}
                          className="shrink-0"
                        >
                          Terima Cicilan
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            </section>
          </>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
