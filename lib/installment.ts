// ขอราคาผ่อน iPhone → ส่งภาพตารางราคา (ข้อยกเว้นของกฎ "ข้อความเรื่องผ่อน บอทเงียบ")
// ภาพเป็นไฟล์คงที่: ราคาเปลี่ยนต้องเปลี่ยนไฟล์ใน public/ และใช้ชื่อไฟล์ใหม่ (กัน LINE จำภาพเก่า)
export const IPHONE_TABLE_PATH = "/iphone-price-20261201.jpg";
// บันทึกในประวัติแชทเท่านั้น (ไม่ได้ส่งให้ลูกค้า · ส่งรูปอย่างเดียว)
export const IPHONE_TABLE_NOTE = "(ส่งภาพตารางราคา iPhone)";

const IPHONE = /i\s*-?phone|ไอ\s*โฟ[นล]/i;
const ASKS_PRICE = /ราคา|ตาราง|เรท|เท่าไ/;
// เรื่องอื่น หรือถามยอดต่อเดือน/ดาวน์ (ตารางไม่มีข้อมูลนี้) → ให้เจ้าหน้าที่ตอบ
const OTHER = /ตัดของ|ตัดสต|เบิก|สาขา|แอป|สมัครไม่|ไม่ผ่าน|เดือน|งวด|ดาวน์/;

export const asksIphoneInstallment = (text: string) =>
  text.includes("ผ่อน") && IPHONE.test(text) && ASKS_PRICE.test(text) && !OTHER.test(text);
