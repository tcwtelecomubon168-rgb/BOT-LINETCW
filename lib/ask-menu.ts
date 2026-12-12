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
  ล๊อคเครื่อง: ["#455A64", "#ECEFF1"],
};
const colorOf = (label: string): [string, string] => CHOICE_COLORS[label] ?? [GREEN, LIGHT];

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

const STAFF_REPLY = "แอดมินส่งเรื่องให้เจ้าหน้าที่แจ้งรายละเอียดให้นะคะ";

const FOLLOW_UP: Record<string, string> = {
  สอบถามราคา: PRICE_ASK_REPLY,
  เช็คสินค้า: "คุณลูกค้าต้องการเช็คสินค้ารุ่นและความจุไหนคะ",
  ตัดเครื่องสาขา: "คุณลูกค้าต้องการตัดเครื่องรุ่นและความจุไหนคะ",
  แจ้งปัญหาการใช้งานแอพ: APP_INTRO,
  // ยังไม่มีข้อความขั้นตอนจากร้าน → ส่งเรื่องให้เจ้าหน้าที่ตอบ (เปลี่ยนเป็นข้อความขั้นตอนได้ที่นี่)
  ขั้นตอนการเช็คเครดิต: STAFF_REPLY,
  ล๊อคเครื่อง: STAFF_REPLY,
};

// หัวข้อที่ตอบด้วยภาพตัวอย่าง
const HOWTO: Record<string, HowTo> = { สอบถามราคา: "price", เช็คสินค้า: "stock", ตัดเครื่องสาขา: "cut", แจ้งปัญหาการใช้งานแอพ: "app" };

// หัวข้อที่ต้องส่งเรื่องให้เจ้าหน้าที่
const HANDOFF: Record<string, HandoffReason> = {
  ขั้นตอนการเช็คเครดิต: "not_in_faq",
  ล๊อคเครื่อง: "not_in_faq",
};

// ตัวอย่างวิธีถามราคา (ภาพจากร้าน) · เปลี่ยนภาพ = ใช้ชื่อไฟล์ใหม่ใน public/ (กัน LINE จำภาพเก่า)
export type HowTo = "price" | "stock" | "cut" | "app";
// intro = ข้อความที่ส่งนำหน้าการ์ด (ไม่มี = ส่งการ์ดอย่างเดียว)
const EXAMPLES: Record<HowTo, { files: string[]; alt: string; intro?: string }> = {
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
    files: ["/ask-app-20261212-1.png", "/ask-app-20261212-2.png"],
    alt: "ตัวอย่างแก้ปัญหาการใช้งานแอพ: อัพเดทแอพเป็นเวอร์ชั่นล่าสุด / ตั้งค่าแอพกรณีขึ้น 503",
    intro: APP_INTRO,
  },
};

export const exampleCard = (kind: HowTo, baseUrl: string): messagingApi.FlexMessage => ({
  type: "flex",
  altText: EXAMPLES[kind].alt,
  contents: {
    type: "carousel",
    contents: EXAMPLES[kind].files.map((path, i): messagingApi.FlexBubble => ({
      type: "bubble",
      size: "mega",
      hero: {
        type: "image",
        url: `${baseUrl}${path}`,
        size: "full",
        aspectRatio: "1:1",
        aspectMode: "cover",
        action: { type: "uri", label: "ดูภาพเต็ม", uri: `${baseUrl}${path}` },
      },
      footer: {
        type: "box",
        layout: "vertical",
        paddingAll: "8px",
        contents: [
          { type: "text", text: `ตัวอย่าง ${i + 1}/${EXAMPLES[kind].files.length} · เลื่อนดู · แตะภาพเพื่อดูเต็ม`, size: "xs", color: "#888888", align: "center" },
        ],
      },
    })),
  },
});

// กดหัวข้อจากการ์ด (หรือพิมพ์ตรงกับชื่อหัวข้อ) → ถามต่อ · handoff = เหตุผลที่ส่งเรื่องให้เจ้าหน้าที่
// ไม่ดูประวัติแชท: ประวัติเก็บในหน่วยความจำของเครื่อง Vercel อาจหาย (คนละเครื่องกับที่ส่งการ์ด)
export function menuFollowUp(text: string): { reply: string; handoff?: HandoffReason; howTo?: HowTo; intro?: string } | undefined {
  const choice = text.trim().replace(/\s*(ค่ะ|คะ|ครับ|คับ)$/, "");
  if (!FOLLOW_UP[choice]) return undefined;
  // สอบถามราคา → ส่งภาพตัวอย่าง (ประวัติแชทเก็บคำถามรุ่น เพื่อให้พิมพ์ชื่อรุ่นตอบมาก็ได้ราคา)
  return { reply: FOLLOW_UP[choice], handoff: HANDOFF[choice], howTo: HOWTO[choice], intro: HOWTO[choice] ? EXAMPLES[HOWTO[choice]].intro : undefined };
}
