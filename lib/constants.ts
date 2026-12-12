export const MODEL = "gemini-3.5-flash-lite"; // เปลี่ยนรุ่นที่บรรทัดนี้ที่เดียว
// ตอบเมื่อบอทไม่แน่ใจว่าลูกค้าต้องการอะไร / ไม่มีรุ่นในชีท → การ์ดถามหัวข้อ (lib/ask-menu.ts)
export const MENU_QUESTION = "ลูกค้าต้องการสอบถามข้อมูลด้านไหนคะ";
export const MENU_CHOICES = ["สอบถามราคา", "เช็คสินค้า", "ตัดเครื่องสาขา", "เบิกสินค้า", "แจ้งปัญหาการใช้งานแอพ", "ขั้นตอนการเช็คเครดิต", "ล๊อคเครื่อง"];
export const DEFAULT_REPLY = [MENU_QUESTION, ...MENU_CHOICES.map((c) => `- ${c}`)].join("\n");
export const TZ = "Asia/Bangkok";
// ตอบลูกค้าเมื่อขอตัดของสาขาและสาขานั้นมีของ
// ตอบลูกค้าเมื่อขอเบิกสินค้า (ดูจากคลังรวม 3 แห่ง)
export const REQUISITION_REPLY = "แอดมินส่งเรื่องให้เจ้าหน้าที่ทำรายการเบิกสินค้าให้นะคะ";
export const ORDER_CHECK_REPLY =
  "ตอนนี้ไม่มีสินค้าค่ะ แอดมินส่งเรื่องให้เจ้าหน้าที่ตรวจสอบว่าสั่งสินค้าได้ไหมให้นะคะ";
// ตอบลูกค้าเมื่อขอตัดของสาขาและสาขานั้นมีของ
export const CUT_BRANCH_REPLY = "แอดมินส่งเรื่องให้เจ้าหน้าที่ทำรายการตัดของสาขาให้นะคะ";
// ตอบเมื่อลูกค้าขอใบราคา
export const PRICE_LIST_URL = "https://tcwtelecomubon168-rgb.github.io/sell-tcw/helper.html";
export const PRICE_LIST_REPLY = `คุณลูกค้าดูใบราคาล่าสุดได้โดยกดที่ริชเมนู หรือกดลิงก์นี้ได้เลยนะคะ
${PRICE_LIST_URL}`;
