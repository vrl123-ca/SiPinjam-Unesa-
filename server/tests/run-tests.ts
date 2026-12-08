import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { closeDbForTests } from '../db.js';
import { createApp } from '../index.js';

const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

async function request(
  baseUrl: string,
  urlPath: string,
  options: {
    method?: string;
    body?: unknown;
    cookie?: string;
  } = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; json: any; text: string }> {
  const res = await fetch(`${baseUrl}${urlPath}`, {
    method: options.method || 'GET',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.cookie ? { Cookie: options.cookie } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }

  const rawHeaders: http.IncomingHttpHeaders = {};
  res.headers.forEach((v, k) => {
    rawHeaders[k] = v;
  });

  return { status: res.status, headers: rawHeaders, json, text };
}

async function run() {
  const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sipinjam-test-'));
  process.env.SIPINJAM_DATA_DIR = tempDataDir;
  closeDbForTests();

  const app = createApp();
  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  const addr = server.address();
  assert(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    console.log('1. Menguji seed data 13 ruangan & 13 barang inventaris...');
    const roomsRes = await request(baseUrl, '/api/rooms?date=2026-12-10');
    assert.equal(roomsRes.status, 200);
    assert.equal(roomsRes.json.rooms.length, 13);
    const expectedRooms = [
      'MG1.01.07', 'MG1.02.02', 'MG1.02.03', 'MG1.02.06', 'MG1.02.07',
      'MG1.03.03', 'MG1.03.04', 'MG1.03.07', 'MG1.03.08',
      'MG1.04.02', 'MG1.04.04', 'MG1.04.07', 'MG1.04.08',
    ];
    assert.deepEqual(
      roomsRes.json.rooms.map((r: any) => r.code),
      expectedRooms
    );

    const invRes = await request(baseUrl, '/api/inventory?start=2026-12-10T08:00&end=2026-12-10T10:00');
    assert.equal(invRes.status, 200);
    assert.equal(invRes.json.items.length, 13);
    const itemNames = new Set(invRes.json.items.map((i: any) => i.name));
    for (const expectedName of [
      'Kabel Olor', 'Kabel HDMI', 'Sound System', 'Laptop',
      'Converter Type C to HDMI', 'Kunci Lab Komputer', 'LCD Proyektor',
      'Sepeda Polygon', 'Sepeda Genio', 'Bola Sepak', 'Bola Basket', 'Bola Voli', 'Cone',
    ]) {
      assert(itemNames.has(expectedName), `Barang ${expectedName} harus ada`);
    }

    console.log('2. Menguji proteksi autentikasi Admin / Tendik...');
    const unauthRes = await request(baseUrl, '/api/admin/bookings');
    assert.equal(unauthRes.status, 401);

    const wrongPassRes = await request(baseUrl, '/api/admin/login', {
      method: 'POST',
      body: {
        staffName: 'Petugas Uji',
        staffNip: '123456',
        staffUnit: 'Sarpras',
        password: 'SALAH',
      },
    });
    assert.equal(wrongPassRes.status, 401);

    const loginRes = await request(baseUrl, '/api/admin/login', {
      method: 'POST',
      body: {
        staffName: 'Budi Hartono',
        staffNip: '198804152015041002',
        staffUnit: 'Tendik Sarpras',
        password: 'UNESA5MAGETAN',
      },
    });
    assert.equal(loginRes.status, 200);
    const setCookie = loginRes.headers['set-cookie'];
    assert(setCookie, 'Cookie sesi admin harus terbentuk');
    const adminCookie = String(setCookie).split(';')[0];

    console.log('3. Menguji pengajuan peminjaman & validasi lokasi/jaminan...');
    const room1 = roomsRes.json.rooms[0];
    const room2 = roomsRes.json.rooms[1];
    const soundSystem = invRes.json.items.find((i: any) => i.name === 'Sound System');
    assert(soundSystem);

    const missingLocRes = await request(baseUrl, '/api/bookings', {
      method: 'POST',
      body: {
        borrowerName: 'Siti Aminah',
        nim: '2405001',
        prodi: 'PTI',
        className: 'A',
        phone: '08123456789',
        startDatetime: '2026-12-10T08:00',
        endDatetime: '2026-12-10T11:00',
        usageLocation: '',
        collateralType: 'KTM',
        collateralPhotoDataUrl: SAMPLE_PNG_DATA_URL,
        roomIds: [room1.id],
        items: [{ itemId: soundSystem.id, quantity: 2 }],
      },
    });
    assert.equal(missingLocRes.status, 400);

    const createRes = await request(baseUrl, '/api/bookings', {
      method: 'POST',
      body: {
        borrowerName: 'Siti Aminah',
        nim: '2405001',
        prodi: 'S1 PTI',
        className: '2024 A',
        phone: '08123456789',
        startDatetime: '2026-12-10T08:00',
        endDatetime: '2026-12-10T11:00',
        usageLocation: 'Ruang MG1.01.07',
        collateralType: 'KTM',
        collateralPhotoDataUrl: SAMPLE_PNG_DATA_URL,
        roomIds: [room1.id],
        items: [{ itemId: soundSystem.id, quantity: 3 }],
      },
    });
    assert.equal(createRes.status, 201);
    const booking1 = createRes.json.booking;
    assert.equal(booking1.status, 'Menunggu Persetujuan');

    console.log('4. Menguji persetujuan Admin & pencegahan bentrok jadwal + kelebihan stok...');
    const approveRes = await request(baseUrl, `/api/admin/bookings/${booking1.id}/status`, {
      method: 'POST',
      cookie: adminCookie,
      body: { action: 'approve' },
    });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.json.booking.status, 'Disetujui');

    const conflictRoomRes = await request(baseUrl, '/api/bookings', {
      method: 'POST',
      body: {
        borrowerName: 'Andi',
        nim: '2405002',
        prodi: 'S1 PGSD',
        className: 'B',
        phone: '0812999999',
        startDatetime: '2026-12-10T09:00',
        endDatetime: '2026-12-10T12:00',
        usageLocation: 'MG1.01.07',
        collateralType: 'KTP',
        collateralPhotoDataUrl: SAMPLE_PNG_DATA_URL,
        roomIds: [room1.id],
        items: [],
      },
    });
    assert.equal(conflictRoomRes.status, 409);

    const exceedStockRes = await request(baseUrl, '/api/bookings', {
      method: 'POST',
      body: {
        borrowerName: 'Andi',
        nim: '2405002',
        prodi: 'S1 PGSD',
        className: 'B',
        phone: '0812999999',
        startDatetime: '2026-12-10T09:00',
        endDatetime: '2026-12-10T12:00',
        usageLocation: 'Aula Lt 4',
        collateralType: 'KTP',
        collateralPhotoDataUrl: SAMPLE_PNG_DATA_URL,
        roomIds: [room2.id],
        items: [{ itemId: soundSystem.id, quantity: 2 }], // total 4, already 3 used -> max 1 left
      },
    });
    assert.equal(exceedStockRes.status, 409);

    console.log('5. Menguji Edit Data & Jadwal oleh Admin Tendik...');
    const editRes = await request(baseUrl, `/api/admin/bookings/${booking1.id}`, {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        borrowerName: 'Siti Aminah Putri',
        startDatetime: '2026-12-10T13:00',
        endDatetime: '2026-12-10T16:00',
        roomIds: [room2.id],
        items: [{ itemId: soundSystem.id, quantity: 2 }],
        usageLocation: 'Ruang MG1.02.02',
      },
    });
    assert.equal(editRes.status, 200);
    assert.equal(editRes.json.booking.borrowerName, 'Siti Aminah Putri');
    assert.equal(editRes.json.booking.rooms[0].code, 'MG1.02.02');

    console.log('6. Menguji Kunci Manual & Buka Kunci (Lock / Unlock)...');
    const lockRes = await request(baseUrl, '/api/admin/locks', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        lockType: 'room',
        roomId: room1.id,
        startDatetime: '2026-12-11T08:00',
        endDatetime: '2026-12-11T12:00',
        reason: 'Rapat Pimpinan Fakultas',
      },
    });
    assert.equal(lockRes.status, 201);
    const lockId = lockRes.json.id;

    const lockedBookingAttempt = await request(baseUrl, '/api/bookings', {
      method: 'POST',
      body: {
        borrowerName: 'Rina',
        nim: '2405003',
        prodi: 'Manajemen',
        className: 'C',
        phone: '081333333',
        startDatetime: '2026-12-11T09:00',
        endDatetime: '2026-12-11T11:00',
        collateralType: 'SIM',
        collateralPhotoDataUrl: SAMPLE_PNG_DATA_URL,
        roomIds: [room1.id],
        items: [],
      },
    });
    assert.equal(lockedBookingAttempt.status, 409);

    const unlockRes = await request(baseUrl, `/api/admin/locks/${lockId}/unlock`, {
      method: 'POST',
      cookie: adminCookie,
    });
    assert.equal(unlockRes.status, 200);

    console.log('7. Menguji alur Serah-Terima -> Ajuan Pengembalian Peminjam -> Selesai...');
    const handoverRes = await request(baseUrl, `/api/admin/bookings/${booking1.id}/status`, {
      method: 'POST',
      cookie: adminCookie,
      body: { action: 'handover' },
    });
    assert.equal(handoverRes.status, 200);
    assert.equal(handoverRes.json.booking.status, 'Sedang Dipinjam');

    const returnReqRes = await request(
      baseUrl,
      `/api/bookings/${booking1.bookingCode}/request-return`,
      {
        method: 'POST',
        body: { nim: '2405001', note: 'Alat sudah lengkap di meja sarpras.' },
      }
    );
    assert.equal(returnReqRes.status, 200);
    assert.equal(returnReqRes.json.booking.returnRequested, true);

    const completeRes = await request(baseUrl, `/api/admin/bookings/${booking1.id}/status`, {
      method: 'POST',
      cookie: adminCookie,
      body: { action: 'complete' },
    });
    assert.equal(completeRes.status, 200);
    assert.equal(completeRes.json.booking.status, 'Selesai');

    console.log('8. Menguji edit Cover Aplikasi & Reset ke Default Logo Unesa...');
    const coverUpdateRes = await request(baseUrl, '/api/admin/settings/cover', {
      method: 'PUT',
      cookie: adminCookie,
      body: {
        coverImageDataUrl: SAMPLE_PNG_DATA_URL,
        coverCaption: 'Banner Baru Kampus Unesa',
      },
    });
    assert.equal(coverUpdateRes.status, 200);
    assert.equal(coverUpdateRes.json.settings.coverIsCustom, true);
    assert(coverUpdateRes.json.settings.coverImageUrl.startsWith('/uploads/cover-'));

    const coverResetRes = await request(baseUrl, '/api/admin/settings/cover', {
      method: 'PUT',
      cookie: adminCookie,
      body: { resetToDefault: true },
    });
    assert.equal(coverResetRes.status, 200);
    assert.equal(coverResetRes.json.settings.coverImageUrl, '/assets/default-cover.svg');

    console.log('9. Menguji ketersediaan file PWA (manifest, sw, icons, logo)...');
    for (const assetPath of [
      '/manifest.json',
      '/sw.js',
      '/icons/icon-192.png',
      '/icons/icon-512.png',
      '/assets/logo-unesa.svg',
      '/assets/default-cover.svg',
    ]) {
      const r = await fetch(`${baseUrl}${assetPath}`);
      assert.equal(r.status, 200, `Asset PWA ${assetPath} harus tersedia (200)`);
    }

    console.log('SELURUH PENGUJIAN BERHASIL TANPA ERROR!');
  } finally {
    server.close();
    closeDbForTests();
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('TEST GAGAL:', err);
  process.exit(1);
});
