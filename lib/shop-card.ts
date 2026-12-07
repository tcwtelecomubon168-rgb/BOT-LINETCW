// สต๊อกร้านแบบการ์ด (Flex): จัดกลุ่มตามยี่ห้อ → รุ่น/ความจุ → สีและจำนวน
import type { messagingApi } from "@line/bot-sdk";
import { brandColor } from "./brand-color";
import { chunk, flexPages } from "./card-pages";
import { beforeColor } from "./sku-match";

const GREEN = "#1B7F3B";
const MAX_CARDS = 5; // ตอบได้ครั้งละไม่เกิน 5 ข้อความ

export type ShopModel = { brand: string; model: string; total: number; colors: [string, number][] };

export function groupStock(items: [string, number][]): ShopModel[] {
  const models = new Map<string, ShopModel>();
  for (const [name, qty] of items) {
    const clean = name.replace(/\s+/g, " ").trim();
    // ไม่มีความจุ (ปุ่มกด) → สีอยู่หลังขนาดจอ เช่น G6 4G 2.4" BLACK
    const head = (beforeColor(clean) ?? clean.match(/^.*?\d(?:\.\d+)?"/)?.[0] ?? clean).trim();
    const color = clean.slice(head.length).replace(/^[\s,)\-]+/, "").trim();
    const first = head.split(" ")[0];
    // REDMI / Xiaomi / POCO รวมอยู่ใต้หัวยี่ห้อ "Mi" · ชื่อรุ่นยังคง REDMI/POCO ไว้ให้รู้ว่ารุ่นไหน
    const isMi = /^(redmi|xiaomi|poco)$/i.test(first);
    const brand = isMi ? "Mi" : first.toUpperCase();
    let model = (isMi && !/^xiaomi$/i.test(first) ? head : head.slice(first.length).trim()) || head;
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

// แถบหัวยี่ห้อใช้สีของยี่ห้อ (หัวการ์ดยังเป็นสีร้าน) · ยี่ห้อนอกรายการ = เขียวอ่อน
const brandBar = (brand: string): messagingApi.FlexComponent => {
  const color = brandColor(brand);
  return {
    type: "box",
    layout: "vertical",
    backgroundColor: color?.bg ?? "#E8F3EC",
    cornerRadius: "4px",
    paddingAll: "6px",
    margin: "lg",
    contents: [{ type: "text", text: brand, weight: "bold", size: "sm", color: color?.text ?? GREEN }],
  };
};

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

export function shopStockCards(
  shop: string,
  items: [string, number][],
  code?: string,
): messagingApi.FlexMessage[] {
  const total = items.reduce((n, [, q]) => n + q, 0);
  const pages = chunk(groupStock(items));

  const bubbles = pages.map((models, i): messagingApi.FlexBubble => {
    const part = pages.length > 1 ? ` · หน้า ${i + 1}/${pages.length}` : "";
    const contents: messagingApi.FlexComponent[] = [];
    let brand = ""; // หน้าใหม่ขึ้นหัวยี่ห้ออีกครั้ง
    for (const m of models) {
      if (m.brand !== brand) contents.push(brandBar((brand = m.brand)));
      contents.push(modelRow(m));
    }
    return {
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
    };
  });

  return flexPages(`สต๊อกร้าน ${shop} รวม ${total} เครื่อง`, bubbles).slice(0, MAX_CARDS);
}

// พบหลายร้าน → กดเลือกร้าน (ส่งชื่อเต็มพร้อมรหัส จึงตรงร้านเดียว)
export function shopPickCard(shops: string[]): messagingApi.FlexMessage {
  const rows = shops.slice(0, 10).map((full): messagingApi.FlexComponent => {
    const code = full.match(/^F-([A-Za-z0-9]+)-/)?.[1];
    return {
      type: "box",
      layout: "horizontal",
      backgroundColor: "#E8F3EC",
      cornerRadius: "6px",
      paddingAll: "12px",
      margin: "sm",
      spacing: "sm",
      action: { type: "message", text: `ขอสต๊อก ${full}`.slice(0, 300) },
      contents: [
        {
          type: "box",
          layout: "vertical",
          flex: 1,
          contents: [
            { type: "text", text: full.replace(/^F-[A-Za-z0-9]+-/, ""), size: "md", color: "#222222", wrap: true },
            ...(code ? [{ type: "text" as const, text: `รหัส F-${code}`, size: "xs" as const, color: "#888888" }] : []),
          ],
        },
        { type: "text", text: "เลือก ›", size: "sm", weight: "bold", color: GREEN, flex: 0, gravity: "center" },
      ],
    };
  });
  return {
    type: "flex",
    altText: "พบหลายร้านค่ะ กดเลือกร้านที่ต้องการดูสต๊อก",
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "14px",
        contents: [{ type: "text", text: "พบหลายร้านค่ะ", color: "#FFFFFF", weight: "bold", size: "lg" }],
      },
      body: { type: "box", layout: "vertical", paddingAll: "14px", contents: rows },
    },
  };
}
