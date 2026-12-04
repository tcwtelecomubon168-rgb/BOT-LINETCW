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
