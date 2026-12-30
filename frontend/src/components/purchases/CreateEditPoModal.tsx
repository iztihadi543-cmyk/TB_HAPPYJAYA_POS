import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import type { ApiResponse, Product, PurchaseOrder, Supplier } from '../../types';
import {
  formatDecimal,
  parseDecimalInput,
  sanitizeDecimalInput,
} from '../../utils/format';
import { Button } from '../ui/Button';
import { ModalShell } from '../ui/ModalShell';

export interface CreateEditPoModalProps {
  isOpen: boolean;
  onClose: () => void;
  editingPo: PurchaseOrder | null;
  preselectProductId?: number | null;
  onSaved: (po: PurchaseOrder, mode: 'create' | 'edit') => void;
}

interface PoDraftRow {
  rowKey: string;
  productId: string;
  namaSatuan: string;
  qtyText: string;
}

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function createEmptyRow(keySeed: number): PoDraftRow {
  return {
    rowKey: `row-${Date.now()}-${keySeed}`,
    productId: '',
    namaSatuan: '',
    qtyText: '',
  };
}

/**
 * Modal Buat / Ubah Pesanan Kulakan (PO).
 * Aturan bisnis wajib: TANPA kolom harga modal / harga beli.
 */
export const CreateEditPoModal: React.FC<CreateEditPoModalProps> = ({
  isOpen,
  onClose,
  editingPo,
  preselectProductId = null,
  onSaved,
}) => {
  const isEdit = Boolean(editingPo);

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);

  const [supplierMode, setSupplierMode] = useState<'existing' | 'new'>('existing');
  const [supplierId, setSupplierId] = useState('');
  const [newSupplierName, setNewSupplierName] = useState('');
  const [newSupplierHp, setNewSupplierHp] = useState('');
  const [newSupplierAlamat, setNewSupplierAlamat] = useState('');
  const [tanggalPesan, setTanggalPesan] = useState(getTodayDateInput());

  const [rows, setRows] = useState<PoDraftRow[]>([createEmptyRow(1)]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setSupplierMode('existing');
    setNewSupplierName('');
    setNewSupplierHp('');
    setNewSupplierAlamat('');

    let cancelled = false;
    setIsLoadingOptions(true);
    Promise.all([
      api.get<ApiResponse<Supplier[]>>('/purchases/suppliers'),
      api.get<ApiResponse<{ items: Product[] }>>('/products', {
        params: { all: true, limit: 200 },
      }),
    ])
      .then(([supRes, prodRes]) => {
        if (cancelled) return;
        const supList = supRes.data.data || [];
        const prodList = prodRes.data.data?.items || [];
        setSuppliers(supList);
        setProducts(prodList);

        if (editingPo) {
          setSupplierId(String(editingPo.supplier_id));
          setTanggalPesan(
            editingPo.tanggal_pesan
              ? new Date(editingPo.tanggal_pesan).toISOString().slice(0, 10)
              : getTodayDateInput()
          );
          setRows(
            editingPo.items.length > 0
              ? editingPo.items.map((it, idx) => ({
                  rowKey: `edit-${it.id}-${idx}`,
                  productId: String(it.product_id),
                  namaSatuan: it.nama_satuan,
                  qtyText: formatDecimal(it.qty_dipesan),
                }))
              : [createEmptyRow(1)]
          );
        } else {
          setSupplierId(supList[0] ? String(supList[0].id) : '');
          if (supList.length === 0) {
            setSupplierMode('new');
          }
          setTanggalPesan(getTodayDateInput());

          if (preselectProductId) {
            const found = prodList.find((p) => p.id === preselectProductId);
            if (found) {
              setRows([
                {
                  rowKey: `pre-${found.id}`,
                  productId: String(found.id),
                  namaSatuan: found.satuan_dasar,
                  qtyText: '',
                },
              ]);
              return;
            }
          }
          setRows([createEmptyRow(1)]);
        }
      })
      .catch((err) => {
        if (!cancelled) setErrorMsg(getApiErrorMessage(err));
      })
      .finally(() => {
        if (!cancelled) setIsLoadingOptions(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, editingPo, preselectProductId]);

  const getUnitsForProduct = (pid: string): Array<{ nama_satuan: string; nilai_konversi: number }> => {
    const product = products.find((p) => p.id === Number(pid));
    if (!product) return [];
    const base = [{ nama_satuan: product.satuan_dasar, nilai_konversi: 1 }];
    const extras = (product.product_units || [])
      .filter((u) => u.nama_satuan.toLowerCase() !== product.satuan_dasar.toLowerCase())
      .map((u) => ({ nama_satuan: u.nama_satuan, nilai_konversi: u.nilai_konversi }));
    return [...base, ...extras];
  };

  const updateRowProduct = (rowKey: string, pid: string) => {
    const product = products.find((p) => p.id === Number(pid));
    setRows((prev) =>
      prev.map((row) =>
        row.rowKey === rowKey
          ? {
              ...row,
              productId: pid,
              namaSatuan: product ? product.satuan_dasar : '',
            }
          : row
      )
    );
  };

  const updateRowField = (rowKey: string, field: 'namaSatuan' | 'qtyText', value: string) => {
    setRows((prev) =>
      prev.map((row) => (row.rowKey === rowKey ? { ...row, [field]: value } : row))
    );
  };

  const removeRow = (rowKey: string) => {
    setRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.rowKey !== rowKey)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (supplierMode === 'existing' && !supplierId) {
      setErrorMsg('Pilih pemasok terlebih dahulu atau tambah pemasok baru.');
      return;
    }
    if (supplierMode === 'new' && !newSupplierName.trim()) {
      setErrorMsg('Nama pemasok baru wajib diisi.');
      return;
    }

    const preparedItems: Array<{
      product_id: number;
      nama_satuan: string;
      qty_dipesan: number;
    }> = [];

    for (let i = 0; i < rows.length; i += 1) {
      const row = rows[i];
      if (!row.productId) {
        setErrorMsg(`Baris barang #${i + 1}: pilih barang terlebih dahulu.`);
        return;
      }
      const qty = parseDecimalInput(row.qtyText);
      if (qty <= 0) {
        setErrorMsg(`Baris barang #${i + 1}: jumlah dipesan harus lebih dari 0.`);
        return;
      }
      const product = products.find((p) => p.id === Number(row.productId));
      preparedItems.push({
        product_id: Number(row.productId),
        nama_satuan: row.namaSatuan || product?.satuan_dasar || '',
        qty_dipesan: qty,
      });
    }

    setIsSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        tanggal_pesan: tanggalPesan,
        items: preparedItems,
      };
      if (supplierMode === 'existing') {
        payload.supplier_id = Number(supplierId);
      } else {
        payload.supplier_nama = newSupplierName.trim();
        if (newSupplierHp.trim()) payload.supplier_no_hp = newSupplierHp.trim();
        if (newSupplierAlamat.trim()) payload.supplier_alamat = newSupplierAlamat.trim();
      }

      if (isEdit && editingPo) {
        const res = await api.put<ApiResponse<PurchaseOrder>>(
          `/purchases/${editingPo.id}`,
          payload
        );
        onSaved(res.data.data, 'edit');
      } else {
        const res = await api.post<ApiResponse<PurchaseOrder>>('/purchases', payload);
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
      title={isEdit ? `Ubah PO ${editingPo?.no_po}` : 'Buat Pesanan Kulakan (PO)'}
      maxWidthClass="max-w-[780px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-red-900">
            {errorMsg}
          </div>
        )}

        {/* Pilihan Pemasok */}
        <div className="bg-canvas border border-line rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">Pemasok</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSupplierMode('existing')}
                className={[
                  'h-9 px-3 rounded-xl text-sm font-bold border transition-colors',
                  supplierMode === 'existing'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line hover:bg-slate-100',
                ].join(' ')}
              >
                Pemasok Terdaftar
              </button>
              <button
                type="button"
                onClick={() => setSupplierMode('new')}
                className={[
                  'h-9 px-3 rounded-xl text-sm font-bold border transition-colors',
                  supplierMode === 'new'
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line hover:bg-slate-100',
                ].join(' ')}
              >
                + Pemasok Baru
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {supplierMode === 'existing' ? (
              <div className="sm:col-span-2">
                <label className="hj-label" htmlFor="po-supplier">
                  Pilih pemasok <span className="text-danger">*</span>
                </label>
                <select
                  id="po-supplier"
                  className="hj-select"
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  disabled={isLoadingOptions}
                >
                  <option value="">
                    {isLoadingOptions ? 'Memuat pemasok...' : '-- Pilih pemasok --'}
                  </option>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={String(sup.id)}>
                      {sup.nama}
                      {sup.no_hp ? ` (${sup.no_hp})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="sm:col-span-2 space-y-3">
                <div>
                  <label className="hj-label" htmlFor="po-new-sup-name">
                    Nama pemasok baru <span className="text-danger">*</span>
                  </label>
                  <input
                    id="po-new-sup-name"
                    type="text"
                    className="hj-input"
                    placeholder="Contoh: PT Semen Jaya Abadi"
                    value={newSupplierName}
                    onChange={(e) => setNewSupplierName(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="hj-label" htmlFor="po-new-sup-hp">
                      No. HP (opsional)
                    </label>
                    <input
                      id="po-new-sup-hp"
                      type="text"
                      className="hj-input tabular-nums"
                      placeholder="0812-xxxx-xxxx"
                      value={newSupplierHp}
                      onChange={(e) => setNewSupplierHp(e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="hj-label" htmlFor="po-new-sup-addr">
                      Alamat (opsional)
                    </label>
                    <input
                      id="po-new-sup-addr"
                      type="text"
                      className="hj-input"
                      placeholder="Kota / alamat gudang"
                      value={newSupplierAlamat}
                      onChange={(e) => setNewSupplierAlamat(e.target.value)}
                    />
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="hj-label" htmlFor="po-date">
                Tanggal pesan
              </label>
              <input
                id="po-date"
                type="date"
                className="hj-input tabular-nums"
                value={tanggalPesan}
                onChange={(e) => setTanggalPesan(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Daftar Barang PO */}
        <div className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold text-ink">
              Daftar Barang Dipesan ({rows.length} baris)
            </span>
            <Button
              type="button"
              variant="outline-primary"
              leftIcon={<Plus className="w-4 h-4" />}
              onClick={() => setRows((prev) => [...prev, createEmptyRow(prev.length + 1)])}
            >
              Tambah Baris
            </Button>
          </div>

          <div className="max-h-[300px] overflow-y-auto space-y-2.5 pr-1">
            {rows.map((row, idx) => {
              const unitOpts = getUnitsForProduct(row.productId);
              return (
                <div
                  key={row.rowKey}
                  className="bg-surface border border-line rounded-xl p-3 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end"
                >
                  <div className="sm:col-span-5">
                    <label className="block text-[13px] font-semibold text-ink mb-1">
                      Barang #{idx + 1}
                    </label>
                    <select
                      className="hj-select"
                      value={row.productId}
                      onChange={(e) => updateRowProduct(row.rowKey, e.target.value)}
                      disabled={isLoadingOptions}
                    >
                      <option value="">-- Pilih barang --</option>
                      {products.map((p) => (
                        <option key={p.id} value={String(p.id)}>
                          {p.nama}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[13px] font-semibold text-ink mb-1">
                      Satuan
                    </label>
                    <select
                      className="hj-select"
                      value={row.namaSatuan}
                      onChange={(e) =>
                        updateRowField(row.rowKey, 'namaSatuan', e.target.value)
                      }
                      disabled={!row.productId}
                    >
                      {unitOpts.map((u) => (
                        <option key={u.nama_satuan} value={u.nama_satuan}>
                          {u.nama_satuan}
                          {u.nilai_konversi > 1
                            ? ` (×${formatDecimal(u.nilai_konversi)})`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[13px] font-semibold text-ink mb-1">
                      Jumlah
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="hj-input tabular-nums text-center font-bold"
                      placeholder="0"
                      value={row.qtyText}
                      onChange={(e) =>
                        updateRowField(
                          row.rowKey,
                          'qtyText',
                          sanitizeDecimalInput(e.target.value)
                        )
                      }
                    />
                  </div>

                  <div className="sm:col-span-2 flex justify-end">
                    <Button
                      type="button"
                      variant="outline-danger"
                      fullWidth
                      disabled={rows.length <= 1}
                      onClick={() => removeRow(row.rowKey)}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>
              );
            })}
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
            {isEdit ? 'Simpan Perubahan PO' : 'Buat PO Baru'}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
