// ร้านตัวแทนพิมพ์ "ขอสต๊อก ชื่อร้าน" → ดึงสต๊อกของร้านนั้นจากแท็บ "รหัส IMEI" (Apps Script)
// ร้านกำหนด: ใครพิมพ์ก็ขอได้ และเห็นเลข IMEI/Serial เต็ม · เลขเครื่องห้ามลง log หรือประวัติแชท
import type { HistoryItem } from "./history";

const TIMEOUT_MS = 20_000;
const MAX_LEN = 4800; // LINE รับข้อความละไม่เกิน 5,000 ตัวอักษร
const MAX_MESSAGES = 5;

// คืนชื่อร้านที่พิมพ์ต่อท้าย · "" = ไม่ได้พิมพ์ชื่อ · undefined = ไม่ใช่คำสั่งนี้
export function parseShopStockCommand(text: string): string | undefined {
  // คำสะกดผิดของ "สต๊อก" ถูกแก้ใน typos.ts แล้ว · ไม่มี "ขอ" นำต้องมีคำว่า "ร้าน" ต่อท้าย
  const m = text
    .trim()
    .match(/^(?:(?:ขอ|ข้อ|ขอร)\s*(?:(?:เช[็๊]?[คก]|ดู)\s*)?สต๊อก|(?:เช[็๊]?[คก]|ดู)\s*สต๊อก(?=\s*ร้าน))\s*(.*)$/);
  if (!m) return undefined;
  return shopPart(m[1]);
}

const shopPart = (s: string) =>
  s
    .replace(/(?:ด้วย|หน่อย|ครับผม|ครับ|คับ|ค่ะ|คะ|ค่า|จ้า|นะ)+\s*$/g, "")
    .replace(/^(?:ของ)?\s*(?:ร้าน)?\s*[:：]?\s*/, "")
    .trim();

// "เช็คสต๊อกหนึ่ง" (ไม่มีคำว่า ขอ / ร้าน) → ชื่อร้านที่น่าจะพิมพ์ · ใช้ได้เมื่อค้นแล้วพบร้านจริงเท่านั้น
// ข้อความที่ดูเป็นชื่อรุ่น/ตัวเลข/สี ไม่ลอง (ปล่อยให้ขั้นตอนปกติตอบ)
const LOOKS_PRODUCT =
  /iphone|ipad|samsung|oppo|vivo|realme|honor|redmi|xiaomi|poco|tecno|infinix|zte|ไอโฟน|ไอแพด|ซัมซุง|ออปโป้|วีโว่|เรียลมี|ฮอนเนอร์|สี|ราคา|รุ่น|ทั้งหมด|ทุก/i;
export function parseLooseShopStock(text: string): string | undefined {
  const m = text.trim().match(/^(?:เช[็๊]?[คก]|ดู)\s*สต๊อก\s*(.+)$/);
  const name = m ? shopPart(m[1]) : "";
  return name.length >= 2 && !LOOKS_PRODUCT.test(name) ? name : undefined;
}

// พิมพ์รหัสมาพร้อมชื่อร้าน เช่น บ้านมือถือ ANHP · ANHP บ้านมือถือ (มีหรือไม่มี F- ก็ได้)
// ใช้เมื่อค้นทั้งข้อความแล้วไม่พบเท่านั้น (ชื่อร้านบางร้านอาจลงท้ายด้วยอังกฤษ 4 ตัว)
export function splitShopCode(text: string) {
  const t = text.trim();
  const after = t.match(/^(.+?)(?:\s+|(?<=[ก-๙]))(?:รหัส(?:ร้าน)?\s*)?(?:F\s*-\s*)?([A-Za-z0-9]{4})$/i);
  const before = t.match(/^(?:รหัส(?:ร้าน)?\s*)?(?:F\s*-\s*)?([A-Za-z0-9]{4})(?:\s+|\s*-\s*)(.+)$/i);
  const found = after ? [after[1], after[2]] : before ? [before[2], before[1]] : undefined;
  return found ? { name: found[0].trim(), code: found[1].toUpperCase() } : undefined;
}

export const SHOP_NAME_ASK = "รบกวนพิมพ์ ขอสต๊อก ตามด้วยชื่อร้านด้วยนะคะ เช่น ขอสต๊อก ขายดีโมบาย";

// คำถามรหัสร้านเก็บชื่อร้านไว้ในตัว จึงตอบต่อได้จากประวัติแชท
const CODE_ASK = /^มีร้านชื่อ "(.+)" รบกวนแจ้งรหัสร้าน/;
export const shopCodeAsk = (name: string) =>
  `มีร้านชื่อ "${name}" รบกวนแจ้งรหัสร้านด้วยนะคะ (ตัวอักษร 4 ตัวหน้าชื่อร้าน F-XXXX)`;
export const SHOP_CODE_WRONG = "(ไม่พบรหัสที่แจ้งมาค่ะ รบกวนตรวจสอบอีกครั้งนะคะ)";

// ตอบรหัสหลังบอทถาม เช่น F-ABCD · ABCD · รหัส abcd ครับ
export function parseShopCodeReply(text: string, history: HistoryItem[]) {
  const lastAdmin = [...history].reverse().find((h) => h.role === "admin")?.text ?? "";
  const name = lastAdmin.match(CODE_ASK)?.[1];
  if (!name) return undefined;
  const t = text.replace(/รหัส(?:ร้าน)?|ครับผม|ครับ|คับ|ค่ะ|คะ|ค่า|จ้า|นะ/g, " ").trim();
  const code = t.match(/^(?:F\s*-\s*)?([A-Za-z0-9]{4})\s*-?$/i)?.[1];
  return code ? { name, code: code.toUpperCase(), ask: lastAdmin.split("\n")[0] } : undefined;
}

export type Devices = Record<string, string[]>; // ชื่อสินค้า → เลขเครื่อง

export type ShopStock =
  | { status: "ok"; shop: string; code?: string; items: [string, number][]; devices?: Devices }
  | { status: "many"; shops: string[]; count: number; sameName?: boolean }
  | { status: "none" };

export async function fetchShopStock(name: string, code?: string, alts?: string[]): Promise<ShopStock | null> {
  const url = process.env.APPS_SCRIPT_URL;
  if (!url) return null;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "follow",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ key: process.env.APPS_SCRIPT_KEY, action: "shop_stock", name, code, alts }),
    });
    const j = await res.json();
    // สคริปต์รุ่นเก่าไม่มี status
    if (!["ok", "many", "none"].includes(j?.status)) throw new Error(`reply ${JSON.stringify(j).slice(0, 100)}`);
    return j as ShopStock;
  } catch (e) {
    console.error("shop stock failed:", String(e));
    return null;
  }
}

// ข้อความตอบ (ยาวเกินแบ่งหลายข้อความ)
export function shopStockMessages(result: ShopStock): string[] {
  if (result.status === "none") {
    return ["ไม่พบชื่อร้านนี้ค่ะ รบกวนตรวจสอบชื่อร้านอีกครั้งนะคะ"];
  }
  if (result.status === "many") {
    if (!result.shops.length) {
      return [`พบชื่อร้านคล้ายกัน ${result.count} ร้านค่ะ รบกวนพิมพ์ชื่อร้านเพิ่มอีกนิดนะคะ`];
    }
    const list = result.shops.map((s) => `- ${s}`).join("\n");
    return [`พบหลายร้านค่ะ รบกวนพิมพ์ ขอสต๊อก ตามด้วยชื่อร้านตามนี้นะคะ\n${list}`];
  }
  // ร้านที่อยู่ในชีทแต่ไม่มีสินค้า → แจ้งว่าไม่มีสินค้าวางหน้าร้าน และสต๊อก 0 เครื่อง
  if (!result.items.length) {
    return [
      [
        `สต๊อกร้าน ${result.shop}`,
        ...(result.code ? [`รหัสร้าน F-${result.code}`] : []),
        "ไม่มีสินค้าวางหน้าร้าน",
        "จำนวนสต๊อก 0 เครื่อง",
      ].join("\n"),
    ];
  }
  const total = result.items.reduce((n, [, q]) => n + q, 0);
  const lines = [
    `สต๊อกร้าน ${result.shop}`,
    ...(result.code ? [`รหัสร้าน F-${result.code}`] : []),
    ...result.items.flatMap(([product, q]) => [
      `- ${product} : ${q}`,
      ...(result.devices?.[product] ?? []).map((d) => `   ${d}`),
    ]),
    `รวม ${total} เครื่องค่ะ`,
  ];
  const out: string[] = [""];
  for (const line of lines) {
    const last = out[out.length - 1];
    if (last && last.length + line.length + 1 > MAX_LEN) out.push(line);
    else out[out.length - 1] = last ? `${last}\n${line}` : line;
  }
  if (out.length <= MAX_MESSAGES) return out;
  const cut = out.slice(0, MAX_MESSAGES);
  cut[MAX_MESSAGES - 1] += "\n(รายการเยอะเกิน แสดงได้ไม่ครบค่ะ)";
  return cut;
}
