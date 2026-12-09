import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  ImagePlus,
  MapPin,
  Minus,
  Package,
  Plus,
  Send,
  ShieldAlert,
  Trash2,
  User,
} from 'lucide-react';
import type {
  AvailabilityCheckResult,
  Booking,
  InventoryAvailability,
  RoomAvailability,
} from '../types';
import { ApiError, apiRequest } from '../utils/api';
import {
  fileToDataUrl,
  formatIndonesianDate,
  formatRangeDisplay,
} from '../utils/format';

interface BookingFormProps {
  startDatetime: string;
  endDatetime: string;
  onChangeSchedule: (startDatetime: string, endDatetime: string) => void;
  rooms: RoomAvailability[];
  inventory: InventoryAvailability[];
  selectedRoomIds: number[];
  onChangeSelectedRoomIds: (ids: number[]) => void;
  selectedItems: Record<number, number>;
  onChangeSelectedItems: (items: Record<number, number>) => void;
  onBookingCreated: (booking: Booking) => void;
  onGoToTracking: () => void;
}

export const BookingForm: React.FC<BookingFormProps> = ({
  startDatetime,
  endDatetime,
  onChangeSchedule,
  rooms,
  inventory,
  selectedRoomIds,
  onChangeSelectedRoomIds,
  selectedItems,
  onChangeSelectedItems,
  onBookingCreated,
  onGoToTracking,
}) => {
  const [borrowerName, setBorrowerName] = useState('');
  const [nim, setNim] = useState('');
  const [prodi, setProdi] = useState('');
  const [className, setClassName] = useState('');
  const [phone, setPhone] = useState('');
  const [usageLocation, setUsageLocation] = useState('');
  const [purpose, setPurpose] = useState('');
  const [collateralType, setCollateralType] = useState<'KTP' | 'SIM' | 'KTM'>('KTM');
  const [collateralPhotoDataUrl, setCollateralPhotoDataUrl] = useState('');
  const [collateralPhotoName, setCollateralPhotoName] = useState('');
  const [collateralNote, setCollateralNote] = useState('');

  const [availabilityCheck, setAvailabilityCheck] = useState<AvailabilityCheckResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdBooking, setCreatedBooking] = useState<Booking | null>(null);
  const [itemSearch, setItemSearch] = useState('');

  const startDate = startDatetime.slice(0, 10);
  const startTime = startDatetime.slice(11, 16);
  const endDate = endDatetime.slice(0, 10);
  const endTime = endDatetime.slice(11, 16);

  const chosenItemsList = useMemo(
    () =>
      Object.entries(selectedItems)
        .filter(([, qty]) => qty > 0)
        .map(([itemId, quantity]) => ({ itemId: Number(itemId), quantity })),
    [selectedItems]
  );

  // Real-time conflict & stock check whenever schedule, rooms, or items change
  useEffect(() => {
    if (!startDatetime || !endDatetime || endDatetime <= startDatetime) {
      setAvailabilityCheck(null);
      return;
    }
    if ((!Array.isArray(selectedRoomIds) || selectedRoomIds.length === 0) && (!Array.isArray(chosenItemsList) || chosenItemsList.length === 0)) {
      setAvailabilityCheck(null);
      return;
    }

    const timer = setTimeout(() => {
      apiRequest<AvailabilityCheckResult>('/api/bookings/check-availability', {
        method: 'POST',
        body: JSON.stringify({
          startDatetime,
          endDatetime,
          roomIds: selectedRoomIds,
          items: chosenItemsList,
        }),
      })
        .then((res) => setAvailabilityCheck(res))
        .catch(() => setAvailabilityCheck(null));
    }, 200);

    return () => clearTimeout(timer);
  }, [startDatetime, endDatetime, selectedRoomIds, chosenItemsList]);

  const toggleRoom = (room: RoomAvailability) => {
    const isSelected = selectedRoomIds.includes(room.id);
    if (isSelected) {
      onChangeSelectedRoomIds(selectedRoomIds.filter((id) => id !== room.id));
    } else {
      if (!room.isAvailableForRange) return;
      onChangeSelectedRoomIds([...selectedRoomIds, room.id]);
    }
  };

  const updateItemQty = (item: InventoryAvailability, delta: number) => {
    const current = selectedItems[item.id] || 0;
    const next = Math.max(0, Math.min(item.availableStock, current + delta));
    const updated = { ...selectedItems };
    if (next <= 0) {
      delete updated[item.id];
    } else {
      updated[item.id] = next;
    }
    onChangeSelectedItems(updated);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('Foto jaminan harus berformat JPG, PNG, atau WebP.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg('Ukuran foto jaminan maksimal 5 MB.');
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      setCollateralPhotoDataUrl(dataUrl);
      setCollateralPhotoName(file.name);
      setErrorMsg('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat pratinjau foto.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (endDatetime <= startDatetime) {
      setErrorMsg('Tanggal & jam pengembalian harus lebih akhir daripada waktu mulai pinjam.');
      return;
    }
    if ((!Array.isArray(selectedRoomIds) || selectedRoomIds.length === 0) && (!Array.isArray(chosenItemsList) || chosenItemsList.length === 0)) {
      setErrorMsg('Pilih minimal satu ruangan atau satu barang inventaris yang ingin dipinjam.');
      return;
    }
    if (Array.isArray(chosenItemsList) && chosenItemsList.length > 0 && !usegeLocation.trim()) {
      setErrorMsg('Lokasi pemakaian alat wajib diisi jika meminjam barang inventaris.');
      return;
    }
    if (!collateralPhotoDataUrl) {
      setErrorMsg('Foto kartu jaminan (KTP/SIM/KTM) wajib diunggah.');
      return;
    }
    if (availabilityCheck && !availabilityCheck.valid) {
      setErrorMsg(availabilityCheck.messages[0] || 'Terdapat bentrok jadwal atau kekurangan stok.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string; booking: Booking }>('/api/bookings', {
        method: 'POST',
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
          collateralPhotoDataUrl,
          collateralNote,
          roomIds: selectedRoomIds,
          items: chosenItemsList,
        }),
      });

      setCreatedBooking(res.booking);
      onBookingCreated(res.booking);

      // Reset form selections while keeping personal identity convenient or clear
      onChangeSelectedRoomIds([]);
      onChangeSelectedItems({});
      setCollateralPhotoDataUrl('');
      setCollateralPhotoName('');
      setCollateralNote('');
      setPurpose('');
      setUsageLocation('');
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('Terjadi kesalahan saat mengirim pengajuan peminjaman.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const filteredInventory = inventory.filter((it) =>
    it.name.toLowerCase().includes(itemSearch.trim().toLowerCase()) ||
    it.category.toLowerCase().includes(itemSearch.trim().toLowerCase())
  ); 

  if (createdBooking) {
    return (
      <div className="mx-auto max-w-2xl rounded-2xl border border-emerald-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-8 w-8" />
          </div>
          <h2 className="mt-4 text-xl font-extrabold text-[#0B1F3A]">
            Pengajuan Peminjaman Berhasil Dikirim!
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Simpan kode pengajuan berikut untuk memantau status persetujuan Admin Tendik Sarpras.
          </p>

          <div className="mt-5 w-full rounded-xl border-2 border-dashed border-[#D4AF37] bg-[#FEF9E7] px-5 py-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-600">
              Kode Pengajuan Anda
            </div>
            <div className="mt-1 font-mono text-2xl font-extrabold tracking-wide text-[#0B1F3A]">
              {createdBooking.bookingCode}
            </div>
            <div className="mt-1 text-xs font-medium text-slate-700">
              Status Saat Ini:{' '}
              <span className="rounded-full bg-amber-200 px-2 py-0.5 font-bold text-amber-900">
                {createdBooking.status}
              </span>
            </div>
          </div>

          <div className="mt-5 w-full space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-xs text-slate-700 sm:text-sm">
            <div>
              <span className="font-semibold">Peminjam:</span> {createdBooking.borrowerName} ({createdBooking.nim}) — {createdBooking.prodi} ({createdBooking.className})
            </div>
            <div>
              <span className="font-semibold">Jadwal:</span>{' '}
              {formatRangeDisplay(createdBooking.startDatetime, createdBooking.endDatetime)}
            </div>
            {Array.isArray(createdBooking.rooms) && createdBooking.rooms.length > 0 && (
              <div>
                <span className="font-semibold">Ruangan:</span>{' '}
                {createdBooking.rooms.map((r) => r.code).join(', ')}
              </div>
            )}
            {Array.isArray(createdBooking.items) && createdBooking.items.length > 0 && (
              <div>
                <span className="font-semibold">Inventaris:</span>{' '}
                {createdBooking.items.map((i) => `${i.name} (${i.quantity} ${i.unit})`).join(', ')}
              </div>
            )}
            {createdBooking.usageLocation && (
              <div>
                <span className="font-semibold">Lokasi Pemakaian Alat:</span>{' '}
                {createdBooking.usageLocation}
              </div>
            )}
            <div>
              <span className="font-semibold">Jaminan:</span> {createdBooking.collateralType} (Foto terunggah)
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onGoToTracking}
              className="rounded-xl bg-[#0B1F3A] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#153864]"
            >
              Lacak Status Pengajuan
            </button>
            <button
              type="button"
              onClick={() => setCreatedBooking(null)}
              className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Buat Pengajuan Baru
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="border-b border-slate-200 pb-4">
          <h2 className="text-lg font-extrabold text-[#0B1F3A] sm:text-xl">
            Formulir Pengajuan Peminjaman Ruang &amp; Inventaris
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Anda dapat meminjam ruangan saja, barang inventaris saja, atau gabungan keduanya dalam
            satu pengajuan.
          </p>
        </div>

        {/* Section 1: Jadwal Peminjaman */}
        <div className="mt-6 space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#0B1F3A]">
            <Calendar className="h-4 w-4 text-[#D4AF37]" />
            <span>1. Jadwal Mulai Pinjam &amp; Pengembalian</span>
          </h3>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                Tanggal &amp; Jam Mulai Pinjam *
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => {
                    const nextStart = `${e.target.value}T${startTime}`;
                    const nextEnd = endDate < e.target.value ? `${e.target.value}T${endTime}` : endDatetime;
                    onChangeSchedule(nextStart, nextEnd);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => onChangeSchedule(`${startDate}T${e.target.value}`, endDatetime)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>
              <p className="mt-2 text-xs font-semibold text-[#0B1F3A]">
                Hari: {formatIndonesianDate(startDate)} • {startTime.replace(':', '.')} WIB
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <label className="block text-xs font-bold uppercase tracking-wide text-slate-700">
                Tanggal &amp; Jam Pengembalian *
              </label>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <input
                  type="date"
                  required
                  value={endDate}
                  min={startDate}
                  onChange={(e) => onChangeSchedule(startDatetime, `${e.target.value}T${endTime}`)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => onChangeSchedule(startDatetime, `${endDate}T${e.target.value}`)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>
              <p className="mt-2 text-xs font-semibold text-[#0B1F3A]">
                Hari: {formatIndonesianDate(endDate)} • {endTime.replace(':', '.')} WIB
              </p>
            </div>
          </div>

          {endDatetime <= startDatetime && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Waktu pengembalian harus lebih akhir daripada waktu mulai pinjam.</span>
            </div>
          )}
        </div>

        {/* Section 2: Identitas Peminjam */}
        <div className="mt-8 space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#0B1F3A]">
            <User className="h-4 w-4 text-[#D4AF37]" />
            <span>2. Identitas Lengkap Peminjam</span>
          </h3>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nama Lengkap Peminjam *
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: Ahmad Budi Santoso"
                value={borrowerName}
                onChange={(e) => setBorrowerName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">NIM *</label>
              <input
                type="text"
                required
                placeholder="Contoh: 24051234001"
                value={nim}
                onChange={(e) => setNim(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Program Studi (Prodi) *
              </label>
              <input
                type="text"
                required
                placeholder="Contoh: S1 Pendidikan Teknologi Informasi"
                value={prodi}
                onChange={(e) => setProdi(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Kelas *</label>
              <input
                type="text"
                required
                placeholder="Contoh: 2024 A / PTI-B"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nomor HP / WhatsApp Aktif *
              </label>
              <input
                type="tel"
                required
                placeholder="Contoh: 081234567890"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Keperluan Kegiatan (Opsional)
              </label>
              <input
                type="text"
                placeholder="Contoh: Kuliah Pengganti / Rapat Ormawa"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Section 3: Pilihan Ruangan */}
        <div className="mt-8 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#0B1F3A]">
              <Building2 className="h-4 w-4 text-[#D4AF37]" />
              <span>3. Pilih Ruangan / Kelas (Opsional jika hanya pinjam alat)</span>
            </h3>
            <span className="text-xs font-medium text-slate-600">
             Dipilih: <strong className="text-[#0B1F3A]">{Array.isArray(selectedRoomIds) ? selectedRoomIds.length : 0}</strong> ruang
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
           {(Array.isArray(rooms) ? rooms : []).map((room) => {
              const selected = selectedRoomIds.includes(room.id);
              const blocked = !room.isAvailableForRange;
              return (
                <button
                  key={room.id}
                  type="button"
                  disabled={blocked && !selected}
                  onClick={() => toggleRoom(room)}
                  className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                    selected
                      ? blocked
                        ? 'border-rose-400 bg-rose-50 ring-2 ring-rose-300'
                        : 'border-[#0B1F3A] bg-[#0B1F3A] text-white shadow-sm ring-2 ring-[#D4AF37]'
                      : blocked
                      ? 'cursor-not-allowed border-rose-200 bg-rose-50/70 text-rose-400 opacity-75'
                      : 'border-slate-200 bg-white hover:border-[#0B1F3A]/50 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span className="text-sm font-extrabold">{room.code}</span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                        selected
                          ? blocked
                            ? 'bg-rose-600 text-white'
                            : 'bg-[#D4AF37] text-[#0B1F3A]'
                          : blocked
                          ? 'bg-rose-200 text-rose-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {blocked ? 'Terkunci' : selected ? 'Dipilih' : 'Kosong'}
                    </span>
                  </div>
                  <span
                    className={`mt-1 text-[11px] ${
                      selected ? 'text-slate-200' : 'text-slate-500'
                    }`}
                  >
                    {room.floor} • {room.capacity} org
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Section 4: Pilihan Barang Inventaris & Lokasi Pakai */}
        <div className="mt-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#0B1F3A]">
              <Package className="h-4 w-4 text-[#D4AF37]" />
              <span>4. Pilih Barang Inventaris &amp; Jumlah Unit</span>
            </h3>
            <input
              type="search"
              placeholder="Cari nama barang..."
              value={itemSearch}
              onChange={(e) => setItemSearch(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-sm focus:border-[#0B1F3A] focus:outline-none sm:w-56"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredInventory.map((item) => {
              const qty = selectedItems[item.id] || 0;
              const exhausted = item.availableStock <= 0;
              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between rounded-xl border p-3.5 transition ${
                    qty > 0
                      ? 'border-[#0B1F3A] bg-[#F8FAFC] ring-1 ring-[#D4AF37]'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[#0B1F3A]">{item.name}</h4>
                        <span className="text-[11px] font-medium text-slate-500">
                          {item.category}
                        </span>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          exhausted
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        Sisa {item.availableStock} {item.unit}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-600">
                      <span>Total: {item.totalStock}</span>
                      <span>•</span>
                      <span>Dipinjam/Kunci: {item.usedQty}</span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
                    <span className="text-xs font-medium text-slate-600">Jumlah pinjam:</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={qty <= 0}
                        onClick={() => updateItemQty(item, -1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        aria-label={`Kurangi ${item.name}`}
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-extrabold text-[#0B1F3A]">
                        {qty}
                      </span>
                      <button
                        type="button"
                        disabled={qty >= item.availableStock}
                        onClick={() => updateItemQty(item, 1)}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#0B1F3A] bg-[#0B1F3A] text-white hover:bg-[#153864] disabled:opacity-40"
                        aria-label={`Tambah ${item.name}`}
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Lokasi Pemakaian Alat */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
            <label className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-[#0B1F3A]">
              <MapPin className="h-4 w-4 text-[#D4AF37]" />
              <span>
                Lokasi Pemakaian Alat{' '}
                {Array.isArray(chosenItemsList) && chosenItemsList.length > 0 ? ' (Wajib diisi karena meminjam alat) *' : ' (Opsional)'}
              </span>
            </label>
            <input
              type="text"
              required={Array.isArray(chosenItemsList) && chosenItemsList.length > 0}
              placeholder="Contoh: Ruang MG1.02.06 / Lapangan Kampus Unesa Magetan / Aula Lt. 4"
              value={usageLocation}
              onChange={(e) => setUsageLocation(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
            />
          </div>
        </div>

        {/* Section 5: Jaminan & Upload Foto */}
        <div className="mt-8 space-y-4">
          <h3 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-[#0B1F3A]">
            <ImagePlus className="h-4 w-4 text-[#D4AF37]" />
            <span>5. Jaminan Peminjaman &amp; Unggah Foto Jaminan</span>
          </h3>

          <div className="grid gap-5 md:grid-cols-2">
            <div className="space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Pilih Jenis Kartu Jaminan *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['KTM', 'KTP', 'SIM'] as const).map((type) => (
                    <button
                      key={type}
                      type="button"
                      onClick={() => setCollateralType(type)}
                      className={`rounded-xl border py-2.5 text-sm font-bold transition ${
                        collateralType === type
                          ? 'border-[#0B1F3A] bg-[#0B1F3A] text-[#F3D36B] shadow-sm'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {type}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  Unggah Foto {collateralType} (JPG / PNG / WebP, maks 5 MB) *
                </label>
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center transition hover:border-[#0B1F3A] hover:bg-slate-100">
                  <ImagePlus className="h-6 w-6 text-[#0B1F3A]" />
                  <span className="mt-1.5 text-xs font-semibold text-slate-700">
                    {collateralPhotoName || `Klik untuk memilih foto ${collateralType}`}
                  </span>
                  <span className="mt-0.5 text-[11px] text-slate-500">
                    Pastikan nama dan foto kartu terlihat jelas
                  </span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Catatan Jaminan (Opsional)
                </label>
                <input
                  type="text"
                  placeholder="Contoh: KTM fisik diserahkan saat pengambilan kunci"
                  value={collateralNote}
                  onChange={(e) => setCollateralNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:border-[#0B1F3A] focus:outline-none"
                />
              </div>
            </div>

            {/* Preview Foto Jaminan */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-600">
                  Pratinjau Foto Jaminan ({collateralType})
                </span>
                {collateralPhotoDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setCollateralPhotoDataUrl('');
                      setCollateralPhotoName('');
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                )}
              </div>

              {collateralPhotoDataUrl ? (
                <div className="mt-3 overflow-hidden rounded-lg border border-slate-200 bg-white">
                  <img
                    src={collateralPhotoDataUrl}
                    alt={`Pratinjau ${collateralType}`}
                    className="max-h-56 w-full object-contain"
                  />
                </div>
              ) : (
                <div className="mt-3 flex h-44 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-center text-xs text-slate-400">
                  Belum ada foto jaminan dipilih
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Real-time Conflict / Stock Validation Box */}
        {availabilityCheck && !availabilityCheck.valid && (
          <div className="mt-6 rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
            <div className="flex items-center gap-2 font-bold">
              <ShieldAlert className="h-5 w-5 text-rose-600" />
              <span>Terdeteksi Bentrok Jadwal atau Kelebihan Stok</span>
            </div>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-xs sm:text-sm">
              {availabilityCheck.messages.map((m, idx) => (
                <li key={idx}>{m}</li>
              ))}
            </ul>
          </div>
        )}

        {errorMsg && (
          <div className="mt-6 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
            {errorMsg}
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
          <div className="text-xs text-slate-600">
            Ringkasan:{' '}
            <strong className="text-[#0B1F3A]">{Array.isArray(selectedRoomIds) ? selectedRoomIds.length : 0} ruangan</strong>
            <strong className="text-[#0B1F3A]">
              {(Array.isArray(chosenItemsList) ? chosenItemsList : []).reduce((sum, i) => sum + (i?.quantity || 0), 0)} unit alat
            </strong>{' '}
            dipilih.
          </div>
          <button
            type="submit"
            disabled={submitting || (availabilityCheck !== null && !availabilityCheck.valid)}
            className="inline-flex items-center gap-2 rounded-xl bg-[#0B1F3A] px-6 py-3 text-sm font-bold text-white shadow-md transition hover:bg-[#153864] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-4 w-4 text-[#EAB308]" />
            <span>{submitting ? 'Mengirim Pengajuan...' : 'Kirim Pengajuan Peminjaman'}</span>
          </button>
        </div>
      </div>
    </form>
  );
};
