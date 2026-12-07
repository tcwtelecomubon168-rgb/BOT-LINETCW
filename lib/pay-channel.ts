// ช่องทางการชำระ: เมนูเลือกแบบชำระ · ถามตัดสด/ไฟแนนซ์ · เลขบัญชีจากชีท FAQ → การ์ด (Flex)
// เลขบัญชีและชื่อบัญชีคัดจากชีทตรงตัว ห้ามแต่งหรือจัดรูปเลขใหม่ · อ่านไม่ครบ = ส่งข้อความตามเดิม
import type { messagingApi } from "@line/bot-sdk";
import { BANK_ASK_REPLY } from "./bank";
import { FINANCES } from "./installment-pay";

const GREEN = "#1B7F3B";

export const PAY_CHANNEL_REPLY = "คุณลูกค้าต้องการชำระแบบไหนคะ\nตัดสด · ขายไฟแนนซ์ · ชำระค่างวด";

// ถามช่องทางชำระแบบกว้าง ๆ (ยังไม่บอกว่าเรื่องอะไร) · บอกเรื่องแล้วใช้กฎเดิมของเรื่องนั้น
export function asksPayChannel(text: string): boolean {
  const t = text.toLowerCase();
  if (!/ช่องทาง[^\n]{0,15}(ชำระ|จ่าย|โอน)|(ชำระ|จ่าย|โอน)[^\n]{0,10}ช่องทาง/.test(t)) return false;
  if (/งวด|ผ่อน|ดาว|ตัดสด|ตัดสต|ตัดของ|ไฟแนน|แล้ว|สลิป|ไม่ได้|คืน/.test(t)) return false;
  return !FINANCES.some((f) => f.match.test(text));
}

// ปุ่มส่งข้อความเต็ม จึงเลือกได้แม้บอทจำประวัติแชทไม่ได้
const CHOICES = {
  cash: { type: "message", label: "ตัดสด", text: "โอนบัญชีตัดสด" },
  finance: { type: "message", label: "ขายไฟแนนซ์", text: "โอนบัญชีไฟแนนซ์" },
  installment: { type: "message", label: "ชำระค่างวด", text: "ชำระค่างวด" },
} as const;

const button = (action: messagingApi.Action): messagingApi.FlexButton => ({
  type: "button",
  style: "primary",
  color: GREEN,
  height: "sm",
  action,
});

function card(
  alt: string,
  title: string,
  body: messagingApi.FlexComponent[],
  buttons: messagingApi.FlexButton[],
): messagingApi.FlexMessage {
  return {
    type: "flex",
    altText: alt.slice(0, 400),
    contents: {
      type: "bubble",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "16px",
        contents: [{ type: "text", text: title, color: "#FFFFFF", weight: "bold", size: "lg", wrap: true }],
      },
      body: { type: "box", layout: "vertical", spacing: "sm", contents: body },
      footer: { type: "box", layout: "vertical", spacing: "sm", contents: buttons },
    },
  };
}

const line = (value: string, style: Partial<messagingApi.FlexText> = {}): messagingApi.FlexText => ({
  type: "text",
  text: value,
  size: "md",
  color: "#222222",
  wrap: true,
  ...style,
});

function parseAccount(reply: string) {
  const lines = reply.split("\n").map((l) => l.trim()).filter(Boolean);
  const number = lines.map((l) => l.match(/^เลข(?:ที่)?บัญชี\s*[:：]?\s*(\d[\d -]{7,}\d)$/)?.[1]).find(Boolean);
  const owner = lines.map((l) => l.match(/^ชื่อบัญชี\s*[:：]?\s*(.+)$/)?.[1]).find(Boolean);
  const bank = lines.find((l) => /^ธนาคาร/.test(l));
  if (!number || !owner || !bank) return undefined;
  // บรรทัดอื่นในคำตอบ (เช่น หัวข้อ หมายเหตุ) แสดงครบ ไม่ตัดทิ้ง
  const others = lines.filter((l) => l !== bank && !l.includes(number) && !l.startsWith("ชื่อบัญชี"));
  return { bank, number, owner, others };
}

const copyButton = (number: string) =>
  button({ type: "clipboard", label: "คัดลอกเลขบัญชี", clipboardText: number.replace(/[ -]/g, "") });

// ต่อท้ายการ์ดราคาตัดสดด้วยบัญชีรับโอน (จากชีท FAQ) · ไม่ใช่การ์ดราคาตัดสด หรืออ่านบัญชีไม่ครบ = คงเดิม
export function withCashAccount(card: messagingApi.FlexMessage, cashReply: string): messagingApi.FlexMessage {
  const flex = card.contents;
  const bubbles = flex.type === "carousel" ? flex.contents : [flex];
  const last = bubbles[bubbles.length - 1];
  const title = last.header?.contents[0];
  const account = parseAccount(cashReply);
  if (!account || !last.body || title?.type !== "text" || title.text !== "ราคาตัดสด") return card;

  const added: messagingApi.FlexBubble = {
    ...last,
    body: {
      ...last.body,
      contents: [
        ...last.body.contents,
        { type: "separator", margin: "lg" },
        line("โอนเงินตัดสด", { size: "sm", color: "#888888", margin: "lg" }),
        line(account.bank, { size: "sm", weight: "bold" }),
        line(account.number, { size: "xl", weight: "bold", color: GREEN }),
        line(account.owner, { size: "sm" }),
      ],
    },
    footer: { type: "box", layout: "vertical", contents: [copyButton(account.number)] },
  };
  return {
    ...card,
    contents:
      flex.type === "carousel" ? { ...flex, contents: [...bubbles.slice(0, -1), added] } : added,
  };
}

function bankAccountCard(reply: string): messagingApi.FlexMessage | undefined {
  const account = parseAccount(reply);
  if (!account) return undefined;
  const { bank, number, owner, others } = account;

  return card(
    reply,
    "ช่องทางการโอนเงิน",
    [
      ...others.map((l) => line(l, { size: "sm", color: "#888888" })),
      line(bank, { weight: "bold" }),
      line(number, { size: "xxl", weight: "bold", color: GREEN, align: "center", margin: "md" }),
      line("ชื่อบัญชี", { size: "sm", color: "#888888", margin: "md" }),
      line(owner),
    ],
    [copyButton(number)],
  );
}

export function payChannelCard(reply: string): messagingApi.FlexMessage | undefined {
  if (reply === PAY_CHANNEL_REPLY) {
    const question = reply.split("\n")[0];
    return card(question, "ช่องทางการชำระ", [line(question)], [
      button(CHOICES.cash),
      button(CHOICES.finance),
      button(CHOICES.installment),
    ]);
  }
  if (reply === BANK_ASK_REPLY) {
    return card(reply, "ช่องทางการโอนเงิน", [line(reply)], [button(CHOICES.cash), button(CHOICES.finance)]);
  }
  return bankAccountCard(reply);
}
