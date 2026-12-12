// ข้อความรับคำ/ทักทาย/ขอบคุณล้วน ๆ (เช่น "คะ" "ค่ะ" "โอเคค่ะ" "ขอบคุณครับ") → บอทเงียบ ไม่ถามเมนู
const WORDS =
  /ขอบคุณมาก|ขอบคุณ|ขอบใจ|สวัสดี|หวัดดี|เข้าใจแล้ว|เข้าใจ|รับทราบ|ทราบแล้ว|ทราบ|โอเคร|โอเค|okay|ok|ได้ค่ะ|ได้ครับ|ได้เลย|นะคะ|นะครับ|นะค้า|ครับผม|คร้าบ|ครับ|คับ|ค่ะ|คะ|ค่า|ค้า|ค๊ะ|จ้า|จ้ะ|จ๊ะ|จ๋า|เออ|อ่อ|อ๋อ|อืม|นะ|5{3,}/gi;
// เครื่องหมาย อีโมจิ และวรรค
const NOISE = /[\s.,!?~\-_()ๆ…:;"'’‘“”\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]/gu;

export function isAcknowledgement(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 30) return false;
  return t.replace(WORDS, "").replace(NOISE, "") === "";
}
