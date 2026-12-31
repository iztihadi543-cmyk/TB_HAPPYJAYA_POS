import React, { useEffect, useState } from 'react';
import { History, Layers, Package } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import type {
  ApiResponse,
  Category,
  PriceHistory,
  Product,
  ProductUnit,
} from '../../types';
import {
  formatDecimal,
  formatRibuanInput,
  formatRupiah,
  formatTanggalIndo,
  parseDecimalInput,
  parseRupiahInput,
  sanitizeDecimalInput,
} from '../../utils/format';
import { ModalShell } from '../ui/ModalShell';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { ImageUploadBox } from '../ImageUploadBox';

const BASE_UNITS = [
  'sak',
  'kg',
  'm',
  'batang',
  'buah',
  'pcs',
  'galon',
  'kaleng',
  'dus',
  'roll',
  'lembar',
  'kubik',
  'set',
];

const EXTRA_UNITS = [
  'palet',
  'dus',
  'roll',
  'ikat',
  'kotak',
  'karung',
  'lusin',
  'kodi',
  'bal',
  'pak',
];

type ProductModalTab = 'info' | 'units' | 'history';

export interface ProductFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  product: Product | null;
  categories: Category[];
  onSaved: (saved: Product) => void;
}

/**
 * Modal Tambah / Ubah Barang 3 Tab (`19`, `19a`, `19b`, `19c`, `19d`, `19e`):
 * - Tab 1: Info & Foto (TANPA SKU/Barcode & TANPA harga modal/beli)
 * - Tab 2: Konversi Satuan (`product_units`)
 * - Tab 3: Riwayat Harga (`price_histories`)
 */
export const ProductFormModal: React.FC<ProductFormModalProps> = ({
  isOpen,
  onClose,
  product,
  categories,
  onSaved,
}) => {
  const isEditMode = Boolean(product);
  const [activeTab, setActiveTab] = useState<ProductModalTab>('info');

  // Tab 1: Info & Foto
  const [nama, setNama] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [satuanSelect, setSatuanSelect] = useState('');
  const [customSatuan, setCustomSatuan] = useState('');
  const [merek, setMerek] = useState('');
  const [hargaEceranStr, setHargaEceranStr] = useState('');
  const [hargaResellerStr, setHargaResellerStr] = useState('');
  const [minQtyResellerStr, setMinQtyResellerStr] = useState('');
  const [stokStr, setStokStr] = useState('');
  const [stokMinStr, setStokMinStr] = useState('');
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [existingFotoUrl, setExistingFotoUrl] = useState<string | null>(null);
  const [removeFoto, setRemoveFoto] = useState(false);

  // Tab 2: Konversi Satuan
  const [units, setUnits] = useState<ProductUnit[]>([]);
  const [newUnitSelect, setNewUnitSelect] = useState('');
  const [newUnitCustom, setNewUnitCustom] = useState('');
  const [newUnitFactorStr, setNewUnitFactorStr] = useState('');
  const [newUnitEceranStr, setNewUnitEceranStr] = useState('');
  const [newUnitResellerStr, setNewUnitResellerStr] = useState('');
  const [isSavingUnits, setIsSavingUnits] = useState(false);
  const [unitsFeedback, setUnitsFeedback] = useState<string | null>(null);

  // Tab 3: Riwayat Harga
  const [priceHistories, setPriceHistories] = useState<PriceHistory[]>([]);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    setActiveTab('info');
    setErrorMsg(null);
    setUnitsFeedback(null);
    setFotoFile(null);
    setRemoveFoto(false);
    setNewUnitSelect('');
    setNewUnitCustom('');
    setNewUnitFactorStr('');
    setNewUnitEceranStr('');
    setNewUnitResellerStr('');

    if (product) {
      setNama(product.nama);
      setCategoryId(String(product.category_id));
      if (BASE_UNITS.includes(product.satuan_dasar)) {
        setSatuanSelect(product.satuan_dasar);
        setCustomSatuan('');
      } else {
        setSatuanSelect('__CUSTOM__');
        setCustomSatuan(product.satuan_dasar);
      }
      setMerek(product.merek || '');
      setHargaEceranStr(formatRibuanInput(product.harga_eceran));
      setHargaResellerStr(formatRibuanInput(product.harga_reseller));
      setMinQtyResellerStr(
        product.min_qty_reseller ? formatDecimal(product.min_qty_reseller) : ''
      );
      setStokStr(formatDecimal(product.stok_saat_ini));
      setStokMinStr(formatDecimal(product.stok_minimum));
      setExistingFotoUrl(product.foto_url);
      setUnits(product.product_units || []);
      setPriceHistories(product.price_histories || []);

      // Ambil detail lengkap terbaru (termasuk riwayat harga) dari backend
      setIsLoadingDetail(true);
      api
        .get<ApiResponse<Product>>(`/products/${product.id}`)
        .then((res) => {
          const detail = res.data.data;
          setUnits(detail.product_units || []);
          setPriceHistories(detail.price_histories || []);
        })
        .catch(() => {
          // Biarkan data awal yang sudah ada
        })
        .finally(() => setIsLoadingDetail(false));
    } else {
      setNama('');
      setCategoryId(categories[0] ? String(categories[0].id) : '');
      setSatuanSelect('');
      setCustomSatuan('');
      setMerek('');
      setHargaEceranStr('');
      setHargaResellerStr('');
      setMinQtyResellerStr('');
      setStokStr('');
      setStokMinStr('');
      setExistingFotoUrl(null);
      setUnits([]);
      setPriceHistories([]);
    }
  }, [isOpen, product, categories]);

  const effectiveSatuanDasar =
    satuanSelect === '__CUSTOM__' ? customSatuan.trim() : satuanSelect.trim();

  const effectiveNewUnitName =
    newUnitSelect === '__CUSTOM__' ? newUnitCustom.trim() : newUnitSelect.trim();

  const handleAddUnitRow = () => {
    setErrorMsg(null);
    setUnitsFeedback(null);

    if (!effectiveSatuanDasar) {
      setErrorMsg('Pilih satuan dasar di tab Info & Foto terlebih dahulu.');
      return;
    }
    if (!effectiveNewUnitName) {
      setErrorMsg('Pilih atau tulis nama satuan tambahan terlebih dahulu.');
      return;
    }
    if (effectiveNewUnitName.toLowerCase() === effectiveSatuanDasar.toLowerCase()) {
      setErrorMsg('Satuan tambahan tidak boleh sama dengan satuan dasar.');
      return;
    }
    if (
      units.some(
        (u) => u.nama_satuan.trim().toLowerCase() === effectiveNewUnitName.toLowerCase()
      )
    ) {
      setErrorMsg(`Satuan "${effectiveNewUnitName}" sudah ada di daftar konversi.`);
      return;
    }

    const factor = parseDecimalInput(newUnitFactorStr);
    if (!factor || factor <= 0) {
      setErrorMsg('Nilai "Setara dalam satuan dasar" harus lebih besar dari 0.');
      return;
    }

    const customEceran = newUnitEceranStr.trim()
      ? parseRupiahInput(newUnitEceranStr)
      : null;
    const customReseller = newUnitResellerStr.trim()
      ? parseRupiahInput(newUnitResellerStr)
      : null;

    setUnits((prev) => [
      ...prev,
      {
        nama_satuan: effectiveNewUnitName,
        nilai_konversi: factor,
        harga_eceran_satuan: customEceran,
        harga_reseller_satuan: customReseller,
      },
    ]);

    setNewUnitSelect('');
    setNewUnitCustom('');
    setNewUnitFactorStr('');
    setNewUnitEceranStr('');
    setNewUnitResellerStr('');
  };

  const handleRemoveUnitRow = (unitName: string) => {
    setUnits((prev) => prev.filter((u) => u.nama_satuan !== unitName));
    setUnitsFeedback(null);
  };

  const handleSaveUnitsOnly = async () => {
    setErrorMsg(null);
    setUnitsFeedback(null);

    // Jika pengguna sudah mengisi form satuan tambahan tapi belum klik "+ Tambah ke Daftar Konversi", masukkan otomatis
    let unitsToSave = [...units];
    if (effectiveNewUnitName && newUnitFactorStr.trim()) {
      const factor = parseDecimalInput(newUnitFactorStr);
      if (!effectiveSatuanDasar) {
        setErrorMsg('Pilih satuan dasar di tab Info & Foto sebelum menyimpan konversi.');
        return;
      }
      if (factor <= 0) {
        setErrorMsg('Nilai "Setara dalam satuan dasar" harus lebih besar dari 0.');
        return;
      }
      if (effectiveNewUnitName.toLowerCase() === effectiveSatuanDasar.toLowerCase()) {
        setErrorMsg('Satuan tambahan tidak boleh sama dengan satuan dasar.');
        return;
      }
      if (
        !unitsToSave.some(
          (u) => u.nama_satuan.toLowerCase() === effectiveNewUnitName.toLowerCase()
        )
      ) {
        unitsToSave = [
          ...unitsToSave,
          {
            nama_satuan: effectiveNewUnitName,
            nilai_konversi: factor,
            harga_eceran_satuan: newUnitEceranStr.trim()
              ? parseRupiahInput(newUnitEceranStr)
              : null,
            harga_reseller_satuan: newUnitResellerStr.trim()
              ? parseRupiahInput(newUnitResellerStr)
              : null,
          },
        ];
        setUnits(unitsToSave);
        setNewUnitSelect('');
        setNewUnitCustom('');
        setNewUnitFactorStr('');
        setNewUnitEceranStr('');
        setNewUnitResellerStr('');
      }
    }

    if (!isEditMode || !product) {
      if (!effectiveSatuanDasar) {
        setErrorMsg('Pilih satuan dasar di tab Info & Foto sebelum menyimpan konversi.');
        return;
      }
      setUnitsFeedback(
        'Konversi satuan siap disimpan. Klik "Simpan Barang" di tab Info & Foto untuk menyelesaikan.'
      );
      setActiveTab('info');
      return;
    }

    setIsSavingUnits(true);
    try {
      const res = await api.put<ApiResponse<Product>>(`/products/${product.id}/units`, {
        product_units: unitsToSave.map((u) => ({
          nama_satuan: u.nama_satuan,
          nilai_konversi: u.nilai_konversi,
          harga_eceran_satuan: u.harga_eceran_satuan ?? null,
          harga_reseller_satuan: u.harga_reseller_satuan ?? null,
        })),
      });
      setUnits(res.data.data.product_units || []);
      setUnitsFeedback('Konversi satuan berhasil disimpan.');
      onSaved(res.data.data);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal menyimpan konversi satuan.'));
    } finally {
      setIsSavingUnits(false);
    }
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    if (!nama.trim()) {
      setErrorMsg('Nama barang wajib diisi.');
      return;
    }
    if (!categoryId) {
      setErrorMsg('Pilih kategori barang terlebih dahulu.');
      return;
    }
    if (!effectiveSatuanDasar) {
      setErrorMsg('Pilih atau isi satuan dasar barang.');
      return;
    }

    const hargaEceran = parseRupiahInput(hargaEceranStr);
    if (hargaEceran <= 0) {
      setErrorMsg('Harga eceran wajib diisi lebih dari Rp 0.');
      return;
    }
    const hargaReseller = hargaResellerStr.trim()
      ? parseRupiahInput(hargaResellerStr)
      : hargaEceran;
    const stokVal = stokStr.trim() ? parseDecimalInput(stokStr) : 0;
    const stokMinVal = stokMinStr.trim() ? parseDecimalInput(stokMinStr) : 0;
    const minQtyReseller = minQtyResellerStr.trim()
      ? parseDecimalInput(minQtyResellerStr)
      : null;

    setIsSubmitting(true);
    try {
      const unitsPayload = units.map((u) => ({
        nama_satuan: u.nama_satuan,
        nilai_konversi: u.nilai_konversi,
        harga_eceran_satuan: u.harga_eceran_satuan ?? null,
        harga_reseller_satuan: u.harga_reseller_satuan ?? null,
      }));

      let savedProduct: Product;

      if (fotoFile) {
        const formData = new FormData();
        formData.append('nama', nama.trim());
        formData.append('category_id', categoryId);
        formData.append('satuan_dasar', effectiveSatuanDasar);
        formData.append('merek', merek.trim());
        formData.append('stok_saat_ini', String(stokVal));
        formData.append('stok_minimum', String(stokMinVal));
        formData.append('harga_eceran', String(hargaEceran));
        formData.append('harga_reseller', String(hargaReseller));
        if (minQtyReseller !== null && minQtyReseller > 0) {
          formData.append('min_qty_reseller', String(minQtyReseller));
        } else {
          formData.append('min_qty_reseller', '');
        }
        formData.append('product_units', JSON.stringify(unitsPayload));
        formData.append('foto', fotoFile);

        const res =
          isEditMode && product
            ? await api.put<ApiResponse<Product>>(`/products/${product.id}`, formData)
            : await api.post<ApiResponse<Product>>('/products', formData);
        savedProduct = res.data.data;
      } else {
        const body = {
          nama: nama.trim(),
          category_id: Number(categoryId),
          satuan_dasar: effectiveSatuanDasar,
          merek: merek.trim() || null,
          stok_saat_ini: stokVal,
          stok_minimum: stokMinVal,
          harga_eceran: hargaEceran,
          harga_reseller: hargaReseller,
          min_qty_reseller: minQtyReseller && minQtyReseller > 0 ? minQtyReseller : null,
          product_units: unitsPayload,
          ...(isEditMode && removeFoto ? { remove_foto: true } : {}),
        };

        const res =
          isEditMode && product
            ? await api.put<ApiResponse<Product>>(`/products/${product.id}`, body)
            : await api.post<ApiResponse<Product>>('/products', body);
        savedProduct = res.data.data;
      }

      onSaved(savedProduct);
      onClose();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal menyimpan data barang.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={isSubmitting || isSavingUnits ? () => {} : onClose}
      title={isEditMode ? 'Ubah barang' : 'Tambah barang'}
      maxWidthClass="max-w-[700px]"
    >
      <div className="space-y-4">
        {/* 3 Tab Navigasi */}
        <div className="flex flex-wrap items-center gap-2.5">
          {(
            [
              { key: 'info', label: 'Info & Foto', icon: Package },
              { key: 'units', label: 'Konversi Satuan', icon: Layers },
              { key: 'history', label: 'Riwayat Harga', icon: History },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setActiveTab(tab.key);
                  setErrorMsg(null);
                }}
                className={[
                  'h-10 px-4 rounded-lg border text-sm font-bold transition-colors inline-flex items-center gap-1.5',
                  active
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line hover:border-primary',
                ].join(' ')}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* TAB 1: INFO & FOTO (19 / 19a) */}
        {activeTab === 'info' && (
          <form onSubmit={handleSaveProduct} className="space-y-4">
            <div>
              <label className="hj-label">Nama barang (wajib)</label>
              <input
                type="text"
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                placeholder="Masukkan nama barang"
                className="hj-input"
                autoFocus
                disabled={isSubmitting}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="hj-label">Kategori</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="hj-select"
                  disabled={isSubmitting}
                >
                  <option value="">Pilih kategori</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="hj-label">Satuan dasar</label>
                <select
                  value={satuanSelect}
                  onChange={(e) => setSatuanSelect(e.target.value)}
                  className="hj-select"
                  disabled={isSubmitting}
                >
                  <option value="">Pilih satuan</option>
                  {BASE_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                  <option value="__CUSTOM__">Satuan lainnya (ketik manual)...</option>
                </select>
              </div>
            </div>

            {satuanSelect === '__CUSTOM__' && (
              <div>
                <label className="hj-label">Nama satuan dasar khusus</label>
                <input
                  type="text"
                  value={customSatuan}
                  onChange={(e) => setCustomSatuan(e.target.value)}
                  placeholder="Contoh: ikat, pasang, karung"
                  className="hj-input"
                  disabled={isSubmitting}
                />
              </div>
            )}

            <div>
              <label className="hj-label">Merek (opsional)</label>
              <input
                type="text"
                value={merek}
                onChange={(e) => setMerek(e.target.value)}
                placeholder="Contoh: Tiga Roda, Dulux, Rucika"
                className="hj-input"
                disabled={isSubmitting}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="hj-label">Harga eceran (Rp)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={hargaEceranStr}
                  onChange={(e) =>
                    setHargaEceranStr(
                      e.target.value.trim() ? formatRibuanInput(e.target.value) : ''
                    )
                  }
                  placeholder="0"
                  className="hj-input tabular-nums"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <label className="hj-label">Harga reseller (Rp)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={hargaResellerStr}
                  onChange={(e) =>
                    setHargaResellerStr(
                      e.target.value.trim() ? formatRibuanInput(e.target.value) : ''
                    )
                  }
                  placeholder="0"
                  className="hj-input tabular-nums"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="hj-label">
                  {isEditMode ? 'Stok sekarang' : 'Stok awal (desimal)'}
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={stokStr}
                  onChange={(e) => setStokStr(sanitizeDecimalInput(e.target.value))}
                  placeholder="0,00"
                  className="hj-input tabular-nums"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <label className="hj-label">Batas minimal stok</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={stokMinStr}
                  onChange={(e) => setStokMinStr(sanitizeDecimalInput(e.target.value))}
                  placeholder="0"
                  className="hj-input tabular-nums"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <label className="hj-label">Min. qty reseller</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={minQtyResellerStr}
                  onChange={(e) =>
                    setMinQtyResellerStr(sanitizeDecimalInput(e.target.value))
                  }
                  placeholder="Opsional"
                  className="hj-input tabular-nums"
                  disabled={isSubmitting}
                />
              </div>
            </div>

            <ImageUploadBox
              buttonLabel="Unggah Foto"
              helperText="Opsional"
              selectedFile={fotoFile}
              existingImageUrl={removeFoto ? null : existingFotoUrl}
              onSelectFile={(f) => {
                setFotoFile(f);
                if (f) setRemoveFoto(false);
              }}
              onRemoveExisting={() => {
                setRemoveFoto(true);
                setExistingFotoUrl(null);
              }}
            />

            {unitsFeedback && (
              <div className="bg-success-soft border border-success rounded-xl px-4 py-3 text-sm font-semibold text-green-900">
                {unitsFeedback}
              </div>
            )}

            {errorMsg && (
              <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-danger-ink">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={isSubmitting}
                loadingText="Menyimpan..."
              >
                Simpan Barang
              </Button>
            </div>
          </form>
        )}

        {/* TAB 2: KONVERSI SATUAN (19b / 19d) */}
        {activeTab === 'units' && (
          <div className="space-y-4">
            <div className="bg-primary-soft border border-blue-200 rounded-xl px-4 py-3 text-sm font-medium text-ink">
              {effectiveSatuanDasar
                ? `Satuan dasar: ${effectiveSatuanDasar}. Setiap penjualan otomatis dikonversi ke satuan dasar.`
                : 'Pilih satuan dasar di tab Info & Foto sebelum menyimpan konversi.'}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="hj-label">Satuan tambahan</label>
                <select
                  value={newUnitSelect}
                  onChange={(e) => setNewUnitSelect(e.target.value)}
                  className="hj-select"
                  disabled={isSavingUnits}
                >
                  <option value="">Pilih satuan</option>
                  {EXTRA_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                  <option value="__CUSTOM__">Ketik satuan lain...</option>
                </select>
              </div>

              <div>
                <label className="hj-label">Setara dalam satuan dasar</label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={newUnitFactorStr}
                  onChange={(e) =>
                    setNewUnitFactorStr(sanitizeDecimalInput(e.target.value))
                  }
                  placeholder="0"
                  className="hj-input tabular-nums"
                  disabled={isSavingUnits}
                />
              </div>
            </div>

            {newUnitSelect === '__CUSTOM__' && (
              <div>
                <label className="hj-label">Nama satuan tambahan khusus</label>
                <input
                  type="text"
                  value={newUnitCustom}
                  onChange={(e) => setNewUnitCustom(e.target.value)}
                  placeholder="Contoh: truk, kubik, peti"
                  className="hj-input"
                  disabled={isSavingUnits}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="hj-label">Harga eceran satuan (opsional)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newUnitEceranStr}
                  onChange={(e) =>
                    setNewUnitEceranStr(
                      e.target.value.trim() ? formatRibuanInput(e.target.value) : ''
                    )
                  }
                  placeholder="Otomatis × nilai konversi"
                  className="hj-input tabular-nums"
                  disabled={isSavingUnits}
                />
              </div>
              <div>
                <label className="hj-label">Harga reseller satuan (opsional)</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={newUnitResellerStr}
                  onChange={(e) =>
                    setNewUnitResellerStr(
                      e.target.value.trim() ? formatRibuanInput(e.target.value) : ''
                    )
                  }
                  placeholder="Otomatis × nilai konversi"
                  className="hj-input tabular-nums"
                  disabled={isSavingUnits}
                />
              </div>
            </div>

            <div>
              <Button
                type="button"
                variant="outline-primary"
                onClick={handleAddUnitRow}
                disabled={isSavingUnits}
              >
                + Tambah ke Daftar Konversi
              </Button>
            </div>

            {units.length > 0 && (
              <div className="border border-line rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-primary-soft/80 border-b border-line text-[13px] font-semibold text-ink">
                      <th className="py-3 px-4">Satuan tambahan</th>
                      <th className="py-3 px-4">Setara dengan</th>
                      <th className="py-3 px-4 text-right">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {units.map((u) => (
                      <tr key={u.nama_satuan} className="bg-surface">
                        <td className="py-3 px-4 font-bold text-ink">
                          1 {u.nama_satuan}
                        </td>
                        <td className="py-3 px-4 font-medium text-ink-secondary tabular-nums">
                          {formatDecimal(u.nilai_konversi)}{' '}
                          {effectiveSatuanDasar || 'satuan dasar'}
                          {u.harga_eceran_satuan
                            ? ` · Eceran ${formatRupiah(u.harga_eceran_satuan)}`
                            : ''}
                          {u.harga_reseller_satuan
                            ? ` · Reseller ${formatRupiah(u.harga_reseller_satuan)}`
                            : ''}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <Button
                            type="button"
                            variant="outline-danger"
                            onClick={() => handleRemoveUnitRow(u.nama_satuan)}
                            disabled={isSavingUnits}
                          >
                            Hapus
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {unitsFeedback && (
              <div className="bg-success-soft border border-success rounded-xl px-4 py-3 text-sm font-semibold text-green-900">
                {unitsFeedback}
              </div>
            )}

            {errorMsg && (
              <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-danger-ink">
                {errorMsg}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                disabled={isSavingUnits}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="primary"
                onClick={() => void handleSaveUnitsOnly()}
                isLoading={isSavingUnits}
                loadingText="Menyimpan..."
              >
                Simpan Konversi
              </Button>
            </div>
          </div>
        )}

        {/* TAB 3: RIWAYAT HARGA (19c / 19e) */}
        {activeTab === 'history' && (
          <div className="space-y-4">
            {!isEditMode ? (
              <div className="bg-primary-soft border border-blue-200 rounded-xl px-4 py-4 text-sm font-medium text-ink leading-relaxed">
                Belum ada riwayat harga. Riwayat muncul setelah barang disimpan dan harga
                pertama diubah.
              </div>
            ) : isLoadingDetail ? (
              <div className="py-8 text-center text-sm font-semibold text-ink-muted">
                Memuat riwayat perubahan harga...
              </div>
            ) : priceHistories.length === 0 ? (
              <div className="bg-primary-soft border border-blue-200 rounded-xl px-4 py-4 text-sm font-medium text-ink leading-relaxed">
                Belum ada perubahan harga yang tercatat untuk barang ini. Setiap kali harga
                eceran atau harga reseller diubah, riwayat akan otomatis muncul di sini.
              </div>
            ) : (
              <div className="border border-line rounded-xl overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-primary-soft/80 border-b border-line text-[13px] font-semibold text-ink">
                      <th className="py-3 px-4">Tanggal</th>
                      <th className="py-3 px-4">Tipe</th>
                      <th className="py-3 px-4 text-right">Harga Lama</th>
                      <th className="py-3 px-4 text-right">Harga Baru</th>
                      <th className="py-3 px-4">Dicatat oleh</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {priceHistories.map((ph) => (
                      <tr key={ph.id} className="bg-surface">
                        <td className="py-3 px-4 font-medium text-ink whitespace-nowrap">
                          {formatTanggalIndo(ph.created_at, { shortMonth: true })}
                        </td>
                        <td className="py-3 px-4">
                          <Badge
                            variant={ph.tipe_harga === 'RESELLER' ? 'primary' : 'neutral'}
                          >
                            {ph.tipe_harga === 'RESELLER' ? 'Reseller' : 'Eceran'}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 text-right text-ink-muted font-medium tabular-nums whitespace-nowrap">
                          {formatRupiah(ph.harga_lama)}
                        </td>
                        <td className="py-3 px-4 text-right text-ink font-bold tabular-nums whitespace-nowrap">
                          {formatRupiah(ph.harga_baru)}
                        </td>
                        <td className="py-3 px-4 font-medium text-ink-secondary">
                          {ph.dicatat_oleh || 'Pemilik'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </div>
    </ModalShell>
  );
};
