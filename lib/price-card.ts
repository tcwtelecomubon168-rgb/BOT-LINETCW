// ราคาตัดสดจากรูป แบบการ์ด (Flex)
import type { messagingApi } from "@line/bot-sdk";
import { brandPaint } from "./brand-color";
import { chunk, flexPages } from "./card-pages";

const GREEN = "#1B7F3B";

export function cashPriceCard(
  brand: string,
  model: string,
  cash: string,
  note: string,
  retail?: string, // มี = แสดงราคาปลีกใต้ราคาตัดสด
  title?: string, // หัวการ์ด · "ราคาตัดสด" = ต่อท้ายบัญชีรับโอนได้ (ดู withCashAccount)
): messagingApi.FlexMessage {
  const head = title ?? (retail ? "ราคาสินค้า" : "ราคาตัดสด");
  const message: messagingApi.FlexMessage = {
    type: "flex",
    altText: `${model} ราคาตัดสด ${cash} บาท${retail ? ` ราคาปลีก ${retail} บาท` : ""}`.slice(0, 400),
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "14px",
        contents: [{ type: "text", text: head, color: "#FFFFFF", weight: "bold", size: "lg" }],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "16px",
        spacing: "sm",
        contents: [
          ...(brand ? [{ type: "text" as const, text: brand, size: "sm" as const, color: "#888888" }] : []),
          { type: "text", text: model, size: "lg", weight: "bold", color: "#222222", wrap: true },
          ...(retail && head !== "ราคาตัดสด" ? [{ type: "text" as const, text: "ราคาตัดสด", size: "sm" as const, color: "#888888", margin: "lg" as const }] : []),
          { type: "text", text: `${cash} บาท`, size: "3xl", weight: "bold", color: GREEN, align: "center", margin: retail && head !== "ราคาตัดสด" ? "sm" : "lg" },
          ...(retail
            ? [{ type: "text" as const, text: `ราคาปลีก ${retail} บาท`, size: "md" as const, color: "#444444", align: "center" as const, margin: "md" as const }]
            : []),
          { type: "separator", margin: "lg" },
          { type: "text", text: note, size: "xs", color: "#888888", wrap: true, margin: "md" },
        ],
      },
    },
  };
  return brandPaint(message, `${brand} ${model}`);
}

// คำตอบราคาที่พิมพ์ถาม → การ์ด · อ่านจากข้อความคำตอบ (ประวัติแชทยังเก็บเป็นข้อความเดิม)
const PRICE_LINE = /^(.+?) ราคาตัดสด ([\d,]+) บาท(?: ราคาปลีก ([\d,]+) บาท)?(?: ค่ะ)?(?: ?😊)?$/;
const SPEC_LIST = /^(มีหลายรุ่นหลายสเปคค่ะ)\n((?:- .+\n)+)(ต้องการราคา(ตัดสด)?ตัวไหนคะ)$/;

type Price = { model: string; cash: string; retail?: string };

const header = (title: string): messagingApi.FlexBox => ({
  type: "box",
  layout: "vertical",
  backgroundColor: GREEN,
  paddingAll: "14px",
  contents: [{ type: "text", text: title, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true }],
});

const bubble = (title: string, contents: messagingApi.FlexComponent[]): messagingApi.FlexBubble => ({
  type: "bubble",
  size: "mega",
  header: header(title),
  body: { type: "box", layout: "vertical", paddingAll: "16px", spacing: "sm", contents },
});

function priceBlock({ model, cash, retail }: Price, i: number): messagingApi.FlexComponent[] {
  return [
    ...(i ? [{ type: "separator" as const, margin: "lg" as const }] : []),
    { type: "text", text: model, size: "md", weight: "bold", color: "#222222", wrap: true, margin: i ? "lg" : "none" },
    {
      type: "box",
      layout: "baseline",
      contents: [
        { type: "text", text: "ราคาตัดสด", size: "sm", color: "#888888", flex: 0 },
        { type: "text", text: `${cash} บาท`, size: "xxl", weight: "bold", color: GREEN, align: "end" },
      ],
    },
    ...(retail
      ? [{
          type: "box" as const,
          layout: "baseline" as const,
          contents: [
            { type: "text" as const, text: "ราคาปลีก", size: "sm" as const, color: "#888888", flex: 0 },
            { type: "text" as const, text: `${retail} บาท`, size: "md" as const, color: "#222222", align: "end" as const },
          ],
        }]
      : []),
  ];
}

// หลายสเปค → กดเลือกได้ · ส่ง "ราคา <ชื่อเต็ม>" จึงตอบได้แม้ประวัติแชทหาย
function specRow(name: string, cashOnly: boolean): messagingApi.FlexComponent {
  return {
    type: "box",
    layout: "horizontal",
    backgroundColor: "#E8F3EC",
    cornerRadius: "6px",
    paddingAll: "12px",
    margin: "sm",
    spacing: "sm",
    action: { type: "message", text: `${cashOnly ? "ราคาตัดสด" : "ราคา"} ${name}`.slice(0, 300) },
    contents: [
      { type: "text", text: name, size: "sm", color: "#222222", wrap: true, flex: 1 },
      { type: "text", text: "เลือก ›", size: "sm", weight: "bold", color: GREEN, flex: 0, gravity: "center" },
    ],
  };
}

export function priceCard(reply: string): messagingApi.FlexMessage | undefined {
  const spec = reply.match(SPEC_LIST);
  if (spec) {
    const [, title, lines, question, cash] = spec;
    const pages = chunk(lines.trim().split("\n").map((l) => l.slice(2)));
    const bubbles = pages.map((names, i) =>
      bubble(pages.length > 1 ? `${title} (${i + 1}/${pages.length} เลื่อนข้าง)` : title, [
        ...names.map((n) => specRow(n, !!cash)),
        { type: "separator", margin: "lg" },
        { type: "text", text: question, size: "sm", weight: "bold", wrap: true, margin: "md" },
      ]),
    );
    return brandPaint(flexPages(reply, bubbles)[0], lines);
  }

  const prices: Price[] = [];
  for (const line of reply.split("\n").map((l) => l.trim()).filter(Boolean)) {
    const m = line.match(PRICE_LINE);
    if (!m) return undefined; // มีข้อความอื่นปน → ส่งเป็นข้อความตามเดิม
    prices.push({ model: m[1], cash: m[2], retail: m[3] });
  }
  if (!prices.length) return undefined;
  const title = prices.some((p) => p.retail) ? "ราคาสินค้า" : "ราคาตัดสด";
  const bubbles = chunk(prices).map((page) => bubble(title, page.flatMap(priceBlock)));
  return brandPaint(flexPages(reply, bubbles)[0], prices.map((p) => p.model).join(" "));
}

// ลูกค้าถามตัดสดไว้ก่อน แล้วพิมพ์ชื่อรุ่นตาม → การ์ดมีทั้งตัดสดและปลีก แต่ยังเป็นหัว "ราคาตัดสด" (เพื่อต่อท้ายบัญชีรับโอนได้)
export function asCashCard(card: messagingApi.FlexMessage | undefined): messagingApi.FlexMessage | undefined {
  const flex = card?.contents;
  if (!card || !flex || flex.type !== "bubble" || flex.header?.contents[0]?.type !== "text") return card;
  const [title, ...rest] = flex.header.contents;
  if (title.type !== "text" || title.text !== "ราคาสินค้า") return card;
  return { ...card, contents: { ...flex, header: { ...flex.header, contents: [{ ...title, text: "ราคาตัดสด" }, ...rest] } } };
}
