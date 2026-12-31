import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, History, Plus } from 'lucide-react';
import { useShiftStore } from '../stores/useShiftStore';
import type { CashierShift } from '../types';
import {
  formatJam,
  formatRibuanInput,
  formatRupiah,
  formatTanggalIndo,
  parseRupiahInput,
} from '../utils/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, SummaryStatCard } from '../components/ui/Card';
import { CashExpenseModal } from '../components/shift/CashExpenseModal';

/**
 * Halaman Tutup Kasir (`15 Tutup Kasir.jpg`):
 * - Perhitungan: Modal Awal Laci + Penjualan Tunai - Pengeluaran Laci = Target Uang Laci
 * - Modal `+ Catat Pengeluaran Laci` (`26a`)
 * - Hitung selisih otomatis (hijau jika Rp 0), wajib isi catatan bila ada selisih
 */
export const Shift: React.FC = () => {
  const navigate = useNavigate();
  const { activeShift, isLoading, fetchActiveShift, closeShift } = useShiftStore();

  const [uangFisikStr, setUangFisikStr] = useState('');
  const [catatan, setCatatan] = useState('');
  const [isExpenseOpen, setIsExpenseOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [closedShift, setClosedShift] = useState<CashierShift | null>(null);

  useEffect(() => {
    void fetchActiveShift();
  }, [fetchActiveShift]);

  useEffect(() => {
    if (!feedbackMsg) return;
    const timer = window.setTimeout(() => setFeedbackMsg(null), 4500);
    return () => window.clearTimeout(timer);
  }, [feedbackMsg]);

  const hasFisikInput = uangFisikStr.trim().length > 0;
  const uangFisik = hasFisikInput ? parseRupiahInput(uangFisikStr) : 0;
  const targetUangLaci = activeShift ? activeShift.target_uang_laci : 0;
  const selisih = hasFisikInput ? uangFisik - targetUangLaci : 0;
  const hasSelisih = hasFisikInput && Math.abs(selisih) >= 0.01;
  const canCloseShift =
    Boolean(activeShift) &&
    hasFisikInput &&
    (!hasSelisih || catatan.trim().length > 0) &&
    !isClosing;

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeShift || !canCloseShift) return;
    setErrorMsg(null);

    setIsClosing(true);
    try {
      const closed = await closeShift({
        uang_fisik_laci: uangFisik,
        catatan_selisih: catatan.trim() || null,
      });
      setClosedShift(closed);
      setUangFisikStr('');
      setCatatan('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menutup shift kasir.');
    } finally {
      setIsClosing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      {/* Topbar Tutup Kasir */}
      <header className="bg-surface border-b border-line px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink leading-tight">
          Tutup Kasir
        </h1>

        {activeShift && !closedShift && (
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            onClick={() => setIsExpenseOpen(true)}
            className="bg-blue-600 hover:bg-blue-700 border-blue-600 text-white"
          >
            Catat Pengeluaran Laci
          </Button>
        )}
      </header>

      <div className="p-5 space-y-4">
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

        {/* STATE 1: SHIFT BARU SAJA DITUTUP */}
        {closedShift ? (
          <Card accent="success" className="max-w-[700px] mx-auto p-7 space-y-4">
            <div>
              <Badge variant="success">Shift selesai ditutup</Badge>
              <h2 className="mt-3 text-xl font-bold text-ink">
                Rekap Tutup Kasir
              </h2>
              <p className="mt-1 text-sm font-medium text-ink-muted">
                {formatTanggalIndo(closedShift.waktu_buka, { withDayName: true })} ·{' '}
                {formatJam(closedShift.waktu_buka)} – {formatJam(closedShift.waktu_tutup)}
              </p>
            </div>

            <div className="border-t-1.5 border-line pt-4 space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-ink-muted font-medium">Modal awal laci</span>
                <span className="font-bold text-ink tabular-nums">
                  {formatRupiah(closedShift.modal_awal)}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-ink-muted font-medium">Penjualan tunai</span>
                <span className="font-bold text-ink tabular-nums">
                  {formatRupiah(closedShift.total_penjualan_tunai)}
                </span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-ink-muted font-medium">Pengeluaran laci</span>
                <span className="font-bold text-danger tabular-nums">
                  {closedShift.total_pengeluaran_laci > 0
                    ? `− ${formatRupiah(closedShift.total_pengeluaran_laci)}`
                    : 'Rp 0'}
                </span>
              </div>
              <div className="border-t-1.5 border-line pt-3 flex justify-between gap-4 text-[15px]">
                <span className="font-bold text-ink">Target uang laci</span>
                <span className="font-extrabold text-ink tabular-nums">
                  {formatRupiah(closedShift.target_uang_laci)}
                </span>
              </div>
              <div className="flex justify-between gap-4 text-[15px]">
                <span className="font-bold text-ink">Uang tunai fisik</span>
                <span className="font-extrabold text-ink tabular-nums">
                  {formatRupiah(closedShift.uang_fisik_laci ?? 0)}
                </span>
              </div>
              <div className="border-t-1.5 border-line pt-3 flex justify-between gap-4 text-[22px]">
                <span className="font-bold text-ink">Selisih</span>
                <span
                  className={[
                    'font-extrabold tabular-nums',
                    (closedShift.selisih ?? 0) === 0
                      ? 'text-success'
                      : (closedShift.selisih ?? 0) < 0
                        ? 'text-danger'
                        : 'text-warning',
                  ].join(' ')}
                >
                  {(closedShift.selisih ?? 0) === 0
                    ? 'Rp 0 (Pas)'
                    : formatRupiah(closedShift.selisih ?? 0, { showPlus: true })}
                </span>
              </div>
              {closedShift.catatan_selisih && (
                <div className="bg-canvas border border-line rounded-xl px-4 py-3 text-sm text-ink-secondary">
                  <strong>Catatan:</strong> {closedShift.catatan_selisih}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                leftIcon={<History className="w-4 h-4" aria-hidden="true" />}
                onClick={() => navigate('/laporan')}
              >
                Lihat Riwayat Shift
              </Button>
              <Button variant="primary" onClick={() => navigate('/')}>
                Kembali ke Beranda
              </Button>
            </div>
          </Card>
        ) : isLoading && !activeShift ? (
          <Card className="p-8 text-center text-[18px] font-semibold text-ink-muted">
            Memeriksa status shift kasir aktif...
          </Card>
        ) : !activeShift ? (
          /* STATE 2: BELUM ADA SHIFT AKTIF */
          <Card className="max-w-[560px] mx-auto p-8 text-center space-y-4">
            <h2 className="text-xl font-bold text-ink">
              Belum ada shift kasir aktif
            </h2>
            <p className="text-sm font-medium text-ink-muted">
              Buka shift kasir terlebih dahulu dengan memasukkan modal awal laci sebelum
              mulai mencatat transaksi atau pengeluaran.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button variant="outline" onClick={() => navigate('/')}>
                Kembali ke Beranda
              </Button>
              <Button
                variant="primary"
                size="lg"
                onClick={() => navigate('/buka-shift', { state: { from: '/tutup-kasir' } })}
              >
                Buka Shift Kasir
              </Button>
            </div>
          </Card>
        ) : (
          /* STATE 3: SHIFT AKTIF (15 Tutup Kasir.jpg) */
          <>
            {/* 3 Kartu Ringkasan Atas */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
              <SummaryStatCard
                title="Shift aktif"
                value={formatJam(activeShift.waktu_buka)}
                subtitle={formatTanggalIndo(activeShift.waktu_buka, {
                  withDayName: true,
                })}
                accent="success"
                titleColorClass="text-success"
              />
              <SummaryStatCard
                title="Penjualan hari ini"
                value={formatRupiah(activeShift.ringkasan_penjualan.total_penjualan)}
                subtitle={`${activeShift.ringkasan_penjualan.jumlah_nota} nota tercatat`}
              />
              <SummaryStatCard
                title="Target uang laci"
                value={formatRupiah(activeShift.target_uang_laci)}
              />
            </section>

            {/* Grid 2 Kolom */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Kiri: Form Hitung Uang Tunai */}
              <Card className="lg:col-span-7 p-6">
                <form onSubmit={handleCloseShift} className="space-y-4">
                    <h2 className="text-base font-semibold text-ink">
                      Hitung uang tunai
                    </h2>

                  <div>
                    <label htmlFor="shift-uang-fisik" className="hj-label">
                      Uang tunai fisik (Rp)
                    </label>
                    <input
                      id="shift-uang-fisik"
                      type="text"
                      inputMode="numeric"
                      value={uangFisikStr}
                      onChange={(e) => {
                        setUangFisikStr(
                          e.target.value.trim() ? formatRibuanInput(e.target.value) : ''
                        );
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder="Contoh: 5.550.000"
                      className="w-full h-11 px-3.5 bg-surface border border-line rounded-lg text-xl font-bold text-ink tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                      disabled={isClosing}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="shift-catatan"
                      className={[
                        'block text-sm font-semibold mb-1.5',
                        hasSelisih ? 'text-danger' : 'text-ink',
                      ].join(' ')}
                    >
                      {hasSelisih
                        ? 'Catatan selisih (wajib diisi karena ada selisih)'
                        : 'Catatan shift (opsional)'}
                    </label>
                    <input
                      id="shift-catatan"
                      type="text"
                      value={catatan}
                      onChange={(e) => {
                        setCatatan(e.target.value);
                        if (errorMsg) setErrorMsg(null);
                      }}
                      placeholder={
                        hasSelisih
                          ? 'Jelaskan penyebab selisih uang di laci...'
                          : 'Tulis catatan jika diperlukan'
                      }
                      className="hj-input"
                      disabled={isClosing}
                    />
                  </div>

                  <div className="border-t border-line pt-3.5 flex items-center justify-between gap-4">
                    <span className="text-sm font-semibold text-ink">
                      Selisih uang tunai
                    </span>
                    <span
                      className={[
                        'text-2xl font-bold tabular-nums',
                        !hasFisikInput
                          ? 'text-ink-muted'
                          : selisih === 0
                            ? 'text-success'
                            : selisih < 0
                              ? 'text-danger'
                              : 'text-warning',
                      ].join(' ')}
                    >
                      {!hasFisikInput
                        ? '—'
                        : selisih === 0
                          ? 'Rp 0 (Pas)'
                          : formatRupiah(selisih, { showPlus: true })}
                    </span>
                  </div>

                  {errorMsg && (
                    <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-danger-ink">
                      {errorMsg}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => navigate('/')}
                      disabled={isClosing}
                    >
                      Kembali
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="lg"
                      leftIcon={<CheckCircle2 className="w-4 h-4" aria-hidden="true" />}
                      disabled={!canCloseShift}
                      isLoading={isClosing}
                      loadingText="Menutup shift..."
                    >
                      Tutup Shift
                    </Button>
                  </div>
                </form>
              </Card>

              {/* Kanan: 2 Kartu Bertumpuk */}
              <div className="lg:col-span-5 space-y-5">
                {/* Kartu Perhitungan Uang Laci */}
                <Card className="p-5 space-y-4">
                  <h2 className="text-lg font-bold text-ink">
                    Perhitungan uang laci
                  </h2>

                  <div className="space-y-3.5 text-[15px]">
                    <div className="flex justify-between gap-4">
                      <span className="text-ink-muted font-medium">Modal awal laci</span>
                      <span className="text-base font-semibold text-ink tabular-nums">
                        {formatRupiah(activeShift.perhitungan_laci.modal_awal)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-ink-muted font-medium">Penjualan tunai</span>
                      <span className="text-base font-semibold text-ink tabular-nums">
                        {formatRupiah(activeShift.perhitungan_laci.penjualan_tunai)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-ink-muted font-medium">Pengeluaran laci</span>
                      <span
                        className={[
                          'text-base font-semibold tabular-nums',
                          activeShift.perhitungan_laci.pengeluaran_laci > 0
                            ? 'text-danger'
                            : 'text-ink',
                        ].join(' ')}
                      >
                        {activeShift.perhitungan_laci.pengeluaran_laci > 0
                          ? `− ${formatRupiah(activeShift.perhitungan_laci.pengeluaran_laci)}`
                          : 'Rp 0'}
                      </span>
                    </div>
                  </div>

                  <div className="border-t-1.5 border-line pt-4 flex items-baseline justify-between gap-4">
                    <span className="text-base font-bold text-ink">Target uang laci</span>
                    <span className="text-xl font-bold text-ink tabular-nums">
                      {formatRupiah(activeShift.perhitungan_laci.target_uang_laci)}
                    </span>
                  </div>

                  {activeShift.cash_expenses.length > 0 && (
                    <div className="border-t-1.5 border-line pt-3.5 space-y-2">
                      <div className="text-sm font-semibold text-ink">
                        Riwayat pengeluaran laci ({activeShift.cash_expenses.length})
                      </div>
                      <div className="space-y-2 max-h-[160px] overflow-y-auto pr-1">
                        {activeShift.cash_expenses.map((exp) => (
                          <div
                            key={exp.id}
                            className="flex items-start justify-between gap-3 text-sm"
                          >
                            <span className="text-ink-secondary font-medium">
                              {exp.keterangan}
                            </span>
                            <span className="font-semibold text-danger tabular-nums shrink-0">
                              − {formatRupiah(exp.nominal)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </Card>

                {/* Kartu Ringkasan Penjualan */}
                <Card className="p-5 space-y-4">
                  <h2 className="text-lg font-bold text-ink">
                    Ringkasan penjualan
                  </h2>

                  <div className="space-y-3.5 text-[15px]">
                    <div className="flex justify-between gap-4">
                      <span className="text-ink-muted font-medium">Jumlah nota</span>
                      <span className="text-base font-semibold text-ink tabular-nums">
                        {activeShift.ringkasan_penjualan.jumlah_nota} nota
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-ink-muted font-medium">Transfer &amp; QRIS</span>
                      <span className="text-base font-semibold text-ink tabular-nums">
                        {formatRupiah(activeShift.ringkasan_penjualan.transfer_qris)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-ink-muted font-medium">Bon / Tempo</span>
                      <span className="text-base font-semibold text-ink tabular-nums">
                        {formatRupiah(activeShift.ringkasan_penjualan.bon_tempo)}
                      </span>
                    </div>
                  </div>

                  <div className="border-t-1.5 border-line pt-4 flex items-baseline justify-between gap-4">
                    <span className="text-base font-bold text-ink">
                      Total penjualan
                    </span>
                    <span className="text-2xl font-bold text-ink tabular-nums">
                      {formatRupiah(activeShift.ringkasan_penjualan.total_penjualan)}
                    </span>
                  </div>
                </Card>
              </div>
            </section>
          </>
        )}
      </div>

      {/* Modal 26a: Catat Pengeluaran Laci */}
      {activeShift && (
        <CashExpenseModal
          isOpen={isExpenseOpen}
          onClose={() => setIsExpenseOpen(false)}
          activeShift={activeShift}
          onRecorded={(msg) => setFeedbackMsg(msg)}
        />
      )}
    </div>
  );
};

export default Shift;
