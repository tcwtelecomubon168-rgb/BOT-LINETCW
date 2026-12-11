// "ขายเครื่อง ZTE A36e <IMEI>" → ตรวจเลข IMEI กับชีท แล้วตอบราคาตัดสด
// เลข IMEI ใช้แค่ 8 หลักแรก ห้ามใส่ในคำตอบ ประวัติแชท หรือ log
import type { BotData } from "./data";
import { tacsFrom } from "./imei";
import { codePriceReply, IMEI_INVALID_REPLY } from "./imei-text";
import { findAskedRows, priceAnswer } from "./price-answer";

type PriceRow = BotData["price"][number];

export const IMEI_NUMBER = /(?<![\d/])\d{15}(?!\d)/g;

export type SellReply = { row?: PriceRow; note?: string; reply?: string };

const CHECK_NOTE = "รบกวนเช็กรุ่นและความจุบนกล่อง หากไม่ตรง แจ้งได้เลยนะคะ";

// ข้อความที่เหลือหลังตัดเลข IMEI และคำว่า ขาย/ตัดสด = ชื่อรุ่นที่พิมพ์
export function sellModelText(text: string): string {
  return text
    .replace(IMEI_NUMBER, " ")
    .replace(/\d(?:[\s-]?\d){7,}/g, " ")
    .replace(/ขายเครื่อง|ขาย|ตัดสด|ค่ะ|คะ|ครับ|คับ|นะ/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function sellImeiReply(data: BotData, text: string): SellReply | undefined {
  const numbers = text.match(IMEI_NUMBER);
  if (!numbers || numbers.length > 2) return undefined;
  const tacs = tacsFrom(numbers);
  if (!tacs.length) return { reply: IMEI_INVALID_REPLY }; // เลขไม่ผ่านการตรวจ

  const modelText = sellModelText(text);
  const imeiRow = codePriceReply(data, { tacs }).row;
  const modelRows = modelText ? findAskedRows(data.price, `ตัดสด ${modelText}`) : undefined;
  const modelRow = modelRows?.length === 1 ? modelRows[0] : undefined;

  if (imeiRow) {
    if (modelRow && modelRow[1] !== imeiRow[1]) {
      return {
        row: imeiRow,
        note: `เลข IMEI ตรงกับรุ่นนี้ ซึ่งไม่ตรงกับรุ่นที่แจ้ง (${modelText}) รบกวนเช็กรุ่นอีกครั้งนะคะ`,
      };
    }
    const agrees = modelRow || modelRows?.some((r) => r[1] === imeiRow[1]);
    return { row: imeiRow, note: agrees ? "ตรวจเลข IMEI แล้ว ตรงกับรุ่นที่แจ้งค่ะ" : `จากเลข IMEI ${CHECK_NOTE}` };
  }
  // ไม่พบเลขนี้ในตาราง → ตอบตามชื่อรุ่นที่แจ้ง
  if (modelRow) return { row: modelRow, note: `ไม่พบเลข IMEI นี้ในตาราง ตอบตามชื่อรุ่นที่แจ้ง ${CHECK_NOTE}` };
  const ask = modelText ? priceAnswer(data.price, `ตัดสด ${modelText}`, []) : undefined;
  return ask ? { reply: ask } : undefined;
}
