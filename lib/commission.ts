// ถามค่าคอม iPhone → ส่งภาพตารางผลตอบแทน
// ภาพเป็นไฟล์คงที่: ตัวเลขเปลี่ยนต้องเปลี่ยนไฟล์ใน public/ และใช้ชื่อไฟล์ใหม่ (กัน LINE จำภาพเก่า)
export const IPHONE_COMMISSION_PATH = "/iphone-commission-20261204.jpg";
// บันทึกในประวัติแชทเท่านั้น (ไม่ได้ส่งให้ลูกค้า · ส่งรูปอย่างเดียว)
export const IPHONE_COMMISSION_NOTE = "(ส่งภาพตารางค่าคอม iPhone)";

const IPHONE = /i\s*-?phone|ไอ\s*โฟ[นล]/i;
const COMMISSION = /ค่า\s*คอม|คอม\s*มิ[ชส]|commission|ผล\s*ตอบ\s*แทน|ค่าตอบแทน|คอม\s*(i\s*-?phone|ไอ\s*โฟ)/i;
// ทวงหรือสอบถามยอดที่ยังไม่ได้รับ ให้เจ้าหน้าที่ดูแล
const OTHER = /ยังไม่|ไม่ได้|ไม่เข้า|เข้าหรือยัง|เข้ายัง|โอนยัง|บัญชี/;

export const asksIphoneCommission = (text: string) =>
  COMMISSION.test(text) && IPHONE.test(text) && !OTHER.test(text);

// ถามว่าจ่ายค่าคอมวันไหน → ตอบรอบการจ่าย
export const COMMISSION_DAY_REPLY = `📢 แจ้งรอบการจ่ายค่าคอมมิชชัน
📅 ตัดรอบยอด : วันจันทร์ – วันอาทิตย์
💸 กำหนดจ่าย : ทุกวันจันทร์`;

// "คอม" เฉย ๆ นับเมื่อติดกับคำเรื่องจ่ายเงิน (ไม่ใช่คอมพิวเตอร์)
const SHORT_COMMISSION = /(?:จ่าย|ออก|โอน|รอบ|ยอด)\s*คอม(?![พป])|คอม\s*(?:ออก|เข้า|จ่าย|โอน|ตัด)/;
const WHEN = /วันไหน|วันอะไร|วันใด|เมื่อไ|เมื่อใด|ตอนไหน|ช่วงไหน|กี่โมง|รอบ|ตัดยอด|ทุกวัน/;
// ทวงยอด หรือแจ้งว่ายังไม่ได้รับ ให้เจ้าหน้าที่ดูแล
const OVERDUE = /ยังไม่|ไม่ได้|ไม่เข้า|เข้าหรือยัง|เข้ายัง|โอนยัง|จ่ายยัง|ออกยัง|บัญชี/;

export const asksCommissionDay = (text: string) =>
  (COMMISSION.test(text) || SHORT_COMMISSION.test(text)) && WHEN.test(text) && !OVERDUE.test(text);
