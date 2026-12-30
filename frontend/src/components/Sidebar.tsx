import React, { useEffect, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutGrid,
  ShoppingCart,
  Package,
  Users,
  Layers,
  Truck,
  CreditCard,
  BarChart2,
  User,
  ChevronDown,
  LogOut,
} from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';

export interface SidebarMenuItem {
  label: string;
  path: string;
  icon: React.ReactNode;
}

export const SIDEBAR_MENUS: SidebarMenuItem[] = [
  { label: 'Beranda', path: '/', icon: <LayoutGrid className="w-5 h-5 shrink-0" /> },
  { label: 'Kasir', path: '/kasir', icon: <ShoppingCart className="w-5 h-5 shrink-0" /> },
  { label: 'Daftar Barang', path: '/barang', icon: <Package className="w-5 h-5 shrink-0" /> },
  { label: 'Pelanggan & Bon', path: '/pelanggan', icon: <Users className="w-5 h-5 shrink-0" /> },
  { label: 'Stok & Retur', path: '/stok', icon: <Layers className="w-5 h-5 shrink-0" /> },
  { label: 'PO & Kirim', path: '/kulakan', icon: <Truck className="w-5 h-5 shrink-0" /> },
  { label: 'Tutup Kasir', path: '/tutup-kasir', icon: <CreditCard className="w-5 h-5 shrink-0" /> },
  { label: 'Laporan', path: '/laporan', icon: <BarChart2 className="w-5 h-5 shrink-0" /> },
];

export const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const logout = useAuthStore((state) => state.logout);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!isAccountMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        accountMenuRef.current &&
        !accountMenuRef.current.contains(event.target as Node)
      ) {
        setIsAccountMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsAccountMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAccountMenuOpen]);

  const handleLogout = () => {
    setIsAccountMenuOpen(false);
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside className="w-64 shrink-0 bg-sidebar text-white min-h-screen flex flex-col select-none">
      <div className="px-4 pt-5 pb-4 border-b border-slate-800 space-y-3">
        <div>
          <div className="text-[18px] font-bold tracking-tight text-white leading-tight">
            TB Happy Jaya
          </div>
          <div className="mt-0.5 text-xs font-medium text-slate-400">
            Toko Bangunan
          </div>
        </div>

        <div ref={accountMenuRef} className="relative">
          <button
            type="button"
            aria-expanded={isAccountMenuOpen}
            aria-haspopup="menu"
            onClick={() => setIsAccountMenuOpen((prev) => !prev)}
            className="w-full min-h-[46px] px-3 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 flex items-center justify-between gap-2.5 transition-colors text-left"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-primary/20 text-blue-300 flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <span className="text-[15px] font-semibold text-white truncate">
                Happy Jaya
              </span>
            </div>
            <ChevronDown
              className={[
                'w-4 h-4 text-slate-300 shrink-0 transition-transform',
                isAccountMenuOpen ? 'rotate-180' : '',
              ].join(' ')}
            />
          </button>

          {isAccountMenuOpen && (
            <div
              role="menu"
              className="absolute left-0 right-0 mt-2 z-30 rounded-xl bg-white text-slate-900 border border-slate-200 shadow-lg p-1.5"
            >
              <button
                type="button"
                role="menuitem"
                onClick={handleLogout}
                className="w-full min-h-[44px] px-3 rounded-lg flex items-center gap-2.5 text-[15px] font-semibold text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                <span>Keluar Akun</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <nav className="p-3 space-y-1.5 flex-1" aria-label="Menu Utama">
        {SIDEBAR_MENUS.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              [
                'min-h-[48px] px-3.5 rounded-xl flex items-center gap-3 text-[15px] font-medium transition-colors',
                isActive
                  ? 'bg-primary text-white font-semibold'
                  : 'text-slate-200 hover:bg-slate-800 hover:text-white',
              ].join(' ')
            }
          >
            {item.icon}
            <span className="truncate">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  );
};
