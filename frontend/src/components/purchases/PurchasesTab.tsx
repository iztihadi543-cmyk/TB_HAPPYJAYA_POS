import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, FileText, ListFilter, Pencil, Search } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import type { ApiResponse, PaginationMeta, PurchaseOrder } from '../../types';
import {
  formatDecimal,
  formatQtyUnit,
  formatTanggalIndo,
  resolveUploadUrl,
} from '../../utils/format';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, SummaryStatCard } from '../ui/Card';
import { ModalShell } from '../ui/ModalShell';
import { CreateEditPoModal } from './CreateEditPoModal';
import { ReceivePoModal } from './ReceivePoModal';

interface PoSummary {
  menunggu: number;
  sebagian_diterima: number;
  menunggu_barang: number;
  selesai: number;
  total_po: number;
}

interface PoApiData {
  items: PurchaseOrder[];
  summary: PoSummary;
  pagination: PaginationMeta;
}

const DEFAULT_SUMMARY: PoSummary = {
  menunggu: 0,
  sebagian_diterima: 0,
  menunggu_barang: 0,
  selesai: 0,
  total_po: 0,
};

const PAGE_LIMIT = 15;

function getPoBadgeVariant(status: PurchaseOrder['status']) {
  if (status === 'SELESAI') return 'success' as const;
  if (status === 'SEBAGIAN_DITERIMA') return 'primary' as const;
  return 'warning' as const;
}

export interface PurchasesTabProps {
  createSignal: number;
  preselectProductId?: number | null;
  onConsumePreselect?: () => void;
  onWaitingCountChange?: (count: number) => void;
}

/**
 * Tab Kulakan (PO) — kolom `Jumlah Barang` tanpa harga beli/modal.
 */
export const PurchasesTab: React.FC<PurchasesTabProps> = ({
  createSignal,
  preselectProductId = null,
  onConsumePreselect,
  onWaitingCountChange,
}) => {
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [summary, setSummary] = useState<PoSummary>(DEFAULT_SUMMARY);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    total_pages: 1,
  });

  const [tabStatus, setTabStatus] = useState<'ALL' | 'MENUNGGU_BARANG' | 'DITERIMA'>('ALL');
  const [statusSelect, setStatusSelect] = useState<string>('ALL');
  const [searchDraft, setSearchDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingPo, setEditingPo] = useState<PurchaseOrder | null>(null);
  const [activePreselectId, setActivePreselectId] = useState<number | null>(null);
  const [receivingPo, setReceivingPo] = useState<PurchaseOrder | null>(null);
  const [detailPo, setDetailPo] = useState<PurchaseOrder | null>(null);

  // Buka modal Buat PO saat tombol header "+ Buat PO" ditekan
  useEffect(() => {
    if (createSignal === 0) return;
    setEditingPo(null);
    setActivePreselectId(null);
    setIsFormOpen(true);
  }, [createSignal]);

  // Auto-buka modal Buat PO jika diarahkan dari tombol "Buat PO" di Stok & Retur
  useEffect(() => {
    if (!preselectProductId) return;
    setEditingPo(null);
    setActivePreselectId(preselectProductId);
    setIsFormOpen(true);
    onConsumePreselect?.();
  }, [preselectProductId, onConsumePreselect]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchDraft.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  useEffect(() => {
    if (!feedbackMsg) return;
    const timer = window.setTimeout(() => setFeedbackMsg(null), 5000);
    return () => window.clearTimeout(timer);
  }, [feedbackMsg]);

  const loadOrders = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const effectiveStatus = statusSelect !== 'ALL' ? statusSelect : tabStatus;
      const params: Record<string, string | number> = {
        page,
        limit: PAGE_LIMIT,
      };
      if (searchQuery) params.search = searchQuery;
      if (effectiveStatus !== 'ALL') params.status = effectiveStatus;

      const res = await api.get<ApiResponse<PoApiData>>('/purchases', { params });
      const data = res.data.data;
      const nextSummary = data.summary || DEFAULT_SUMMARY;
      setOrders(data.items || []);
      setSummary(nextSummary);
      onWaitingCountChange?.(nextSummary.menunggu_barang);
      setPagination(
        data.pagination || { page: 1, limit: PAGE_LIMIT, total: 0, total_pages: 1 }
      );
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, [page, searchQuery, tabStatus, statusSelect, onWaitingCountChange]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const handleTabClick = (next: 'ALL' | 'MENUNGGU_BARANG' | 'DITERIMA') => {
    setTabStatus(next);
    setStatusSelect('ALL');
    setPage(1);
  };

  return (
    <div className="space-y-4">
      {/* 3 Kartu Ringkasan */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryStatCard
          title="Menunggu Barang"
          value={String(summary.menunggu_barang)}
          accent={summary.menunggu_barang > 0 ? 'warning' : 'success'}
        />
        <SummaryStatCard
          title="PO Diterima Lengkap"
          value={String(summary.selesai)}
          accent="success"
        />
        <SummaryStatCard
          title="Total Pesanan PO"
          value={String(summary.total_po)}
          accent="primary"
        />
      </div>

      {feedbackMsg && (
        <div className="bg-success-soft border border-success rounded-xl px-4 py-3 text-sm font-bold text-green-900 shadow-sm">
          {feedbackMsg}
        </div>
      )}
      {errorMsg && (
        <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-bold text-red-900 shadow-sm">
          {errorMsg}
        </div>
      )}

      {/* Filter & 3 Pill Tabs */}
      <Card className="p-4 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'ALL', label: 'Semua Pesanan', icon: ListFilter },
                { id: 'MENUNGGU_BARANG', label: 'Menunggu Barang', icon: Clock },
                { id: 'DITERIMA', label: 'Diterima', icon: CheckCircle2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleTabClick(tab.id)}
                  className={[
                    'h-10 px-4 rounded-lg text-sm font-bold border transition-colors inline-flex items-center gap-1.5',
                    tabStatus === tab.id && statusSelect === 'ALL'
                      ? 'bg-sidebar text-white border-sidebar'
                      : 'bg-surface text-ink border-line hover:bg-slate-100',
                  ].join(' ')}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3 flex-1 justify-end min-w-[260px]">
            <div className="relative flex-1 min-w-[230px] max-w-[360px]">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                className="hj-input pl-9 rounded-xl"
                placeholder="Cari nomor PO atau pemasok..."
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
              />
            </div>
            <select
              className="hj-select w-auto min-w-[210px] rounded-xl"
              value={statusSelect}
              onChange={(e) => {
                setStatusSelect(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Semua status</option>
              <option value="MENUNGGU">Menunggu barang</option>
              <option value="SEBAGIAN_DITERIMA">Sebagian diterima</option>
              <option value="SELESAI">Diterima lengkap</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Tabel PO — Tanpa Harga Beli */}
      <Card className="overflow-hidden rounded-2xl shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-sm font-semibold text-slate-600">
                <th className="py-3 px-4">No. PO &amp; Tanggal</th>
                <th className="py-3 px-4">Pemasok</th>
                <th className="py-3 px-4 text-right">Jumlah Barang</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 font-medium">
                    Memuat daftar kulakan PO...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 font-medium">
                    Belum ada pesanan kulakan (PO) yang sesuai filter.
                  </td>
                </tr>
              ) : (
                orders.map((po) => {
                  const canEdit =
                    po.status === 'MENUNGGU' && po.total_qty_diterima === 0;
                  return (
                    <tr key={po.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 align-middle whitespace-nowrap">
                        <div className="text-[15px] font-semibold text-slate-900 tabular-nums">
                          {po.no_po}
                        </div>
                        <div className="mt-0.5 text-sm font-medium text-slate-600">
                          {formatTanggalIndo(po.tanggal_pesan, { shortMonth: true })}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <div className="text-[15px] font-semibold text-slate-900">
                          {po.supplier?.nama || '—'}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          {po.supplier?.no_hp || 'Tanpa nomor HP'}
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle text-right tabular-nums">
                        <div className="text-sm font-semibold text-slate-800">
                          {po.jumlah_jenis} jenis ({formatDecimal(po.total_qty_dipesan)} unit)
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500">
                          Diterima: {formatDecimal(po.total_qty_diterima)} unit
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <Badge variant={getPoBadgeVariant(po.status)}>
                          {po.status_label}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {po.status !== 'SELESAI' && (
                            <Button
                              variant="success"
                              size="xs"
                              leftIcon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
                              onClick={() => setReceivingPo(po)}
                            >
                              Terima Barang
                            </Button>
                          )}
                          {canEdit && (
                            <Button
                              variant="outline"
                              size="xs"
                              leftIcon={<Pencil className="w-3.5 h-3.5" aria-hidden="true" />}
                              onClick={() => {
                                setEditingPo(po);
                                setActivePreselectId(null);
                                setIsFormOpen(true);
                              }}
                            >
                              Ubah
                            </Button>
                          )}
                          <Button
                            variant="outline-primary"
                            size="xs"
                            leftIcon={<FileText className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() => setDetailPo(po)}
                          >
                            Lihat Detail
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

        {pagination.total_pages > 1 && (
          <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-slate-200 bg-slate-50/80">
            <span className="text-xs text-slate-500">
              Halaman {pagination.page} dari {pagination.total_pages} (
              {pagination.total} PO)
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="xs"
                disabled={pagination.page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </Button>
              <Button
                variant="outline"
                size="xs"
                disabled={pagination.page >= pagination.total_pages}
                onClick={() =>
                  setPage((p) => Math.min(pagination.total_pages, p + 1))
                }
              >
                Berikutnya
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Modal Buat / Ubah PO */}
      <CreateEditPoModal
        isOpen={isFormOpen}
        onClose={() => {
          setIsFormOpen(false);
          setActivePreselectId(null);
        }}
        editingPo={editingPo}
        preselectProductId={activePreselectId}
        onSaved={(po, mode) => {
          setFeedbackMsg(
            mode === 'create'
              ? `Pesanan PO ${po.no_po} berhasil dibuat.`
              : `Pesanan PO ${po.no_po} berhasil diperbarui.`
          );
          void loadOrders();
        }}
      />

      {/* Modal Terima Barang PO */}
      <ReceivePoModal
        isOpen={Boolean(receivingPo)}
        onClose={() => setReceivingPo(null)}
        purchaseOrder={receivingPo}
        onReceived={(msg) => {
          setFeedbackMsg(msg);
          void loadOrders();
        }}
      />

      {/* Modal Detail PO & Foto Nota */}
      <ModalShell
        isOpen={Boolean(detailPo)}
        onClose={() => setDetailPo(null)}
        title={detailPo ? `Detail PO — ${detailPo.no_po}` : 'Detail PO'}
        maxWidthClass="max-w-[700px]"
      >
        {detailPo && (
          <div className="space-y-4">
            <div className="bg-canvas border border-line rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-ink-muted font-medium">Pemasok</div>
                <div className="font-bold text-ink">{detailPo.supplier?.nama || '—'}</div>
              </div>
              <div>
                <div className="text-ink-muted font-medium">Status</div>
                <div className="mt-0.5">
                  <Badge variant={getPoBadgeVariant(detailPo.status)}>
                    {detailPo.status_label}
                  </Badge>
                </div>
              </div>
              <div>
                <div className="text-ink-muted font-medium">Tanggal Pesan</div>
                <div className="font-bold text-ink">
                  {formatTanggalIndo(detailPo.tanggal_pesan)}
                </div>
              </div>
              <div>
                <div className="text-ink-muted font-medium">Dibuat Oleh</div>
                <div className="font-bold text-ink">{detailPo.dibuat_oleh || 'Admin'}</div>
              </div>
            </div>

            <div className="border border-line rounded-xl overflow-hidden">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-100 border-b border-line font-bold text-ink">
                    <th className="py-2.5 px-4">Barang</th>
                    <th className="py-2.5 px-4 text-right">Dipesan</th>
                    <th className="py-2.5 px-4 text-right">Diterima</th>
                    <th className="py-2.5 px-4 text-right">Sisa</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {detailPo.items.map((it) => (
                    <tr key={it.id}>
                      <td className="py-2.5 px-4 font-bold text-ink">
                        {it.nama_barang || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums">
                        {formatQtyUnit(it.qty_dipesan, it.nama_satuan)}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-success font-bold">
                        {formatQtyUnit(it.qty_diterima, it.nama_satuan)}
                      </td>
                      <td className="py-2.5 px-4 text-right tabular-nums text-warning font-bold">
                        {formatQtyUnit(it.sisa_belum_diterima, it.nama_satuan)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {resolveUploadUrl(detailPo.nota_kulakan_url) && (
              <div>
                <div className="text-[13px] font-semibold text-ink mb-2">
                  Foto Nota Kulakan
                </div>
                <div className="bg-canvas border border-line rounded-xl p-3 flex justify-center">
                  <img
                    src={resolveUploadUrl(detailPo.nota_kulakan_url) || ''}
                    alt={`Nota kulakan ${detailPo.no_po}`}
                    className="max-h-[320px] w-auto object-contain rounded-xl"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-line">
              {detailPo.status !== 'SELESAI' && (
                <Button
                  variant="success"
                  onClick={() => {
                    const target = detailPo;
                    setDetailPo(null);
                    setReceivingPo(target);
                  }}
                >
                  Terima Barang
                </Button>
              )}
              <Button variant="outline" onClick={() => setDetailPo(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
};
