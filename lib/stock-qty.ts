// จำนวนในสต๊อกต่อท้ายคำตอบ "มีสินค้าไหม" เป็น "ST 3" · ไม่มีข้อมูลจำนวน (Code.gs รุ่นเก่า) = ไม่ต่อท้าย
export const st = (qty: number) => (qty > 0 ? ` ST ${qty}` : "");

// ตัด "ST 3" ออกจากชื่อสาขา ก่อนใช้เป็นข้อความตอนกดปุ่ม
export const withoutSt = (line: string) => line.replace(/ ST \d+$/, "");

// จำนวนของสินค้าที่สาขา (หลายแถวชื่อเดียวกันรวมกัน เช่น ตัวที่มี T กับไม่มี T)
export const branchQty = (rows: [string, string, number?][], branch: string, product: string) =>
  rows.reduce((sum, [b, name, qty]) => (b === branch && name === product ? sum + (qty ?? 0) : sum), 0);
