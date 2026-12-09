import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  Package,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { AdminLoginModal } from './components/AdminLoginModal';
import { BookingForm } from './components/BookingForm';
import { HeroCover } from './components/HeroCover';
import { Navbar, type BorrowerTab } from './components/Navbar';
import { RoomAvailabilityModal } from './components/RoomAvailabilityModal';
import { TrackingSection } from './components/TrackingSection';
import { AdminDashboard } from './components/admin/AdminDashboard';
import type {
  AdminUser,
  AppSettings,
  Booking,
  InventoryAvailability,
  RoomAvailability,
} from './types';
import { apiRequest } from './utils/api';
import {
  formatIndonesianDate,
  formatRangeDisplay,
  getDefaultDateTimeWindow,
} from './utils/format';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const LOCAL_STORAGE_CODES_KEY = 'sipinjam_unesa_my_codes';

export function App() {
  const defWindow = getDefaultDateTimeWindow();

  const [activeMode, setActiveMode] = useState<'borrower' | 'admin'>('borrower');
  const [borrowerTab, setBorrowerTab] = useState<BorrowerTab>('availability');

  const [settings, setSettings] = useState<AppSettings>({
    coverImageUrl: '/assets/default-cover.svg',
    coverIsCustom: false,
    coverCaption: 'Kampus Unesa Magetan • Layanan Peminjaman Terpadu',
  });
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [loginModalOpen, setLoginModalOpen] = useState(false);

  // Global schedule window shared between availability browser & booking form
  const [startDatetime, setStartDatetime] = useState(defWindow.startDatetime);
  const [endDatetime, setEndDatetime] = useState(defWindow.endDatetime);

  const [rooms, setRooms] = useState<RoomAvailability[]>([]);
  const [inventory, setInventory] = useState<InventoryAvailability[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(false);

  // Filters on availability tab
  const [floorFilter, setFloorFilter] = useState('Semua');
  const [roomSearch, setRoomSearch] = useState('');
  const [itemSearch, setItemSearch] = useState('');

  // Modal for viewing detailed room schedule
  const [inspectingRoom, setInspectingRoom] = useState<RoomAvailability | null>(null);

  // Shared booking selection state
  const [selectedRoomIds, setSelectedRoomIds] = useState<number[]>([]);
  const [selectedItems, setSelectedItems] = useState<Record<number, number>>({});

  // Locally remembered booking codes for borrower tracking convenience
  const [myBookingCodes, setMyBookingCodes] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_STORAGE_CODES_KEY);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // PWA install prompt
  const [installPromptEvent, setInstallPromptEvent] =
    useState<BeforeInstallPromptEvent | null>(null);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPromptEvent(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallPwa = async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    const choice = await installPromptEvent.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPromptEvent(null);
    }
  };

  const loadBootstrap = useCallback(async () => {
    try {
      const [st, me] = await Promise.all([
        apiRequest<AppSettings>('/api/settings'),
        apiRequest<{ authenticated: boolean; user: AdminUser | null }>('/api/admin/me'),
      ]);
      setSettings(st);
      setAdminUser(me.authenticated ? me.user : null);
    } catch {
      // ignore initial auth error
    }
  }, []);

  const loadPublicAvailability = useCallback(async () => {
    setLoadingPublic(true);
    try {
      const dateStr = startDatetime.slice(0, 10);
      const validRange = endDatetime > startDatetime;
      const roomQs = validRange
        ? `?date=${encodeURIComponent(dateStr)}&start=${encodeURIComponent(startDatetime)}&end=${encodeURIComponent(endDatetime)}`
        : `?date=${encodeURIComponent(dateStr)}`;
      const invQs = validRange
        ? `?start=${encodeURIComponent(startDatetime)}&end=${encodeURIComponent(endDatetime)}`
        : '';

      const [rRes, iRes] = await Promise.all([
        apiRequest<{ rooms: RoomAvailability[] }>(`/api/rooms${roomQs}`),
        apiRequest<{ items: InventoryAvailability[] }>(`/api/inventory${invQs}`),
      ]);
      setRooms(rRes.rooms);
      setInventory(iRes.items);
    } finally {
      setLoadingPublic(false);
    }
  }, [startDatetime, endDatetime]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    loadPublicAvailability();
  }, [loadPublicAvailability]);

  const handleAdminLogout = async () => {
    await apiRequest('/api/admin/logout', { method: 'POST' });
    setAdminUser(null);
    setActiveMode('borrower');
  };

  const handleBookingCreated = (booking: Booking) => {
    setMyBookingCodes((prev) => {
      const next = Array.from(new Set([booking.bookingCode, ...prev])).slice(0, 15);
      try {
        localStorage.setItem(LOCAL_STORAGE_CODES_KEY, JSON.stringify(next));
      } catch {
        // ignore storage quota
      }
      return next;
    });
    loadPublicAvailability();
  };

  const handleAddRoomFromModalOrCard = (room: RoomAvailability) => {
    setSelectedRoomIds((prev) => (prev.includes(room.id) ? prev : [...prev, room.id]));
    setBorrowerTab('booking');
  };

  const handleQuickAddItem = (item: InventoryAvailability) => {
    if (item.availableStock <= 0) return;
    setSelectedItems((prev) => ({
      ...prev,
      [item.id]: Math.min(item.availableStock, (prev[item.id] || 0) + 1),
    }));
    setBorrowerTab('booking');
  };
 const safeRooms = Array.isArray(rooms) ? rooms : [];
  const safeInventory = Array.isArray(inventory) ? inventory : [];
  const floors = ['Semua', ...Array.from(new Set(safeRooms.map((r) => r.floor).filter(Boolean)))];
  const filteredRooms = safeRooms.filter((r) => {
    const matchFloor = floorFilter === 'Semua' || r.floor === floorFilter;
    const matchText =
      !roomSearch.trim() ||
      (r.code ?? '').toLowerCase().includes(roomSearch.trim().toLowerCase()) ||
      (r.name ?? '').toLowerCase().includes(roomSearch.trim().toLowerCase());
    return matchFloor && matchText;
  });

  const filteredInventory = safeInventory.filter(
    (it) =>
      !itemSearch.trim() ||
      it.name.toLowerCase().includes(itemSearch.trim().toLowerCase()) || 
      it.category.toLowerCase().includes(itemSearch.trim().toLowerCase())
  );

  const availableRoomsCount = (Array.isArray(safeRooms) ? safeRooms : []).filter((r) => r?.isAvailableForRange).length;

  return (
    <div className="min-h-screen flex flex-col bg-[#F6F8FB]">
      <Navbar
        activeMode={activeMode}
        borrowerTab={borrowerTab}
        onSelectBorrowerTab={setBorrowerTab}
        onSwitchToAdmin={() => {
          if (adminUser) setActiveMode('admin');
          else setLoginModalOpen(true);
        }}
        onSwitchToBorrower={() => setActiveMode('borrower')}
        adminUser={adminUser}
        onOpenAdminLogin={() => setLoginModalOpen(true)}
        onAdminLogout={handleAdminLogout}
        canInstallPwa={Boolean(installPromptEvent)}
        onInstallPwa={handleInstallPwa}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {activeMode === 'admin' && adminUser ? (
          <AdminDashboard
            adminUser={adminUser}
            settings={settings}
            onSettingsUpdated={(newSettings) => setSettings(newSettings)}
            onDataChanged={loadPublicAvailability}
          />
        ) : (
          <div className="space-y-6">
            {borrowerTab === 'availability' && (
              <>
                <HeroCover
                  settings={settings}
                  totalRooms={Array.isArray(rooms) ? rooms.length : 0}
                  availableRoomsCount={typeof availableRoomsCount === 'number' ? availableRoomsCount : 0}
                  totalItemsCount={Array.isArray(inventory) ? inventory.length : 0}
                  onGoToBooking={() => setBorrowerTab('booking')}
                  onGoToAvailability={() => {
                    document
                      .getElementById('availability-filter-bar')
                      ?.scrollIntoView({ behavior: 'smooth' });
                  }}
                />

                {/* Global Time Window Filter */}
                <section
                  id="availability-filter-bar"
                  className="rounded-2xl border border-[#D4AF37]/30 bg-white p-4 shadow-sm sm:p-5"
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
                    <div>
                      <h2 className="flex items-center gap-2 text-base font-extrabold text-[#0B1F3A]">
                        <CalendarClock className="h-5 w-5 text-[#D4AF37]" />
                        <span>Cek Ketersediaan Ruang &amp; Stok Alat pada Waktu Tertentu</span>
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-600">
                        Menampilkan status jadwal ruangan dan sisa stok alat untuk:{' '}
                        <strong className="text-[#0B1F3A]">
                          {formatRangeDisplay(startDatetime, endDatetime)}
                        </strong>
                      </p>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:items-center">
                      <div>
                        <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">
                          Mulai Pinjam ({formatIndonesianDate(startDatetime).split(',')[0]})
                        </label>
                        <input
                          type="datetime-local"
                          value={startDatetime}
                          onChange={(e) => {
                            const nextStart = e.target.value;
                            setStartDatetime(nextStart);
                            if (endDatetime <= nextStart) {
                              setEndDatetime(`${nextStart.slice(0, 10)}T21:00`);
                            }
                          }}
                          className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 sm:text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-bold uppercase text-slate-600">
                          Pengembalian ({formatIndonesianDate(endDatetime).split(',')[0]})
                        </label>
                        <input
                          type="datetime-local"
                          value={endDatetime}
                          onChange={(e) => setEndDatetime(e.target.value)}
                          className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-800 sm:text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </section>

                {/* Rooms Section */}
                <section className="space-y-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1F3A]">
                        <Building2 className="h-5 w-5 text-[#D4AF37]" />
                        <span>Daftar Ruangan Kampus ({Array.isArray(filteredRooms) ? filteredRooms.length : 0})</span>
                      </h2>
                      <p className="text-xs text-slate-600">
                        Klik &ldquo;Lihat Jadwal &amp; Jam Kosong&rdquo; untuk melihat hari,
                        tanggal, dan jam berapa saja ruangan sedang dikunci.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex flex-wrap gap-1">
                        {floors.map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setFloorFilter(f)}
                            className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                              floorFilter === f
                                ? 'bg-[#0B1F3A] text-[#F3D36B]'
                                : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          placeholder="Cari kode ruang..."
                          value={roomSearch}
                          onChange={(e) => setRoomSearch(e.target.value)}
                          className="w-36 rounded-lg border border-slate-300 bg-white py-1 pl-8 pr-2.5 text-xs focus:border-[#0B1F3A] focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>

                  {loadingPublic && (!Array.isArray(rooms) || rooms.length === 0) ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                      Memuat daftar ruangan...
                    </div>
                  ) : (
                    <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                      {filteredRooms.map((room) => {
                        const isFree = room.isAvailableForRange;
                        return (
                          <div
                            key={room.id}
                            className={`flex flex-col justify-between rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md ${
                              isFree ? 'border-slate-200' : 'border-rose-200 bg-rose-50/20'
                            }`}
                          >
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <span className="inline-block rounded-lg bg-[#0B1F3A] px-2.5 py-1 text-xs font-extrabold tracking-wide text-[#F3D36B]">
                                    {room.code}
                                  </span>
                                  <div className="mt-1.5 text-xs font-medium text-slate-500">
                                    {room.building} • {room.floor}
                                  </div>
                                </div>

                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                    isFree
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-rose-100 text-rose-800'
                                  }`}
                                >
                                  {isFree ? (
                                    <>
                                      <CheckCircle2 className="h-3 w-3" /> Tersedia
                                    </>
                                  ) : (
                                    <>
                                      <Lock className="h-3 w-3" /> Terkunci
                                    </>
                                  )}
                                </span>
                              </div>

                              <div className="mt-2.5 flex items-center gap-1.5 text-xs text-slate-600">
                                <Users className="h-3.5 w-3.5 text-[#0B1F3A]" />
                                <span>Kapasitas {room.capacity} orang</span>
                              </div>

                              {/* Locked Slots Preview on Selected Date */}
                              <div className="mt-3 space-y-1">
                                {Array.isArray(room?.lockedSlots) && room.lockedSlots.length > 0 ? (
                                  {Array.isArray (room?.lockedSlots) ? room.lockedSlots : []).slice(0, 2).map((s, idx) => ( ```[span_2](start_span)[span_2](end_span)
                                      <div
                                      key={idx}
                                      className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-medium text-rose-900"
                                    >
                                      <Clock className="mr-1 inline h-3 w-3" />
                                      {s.startDatetime.slice(11, 16).replace(':', '.')} –{' '}
                                      {s.endDatetime.slice(11, 16).replace(':', '.')} WIB •{' '}
                                      <span className="font-semibold">{s.status}</span>
                                    </div>
                                  ))
                                ) : (
                                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-1 text-[11px] font-medium text-emerald-800">
                                    Kosong sepanjang {formatIndonesianDate(startDatetime)}
                                  </div>
                                )}
                                {Array.isArray(room?.lockedSlots) && room.lockedSlots.length > 0 ? (
                                  <div className="text-[11px] font-semibold text-rose-700">
                                    +{room.lockedSlots.length - 2} slot terkunci lainnya
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="mt-4 flex items-center gap-2 border-t border-slate-100 pt-3">
                              <button
                                type="button"
                                onClick={() => setInspectingRoom(room)}
                                className="flex-1 rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-[#0B1F3A] hover:bg-slate-50"
                              >
                                Lihat Jadwal &amp; Jam Kosong
                              </button>
                              <button
                                type="button"
                                disabled={!isFree}
                                onClick={() => handleAddRoomFromModalOrCard(room)}
                                className="rounded-xl bg-[#0B1F3A] px-3 py-1.5 text-xs font-bold text-[#F3D36B] hover:bg-[#153864] disabled:cursor-not-allowed disabled:opacity-40"
                                title={
                                  isFree
                                    ? 'Pinjam ruangan ini'
                                    : 'Ruangan terkunci pada jam yang dipilih'
                                }
                              >
                                Pinjam
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Inventory Section */}
                <section className="space-y-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#0B1F3A]">
                        <Package className="h-5 w-5 text-[#D4AF37]" />
                        <span>Daftar Barang Inventaris &amp; Transparansi Stok</span>
                      </h2>
                      <p className="text-xs text-slate-600">
                        Menampilkan total stok, jumlah yang sedang dipinjam/dikunci pada waktu
                        terpilih, serta sisa stok tersedia.
                      </p>
                    </div>

                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        placeholder="Cari alat inventaris..."
                        value={itemSearch}
                        onChange={(e) => setItemSearch(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white py-1.5 pl-9 pr-3 text-sm focus:border-[#0B1F3A] focus:outline-none sm:w-64"
                      />
                    </div>
                  </div>

                  <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="bg-[#0B1F3A] text-white">
                          <tr>
                            <th className="px-4 py-3 font-bold">Nama Barang</th>
                            <th className="px-4 py-3 font-bold">Kategori</th>
                            <th className="px-4 py-3 text-center font-bold">Total Stok</th>
                            <th className="px-4 py-3 text-center font-bold">
                              Dipinjam / Dikunci
                            </th>
                            <th className="px-4 py-3 text-center font-bold">Sisa Tersedia</th>
                            <th className="px-4 py-3 text-right font-bold">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredInventory.map((item) => {
                            const empty = item.availableStock <= 0;
                            return (
                              <tr key={item.id} className="hover:bg-slate-50/80">
                                <td className="px-4 py-3">
                                  <div className="font-bold text-[#0B1F3A]">{item.name}</div>
                                  {item.description && (
                                    <div className="text-[11px] text-slate-500">
                                      {item.description}
                                    </div>
                                  )}
                                </td>
                                <td className="px-4 py-3 text-slate-600">{item.category}</td>
                                <td className="px-4 py-3 text-center font-semibold text-slate-800">
                                  {item.totalStock} {item.unit}
                                </td>
                                <td className="px-4 py-3 text-center">
                                  <span
                                    className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                      item.usedQty > 0
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {item.usedQty} {item.unit}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-center">
                                  <span
                                    className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-extrabold ${
                                      empty
                                        ? 'bg-rose-100 text-rose-800'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                                  >
                                    {item.availableStock} {item.unit}
                                  </span>
                                </td>
                                <td className="px-4 py-3 text-right">
                                  <button
                                    type="button"
                                    disabled={empty}
                                    onClick={() => handleQuickAddItem(item)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#0B1F3A] px-3 py-1.5 text-xs font-bold text-[#F3D36B] hover:bg-[#153864] disabled:cursor-not-allowed disabled:opacity-40"
                                  >
                                    <Plus className="h-3.5 w-3.5" />
                                    <span>Pinjam</span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </section>
              </>
            )}

            {borrowerTab === 'booking' && (
              <BookingForm
                startDatetime={startDatetime}
                endDatetime={endDatetime}
                onChangeSchedule={(s, e) => {
                  setStartDatetime(s);
                  setEndDatetime(e);
                }}
                rooms={rooms}
                inventory={inventory}
                selectedRoomIds={selectedRoomIds}
                onChangeSelectedRoomIds={setSelectedRoomIds}
                selectedItems={selectedItems}
                onChangeSelectedItems={setSelectedItems}
                onBookingCreated={handleBookingCreated}
                onGoToTracking={() => setBorrowerTab('tracking')}
              />
            )}

            {borrowerTab === 'tracking' && (
              <TrackingSection myBookingCodes={myBookingCodes} />
            )}
          </div>
        )}
      </main>

      <footer className="mt-10 border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        <div className="mx-auto max-w-7xl px-4">
          <span className="font-bold text-[#0B1F3A]">SiPinjam Unesa</span> • Sistem Peminjaman
          Ruang &amp; Inventaris Kampus • Universitas Negeri Surabaya
        </div>
      </footer>

      <RoomAvailabilityModal
        room={inspectingRoom}
        initialDate={startDatetime.slice(0, 10)}
        onClose={() => setInspectingRoom(null)}
        onSelectForBooking={handleAddRoomFromModalOrCard}
      />

      <AdminLoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLoginSuccess={(user) => {
          setAdminUser(user);
          setActiveMode('admin');
        }}
      />
    </div>
  );
}

export default App;
