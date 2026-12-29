// จับคู่สลิปค่าคอม → ร้านใน CRM จาก "รหัสคลัง F-" + "ชื่อร้าน" ที่พิมพ์ที่หัวสลิป
// รหัส 4 ตัวหลัง F- ซ้ำกันได้ (หลายร้าน) จึงต้องดูชื่อร้านด้วย · ไม่แน่ใจ = ให้พนักงานเลือกเอง (ห้ามส่งอัตโนมัติ)

export type SlipMember = { id: string; store: string; wh: string[]; linked: boolean };
export type SlipRead = { code: string; shop: string };
export type SlipCandidate = { id: string; store: string; linked: boolean };
export type SlipMatch = { status: 'sure' | 'unsure' | 'none'; candidates: SlipCandidate[] };

const key = (s: string) => s.toLowerCase().replace(/[\s.\-_()/]+/g, '');
const prefixOf = (wh: string) => /^F-([A-Z0-9]+)/i.exec(wh.trim())?.[1]?.toUpperCase() ?? '';
const labelOf = (wh: string) => key(wh.replace(/^F-[A-Za-z0-9]+-?/i, ''));

// ชื่อเดียวกัน หรือชื่อหนึ่งอยู่ในอีกชื่อ (อย่างน้อย 3 ตัวอักษร)
const sameName = (a: string, b: string) => !!a && !!b && (a === b || (Math.min(a.length, b.length) >= 3 && (a.includes(b) || b.includes(a))));

export function matchSlip(read: SlipRead, members: SlipMember[]): SlipMatch {
  const code = (/^F-?([A-Za-z0-9]{3,6})/i.exec(read.code.trim())?.[1] ?? '').toUpperCase();
  const shop = key(read.shop);
  const exact: SlipMember[] = [];
  const loose: SlipMember[] = [];
  for (const m of members) {
    const store = key(m.store);
    let codeHit = false;
    let nameHit = sameName(shop, store);
    for (const wh of m.wh) {
      if (code && prefixOf(wh) === code) codeHit = true;
      if (sameName(shop, labelOf(wh))) nameHit = true;
      if (code && prefixOf(wh) === code && sameName(shop, labelOf(wh))) nameHit = true;
    }
    // ถูกทั้งรหัสและชื่อ ต้องมาจากคลังเดียวกัน
    const both = m.wh.some((wh) => code && prefixOf(wh) === code && sameName(shop, labelOf(wh)));
    if (both) exact.push(m);
    else if (codeHit || nameHit) loose.push(m);
  }
  const pick = (list: SlipMember[]): SlipCandidate[] =>
    list.slice(0, 3).map((m) => ({ id: m.id, store: m.store, linked: m.linked }));
  if (exact.length === 1) return { status: 'sure', candidates: pick(exact) };
  if (exact.length > 1) return { status: 'unsure', candidates: pick(exact) };
  if (loose.length) return { status: 'unsure', candidates: pick(loose) };
  return { status: 'none', candidates: [] };
}
