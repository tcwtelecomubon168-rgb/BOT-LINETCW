// ตอบไม่ได้ว่าลูกค้าต้องการอะไร → การ์ดถามหัวข้อ กดเลือกได้ (ข้อความเดิมเก็บในประวัติแชท)
import type { messagingApi } from "@line/bot-sdk";
import { DEFAULT_REPLY, MENU_CHOICES, MENU_QUESTION } from "./constants";
import { PRICE_ASK_REPLY } from "./cash-price";
import type { HandoffReason } from "./handoff";

const GREEN = "#1B7F3B";
const APP_INTRO = "ลองแก้ปัญหาตามตัวอย่างด้านล่างได้เลยค่ะ หากยังไม่หาย รบกวนแจ้งรายละเอียดพร้อมแนบรูปหน้าจอได้เลยนะคะ";
const LIGHT = "#E8F3EC";

// สีประจำแต่ละหัวข้อ [สีเข้ม: ตัวอักษร · สีอ่อน: พื้น]
const CHOICE_COLORS: Record<string, [string, string]> = {
  สอบถามราคา: ["#1B7F3B", "#E8F5E9"],
  เช็คสินค้า: ["#1565C0", "#E3F2FD"],
  ตัดเครื่องสาขา: ["#E65100", "#FFF3E0"],
  แจ้งปัญหาการใช้งานแอพ: ["#C62828", "#FFEBEE"],
  ขั้นตอนการเช็คเครดิต: ["#00796B", "#E0F2F1"],
  ขั้นตอนการล๊อคเครื่อง: ["#455A64", "#ECEFF1"],
};
const colorOf = (label: string): [string, string] => CHOICE_COLORS[label] ?? [GREEN, LIGHT];

// ลูกค้าพิมพ์ "สอบถามเพิ่มเติม" (มีคำนำ/คำลงท้ายได้ แต่ห้ามมีเรื่องอื่นปน) → ขึ้นการ์ดเมนูหัวข้อ
export const asksMoreInfo = (text: string) =>
  /^(?:สวัสดี(?:ค่ะ|คะ|ครับ|คับ)?)?\s*(?:ขอ|อยาก|ต้องการ|รบกวน)?\s*สอบถาม\s*เพิ่มเติม\s*(?:หน่อย|ด้วย|นะ|เลย|ได้ไหม|ได้มั้ย)?\s*(?:ค่ะ|คะ|ครับ|คับ|นะคะ|นะครับ|จ้า)?[.!\s]*$/.test(
    text.trim(),
  );

export function menuCard(reply: string): messagingApi.FlexMessage | undefined {
  if (reply !== DEFAULT_REPLY) return undefined;
  return {
    type: "flex",
    altText: reply.slice(0, 400),
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "14px",
        contents: [{ type: "text", text: MENU_QUESTION, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true }],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "14px",
        spacing: "sm",
        contents: MENU_CHOICES.map((label): messagingApi.FlexBox => {
          const [dark, light] = colorOf(label);
          return {
          type: "box",
          layout: "horizontal",
          backgroundColor: light,
          cornerRadius: "6px",
          paddingAll: "12px",
          spacing: "sm",
          action: { type: "message", label: label.slice(0, 20), text: label },
          contents: [
            { type: "text", text: label, size: "sm", weight: "bold", color: dark, wrap: true, flex: 1 },
            { type: "text", text: "เลือก ›", size: "sm", weight: "bold", color: dark, flex: 0, gravity: "center", wrap: false },
          ],
          };
        }),
      },
    },
  };
}

// ขั้นตอนการเช็คเครดิต: เลือกไฟแนนซ์ก่อน (ขั้นตอนต่างกันตามเจ้า)
export const CREDIT_QUESTION = "ต้องการดูขั้นตอนการเช็คเครดิตของไฟแนนซ์ไหนคะ";
export const CREDIT_FINANCES = ["SAMSUNG Vyver", "SAMSUNG KBJ", "SG+", "S-Phone By. S-leasing"];
export const CREDIT_REPLY = [CREDIT_QUESTION, ...CREDIT_FINANCES.map((n) => `- ${n}`)].join("\n");
const FINANCE_COLORS: Record<string, [string, string]> = {
  "SAMSUNG Vyver": ["#2E7D32", "#E8F5E9"], // เขียว
  "SAMSUNG KBJ": ["#E65100", "#FFF3E0"], // ส้ม
  "SG+": ["#C62828", "#FFEBEE"], // แดง
  "S-Phone By. S-leasing": ["#1565C0", "#E3F2FD"], // ฟ้าน้ำเงิน
};
// ข้อความขั้นตอนของแต่ละเจ้า (ใส่เมื่อร้านส่งขั้นตอนมา) · ไม่มี = ส่งเรื่องให้เจ้าหน้าที่
const CREDIT_STEPS: Record<string, string> = {};
const creditPick = (name: string) => `เช็คเครดิต ${name}`;

export function creditPickCard(reply: string): messagingApi.FlexMessage | undefined {
  if (reply !== CREDIT_REPLY) return undefined;
  return {
    type: "flex",
    altText: reply.slice(0, 400),
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#37474F", // เทาเข้ม ไม่ซ้ำสีของไฟแนนซ์เจ้าใด
        paddingAll: "14px",
        contents: [{ type: "text", text: CREDIT_QUESTION, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true }],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "14px",
        spacing: "sm",
        contents: CREDIT_FINANCES.map((name): messagingApi.FlexBox => {
          const [dark, light] = FINANCE_COLORS[name];
          return {
            type: "box",
            layout: "horizontal",
            backgroundColor: light,
            cornerRadius: "6px",
            paddingAll: "12px",
            spacing: "sm",
            action: { type: "message", label: name.slice(0, 20), text: creditPick(name) },
            contents: [
              { type: "text", text: name, size: "sm", weight: "bold", color: dark, wrap: true, flex: 1 },
              { type: "text", text: "เลือก ›", size: "sm", weight: "bold", color: dark, flex: 0, gravity: "center", wrap: false },
            ],
          };
        }),
      },
    },
  };
}

const LOCK_INTRO = "ขั้นตอนการล๊อคเครื่อง (S Leasing MDM) ตามภาพด้านล่างเลยค่ะ เลื่อนดูได้ทั้ง 3 ภาพ หากติดขัดตรงไหนแจ้งแอดมินได้เลยนะคะ";

const FOLLOW_UP: Record<string, string> = {
  สอบถามราคา: PRICE_ASK_REPLY,
  เช็คสินค้า: "คุณลูกค้าต้องการเช็คสินค้ารุ่นและความจุไหนคะ",
  ตัดเครื่องสาขา: "คุณลูกค้าต้องการตัดเครื่องรุ่นและความจุไหนคะ",
  แจ้งปัญหาการใช้งานแอพ: APP_INTRO,
  ขั้นตอนการเช็คเครดิต: CREDIT_REPLY,
  ขั้นตอนการล๊อคเครื่อง: LOCK_INTRO,
};

// หัวข้อที่ตอบด้วยภาพตัวอย่าง
const HOWTO: Record<string, HowTo> = { สอบถามราคา: "price", เช็คสินค้า: "stock", ตัดเครื่องสาขา: "cut", แจ้งปัญหาการใช้งานแอพ: "app", ขั้นตอนการล๊อคเครื่อง: "lock" };

// หัวข้อที่ต้องส่งเรื่องให้เจ้าหน้าที่ (ตอนนี้ไม่มี)
const HANDOFF: Record<string, HandoffReason> = {};

// ตัวอย่างวิธีถามราคา (ภาพจากร้าน) · เปลี่ยนภาพ = ใช้ชื่อไฟล์ใหม่ใน public/ (กัน LINE จำภาพเก่า)
export type HowTo = "price" | "stock" | "cut" | "app" | "lock";
// intro = ข้อความที่ส่งนำหน้าการ์ด (ไม่มี = ส่งการ์ดอย่างเดียว)
// wide = ภาพแนวนอน 16:9 (ตัวเต็ม -N.jpg · ตัวย่อ 1024px ชื่อ -N-card.jpg เพราะการ์ดรับภาพไม่เกิน 1024px)
const EXAMPLES: Record<HowTo, { files: string[]; alt: string; intro?: string; wide?: boolean }> = {
  price: {
    files: ["/ask-price-20261212-1.png", "/ask-price-20261212-2.png"],
    alt: "ตัวอย่างการสอบถามราคา: พิมพ์ ขอราคา ตามด้วยรุ่น หรือส่งรูปหลังกล่องแล้วพิมพ์ ราคาเท่าไหร่",
  },
  stock: {
    files: ["/ask-stock-20261212-1.png", "/ask-stock-20261212-2.png"],
    alt: "ตัวอย่างการเช็คสินค้า: พิมพ์ชื่อรุ่น ตามด้วย มีของไหมคะ",
  },
  cut: {
    files: ["/ask-cut-20261212-1.png", "/ask-cut-20261212-2.png"],
    alt: "ตัวอย่างการตัดของสาขา: พิมพ์ รุ่น สเปค แล้วเลือกสี ความจุ และสาขาต่อเนื่อง",
  },
  app: {
    files: ["/ask-app-20261212-1.png", "/ask-app-20261212-2.png", "/ask-app-20261212-3.png"],
    alt: "ตัวอย่างแก้ปัญหาการใช้งานแอพ: อัพเดทแอพเป็นเวอร์ชั่นล่าสุด / ตั้งค่าแอพกรณีขึ้น 503 / กรณีขึ้นท่านยังไม่ได้ลงทะเบียน",
    intro: APP_INTRO,
  },
  lock: {
    files: ["/ask-lock-20261224-1.jpg", "/ask-lock-20261224-2.jpg", "/ask-lock-20261224-3.jpg"],
    alt: "ขั้นตอนการล๊อคเครื่อง S Leasing MDM: ส่วนที่ 1 เตรียมเครื่อง Master / ส่วนที่ 2 ลงทะเบียนเครื่องใหม่ / สรุป 6 ภาพที่ต้องส่ง",
    intro: LOCK_INTRO,
    wide: true,
  },
};

const cardPath = (path: string) => path.replace(/\.jpg$/, "-card.jpg");

export const exampleCard = (kind: HowTo, baseUrl: string): messagingApi.FlexMessage => ({
  type: "flex",
  altText: EXAMPLES[kind].alt,
  contents: {
    type: "carousel",
    contents: EXAMPLES[kind].files.map((path, i): messagingApi.FlexBubble => ({
      type: "bubble",
      size: EXAMPLES[kind].wide ? "giga" : "mega",
      hero: {
        type: "image",
        url: `${baseUrl}${EXAMPLES[kind].wide ? cardPath(path) : path}`,
        size: "full",
        aspectRatio: EXAMPLES[kind].wide ? "16:9" : "1:1",
        aspectMode: "cover",
        action: { type: "uri", label: "ดูภาพเต็ม", uri: `${baseUrl}${path}` },
      },
      footer: {
        type: "box",
        layout: "vertical",
        paddingAll: "8px",
        contents: [
          { type: "text", text: `ตัวอย่าง ${i + 1}/${EXAMPLES[kind].files.length} · เลื่อนดู · แตะภาพเพื่อดูแบบชัดเต็มจอ`, size: "xs", color: "#888888", align: "center" },
        ],
      },
    })),
  },
});

// กดหัวข้อจากการ์ด (หรือพิมพ์ตรงกับชื่อหัวข้อ) → ถามต่อ · handoff = เหตุผลที่ส่งเรื่องให้เจ้าหน้าที่
// ไม่ดูประวัติแชท: ประวัติเก็บในหน่วยความจำของเครื่อง Vercel อาจหาย (คนละเครื่องกับที่ส่งการ์ด)
export function menuFollowUp(text: string): { reply: string; handoff?: HandoffReason; howTo?: HowTo; intro?: string } | undefined {
  // เลือกไฟแนนซ์จากการ์ดเช็คเครดิต
  const picked = text.trim().match(/^เช็คเครดิต (.+)$/)?.[1];
  if (picked && CREDIT_FINANCES.includes(picked)) {
    const steps = CREDIT_STEPS[picked];
    return steps
      ? { reply: steps }
      : { reply: `แอดมินส่งเรื่องให้เจ้าหน้าที่แจ้งขั้นตอนการเช็คเครดิต ${picked} ให้นะคะ`, handoff: "not_in_faq" };
  }
  const choice = text.trim().replace(/\s*(ค่ะ|คะ|ครับ|คับ)$/, "");
  if (!FOLLOW_UP[choice]) return undefined;
  // สอบถามราคา → ส่งภาพตัวอย่าง (ประวัติแชทเก็บคำถามรุ่น เพื่อให้พิมพ์ชื่อรุ่นตอบมาก็ได้ราคา)
  return { reply: FOLLOW_UP[choice], handoff: HANDOFF[choice], howTo: HOWTO[choice], intro: HOWTO[choice] ? EXAMPLES[HOWTO[choice]].intro : undefined };
}
