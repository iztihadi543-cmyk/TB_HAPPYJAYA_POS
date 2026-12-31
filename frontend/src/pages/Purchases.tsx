import React, { useCallback, useEffect, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Package, Plus, Truck } from 'lucide-react';
import { api } from '../services/api';
import type { ApiResponse } from '../types';
import { Button } from '../components/ui/Button';
import { PurchasesTab } from '../components/purchases/PurchasesTab';
import { DeliveriesTab } from '../components/deliveries/DeliveriesTab';

type LogisticsTab = 'po' | 'pengiriman';

/**
 * Halaman terpadu Kulakan & Pengiriman (`/kulakan`):
 * - Tab 1: `Kulakan (PO)` (default)
 * - Tab 2: `Pengiriman` (dibuka langsung via `/kulakan?tab=pengiriman`)
 */
export const Purchases: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const activeTab: LogisticsTab =
    searchParams.get('tab') === 'pengiriman' ? 'pengiriman' : 'po';

  const [waitingPoCount, setWaitingPoCount] = useState<number>(0);
  const [activeDeliveryCount, setActiveDeliveryCount] = useState<number>(0);

  const [poCreateSignal, setPoCreateSignal] = useState<number>(0);
  const [deliveryCreateSignal, setDeliveryCreateSignal] = useState<number>(0);
  const [preselectProductId, setPreselectProductId] = useState<number | null>(null);

  // Jika datang dari tombol "Buat PO" di halaman Stok & Retur, pastikan tab PO aktif
  useEffect(() => {
    const state = location.state as { preselectProductId?: number } | null;
    if (state?.preselectProductId) {
      setPreselectProductId(state.preselectProductId);
      if (searchParams.get('tab') === 'pengiriman') {
        setSearchParams({}, { replace: true });
      }
      navigate(location.pathname + location.search, { replace: true, state: null });
    }
  }, [location.state, location.pathname, location.search, navigate, searchParams, setSearchParams]);

  // Muat jumlah badge tab yang sedang tidak dibuka agar badge langsung tampil saat halaman dibuka
  useEffect(() => {
    let cancelled = false;

    if (activeTab === 'po') {
      api
        .get<ApiResponse<{ summary: { siap_dikirim: number; dalam_perjalanan: number } }>>(
          '/deliveries',
          { params: { tab: 'today', limit: 1 } }
        )
        .then((res) => {
          if (cancelled) return;
          const s = res.data.data?.summary;
          if (s) setActiveDeliveryCount(s.siap_dikirim + s.dalam_perjalanan);
        })
        .catch(() => {
          // Biarkan badge tetap 0 bila gagal sementara
        });
    } else {
      api
        .get<ApiResponse<{ summary: { menunggu_barang: number } }>>('/purchases', {
          params: { limit: 1 },
        })
        .then((res) => {
          if (cancelled) return;
          const s = res.data.data?.summary;
          if (s) setWaitingPoCount(s.menunggu_barang);
        })
        .catch(() => {
          // Biarkan badge tetap 0 bila gagal sementara
        });
    }

    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  const handleSelectTab = (tab: LogisticsTab) => {
    if (tab === 'pengiriman') {
      setSearchParams({ tab: 'pengiriman' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleConsumePreselect = useCallback(() => {
    setPreselectProductId(null);
  }, []);

  return (
    <div className="p-5 space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-ink leading-tight">
          Kulakan &amp; Pengiriman
        </h1>

        {activeTab === 'po' ? (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setPoCreateSignal((n) => n + 1)}
          >
            Buat PO
          </Button>
        ) : (
          <Button
            variant="primary"
            leftIcon={<Plus className="w-4 h-4" />}
            onClick={() => setDeliveryCreateSignal((n) => n + 1)}
          >
            Buat Pengiriman
          </Button>
        )}
      </div>

      {/* 2 Tab */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => handleSelectTab('po')}
          className={[
            'h-10 px-4 rounded-lg text-sm font-semibold border shadow-sm inline-flex items-center gap-2 transition-colors',
            activeTab === 'po'
              ? 'bg-primary text-white border-primary'
              : 'bg-surface text-ink border-line hover:bg-slate-100',
          ].join(' ')}
        >
          <Package className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Kulakan (PO)</span>
          {waitingPoCount > 0 && (
            <span
              className={[
                'min-w-[22px] h-[22px] px-1.5 rounded-full text-xs font-bold tabular-nums inline-flex items-center justify-center',
                activeTab === 'po'
                  ? 'bg-white text-primary'
                  : 'bg-warning text-white',
              ].join(' ')}
            >
              {waitingPoCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => handleSelectTab('pengiriman')}
          className={[
            'h-10 px-4 rounded-lg text-sm font-semibold border shadow-sm inline-flex items-center gap-2 transition-colors',
            activeTab === 'pengiriman'
              ? 'bg-primary text-white border-primary'
              : 'bg-surface text-ink border-line hover:bg-slate-100',
          ].join(' ')}
        >
          <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Pengiriman</span>
          {activeDeliveryCount > 0 && (
            <span
              className={[
                'min-w-[22px] h-[22px] px-1.5 rounded-full text-xs font-bold tabular-nums inline-flex items-center justify-center',
                activeTab === 'pengiriman'
                  ? 'bg-white text-primary'
                  : 'bg-warning text-white',
              ].join(' ')}
            >
              {activeDeliveryCount}
            </span>
          )}
        </button>
      </div>

      {/* Konten Tab Aktif */}
      {activeTab === 'po' ? (
        <PurchasesTab
          createSignal={poCreateSignal}
          preselectProductId={preselectProductId}
          onConsumePreselect={handleConsumePreselect}
          onWaitingCountChange={setWaitingPoCount}
        />
      ) : (
        <DeliveriesTab
          createSignal={deliveryCreateSignal}
          onActiveCountChange={setActiveDeliveryCount}
        />
      )}
    </div>
  );
};

export default Purchases;
