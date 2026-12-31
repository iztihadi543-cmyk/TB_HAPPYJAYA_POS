import React, { useCallback, useEffect, useState } from 'react';
import {
  Download,
  Package,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../services/api';
import type { ApiResponse, Category, PaginationMeta, Product } from '../types';
import { formatQtyUnit, formatRupiah, resolveUploadUrl } from '../utils/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, SummaryStatCard } from '../components/ui/Card';
import { ConfirmDangerModal } from '../components/ConfirmDangerModal';
import { ProductFormModal } from '../components/products/ProductFormModal';
import { CategoryManagerModal } from '../components/products/CategoryManagerModal';
import { ExportProductsCsvModal } from '../components/products/ExportProductsCsvModal';

interface ProductsSummary {
  total_barang: number;
  hampir_habis: number;
  stok_habis: number;
  total_kategori: number;
}

interface ProductsApiData {
  items: Product[];
  summary: ProductsSummary;
  pagination: PaginationMeta;
}

const DEFAULT_SUMMARY: ProductsSummary = {
  total_barang: 0,
  hampir_habis: 0,
  stok_habis: 0,
  total_kategori: 0,
};

const PAGE_LIMIT = 10;

/**
 * Halaman Daftar Barang (`03 Daftar Barang.jpg`):
 * - 4 Kartu ringkasan (`Total barang`, `Hampir habis`, `Stok habis`, `Kategori`)
 * - Pencarian, filter status stok, pill kategori
 * - Tabel baris lega (`64px+`) dengan thumbnail foto, stok desimal, Harga Eceran & Reseller,
 *   tombol eksplisit `Ubah` & `Hapus` (TANPA SKU/Barcode & TANPA harga modal)
 */
export const Products: React.FC = () => {
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [summary, setSummary] = useState<ProductsSummary>(DEFAULT_SUMMARY);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    total_pages: 1,
  });

  const [searchDraft, setSearchDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | 'ALL'>('ALL');
  const [stockFilter, setStockFilter] = useState<string>('ALL');
  const [page, setPage] = useState<number>(1);

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Modal states
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Debounce input pencarian 250ms
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchDraft.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  // Auto-hide feedback sukses
  useEffect(() => {
    if (!feedbackMsg) return;
    const timer = window.setTimeout(() => setFeedbackMsg(null), 4500);
    return () => window.clearTimeout(timer);
  }, [feedbackMsg]);

  const loadCategories = useCallback(async () => {
    try {
      const res = await api.get<ApiResponse<Category[]>>('/categories');
      setCategories(res.data.data || []);
    } catch {
      // Abaikan error sementara agar daftar barang tetap tampil
    }
  }, []);

  const loadProducts = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const params: Record<string, string | number | boolean> = {
        page,
        limit: PAGE_LIMIT,
      };
      if (searchQuery) params.search = searchQuery;
      if (selectedCategoryId !== 'ALL') params.category_id = selectedCategoryId;
      if (stockFilter === 'LOW_STOCK') {
        params.low_stock = true;
      } else if (stockFilter !== 'ALL') {
        params.status_stok = stockFilter;
      }

      const res = await api.get<ApiResponse<ProductsApiData>>('/products', { params });
      const payload = res.data.data;
      setProducts(payload.items || []);
      setSummary(payload.summary || DEFAULT_SUMMARY);
      setPagination(
        payload.pagination || {
          page: 1,
          limit: PAGE_LIMIT,
          total: 0,
          total_pages: 1,
        }
      );
    } catch (err) {
      setErrorMsg(
        getApiErrorMessage(err, 'Gagal memuat daftar barang dari server lokal.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, searchQuery, selectedCategoryId, stockFilter]);

  useEffect(() => {
    void loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const handleOpenCreate = () => {
    setEditingProduct(null);
    setIsFormOpen(true);
  };

  const handleOpenEdit = (product: Product) => {
    setEditingProduct(product);
    setIsFormOpen(true);
  };

  const handleConfirmDeleteProduct = async (alasan: string) => {
    if (!productToDelete || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await api.delete(`/products/${productToDelete.id}`, {
        data: { alasan },
      });
      const deletedName = productToDelete.nama;
      setProductToDelete(null);
      setFeedbackMsg(`Barang "${deletedName}" berhasil dihapus.`);
      await Promise.all([loadProducts(), loadCategories()]);
    } catch (err) {
      setDeleteError(getApiErrorMessage(err, 'Gagal menghapus barang.'));
    } finally {
      setIsDeleting(false);
    }
  };

  const rangeStart =
    pagination.total === 0 ? 0 : (pagination.page - 1) * pagination.limit + 1;
  const rangeEnd = Math.min(pagination.total, pagination.page * pagination.limit);

  const pageNumbers: number[] = [];
  const startPage = Math.max(1, pagination.page - 1);
  const endPage = Math.min(pagination.total_pages, startPage + 2);
  for (let p = Math.max(1, endPage - 2); p <= endPage; p += 1) {
    pageNumbers.push(p);
  }

  return (
    <div className="min-h-screen flex flex-col bg-canvas">
      {/* Topbar Daftar Barang */}
      <header className="bg-surface border-b border-line px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink leading-tight">
          Daftar Barang
        </h1>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            leftIcon={<Download className="w-4 h-4" aria-hidden="true" />}
            onClick={() => setIsExportModalOpen(true)}
          >
            Ekspor CSV
          </Button>
          <Button
            type="button"
            variant="outline-primary"
            leftIcon={<Tag className="w-4 h-4" aria-hidden="true" />}
            onClick={() => setIsCategoryModalOpen(true)}
          >
            Atur Kategori
          </Button>
          <Button
            type="button"
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" aria-hidden="true" />}
            onClick={handleOpenCreate}
          >
            Tambah Barang Baru
          </Button>
        </div>
      </header>

      <div className="p-5 space-y-4">
        {/* 4 Kartu Ringkasan */}
        <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <SummaryStatCard
            title="Total Barang"
            value={`${summary.total_barang} jenis`}
            accent="primary"
          />
          <SummaryStatCard
            title="Hampir Habis"
            value={`${summary.hampir_habis} barang`}
            accent={summary.hampir_habis > 0 ? 'warning' : 'success'}
            titleColorClass="text-warning"
          />
          <SummaryStatCard
            title="Stok Habis"
            value={`${summary.stok_habis} barang`}
            accent={summary.stok_habis > 0 ? 'danger' : 'success'}
            titleColorClass="text-danger"
          />
          <SummaryStatCard
            title="Kategori"
            value={`${summary.total_kategori} kategori`}
          />
        </section>

        {feedbackMsg && (
          <div className="bg-success-soft border-1.5 border-success rounded-[8px] px-4 py-3 text-[16px] font-semibold text-green-900 flex items-center justify-between gap-3">
            <span>{feedbackMsg}</span>
            <button
              type="button"
              onClick={() => setFeedbackMsg(null)}
              className="font-bold underline shrink-0"
            >
              Tutup
            </button>
          </div>
        )}

        {/* Baris Pencarian & Filter Status Stok */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          <div className="relative flex-1">
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Cari nama atau merek barang..."
              className="w-full h-10 pl-3.5 pr-10 bg-surface border border-line rounded-lg text-sm font-medium text-ink placeholder:text-ink-muted focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
            />
            <Search
              className="w-4 h-4 text-ink-muted absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
          </div>

          <select
            value={stockFilter}
            onChange={(e) => {
              setStockFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter status stok"
            className="hj-select md:w-[230px] shrink-0"
          >
            <option value="ALL">Semua status stok</option>
            <option value="AMAN">Aman</option>
            <option value="HAMPIR_HABIS">Hampir habis</option>
            <option value="HABIS">Stok habis</option>
            <option value="LOW_STOCK">Stok rendah</option>
          </select>
        </div>

        {/* Baris Pill Kategori */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedCategoryId('ALL');
              setPage(1);
            }}
            className={[
              'h-9 px-3.5 rounded-lg border text-[13px] font-semibold transition-colors',
              selectedCategoryId === 'ALL'
                ? 'bg-primary text-white border-primary'
                : 'bg-surface text-ink border-line hover:border-primary',
            ].join(' ')}
          >
            Semua ({summary.total_barang})
          </button>

          {categories.map((cat) => {
            const isActive = selectedCategoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setSelectedCategoryId(cat.id);
                  setPage(1);
                }}
                className={[
                  'h-9 px-3.5 rounded-lg border text-[13px] font-semibold transition-colors',
                  isActive
                    ? 'bg-primary text-white border-primary'
                    : 'bg-surface text-ink border-line hover:border-primary',
                ].join(' ')}
              >
                {cat.nama}
              </button>
            );
          })}
        </div>

        {/* Tabel Daftar Barang */}
        <Card className="overflow-hidden">
          {errorMsg ? (
            <div className="p-6 space-y-3 bg-danger-soft/50">
              <div className="text-[18px] font-bold text-danger-ink">{errorMsg}</div>
              <Button variant="outline" onClick={() => void loadProducts()}>
                Muat Ulang Data
              </Button>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[920px]">
                  <thead>
                    <tr className="bg-slate-50 border-b border-line text-xs font-semibold uppercase tracking-wide text-slate-600">
                      <th className="py-2.5 px-3.5 w-[56px]">Foto</th>
                      <th className="py-2.5 px-3.5">Nama Barang</th>
                      <th className="py-2.5 px-3.5">Kategori</th>
                      <th className="py-2.5 px-3.5 text-right">Stok</th>
                      <th className="py-2.5 px-3.5 text-center">Status</th>
                      <th className="py-2.5 px-3.5 text-right">Harga Eceran</th>
                      <th className="py-2.5 px-3.5 text-right">Harga Reseller</th>
                      <th className="py-2.5 px-3.5 text-right w-[160px]">Tindakan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {isLoading ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-8 px-4 text-center text-sm font-medium text-ink-muted"
                        >
                          Memuat daftar barang...
                        </td>
                      </tr>
                    ) : products.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 px-4 text-center space-y-2.5">
                          <div className="text-sm font-semibold text-ink">
                            {summary.total_barang === 0
                              ? 'Belum ada data barang.'
                              : 'Tidak ada barang yang cocok dengan filter.'}
                          </div>
                          <div>
                            <Button variant="primary" size="sm" onClick={handleOpenCreate}>
                              + Tambah Barang Baru
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      products.map((product) => {
                        const fotoUrl = resolveUploadUrl(product.foto_url);

                        return (
                          <tr
                            key={product.id}
                            className="bg-surface hover:bg-slate-50/80 transition-colors"
                          >
                            <td className="py-2.5 px-3.5">
                              {fotoUrl ? (
                                <img
                                  src={fotoUrl}
                                  alt={product.nama}
                                  className="w-10 h-10 rounded-lg border border-line object-cover"
                                />
                              ) : (
                                <div className="w-10 h-10 rounded-lg bg-slate-100 border border-line flex items-center justify-center text-slate-400">
                                  <Package className="w-5 h-5" aria-hidden="true" />
                                </div>
                              )}
                            </td>

                            <td className="py-2.5 px-3.5">
                              <div className="text-sm font-semibold text-ink leading-snug">
                                {product.nama}
                              </div>
                              {product.merek && (
                                <div className="text-xs font-medium text-ink-muted">
                                  {product.merek}
                                </div>
                              )}
                            </td>

                            <td className="py-2.5 px-3.5 whitespace-nowrap text-sm text-slate-700 font-normal">
                              {product.kategori_nama || '—'}
                            </td>

                            <td className="py-2.5 px-3.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                              {formatQtyUnit(product.stok_saat_ini, product.satuan_dasar)}
                            </td>

                            <td className="py-2.5 px-3.5 text-center">
                              {product.status_stok === 'HABIS' ? (
                                <Badge variant="danger">Habis</Badge>
                              ) : product.status_stok === 'HAMPIR_HABIS' ? (
                                <Badge variant="warning">Hampir habis</Badge>
                              ) : (
                                <Badge variant="success">Aman</Badge>
                              )}
                            </td>

                            <td className="py-2.5 px-3.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                              {formatRupiah(product.harga_eceran)}
                            </td>

                            <td className="py-2.5 px-3.5 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                              {formatRupiah(product.harga_reseller)}
                            </td>

                            <td className="py-2.5 px-3.5 whitespace-nowrap">
                              <div className="flex items-center justify-end gap-1.5">
                                <Button
                                  type="button"
                                  variant="outline-primary"
                                  size="sm"
                                  leftIcon={<Pencil className="w-3.5 h-3.5" aria-hidden="true" />}
                                  onClick={() => handleOpenEdit(product)}
                                >
                                  Ubah
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline-danger"
                                  size="sm"
                                  leftIcon={<Trash2 className="w-3.5 h-3.5" aria-hidden="true" />}
                                  onClick={() => {
                                    setDeleteError(null);
                                    setProductToDelete(product);
                                  }}
                                >
                                  Hapus
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Footer Paginasi */}
              <div className="border-t border-line px-4 py-3 bg-surface flex flex-wrap items-center justify-between gap-3">
                <div className="text-[13px] font-medium text-ink-secondary tabular-nums">
                  Menampilkan {rangeStart}–{rangeEnd} dari {pagination.total} barang
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {pagination.page > 1 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Sebelumnya
                    </Button>
                  )}

                  {pageNumbers.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setPage(num)}
                      className={[
                        'min-w-[36px] h-9 px-2.5 rounded-lg border text-[13px] font-semibold tabular-nums transition-colors',
                        num === pagination.page
                          ? 'bg-primary text-white border-primary'
                          : 'bg-surface text-ink border-line hover:border-primary',
                      ].join(' ')}
                    >
                      {num}
                    </button>
                  ))}

                  {pagination.page < pagination.total_pages && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setPage((p) => Math.min(pagination.total_pages, p + 1))
                      }
                    >
                      Berikutnya
                    </Button>
                  )}
                </div>
              </div>
            </>
          )}
        </Card>
      </div>

      {/* Modal Tambah / Ubah Barang 3 Tab (19, 19a–19e) */}
      <ProductFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        product={editingProduct}
        categories={categories}
        onSaved={(saved) => {
          setFeedbackMsg(`Data barang "${saved.nama}" berhasil disimpan.`);
          void loadProducts();
          void loadCategories();
        }}
      />

      {/* Modal Atur Kategori (20 & 20a) */}
      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        onClose={() => setIsCategoryModalOpen(false)}
        categories={categories}
        onCategoriesChanged={async () => {
          await Promise.all([loadCategories(), loadProducts()]);
        }}
      />

      {/* Modal Ekspor Daftar Barang ke CSV (10) */}
      <ExportProductsCsvModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        totalAllCount={summary.total_barang}
        filteredCount={pagination.total}
        activeFilters={{
          search: searchQuery,
          category_id: selectedCategoryId,
          status_stok: stockFilter === 'LOW_STOCK' ? undefined : stockFilter,
          low_stock: stockFilter === 'LOW_STOCK',
        }}
        onExported={(msg) => setFeedbackMsg(msg)}
      />

      {/* Dialog Konfirmasi Hapus Barang Merah (Tanpa PIN Admin) */}
      <ConfirmDangerModal
        isOpen={Boolean(productToDelete)}
        onClose={() => setProductToDelete(null)}
        title="Hapus barang?"
        warningSummary={
          productToDelete ? (
            <>
              <div className="font-bold">{productToDelete.nama}</div>
              <div>
                Stok saat ini:{' '}
                {formatQtyUnit(
                  productToDelete.stok_saat_ini,
                  productToDelete.satuan_dasar
                )}{' '}
                · Harga eceran {formatRupiah(productToDelete.harga_eceran)}.
              </div>
            </>
          ) : null
        }
        reasonLabel="Alasan penghapusan (wajib)"
        reasonPlaceholder="Contoh: Barang sudah tidak dijual lagi"
        confirmLabel="Ya, Hapus Barang"
        cancelLabel="Batal"
        isLoading={isDeleting}
        errorMessage={deleteError}
        onConfirm={handleConfirmDeleteProduct}
      />
    </div>
  );
};

export default Products;
