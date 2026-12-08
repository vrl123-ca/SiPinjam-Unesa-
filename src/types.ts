export interface AppSettings {
  coverImageUrl: string;
  coverIsCustom: boolean;
  coverCaption: string;
}

export interface RoomSlot {
  slotType: 'booking' | 'manual_lock' | 'pending';
  referenceCode: string;
  label: string;
  startDatetime: string;
  endDatetime: string;
  status: string;
  lockId?: number;
}

export interface RoomAvailability {
  id: number;
  code: string;
  name: string;
  building: string;
  floor: string;
  capacity: number;
  facilities: string;
  isActive: boolean;
  lockedSlots: RoomSlot[];
  pendingSlots: RoomSlot[];
  isAvailableForRange: boolean;
}

export interface ItemAllocation {
  source: 'booking' | 'manual_lock';
  referenceCode: string;
  label: string;
  quantity: number;
  startDatetime: string;
  endDatetime: string;
  status: string;
}

export interface InventoryAvailability {
  id: number;
  name: string;
  category: string;
  totalStock: number;
  unit: string;
  description: string;
  isActive: boolean;
  borrowedQty: number;
  lockedQty: number;
  usedQty: number;
  availableStock: number;
  activeAllocations: ItemAllocation[];
}

export interface BookingRoomItem {
  roomId: number;
  code: string;
  name: string;
  building: string;
  floor: string;
}

export interface BookingEquipmentItem {
  itemId: number;
  name: string;
  category: string;
  unit: string;
  quantity: number;
}

export type BookingStatus =
  | 'Menunggu Persetujuan'
  | 'Disetujui'
  | 'Ditolak'
  | 'Sedang Dipinjam'
  | 'Selesai';

export interface Booking {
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
  collateralType: 'KTP' | 'SIM' | 'KTM';
  collateralPhotoUrl: string;
  collateralNote: string;
  purpose: string;
  status: BookingStatus;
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
  rooms: BookingRoomItem[];
  items: BookingEquipmentItem[];
}

export interface AdminUser {
  staffName: string;
  staffNip: string;
  staffUnit: string;
  loginAt?: string;
}

export interface ManualLock {
  id: number;
  lockType: 'room' | 'item';
  roomId: number | null;
  roomCode: string | null;
  roomName: string | null;
  itemId: number | null;
  itemName: string | null;
  itemUnit: string | null;
  quantity: number;
  startDatetime: string;
  endDatetime: string;
  reason: string;
  lockedBy: string;
  isActive: boolean;
  createdAt: string;
}

export interface AvailabilityCheckResult {
  valid: boolean;
  roomConflicts: Array<{
    roomId: number;
    roomCode: string;
    source: 'booking' | 'manual_lock';
    referenceCode: string;
    label: string;
    startDatetime: string;
    endDatetime: string;
  }>;
  itemShortages: Array<{
    itemId: number;
    itemName: string;
    totalStock: number;
    availableStock: number;
    requestedQty: number;
  }>;
  messages: string[];
}
