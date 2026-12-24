// คำถามเล่น ๆ ที่ร้านกำหนดคำตอบตายตัว (ตอบด้วยโค้ต ไม่ผ่าน AI)
// "จริงมั๊ยเนี่ย" (สะกด มั๊ย/มั้ย/ไหม และคำลงท้ายได้) → "จริงสิ"
const REAL = /^จริง\s*(?:มั[๊้]?ย|ไหม|ม้าย|มัย)\s*(?:เนี่ย|เนี้ย|เนี๊ย|เนีย)?\s*(?:ค่ะ|คะ|ครับ|คับ|นะคะ|นะครับ|จ้า|เหรอ)?[?!.\s]*$/;

export const REAL_REPLY = "จริงสิ";
export const smallTalkReply = (text: string): string | undefined => (REAL.test(text.trim()) ? REAL_REPLY : undefined);
