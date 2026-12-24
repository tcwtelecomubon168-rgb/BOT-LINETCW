// ขอโค้ต S-Phone / S-Leasing → ส่งข้อความ HUB Master (ข้อความ รหัส และลิงก์ ร้านเป็นผู้กำหนด ห้ามแก้เอง)
export const HUB_CODE_NOTE = "(ส่งโค้ต HUB Master S-Leasing)";
export const HUB_CODE_REPLY = [
  "HUB Master บจก.ทีซีดับบลิว เทเลคอม",
  "",
  "👉ลิ้งค์ใช้สำหรับคีย์ร้านลูกตู้",
  "รหัสHUB : 28828",
  "",
  "https://script.google.com/macros/s/AKfycbyJN44RCIMOZrHlNkx81kmQh-3V-sgVgWvLgKDYkezRrD8g9hwQdsmsHKDmBD4-0UNy/exec",
].join("\n");

// คำว่า โค้ต/โค้ด/โค๊ด/code (สะกดเพี้ยนได้)
const CODE = /โค[้๊๋]?[ดตท]|(?<![a-z])code(?![a-z])/i;
// S-Phone / S-Leasing (มีขีด จุด หรือเว้นวรรคก็ได้) · เอสโฟน / เอสลีส
const FINANCE = /(?<![a-z])s\s*[-.]?\s*(?:phone|leas)|เอส\s*[-.]?\s*(?:โฟน|ลีส)/i;

export const asksHubCode = (text: string) => CODE.test(text) && FINANCE.test(text);
