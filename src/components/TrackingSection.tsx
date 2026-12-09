import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  RotateCcw,
  Search,
} from 'lucide-react';
import type { Booking } from '../types';
import { apiRequest } from '../utils/api';
import { formatRangeDisplay, statusBadgeClass } from '../utils/format';

interface TrackingSectionProps {
  myBookingCodes: string[];
}

const FLOW_STEPS = [
  'Menunggu Persetujuan',
  'Disetujui',
  'Sedang Dipinjam',
  'Selesai',
];

export const TrackingSection: React.FC<TrackingSectionProps> = ({ myBookingCodes }) => {
  const [query, setQuery] = useState('');
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Return request modal state
  const [returningBooking, setReturningBooking] = useState<Booking | null>(null);
  const [confirmNim, setConfirmNim] = useState('');
  const [returnNote, setReturnNote] = useState('');
  const [returnMsg, setReturnMsg] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);

  const loadBookings = async (searchQuery: string) => {
    setLoading(true);
    setError('');
    try {
      let url = '/api/bookings/track';
      if (searchQuery.trim()) {
        url += `?q=${encodeURIComponent(searchQuery.trim())}`;
      } else if (Array.isArray(myBookingCodes) && myBookingCodes.length > 0) {
        url += `?codes=${encodeURIComponent(myBookingCodes.join(','))}`;
      }
      const res = await apiRequest<{ bookings: Booking[] }>(url);
      setBookings(res.bookings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat status pengajuan.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBookings(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myBookingCodes.join(',')]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    loadBookings(query);
  };

  const handleSubmitReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returningBooking) return;
    setSubmittingReturn(true);
    setReturnMsg('');
    try {
      const res = await apiRequest<{ message: string; booking: Booking }>(
        `/api/bookings/${encodeURIComponent(returningBooking.bookingCode)}/request-return`,
        {
          method: 'POST',
          body: JSON.stringify({
            nim: confirmNim,
            note: returnNote,
          }),
        }
      );
      setBookings((prev) =>
        prev.map((b) => (b.id === res.booking.id ? res.booking : b))
      );
      setReturningBooking(null);
      setConfirmNim('');
      setReturnNote('');
      setReturnMsg(res.message);
    } catch (err) {
      setReturnMsg(err instanceof Error ? err.message : 'Gagal mengajukan pengembalian.');
    } finally {
      setSubmittingReturn(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <h2 className="text-lg font-extrabold text-[#0B1F3A] sm:text-xl">
              Lacak Status Pengajuan Peminjaman
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Pantau perkembangan persetujuan Tendik Sarpras dan ajukan konfirmasi pengembalian.
            </p>
          </div>

          <form onSubmit={handleSearch} className="flex w-full gap-2 md:w-auto">
            <div className="relative flex-1 md:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                placeholder="Cari Kode (SPJ-...), NIM, atau Nama..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-300 py-2 pl-9 pr-3 text-sm focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-[#0B1F3A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#153864]"
            >
              Cari
            </button>
          </form>
        </div>

        {Array.isArray(myBookingCodes) && myBookingCodes.length > 0 && query && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold">Pengajuan di perangkat ini:</span>
            {myBookingCodes.map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => {
                  setQuery(code);
                  loadBookings(code);
                }}
                className="rounded-lg border border-[#D4AF37]/50 bg-[#FEF9E7] px-2.5 py-1 font-mono font-semibold text-[#0B1F3A] hover:bg-[#D4AF37]/20"
              >
                {code}
              </button>
            ))}
          </div>
        )}
      </div>

      {returnMsg && (
        <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          {returnMsg}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Memuat data pengajuan...
        </div>
      ) : !Array.isArray(bookings) || bookings.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center">
          <p className="text-sm font-semibold text-slate-700">
            Belum ada data pengajuan yang ditemukan.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Masukkan Kode Pengajuan, NIM, atau Nama pada kolom pencarian di atas.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {bookings.map((b) => {
            const currentStepIdx = FLOW_STEPS.indexOf(b.status);
            return (
              <article
                key={b.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[#0B1F3A] px-2.5 py-1 font-mono text-xs font-bold text-[#F3D36B]">
                        {b.bookingCode}
                      </span>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${statusBadgeClass(
                          b.status
                        )}`}
                      >
                        {b.status}
                      </span>
                      {b.returnRequested && b.status === 'Sedang Dipinjam' && (
                        <span className="rounded-full bg-teal-100 px-2.5 py-0.5 text-xs font-bold text-teal-800">
                          Pengembalian Diajukan
                        </span>
                      )}
                    </div>
                    <h3 className="mt-2 text-base font-bold text-slate-900">
                      {b.borrowerName}{' '}
                      <span className="font-normal text-slate-500">
                        • NIM {b.nim} • {b.prodi} ({b.className})
                      </span>
                    </h3>
                  </div>

                  {b.status === 'Sedang Dipinjam' && !b.returnRequested && (
                    <button
                      type="button"
                      onClick={() => {
                        setReturningBooking(b);
                        setConfirmNim('');
                        setReturnNote('');
                        setReturnMsg('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] px-3.5 py-2 text-xs font-bold text-[#0B1F3A] shadow-sm hover:bg-[#EAB308]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Konfirmasi / Ajukan Pengembalian</span>
                    </button>
                  )}
                </div>

                {/* Status Stepper */}
                {b.status === 'Ditolak' ? (
                  <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900 sm:text-sm">
                    <strong>Ditolak oleh Admin / Tendik:</strong>{' '}
                    {b.adminNote || 'Pengajuan tidak dapat dipenuhi pada jadwal ini.'}
                  </div>
                ) : (
                  <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {FLOW_STEPS.map((step, idx) => {
                      const reached = currentStepIdx >= idx;
                      const isCurrent = currentStepIdx === idx;
                      return (
                        <div
                          key={step}
                          className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                            isCurrent
                              ? 'border-[#0B1F3A] bg-[#0B1F3A] text-white'
                              : reached
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-slate-50 text-slate-400'
                          }`}
                        >
                          {reached ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#EAB308]" />
                          ) : (
                            <Clock className="h-4 w-4 shrink-0" />
                          )}
                          <span className="truncate">{step}</span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="mt-4 grid gap-3 text-xs text-slate-700 sm:grid-cols-2 sm:text-sm">
                  <div className="flex items-start gap-2">
                    <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" />
                    <div>
                      <div className="font-semibold text-slate-900">Jadwal Peminjaman</div>
                      <div>{formatRangeDisplay(b.startDatetime, b.endDatetime)}</div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#0B1F3A]" />
                    <div>
                      <div className="font-semibold text-slate-900">
                        Lokasi Pakai &amp; Jaminan
                      </div>
                      <div>
                        {b.usageLocation || 'Di dalam ruangan yang dipinjam'} • Jaminan:{' '}
                        <strong>{b.collateralType}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  {b.rooms.map((r) => (
                    <span
                      key={r.roomId}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-[#0B1F3A]"
                    >
                      <Building2 className="h-3.5 w-3.5 text-[#D4AF37]" />
                      {r.code}
                    </span>
                  ))}
                  {b.items.map((it) => (
                    <span
                      key={it.itemId}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800"
                    >
                      <Package className="h-3.5 w-3.5 text-[#0B1F3A]" />
                      {it.name} ({it.quantity} {it.unit})
                    </span>
                  ))}
                </div>

                {b.adminNote && b.status !== 'Ditolak' && (
                  <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                    <strong>Catatan Petugas:</strong> {b.adminNote}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Konfirmasi Pengembalian */}
      {returningBooking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSubmitReturn}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <h3 className="text-lg font-extrabold text-[#0B1F3A]">
              Konfirmasi Pengembalian
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Pengajuan <strong className="font-mono">{returningBooking.bookingCode}</strong> —{' '}
              {returningBooking.borrowerName}
            </p>

            <div className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Verifikasi NIM Peminjam *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Masukkan NIM Anda"
                  value={confirmNim}
                  onChange={(e) => setConfirmNim(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Catatan Kondisi Pengembalian (Opsional)
                </label>
                <textarea
                  rows={3}
                  placeholder="Contoh: Semua alat lengkap dan kunci sudah diletakkan di loket Sarpras."
                  value={returnNote}
                  onChange={(e) => setReturnNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>
            </div>

            {returnMsg && (
              <div className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {returnMsg}
              </div>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReturningBooking(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submittingReturn}
                className="rounded-xl bg-[#0B1F3A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#153864] disabled:opacity-50"
              >
                {submittingReturn ? 'Mengirim...' : 'Kirim Konfirmasi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
