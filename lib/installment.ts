// ขอราคาผ่อน/ไฟแนนซ์ iPhone → ส่งภาพตารางราคา (ข้อยกเว้นของกฎ "ข้อความเรื่องผ่อน บอทเงียบ")
// ภาพเป็นไฟล์คงที่: ราคาเปลี่ยนต้องเปลี่ยนไฟล์ใน public/ และใช้ชื่อไฟล์ใหม่ (กัน LINE จำภาพเก่า)
export const IPHONE_TABLE_PATH = "/iphone-price-20261204b.jpg";
// บันทึกในประวัติแชทเท่านั้น (ไม่ได้ส่งให้ลูกค้า · ส่งรูปอย่างเดียว)
export const IPHONE_TABLE_NOTE = "(ส่งภาพตารางราคา iPhone)";

const IPHONE = /i\s*-?phone|ไอ\s*โฟ[นล]/i;
const ASKS_PRICE = /ราคา|ตาราง|เรท|เท่าไ/;
const FINANCE = /ผ่อน|ไฟแนน(ซ์|ซ|ส์|)|finance|s\s*-?\s*leasing/i;
// เรื่องอื่น (บัญชี, ตัดสด) หรือถามยอดต่อเดือน/ดาวน์ (ตารางไม่มีข้อมูลนี้) → ไม่ส่งตาราง
const OTHER = /ตัดของ|ตัดสต|ตัดสด|เบิก|สาขา|โอน|บัญชี|แอป|สมัครไม่|ไม่ผ่าน|เดือน|งวด|ดาวน์/;

export const asksIphoneInstallment = (text: string) =>
  FINANCE.test(text) && IPHONE.test(text) && ASKS_PRICE.test(text) && !OTHER.test(text);
