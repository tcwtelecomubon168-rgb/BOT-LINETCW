'use client';
// หน้าแอดมินแยก: ส่งสลิปค่าคอมให้ร้านตัวแทนทาง LINE (ไม่เกี่ยวกับหน้าแต้ม) · เข้าด้วย ADMIN_PASSWORD เดียวกัน
import { useEffect, useState } from 'react';
import SlipBatch from './SlipBatch';
import type { CrmAdminRow } from '@/lib/crm';

async function api(body: Record<string, unknown>) {
  const res = await fetch('/api/admin/crm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  return { status: res.status, ...data } as { status: number; ok: boolean; error?: string; members?: CrmAdminRow[] };
}

export default function AdminSlip() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<CrmAdminRow[]>([]);

  async function load() {
    setBusy(true);
    const r = await api({ action: 'list' });
    setBusy(false);
    if (r.status === 401) { setAuthed(false); return; }
    if (!r.ok) { setErr(r.error || 'โหลดไม่สำเร็จ'); setAuthed(true); return; }
    setErr('');
    setList(r.members || []);
    setAuthed(true);
  }

  useEffect(() => { load(); }, []);

  async function login() {
    setBusy(true); setErr('');
    const r = await api({ action: 'login', password: pw });
    setBusy(false);
    if (!r.ok) { setErr(r.error || 'เข้าสู่ระบบไม่สำเร็จ'); return; }
    setPw('');
    load();
  }

  async function logout() {
    await api({ action: 'logout' });
    setAuthed(false); setList([]);
  }

  return (
    <main className="wrap">
      <style>{css}</style>
      <div className="top"><b>แอดมิน · ส่งสลิปค่าคอม</b>{authed && <button className="ghost" onClick={logout}>ออกจากระบบ</button>}</div>

      {authed === null && <div className="box muted">กำลังโหลด…</div>}

      {authed === false && (
        <div className="box">
          <h2>เข้าสู่ระบบแอดมิน</h2>
          <input type="password" value={pw} placeholder="รหัสผ่านแอดมิน" autoComplete="current-password"
            onChange={e => setPw(e.target.value)} onKeyDown={e => e.key === 'Enter' && pw && login()} />
          {err && <div className="err">{err}</div>}
          <button disabled={busy || !pw} onClick={login}>{busy ? 'กำลังตรวจสอบ…' : 'เข้าสู่ระบบ'}</button>
        </div>
      )}

      {authed && (
        <>
          {err && <div className="err">{err}</div>}
          <SlipBatch list={list} onAuth={() => setAuthed(false)} />
        </>
      )}
    </main>
  );
}

const css = `
  body{margin:0;background:#f6f3ff;font-family:'Anuphan','Noto Sans Thai',system-ui,sans-serif;color:#14111f}
  .wrap{max-width:560px;margin:0 auto;padding:16px}
  .top{display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;color:#4a18c4}
  .sm{font-size:13px}.muted{color:#5d6b6a}.warn{color:#c0392b}
  .box{background:#fff;border:1px solid #ece6fb;border-radius:16px;padding:16px;margin-bottom:12px}
  h2,h3{margin:0 0 8px;color:#4a18c4}h3{font-size:15px}
  input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #e1d8fb;border-radius:12px;font:inherit;font-size:16px;margin-bottom:8px}
  button{width:100%;margin-top:8px;padding:13px;border:0;border-radius:12px;background:#671cff;color:#fff;font:inherit;font-weight:700;font-size:16px}
  button:disabled{opacity:.6}
  button.ghost{width:auto;margin:0;padding:8px 12px;background:#ece6fb;color:#4a18c4;font-size:14px}
  .row{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .rw{padding:10px 0;border-bottom:1px solid #f0edf7}.rw:last-child{border-bottom:0}
  .ok{background:#e6f4ec;color:#1f8a5b;padding:10px 12px;border-radius:10px;margin-bottom:12px;font-size:14px}
  .err{background:#fbeaea;color:#c0392b;padding:10px 12px;border-radius:10px;margin:8px 0;font-size:14px}
`;
