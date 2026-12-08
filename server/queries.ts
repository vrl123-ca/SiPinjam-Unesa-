import type { DatabaseSync } from 'node:sqlite';

export interface BookingRoomDto {
  roomId: number;
  code: string;
  name: string;
  building: string;
  floor: string;
}

export interface BookingItemDto {
  itemId: number;
  name: string;
  category: string;
  unit: string;
  quantity: number;
}

export interface BookingDto {
  id: number;
  bookingCode: string;
  borrowerName: string;
  nim: string;
  prodi: string;
  className: string;
  phone: string;
  startDatetime: string;
  endDatetime: string;
  usageLocation: string;
  collateralType: string;
  collateralPhotoUrl: string;
  collateralNote: string;
  purpose: string;
  status: string;
  adminNote: string;
  approvedBy: string;
  handoverBy: string;
  handoverAt: string;
  returnRequested: boolean;
  returnRequestedAt: string;
  returnRequestNote: string;
  returnedByAdmin: string;
  returnedAt: string;
  createdAt: string;
  updatedAt: string;
  rooms: BookingRoomDto[];
  items: BookingItemDto[];
}

export function getAppSettings(db: DatabaseSync): {
  coverImageUrl: string;
  coverIsCustom: boolean;
  coverCaption: string;
} {
  const rows = db.prepare('SELECT key, value FROM app_settings').all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    coverImageUrl: map.get('cover_image_url') || '/assets/default-cover.svg',
    coverIsCustom: map.get('cover_is_custom') === '1',
    coverCaption: map.get('cover_caption') || 'Kampus Unesa Magetan • Layanan Peminjaman Terpadu',
  };
}

export function maskPhone(phone: string): string {
  const clean = phone.trim();
  if (clean.length <= 6) return clean;
  return `${clean.slice(0, 4)}****${clean.slice(-3)}`;
}

export function hydrateBookings(
  db: DatabaseSync,
  options: {
    whereSql?: string;
    args?: (string | number)[];
    limit?: number;
    publicView?: boolean;
  } = {}
): BookingDto[] {
  const { whereSql = '1=1', args = [], limit = 200, publicView = false } = options;

  const rows = db
    .prepare(
      `SELECT * FROM bookings WHERE ${whereSql} ORDER BY created_at DESC, id DESC LIMIT ?`
    )
    .all(...args, limit) as Array<Record<string, unknown>>;

  if (rows.length === 0) return [];

  const bookingIds = rows.map((r) => Number(r.id));
  const placeholders = bookingIds.map(() => '?').join(',');

  const roomRows = db
    .prepare(
      `SELECT br.booking_id, r.id AS room_id, r.code, r.name, r.building, r.floor
       FROM booking_rooms br
       JOIN rooms r ON r.id = br.room_id
       WHERE br.booking_id IN (${placeholders})
       ORDER BY r.code ASC`
    )
    .all(...bookingIds) as Array<{
    booking_id: number;
    room_id: number;
    code: string;
    name: string;
    building: string;
    floor: string;
  }>;

  const itemRows = db
    .prepare(
      `SELECT bi.booking_id, i.id AS item_id, i.name, i.category, i.unit, bi.quantity
       FROM booking_items bi
       JOIN inventory_items i ON i.id = bi.item_id
       WHERE bi.booking_id IN (${placeholders})
       ORDER BY i.name ASC`
    )
    .all(...bookingIds) as Array<{
    booking_id: number;
    item_id: number;
    name: string;
    category: string;
    unit: string;
    quantity: number;
  }>;

  const roomsByBooking = new Map<number, BookingRoomDto[]>();
  for (const rr of roomRows) {
    const list = roomsByBooking.get(rr.booking_id) ?? [];
    list.push({
      roomId: rr.room_id,
      code: rr.code,
      name: rr.name,
      building: rr.building,
      floor: rr.floor,
    });
    roomsByBooking.set(rr.booking_id, list);
  }

  const itemsByBooking = new Map<number, BookingItemDto[]>();
  for (const ir of itemRows) {
    const list = itemsByBooking.get(ir.booking_id) ?? [];
    list.push({
      itemId: ir.item_id,
      name: ir.name,
      category: ir.category,
      unit: ir.unit,
      quantity: ir.quantity,
    });
    itemsByBooking.set(ir.booking_id, list);
  }

  return rows.map((r) => {
    const id = Number(r.id);
    const rawPhone = String(r.phone || '');
    return {
      id,
      bookingCode: String(r.booking_code),
      borrowerName: String(r.borrower_name),
      nim: String(r.nim),
      prodi: String(r.prodi),
      className: String(r.class_name),
      phone: publicView ? maskPhone(rawPhone) : rawPhone,
      startDatetime: String(r.start_datetime),
      endDatetime: String(r.end_datetime),
      usageLocation: String(r.usage_location || ''),
      collateralType: String(r.collateral_type),
      collateralPhotoUrl: publicView ? '' : String(r.collateral_photo_url || ''),
      collateralNote: String(r.collateral_note || ''),
      purpose: String(r.purpose || ''),
      status: String(r.status),
      adminNote: String(r.admin_note || ''),
      approvedBy: String(r.approved_by || ''),
      handoverBy: String(r.handover_by || ''),
      handoverAt: String(r.handover_at || ''),
      returnRequested: Number(r.return_requested) === 1,
      returnRequestedAt: String(r.return_requested_at || ''),
      returnRequestNote: String(r.return_request_note || ''),
      returnedByAdmin: String(r.returned_by_admin || ''),
      returnedAt: String(r.returned_at || ''),
      createdAt: String(r.created_at),
      updatedAt: String(r.updated_at),
      rooms: roomsByBooking.get(id) ?? [],
      items: itemsByBooking.get(id) ?? [],
    };
  });
}

export interface RoomSlotDto {
  slotType: 'booking' | 'manual_lock' | 'pending';
  referenceCode: string;
  label: string;
  startDatetime: string;
  endDatetime: string;
  status: string;
  lockId?: number;
}

export function getRoomsAvailability(
  db: DatabaseSync,
  options: {
    date?: string;
    startDatetime?: string;
    endDatetime?: string;
    includeInactive?: boolean;
  }
) {
  const { date, startDatetime, endDatetime, includeInactive = false } = options;
  const rooms = db
    .prepare(
      `SELECT * FROM rooms ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY code ASC`
    )
    .all() as Array<{
    id: number;
    code: string;
    name: string;
    building: string;
    floor: string;
    capacity: number;
    facilities: string;
    is_active: number;
  }>;

  const dayStart = date ? `${date}T00:00` : startDatetime ? `${startDatetime.slice(0, 10)}T00:00` : null;
  const dayEnd = date ? `${date}T23:59` : endDatetime ? `${endDatetime.slice(0, 10)}T23:59` : null;

  // Fetch all active/approved/pending bookings overlapping day (or future if no date)
  const bookingSlotRows = db
    .prepare(
      `SELECT
         br.room_id,
         b.booking_code,
         b.borrower_name,
         b.prodi,
         b.purpose,
         b.status,
         b.start_datetime,
         b.end_datetime
       FROM booking_rooms br
       JOIN bookings b ON b.id = br.booking_id
       WHERE b.status IN ('Disetujui', 'Sedang Dipinjam', 'Menunggu Persetujuan')
         ${dayStart && dayEnd ? 'AND b.start_datetime <= ? AND b.end_datetime >= ?' : ''}
       ORDER BY b.start_datetime ASC`
    )
    .all(...(dayStart && dayEnd ? [dayEnd, dayStart] : [])) as Array<{
    room_id: number;
    booking_code: string;
    borrower_name: string;
    prodi: string;
    purpose: string;
    status: string;
    start_datetime: string;
    end_datetime: string;
  }>;

  const lockSlotRows = db
    .prepare(
      `SELECT
         ml.id,
         ml.room_id,
         ml.reason,
         ml.locked_by,
         ml.start_datetime,
         ml.end_datetime
       FROM manual_locks ml
       WHERE ml.is_active = 1
         AND ml.lock_type = 'room'
         ${dayStart && dayEnd ? 'AND ml.start_datetime <= ? AND ml.end_datetime >= ?' : ''}
       ORDER BY ml.start_datetime ASC`
    )
    .all(...(dayStart && dayEnd ? [dayEnd, dayStart] : [])) as Array<{
    id: number;
    room_id: number;
    reason: string;
    locked_by: string;
    start_datetime: string;
    end_datetime: string;
  }>;

  const slotsByRoom = new Map<number, RoomSlotDto[]>();
  for (const bs of bookingSlotRows) {
    const list = slotsByRoom.get(bs.room_id) ?? [];
    const isPending = bs.status === 'Menunggu Persetujuan';
    list.push({
      slotType: isPending ? 'pending' : 'booking',
      referenceCode: bs.booking_code,
      label: isPending
        ? `Antrean Pengajuan (${bs.prodi || bs.borrower_name})`
        : `${bs.borrower_name} (${bs.prodi})`,
      startDatetime: bs.start_datetime,
      endDatetime: bs.end_datetime,
      status: bs.status,
    });
    slotsByRoom.set(bs.room_id, list);
  }

  for (const ls of lockSlotRows) {
    const list = slotsByRoom.get(ls.room_id) ?? [];
    list.push({
      slotType: 'manual_lock',
      referenceCode: `LOCK-${ls.id}`,
      label: `Kunci Admin: ${ls.reason}`,
      startDatetime: ls.start_datetime,
      endDatetime: ls.end_datetime,
      status: 'Dikunci Admin',
      lockId: ls.id,
    });
    slotsByRoom.set(ls.room_id, list);
  }

  return rooms.map((r) => {
    const allSlots = (slotsByRoom.get(r.id) ?? []).sort((a, b) =>
      a.startDatetime.localeCompare(b.startDatetime)
    );
    const lockedSlots = allSlots.filter((s) => s.slotType !== 'pending');
    const pendingSlots = allSlots.filter((s) => s.slotType === 'pending');

    let isAvailableForRange = true;
    if (startDatetime && endDatetime && endDatetime > startDatetime) {
      isAvailableForRange = !lockedSlots.some(
        (s) => s.startDatetime < endDatetime && s.endDatetime > startDatetime
      );
    }

    return {
      id: r.id,
      code: r.code,
      name: r.name,
      building: r.building,
      floor: r.floor,
      capacity: r.capacity,
      facilities: r.facilities,
      isActive: r.is_active === 1,
      lockedSlots,
      pendingSlots,
      isAvailableForRange,
    };
  });
}

export function getInventoryAvailability(
  db: DatabaseSync,
  options: {
    startDatetime: string;
    endDatetime: string;
    includeInactive?: boolean;
  }
) {
  const { startDatetime, endDatetime, includeInactive = false } = options;
  const items = db
    .prepare(
      `SELECT * FROM inventory_items ${includeInactive ? '' : 'WHERE is_active = 1'} ORDER BY category ASC, name ASC`
    )
    .all() as Array<{
    id: number;
    name: string;
    category: string;
    total_stock: number;
    unit: string;
    description: string;
    is_active: number;
  }>;

  const borrowedRows = db
    .prepare(
      `SELECT
         bi.item_id,
         bi.quantity,
         b.booking_code,
         b.borrower_name,
         b.usage_location,
         b.status,
         b.start_datetime,
         b.end_datetime
       FROM booking_items bi
       JOIN bookings b ON b.id = bi.booking_id
       WHERE b.status IN ('Disetujui', 'Sedang Dipinjam')
         AND b.start_datetime < ?
         AND b.end_datetime > ?`
    )
    .all(endDatetime, startDatetime) as Array<{
    item_id: number;
    quantity: number;
    booking_code: string;
    borrower_name: string;
    usage_location: string;
    status: string;
    start_datetime: string;
    end_datetime: string;
  }>;

  const lockedRows = db
    .prepare(
      `SELECT
         ml.id,
         ml.item_id,
         ml.quantity,
         ml.reason,
         ml.start_datetime,
         ml.end_datetime
       FROM manual_locks ml
       WHERE ml.is_active = 1
         AND ml.lock_type = 'item'
         AND ml.start_datetime < ?
         AND ml.end_datetime > ?`
    )
    .all(endDatetime, startDatetime) as Array<{
    id: number;
    item_id: number;
    quantity: number;
    reason: string;
    start_datetime: string;
    end_datetime: string;
  }>;

  const borrowedByItem = new Map<number, typeof borrowedRows>();
  for (const br of borrowedRows) {
    const list = borrowedByItem.get(br.item_id) ?? [];
    list.push(br);
    borrowedByItem.set(br.item_id, list);
  }

  const lockedByItem = new Map<number, typeof lockedRows>();
  for (const lr of lockedRows) {
    const list = lockedByItem.get(lr.item_id) ?? [];
    list.push(lr);
    lockedByItem.set(lr.item_id, list);
  }

  return items.map((item) => {
    const bList = borrowedByItem.get(item.id) ?? [];
    const lList = lockedByItem.get(item.id) ?? [];
    const borrowedQty = bList.reduce((acc, x) => acc + x.quantity, 0);
    const lockedQty = lList.reduce((acc, x) => acc + x.quantity, 0);
    const usedQty = borrowedQty + lockedQty;
    const availableStock = Math.max(0, item.total_stock - usedQty);

    return {
      id: item.id,
      name: item.name,
      category: item.category,
      totalStock: item.total_stock,
      unit: item.unit,
      description: item.description,
      isActive: item.is_active === 1,
      borrowedQty,
      lockedQty,
      usedQty,
      availableStock,
      activeAllocations: [
        ...bList.map((b) => ({
          source: 'booking' as const,
          referenceCode: b.booking_code,
          label: `${b.borrower_name}${b.usage_location ? ` (${b.usage_location})` : ''}`,
          quantity: b.quantity,
          startDatetime: b.start_datetime,
          endDatetime: b.end_datetime,
          status: b.status,
        })),
        ...lList.map((l) => ({
          source: 'manual_lock' as const,
          referenceCode: `LOCK-${l.id}`,
          label: `Dikunci Admin: ${l.reason}`,
          quantity: l.quantity,
          startDatetime: l.start_datetime,
          endDatetime: l.end_datetime,
          status: 'Dikunci Admin',
        })),
      ],
    };
  });
}
