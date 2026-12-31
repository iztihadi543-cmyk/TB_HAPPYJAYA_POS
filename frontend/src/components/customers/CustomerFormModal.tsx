import React, { useEffect, useState } from 'react';
import { Store, User } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import type { ApiResponse, Customer } from '../../types';
import { Button } from '../ui/Button';
import { ModalShell } from '../ui/ModalShell';

export interface CustomerFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingCustomer: Customer | null;
  onSaved: (customer: Customer, mode: 'create' | 'edit') => void;
}

/**
 * Modal Tambah / Ubah Pelanggan (`22 Modal Tambah Pelanggan.jpg`).
 */
export const CustomerFormModal: React.FC<CustomerFormModalProps> = ({
  isOpen,
  onClose,
  editingCustomer,
  onSaved,
}) => {
  const isEdit = Boolean(editingCustomer);

  const [nama, setNama] = useState('');
  const [noHp, setNoHp] = useState('');
  const [jenisPelanggan, setJenisPelanggan] = useState<'ECERAN' | 'RESELLER'>('ECERAN');
  const [alamat, setAlamat] = useState('');
  const [catatan, setCatatan] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    if (editingCustomer) {
      setNama(editingCustomer.nama || '');
      setNoHp(editingCustomer.no_hp || '');
      setJenisPelanggan(
        editingCustomer.jenis_pelanggan === 'RESELLER' ||
          editingCustomer.tipe_pelanggan === 'RESELLER'
          ? 'RESELLER'
          : 'ECERAN'
      );
      setAlamat(editingCustomer.alamat || '');
      setCatatan('');
    } else {
      setNama('');
      setNoHp('');
      setJenisPelanggan('ECERAN');
      setAlamat('');
      setCatatan('');
    }
  }, [isOpen, editingCustomer]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nama.trim();
    if (!trimmedName) {
      setErrorMsg('Nama pelanggan wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const payload: Record<string, string | null> = {
        nama: trimmedName,
        no_hp: noHp.trim() || null,
        jenis_pelanggan: jenisPelanggan,
        alamat: alamat.trim() || null,
      };
      if (!isEdit && catatan.trim()) {
        payload.catatan = catatan.trim();
      }

      if (isEdit && editingCustomer) {
        const res = await api.put<ApiResponse<Customer>>(
          `/customers/${editingCustomer.id}`,
          payload
        );
        onSaved(res.data.data, 'edit');
      } else {
        const res = await api.post<ApiResponse<Customer>>('/customers', payload);
        onSaved(res.data.data, 'create');
      }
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
      title={isEdit ? 'Ubah Data Pelanggan' : 'Tambah Pelanggan'}
      maxWidthClass="max-w-[580px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-red-900">
            {errorMsg}
          </div>
        )}

        <div>
          <label className="hj-label" htmlFor="cust-nama">
            Nama pelanggan <span className="text-danger">*</span>
          </label>
          <input
            id="cust-nama"
            type="text"
            className="hj-input"
            placeholder="Contoh: Pak Budi Santoso / CV Maju Jaya"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            autoFocus
            maxLength={191}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="hj-label" htmlFor="cust-hp">
              Nomor HP / WhatsApp
            </label>
            <input
              id="cust-hp"
              type="text"
              className="hj-input tabular-nums"
              placeholder="Contoh: 0812-3456-7890"
              value={noHp}
              onChange={(e) => setNoHp(e.target.value)}
              maxLength={40}
            />
          </div>

          <div>
            <span className="hj-label">Tipe pelanggan</span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setJenisPelanggan('ECERAN')}
                className={[
                  'min-h-[40px] h-10 px-3 rounded-xl text-sm font-bold border transition-colors inline-flex items-center justify-center gap-1.5',
                  jenisPelanggan === 'ECERAN'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line hover:bg-slate-100',
                ].join(' ')}
              >
                <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Eceran</span>
              </button>
              <button
                type="button"
                onClick={() => setJenisPelanggan('RESELLER')}
                className={[
                  'min-h-[40px] h-10 px-3 rounded-xl text-sm font-bold border transition-colors inline-flex items-center justify-center gap-1.5',
                  jenisPelanggan === 'RESELLER'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line hover:bg-slate-100',
                ].join(' ')}
              >
                <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Reseller</span>
              </button>
            </div>
          </div>
        </div>

        <div>
          <label className="hj-label" htmlFor="cust-alamat">
            Alamat
          </label>
          <textarea
            id="cust-alamat"
            rows={2}
            className="w-full px-4 py-3 text-sm text-ink bg-surface border border-line rounded-xl focus:outline-none focus:border-primary resize-none"
            placeholder="Contoh: Jl. Raya Wonosari No. 12"
            value={alamat}
            onChange={(e) => setAlamat(e.target.value)}
          />
        </div>

        {!isEdit && (
          <div>
            <label className="hj-label" htmlFor="cust-catatan">
              Catatan (opsional)
            </label>
            <input
              id="cust-catatan"
              type="text"
              className="hj-input"
              placeholder="Contoh: Proyek ruko depan pasar"
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              maxLength={150}
            />
          </div>
        )}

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
            {isEdit ? 'Simpan Perubahan' : 'Simpan Pelanggan'}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
