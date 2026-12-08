# SiPinjam Unesa — Sistem Peminjaman Ruang & Inventaris Kampus

Aplikasi web **SiPinjam Unesa** berbahasa Indonesia dengan tema **Biru Tua (Navy)** dan **Emas (Gold)** khas Unesa, mendukung **PWA (Progressive Web App)** yang siap di-install melalui Chrome, serta dilengkapi database SQLite persisten (`node:sqlite`).

## Fitur Utama

### Sisi Peminjam (Mahasiswa)
- **Beranda Ketersediaan Ruang & Stok Alat:** Memfilter tanggal & jam untuk melihat ruangan yang kosong vs terkunci (lengkap dengan modal peta jam operasional 07.00–21.00 serta rincian hari, tanggal, dan jam terkunci) dan transparansi stok alat (Total Stok, Sedang Dipinjam/Dikunci, Sisa Tersedia).
- **Formulir Pengajuan Fleksibel:** Bisa mengajukan ruang saja, barang saja, atau gabungan keduanya; dilengkapi nama lengkap, NIM, prodi, kelas, nomor HP, hari/tanggal/jam pinjam & kembali, lokasi pemakaian alat, pilihan jaminan (`KTP`/`SIM`/`KTM`), serta unggah & pratinjau foto jaminan.
- **Pencegahan Bentrok Otomatis:** Validasi real-time & server-side terhadap bentrok jadwal ruangan dan kelebihan stok alat.
- **Lacak Status & Ajuan Pengembalian:** Memantau alur `Menunggu Persetujuan` → `Disetujui` / `Ditolak` → `Sedang Dipinjam` → `Selesai`, serta tombol konfirmasi pengembalian oleh peminjam.

### Sisi Admin / Tendik Sarpras
- **Login Petugas Tendik:** Meminta Nama Petugas, NIP / ID Tendik, Unit / Jabatan Sarpras, dan Kata Sandi (`UNESA5MAGETAN`).
- **Manajemen & Edit Penuh Peminjaman:** Menyetujui/menolak (dengan alasan), serah-terima (`Sedang Dipinjam`), penyelesaian (`Selesai`), melihat foto jaminan, serta **mengedit data & jadwal peminjaman** dengan peringatan/validasi bentrok jadwal & stok.
- **Kontrol Kunci & Buka Kunci (`Lock / Unlock`):** Memantau ruangan terkunci/kosong dan alat yang sedang keluar, serta membuat/membuka kunci manual ruangan maupun unit alat.
- **Data Master Ruang & Stok Alat:** Tambah, edit, dan hapus data ruangan & barang inventaris dengan perlindungan stok aktif.
- **Edit Cover Dinamis:** Unggah gambar cover aplikasi baru beserta pratinjau langsung atau reset kembali ke desain default Logo Unesa.

## Cara Menjalankan Secara Lokal

1. Pastikan berada di direktori proyek:
   ```powershell
   cd C:\Users\T470S\.gemini\antigravity\scratch\sipinjam-unesa
   ```
2. Jalankan mode produksi (build frontend + jalankan server Express & SQLite di port `3000`):
   ```powershell
   npm run build
   npm start
   ```
   Atau mode pengembangan (Vite + Express):
   ```powershell
   npm run dev
   ```
3. Buka di Google Chrome: `http://localhost:3000`
   - Untuk mencoba **Install PWA**, klik ikon install di bilah alamat Chrome atau tombol **Install Aplikasi** di navigasi atas.
   - Kredensial demo Admin / Tendik Sarpras: isi Nama Petugas, NIP / ID Tendik, Unit/Jabatan, dan Kata Sandi **`UNESA5MAGETAN`**.

## Menjalankan Pengujian Otomatis

```powershell
npm test
```
