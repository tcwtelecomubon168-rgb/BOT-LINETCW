'use client';
// รายการร้านที่มีสลิปค่าคอมเก็บไว้แล้ว (ยังไม่หมดอายุ) — ไม่แสดงรูป
import { useEffect, useState } from 'react';
import type { CrmAdminRow } from '@/lib/crm';

type Item = { id: string; at: string; expires: string };

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function StoredSlips({ list, refreshKey, onAuth }: { list: CrmAdminRow[]; refreshKey: number; onAuth: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [unknown, setUnknown] = useState(0);
  const [err, setErr] = useState('');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch('/api/admin/slip/stored', { cache: 'no-store' });
        if (res.status === 401) { onAuth(); return; }
        const d = await res.json();
        if (!alive) return;
        if (!d.ok) { setErr(d.error || 'โหลดรายการไม่สำเร็จ'); return; }
        setErr(''); setItems(d.items || []); setUnknown(d.unknown || 0);
      } catch {
        if (alive) setErr('โหลดรายการไม่สำเร็จ');
      }
    })();
    return () => { alive = false; };
  }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = (id: string) => {
    const m = list.find(r => r.id === id);
    return m ? m.store || m.owner || id : id;
  };

  return (
    <div className="box">
      <h3>ร้านที่เก็บสลิปไว้แล้ว{items ? ` (${items.length} ร้าน)` : ''}</h3>
      {err && <div className="err sm">{err}</div>}
      {!err && !items && <div className="muted sm">กำลังโหลด…</div>}
      {items && items.length === 0 && <div className="muted sm">ยังไม่มีสลิปที่เก็บไว้</div>}
      {items?.map(i => (
        <div key={i.id} className="rw sm" style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <b>{name(i.id)}</b>
          <span className="muted">เก็บ {fmt(i.at)} · หมด {fmt(i.expires)}</span>
        </div>
      ))}
      {unknown > 0 && <div className="muted sm" style={{ marginTop: 6 }}>มีสลิปอีก {unknown} ใบที่เก็บก่อนระบบจดชื่อร้าน (ร้านยังขอได้ แต่ไม่ทราบว่าของร้านไหน)</div>}
    </div>
  );
}
