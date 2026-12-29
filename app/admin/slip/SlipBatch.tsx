'use client';
// ส่งสลิปค่าคอมหลายใบ: อัปโหลด → AI อ่านรหัส F-/ชื่อร้าน/ยอดจากหัวสลิป → จับคู่ร้าน → พนักงานตรวจแล้วติ๊กส่ง
import { useRef, useState } from 'react';
import type { CrmAdminRow } from '@/lib/crm';
import StoredSlips from './StoredSlips';

// ย่อรูปสลิปเป็น JPEG ไม่เกิน ~900KB (LINE รับรูปตัวอย่างได้ไม่เกิน 1MB)
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  let scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  for (let i = 0; i < 6; i++) {
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.85));
    if (blob && blob.size <= 900_000) return blob;
    scale *= 0.8;
  }
  throw new Error('ย่อรูปไม่สำเร็จ');
}

type Cand = { id: string; store: string; linked: boolean };
type Row = {
  key: number;
  blob: Blob;
  url: string;
  state: 'reading' | 'ready' | 'unread' | 'error';
  code?: string; shop?: string; period?: string; amount?: number;
  match?: 'sure' | 'unsure' | 'none';
  cands: Cand[];
  chosen: string;
  checked: boolean;
  send: 'idle' | 'sending' | 'sent' | 'error';
  err?: string;
};

const n = (v: number) => Number(v || 0).toLocaleString('th-TH', { maximumFractionDigits: 2 });

export default function SlipBatch({ list, onAuth }: { list: CrmAdminRow[]; onAuth: () => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [stored, setStored] = useState(0); // เปลี่ยนค่า = โหลดรายการร้านที่เก็บสลิปไว้ใหม่
  const [mode, setMode] = useState<'push' | 'store'>('store'); // store = เก็บไว้ให้ร้านกดขอเอง (ไม่เสียโควต้า push)
  const fileRef = useRef<HTMLInputElement>(null);
  const seq = useRef(0);

  const upd = (key: number, patch: Partial<Row>) => setRows(rs => rs.map(r => (r.key === key ? { ...r, ...patch } : r)));
  const linkedList = list.filter(r => r.id && r.linked).sort((a, b) => a.store.localeCompare(b.store, 'th'));

  async function analyze(key: number, blob: Blob) {
    try {
      const fd = new FormData();
      fd.append('file', blob, 'slip.jpg');
      const res = await fetch('/api/admin/slip/analyze', { method: 'POST', body: fd });
      if (res.status === 401) { onAuth(); return; }
      const d = await res.json();
      if (!d.ok) { upd(key, { state: 'error', err: d.error || 'อ่านไม่สำเร็จ' }); return; }
      if (!d.read) { upd(key, { state: 'unread' }); return; }
      const cands: Cand[] = d.candidates || [];
      const sure = d.status === 'sure' && cands[0]?.linked;
      upd(key, {
        state: 'ready', code: d.code, shop: d.shop, period: d.period, amount: d.amount,
        match: d.status, cands, chosen: sure ? cands[0].id : '', checked: !!sure,
      });
    } catch {
      upd(key, { state: 'error', err: 'อ่านไม่สำเร็จ' });
    }
  }

  async function pick(files: FileList | null) {
    if (!files || !files.length) return;
    setMsg('');
    const added: Row[] = [];
    for (const f of Array.from(files).slice(0, 30)) {
      try {
        const blob = await shrink(f);
        added.push({ key: ++seq.current, blob, url: URL.createObjectURL(blob), state: 'reading', cands: [], chosen: '', checked: false, send: 'idle' });
      } catch { /* ข้ามไฟล์ที่ไม่ใช่รูป */ }
    }
    setRows(rs => [...rs, ...added]);
    if (fileRef.current) fileRef.current.value = '';
    // อ่านทีละ 3 ใบ
    let i = 0;
    const worker = async () => { while (i < added.length) { const r = added[i++]; await analyze(r.key, r.blob); } };
    await Promise.all([worker(), worker(), worker()]);
  }

  const toSend = rows.filter(r => r.checked && r.chosen && r.send !== 'sent' && r.send !== 'sending');

  async function sendAll() {
    if (!toSend.length) return;
    const shops = new Set(toSend.map(r => r.chosen));
    if (!window.confirm(`${mode === 'store' ? 'เก็บสลิป' : 'ส่งสลิป'} ${toSend.length} ใบ ของ ${shops.size} ร้าน ${mode === 'store' ? 'ไว้ให้ร้านกดขอเอง (ยังไม่ส่ง LINE)' : 'ทาง LINE ทันที'} ใช่ไหม?\n(ตรวจชื่อร้านในตารางอีกครั้ง)`)) return;
    setBusy(true); setMsg('');
    let ok = 0, fail = 0;
    for (const r of toSend) {
      upd(r.key, { send: 'sending', err: undefined });
      try {
        const fd = new FormData();
        fd.append('id', r.chosen);
        fd.append('mode', mode);
        fd.append('file', r.blob, 'slip.jpg');
        if (r.period) fd.append('period', r.period);
        if (r.amount) fd.append('amount', String(r.amount));
        const res = await fetch('/api/admin/slip', { method: 'POST', body: fd });
        if (res.status === 401) { onAuth(); break; }
        const d = await res.json();
        if (d.ok) { ok++; upd(r.key, { send: 'sent', checked: false }); }
        else { fail++; upd(r.key, { send: 'error', err: d.error || 'ส่งไม่สำเร็จ' }); }
      } catch {
        fail++; upd(r.key, { send: 'error', err: 'ส่งไม่สำเร็จ' });
      }
    }
    setBusy(false);
    setStored(k => k + 1);
    setMsg(`${mode === 'store' ? 'เก็บสำเร็จ' : 'ส่งสำเร็จ'} ${ok} ใบ${fail ? ` · ไม่สำเร็จ ${fail} ใบ (ดูสถานะในตาราง)` : ''}`);
  }

  function clearAll() {
    rows.forEach(r => URL.revokeObjectURL(r.url));
    setRows([]); setMsg('');
  }

  return (
    <>
    <StoredSlips list={list} refreshKey={stored} onAuth={onAuth} />
    <div className="box">
      <h3>ส่งสลิปค่าคอมหลายใบ</h3>
      <div className="sm muted" style={{ marginBottom: 8 }}>
        เลือกรูปสลิปหลายใบ ระบบอ่านรหัส F- ชื่อร้าน และยอดจากหัวสลิป แล้วจับคู่ร้านให้ · ใบที่ไม่แน่ใจต้องเลือกร้านเอง และจะไม่ถูกติ๊กส่งให้อัตโนมัติ
      </div>
      <div className="sm" style={{ marginBottom: 8 }}>
        <label style={{ display: 'block' }}><input type="radio" style={{ width: 'auto', margin: '0 6px 0 0' }} checked={mode === 'store'} onChange={() => setMode('store')} />เก็บไว้ให้ร้านกดขอเอง (ไม่ส่ง LINE · ไม่เสียโควต้า)</label>
        <label style={{ display: 'block' }}><input type="radio" style={{ width: 'auto', margin: '0 6px 0 0' }} checked={mode === 'push'} onChange={() => setMode('push')} />ส่งให้ร้านทาง LINE ทันที</label>
      </div>
      <input ref={fileRef} type="file" accept="image/jpeg,image/png" multiple onChange={e => pick(e.target.files)} />
      {rows.map(r => (
        <div key={r.key} className="rw" style={{ display: 'flex', gap: 10 }}>
          <img src={r.url} alt="สลิป" style={{ width: 64, height: 96, objectFit: 'cover', objectPosition: 'top', borderRadius: 8, flex: 'none' }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            {r.state === 'reading' && <div className="muted sm">กำลังอ่านสลิป…</div>}
            {r.state === 'unread' && <div className="warn sm">อ่านหัวสลิปไม่ได้ — เลือกร้านเอง (ตรวจรูปให้ตรงกับร้านก่อนส่ง)</div>}
            {r.state === 'error' && <div className="warn sm">{r.err}</div>}
            {(r.state === 'ready' || r.state === 'unread') && (
              <>
                {r.state === 'ready' && (
                  <>
                    <div className="sm"><b>{r.code}</b> {r.shop} · <b>{r.amount ? `${n(r.amount)} บาท` : 'อ่านยอดไม่ได้'}</b>{r.period ? ` · ${r.period}` : ''}</div>
                    <div className="sm" style={{ color: r.match === 'sure' ? '#1f8a5b' : r.match === 'unsure' ? '#b7791f' : '#c0392b' }}>
                      {r.match === 'sure' ? '✅ ตรงกับร้านใน CRM' : r.match === 'unsure' ? '⚠️ ไม่แน่ใจ — เลือกร้านเอง' : '❓ ไม่พบร้านที่ตรง — เลือกร้านเอง'}
                    </div>
                  </>
                )}
                <select
                  value={r.chosen}
                  disabled={r.send === 'sent'}
                  onChange={e => upd(r.key, { chosen: e.target.value, checked: !!e.target.value && r.match === 'sure' && e.target.value === r.cands[0]?.id })}
                  style={{ width: '100%', padding: 8, margin: '6px 0', borderRadius: 8, font: 'inherit' }}
                >
                  <option value="">— ยังไม่เลือกร้าน (ไม่ส่ง) —</option>
                  {r.cands.length > 0 && <optgroup label="ที่ระบบแนะนำ">
                    {r.cands.map(c => <option key={c.id} value={c.id} disabled={!c.linked}>{c.store}{c.linked ? '' : ' (ยังไม่ผูก LINE)'}</option>)}
                  </optgroup>}
                  <optgroup label="ร้านที่ผูก LINE ทั้งหมด">
                    {linkedList.map(m => <option key={m.id} value={m.id}>{m.store || m.owner}</option>)}
                  </optgroup>
                </select>
                <label className="sm" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input type="checkbox" style={{ width: 'auto', margin: 0 }} checked={r.checked} disabled={!r.chosen || r.send === 'sent' || r.send === 'sending'}
                    onChange={e => upd(r.key, { checked: e.target.checked })} />
                  ตรวจแล้ว พร้อมส่ง
                </label>
              </>
            )}
            {r.send === 'sending' && <div className="sm muted">กำลังส่ง…</div>}
            {r.send === 'sent' && <div className="ok sm">{mode === 'store' ? 'เก็บไว้ให้ร้านแล้ว ✅' : 'ส่งแล้ว ✅'}</div>}
            {r.send === 'error' && <div className="err sm">{r.err}</div>}
          </div>
        </div>
      ))}
      {msg && <div className="ok">{msg}</div>}
      {rows.length > 0 && (
        <>
          <button disabled={busy || !toSend.length} onClick={sendAll}>{busy ? 'กำลังทำงาน…' : `${mode === 'store' ? 'เก็บที่ติ๊กไว้' : 'ส่งที่ติ๊กไว้'} (${toSend.length} ใบ)`}</button>
          <button className="ghost" style={{ marginTop: 8 }} disabled={busy} onClick={clearAll}>ล้างรายการ</button>
        </>
      )}
    </div>
    </>
  );
}
