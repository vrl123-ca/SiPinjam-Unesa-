import React from 'react';
import { CalendarSearch, FilePlus2, Sparkles } from 'lucide-react';
import type { AppSettings } from '../types';

interface HeroCoverProps {
  settings: AppSettings;
  totalRooms: number;
  availableRoomsCount: number;
  totalItemsCount: number;
  onGoToBooking: () => void;
  onGoToAvailability: () => void;
}

export const HeroCover: React.FC<HeroCoverProps> = ({
  settings,
  totalRooms,
  availableRoomsCount,
  totalItemsCount,
  onGoToBooking,
  onGoToAvailability,
}) => {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-[#0B1F3A] shadow-lg">
      {/* Dynamic Cover Background Image */}
      <img
        src={settings.coverImageUrl || '/assets/default-cover.svg'}
        alt="Cover SiPinjam Unesa"
        className="absolute inset-0 h-full w-full object-cover object-center"
      />
      {/* Institutional Navy Gradient Overlay so text remains legible over custom covers */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#07162B]/95 via-[#0B1F3A]/85 to-[#0B1F3A]/60" />

      <div className="relative z-10 flex flex-col justify-between gap-6 p-6 sm:p-8 lg:flex-row lg:items-center">
        <div className="max-w-2xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#D4AF37]/50 bg-[#0B1F3A]/70 px-3 py-1 text-xs font-semibold text-[#F3D36B] backdrop-blur-sm">
            <Sparkles className="h-3.5 w-3.5 text-[#EAB308]" />
            <span>{settings.coverCaption || 'Kampus Unesa • Layanan Sarana & Prasarana'}</span>
          </div>

          <div className="flex items-start gap-4">
            <div className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#D4AF37]/60 bg-white/10 p-2 backdrop-blur-sm sm:flex">
              <img
                src="/assets/logo-unesa.svg"
                alt="Logo Unesa"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-white sm:text-3xl">
                SiPinjam <span className="text-[#EAB308]">Unesa</span>
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-200 sm:text-base">
                Portal terpadu pengecekan jadwal ruangan, transparansi stok inventaris kampus,
                serta pengajuan peminjaman ruang dan alat secara cepat tanpa bentrok jadwal.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onGoToBooking}
              className="inline-flex items-center gap-2 rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-bold text-[#0B1F3A] shadow-md transition hover:bg-[#EAB308]"
            >
              <FilePlus2 className="h-4 w-4" />
              <span>Ajukan Peminjaman</span>
            </button>
            <button
              type="button"
              onClick={onGoToAvailability}
              className="inline-flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-sm transition hover:bg-white/20"
            >
              <CalendarSearch className="h-4 w-4 text-[#EAB308]" />
              <span>Cek Jadwal &amp; Stok</span>
            </button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3 lg:w-[360px] lg:shrink-0">
          <div className="rounded-xl border border-white/15 bg-white/10 p-3 text-center backdrop-blur-md">
            <div className="text-xl font-extrabold text-[#F3D36B] sm:text-2xl">{totalRooms}</div>
            <div className="mt-0.5 text-[11px] font-medium text-slate-200">Total Ruang</div>
          </div>
          <div className="rounded-xl border border-emerald-400/25 bg-emerald-950/40 p-3 text-center backdrop-blur-md">
            <div className="text-xl font-extrabold text-emerald-300 sm:text-2xl">
              {availableRoomsCount}
            </div>
            <div className="mt-0.5 text-[11px] font-medium text-emerald-100">Ruang Kosong</div>
          </div>
          <div className="rounded-xl border border-white/15 bg-white/10 p-3 text-center backdrop-blur-md">
            <div className="text-xl font-extrabold text-white sm:text-2xl">{totalItemsCount}</div>
            <div className="mt-0.5 text-[11px] font-medium text-slate-200">Jenis Alat</div>
          </div>
        </div>
      </div>
    </section>
  );
};
