// ต้องการชำระค่างวด → ถามว่าผ่อนกับไฟแนนซ์ไหน แล้วส่งวิธีชำระของเจ้านั้น (เป็นการ์ด)
// ข้อความและลิงก์ร้านเป็นผู้กำหนด ห้ามให้ AI แต่งช่องทางชำระเอง
import type { HistoryItem } from "./history";

const VIEW = "ลูกค้าสามารถเข้าตรวจสอบยอดชำระได้ที่";
const CHECK_BUTTON = "ตรวจสอบยอดชำระ";

const INFO = [
  {
    name: "SAMSUNG Vyver",
    match: /ไวเวอร์|วี\s*พลัส|vyver|vyvr|(?<![a-z])v\s*(\+|plus)/i,
    text: VIEW,
    url: "https://www.vyvr.co/payment",
    button: CHECK_BUTTON,
  },
  {
    name: "SAMSUNG KBJ",
    match: /เค\s*บี\s*เจ|kbj/i,
    text: VIEW,
    url: "https://custdue.kbjcapital.co.th/",
    button: CHECK_BUTTON,
  },
  {
    name: "SG+",
    match: /เอส\s*จี|(?<![a-z])sg(?![a-z])/i,
    text: VIEW,
    url: "https://qr.sgcapital.co.th/view/qr",
    button: CHECK_BUTTON,
  },
  {
    // "เอส" คำเดียวนับเฉพาะเมื่อพิมพ์มาเดี่ยว ๆ (คำอย่าง เอสจี เอสเอ็มเอส ขึ้นต้นเหมือนกัน)
    name: "S-leasing",
    match: /เอส\s*ลีส|s[\s-]*leasing|^\s*เอส\s*(ค่ะ|คะ|ครับ|จ้า)?\s*$/i,
    text: `ระบบจะส่งการ์ดชำระให้ลูกค้า 2 ช่องทาง
1. SMS เบอร์ที่ลูกค้าลงทะเบียน
2. Line OA ของ S-leasing`,
    url: "https://sphone.sleasing.co.th/qr-payment",
    button: "เปิด Line OA S-leasing",
  },
];

// reply = ข้อความแบบตัวอักษร ใช้บันทึกประวัติแชท
export const FINANCES = INFO.map((f) => ({ ...f, reply: `${f.text}\n${f.url}` }));

export const PAY_MENU_QUESTION = "คุณลูกค้าผ่อนกับไฟแนนซ์ไหนคะ";
export const PAY_MENU_REPLY = `${PAY_MENU_QUESTION}
${FINANCES.map((f, i) => `กด ${i + 1} : ${f.name}`).join("\n")}`;

const WANTS_TO_PAY =
  /(ชำระ|จ่าย|โอน|ส่ง|เช็ค|เช็ก|ตรวจสอบ|ตรวจ|ดู)\s*(ยอด)?\s*(ค่า)?\s*(งวด|ผ่อน)|ยอด\s*(ค่า)?\s*งวด|ช่องทาง[^\n]{0,20}(งวด|ผ่อน)|(ค่างวด|ค่าผ่อน)[^\n]{0,20}(ช่องทาง|ที่ไหน|ที่ใด|ยังไง|อย่างไร)/;
// แจ้งว่าจ่ายแล้ว/ส่งสลิป, มีปัญหา, หรือถามราคาก่อนซื้อ → ไม่ส่งวิธีชำระ
const NOT_PAYING =
  /(งวด|ผ่อน|ชำระ|จ่าย|โอน)[^\n]{0,20}แล้ว|สลิป|ไม่ได้|ไม่เข้า|ไม่ขึ้น|ดาวน์|ราคา|เรท|ตาราง|iphone|ไอโฟน/i;

const companies = (text: string) => FINANCES.filter((f) => f.match.test(text));

// คืนข้อความที่จะตอบ · undefined = ไม่ใช่เรื่องชำระค่างวด
export function installmentPayReply(text: string, history: HistoryItem[]): string | undefined {
  const lastAdmin = [...history].reverse().find((h) => h.role === "admin");
  if (lastAdmin?.text === PAY_MENU_REPLY && text.trim().length <= 40) {
    // ตอบเมนู: ตัวเลข 1-4 หรือชื่อไฟแนนซ์
    const number = text.trim().match(/^(?:กด|เลือก|ข้อ)?\s*([1-4])\s*(ค่ะ|คะ|ครับ|จ้า)?$/)?.[1];
    if (number) return FINANCES[Number(number) - 1].reply;
    const named = companies(text);
    if (named.length === 1 && !/แล้ว|สลิป/.test(text)) return named[0].reply;
  }
  if (!WANTS_TO_PAY.test(text) || NOT_PAYING.test(text)) return undefined;
  const named = companies(text);
  return named.length === 1 ? named[0].reply : PAY_MENU_REPLY;
}
