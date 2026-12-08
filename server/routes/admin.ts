import { Router } from 'express';
import {
  ADMIN_PASSWORD,
  createSessionToken,
  formatAdminIdentity,
  getAdminFromRequest,
  requireAdmin,
  SESSION_COOKIE_NAME,
} from '../auth.js';
import { getDb } from '../db.js';
import {
  getAppSettings,
  getInventoryAvailability,
  getRoomsAvailability,
  hydrateBookings,
} from '../queries.js';
import { saveBase64Image } from '../upload.js';
import {
  checkAvailabilityAndConflicts,
  getActiveItemCommittedCount,
  isValidLocalDateTime,
} from '../validation.js';

export const adminRouter = Router();

function currentLocalDateTime(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

adminRouter.post('/login', (req, res) => {
  const body = req.body ?? {};
  const staffName = String(body.staffName || '').trim();
  const staffNip = String(body.staffNip || '').trim();
  const staffUnit = String(body.staffUnit || '').trim();
  const password = String(body.password || '');

  if (!staffName || !staffNip || !staffUnit) {
    res.status(400).json({
      error: 'Nama Petugas, NIP / ID Tendik, dan Unit / Jabatan Sarpras wajib diisi.',
    });
    return;
  }

  if (password !== ADMIN_PASSWORD) {
    res.status(401).json({
      error: 'Kata sandi Admin / Tendik Sarpras salah.',
    });
    return;
  }

  const token = createSessionToken({ staffName, staffNip, staffUnit });
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 1000 * 60 * 60 * 12,
  });

  res.json({
    message: `Selamat datang, ${staffName}.`,
    user: { staffName, staffNip, staffUnit },
  });
});

adminRouter.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
  res.json({ message: 'Berhasil keluar dari sesi Admin / Tendik.' });
});

adminRouter.get('/me', (req, res) => {
  const user = getAdminFromRequest(req);
  if (!user) {
    res.json({ authenticated: false, user: null });
    return;
  }
  res.json({
    authenticated: true,
    user: {
      staffName: user.staffName,
      staffNip: user.staffNip,
      staffUnit: user.staffUnit,
      loginAt: user.loginAt,
    },
  });
});

// Protect all routes below
adminRouter.use(requireAdmin);

adminRouter.get('/overview', (req, res) => {
  const db = getDb();
  const nowStr = currentLocalDateTime();
  const today = nowStr.slice(0, 10);

  const counts = db
    .prepare(
      `SELECT
        SUM(CASE WHEN status = 'Menunggu Persetujuan' THEN 1 ELSE 0 END) AS pendingCount,
        SUM(CASE WHEN status = 'Disetujui' THEN 1 ELSE 0 END) AS approvedCount,
        SUM(CASE WHEN status = 'Sedang Dipinjam' THEN 1 ELSE 0 END) AS activeLoanCount,
        SUM(CASE WHEN status = 'Sedang Dipinjam' AND return_requested = 1 THEN 1 ELSE 0 END) AS returnRequestedCount,
        SUM(CASE WHEN status = 'Selesai' THEN 1 ELSE 0 END) AS completedCount,
        SUM(CASE WHEN status = 'Ditolak' THEN 1 ELSE 0 END) AS rejectedCount
       FROM bookings`
    )
    .get() as Record<string, number | null>;

  const manualLocksCount = (
    db
      .prepare("SELECT COUNT(*) AS cnt FROM manual_locks WHERE is_active = 1 AND end_datetime >= ?")
      .get(nowStr) as { cnt: number }
  ).cnt;

  const rooms = getRoomsAvailability(db, {
    date: today,
    startDatetime: nowStr,
    endDatetime: `${today}T23:59`,
  });

  const lockedRoomsNow = rooms.filter((r) => !r.isAvailableForRange).length;

  res.json({
    stats: {
      pendingCount: Number(counts.pendingCount || 0),
      approvedCount: Number(counts.approvedCount || 0),
      activeLoanCount: Number(counts.activeLoanCount || 0),
      returnRequestedCount: Number(counts.returnRequestedCount || 0),
      completedCount: Number(counts.completedCount || 0),
      rejectedCount: Number(counts.rejectedCount || 0),
      manualLocksCount,
      lockedRoomsNow,
      totalRooms: rooms.length,
    },
    adminUser: req.adminUser,
  });
});

adminRouter.get('/bookings', (req, res) => {
  const db = getDb();
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const clauses: string[] = ['1=1'];
  const args: (string | number)[] = [];

  if (status && status !== 'Semua') {
    clauses.push('status = ?');
    args.push(status);
  }
  if (q) {
    const p = `%${q}%`;
    clauses.push('(booking_code LIKE ? OR borrower_name LIKE ? OR nim LIKE ? OR prodi LIKE ? OR usage_location LIKE ?)');
    args.push(p, p, p, p, p);
  }

  const bookings = hydrateBookings(db, {
    whereSql: clauses.join(' AND '),
    args,
    limit: 300,
    publicView: false,
  });

  res.json({ bookings });
});

adminRouter.put('/bookings/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID peminjaman tidak valid.' });
    return;
  }

  const existing = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Data peminjaman tidak ditemukan.' });
    return;
  }

  const body = req.body ?? {};
  const borrowerName = String(body.borrowerName ?? existing.borrower_name).trim();
  const nim = String(body.nim ?? existing.nim).trim();
  const prodi = String(body.prodi ?? existing.prodi).trim();
  const className = String(body.className ?? existing.class_name).trim();
  const phone = String(body.phone ?? existing.phone).trim();
  const startDatetime = String(body.startDatetime ?? existing.start_datetime).trim();
  const endDatetime = String(body.endDatetime ?? existing.end_datetime).trim();
  const usageLocation = String(body.usageLocation ?? existing.usage_location ?? '').trim();
  const collateralType = String(body.collateralType ?? existing.collateral_type).trim().toUpperCase();
  const collateralNote = String(body.collateralNote ?? existing.collateral_note ?? '').trim();
  const purpose = String(body.purpose ?? existing.purpose ?? '').trim();
  const adminNote = String(body.adminNote ?? existing.admin_note ?? '').trim();
  const forceSaveWarning = Boolean(body.forceSaveWarning);

  const roomIds: number[] = Array.isArray(body.roomIds)
    ? Array.from(new Set(body.roomIds.map(Number).filter((n: number) => Number.isInteger(n) && n > 0)))
    : (
        db.prepare('SELECT room_id FROM booking_rooms WHERE booking_id = ?').all(id) as Array<{ room_id: number }>
      ).map((r) => r.room_id);

  const rawItems: Array<{ itemId: number; quantity: number }> = Array.isArray(body.items)
    ? body.items
        .map((it: { itemId?: unknown; quantity?: unknown }) => ({
          itemId: Number(it.itemId),
          quantity: Number(it.quantity),
        }))
        .filter((it: { itemId: number; quantity: number }) => Number.isInteger(it.itemId) && it.itemId > 0 && Number.isInteger(it.quantity) && it.quantity > 0)
    : (
        db.prepare('SELECT item_id, quantity FROM booking_items WHERE booking_id = ?').all(id) as Array<{
          item_id: number;
          quantity: number;
        }>
      ).map((it) => ({ itemId: it.item_id, quantity: it.quantity }));

  const mergedMap = new Map<number, number>();
  for (const it of rawItems) {
    mergedMap.set(it.itemId, (mergedMap.get(it.itemId) ?? 0) + it.quantity);
  }
  const items = Array.from(mergedMap.entries()).map(([itemId, quantity]) => ({ itemId, quantity }));

  if (!borrowerName || !nim || !prodi || !className || !phone) {
    res.status(400).json({ error: 'Data identitas peminjam tidak boleh kosong.' });
    return;
  }

  if (!isValidLocalDateTime(startDatetime) || !isValidLocalDateTime(endDatetime)) {
    res.status(400).json({ error: 'Format tanggal & jam tidak valid.' });
    return;
  }

  if (endDatetime <= startDatetime) {
    res.status(400).json({ error: 'Waktu pengembalian harus lebih akhir daripada waktu mulai.' });
    return;
  }

  if (roomIds.length === 0 && items.length === 0) {
    res.status(400).json({ error: 'Peminjaman harus memiliki minimal satu ruangan atau satu alat.' });
    return;
  }

  if (items.length > 0 && !usageLocation) {
    res.status(400).json({ error: 'Lokasi pemakaian alat wajib diisi jika ada barang inventaris.' });
    return;
  }

  if (!['KTP', 'SIM', 'KTM'].includes(collateralType)) {
    res.status(400).json({ error: 'Jenis jaminan harus KTP, SIM, atau KTM.' });
    return;
  }

  let collateralPhotoUrl = String(existing.collateral_photo_url || '');
  if (typeof body.collateralPhotoDataUrl === 'string' && body.collateralPhotoDataUrl.trim()) {
    try {
      collateralPhotoUrl = saveBase64Image(body.collateralPhotoDataUrl.trim(), 'jaminan');
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui foto jaminan.' });
      return;
    }
  }

  const currentStatus = String(existing.status);
  const validation = checkAvailabilityAndConflicts(db, {
    startDatetime,
    endDatetime,
    roomIds,
    items,
    excludeBookingId: id,
  });

  const isLockingStatus = currentStatus === 'Disetujui' || currentStatus === 'Sedang Dipinjam';
  if (!validation.valid && (isLockingStatus || !forceSaveWarning)) {
    res.status(409).json({
      error: validation.messages[0] || 'Terjadi bentrok jadwal ruangan atau kekurangan stok alat.',
      requiresConfirmation: !isLockingStatus,
      validation,
    });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');
    const ts = new Date().toISOString();

    db.prepare(
      `UPDATE bookings
       SET borrower_name = ?,
           nim = ?,
           prodi = ?,
           class_name = ?,
           phone = ?,
           start_datetime = ?,
           end_datetime = ?,
           usage_location = ?,
           collateral_type = ?,
           collateral_photo_url = ?,
           collateral_note = ?,
           purpose = ?,
           admin_note = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(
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
      adminNote,
      ts,
      id
    );

    db.prepare('DELETE FROM booking_rooms WHERE booking_id = ?').run(id);
    const insRoom = db.prepare('INSERT INTO booking_rooms (booking_id, room_id) VALUES (?, ?)');
    for (const rid of roomIds) {
      insRoom.run(id, rid);
    }

    db.prepare('DELETE FROM booking_items WHERE booking_id = ?').run(id);
    const insItem = db.prepare('INSERT INTO booking_items (booking_id, item_id, quantity) VALUES (?, ?, ?)');
    for (const it of items) {
      insItem.run(id, it.itemId, it.quantity);
    }

    db.exec('COMMIT');

    const updated = hydrateBookings(db, { whereSql: 'id = ?', args: [id], publicView: false })[0];
    res.json({
      message: 'Data peminjaman & jadwal berhasil diperbarui.',
      warnings: validation.valid ? [] : validation.messages,
      booking: updated,
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Gagal memperbarui data peminjaman.',
    });
  }
});

adminRouter.post('/bookings/:id/status', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const action = String(req.body?.action || '').trim();
  const adminNote = String(req.body?.adminNote || '').trim();

  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID peminjaman tidak valid.' });
    return;
  }

  const booking = hydrateBookings(db, { whereSql: 'id = ?', args: [id], publicView: false })[0];
  if (!booking) {
    res.status(404).json({ error: 'Pengajuan peminjaman tidak ditemukan.' });
    return;
  }

  const adminIdentity = formatAdminIdentity(req.adminUser!);
  const ts = new Date().toISOString();

  if (action === 'approve') {
    if (booking.status !== 'Menunggu Persetujuan') {
      res.status(400).json({ error: `Hanya pengajuan berstatus "Menunggu Persetujuan" yang dapat disetujui.` });
      return;
    }

    const validation = checkAvailabilityAndConflicts(db, {
      startDatetime: booking.startDatetime,
      endDatetime: booking.endDatetime,
      roomIds: booking.rooms.map((r) => r.roomId),
      items: booking.items.map((i) => ({ itemId: i.itemId, quantity: i.quantity })),
      excludeBookingId: booking.id,
    });

    if (!validation.valid) {
      res.status(409).json({
        error: validation.messages[0] || 'Tidak dapat menyetujui karena bentrok jadwal atau stok alat tidak mencukupi.',
        validation,
      });
      return;
    }

    db.prepare(
      `UPDATE bookings
       SET status = 'Disetujui',
           approved_by = ?,
           admin_note = COALESCE(NULLIF(?, ''), admin_note),
           updated_at = ?
       WHERE id = ?`
    ).run(adminIdentity, adminNote, ts, id);
  } else if (action === 'reject') {
    if (!['Menunggu Persetujuan', 'Disetujui'].includes(booking.status)) {
      res.status(400).json({ error: 'Status pengajuan saat ini tidak dapat ditolak.' });
      return;
    }
    db.prepare(
      `UPDATE bookings
       SET status = 'Ditolak',
           approved_by = ?,
           admin_note = ?,
           updated_at = ?
       WHERE id = ?`
    ).run(adminIdentity, adminNote || 'Ditolak oleh Admin / Tendik Sarpras.', ts, id);
  } else if (action === 'handover') {
    if (booking.status !== 'Disetujui') {
      res.status(400).json({ error: 'Serah-terima hanya dapat dilakukan untuk pengajuan yang sudah Disetujui.' });
      return;
    }
    db.prepare(
      `UPDATE bookings
       SET status = 'Sedang Dipinjam',
           handover_by = ?,
           handover_at = ?,
           admin_note = COALESCE(NULLIF(?, ''), admin_note),
           updated_at = ?
       WHERE id = ?`
    ).run(adminIdentity, ts, adminNote, ts, id);
  } else if (action === 'complete') {
    if (!['Sedang Dipinjam', 'Disetujui'].includes(booking.status)) {
      res.status(400).json({ error: 'Pengembalian hanya dapat diselesaikan dari status Sedang Dipinjam atau Disetujui.' });
      return;
    }
    db.prepare(
      `UPDATE bookings
       SET status = 'Selesai',
           returned_by_admin = ?,
           returned_at = ?,
           admin_note = COALESCE(NULLIF(?, ''), admin_note),
           updated_at = ?
       WHERE id = ?`
    ).run(adminIdentity, ts, adminNote, ts, id);
  } else {
    res.status(400).json({ error: 'Aksi status tidak dikenali.' });
    return;
  }

  const updated = hydrateBookings(db, { whereSql: 'id = ?', args: [id], publicView: false })[0];
  res.json({
    message: `Status peminjaman ${updated.bookingCode} diperbarui menjadi "${updated.status}".`,
    booking: updated,
  });
});

adminRouter.delete('/bookings/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'ID tidak valid.' });
    return;
  }
  const result = db.prepare('DELETE FROM bookings WHERE id = ?').run(id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Data peminjaman tidak ditemukan.' });
    return;
  }
  res.json({ message: 'Data peminjaman berhasil dihapus.' });
});

// Master Data: Rooms
adminRouter.get('/rooms', (req, res) => {
  const db = getDb();
  const nowStr = currentLocalDateTime();
  const date = typeof req.query.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.date)
    ? req.query.date
    : nowStr.slice(0, 10);

  const rooms = getRoomsAvailability(db, {
    date,
    startDatetime: nowStr,
    endDatetime: `${date}T23:59`,
    includeInactive: true,
  });
  res.json({ rooms });
});

adminRouter.post('/rooms', (req, res) => {
  const db = getDb();
  const body = req.body ?? {};
  const code = String(body.code || '').trim().toUpperCase();
  const name = String(body.name || '').trim() || `Ruang Kuliah ${code}`;
  const building = String(body.building || 'Gedung MG1').trim();
  const floor = String(body.floor || 'Lantai 1').trim();
  const capacity = Number(body.capacity ?? 40);
  const facilities = String(body.facilities || '').trim();
  const isActive = body.isActive === false ? 0 : 1;

  if (!code) {
    res.status(400).json({ error: 'Kode ruangan wajib diisi.' });
    return;
  }
  if (!Number.isInteger(capacity) || capacity <= 0) {
    res.status(400).json({ error: 'Kapasitas ruangan harus angka bulat lebih dari 0.' });
    return;
  }

  const ts = new Date().toISOString();
  try {
    const resIns = db
      .prepare(
        `INSERT INTO rooms (code, name, building, floor, capacity, facilities, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(code, name, building, floor, capacity, facilities, isActive, ts, ts);
    res.status(201).json({
      message: `Ruangan ${code} berhasil ditambahkan.`,
      id: Number(resIns.lastInsertRowid),
    });
  } catch (err) {
    res.status(400).json({
      error: String(err).includes('UNIQUE')
        ? `Kode ruangan ${code} sudah terdaftar.`
        : 'Gagal menambahkan ruangan.',
    });
  }
});

adminRouter.put('/rooms/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Ruangan tidak ditemukan.' });
    return;
  }

  const body = req.body ?? {};
  const code = String(body.code ?? existing.code).trim().toUpperCase();
  const name = String(body.name ?? existing.name).trim();
  const building = String(body.building ?? existing.building).trim();
  const floor = String(body.floor ?? existing.floor).trim();
  const capacity = Number(body.capacity ?? existing.capacity);
  const facilities = String(body.facilities ?? existing.facilities).trim();
  const isActive = body.isActive === undefined ? Number(existing.is_active) : body.isActive ? 1 : 0;

  if (!code || !name || !Number.isInteger(capacity) || capacity <= 0) {
    res.status(400).json({ error: 'Kode, nama, dan kapasitas ruangan harus valid.' });
    return;
  }

  try {
    db.prepare(
      `UPDATE rooms
       SET code = ?, name = ?, building = ?, floor = ?, capacity = ?, facilities = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    ).run(code, name, building, floor, capacity, facilities, isActive, new Date().toISOString(), id);

    res.json({ message: `Data ruangan ${code} berhasil diperbarui.` });
  } catch (err) {
    res.status(400).json({
      error: String(err).includes('UNIQUE')
        ? `Kode ruangan ${code} sudah dipakai ruangan lain.`
        : 'Gagal memperbarui ruangan.',
    });
  }
});

adminRouter.delete('/rooms/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const activeUsage = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM booking_rooms br
         JOIN bookings b ON b.id = br.booking_id
         WHERE br.room_id = ? AND b.status IN ('Disetujui', 'Sedang Dipinjam')`
      )
      .get(id) as { cnt: number }
  ).cnt;

  if (activeUsage > 0) {
    res.status(409).json({
      error: 'Ruangan tidak dapat dihapus karena masih terikat pada peminjaman aktif/disetujui. Nonaktifkan atau selesaikan peminjaman terlebih dahulu.',
    });
    return;
  }

  const del = db.prepare('DELETE FROM rooms WHERE id = ?').run(id);
  if (del.changes === 0) {
    res.status(404).json({ error: 'Ruangan tidak ditemukan.' });
    return;
  }
  res.json({ message: 'Ruangan berhasil dihapus.' });
});

// Master Data: Inventory Items
adminRouter.get('/inventory', (req, res) => {
  const db = getDb();
  const nowStr = currentLocalDateTime();
  const startDatetime =
    typeof req.query.start === 'string' && isValidLocalDateTime(req.query.start)
      ? req.query.start
      : nowStr;
  const endDatetime =
    typeof req.query.end === 'string' && isValidLocalDateTime(req.query.end) && req.query.end > startDatetime
      ? req.query.end
      : `${startDatetime.slice(0, 10)}T23:59`;

  const items = getInventoryAvailability(db, {
    startDatetime,
    endDatetime,
    includeInactive: true,
  });
  res.json({ items });
});

adminRouter.post('/inventory', (req, res) => {
  const db = getDb();
  const body = req.body ?? {};
  const name = String(body.name || '').trim();
  const category = String(body.category || 'Umum').trim();
  const totalStock = Number(body.totalStock ?? 1);
  const unit = String(body.unit || 'unit').trim();
  const description = String(body.description || '').trim();
  const isActive = body.isActive === false ? 0 : 1;

  if (!name) {
    res.status(400).json({ error: 'Nama barang inventaris wajib diisi.' });
    return;
  }
  if (!Number.isInteger(totalStock) || totalStock < 0) {
    res.status(400).json({ error: 'Jumlah stok harus angka bulat minimal 0.' });
    return;
  }

  const ts = new Date().toISOString();
  try {
    const resIns = db
      .prepare(
        `INSERT INTO inventory_items (name, category, total_stock, unit, description, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(name, category, totalStock, unit, description, isActive, ts, ts);
    res.status(201).json({
      message: `Barang inventaris "${name}" berhasil ditambahkan.`,
      id: Number(resIns.lastInsertRowid),
    });
  } catch (err) {
    res.status(400).json({
      error: String(err).includes('UNIQUE')
        ? `Barang "${name}" sudah terdaftar.`
        : 'Gagal menambahkan barang inventaris.',
    });
  }
});

adminRouter.put('/inventory/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Barang inventaris tidak ditemukan.' });
    return;
  }

  const body = req.body ?? {};
  const name = String(body.name ?? existing.name).trim();
  const category = String(body.category ?? existing.category).trim();
  const totalStock = Number(body.totalStock ?? existing.total_stock);
  const unit = String(body.unit ?? existing.unit).trim();
  const description = String(body.description ?? existing.description).trim();
  const isActive = body.isActive === undefined ? Number(existing.is_active) : body.isActive ? 1 : 0;
  const forceReduceStock = Boolean(body.forceReduceStock);

  if (!name || !Number.isInteger(totalStock) || totalStock < 0) {
    res.status(400).json({ error: 'Nama barang dan jumlah stok harus valid (minimal 0).' });
    return;
  }

  const committed = getActiveItemCommittedCount(db, id, currentLocalDateTime());
  if (totalStock < committed.totalCommitted && !forceReduceStock) {
    res.status(409).json({
      error: `Peringatan Stok Aktif: Saat ini ada ${committed.totalCommitted} unit "${name}" yang sedang dipinjam/disetujui (${committed.borrowedQty}) atau dikunci Admin (${committed.lockedQty}). Mengubah stok menjadi ${totalStock} akan menabrak alokasi aktif.`,
      requiresConfirmation: true,
      committed,
    });
    return;
  }

  try {
    db.prepare(
      `UPDATE inventory_items
       SET name = ?, category = ?, total_stock = ?, unit = ?, description = ?, is_active = ?, updated_at = ?
       WHERE id = ?`
    ).run(name, category, totalStock, unit, description, isActive, new Date().toISOString(), id);

    res.json({ message: `Data barang "${name}" (stok: ${totalStock} ${unit}) berhasil diperbarui.` });
  } catch (err) {
    res.status(400).json({
      error: String(err).includes('UNIQUE')
        ? `Nama barang "${name}" sudah digunakan.`
        : 'Gagal memperbarui barang inventaris.',
    });
  }
});

adminRouter.delete('/inventory/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const activeUsage = (
    db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM booking_items bi
         JOIN bookings b ON b.id = bi.booking_id
         WHERE bi.item_id = ? AND b.status IN ('Disetujui', 'Sedang Dipinjam')`
      )
      .get(id) as { cnt: number }
  ).cnt;

  if (activeUsage > 0) {
    res.status(409).json({
      error: 'Barang tidak dapat dihapus karena masih sedang dipinjam atau disetujui pada jadwal aktif.',
    });
    return;
  }

  const del = db.prepare('DELETE FROM inventory_items WHERE id = ?').run(id);
  if (del.changes === 0) {
    res.status(404).json({ error: 'Barang inventaris tidak ditemukan.' });
    return;
  }
  res.json({ message: 'Barang inventaris berhasil dihapus.' });
});

// Manual Locks & Availability Monitoring
adminRouter.get('/locks', (req, res) => {
  const db = getDb();
  const nowStr = currentLocalDateTime();
  const startDatetime =
    typeof req.query.start === 'string' && isValidLocalDateTime(req.query.start)
      ? req.query.start
      : nowStr;
  const endDatetime =
    typeof req.query.end === 'string' && isValidLocalDateTime(req.query.end) && req.query.end > startDatetime
      ? req.query.end
      : `${startDatetime.slice(0, 10)}T23:59`;

  const manualLocks = db
    .prepare(
      `SELECT
         ml.*,
         r.code AS room_code,
         r.name AS room_name,
         i.name AS item_name,
         i.unit AS item_unit
       FROM manual_locks ml
       LEFT JOIN rooms r ON r.id = ml.room_id
       LEFT JOIN inventory_items i ON i.id = ml.item_id
       ORDER BY ml.is_active DESC, ml.start_datetime ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const rooms = getRoomsAvailability(db, {
    date: startDatetime.slice(0, 10),
    startDatetime,
    endDatetime,
    includeInactive: false,
  });

  const inventory = getInventoryAvailability(db, {
    startDatetime,
    endDatetime,
    includeInactive: false,
  });

  res.json({
    startDatetime,
    endDatetime,
    manualLocks: manualLocks.map((ml) => ({
      id: Number(ml.id),
      lockType: String(ml.lock_type),
      roomId: ml.room_id ? Number(ml.room_id) : null,
      roomCode: ml.room_code ? String(ml.room_code) : null,
      roomName: ml.room_name ? String(ml.room_name) : null,
      itemId: ml.item_id ? Number(ml.item_id) : null,
      itemName: ml.item_name ? String(ml.item_name) : null,
      itemUnit: ml.item_unit ? String(ml.item_unit) : null,
      quantity: Number(ml.quantity),
      startDatetime: String(ml.start_datetime),
      endDatetime: String(ml.end_datetime),
      reason: String(ml.reason),
      lockedBy: String(ml.locked_by),
      isActive: Number(ml.is_active) === 1,
      createdAt: String(ml.created_at),
    })),
    rooms,
    inventory,
  });
});

adminRouter.post('/locks', (req, res) => {
  const db = getDb();
  const body = req.body ?? {};
  const lockType = String(body.lockType || '').trim();
  const roomId = body.roomId ? Number(body.roomId) : null;
  const itemId = body.itemId ? Number(body.itemId) : null;
  const quantity = Number(body.quantity ?? 1);
  const startDatetime = String(body.startDatetime || '').trim();
  const endDatetime = String(body.endDatetime || '').trim();
  const reason = String(body.reason || '').trim();

  if (!['room', 'item'].includes(lockType)) {
    res.status(400).json({ error: 'Tipe kunci harus "room" atau "item".' });
    return;
  }
  if (!isValidLocalDateTime(startDatetime) || !isValidLocalDateTime(endDatetime) || endDatetime <= startDatetime) {
    res.status(400).json({ error: 'Rentang tanggal & jam kunci tidak valid.' });
    return;
  }
  if (!reason) {
    res.status(400).json({ error: 'Alasan penguncian wajib diisi.' });
    return;
  }

  if (lockType === 'room') {
    if (!roomId || !Number.isInteger(roomId)) {
      res.status(400).json({ error: 'Pilih ruangan yang akan dikunci.' });
      return;
    }
    const validation = checkAvailabilityAndConflicts(db, {
      startDatetime,
      endDatetime,
      roomIds: [roomId],
      items: [],
    });
    if (!validation.valid) {
      res.status(409).json({
        error: validation.messages[0] || 'Ruangan sudah terkunci pada rentang waktu tersebut.',
        validation,
      });
      return;
    }
  } else {
    if (!itemId || !Number.isInteger(itemId) || !Number.isInteger(quantity) || quantity <= 0) {
      res.status(400).json({ error: 'Pilih barang inventaris dan jumlah unit yang valid.' });
      return;
    }
    const validation = checkAvailabilityAndConflicts(db, {
      startDatetime,
      endDatetime,
      roomIds: [],
      items: [{ itemId, quantity }],
    });
    if (!validation.valid) {
      res.status(409).json({
        error: validation.messages[0] || 'Stok barang tidak mencukupi untuk dikunci pada rentang waktu tersebut.',
        validation,
      });
      return;
    }
  }

  const ts = new Date().toISOString();
  const lockedBy = formatAdminIdentity(req.adminUser!);
  const result = db
    .prepare(
      `INSERT INTO manual_locks (lock_type, room_id, item_id, quantity, start_datetime, end_datetime, reason, locked_by, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    )
    .run(
      lockType,
      lockType === 'room' ? roomId : null,
      lockType === 'item' ? itemId : null,
      lockType === 'room' ? 1 : quantity,
      startDatetime,
      endDatetime,
      reason,
      lockedBy,
      ts,
      ts
    );

  res.status(201).json({
    message: 'Kunci manual berhasil diterapkan.',
    id: Number(result.lastInsertRowid),
  });
});

adminRouter.post('/locks/:id/unlock', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const resUpd = db
    .prepare('UPDATE manual_locks SET is_active = 0, updated_at = ? WHERE id = ?')
    .run(new Date().toISOString(), id);

  if (resUpd.changes === 0) {
    res.status(404).json({ error: 'Data kunci tidak ditemukan.' });
    return;
  }
  res.json({ message: 'Kunci berhasil dibuka kembali.' });
});

adminRouter.delete('/locks/:id', (req, res) => {
  const db = getDb();
  const id = Number(req.params.id);
  const resDel = db.prepare('DELETE FROM manual_locks WHERE id = ?').run(id);
  if (resDel.changes === 0) {
    res.status(404).json({ error: 'Data kunci tidak ditemukan.' });
    return;
  }
  res.json({ message: 'Riwayat kunci berhasil dihapus.' });
});

// Cover Settings
adminRouter.put('/settings/cover', (req, res) => {
  const db = getDb();
  const body = req.body ?? {};
  const ts = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO app_settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);

  if (body.resetToDefault) {
    upsert.run('cover_image_url', '/assets/default-cover.svg', ts);
    upsert.run('cover_is_custom', '0', ts);
    if (typeof body.coverCaption === 'string') {
      upsert.run(
        'cover_caption',
        body.coverCaption.trim() || 'Kampus Unesa Magetan • Layanan Peminjaman Terpadu',
        ts
      );
    }
    res.json({
      message: 'Cover aplikasi berhasil dikembalikan ke desain default Logo Unesa.',
      settings: getAppSettings(db),
    });
    return;
  }

  let newCoverUrl = '';
  if (typeof body.coverImageDataUrl === 'string' && body.coverImageDataUrl.trim()) {
    try {
      newCoverUrl = saveBase64Image(body.coverImageDataUrl.trim(), 'cover', 6 * 1024 * 1024);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengunggah gambar cover.' });
      return;
    }
  }

  if (newCoverUrl) {
    upsert.run('cover_image_url', newCoverUrl, ts);
    upsert.run('cover_is_custom', '1', ts);
  }

  if (typeof body.coverCaption === 'string') {
    upsert.run(
      'cover_caption',
      body.coverCaption.trim() || 'Kampus Unesa Magetan • Layanan Peminjaman Terpadu',
      ts
    );
  }

  if (!newCoverUrl && typeof body.coverCaption !== 'string') {
    res.status(400).json({ error: 'Pilih gambar cover baru atau ubah keterangan cover.' });
    return;
  }

  res.json({
    message: 'Cover aplikasi SiPinjam Unesa berhasil diperbarui.',
    settings: getAppSettings(db),
  });
});
