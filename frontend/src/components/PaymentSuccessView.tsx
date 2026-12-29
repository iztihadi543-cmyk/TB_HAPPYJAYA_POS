import React, { useState } from 'react';
import type { PaperWidth, PrintReceiptResult, Transaction } from '../types';
import {
  formatQtyUnit,
  formatRupiah,
  formatTanggalIndo,
} from '../utils/format';
import {
  printThermalReceipt,
  transactionToReceiptPayload,
} from '../services/printer';
import { useAuthStore } from '../stores/useAuthStore';
import { Card } from './ui/Card';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { ReceiptPreviewModal } from './ReceiptPreviewModal';

export interface PaymentSuccessViewProps {
  transaction: Transaction;
  initialPrintResult?: PrintReceiptResult | null;
  onNewTransaction: () => void;
}

const PAYMENT_SUBTITLE_MAP: Record<Transaction['metode_bayar'], string> = {
  TUNAI: 'Pembayaran tunai tercatat. Cetak ulang nota jika diperlukan.',
  TRANSFER: 'Pembayaran transfer bank tercatat. Cetak ulang nota jika diperlukan.',
  QRIS: 'Pembayaran QRIS tercatat. Cetak ulang nota jika diperlukan.',
  TEMPO: 'Nota bon / tempo pelanggan tercatat. Cetak ulang nota jika diperlukan.',
};

/**
 * Komponen layar `17 Pembayaran Berhasil.jpg` yang terhubung langsung ke IPC Printer Thermal.
 */
export const PaymentSuccessView: React.FC<PaymentSuccessViewProps> = ({
  transaction,
  initialPrintResult = null,
  onNewTransaction,
}) => {
  const user = useAuthStore((s) => s.user);
  const [isPrinting, setIsPrinting] = useState(false);
  const [printStatus, setPrintStatus] = useState<PrintReceiptResult | null>(
    initialPrintResult
  );
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  const receiptPayload = transactionToReceiptPayload(transaction, {
    fallbackKasirNama: user?.nama || 'Kasir Happy Jaya',
    isReprint: true,
  });

  const handleReprint = async (paperWidth?: PaperWidth) => {
    setIsPrinting(true);
    try {
      const result = await printThermalReceipt(receiptPayload, { paperWidth });
      setPrintStatus(result);

      // Jika berjalan di browser dev (bukan Electron), tampilkan modal simulasi React
      if (result.simulated && !window.electronAPI?.isElectron) {
        setIsPreviewOpen(true);
      }
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <Card className="w-full max-w-[600px] p-7 space-y-5">
        <div>
          <Badge variant={transaction.metode_bayar === 'TEMPO' ? 'warning' : 'success'}>
            {transaction.metode_bayar === 'TEMPO' ? 'Nota tempo tercatat' : 'Nota tercatat'}
          </Badge>
          <h2 className="mt-3 text-[28px] font-extrabold text-ink leading-tight">
            Transaksi selesai
          </h2>
          <p className="mt-1 text-[16px] font-medium text-ink-muted">
            {PAYMENT_SUBTITLE_MAP[transaction.metode_bayar]}
          </p>
        </div>

        <div className="border-t-1.5 border-line pt-4 space-y-3">
          <div className="flex items-center justify-between text-[18px] font-bold text-ink">
            <span>Rincian belanja</span>
            <span className="text-[16px] font-semibold text-ink-muted tabular-nums">
              {transaction.no_nota}
            </span>
          </div>

          <div className="space-y-2.5 max-h-[240px] overflow-y-auto pr-1">
            {(transaction.items || []).map((item) => (
              <div
                key={item.id}
                className="flex items-baseline justify-between gap-4 text-[16px]"
              >
                <span className="font-medium text-ink-secondary">
                  {item.nama_barang || `Barang #${item.product_id}`} ·{' '}
                  {formatQtyUnit(item.qty, item.nama_satuan)}
                </span>
                <span className="font-bold text-ink tabular-nums shrink-0">
                  {formatRupiah(item.subtotal)}
                </span>
              </div>
            ))}

            {transaction.diskon > 0 && (
              <div className="flex items-baseline justify-between gap-4 text-[16px]">
                <span className="font-medium text-ink-muted">Diskon</span>
                <span className="font-bold text-ink tabular-nums shrink-0">
                  − {formatRupiah(transaction.diskon)}
                </span>
              </div>
            )}
          </div>
        </div>

        <div className="border-t-1.5 border-line pt-4 space-y-2.5">
          <div className="flex items-baseline justify-between gap-4">
            <span className="text-[20px] font-bold text-ink">
              {transaction.metode_bayar === 'TEMPO' ? 'Total nota tempo' : 'Total dibayar'}
            </span>
            <span className="text-[30px] font-extrabold text-ink tabular-nums">
              {formatRupiah(transaction.total_akhir)}
            </span>
          </div>

          {transaction.metode_bayar === 'TEMPO' ? (
            <>
              <div className="flex items-center justify-between text-[16px]">
                <span className="font-medium text-ink-muted">Pelanggan</span>
                <span className="font-bold text-ink">
                  {transaction.customer?.nama || '—'}
                </span>
              </div>
              <div className="flex items-center justify-between text-[16px]">
                <span className="font-medium text-ink-muted">Sisa tagihan bon</span>
                <span className="font-bold text-warning tabular-nums">
                  {formatRupiah(transaction.sisa_tagihan)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[16px]">
                <span className="font-medium text-ink-muted">Jatuh tempo</span>
                <span className="font-bold text-ink">
                  {formatTanggalIndo(transaction.jatuh_tempo)}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between text-[16px]">
                <span className="font-medium text-ink-muted">Uang diterima</span>
                <span className="font-bold text-ink tabular-nums">
                  {formatRupiah(transaction.uang_diterima)}
                </span>
              </div>
              <div className="flex items-center justify-between text-[16px]">
                <span className="font-medium text-ink-muted">Kembalian</span>
                <span className="font-extrabold text-success tabular-nums">
                  {formatRupiah(transaction.kembalian)}
                </span>
              </div>
            </>
          )}
        </div>

        {printStatus && (
          <div
            className={[
              'rounded-[8px] px-4 py-3 text-[16px] font-medium border-1.5 flex items-center justify-between gap-3',
              printStatus.simulated
                ? 'bg-warning-soft border-warning text-amber-900'
                : printStatus.success
                  ? 'bg-success-soft border-success text-green-900'
                  : 'bg-danger-soft border-danger text-danger-ink',
            ].join(' ')}
          >
            <span>{printStatus.message}</span>
            <button
              type="button"
              onClick={() => setIsPreviewOpen(true)}
              className="underline font-bold shrink-0 hover:opacity-80"
            >
              Lihat Struk
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void handleReprint()}
            isLoading={isPrinting}
            loadingText="Mencetak Nota..."
          >
            Cetak Ulang Nota
          </Button>
          <Button type="button" variant="primary" onClick={onNewTransaction}>
            Transaksi Baru
          </Button>
        </div>
      </Card>

      <ReceiptPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        payload={receiptPayload}
        noticeMessage={printStatus?.simulated ? printStatus.message : null}
        onPrintAgain={handleReprint}
        isPrinting={isPrinting}
      />
    </div>
  );
};
