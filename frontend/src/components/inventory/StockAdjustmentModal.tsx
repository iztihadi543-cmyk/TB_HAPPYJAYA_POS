import React, { useEffect, useMemo, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api';
import type { ApiResponse, Product, ReturnType, Supplier } from '../../types';
import {
  formatDecimal,
  formatQtyUnit,
  parseDecimalInput,
  sanitizeDecimalInput,
} from '../../utils/format';
import { Button } from '../ui/Button';
import { ModalShell } from '../ui/ModalShell';

export type StockModalMode = 'opname' | 'return';

export interface StockAdjustmentModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode: StockModalMode;
  preselectedProductId?: number | null;
  onSuccess: (message: string, mode: StockModalMode) => void;
}

const OPNAME_PRESET_REASONS = [
  'Hasil hitung fisik rak toko',
  'Barang rusak / pecah di gudang',
  'Selisih pencatatan nota lama',
];

const RETURN_PRESET_REASONS = [
  'Barang cacat / rusak',
  'Salah ukuran / tidak cocok',
  'Kelebihan jumlah kirim',
];

/**
 * Modal Sesuaikan Stok / Opname (`24`) & Catat Retur (`24a`).
 * Tanpa PIN Admin — cukup alasan wajib yang tercatat otomatis di `audit_logs`.
 */
export const StockAdjustmentModal: React.FC<StockAdjustmentModalProps> = ({
  isOpen,
  onClose,
  initialMode,
  preselectedProductId = null,
  onSuccess,
}) => {
  const [mode, setMode] = useState<StockModalMode>(initialMode);
  const [products, setProducts] = useState<Product[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [isLoadingOptions, setIsLoadingOptions] = useState(false);

  const [productId, setProductId] = useState<string>('');
  const [stokFisikText, setStokFisikText] = useState<string>('');
  const [alasanOpname, setAlasanOpname] = useState<string>('');

  const [tipeRetur, setTipeRetur] = useState<ReturnType>('PELANGGAN');
  const [qtyReturText, setQtyReturText] = useState<string>('');
  const [namaSatuan, setNamaSatuan] = useState<string>('');
  const [noNota, setNoNota] = useState<string>('');
  const [supplierId, setSupplierId] = useState<string>('');
  const [alasanRetur, setAlasanRetur] = useState<string>('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setErrorMsg(null);
    setStokFisikText('');
    setAlasanOpname('');
    setTipeRetur('PELANGGAN');
    setQtyReturText('');
    setNoNota('');
    setSupplierId('');
    setAlasanRetur('');
    setProductId(preselectedProductId ? String(preselectedProductId) : '');

    let cancelled = false;
    setIsLoadingOptions(true);
    Promise.all([
      api.get<ApiResponse<{ items: Product[] }>>('/products', {
        params: { all: true, limit: 200 },
      }),
      api.get<ApiResponse<Supplier[]>>('/purchases/suppliers'),
    ])
      .then(([prodRes, supRes]) => {
        if (cancelled) return;
        const prodList = prodRes.data.data?.items || [];
        setProducts(prodList);
        setSuppliers(supRes.data.data || []);

        if (preselectedProductId) {
          const found = prodList.find((p) => p.id === preselectedProductId);
          if (found) {
            setStokFisikText(formatDecimal(found.stok_saat_ini));
            setNamaSatuan(found.satuan_dasar);
          }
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
  }, [isOpen, initialMode, preselectedProductId]);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === Number(productId)) || null,
    [products, productId]
  );

  const unitOptions = useMemo(() => {
    if (!selectedProduct) return [];
    const base = [
      { nama_satuan: selectedProduct.satuan_dasar, nilai_konversi: 1 },
    ];
    const extras = (selectedProduct.product_units || []).filter(
      (u) => u.nama_satuan.toLowerCase() !== selectedProduct.satuan_dasar.toLowerCase()
    );
    return [...base, ...extras];
  }, [selectedProduct]);

  const handleSelectProduct = (value: string) => {
    setProductId(value);
    const found = products.find((p) => p.id === Number(value));
    if (found) {
      setStokFisikText(formatDecimal(found.stok_saat_ini));
      setNamaSatuan(found.satuan_dasar);
    } else {
      setStokFisikText('');
      setNamaSatuan('');
    }
  };

  const stokFisikNum = useMemo(
    () => (stokFisikText.trim() === '' ? null : parseDecimalInput(stokFisikText)),
    [stokFisikText]
  );
  const selisihOpname = useMemo(() => {
    if (!selectedProduct || stokFisikNum === null) return null;
    return Number((stokFisikNum - selectedProduct.stok_saat_ini).toFixed(3));
  }, [selectedProduct, stokFisikNum]);

  const qtyReturNum = useMemo(() => parseDecimalInput(qtyReturText), [qtyReturText]);
  const selectedUnitInfo = useMemo(
    () =>
      unitOptions.find((u) => u.nama_satuan === namaSatuan) ||
      unitOptions[0] || { nama_satuan: '', nilai_konversi: 1 },
    [unitOptions, namaSatuan]
  );
  const qtyReturDasar = Number(
    (qtyReturNum * selectedUnitInfo.nilai_konversi).toFixed(3)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!selectedProduct) {
      setErrorMsg('Pilih barang terlebih dahulu.');
      return;
    }

    if (mode === 'opname') {
      if (stokFisikText.trim() === '' || stokFisikNum === null || stokFisikNum < 0) {
        setErrorMsg('Masukkan stok fisik berupa angka minimal 0.');
        return;
      }
      if (!alasanOpname.trim()) {
        setErrorMsg('Alasan penyesuaian stok wajib diisi.');
        return;
      }

      setIsSubmitting(true);
      try {
        const res = await api.post<{ success: boolean; message?: string }>(
          '/inventory/opname',
          {
            product_id: selectedProduct.id,
            stok_fisik: stokFisikNum,
            alasan: alasanOpname.trim(),
          }
        );
        onSuccess(
          res.data.message ||
            `Stok "${selectedProduct.nama}" disesuaikan menjadi ${formatQtyUnit(
              stokFisikNum,
              selectedProduct.satuan_dasar
            )}.`,
          'opname'
        );
        onClose();
      } catch (err) {
        setErrorMsg(getApiErrorMessage(err));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Mode: Retur Barang
    if (qtyReturNum <= 0) {
      setErrorMsg('Jumlah barang yang diretur harus lebih dari 0.');
      return;
    }
    if (!alasanRetur.trim()) {
      setErrorMsg('Alasan retur barang wajib diisi.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload: Record<string, string | number> = {
        tipe_retur: tipeRetur,
        product_id: selectedProduct.id,
        qty: qtyReturNum,
        nama_satuan: selectedUnitInfo.nama_satuan || selectedProduct.satuan_dasar,
        alasan: alasanRetur.trim(),
      };
      if (tipeRetur === 'PELANGGAN' && noNota.trim()) {
        payload.no_nota = noNota.trim();
      }
      if (tipeRetur === 'PEMASOK' && supplierId) {
        payload.supplier_id = Number(supplierId);
      }

      const res = await api.post<{ success: boolean; message?: string }>(
        '/inventory/returns',
        payload
      );
      onSuccess(
        res.data.message ||
          `Retur ${tipeRetur === 'PELANGGAN' ? 'dari pelanggan' : 'ke pemasok'} untuk "${selectedProduct.nama}" berhasil dicatat.`,
        'return'
      );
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
      title={mode === 'opname' ? 'Sesuaikan Stok (Opname)' : 'Catat Retur Barang'}
      maxWidthClass="max-w-[640px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Toggle Mode */}
        <div className="grid grid-cols-2 gap-2.5 p-1.5 bg-canvas border border-line rounded-xl">
          <button
            type="button"
            onClick={() => {
              setMode('opname');
              setErrorMsg(null);
            }}
            className={[
              'min-h-10 px-4 rounded-xl text-sm font-semibold transition-colors',
              mode === 'opname'
                ? 'bg-primary text-white'
                : 'bg-transparent text-ink hover:bg-slate-200',
            ].join(' ')}
          >
            Sesuaikan Stok
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('return');
              setErrorMsg(null);
            }}
            className={[
              'min-h-10 px-4 rounded-xl text-sm font-semibold transition-colors',
              mode === 'return'
                ? 'bg-danger text-white'
                : 'bg-transparent text-ink hover:bg-slate-200',
            ].join(' ')}
          >
            Catat Retur
          </button>
        </div>

        {errorMsg && (
          <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-red-900">
            {errorMsg}
          </div>
        )}

        {/* Pilih Barang */}
        <div>
          <label className="hj-label" htmlFor="inv-product">
            Pilih barang <span className="text-danger">*</span>
          </label>
          <select
            id="inv-product"
            className="hj-select"
            value={productId}
            onChange={(e) => handleSelectProduct(e.target.value)}
            disabled={isLoadingOptions}
          >
            <option value="">
              {isLoadingOptions ? 'Memuat daftar barang...' : '-- Pilih barang --'}
            </option>
            {products.map((p) => (
              <option key={p.id} value={String(p.id)}>
                {p.nama} (Stok: {formatQtyUnit(p.stok_saat_ini, p.satuan_dasar)})
              </option>
            ))}
          </select>
        </div>

        {mode === 'opname' ? (
          <>
            {selectedProduct && (
              <div className="bg-canvas border border-line rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div>
                  <div className="text-ink-muted font-medium">Stok di sistem</div>
                  <div className="text-lg font-bold text-ink tabular-nums">
                    {formatQtyUnit(
                      selectedProduct.stok_saat_ini,
                      selectedProduct.satuan_dasar
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted font-medium">Hasil hitung fisik</div>
                  <div className="text-lg font-bold text-primary tabular-nums">
                    {stokFisikNum === null
                      ? '—'
                      : formatQtyUnit(stokFisikNum, selectedProduct.satuan_dasar)}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted font-medium">Selisih stok</div>
                  <div
                    className={[
                      'text-lg font-bold tabular-nums',
                      selisihOpname === null || selisihOpname === 0
                        ? 'text-success'
                        : selisihOpname > 0
                          ? 'text-primary'
                          : 'text-danger',
                    ].join(' ')}
                  >
                    {selisihOpname === null
                      ? '—'
                      : `${selisihOpname > 0 ? '+' : ''}${formatQtyUnit(
                          selisihOpname,
                          selectedProduct.satuan_dasar
                        )}`}
                  </div>
                </div>
              </div>
            )}

            <div>
              <label className="hj-label" htmlFor="opname-fisik">
                Stok fisik aktual{' '}
                {selectedProduct ? `(${selectedProduct.satuan_dasar})` : ''}{' '}
                <span className="text-danger">*</span>
              </label>
              <input
                id="opname-fisik"
                type="text"
                inputMode="decimal"
                className="hj-input text-lg font-bold tabular-nums"
                placeholder="Contoh: 18,5"
                value={stokFisikText}
                onChange={(e) => setStokFisikText(sanitizeDecimalInput(e.target.value))}
              />
            </div>

            <div>
              <label className="hj-label" htmlFor="opname-alasan">
                Alasan penyesuaian stok <span className="text-danger">*</span>
              </label>
              <div className="flex flex-wrap gap-2 mb-2.5">
                {OPNAME_PRESET_REASONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAlasanOpname(preset)}
                    className="h-9 px-3 rounded-xl text-sm font-semibold bg-canvas border border-line text-ink hover:bg-slate-200"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                id="opname-alasan"
                rows={2}
                className="w-full px-4 py-3 text-sm text-ink bg-surface border border-line rounded-xl focus:outline-none focus:border-primary resize-none"
                placeholder="Tulis alasan penyesuaian stok..."
                value={alasanOpname}
                onChange={(e) => setAlasanOpname(e.target.value)}
              />
            </div>
          </>
        ) : (
          <>
            <div>
              <span className="hj-label">Jenis retur</span>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTipeRetur('PELANGGAN')}
                  className={[
                    'min-h-[50px] px-3 rounded-xl text-sm font-bold border transition-colors',
                    tipeRetur === 'PELANGGAN'
                      ? 'bg-success text-white border-success'
                      : 'bg-surface text-ink border-line hover:bg-slate-100',
                  ].join(' ')}
                >
                  Dari Pelanggan (+ Stok)
                </button>
                <button
                  type="button"
                  onClick={() => setTipeRetur('PEMASOK')}
                  className={[
                    'min-h-[50px] px-3 rounded-xl text-sm font-bold border transition-colors',
                    tipeRetur === 'PEMASOK'
                      ? 'bg-danger text-white border-danger'
                      : 'bg-surface text-ink border-line hover:bg-slate-100',
                  ].join(' ')}
                >
                  Ke Pemasok (− Stok)
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="hj-label" htmlFor="retur-qty">
                  Jumlah diretur <span className="text-danger">*</span>
                </label>
                <input
                  id="retur-qty"
                  type="text"
                  inputMode="decimal"
                  className="hj-input text-base font-semibold tabular-nums"
                  placeholder="Contoh: 2 atau 0,5"
                  value={qtyReturText}
                  onChange={(e) => setQtyReturText(sanitizeDecimalInput(e.target.value))}
                />
              </div>

              <div>
                <label className="hj-label" htmlFor="retur-unit">
                  Satuan
                </label>
                <select
                  id="retur-unit"
                  className="hj-select"
                  value={namaSatuan}
                  onChange={(e) => setNamaSatuan(e.target.value)}
                  disabled={!selectedProduct}
                >
                  {unitOptions.map((u) => (
                    <option key={u.nama_satuan} value={u.nama_satuan}>
                      {u.nama_satuan}
                      {u.nilai_konversi > 1
                        ? ` (1 = ${formatDecimal(u.nilai_konversi)} ${selectedProduct?.satuan_dasar})`
                        : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {selectedProduct && qtyReturNum > 0 && (
              <div
                className={[
                  'border rounded-xl px-4 py-3 text-sm font-bold',
                  tipeRetur === 'PELANGGAN'
                    ? 'bg-success-soft border-success text-green-900'
                    : 'bg-danger-soft border-danger text-red-900',
                ].join(' ')}
              >
                {tipeRetur === 'PELANGGAN' ? 'Stok akan BERTAMBAH' : 'Stok akan BERKURANG'}{' '}
                sebanyak {formatQtyUnit(qtyReturDasar, selectedProduct.satuan_dasar)}.
              </div>
            )}

            {tipeRetur === 'PELANGGAN' ? (
              <div>
                <label className="hj-label" htmlFor="retur-nota">
                  Nomor nota referensi (opsional)
                </label>
                <input
                  id="retur-nota"
                  type="text"
                  className="hj-input tabular-nums"
                  placeholder="Contoh: NT-261229-031"
                  value={noNota}
                  onChange={(e) => setNoNota(e.target.value)}
                />
              </div>
            ) : (
              <div>
                <label className="hj-label" htmlFor="retur-supplier">
                  Pemasok tujuan (opsional)
                </label>
                <select
                  id="retur-supplier"
                  className="hj-select"
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                >
                  <option value="">-- Pilih pemasok (opsional) --</option>
                  {suppliers.map((sup) => (
                    <option key={sup.id} value={String(sup.id)}>
                      {sup.nama}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="hj-label" htmlFor="retur-alasan">
                Alasan retur <span className="text-danger">*</span>
              </label>
              <div className="flex flex-wrap gap-2 mb-2.5">
                {RETURN_PRESET_REASONS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAlasanRetur(preset)}
                    className="h-9 px-3 rounded-xl text-sm font-semibold bg-canvas border border-line text-ink hover:bg-slate-200"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <textarea
                id="retur-alasan"
                rows={2}
                className="w-full px-4 py-3 text-sm text-ink bg-surface border border-line rounded-xl focus:outline-none focus:border-primary resize-none"
                placeholder="Tulis alasan retur barang..."
                value={alasanRetur}
                onChange={(e) => setAlasanRetur(e.target.value)}
              />
            </div>
          </>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-line">
          <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
            Batal
          </Button>
          <Button
            type="submit"
            variant={mode === 'opname' ? 'primary' : 'danger'}
            isLoading={isSubmitting}
            loadingText="Menyimpan..."
          >
            {mode === 'opname' ? 'Simpan Penyesuaian' : 'Simpan Retur'}
          </Button>
        </div>
      </form>
    </ModalShell>
  );
};
