// การ์ดสินค้าเปลี่ยนสีตามยี่ห้อ · หลายยี่ห้อปนกันหรือไม่รู้จัก = สีเขียวร้าน
import type { messagingApi } from "@line/bot-sdk";

// สีเดิมของการ์ด (หัว/ตัวเน้น และพื้นแถว) ที่จะถูกแทน
const SHOP = { main: "#1B7F3B", light: "#E8F3EC" };

// main ต้องเข้มพอให้ตัวหนังสือสีขาวบนหัวการ์ดอ่านออก
const BRANDS: [RegExp, string, string][] = [
  [/apple|iphone|ipad/i, "#1D1D1F", "#F0F0F2"],
  [/samsung|galaxy/i, "#1428A0", "#E8EBF7"],
  [/oppo/i, "#046A38", "#E6F2EC"],
  [/vivo|iqoo/i, "#2F4FD8", "#EAEDFC"],
  [/realme/i, "#8F6B00", "#FFF6D6"],
  [/xiaomi|redmi|poco/i, "#C24E00", "#FDEDE2"],
  [/honor/i, "#00758F", "#E2F4F8"],
  [/infinix/i, "#4A7A12", "#EEF6E3"],
  [/tecno/i, "#00639C", "#E3F1FA"],
  [/huawei/i, "#B80A14", "#FBE9EA"],
];

// สีเข้มของยี่ห้อเดียว · ไม่รู้จัก = undefined
export const brandColor = (brand: string): string | undefined =>
  BRANDS.find(([name]) => name.test(brand))?.[1];

// products = ข้อความชื่อสินค้าบนการ์ด (ห้ามส่งชื่อสาขามา เพราะบางสาขามีชื่อยี่ห้อ)
export function brandPaint(message: messagingApi.FlexMessage, products: string): messagingApi.FlexMessage {
  const found = BRANDS.filter(([name]) => name.test(products));
  if (found.length !== 1) return message;
  const [, main, light] = found[0];
  const contents = JSON.parse(
    JSON.stringify(message.contents).split(SHOP.main).join(main).split(SHOP.light).join(light),
  ) as messagingApi.FlexContainer;
  return { ...message, contents };
}
