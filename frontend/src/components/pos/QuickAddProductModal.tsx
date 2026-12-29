import React, { useEffect, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api';
import type { ApiResponse, Category, Product } from '../../types';
import {
  formatRibuanInput,
  parseDecimalInput,
  parseRupiahInput,
  sanitizeDecimalInput,
} from '../../utils/format';
import { ModalShell } from '../ui/ModalShell';
import { Button } from '../ui/Button';
import { ImageUploadBox } from '../ImageUploadBox';

const COMMON_BUILDING_UNITS = [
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

export interface QuickAddProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  onCreated: (product: Product, addToCart: boolean) => void;
}

/**
 * Modal `18 Modal Tambah Barang Cepat.jpg` — Tambah Barang Baru langsung dari layar Kasir POS.
 */
export const QuickAddProductModal: React.FC<QuickAddProductModalProps> = ({
  isOpen,
  onClose,
  categories,
  onCreated,
}) => {
  const [nama, setNama] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [satuanSelect, setSatuanSelect] = useState<string>('');
  const [customSatuan, setCustomSatuan] = useState<string>('');
  const [stokAwalStr, setStokAwalStr] = useState<string>('');
  const [hargaEceranStr, setHargaEceranStr] = useState<string>('');
  const [hargaResellerStr, setHargaResellerStr] = useState<string>('');
  const [fotoFile, setFotoFile] = useState<File | null>(null);
  const [addToCart, setAddToCart] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNama('');
      setCategoryId(categories[0] ? String(categories[0].id) : '');
      setSatuanSelect('');
      setCustomSatuan('');
      setStokAwalStr('');
      setHargaEceranStr('');
      setHargaResellerStr('');
      setFotoFile(null);
      setAddToCart(true);
      setErrorMsg(null);
    }
  }, [isOpen, categories]);

  const effectiveSatuan =
    satuanSelect === '__CUSTOM__' ? customSatuan.trim() : satuanSelect.trim();

  const handleSubmit = async (e: React.FormEvent) => {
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
    if (!effectiveSatuan) {
      setErrorMsg('Pilih atau isi satuan dasar barang.');
      return;
    }

    const hargaEceran = parseRupiahInput(hargaEceranStr);
    if (hargaEceran <= 0) {
      setErrorMsg('Harga eceran harus lebih dari Rp 0.');
      return;
    }

    const rawReseller = parseRupiahInput(hargaResellerStr);
    const hargaReseller = hargaResellerStr.trim() ? rawReseller : hargaEceran;
    const stokAwal = stokAwalStr.trim() ? parseDecimalInput(stokAwalStr) : 0;

    setIsSubmitting(true);
    try {
      let createdProduct: Product;

      if (fotoFile) {
        const formData = new FormData();
        formData.append('nama', nama.trim());
        formData.append('category_id', categoryId);
        formData.append('satuan', effectiveSatuan);
        formData.append('stok_awal', String(stokAwal));
        formData.append('harga_eceran', String(hargaEceran));
        formData.append('harga_reseller', String(hargaReseller));
        formData.append('foto', fotoFile);

        const res = await api.post<ApiResponse<Product>>('/products/quick', formData);
        createdProduct = res.data.data;
      } else {
        const res = await api.post<ApiResponse<Product>>('/products/quick', {
          nama: nama.trim(),
          category_id: Number(categoryId),
          satuan: effectiveSatuan,
          stok_awal: stokAwal,
          harga_eceran: hargaEceran,
          harga_reseller: hargaReseller,
        });
        createdProduct = res.data.data;
      }

      onCreated(createdProduct, addToCart);
      onClose();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal menyimpan barang baru.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={isSubmitting ? () => {} : onClose}
      title="Tambah barang cepat"
      subtitle="Buat barang dari kasir tanpa meninggalkan transaksi."
      maxWidthClass="max-w-[640px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="hj-label">Nama barang (wajib)</label>
          <input
            type="text"
            value={nama}
            onChange={(e) => setNama(e.target.value)}
            placeholder="Contoh: Semen Tiga Roda 50kg"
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
            <label className="hj-label">Satuan</label>
            <select
              value={satuanSelect}
              onChange={(e) => setSatuanSelect(e.target.value)}
              className="hj-select"
              disabled={isSubmitting}
            >
              <option value="">Pilih satuan</option>
              {COMMON_BUILDING_UNITS.map((u) => (
                <option key={u} value={u}>
                  {u}
                </option>
              ))}
              <option value="__CUSTOM__">Satuan lainnya (ketik sendiri)...</option>
            </select>
          </div>
        </div>

        {satuanSelect === '__CUSTOM__' && (
          <div>
            <label className="hj-label">Nama satuan khusus</label>
            <input
              type="text"
              value={customSatuan}
              onChange={(e) => setCustomSatuan(e.target.value)}
              placeholder="Contoh: ikat, karung, pasang"
              className="hj-input"
              disabled={isSubmitting}
            />
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="hj-label">Stok awal (boleh desimal)</label>
            <input
              type="text"
              inputMode="decimal"
              value={stokAwalStr}
              onChange={(e) => setStokAwalStr(sanitizeDecimalInput(e.target.value))}
              placeholder="0,00"
              className="hj-input tabular-nums"
              disabled={isSubmitting}
            />
          </div>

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
            placeholder="0 (kosongkan jika sama dengan harga eceran)"
            className="hj-input tabular-nums"
            disabled={isSubmitting}
          />
        </div>

        <ImageUploadBox
          buttonLabel="Unggah Foto"
          helperText="Opsional · JPG atau PNG"
          selectedFile={fotoFile}
          onSelectFile={setFotoFile}
        />

        <label className="inline-flex items-center gap-3 cursor-pointer select-none pt-1">
          <input
            type="checkbox"
            checked={addToCart}
            onChange={(e) => setAddToCart(e.target.checked)}
            className="w-6 h-6 rounded-[6px] border-1.5 border-ink accent-primary cursor-pointer"
            disabled={isSubmitting}
          />
          <span className="text-[17px] font-bold text-ink">Masukkan ke keranjang</span>
        </label>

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
    </ModalShell>
  );
};
