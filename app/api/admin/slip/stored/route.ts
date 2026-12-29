// รายชื่อร้านที่มีสลิปค่าคอมเก็บไว้ในระบบ (ยังไม่หมดอายุ) — เฉพาะแอดมินที่ล็อกอิน
// คืนเฉพาะรหัสสมาชิกกับเวลา ไม่คืนลิงก์รูป/userId · ไม่บันทึกอะไรลง log
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { list } from '@vercel/blob';
import { ADMIN_COOKIE, verifyToken } from '@/lib/adminAuth';
import { SLIP_KEEP_DAYS, SLIP_PREFIX } from '@/lib/slip-store';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    if (!verifyToken(cookies().get(ADMIN_COOKIE)?.value)) {
      return NextResponse.json({ ok: false, error: 'auth' }, { status: 401 });
    }
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json({ ok: false, error: 'ยังไม่พบ BLOB_READ_WRITE_TOKEN' }, { status: 500 });
    }
    const keep = SLIP_KEEP_DAYS * 86_400_000;
    const cutoff = Date.now() - keep;
    const { blobs } = await list({ prefix: SLIP_PREFIX, limit: 1000 });
    const newest = new Map<string, number>();
    let unknown = 0; // สลิปที่เก็บก่อนมีรหัสสมาชิกในพาธ (ยังขอได้ แต่ไม่รู้ว่าร้านไหน)
    for (const b of blobs) {
      const t = b.uploadedAt.getTime();
      if (t < cutoff) continue;
      const parts = b.pathname.split('/'); // slips/{key}/{id}/slip-xxx.jpg
      const id = parts.length >= 4 ? parts[2] : '';
      if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) { unknown++; continue; }
      if (t > (newest.get(id) ?? 0)) newest.set(id, t);
    }
    const items = Array.from(newest, ([id, t]) => ({ id, at: new Date(t).toISOString(), expires: new Date(t + keep).toISOString() }))
      .sort((a, b) => (a.at < b.at ? 1 : -1));
    return NextResponse.json({ ok: true, items, unknown });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 400 });
  }
}
