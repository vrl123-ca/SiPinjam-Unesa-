import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getDataDir } from './db.js';

export const ADMIN_PASSWORD = process.env.SIPINJAM_ADMIN_PASSWORD || 'UNESA5MAGETAN';
export const SESSION_COOKIE_NAME = 'sipinjam_admin_session';

export interface AdminSessionUser {
  staffName: string;
  staffNip: string;
  staffUnit: string;
  loginAt: string;
  exp: number;
}

declare global {
  namespace Express {
    interface Request {
      adminUser?: AdminSessionUser;
    }
  }
}

let cachedSecret: string | null = null;

function getSessionSecret(): string {
  if (process.env.SIPINJAM_SESSION_SECRET) {
    return process.env.SIPINJAM_SESSION_SECRET;
  }
  if (cachedSecret) {
    return cachedSecret;
  }
  const dataDir = getDataDir();
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  const secretPath = path.join(dataDir, '.session_secret');
  if (fs.existsSync(secretPath)) {
    cachedSecret = fs.readFileSync(secretPath, 'utf-8').trim();
    if (cachedSecret) return cachedSecret;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(secretPath, generated, 'utf-8');
  cachedSecret = generated;
  return generated;
}

function signPayload(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(payloadB64)
    .digest('base64url');
}

export function createSessionToken(user: Omit<AdminSessionUser, 'loginAt' | 'exp'>): string {
  const payload: AdminSessionUser = {
    staffName: user.staffName.trim(),
    staffNip: user.staffNip.trim(),
    staffUnit: user.staffUnit.trim(),
    loginAt: new Date().toISOString(),
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12 jam
  };
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = signPayload(payloadB64);
  return `${payloadB64}.${sig}`;
}

export function verifySessionToken(token: string | undefined): AdminSessionUser | null {
  if (!token || !token.includes('.')) return null;
  const [payloadB64, sig] = token.split('.');
  if (!payloadB64 || !sig) return null;

  const expectedSig = signPayload(payloadB64);
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf-8')) as AdminSessionUser;
    if (!parsed || typeof parsed.exp !== 'number' || parsed.exp < Date.now()) {
      return null;
    }
    if (!parsed.staffName || !parsed.staffNip || !parsed.staffUnit) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const cookies: Record<string, string> = {};
  if (!cookieHeader) return cookies;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) {
      cookies[key] = decodeURIComponent(val);
    }
  }
  return cookies;
}

export function getAdminFromRequest(req: Request): AdminSessionUser | null {
  const cookies = parseCookies(req.headers.cookie);
  return verifySessionToken(cookies[SESSION_COOKIE_NAME]);
}

export function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = getAdminFromRequest(req);
  if (!user) {
    res.status(401).json({
      error: 'Akses ditolak. Silakan login terlebih dahulu sebagai Admin / Tendik Sarpras.',
    });
    return;
  }
  req.adminUser = user;
  next();
}

export function formatAdminIdentity(user: AdminSessionUser): string {
  return `${user.staffName} (${user.staffNip} - ${user.staffUnit})`;
}
