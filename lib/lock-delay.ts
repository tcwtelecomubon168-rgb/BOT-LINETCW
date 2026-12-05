// ลูกค้าแจ้งว่าค้าง/ล็อคเครื่องนานเกิน 15 นาที → ส่งลิงก์กลุ่มติดตามเคส (ข้อความและลิงก์ร้านเป็นผู้กำหนด)
import type { messagingApi } from "@line/bot-sdk";

const TITLE = "ติดตามเคสที่ใช้เวลาล็อคนานเกิน 15 นาที S-phone";
const GROUP_URL =
  "https://line.me/ti/g2/jhw6zRYnDQCIaVXS4-VT_4em4NAX4jPuSqlO0Q?utm_source=invitation&utm_medium=link_copy&utm_campaign=default";

// ข้อความแบบตัวอักษร ใช้บันทึกประวัติแชท
export const LOCK_DELAY_REPLY = `${TITLE}\n\n${GROUP_URL}`;

export function lockDelayCard(): messagingApi.FlexMessage {
  return {
    type: "flex",
    altText: TITLE,
    contents: {
      type: "bubble",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: "#1B7F3B",
        paddingAll: "16px",
        contents: [{ type: "text", text: TITLE, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true }],
      },
      footer: {
        type: "box",
        layout: "vertical",
        contents: [
          {
            type: "button",
            style: "primary",
            color: "#1B7F3B",
            action: { type: "uri", label: "เข้ากลุ่มติดตามเคส", uri: GROUP_URL },
          },
        ],
      },
    },
  };
}

export const LOCK_DELAY_PHOTO_ASK = "รบกวนส่งรูปหน้าจอที่ค้างมาด้วยนะคะ แล้วพิมพ์แจ้งอีกครั้งค่ะ";

// ต้องมีรูปส่งมาก่อน · จำแค่ว่าใครส่งรูปเมื่อไร ไม่เปิดอ่านรูป (หน้าจอมีข้อมูลส่วนตัวของลูกค้า)
// Vercel เริ่มเครื่องใหม่แล้วหาย → บอทขอรูปอีกครั้ง
const PHOTO_MS = 5 * 60_000;
const photos = new Map<string, number>();

export function notePhoto(userId: string, now = Date.now()): void {
  for (const [k, at] of Array.from(photos)) if (now - at > PHOTO_MS) photos.delete(k);
  photos.set(userId, now);
}

export function hasRecentPhoto(userId: string, now = Date.now()): boolean {
  const at = photos.get(userId);
  return at !== undefined && now - at <= PHOTO_MS;
}

const MIN_MINUTES = 15;

// ค้างอยู่หน้าจอ หรือเรื่องล็อคเครื่อง · "หน้าที่" = ลูกค้าพิมพ์แทน "หน้านี้"
const STUCK = /หน้า\s*(นี้|นี่|ที่|จอ|เดิม|ล็อ)|ค้าง|ล็อ[คก]|หมุน|โหลด/;
// รออยู่หน้าร้าน/สาขา หรือค้างชำระ ไม่ใช่เรื่องนี้
const OTHER = /หน้า\s*(ที่\s*)?(ร้าน|บ้าน|สาขา)|ค้าง\s*(ชำระ|งวด|ค่า|ยอด|จ่าย)|ผ่อน|ปลดล็อ/;

function waitedLong(text: string): boolean {
  if (/\d\s*(ชั่วโมง|ชม)|(ครึ่ง|หลาย|เป็น)\s*(ชั่วโมง|ชม)/.test(text)) return true;
  const minutes = text.match(/(\d{1,3})\s*(?:กว่า\s*)?(?:นาที|น\.ที)/)?.[1];
  return !!minutes && Number(minutes) >= MIN_MINUTES;
}

export function reportsLockDelay(text: string): boolean {
  if (text.length > 150 || OTHER.test(text)) return false;
  // "ล็อคนาน" ไม่บอกเวลาก็นับ
  if (/ล็อ[คก][^\n]{0,15}นาน|นาน[^\n]{0,10}ล็อ[คก]/.test(text)) return true;
  return STUCK.test(text) && waitedLong(text);
}
