// คำตอบตัดของสาขาที่มีรายการให้เลือก → การ์ด (Flex) · เกิน 10 รายการแบ่งหน้า เลื่อนข้าง
// อ่านจากข้อความที่ lib/cut-branch.ts เขียน (ประวัติแชทยังเก็บเป็นข้อความเดิม) · ไม่ตรงรูปแบบ = ส่งข้อความ
import type { messagingApi } from "@line/bot-sdk";
import { brandPaint } from "./brand-color";
import { branchPickText } from "./cut-branch";
import { chunk, flexPages } from "./card-pages";
import { withoutSt } from "./stock-qty";
import { COLOR_PREFIX, colorPickText, VARIANT_HEAD, variantPickText } from "./cut-variant";

const GREEN = "#1B7F3B";
const MAX_ROWS = 120; // 12 หน้า

const LIST = /^(?:สาขา (.+?) ตอนนี้ไม่มี (.+) ค่ะ\nมีที่สาขา|(.+) มีที่สาขา)\n((?:- .+\n)+)(.+)$/;
const ONLY_ONE = /^(.+) จากสาขาที่คุณลูกค้าแจ้ง มีเฉพาะสาขา (.+) ค่ะ\n(.+)$/;
const VARIANTS = new RegExp(`^(.+) ${VARIANT_HEAD}\\n((?:- .+\\n)+)(.+)$`);

type Row = { label: string; send: string };

// กดทั้งแถบ = ส่งข้อความเลือกรายการนั้น
const pickRow = ({ label, send }: Row): messagingApi.FlexComponent => ({
  type: "box",
  layout: "horizontal",
  backgroundColor: "#E8F3EC",
  cornerRadius: "6px",
  paddingAll: "12px",
  margin: "sm",
  spacing: "sm",
  action: { type: "message", text: send.slice(0, 300) },
  contents: [
    { type: "text", text: label, size: "md", color: "#222222", wrap: true, flex: 1 },
    { type: "text", text: "เลือก ›", size: "sm", weight: "bold", color: GREEN, flex: 0, gravity: "center" },
  ],
});

function card(
  alt: string,
  title: string,
  intro: messagingApi.FlexComponent[],
  rows: Row[],
  question: string,
): messagingApi.FlexMessage {
  const pages = chunk(rows.slice(0, MAX_ROWS));
  const bubbles = pages.map((page, i): messagingApi.FlexBubble => {
    const part = pages.length > 1 ? ` · หน้า ${i + 1}/${pages.length} เลื่อนข้าง` : "";
    return {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "14px",
        contents: [
          { type: "text", text: `ตัดของสาขา${part}`, color: "#FFFFFF", size: "sm" },
          { type: "text", text: title, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true, margin: "sm" },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "14px",
        contents: [
          ...intro,
          ...page.map(pickRow),
          { type: "separator", margin: "lg" },
          { type: "text", text: question, size: "sm", weight: "bold", wrap: true, margin: "md" },
        ],
      },
    };
  });
  return brandPaint(flexPages(alt, bubbles)[0], title);
}

// ยังไม่บอกสี/ความจุ → การ์ดให้กดเลือก
function variantCard(reply: string): messagingApi.FlexMessage | undefined {
  const m = reply.match(VARIANTS);
  if (!m) return undefined;
  const [, title, lines, question] = m;
  const rows = lines.trim().split("\n").map((line): Row => {
    const item = line.slice(2);
    if (item.startsWith(COLOR_PREFIX)) {
      const color = item.slice(COLOR_PREFIX.length);
      return { label: color, send: colorPickText(color, title) };
    }
    const short = item.toLowerCase().startsWith(title.toLowerCase()) ? item.slice(title.length).trim() : "";
    return { label: short || item, send: variantPickText(item) };
  });
  return card(reply, title, [], rows, question);
}

export function cutBranchCard(reply: string): messagingApi.FlexMessage | undefined {
  const variants = variantCard(reply);
  if (variants) return variants;
  const list = reply.match(LIST);
  const one = list ? null : reply.match(ONLY_ONE);
  if (!list && !one) return undefined;

  const product = list ? (list[2] ?? list[3]) : one![1];
  const missing = list?.[1]; // สาขาที่ลูกค้าแจ้งแต่ไม่มีของ
  const branches = list
    ? list[4].trim().split("\n").map((line) => line.slice(2))
    : [one![2]];
  const question = list ? list[5] : one![3];
  const title = list ? "มีที่สาขา" : "ในสาขาที่แจ้ง มีเฉพาะ";

  const intro: messagingApi.FlexComponent[] = [
    ...(missing
      ? [{ type: "text" as const, text: `สาขา ${missing} ตอนนี้ไม่มีค่ะ`, size: "sm" as const, color: "#C62828", wrap: true }]
      : []),
    { type: "text", text: title, size: "sm", color: "#888888", margin: missing ? "md" : "none" },
  ];
  const rows = branches.map((b) => ({ label: b, send: branchPickText(withoutSt(b), product) }));
  return card(reply, product, intro, rows, question);
}
