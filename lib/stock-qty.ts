// จำนวนในสต๊อก ("ST 3") แสดงเฉพาะเมื่อคำถามพิมพ์ "ST" ต่อท้าย · ไม่พิมพ์ = บอกแค่ว่ามีสีอะไร ที่ไหน
import type { BotData } from "./data";
import type { HistoryItem } from "./history";

export const st = (qty: number) => (qty > 0 ? ` ST ${qty}` : "");

// "ST" ที่พิมพ์มาในคำถาม = ขอดูสต๊อก ไม่ใช่ชื่อรุ่นหรือชื่อสี
export const ST_WORD = /(?<![a-z0-9])st(?![a-z0-9])/gi;

// ตัด "ST 3" ออกจากชื่อสาขา ก่อนใช้เป็นข้อความตอนกดปุ่ม
export const withoutSt = (line: string) => line.replace(/ ST \d+$/, "");

// จำนวนของสินค้าที่สาขา (หลายแถวชื่อเดียวกันรวมกัน เช่น ตัวที่มี T กับไม่มี T)
export const branchQty = (rows: [string, string, number?][], branch: string, product: string) =>
  rows.reduce((sum, [b, name, qty]) => (b === branch && name === product ? sum + (qty ?? 0) : sum), 0);

export const HAS_ST = new RegExp(ST_WORD.source, "i");

// คำถามนี้พิมพ์ ST มาไหม · กด/ตอบเลือกสีหรือความจุ → ดูจากคำถามที่เริ่มเรื่องนั้น
export function wantsQty(text: string, history: HistoryItem[], picking = false): boolean {
  if (HAS_ST.test(text)) return true;
  if (!picking && !text.startsWith("เลือก")) return false;
  for (const h of [...history].reverse()) {
    if (h.role !== "user") continue;
    if (HAS_ST.test(h.text)) return true;
    if (!h.text.startsWith("เลือก")) return false;
  }
  return false;
}

// ข้อมูลสำหรับตอบ: ไม่ได้ขอจำนวน → ตัดจำนวนออกทั้งคลังและสาขา
export function qtyView(data: BotData, show: boolean): BotData {
  if (show) return data;
  return {
    ...data,
    warehouseQty: undefined,
    branchStock: data.branchStock.map(([branch, name]): [string, string] => [branch, name]),
  };
}
