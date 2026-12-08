import crypto from 'node:crypto';
import { Router } from 'express';
import { getDb } from '../db.js';
import {
  getAppSettings,
  getInventoryAvailability,
  getRoomsAvailability,
  hydrateBookings,
} from '../queries.js';
import { saveBase64Image } from '../upload.js';
import { checkAvailabilityAndConflicts, isValidLocalDateTime } from '../validation.js';

export const publicRouter = Router();

function getDefaultRangeNow(): { startDatetime: string; endDatetime: string; date: string } {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  const hh = pad(now.getHours());
  const nextHh = pad(Math.min(23, now.getHours() + 2));
  return {
    date,
    startDatetime: `${date}T${hh}:00`,
    endDatetime: `${date}T${nextHh}:59`,
  };
}

publicRouter.get('/settings', (_req, res) => {
  const db = getDb();
  res.json(getAppSettings(db));
});

publicRouter.get('/rooms', (req, res) => {
  const db = getDb();
  const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
    ? req.query.date
    : undefined;
  const startDatetime = typeof req.query.start === 'string' && isValidLocalDateTime(req.query.start)
    ? req.query.start
    : undefined;
  const endDatetime = typeof req.query.end === 'string' && isValidLocalDateTime(req.query.end)
    ? req.query.end
    : undefined;

  const rooms = getRoomsAvailability(db, {
    date: date ?? (!startDatetime ? getDefaultRangeNow().date : undefined),
    startDatetime,
    endDatetime,
    includeInactive: false,
  });
  res.json({ rooms });
});

publicRouter.get('/rooms/:id/schedule', (req, res) => {
  const db = getDb();
  const roomId = Number(req.params.id);
  if (!Number.isInteger(roomId) || roomId <= 0) {
    res.status(400).json({ error: 'ID ruangan tidak valid.' });
    return;
  }

  const room = db
    .prepare('SELECT * FROM rooms WHERE id = ? AND is_active = 1')
    .get(roomId) as Record<string, unknown> | undefined;

  if (!room) {
    res.status(404).json({ error: 'Ruangan tidak ditemukan.' });
    return;
  }

  const dateFilter =
    typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
      ? req.query.date
      : null;

  const dayStart = dateFilter ? `${dateFilter}T00:00` : null;
  const dayEnd = dateFilter ? `${dateFilter}T23:59` : null;

  const bookingSlots = db
    .prepare(
      `SELECT
         b.booking_code AS referenceCode,
         b.borrower_name AS borrowerName,
         b.prodi,
         b.purpose,
         b.status,
         b.start_datetime AS startDatetime,
         b.end_datetime AS endDatetime
       FROM booking_rooms br
       JOIN bookings b ON b.id = br.booking_id
       WHERE br.room_id = ?
         AND b.status IN ('Disetujui', 'Sedang Dipinjam', 'Menunggu Persetujuan')
         ${dayStart && dayEnd ? 'AND b.start_datetime <= ? AND b.end_datetime >= ?' : ''}
       ORDER BY b.start_datetime ASC`
    )
    .all(...(dayStart && dayEnd ? [roomId, dayEnd, dayStart] : [roomId])) as Array<{
    referenceCode: string;
    borrowerName: string;
    prodi: string;
    purpose: string;
    status: string;
    startDatetime: string;
    endDatetime: string;
  }>;

  const lockSlots = db
    .prepare(
      `SELECT
         id,
         reason,
         locked_by AS lockedBy,
         start_datetime AS startDatetime,
         end_datetime AS endDatetime
       FROM manual_locks
       WHERE is_active = 1
         AND lock_type = 'room'
         AND room_id = ?
         ${dayStart && dayEnd ? 'AND start_datetime <= ? AND end_datetime >= ?' : ''}
       ORDER BY start_datetime ASC`
    )
    .all(...(dayStart && dayEnd ? [roomId, dayEnd, dayStart] : [roomId])) as Array<{
    id: number;
    reason: string;
    lockedBy: string;
    startDatetime: string;
    endDatetime: string;
  }>;

  const slots = [
    ...bookingSlots.map((b) => ({
      slotType: b.status === 'Menunggu Persetujuan' ? ('pending' as const) : ('booking' as const),
      referenceCode: b.referenceCode,
      label:
        b.status === 'Menunggu Persetujuan'
          ? `Antrean Pengajuan (${b.prodi || b.borrowerName})`
          : `${b.borrowerName} (${b.prodi})${b.purpose ? ` — ${b.purpose}` : ''}`,
      status: b.status,
      startDatetime: b.startDatetime,
      endDatetime: b.endDatetime,
    })),
    ...lockSlots.map((l) => ({
      slotType: 'manual_lock' as const,
      referenceCode: `LOCK-${l.id}`,
      label: `Dikunci Admin: ${l.reason}`,
      status: 'Dikunci Admin',
      startDatetime: l.startDatetime,
      endDatetime: l.endDatetime,
    })),
  ].sort((a, b) => a.startDatetime.localeCompare(b.startDatetime));

  res.json({
    room: {
      id: Number(room.id),
      code: String(room.code),
      name: String(room.name),
      building: String(room.building),
      floor: String(room.floor),
      capacity: Number(room.capacity),
      facilities: String(room.facilities || ''),
    },
    slots,
  });
});

publicRouter.get('/inventory', (req, res) => {
  const db = getDb();
  const def = getDefaultRangeNow();
  const startDatetime =
    typeof req.query.start === 'string' && isValidLocalDateTime(req.query.start)
      ? req.query.start
      : def.startDatetime;
  const endDatetime =
    typeof req.query.end === 'string' && isValidLocalDateTime(req.query.end) && req.query.end > startDatetime
      ? req.query.end
      : def.endDatetime > startDatetime
      ? def.endDatetime
      : `${startDatetime.slice(0, 10)}T23:59`;

  const items = getInventoryAvailability(db, {
    startDatetime,
    endDatetime,
    includeInactive: false,
  });
  res.json({ startDatetime, endDatetime, items });
});

publicRouter.post('/bookings/check-availability', (req, res) => {
  const db = getDb();
  const body = req.body ?? {};
  const startDatetime = String(body.startDatetime || '');
  const endDatetime = String(body.endDatetime || '');
  const roomIds = Array.isArray(body.roomIds) ? body.roomIds.map(Number) : [];
  const items = Array.isArray(body.items)
    ? body.items.map((it: { itemId?: unknown; quantity?: unknown }) => ({
        itemId: Number(it.itemId),
        quantity: Number(it.quantity),
      }))
    : [];
  const excludeBookingId =
    typeof body.excludeBookingId === 'number' && body.excludeBookingId > 0
      ? body.excludeBookingId
      : undefined;

  const result = checkAvailabilityAndConflicts(db, {
    startDatetime,
    endDatetime,
    roomIds,
    items,
    excludeBookingId,
  });

  res.json(result);
});

publicRouter.post('/bookings', (req, res) => {
  const db = getDb();
  const body = req.body ?? {};

  const borrowerName = String(body.borrowerName || '').trim();
  const nim = String(body.nim || '').trim();
  const prodi = String(body.prodi || '').trim();
  const className = String(body.className || '').trim();
  const phone = String(body.phone || '').trim();
  const startDatetime = String(body.startDatetime || '').trim();
  const endDatetime = String(body.endDatetime || '').trim();
  const usageLocation = String(body.usageLocation || '').trim();
  const collateralType = String(body.collateralType || '').trim().toUpperCase();
  const collateralPhotoDataUrl = String(body.collateralPhotoDataUrl || '').trim();
  const collateralNote = String(body.collateralNote || '').trim();
  const purpose = String(body.purpose || '').trim();

  const roomIds: number[] = Array.isArray(body.roomIds)
    ? Array.from(new Set(body.roomIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)))
    : [];

  const rawItems: Array<{ itemId: number; quantity: number }> = Array.isArray(body.items)
    ? body.items
        .map((it: { itemId?: unknown; quantity?: unknown }) => ({
          itemId: Number(it.itemId),
          quantity: Number(it.quantity),
        }))
        .filter((it: { itemId: number; quantity: number }) => Number.isInteger(it.itemId) && it.itemId > 0 && Number.isInteger(it.quantity) && it.quantity > 0)
    : [];

  // Merge duplicate itemIds
  const mergedItemMap = new Map<number, number>();
  for (const it of rawItems) {
    mergedItemMap.set(it.itemId, (mergedItemMap.get(it.itemId) ?? 0) + it.quantity);
  }
  const items = Array.from(mergedItemMap.entries()).map(([itemId, quantity]) => ({ itemId, quantity }));

  if (!borrowerName || !nim || !prodi || !className || !phone) {
    res.status(400).json({
      error: 'Lengkapi seluruh identitas peminjam (Nama Lengkap, NIM, Prodi, Kelas, dan Nomor HP).',
    });
    return;
  }

  if (!isValidLocalDateTime(startDatetime) || !isValidLocalDateTime(endDatetime)) {
    res.status(400).json({ error: 'Tanggal dan jam mulai/pengembalian tidak valid.' });
    return;
  }

  if (endDatetime <= startDatetime) {
    res.status(400).json({ error: 'Tanggal & jam pengembalian harus setelah waktu mulai pinjam.' });
    return;
  }

  if (roomIds.length === 0 && items.length === 0) {
    res.status(400).json({
      error: 'Pilih minimal satu ruangan atau satu barang inventaris yang ingin dipinjam.',
    });
    return;
  }

  if (items.length > 0 && !usageLocation) {
    res.status(400).json({
      error: 'Lokasi pemakaian alat wajib diisi jika Anda meminjam barang inventaris.',
    });
    return;
  }

  if (!['KTP', 'SIM', 'KTM'].includes(collateralType)) {
    res.status(400).json({ error: 'Jenis jaminan harus dipilih (KTP, SIM, atau KTM).' });
    return;
  }

  if (!collateralPhotoDataUrl) {
    res.status(400).json({ error: 'Foto kartu jaminan (KTP/SIM/KTM) wajib diunggah.' });
    return;
  }

  let collateralPhotoUrl = '';
  try {
    collateralPhotoUrl = saveBase64Image(collateralPhotoDataUrl, 'jaminan');
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Gagal memproses foto jaminan.',
    });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');

    // Verify all selected rooms exist and are active
    for (const rid of roomIds) {
      const rRow = db.prepare('SELECT id FROM rooms WHERE id = ? AND is_active = 1').get(rid);
      if (!rRow) {
        db.exec('ROLLBACK');
        res.status(400).json({ error: `Ruangan dengan ID ${rid} tidak tersedia.` });
        return;
      }
    }

    const validation = checkAvailabilityAndConflicts(db, {
      startDatetime,
      endDatetime,
      roomIds,
      items,
    });

    if (!validation.valid) {
      db.exec('ROLLBACK');
      res.status(409).json({
        error: validation.messages[0] || 'Jadwal ruangan atau stok alat tidak mencukupi.',
        validation,
      });
      return;
    }

    const dateStamp = startDatetime.slice(0, 10).replace(/-/g, '');
    const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
    const bookingCode = `SPJ-${dateStamp}-${suffix}`;
    const ts = new Date().toISOString();

    const insertResult = db
      .prepare(
        `INSERT INTO bookings (
          booking_code, borrower_name, nim, prodi, class_name, phone,
          start_datetime, end_datetime, usage_location,
          collateral_type, collateral_photo_url, collateral_note, purpose,
          status, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Menunggu Persetujuan', ?, ?)`
      )
      .run(
        bookingCode,
        borrowerName,
        nim,
        prodi,
        className,
        phone,
        startDatetime,
        endDatetime,
        usageLocation,
        collateralType,
        collateralPhotoUrl,
        collateralNote,
        purpose,
        ts,
        ts
      );

    const bookingId = Number(insertResult.lastInsertRowid);

    const insertRoom = db.prepare('INSERT INTO booking_rooms (booking_id, room_id) VALUES (?, ?)');
    for (const rid of roomIds) {
      insertRoom.run(bookingId, rid);
    }

    const insertItem = db.prepare(
      'INSERT INTO booking_items (booking_id, item_id, quantity) VALUES (?, ?, ?)'
    );
    for (const it of items) {
      insertItem.run(bookingId, it.itemId, it.quantity);
    }

    db.exec('COMMIT');

    const created = hydrateBookings(db, {
      whereSql: 'id = ?',
      args: [bookingId],
      publicView: true,
    })[0];

    res.status(201).json({
      message: 'Pengajuan peminjaman berhasil dikirim dan menunggu persetujuan Admin Tendik.',
      booking: created,
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Terjadi kesalahan saat menyimpan pengajuan.',
    });
  }
});

publicRouter.get('/bookings/track', (req, res) => {
  const db = getDb();
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const codesParam = typeof req.query.codes === 'string' ? req.query.codes.trim() : '';

  if (!q && !codesParam) {
    const recent = hydrateBookings(db, {
      limit: 15,
      publicView: true,
    });
    res.json({ bookings: recent });
    return;
  }

  if (codesParam && !q) {
    const codes = codesParam
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean)
      .slice(0, 20);
    if (codes.length === 0) {
      res.json({ bookings: [] });
      return;
    }
    const placeholders = codes.map(() => '?').join(',');
    const bookings = hydrateBookings(db, {
      whereSql: `booking_code IN (${placeholders})`,
      args: codes,
      publicView: true,
    });
    res.json({ bookings });
    return;
  }

  const pattern = `%${q}%`;
  const bookings = hydrateBookings(db, {
    whereSql: '(booking_code LIKE ? OR nim LIKE ? OR borrower_name LIKE ?)',
    args: [pattern, pattern, pattern],
    limit: 50,
    publicView: true,
  });
  res.json({ bookings });
});

publicRouter.post('/bookings/:bookingCode/request-return', (req, res) => {
  const db = getDb();
  const bookingCode = String(req.params.bookingCode || '').trim();
  const nim = String(req.body?.nim || '').trim();
  const note = String(req.body?.note || '').trim();

  if (!bookingCode || !nim) {
    res.status(400).json({ error: 'Kode pengajuan dan NIM wajib diisi untuk konfirmasi pengembalian.' });
    return;
  }

  const row = db
    .prepare('SELECT id, nim, status, return_requested FROM bookings WHERE booking_code = ?')
    .get(bookingCode) as
    | { id: number; nim: string; status: string; return_requested: number }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Pengajuan peminjaman tidak ditemukan.' });
    return;
  }

  if (row.nim.toLowerCase() !== nim.toLowerCase()) {
    res.status(403).json({ error: 'NIM tidak cocok dengan data pengajuan ini.' });
    return;
  }

  if (row.status !== 'Sedang Dipinjam') {
    res.status(400).json({
      error: `Pengembalian hanya dapat diajukan saat status peminjaman "Sedang Dipinjam" (status saat ini: ${row.status}).`,
    });
    return;
  }

  const ts = new Date().toISOString();
  db.prepare(
    `UPDATE bookings
     SET return_requested = 1,
         return_requested_at = ?,
         return_request_note = ?,
         updated_at = ?
     WHERE id = ?`
  ).run(ts, note || 'Peminjam mengajukan pengembalian ruang/alat.', ts, row.id);

  const updated = hydrateBookings(db, {
    whereSql: 'id = ?',
    args: [row.id],
    publicView: true,
  })[0];

  res.json({
    message: 'Konfirmasi pengembalian berhasil dikirim. Silakan serahkan alat/kunci ke Tendik Sarpras untuk verifikasi akhir.',
    booking: updated,
  });
});
