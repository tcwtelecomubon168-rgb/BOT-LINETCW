// แจ้งแต้มใหม่เข้า LINE ลูกค้า — เรียกจาก Apps Script (CRM) หลังนำเข้ายอดขายและเจ้าหน้าที่กดยืนยันแล้ว
// ป้องกันด้วย CRM_API_KEY (ค่าเดียวกับที่ใช้คุยกับสคริปต์ CRM) · ข้อความสั้น มีเฉพาะแต้มของร้านนั้น
// ENV: CRM_API_KEY, LINE_CHANNEL_ACCESS_TOKEN

import { NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { thaiDate } from '@/lib/thaiDate';

export const dynamic = 'force-dynamic';

const MAX_ITEMS = 300;

function sameKey(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const fmt = (v: number) => Number(v || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const key = process.env.CRM_API_KEY || '';
    if (!key || !sameKey(String(body.key || ''), key)) {
      return NextResponse.json({ ok: false, error: 'forbidden' }, { status: 403 });
    }
    const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
    if (!token) return NextResponse.json({ ok: false, error: 'ยังไม่ได้ตั้งค่า LINE token' }, { status: 500 });

    const items: Array<{ userId?: unknown; gained?: unknown; balance?: unknown; tier?: unknown }> =
      Array.isArray(body.items) ? body.items.slice(0, MAX_ITEMS) : [];

    // แจ้งเตือนก่อนหมดเวลาสะสมแต้ม (kind = expiry): ข้อความเดียวกันทุกร้าน เปลี่ยนเฉพาะแต้มคงเหลือ
    const expiry = body.kind === 'expiry';
    const end = String(body.end || '');
    const daysLeft = Number(body.daysLeft);
    if (expiry && (!/^\d{4}-\d{2}-\d{2}$/.test(end) || !(daysLeft >= 1 && daysLeft <= 30))) {
      return NextResponse.json({ ok: false, error: 'bad request' }, { status: 400 });
    }

    let sent = 0;
    let failed = 0;
    for (const it of items) {
      const userId = String(it.userId || '');
      const gained = Number(it.gained);
      const balance = Number(it.balance);
      if (!/^U[0-9a-f]{32}$/i.test(userId) || (!expiry && !(gained > 0)) || !isFinite(balance)) {
        failed++;
        continue;
      }
      const tier = String(it.tier || '').slice(0, 20);
      const text = expiry
        ? `⏰ แจ้งเตือนแคมเปญสะสมแต้ม\nสิ้นสุดวันที่ ${thaiDate(end)} (อีก ${daysLeft} วัน)\n` +
          `แต้มคงเหลือ ${fmt(balance)} แต้ม${tier ? ` (${tier})` : ''}\n` +
          `พิมพ์ "เช็คแต้ม" เพื่อดูรายละเอียด`
        : `🛒 อัปเดตแต้มสะสม\nได้รับเพิ่ม +${fmt(gained)} แต้ม จากยอดซื้อล่าสุด\n` +
        `แต้มคงเหลือ ${fmt(balance)} แต้ม${tier ? ` (${tier})` : ''}\n` +
        `พิมพ์ "เช็คแต้ม" เพื่อดูรายละเอียด`;
      const res = await fetch('https://api.line.me/v2/bot/message/push', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ to: userId, messages: [{ type: 'text', text }] }),
      });
      if (res.ok) sent++;
      else failed++;
    }
    return NextResponse.json({ ok: true, sent, failed });
  } catch {
    return NextResponse.json({ ok: false, error: 'bad request' }, { status: 400 });
  }
}
