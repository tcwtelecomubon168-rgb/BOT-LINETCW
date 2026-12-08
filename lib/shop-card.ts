// สต๊อกร้านแบบการ์ด (Flex): จัดกลุ่มตามยี่ห้อ → รุ่น/ความจุ → สี จำนวน และเลขเครื่อง
import type { messagingApi } from "@line/bot-sdk";
import { brandColor } from "./brand-color";
import { chunk, flexPages, PER_PAGE } from "./card-pages";
import type { Devices } from "./shop-stock";
import { beforeColor } from "./sku-match";

const GREEN = "#1B7F3B";
const MAX_CARDS = 5; // ตอบได้ครั้งละไม่เกิน 5 ข้อความ
const DEVICES_PER_PAGE = 25;

export type ShopModel = { brand: string; model: string; total: number; colors: [string, number, string[]][] };

export function groupStock(items: [string, number][], devices?: Devices): ShopModel[] {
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
    m.colors.push([color, qty, devices?.[name] ?? []]);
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

// รุ่นที่เลขเครื่องเยอะแบ่งเป็นหลายท่อน เพื่อให้ขึ้นหน้าใหม่ได้
type Piece = ShopModel & { devices: number; more: boolean };

function pieces(m: ShopModel): Piece[] {
  const out: Piece[] = [{ ...m, colors: [], devices: 0, more: false }];
  for (const [color, qty, list] of m.colors) {
    let i = 0;
    do {
      let last = out[out.length - 1];
      if (list.length && last.devices >= DEVICES_PER_PAGE) {
        out.push((last = { ...m, colors: [], devices: 0, more: true }));
      }
      const part = list.slice(i, i + DEVICES_PER_PAGE - last.devices);
      last.colors.push([color, qty, part]);
      last.devices += part.length;
      i += part.length;
    } while (i < list.length);
  }
  return out;
}

function paginate(all: Piece[]): Piece[][] {
  const pages: Piece[][] = [];
  let used = 0;
  for (const p of all) {
    const page = pages[pages.length - 1];
    if (!page || page.length >= PER_PAGE || used + p.devices > DEVICES_PER_PAGE) {
      pages.push([p]);
      used = p.devices;
    } else {
      page.push(p);
      used += p.devices;
    }
  }
  return pages;
}

// แตะเลขเครื่องเพื่อคัดลอก
const deviceLine = (id: string): messagingApi.FlexComponent => ({
  type: "text",
  text: id,
  size: "sm",
  color: "#1A5FB4",
  margin: "sm",
  action: { type: "clipboard", label: "คัดลอก", clipboardText: id },
});

const grey = (text: string): messagingApi.FlexComponent => ({
  type: "text",
  text,
  size: "xs",
  color: "#888888",
  wrap: true,
});

function modelRow(m: Piece): messagingApi.FlexComponent {
  const listed = m.colors.some(([, , d]) => d.length);
  // มีสีเดียว จำนวนรวมด้านขวาบอกแล้ว ไม่ต้องซ้ำ
  const label = ([c, q]: Piece["colors"][number]) => (m.total > q ? `${c} ${q}` : c);
  const named = m.colors.filter(([c]) => c);
  const detail = listed
    ? m.colors.flatMap(([c, q, d]) => [...(c ? [grey(label([c, q, d]))] : []), ...d.map(deviceLine)])
    : named.length
      ? [grey(named.map(label).join(" · "))]
      : [];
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
          { type: "text", text: m.more ? `${m.model} (ต่อ)` : m.model, size: "sm", color: "#222222", wrap: true, flex: 5 },
          { type: "text", text: String(m.total), size: "sm", weight: "bold", align: "end", flex: 1 },
        ],
      },
      ...detail,
    ],
  };
}

// คืน [] เมื่อรายการเยอะเกินการ์ดที่ส่งได้ → ผู้เรียกส่งเป็นข้อความแทน
export function shopStockCards(
  shop: string,
  items: [string, number][],
  code?: string,
  devices?: Devices,
): messagingApi.FlexMessage[] {
  const total = items.reduce((n, [, q]) => n + q, 0);
  const pages = paginate(groupStock(items, devices).flatMap(pieces));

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

  const messages = flexPages(`สต๊อกร้าน ${shop} รวม ${total} เครื่อง`, bubbles);
  return messages.length > MAX_CARDS ? [] : messages;
}

// พบหลายร้าน → กดเลือกร้าน (ส่งชื่อเต็มพร้อมรหัส จึงตรงร้านเดียว)
// sameName = ชื่อซ้ำกัน → ให้เลือกด้วยรหัสร้านเป็นตัวหลัก
export function shopPickCard(shops: string[], sameName = false, brand = ""): messagingApi.FlexMessage[] {
  const row = (full: string): messagingApi.FlexComponent => {
    const code = full.match(/^F-([A-Za-z0-9]+)-/)?.[1];
    const name = full.replace(/^F-[A-Za-z0-9]+-/, "");
    const [main, sub] = sameName && code ? [`รหัส F-${code}`, name] : [name, code && `รหัส F-${code}`];
    return {
      type: "box",
      layout: "horizontal",
      backgroundColor: "#E8F3EC",
      cornerRadius: "6px",
      paddingAll: "12px",
      margin: "sm",
      spacing: "sm",
      action: { type: "message", text: `ขอสต๊อก ${full}${brand ? ` ${brand}` : ""}`.slice(0, 300) },
      contents: [
        {
          type: "box",
          layout: "vertical",
          flex: 1,
          contents: [
            { type: "text", text: main, size: "md", color: "#222222", wrap: true, weight: sameName ? "bold" : "regular" },
            ...(sub ? [{ type: "text" as const, text: sub, size: "xs" as const, color: "#888888", wrap: true }] : []),
          ],
        },
        { type: "text", text: "เลือก ›", size: "sm", weight: "bold", color: GREEN, flex: 0, gravity: "center" },
      ],
    };
  };

  const title = sameName ? "มีหลายร้านชื่อนี้ค่ะ เลือกรหัสร้าน" : "พบหลายร้านค่ะ";
  const bubbles = chunk(shops).map((page): messagingApi.FlexBubble => ({
    type: "bubble",
    size: "mega",
    header: {
      type: "box",
      layout: "vertical",
      backgroundColor: GREEN,
      paddingAll: "14px",
      contents: [{ type: "text", text: title, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true }],
    },
    body: { type: "box", layout: "vertical", paddingAll: "14px", contents: page.map(row) },
  }));
  return flexPages(`${title} กดเลือกร้านที่ต้องการดูสต๊อก`, bubbles).slice(0, MAX_CARDS);
}
