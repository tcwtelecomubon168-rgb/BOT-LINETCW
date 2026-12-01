// รูปหน้ารายละเอียดสินค้า/กล่อง → เทียบด้วยรุ่น + ความจุ แล้วตอบราคาหรือสต๊อกจากชีท
import type { BotData } from "./data";
import { brandOf, parseSpec, ramFits, type BoxLabel } from "./image-match";
import { queryTokens } from "./match";
import { beforeColor } from "./sku-match";
import { branchNames, composeStock, wantedColor } from "./stock-location";

type PriceRow = BotData["price"][number];

// หน้าจอมักไม่บอก RAM → ใช้รุ่น + ความจุ · ตรงหลายแบบ (RAM หรือ 4G/5G ต่างกัน) = ไม่เดา
function sameProduct(name: string, label: BoxLabel): boolean {
  const want = parseSpec(label.model ?? "");
  const spec = parseSpec(beforeColor(name) ?? name);
  const net = parseSpec(`x ${label.network ?? ""}`).network ?? want.network;
  return (
    !!want.key &&
    spec.key === want.key &&
    (!label.ram_gb || !spec.ram || ramFits(spec, label.ram_gb)) &&
    (net !== "5g" || spec.network === "5g") &&
    (net !== "4g" || spec.network !== "5g")
  );
}

const capacityOf = (label: BoxLabel) => label.storage_gb || parseSpec(label.model ?? "").storage;

const storageOf = (name: string) => parseSpec(beforeColor(name) ?? name).storage;

export function matchScreenPrice(price: PriceRow[], label: BoxLabel): PriceRow | undefined {
  const storage = capacityOf(label);
  if (!storage) return undefined;
  const found = price.filter(
    (row) =>
      (!label.brand || brandOf(label.brand) === brandOf(row[0])) &&
      sameProduct(row[1], label) &&
      storageOf(row[1]) === storage,
  );
  return found.length === 1 ? found[0] : undefined;
}

// "มีสีอะไรคะ" / "มีของไหม" ที่ไม่มีชื่อรุ่น (ถามต่อจากรูป)
export function isImageStockAsk(text: string): boolean {
  const t = text.trim();
  if (t.length > 40 || /ตัดของ|เบิก|สาขา|สั่ง|โอน|บัญชี|ราคา|ตัดสด/.test(t)) return false;
  return /มีสี|สีอะไร|สีไหน|กี่สี|มีของ|มีสินค้า|มี(ไหม|มั้ย|มั๊ย|ป่าว|บ้างไหม)/.test(t) &&
    !queryTokens(t).length;
}

export const IMAGE_STOCK_ASK_REPLY = "รบกวนคุณลูกค้าแจ้งรุ่นและความจุที่ต้องการอีกครั้งนะคะ";

export type ImageStock = {
  reply: string;
  product?: string; // มีเมื่อระบุรุ่นและความจุได้
  inStock?: boolean;
};

const sizeText = (gb: number) => (gb >= 1024 ? `${gb / 1024}TB` : `${gb}GB`);

// ใช้สต๊อก 3 คลัง (หรือเฉพาะพื้นที่ที่ถาม) · บอกสีและพื้นที่ที่มีของ ไม่บอกจำนวน
export function imageStockReply(data: BotData, label: BoxLabel | undefined, text: string): ImageStock {
  const ask = { reply: IMAGE_STOCK_ASK_REPLY };
  const storage = label && capacityOf(label);
  if (!label || !storage) return ask;

  const area = Object.keys(data.warehouses ?? {}).find((a) => text.includes(a));
  const stock = area ? data.warehouses![area] : data.warehouseStock;
  const brandOk = (name: string) =>
    !label.brand || brandOf(name).includes(brandOf(label.brand));

  // รุ่นนี้ต้องมีอยู่จริงในข้อมูล (ความจุใดก็ได้) ไม่งั้นอาจอ่านรูปผิด
  const known = [
    ...data.price.map((r) => `${r[0]} ${r[1]}`),
    ...data.warehouseStock,
    ...data.branchStock.map((b) => b[1]),
  ].filter((name) => brandOk(name) && sameProduct(name, label));
  if (!known.length) return ask;

  const found = stock.filter(
    (name) => brandOk(name) && sameProduct(name, label) && storageOf(name) === storage,
  );
  const variants = new Set(
    found.map((name) => {
      const s = parseSpec(beforeColor(name) ?? name);
      return `${s.ram ?? ""}|${s.network === "5g"}`;
    }),
  );
  if (variants.size > 1) return ask;

  const where = area ? `ที่${area}` : "";
  const product = found.length
    ? beforeColor(found[0])!.trim()
    : `${label.model!.replace(/\(?\s*\d+\s*(gb|tb)\s*\)?.*$/i, "").trim()} ${sizeText(storage)}`;
  const atBranch = branchNames(data).filter(
    (name) => brandOk(name) && sameProduct(name, label) && storageOf(name) === storage,
  );
  // กฎคลัง/สาขา/สี ใช้ชุดเดียวกับคำถามแบบพิมพ์
  const wanted = wantedColor(text);
  const answer = composeStock(data, found, atBranch, wanted, area);
  if (answer) return { reply: `จากรูป: ${answer}`, product, inStock: true };
  if (found.length && !wanted) return ask; // มีของแต่จัดรายการไม่ได้
  const color = wanted ? ` สี${wanted.label}` : "";
  return {
    reply: `จากรูปเป็น ${product}${color} ค่ะ ตอนนี้ยังไม่พบรุ่นนี้ในสต๊อก${where}ค่ะ 😊`,
    product: `${product}${color}`,
    inStock: false,
  };
}
