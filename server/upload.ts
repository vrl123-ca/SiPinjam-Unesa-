import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { getUploadsDir } from './db.js';

const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

export function saveBase64Image(
  dataUrl: string,
  prefix: 'jaminan' | 'cover',
  maxBytes = 5 * 1024 * 1024
): string {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp|svg\+xml));base64,([A-Za-z0-9+/=]+)$/i.exec(
    dataUrl.trim()
  );
  if (!match) {
    throw new Error('Format gambar tidak valid. Gunakan file JPG, PNG, atau WebP (atau SVG untuk cover).');
  }

  const mime = match[1].toLowerCase();
  if (prefix === 'jaminan' && mime === 'image/svg+xml') {
    throw new Error('Foto jaminan harus berupa gambar JPG, PNG, atau WebP.');
  }

  const ext = MIME_TO_EXT[mime];
  if (!ext) {
    throw new Error('Tipe file gambar tidak didukung.');
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0) {
    throw new Error('File gambar kosong.');
  }
  if (buffer.length > maxBytes) {
    throw new Error(`Ukuran gambar melebihi batas maksimal ${Math.round(maxBytes / (1024 * 1024))} MB.`);
  }

  // Basic SVG sanitization for cover uploads
  let finalBuffer = buffer;
  if (mime === 'image/svg+xml') {
    const rawSvg = buffer.toString('utf-8');
    const cleanedSvg = rawSvg
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
    finalBuffer = Buffer.from(cleanedSvg, 'utf-8');
  }

  const uploadsDir = getUploadsDir();
  const fileName = `${prefix}-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const fullPath = path.join(uploadsDir, fileName);
  fs.writeFileSync(fullPath, finalBuffer);

  return `/uploads/${fileName}`;
}
