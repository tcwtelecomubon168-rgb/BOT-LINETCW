// การ์ดสินค้าเปลี่ยนสีตามโลโก้ยี่ห้อ · หลายยี่ห้อปนกันหรือไม่รู้จัก = สีเขียวร้าน
import type { messagingApi } from "@line/bot-sdk";

// สีเดิมของการ์ด (หัว/ตัวเน้น และพื้นแถว) ที่จะถูกแทน
const SHOP = { main: "#1B7F3B", light: "#E8F3EC" };

type Brand = {
  name: RegExp;
  main: string; // ตัวหนังสือเน้นบนพื้นขาว (ต้องเข้มพอให้อ่านออก)
  light: string; // พื้นแถว
  head?: { bg: string; text: string }; // หัวการ์ดเมื่อสีโลโก้ใช้ตัวขาวไม่ได้ · ไม่ระบุ = main กับตัวขาว
};

const BRANDS: Brand[] = [
  { name: /apple|iphone|ipad/i, main: "#1D1D1F", light: "#F0F0F2" },
  // "GALAXY BLUE" เป็นชื่อสีของยี่ห้ออื่น ไม่ใช่ Samsung
  { name: /samsung|galaxy(?!\s*(?:blue|black|white|silver|gr[ae]y|green|purple|gold))/i,main: "#1428A0", light: "#E8EBF7" },
  { name: /oppo/i, main: "#0B7A3B", light: "#E6F3EB" },
  { name: /vivo|iqoo/i, main: "#415FFF", light: "#ECEFFF" },
  { name: /realme/i, main: "#8F6B00", light: "#FFF6D6", head: { bg: "#FFC915", text: "#1D1D1F" } },
  { name: /xiaomi|redmi|poco|^mi$/i, main: "#E85F00", light: "#FFF0E5" },
  { name: /huawei/i, main: "#C7000B", light: "#FBE9EA" },
  { name: /oneplus/i, main: "#EB0028", light: "#FDE8EB" },
  { name: /zte/i, main: "#007FC4", light: "#E3F3FC" },
  { name: /meizu/i, main: "#E0321F", light: "#FCEAE8" },
  { name: /lenovo/i, main: "#E2231A", light: "#FCE9E8" },
  { name: /sony|xperia/i, main: "#1B2A5B", light: "#E9EBF2" },
  { name: /asus/i, main: "#00539B", light: "#E5EFF7" },
  { name: /nokia/i, main: "#124191", light: "#E7ECF6" },
  { name: /(?<![a-z])lg(?![a-z])/i, main: "#A50034", light: "#F8E7EC" },
  { name: /google|pixel/i, main: "#1A73E8", light: "#E8F1FD" },
  { name: /blackberry/i, main: "#1D1D1F", light: "#F0F0F2" },
  { name: /motorola|(?<![a-z])moto(?![a-z])/i, main: "#1D1D1F", light: "#F0F0F2" },
  { name: /honor/i, main: "#00758F", light: "#E2F4F8" },
  { name: /infinix/i, main: "#4A7A12", light: "#EEF6E3" },
  { name: /tecno/i, main: "#00639C", light: "#E3F1FA" },
];

const headOf = (b: Brand) => b.head ?? { bg: b.main, text: "#FFFFFF" };

// สีแถบหัวของยี่ห้อเดียว · ไม่รู้จัก = undefined
export function brandColor(brand: string): { bg: string; text: string } | undefined {
  const found = BRANDS.find((b) => b.name.test(brand));
  return found && headOf(found);
}

function paintHeader(bubble: messagingApi.FlexBubble, head: { bg: string; text: string }) {
  if (!bubble.header) return;
  bubble.header.backgroundColor = head.bg;
  for (const c of bubble.header.contents) if (c.type === "text") c.color = head.text;
}

// products = ข้อความชื่อสินค้าบนการ์ด (ห้ามส่งชื่อสาขามา เพราะบางสาขามีชื่อยี่ห้อ)
export function brandPaint(message: messagingApi.FlexMessage, products: string): messagingApi.FlexMessage {
  const found = BRANDS.filter((b) => b.name.test(products));
  if (found.length !== 1) return message;
  const [brand] = found;
  const contents = JSON.parse(
    JSON.stringify(message.contents).split(SHOP.main).join(brand.main).split(SHOP.light).join(brand.light),
  ) as messagingApi.FlexContainer;
  const bubbles = contents.type === "carousel" ? contents.contents : [contents as messagingApi.FlexBubble];
  for (const b of bubbles) paintHeader(b, headOf(brand));
  return { ...message, contents };
}
