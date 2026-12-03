// ขอราคาแท็บเล็ตทั้งหมด (หรือทั้งยี่ห้อ) → โค้ดทำรายการจากชีทราคาเอง
// ระบุรุ่น หรือมีคำอื่นปน → คืน undefined (เข้าขั้นตอนเดิม)
import type { BotData } from "./data";
import { brandOf } from "./image-match";

const TABLET = /แท[็]?[บป]\s*เล[็]?ต|แท[็]?[ปบ]เล็?ต|tablets?|แท็บ|แทบเลต/gi;
const ASKS = /ราคา|ตัดสด|เท่าไหร่|เท่าไร|price|ใบราคา|ตาราง/i;
// ชื่อยี่ห้อที่ลูกค้าพิมพ์ → ยี่ห้อในชีท
const BRANDS: [RegExp, string][] = [
  [/apple|แอปเปิ[้]?ล/gi, "apple"],
  [/samsung|ซัมซุง/gi, "samsung"],
  [/honor|ออเนอร์/gi, "honor"],
  [/xiaomi|redmi|เสียวหมี่/gi, "xiaomi"],
  [/oppo|ออปโป้?/gi, "oppo"],
  [/vivo|วีโว่?/gi, "vivo"],
  [/tcl/gi, "tcl"],
];
// คำประกอบคำถาม (คำยาวก่อน)
const FILLER =
  /สวัสดี|สอบถาม|รบกวน|ต้องการ|อยากทราบ|อยากรู้|ทราบ|ทั้งหมด|ทุกยี่ห้อ|ทุกรุ่น|ทุกแบรนด์|แต่ละรุ่น|รวม|มีอะไรบ้าง|อะไรบ้าง|บ้าง|ยี่ห้อ|แบรนด์|รุ่นไหน|รุ่น|ใบราคา|ตาราง|ราคา|ตัดสด|เงินสด|ปลีก|เท่าไหร่|เท่าไร|กี่บาท|price|ตอนนี้|หน่อย|ด้วย|ของ|ขอ|เช็ค|เช็ก|ดู|มี|แอดมิน|แอด|ครับผม|ครับ|คับ|ค่ะ|คะ|ค่า|จ้า|จ้ะ|นะ|และ|ๆ/gi;

const isTablet = (name: string) => /ipad|(?<![a-z])(pad|tab)(?![a-z])/i.test(name);

export function tabletListReply(price: BotData["price"], text: string): string | undefined {
  if (!ASKS.test(text) || !text.match(TABLET)) return undefined;

  let rest = text.replace(TABLET, " ");
  const wanted: string[] = [];
  for (const [re, brand] of BRANDS) {
    if (!rest.match(re)) continue;
    wanted.push(brand);
    rest = rest.replace(re, " ");
  }
  // เหลือคำอื่น (ชื่อรุ่น ความจุ เรื่องอื่น) = ไม่ใช่การขอรายการ
  if (rest.replace(FILLER, "").replace(/[\s?!.,/]+/g, "")) return undefined;

  const rows = price.filter(
    (r) => isTablet(r[1]) && (!wanted.length || wanted.includes(brandOf(r[0]))),
  );
  if (!rows.length) return undefined;

  const cashOnly = text.includes("ตัดสด") && !text.includes("ปลีก");
  const blocks = Array.from(new Set(rows.map((r) => r[0]))).map((brand) => {
    const lines = rows
      .filter((r) => r[0] === brand)
      .map((r) => {
        const cash = `ตัดสด ${r[2]}`;
        return `- ${r[1].trim()}\n  ${cashOnly ? cash : `${cash} / ปลีก ${r[3]}`} บาท`;
      });
    return `【${brand}】\n${lines.join("\n")}`;
  });
  return `ราคาแท็บเล็ตค่ะ 😊\n\n${blocks.join("\n\n")}`;
}
