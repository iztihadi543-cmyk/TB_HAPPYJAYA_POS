import React, { useEffect, useState } from 'react';
import { api, getApiErrorMessage } from '../services/api';
import {
  getPreferredPaperWidth,
  printThermalReceipt,
  setPreferredPaperWidth,
  transactionToReceiptPayload,
} from '../services/printer';
import type {
  ApiResponse,
  PaperWidth,
  ThermalReceiptPayload,
  Transaction,
} from '../types';
import { formatJam, formatRupiah, formatTanggalIndo } from '../utils/format';
import { useAuthStore } from '../stores/useAuthStore';
import { ModalShell } from './ui/ModalShell';
import { Button } from './ui/Button';
import { ReceiptPreviewModal } from './ReceiptPreviewModal';

export interface ReprintReceiptModalProps {
  isOpen: boolean;
  onClose: () => void;
  transaction: Transaction | null;
  onPrinted?: (message: string) => void;
}

/**
 * Dialog `28a Dialog Cetak Ulang Nota.jpg` yang terhubung langsung ke IPC Printer Thermal.
 */
export const ReprintReceiptModal: React.FC<ReprintReceiptModalProps> = ({
  isOpen,
  onClose,
  transaction,
  onPrinted,
}) => {
  const user = useAuthStore((s) => s.user);
  const [paperWidth, setPaperWidth] = useState<PaperWidth>(() => getPreferredPaperWidth());
  const [isPrinting, setIsPrinting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [previewPayload, setPreviewPayload] = useState<ThermalReceiptPayload | null>(null);
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setErrorMsg(null);
      setPaperWidth(getPreferredPaperWidth());
    }
  }, [isOpen]);

  const handlePaperChange = (width: PaperWidth) => {
    setPaperWidth(width);
    setPreferredPaperWidth(width);
  };

  const handleConfirmPrint = async () => {
    if (!transaction || isPrinting) return;
    setIsPrinting(true);
    setErrorMsg(null);

    try {
      let fullTx = transaction;
      if (!fullTx.items || fullTx.items.length === 0) {
        const res = await api.get<ApiResponse<Transaction>>(
          `/transactions/${transaction.id}`
        );
        fullTx = res.data.data;
      }

      const payload = transactionToReceiptPayload(fullTx, {
        fallbackKasirNama: user?.nama || 'Kasir Happy Jaya',
        isReprint: true,
      });

      const result = await printThermalReceipt(payload, { paperWidth });

      if (!result.success) {
        setErrorMsg(result.message);
        return;
      }

      onPrinted?.(result.message);
      onClose();

      // Jika berjalan di browser dev (bukan Electron), buka modal simulasi struk React
      if (result.simulated && !window.electronAPI?.isElectron) {
        setPreviewPayload(payload);
        setPreviewNotice(result.message);
      }
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal memuat rincian nota untuk dicetak.'));
    } finally {
      setIsPrinting(false);
    }
  };

  return (
    <>
      <ModalShell
        isOpen={isOpen && Boolean(transaction)}
        onClose={isPrinting ? () => {} : onClose}
        title="Cetak ulang nota"
        subtitle={
          transaction
            ? `${transaction.no_nota} · ${formatTanggalIndo(transaction.tanggal_transaksi)}, ${formatJam(transaction.tanggal_transaksi)}`
            : undefined
        }
        maxWidthClass="max-w-[540px]"
      >
        {transaction && (
          <div className="space-y-5">
            <div className="bg-primary-soft border-1.5 border-blue-200 rounded-[8px] px-4 py-3.5 text-[17px] font-semibold text-ink tabular-nums">
              TB Happy Jaya · {formatRupiah(transaction.total_akhir)}
              {transaction.customer?.nama ? ` · ${transaction.customer.nama}` : ''}
            </div>

            <p className="text-[16px] text-ink-secondary leading-relaxed">
              Gunakan salinan nota untuk pelanggan. Transaksi tidak akan dicatat ulang.
            </p>

            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-[16px] font-semibold text-ink">
                Ukuran kertas thermal:
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant={paperWidth === 58 ? 'primary' : 'outline'}
                  onClick={() => handlePaperChange(58)}
                  disabled={isPrinting}
                >
                  58mm
                </Button>
                <Button
                  type="button"
                  variant={paperWidth === 80 ? 'primary' : 'outline'}
                  onClick={() => handlePaperChange(80)}
                  disabled={isPrinting}
                >
                  80mm
                </Button>
              </div>
            </div>

            {errorMsg && (
              <div className="bg-danger-soft border-1.5 border-danger rounded-[8px] px-4 py-3 text-[16px] font-semibold text-danger-ink">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isPrinting}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => void handleConfirmPrint()}
                isLoading={isPrinting}
                loadingText="Mencetak..."
              >
                Cetak Nota
              </Button>
            </div>
          </div>
        )}
      </ModalShell>

      <ReceiptPreviewModal
        isOpen={Boolean(previewPayload)}
        onClose={() => {
          setPreviewPayload(null);
          setPreviewNotice(null);
        }}
        payload={previewPayload}
        noticeMessage={previewNotice}
        isPrinting={isPrinting}
        onPrintAgain={async (selectedWidth) => {
          if (!previewPayload) return;
          setIsPrinting(true);
          try {
            const res = await printThermalReceipt(previewPayload, {
              paperWidth: selectedWidth,
            });
            setPreviewNotice(res.message);
            onPrinted?.(res.message);
          } finally {
            setIsPrinting(false);
          }
        }}
      />
    </>
  );
};
