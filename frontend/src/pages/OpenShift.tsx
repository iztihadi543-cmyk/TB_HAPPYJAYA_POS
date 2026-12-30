import React, { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useShiftStore } from '../stores/useShiftStore';
import { formatRibuanInput, parseRupiahInput } from '../utils/format';
import { Button } from '../components/ui/Button';

interface OpenShiftLocationState {
  from?: string;
}

/**
 * Halaman Buka Shift Kasir (`09 Buka Shift.jpg`):
 * - Input modal awal laci sebelum mulai transaksi
 * - Terhubung langsung ke `POST /api/shifts/open` melalui `useShiftStore`
 */
export const OpenShift: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as OpenShiftLocationState | null;

  const { activeShift, isLoading, hasCheckedShift, fetchActiveShift, openShift } =
    useShiftStore();

  const [modalAwalStr, setModalAwalStr] = useState<string>('500.000');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (!hasCheckedShift) {
      void fetchActiveShift();
    }
  }, [hasCheckedShift, fetchActiveShift]);

  if (hasCheckedShift && activeShift) {
    return <Navigate to={locationState?.from || '/'} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setErrorMsg(null);

    const modalAwal = parseRupiahInput(modalAwalStr);
    if (modalAwal < 0) {
      setErrorMsg('Modal awal laci tidak boleh kurang dari Rp 0.');
      return;
    }

    setIsSubmitting(true);
    try {
      await openShift(modalAwal);
      const nextRoute = locationState?.from || '/';
      navigate(nextRoute, { replace: true });
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Gagal membuka shift kasir.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancel = () => {
    navigate('/', { replace: true });
  };

  return (
    <div className="min-h-screen bg-sidebar flex items-center justify-center p-6">
      <div className="w-full max-w-[460px] bg-surface border border-line rounded-xl p-6 shadow-sm">
        <div>
          <h1 className="text-xl font-semibold text-ink leading-tight">
            Buka shift kasir
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          <div>
            <label htmlFor="open-shift-modal-awal" className="hj-label">
              Modal awal laci (Rp)
            </label>
            <input
              id="open-shift-modal-awal"
              type="text"
              inputMode="numeric"
              autoFocus
              value={modalAwalStr}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const raw = e.target.value;
                setModalAwalStr(raw.trim() ? formatRibuanInput(raw) : '');
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="0"
              className="w-full h-11 px-3.5 bg-surface border border-line rounded-lg text-xl font-bold text-ink tabular-nums focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              disabled={isSubmitting || isLoading}
            />
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="bg-danger-soft border-1.5 border-danger rounded-[8px] px-4 py-3 text-[16px] font-semibold text-danger-ink"
            >
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3.5">
            <Button
              type="button"
              variant="outline"
              size="lg"
              fullWidth
              onClick={handleCancel}
              disabled={isSubmitting}
            >
              Batal
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isSubmitting}
              loadingText="Membuka shift..."
            >
              Buka shift & mulai
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default OpenShift;
