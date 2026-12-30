import React, { useEffect, useState } from 'react';
import { api, getApiErrorMessage } from '../../services/api';
import type { ApiResponse, Category } from '../../types';
import { ModalShell } from '../ui/ModalShell';
import { Button } from '../ui/Button';
import { ConfirmDangerModal } from '../ConfirmDangerModal';

export interface CategoryManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  onCategoriesChanged: () => void | Promise<void>;
}

/**
 * Modal Atur Kategori (`20 Modal Atur Kategori.jpg`) +
 * Dialog Konfirmasi Hapus Merah (`20a Dialog Konfirmasi Hapus.jpg`, tanpa PIN).
 */
export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  isOpen,
  onClose,
  categories,
  onCategoriesChanged,
}) => {
  const [newName, setNewName] = useState('');
  const [isAdding, setIsAdding] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setNewName('');
      setErrorMsg(null);
      setCategoryToDelete(null);
      setDeleteError(null);
    }
  }, [isOpen]);

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAdding) return;
    setErrorMsg(null);

    const trimmed = newName.trim();
    if (!trimmed) {
      setErrorMsg('Tulis nama kategori baru terlebih dahulu.');
      return;
    }

    setIsAdding(true);
    try {
      await api.post<ApiResponse<Category>>('/categories', { nama: trimmed });
      setNewName('');
      await onCategoriesChanged();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err, 'Gagal menambahkan kategori baru.'));
    } finally {
      setIsAdding(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!categoryToDelete || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await api.delete(`/categories/${categoryToDelete.id}`);
      setCategoryToDelete(null);
      await onCategoriesChanged();
    } catch (err) {
      setDeleteError(getApiErrorMessage(err, 'Gagal menghapus kategori.'));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <ModalShell
        isOpen={isOpen}
        onClose={onClose}
        title="Atur kategori"
        maxWidthClass="max-w-[660px]"
      >
        <div className="space-y-4">
          <form onSubmit={handleAddCategory} className="space-y-2">
            <label htmlFor="new-category-name" className="hj-label">
              Nama kategori baru
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <input
                id="new-category-name"
                type="text"
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Tulis nama kategori"
                className="hj-input flex-1"
                disabled={isAdding}
              />
              <Button
                type="submit"
                variant="primary"
                isLoading={isAdding}
                loadingText="Menambah..."
                className="shrink-0 h-10"
              >
                Tambah Kategori
              </Button>
            </div>
          </form>

          {errorMsg && (
            <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-semibold text-danger-ink">
              {errorMsg}
            </div>
          )}

          <div className="border border-line rounded-xl overflow-hidden max-h-[340px] overflow-y-auto">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0">
                <tr className="bg-primary-soft border-b border-line text-[13px] font-semibold text-ink">
                  <th className="py-2.5 px-3.5">Kategori</th>
                  <th className="py-2.5 px-3.5">Jumlah barang</th>
                  <th className="py-2.5 px-3.5 text-right">Tindakan</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {categories.map((cat) => {
                  const count = cat.jumlah_barang ?? 0;
                  const canDelete =
                    cat.dapat_dihapus !== undefined ? cat.dapat_dihapus : count === 0;

                  return (
                    <tr key={cat.id} className="bg-surface h-12">
                      <td className="py-3 px-4 font-bold text-ink">{cat.nama}</td>
                      <td className="py-3 px-4 font-medium text-ink-secondary tabular-nums">
                        {count} barang
                      </td>
                      <td className="py-3 px-4 text-right">
                        {canDelete ? (
                          <Button
                            type="button"
                            variant="outline-danger"
                            onClick={() => {
                              setDeleteError(null);
                              setCategoryToDelete(cat);
                            }}
                          >
                            Hapus Kategori
                          </Button>
                        ) : (
                          <span className="text-sm font-medium text-ink-muted">
                            Digunakan
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end pt-1">
            <Button type="button" variant="primary" onClick={onClose}>
              Selesai
            </Button>
          </div>
        </div>
      </ModalShell>

      {/* Dialog Konfirmasi Hapus Kategori Merah (20a Dialog Konfirmasi Hapus.jpg) */}
      <ConfirmDangerModal
        isOpen={Boolean(categoryToDelete)}
        onClose={() => setCategoryToDelete(null)}
        title="Hapus kategori?"
        warningSummary={
          categoryToDelete ? (
            <>Hapus kategori &ldquo;{categoryToDelete.nama}&rdquo;?</>
          ) : null
        }
        requireReason={false}
        confirmLabel="Ya, Hapus Kategori"
        cancelLabel="Batal"
        isLoading={isDeleting}
        errorMessage={deleteError}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
};
