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
  ChevronDown,
  LogOut,
} from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import maskotLogo from '../assets/maskot-happy-jaya.png';

interface SidebarMenuItem {
  label: string;
  path: string;
  icon: React.ReactNode;
}

const SIDEBAR_MENUS: SidebarMenuItem[] = [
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
  const user = useAuthStore((state) => state.user);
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
      <div className="px-4 pt-5 pb-4 border-b border-slate-800">
        <div ref={accountMenuRef} className="relative">
          <button
            type="button"
            aria-expanded={isAccountMenuOpen}
            aria-haspopup="menu"
            onClick={() => setIsAccountMenuOpen((prev) => !prev)}
            className="w-full p-2 -mx-1 rounded-xl flex items-center justify-between gap-2.5 hover:bg-slate-800/80 transition-colors cursor-pointer text-left"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-white p-1 flex items-center justify-center shrink-0 shadow-sm">
                <img
                  src={maskotLogo}
                  alt="Logo Happy Jaya"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="text-[18px] font-bold tracking-tight text-white leading-tight truncate">
                HAPPY JAYA
              </div>
            </div>
            <ChevronDown
              className={[
                'w-4 h-4 text-slate-400 shrink-0 transition-transform',
                isAccountMenuOpen ? 'rotate-180' : '',
              ].join(' ')}
            />
          </button>

          {isAccountMenuOpen && (
            <div
              role="menu"
              className="absolute left-0 right-0 mt-2 z-50 rounded-xl bg-white text-slate-900 border border-slate-200 shadow-xl overflow-hidden"
            >
              <div className="px-3.5 py-2.5 border-b border-slate-100 bg-slate-50/80">
                <div className="text-[14px] font-semibold text-slate-800 truncate">
                  {user?.nama || 'Happy Jaya'}
                </div>
                <div className="text-[12px] font-medium text-slate-500 leading-tight mt-0.5">
                  {user?.role === 'ADMIN' ? 'Pemilik / Admin' : 'Kasir'}
                </div>
              </div>
              <div className="p-1.5">
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleLogout}
                  className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2.5 text-[14px] font-semibold text-red-600 hover:bg-red-50 transition-colors"
                >
                  <LogOut className="w-4 h-4 shrink-0" />
                  <span>Keluar Akun</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <nav className="p-3 pt-4 space-y-1.5 flex-1" aria-label="Menu Utama">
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
