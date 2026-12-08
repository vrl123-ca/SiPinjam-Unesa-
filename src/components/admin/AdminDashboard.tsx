import React, { useEffect, useState } from 'react';
import {
  Building2,
  Calendar,
  Check,
  CheckCheck,
  ClipboardList,
  Database,
  Edit3,
  Eye,
  HandHelping,
  Image as ImageIcon,
  Lock,
  MapPin,
  Package,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AdminUser,
  AppSettings,
  Booking,
  InventoryAvailability,
  RoomAvailability,
} from '../../types';
import { apiRequest } from '../../utils/api';
import { formatRangeDisplay, statusBadgeClass } from '../../utils/format';
import { CoverManager } from './CoverManager';
import { EditBookingModal } from './EditBookingModal';
import { LockManager } from './LockManager';
import { MasterDataManager } from './MasterDataManager';

type AdminTab = 'bookings' | 'locks' | 'master' | 'cover';

interface AdminDashboardProps {
  adminUser: AdminUser;
  settings: AppSettings;
  onSettingsUpdated: (settings: AppSettings) => void;
  onDataChanged: () => void;
}

interface OverviewStats {
  pendingCount: number;
  approvedCount: number;
  activeLoanCount: number;
  returnRequestedCount: number;
  completedCount: number;
  rejectedCount: number;
  manualLocksCount: number;
  lockedRoomsNow: number;
  totalRooms: number;
}

const STATUS_FILTERS = [
  'Semua',
  'Menunggu Persetujuan',
  'Disetujui',
  'Sedang Dipinjam',
  'Selesai',
  'Ditolak',
];

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminUser,
  settings,
  onSettingsUpdated,
  onDataChanged,
}) => {
  const [tab, setTab] = useState<AdminTab>('bookings');
  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [rooms, setRooms] = useState<RoomAvailability[]>([]);
  const [inventory, setInventory] = useState<InventoryAvailability[]>([]);

  const [statusFilter, setStatusFilter] = useState('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [editingBooking, setEditingBooking] = useState<Booking | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ title: string; url: string } | null>(null);
  const [rejectModal, setRejectModal] = useState<{ booking: Booking; note: string } | null>(null);

  const loadAllAdminData = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'Semua') qs.set('status', statusFilter);
      if (searchQuery.trim()) qs.set('q', searchQuery.trim());

      const [ov, bk, rm, inv] = await Promise.all([
        apiRequest<{ stats: OverviewStats }>('/api/admin/overview'),
        apiRequest<{ bookings: Booking[] }>(`/api/admin/bookings?${qs.toString()}`),
        apiRequest<{ rooms: RoomAvailability[] }>('/api/admin/rooms'),
        apiRequest<{ items: InventoryAvailability[] }>('/api/admin/inventory'),
      ]);
      setStats(ov.stats);
      setBookings(bk.bookings);
      setRooms(rm.rooms);
      setInventory(inv.items);
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data admin.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllAdminData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  const handleStatusAction = async (
    bookingId: number,
    action: 'approve' | 'reject' | 'handover' | 'complete',
    adminNote = ''
  ) => {
    setToast(null);
    try {
      const res = await apiRequest<{ message: string; booking: Booking }>(
        `/api/admin/bookings/${bookingId}/status`,
        {
          method: 'POST',
          body: JSON.stringify({ action, adminNote }),
        }
      );
      setToast({ type: 'ok', text: res.message });
      setRejectModal(null);
      await loadAllAdminData();
      onDataChanged();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui status pengajuan.',
      });
    }
  };

  const handleDeleteBooking = async (b: Booking) => {
    if (!window.confirm(`Hapus pengajuan ${b.bookingCode} (${b.borrowerName})?`)) return;
    setToast(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/bookings/${b.id}`, {
        method: 'DELETE',
      });
      setToast({ type: 'ok', text: res.message });
      await loadAllAdminData();
      onDataChanged();
    } catch (err) {
      setToast({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghapus data peminjaman.',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Admin Header Banner */}
      <div className="rounded-2xl border border-[#D4AF37]/40 bg-[#0B1F3A] p-5 text-white shadow-md sm:p-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-[#F3D36B]">
              Panel Kendali Admin / Tendik Sarpras
            </div>
            <h1 className="mt-1 text-xl font-extrabold sm:text-2xl">
              Selamat Bertugas, {adminUser.staffName}
            </h1>
            <p className="mt-0.5 text-xs text-slate-300">
              NIP/ID: {adminUser.staffNip} • {adminUser.staffUnit}
            </p>
          </div>

          {stats && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl bg-white/10 px-3.5 py-2 text-center">
                <div className="text-lg font-extrabold text-amber-300">{stats.pendingCount}</div>
                <div className="text-[11px] text-slate-200">Menunggu</div>
              </div>
              <div className="rounded-xl bg-white/10 px-3.5 py-2 text-center">
                <div className="text-lg font-extrabold text-sky-300">{stats.approvedCount}</div>
                <div className="text-[11px] text-slate-200">Disetujui</div>
              </div>
              <div className="rounded-xl bg-white/10 px-3.5 py-2 text-center">
                <div className="text-lg font-extrabold text-indigo-300">
                  {stats.activeLoanCount}
                </div>
                <div className="text-[11px] text-slate-200">Dipinjam</div>
              </div>
              <div className="rounded-xl bg-white/10 px-3.5 py-2 text-center">
                <div className="text-lg font-extrabold text-emerald-300">
                  {stats.returnRequestedCount}
                </div>
                <div className="text-[11px] text-slate-200">Ajuan Kembali</div>
              </div>
            </div>
          )}
        </div>

        {/* Admin Sub-tabs */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-white/15 pt-4">
          <button
            type="button"
            onClick={() => setTab('bookings')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'bookings'
                ? 'bg-[#D4AF37] text-[#0B1F3A]'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Pengajuan Peminjaman</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('locks')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'locks'
                ? 'bg-[#D4AF37] text-[#0B1F3A]'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <Lock className="h-4 w-4" />
            <span>Kunci &amp; Buka Kunci</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('master')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'master'
                ? 'bg-[#D4AF37] text-[#0B1F3A]'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <Database className="h-4 w-4" />
            <span>Master Ruang &amp; Stok</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('cover')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition sm:text-sm ${
              tab === 'cover'
                ? 'bg-[#D4AF37] text-[#0B1F3A]'
                : 'bg-white/10 text-slate-200 hover:bg-white/20'
            }`}
          >
            <ImageIcon className="h-4 w-4" />
            <span>Edit Cover Aplikasi</span>
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
            toast.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="ml-3 opacity-70 hover:opacity-100">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {tab === 'bookings' && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center">
            <div className="flex flex-wrap gap-1.5">
              {STATUS_FILTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    statusFilter === s
                      ? 'bg-[#0B1F3A] text-[#F3D36B]'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                loadAllAdminData();
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="search"
                  placeholder="Cari kode, nama, NIM, prodi..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 py-1.5 pl-9 pr-3 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="rounded-xl bg-[#0B1F3A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#153864]"
              >
                Filter
              </button>
            </form>
          </div>

          {/* Bookings List */}
          {loading ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Memuat daftar pengajuan...
            </div>
          ) : bookings.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
              Belum ada pengajuan peminjaman pada filter ini.
            </div>
          ) : (
            <div className="space-y-4">
              {bookings.map((b) => (
                <div
                  key={b.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 lg:flex-row lg:items-start">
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
                            Peminjam Mengajukan Pengembalian
                          </span>
                        )}
                      </div>
                      <h3 className="mt-2 text-base font-extrabold text-slate-900">
                        {b.borrowerName}{' '}
                        <span className="text-sm font-normal text-slate-600">
                          • NIM {b.nim} • {b.prodi} ({b.className}) • HP: {b.phone}
                        </span>
                      </h3>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingBooking(b)}
                        className="inline-flex items-center gap-1 rounded-xl border border-[#0B1F3A]/30 bg-slate-50 px-3 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-slate-100"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit Data / Jadwal</span>
                      </button>

                      {b.status === 'Menunggu Persetujuan' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStatusAction(b.id, 'approve')}
                            className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Setujui</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectModal({ booking: b, note: '' })}
                            className="inline-flex items-center gap-1 rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-700"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            <span>Tolak</span>
                          </button>
                        </>
                      )}

                      {b.status === 'Disetujui' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStatusAction(b.id, 'handover')}
                            className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700"
                          >
                            <HandHelping className="h-3.5 w-3.5" />
                            <span>Serah-Terima (Mulai Dipinjam)</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setRejectModal({ booking: b, note: '' })}
                            className="inline-flex items-center gap-1 rounded-xl border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700 hover:bg-rose-50"
                          >
                            <span>Batalkan / Tolak</span>
                          </button>
                        </>
                      )}

                      {b.status === 'Sedang Dipinjam' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleStatusAction(
                              b.id,
                              'complete',
                              'Barang/ruangan kembali lengkap dan jaminan telah dikembalikan.'
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-800"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          <span>Selesaikan Pengembalian</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => handleDeleteBooking(b)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
                        title="Hapus pengajuan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Detail Grid */}
                  <div className="mt-4 grid gap-4 text-xs text-slate-700 md:grid-cols-3 sm:text-sm">
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-[#0B1F3A]">
                        <Calendar className="h-4 w-4 text-[#D4AF37]" />
                        <span>Jadwal Peminjaman</span>
                      </div>
                      <p>{formatRangeDisplay(b.startDatetime, b.endDatetime)}</p>
                      {b.purpose && (
                        <p className="text-xs text-slate-500">Keperluan: {b.purpose}</p>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-[#0B1F3A]">
                        <MapPin className="h-4 w-4 text-[#D4AF37]" />
                        <span>Lokasi Pemakaian &amp; Ruang/Alat</span>
                      </div>
                      <p className="text-xs">
                        Lokasi alat: <strong>{b.usageLocation || '-'}</strong>
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {b.rooms.map((r) => (
                          <span
                            key={r.roomId}
                            className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-[#0B1F3A]"
                          >
                            <Building2 className="h-3 w-3" />
                            {r.code}
                          </span>
                        ))}
                        {b.items.map((it) => (
                          <span
                            key={it.itemId}
                            className="inline-flex items-center gap-1 rounded bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900"
                          >
                            <Package className="h-3 w-3" />
                            {it.name} ({it.quantity} {it.unit})
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <div className="text-xs">
                        <div className="font-bold text-[#0B1F3A]">
                          Jaminan: {b.collateralType}
                        </div>
                        {b.collateralNote && (
                          <div className="mt-0.5 text-slate-600">{b.collateralNote}</div>
                        )}
                        {b.returnRequested && b.returnRequestNote && (
                          <div className="mt-1 font-medium text-teal-800">
                            Ajuan Kembali: {b.returnRequestNote}
                          </div>
                        )}
                      </div>
                      {b.collateralPhotoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPhoto({
                              title: `Foto ${b.collateralType} — ${b.borrowerName} (${b.bookingCode})`,
                              url: b.collateralPhotoUrl,
                            })
                          }
                          className="group relative h-14 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-300 bg-white"
                          title="Klik untuk memperbesar foto jaminan"
                        >
                          <img
                            src={b.collateralPhotoUrl}
                            alt={`Foto ${b.collateralType}`}
                            className="h-full w-full object-cover"
                          />
                          <div className="absolute inset-0 flex items-center justify-center bg-slate-900/40 opacity-0 transition group-hover:opacity-100">
                            <Eye className="h-4 w-4 text-white" />
                          </div>
                        </button>
                      )}
                    </div>
                  </div>

                  {b.adminNote && (
                    <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      <strong>Catatan Admin:</strong> {b.adminNote}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'locks' && <LockManager onDataChanged={onDataChanged} />}

      {tab === 'master' && (
        <MasterDataManager
          onDataChanged={() => {
            loadAllAdminData();
            onDataChanged();
          }}
        />
      )}

      {tab === 'cover' && (
        <CoverManager settings={settings} onSettingsUpdated={onSettingsUpdated} />
      )}

      {/* Edit Booking Modal */}
      <EditBookingModal
        booking={editingBooking}
        rooms={rooms}
        inventory={inventory}
        onClose={() => setEditingBooking(null)}
        onSaved={(_updated, msg) => {
          setToast({ type: 'ok', text: msg });
          loadAllAdminData();
          onDataChanged();
        }}
      />

      {/* Reject Reason Modal */}
      {rejectModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-extrabold text-[#0B1F3A]">
              Tolak Pengajuan {rejectModal.booking.bookingCode}
            </h3>
            <p className="mt-1 text-xs text-slate-600">
              Tuliskan alasan penolakan agar peminjam dapat melihat informasinya.
            </p>
            <textarea
              rows={3}
              placeholder="Contoh: Ruang dipakai kegiatan mendadak fakultas, silakan pilih ruang MG1.03.07."
              value={rejectModal.note}
              onChange={(e) => setRejectModal({ ...rejectModal, note: e.target.value })}
              className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModal(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() =>
                  handleStatusAction(rejectModal.booking.id, 'reject', rejectModal.note)
                }
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-bold text-white hover:bg-rose-700"
              >
                Tolak Pengajuan
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Collateral Photo Lightbox */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-4 backdrop-blur-sm"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-[#0B1F3A] px-5 py-3 text-white">
              <span className="text-sm font-bold">{previewPhoto.title}</span>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="rounded p-1 hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="bg-slate-100 p-4">
              <img
                src={previewPhoto.url}
                alt={previewPhoto.title}
                className="mx-auto max-h-[70vh] rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
