import React, { useEffect, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api';
import type { ApiResponse, Delivery, Transaction } from '../../types';
import { formatRupiah, formatTanggalIndo } from '../../utils/format';
import { Button } from '../ui/Button';
import { ModalShell } from '../ui/ModalShell';

export interface CreateDeliveryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (delivery: Delivery) => void;
}

/**
 * Modal Buat Jadwal Pengiriman Baru (dari nota transaksi yang belum dikirim).
 */
export const CreateDeliveryModal: React.FC<CreateDeliveryModalProps> = ({
  isOpen,
  onClose,
  onCreated,
}) => {
  const [recentTransactions, setRecentTransactions] = useState<Transaction[]>([]);
  const [isLoadingTx, setIsLoadingTx] = useState(false);

  const [inputMode, setInputMode] = useState<'select' | 'manual'>('select');
  const [selectedTxId, setSelectedTxId] = useState('');
  const [manualNoNota, setManualNoNota] = useState('');
  const [alamatKirim, setAlamatKirim] = useState('');
  const [noHpPenerima, setNoHpPenerima] = useState('');
  const [namaKurir, setNamaKurir] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setInputMode('select');
    setSelectedTxId('');
    setManualNoNota('');
    setAlamatKirim('');
    setNoHpPenerima('');
    setNamaKurir('');

    let cancelled = false;
    setIsLoadingTx(true);
    api
      .get<ApiResponse<{ items: Transaction[] }>>('/transactions', {
        params: { limit: 25 },
      })
      .then((res) => {
        if (cancelled) return;
        const list = (res.data.data?.items || []).filter(
          (tx) => tx.status !== 'BATAL' && !tx.delivery
        );
        setRecentTransactions(list);
        if (list.length === 0) {
          setInputMode('manual');
        }
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(getApiErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingTx(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleSelectTx = (txIdStr: string) => {
    setSelectedTxId(txIdStr);
    const found = recentTransactions.find((t) => t.id === Number(txIdStr));
    if (found?.customer) {
      if (!alamatKirim && found.customer.alamat) {
        setAlamatKirim(found.customer.alamat);
      }
      if (!noHpPenerima && found.customer.no_hp) {
        setNoHpPenerima(found.customer.no_hp);
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (inputMode === 'select' && !selectedTxId) {
      setErrorMsg('Pilih nota transaksi yang akan dikirim.');
      return;
    }
    if (inputMode === 'manual' && !manualNoNota.trim()) {
      setErrorMsg('Masukkan nomor nota transaksi.');
      return;
    }
    if (!alamatKirim.trim()) {
      setErrorMsg('Alamat pengiriman wajib diisi.');
      return;
    }
    if (!noHpPenerima.trim()) {
      setErrorMsg('Nomor HP penerima wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Record<string, string | number> = {
        alamat_kirim: alamatKirim.trim(),
        no_hp_penerima: noHpPenerima.trim(),
      };
      if (inputMode === 'select') {
        payload.transaction_id = Number(selectedTxId);
      } else {
        payload.no_nota = manualNoNota.trim();
      }
      if (namaKurir.trim()) {
        payload.nama_kurir = namaKurir.trim();
      }

      const res = await api.post<ApiResponse<Delivery>>('/deliveries', payload);
      onCreated(res.data.data);
      onClose();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Buat Jadwal Pengiriman"
      maxWidthClass="max-w-[620px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-red-900">
            {errorMsg}
          </div>
        )}

        <div>
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
            <span className="text-[13px] font-semibold text-ink">
              Sumber nota transaksi <span className="text-danger">*</span>
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setInputMode('select')}
                className={[
                  'h-9 px-3 rounded-xl text-sm font-bold border',
                  inputMode === 'select'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line',
                ].join(' ')}
              >
                Pilih Nota Terbaru
              </button>
              <button
                type="button"
                onClick={() => setInputMode('manual')}
                className={[
                  'h-9 px-3 rounded-xl text-sm font-bold border',
                  inputMode === 'manual'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line',
                ].join(' ')}
              >
                Ketik No. Nota
              </button>
            </div>
          </div>

          {inputMode === 'select' ? (
            <select
              className="hj-select"
              value={selectedTxId}
              onChange={(e) => handleSelectTx(e.target.value)}
              disabled={isLoadingTx}
            >
              <option value="">
                {isLoadingTx
                  ? 'Memuat daftar nota...'
                  : recentTransactions.length === 0
                    ? 'Semua nota terbaru sudah terjadwal'
                    : '-- Pilih nota transaksi --'}
              </option>
              {recentTransactions.map((tx) => (
                <option key={tx.id} value={String(tx.id)}>
                  {tx.no_nota} · {tx.customer?.nama || 'Umum'} ·{' '}
                  {formatRupiah(tx.total_akhir)} (
                  {formatTanggalIndo(tx.tanggal_transaksi, { shortMonth: true })})
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              className="hj-input tabular-nums"
              placeholder="Contoh: NT-261229-031"
              value={manualNoNota}
              onChange={(e) => setManualNoNota(e.target.value)}
            />
          )}
        </div>

        <div>
          <label className="hj-label" htmlFor="new-deliv-alamat">
            Alamat pengiriman <span className="text-danger">*</span>
          </label>
          <textarea
            id="new-deliv-alamat"
            rows={2}
            className="w-full px-4 py-3 text-sm text-ink bg-surface border border-line rounded-xl focus:outline-none focus:border-primary resize-none"
            placeholder="Contoh: Jl. Melati No. 5, RT 02 / RW 03"
            value={alamatKirim}
            onChange={(e) => setAlamatKirim(e.target.value)}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="hj-label" htmlFor="new-deliv-hp">
              No. HP penerima <span className="text-danger">*</span>
            </label>
            <input
              id="new-deliv-hp"
              type="text"
              className="hj-input tabular-nums"
              placeholder="0812-3456-7890"
              value={noHpPenerima}
              onChange={(e) => setNoHpPenerima(e.target.value)}
            />
          </div>
          <div>
            <label className="hj-label" htmlFor="new-deliv-kurir">
              Nama kurir / sopir (opsional)
            </label>
            <input
              id="new-deliv-kurir"
              type="text"
              className="hj-input"
              placeholder="Contoh: Pak Slamet"
              value={namaKurir}
              onChange={(e) => setNamaKurir(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-line">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            loadingText="Menyimpan..."
          >
            Simpan Jadwal Pengiriman
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
