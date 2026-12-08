import React, { useState } from 'react';
import { Info, KeyRound, ShieldCheck, UserCheck, X } from 'lucide-react';
import type { AdminUser } from '../types';
import { apiRequest } from '../utils/api';

interface AdminLoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onLoginSuccess: (user: AdminUser) => void;
}

export const AdminLoginModal: React.FC<AdminLoginModalProps> = ({
  isOpen,
  onClose,
  onLoginSuccess,
}) => {
  const [staffName, setStaffName] = useState('');
  const [staffNip, setStaffNip] = useState('');
  const [staffUnit, setStaffUnit] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiRequest<{ user: AdminUser }>('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({
          staffName,
          staffNip,
          staffUnit,
          password,
        }),
      });
      onLoginSuccess(res.user);
      setPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk ke panel Admin.');
    } finally {
      setLoading(false);
    }
  };

  const fillDemoIdentity = () => {
    setStaffName('Budi Hartono, S.Kom.');
    setStaffNip('198804152015041002');
    setStaffUnit('Tendik Sarpras Kampus Unesa Magetan');
    setPassword('UNESA5MAGETAN');
    setError('');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between bg-[#0B1F3A] px-6 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4AF37] text-[#0B1F3A]">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold">Login Admin / Tendik Sarpras</h2>
              <p className="text-xs text-slate-300">Otoritas Pengelola SiPinjam Unesa</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Tutup modal login"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-6">
          {/* Demo Info Box */}
          <div className="rounded-xl border border-[#D4AF37]/50 bg-[#FEF9E7] p-3.5 text-xs text-slate-800">
            <div className="flex items-start gap-2">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" />
              <div className="space-y-1">
                <p className="font-bold text-[#0B1F3A]">Info Kredensial Demo Pengujian Lokal</p>
                <p>
                  Isi identitas petugas tendik Anda dan masukkan kata sandi:{' '}
                  <code className="rounded bg-[#0B1F3A] px-1.5 py-0.5 font-mono font-bold text-[#F3D36B]">
                    UNESA5MAGETAN
                  </code>
                </p>
                <button
                  type="button"
                  onClick={fillDemoIdentity}
                  className="mt-1 inline-flex items-center gap-1 font-semibold text-[#0B1F3A] underline hover:text-[#153864]"
                >
                  Isi Otomatis Data Contoh Petugas
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nama Petugas *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Budi Hartono, S.Kom."
              value={staffName}
              onChange={(e) => setStaffName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              NIP / ID Tendik *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: 198804152015041002"
              value={staffNip}
              onChange={(e) => setStaffNip(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Unit / Jabatan Sarpras *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Staf Sarpras Kampus Unesa Magetan"
              value={staffUnit}
              onChange={(e) => setStaffUnit(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1 text-xs font-semibold text-slate-700">
              <KeyRound className="h-3.5 w-3.5 text-[#0B1F3A]" />
              <span>Kata Sandi *</span>
            </label>
            <input
              type="password"
              required
              placeholder="Masukkan kata sandi Admin Tendik"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#153864] disabled:opacity-50"
            >
              <UserCheck className="h-4 w-4 text-[#EAB308]" />
              <span>{loading ? 'Memverifikasi...' : 'Masuk ke Panel Admin'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
