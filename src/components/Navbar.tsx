import React from 'react';
import {
  Building2,
  ClipboardCheck,
  Download,
  FilePlus2,
  LogOut,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type { AdminUser } from '../types';

export type BorrowerTab = 'availability' | 'booking' | 'tracking';

interface NavbarProps {
  activeMode: 'borrower' | 'admin';
  borrowerTab: BorrowerTab;
  onSelectBorrowerTab: (tab: BorrowerTab) => void;
  onSwitchToAdmin: () => void;
  onSwitchToBorrower: () => void;
  adminUser: AdminUser | null;
  onOpenAdminLogin: () => void;
  onAdminLogout: () => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeMode,
  borrowerTab,
  onSelectBorrowerTab,
  onSwitchToAdmin,
  onSwitchToBorrower,
  adminUser,
  onOpenAdminLogin,
  onAdminLogout,
  canInstallPwa,
  onInstallPwa,
}) => {
  return (
    <header className="sticky top-0 z-40 border-b border-[#D4AF37]/30 bg-[#0B1F3A] text-white shadow-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand Identity */}
        <button
          type="button"
          onClick={() => {
            onSwitchToBorrower();
            onSelectBorrowerTab('availability');
          }}
          className="flex items-center gap-3 text-left transition-opacity hover:opacity-90"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 p-1 ring-1 ring-[#D4AF37]/60">
            <img
              src="/assets/logo-unesa.svg"
              alt="Logo Unesa"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-bold tracking-tight text-white sm:text-lg">
                SiPinjam <span className="text-[#EAB308]">Unesa</span>
              </span>
              <span className="hidden rounded-full border border-[#D4AF37]/40 bg-[#D4AF37]/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F3D36B] sm:inline-block">
                Sarpras Kampus
              </span>
            </div>
            <p className="text-xs text-slate-300">
              Peminjaman Ruang &amp; Inventaris Kampus
            </p>
          </div>
        </button>

        {/* Center Nav (Borrower tabs when in borrower mode) */}
        {activeMode === 'borrower' && (
          <nav className="order-3 flex w-full items-center gap-1 overflow-x-auto border-t border-white/10 pt-2 md:order-2 md:w-auto md:border-0 md:pt-0">
            <button
              type="button"
              onClick={() => onSelectBorrowerTab('availability')}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                borrowerTab === 'availability'
                  ? 'bg-[#D4AF37] text-[#0B1F3A] shadow-sm font-semibold'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Building2 className="h-4 w-4" />
              <span>Jadwal &amp; Stok</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectBorrowerTab('booking')}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                borrowerTab === 'booking'
                  ? 'bg-[#D4AF37] text-[#0B1F3A] shadow-sm font-semibold'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Ajukan Peminjaman</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectBorrowerTab('tracking')}
              className={`flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                borrowerTab === 'tracking'
                  ? 'bg-[#D4AF37] text-[#0B1F3A] shadow-sm font-semibold'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>Lacak Status</span>
            </button>
          </nav>
        )}

        {/* Right Actions */}
        <div className="order-2 flex items-center gap-2 md:order-3">
          {canInstallPwa && (
            <button
              type="button"
              onClick={onInstallPwa}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/60 bg-[#D4AF37]/15 px-3 py-1.5 text-xs font-semibold text-[#F3D36B] transition hover:bg-[#D4AF37] hover:text-[#0B1F3A]"
              title="Install SiPinjam Unesa ke perangkat Anda"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Install Aplikasi</span>
              <span className="sm:hidden">Install</span>
            </button>
          )}

          {adminUser ? (
            <div className="flex items-center gap-2">
              {activeMode === 'borrower' ? (
                <button
                  type="button"
                  onClick={onSwitchToAdmin}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] shadow-sm transition hover:bg-[#EAB308] sm:text-sm"
                >
                  <ShieldCheck className="h-4 w-4" />
                  <span>Panel Admin</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onSwitchToBorrower}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-white/20 sm:text-sm"
                >
                  <Building2 className="h-4 w-4" />
                  <span>Lihat Sisi Peminjam</span>
                </button>
              )}

              <div className="hidden items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1 text-xs text-slate-200 lg:flex">
                <UserCheck className="h-3.5 w-3.5 text-[#EAB308]" />
                <span className="max-w-[140px] truncate font-medium">{adminUser.staffName}</span>
              </div>

              <button
                type="button"
                onClick={onAdminLogout}
                className="inline-flex items-center gap-1 rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1.5 text-xs font-medium text-rose-200 transition hover:bg-rose-500/30"
                title="Keluar dari akun Admin Tendik"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Keluar</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/70 bg-[#123159] px-3 py-1.5 text-xs font-semibold text-[#F3D36B] shadow-sm transition hover:bg-[#D4AF37] hover:text-[#0B1F3A] sm:text-sm"
            >
              <ShieldCheck className="h-4 w-4" />
              <span>Login Admin / Tendik</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
