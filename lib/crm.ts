// เรียก API ของ TCW CRM (Apps Script doPost) — ใช้ฝั่ง server เท่านั้น
// ENV: CRM_API_URL = ลิงก์ /exec ของ deployment "TCW CRM API", CRM_API_KEY = รหัสเดียวกับใน Script properties

export type CrmHistory = { type: 'buy' | 'redeem'; date: string; item: string; points: number };

export type CrmCampaign = { start: string; end: string; daysLeft: number; started: boolean };

export type CrmMember = {
  campaign?: CrmCampaign;
  entitlement?: string;
  totalEarned?: number;
  id: string;
  name: string;
  phone: string;
  tier: 'Silver' | 'Gold' | 'Platinum' | string;
  points: number;
  totalSpent: number;
  multiplier: number;
  joined: string;
  nextTier: { name: string; need: number; target: number } | null;
  bahtPerPoint: number;
  rule?: string; // เช่น "1 เครื่อง = 1 แต้ม"
  shopName: string;
  tagline: string;
  rewards?: { name: string; points: number; need: number }[];
  history: CrmHistory[];
};

export type CrmAdminRow = {
  id: string; store: string; owner: string; phone: string; wh: number; linked: boolean; points: number; tier: string;
};
export type CrmAdminInfo = { store: string; owner: string; phoneFull: string; wh: string[]; linked: boolean };

type CrmResult = {
  ok: boolean; error?: string; status?: string; member?: CrmMember | null;
  members?: CrmAdminRow[]; info?: CrmAdminInfo;
};

async function callCrm(body: Record<string, unknown>): Promise<CrmResult> {
  const url = process.env.CRM_API_URL;
  const key = process.env.CRM_API_KEY;
  if (!url || !key) throw new Error('CRM_API_URL / CRM_API_KEY not set');
  // Apps Script ตอบ 302 ไป googleusercontent — fetch จะตามไปเอง
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...body, key }),
    redirect: 'follow',
    cache: 'no-store',
  });
  const text = await res.text();
  try {
    return JSON.parse(text) as CrmResult;
  } catch {
    throw new Error('CRM API ตอบกลับไม่ใช่ JSON (เช็ก deployment ว่าเป็น Anyone / Execute as Me): ' + text.slice(0, 120));
  }
}

export async function getMember(lineUserId: string): Promise<CrmMember | null> {
  const r = await callCrm({ action: 'member', lineUserId });
  if (!r.ok) throw new Error(r.error || 'CRM error');
  return r.member ?? null;
}

export async function registerMember(input: {
  lineUserId: string;
  storeName: string;
  address?: string;
  province: string;
  district: string;
  subdistrict: string;
  postcode: string;
  firstName: string; // ชื่อเจ้าของร้าน
  lastName: string;
  phone: string;
  consent: boolean;
  displayName?: string;
}): Promise<{ status: string; member: CrmMember }> {
  const r = await callCrm({ action: 'register', ...input });
  if (!r.ok || !r.member) throw new Error(r.error || 'สมัครไม่สำเร็จ');
  return { status: r.status || 'created', member: r.member };
}

// ---- หน้าแอดมิน (เรียกหลังตรวจรหัสผ่านแอดมินแล้วเท่านั้น) ----
export async function adminListMembers(): Promise<CrmAdminRow[]> {
  const r = await callCrm({ action: 'adminList' });
  if (!r.ok) throw new Error(r.error || 'CRM error');
  return r.members ?? [];
}

export async function adminGetMember(id: string): Promise<{ member: CrmMember; info: CrmAdminInfo }> {
  const r = await callCrm({ action: 'adminMember', id });
  if (!r.ok || !r.member || !r.info) throw new Error(r.error || 'ไม่พบร้านนี้');
  return { member: r.member, info: r.info };
}
