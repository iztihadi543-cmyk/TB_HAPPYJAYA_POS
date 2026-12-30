import React, { useEffect, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api';
import type { Delivery } from '../../types';
import { ImageUploadBox } from '../ImageUploadBox';
import { Button } from '../ui/Button';
import { ModalShell } from '../ui/ModalShell';

export interface ConfirmArrivalModalProps {
  isOpen: boolean;
  onClose: () => void;
  delivery: Delivery | null;
  onConfirmed: (message: string) => void;
}

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentTimeInput(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Modal Konfirmasi Tiba Pengiriman (`26 Modal Konfirmasi Tiba.jpg`).
 * Mencatat nama penerima, waktu tiba, catatan kurir, dan foto bukti terima opsional.
 */
export const ConfirmArrivalModal: React.FC<ConfirmArrivalModalProps> = ({
  isOpen,
  onClose,
  delivery,
  onConfirmed,
}) => {
  const [namaPenerima, setNamaPenerima] = useState('');
  const [tanggalTiba, setTanggalTiba] = useState(getTodayDateInput());
  const [jamTiba, setJamTiba] = useState(getCurrentTimeInput());
  const [catatan, setCatatan] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !delivery) return;
    setErrorMsg(null);
    setNamaPenerima(delivery.penerima_nama || '');
    setTanggalTiba(getTodayDateInput());
    setJamTiba(getCurrentTimeInput());
    setCatatan('');
    setProofFile(null);
  }, [isOpen, delivery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delivery) return;

    const trimmedReceiver = namaPenerima.trim();
    if (!trimmedReceiver) {
      setErrorMsg('Nama penerima barang wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('status', 'SAMPAI');
      formData.append('nama_penerima', trimmedReceiver);
      const timeSummary = `Tiba: ${tanggalTiba} ${jamTiba}`;
      const combinedNote = catatan.trim()
        ? `${timeSummary} — ${catatan.trim()}`
        : timeSummary;
      formData.append('catatan', combinedNote);
      if (proofFile) {
        formData.append('surat_jalan', proofFile);
      }

      const res = await api.patch<{ success: boolean; message?: string }>(
        `/deliveries/${delivery.id}/status`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );

      onConfirmed(
        res.data.message ||
          `Pengiriman nota ${delivery.no_nota || ''} ditandai Terkirim.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!delivery) return null;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Konfirmasi Barang Tiba"
      maxWidthClass="max-w-[620px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="bg-primary-soft border border-primary rounded-xl px-4 py-3 text-sm">
          <div className="font-extrabold text-ink tabular-nums">
            {delivery.no_nota || `Pengiriman #${delivery.id}`} ·{' '}
            {delivery.penerima_nama || 'Pelanggan Umum'}
          </div>
          <div className="text-ink mt-0.5">{delivery.alamat_kirim}</div>
          <div className="text-ink-muted mt-0.5 tabular-nums">
            HP: {delivery.no_hp_penerima}
            {delivery.nama_kurir ? ` · Kurir: ${delivery.nama_kurir}` : ''}
          </div>
        </div>

        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-red-900">
            {errorMsg}
          </div>
        )}

        <div>
          <label className="hj-label" htmlFor="deliv-receiver">
            Nama penerima barang <span className="text-danger">*</span>
          </label>
          <input
            id="deliv-receiver"
            type="text"
            className="hj-input"
            placeholder="Contoh: Pak Budi / Tukang proyek"
            value={namaPenerima}
            onChange={(e) => setNamaPenerima(e.target.value)}
            autoFocus
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="hj-label" htmlFor="deliv-date">
              Tanggal tiba
            </label>
            <input
              id="deliv-date"
              type="date"
              className="hj-input tabular-nums"
              value={tanggalTiba}
              onChange={(e) => setTanggalTiba(e.target.value)}
            />
          </div>
          <div>
            <label className="hj-label" htmlFor="deliv-time">
              Jam tiba
            </label>
            <input
              id="deliv-time"
              type="time"
              className="hj-input tabular-nums"
              value={jamTiba}
              onChange={(e) => setJamTiba(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="hj-label" htmlFor="deliv-note">
            Catatan kurir (opsional)
          </label>
          <textarea
            id="deliv-note"
            rows={2}
            className="w-full px-4 py-3 text-sm text-ink bg-surface border border-line rounded-xl focus:outline-none focus:border-primary resize-none"
            placeholder="Contoh: Diturunkan di halaman depan rumah"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
          />
        </div>

        <div>
          <span className="hj-label">Foto bukti terima / surat jalan</span>
          <ImageUploadBox
            buttonLabel="Unggah Bukti Tiba"
            helperText="Opsional"
            selectedFile={proofFile}
            existingImageUrl={delivery.surat_jalan_url}
            onSelectFile={setProofFile}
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
            Simpan &amp; Tandai Terkirim
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
