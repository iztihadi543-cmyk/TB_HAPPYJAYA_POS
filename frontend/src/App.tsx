import React, { useEffect, useState } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  AppLayout,
  Badge,
  Button,
  Card,
  ConfirmDangerModal,
  ReprintReceiptModal,
} from './components';
import { useAuthStore } from './stores/useAuthStore';
import { useShiftStore } from './stores/useShiftStore';
import type { Transaction } from './types';
import { formatJam, formatTanggalIndo } from './utils/format';
import Pos from './pages/Pos';

const SAMPLE_TRANSACTION: Transaction = {
  id: 1,
  no_nota: 'NT-261229-031',
  tanggal_transaksi: new Date().toISOString(),
  user_id: 1,
  kasir: { id: 1, nama: 'Pemilik Happy Jaya', username: 'admin' },
  customer_id: null,
  customer: null,
  tipe_pembeli: 'ECERAN',
  metode_bayar: 'TUNAI',
  subtotal: 716000,
  diskon: 20000,
  total_akhir: 696000,
  uang_diterima: 700000,
  kembalian: 4000,
  status: 'LUNAS',
  jatuh_tempo: null,
  sisa_tagihan: 0,
  bukti_bayar_url: null,
  void_reason: null,
  void_approved_by: null,
  items: [
    {
      id: 1,
      transaction_id: 1,
      product_id: 1,
      nama_barang: 'Semen Tiga Roda 50kg',
      satuan_dasar: 'sak',
      nama_satuan: 'sak',
      qty: 10,
      harga_saat_transaksi: 68000,
      subtotal: 680000,
    },
    {
      id: 2,
      transaction_id: 1,
      product_id: 2,
      nama_barang: 'Paku Beton 5cm',
      satuan_dasar: 'kg',
      nama_satuan: 'kg',
      qty: 1.5,
      harga_saat_transaksi: 24000,
      subtotal: 36000,
    },
  ],
};

const SectionPlaceholder: React.FC<{ title: string; subtitle: string }> = ({
  title,
  subtitle,
}) => {
  const { activeShift } = useShiftStore();
  const [isReprintOpen, setIsReprintOpen] = useState(false);
  const [isDangerOpen, setIsDangerOpen] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div className="p-7 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[30px] font-extrabold text-ink leading-tight">{title}</h1>
          <p className="mt-1 text-[16px] font-medium text-ink-muted">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[16px] font-medium text-ink-muted">
            {formatTanggalIndo(new Date(), { withDayName: true })}
          </span>
          {activeShift ? (
            <Badge variant="success">
              Kasir Buka ({formatJam(activeShift.waktu_buka)})
            </Badge>
          ) : (
            <Badge variant="warning">Shift Belum Dibuka</Badge>
          )}
        </div>
      </div>

      <Card className="p-6 space-y-4">
        <div>
          <p className="text-[18px] font-bold text-ink">
            Fondasi halaman <span className="text-primary">{title}</span> siap dihubungkan.
          </p>
          <p className="mt-1 text-[16px] text-ink-muted">
            Design system senior-friendly, HTTP client JWT, Zustand stores, Sidebar 9 menu,
            komponen konfirmasi merah tanpa PIN, dan IPC cetak nota thermal 58mm/80mm telah aktif.
          </p>
        </div>

        {feedback && (
          <div className="bg-success-soft border-1.5 border-success rounded-[8px] px-4 py-3 text-[16px] font-semibold text-green-900">
            {feedback}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button
            variant="outline-primary"
            onClick={() => setIsReprintOpen(true)}
          >
            Uji Cetak / Simulasi Nota (58mm & 80mm)
          </Button>
          <Button
            variant="outline-danger"
            onClick={() => setIsDangerOpen(true)}
          >
            Uji Dialog Konfirmasi Merah (Tanpa PIN)
          </Button>
        </div>
      </Card>

      <ReprintReceiptModal
        isOpen={isReprintOpen}
        onClose={() => setIsReprintOpen(false)}
        transaction={SAMPLE_TRANSACTION}
        onPrinted={(msg) => setFeedback(msg)}
      />

      <ConfirmDangerModal
        isOpen={isDangerOpen}
        onClose={() => setIsDangerOpen(false)}
        title="Batalkan transaksi?"
        subtitle="Periksa nota dan isi alasan sebelum melanjutkan."
        warningSummary={
          <>
            <div className="font-bold">NT-261229-031 · Tunai · Rp 696.000</div>
            <div>
              Stok dikembalikan dan penjualan dikoreksi. Nota tetap tersimpan sebagai Dibatalkan.
            </div>
          </>
        }
        reasonLabel="Alasan pembatalan (wajib)"
        presetReasons={[
          'Pelanggan membatalkan pembelian',
          'Salah input barang atau jumlah',
          'Salah pilih metode pembayaran',
        ]}
        confirmLabel="Batalkan Transaksi"
        cancelLabel="Kembali"
        onConfirm={(reason) => {
          setFeedback(`Contoh konfirmasi berhasil dicatat dengan alasan: "${reason}"`);
          setIsDangerOpen(false);
        }}
      />
    </div>
  );
};

export const App: React.FC = () => {
  const { checkSession } = useAuthStore();

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  return (
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route
            path="/"
            element={
              <SectionPlaceholder
                title="Beranda"
                subtitle="Ringkasan penjualan harian, stok menipis, dan bon jatuh tempo"
              />
            }
          />
          <Route path="/kasir" element={<Pos />} />
          <Route
            path="/barang"
            element={
              <SectionPlaceholder
                title="Daftar Barang"
                subtitle="Kelola stok, harga eceran, dan harga reseller"
              />
            }
          />
          <Route
            path="/pelanggan"
            element={
              <SectionPlaceholder
                title="Pelanggan & Bon"
                subtitle="Kelola data pelanggan dan pembayaran cicilan"
              />
            }
          />
          <Route
            path="/stok"
            element={
              <SectionPlaceholder
                title="Stok & Retur"
                subtitle="Pantau batas stok, mutasi kartu stok, opname, dan retur barang"
              />
            }
          />
          <Route
            path="/kulakan"
            element={
              <SectionPlaceholder
                title="Kulakan PO"
                subtitle="Buat pesanan pemasok dan cek penerimaan barang"
              />
            }
          />
          <Route
            path="/pengiriman"
            element={
              <SectionPlaceholder
                title="Pengiriman"
                subtitle="Jadwalkan pengiriman kurir toko dan pantau status pesanan"
              />
            }
          />
          <Route
            path="/tutup-kasir"
            element={
              <SectionPlaceholder
                title="Tutup Kasir"
                subtitle="Hitung uang fisik di laci dan selesaikan shift aktif"
              />
            }
          />
          <Route
            path="/laporan"
            element={
              <SectionPlaceholder
                title="Laporan"
                subtitle="Ringkasan penjualan, rekap pergerakan barang, riwayat nota, dan shift"
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
};

export default App;
