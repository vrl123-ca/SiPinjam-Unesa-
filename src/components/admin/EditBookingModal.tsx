import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Minus, Plus, Save, ShieldAlert, X } from 'lucide-react';
import type {
  AvailabilityCheckResult,
  Booking,
  InventoryAvailability,
  RoomAvailability,
} from '../../types';
import { ApiError, apiRequest } from '../../utils/api';
import { fileToDataUrl, formatIndonesianDate } from '../../utils/format';

interface EditBookingModalProps {
  booking: Booking | null;
  rooms: RoomAvailability[];
  inventory: InventoryAvailability[];
  onClose: () => void;
  onSaved: (updated: Booking, message: string) => void;
}

export const EditBookingModal: React.FC<EditBookingModalProps> = ({
  booking,
  rooms,
  inventory,
  onClose,
  onSaved,
}) => {
  const [borrowerName, setBorrowerName] = useState('');
  const [nim, setNim] = useState('');
  const [prodi, setProdi] = useState('');
  const [className, setClassName] = useState('');
  const [phone, setPhone] = useState('');
  const [startDatetime, setStartDatetime] = useState('');
  const [endDatetime, setEndDatetime] = useState('');
  const [usageLocation, setUsageLocation] = useState('');
  const [purpose, setPurpose] = useState('');
  const [collateralType, setCollateralType] = useState<'KTP' | 'SIM' | 'KTM'>('KTM');
  const [collateralNote, setCollateralNote] = useState('');
  const [adminNote, setAdminNote] = useState('');
  const [collateralPhotoDataUrl, setCollateralPhotoDataUrl] = useState('');
  const [selectedRoomIds, setSelectedRoomIds] = useState<number[]>([]);
  const [selectedItems, setSelectedItems] = useState<Record<number, number>>({});

  const [conflictCheck, setConflictCheck] = useState<AvailabilityCheckResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [needsForceConfirm, setNeedsForceConfirm] = useState(false);

  useEffect(() => {
    if (!booking) return;
    setBorrowerName(booking.borrowerName);
    setNim(booking.nim);
    setProdi(booking.prodi);
    setClassName(booking.className);
    setPhone(booking.phone);
    setStartDatetime(booking.startDatetime);
    setEndDatetime(booking.endDatetime);
    setUsageLocation(booking.usageLocation);
    setPurpose(booking.purpose);
    setCollateralType(booking.collateralType);
    setCollateralNote(booking.collateralNote);
    setAdminNote(booking.adminNote);
    setCollateralPhotoDataUrl('');
    setSelectedRoomIds(booking.rooms.map((r) => r.roomId));
    const itemMap: Record<number, number> = {};
    for (const it of booking.items) {
      itemMap[it.itemId] = it.quantity;
    }
    setSelectedItems(itemMap);
    setError('');
    setNeedsForceConfirm(false);
  }, [booking]);

  const itemsPayload = useMemo(
    () =>
      Object.entries(selectedItems)
        .filter(([, q]) => q > 0)
        .map(([itemId, quantity]) => ({ itemId: Number(itemId), quantity })),
    [selectedItems]
  );

  useEffect(() => {
    if (!booking || !startDatetime || !endDatetime || endDatetime <= startDatetime) {
      setConflictCheck(null);
      return;
    }
    const timer = setTimeout(() => {
      apiRequest<AvailabilityCheckResult>('/api/bookings/check-availability', {
        method: 'POST',
        body: JSON.stringify({
          startDatetime,
          endDatetime,
          roomIds: selectedRoomIds,
          items: itemsPayload,
          excludeBookingId: booking.id,
        }),
      })
        .then((res) => setConflictCheck(res))
        .catch(() => setConflictCheck(null));
    }, 200);
    return () => clearTimeout(timer);
  }, [booking, startDatetime, endDatetime, selectedRoomIds, itemsPayload]);

  if (!booking) return null;

  const startDate = startDatetime.slice(0, 10);
  const startTime = startDatetime.slice(11, 16);
  const endDate = endDatetime.slice(0, 10);
  const endTime = endDatetime.slice(11, 16);

  const toggleRoom = (roomId: number) => {
    setSelectedRoomIds((prev) =>
      prev.includes(roomId) ? prev.filter((id) => id !== roomId) : [...prev, roomId]
    );
  };

  const adjustItem = (itemId: number, delta: number, maxStock: number) => {
    setSelectedItems((prev) => {
      const cur = prev[itemId] || 0;
      const next = Math.max(0, Math.min(maxStock, cur + delta));
      const copy = { ...prev };
      if (next <= 0) delete copy[itemId];
      else copy[itemId] = next;
      return copy;
    });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const url = await fileToDataUrl(file);
      setCollateralPhotoDataUrl(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat foto.');
    }
  };

  const submitSave = async (forceSaveWarning = false) => {
    setError('');
    setSaving(true);
    try {
      const res = await apiRequest<{ message: string; booking: Booking }>(
        `/api/admin/bookings/${booking.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            borrowerName,
            nim,
            prodi,
            className,
            phone,
            startDatetime,
            endDatetime,
            usageLocation,
            purpose,
            collateralType,
            collateralNote,
            adminNote,
            collateralPhotoDataUrl: collateralPhotoDataUrl || undefined,
            roomIds: selectedRoomIds,
            items: itemsPayload,
            forceSaveWarning,
          }),
        }
      );
      onSaved(res.booking, res.message);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.data.requiresConfirmation) {
        setNeedsForceConfirm(true);
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Gagal menyimpan perubahan.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 backdrop-blur-sm">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/40 bg-white shadow-2xl">
        <div className="flex items-center justify-between bg-[#0B1F3A] px-6 py-4 text-white">
          <div>
            <h2 className="text-lg font-extrabold">
              Edit Data &amp; Jadwal Peminjaman ({booking.bookingCode})
            </h2>
            <p className="text-xs text-slate-300">
              Status saat ini: <strong className="text-[#F3D36B]">{booking.status}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Jadwal */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <label className="block text-xs font-bold uppercase text-slate-700">
                Tanggal &amp; Jam Mulai Pinjam
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDatetime(`${e.target.value}T${startTime}`)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartDatetime(`${startDate}T${e.target.value}`)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
              <p className="mt-1.5 text-xs font-semibold text-[#0B1F3A]">
                Hari: {formatIndonesianDate(startDate)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
              <label className="block text-xs font-bold uppercase text-slate-700">
                Tanggal &amp; Jam Pengembalian
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDatetime(`${e.target.value}T${endTime}`)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndDatetime(`${endDate}T${e.target.value}`)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                />
              </div>
              <p className="mt-1.5 text-xs font-semibold text-[#0B1F3A]">
                Hari: {formatIndonesianDate(endDate)}
              </p>
            </div>
          </div>

          {/* Identitas Peminjam */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Peminjam</label>
              <input
                type="text"
                value={borrowerName}
                onChange={(e) => setBorrowerName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">NIM</label>
              <input
                type="text"
                value={nim}
                onChange={(e) => setNim(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Program Studi</label>
              <input
                type="text"
                value={prodi}
                onChange={(e) => setProdi(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Kelas</label>
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Nomor HP</label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Lokasi Pemakaian Alat
              </label>
              <input
                type="text"
                value={usageLocation}
                onChange={(e) => setUsageLocation(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          {/* Ruangan */}
          <div>
            <label className="mb-2 block text-xs font-bold uppercase text-slate-700">
              Pilihan Ruangan ({selectedRoomIds.length} dipilih)
            </label>
            <div className="flex flex-wrap gap-2">
              {rooms.map((r) => {
                const active = selectedRoomIds.includes(r.id);
                return (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => toggleRoom(r.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-bold transition ${
                      active
                        ? 'border-[#0B1F3A] bg-[#0B1F3A] text-[#F3D36B]'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {r.code}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Barang Inventaris */}
          <div>
            <label className="mb-2 block text-xs font-bold uppercase text-slate-700">
              Pilihan Barang Inventaris &amp; Jumlah Unit
            </label>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {inventory.map((item) => {
                const qty = selectedItems[item.id] || 0;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                      qty > 0 ? 'border-[#0B1F3A] bg-slate-50' : 'border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate font-bold text-slate-900">{item.name}</div>
                      <div className="text-[11px] text-slate-500">
                        Total stok: {item.totalStock} {item.unit}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => adjustItem(item.id, -1, item.totalStock)}
                        className="rounded border border-slate-300 p-1 hover:bg-slate-100"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-6 text-center font-bold">{qty}</span>
                      <button
                        type="button"
                        onClick={() => adjustItem(item.id, 1, item.totalStock)}
                        className="rounded border border-[#0B1F3A] bg-[#0B1F3A] p-1 text-white"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Jaminan, Keperluan & Catatan Admin */}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Jenis Jaminan</label>
              <select
                value={collateralType}
                onChange={(e) => setCollateralType(e.target.value as 'KTP' | 'SIM' | 'KTM')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="KTM">KTM</option>
                <option value="KTP">KTP</option>
                <option value="SIM">SIM</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Ganti Foto Jaminan (Opsional)
              </label>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handlePhotoChange}
                className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Keperluan Kegiatan
              </label>
              <input
                type="text"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Catatan Jaminan
              </label>
              <input
                type="text"
                value={collateralNote}
                onChange={(e) => setCollateralNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Catatan Admin Tendik</label>
            <textarea
              rows={2}
              value={adminNote}
              onChange={(e) => setAdminNote(e.target.value)}
              placeholder="Catatan penyesuaian jadwal, kondisi alat, atau arahan petugas..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {/* Live Conflict Warning */}
          {conflictCheck && !conflictCheck.valid && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-950">
              <div className="flex items-center gap-2 font-bold">
                <ShieldAlert className="h-4 w-4 text-amber-700" />
                <span>Peringatan Validasi Jadwal &amp; Stok</span>
              </div>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {conflictCheck.messages.map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              {needsForceConfirm && (
                <button
                  type="button"
                  onClick={() => submitSave(true)}
                  className="mt-2 rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                >
                  Tetap Simpan Perubahan (Abaikan Peringatan Antrean)
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitSave(false)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-[#153864] disabled:opacity-50"
          >
            <Save className="h-4 w-4 text-[#EAB308]" />
            <span>{saving ? 'Menyimpan...' : 'Simpan Perubahan'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
