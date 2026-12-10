// คำตอบที่เป็นรายการ (สต๊อก · IMEI/Serial · ราคาแท็บเล็ต) → การ์ด · รายการเกิน 10 แบ่งหน้าเลื่อนข้าง
// อ่านจากข้อความคำตอบ (ประวัติแชทยังเก็บเป็นข้อความเดิม) · ไม่ตรงรูปแบบ = undefined (ส่งข้อความ)
import type { messagingApi } from "@line/bot-sdk";
import { brandPaint } from "./brand-color";
import { flexPages, PER_PAGE } from "./card-pages";
import { cashPriceCard } from "./price-card";

type Component = messagingApi.FlexComponent;
// item = นับเป็น 1 รายการของหน้า · head = หัวข้อที่ต้องอยู่หน้าเดียวกับรายการถัดไป
type Block = { kind: "item" | "head" | "text"; view: Component };

const GREEN = "#1B7F3B";
const LIGHT = "#E8F3EC";

const text = (
  value: string,
  style: Partial<messagingApi.FlexText> = {},
): messagingApi.FlexText => ({ type: "text", text: value, size: "sm", color: "#222222", wrap: true, ...style });

const box = (contents: Component[], extra: Partial<messagingApi.FlexBox> = {}): messagingApi.FlexBox => ({
  type: "box",
  layout: "vertical",
  backgroundColor: LIGHT,
  cornerRadius: "6px",
  paddingAll: "10px",
  margin: "sm",
  contents,
  ...extra,
});

function pages(title: string, alt: string, blocks: Block[], footer?: string): messagingApi.FlexMessage {
  const groups: Block[][] = [[]];
  let count = 0;
  blocks.forEach((block, i) => {
    const page = groups[groups.length - 1];
    const starts = block.kind === "item" || (block.kind === "head" && blocks[i + 1] !== undefined);
    if (count >= PER_PAGE && starts) {
      groups.push([block]);
      count = 0;
    } else page.push(block);
    if (block.kind === "item") count++;
  });

  const bubbles = groups.map((group, i): messagingApi.FlexBubble => {
    const part = groups.length > 1 ? ` (${i + 1}/${groups.length} เลื่อนข้าง)` : "";
    return {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "14px",
        contents: [text(`${title}${part}`, { color: "#FFFFFF", weight: "bold", size: "lg" })],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "14px",
        contents: [
          ...group.map((b) => b.view),
          ...(footer
            ? [{ type: "separator" as const, margin: "lg" as const }, text(footer, { weight: "bold", margin: "md" })]
            : []),
        ],
      },
    };
  });
  return flexPages(alt, bubbles)[0];
}

/* ---------------- สต๊อก (มีของไหม / มีสีอะไร / จากรูป) ---------------- */
const STOCK = /(^|\n)(สต๊อก[ก-๙]+: |สินค้าอยู่ที่หน้าสาขา|สีที่มีในคลัง)/;

function stockCard(reply: string): messagingApi.FlexMessage | undefined {
  const fromImage = reply.startsWith("จากรูป: ");
  const body = reply.replace(/^จากรูป: /, "").replace(/\s*😊\s*$/, "");
  if (!STOCK.test(body)) return undefined;

  const blocks = body.split("\n").filter((l) => l.trim()).map((line): Block => {
    const product = line.match(/^(.+) มีสินค้าค่ะ$/);
    if (product) return { kind: "head", view: text(product[1], { weight: "bold", size: "md", margin: "lg" }) };

    const area = line.match(/^(สต๊อก[ก-๙]+): (.+)$/);
    if (area) {
      return { kind: "item", view: box([text(area[1], { weight: "bold", color: GREEN }), text(area[2])]) };
    }
    const branch = line.match(/^- (.+?)(?:: (.+))?$/);
    if (branch) {
      return {
        kind: "item",
        view: box([text(branch[1], { weight: "bold" }), ...(branch[2] ? [text(branch[2], { color: "#555555" })] : [])]),
      };
    }
    if (/^สี.* ไม่มี(?:ในคลัง|ในสต๊อก[ก-๙]+)?ค่ะ$/.test(line)) return { kind: "text", view: text(line, { color: "#C62828" }) };
    if (line === "สินค้าอยู่ที่หน้าสาขา") return { kind: "head", view: text(line, { color: "#888888", margin: "sm" }) };
    return { kind: "head", view: text(line, { weight: "bold", margin: "lg" }) };
  });

  // สีที่ถามไม่มีเลย → หัวการ์ดไม่ใช้ "มีสินค้าค่ะ"
  const noColor = /^สี.* ไม่มี(?:ในสต๊อก[ก-๙]+)?ค่ะ$/.test(body.split("\n")[0]);
  const card = pages(fromImage ? "สต๊อกจากรูป" : noColor ? "สีที่มีสินค้า" : "มีสินค้าค่ะ", reply, blocks);
  // ดูยี่ห้อจากบรรทัดสินค้าเท่านั้น (ข้ามบรรทัดสาขา/สต๊อก)
  return brandPaint(card, body.split("\n").filter((l) => !/^(- |สต๊อก)/.test(l)).join(" "));
}

/* ---------------- ราคาจากเลข IMEI / Serial ---------------- */
const CODE_PRICE = /^จาก (IMEI|Serial): (.+?) ราคาตัดสด ([\d,]+) บาท(?: ราคาปลีก ([\d,]+) บาท)? ค่ะ ?(?:😊)?\n(.+)$/;
const CODE_OPTIONS =
  /^(?:จาก (?:IMEI|Serial) รุ่นนี้มีหลายความจุค่ะ (คุณลูกค้าต้องการความจุไหนคะ)|(รบกวนเลือกความจุจากรายการนี้นะคะ))\n((?:- .+(?:\n|$))+)$/;

// กดแล้วส่ง "ราคาตัดสด <ชื่อรุ่น>" (lib/price-answer.ts ตอบได้แม้ประวัติแชทหาย)
const choice = (label: string, send: string): Component =>
  box(
    [
      text(label, { flex: 1 }),
      text("เลือก ›", { weight: "bold", color: GREEN, flex: 0, gravity: "center", wrap: false }),
    ],
    { layout: "horizontal", spacing: "sm", paddingAll: "12px", action: { type: "message", text: send.slice(0, 300) } },
  );

function codeCard(reply: string): messagingApi.FlexMessage | undefined {
  const price = reply.match(CODE_PRICE);
  if (price) return cashPriceCard(`จาก ${price[1]}`, price[2], price[3], price[5], price[4], "ราคาตัดสด");

  const options = reply.match(CODE_OPTIONS);
  if (!options) return undefined;
  const names = options[3].trim().split("\n").map((l) => l.slice(2));
  const card = pages(
    "เลือกความจุ",
    reply,
    names.map((n): Block => ({ kind: "item", view: choice(n, `ราคาตัดสด ${n}`) })),
    options[1] ?? options[2],
  );
  return brandPaint(card, names.join(" "));
}

/* ---------------- ราคาแท็บเล็ตทั้งหมด ---------------- */
const TABLET_HEAD = "ราคาแท็บเล็ตค่ะ";

const money = (label: string, value: string, color: string): Component => ({
  type: "box",
  layout: "baseline",
  contents: [text(label, { color: "#888888", flex: 0, wrap: false }), text(`${value} บาท`, { color, weight: "bold", align: "end" })],
});

function tabletCard(reply: string): messagingApi.FlexMessage | undefined {
  if (!reply.startsWith(TABLET_HEAD)) return undefined;
  const lines = reply.split("\n").filter((l) => l.trim()).slice(1);
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length; i++) {
    const brand = lines[i].match(/^【(.+)】$/);
    if (brand) {
      blocks.push({ kind: "head", view: box([text(brand[1], { weight: "bold", color: GREEN })], { margin: "lg" }) });
      continue;
    }
    const price = (lines[i + 1] ?? "").match(/^\s+ตัดสด ([\d,]+)(?: \/ ปลีก ([\d,]+))? บาท$/);
    if (!lines[i].startsWith("- ") || !price) return undefined;
    blocks.push({
      kind: "item",
      view: {
        type: "box",
        layout: "vertical",
        margin: "md",
        contents: [
          text(lines[i].slice(2), { weight: "bold" }),
          money("ตัดสด", price[1], GREEN),
          ...(price[2] ? [money("ปลีก", price[2], "#222222")] : []),
        ],
      },
    });
    i++;
  }
  return blocks.length ? brandPaint(pages("ราคาแท็บเล็ต", reply, blocks), reply) : undefined;
}

export const textCard = (reply: string) => codeCard(reply) ?? tabletCard(reply) ?? stockCard(reply);
