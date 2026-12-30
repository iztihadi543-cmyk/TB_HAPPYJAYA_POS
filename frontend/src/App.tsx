import React, { useEffect } from 'react';
import { HashRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AppLayout } from './components/AppLayout';
import { useAuthStore } from './stores/useAuthStore';
import { useShiftStore } from './stores/useShiftStore';
import Login from './pages/Login';
import OpenShift from './pages/OpenShift';
import Dashboard from './pages/Dashboard';
import Pos from './pages/Pos';
import Products from './pages/Products';
import Customers from './pages/Customers';
import Inventory from './pages/Inventory';
import Purchases from './pages/Purchases';
import Shift from './pages/Shift';
import Reports from './pages/Reports';

/**
 * Guard Autentikasi:
 * Jika belum masuk (tidak ada token JWT valid), arahkan otomatis ke `/login`.
 */
const RequireAuth: React.FC = () => {
  const location = useLocation();
  const { isAuthenticated, isInitializing } = useAuthStore();

  if (isInitializing) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="bg-surface border-1.5 border-line rounded-[8px] px-8 py-6 text-[18px] font-bold text-ink">
          Memeriksa sesi masuk...
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  return <Outlet />;
};

/**
 * Guard Shift Aktif untuk layar Kasir (`/kasir`):
 * Jika sudah login tetapi shift belum dibuka, arahkan mulus ke `/buka-shift` (`09`).
 */
const RequireActiveShift: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { activeShift, hasCheckedShift, isLoading, fetchActiveShift } = useShiftStore();

  useEffect(() => {
    if (!hasCheckedShift && !isLoading) {
      void fetchActiveShift();
    }
  }, [hasCheckedShift, isLoading, fetchActiveShift]);

  if (!hasCheckedShift) {
    return (
      <div className="flex-1 flex items-center justify-center p-6 bg-canvas">
        <div className="bg-surface border-1.5 border-line rounded-[8px] px-8 py-6 text-[18px] font-bold text-ink">
          Memeriksa status shift kasir...
        </div>
      </div>
    );
  }

  if (!activeShift) {
    return <Navigate to="/buka-shift" state={{ from: '/kasir' }} replace />;
  }

  return <>{children}</>;
};

export const App: React.FC = () => {
  const { checkSession } = useAuthStore();

  useEffect(() => {
    void checkSession();
  }, [checkSession]);

  return (
    <HashRouter>
      <Routes>
        {/* Halaman Publik: Login (08) */}
        <Route path="/login" element={<Login />} />

        {/* Rute Terproteksi: Wajib Login */}
        <Route element={<RequireAuth />}>
          {/* Layar Buka Shift (09) layar penuh sesuai desain */}
          <Route path="/buka-shift" element={<OpenShift />} />

          {/* Seluruh 8 Menu Utama terbungkus Sidebar */}
          <Route element={<AppLayout />}>
            <Route path="/" element={<Dashboard />} />
            <Route
              path="/kasir"
              element={
                <RequireActiveShift>
                  <Pos />
                </RequireActiveShift>
              }
            />
            <Route path="/barang" element={<Products />} />
            <Route path="/pelanggan" element={<Customers />} />
            <Route path="/stok" element={<Inventory />} />
            <Route path="/kulakan" element={<Purchases />} />
            <Route
              path="/pengiriman"
              element={<Navigate to="/kulakan?tab=pengiriman" replace />}
            />
            <Route path="/tutup-kasir" element={<Shift />} />
            <Route path="/laporan" element={<Reports />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Route>
      </Routes>
    </HashRouter>
  );
};

export default App;
