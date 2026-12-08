import React, { useEffect, useState } from 'react';
import { Building2, Lock, Package, Plus, Unlock } from 'lucide-react';
import type { InventoryAvailability, ManualLock, RoomAvailability } from '../../types';
import { apiRequest } from '../../utils/api';
import {
  formatRangeDisplay,
  getDefaultDateTimeWindow,
} from '../../utils/format';

interface LockManagerProps {
  onDataChanged: () => void;
}

export const LockManager: React.FC<LockManagerProps> = ({ onDataChanged }) => {
  const def = getDefaultDateTimeWindow();
  const [filterStart, setFilterStart] = useState(def.startDatetime);
  const [filterEnd, setFilterEnd] = useState(def.endDatetime);

  const [manualLocks, setManualLocks] = useState<ManualLock[]>([]);
  const [rooms, setRooms] = useState<RoomAvailability[]>([]);
  const [inventory, setInventory] = useState<InventoryAvailability[]>([]);
  const [loading, setLoading] = useState(false);

  // Create manual lock form
  const [lockType, setLockType] = useState<'room' | 'item'>('room');
  const [roomId, setRoomId] = useState<number>(0);
  const [itemId, setItemId] = useState<number>(0);
  const [quantity, setQuantity] = useState<number>(1);
  const [lockStart, setLockStart] = useState(def.startDatetime);
  const [lockEnd, setLockEnd] = useState(def.endDatetime);
  const [reason, setReason] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadLocks = async () => {
    setLoading(true);
    try {
      const qs = `?start=${encodeURIComponent(filterStart)}&end=${encodeURIComponent(filterEnd)}`;
      const res = await apiRequest<{
        manualLocks: ManualLock[];
        rooms: RoomAvailability[];
        inventory: InventoryAvailability[];
      }>(`/api/admin/locks${qs}`);
      setManualLocks(res.manualLocks);
      setRooms(res.rooms);
      setInventory(res.inventory);
      if (roomId === 0 && res.rooms.length > 0) setRoomId(res.rooms[0].id);
      if (itemId === 0 && res.inventory.length > 0) setItemId(res.inventory[0].id);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memuat data kunci.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLocks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterStart, filterEnd]);

  const handleCreateLock = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/admin/locks', {
        method: 'POST',
        body: JSON.stringify({
          lockType,
          roomId: lockType === 'room' ? roomId : undefined,
          itemId: lockType === 'item' ? itemId : undefined,
          quantity: lockType === 'item' ? quantity : 1,
          startDatetime: lockStart,
          endDatetime: lockEnd,
          reason,
        }),
      });
      setReason('');
      setFeedback({ type: 'ok', text: res.message });
      await loadLocks();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal mengunci jadwal/alat.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlock = async (id: number) => {
    setFeedback(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/locks/${id}/unlock`, {
        method: 'POST',
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadLocks();
      onDataChanged();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal membuka kunci.',
      });
    }
  };

  const lockedRooms = rooms.filter((r) => !r.isAvailableForRange);
  const freeRooms = rooms.filter((r) => r.isAvailableForRange);
  const activeManualLocks = manualLocks.filter((l) => l.isActive);

  return (
    <div className="space-y-6">
      {/* Manual Lock Creation Form */}
      <form
        onSubmit={handleCreateLock}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0B1F3A]">
          <Lock className="h-4 w-4 text-[#D4AF37]" />
          <span>Kunci Manual Ruangan atau Unit Inventaris</span>
        </h3>
        <p className="mt-1 text-xs text-slate-600">
          Gunakan fitur ini untuk mengunci ruangan (mis. kegiatan fakultas, perawatan AC) atau
          mengunci unit barang (mis. perbaikan/kalibrasi).
        </p>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Jenis Kunci</label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLockType('room')}
                className={`rounded-xl border py-2 text-xs font-bold ${
                  lockType === 'room'
                    ? 'border-[#0B1F3A] bg-[#0B1F3A] text-[#F3D36B]'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                Kunci Ruangan
              </button>
              <button
                type="button"
                onClick={() => setLockType('item')}
                className={`rounded-xl border py-2 text-xs font-bold ${
                  lockType === 'item'
                    ? 'border-[#0B1F3A] bg-[#0B1F3A] text-[#F3D36B]'
                    : 'border-slate-300 bg-white text-slate-700'
                }`}
              >
                Kunci Alat
              </button>
            </div>
          </div>

          {lockType === 'room' ? (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Pilih Ruangan</label>
              <select
                value={roomId}
                onChange={(e) => setRoomId(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.code} ({r.floor})
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Pilih Barang
                </label>
                <select
                  value={itemId}
                  onChange={(e) => setItemId(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                >
                  {inventory.map((i) => (
                    <option key={i.id} value={i.id}>
                      {i.name} (Total {i.totalStock})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Jumlah</label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Alasan Penguncian *
            </label>
            <input
              type="text"
              required
              placeholder="Contoh: Rapat Pimpinan / Perbaikan Proyektor"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Mulai Kunci</label>
            <input
              type="datetime-local"
              required
              value={lockStart}
              onChange={(e) => setLockStart(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Selesai Kunci</label>
            <input
              type="datetime-local"
              required
              value={lockEnd}
              onChange={(e) => setLockEnd(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#0B1F3A] px-4 py-2 text-sm font-bold text-white hover:bg-[#153864] disabled:opacity-50"
            >
              <Plus className="h-4 w-4 text-[#EAB308]" />
              <span>{submitting ? 'Memproses...' : 'Terapkan Kunci Manual'}</span>
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-4 rounded-xl border px-4 py-2.5 text-xs font-medium ${
              feedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-800'
            }`}
          >
            {feedback.text}
          </div>
        )}
      </form>

      {/* Active Manual Locks List */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="text-base font-extrabold text-[#0B1F3A]">
          Daftar Kunci Manual Aktif ({activeManualLocks.length})
        </h3>

        {activeManualLocks.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            Belum ada kunci manual aktif dari Admin Tendik.
          </p>
        ) : (
          <div className="mt-3 space-y-2.5">
            {activeManualLocks.map((ml) => (
              <div
                key={ml.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50/50 p-3.5 sm:flex-row sm:items-center"
              >
                <div className="space-y-1 text-xs sm:text-sm">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#0B1F3A] px-2 py-0.5 text-[11px] font-bold text-[#F3D36B]">
                      {ml.lockType === 'room'
                        ? `Ruang ${ml.roomCode}`
                        : `Alat: ${ml.itemName} (${ml.quantity} ${ml.itemUnit})`}
                    </span>
                    <span className="font-semibold text-slate-900">{ml.reason}</span>
                  </div>
                  <div className="text-xs text-slate-700">
                    Jadwal: {formatRangeDisplay(ml.startDatetime, ml.endDatetime)} • Oleh:{' '}
                    {ml.lockedBy}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleUnlock(ml.id)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-emerald-600 bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  <Unlock className="h-3.5 w-3.5" />
                  <span>Buka Kunci</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Monitoring Rooms & Items on Selected Window */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-extrabold text-[#0B1F3A]">
              Monitor Ruangan Terkunci vs Kosong &amp; Alat Terpakai
            </h3>
            <p className="text-xs text-slate-500">
              Filter rentang waktu untuk memantau status kunci dari booking maupun kunci manual.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="datetime-local"
              value={filterStart}
              onChange={(e) => setFilterStart(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
            <span>s.d.</span>
            <input
              type="datetime-local"
              value={filterEnd}
              onChange={(e) => setFilterEnd(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-1.5"
            />
          </div>
        </div>

        {loading ? (
          <p className="py-6 text-center text-sm text-slate-500">Memuat monitoring...</p>
        ) : (
          <div className="mt-4 grid gap-5 lg:grid-cols-2">
            {/* Rooms status */}
            <div className="space-y-3">
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#0B1F3A]">
                <Building2 className="h-4 w-4 text-[#D4AF37]" />
                <span>
                  Ruang Terkunci ({lockedRooms.length}) &amp; Kosong ({freeRooms.length})
                </span>
              </h4>
              <div className="space-y-2">
                {lockedRooms.map((r) => (
                  <div
                    key={r.id}
                    className="rounded-xl border border-rose-200 bg-rose-50/70 p-3 text-xs"
                  >
                    <div className="font-bold text-rose-900">
                      {r.code} — {r.floor}
                    </div>
                    {r.lockedSlots.map((s, idx) => (
                      <div key={idx} className="mt-1 text-rose-800">
                        • {formatRangeDisplay(s.startDatetime, s.endDatetime)} — {s.label}
                      </div>
                    ))}
                  </div>
                ))}
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 text-xs">
                  <div className="font-bold text-emerald-900">Ruangan Kosong pada Rentang Ini:</div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {freeRooms.map((r) => (
                      <span
                        key={r.id}
                        className="rounded-md bg-white px-2 py-0.5 font-semibold text-emerald-800 ring-1 ring-emerald-200"
                      >
                        {r.code}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Items allocations */}
            <div className="space-y-3">
              <h4 className="flex items-center gap-1.5 text-sm font-bold text-[#0B1F3A]">
                <Package className="h-4 w-4 text-[#D4AF37]" />
                <span>Rincian Unit Alat Sedang Dipinjam / Dikunci</span>
              </h4>
              <div className="space-y-2">
                {inventory
                  .filter((i) => i.usedQty > 0)
                  .map((i) => (
                    <div
                      key={i.id}
                      className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between font-bold text-slate-900">
                        <span>{i.name}</span>
                        <span>
                          Terpakai {i.usedQty} / {i.totalStock} {i.unit} (Sisa {i.availableStock})
                        </span>
                      </div>
                      {i.activeAllocations.map((al, idx) => (
                        <div key={idx} className="mt-1 text-slate-700">
                          • {al.quantity} {i.unit} — {al.label} ({al.status})
                        </div>
                      ))}
                    </div>
                  ))}
                {inventory.every((i) => i.usedQty === 0) && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600">
                    Seluruh stok barang inventaris dalam kondisi bebas/tersedia pada rentang waktu
                    ini.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
