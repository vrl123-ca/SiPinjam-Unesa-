import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const DEFAULT_DATA_DIR = path.resolve(process.cwd(), 'data');

export function getDataDir(): string {
  return process.env.SIPINJAM_DATA_DIR
    ? path.resolve(process.env.SIPINJAM_DATA_DIR)
    : DEFAULT_DATA_DIR;
}

export function getUploadsDir(): string {
  const dir = path.join(getDataDir(), 'uploads');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

let dbInstance: DatabaseSync | null = null;
let dbInstancePath = '';

export function getDb(): DatabaseSync {
  const dataDir = getDataDir();
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  getUploadsDir();

  const dbPath = path.join(dataDir, 'sipinjam.db');
  if (dbInstance && dbInstancePath === dbPath) {
    return dbInstance;
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  initSchemaAndSeed(db);

  dbInstance = db;
  dbInstancePath = dbPath;
  return db;
}

export function closeDbForTests(): void {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
    dbInstancePath = '';
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

const SEED_ROOMS = [
  { code: 'MG1.01.07', name: 'Ruang Kuliah MG1.01.07', building: 'Gedung MG1', floor: 'Lantai 1', capacity: 40, facilities: 'AC, Papan Tulis, Meja Kursi Kuliah' },
  { code: 'MG1.02.02', name: 'Ruang Kuliah MG1.02.02', building: 'Gedung MG1', floor: 'Lantai 2', capacity: 40, facilities: 'AC, Papan Tulis, Layar Proyeksi' },
  { code: 'MG1.02.03', name: 'Ruang Kuliah MG1.02.03', building: 'Gedung MG1', floor: 'Lantai 2', capacity: 40, facilities: 'AC, Papan Tulis, Layar Proyeksi' },
  { code: 'MG1.02.06', name: 'Ruang Kuliah MG1.02.06', building: 'Gedung MG1', floor: 'Lantai 2', capacity: 45, facilities: 'AC, Papan Tulis, Meja Diskusi' },
  { code: 'MG1.02.07', name: 'Ruang Kuliah MG1.02.07', building: 'Gedung MG1', floor: 'Lantai 2', capacity: 45, facilities: 'AC, Papan Tulis, Meja Diskusi' },
  { code: 'MG1.03.03', name: 'Ruang Kuliah MG1.03.03', building: 'Gedung MG1', floor: 'Lantai 3', capacity: 40, facilities: 'AC, Papan Tulis, Stopkontak' },
  { code: 'MG1.03.04', name: 'Ruang Kuliah MG1.03.04', building: 'Gedung MG1', floor: 'Lantai 3', capacity: 40, facilities: 'AC, Papan Tulis, Stopkontak' },
  { code: 'MG1.03.07', name: 'Ruang Kuliah MG1.03.07', building: 'Gedung MG1', floor: 'Lantai 3', capacity: 45, facilities: 'AC, Papan Tulis, Layar Proyeksi' },
  { code: 'MG1.03.08', name: 'Ruang Kuliah MG1.03.08', building: 'Gedung MG1', floor: 'Lantai 3', capacity: 45, facilities: 'AC, Papan Tulis, Layar Proyeksi' },
  { code: 'MG1.04.02', name: 'Ruang Kuliah MG1.04.02', building: 'Gedung MG1', floor: 'Lantai 4', capacity: 40, facilities: 'AC, Papan Tulis, Meja Kursi Kuliah' },
  { code: 'MG1.04.04', name: 'Ruang Kuliah MG1.04.04', building: 'Gedung MG1', floor: 'Lantai 4', capacity: 40, facilities: 'AC, Papan Tulis, Meja Kursi Kuliah' },
  { code: 'MG1.04.07', name: 'Ruang Kuliah MG1.04.07', building: 'Gedung MG1', floor: 'Lantai 4', capacity: 50, facilities: 'AC, Papan Tulis, Ruang Seminar/Kelas Besar' },
  { code: 'MG1.04.08', name: 'Ruang Kuliah MG1.04.08', building: 'Gedung MG1', floor: 'Lantai 4', capacity: 50, facilities: 'AC, Papan Tulis, Ruang Seminar/Kelas Besar' },
];

const SEED_ITEMS = [
  { name: 'Kabel Olor', category: 'Kelistrikan', total_stock: 15, unit: 'unit', description: 'Stopkontak roll/ekstensi panjang untuk kebutuhan acara & kelas' },
  { name: 'Kabel HDMI', category: 'Multimedia & A/V', total_stock: 12, unit: 'unit', description: 'Kabel HDMI standar untuk koneksi laptop ke proyektor/TV' },
  { name: 'Sound System', category: 'Audio & Acara', total_stock: 4, unit: 'set', description: 'Speaker portabel lengkap dengan mikrofon untuk kegiatan kampus' },
  { name: 'Laptop', category: 'Perangkat Komputasi', total_stock: 8, unit: 'unit', description: 'Laptop operasional untuk presentasi, praktikum, dan kepanitiaan' },
  { name: 'Converter Type C to HDMI', category: 'Multimedia & A/V', total_stock: 10, unit: 'unit', description: 'Adaptor USB Type-C ke HDMI untuk perangkat laptop modern' },
  { name: 'Kunci Lab Komputer', category: 'Akses Fasilitas', total_stock: 4, unit: 'kunci', description: 'Kunci akses laboratorium komputer sesuai jadwal terkonfirmasi' },
  { name: 'LCD Proyektor', category: 'Multimedia & A/V', total_stock: 6, unit: 'unit', description: 'Proyektor portabel beserta kabel daya' },
  { name: 'Sepeda Polygon', category: 'Transportasi & Olahraga', total_stock: 6, unit: 'unit', description: 'Sepeda kampus merek Polygon untuk mobilitas & kegiatan' },
  { name: 'Sepeda Genio', category: 'Transportasi & Olahraga', total_stock: 6, unit: 'unit', description: 'Sepeda kampus merek Genio untuk mobilitas & kegiatan' },
  { name: 'Bola Sepak', category: 'Olahraga', total_stock: 10, unit: 'buah', description: 'Bola sepak standar latihan dan turnamen UKM/prodi' },
  { name: 'Bola Basket', category: 'Olahraga', total_stock: 8, unit: 'buah', description: 'Bola basket standar latihan dan pertandingan' },
  { name: 'Bola Voli', category: 'Olahraga', total_stock: 10, unit: 'buah', description: 'Bola voli standar latihan dan pertandingan' },
  { name: 'Cone', category: 'Olahraga & Lapangan', total_stock: 30, unit: 'buah', description: 'Marker cone latihan olahraga dan pembatas area kegiatan' },
];

function initSchemaAndSeed(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      building TEXT NOT NULL DEFAULT 'Gedung MG1',
      floor TEXT NOT NULL DEFAULT 'Lantai 1',
      capacity INTEGER NOT NULL DEFAULT 40,
      facilities TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT UNIQUE NOT NULL,
      category TEXT NOT NULL DEFAULT 'Umum',
      total_stock INTEGER NOT NULL DEFAULT 1,
      unit TEXT NOT NULL DEFAULT 'unit',
      description TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_code TEXT UNIQUE NOT NULL,
      borrower_name TEXT NOT NULL,
      nim TEXT NOT NULL,
      prodi TEXT NOT NULL,
      class_name TEXT NOT NULL,
      phone TEXT NOT NULL,
      start_datetime TEXT NOT NULL,
      end_datetime TEXT NOT NULL,
      usage_location TEXT NOT NULL DEFAULT '',
      collateral_type TEXT NOT NULL,
      collateral_photo_url TEXT NOT NULL,
      collateral_note TEXT NOT NULL DEFAULT '',
      purpose TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'Menunggu Persetujuan',
      admin_note TEXT NOT NULL DEFAULT '',
      approved_by TEXT NOT NULL DEFAULT '',
      handover_by TEXT NOT NULL DEFAULT '',
      handover_at TEXT NOT NULL DEFAULT '',
      return_requested INTEGER NOT NULL DEFAULT 0,
      return_requested_at TEXT NOT NULL DEFAULT '',
      return_request_note TEXT NOT NULL DEFAULT '',
      returned_by_admin TEXT NOT NULL DEFAULT '',
      returned_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS booking_rooms (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      room_id INTEGER NOT NULL REFERENCES rooms(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS booking_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
      item_id INTEGER NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS manual_locks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lock_type TEXT NOT NULL CHECK(lock_type IN ('room', 'item')),
      room_id INTEGER REFERENCES rooms(id) ON DELETE CASCADE,
      item_id INTEGER REFERENCES inventory_items(id) ON DELETE CASCADE,
      quantity INTEGER NOT NULL DEFAULT 1,
      start_datetime TEXT NOT NULL,
      end_datetime TEXT NOT NULL,
      reason TEXT NOT NULL,
      locked_by TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  const ts = nowIso();

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO app_settings (key, value, updated_at)
    VALUES (?, ?, ?)
  `);
  insertSetting.run('cover_image_url', '/assets/default-cover.svg', ts);
  insertSetting.run('cover_is_custom', '0', ts);
  insertSetting.run('cover_caption', 'Kampus Unesa Magetan • Layanan Peminjaman Terpadu', ts);

  const roomCount = (db.prepare('SELECT COUNT(*) as cnt FROM rooms').get() as { cnt: number }).cnt;
  if (roomCount === 0) {
    const insertRoom = db.prepare(`
      INSERT INTO rooms (code, name, building, floor, capacity, facilities, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    for (const r of SEED_ROOMS) {
      insertRoom.run(r.code, r.name, r.building, r.floor, r.capacity, r.facilities, ts, ts);
    }
  }

  const itemCount = (db.prepare('SELECT COUNT(*) as cnt FROM inventory_items').get() as { cnt: number }).cnt;
  if (itemCount === 0) {
    const insertItem = db.prepare(`
      INSERT INTO inventory_items (name, category, total_stock, unit, description, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    `);
    for (const item of SEED_ITEMS) {
      insertItem.run(item.name, item.category, item.total_stock, item.unit, item.description, ts, ts);
    }
  }
}
