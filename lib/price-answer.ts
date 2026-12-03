// ถามราคาโดยระบุรุ่นชัด → โค้ดค้นและเขียนคำตอบจากชีทเอง ไม่ให้ AI เลือกแถวหรือพิมพ์ตัวเลข
// มีคำที่โค้ดไม่รู้จักปน หรือหารุ่นไม่เจอ → คืน undefined (เข้าขั้นตอน AI ตามเดิม)
import { CASH_PRICE_ASK_REPLY } from "./cash-price";
import type { BotData } from "./data";
import type { HistoryItem } from "./history";
import { brandOf, parseSpec, ramFits } from "./image-match";

type PriceRow = BotData["price"][number];
const MAX_ROWS = 5;

const ASKS_PRICE = /ราคา|ตัดสด|เท่าไหร่|เท่าไร|กี่บาท|price/i;
// คำประกอบคำถามราคา (เรียงคำยาวก่อน) · คำนอกรายการนี้ = อาจเป็นเรื่องอื่น
const FILLER =
  /สวัสดี|สอบถาม|รบกวน|ต้องการ|อยากทราบ|อยากรู้|ทราบ|หน้าร้าน|เงินสด|ซื้อสด|ราคา|ตัดสด|ปลีก|เท่าไหร่|เท่าไร|กี่บาท|บาท|หน่อย|ด้วย|เครื่อง|รุ่น|ความจุ|ของ|ตัว|ขอ|เช็ค|เช็ก|ถาม|แอดมิน|แอด|ครับผม|ครับ|คับ|ค่ะ|คะ|ค่า|จ้า|จ้ะ|นะ|อยู่|ละ|ล่ะ|และปลีก|price/gi;
const COLOR =
  /สี?(?:ดำ|ขาว|ฟ้า|น้ำเงิน|ม่วง|เขียว|ชมพู|ทอง|เงิน|เทา|ส้ม|แดง|เหลือง|ครีม|น้ำตาล)/g;
const BRAND =
  /apple|iphone|ipad|samsung|oppo|vivo|realme|honor|xiaomi|redmi|infinix|tecno|zte|benco|nokia|tcl|wiko/i;

const brandMatches = (said: string, rowBrand: string) =>
  brandOf(said) === brandOf(rowBrand) || (said === "nubia" && brandOf(rowBrand) === "zte");

export function findAskedRows(price: PriceRow[], text: string): PriceRow[] | undefined {
  const cleaned = text
    // ชื่อเรียกย่อที่ร้านใช้: "36e" = ZTE Blade A36e (ใส่เฉพาะรุ่นที่ยืนยันแล้ว ห้ามเดาตัวอักษรนำหน้าทุกรุ่น)
    .replace(/(?<![a-z0-9])(?:a\s*)?36e(?![a-z0-9])/gi, "A36e")
    .replace(/แรม/g, " ram ")
    .replace(/รอม/g, " rom ")
    .replace(COLOR, " ")
    .replace(FILLER, " ")
    .replace(/[?!.,:]+(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || /[ก-๙]/.test(cleaned)) return undefined;

  let want = parseSpec(cleaned);
  // "iphone 17 256" ไม่มีหน่วย → เลขความจุท้ายข้อความ
  if (!want.storage) {
    const m = cleaned.match(/^(.*\S)\s+(64|128|256|512)$/);
    if (m) want = { ...parseSpec(m[1]), storage: Number(m[2]) };
  }
  if (!want.key || !/[a-z]|\d{2}/.test(want.key)) return undefined;

  const said = cleaned.match(BRAND)?.[0].toLowerCase();
  let found = price
    .map((row) => ({ row, spec: parseSpec(row[1]) }))
    .filter(
      ({ row, spec }) =>
        spec.key === want.key &&
        (!said || brandMatches(said, row[0])) &&
        (!want.storage || spec.storage === want.storage) &&
        (!want.ram || !spec.ram || ramFits(spec, want.ram)),
    );
  // บอก 5G = เฉพาะ 5G · บอก 4G/LTE = ตัด 5G ออก · ไม่บอก = ตอบทุกแบบ
  if (want.network === "5g") found = found.filter((f) => f.spec.network === "5g");
  if (want.network === "4g") found = found.filter((f) => f.spec.network !== "5g");
  // บอก Wi-Fi = ไม่เอารุ่นใส่ซิม
  if (/wi-?fi/i.test(cleaned) && !want.network) found = found.filter((f) => !f.spec.network);

  const rows = found.map((f) => f.row);
  // ชื่อเดียวกันหลายยี่ห้อ หรือเยอะเกิน → ให้ขั้นตอนเดิมถามกลับ
  if (!rows.length || rows.length > MAX_ROWS) return undefined;
  return new Set(rows.map((r) => r[0])).size === 1 ? rows : undefined;
}

// ชื่อในชีทบางแถวไม่มียี่ห้อ เช่น "Note80 Ram4 Rom64"
function fullName(row: PriceRow): string {
  const known = BRAND.test(row[1]) || /galaxy|nubia|adapter|in link/i.test(row[1]);
  return known ? row[1] : `${row[0]} ${row[1]}`;
}

// รุ่นเดียวกันมีหลายสเปค → ถามก่อน ยังไม่แจ้งราคา
// คำถามเก็บรายการสเปคและชนิดราคาไว้ในตัว จึงตอบต่อได้จากประวัติแชท
const SPEC_HEAD = "รุ่นนี้มีหลายสเปคค่ะ";
const SPEC_ASK = "ต้องการราคาสเปคไหนคะ";
const SPEC_ASK_CASH = "ต้องการราคาตัดสดสเปคไหนคะ";

const specQuestion = (rows: PriceRow[], cashOnly: boolean) =>
  [SPEC_HEAD, ...rows.map((r) => `- ${fullName(r).trim()}`), cashOnly ? SPEC_ASK_CASH : SPEC_ASK].join("\n");

const priceLine = (row: PriceRow, cashOnly: boolean) =>
  `${fullName(row)} ราคาตัดสด ${row[2]} บาท${cashOnly ? "" : ` ราคาปลีก ${row[3]} บาท`} ค่ะ 😊`;

// คำตอบสเปค เช่น 4/128 · 128 · แรม 8 · 5G · มีคำอื่นปน = undefined
function pickSpec(rows: PriceRow[], text: string): PriceRow[] | undefined {
  const t = text
    .toLowerCase()
    .replace(/แรม/g, " ram ")
    .replace(/รอม/g, " rom ")
    .replace(COLOR, " ")
    .replace(FILLER, " ")
    .replace(/เอา|อัน|สเปค|สเปก/g, " ")
    .replace(/[?!.,:]+(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!t || /[ก-๙]/.test(t)) return undefined;

  const candidates = rows.map((row) => ({ row, spec: parseSpec(row[1]) }));
  let want = parseSpec(t);
  const single = t.match(/^(ram|rom)?\s*(\d{1,4})\s*(?:gb|g)?$/);
  if (single) {
    const n = Number(single[2]);
    const isRam = single[1] === "ram" || (!single[1] && n < 32);
    want = { key: "", ...(isRam ? { ram: n } : { storage: n }) };
  }
  // พิมพ์ชื่อรุ่นอื่นมา = ไม่ใช่คำตอบสเปค
  if (want.key && !candidates.some((c) => c.spec.key === want.key)) return undefined;
  if (!want.ram && !want.storage && !want.network) return undefined;

  const found = candidates.filter(
    ({ spec }) =>
      (!want.key || spec.key === want.key) &&
      (!want.storage || spec.storage === want.storage) &&
      (!want.ram || ramFits(spec, want.ram)) &&
      (!want.network || (want.network === "5g") === (spec.network === "5g")),
  );
  return found.length ? found.map((f) => f.row) : undefined;
}

export function priceAnswer(
  price: PriceRow[],
  text: string,
  history: HistoryItem[],
): string | undefined {
  const lastAdmin = [...history].reverse().find((h) => h.role === "admin");
  const wantsRetail = /ปลีก/.test(text);

  // ตอบคำถามสเปคที่บอทเพิ่งถาม
  if (lastAdmin?.text.startsWith(SPEC_HEAD)) {
    const names = lastAdmin.text.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
    const asked = price.filter((r) => names.includes(fullName(r).trim()));
    const picked = pickSpec(asked, text);
    if (picked) {
      const cashOnly =
        (lastAdmin.text.endsWith(SPEC_ASK_CASH) || text.includes("ตัดสด")) && !wantsRetail;
      return picked.length === 1 ? priceLine(picked[0], cashOnly) : specQuestion(picked, cashOnly);
    }
  }

  // ตอบชื่อรุ่นหลังบอทถามว่าจะตัดสดรุ่นไหน
  const replyingCash = lastAdmin?.text === CASH_PRICE_ASK_REPLY;
  if (!ASKS_PRICE.test(text) && !replyingCash) return undefined;

  const rows = findAskedRows(price, text);
  if (!rows) return undefined;
  const cashOnly = (text.includes("ตัดสด") || replyingCash) && !wantsRetail;
  return rows.length === 1 ? priceLine(rows[0], cashOnly) : specQuestion(rows, cashOnly);
}
