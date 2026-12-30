import React, { useEffect, useMemo, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api';
import type { PurchaseOrder } from '../../types';
import {
  formatDecimal,
  formatQtyUnit,
  parseDecimalInput,
  sanitizeDecimalInput,
} from '../../utils/format';
import { ImageUploadBox } from '../ImageUploadBox';
import { Button } from '../ui/Button';
import { ModalShell } from '../ui/ModalShell';

export interface ReceivePoModalProps {
  isOpen: boolean;
  onClose: () => void;
  purchaseOrder: PurchaseOrder | null;
  onReceived: (message: string) => void;
}

/**
 * Modal Terima Barang PO (`25 Modal Terima Barang PO.jpg`).
 * Aturan bisnis wajib: TANPA kolom harga modal / harga beli.
 */
export const ReceivePoModal: React.FC<ReceivePoModalProps> = ({
  isOpen,
  onClose,
  purchaseOrder,
  onReceived,
}) => {
  const [qtyInputs, setQtyInputs] = useState<Record<number, string>>({});
  const [notaFile, setNotaFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !purchaseOrder) return;
    setErrorMsg(null);
    setNotaFile(null);
    const defaults: Record<number, string> = {};
    for (const it of purchaseOrder.items) {
      defaults[it.id] =
        it.sisa_belum_diterima > 0 ? formatDecimal(it.sisa_belum_diterima) : '0';
    }
    setQtyInputs(defaults);
  }, [isOpen, purchaseOrder]);

  const totalDiterimaSekarang = useMemo(() => {
    if (!purchaseOrder) return 0;
    return Number(
      purchaseOrder.items
        .reduce((acc, it) => acc + parseDecimalInput(qtyInputs[it.id] || '0'), 0)
        .toFixed(3)
    );
  }, [purchaseOrder, qtyInputs]);

  const totalBarisMasuk = useMemo(() => {
    if (!purchaseOrder) return 0;
    return purchaseOrder.items.filter(
      (it) => parseDecimalInput(qtyInputs[it.id] || '0') > 0
    ).length;
  }, [purchaseOrder, qtyInputs]);

  const handleFillAllRemaining = () => {
    if (!purchaseOrder) return;
    const next: Record<number, string> = {};
    for (const it of purchaseOrder.items) {
      next[it.id] =
        it.sisa_belum_diterima > 0 ? formatDecimal(it.sisa_belum_diterima) : '0';
    }
    setQtyInputs(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!purchaseOrder) return;
    setErrorMsg(null);

    const payloadItems = purchaseOrder.items.map((it) => ({
      item_id: it.id,
      qty_diterima: parseDecimalInput(qtyInputs[it.id] || '0'),
    }));

    const hasPositive = payloadItems.some((it) => it.qty_diterima > 0);
    if (!hasPositive) {
      setErrorMsg('Masukkan jumlah barang diterima lebih dari 0 minimal pada 1 barang.');
      return;
    }

    setIsSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('mode', 'incremental');
      formData.append('items', JSON.stringify(payloadItems));
      if (notaFile) {
        formData.append('nota_kulakan', notaFile);
      }

      const res = await api.post<{ success: boolean; message?: string }>(
        `/purchases/${purchaseOrder.id}/receive`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );

      onReceived(
        res.data.message ||
          `Penerimaan barang untuk ${purchaseOrder.no_po} berhasil disimpan dan stok bertambah.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!purchaseOrder) return null;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={`Terima Barang — ${purchaseOrder.no_po}`}
      maxWidthClass="max-w-[780px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-red-900">
            {errorMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-sm font-semibold text-ink">
            Cek Jumlah Barang Datang
          </span>
          <Button type="button" variant="outline" onClick={handleFillAllRemaining}>
            Isi Sesuai Sisa Pesanan
          </Button>
        </div>

        <div className="overflow-x-auto border border-line rounded-xl">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-100 border-b border-line font-bold text-ink">
                <th className="py-3 px-4">Barang</th>
                <th className="py-3 px-4 text-right">Dipesan</th>
                <th className="py-3 px-4 text-right">Sudah Diterima</th>
                <th className="py-3 px-4 text-right">Sisa</th>
                <th className="py-3 px-4 text-center w-[170px]">Diterima Sekarang</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {purchaseOrder.items.map((it) => (
                <tr key={it.id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 align-middle">
                    <div className="font-bold text-ink">{it.nama_barang || '—'}</div>
                    <div className="text-ink-muted">Satuan: {it.nama_satuan}</div>
                  </td>
                  <td className="py-3 px-4 align-middle text-right tabular-nums">
                    {formatQtyUnit(it.qty_dipesan, it.nama_satuan)}
                  </td>
                  <td className="py-3 px-4 align-middle text-right tabular-nums text-success font-semibold">
                    {formatQtyUnit(it.qty_diterima, it.nama_satuan)}
                  </td>
                  <td className="py-3 px-4 align-middle text-right tabular-nums text-warning font-bold">
                    {formatQtyUnit(it.sisa_belum_diterima, it.nama_satuan)}
                  </td>
                  <td className="py-3 px-4 align-middle">
                    <input
                      type="text"
                      inputMode="decimal"
                      className="hj-input text-center font-extrabold tabular-nums"
                      value={qtyInputs[it.id] ?? ''}
                      onChange={(e) =>
                        setQtyInputs((prev) => ({
                          ...prev,
                          [it.id]: sanitizeDecimalInput(e.target.value),
                        }))
                      }
                      aria-label={`Jumlah diterima sekarang untuk ${it.nama_barang}`}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Ringkasan Penerimaan */}
        <div className="bg-success-soft border border-success rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
          <span className="font-bold text-green-900">
            Total yang akan masuk stok ({totalBarisMasuk} jenis barang):
          </span>
          <span className="text-lg font-bold text-success tabular-nums">
            {formatDecimal(totalDiterimaSekarang)} unit
          </span>
        </div>

        {/* Unggah Foto Nota Kulakan */}
        <div>
          <span className="hj-label">Foto nota kulakan / surat jalan pemasok</span>
          <ImageUploadBox
            buttonLabel="Unggah Foto Nota"
            helperText="Opsional"
            selectedFile={notaFile}
            existingImageUrl={purchaseOrder.nota_kulakan_url}
            onSelectFile={setNotaFile}
          />
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-line">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="success"
            isLoading={isSubmitting}
            loadingText="Menyimpan..."
          >
            Simpan Penerimaan &amp; Tambah Stok
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
