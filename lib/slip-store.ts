// ที่เก็บสลิปค่าคอมล่าสุดของแต่ละร้านใน Vercel Blob — ใช้ฝั่ง server เท่านั้น
// พาธ: slips/{hash ของ LINE userId}/slip-xxxx.jpg (ไม่ใส่ userId/รหัสสมาชิก/ชื่อร้านลงในพาธ) · ไม่บันทึกอะไรลง log
import { createHash } from 'crypto';
import { list } from '@vercel/blob';

export const SLIP_KEEP_DAYS = 45; // ร้านขอดูย้อนหลังได้ในช่วงนี้ แล้วรูปจะถูกลบ
export const SLIP_PREFIX = 'slips/';

export const slipKey = (lineUserId: string) => createHash('sha256').update(lineUserId).digest('hex').slice(0, 24);
export const slipDir = (lineUserId: string) => `${SLIP_PREFIX}${slipKey(lineUserId)}/`;

// แคชรายชื่อสลิปล่าสุดต่อร้าน 60 วินาที เพื่อไม่ต้องเรียก Blob ทุกข้อความของลูกค้า
let cache: { at: number; map: Map<string, string> } | null = null;
const TTL = 60_000;

async function latestMap(): Promise<Map<string, string>> {
  if (cache && Date.now() - cache.at < TTL) return cache.map;
  const map = new Map<string, string>();
  if (!process.env.BLOB_READ_WRITE_TOKEN) return map;
  try {
    const cutoff = Date.now() - SLIP_KEEP_DAYS * 86_400_000;
    const newest = new Map<string, number>();
    const { blobs } = await list({ prefix: SLIP_PREFIX, limit: 1000 });
    for (const b of blobs) {
      const key = b.pathname.slice(SLIP_PREFIX.length).split('/')[0];
      const t = b.uploadedAt.getTime();
      if (!/^[0-9a-f]{24}$/.test(key) || b.pathname.split('/').length < 3 || t < cutoff) continue;
      if (t > (newest.get(key) ?? 0)) { newest.set(key, t); map.set(key, b.url); }
    }
  } catch {
    return cache?.map ?? map; // ดึงไม่ได้ → ใช้ค่าเดิม/ว่าง ไม่กระทบการตอบแชท
  }
  cache = { at: Date.now(), map };
  return map;
}

export async function latestSlipUrl(lineUserId: string): Promise<string | undefined> {
  return (await latestMap()).get(slipKey(lineUserId));
}

export function resetSlipCache() { cache = null; }
