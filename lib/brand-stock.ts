// สต๊อกแยกตามยี่ห้อ
//  - "ขอสต๊อก OPPO" / "มี OPPO รุ่นไหนบ้าง" → รุ่นและสีที่มีของในคลังบริษัท (ไม่บอกจำนวน)
//  - "ขอสต๊อก ไทเกอร์ OPPO" → สต๊อกร้านตัวแทนเฉพาะยี่ห้อนั้น
import type { messagingApi } from "@line/bot-sdk";
import { brandPaint } from "./brand-color";
import { chunk, flexPages } from "./card-pages";
import { groupStock } from "./shop-card";

export type StockBrand = { label: string; said: RegExp; product: RegExp };

const brand = (label: string, said: string, product: RegExp): StockBrand => ({
  label,
  // คำอังกฤษต้องเป็นคำเต็ม (กัน "mi" ใน "mini")
  said: new RegExp(`(?<![a-z])(?:${said})(?![a-z])`, "i"),
  product,
});

const BRANDS: StockBrand[] = [
  brand("iPhone", "iphone|ไอ\\s?โฟ[นล]", /^(?:apple\s+)?iphone/i),
  brand("iPad", "ipad|ไอ\\s?แพด", /^(?:apple\s+)?ipad/i),
  brand("Apple", "apple|แอปเปิ[้]?ล", /^(?:apple|iphone|ipad)/i),
  brand("Samsung", "samsung|ซัมซุ[่]?ง", /^(?:samsung|galaxy)/i),
  brand("OPPO", "oppo|ออปโป[้]?", /^oppo/i),
  brand("vivo", "vivo|วีโว[่]?", /^(?:vivo|iqoo)/i),
  brand("realme", "realme|เรียลมี[่]?", /^realme/i),
  brand("HONOR", "honor|ฮอนเนอร์|ออเนอร์", /^honor/i),
  brand("REDMI", "redmi|เรดมี[่]?", /^redmi/i),
  brand("POCO", "poco|โพโค", /^poco/i),
  brand("Mi", "xiaomi|mi|เสี[่]?ยวหมี[่]?", /^(?:xiaomi|redmi|poco)/i),
  brand("Infinix", "infinix|อินฟินิกซ์", /^infinix/i),
  brand("TECNO", "tecno|เทคโน", /^tecno/i),
  brand("ZTE", "zte|nubia", /^(?:zte|nubia)/i),
  brand("NOKIA", "nokia|โนเกีย", /^(?:nokia|hmd)/i),
  brand("WIKO", "wiko|วีโก้", /^wiko/i),
  brand("BENCO", "benco|เบนโก[้]?", /^benco/i),
  brand("TCL", "tcl", /^tcl/i),
  brand("TWZ", "twz", /^twz/i),
  brand("HUAWEI", "huawei|หัวเว่ย", /^huawei/i),
];

// ยี่ห้อเดียวในข้อความ + ข้อความที่เหลือ
function takeBrand(text: string): { brand: StockBrand; rest: string } | undefined {
  const found = BRANDS.filter((b) => b.said.test(text));
  if (found.length !== 1) return undefined;
  return { brand: found[0], rest: text.replace(found[0].said, " ").replace(/\s+/g, " ").trim() };
}

const ASKS_LIST = /สต๊อก|บ้าง|รุ่นไหน|รุ่นอะไร/;
const FILLER =
  /ขอ|ข้อ|เช็ค|เช็ก|ดู|สต๊อก|คลัง|รุ่นไหน|รุ่นอะไร|อะไร|ไหน|รุ่น|มี|บ้าง|ของ|ยี่ห้อ|แบรนด์|ทั้งหมด|ตอนนี้|หน่อย|ด้วย|ครับผม|ครับ|คับ|ค่ะ|คะ|ค่า|จ้า|นะ|อุบล|สุรินทร์|ร้อยเอ็ด|[?!.\s]/g;

// ถามสต๊อกคลังของยี่ห้อ (ไม่มีรุ่นหรือชื่อร้านปน) · ไม่ใช่ = undefined
export function parseBrandStock(text: string): { brand: StockBrand; area?: string } | undefined {
  if (!ASKS_LIST.test(text)) return undefined;
  const found = takeBrand(text);
  if (!found || found.rest.replace(FILLER, "")) return undefined;
  return { brand: found.brand, area: text.match(/อุบล|สุรินทร์|ร้อยเอ็ด/)?.[0] };
}

// "ไทเกอร์ OPPO" → ชื่อร้าน + ยี่ห้อ · ส่วนที่เหลือเป็นชื่อรุ่น (iphone 17) = undefined
export function splitShopBrand(name: string): { shop: string; brand: StockBrand } | undefined {
  const found = takeBrand(name);
  if (!found) return undefined;
  const shop = found.rest.replace(/^(?:เฉพาะ|ยี่ห้อ|แบรนด์)\s*|\s*(?:เฉพาะ|ยี่ห้อ|แบรนด์)$/g, "").trim();
  if (shop.length < 3 || /^[a-z]?\d{1,3}(?![0-9a-z-])|^(?:pro|max|plus|ultra|lite|mini|air|tab|pad|note)(?![a-z])/i.test(shop)) {
    return undefined;
  }
  return { shop, brand: found.brand };
}

export const ofBrand = (items: [string, number][], b: StockBrand) =>
  items.filter(([name]) => b.product.test(name.trim()));

// การ์ดสต๊อกคลัง: รุ่น/ความจุ → สีที่มีของ · ไม่มีเลย = []
export function brandStockCards(names: string[], b: StockBrand, area?: string): messagingApi.FlexMessage[] {
  const models = groupStock(ofBrand(names.map((n): [string, number] => [n, 1]), b));
  if (!models.length) return [];
  const title = `${b.label} ที่มีสินค้า${area ? ` · คลัง${area}` : ""}`;
  const pages = chunk(models);

  const bubbles = pages.map((page, i): messagingApi.FlexBubble => ({
    type: "bubble",
    size: "mega",
    header: {
      type: "box",
      layout: "vertical",
      backgroundColor: "#1B7F3B",
      paddingAll: "14px",
      contents: [
        {
          type: "text",
          text: pages.length > 1 ? `${title} (${i + 1}/${pages.length} เลื่อนข้าง)` : title,
          color: "#FFFFFF",
          weight: "bold",
          size: "lg",
          wrap: true,
        },
      ],
    },
    body: {
      type: "box",
      layout: "vertical",
      paddingAll: "14px",
      contents: page.map((m): messagingApi.FlexComponent => {
        const colors = Array.from(new Set(m.colors.map(([c]) => c).filter(Boolean))).join(" · ");
        return {
          type: "box",
          layout: "vertical",
          margin: "md",
          contents: [
            { type: "text", text: m.model, size: "sm", color: "#222222", weight: "bold", wrap: true },
            ...(colors ? [{ type: "text" as const, text: colors, size: "xs" as const, color: "#888888", wrap: true }] : []),
          ],
        };
      }),
    },
  }));

  return flexPages(title, bubbles)
    .slice(0, 5)
    .map((m) => brandPaint(m, b.label));
}
