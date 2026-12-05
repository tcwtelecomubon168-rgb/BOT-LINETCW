// รายการในการ์ดเกิน 10 → แบ่งหน้า เลื่อนข้าง (carousel)
import type { messagingApi } from "@line/bot-sdk";

export const PER_PAGE = 10;
const MAX_BUBBLES = 12; // LINE จำกัดการ์ดเลื่อนข้างละ 12 หน้า
const MAX_BYTES = 45_000; // และไม่เกิน 50KB

export function chunk<T>(list: T[], size = PER_PAGE): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

const bytes = (x: unknown) => Buffer.byteLength(JSON.stringify(x), "utf8");

// หลายหน้า → ข้อความเดียวเลื่อนข้าง · เกินข้อจำกัดจึงแบ่งเป็นหลายข้อความ
export function flexPages(alt: string, bubbles: messagingApi.FlexBubble[]): messagingApi.FlexMessage[] {
  const groups: messagingApi.FlexBubble[][] = [[]];
  for (const bubble of bubbles) {
    const last = groups[groups.length - 1];
    if (last.length && (last.length >= MAX_BUBBLES || bytes([...last, bubble]) > MAX_BYTES)) groups.push([bubble]);
    else last.push(bubble);
  }
  return groups.map((g) => ({
    type: "flex",
    altText: alt.slice(0, 400),
    contents: g.length === 1 ? g[0] : { type: "carousel", contents: g },
  }));
}
