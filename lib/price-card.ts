// ราคาตัดสดจากรูป แบบการ์ด (Flex)
import type { messagingApi } from "@line/bot-sdk";

const GREEN = "#1B7F3B";

export function cashPriceCard(
  brand: string,
  model: string,
  cash: string,
  note: string,
): messagingApi.FlexMessage {
  return {
    type: "flex",
    altText: `${model} ราคาตัดสด ${cash} บาท`.slice(0, 400),
    contents: {
      type: "bubble",
      size: "mega",
      header: {
        type: "box",
        layout: "vertical",
        backgroundColor: GREEN,
        paddingAll: "14px",
        contents: [{ type: "text", text: "ราคาตัดสด", color: "#FFFFFF", weight: "bold", size: "lg" }],
      },
      body: {
        type: "box",
        layout: "vertical",
        paddingAll: "16px",
        spacing: "sm",
        contents: [
          ...(brand ? [{ type: "text" as const, text: brand, size: "sm" as const, color: "#888888" }] : []),
          { type: "text", text: model, size: "lg", weight: "bold", color: "#222222", wrap: true },
          { type: "text", text: `${cash} บาท`, size: "3xl", weight: "bold", color: GREEN, align: "center", margin: "lg" },
          { type: "separator", margin: "lg" },
          { type: "text", text: note, size: "xs", color: "#888888", wrap: true, margin: "md" },
        ],
      },
    },
  };
}
