// เรื่องเลขบัญชี: ต้องรู้ก่อนว่าตัดสดหรือขายไฟแนนซ์ แล้ว "โค้ด" เป็นคนเลือกคำตอบจากชีท FAQ
export type PayType = "cash" | "finance" | "unknown";
export type FaqRow = [string, string, string]; // [หมวด, คำถาม, คำตอบ]

export const BANK_ASK_REPLY = "ลูกค้าขายไฟแนนซ์ หรือ ตัดสด ครับ";

// รูป QR สำหรับขายไฟแนนซ์ (ไฟล์ใน public/ — เปลี่ยนรูปได้ด้วยการ push เท่านั้น ไม่อ่านลิงก์จากชีท)
export const FINANCE_QR_PATH = "/qr-finance.jpg";
// ใช้เมื่อชีท FAQ ยังไม่มีแถวคำตอบสำหรับไฟแนนซ์
export const FINANCE_QR_TEXT = "กรณีขายไฟแนนซ์ สแกน QR Code ด้านล่างได้เลยครับ";

// เงินดาวน์โอนเข้าช่องทางไหน → ใช้ QR เดียวกับขายไฟแนนซ์ (ร้านกำหนด)
export const DOWN_PAYMENT_QR_TEXT = "เงินดาวน์ สแกน QR Code ด้านล่างได้เลยค่ะ";

// ลูกค้าสะกดหลายแบบ: ดาวน์ ดาวน ดาว์น หรือ "เงินดาว" · "ดาว" เดี่ยว ๆ ไม่นับ
const DOWN_WORD =
  /(?:ดาว์?น์?|ดาว์|(?:เงิน|ค่า|ยอด|โอน|จ่าย|ชำระ)\s*ดาว)(?!์?\s*(?:โหลด|โลด))/;

export function asksDownPaymentAccount(text: string): boolean {
  const t = text.toLowerCase();
  if (!DOWN_WORD.test(t)) return false;
  // แจ้งว่าโอนแล้ว ส่งสลิป ขอเงินคืน หรือเรื่องใช้งานแอป → ไม่ส่ง QR
  if (/(โอน|จ่าย|ชำระ)[^\n]{0,20}แล้ว|สลิป|คืน|แอป|ไม่ได้/.test(t)) return false;
  return /บัญชี|บช|บ\.ช|เลขบช|qr|คิวอาร์|พร้อมเพย์|สแกน|(โอน|จ่าย|ชำระ)[^\n]{0,25}(ไหน|ยังไง|อย่างไร|ช่องทาง)|ช่องทาง[^\n]{0,15}(โอน|จ่าย|ชำระ)/.test(t);
}

const KEYWORD = { cash: "ตัดสด", finance: "ไฟแนนซ์" } as const;

// กรณีชัดเจน ให้โค้ดตัดสินเองโดยไม่เรียก AI · ไม่ชัด = undefined (ให้ AI ตัดสิน)
export function detectPayType(
  text: string,
  history: { role: "user" | "admin"; text: string }[],
): "cash" | "finance" | undefined {
  const t = text.toLowerCase();
  // แจ้งว่าโอนแล้ว หรือมีเรื่องสินค้าปนอยู่ → ไม่ตัดสินเอง
  if (/แล้ว|ราคา|มีไหม|มีของ|เบิก|ตัดของ|ผ่อน/.test(t)) return undefined;

  const finance = /ไฟแนน/.test(t);
  const cash = t.includes("ตัดสด");
  if (finance === cash) return undefined; // ไม่ระบุ หรือระบุทั้งสองแบบ

  const asksAccount = /บัญชี|โอน|qr|คิวอาร์/.test(t);
  const lastAdmin = [...history].reverse().find((h) => h.role === "admin");
  const answersOurQuestion = lastAdmin?.text === BANK_ASK_REPLY && t.trim().length <= 30;
  if (!asksAccount && !answersOurQuestion) return undefined;
  return finance ? "finance" : "cash";
}

// แถว FAQ เรื่องโอนเงิน/บัญชี (ดูจากหมวดและคำถาม)
export const isBankRow = ([category, question]: FaqRow) => /โอน|บัญชี/.test(`${category} ${question}`);

// คืน "" = ไม่มีคำตอบที่ชัดเจน (บอทเงียบและแจ้งเจ้าหน้าที่)
export function bankReply(faq: FaqRow[], payType: PayType | undefined): string {
  if (payType !== "cash" && payType !== "finance") return BANK_ASK_REPLY;
  const rows = faq.filter(isBankRow);
  const pick = (text: (r: FaqRow) => string) => {
    const hit = rows.filter((r) => text(r).includes(KEYWORD[payType]));
    return hit.length === 1 ? hit[0] : hit.length === 0 ? undefined : null;
  };
  // ดูคำว่า ตัดสด/ไฟแนนซ์ จากหมวดและคำถามก่อน ถ้าไม่มีเลยจึงดูในคำตอบ · ตรงหลายแถว = ไม่เดา
  let row = pick((r) => `${r[0]} ${r[1]}`);
  if (row === undefined) row = pick((r) => r[2]);
  return row ? row[2] : "";
}
