import React, { useEffect, useState } from 'react';
import { Calendar, Clock, Lock, MapPin, PlusCircle, Users, X } from 'lucide-react';
import type { RoomAvailability, RoomSlot } from '../types';
import { apiRequest } from '../utils/api';
import {
  formatIndonesianDate,
  formatRangeDisplay,
  getDayNameId,
  getTodayLocalDate,
} from '../utils/format';

interface RoomAvailabilityModalProps {
  room: RoomAvailability | null;
  initialDate: string;
  onClose: () => void;
  onSelectForBooking: (room: RoomAvailability) => void;
}

const OPERATING_HOURS = Array.from({ length: 15 }, (_, idx) => 7 + idx); // 07:00 - 21:00

export const RoomAvailabilityModal: React.FC<RoomAvailabilityModalProps> = ({
  room,
  initialDate,
  onClose,
  onSelectForBooking,
}) => {
  const [selectedDate, setSelectedDate] = useState(initialDate || getTodayLocalDate());
  const [showAllUpcoming, setShowAllUpcoming] = useState(false);
  const [slots, setSlots] = useState<RoomSlot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setSelectedDate(initialDate || getTodayLocalDate());
  }, [initialDate, room?.id]);

  useEffect(() => {
    if (!room) return;
    let active = true;
    setLoading(true);
    setError('');

    const qs = showAllUpcoming ? '' : `?date=${encodeURIComponent(selectedDate)}`;
    apiRequest<{ slots: RoomSlot[] }>(`/api/rooms/${room.id}/schedule${qs}`)
      .then((res) => {
        if (active) setSlots(res.slots);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Gagal memuat jadwal ruangan.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [room, selectedDate, showAllUpcoming]);

  if (!room) return null;

  const lockedSlots = slots.filter((s) => s.slotType !== 'pending');
  const pendingSlots = slots.filter((s) => s.slotType === 'pending');

  const isHourOccupied = (hour: number) => {
    const pad = (n: number) => String(n).padStart(2, '0');
    const slotStart = `${selectedDate}T${pad(hour)}:00`;
    const slotEnd = `${selectedDate}T${pad(hour + 1)}:00`;

    const hardLock = lockedSlots.find(
      (s) => s.startDatetime < slotEnd && s.endDatetime > slotStart
    );
    if (hardLock) return { type: 'locked' as const, slot: hardLock };

    const pending = pendingSlots.find(
      (s) => s.startDatetime < slotEnd && s.endDatetime > slotStart
    );
    if (pending) return { type: 'pending' as const, slot: pending };

    return { type: 'free' as const, slot: null };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#D4AF37]/30 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-[#0B1F3A] px-6 py-4 text-white">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-md bg-[#D4AF37] px-2.5 py-0.5 text-xs font-extrabold text-[#0B1F3A]">
                {room.code}
              </span>
              <span className="text-xs text-slate-300">
                {room.building} • {room.floor}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-white">{room.name}</h2>
            <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1">
                <Users className="h-3.5 w-3.5 text-[#EAB308]" />
                Kapasitas {room.capacity} orang
              </span>
              {room.facilities && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#EAB308]" />
                  {room.facilities}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-300 transition hover:bg-white/10 hover:text-white"
            aria-label="Tutup detail jadwal ruangan"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Date Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <div className="flex flex-wrap items-center gap-3">
              <label className="text-xs font-semibold uppercase tracking-wide text-slate-600">
                Pilih Tanggal Jadwal:
              </label>
              <input
                type="date"
                value={selectedDate}
                disabled={showAllUpcoming}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 focus:border-[#0B1F3A] focus:outline-none disabled:opacity-50"
              />
              {!showAllUpcoming && (
                <span className="text-sm font-semibold text-[#0B1F3A]">
                  {formatIndonesianDate(selectedDate)}
                </span>
              )}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={showAllUpcoming}
                onChange={(e) => setShowAllUpcoming(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-[#0B1F3A] focus:ring-[#0B1F3A]"
              />
              <span>Tampilkan semua tanggal terkunci</span>
            </label>
          </div>

          {/* Hourly Visual Bar for Selected Date */}
          {!showAllUpcoming && (
            <div>
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#0B1F3A]">
                  <Clock className="h-4 w-4 text-[#D4AF37]" />
                  <span>Peta Jam Kosong &amp; Terkunci ({getDayNameId(selectedDate)})</span>
                </h3>
                <div className="flex items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1 text-emerald-700">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Kosong
                  </span>
                  <span className="inline-flex items-center gap-1 text-rose-700">
                    <span className="h-2.5 w-2.5 rounded-sm bg-rose-600" /> Terkunci
                  </span>
                  <span className="inline-flex items-center gap-1 text-amber-700">
                    <span className="h-2.5 w-2.5 rounded-sm bg-amber-400" /> Antrean
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-8 md:grid-cols-15">
                {OPERATING_HOURS.map((hour) => {
                  const status = isHourOccupied(hour);
                  const pad = (n: number) => String(n).padStart(2, '0');
                  const label = `${pad(hour)}.00`;
                  const bgClass =
                    status.type === 'locked'
                      ? 'border-rose-300 bg-rose-100 text-rose-900'
                      : status.type === 'pending'
                      ? 'border-amber-300 bg-amber-100 text-amber-900'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-800';
                  return (
                    <div
                      key={hour}
                      title={
                        status.slot
                          ? `${label} - ${status.slot.label}`
                          : `${label} WIB - Jam Kosong / Tersedia`
                      }
                      className={`rounded-lg border px-1.5 py-2 text-center text-[11px] font-semibold ${bgClass}`}
                    >
                      <div>{label}</div>
                      <div className="mt-0.5 text-[9px] font-normal opacity-80">
                        {status.type === 'locked'
                          ? 'Kunci'
                          : status.type === 'pending'
                          ? 'Antre'
                          : 'Kosong'}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Detailed Locked Slots Table */}
          <div>
            <h3 className="mb-2.5 flex items-center gap-1.5 text-sm font-bold text-[#0B1F3A]">
              <Lock className="h-4 w-4 text-rose-600" />
              <span>
                Rincian Jadwal Terkunci &amp; Terpakai (Hari, Tanggal, dan Jam)
              </span>
            </h3>

            {loading ? (
              <div className="rounded-xl border border-slate-200 p-6 text-center text-sm text-slate-500">
                Memuat jadwal ruangan...
              </div>
            ) : error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                {error}
              </div>
            ) : !Array.isArray(slots) || slots.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 text-center">
                <p className="text-sm font-semibold text-emerald-900">
                  Ruangan {room.code} sepenuhnya kosong{' '}
                  {showAllUpcoming ? 'pada jadwal mendatang.' : `pada ${formatIndonesianDate(selectedDate)}.`}
                </p>
                <p className="mt-1 text-xs text-emerald-700">
                  Seluruh jam operasional tersedia untuk diajukan peminjaman.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {(Array.isArray(slots) ? slots : []).map((slot, idx) => (
                  <div
                    key={`${slot.referenceCode}-${idx}`}
                    className={`flex flex-col justify-between gap-2 rounded-xl border p-3.5 sm:flex-row sm:items-center ${
                      slot.slotType === 'pending'
                        ? 'border-amber-200 bg-amber-50/60'
                        : 'border-rose-200 bg-rose-50/60'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${
                            slot.slotType === 'pending'
                              ? 'bg-amber-200 text-amber-900'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {slot.status}
                        </span>
                        <span className="text-xs font-mono font-semibold text-slate-600">
                          {slot.referenceCode}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                        <Calendar className="h-4 w-4 text-[#0B1F3A]" />
                        <span>{formatRangeDisplay(slot.startDatetime, slot.endDatetime)}</span>
                      </div>
                      <p className="text-xs text-slate-700">{slot.label}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={() => {
              onSelectForBooking(room);
              onClose();
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0B1F3A] px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-[#153864]"
          >
            <PlusCircle className="h-4 w-4 text-[#EAB308]" />
            <span>Pilih {room.code} ke Formulir</span>
          </button>
        </div>
      </div>
    </div>
  );
};
