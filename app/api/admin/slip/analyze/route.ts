// อ่านหัวสลิปค่าคอม 1 ใบ แล้วจับคู่ร้านใน CRM (ยังไม่ส่งอะไรถึงลูกค้า) — เฉพาะแอดมินที่ล็อกอิน
// ไม่บันทึกรูป/ชื่อร้าน/ยอด ลง log
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { adminWhIndex } from '@/lib/crm';
import { readSlipHeader } from '@/lib/slip-read';
import { matchSlip } from '@/lib/slip-match';
import { ADMIN_COOKIE, verifyToken } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const MAX_BYTES = 1_000_000;
const isJpeg = (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPng = (b: Buffer) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

export async function POST(req: Request) {
  try {
    if (!verifyToken(cookies().get(ADMIN_COOKIE)?.value)) {
      return NextResponse.json({ ok: false, error: 'auth' }, { status: 401 });
    }
    const file = (await req.formData()).get('file');
    if (!(file instanceof File) || file.size > MAX_BYTES) return NextResponse.json({ ok: false, error: 'รูปไม่ถูกต้องหรือใหญ่เกิน 1MB' }, { status: 400 });
    const buf = Buffer.from(await file.arrayBuffer());
    const mime = isJpeg(buf) ? 'image/jpeg' : isPng(buf) ? 'image/png' : undefined;
    if (!mime) return NextResponse.json({ ok: false, error: 'ใช้ได้เฉพาะรูป JPG หรือ PNG' }, { status: 400 });

    const header = await readSlipHeader(buf, mime);
    if (!header) return NextResponse.json({ ok: true, read: false });
    const match = matchSlip(header, await adminWhIndex());
    return NextResponse.json({
      ok: true,
      read: true,
      code: header.code,
      shop: header.shop,
      period: header.period,
      amount: header.amount,
      status: match.status,
      candidates: match.candidates,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 400 });
  }
}
