'use client';
// หน้าแอดมิน: เลือกร้านเพื่อดูแต้ม (ดูอย่างเดียว) · เข้าด้วย ADMIN_PASSWORD
import { useEffect, useMemo, useRef, useState } from 'react';
import SlipBatch, { shrink } from './SlipBatch';
import CampaignLine from "@/app/_components/CampaignLine";
import { TierPano, PANO_CSS } from "@/app/_components/HalongPano";
import type { CrmAdminInfo, CrmAdminRow, CrmMember } from '@/lib/crm';

const n = (v: number) => Number(v || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });
const TIER_BG: Record<string, string> = {
  Silver: 'linear-gradient(135deg,#5d6478,#a3abbe)',
  Gold: 'linear-gradient(135deg,#9a6b12,#e6b84f)',
  Platinum: 'linear-gradient(135deg,#0d0f13,#272b33 55%,#5a6170)',
  Diamond: 'linear-gradient(135deg,#0a4f6e,#1d9bc9 55%,#7fd6ef)',
};

async function api(body: Record<string, unknown>) {
  const res = await fetch('/api/admin/crm', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await res.json();
  return { status: res.status, ...data } as { status: number; ok: boolean; error?: string; members?: CrmAdminRow[]; member?: CrmMember; info?: CrmAdminInfo };
}

export default function AdminCrm() {
  const [authed, setAuthed] = useState<boolean | null>(null);
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [list, setList] = useState<CrmAdminRow[]>([]);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<{ member: CrmMember; info: CrmAdminInfo } | null>(null);
  const [slip, setSlip] = useState<{ blob: Blob; url: string } | null>(null);
  const [slipMsg, setSlipMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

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
    setAuthed(false); setList([]); setSel(null);
  }

  async function open(id: string) {
    setBusy(true); setErr('');
    const r = await api({ action: 'member', id });
    setBusy(false);
    if (r.status === 401) { setAuthed(false); return; }
    if (!r.ok || !r.member || !r.info) { setErr(r.error || 'เปิดไม่สำเร็จ'); return; }
    setSel({ member: r.member, info: r.info });
    clearSlip(); setSlipMsg(null);
    window.scrollTo(0, 0);
  }

  function clearSlip() {
    if (slip) URL.revokeObjectURL(slip.url);
    setSlip(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  async function pickSlip(f: File | undefined) {
    setSlipMsg(null);
    clearSlip();
    if (!f) return;
    try {
      const blob = await shrink(f);
      setSlip({ blob, url: URL.createObjectURL(blob) });
    } catch (e) {
      setSlipMsg({ ok: false, text: e instanceof Error ? e.message : 'อ่านรูปไม่สำเร็จ' });
    }
  }

  async function sendSlip() {
    if (!sel || !slip) return;
    if (!window.confirm(`ส่งสลิปนี้ให้ร้าน "${sel.info.store || sel.member.name}" ทาง LINE ใช่ไหม?`)) return;
    setBusy(true); setSlipMsg(null);
    const fd = new FormData();
    fd.append('id', sel.member.id);
    fd.append('file', slip.blob, 'slip.jpg');
    try {
      const res = await fetch('/api/admin/slip', { method: 'POST', body: fd });
      const data = await res.json();
      if (res.status === 401) { setAuthed(false); return; }
      if (!data.ok) { setSlipMsg({ ok: false, text: data.error || 'ส่งไม่สำเร็จ' }); return; }
      setSlipMsg({ ok: true, text: 'ส่งสลิปให้ร้านแล้ว' });
      clearSlip();
    } catch {
      setSlipMsg({ ok: false, text: 'ส่งไม่สำเร็จ ลองใหม่อีกครั้ง' });
    } finally {
      setBusy(false);
    }
  }

  const shown = useMemo(() => {
    const k = q.trim().toLowerCase();
    const rows = k ? list.filter(r => `${r.store} ${r.owner} ${r.phone} ${r.id}`.toLowerCase().includes(k)) : list;
    return rows.slice().sort((a, b) => b.points - a.points);
  }, [list, q]);

  const m = sel?.member;
  return (
    <main className="wrap">
      <style>{css}</style>
      <div className="top"><b>แอดมิน · แต้มสมาชิก TCW</b>{authed && <button className="ghost" onClick={logout}>ออกจากระบบ</button>}</div>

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

      {authed && !sel && (
        <>
          <SlipBatch list={list} onAuth={() => setAuthed(false)} />
          <input value={q} placeholder="ค้นหาชื่อร้าน / เจ้าของ / เบอร์ / รหัสสมาชิก" onChange={e => setQ(e.target.value)} />
          {err && <div className="err">{err}</div>}
          <div className="muted sm" style={{ margin: '8px 0' }}>{busy ? 'กำลังโหลด…' : `${shown.length} ร้าน`}</div>
          {shown.map(r => (
            <button key={r.id || r.phone} className="item" disabled={!r.id} onClick={() => open(r.id)}>
              <div>
                <b>{r.store || '(ยังไม่มีชื่อร้าน)'}</b>
                <small>{r.owner} · {r.phone}</small>
                <small>
                  {r.linked ? '✅ ผูก LINE' : '⚪ ยังไม่ผูก LINE'} · {r.wh ? `${r.wh} คลัง` : <span className="warn">ยังไม่ผูกคลัง F-</span>}
                </small>
              </div>
              <div className="right"><b>{n(r.points)}</b><small>{r.tier}</small></div>
            </button>
          ))}
        </>
      )}

      {authed && sel && m && (
        <>
          <button className="ghost" style={{ marginBottom: 10 }} onClick={() => { setSel(null); clearSlip(); setSlipMsg(null); }}>← กลับไปเลือกร้าน</button>
          {err && <div className="err">{err}</div>}
          <div className="card" style={{ background: TIER_BG[m.tier] || TIER_BG.Silver }}>
            <TierPano tier={m.tier} />
            <div className="row"><span className="cap">มุมมองแอดมิน</span><span className="tier">{m.tier.toUpperCase()}</span></div>
            <div className="pts">{n(m.points)}<small>แต้มคงเหลือ</small></div>
            <div className="name">{m.name}</div>
            <div className="row sm"><span>{m.id}</span><span>{sel.info.phoneFull}</span></div>
          </div>
          <div className="box sm">
            <div><b>เจ้าของ:</b> {sel.info.owner || '-'}</div>
            <div><b>LINE:</b> {sel.info.linked ? '✅ ผูกแล้ว' : '⚪ ยังไม่ผูก'}</div>
            <div><b>คลัง F- ที่ผูก:</b> {sel.info.wh.length ? sel.info.wh.join(', ') : <span className="warn">ยังไม่ผูก (แต้มเป็น 0)</span>}</div>
            <CampaignLine c={m.campaign} />
            {m.nextTier && <div><b>ระดับถัดไป:</b> {m.nextTier.name} อีก {n(m.nextTier.need)} แต้ม</div>}
          </div>
          <div className="box">
            <h3>ส่งสลิปให้ร้านนี้ทาง LINE</h3>
            {!sel.info.linked ? (
              <div className="muted sm">ร้านนี้ยังไม่ผูก LINE จึงส่งสลิปไม่ได้</div>
            ) : (
              <>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png" onChange={e => pickSlip(e.target.files?.[0])} />
                {slip && <img src={slip.url} alt="ตัวอย่างสลิป" style={{ maxWidth: '100%', maxHeight: 360, borderRadius: 12, display: 'block', margin: '8px auto' }} />}
                {slip && <button disabled={busy} onClick={sendSlip}>{busy ? 'กำลังส่ง…' : 'ส่งสลิปให้ร้านนี้'}</button>}
                {slipMsg && <div className={slipMsg.ok ? 'ok' : 'err'}>{slipMsg.text}</div>}
                <div className="sm muted">ตรวจชื่อร้านและรูปให้ถูกต้องก่อนกดส่ง · รูปจะถูกลบจากระบบภายใน 7 วัน</div>
              </>
            )}
          </div>
          {!!m.rewards?.length && (
            <div className="box">
              <h3>สิทธิ์ทริป</h3>
              {m.entitlement && <div className="ok">🎉 สิทธิ์ของคุณ: <b>{m.entitlement}</b></div>}
              {m.rewards.map((r, i) => (
                <div className="rw" key={i}>
                  <div className="row sm"><b>{r.name}</b><span className={r.need === 0 ? 'plus' : 'need'}>{r.need === 0 ? '✅ ได้สิทธิ์แล้ว' : `อีก ${n(r.need)} แต้ม`}</span></div>
                  <div className="bar"><i style={{ width: `${Math.min(100, ((m.totalEarned ?? m.points) / (r.points || 1)) * 100)}%` }} /></div>
                  <div className="sm muted">ได้สิทธิ์เมื่อสะสมครบ {n(r.points)} แต้ม</div>
                </div>
              ))}
              <div className="sm muted" style={{ marginTop: 10 }}>* ห้ามซื้อขาย โอนสิทธิ์ หรือแลกเปลี่ยนเป็นเงินสดทุกกรณี</div>
            </div>
          )}
          <div className="box">
            <h3>ประวัติล่าสุด</h3>
            {m.history.length === 0 && <div className="muted sm">ยังไม่มีรายการ</div>}
            {m.history.map((h, i) => (
              <div className="hist" key={i}>
                <div><b>{h.type === 'buy' ? '🛒 ' : '🎁 '}{h.item}</b><small>{h.date}</small></div>
                <span className={h.points >= 0 ? 'plus' : 'minus'}>{h.points >= 0 ? '+' : ''}{n(h.points)}</span>
              </div>
            ))}
          </div>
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
  .item{display:flex;justify-content:space-between;align-items:center;gap:10px;text-align:left;background:#fff;color:#14111f;border:1px solid #ece6fb;font-weight:400;font-size:15px;margin:0 0 8px}
  .item small{display:block;color:#5d6b6a;font-size:12.5px;margin-top:2px}
  .item .right{text-align:right;flex:none}.item .right b{font-size:20px;color:#4a18c4}
  .row{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .card{color:#fff;border-radius:22px;padding:20px;box-shadow:0 18px 36px -14px #671cff88;margin-bottom:12px;position:relative;overflow:hidden}
  ${PANO_CSS}
  .card::after{content:'';position:absolute;right:-40px;top:-40px;width:160px;height:160px;border-radius:50%;background:#ffffff1f}
  .card .cap{font-size:11px;letter-spacing:1.5px;opacity:.8;font-weight:700}
  .card .tier{font-weight:800;letter-spacing:1px}
  .card .pts{font-size:48px;font-weight:800;line-height:1;margin:22px 0 4px}
  .card .pts small{display:block;font-size:12px;font-weight:400;opacity:.85;margin-top:6px}
  .card .name{font-size:18px;font-weight:600;margin-top:14px}
  .card .row.sm{opacity:.85;margin-top:2px}
  .bar{height:8px;background:#ece6fb;border-radius:9px;margin-top:8px;overflow:hidden}.bar i{display:block;height:100%;background:linear-gradient(90deg,#671cff,#c1a3fd)}
  .hist{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid #eef1f0}
  .hist:last-child{border-bottom:0}.hist small{display:block;color:#5d6b6a;font-size:12px}
  .rw{padding:10px 0;border-bottom:1px solid #f0edf7}.rw:last-child{border-bottom:0}
  .need{color:#671cff;font-weight:700}.plus{color:#1f8a5b;font-weight:700}.minus{color:#c0392b;font-weight:700}
  .ok{background:#e6f4ec;color:#1f8a5b;padding:10px 12px;border-radius:10px;margin-bottom:12px;font-size:14px}
  .err{background:#fbeaea;color:#c0392b;padding:10px 12px;border-radius:10px;margin:8px 0;font-size:14px}
`;
