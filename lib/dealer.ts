// เช็กสต๊อกร้านตัวแทน: คำสั่งในแชท, ลิงก์เฉพาะบัญชีที่หมดอายุได้, และเรียก Apps Script
import { createHmac, timingSafeEqual } from "crypto";

export const LINK_HOURS = 24;
const CALL_TIMEOUT_MS = 12_000;

// ต้องพิมพ์คำสั่งเดี่ยว ๆ (ถามสต๊อกรุ่นสินค้า เช่น "เช็คสต๊อก iPhone 17" ไม่นับ)
export function dealerCommand(text: string): "register" | "check" | undefined {
  const t = text.replace(/\s+/g, "").replace(/(ครับ|คับ|ค่ะ|คะ|ค่า|จ้า)$/, "");
  if (t === "ลงทะเบียนร้าน") return "register";
  return /^(เช็ค|เช็ก|เชค)สต(๊|็)?อ?ก$/.test(t) ? "check" : undefined;
}

// ลายเซ็นใช้ความลับฝั่งเซิร์ฟเวอร์ แยกจากการใช้กับ webhook ด้วยคำนำหน้า
function sign(payload: string): string {
  const secret = process.env.LINE_CHANNEL_SECRET;
  if (!secret) throw new Error("LINE_CHANNEL_SECRET not set");
  return createHmac("sha256", secret).update(`stock-link:${payload}`).digest("base64url");
}

export function createToken(userId: string, now = Date.now()): string {
  const body = { u: userId, e: now + LINK_HOURS * 3600_000 };
  const payload = Buffer.from(JSON.stringify(body)).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

// คืน userId เมื่อลายเซ็นถูกและยังไม่หมดอายุ
export function readToken(token: string, now = Date.now()): string | undefined {
  const [payload, signature, more] = token.split(".");
  if (!payload || !signature || more !== undefined) return undefined;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return undefined;
  try {
    const { u, e } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return typeof u === "string" && typeof e === "number" && e > now ? u : undefined;
  } catch {
    return undefined;
  }
}

export type DealerResponse = {
  dealer?: boolean;
  error?: string;
  row?: number;
  status?: "new" | "none" | "pending" | "approved";
  warehouse?: string;
  total?: number;
  version?: string;
  items?: { id: string; name: string; head: string }[]; // head = เลขที่ตัด 6 ตัวท้ายออก
  match?: "one" | "none" | "many" | "invalid";
  item?: { id: string; name: string; tail: string };
  result?: { total: number; found: number; missing: number; extra: number };
};

// คืน undefined เมื่อติดต่อไม่ได้ หรือ Apps Script ยังเป็นรุ่นเก่า
export async function callDealerSheet(
  action: string,
  body: Record<string, unknown>,
): Promise<DealerResponse | undefined> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CALL_TIMEOUT_MS);
  try {
    const res = await fetch(process.env.APPS_SCRIPT_URL ?? "", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "follow",
      cache: "no-store",
      signal: ctrl.signal,
      body: JSON.stringify({ ...body, action, key: process.env.APPS_SCRIPT_KEY }),
    });
    const json = (await res.json()) as DealerResponse;
    if (!json?.dealer) throw new Error("apps script has no dealer support");
    if (json.error) console.warn(`dealer ${action}: ${json.error} ${json.row ?? ""}`);
    return json;
  } catch (e) {
    console.error(`dealer ${action} failed:`, String(e).slice(0, 200));
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export const DEALER_ERROR_REPLY = "ตอนนี้ระบบเช็กสต๊อกขัดข้องค่ะ รบกวนลองใหม่อีกครั้งนะคะ 🙏";
export const REGISTER_REPLY =
  "แอดมินรับคำขอลงทะเบียนร้านแล้วค่ะ รอเจ้าหน้าที่ตรวจสอบและอนุมัตินะคะ 🙏";
export const PENDING_REPLY = "คำขอลงทะเบียนร้านรอเจ้าหน้าที่อนุมัติอยู่ค่ะ 🙏";
export const approvedReply = (warehouse: string) =>
  `บัญชีนี้ลงทะเบียนร้าน ${warehouse} แล้วค่ะ พิมพ์ "เช็คสต๊อก" ได้เลยนะคะ`;
export const linkReply = (warehouse: string, url: string) =>
  `ลิงก์เช็กสต๊อกของร้าน ${warehouse} ค่ะ 😊
${url}
ลิงก์ใช้ได้ ${LINK_HOURS} ชั่วโมง กรุณาอย่าส่งต่อให้ผู้อื่นนะคะ`;
