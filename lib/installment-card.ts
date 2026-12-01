// การ์ด (Flex Message) สำหรับเมนูไฟแนนซ์และวิธีชำระค่างวด
import type { messagingApi } from "@line/bot-sdk";
import { FINANCES, PAY_MENU_QUESTION, PAY_MENU_REPLY } from "./installment-pay";

const GREEN = "#1B7F3B";

function card(
  altText: string,
  title: string,
  body: messagingApi.FlexComponent[],
  footer: messagingApi.FlexButton[],
): messagingApi.FlexMessage {
  return {
    type: "flex",
    altText: altText.slice(0, 400),
    contents: {
      type: "bubble",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "16px",
        contents: [
          { type: "text", text: title, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true },
        ],
      },
      ...(body.length
        ? { body: { type: "box", layout: "vertical", spacing: "md", contents: body } }
        : {}),
      footer: { type: "box", layout: "vertical", spacing: "sm", contents: footer },
    },
  };
}

const button = (action: messagingApi.Action): messagingApi.FlexButton => ({
  type: "button",
  style: "primary",
  color: GREEN,
  height: "sm",
  action,
});

// ปุ่มในเมนูส่งข้อความเต็ม จึงเลือกได้แม้บอทจำประวัติแชทไม่ได้
const menuCard = () =>
  card(
    PAY_MENU_QUESTION,
    "ชำระค่างวด",
    [{ type: "text", text: PAY_MENU_QUESTION, wrap: true, size: "md", color: "#222222" }],
    FINANCES.map((f) =>
      button({ type: "message", label: f.name, text: `ชำระค่างวด ${f.name}` }),
    ),
  );

// ข้อความตอบแบบตัวอักษร → การ์ดที่ตรงกัน
export function payCard(reply: string): messagingApi.FlexMessage | undefined {
  if (reply === PAY_MENU_REPLY) return menuCard();
  const f = FINANCES.find((x) => x.reply === reply);
  if (!f) return undefined;
  return card(
    `ชำระค่างวด ${f.name}`,
    `ชำระค่างวด ${f.name}`,
    [{ type: "text", text: f.text, wrap: true, size: "md", color: "#222222" }],
    [button({ type: "uri", label: f.button, uri: f.url })],
  );
}
