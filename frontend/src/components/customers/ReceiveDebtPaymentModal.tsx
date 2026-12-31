import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Receipt, Wallet } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import type { Customer } from '../../types';
import {
  formatRibuanInput,
  formatRupiah,
  formatTanggalIndo,
  parseRupiahInput,
} from '../../utils/format';
import { ImageUploadBox } from '../ImageUploadBox';
import { Button } from '../ui/Button';
import { ModalShell } from '../ui/ModalShell';

export interface ReceiveDebtPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: Customer | null;
  onPaid: (message: string) => void;
}

type DebtPaymentMethod = 'TUNAI' | 'TRANSFER' | 'QRIS';

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Modal Terima Cicilan Bon (`21` & `21a Modal Terima Cicilan Bon.jpg`).
 * Mendukung Tunai / Transfer / QRIS + unggah bukti pembayaran opsional.
 */
export const ReceiveDebtPaymentModal: React.FC<ReceiveDebtPaymentModalProps> = ({
  isOpen,
  onClose,
  customer,
  onPaid,
}) => {
  const [amountText, setAmountText] = useState('');
  const [metodeBayar, setMetodeBayar] = useState<DebtPaymentMethod>('TUNAI');
  const [tanggalBayar, setTanggalBayar] = useState(getTodayDateInput());
  const [catatan, setCatatan] = useState('');
  const [proofFile, setProofFile] = useState<File | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sisaBon = customer?.sisa_bon ?? 0;

  useEffect(() => {
    if (!isOpen || !customer) return;
    setAmountText('');
    setMetodeBayar('TUNAI');
    setTanggalBayar(getTodayDateInput());
    setCatatan('');
    setProofFile(null);
    setErrorMsg(null);
  }, [isOpen, customer]);

  const parsedAmount = useMemo(() => parseRupiahInput(amountText), [amountText]);
  const sisaSetelah = useMemo(
    () => Math.max(0, Number((sisaBon - parsedAmount).toFixed(2))),
    [sisaBon, parsedAmount]
  );

  const quickPresets = useMemo(() => {
    const out: Array<{ label: string; value: number }> = [];
    if (sisaBon >= 200000) {
      out.push({ label: formatRupiah(200000), value: 200000 });
    }
    if (sisaBon >= 500000) {
      out.push({ label: formatRupiah(500000), value: 500000 });
    }
    const half = Math.floor(sisaBon / 2 / 1000) * 1000;
    if (out.length < 2 && half >= 10000 && half < sisaBon) {
      out.push({ label: `Separuh (${formatRupiah(half)})`, value: half });
    }
    return out;
  }, [sisaBon]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;

    if (parsedAmount <= 0) {
      setErrorMsg('Masukkan jumlah pembayaran cicilan lebih dari Rp 0.');
      return;
    }
    if (parsedAmount - sisaBon > 0.009) {
      setErrorMsg(
        `Jumlah bayar (${formatRupiah(parsedAmount)}) melebihi sisa bon (${formatRupiah(sisaBon)}).`
      );
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const formData = new FormData();
      formData.append('jumlah_bayar', String(parsedAmount));
      formData.append('metode_bayar', metodeBayar);
      formData.append('tanggal_bayar', tanggalBayar);
      if (catatan.trim()) {
        formData.append('catatan', catatan.trim());
      }
      if (proofFile) {
        formData.append('bukti', proofFile);
      }

      const res = await api.post<{ success: boolean; message?: string }>(
        `/customers/${customer.id}/debt-payments`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );

      onPaid(
        res.data.message ||
          `Pembayaran cicilan ${formatRupiah(parsedAmount)} dari ${customer.nama} berhasil dicatat.`
      );
      onClose();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!customer) return null;

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title="Terima Cicilan Bon"
      maxWidthClass="max-w-[620px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Banner info pelanggan & sisa bon */}
        <div className="bg-warning-soft border border-warning rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-sm font-bold text-amber-950">{customer.nama}</div>
            <div className="text-sm font-medium text-amber-900 inline-flex items-center gap-1.5">
              <Receipt className="w-4 h-4 shrink-0 text-amber-900" aria-hidden="true" />
              <span>
                {customer.jumlah_nota_tempo > 0
                  ? `${customer.jumlah_nota_tempo} nota tempo aktif`
                  : 'Tagihan bon aktif'}
                {customer.jatuh_tempo_terdekat
                  ? ` · Jatuh tempo ${formatTanggalIndo(customer.jatuh_tempo_terdekat, {
                      shortMonth: true,
                    })}`
                  : ''}
              </span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-semibold text-amber-900">Sisa bon saat ini</div>
            <div className="text-xl leading-tight font-bold text-amber-950 tabular-nums">
              {formatRupiah(sisaBon)}
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-red-900">
            {errorMsg}
          </div>
        )}

        <div>
          <label className="hj-label" htmlFor="debt-amount">
            Jumlah pembayaran (Rp) <span className="text-danger">*</span>
          </label>
          <input
            id="debt-amount"
            type="text"
            inputMode="numeric"
            className="hj-input text-lg font-bold tabular-nums"
            placeholder="0"
            value={amountText}
            onChange={(e) => {
              const num = parseRupiahInput(e.target.value);
              setAmountText(num > 0 ? formatRibuanInput(num) : '');
            }}
            autoFocus
          />

          <div className="mt-2.5 flex flex-wrap gap-2">
            {quickPresets.map((preset) => (
              <Button
                key={preset.value}
                type="button"
                variant="outline"
                onClick={() => setAmountText(formatRibuanInput(preset.value))}
              >
                {preset.label}
              </Button>
            ))}
            <Button
              type="button"
              variant="outline-primary"
              onClick={() => setAmountText(formatRibuanInput(Math.ceil(sisaBon)))}
            >
              Bayar Lunas ({formatRupiah(sisaBon)})
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <span className="hj-label">Metode pembayaran</span>
            <div className="grid grid-cols-3 gap-2">
              {(['TUNAI', 'TRANSFER', 'QRIS'] as DebtPaymentMethod[]).map((method) => {
                const label =
                  method === 'TUNAI'
                    ? 'Tunai'
                    : method === 'TRANSFER'
                      ? 'Transfer'
                      : 'QRIS';
                const active = metodeBayar === method;
                return (
                  <button
                    key={method}
                    type="button"
                    onClick={() => setMetodeBayar(method)}
                    className={[
                      'min-h-[40px] h-10 px-2 rounded-xl text-sm font-bold border transition-colors',
                      active
                        ? 'bg-primary text-white border-primary'
                        : 'bg-surface text-ink border-line hover:bg-slate-100',
                    ].join(' ')}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="hj-label" htmlFor="debt-date">
              <Calendar className="w-3.5 h-3.5 inline mr-1" aria-hidden="true" />
              Tanggal bayar
            </label>
            <input
              id="debt-date"
              type="date"
              className="hj-input tabular-nums"
              value={tanggalBayar}
              onChange={(e) => setTanggalBayar(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className="hj-label" htmlFor="debt-note">
            Catatan (opsional)
          </label>
          <input
            id="debt-note"
            type="text"
            className="hj-input"
            placeholder="Contoh: Transfer BCA a.n. Pak Budi"
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
          />
        </div>

        <div>
          <span className="hj-label">
            Bukti pembayaran {metodeBayar === 'TUNAI' ? '(opsional)' : '(disarankan)'}
          </span>
          <ImageUploadBox
            buttonLabel="Unggah Bukti"
            helperText="Opsional"
            selectedFile={proofFile}
            onSelectFile={setProofFile}
          />
        </div>

        {/* Ringkasan sisa setelah cicilan */}
        <div
          className={[
            'border rounded-xl px-4 py-3 flex items-center justify-between gap-3',
            parsedAmount > 0 && sisaSetelah === 0
              ? 'bg-success-soft border-success'
              : 'bg-canvas border-line',
          ].join(' ')}
        >
          <span className="text-[13px] font-semibold text-ink">
            {parsedAmount > 0 && sisaSetelah === 0
              ? 'Sisa setelah pembayaran (Lunas)'
              : 'Sisa bon setelah cicilan'}
          </span>
          <span
            className={[
              'text-lg font-bold tabular-nums',
              parsedAmount > 0 && sisaSetelah === 0 ? 'text-success' : 'text-ink',
            ].join(' ')}
          >
            {formatRupiah(sisaSetelah)}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-line">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button
            type="submit"
            variant="success"
            leftIcon={<Wallet className="w-4 h-4" aria-hidden="true" />}
            isLoading={isSubmitting}
            loadingText="Menyimpan..."
          >
            Simpan Pembayaran
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
