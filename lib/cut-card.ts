// คำตอบตัดของสาขาที่มีรายชื่อสาขา → การ์ด (Flex)
// อ่านจากข้อความที่ lib/cut-branch.ts เขียน (ประวัติแชทยังเก็บเป็นข้อความเดิม) · ไม่ตรงรูปแบบ = ส่งข้อความ
import type { messagingApi } from "@line/bot-sdk";
import { branchPickText } from "./cut-branch";

const GREEN = "#1B7F3B";

const LIST = /^(?:สาขา (.+?) ตอนนี้ไม่มี (.+) ค่ะ\nมีที่สาขา|(.+) มีที่สาขา)\n((?:- .+\n)+)(.+)$/;
const ONLY_ONE = /^(.+) จากสาขาที่คุณลูกค้าแจ้ง มีเฉพาะสาขา (.+) ค่ะ\n(.+)$/;

// กดทั้งแถบ = ส่งข้อความเลือกสาขานั้น
const branchRow = (name: string, product: string): messagingApi.FlexComponent => ({
  type: "box",
  layout: "horizontal",
  backgroundColor: "#E8F3EC",
  cornerRadius: "6px",
  paddingAll: "12px",
  margin: "sm",
  spacing: "sm",
  action: { type: "message", text: branchPickText(name, product).slice(0, 300) },
  contents: [
    { type: "text", text: name, size: "md", color: "#222222", wrap: true, flex: 1 },
    { type: "text", text: "เลือก ›", size: "sm", weight: "bold", color: GREEN, flex: 0, gravity: "center" },
  ],
});

export function cutBranchCard(reply: string): messagingApi.FlexMessage | undefined {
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

  return {
    type: "flex",
    altText: reply.slice(0, 400),
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "14px",
        contents: [
          { type: "text", text: "ตัดของสาขา", color: "#FFFFFF", size: "sm" },
          { type: "text", text: product, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true, margin: "sm" },
        ],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "14px",
        contents: [
          ...(missing
            ? [{ type: "text" as const, text: `สาขา ${missing} ตอนนี้ไม่มีค่ะ`, size: "sm" as const, color: "#C62828", wrap: true }]
            : []),
          { type: "text", text: title, size: "sm", color: "#888888", margin: missing ? "md" : "none" },
          ...branches.map((b) => branchRow(b, product)),
          { type: "separator", margin: "lg" },
          { type: "text", text: question, size: "sm", weight: "bold", wrap: true, margin: "md" },
        ],
      },
    },
  };
}
