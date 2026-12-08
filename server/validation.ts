import type { DatabaseSync } from 'node:sqlite';

export const LOCKING_BOOKING_STATUSES = ['Disetujui', 'Sedang Dipinjam'] as const;

export interface RoomConflict {
  roomId: number;
  roomCode: string;
  source: 'booking' | 'manual_lock';
  referenceCode: string;
  label: string;
  startDatetime: string;
  endDatetime: string;
}

export interface ItemAvailability {
  itemId: number;
  itemName: string;
  totalStock: number;
  borrowedQty: number;
  lockedQty: number;
  usedQty: number;
  availableStock: number;
  requestedQty: number;
  isEnough: boolean;
}

export interface ValidationResult {
  valid: boolean;
  roomConflicts: RoomConflict[];
  itemShortages: ItemAvailability[];
  itemAvailabilities: ItemAvailability[];
  messages: string[];
}

const HARI_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const BULAN_ID = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

export function isValidLocalDateTime(val: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(val)) return false;
  const [datePart, timePart] = val.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = timePart.split(':').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31 || hh < 0 || hh > 23 || mm < 0 || mm > 59) return false;
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  return (
    dt.getFullYear() === y &&
    dt.getMonth() === m - 1 &&
    dt.getDate() === d &&
    dt.getHours() === hh &&
    dt.getMinutes() === mm
  );
}

export function formatIndonesianDateTime(val: string): string {
  if (!isValidLocalDateTime(val)) return val;
  const [datePart, timePart] = val.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayName = HARI_ID[dt.getDay()];
  const monthName = BULAN_ID[m - 1];
  return `${dayName}, ${d} ${monthName} ${y} pukul ${timePart.replace(':', '.')}`;
}

export function formatTimeRangeShort(start: string, end: string): string {
  const sDate = start.slice(0, 10);
  const eDate = end.slice(0, 10);
  const sTime = start.slice(11, 16).replace(':', '.');
  const eTime = end.slice(11, 16).replace(':', '.');
  if (sDate === eDate) {
    return `${formatIndonesianDateTime(start)} - ${eTime}`;
  }
  return `${formatIndonesianDateTime(start)} s.d. ${formatIndonesianDateTime(end)}`;
}

export function checkAvailabilityAndConflicts(
  db: DatabaseSync,
  params: {
    startDatetime: string;
    endDatetime: string;
    roomIds: number[];
    items: Array<{ itemId: number; quantity: number }>;
    excludeBookingId?: number;
    excludeLockId?: number;
  }
): ValidationResult {
  const { startDatetime, endDatetime, roomIds, items, excludeBookingId, excludeLockId } = params;
  const messages: string[] = [];

  if (!isValidLocalDateTime(startDatetime) || !isValidLocalDateTime(endDatetime)) {
    return {
      valid: false,
      roomConflicts: [],
      itemShortages: [],
      itemAvailabilities: [],
      messages: ['Format tanggal dan jam mulai/kembali tidak valid.'],
    };
  }

  if (endDatetime <= startDatetime) {
    return {
      valid: false,
      roomConflicts: [],
      itemShortages: [],
      itemAvailabilities: [],
      messages: ['Waktu pengembalian harus lebih akhir daripada waktu mulai pinjam.'],
    };
  }

  const roomConflicts: RoomConflict[] = [];
  const uniqueRoomIds = Array.from(new Set(roomIds.filter((id) => Number.isInteger(id) && id > 0)));

  if (uniqueRoomIds.length > 0) {
    const placeholders = uniqueRoomIds.map(() => '?').join(',');

    const bookingConflicts = db.prepare(`
      SELECT
        r.id AS room_id,
        r.code AS room_code,
        b.booking_code,
        b.borrower_name,
        b.start_datetime,
        b.end_datetime
      FROM booking_rooms br
      JOIN bookings b ON b.id = br.booking_id
      JOIN rooms r ON r.id = br.room_id
      WHERE br.room_id IN (${placeholders})
        AND b.status IN ('Disetujui', 'Sedang Dipinjam')
        AND b.start_datetime < ?
        AND b.end_datetime > ?
        ${excludeBookingId ? 'AND b.id != ?' : ''}
    `);

    const bookingArgs: (string | number)[] = [...uniqueRoomIds, endDatetime, startDatetime];
    if (excludeBookingId) bookingArgs.push(excludeBookingId);

    const bRows = bookingConflicts.all(...bookingArgs) as Array<{
      room_id: number;
      room_code: string;
      booking_code: string;
      borrower_name: string;
      start_datetime: string;
      end_datetime: string;
    }>;

    for (const row of bRows) {
      const conflict: RoomConflict = {
        roomId: row.room_id,
        roomCode: row.room_code,
        source: 'booking',
        referenceCode: row.booking_code,
        label: `Dipakai ${row.borrower_name} (${row.booking_code})`,
        startDatetime: row.start_datetime,
        endDatetime: row.end_datetime,
      };
      roomConflicts.push(conflict);
      messages.push(
        `Ruang ${row.room_code} bentrok dengan peminjaman ${row.booking_code} (${formatTimeRangeShort(row.start_datetime, row.end_datetime)}).`
      );
    }

    const lockConflicts = db.prepare(`
      SELECT
        ml.id AS lock_id,
        r.id AS room_id,
        r.code AS room_code,
        ml.reason,
        ml.start_datetime,
        ml.end_datetime
      FROM manual_locks ml
      JOIN rooms r ON r.id = ml.room_id
      WHERE ml.is_active = 1
        AND ml.lock_type = 'room'
        AND ml.room_id IN (${placeholders})
        AND ml.start_datetime < ?
        AND ml.end_datetime > ?
        ${excludeLockId ? 'AND ml.id != ?' : ''}
    `);

    const lockArgs: (string | number)[] = [...uniqueRoomIds, endDatetime, startDatetime];
    if (excludeLockId) lockArgs.push(excludeLockId);

    const lRows = lockConflicts.all(...lockArgs) as Array<{
      lock_id: number;
      room_id: number;
      room_code: string;
      reason: string;
      start_datetime: string;
      end_datetime: string;
    }>;

    for (const row of lRows) {
      const conflict: RoomConflict = {
        roomId: row.room_id,
        roomCode: row.room_code,
        source: 'manual_lock',
        referenceCode: `LOCK-${row.lock_id}`,
        label: `Dikunci Admin: ${row.reason}`,
        startDatetime: row.start_datetime,
        endDatetime: row.end_datetime,
      };
      roomConflicts.push(conflict);
      messages.push(
        `Ruang ${row.room_code} sedang dikunci Admin (${row.reason}) pada ${formatTimeRangeShort(row.start_datetime, row.end_datetime)}.`
      );
    }
  }

  const itemAvailabilities: ItemAvailability[] = [];
  const itemShortages: ItemAvailability[] = [];

  const mergedItems = new Map<number, number>();
  for (const it of items) {
    if (!Number.isInteger(it.itemId) || it.itemId <= 0) continue;
    if (!Number.isInteger(it.quantity) || it.quantity <= 0) continue;
    mergedItems.set(it.itemId, (mergedItems.get(it.itemId) ?? 0) + it.quantity);
  }

  for (const [itemId, requestedQty] of mergedItems.entries()) {
    const itemRow = db
      .prepare('SELECT id, name, total_stock, is_active FROM inventory_items WHERE id = ?')
      .get(itemId) as { id: number; name: string; total_stock: number; is_active: number } | undefined;

    if (!itemRow || !itemRow.is_active) {
      messages.push(`Barang inventaris dengan ID ${itemId} tidak ditemukan atau tidak aktif.`);
      const missing: ItemAvailability = {
        itemId,
        itemName: `Item #${itemId}`,
        totalStock: 0,
        borrowedQty: 0,
        lockedQty: 0,
        usedQty: 0,
        availableStock: 0,
        requestedQty,
        isEnough: false,
      };
      itemAvailabilities.push(missing);
      itemShortages.push(missing);
      continue;
    }

    const borrowedSql = `
      SELECT COALESCE(SUM(bi.quantity), 0) AS qty
      FROM booking_items bi
      JOIN bookings b ON b.id = bi.booking_id
      WHERE bi.item_id = ?
        AND b.status IN ('Disetujui', 'Sedang Dipinjam')
        AND b.start_datetime < ?
        AND b.end_datetime > ?
        ${excludeBookingId ? 'AND b.id != ?' : ''}
    `;
    const borrowedArgs: (string | number)[] = [itemId, endDatetime, startDatetime];
    if (excludeBookingId) borrowedArgs.push(excludeBookingId);
    const borrowedQty = (db.prepare(borrowedSql).get(...borrowedArgs) as { qty: number }).qty;

    const lockedSql = `
      SELECT COALESCE(SUM(ml.quantity), 0) AS qty
      FROM manual_locks ml
      WHERE ml.is_active = 1
        AND ml.lock_type = 'item'
        AND ml.item_id = ?
        AND ml.start_datetime < ?
        AND ml.end_datetime > ?
        ${excludeLockId ? 'AND ml.id != ?' : ''}
    `;
    const lockedArgs: (string | number)[] = [itemId, endDatetime, startDatetime];
    if (excludeLockId) lockedArgs.push(excludeLockId);
    const lockedQty = (db.prepare(lockedSql).get(...lockedArgs) as { qty: number }).qty;

    const usedQty = borrowedQty + lockedQty;
    const availableStock = Math.max(0, itemRow.total_stock - usedQty);
    const isEnough = requestedQty <= availableStock;

    const availability: ItemAvailability = {
      itemId: itemRow.id,
      itemName: itemRow.name,
      totalStock: itemRow.total_stock,
      borrowedQty,
      lockedQty,
      usedQty,
      availableStock,
      requestedQty,
      isEnough,
    };
    itemAvailabilities.push(availability);

    if (!isEnough) {
      itemShortages.push(availability);
      messages.push(
        `Stok ${itemRow.name} tidak mencukupi: diminta ${requestedQty}, tersisa ${availableStock} dari total ${itemRow.total_stock} pada jadwal tersebut.`
      );
    }
  }

  return {
    valid: roomConflicts.length === 0 && itemShortages.length === 0 && messages.length === 0,
    roomConflicts,
    itemShortages,
    itemAvailabilities,
    messages,
  };
}

export function getActiveItemCommittedCount(
  db: DatabaseSync,
  itemId: number,
  referenceDatetime: string
): { borrowedQty: number; lockedQty: number; totalCommitted: number } {
  const borrowedQty = (
    db
      .prepare(`
        SELECT COALESCE(SUM(bi.quantity), 0) AS qty
        FROM booking_items bi
        JOIN bookings b ON b.id = bi.booking_id
        WHERE bi.item_id = ?
          AND b.status IN ('Disetujui', 'Sedang Dipinjam')
          AND b.end_datetime > ?
      `)
      .get(itemId, referenceDatetime) as { qty: number }
  ).qty;

  const lockedQty = (
    db
      .prepare(`
        SELECT COALESCE(SUM(ml.quantity), 0) AS qty
        FROM manual_locks ml
        WHERE ml.is_active = 1
          AND ml.lock_type = 'item'
          AND ml.item_id = ?
          AND ml.end_datetime > ?
      `)
      .get(itemId, referenceDatetime) as { qty: number }
  ).qty;

  return {
    borrowedQty,
    lockedQty,
    totalCommitted: borrowedQty + lockedQty,
  };
}
