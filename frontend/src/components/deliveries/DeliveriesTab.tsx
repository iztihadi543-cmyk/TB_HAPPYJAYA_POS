import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, CheckCircle2, FileText, History, Search, Truck } from 'lucide-react';
import { api, getApiErrorMessage } from '../../services/api';
import type { ApiResponse, Delivery, PaginationMeta } from '../../types';
import {
  formatQtyUnit,
  formatRupiah,
  formatTanggalIndo,
  resolveUploadUrl,
} from '../../utils/format';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card, SummaryStatCard } from '../ui/Card';
import { ModalShell } from '../ui/ModalShell';
import { ConfirmArrivalModal } from './ConfirmArrivalModal';
import { CreateDeliveryModal } from './CreateDeliveryModal';

interface DeliverySummary {
  siap_dikirim: number;
  dalam_perjalanan: number;
  terkirim_hari_ini: number;
}

interface DeliveriesApiData {
  items: Delivery[];
  summary: DeliverySummary;
  pagination: PaginationMeta;
}

const DEFAULT_SUMMARY: DeliverySummary = {
  siap_dikirim: 0,
  dalam_perjalanan: 0,
  terkirim_hari_ini: 0,
};

const PAGE_LIMIT = 15;

function getDeliveryBadgeVariant(status: Delivery['status']) {
  if (status === 'SAMPAI') return 'success' as const;
  if (status === 'DIANTAR') return 'primary' as const;
  return 'warning' as const;
}

export interface DeliveriesTabProps {
  createSignal: number;
  onActiveCountChange?: (count: number) => void;
}

/**
 * Tab Pengiriman kurir toko (`Pengiriman Hari Ini` & `Riwayat Pengiriman`).
 */
export const DeliveriesTab: React.FC<DeliveriesTabProps> = ({
  createSignal,
  onActiveCountChange,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'today' | 'history'>('today');

  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [summary, setSummary] = useState<DeliverySummary>(DEFAULT_SUMMARY);
  const [pagination, setPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    total_pages: 1,
  });

  const [searchDraft, setSearchDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(1);

  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Modals
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [dispatchDelivery, setDispatchDelivery] = useState<Delivery | null>(null);
  const [courierNameInput, setCourierNameInput] = useState('');
  const [isDispatching, setIsDispatching] = useState(false);

  const [confirmDelivery, setConfirmDelivery] = useState<Delivery | null>(null);

  const [detailDelivery, setDetailDelivery] = useState<Delivery | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  // Buka modal Buat Pengiriman saat tombol header "+ Buat Pengiriman" ditekan
  useEffect(() => {
    if (createSignal === 0) return;
    setIsCreateOpen(true);
  }, [createSignal]);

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

  const loadDeliveries = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const params: Record<string, string | number> = {
        tab: activeSubTab,
        page,
        limit: PAGE_LIMIT,
      };
      if (searchQuery) params.search = searchQuery;
      if (statusFilter !== 'ALL') params.status = statusFilter;

      const res = await api.get<ApiResponse<DeliveriesApiData>>('/deliveries', {
        params,
      });
      const data = res.data.data;
      const nextSummary = data.summary || DEFAULT_SUMMARY;
      setDeliveries(data.items || []);
      setSummary(nextSummary);
      onActiveCountChange?.(
        nextSummary.siap_dikirim + nextSummary.dalam_perjalanan
      );
      setPagination(
        data.pagination || { page: 1, limit: PAGE_LIMIT, total: 0, total_pages: 1 }
      );
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsLoading(false);
    }
  }, [activeSubTab, page, searchQuery, statusFilter, onActiveCountChange]);

  useEffect(() => {
    void loadDeliveries();
  }, [loadDeliveries]);

  const handleOpenDispatch = (deliv: Delivery) => {
    setDispatchDelivery(deliv);
    setCourierNameInput(deliv.nama_kurir || '');
  };

  const handleConfirmDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchDelivery) return;
    setIsDispatching(true);
    setErrorMsg(null);
    try {
      await api.patch(`/deliveries/${dispatchDelivery.id}/status`, {
        status: 'DIANTAR',
        nama_kurir: courierNameInput.trim() || null,
      });
      setFeedbackMsg(
        `Pengiriman nota ${dispatchDelivery.no_nota || ''} sekarang Dalam perjalanan.`
      );
      setDispatchDelivery(null);
      void loadDeliveries();
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsDispatching(false);
    }
  };

  const handleOpenDetail = async (deliv: Delivery) => {
    setDetailDelivery(deliv);
    setIsLoadingDetail(true);
    try {
      const res = await api.get<ApiResponse<Delivery>>(`/deliveries/${deliv.id}`);
      setDetailDelivery(res.data.data);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsLoadingDetail(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* 3 Kartu Ringkasan */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryStatCard
          title="Siap Dikirim"
          value={String(summary.siap_dikirim)}
          accent={summary.siap_dikirim > 0 ? 'warning' : 'none'}
        />
        <SummaryStatCard
          title="Dalam Perjalanan"
          value={String(summary.dalam_perjalanan)}
          accent={summary.dalam_perjalanan > 0 ? 'primary' : 'none'}
        />
        <SummaryStatCard
          title="Terkirim Hari Ini"
          value={String(summary.terkirim_hari_ini)}
          accent="success"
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

      {/* Sub-Tab & Filter */}
      <Card className="p-4 rounded-xl shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('today');
                setStatusFilter('ALL');
                setPage(1);
              }}
              className={[
                'h-10 px-4 rounded-lg text-sm font-bold border transition-colors inline-flex items-center gap-1.5',
                activeSubTab === 'today'
                  ? 'bg-sidebar text-white border-sidebar'
                  : 'bg-surface text-ink border-line hover:bg-slate-100',
              ].join(' ')}
            >
              <Calendar className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Pengiriman Hari Ini</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveSubTab('history');
                setStatusFilter('ALL');
                setPage(1);
              }}
              className={[
                'h-10 px-4 rounded-lg text-sm font-bold border transition-colors inline-flex items-center gap-1.5',
                activeSubTab === 'history'
                  ? 'bg-sidebar text-white border-sidebar'
                  : 'bg-surface text-ink border-line hover:bg-slate-100',
              ].join(' ')}
            >
              <History className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Riwayat Pengiriman</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 flex-1 justify-end min-w-[260px]">
            <div className="relative flex-1 min-w-[230px] max-w-[360px]">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                className="hj-input pl-9 rounded-xl"
                placeholder="Cari nota, penerima, alamat, atau kurir..."
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
              />
            </div>

            <select
              className="hj-select w-auto min-w-[200px] rounded-xl"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="ALL">Semua status</option>
              <option value="DIPROSES">Siap dikirim</option>
              <option value="DIANTAR">Dalam perjalanan</option>
              <option value="SAMPAI">Terkirim</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Tabel Pengiriman */}
      <Card className="overflow-hidden rounded-2xl shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-sm font-semibold text-slate-600">
                <th className="py-3 px-4">No. Nota &amp; Tanggal</th>
                <th className="py-3 px-4">Penerima &amp; Alamat</th>
                <th className="py-3 px-4">Kurir</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {isLoading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 font-medium">
                    Memuat daftar pengiriman...
                  </td>
                </tr>
              ) : deliveries.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 font-medium">
                    Belum ada jadwal pengiriman pada tab ini.
                  </td>
                </tr>
              ) : (
                deliveries.map((deliv) => (
                  <tr key={deliv.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 align-middle whitespace-nowrap">
                      <div className="text-[15px] font-semibold text-slate-900 tabular-nums">
                        {deliv.no_nota || `#${deliv.transaction_id}`}
                      </div>
                      <div className="mt-0.5 text-sm font-medium text-slate-600">
                        {formatTanggalIndo(deliv.tanggal_transaksi, { shortMonth: true })}
                      </div>
                      {deliv.total_akhir !== undefined && (
                        <div className="mt-0.5 text-sm font-semibold text-slate-800 tabular-nums">
                          {formatRupiah(deliv.total_akhir)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 align-middle max-w-[340px]">
                      <div className="text-[15px] font-semibold text-slate-900">
                        {deliv.penerima_nama || 'Pelanggan Umum'}
                      </div>
                      <div className="mt-0.5 text-sm text-slate-700 leading-snug">{deliv.alamat_kirim}</div>
                      <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        HP: {deliv.no_hp_penerima}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-middle">
                      <div className="text-[15px] font-semibold text-slate-900">
                        {deliv.nama_kurir || 'Belum ditentukan'}
                      </div>
                    </td>
                    <td className="py-3 px-4 align-middle">
                      <Badge variant={getDeliveryBadgeVariant(deliv.status)}>
                        {deliv.status_label}
                      </Badge>
                    </td>
                    <td className="py-3 px-4 align-middle">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {deliv.status === 'DIPROSES' && (
                          <Button
                            variant="primary"
                            size="xs"
                            leftIcon={<Truck className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() => handleOpenDispatch(deliv)}
                          >
                            Mulai Kirim
                          </Button>
                        )}
                        {deliv.status === 'DIANTAR' && (
                          <Button
                            variant="success"
                            size="xs"
                            leftIcon={<CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() => setConfirmDelivery(deliv)}
                          >
                            Konfirmasi Tiba
                          </Button>
                        )}
                        <Button
                          variant="outline-primary"
                          size="xs"
                          leftIcon={<FileText className="w-3.5 h-3.5" aria-hidden="true" />}
                          onClick={() => void handleOpenDetail(deliv)}
                        >
                          Lihat Detail
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {pagination.total_pages > 1 && (
          <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-slate-200 bg-slate-50/80">
            <span className="text-xs text-slate-500">
              Halaman {pagination.page} dari {pagination.total_pages} (
              {pagination.total} pengiriman)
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

      {/* Modal Buat Pengiriman Baru */}
      <CreateDeliveryModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={(deliv) => {
          setFeedbackMsg(
            `Jadwal pengiriman untuk nota ${deliv.no_nota || ''} berhasil dibuat.`
          );
          setActiveSubTab('today');
          void loadDeliveries();
        }}
      />

      {/* Modal Ringkas Mulai Kirim */}
      <ModalShell
        isOpen={Boolean(dispatchDelivery)}
        onClose={() => setDispatchDelivery(null)}
        title="Mulai Pengiriman"
        maxWidthClass="max-w-[500px]"
      >
        {dispatchDelivery && (
          <form onSubmit={handleConfirmDispatch} className="space-y-4">
            <div className="bg-canvas border border-line rounded-xl p-3.5 text-sm">
              <div className="font-extrabold text-ink tabular-nums">
                {dispatchDelivery.no_nota || `#${dispatchDelivery.transaction_id}`} ·{' '}
                {dispatchDelivery.penerima_nama || 'Pelanggan Umum'}
              </div>
              <div className="text-ink-muted mt-0.5">{dispatchDelivery.alamat_kirim}</div>
            </div>

            <div>
              <label className="hj-label" htmlFor="dispatch-courier">
                Nama kurir / sopir (opsional)
              </label>
              <input
                id="dispatch-courier"
                type="text"
                className="hj-input rounded-xl"
                placeholder="Contoh: Pak Slamet"
                value={courierNameInput}
                onChange={(e) => setCourierNameInput(e.target.value)}
                autoFocus
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-line">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDispatchDelivery(null)}
                disabled={isDispatching}
              >
                Batal
              </Button>
              <Button
                type="submit"
                variant="primary"
                isLoading={isDispatching}
                loadingText="Memproses..."
              >
                Berangkatkan Kurir
              </Button>
            </div>
          </form>
        )}
      </ModalShell>

      {/* Modal Konfirmasi Tiba */}
      <ConfirmArrivalModal
        isOpen={Boolean(confirmDelivery)}
        onClose={() => setConfirmDelivery(null)}
        delivery={confirmDelivery}
        onConfirmed={(msg) => {
          setFeedbackMsg(msg);
          void loadDeliveries();
        }}
      />

      {/* Modal Detail Pengiriman & Bukti Surat Jalan */}
      <ModalShell
        isOpen={Boolean(detailDelivery)}
        onClose={() => setDetailDelivery(null)}
        title={
          detailDelivery
            ? `Detail Pengiriman — ${detailDelivery.no_nota || `#${detailDelivery.id}`}`
            : 'Detail Pengiriman'
        }
        maxWidthClass="max-w-[680px]"
      >
        {detailDelivery && (
          <div className="space-y-4">
            <div className="bg-canvas border border-line rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-ink-muted font-medium">Penerima</div>
                <div className="font-bold text-ink">
                  {detailDelivery.penerima_nama || 'Pelanggan Umum'}
                </div>
              </div>
              <div>
                <div className="text-ink-muted font-medium">Status</div>
                <div className="mt-0.5">
                  <Badge variant={getDeliveryBadgeVariant(detailDelivery.status)}>
                    {detailDelivery.status_label}
                  </Badge>
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-ink-muted font-medium">Alamat Kirim</div>
                <div className="font-bold text-ink">{detailDelivery.alamat_kirim}</div>
              </div>
              <div>
                <div className="text-ink-muted font-medium">No. HP Penerima</div>
                <div className="font-bold text-ink tabular-nums">
                  {detailDelivery.no_hp_penerima}
                </div>
              </div>
              <div>
                <div className="text-ink-muted font-medium">Kurir</div>
                <div className="font-bold text-ink">
                  {detailDelivery.nama_kurir || 'Belum ditentukan'}
                </div>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-semibold text-ink mb-2">
                Daftar Barang Diantar
              </h3>
              {isLoadingDetail ? (
                <div className="py-5 text-center text-ink-muted font-semibold">
                  Memuat rincian barang...
                </div>
              ) : !detailDelivery.items || detailDelivery.items.length === 0 ? (
                <div className="py-4 text-center text-ink-muted border border-line rounded-xl">
                  Rincian barang tidak tersedia.
                </div>
              ) : (
                <div className="border border-line rounded-xl divide-y divide-line">
                  {detailDelivery.items.map((it) => (
                    <div
                      key={it.id}
                      className="px-4 py-2.5 flex items-center justify-between text-sm"
                    >
                      <span className="font-bold text-ink">{it.nama_barang || '—'}</span>
                      <span className="font-extrabold text-ink tabular-nums">
                        {formatQtyUnit(it.qty, it.nama_satuan)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {resolveUploadUrl(detailDelivery.surat_jalan_url) && (
              <div>
                <div className="text-[13px] font-semibold text-ink mb-2">
                  Foto Bukti Terima / Surat Jalan
                </div>
                <div className="bg-canvas border border-line rounded-xl p-3 flex justify-center">
                  <img
                    src={resolveUploadUrl(detailDelivery.surat_jalan_url) || ''}
                    alt={`Bukti terima ${detailDelivery.no_nota || ''}`}
                    className="max-h-[340px] w-auto object-contain rounded-xl"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-line">
              {detailDelivery.status === 'DIANTAR' && (
                <Button
                  variant="success"
                  onClick={() => {
                    const target = detailDelivery;
                    setDetailDelivery(null);
                    setConfirmDelivery(target);
                  }}
                >
                  Konfirmasi Tiba
                </Button>
              )}
              <Button variant="outline" onClick={() => setDetailDelivery(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
};
