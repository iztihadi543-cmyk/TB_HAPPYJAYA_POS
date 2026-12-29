import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutGrid,
  ShoppingCart,
  Package,
  Users,
  Layers,
  Truck,
  Send,
  CreditCard,
  BarChart2,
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
  { label: 'Kulakan PO', path: '/kulakan', icon: <Truck className="w-5 h-5 shrink-0" /> },
  { label: 'Pengiriman', path: '/pengiriman', icon: <Send className="w-5 h-5 shrink-0" /> },
  { label: 'Tutup Kasir', path: '/tutup-kasir', icon: <CreditCard className="w-5 h-5 shrink-0" /> },
  { label: 'Laporan', path: '/laporan', icon: <BarChart2 className="w-5 h-5 shrink-0" /> },
];

export const Sidebar: React.FC = () => {
  const { user, logout } = useAuthStore();

  return (
    <aside className="w-[240px] shrink-0 bg-sidebar text-white min-h-screen flex flex-col justify-between select-none">
      <div>
        <div className="px-5 pt-6 pb-5 border-b border-slate-800">
          <div className="text-[20px] font-extrabold tracking-tight text-white leading-tight">
            TB HAPPY JAYA
          </div>
          <div className="mt-0.5 text-[16px] font-medium text-slate-400">
            Toko Bangunan
          </div>
        </div>

        <nav className="p-3 space-y-1.5" aria-label="Menu Utama">
          {SIDEBAR_MENUS.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                [
                  'h-[52px] px-4 rounded-[8px] flex items-center gap-3.5 text-[16px] font-semibold transition-colors',
                  isActive
                    ? 'bg-primary text-white font-bold'
                    : 'text-slate-200 hover:bg-slate-800 hover:text-white',
                ].join(' ')
              }
            >
              {item.icon}
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="p-3 border-t border-slate-800">
        {user && (
          <div className="px-3 pb-2.5 text-[16px] font-medium text-slate-300 truncate">
            {user.nama}
          </div>
        )}
        <button
          type="button"
          onClick={logout}
          className="w-full h-[48px] px-4 rounded-[8px] flex items-center gap-3 text-[16px] font-bold text-red-300 border-1.5 border-slate-700 hover:bg-slate-800 hover:text-red-200 transition-colors"
        >
          <LogOut className="w-5 h-5 shrink-0" />
          <span>Keluar Akun</span>
        </button>
      </div>
    </aside>
  );
};
