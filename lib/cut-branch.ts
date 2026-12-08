// ตัดของสาขา: AI มีหน้าที่แค่ระบุสินค้า · "สาขาไหนมีของ" โค้ดตรวจจากชีทและเขียนคำตอบเอง
import { CUT_BRANCH_REPLY } from "./constants";
import {
  COLOR_PICK,
  COLOR_PREFIX,
  colorPart,
  namesFromText,
  narrow,
  sameModel,
  underTitle,
  VARIANT_HEAD,
  variantAskReply,
  variantPickText,
  withoutT,
} from "./cut-variant";
import { modelNames } from "./stock-location";
import { branchQty, st } from "./stock-qty";
import type { GeminiResult } from "./gemini";
import type { HistoryItem } from "./history";
import { CUT, ZONE_ASK_REPLY, ZONE_BRANCHES, zoneAnswer, chosenZone } from "./kantharalak";

type Row = [string, string, number?]; // [สาขา, ชื่อสินค้า, จำนวน]

const plainRows = (rows: Row[]): Row[] => rows.map(([branch, name, qty]) => [branch, withoutT(name), qty]);

const ONLY_ONE_ASK = "คุณลูกค้าต้องการตัดจากสาขานี้ไหมคะ";
export const SPEC_ASK_REPLY = "รบกวนคุณลูกค้าแจ้งรุ่น ความจุ และสีที่ต้องการตัดอีกครั้งนะคะ";

const normName = (s: string) => s.toLowerCase().replace(/[^a-z0-9ก-๙+]/g, "");
// ตัดการันต์ (ลักษ์ / ลักษณ์ ให้เท่ากัน) และช่องว่าง
const normThai = (s: string) => s.toLowerCase().replace(/ณ?์/g, "").replace(/\s+/g, "");

const CHAINS: [RegExp, RegExp][] = [
  [/bigc|บิ๊กซี|บิกซี/, /bigc/i],
  [/lotus|โลตัส/, /lotus/i],
  [/central|เซ็นทรัล|เซนทรัล/, /central/i],
];

// สาขาที่ข้อความเอ่ยถึง (ชื่อพื้นที่ ± ชื่อห้าง)
export function mentionedBranches(text: string, branches: string[]): string[] {
  const t = normThai(text);
  const chains = CHAINS.filter(([inText]) => inText.test(t)).map(([, inName]) => inName);
  const inChain = (b: string) => !chains.length || chains.some((re) => re.test(b));

  let found = branches.filter((b) => {
    const place = normThai(b.replace(/สาขา/g, "")).match(/[ก-๙]+/)?.[0];
    return !!place && t.includes(place.slice(0, 6)) && inChain(b);
  });
  // บอกแค่ชื่อห้าง เช่น Central
  if (!found.length && /central|เซ็นทรัล|เซนทรัล/.test(t)) {
    found = branches.filter((b) => /central/i.test(b));
  }
  for (const word of ["kiosk", "shop"]) {
    const narrowed = found.filter((b) => b.toLowerCase().includes(word));
    if (t.includes(word) && narrowed.length) found = narrowed;
  }
  return found;
}

// ข้อความของลูกค้าในคำขอตัดของนี้ (ใหม่สุดก่อน)
function saidInRequest(text: string, history: HistoryItem[]): string[] {
  const said: string[] = [];
  const all: HistoryItem[] = [...history, { role: "user", text }];
  for (let i = all.length - 1; i >= 0; i--) {
    if (all[i].role !== "user") continue;
    said.push(all[i].text);
    if (CUT.test(all[i].text)) break;
  }
  return said;
}

// กดเลือกสี/ความจุจากการ์ด หรือพิมพ์ตอบหลังบอทถาม · undefined = ให้เข้าขั้นตอนปกติ
export function variantReply(
  text: string,
  history: HistoryItem[],
  rows: Row[],
): GeminiResult | undefined {
  const names = Array.from(new Set(plainRows(rows).map((x) => x[1])));
  let product = names.find((n) => text === variantPickText(n));
  const tapped = text.match(COLOR_PICK);
  if (tapped) {
    product = underTitle(names, tapped[2]).find(
      (n) => colorPart(n).toLowerCase() === tapped[1].toLowerCase(),
    );
    if (!product) return undefined;
  }
  if (!product) {
    const lastAdmin = [...history].reverse().find((h) => h.role === "admin")?.text ?? "";
    if (!lastAdmin.includes(`${VARIANT_HEAD}\n- `) || text.length > 40) return undefined;
    // รายการเป็นชื่อสินค้าเต็ม หรือเป็นชื่อสีใต้หัวข้อรุ่น
    const listed = (line: string) => lastAdmin.includes(`\n- ${line}\n`);
    const colored = underTitle(names, lastAdmin.split(` ${VARIANT_HEAD}`)[0]).filter((n) =>
      listed(`${COLOR_PREFIX}${colorPart(n)}`),
    );
    const options = colored.length ? colored : names.filter(listed);
    const left = narrow(options, [text]);
    if (!left.length || left.length === options.length) return undefined;
    product = left[0];
  }
  const r: GeminiResult = { intent: "cut_branch", product, reply: "" };
  return verifyCutBranch(r, text, history, rows);
}

// สาขาที่ลูกค้าระบุสำหรับคำขอนี้ · ย้อนดูได้ไม่เกินข้อความที่เริ่มคำขอตัดของ
function namedByCustomer(text: string, history: HistoryItem[], branches: string[]): string[] {
  if (/สาขาไหน|สาขาอะไร|สาขาใด|ที่ไหน/.test(text)) return [];
  const all: HistoryItem[] = [...history, { role: "user", text }];
  for (let i = all.length - 1; i >= 0; i--) {
    if (all[i].role !== "user") continue;
    const msg = all[i].text;
    const prevAdmin = all.slice(0, i).reverse().find((h) => h.role === "admin")?.text;
    const answer = prevAdmin === ZONE_ASK_REPLY ? zoneAnswer(msg) : undefined;
    if (answer) return [ZONE_BRANCHES[answer]];
    let found = mentionedBranches(msg, branches);
    if (found.length) {
      const zone = chosenZone(text, history);
      const other = zone && ZONE_BRANCHES[zone === "event" ? "inside" : "event"];
      if (other) found = found.filter((b) => b !== other);
      return found;
    }
    if (CUT.test(msg)) break;
  }
  return [];
}

// ตัดของสาขาต้องแจ้งครบทุกสาขาที่มีของ · บรรทัดละสาขา
const list = (branches: string[], rows: Row[], product: string) =>
  branches.map((b) => `- ${b}${st(branchQty(rows, b, product))}`).join("\n");

// ลูกค้าตอบรับหลังบอทเสนอสาขาเดียว (AI อาจมองว่าเป็นแค่การตอบรับแล้วเงียบ จึงตรวจเอง)
function acceptedOffer(text: string, history: HistoryItem[], rows: Row[]) {
  const lastAdmin = [...history].reverse().find((h) => h.role === "admin")?.text ?? "";
  if (!lastAdmin.includes(ONLY_ONE_ASK) || /ไม่/.test(text)) return undefined;
  if (!/^\s*(ใช่|ได้|เอา|ตกลง|โอเค|ok)/i.test(text)) return undefined;
  const found = rows.find(
    ([branch, product]) =>
      lastAdmin.startsWith(`${product} จากสาขา`) &&
      lastAdmin.includes(`เฉพาะสาขา ${branch} ค่ะ`),
  );
  return found && { branch: found[0], product: found[1] };
}

// กดเลือกสาขาจากการ์ด: ข้อความมีทั้งสาขาและสินค้า จึงไม่ต้องใช้ประวัติแชทหรือ AI
export const branchPickText = (branch: string, product: string) =>
  `ตัดของสาขา ${branch}\n${product}`;

const PICK = /^ตัดของสาขา (.+)\n(.+)$/;

// undefined = ไม่ใช่ข้อความจากการ์ด หรือไม่มีสาขาใดมีของแล้ว (ให้เข้าขั้นตอนปกติ)
export function pickedBranchReply(text: string, stock: Row[]): GeminiResult | undefined {
  const rows = plainRows(stock);
  const m = text.match(PICK);
  if (!m) return undefined;
  const [, branch, product] = m;
  const have = Array.from(new Set(rows.filter((x) => x[1] === product).map((x) => x[0])));
  if (!have.length) return undefined;
  const base = { intent: "cut_branch" as const, product, branch };
  if (have.includes(branch)) return { ...base, reply: CUT_BRANCH_REPLY, inStock: true };
  return {
    ...base,
    reply: `สาขา ${branch} ตอนนี้ไม่มี ${product} ค่ะ\nมีที่สาขา\n${list(have, rows, product)}\nคุณลูกค้าต้องการตัดจากสาขาไหนคะ`,
    inStock: false,
  };
}

// ข้อความขอตัดของที่บอกรุ่นชัดและมีที่สาขา → โค้ดตอบเอง ไม่ผ่าน AI · undefined = ให้ AI ตามเดิม
export function cutRequest(text: string, history: HistoryItem[], stock: Row[]): GeminiResult | undefined {
  if (!CUT.test(text)) return undefined;
  const names = Array.from(new Set(plainRows(stock).map((x) => x[1])));
  const product = namesFromText(names, text)[0];
  if (!product) return undefined;
  return verifyCutBranch({ intent: "cut_branch", product: "", reply: "" }, text, history, stock);
}

export function verifyCutBranch(
  r: GeminiResult,
  text: string,
  history: HistoryItem[],
  stock: Row[],
): GeminiResult {
  const rows = plainRows(stock);
  const accepted = r.errorReason ? undefined : acceptedOffer(text, history, rows);
  if (accepted) {
    return { ...r, ...accepted, intent: "cut_branch", reply: CUT_BRANCH_REPLY, inStock: true };
  }

  const cutTalk = CUT.test(text) || history.some((h) => h.role === "user" && CUT.test(h.text));
  const talksBranch = /สาขา|lotus|bigc|central/i.test(r.reply);
  const relevant =
    r.intent === "cut_branch" ||
    (cutTalk && talksBranch && (r.intent === "product_ask" || r.intent === "stock"));
  if (!relevant) return r;

  // หาชื่อสินค้าที่ตรงทั้งชื่อ (รวมสี) · ถ้า AI ไม่ใส่ product ให้หาจากคำตอบ
  const names = Array.from(new Set(rows.map((x) => x[1])));
  let product = names.find((n) => normName(n) === normName(withoutT(r.product ?? "")));
  if (!product) {
    const inReply = names.filter((n) => normName(r.reply).includes(normName(n)));
    if (inReply.length === 1) product = inReply[0];
  }

  // AI ใส่แค่รุ่น (ไม่ครบสี/ความจุ) → ยึดรุ่นไว้ แล้วถามส่วนที่ขาดด้านล่าง
  if (!product && r.product) product = modelNames(names, withoutT(r.product))[0];
  // AI ไม่ใส่สินค้า → หารุ่นจากข้อความที่ลูกค้าพิมพ์เอง
  for (const message of saidInRequest(text, history)) {
    if (product) break;
    product = namesFromText(names, message)[0];
  }

  if (!product) {
    // ตรวจไม่ได้ → ห้ามปล่อยคำตอบที่อ้างชื่อสาขา หรือยืนยันว่ามีของ
    if (!talksBranch && r.inStock !== true) return r;
    console.warn(JSON.stringify({ note: "cut_branch unverified", product: r.product }));
    return { ...r, intent: "product_ask", reply: SPEC_ASK_REPLY, inStock: undefined, branch: undefined };
  }

  const allBranches = Array.from(new Set(rows.map((x) => x[0])));
  const named = namedByCustomer(text, history, allBranches);

  // AI อาจเลือกสี/ความจุให้เอง → ยึดตามที่ลูกค้าพิมพ์เท่านั้น
  let options = narrow(sameModel(names, product), saidInRequest(text, history));
  if (options.length > 1) {
    // แจ้งสาขาแล้ว → ให้เลือกเฉพาะแบบที่สาขานั้นมี (เหลือแบบเดียวก็ยังต้องให้ลูกค้ากดเอง)
    const atNamed = options.filter((n) => rows.some((x) => x[1] === n && named.includes(x[0])));
    return {
      ...r,
      intent: "product_ask",
      reply: variantAskReply(atNamed.length ? atNamed : options),
      product: undefined,
      inStock: undefined,
      branch: undefined,
    };
  }
  product = options[0] ?? product;

  const have = Array.from(new Set(rows.filter((x) => x[1] === product).map((x) => x[0])));
  const base = { ...r, intent: "cut_branch", product, inStock: undefined, branch: undefined };
  const confirm = (branch: string) => ({ ...base, reply: CUT_BRANCH_REPLY, inStock: true, branch });

  if (!named.length) {
    return { ...base, reply: `${product} มีที่สาขา\n${list(have, rows, product)}\nคุณลูกค้าต้องการตัดจากสาขาไหนคะ` };
  }
  const match = named.filter((b) => have.includes(b));
  if (!match.length) {
    return {
      ...base,
      reply: `สาขา ${named.join(", ")} ตอนนี้ไม่มี ${product} ค่ะ\nมีที่สาขา\n${list(have, rows, product)}\nคุณลูกค้าต้องการตัดจากสาขาไหนคะ`,
      inStock: false,
      branch: named[0],
    };
  }
  if (named.length === 1) return confirm(match[0]);
  if (match.length === 1) {
    return {
      ...base,
      reply: `${product} จากสาขาที่คุณลูกค้าแจ้ง มีเฉพาะสาขา ${match[0]} ค่ะ\n${ONLY_ONE_ASK}`,
    };
  }
  return { ...base, reply: `${product} มีที่สาขา\n${list(match, rows, product)}\nคุณลูกค้าต้องการตัดจากสาขาไหนคะ` };
}
