'use client';
// หน้าบัตรสมาชิก TCW ใน LINE (LIFF) — ร้านตัวแทนสมัคร / ผูกบัญชี / ดูแต้มและประวัติ
// ติดตั้ง: npm i @line/liff   ENV: NEXT_PUBLIC_LIFF_ID
// LIFF Endpoint URL: https://<โดเมนบอท>.vercel.app/liff/member

import { useEffect, useState } from 'react';
import CampaignLine from "@/app/_components/CampaignLine";
import { TierPano, PANO_CSS } from "@/app/_components/HalongPano";
import type { CrmMember } from '@/lib/crm';

type Liff = typeof import('@line/liff').default;

type Province = { n: string; a: { n: string; t: [string, string][] }[] };
const n = (v: number) => Number(v || 0).toLocaleString('th-TH');
const TIER_BG: Record<string, string> = {
  Silver: 'linear-gradient(135deg,#5d6478,#a3abbe)',
  Gold: 'linear-gradient(135deg,#9a6b12,#e6b84f)',
  Platinum: 'linear-gradient(135deg,#0d0f13,#272b33 55%,#5a6170)',
  Diamond: 'linear-gradient(135deg,#0a4f6e,#1d9bc9 55%,#7fd6ef)',
};

export default function MemberPage() {
  const [liff, setLiff] = useState<Liff | null>(null);
  const [state, setState] = useState<'loading' | 'register' | 'card' | 'error'>('loading');
  const [member, setMember] = useState<CrmMember | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    storeName: '', address: '', province: '', district: '', subdistrict: '', postcode: '',
    firstName: '', lastName: '', phone: '', consent: false,
  });
  const [geo, setGeo] = useState<Province[]>([]);
  const provinces = geo;
  const districts = provinces.find(p => p.n === form.province)?.a ?? [];
  const subdistricts = districts.find(a => a.n === form.district)?.t ?? [];
  const postcodes = Array.from(new Set(subdistricts.filter(t => !form.subdistrict || t[0] === form.subdistrict).map(t => t[1])));
  const complete = !!(form.storeName.trim() && form.province && form.district && form.subdistrict && form.postcode &&
    form.firstName.trim() && form.lastName.trim() && form.phone.length === 10 && form.consent);

  async function api(payload: Record<string, unknown>, l: Liff) {
    const idToken = l.getIDToken();
    if (!idToken) { l.login(); throw new Error('login'); }
    const res = await fetch('/api/member', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, idToken }),
    });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || 'เกิดข้อผิดพลาด');
    return data;
  }

  useEffect(() => {
    fetch('/th-address.json').then(r => r.json()).then(setGeo).catch(() => setGeo([]));
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const l = (await import('@line/liff')).default;
        await l.init({ liffId: process.env.NEXT_PUBLIC_LIFF_ID as string });
        if (!l.isLoggedIn()) { l.login(); return; }
        setLiff(l);
        const data = await api({ action: 'member' }, l);
        if (data.member) { setMember(data.member); setState('card'); } else setState('register');
      } catch (e) {
        if (e instanceof Error && e.message === 'login') return;
        setError(e instanceof Error ? e.message : String(e));
        setState('error');
      }
    })();
  }, []);

  async function submit() {
    if (!liff) return;
    setError(''); setBusy(true);
    try {
      const data = await api({ action: 'register', ...form }, liff);
      setMember(data.member);
      setNotice(data.status === 'linked' ? 'พบข้อมูลร้านเดิมแล้ว ผูกบัญชี LINE เรียบร้อยค่ะ' : 'ลงทะเบียนเรียบร้อย ยินดีต้อนรับค่ะ 🎉');
      setState('card');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally { setBusy(false); }
  }

  const m = member;
  const pct = m?.nextTier ? Math.max(3, Math.min(100, ((m.nextTier.target - m.nextTier.need) / (m.nextTier.target || 1)) * 100)) : 100;

  return (
    <main className="wrap">
      <style>{css}</style>
      <div className="brand">
        <img className="logo" src="/logo-tcw.png" alt="TCW" />
        <div><b>{m?.shopName || 'บริษัท ทีซีดับบลิว เทเลคอม จำกัด'}</b>{m?.tagline ? <small>{m.tagline}</small> : null}</div>
      </div>

      {state === 'loading' && <div className="box muted">กำลังโหลด…</div>}

      {state === 'error' && <div className="box err">{error}</div>}

      {state === 'register' && (
        <div className="box">
          <h2>สมัครสมาชิกใหม่</h2>
          <p className="muted">ร้านที่มีในระบบแล้ว กรอกชื่อและเบอร์ที่ให้ไว้กับพนักงาน แต้มจะขึ้นให้อัตโนมัติ</p>
          <label>ชื่อร้าน *</label>
          <input value={form.storeName} onChange={e => setForm({ ...form, storeName: e.target.value })} placeholder="ชื่อร้านของคุณ" />
          <label>ที่อยู่</label>
          <input value={form.address} autoComplete="street-address" onChange={e => setForm({ ...form, address: e.target.value })} placeholder="บ้านเลขที่ หมู่ ถนน" />
          <div className="two">
            <div><label>จังหวัด</label>
              <select value={form.province} onChange={e => setForm({ ...form, province: e.target.value, district: '', subdistrict: '', postcode: '' })}>
                <option value="">— เลือกจังหวัด —</option>
                {provinces.map(p => <option key={p.n} value={p.n}>{p.n}</option>)}
              </select></div>
            <div><label>อำเภอ</label>
              <select value={form.district} disabled={!form.province} onChange={e => setForm({ ...form, district: e.target.value, subdistrict: '', postcode: '' })}>
                <option value="">— เลือกอำเภอ —</option>
                {districts.map(a => <option key={a.n} value={a.n}>{a.n}</option>)}
              </select></div>
          </div>
          <div className="two">
            <div><label>ตำบล</label>
              <select value={form.subdistrict} disabled={!form.district}
                onChange={e => {
                  const t = subdistricts.find(x => x[0] === e.target.value);
                  setForm({ ...form, subdistrict: e.target.value, postcode: t ? t[1] : '' });
                }}>
                <option value="">— เลือกตำบล —</option>
                {subdistricts.map(t => <option key={t[0]} value={t[0]}>{t[0]}</option>)}
              </select></div>
            <div><label>รหัสไปรษณีย์</label>
              <select value={form.postcode} disabled={!form.subdistrict} onChange={e => setForm({ ...form, postcode: e.target.value })}>
                <option value="">—</option>
                {postcodes.map(z => <option key={z} value={z}>{z}</option>)}
              </select></div>
          </div>
          <div className="two">
            <div><label>ชื่อ เจ้าของร้าน</label>
              <input value={form.firstName} autoComplete="given-name" onChange={e => setForm({ ...form, firstName: e.target.value })} placeholder="ชื่อ" /></div>
            <div><label>นามสกุล</label>
              <input value={form.lastName} autoComplete="family-name" onChange={e => setForm({ ...form, lastName: e.target.value })} placeholder="นามสกุล" /></div>
          </div>
          <label>เบอร์โทร</label>
          <input value={form.phone} type="tel" inputMode="numeric" autoComplete="tel" maxLength={10}
            onChange={e => setForm({ ...form, phone: e.target.value.replace(/\D/g, '') })} placeholder="08xxxxxxxx" />
          <label className="consent">
            <input type="checkbox" checked={form.consent} onChange={e => setForm({ ...form, consent: e.target.checked })} />
            <span>ยินยอมให้บริษัท ทีซีดับบลิว เทเลคอม จำกัด เก็บชื่อ เบอร์โทร และประวัติการซื้อ เพื่อใช้สะสมแต้มและแจ้งข้อมูลสมาชิกผ่าน LINE</span>
          </label>
          {error && <div className="err">{error}</div>}
          <button disabled={busy || !complete} onClick={submit}>{busy ? 'กำลังบันทึก…' : 'ลงทะเบียน'}</button>
          <p className="muted sm center">ข้อมูลแต้มจะแสดงเฉพาะใน LINE ของคุณเท่านั้น</p>
        </div>
      )}

      {state === 'card' && m && (
        <>
          {notice && <div className="ok">{notice}</div>}
          <div className="card" style={{ background: TIER_BG[m.tier] || TIER_BG.Silver }}>
            <TierPano tier={m.tier} />
            <div className="row"><img className="cardlogo" src="/logo-tcw.png" alt="TCW" /><span className="tier">{m.tier.toUpperCase()}</span></div>
            <div className="pts">{n(m.points)}<small>แต้มคงเหลือ</small></div>
            <div className="name">{m.name}</div>
            <div className="row sm"><span>{m.id}</span><span>{m.phone}</span></div>
          </div>

          <div className="box">
            {m.nextTier ? (
              <>
                <div className="row sm"><span>ระดับถัดไป: <b>{m.nextTier.name}</b></span><span>สะสมอีก {n(m.nextTier.need)} แต้ม</span></div>
                <div className="bar"><i style={{ width: `${pct}%` }} /></div>
              </>
            ) : <div className="sm">ระดับสูงสุดแล้ว 🎉</div>}
            <CampaignLine c={m.campaign} />
            <div className="sm muted" style={{ marginTop: 8 }}>สมาชิกตั้งแต่ {m.joined}</div>
            <div className="sm muted">แสดงบัตรนี้ที่หน้าร้านเพื่อรับแต้มหรือแลกของรางวัล</div>
          </div>

          {!!m.rewards?.length && (
            <div className="box">
              <h3>{m.entitlement ? 'สิทธิ์ทริป' : 'ของรางวัล'}</h3>
              {m.entitlement && <div className="ok">🎉 สิทธิ์ของคุณ: <b>{m.entitlement}</b></div>}
              {m.rewards.map((r, i) => (
                <div className="rw" key={i}>
                  <div className="row sm"><b>{r.name}</b><span className={r.need === 0 ? 'plus' : 'need'}>{r.need === 0 ? '✅ ได้สิทธิ์แล้ว' : `อีก ${n(r.need)} แต้ม`}</span></div>
                  <div className="bar"><i style={{ width: `${Math.min(100, ((m.totalEarned ?? m.points) / (r.points || 1)) * 100)}%` }} /></div>
                  <div className="sm muted">ได้สิทธิ์เมื่อสะสมครบ {n(r.points)} แต้ม{r.need === 0 ? ' · ติดต่อพนักงานเพื่อรับสิทธิ์' : ''}</div>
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
  @import url('https://fonts.googleapis.com/css2?family=Anuphan:wght@400;500;600;700&display=swap');
  body{margin:0;background:#f6f3ff;font-family:'Anuphan','Noto Sans Thai',system-ui,sans-serif;color:#14111f}
  .wrap{max-width:480px;margin:0 auto;padding:16px}
  .brand{display:flex;gap:10px;align-items:center;margin-bottom:14px}
  .brand .logo{height:38px;width:auto;padding-right:12px;border-right:1px solid #e9e3fa}
  .brand b{display:block;font-size:14px}.brand small{color:#6b6582;font-size:12px}
  .card{color:#fff;border-radius:22px;padding:20px;box-shadow:0 18px 36px -14px #671cff88;margin-bottom:12px;position:relative;overflow:hidden}
  ${PANO_CSS}
  .card::after{content:'';position:absolute;right:-40px;top:-40px;width:160px;height:160px;border-radius:50%;background:#ffffff1f}
  .cardlogo{height:24px;filter:brightness(0) invert(1)}
  .card .cap{font-size:11px;letter-spacing:1.5px;opacity:.8;font-weight:700}
  .card .tier{font-weight:800;letter-spacing:1px}
  .card .pts{font-size:48px;font-weight:800;line-height:1;margin:22px 0 4px}
  .card .pts small{display:block;font-size:12px;font-weight:400;opacity:.85;margin-top:6px}
  .card .name{font-size:18px;font-weight:600;margin-top:14px}
  .row{display:flex;justify-content:space-between;align-items:center;gap:8px}
  .sm{font-size:13px}.muted{color:#5d6b6a}
  .card .row.sm{opacity:.85;margin-top:2px}
  .box{background:#fff;border:1px solid #ece6fb;border-radius:16px;padding:16px;margin-bottom:12px}
  h2,h3{margin:0 0 8px;color:#4a18c4}h3{font-size:15px}
  label{display:block;font-size:12.5px;color:#5d6b6a;margin:12px 0 4px}
  .two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .consent{display:flex;gap:10px;align-items:flex-start;margin-top:16px;color:#13201f;font-size:13px;line-height:1.5}
  .consent input{width:20px;height:20px;flex:none;margin:1px 0 0;accent-color:#671cff}
  .center{text-align:center;margin:12px 0 0}
  select{width:100%;box-sizing:border-box;padding:12px 10px;border:1px solid #e1d8fb;border-radius:12px;font:inherit;font-size:16px;background:#fff}
  select:disabled{opacity:.5}
  input{width:100%;box-sizing:border-box;padding:12px 14px;border:1px solid #e1d8fb;border-radius:12px;font:inherit;font-size:16px}
  button{width:100%;margin-top:16px;padding:13px;border:0;border-radius:12px;background:#06c755;color:#fff;font:inherit;font-weight:700;font-size:16px}
  button:disabled{opacity:.6}
  .bar{height:8px;background:#ece6fb;border-radius:9px;margin-top:8px;overflow:hidden}.bar i{display:block;height:100%;background:linear-gradient(90deg,#671cff,#c1a3fd)}
  .hist{display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid #eef1f0}
  .hist:last-child{border-bottom:0}.hist small{display:block;color:#5d6b6a;font-size:12px}
  .rw{padding:10px 0;border-bottom:1px solid #f0edf7}.rw:last-child{border-bottom:0}
  .need{color:#671cff;font-weight:700}
  .plus{color:#1f8a5b;font-weight:700}.minus{color:#c0392b;font-weight:700}
  .err{background:#fbeaea;color:#c0392b;padding:10px 12px;border-radius:10px;margin-top:10px;font-size:14px}
  .ok{background:#e6f4ec;color:#1f8a5b;padding:10px 12px;border-radius:10px;margin-bottom:12px;font-size:14px}
`;
