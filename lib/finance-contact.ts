// ลูกค้าขอเบอร์ติดต่อไฟแนนซ์ที่ผ่อนอยู่ → การ์ดเบอร์โทร (ไม่ระบุเจ้า = ทุกเจ้า)
// เบอร์ร้านเป็นผู้กำหนด (ใช้ชุดเดียวกับการ์ดเครื่องหาย ที่ lib/lost-device.ts) ห้ามแต่งเอง
import type { messagingApi } from "@line/bot-sdk";
import { FINANCES } from "./installment-pay";
import { PHONES } from "./lost-device";

const GREEN = "#1B7F3B";

const FINANCE_WORD = /ไฟแนนซ์|ไฟแนน|สินเชื่อ|finance|เอส\s*จี|(?<![a-z])sg(?![a-z])|เค\s*บี\s*เจ|ไวเวอร์|vyver|kbj|s[\s-]*leasing|เอส\s*ลีส/i;
const PHONE_WORD = /เบอร์|โทร|เบอ|คอลเซ็นเตอร์|call\s*center|ติดต่อ/i;
// ถามเรื่องอื่นที่มีคำเหล่านี้ปนอยู่
const OTHER =
  /ราคา|ผ่อน.*(เท่า|กี่)|ดาวน์|ชำระ|ค่างวด|สลิป|เครื่องหาย|โทรศัพท์หาย|โอนบัญชี|เลขบัญชี/;

export function asksFinanceContact(text: string): boolean {
  const t = text.trim();
  return t.length <= 60 && FINANCE_WORD.test(t) && PHONE_WORD.test(t) && !OTHER.test(t);
}

// เจ้าที่ระบุชื่อ (ถ้าระบุเจ้าเดียว) · ไม่ระบุ/หลายเจ้า = ทุกเจ้า
export function financeList(text: string): string[] {
  const named = FINANCES.filter((f) => f.match.test(text) && PHONES[f.name]).map((f) => f.name);
  return named.length === 1 ? named : Object.keys(PHONES);
}

export const financeContactReply = (names: string[]) =>
  ["เบอร์ติดต่อไฟแนนซ์", ...names.map((n) => `- ${n} : ${PHONES[n].join(" หรือ ")}`)].join("\n");

export function financeContactCard(names: string[]): messagingApi.FlexMessage {
  const rows: messagingApi.FlexComponent[] = names.flatMap((name, i) => [
    ...(i ? [{ type: "separator" as const, margin: "md" as const }] : []),
    { type: "text" as const, text: name, weight: "bold" as const, size: "md" as const, wrap: true, margin: i ? "md" : "none" },
    ...PHONES[name].map(
      (n): messagingApi.FlexButton => ({
        type: "button",
        style: "primary",
        color: GREEN,
        height: "sm",
        margin: "sm",
        action: { type: "uri", label: `โทร ${n}`, uri: `tel:${n.replace(/-/g, "")}` },
      }),
    ),
  ]);
  return {
    type: "flex",
    altText: financeContactReply(names).slice(0, 400),
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "14px",
        contents: [{ type: "text", text: "เบอร์ติดต่อไฟแนนซ์", color: "#FFFFFF", weight: "bold", size: "lg" }],
      },
      body: { type: "box", layout: "vertical", paddingAll: "16px", contents: rows },
    },
  };
}
