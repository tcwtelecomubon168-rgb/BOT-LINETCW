// ถามราคาโดยระบุรุ่นชัด → โค้ดค้นและเขียนคำตอบจากชีทเอง ไม่ให้ AI เลือกแถวหรือพิมพ์ตัวเลข
// มีคำที่โค้ดไม่รู้จักปน หรือหารุ่นไม่เจอ → คืน undefined (เข้าขั้นตอน AI ตามเดิม)
import { CASH_PRICE_ASK_REPLY, PRICE_ASK_REPLY } from "./cash-price";
import type { BotData } from "./data";
import type { HistoryItem } from "./history";
import { brandOf, parseSpec, ramFits } from "./image-match";
import { translateThai } from "./match";

type PriceRow = BotData["price"][number];
const MAX_ROWS = 15;

// ส่วนต่อท้ายชื่อที่นับเป็นซีรีส์ของรุ่นเดียวกัน เช่น Reno 15 → 15F, 15 Pro
const SERIES = /^(?:pro|max|ultra|lite|neo|plus|fe|\+|[a-z])+$/;
// คำนำหน้าชื่อรุ่นที่ลูกค้ามักไม่พิมพ์: "17 pro" = iPhone 17 Pro, "go3" = SPARK GO3
const shortKey = (key: string) => key.replace(/^(?:iphone|spark)(?=.)/, "");

const ASKS_PRICE = /ราคา|ตัดสด|ขายสด|เท่าไหร่|เท่าไร|กี่บาท|price/i;
// คำประกอบคำถามราคา (เรียงคำยาวก่อน) · คำนอกรายการนี้ = อาจเป็นเรื่องอื่น
const FILLER =
  /สวัสดี|สอบถาม|รบกวน|ต้องการ|อยากทราบ|อยากรู้|ทราบ|หน้าร้าน|เงินสด|ซื้อสด|ขายสด|ราคาสด|ราคา|ตัดสด|ปลีก|เท่าไหร่|เท่าไร|กี่บาท|บาท|หน่อย|ด้วย|เครื่อง|รุ่น|ความจุ|ของ|ตัว|ขอ|เช็ค|เช็ก|ถาม|แอดมิน|แอด|ครับผม|ครับ|คับ|ค่ะ|คะ|ค่า|จ้า|จ้ะ|นะ|อยู่|ละ|ล่ะ|และปลีก|price|ได้|จ๊ะ|จ๊า|ฮะ/gi;
// ถามด้วยคำเหล่านี้ = ต้องการราคาตัดสดอย่างเดียว
const CASH = /ตัดสด|เงินสด|ซื้อสด|ขายสด|ราคาสด/;
const BARE_SPEC = /^(?:ram|rom)?\s*\d{1,3}(?:\s*[\/+]\s*\d{2,4})?\s*(?:gb|g)?\s*(?:ค่ะ|คะ|ครับ|คับ)?$/i;
export const MODEL_ASK_REPLY = "รบกวนแจ้งชื่อรุ่นด้วยค่ะ";
const COLOR =
  /สี?(?:ดำ|ขาว|ฟ้า|น้ำเงิน|ม่วง|เขียว|ชมพู|ทอง|เงิน|เทา|ส้ม|แดง|เหลือง|ครีม|น้ำตาล)/g;
const BRAND =
  /apple|iphone|ipad|samsung|oppo|vivo|realme|honor|xiaomi|redmi|infinix|tecno|zte|benco|nokia|tcl|wiko/i;

const brandMatches = (said: string, rowBrand: string) =>
  brandOf(said) === brandOf(rowBrand) || (said === "nubia" && brandOf(rowBrand) === "zte");

export function findAskedRows(price: PriceRow[], text: string): PriceRow[] | undefined {
  // ยี่ห้อ/คำเรียกภาษาไทย เช่น "วีโว่" "โปรแม็ก" → อังกฤษ ก่อนค้น
  const cleaned = translateThai(text)
    // ชื่อเรียกย่อที่ร้านใช้: "36e" = ZTE Blade A36e (ใส่เฉพาะรุ่นที่ยืนยันแล้ว ห้ามเดาตัวอักษรนำหน้าทุกรุ่น)
    .replace(/(?<![a-z0-9])(?:a\s*)?36e(?![a-z0-9])/gi, "A36e")
    .replace(/(?<![a-z])ip\s*(?=1\d(?!\d))/gi, "iphone ")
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
  const fits = price
    .map((row) => ({ row, spec: parseSpec(row[1]) }))
    .filter(
      ({ row, spec }) =>
        (!said || brandMatches(said, row[0])) &&
        (!want.storage || spec.storage === want.storage) &&
        (!want.ram || !spec.ram || ramFits(spec, want.ram)),
    );
  const keys = (key: string) => [key, shortKey(key)];
  const exact = fits.filter(({ spec }) => keys(spec.key).includes(want.key));
  const series = fits.filter(({ spec }) =>
    keys(spec.key).some((k) => k.startsWith(want.key) && SERIES.test(k.slice(want.key.length))),
  );
  // บอกความจุมาและมีรุ่นชื่อตรง = ต้องการรุ่นนั้น · ไม่บอก = เสนอทุกซีรีส์ (เฉพาะเมื่อมีรุ่นชื่อตรง)
  let found = exact.length && (want.storage || want.ram) ? exact : exact.length ? [...exact, ...series.filter((s) => !exact.includes(s))] : [];
  // บอก 5G = เฉพาะ 5G · บอก 4G/LTE = ตัด 5G ออก · ไม่บอก = ตอบทุกแบบ
  if (want.network === "5g") found = found.filter((f) => f.spec.network === "5g");
  if (want.network === "4g") found = found.filter((f) => f.spec.network !== "5g");
  // บอก Wi-Fi = ไม่เอารุ่นใส่ซิม
  if (/wi-?fi/i.test(cleaned) && !want.network) found = found.filter((f) => !f.spec.network);

  // เรียงตามลำดับในชีท · เยอะเกิน → ให้ขั้นตอนเดิมถามกลับ
  const rows = price.filter((r) => found.some((f) => f.row === r));
  return rows.length && rows.length <= MAX_ROWS ? rows : undefined;
}

// ชื่อในชีทบางแถวไม่มียี่ห้อ เช่น "Note80 Ram4 Rom64"
function fullName(row: PriceRow): string {
  const known = BRAND.test(row[1]) || /galaxy|nubia|adapter|in link/i.test(row[1]);
  return known ? row[1] : `${row[0]} ${row[1]}`;
}

// รุ่นเดียวกันมีหลายสเปค → ถามก่อน ยังไม่แจ้งราคา
// คำถามเก็บรายการสเปคและชนิดราคาไว้ในตัว จึงตอบต่อได้จากประวัติแชท
const SPEC_HEAD = "มีหลายรุ่นหลายสเปคค่ะ";
const SPEC_ASK = "ต้องการราคาตัวไหนคะ";
const SPEC_ASK_CASH = "ต้องการราคาตัดสดตัวไหนคะ";

const specQuestion = (rows: PriceRow[], cashOnly: boolean) =>
  [SPEC_HEAD, ...rows.map((r) => `- ${fullName(r).trim()}`), cashOnly ? SPEC_ASK_CASH : SPEC_ASK].join("\n");

// แจ้งทั้งราคาตัดสดและราคาปลีกเสมอ (ถามตัดสด → การ์ดยังหัว "ราคาตัดสด" พร้อมบัญชี ดู asCashCard)
const priceLine = (row: PriceRow) =>
  `${fullName(row)} ราคาตัดสด ${row[2]} บาท${row[3] ? ` ราคาปลีก ${row[3]} บาท` : ""} ค่ะ 😊`;

// บริบทที่ลูกค้าถามตัดสด (พิมพ์เอง หรือบอทเพิ่งถามตัดสดไป)
export function isCashContext(text: string, history: HistoryItem[]): boolean {
  const last = [...history].reverse().find((h) => h.role === "admin")?.text ?? "";
  return CASH.test(text) || last === CASH_PRICE_ASK_REPLY || (last.startsWith(SPEC_HEAD) && last.endsWith(SPEC_ASK_CASH));
}

// คำตอบเลือกรุ่น/สเปค เช่น 4/128 · 128 · pro · pro max · iphone · ธรรมดา · มีคำอื่นปน = undefined
function pickSpec(rows: PriceRow[], text: string): PriceRow[] | undefined {
  let t = text
    .toLowerCase()
    .replace(/โปร\s*แม็?กซ์?/g, " pro max ")
    .replace(/โปร/g, " pro ")
    .replace(/ไอ\s*โฟ[นล]/g, " iphone ")
    .replace(/แรม/g, " ram ")
    .replace(/รอม/g, " rom ")
    .replace(COLOR, " ")
    .replace(FILLER, " ")
    .replace(/เอา|อัน|สเปค|สเปก/g, " ")
    .replace(/[?!.,:]+(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const plain = /ธรรมดา|ปกติ/.test(t);
  t = t.replace(/ธรรมดา|ปกติ/g, " ").trim();
  const said = t.match(BRAND)?.[0];
  if (said && said !== "iphone") t = t.replace(said, " ").trim();
  if (/[ก-๙]/.test(t) || (!t && !plain && !said)) return undefined;

  let candidates = rows.map((row) => ({ row, spec: parseSpec(row[1]) }));
  if (said) candidates = candidates.filter((c) => brandMatches(said, c.row[0]));
  if (plain && candidates.length) {
    // ตัวธรรมดา = ชื่อรุ่นสั้นสุดในรายการ
    const min = Math.min(...candidates.map((c) => shortKey(c.spec.key).length));
    candidates = candidates.filter((c) => shortKey(c.spec.key).length === min);
  }
  if (said === "iphone") t = t.replace(/^iphone$/, "");
  let want = parseSpec(t);
  const single = t.match(/^(ram|rom)?\s*(\d{1,4})\s*(?:gb|g)?$/);
  if (single) {
    const n = Number(single[2]);
    const isRam = single[1] === "ram" || (!single[1] && n < 32);
    want = { key: "", ...(isRam ? { ram: n } : { storage: n }) };
  }
  // ชื่อเต็ม ชื่อสั้น หรือส่วนท้าย (pro, max, f) · ไม่ตรงเลย = พิมพ์รุ่นอื่นมา ไม่ใช่คำตอบ
  const named = candidates.filter(({ spec }) => [spec.key, shortKey(spec.key)].includes(want.key));
  const tail = candidates.filter(
    ({ spec }) =>
      (SERIES.test(want.key) || /^\d{2,}[a-z+]+$/.test(want.key)) && spec.key.endsWith(want.key),
  );
  const byName = !want.key ? candidates : named.length ? named : tail;
  if (!want.key && !want.ram && !want.storage && !want.network && !plain && !said) return undefined;

  const found = byName.filter(
    ({ spec }) =>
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

  // กดเลือกรุ่นจากการ์ด: "ราคา <ชื่อเต็ม>" ตรงแถวเดียว (ใช้ได้แม้ประวัติแชทหาย)
  const tapped = text.match(/^ราคา(ตัดสด)? (.+)$/);
  const row =
    tapped && price.find((r) => [fullName(r).trim(), r[1].trim()].includes(tapped[2].trim()));
  if (tapped && row) return priceLine(row);

  // ตอบคำถามสเปคที่บอทเพิ่งถาม
  if (lastAdmin?.text.startsWith(SPEC_HEAD)) {
    const names = lastAdmin.text.split("\n").filter((l) => l.startsWith("- ")).map((l) => l.slice(2));
    const asked = price.filter((r) => names.includes(fullName(r).trim()));
    // พิมพ์ "ตัดสด"/"ราคา" ซ้ำโดยยังไม่เลือก → ถามด้วยรายการเดิม
    if (asked.length && /ตัดสด|ราคา/.test(text) && !text.replace(FILLER, "").trim()) {
      return specQuestion(asked, (lastAdmin.text.endsWith(SPEC_ASK_CASH) || CASH.test(text)) && !wantsRetail);
    }
    const picked = pickSpec(asked, text);
    if (picked) {
      const cashOnly =
        (lastAdmin.text.endsWith(SPEC_ASK_CASH) || CASH.test(text)) && !wantsRetail;
      return picked.length === 1 ? priceLine(picked[0]) : specQuestion(picked, cashOnly);
    }
  }

  // ตอบชื่อรุ่นหลังบอทถามว่าจะตัดสดรุ่นไหน
  const replyingCash = lastAdmin?.text === CASH_PRICE_ASK_REPLY;
  // ตอบชื่อรุ่นหลังบอทถามราคา (กดเมนู "สอบถามราคา") ก็ตอบเช่นกัน
  const replyingPrice = replyingCash || lastAdmin?.text === PRICE_ASK_REPLY || lastAdmin?.text === MODEL_ASK_REPLY;
  if (!ASKS_PRICE.test(text) && !replyingPrice) return undefined;

  let rows = findAskedRows(price, text);
  // ตอบมาแค่ความจุ เช่น "8/128" → ต่อกับรุ่นที่คุยไว้ก่อนหน้า (เช่นรุ่นที่อ่านจากรูป) · ไม่มีรุ่น = ถามรุ่น ไม่ให้ AI เดา
  if (!rows && replyingPrice && BARE_SPEC.test(text.trim())) {
    for (const h of [...history].reverse().slice(0, 6)) {
      if (h.role !== "user") continue;
      rows = findAskedRows(price, `${h.text} ${text}`);
      if (rows) break;
    }
    if (!rows) return MODEL_ASK_REPLY;
  }
  // ชื่อรุ่นมีในชีทแต่ไม่มีสเปคที่ลูกค้าถาม (เช่น "tab a11 4/64" ที่มีแค่ 8/128) → โชว์สเปคที่มีจริงให้เลือก ห้ามให้ AI เดาสเปคใกล้เคียง
  let specMissed = false;
  if (!rows) {
    const noSpec = text
      .replace(/\d{1,2}\s*[/+]\s*\d{2,4}\s*(?:gb|g)?/gi, " ")
      .replace(/(?:ram|rom|แรม|รอม)\s*\d{1,4}\s*(?:gb|g)?/gi, " ")
      .replace(/\d{2,4}\s*(?:gb|g)(?![a-z])/gi, " ");
    if (noSpec !== text) rows = findAskedRows(price, noSpec);
    if (!rows) return undefined;
    specMissed = true;
  }
  const cashOnly = (CASH.test(text) || replyingCash) && !wantsRetail; // ใช้กับคำถามเลือกสเปคเท่านั้น
  return rows.length === 1 && !specMissed ? priceLine(rows[0]) : specQuestion(rows, cashOnly);
}
