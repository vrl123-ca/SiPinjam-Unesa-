import React, { useEffect, useState } from 'react';
import { Building2, Edit3, Package, Plus, Trash2 } from 'lucide-react';
import type { InventoryAvailability, RoomAvailability } from '../../types';
import { ApiError, apiRequest } from '../../utils/api';

interface MasterDataManagerProps {
  onDataChanged: () => void;
}

export const MasterDataManager: React.FC<MasterDataManagerProps> = ({ onDataChanged }) => {
  const [rooms, setRooms] = useState<RoomAvailability[]>([]);
  const [items, setItems] = useState<InventoryAvailability[]>([]);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Room form state
  const [editingRoomId, setEditingRoomId] = useState<number | null>(null);
  const [roomCode, setRoomCode] = useState('');
  const [roomName, setRoomName] = useState('');
  const [roomBuilding, setRoomBuilding] = useState('Gedung MG1');
  const [roomFloor, setRoomFloor] = useState('Lantai 1');
  const [roomCapacity, setRoomCapacity] = useState(40);
  const [roomFacilities, setRoomFacilities] = useState('');

  // Item form state
  const [editingItemId, setEditingItemId] = useState<number | null>(null);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('Multimedia & A/V');
  const [itemStock, setItemStock] = useState(1);
  const [itemUnit, setItemUnit] = useState('unit');
  const [itemDesc, setItemDesc] = useState('');
  const [stockWarningItem, setStockWarningItem] = useState<{
    id: number;
    text: string;
  } | null>(null);

  const loadMasterData = async () => {
    const [rRes, iRes] = await Promise.all([
      apiRequest<{ rooms: RoomAvailability[] }>('/api/admin/rooms'),
      apiRequest<{ items: InventoryAvailability[] }>('/api/admin/inventory'),
    ]);
    setRooms(rRes.rooms);
    setItems(iRes.items);
  };

  useEffect(() => {
    loadMasterData();
  }, []);

  const resetRoomForm = () => {
    setEditingRoomId(null);
    setRoomCode('');
    setRoomName('');
    setRoomBuilding('Gedung MG1');
    setRoomFloor('Lantai 1');
    setRoomCapacity(40);
    setRoomFacilities('');
  };

  const resetItemForm = () => {
    setEditingItemId(null);
    setItemName('');
    setItemCategory('Multimedia & A/V');
    setItemStock(1);
    setItemUnit('unit');
    setItemDesc('');
    setStockWarningItem(null);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    try {
      const payload = {
        code: roomCode,
        name: roomName || `Ruang Kuliah ${roomCode}`,
        building: roomBuilding,
        floor: roomFloor,
        capacity: roomCapacity,
        facilities: roomFacilities,
      };
      const res = editingRoomId
        ? await apiRequest<{ message: string }>(`/api/admin/rooms/${editingRoomId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest<{ message: string }>('/api/admin/rooms', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      setMsg({ type: 'ok', text: res.message });
      resetRoomForm();
      await loadMasterData();
      onDataChanged();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan ruangan.' });
    }
  };

  const handleDeleteRoom = async (id: number, code: string) => {
    if (!window.confirm(`Hapus ruangan ${code}?`)) return;
    setMsg(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/rooms/${id}`, {
        method: 'DELETE',
      });
      setMsg({ type: 'ok', text: res.message });
      await loadMasterData();
      onDataChanged();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus ruangan.' });
    }
  };

  const handleSaveItem = async (e?: React.FormEvent, forceReduceStock = false) => {
    e?.preventDefault();
    setMsg(null);
    setStockWarningItem(null);
    try {
      const payload = {
        name: itemName,
        category: itemCategory,
        totalStock: itemStock,
        unit: itemUnit,
        description: itemDesc,
        forceReduceStock,
      };
      const res = editingItemId
        ? await apiRequest<{ message: string }>(`/api/admin/inventory/${editingItemId}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
        : await apiRequest<{ message: string }>('/api/admin/inventory', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      setMsg({ type: 'ok', text: res.message });
      resetItemForm();
      await loadMasterData();
      onDataChanged();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409 && err.data.requiresConfirmation && editingItemId) {
        setStockWarningItem({ id: editingItemId, text: err.message });
      } else {
        setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan barang.' });
      }
    }
  };

  const handleDeleteItem = async (id: number, name: string) => {
    if (!window.confirm(`Hapus barang inventaris "${name}"?`)) return;
    setMsg(null);
    try {
      const res = await apiRequest<{ message: string }>(`/api/admin/inventory/${id}`, {
        method: 'DELETE',
      });
      setMsg({ type: 'ok', text: res.message });
      await loadMasterData();
      onDataChanged();
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Gagal menghapus barang.' });
    }
  };

  return (
    <div className="space-y-6">
      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm font-medium ${
            msg.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Master Inventory */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0B1F3A]">
          <Package className="h-4 w-4 text-[#D4AF37]" />
          <span>Data Master Barang Inventaris &amp; Pengaturan Stok</span>
        </h3>

        <form onSubmit={(e) => handleSaveItem(e, false)} className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Barang *</label>
            <input
              type="text"
              required
              placeholder="Contoh: Kabel HDMI"
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Kategori</label>
            <input
              type="text"
              value={itemCategory}
              onChange={(e) => setItemCategory(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Total Stok *</label>
            <input
              type="number"
              min={0}
              required
              value={itemStock}
              onChange={(e) => setItemStock(Math.max(0, Number(e.target.value)))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Satuan</label>
            <input
              type="text"
              value={itemUnit}
              onChange={(e) => setItemUnit(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#0B1F3A] px-3 py-2 text-xs font-bold text-white hover:bg-[#153864]"
            >
              <Plus className="h-4 w-4 text-[#EAB308]" />
              <span>{editingItemId ? 'Simpan' : 'Tambah'}</span>
            </button>
            {editingItemId && (
              <button
                type="button"
                onClick={resetItemForm}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-6">
            <input
              type="text"
              placeholder="Keterangan singkat barang (opsional)"
              value={itemDesc}
              onChange={(e) => setItemDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>

          {stockWarningItem && (
            <div className="sm:col-span-2 lg:col-span-6 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <p className="font-semibold">{stockWarningItem.text}</p>
              <button
                type="button"
                onClick={() => handleSaveItem(undefined, true)}
                className="mt-2 rounded-lg bg-amber-600 px-3 py-1.5 font-bold text-white hover:bg-amber-700"
              >
                Tetap Ubah Jumlah Stok
              </button>
            </div>
          )}
        </form>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <th className="py-2.5 pr-3">Nama Barang</th>
                <th className="py-2.5 pr-3">Kategori</th>
                <th className="py-2.5 pr-3">Total Stok</th>
                <th className="py-2.5 pr-3">Dipinjam/Dikunci</th>
                <th className="py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((it) => (
                <tr key={it.id} className="hover:bg-slate-50">
                  <td className="py-2.5 pr-3 font-bold text-[#0B1F3A]">{it.name}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{it.category}</td>
                  <td className="py-2.5 pr-3 font-semibold">
                    {it.totalStock} {it.unit}
                  </td>
                  <td className="py-2.5 pr-3 text-slate-600">
                    {it.usedQty} {it.unit}
                  </td>
                  <td className="py-2.5 text-right">
                    <div className="inline-flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingItemId(it.id);
                          setItemName(it.name);
                          setItemCategory(it.category);
                          setItemStock(it.totalStock);
                          setItemUnit(it.unit);
                          setItemDesc(it.description);
                          setStockWarningItem(null);
                        }}
                        className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="inline h-3.5 w-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteItem(it.id, it.name)}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="inline h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Master Rooms */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0B1F3A]">
          <Building2 className="h-4 w-4 text-[#D4AF37]" />
          <span>Data Master Ruangan ({rooms.length})</span>
        </h3>

        <form onSubmit={handleSaveRoom} className="mt-4 grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Kode Ruang *</label>
            <input
              type="text"
              required
              placeholder="MG1.05.01"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Ruangan</label>
            <input
              type="text"
              placeholder="Ruang Kuliah MG1.05.01"
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Lantai</label>
            <input
              type="text"
              value={roomFloor}
              onChange={(e) => setRoomFloor(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Kapasitas</label>
            <input
              type="number"
              min={1}
              value={roomCapacity}
              onChange={(e) => setRoomCapacity(Math.max(1, Number(e.target.value)))}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              type="submit"
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#0B1F3A] px-3 py-2 text-xs font-bold text-white hover:bg-[#153864]"
            >
              <Plus className="h-4 w-4 text-[#EAB308]" />
              <span>{editingRoomId ? 'Simpan' : 'Tambah'}</span>
            </button>
            {editingRoomId && (
              <button
                type="button"
                onClick={resetRoomForm}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
              >
                Batal
              </button>
            )}
          </div>
          <div className="sm:col-span-2 lg:col-span-6">
            <input
              type="text"
              placeholder="Fasilitas ruangan (mis. AC, Papan Tulis, Layar Proyeksi)"
              value={roomFacilities}
              onChange={(e) => setRoomFacilities(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs"
            />
          </div>
        </form>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {rooms.map((r) => (
            <div
              key={r.id}
              className="flex items-center justify-between rounded-xl border border-slate-200 p-3 text-xs"
            >
              <div>
                <div className="font-extrabold text-[#0B1F3A]">{r.code}</div>
                <div className="text-slate-600">
                  {r.building} • {r.floor} • {r.capacity} org
                </div>
              </div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingRoomId(r.id);
                    setRoomCode(r.code);
                    setRoomName(r.name);
                    setRoomBuilding(r.building);
                    setRoomFloor(r.floor);
                    setRoomCapacity(r.capacity);
                    setRoomFacilities(r.facilities);
                  }}
                  className="rounded-lg border border-slate-300 px-2 py-1 font-semibold text-slate-700 hover:bg-slate-100"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteRoom(r.id, r.code)}
                  className="rounded-lg border border-rose-200 px-2 py-1 font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
