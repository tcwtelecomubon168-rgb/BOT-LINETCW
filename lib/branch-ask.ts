// "รุ่น X ที่สาขามีไหม" → โค้ดตอบเองเป็นการ์ดให้กดเลือกสาขา (เดิมส่งให้ AI ซึ่งบางครั้งเงียบ)
// ข้อความต้องตรงรูปแบบที่ lib/cut-card.ts อ่านเป็นการ์ด
import { mentionedBranches } from "./cut-branch";
import { byWifi, variantAskReply, withoutT } from "./cut-variant";
import type { BotData } from "./data";
import { CUT } from "./kantharalak";
import { branchNames, composeStock, hasColor, modelNames, wantedColor } from "./stock-location";
import { branchQty, st, ST_WORD } from "./stock-qty";

const BRANCH_WORD = /สาขา|หน้าร้าน|lotus|โลตัส|big\s?c|บิ๊กซี|บิกซี|central|เซ็นทรัล|เซนทรัล/i;
const ASKS = /มีของ|มีสินค้า|มีสต๊อก|มีไหม|มีมั้ย|มีมั๊ย|มีป่าว|มีบ้าง|สาขาไหน|ไหนมี|มีสี|สีอะไร|สีไหน/;
const OTHER_TOPIC = /ตัดสด|เบิก|สั่ง|โอน|บัญชี|ผ่อน|ราคา|เท่าไ|โปร(?!แม)/;
const FILLER =
  /สอบถาม|รบกวน|อยากทราบ|ทราบ|สวัสดี|แอดมิน|แอด|หน้าร้าน|สาขาไหน|สาขา|ไหน|ที่|สต๊อก|มีของ|มีสินค้า|มีสีอะไร|สีอะไร|สีไหน|มีสี|มีบ้าง|มีไหม|มีมั้ย|มีมั๊ย|มีป่าว|มี|ของ|ไหม|มั้ย|บ้าง|อยู่|ยัง|ตอนนี้|รุ่น|ความจุ|ครับผม|ครับ|คับ|ค่ะ|คะ|จ้า|นะ/g;
const SHOP_WORD = /lotus|โลตัส|big\s?c|บิ๊กซี|บิกซี|central|เซ็นทรัล|เซนทรัล|kiosk|shop/gi;
const COLOR = /สี?\s*(?:น้ำเงิน|น้ำตาล|ดำ|ขาว|ฟ้า|ม่วง|เขียว|ชมพู|ทอง|เงิน|เทา|ส้ม|แดง|เหลือง|ครีม|กรม)/g;

// ตอบไม่ได้ (ไม่ได้ถามเรื่องสาขา / ไม่พบรุ่น / มีคำอื่นปน) = undefined
export function branchStockAnswer(
  data: BotData,
  text: string,
): { reply: string; product: string } | undefined {
  if (!BRANCH_WORD.test(text) || !ASKS.test(text) || OTHER_TOPIC.test(text) || CUT.test(text)) {
    return undefined;
  }
  const named = mentionedBranches(text, Array.from(new Set(data.branchStock.map((b) => b[0]))));
  // ชื่อพื้นที่ของสาขาที่ลูกค้าเอ่ย ต้องเอาออกก่อนอ่านชื่อรุ่น
  const places = named
    .map((b) => b.replace(/สาขา/g, "").match(/[ก-๙]+/)?.[0])
    .filter((p): p is string => !!p);
  let cleaned = places.reduce((t, p) => t.split(p).join(" "), text);
  cleaned = cleaned
    .replace(/แรม/g, " ram ")
    .replace(/รอม/g, " rom ")
    .replace(COLOR, " ")
    .replace(SHOP_WORD, " ")
    .replace(FILLER, " ")
    .replace(ST_WORD, " ")
    .replace(/[?!.,:]+(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned || /[ก-๙]/.test(cleaned) || !/\d|iphone|ipad/i.test(cleaned)) return undefined;

  const query = cleaned.replace(/(\S)\s+(64|128|256|512)(?=\s|$)/, "$1 $2GB");
  let found = modelNames(branchNames(data), query);
  if (/wi-?fi/i.test(query)) found = byWifi(found, query);
  if (!found.length) return undefined;

  const wanted = wantedColor(text, query);
  const colored = wanted ? found.filter((n) => hasColor(n, wanted)) : found;
  // สีที่ถามไม่มีที่สาขาใดเลย → บอกว่าไม่มี และสีที่มี
  if (!colored.length) {
    const missing = composeStock(data, [], found, wanted);
    return missing ? { reply: missing, product: cleaned } : undefined;
  }

  const rows = data.branchStock.map(
    ([branch, name, qty]): [string, string, number?] => [branch, withoutT(name), qty],
  );
  const options = Array.from(new Set(colored.map(withoutT)));
  // มีหลายแบบ → ให้เลือกก่อน (กฎร้าน: ไม่เลือกสี/ความจุแทนลูกค้า)
  if (options.length > 1) return { reply: variantAskReply(options), product: cleaned };

  const product = options[0];
  const have = Array.from(new Set(rows.filter((x) => x[1] === product).map((x) => x[0])));
  const here = named.filter((b) => have.includes(b));
  const head =
    named.length && !here.length
      ? `สาขา ${named.join(", ")} ตอนนี้ไม่มี ${product} ค่ะ\nมีที่สาขา`
      : `${product} มีที่สาขา`;
  const list = (here.length ? here : have).map((b) => `- ${b}${st(branchQty(rows, b, product))}`).join("\n");
  return { reply: `${head}\n${list}\nคุณลูกค้าต้องการตัดจากสาขาไหนคะ`, product: cleaned };
}
