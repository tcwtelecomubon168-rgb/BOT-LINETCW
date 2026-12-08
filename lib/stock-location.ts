// มีของ → โค้ดแจ้งสีที่มี และสต๊อกพื้นที่ที่มีของ จากชีทเอง (ไม่บอกจำนวน · ไม่ให้ AI เดาสีหรือพื้นที่)
import type { BotData } from "./data";
import type { GeminiResult } from "./gemini";
import { brandOf, parseSpec, ramFits } from "./image-match";
import { beforeColor } from "./sku-match";
import { findInStock } from "./stock";
import { HAS_ST, st, ST_WORD } from "./stock-qty";

export const AREA_ORDER = ["อุบล", "สุรินทร์", "ร้อยเอ็ด"];
const MAX_PRODUCTS = 5;

const modelPart = (name: string) => beforeColor(name) ?? name;
const colorOf = (name: string) => {
  const head = beforeColor(name);
  return head ? name.slice(head.length).replace(/^[\s)\]_-]+/, "").trim() : "";
};
// ตัว T เป็นรหัสภายใน ไม่แสดงให้ลูกค้า ("5G T 12/256GB" → "5G 12/256GB")
const titleOf = (name: string) => {
  const title = modelPart(name).replace(/\s+T(?=\s*\(|\s+\d|\s*$)/i, "").trim();
  return /\([^)]*$/.test(title) ? `${title})` : title; // ตัดสีออกแล้ววงเล็บปิดหายไป
};
// รุ่น + ความจุ (รุ่นที่มีตัว T นับเป็นรุ่นเดียวกัน)
const groupKey = (name: string) => {
  const s = parseSpec(modelPart(name));
  return `${s.key}|${s.ram ?? ""}|${s.storage ?? ""}|${s.network === "5g"}`;
};

function areaStocks(data: BotData, area?: string): [string, Set<string>][] {
  return AREA_ORDER.filter((a) => (!area || a === area) && data.warehouses?.[a]).map((a) => [
    a,
    new Set(data.warehouses![a]),
  ]);
}

// รายชื่อสีพร้อมจำนวน เช่น "Black ST 3, Blue ST 1" · ชื่อสินค้าไม่มีสี = ""
function colorTotals(items: [string, number?][]): string {
  const colors = new Map<string, { color: string; qty: number }>();
  for (const [name, qty] of items) {
    const color = colorOf(name);
    if (!color) continue;
    const found = colors.get(color.toLowerCase()) ?? { color, qty: 0 };
    colors.set(color.toLowerCase(), { color: found.color, qty: found.qty + (qty ?? 0) });
  }
  return Array.from(colors.values())
    .map((c) => `${c.color}${st(c.qty)}`)
    .join(", ");
}

// names = ชื่อสินค้าในสต๊อกที่มีของ → ข้อความแยกตามรุ่นและพื้นที่ · ทำไม่ได้ = undefined
export function stockLines(data: BotData, names: string[], area?: string): string | undefined {
  const areas = areaStocks(data, area);
  const groups = new Map<string, string[]>();
  for (const name of names) {
    const key = groupKey(name);
    groups.set(key, [...(groups.get(key) ?? []), name]);
  }
  if (!groups.size || groups.size > MAX_PRODUCTS) return undefined;

  const blocks: string[] = [];
  for (const list of Array.from(groups.values())) {
    const title = titleOf(list[0]);
    const lines: string[] = [];
    for (const [areaName, stock] of areas) {
      const here = list.filter((n) => stock.has(n));
      if (!here.length) continue;
      const qty = data.warehouseQty?.[areaName];
      const colors = colorTotals(here.map((n) => [n, qty?.[n]]));
      lines.push(`สต๊อก${areaName}: ${colors || `มีสินค้า${st(here.reduce((sum, n) => sum + (qty?.[n] ?? 0), 0))}`}`);
    }
    if (lines.length) blocks.push(`${title} มีสินค้าค่ะ\n${lines.join("\n")}`);
  }
  return blocks.length ? `${blocks.join("\n\n")} 😊` : undefined;
}

const MAX_BRANCHES = 5; // กฎร้าน: บอกสาขาได้ไม่เกิน 5

// สีภาษาไทย → คำที่อาจพบในชื่อสินค้า (บางชื่อมีสีไทยในวงเล็บด้วย) · รวมชื่อสีการตลาด
const THAI_COLORS: Record<string, string[]> = {
  น้ำเงิน: ["blue", "navy", "ultramarine", "marine"],
  น้ำตาล: ["brown"],
  กรม: ["navy", "blue"],
  ดำ: ["black", "midnight", "charcoal", "graphite", "night sky", "night pulse"],
  ขาว: ["white", "starlight", "snow"],
  ฟ้า: ["blue", "cyan", "teal", "glacier", "ultramarine", "marine"],
  ม่วง: ["purple", "violet", "lavender", "lilac"],
  เขียว: ["green", "teal", "sage", "mint", "lime", "pistachio", "forest owl"],
  ชมพู: ["pink", "blush", "coral", "peach"],
  ทอง: ["gold", "desert"],
  เงิน: ["silver", "sliver", "platinum"],
  // ระบุชื่อเต็มของไทเทเนียม เพราะ Black/Desert Titanium ไม่ใช่สีเทา
  เทา: [
    "gray", "grey", "graphite", "charcoal",
    "shine titanium", "polaris titanium", "lunar titanium", "mist titanium", "suit titanium", "storm titanium",
  ],
  ส้ม: ["orange", "coral", "peach"],
  แดง: ["red", "burgundy"],
  เหลือง: ["yellow"],
  ครีม: ["cream", "starlight"],
};
// ต้องมีคำว่า "สี" นำหน้า ยกเว้นคำที่แทบไม่มีความหมายอื่น (กันคำอย่าง "เงินสด")
const THAI_COLOR = new RegExp(
  `สี\\s*(${Object.keys(THAI_COLORS).join("|")})|(ดำ|ขาว|ชมพู|ม่วง)`,
);

export type WantedColor = { label: string; words: string[] };

// สีที่ลูกค้าต้องการ: สีไทยในข้อความ หรือสีที่ระบุท้ายความจุของชื่อสินค้า
export function wantedColor(text: string, product = ""): WantedColor | undefined {
  const m = `${text} ${product}`.match(THAI_COLOR);
  const thai = m?.[1] ?? m?.[2];
  if (thai) return { label: thai, words: [thai, ...THAI_COLORS[thai]] };
  const english = colorOf(product)
    .replace(ST_WORD, " ")
    .replace(/(?<![a-z0-9])(5g|4g|lte|wi-?fi)(?![a-z0-9])/gi, " ")
    .replace(/[()]/g, " ")
    .trim();
  return english ? { label: english, words: [english.toLowerCase()] } : undefined;
}

export const hasColor = (name: string, wanted: WantedColor) => {
  // "Midnight Grey/Blue" ไม่ใช่สีดำ
  const color = colorOf(name).toLowerCase().replace(/midnight(?=\s+(grey|gray|blue))/, "");
  return wanted.words.some((w) => color.includes(w)) || EXACT_COLORS[color] === wanted.label;
};
// ชื่อสีที่ต้องตรงทั้งชื่อ (ถ้าอยู่ในชื่อยาวกว่านี้อาจเป็นสีอื่น เช่น "Matte Blue")
const EXACT_COLORS: Record<string, string> = { matte: "ดำ", titanium: "เทา" };

// ไม่มีในคลัง แต่มีที่สาขา → บอกสาขาและสีที่มี
export function branchLines(data: BotData, names: string[]): string | undefined {
  const wanted = new Set(names);
  const groups = new Map<string, [string, string, number?][]>();
  for (const row of data.branchStock) {
    if (!wanted.has(row[1])) continue;
    const key = groupKey(row[1]);
    groups.set(key, [...(groups.get(key) ?? []), row]);
  }
  if (!groups.size || groups.size > MAX_PRODUCTS) return undefined;

  const blocks = Array.from(groups.values()).map((rows) => {
    const branches = new Map<string, [string, number?][]>();
    for (const [branch, name, qty] of rows) {
      branches.set(branch, [...(branches.get(branch) ?? []), [name, qty]]);
    }
    const lines = Array.from(branches)
      .slice(0, MAX_BRANCHES)
      .map(([branch, items]) => {
        const colors = colorTotals(items);
        const total = items.reduce((sum, [, qty]) => sum + (qty ?? 0), 0);
        return `- ${branch}${colors ? `: ${colors}` : st(total)}`;
      });
    if (branches.size > MAX_BRANCHES) {
      lines.push("และสาขาอื่นอีก พิมพ์ชื่อสาขาที่สะดวกได้เลยค่ะ");
    }
    return `${titleOf(rows[0][1])} มีสินค้าค่ะ\nสินค้าอยู่ที่หน้าสาขา\n${lines.join("\n")}`;
  });
  return `${blocks.join("\n\n")} 😊`;
}

export const branchNames = (data: BotData) =>
  Array.from(new Set(data.branchStock.map((b) => b[1])));

// ชื่อในสต๊อกที่ตรงรุ่นและความจุ (ทุกสี) · สินค้าที่ชื่อไม่มีความจุ ต้องตรงทั้งชื่อ
export function modelNames(stock: string[], product: string): string[] {
  const exact = findInStock(stock, product);
  if (exact && !beforeColor(exact)) return [exact];
  const want = parseSpec(modelPart(product));
  if (!want.key) return [];
  const said = product.match(/apple|iphone|ipad|samsung|oppo|vivo|realme|honor|xiaomi|redmi|infinix|tecno|zte|benco|nokia|wiko/i)?.[0];
  return stock.filter((name) => {
    const s = parseSpec(modelPart(name));
    return (
      s.key === want.key &&
      (!said || brandOf(name).includes(brandOf(said))) &&
      (!want.storage || s.storage === want.storage) &&
      (!want.ram || !s.ram || ramFits(s, want.ram)) &&
      (want.network !== "5g" || s.network === "5g") &&
      (want.network !== "4g" || s.network !== "5g")
    );
  });
}

// กฎร้าน: คลังก่อน → ไม่มีจึงดูสาขา
// ระบุสีที่คลังไม่มีแต่สาขามี → บอกสีที่มีในคลัง และสาขาที่มีสีที่ต้องการ
// สีที่ระบุไม่มีเลย → บอกว่าสีนั้นไม่มี แล้วบอกสีที่มี
// inWarehouse / atBranch = ชื่อสินค้าที่ตรงรุ่นและความจุ (ทุกสี) · ตอบไม่ได้ = undefined
export function composeStock(
  data: BotData,
  inWarehouse: string[],
  atBranch: string[],
  wanted: WantedColor | undefined,
  area?: string,
): string | undefined {
  const pick = (names: string[]) => (wanted ? names.filter((n) => hasColor(n, wanted)) : names);
  const warehouseHit = pick(inWarehouse);
  if (warehouseHit.length) return stockLines(data, warehouseHit, area);

  const colorName = !wanted ? "" : /[ก-๙]/.test(wanted.label) ? `สี${wanted.label}` : `สี ${wanted.label}`;
  const plain = (answer: string) => answer.split(" มีสินค้าค่ะ").join("").replace(/ 😊$/, "");
  const missing = (head: string, others?: string) =>
    others && `${head}

สีที่มี
${plain(others)} 😊`;

  // ถามเฉพาะพื้นที่คลัง ไม่ตอบข้ามไปสาขา
  if (area) {
    return wanted ? missing(`${colorName} ไม่มีในสต๊อก${area}ค่ะ`, stockLines(data, inWarehouse, area)) : undefined;
  }
  const branches = branchLines(data, pick(atBranch));
  if (!branches) {
    return wanted
      ? missing(`${colorName} ไม่มีค่ะ`, stockLines(data, inWarehouse) ?? branchLines(data, atBranch))
      : undefined;
  }
  if (!inWarehouse.length) return branches;
  // ถึงตรงนี้ทั้งที่คลังมีรุ่นนี้ = คลังไม่มีสีที่ลูกค้าต้องการ
  const others = stockLines(data, inWarehouse);
  if (!wanted || !others) return undefined;
  return `${colorName} ไม่มีในคลังค่ะ

สีที่มีในคลัง
${plain(others)}

${colorName} ที่คุณลูกค้าต้องการ
${branches.split(" มีสินค้าค่ะ").join("")}`;
}

// คำตอบสต๊อกจาก AI → ใช้ข้อมูลจากชีทตามกฎด้านบน
export function addStockLocation(
  r: GeminiResult,
  data: BotData,
  area?: string,
  text = "",
): GeminiResult {
  if (r.intent !== "stock" || !r.product || r.inStock === undefined) return r;
  const stock = area ? (data.warehouses?.[area] ?? []) : data.warehouseStock;
  const wanted = wantedColor(text, r.product);
  const inWarehouse = modelNames(stock, r.product);
  // AI บอกว่าไม่มี แต่คลังมีรุ่นนี้และไม่ได้ระบุสี → ไม่แก้ (อาจหมายถึงแบบอื่น)
  if (!r.inStock && !wanted && inWarehouse.length) return r;
  const answer = composeStock(
    data,
    inWarehouse,
    modelNames(branchNames(data), r.product),
    wanted,
    area,
  );
  return answer ? { ...r, reply: answer, inStock: true } : r;
}

const ASKS_STOCK = /มีของ|มีสินค้า|มีสต๊อก|มีไหม|มีมั้ย|มีมั๊ย|มีป่าว|มีบ้างไหม|มีสี|สีอะไร|สีไหน|กี่สี|ที่ไหนมี|มีที่ไหน|มีอยู่ที่ไหน/;
const OTHER_TOPIC = /ตัดของ|ตัดสต|ตัดสด|เบิก|สาขา|สั่ง|โอน|บัญชี|ผ่อน|ราคา|เท่าไ|โปร(?!แม)/;
const FILLER =
  /สอบถาม|รบกวน|อยากทราบ|ทราบ|สวัสดี|แอดมิน|แอด|ที่ไหนบ้าง|ที่ไหน|ที่|คลัง|สต๊อก|อุบล|สุรินทร์|ร้อยเอ็ด|มีของ|มีสินค้า|มีสีอะไรบ้าง|มีสีอะไร|มีสีไหน|สีอะไรบ้าง|สีอะไร|สีไหนบ้าง|สีไหน|กี่สี|มีบ้างไหม|มีไหม|มีมั้ย|มีมั๊ย|มีป่าว|มี|ของ|ไหม|มั้ย|บ้าง|อยู่|ยัง|ตอนนี้|รุ่น|ความจุ|ครับผม|ครับ|คับ|ค่ะ|คะ|จ้า|นะ/g;

// ถามว่ามีของไหมโดยระบุรุ่นชัด → โค้ดตอบเอง (คลังก่อน ไม่มีจึงดูสาขา)
// มีคำอื่นปน/ไม่พบ → ให้ AI ตามเดิม
export function stockAnswer(
  data: BotData,
  text: string,
  area?: string,
): { reply: string; product: string } | undefined {
  // "ชื่อรุ่น ST" นับเป็นการถามสต๊อกแม้ไม่มีคำถาม
  if (!(ASKS_STOCK.test(text) || HAS_ST.test(text)) || OTHER_TOPIC.test(text)) return undefined;
  const cleaned = text
    .replace(/แรม/g, " ram ")
    .replace(/รอม/g, " rom ")
    .replace(new RegExp(THAI_COLOR.source, "g"), " ")
    .replace(FILLER, " ")
    .replace(ST_WORD, " ")
    .replace(/สี(?!\s*[ก-๙])|สี(?=\s*$)/g, " ") // "มีสี Deep Blue" → เหลือชื่อสีอังกฤษ
    .replace(/[?!.,:]+(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || /[ก-๙]/.test(cleaned) || !/\d|iphone|ipad/i.test(cleaned)) return undefined;
  const stock = area ? (data.warehouses?.[area] ?? []) : data.warehouseStock;
  // "iphone 17 256" ไม่มีหน่วย
  const query = cleaned.replace(/(\S)\s+(64|128|256|512)(?=\s|$)/, "$1 $2GB");
  const reply = composeStock(
    data,
    modelNames(stock, query),
    modelNames(branchNames(data), query),
    wantedColor(text, query),
    area,
  );
  return reply ? { reply, product: cleaned } : undefined;
}
