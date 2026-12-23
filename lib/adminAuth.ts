// ล็อกอินแอดมินด้วยรหัสผ่านเดียว (ENV: ADMIN_PASSWORD) · คุกกี้ httpOnly ลงลายเซ็น HMAC มีอายุ 12 ชม.
import { createHmac, timingSafeEqual } from 'crypto';

export const ADMIN_COOKIE = 'tcw_admin';
const TTL_MS = 12 * 60 * 60 * 1000;

function sign(exp: string, secret: string): string {
  return createHmac('sha256', secret).update('tcw-admin|' + exp).digest('hex');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkPassword(input: string): boolean {
  const pw = process.env.ADMIN_PASSWORD || '';
  return pw.length >= 8 && same(input, pw);
}

export function makeToken(): string {
  const exp = String(Date.now() + TTL_MS);
  return exp + '.' + sign(exp, process.env.ADMIN_PASSWORD || '');
}

export function verifyToken(token: string | undefined): boolean {
  const pw = process.env.ADMIN_PASSWORD || '';
  if (!token || pw.length < 8) return false;
  const [exp, sig] = token.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return same(sig, sign(exp, pw));
}

export const ADMIN_COOKIE_MAX_AGE = TTL_MS / 1000;
