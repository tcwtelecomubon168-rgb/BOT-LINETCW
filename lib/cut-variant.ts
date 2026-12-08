// ตัดของสาขา: ห้ามเลือกสี/ความจุแทนลูกค้า · มีให้เลือกหลายแบบและยังไม่บอก → ถามก่อน
import { brandOf, parseSpec } from "./image-match";
import { beforeColor } from "./sku-match";
import { translateThai } from "./match";
import { ST_WORD } from "./stock-qty";
import { modelNames, wantedColor } from "./stock-location";

export const VARIANT_HEAD = "มีให้เลือกค่ะ";
export const VARIANT_ASK = "คุณลูกค้าต้องการตัดสีไหนคะ";
export const VARIANT_ASK_SPEC = "คุณลูกค้าต้องการตัดความจุไหนคะ";
export const COLOR_PREFIX = "สี ";

// กดเลือกจากการ์ด · ห้ามมีคำว่า "ตัด" เพื่อให้ยังย้อนดูสาขาที่ลูกค้าแจ้งไว้ก่อนหน้าได้
export const variantPickText = (product: string) => `เลือก\n${product}`;

// ตัว T เป็นรหัสภายใน ไม่แสดงให้ลูกค้า และนับเป็นสินค้าเดียวกับตัวที่ไม่มี T
// รวมชื่อที่ต่างกันแค่การพิมพ์ด้วย เช่น "Y05(4+64)" กับ "Y05 (4+64G)"
export const withoutT = (name: string) =>
  name
    .replace(/\s+T(?=\s|\(|$)/, "")
    .replace(/(\S)\(/g, "$1 (")
    .replace(/\((\d+\+\d+)\)/g, "($1G)");

const head = (name: string) => beforeColor(name) ?? name;
export const colorPart = (name: string) =>
  name.slice(head(name).length).replace(/^[\s)\]_-]+/, "").trim();
// brandOf รับเฉพาะคำยี่ห้อ (ส่งชื่อเต็มจะได้ชื่อเต็มกลับมา)
const brandWord = (name: string) => brandOf(name.trim().split(/[\s(]/)[0]);
const modelKey = (name: string) => `${brandWord(name)}|${parseSpec(head(name)).key}`;
// ความจุแบบมีวงเล็บ เช่น "Y05 (4+128G" → ปิดวงเล็บให้ครบ
const headTitle = (name: string) => {
  const h = head(name).trim();
  return h.split("(").length > h.split(")").length ? `${h})` : h;
};
const norm = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

// รุ่นเดียวกันทุกความจุและสี
export const sameModel = (names: string[], product: string) =>
  beforeColor(product) ? names.filter((n) => modelKey(n) === modelKey(product)) : [product];

// รุ่นที่ลูกค้าพิมพ์ในคำขอตัดของ → ชื่อสินค้าในสต๊อกที่ตรงรุ่น (ไม่ต้องพึ่ง AI) · บอกไม่ได้ = []
export function namesFromText(names: string[], text: string): string[] {
  const colorWords = new Set(names.flatMap((n) => colorPart(n).toLowerCase().match(/[a-z]{3,}/g) ?? []));
  const query = translateThai(text.replace(/(?:จำนวน\s*)?\d+\s*เครื่อง|จำนวน\s*\d+/g, " "))
    .replace(ST_WORD, " ")
    .replace(/แรม/g, " ram ")
    .replace(/รอม/g, " rom ")
    .replace(/[ก-๙]+/g, " ")
    .replace(/(?<![a-z])(?:big\s*c|lotus|central|kiosk|shop|event|s43)(?![a-z])/g, " ")
    .replace(/[a-z]{3,}/g, (w) => (colorWords.has(w) ? " " : w))
    .replace(/[?!.,:()]+(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    // "iphone 17 256" ไม่มีหน่วย
    .replace(/(\S)\s+(64|128|256|512)(?=\s|$)/, "$1 $2gb");
  if (!/\d/.test(query)) return [];
  const found = modelNames(names, query);
  // พิมพ์แค่ "17 pro max" = iPhone
  return found.length || !/^1\d(?!\d)/.test(query) ? found : modelNames(names, `iphone ${query}`);
}

// ความจุที่ลูกค้าพิมพ์ เช่น 256 · 256GB · 1TB · 8/256
function byCapacity(options: string[], message: string): string[] {
  const t = message.toLowerCase();
  const pair = t.match(/(?<!\d)(\d{1,2})\s*[/+]\s*(64|128|256|512)(?!\d)/);
  const tb = t.match(/(?<!\d)([12])\s*tb/);
  const single = t.match(/(?<!\d)(32|64|128|256|512|1024)(?!\d)/);
  const storage = pair ? Number(pair[2]) : tb ? Number(tb[1]) * 1024 : single ? Number(single[1]) : 0;
  if (!storage) return [];
  return options.filter((n) => {
    const s = parseSpec(head(n));
    return s.storage === storage && (!pair || !s.ram || s.ram === Number(pair[1]));
  });
}

// สีที่ลูกค้าพิมพ์ (อังกฤษหรือไทย) · พิมพ์ชื่อสีเต็มได้ก่อน เช่น Deep Blue ไม่ปนกับ Blue
function byColor(options: string[], message: string): string[] {
  const t = norm(message);
  const colored = options.filter((n) => colorPart(n));
  const named = colored.filter((n) => t.includes(norm(colorPart(n))));
  if (named.length) {
    const longest = Math.max(...named.map((n) => colorPart(n).length));
    return named.filter((n) => colorPart(n).length === longest);
  }
  // ตอบมาแต่ชื่อสี เช่น "เงินค่ะ"
  const wanted = wantedColor(message) ?? (t.length <= 20 ? wantedColor(`สี${t}`) : undefined);
  const words = new Set(t.match(/[a-z]{3,}/g) ?? []);
  return colored.filter((n) => {
    const color = norm(colorPart(n));
    return (
      !!wanted?.words.some((w) => color.includes(w)) ||
      (color.match(/[a-z]{3,}/g) ?? []).some((w) => words.has(w))
    );
  });
}

export const colorPickText = (color: string, title: string) => `เลือกสี ${color}\n${title}`;
export const COLOR_PICK = /^เลือกสี (.+)\n(.+)$/;

// ลูกค้าบอก Wi-Fi → ไม่เอารุ่นใส่ซิม
const CELLULAR = /(?<![a-z0-9])(?:5g|4g|lte|cellular)(?![a-z0-9])/i;
export function byWifi(options: string[], message: string): string[] {
  return /wi-?fi/i.test(message) ? options.filter((n) => !CELLULAR.test(head(n))) : [];
}

// กรองตามที่ลูกค้าบอก (ข้อความใหม่สุดก่อน) · said = ข้อความของลูกค้าในคำขอนี้
export function narrow(options: string[], said: string[]): string[] {
  let left = options;
  for (const filter of [byWifi, byCapacity, byColor]) {
    for (const message of said) {
      const lines = message.split("\n").map(norm);
      const exact = left.find((n) => lines.includes(norm(n)));
      if (exact) return [exact];
      const found = filter(left, message);
      if (found.length) {
        left = found;
        break;
      }
    }
  }
  return left;
}

// ชื่อรุ่นไม่รวมความจุ: 4/64 · 8+256G · 256GB · 128G · Ram4 Rom64 (4G/5G ไม่ใช่ความจุ)
const modelTitle = (name: string) =>
  head(name)
    .replace(/\s*\(?(?:ram\s*\d|\d+\s*(?:gb|g)?\s*[+/]\s*\d+|\d+\s*(?:gb|tb)|\d{2,}\s*g(?![a-z])).*$/i, "")
    .trim();

// ชื่อสินค้าที่อยู่ใต้หัวข้อนั้น (หัวข้อเป็นชื่อรุ่น อาจรวมความจุ) · ชื่อตรงมาก่อน
// หัวข้ออาจเป็นแค่ส่วนต้นร่วมกัน เช่น รุ่นที่มีทั้ง 4G และ 5G
export function underTitle(names: string[], title: string): string[] {
  const exact = names.filter((n) => [modelTitle(n), headTitle(n)].some((t) => norm(t) === norm(title)));
  const key = modelKey(title);
  const longer = names.filter(
    (n) => !exact.includes(n) && `${norm(n)} `.startsWith(`${norm(title)} `) && modelKey(n) === key,
  );
  return [...exact, ...longer];
}

// ส่วนต้นที่เหมือนกันทุกชื่อ (ตัดทีละคำ)
function commonStart(titles: string[]): string {
  const words = titles.map((t) => t.split(/\s+/));
  let i = 0;
  while (i < words[0].length && words.every((w) => w[i]?.toLowerCase() === words[0][i].toLowerCase())) i++;
  return words[0].slice(0, i).join(" ") || titles[0];
}

// ยังไม่บอกสีและมีหลายสี → ถามสีก่อน · รู้สีแล้วเหลือหลายความจุ → ถามความจุ
export function variantAskReply(options: string[]): string {
  const sameHead = new Set(options.map((n) => norm(head(n)))).size === 1;
  const title = sameHead ? headTitle(options[0]) : commonStart(options.map(modelTitle));
  const colors = new Map<string, string>();
  for (const n of options) if (colorPart(n)) colors.set(norm(colorPart(n)), colorPart(n));
  const askColor = colors.size > 1 || (options.length === 1 && colors.size === 1 && sameHead);
  const lines = askColor
    ? Array.from(colors.values()).map((c) => `${COLOR_PREFIX}${c}`)
    : // เรียงความจุน้อยไปมาก (1TB หลัง 512GB)
      [...options].sort((a, b) => (parseSpec(head(a)).storage ?? 0) - (parseSpec(head(b)).storage ?? 0));
  const ask = askColor ? VARIANT_ASK : VARIANT_ASK_SPEC;
  return `${title} ${VARIANT_HEAD}\n${lines.map((l) => `- ${l}`).join("\n")}\n${ask}`;
}
