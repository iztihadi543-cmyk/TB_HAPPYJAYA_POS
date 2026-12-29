import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api';
import type {
  ApiResponse,
  Customer,
  PaymentMethod,
  PriceType,
  Transaction,
} from '../../types';
import type { ComputedCartLine } from '../../stores/useCartStore';
import {
  formatRibuanInput,
  formatRupiah,
  getDynamicQuickCashNominals,
  parseRupiahInput,
} from '../../utils/format';
import { ModalShell } from '../ui/ModalShell';
import { Button } from '../ui/Button';

export interface PosPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  totalBayar: number;
  diskon: number;
  tipePembeli: PriceType;
  cartLines: ComputedCartLine[];
  perluDiantar: boolean;
  alamatKirim: string;
  noHpPenerima: string;
  namaKurir: string;
  customers: Customer[];
  onQuickCreateCustomer: (newCustomer: Customer) => void;
  onSuccessCheckout: (transaction: Transaction) => void;
}

const PAYMENT_TABS: Array<{ key: PaymentMethod; label: string }> = [
  { key: 'TUNAI', label: 'Tunai' },
  { key: 'TRANSFER', label: 'Transfer' },
  { key: 'QRIS', label: 'QRIS' },
  { key: 'TEMPO', label: 'Tempo' },
];

function getDefaultDueDateYmd(daysAhead = 7): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + daysAhead);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Modal Pembayaran 4 Tab:
 * - `04 Bayar - Tunai.jpg` (Quick Cash dinamis mengikuti totalBayar)
 * - `05 Bayar - Transfer.jpg`
 * - `06 Bayar - QRIS.jpg`
 * - `07 Bayar - Tempo.jpg`
 */
export const PosPaymentModal: React.FC<PosPaymentModalProps> = ({
  isOpen,
  onClose,
  totalBayar,
  diskon,
  tipePembeli,
  cartLines,
  perluDiantar,
  alamatKirim,
  noHpPenerima,
  namaKurir,
  customers,
  onQuickCreateCustomer,
  onSuccessCheckout,
}) => {
  const [metode, setMetode] = useState<PaymentMethod>('TUNAI');
  const [uangDiterimaStr, setUangDiterimaStr] = useState<string>('');
  const [jumlahTransferStr, setJumlahTransferStr] = useState<string>('');
  const [buktiFile, setBuktiFile] = useState<File | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [jatuhTempo, setJatuhTempo] = useState<string>(() => getDefaultDueDateYmd(1));

  // Form ringkas tambah pelanggan langsung dari tab Tempo bila pelanggan belum terdaftar
  const [showNewCustomerForm, setShowNewCustomerForm] = useState<boolean>(false);
  const [newCustNama, setNewCustNama] = useState<string>('');
  const [newCustHp, setNewCustHp] = useState<string>('');
  const [newCustAlamat, setNewCustAlamat] = useState<string>('');
  const [isSavingCustomer, setIsSavingCustomer] = useState<boolean>(false);

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const proofInputRef = useRef<HTMLInputElement | null>(null);
  const cashInputRef = useRef<HTMLInputElement | null>(null);

  // Tombol Quick Cash dinamis mengikuti totalBayar (Aturan Bisnis #8)
  const quickCashOptions = useMemo(
    () => getDynamicQuickCashNominals(totalBayar),
    [totalBayar]
  );

  useEffect(() => {
    if (isOpen) {
      setMetode('TUNAI');
      const initialCash = quickCashOptions[0] || totalBayar;
      setUangDiterimaStr(formatRibuanInput(initialCash));
      setJumlahTransferStr(formatRibuanInput(totalBayar));
      setBuktiFile(null);
      setSelectedCustomerId(customers[0] ? String(customers[0].id) : '');
      setJatuhTempo(getDefaultDueDateYmd(1));
      setShowNewCustomerForm(false);
      setNewCustNama('');
      setNewCustHp('');
      setNewCustAlamat('');
      setErrorMsg(null);

      setTimeout(() => {
        cashInputRef.current?.focus();
        cashInputRef.current?.select();
      }, 40);
    }
  }, [isOpen, totalBayar, quickCashOptions, customers]);

  const handleSwitchMethod = (nextMethod: PaymentMethod) => {
    setMetode(nextMethod);
    setBuktiFile(null);
    setErrorMsg(null);
    if (proofInputRef.current) {
      proofInputRef.current.value = '';
    }
    if (nextMethod === 'TRANSFER') {
      setJumlahTransferStr(formatRibuanInput(totalBayar));
    }
  };

  const uangDiterimaTunai = parseRupiahInput(uangDiterimaStr);
  const kembalianTunai = uangDiterimaTunai - totalBayar;
  const isCashEnough = uangDiterimaTunai >= totalBayar;

  const jumlahTransfer = parseRupiahInput(jumlahTransferStr);
  const isTransferEnough = jumlahTransfer >= totalBayar;

  const isTempoValid = Boolean(selectedCustomerId && jatuhTempo);

  const handleSaveNewCustomer = async () => {
    if (!newCustNama.trim() || isSavingCustomer) return;
    setIsSavingCustomer(true);
    setErrorMsg(null);
    try {
      const res = await api.post<ApiResponse<Customer>>('/customers', {
        nama: newCustNama.trim(),
        no_whatsapp: newCustHp.trim() || null,
        alamat: newCustAlamat.trim() || null,
        jenis_pelanggan: tipePembeli,
      });
      const created = res.data.data;
      onQuickCreateCustomer(created);
      setSelectedCustomerId(String(created.id));
      setShowNewCustomerForm(false);
      setNewCustNama('');
      setNewCustHp('');
      setNewCustAlamat('');
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal menambahkan pelanggan baru.'));
    } finally {
      setIsSavingCustomer(false);
    }
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || cartLines.length === 0) return;
    setErrorMsg(null);

    if (metode === 'TUNAI' && !isCashEnough) {
      setErrorMsg('Uang diterima masih kurang dari total bayar.');
      return;
    }
    if (metode === 'TRANSFER' && !isTransferEnough) {
      setErrorMsg('Jumlah transfer tidak boleh kurang dari total bayar.');
      return;
    }
    if (metode === 'TEMPO' && !isTempoValid) {
      setErrorMsg('Nota tempo wajib memilih pelanggan dan tanggal jatuh tempo.');
      return;
    }

    const itemsPayload = cartLines.map((line) => ({
      product_id: line.product.id,
      qty: line.qty,
      nama_satuan: line.nama_satuan,
    }));

    const effectiveCustomerId =
      metode === 'TEMPO'
        ? Number(selectedCustomerId)
        : selectedCustomerId
          ? Number(selectedCustomerId)
          : null;

    const effectiveUangDiterima =
      metode === 'TUNAI'
        ? uangDiterimaTunai
        : metode === 'TRANSFER'
          ? jumlahTransfer
          : metode === 'QRIS'
            ? totalBayar
            : 0;

    setIsSubmitting(true);
    try {
      let createdTx: Transaction;

      if (buktiFile && (metode === 'TRANSFER' || metode === 'QRIS')) {
        const formData = new FormData();
        formData.append('tipe_pembeli', tipePembeli);
        formData.append('metode_bayar', metode);
        formData.append('diskon', String(diskon));
        formData.append('uang_diterima', String(effectiveUangDiterima));
        if (effectiveCustomerId) {
          formData.append('customer_id', String(effectiveCustomerId));
        }
        formData.append('perlu_diantar', String(perluDiantar));
        if (perluDiantar) {
          if (alamatKirim.trim()) formData.append('alamat_kirim', alamatKirim.trim());
          if (noHpPenerima.trim()) formData.append('no_hp_penerima', noHpPenerima.trim());
          if (namaKurir.trim()) formData.append('nama_kurir', namaKurir.trim());
        }
        formData.append('items', JSON.stringify(itemsPayload));
        formData.append('bukti_bayar', buktiFile);

        const res = await api.post<ApiResponse<Transaction>>('/transactions', formData);
        createdTx = res.data.data;
      } else {
        const res = await api.post<ApiResponse<Transaction>>('/transactions', {
          tipe_pembeli: tipePembeli,
          metode_bayar: metode,
          customer_id: effectiveCustomerId,
          diskon,
          uang_diterima: effectiveUangDiterima,
          jatuh_tempo: metode === 'TEMPO' ? jatuhTempo : undefined,
          perlu_diantar: perluDiantar,
          alamat_kirim: perluDiantar ? alamatKirim.trim() || undefined : undefined,
          no_hp_penerima: perluDiantar ? noHpPenerima.trim() || undefined : undefined,
          nama_kurir: perluDiantar ? namaKurir.trim() || undefined : undefined,
          items: itemsPayload,
        });
        createdTx = res.data.data;
      }

      onSuccessCheckout(createdTx);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal menyimpan transaksi pembayaran.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderProofDropzone = (titleText: string) => (
    <div>
      <input
        ref={proofInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        onChange={(e) => setBuktiFile(e.target.files?.[0] || null)}
        className="hidden"
      />
      {!buktiFile ? (
        <button
          type="button"
          onClick={() => proofInputRef.current?.click()}
          className="w-full min-h-[112px] border-2 border-dashed border-line hover:border-primary rounded-[8px] px-5 py-6 bg-surface flex flex-col items-center justify-center text-center transition-colors"
        >
          <span className="text-[17px] font-bold text-ink">{titleText}</span>
          <span className="mt-1 text-[16px] font-medium text-ink-muted">Opsional</span>
        </button>
      ) : (
        <div className="border-1.5 border-primary bg-primary-soft/30 rounded-[8px] p-4 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[16px] font-bold text-ink truncate">
              Bukti terpilih: {buktiFile.name}
            </div>
            <div className="text-[16px] text-ink-muted">Siap disimpan bersama nota</div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => proofInputRef.current?.click()}
            >
              Ganti Foto
            </Button>
            <Button
              type="button"
              variant="outline-danger"
              onClick={() => {
                setBuktiFile(null);
                if (proofInputRef.current) proofInputRef.current.value = '';
              }}
            >
              Hapus
            </Button>
          </div>
        </div>
      )}
    </div>
  );

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Pembayaran"
      maxWidthClass="max-w-[580px]"
    >
      <form onSubmit={handleCheckout} className="space-y-5">
        {/* Baris Total Bayar */}
        <div className="flex items-baseline justify-between gap-4">
          <span className="text-[18px] font-bold text-ink-secondary">Total bayar</span>
          <span className="text-[32px] leading-none font-extrabold text-ink tabular-nums">
            {formatRupiah(totalBayar)}
          </span>
        </div>

        {/* 4 Tab Metode Pembayaran */}
        <div className="grid grid-cols-4 gap-2.5">
          {PAYMENT_TABS.map((tab) => {
            const isActive = metode === tab.key;
            const activeStyle =
              tab.key === 'TEMPO'
                ? 'bg-warning text-white border-warning'
                : 'bg-primary text-white border-primary';

            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => handleSwitchMethod(tab.key)}
                disabled={isSubmitting}
                className={[
                  'h-[50px] rounded-[8px] border-1.5 text-[17px] font-bold transition-colors',
                  isActive
                    ? activeStyle
                    : 'bg-surface text-ink border-line hover:bg-slate-50',
                ].join(' ')}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: TUNAI (04 Bayar - Tunai.jpg) */}
        {metode === 'TUNAI' && (
          <div className="space-y-4">
            <div>
              <label className="hj-label">Uang diterima (Rp)</label>
              <input
                ref={cashInputRef}
                type="text"
                inputMode="numeric"
                value={uangDiterimaStr}
                onChange={(e) =>
                  setUangDiterimaStr(
                    e.target.value.trim() ? formatRibuanInput(e.target.value) : ''
                  )
                }
                placeholder="0"
                className="w-full h-[56px] px-4 bg-surface border-1.5 border-line rounded-[8px] text-[22px] font-extrabold text-ink tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                disabled={isSubmitting}
              />
            </div>

            {/* Tombol Quick Cash Dinamis */}
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => setUangDiterimaStr(formatRibuanInput(totalBayar))}
                disabled={isSubmitting}
                className={[
                  'h-[48px] px-4 rounded-[8px] border-1.5 text-[16px] font-bold transition-colors',
                  uangDiterimaTunai === totalBayar
                    ? 'bg-primary-soft border-primary text-primary'
                    : 'bg-surface border-line text-ink hover:border-primary',
                ].join(' ')}
              >
                Uang pas
              </button>

              {quickCashOptions.map((nominal) => (
                <button
                  key={nominal}
                  type="button"
                  onClick={() => setUangDiterimaStr(formatRibuanInput(nominal))}
                  disabled={isSubmitting}
                  className={[
                    'h-[48px] px-4 rounded-[8px] border-1.5 text-[16px] font-bold tabular-nums transition-colors',
                    uangDiterimaTunai === nominal
                      ? 'bg-primary-soft border-primary text-primary'
                      : 'bg-surface border-line text-ink hover:border-primary',
                  ].join(' ')}
                >
                  {formatRibuanInput(nominal)}
                </button>
              ))}
            </div>

            {/* Kotak Kembalian Hijau Solid */}
            {isCashEnough ? (
              <div className="h-[68px] px-5 rounded-[8px] bg-success text-white flex items-center justify-between gap-4">
                <span className="text-[19px] font-bold">Kembalian</span>
                <span className="text-[30px] font-extrabold tabular-nums">
                  {formatRupiah(kembalianTunai)}
                </span>
              </div>
            ) : (
              <div className="h-[68px] px-5 rounded-[8px] bg-danger-soft border-1.5 border-danger-border text-danger-ink flex items-center justify-between gap-4">
                <span className="text-[18px] font-bold">Kurang bayar</span>
                <span className="text-[26px] font-extrabold tabular-nums">
                  {formatRupiah(totalBayar - uangDiterimaTunai)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: TRANSFER (05 Bayar - Transfer.jpg) */}
        {metode === 'TRANSFER' && (
          <div className="space-y-4">
            <div>
              <label className="hj-label">Jumlah transfer (Rp)</label>
              <input
                type="text"
                inputMode="numeric"
                value={jumlahTransferStr}
                onChange={(e) =>
                  setJumlahTransferStr(
                    e.target.value.trim() ? formatRibuanInput(e.target.value) : ''
                  )
                }
                className="w-full h-[54px] px-4 bg-surface border-1.5 border-line rounded-[8px] text-[20px] font-extrabold text-ink tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                disabled={isSubmitting}
              />
            </div>

            {renderProofDropzone('Unggah foto bukti transfer')}
          </div>
        )}

        {/* TAB 3: QRIS (06 Bayar - QRIS.jpg) */}
        {metode === 'QRIS' && (
          <div className="space-y-4">
            <div className="w-[216px] h-[216px] mx-auto rounded-[8px] bg-slate-200 border-1.5 border-line flex flex-col items-center justify-center p-4 text-center">
              <svg
                viewBox="0 0 64 64"
                className="w-24 h-24 text-slate-700 mb-2"
                fill="currentColor"
                aria-hidden="true"
              >
                <rect x="6" y="6" width="20" height="20" rx="2" />
                <rect x="10" y="10" width="12" height="12" fill="#E2E8F0" />
                <rect x="13" y="13" width="6" height="6" />
                <rect x="38" y="6" width="20" height="20" rx="2" />
                <rect x="42" y="10" width="12" height="12" fill="#E2E8F0" />
                <rect x="45" y="13" width="6" height="6" />
                <rect x="6" y="38" width="20" height="20" rx="2" />
                <rect x="10" y="42" width="12" height="12" fill="#E2E8F0" />
                <rect x="13" y="45" width="6" height="6" />
                <rect x="32" y="32" width="6" height="6" />
                <rect x="42" y="32" width="6" height="6" />
                <rect x="52" y="38" width="6" height="6" />
                <rect x="38" y="44" width="8" height="6" />
                <rect x="32" y="52" width="10" height="6" />
                <rect x="48" y="50" width="10" height="8" />
              </svg>
              <span className="text-[17px] font-bold text-ink">Kode QRIS toko</span>
            </div>

            <p className="text-[16px] font-medium text-ink-secondary">
              Minta pelanggan memindai kode, lalu tekan Bayar.
            </p>

            {renderProofDropzone('Unggah bukti pembayaran')}
          </div>
        )}

        {/* TAB 4: TEMPO / BON (07 Bayar - Tempo.jpg) */}
        {metode === 'TEMPO' && (
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[16px] font-semibold text-ink">Pelanggan</label>
                <button
                  type="button"
                  onClick={() => setShowNewCustomerForm((v) => !v)}
                  className="text-[16px] font-bold text-primary hover:underline"
                >
                  {showNewCustomerForm ? 'Tutup form pelanggan' : '+ Tambah Pelanggan Baru'}
                </button>
              </div>

              <select
                value={selectedCustomerId}
                onChange={(e) => setSelectedCustomerId(e.target.value)}
                className="hj-select"
                disabled={isSubmitting}
              >
                <option value="">Pilih pelanggan...</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nama}
                    {c.sisa_bon > 0 ? ` (Sisa bon: ${formatRupiah(c.sisa_bon)})` : ''}
                  </option>
                ))}
              </select>
            </div>

            {showNewCustomerForm && (
              <div className="border-1.5 border-primary bg-primary-soft/30 rounded-[8px] p-4 space-y-3">
                <div className="text-[16px] font-bold text-ink">
                  Tambah pelanggan cepat
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="text"
                    value={newCustNama}
                    onChange={(e) => setNewCustNama(e.target.value)}
                    placeholder="Nama pelanggan (wajib)"
                    className="hj-input"
                  />
                  <input
                    type="text"
                    value={newCustHp}
                    onChange={(e) => setNewCustHp(e.target.value)}
                    placeholder="No. WhatsApp / HP"
                    className="hj-input"
                  />
                </div>
                <input
                  type="text"
                  value={newCustAlamat}
                  onChange={(e) => setNewCustAlamat(e.target.value)}
                  placeholder="Alamat pelanggan (opsional)"
                  className="hj-input"
                />
                <div className="flex justify-end">
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => void handleSaveNewCustomer()}
                    disabled={!newCustNama.trim() || isSavingCustomer}
                    isLoading={isSavingCustomer}
                  >
                    Simpan & Pilih Pelanggan
                  </Button>
                </div>
              </div>
            )}

            <div>
              <label className="hj-label">Jatuh tempo</label>
              <input
                type="date"
                value={jatuhTempo}
                onChange={(e) => setJatuhTempo(e.target.value)}
                className="hj-input"
                disabled={isSubmitting}
              />
            </div>

            <div className="border-1.5 border-warning bg-warning-soft/50 rounded-[8px] px-4 py-3 text-[16px] font-semibold text-warning">
              Nota tempo wajib memilih pelanggan dan tanggal jatuh tempo.
            </div>
          </div>
        )}

        {errorMsg && (
          <div className="bg-danger-soft border-1.5 border-danger rounded-[8px] px-4 py-3 text-[16px] font-semibold text-danger-ink">
            {errorMsg}
          </div>
        )}

        {/* Tombol Aksi Bawah */}
        <div className="grid grid-cols-2 gap-3 pt-1">
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onClose}
            disabled={isSubmitting}
            fullWidth
          >
            Batal
          </Button>

          {metode === 'TEMPO' ? (
            <Button
              type="submit"
              variant="warning"
              size="lg"
              disabled={!isTempoValid || isSubmitting}
              isLoading={isSubmitting}
              loadingText="Menyimpan..."
              fullWidth
            >
              SIMPAN NOTA TEMPO
            </Button>
          ) : (
            <Button
              type="submit"
              variant="success"
              size="lg"
              disabled={
                isSubmitting ||
                (metode === 'TUNAI' && !isCashEnough) ||
                (metode === 'TRANSFER' && !isTransferEnough)
              }
              isLoading={isSubmitting}
              loadingText="Memproses..."
              fullWidth
            >
              BAYAR & CETAK NOTA
            </Button>
          )}
        </div>
      </form>
    </ModalShell>
  );
};
