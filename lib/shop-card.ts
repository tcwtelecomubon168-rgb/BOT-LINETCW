// สต๊อกร้านแบบการ์ด (Flex): จัดกลุ่มตามยี่ห้อ → รุ่น/ความจุ → สีและจำนวน
import type { messagingApi } from "@line/bot-sdk";
import { beforeColor } from "./sku-match";

const GREEN = "#1B7F3B";
const MAX_BYTES = 24_000; // LINE จำกัดการ์ดละ 30KB
const MAX_CARDS = 5; // ตอบได้ครั้งละไม่เกิน 5 ข้อความ

export type ShopModel = { brand: string; model: string; total: number; colors: [string, number][] };

export function groupStock(items: [string, number][]): ShopModel[] {
  const models = new Map<string, ShopModel>();
  for (const [name, qty] of items) {
    const clean = name.replace(/\s+/g, " ").trim();
    // ไม่มีความจุ (ปุ่มกด) → สีอยู่หลังขนาดจอ เช่น G6 4G 2.4" BLACK
    const head = (beforeColor(clean) ?? clean.match(/^.*?\d(?:\.\d+)?"/)?.[0] ?? clean).trim();
    const color = clean.slice(head.length).replace(/^[\s,)\-]+/, "").trim();
    const brand = head.split(" ")[0].toUpperCase();
    let model = head.slice(brand.length).trim() || head;
    // ตัดชื่อกลางวงเล็บ เช่น "(3+64" → ปิดวงเล็บให้ครบ
    if (model.split("(").length > model.split(")").length) model += ")";
    const key = `${brand}|${model.toLowerCase().replace(/\s+/g, "")}`;
    const m = models.get(key) ?? { brand, model, total: 0, colors: [] };
    m.total += qty;
    m.colors.push([color, qty]);
    models.set(key, m);
  }
  return Array.from(models.values()).sort(
    (a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model, "en", { numeric: true }),
  );
}

const brandBar = (brand: string): messagingApi.FlexComponent => ({
  type: "box",
  layout: "vertical",
  backgroundColor: "#E8F3EC",
  cornerRadius: "4px",
  paddingAll: "6px",
  margin: "lg",
  contents: [{ type: "text", text: brand, weight: "bold", size: "sm", color: GREEN }],
});

function modelRow(m: ShopModel): messagingApi.FlexComponent {
  // มีสีเดียว จำนวนรวมด้านขวาบอกแล้ว ไม่ต้องซ้ำ
  const colors = m.colors
    .filter(([c]) => c)
    .map(([c, q]) => (m.colors.length > 1 ? `${c} ${q}` : c))
    .join(" · ");
  return {
    type: "box",
    layout: "vertical",
    margin: "md",
    contents: [
      {
        type: "box",
        layout: "horizontal",
        spacing: "sm",
        contents: [
          { type: "text", text: m.model, size: "sm", color: "#222222", wrap: true, flex: 5 },
          { type: "text", text: String(m.total), size: "sm", weight: "bold", align: "end", flex: 1 },
        ],
      },
      ...(colors
        ? [{ type: "text" as const, text: colors, size: "xs" as const, color: "#888888", wrap: true }]
        : []),
    ],
  };
}

const bytes = (x: unknown) => Buffer.byteLength(JSON.stringify(x), "utf8");

export function shopStockCards(
  shop: string,
  items: [string, number][],
  code?: string,
): messagingApi.FlexMessage[] {
  const total = items.reduce((n, [, q]) => n + q, 0);
  const pages: messagingApi.FlexComponent[][] = [[]];
  let size = 0;
  let brand = "";
  for (const m of groupStock(items)) {
    const row = modelRow(m);
    const rowSize = bytes(row);
    let page = pages[pages.length - 1];
    if (page.length && size + rowSize > MAX_BYTES) {
      pages.push((page = []));
      size = 0;
      brand = ""; // การ์ดใหม่ขึ้นหัวยี่ห้ออีกครั้ง
    }
    if (m.brand !== brand) {
      brand = m.brand;
      const bar = brandBar(brand);
      page.push(bar);
      size += bytes(bar);
    }
    page.push(row);
    size += rowSize;
  }

  return pages.slice(0, MAX_CARDS).map((contents, i) => {
    const part = pages.length > 1 ? ` (${i + 1}/${pages.length})` : "";
    return {
      type: "flex",
      altText: `สต๊อกร้าน ${shop} รวม ${total} เครื่อง${part}`.slice(0, 400),
      contents: {
        type: "bubble",
        size: "mega",
        header: {
          type: "box",
          layout: "vertical",
          backgroundColor: GREEN,
          paddingAll: "14px",
          contents: [
            { type: "text", text: `สต๊อกร้าน ${shop}`, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true },
            ...(code
              ? [{ type: "text" as const, text: `รหัสร้าน F-${code}`, color: "#FFFFFF", size: "md" as const, margin: "sm" as const }]
              : []),
            { type: "text", text: `รวม ${total} เครื่อง${part}`, color: "#FFFFFF", size: "sm", margin: "sm" },
          ],
        },
        body: { type: "box", layout: "vertical", paddingAll: "14px", contents },
      },
    };
  });
}
