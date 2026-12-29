// ส่งสลิปให้ร้านตัวแทนทาง LINE — เฉพาะแอดมินที่ล็อกอิน (ADMIN_PASSWORD)
// รูปเก็บชั่วคราวใน Vercel Blob (ลิงก์สุ่มเดาไม่ได้) เก็บใต้โฟลเดอร์ hash ของ userId เพื่อให้บอทส่งสลิปล่าสุดให้ร้านเมื่อกดขอ · ลบรูปที่เก่ากว่า SLIP_KEEP_DAYS วันทุกครั้งที่ส่ง
// ENV: BLOB_READ_WRITE_TOKEN (ตั้งอัตโนมัติเมื่อสร้าง Blob store ใน Vercel), LINE_CHANNEL_ACCESS_TOKEN, CRM_API_URL/KEY
// ไม่บันทึก userId/ชื่อร้าน/รูป ลง log
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { del, list, put } from '@vercel/blob';
import { adminLineUserId } from '@/lib/crm';
import { SLIP_KEEP_DAYS, SLIP_PREFIX, slipDir, resetSlipCache } from '@/lib/slip-store';
import { ADMIN_COOKIE, verifyToken } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 1_000_000; // LINE: รูปตัวอย่างต้องไม่เกิน 1MB (ใช้ไฟล์เดียวกันทั้งรูปจริงและตัวอย่าง)

const isJpeg = (b: Buffer) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
const isPng = (b: Buffer) => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;

async function cleanOld() {
  try {
    const cutoff = Date.now() - SLIP_KEEP_DAYS * 86_400_000;
    const { blobs } = await list({ prefix: SLIP_PREFIX, limit: 1000 });
    const old = blobs.filter(b => b.uploadedAt.getTime() < cutoff).map(b => b.url);
    if (old.length) await del(old);
  } catch {
    /* ลบไม่สำเร็จไม่กระทบการส่ง */
  }
}

export async function POST(req: Request) {
  try {
    if (!verifyToken(cookies().get(ADMIN_COOKIE)?.value)) {
      return NextResponse.json({ ok: false, error: 'auth' }, { status: 401 });
    }
    const lineToken = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
      return NextResponse.json({ ok: false, error: 'ยังไม่พบ BLOB_READ_WRITE_TOKEN — เชื่อม Blob store กับโปรเจกต์ (ติ๊ก Add a read-write token) แล้ว Redeploy' }, { status: 500 });
    }

    const form = await req.formData();
    const id = String(form.get('id') || '').slice(0, 20);
    if (id && !/^[A-Za-z0-9_-]+$/.test(id)) return NextResponse.json({ ok: false, error: 'รหัสสมาชิกไม่ถูกต้อง' }, { status: 400 });
    const file = form.get('file');
    const storeOnly = form.get('mode') === 'store'; // เก็บไว้ให้ร้านกดขอเอง ไม่ push (ไม่เสียโควต้า)
    if (!lineToken && !storeOnly) {
      return NextResponse.json({ ok: false, error: 'ยังไม่พบ LINE_CHANNEL_ACCESS_TOKEN' }, { status: 500 });
    }
    if (!id || !(file instanceof File)) return NextResponse.json({ ok: false, error: 'ข้อมูลไม่ครบ' }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ ok: false, error: 'รูปใหญ่เกิน 1MB' }, { status: 400 });
    const buf = Buffer.from(await file.arrayBuffer());
    const ext = isJpeg(buf) ? 'jpg' : isPng(buf) ? 'png' : '';
    if (!ext) return NextResponse.json({ ok: false, error: 'ใช้ได้เฉพาะรูป JPG หรือ PNG' }, { status: 400 });


    const userId = await adminLineUserId(id); // ไม่ผูก LINE → error ก่อนอัปโหลดรูป
    const blob = await put(`${slipDir(userId)}${id}/slip.${ext}`, buf, {
      access: 'public',
      addRandomSuffix: true,
      contentType: ext === 'jpg' ? 'image/jpeg' : 'image/png',
    });

    if (storeOnly) {
      resetSlipCache();
      await cleanOld();
      return NextResponse.json({ ok: true, stored: true });
    }

    const res = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${lineToken}` },
      body: JSON.stringify({
        to: userId,
        messages: [{ type: 'image', originalContentUrl: blob.url, previewImageUrl: blob.url }],
      }),
    });
    if (!res.ok) {
      await del(blob.url).catch(() => undefined);
      return NextResponse.json({ ok: false, error: `ส่ง LINE ไม่สำเร็จ (${res.status})` }, { status: 502 });
    }
    resetSlipCache();
    await cleanOld();
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 400 });
  }
}
