// ขอตารางผ่อน/โปร S-Leasing ของ TECNO → การ์ดเลื่อนข้าง 3 หน้า แตะภาพเปิดตัวเต็ม
// ภาพเป็นไฟล์คงที่: โปรเปลี่ยนต้องเปลี่ยนไฟล์ใน public/ และใช้ชื่อไฟล์ใหม่ (กัน LINE จำภาพเก่า)
// แต่ละหน้ามี 2 ไฟล์: ตัวเต็ม (-N.jpg) และตัวย่อสูง 1024 (-N-card.jpg) เพราะการ์ดรับภาพไม่เกิน 1024px
import type { messagingApi } from "@line/bot-sdk";

const PAGES = [1, 2, 3];
const FILE = "/tecno-sleasing-20261116";
export const TECNO_TABLE_NOTE = "(ส่งภาพตารางผ่อน TECNO)";

export const tecnoTableCard = (baseUrl: string): messagingApi.FlexMessage => ({
  type: "flex",
  altText: "โปรผ่อน S-Leasing TECNO",
  contents: {
    type: "carousel",
    contents: PAGES.map((page): messagingApi.FlexBubble => ({
      type: "bubble",
      size: "giga",
      hero: {
        type: "image",
        url: `${baseUrl}${FILE}-${page}-card.jpg`,
        size: "full",
        aspectRatio: "724:1024",
        aspectMode: "cover",
        action: { type: "uri", label: "ดูภาพเต็ม", uri: `${baseUrl}${FILE}-${page}.jpg` },
      },
      footer: {
        type: "box",
        layout: "vertical",
        paddingAll: "8px",
        contents: [
          {
            type: "text",
            text: `หน้า ${page}/${PAGES.length} · แตะภาพเพื่อดูเต็ม`,
            size: "xs",
            color: "#888888",
            align: "center",
          },
        ],
      },
    })),
  },
});

const TECNO =
  /tecno|เท[คก]\s*โน(?!โลยี)|(?<![a-z])(?:pova|camon|spark|mega\s*pad|pop\s*20)|โพวา|คาม[่]?อน|สปาร์ค|เมกา\s*แพด/i;
const FINANCE = /ผ่อน|ไฟแนน|finance|s\s*-?\s*leasing|เอส\s*ลีส/i;
// ตารางนี้มีเงินดาวน์และค่างวดต่อเดือน จึงตอบคำถามเรื่องดาวน์/เดือนได้
const ASKS = /ราคา|ตาราง|เรท|เท่าไ|โปร|ดาวน์|เดือนละ|กี่บาท/;
// เรื่องอื่น: ชำระค่างวด/บัญชี/สต๊อก/ปัญหาแอป → ไม่ส่งตาราง
const OTHER = /ตัดของ|ตัดสด|เบิก|สาขา|สต๊อก|โอน|บัญชี|แอป|สมัครไม่|ไม่ผ่าน|ชำระ|จ่ายค่า|ค้าง|สลิป|แล้ว/;

// ถามโปรเฉย ๆ ก็ได้ตาราง · "โปร" ตามหลังชื่อรุ่น (POVA 8 โปร) = รุ่น Pro ไม่ใช่โปรโมชั่น
const PROMO = /โปรโม|promo|(?:ขอ|มี)\s*โปร(?![กแ])|โปร\s*(?:ของ\s*)?(?:tecno|เท[คก]\s*โน)/i;

export const asksTecnoInstallment = (text: string) =>
  TECNO.test(text) && (PROMO.test(text) || (FINANCE.test(text) && ASKS.test(text))) && !OTHER.test(text);
