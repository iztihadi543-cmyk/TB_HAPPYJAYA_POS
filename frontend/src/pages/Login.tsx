import React, { useCallback, useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { useAuthStore } from '../stores/useAuthStore';
import { Button } from '../components/ui/Button';

type HealthStatus = 'checking' | 'connected' | 'disconnected';

interface LoginLocationState {
  from?: string;
}

/**
 * Halaman Masuk Lokal (`08 Login.jpg`):
 * - Form username & password ramah lansia
 * - Indikator status koneksi real-time ke server lokal & MySQL (`GET /api/health`)
 */
export const Login: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as LoginLocationState | null;

  const { isAuthenticated, isInitializing, isSubmitting, error, login, clearError } =
    useAuthStore();

  const [username, setUsername] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [healthStatus, setHealthStatus] = useState<HealthStatus>('checking');

  const checkBackendHealth = useCallback(async () => {
    setHealthStatus('checking');
    try {
      const res = await api.get<{ success: boolean; database?: string }>('/health', {
        timeout: 5000,
      });
      if (res.data?.success && res.data?.database === 'connected') {
        setHealthStatus('connected');
      } else {
        setHealthStatus('disconnected');
      }
    } catch {
      setHealthStatus('disconnected');
    }
  }, []);

  useEffect(() => {
    clearError();
    void checkBackendHealth();
  }, [clearError, checkBackendHealth]);

  if (!isInitializing && isAuthenticated) {
    return <Navigate to={locationState?.from || '/'} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setLocalError(null);
    clearError();

    const trimmedUser = username.trim();
    if (!trimmedUser) {
      setLocalError('Nama pengguna wajib diisi.');
      return;
    }
    if (!password) {
      setLocalError('Kata sandi wajib diisi.');
      return;
    }

    try {
      const data = await login(trimmedUser, password);
      const targetAfterLogin = locationState?.from || '/';

      if (!data.active_shift) {
        navigate('/buka-shift', {
          replace: true,
          state: { from: targetAfterLogin },
        });
      } else {
        navigate(targetAfterLogin, { replace: true });
      }
    } catch {
      // Pesan error sudah dikelola oleh useAuthStore dalam Bahasa Indonesia
    }
  };

  const displayError = localError || error;

  return (
    <div className="min-h-screen bg-canvas flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-[400px] bg-surface border border-line rounded-xl p-6 shadow-sm">
        <div>
          <h1 className="text-xl font-bold text-primary tracking-tight leading-tight">
            TB HAPPY JAYA
          </h1>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="login-username" className="hj-label">
              Nama pengguna
            </label>
            <input
              id="login-username"
              type="text"
              autoComplete="username"
              autoFocus
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (localError) setLocalError(null);
              }}
              placeholder="admin"
              className="hj-input"
              disabled={isSubmitting}
            />
          </div>

          <div>
            <label htmlFor="login-password" className="hj-label">
              Kata sandi
            </label>
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (localError) setLocalError(null);
              }}
              placeholder="Masukkan kata sandi"
              className="hj-input"
              disabled={isSubmitting}
            />

            <label className="mt-2.5 inline-flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showPassword}
                onChange={(e) => setShowPassword(e.target.checked)}
                className="w-5 h-5 rounded-[4px] border-1.5 border-ink accent-primary cursor-pointer"
                disabled={isSubmitting}
              />
              <span className="text-[13px] font-medium text-ink-secondary">
                Tampilkan kata sandi
              </span>
            </label>
          </div>

          {displayError && (
            <div
              role="alert"
              className="bg-danger-soft border-1.5 border-danger rounded-[8px] px-4 py-3 text-[16px] font-semibold text-danger-ink"
            >
              {displayError}
            </div>
          )}

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isSubmitting}
            loadingText="Memeriksa akun..."
          >
            Masuk
          </Button>
        </form>
      </div>

      {/* Indikator Koneksi Server Lokal & MySQL */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-[13px] font-medium text-ink-secondary">
        {healthStatus === 'connected' && (
          <>
            <span
              className="w-3 h-3 rounded-full bg-success inline-block shrink-0"
              aria-hidden="true"
            />
            <span>Terhubung ke server lokal (MySQL)</span>
          </>
        )}

        {healthStatus === 'checking' && (
          <>
            <span
              className="w-3 h-3 rounded-full bg-warning inline-block shrink-0"
              aria-hidden="true"
            />
            <span>Memeriksa koneksi ke server lokal...</span>
          </>
        )}

        {healthStatus === 'disconnected' && (
          <>
            <span
              className="w-3 h-3 rounded-full bg-danger inline-block shrink-0"
              aria-hidden="true"
            />
            <span className="text-danger font-semibold">
              Server lokal (MySQL) belum terhubung
            </span>
            <button
              type="button"
              onClick={() => void checkBackendHealth()}
              className="text-primary font-bold underline ml-1 hover:text-primary-hover"
            >
              Cek Ulang
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default Login;
