import React, { useCallback, useEffect, useState } from 'react';
import {
  Pencil,
  Phone,
  Plus,
  Receipt,
  Search,
  Store,
  User,
  Users,
  Wallet,
} from 'lucide-react';
import { api, getApiErrorMessage } from '../services/api';
import type {
  ApiResponse,
  Customer,
  DebtPaymentHistoryItem,
  PaginationMeta,
} from '../types';
import {
  formatRupiah,
  formatTanggalIndo,
  resolveUploadUrl,
} from '../utils/format';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, SummaryStatCard } from '../components/ui/Card';
import { ModalShell } from '../components/ui/ModalShell';
import { CustomerFormModal } from '../components/customers/CustomerFormModal';
import { ReceiveDebtPaymentModal } from '../components/customers/ReceiveDebtPaymentModal';

interface CustomerSummary {
  total_sisa_bon: number;
  jatuh_tempo_besok: number;
  jatuh_tempo_segera: number;
  total_pelanggan: number;
}

interface CustomersApiData {
  items: Customer[];
  summary: CustomerSummary;
  pagination: PaginationMeta;
}

interface DebtPaymentsApiData {
  items: DebtPaymentHistoryItem[];
  pagination: PaginationMeta;
}

const DEFAULT_SUMMARY: CustomerSummary = {
  total_sisa_bon: 0,
  jatuh_tempo_besok: 0,
  jatuh_tempo_segera: 0,
  total_pelanggan: 0,
};

const PAGE_LIMIT = 15;

function getDueBadgeVariant(statusBon: Customer['status_bon']) {
  if (statusBon === 'TERLAMBAT' || statusBon === 'HARI_INI') return 'danger' as const;
  if (statusBon === 'BESOK') return 'warning' as const;
  if (statusBon === 'BELUM_LUNAS') return 'primary' as const;
  return 'success' as const;
}

function formatPaymentMethodLabel(method: 'TUNAI' | 'TRANSFER' | 'QRIS') {
  if (method === 'TUNAI') return 'Tunai';
  if (method === 'TRANSFER') return 'Transfer';
  return 'QRIS';
}

/**
 * Halaman Pelanggan & Bon (`11 Pelanggan & Bon.jpg`):
 * - 3 kartu ringkasan: Total bon aktif, Jatuh tempo segera, Jumlah pelanggan
 * - 2 tab: `Daftar pelanggan` dan `Riwayat cicilan`
 * - Modal Tambah/Ubah Pelanggan (`22`), Modal Terima Cicilan (`21`/`21a`), Modal Detail Pelanggan
 */
export const Customers: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'customers' | 'payments'>('customers');

  // Daftar pelanggan
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [summary, setSummary] = useState<CustomerSummary>(DEFAULT_SUMMARY);
  const [custPagination, setCustPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    total_pages: 1,
  });
  const [custPage, setCustPage] = useState(1);
  const [searchDraft, setSearchDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusBonFilter, setStatusBonFilter] = useState('ALL');
  const [tipeFilter, setTipeFilter] = useState<'ALL' | 'ECERAN' | 'RESELLER'>('ALL');
  const [isLoadingCust, setIsLoadingCust] = useState(true);

  // Riwayat cicilan
  const [payments, setPayments] = useState<DebtPaymentHistoryItem[]>([]);
  const [payPagination, setPayPagination] = useState<PaginationMeta>({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    total_pages: 1,
  });
  const [payPage, setPayPage] = useState(1);
  const [isLoadingPay, setIsLoadingPay] = useState(false);

  // Umpan balik & error
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Modals
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);
  const [payingCustomer, setPayingCustomer] = useState<Customer | null>(null);

  const [detailCustomer, setDetailCustomer] = useState<Customer | null>(null);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [proofPreviewUrl, setProofPreviewUrl] = useState<string | null>(null);

  // Debounce pencarian
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearchQuery(searchDraft.trim());
      setCustPage(1);
      setPayPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [searchDraft]);

  useEffect(() => {
    if (!feedbackMsg) return;
    const timer = window.setTimeout(() => setFeedbackMsg(null), 5000);
    return () => window.clearTimeout(timer);
  }, [feedbackMsg]);

  const loadCustomers = useCallback(async () => {
    setIsLoadingCust(true);
    setErrorMsg(null);
    try {
      const params: Record<string, string | number> = {
        page: custPage,
        limit: PAGE_LIMIT,
      };
      if (searchQuery) params.search = searchQuery;
      if (statusBonFilter !== 'ALL') params.status_bon = statusBonFilter;
      if (tipeFilter !== 'ALL') params.tipe_pelanggan = tipeFilter;

      const res = await api.get<ApiResponse<CustomersApiData>>('/customers', { params });
      const data = res.data.data;
      setCustomers(data.items || []);
      setSummary(data.summary || DEFAULT_SUMMARY);
      setCustPagination(
        data.pagination || { page: 1, limit: PAGE_LIMIT, total: 0, total_pages: 1 }
      );
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsLoadingCust(false);
    }
  }, [custPage, searchQuery, statusBonFilter, tipeFilter]);

  const loadPayments = useCallback(async () => {
    setIsLoadingPay(true);
    setErrorMsg(null);
    try {
      const params: Record<string, string | number> = {
        page: payPage,
        limit: PAGE_LIMIT,
      };
      if (searchQuery) params.search = searchQuery;

      const res = await api.get<ApiResponse<DebtPaymentsApiData>>(
        '/customers/debt-payments',
        { params }
      );
      const data = res.data.data;
      setPayments(data.items || []);
      setPayPagination(
        data.pagination || { page: 1, limit: PAGE_LIMIT, total: 0, total_pages: 1 }
      );
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsLoadingPay(false);
    }
  }, [payPage, searchQuery]);

  useEffect(() => {
    void loadCustomers();
  }, [loadCustomers]);

  useEffect(() => {
    if (activeTab === 'payments') {
      void loadPayments();
    }
  }, [activeTab, loadPayments]);

  const handleOpenDetail = async (cust: Customer) => {
    setDetailCustomer(cust);
    setIsLoadingDetail(true);
    try {
      const res = await api.get<ApiResponse<Customer>>(`/customers/${cust.id}`);
      setDetailCustomer(res.data.data);
    } catch (err) {
      setErrorMsg(getApiErrorMessage(err));
    } finally {
      setIsLoadingDetail(false);
    }
  };

  return (
    <div className="p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-xl font-semibold text-ink leading-tight">
          Pelanggan &amp; Bon
        </h1>
        <Button
          variant="primary"
          leftIcon={<Plus className="w-4 h-4" />}
          onClick={() => {
            setEditingCustomer(null);
            setIsFormOpen(true);
          }}
        >
          Tambah Pelanggan
        </Button>
      </div>

      {/* 3 Kartu Ringkasan */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryStatCard
          title="Total Bon Aktif"
          value={formatRupiah(summary.total_sisa_bon)}
          accent={summary.total_sisa_bon > 0 ? 'warning' : 'success'}
        />
        <SummaryStatCard
          title="Jatuh Tempo Segera"
          value={formatRupiah(summary.jatuh_tempo_segera)}
          subtitle={`Besok: ${formatRupiah(summary.jatuh_tempo_besok)}`}
          accent={summary.jatuh_tempo_segera > 0 ? 'danger' : 'none'}
        />
        <SummaryStatCard
          title="Total Pelanggan"
          value={String(summary.total_pelanggan)}
          accent="primary"
        />
      </div>

      {feedbackMsg && (
        <div className="bg-success-soft border border-success rounded-xl px-4 py-3 text-sm font-bold text-green-900">
          {feedbackMsg}
        </div>
      )}
      {errorMsg && (
        <div className="bg-danger-soft border border-danger rounded-xl px-4 py-3 text-sm font-bold text-red-900">
          {errorMsg}
        </div>
      )}

      {/* Filter & Tab Bar */}
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('customers')}
              className={[
                'h-10 px-4 rounded-lg text-sm font-semibold border transition-colors inline-flex items-center gap-1.5',
                activeTab === 'customers'
                  ? 'bg-sidebar text-white border-sidebar'
                  : 'bg-surface text-ink border-line hover:bg-slate-100',
              ].join(' ')}
            >
              <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Daftar Pelanggan</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('payments')}
              className={[
                'h-10 px-4 rounded-lg text-sm font-semibold border transition-colors inline-flex items-center gap-1.5',
                activeTab === 'payments'
                  ? 'bg-sidebar text-white border-sidebar'
                  : 'bg-surface text-ink border-line hover:bg-slate-100',
              ].join(' ')}
            >
              <Receipt className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Riwayat Cicilan</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3 flex-1 justify-end min-w-[260px]">
            <div className="relative flex-1 min-w-[240px] max-w-[380px]">
              <Search className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                className="hj-input pl-9"
                placeholder={
                  activeTab === 'customers'
                    ? 'Cari nama, HP, atau nomor nota...'
                    : 'Cari nama pelanggan atau nomor nota...'
                }
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
              />
            </div>

            {activeTab === 'customers' && (
              <select
                className="hj-select w-auto min-w-[210px]"
                value={statusBonFilter}
                onChange={(e) => {
                  setStatusBonFilter(e.target.value);
                  setCustPage(1);
                }}
              >
                <option value="ALL">Semua status bon</option>
                <option value="ADA_BON">Punya bon aktif</option>
                <option value="JATUH_TEMPO">Jatuh tempo / terlambat</option>
                <option value="TERLAMBAT">Terlambat saja</option>
                <option value="TIDAK_ADA_BON">Tidak ada bon</option>
              </select>
            )}
          </div>
        </div>

        {activeTab === 'customers' && (
          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
            {(
              [
                { key: 'ALL', label: 'Semua', icon: Users },
                { key: 'ECERAN', label: 'Eceran', icon: User },
                { key: 'RESELLER', label: 'Reseller', icon: Store },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const isActive = tipeFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setTipeFilter(opt.key);
                    setCustPage(1);
                  }}
                  className={[
                    'h-9 px-3.5 rounded-lg border text-[13px] font-semibold transition-colors inline-flex items-center gap-1.5',
                    isActive
                      ? 'bg-primary text-white border-primary'
                      : 'bg-surface text-ink border-line hover:border-primary',
                  ].join(' ')}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Isi Tab 1: Daftar Pelanggan */}
      {activeTab === 'customers' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-sm font-semibold text-slate-600">
                  <th className="py-3 px-4">Pelanggan</th>
                  <th className="py-3 px-4">Tipe</th>
                  <th className="py-3 px-4 text-right">Sisa Bon</th>
                  <th className="py-3 px-4">Jatuh Tempo</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {isLoadingCust ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 font-medium">
                      Memuat daftar pelanggan...
                    </td>
                  </tr>
                ) : customers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 text-center text-slate-500 font-medium">
                      Belum ada pelanggan yang cocok dengan filter ini.
                    </td>
                  </tr>
                ) : (
                  customers.map((cust) => (
                    <tr key={cust.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 align-middle">
                        <div className="text-[13.5px] font-medium text-slate-800">{cust.nama}</div>
                        <div className="mt-0.5 text-xs text-slate-500 tabular-nums inline-flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                          <span>
                            {cust.no_hp || 'Nomor HP belum diisi'}
                            {cust.alamat ? ` · ${cust.alamat}` : ''}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <Badge
                          variant={
                            cust.jenis_pelanggan === 'RESELLER' ? 'primary' : 'neutral'
                          }
                          className="inline-flex items-center gap-1"
                        >
                          {cust.jenis_pelanggan === 'RESELLER' ? (
                            <Store className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          ) : (
                            <User className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          )}
                          <span>
                            {cust.jenis_pelanggan === 'RESELLER' ? 'Reseller' : 'Eceran'}
                          </span>
                        </Badge>
                      </td>
                      <td className="py-3 px-4 align-middle text-right tabular-nums">
                        <div
                          className={[
                            'text-sm font-semibold',
                            cust.sisa_bon > 0 ? 'text-warning' : 'text-slate-800',
                          ].join(' ')}
                        >
                          {formatRupiah(cust.sisa_bon)}
                        </div>
                        {cust.jumlah_nota_tempo > 0 && (
                          <div className="mt-0.5 text-xs text-slate-500">
                            {cust.jumlah_nota_tempo} nota tempo
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <Badge variant={getDueBadgeVariant(cust.status_bon)}>
                          {cust.label_bon}
                        </Badge>
                        {cust.jatuh_tempo_terdekat && (
                          <div className="mt-0.5 text-xs text-slate-500">
                            {formatTanggalIndo(cust.jatuh_tempo_terdekat, {
                              shortMonth: true,
                            })}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 align-middle">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {cust.sisa_bon > 0 && (
                            <Button
                              variant="success"
                              size="xs"
                              leftIcon={<Wallet className="w-3.5 h-3.5" aria-hidden="true" />}
                              onClick={() => setPayingCustomer(cust)}
                            >
                              Terima Cicilan
                            </Button>
                          )}
                          <Button
                            variant="outline-primary"
                            size="xs"
                            leftIcon={<Receipt className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() => void handleOpenDetail(cust)}
                          >
                            Lihat Detail
                          </Button>
                          <Button
                            variant="outline"
                            size="xs"
                            leftIcon={<Pencil className="w-3.5 h-3.5" aria-hidden="true" />}
                            onClick={() => {
                              setEditingCustomer(cust);
                              setIsFormOpen(true);
                            }}
                          >
                            Ubah
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {custPagination.total_pages > 1 && (
            <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-slate-200 bg-slate-50/80">
              <span className="text-xs text-slate-500">
                Halaman {custPagination.page} dari {custPagination.total_pages} (
                {custPagination.total} pelanggan)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={custPagination.page <= 1}
                  onClick={() => setCustPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={custPagination.page >= custPagination.total_pages}
                  onClick={() =>
                    setCustPage((p) => Math.min(custPagination.total_pages, p + 1))
                  }
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Isi Tab 2: Riwayat Cicilan */}
      {activeTab === 'payments' && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-sm font-semibold text-slate-600">
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Pelanggan &amp; Nota</th>
                  <th className="py-3 px-4">Metode</th>
                  <th className="py-3 px-4 text-right">Jumlah Bayar</th>
                  <th className="py-3 px-4 text-right">Sisa Nota</th>
                  <th className="py-3 px-4 text-right">Bukti</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {isLoadingPay ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 font-medium">
                      Memuat riwayat cicilan...
                    </td>
                  </tr>
                ) : payments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-slate-500 font-medium">
                      Belum ada riwayat pembayaran cicilan.
                    </td>
                  </tr>
                ) : (
                  payments.map((dp) => {
                    const proofUrl = resolveUploadUrl(dp.bukti_bayar_url);
                    return (
                      <tr key={dp.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 align-middle whitespace-nowrap text-[13.5px] text-slate-700 tabular-nums">
                          {formatTanggalIndo(dp.tanggal_bayar, {
                            shortMonth: true,
                            withTime: true,
                          })}
                        </td>
                        <td className="py-3 px-4 align-middle">
                          <div className="text-[13.5px] font-medium text-slate-800">
                            {dp.customer?.nama || 'Pelanggan Umum'}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            {dp.no_nota || '—'}
                            {dp.dicatat_oleh ? ` · Dicatat: ${dp.dicatat_oleh}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-middle">
                          <Badge
                            variant={
                              dp.metode_bayar === 'TUNAI' ? 'success' : 'primary'
                            }
                          >
                            {formatPaymentMethodLabel(dp.metode_bayar)}
                          </Badge>
                        </td>
                        <td className="py-3 px-4 align-middle text-right text-sm font-semibold text-success tabular-nums">
                          {formatRupiah(dp.jumlah_bayar)}
                        </td>
                        <td className="py-3 px-4 align-middle text-right tabular-nums">
                          <div className="text-sm font-semibold text-slate-800">
                            {formatRupiah(dp.sisa_tagihan_nota ?? 0)}
                          </div>
                          {dp.status_nota === 'LUNAS' && (
                            <span className="mt-0.5 block text-xs font-medium text-success">
                              Lunas
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 align-middle text-right">
                          {proofUrl ? (
                            <Button
                              variant="outline-primary"
                              size="xs"
                              onClick={() => setProofPreviewUrl(proofUrl)}
                            >
                              Lihat Bukti
                            </Button>
                          ) : (
                            <span className="text-xs text-slate-500">Tidak ada</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {payPagination.total_pages > 1 && (
            <div className="flex items-center justify-between gap-4 px-4 py-3 border-t border-slate-200 bg-slate-50/80">
              <span className="text-xs text-slate-500">
                Halaman {payPagination.page} dari {payPagination.total_pages} (
                {payPagination.total} cicilan)
              </span>
              <div className="flex items-center gap-1.5">
                <Button
                  variant="outline"
                  size="xs"
                  disabled={payPagination.page <= 1}
                  onClick={() => setPayPage((p) => Math.max(1, p - 1))}
                >
                  Sebelumnya
                </Button>
                <Button
                  variant="outline"
                  size="xs"
                  disabled={payPagination.page >= payPagination.total_pages}
                  onClick={() =>
                    setPayPage((p) => Math.min(payPagination.total_pages, p + 1))
                  }
                >
                  Berikutnya
                </Button>
              </div>
            </div>
          )}
        </Card>
      )}

      {/* Modal Tambah / Ubah Pelanggan */}
      <CustomerFormModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        editingCustomer={editingCustomer}
        onSaved={(cust, mode) => {
          setFeedbackMsg(
            mode === 'create'
              ? `Pelanggan "${cust.nama}" berhasil ditambahkan.`
              : `Data pelanggan "${cust.nama}" berhasil diperbarui.`
          );
          void loadCustomers();
        }}
      />

      {/* Modal Terima Cicilan Bon */}
      <ReceiveDebtPaymentModal
        isOpen={Boolean(payingCustomer)}
        onClose={() => setPayingCustomer(null)}
        customer={payingCustomer}
        onPaid={(msg) => {
          setFeedbackMsg(msg);
          void loadCustomers();
          if (activeTab === 'payments') {
            void loadPayments();
          }
        }}
      />

      {/* Modal Detail Pelanggan & Nota Tempo */}
      <ModalShell
        isOpen={Boolean(detailCustomer)}
        onClose={() => setDetailCustomer(null)}
        title={detailCustomer ? `Detail: ${detailCustomer.nama}` : 'Detail Pelanggan'}
        maxWidthClass="max-w-[740px]"
      >
        {detailCustomer && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-canvas border border-line rounded-xl p-4 text-sm">
              <div>
                <div className="text-ink-muted font-medium">Nomor HP / WhatsApp</div>
                <div className="font-bold text-ink tabular-nums inline-flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                  <span>{detailCustomer.no_hp || '—'}</span>
                </div>
              </div>
              <div>
                <div className="text-ink-muted font-medium">Tipe Pelanggan</div>
                <div className="font-bold text-ink inline-flex items-center gap-1.5">
                  {detailCustomer.jenis_pelanggan === 'RESELLER' ? (
                    <Store className="w-3.5 h-3.5 shrink-0 text-primary" aria-hidden="true" />
                  ) : (
                    <User className="w-3.5 h-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
                  )}
                  <span>
                    {detailCustomer.jenis_pelanggan === 'RESELLER' ? 'Reseller' : 'Eceran'}
                  </span>
                </div>
              </div>
              <div className="sm:col-span-2">
                <div className="text-ink-muted font-medium">Alamat</div>
                <div className="font-bold text-ink">{detailCustomer.alamat || '—'}</div>
              </div>
              <div className="sm:col-span-2 pt-2 border-t border-line flex items-center justify-between gap-3">
                <span className="font-bold text-ink">Total Sisa Bon Aktif</span>
                <span className="text-lg font-bold text-warning tabular-nums">
                  {formatRupiah(detailCustomer.sisa_bon)}
                </span>
              </div>
            </div>

            <div>
              <h3 className="text-sm font-bold text-ink mb-2">
                Riwayat Transaksi &amp; Nota Bon
              </h3>
              {isLoadingDetail ? (
                <div className="py-6 text-center text-ink-muted font-semibold">
                  Memuat riwayat transaksi...
                </div>
              ) : !detailCustomer.riwayat_transaksi ||
                detailCustomer.riwayat_transaksi.length === 0 ? (
                <div className="py-6 text-center text-ink-muted border border-line rounded-xl">
                  Belum ada riwayat transaksi untuk pelanggan ini.
                </div>
              ) : (
                <div className="max-h-[300px] overflow-y-auto border border-line rounded-xl divide-y divide-line">
                  {detailCustomer.riwayat_transaksi.map((tx) => (
                    <div key={tx.id} className="p-3.5 space-y-1.5 text-sm">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-extrabold text-ink tabular-nums">
                            {tx.no_nota}
                          </span>
                          <span className="text-ink-muted ml-2">
                            {formatTanggalIndo(tx.tanggal_transaksi, { shortMonth: true })}
                          </span>
                        </div>
                        <Badge variant={tx.status === 'LUNAS' ? 'success' : 'warning'}>
                          {tx.status === 'LUNAS' ? 'Lunas' : 'Tempo'}
                        </Badge>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-ink-muted">
                          Total: <strong className="text-ink tabular-nums">{formatRupiah(tx.total_akhir)}</strong>
                          {tx.jatuh_tempo
                            ? ` · Jatuh tempo ${formatTanggalIndo(tx.jatuh_tempo, { shortMonth: true })}`
                            : ''}
                        </span>
                        {tx.sisa_tagihan > 0 && (
                          <span className="font-bold text-warning tabular-nums">
                            Sisa: {formatRupiah(tx.sisa_tagihan)}
                          </span>
                        )}
                      </div>
                      {tx.debt_payments.length > 0 && (
                        <div className="pt-1.5 text-sm text-ink-muted space-y-1">
                          {tx.debt_payments.map((dp) => (
                            <div key={dp.id} className="flex items-center justify-between">
                              <span>
                                Cicilan {formatPaymentMethodLabel(dp.metode_bayar)} ·{' '}
                                {formatTanggalIndo(dp.tanggal_bayar, { shortMonth: true })}
                              </span>
                              <span className="font-bold text-success tabular-nums">
                                {formatRupiah(dp.jumlah_bayar)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-line">
              {detailCustomer.sisa_bon > 0 && (
                <Button
                  variant="success"
                  onClick={() => {
                    const target = detailCustomer;
                    setDetailCustomer(null);
                    setPayingCustomer(target);
                  }}
                >
                  Terima Cicilan
                </Button>
              )}
              <Button variant="outline" onClick={() => setDetailCustomer(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </ModalShell>

      {/* Modal Pratinjau Foto Bukti Cicilan */}
      <ModalShell
        isOpen={Boolean(proofPreviewUrl)}
        onClose={() => setProofPreviewUrl(null)}
        title="Bukti Pembayaran Cicilan"
        maxWidthClass="max-w-[640px]"
      >
        {proofPreviewUrl && (
          <div className="space-y-4">
            <div className="bg-canvas border border-line rounded-xl p-3 flex items-center justify-center">
              <img
                src={proofPreviewUrl}
                alt="Bukti pembayaran cicilan"
                className="max-h-[420px] w-auto object-contain rounded-xl"
              />
            </div>
            <div className="flex justify-end">
              <Button variant="outline" onClick={() => setProofPreviewUrl(null)}>
                Tutup
              </Button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
};

export default Customers;
