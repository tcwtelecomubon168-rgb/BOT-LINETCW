// API หน้าแอดมิน CRM — ล็อกอินด้วย ADMIN_PASSWORD แล้วดูรายชื่อร้าน/แต้มรายร้าน (ดูอย่างเดียว)
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { adminGetMember, adminListMembers } from '@/lib/crm';
import { ADMIN_COOKIE, ADMIN_COOKIE_MAX_AGE, checkPassword, makeToken, verifyToken } from '@/lib/adminAuth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = String(body.action || '');

    if (action === 'login') {
      await new Promise(r => setTimeout(r, 600)); // หน่วงเล็กน้อยกันเดารหัส
      if (!checkPassword(String(body.password || ''))) {
        return NextResponse.json({ ok: false, error: 'รหัสผ่านไม่ถูกต้อง' }, { status: 401 });
      }
      const res = NextResponse.json({ ok: true });
      res.cookies.set(ADMIN_COOKIE, makeToken(), {
        httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: ADMIN_COOKIE_MAX_AGE,
      });
      return res;
    }

    if (action === 'logout') {
      const res = NextResponse.json({ ok: true });
      res.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'strict', path: '/', maxAge: 0 });
      return res;
    }

    if (!verifyToken(cookies().get(ADMIN_COOKIE)?.value)) {
      return NextResponse.json({ ok: false, error: 'auth' }, { status: 401 });
    }

    if (action === 'list') return NextResponse.json({ ok: true, members: await adminListMembers() });
    if (action === 'member') {
      const r = await adminGetMember(String(body.id || '').slice(0, 20));
      return NextResponse.json({ ok: true, ...r });
    }
    return NextResponse.json({ ok: false, error: 'bad request' }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : 'error' }, { status: 400 });
  }
}
