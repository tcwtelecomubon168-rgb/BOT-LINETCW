// API สำหรับหน้าบัตรสมาชิก (LIFF) — ตรวจ ID token กับ LINE ก่อน แล้วค่อยเรียก CRM
// ENV: LIFF_CHANNEL_ID = Channel ID ของ LINE Login channel ที่สร้าง LIFF

import { NextResponse } from 'next/server';
import { getMember, registerMember } from '@/lib/crm';

export const dynamic = 'force-dynamic';

async function verifyIdToken(idToken: string): Promise<{ sub: string; name?: string }> {
  const res = await fetch('https://api.line.me/oauth2/v2.1/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ id_token: idToken, client_id: process.env.LIFF_CHANNEL_ID || '' }),
  });
  const data = await res.json();
  if (!res.ok || !data.sub) throw new Error('เข้าสู่ระบบ LINE ไม่สำเร็จ กรุณาเปิดใหม่อีกครั้ง');
  return { sub: data.sub, name: data.name };
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { sub, name: displayName } = await verifyIdToken(String(body.idToken || ''));

    if (body.action === 'register') {
      const r = await registerMember({
        lineUserId: sub,
        storeName: String(body.storeName || ''),
        address: String(body.address || ''),
        province: String(body.province || ''),
        district: String(body.district || ''),
        subdistrict: String(body.subdistrict || ''),
        postcode: String(body.postcode || ''),
        firstName: String(body.firstName || ''),
        lastName: String(body.lastName || ''),
        phone: String(body.phone || ''),
        consent: body.consent === true,
        displayName,
      });
      return NextResponse.json({ ok: true, status: r.status, member: r.member });
    }

    const member = await getMember(sub);
    return NextResponse.json({ ok: true, member });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 400 });
  }
}
