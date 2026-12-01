// ลูกค้าแจ้งเครื่องหาย/ถูกขโมย → การ์ดขั้นตอนเร่งด่วน + ปุ่มโทรไฟแนนซ์ + แจ้งเจ้าหน้าที่
// เบอร์ร้านเป็นผู้กำหนด ห้ามแต่งเอง · ไม่สัญญาว่าไฟแนนซ์จะล็อกเครื่องให้
import type { messagingApi } from "@line/bot-sdk";
import { FINANCES } from "./installment-pay";

// เบอร์แจ้งของแต่ละเจ้า (ร้านแจ้งมา) · ไม่มีเบอร์ = ให้เจ้าหน้าที่ติดต่อกลับ
const PHONES: Record<string, string[]> = {
  "SAMSUNG Vyver": ["02-820-6999"],
  "SAMSUNG KBJ": ["02-481-9444", "1258"],
};

const THING = "(เครื่อง|โทรศัพท์|มือถือ|ไอโฟน|iphone|ไอแพด|ipad|แท็บเล็ต|ซัมซุง|samsung)";
const GONE = "(หาย|ถูกขโมย|โดนขโมย|ถูกลัก|โดนลัก|ถูกฉก|โดนฉก|โดนกระชาก|ถูกปล้น|โดนปล้น)";
const LOST = new RegExp(`${THING}[^\\n]{0,25}${GONE}|(ขโมย|ทำ)[^\\n]{0,6}${THING}[^\\n]{0,12}หาย`, "i");
// ของอย่างอื่นหาย, อาการเสีย, หาเจอแล้ว หรือถามเรื่องประกัน/กรณีสมมติ
const NOT_LOST =
  /(สัญญาณ|ข้อมูล|รูป|แอป|เสียง|กล่อง|ใบ|สาย|ชาร์จ|หัวชาร์จ|ปากกา|เคส|ฟิล์ม|รายชื่อ|เบอร์|ไลน์|ยอด|เงิน|แบต|ไอคอน)[^\n]{0,20}หาย|หายใจ|ไม่หาย|เจอแล้ว|ได้คืน|ประกัน|ถ้า|หาก/;

export const isLostDevice = (text: string) => LOST.test(text) && !NOT_LOST.test(text);

const buttonText = (name: string) => `เครื่องหาย แจ้ง ${name}`;

export const LOST_NOTE = "(ส่งขั้นตอนกรณีเครื่องหาย)";

const STEPS: [string, string][] = [
  ["1. ล็อกเครื่องและหาตำแหน่ง", "ผ่าน Samsung Find, Find My Device หรือ Find My (iPhone) และอย่าเพิ่งลบเครื่องออกจากบัญชี"],
  ["2. ระงับซิม", "ติดต่อเครือข่ายมือถือ เช่น AIS หรือ True-dtac และแจ้งธนาคารหากมีแอปธนาคารในเครื่อง"],
  ["3. แจ้งความ", "ที่สถานีตำรวจ ขอใบแจ้งความหรือบันทึกประจำวันว่าโทรศัพท์หาย"],
  ["4. ติดต่อไฟแนนซ์ที่ผ่อน", "แจ้งเครื่องหาย และสอบถามเรื่องการล็อกเครื่องกับค่างวดที่เหลือ\nผ่อน Samsung Finance+ : โทร 1282 กด 5"],
];
const FOLLOW_UP = "แอดมินส่งเรื่องให้เจ้าหน้าที่ติดต่อกลับนะคะ 🙏";
const RED = "#B3261E";

const textLine = (value: string, extra: Partial<messagingApi.FlexText> = {}): messagingApi.FlexText => ({
  type: "text",
  text: value,
  wrap: true,
  size: "sm",
  color: "#222222",
  ...extra,
});

const button = (action: messagingApi.Action): messagingApi.FlexButton => ({
  type: "button",
  style: "primary",
  color: RED,
  height: "sm",
  action,
});

const callButtons = (name: string): messagingApi.FlexButton[] =>
  (PHONES[name] ?? []).map((n) =>
    button({ type: "uri", label: `โทร ${n}`, uri: `tel:${n.replace(/-/g, "")}` }),
  );

const contactText = (name: string) =>
  PHONES[name]
    ? `แจ้งเครื่องหายกับ ${name}\nโทร ${PHONES[name].join(" หรือ ")}`
    : `${name}: รบกวนติดต่อไฟแนนซ์ที่ผ่อน และรอเจ้าหน้าที่ติดต่อกลับนะคะ`;

function bubble(
  altText: string,
  title: string,
  body: messagingApi.FlexComponent[],
  footer: messagingApi.FlexButton[],
): messagingApi.FlexMessage {
  return {
    type: "flex",
    altText,
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: RED,
        paddingAll: "16px",
        contents: [textLine(title, { color: "#FFFFFF", weight: "bold", size: "lg" })],
      },
      body: { type: "box", layout: "vertical", spacing: "md", contents: body },
      ...(footer.length
        ? { footer: { type: "box" as const, layout: "vertical" as const, spacing: "sm", contents: footer } }
        : {}),
    },
  };
}

export function lostDeviceCard(text: string): messagingApi.FlexMessage {
  const named = FINANCES.filter((f) => f.match.test(text));
  const company = named.length === 1 ? named[0].name : undefined;

  // กดปุ่มเลือกไฟแนนซ์จากการ์ดแรก → ส่งเฉพาะช่องทางของเจ้านั้น
  if (company && text.trim() === buttonText(company)) {
    return bubble(
      `แจ้งเครื่องหาย ${company}`,
      `แจ้งเครื่องหาย ${company}`,
      [textLine(contactText(company), { size: "md" }), textLine(FOLLOW_UP)],
      callButtons(company),
    );
  }

  const body: messagingApi.FlexComponent[] = [
    textLine("เสียใจด้วยนะคะ รบกวนคุณลูกค้าดำเนินการดังนี้ค่ะ"),
    ...STEPS.flatMap(([head, detail]) => [textLine(head, { weight: "bold" }), textLine(detail)]),
  ];
  if (company) body.push({ type: "separator" }, textLine(contactText(company), { weight: "bold" }));
  else body.push({ type: "separator" }, textLine("เลือกไฟแนนซ์ที่ผ่อน เพื่อดูเบอร์ติดต่อ"));
  body.push(textLine(FOLLOW_UP));

  const footer = company
    ? callButtons(company)
    : FINANCES.map((f) => button({ type: "message", label: f.name, text: buttonText(f.name) }));
  return bubble("ขั้นตอนเมื่อเครื่องหาย", "🚨 กรณีเครื่องหาย", body, footer);
}
