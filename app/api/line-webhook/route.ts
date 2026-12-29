import { messagingApi, validateSignature, webhook } from "@line/bot-sdk";
import {
  asksDownPaymentAccount,
  bankReply,
  detectPayType,
  DOWN_PAYMENT_QR_TEXT,
  FINANCE_QR_PATH,
  FINANCE_QR_TEXT,
} from "@/lib/bank";
import { askGemini, type GeminiResult } from "@/lib/gemini";
import { verifyStock } from "@/lib/stock";
import { cutRequest, pickedBranchReply, variantReply, verifyCutBranch } from "@/lib/cut-branch";
import { VARIANT_HEAD } from "@/lib/cut-variant";
import { cutBranchCard } from "@/lib/cut-card";
import { verifyPrice } from "@/lib/verify-price";
import { fixTypos } from "@/lib/typos";
import { isCashContext, priceAnswer } from "@/lib/price-answer";
import { DEFAULT_REPLY, PRICE_LIST_REPLY } from "@/lib/constants";
import { asksPriceList } from "@/lib/price-list";
import { asksCashPriceWithoutModel, CASH_PRICE_ASK_REPLY } from "@/lib/cash-price";
import { notifyStaff, type HandoffReason } from "@/lib/handoff";
import { lineClient } from "@/lib/line";
import { buildContext, detectArea } from "@/lib/context";
import { addStockLocation, stockAnswer } from "@/lib/stock-location";
import { getBotData } from "@/lib/data";
import { branchStockAnswer } from "@/lib/branch-ask";
import { qtyView, wantsQty } from "@/lib/stock-qty";
import { getHistory, pushHistory } from "@/lib/history";
import { buildPrompt } from "@/lib/prompt";
import { findBoxPrice } from "@/lib/box-price";
import { asCashCard, cashPriceCard, priceCard } from "@/lib/price-card";
import { textCard } from "@/lib/text-cards";
import { asksMoreInfo, creditPickCard, exampleCard, menuCard, menuFollowUp } from "@/lib/ask-menu";
import { isAcknowledgement } from "@/lib/acknowledge";
import {
  hasRecentPhoto,
  LOCK_DELAY_PHOTO_ASK,
  LOCK_DELAY_REPLY,
  lockDelayCard,
  notePhoto,
  reportsLockDelay,
} from "@/lib/lock-delay";
import { asksPayChannel, PAY_CHANNEL_REPLY, payChannelCard, withCashAccount } from "@/lib/pay-channel";
import { installmentPayReply, PAY_MENU_REPLY } from "@/lib/installment-pay";
import { payCard } from "@/lib/installment-card";
import { isLostDevice, LOST_NOTE, lostDeviceCard } from "@/lib/lost-device";
import { stripLongNumbers } from "@/lib/imei";
import { handleCrmText } from "@/lib/crmLineHandler";
import { asksFinanceContact, financeContactCard, financeContactReply, financeList } from "@/lib/finance-contact";
import { IMEI_NUMBER, sellImeiReply, sellModelText } from "@/lib/sell-imei";
import {
  asksIphoneInstallment,
  IPHONE_TABLE_NOTE,
  IPHONE_TABLE_PATH,
} from "@/lib/installment";
import {
  asksCommissionDay,
  asksIphoneCommission,
  COMMISSION_DAY_REPLY,
  IPHONE_COMMISSION_NOTE,
  IPHONE_COMMISSION_PATH,
} from "@/lib/commission";
import { imageStockReply, isImageStockAsk } from "@/lib/image-stock";
import { isBareProduct } from "@/lib/bare-product";
import { asksIdCardHelp, ID_CARD_HELP_NOTE, ID_CARD_HELP_PATH } from "@/lib/id-card-help";
import { asksAboutScreen, FINANCE_ERROR_NOTE, FINANCE_ERROR_REPLY } from "@/lib/finance-error";
import { smallTalkReply } from "@/lib/small-talk";
import { asksHubCode, HUB_CODE_NOTE, HUB_CODE_REPLY } from "@/lib/hub-code";
import { asksTecnoInstallment, TECNO_TABLE_NOTE, tecnoTableCard } from "@/lib/tecno-installment";
import { needsThaiReading, thaiReadings } from "@/lib/shop-reading";
import { brandStockCards, ofBrand, parseBrandStock, splitShopBrand, type StockBrand } from "@/lib/brand-stock";
import { tabletListReply } from "@/lib/tablet-list";
import {
  fetchShopStock,
  parseShopCodeReply,
  parseLooseShopStock,
  parseShopStockCommand,
  SHOP_CODE_WRONG,
  shopCodeAsk,
  SHOP_NAME_ASK,
  shopStockMessages,
  splitShopCode,
  type ShopStock,
} from "@/lib/shop-stock";
import { shopPickCard, shopStockCards } from "@/lib/shop-card";
import {
  approvedReply,
  DEALER_ERROR_REPLY,
  isRegisterCommand,
  PENDING_REPLY,
  REGISTER_REPLY,
  registerDealer,
} from "@/lib/dealer";
import {
  codePriceReply,
  IMEI_INVALID_REPLY,
  parseImeiText,
  rememberCode,
  setCapacityOptions,
  takeCapacityAnswer,
  takeCode,
  type TypedCode,
} from "@/lib/imei-text";
import { parseSerialText } from "@/lib/serial";
import { chosenZone, needsZoneAsk, ZONE_ASK_REPLY, ZONE_BRANCHES } from "@/lib/kantharalak";
import {
  imagePriceEnabled,
  isSamsungFinanceError,
  peekImages,
  isBareCashCut,
  isBarePriceAsk,
  readBoxLabel,
  rememberImage,
  takeImages,
  takeWaiting,
  waitForImage,
} from "@/lib/image-price";
import { queryTokens } from "@/lib/match";
import { latestSlipUrl } from "@/lib/slip-store";

type WebhookEvent = webhook.Event;

export const runtime = "nodejs";
export const maxDuration = 60; // เผื่อดึงชีทช้า (สูงสุด 25 วิ) + AI + แจ้งเจ้าหน้าที่

const recent = new Map<string, number>();
const MIN = 60_000;

function shouldNotify(key: string, windowMs: number): boolean {
  const now = Date.now();
  for (const [k, t] of Array.from(recent)) if (now - t > 30 * MIN) recent.delete(k);
  const last = recent.get(key);
  if (last && now - last < windowMs) return false;
  recent.set(key, now);
  return true;
}

const SLIP_ASK_TEXT = "ขอสลิปค่าคอม";
// ร้านพิมพ์/กดปุ่มขอสลิปค่าคอม (ต้องมีคำว่า "สลิป" และ "ค่าคอม" เพื่อไม่ชนกับสลิปโอนเงินทั่วไป)
const asksSlip = (t: string) => t.replace(/\s/g, "").length <= 30 && /สลิป/.test(t) && /ค่าคอม/.test(t);

async function reply(
  replyToken: string,
  userId: string,
  text: string,
  imageUrl?: string,
  card?: messagingApi.FlexMessage,
) {
  // คำตอบราคา สต๊อก และรายการต่าง ๆ → การ์ด
  if (!card && !imageUrl) {
    card = priceCard(text) ?? textCard(text) ?? payChannelCard(text) ?? menuCard(text) ?? creditPickCard(text);
    if (card) text = "";
  }
  // การ์ดราคาตัดสด → ต่อท้ายเลขบัญชีรับโอนจากชีท FAQ
  if (card) {
    const data = await getBotData();
    if (data) card = withCashAccount(card, bankReply(data.faq, "cash"));
  }
  // text ว่าง = ส่งรูปหรือการ์ดอย่างเดียว
  const messages: Parameters<typeof lineClient.replyMessage>[0]["messages"] = text
    ? [{ type: "text", text }]
    : [];
  if (imageUrl) {
    messages.push({ type: "image", originalContentUrl: imageUrl, previewImageUrl: imageUrl });
  }
  if (card) messages.push(card);
  // ร้านที่แอดมินเคยส่งสลิปค่าคอมให้ → แนบปุ่ม "ขอสลิปค่าคอม" ใต้ข้อความสุดท้าย (กดแล้วส่งข้อความนั้นแทนร้าน)
  if (messages.length && (await latestSlipUrl(userId).catch(() => undefined))) {
    Object.assign(messages[messages.length - 1], {
      quickReply: { items: [{ type: "action", action: { type: "message", label: "🧾 ขอสลิปค่าคอม", text: SLIP_ASK_TEXT } }] },
    });
  }
  try {
    await lineClient.replyMessage({ replyToken, messages });
  } catch (e) {
    console.error("reply failed", userId, String(e));
  }
}

async function handoff(
  userId: string,
  question: string,
  reason: HandoffReason,
  branch?: string,
  product?: string,
) {
  // เรื่องเกี่ยวกับสินค้า กันซ้ำเฉพาะรายการเดิม 10 นาที · อื่น ๆ 30 นาที
  const isRequest = [
    "cut_branch",
    "requisition",
    "order_check",
    "out_of_stock",
    "not_in_sheet",
    "special_order",
  ].includes(reason);
  const key = isRequest
    ? `${userId}|${reason}|${branch}|${product ?? question}`
    : `${userId}|${reason}`;
  if (!shouldNotify(key, isRequest ? 10 * MIN : 30 * MIN)) return;
  try {
    await notifyStaff({ userId, question, reason, branch, product });
  } catch (e) {
    console.error("notifyStaff failed", String(e));
  }
}

// productOnly: รูปที่มาหลังข้อความ ถ้าไม่ใช่รูปสินค้า (เช่น สลิป) ไม่ตอบ
async function replyFromImage(
  token: string,
  userId: string,
  text: string,
  images: string[],
  productOnly = false,
  withRetail = false, // ลูกค้าถามแค่ "ราคา" → แจ้งทั้งราคาตัดสดและราคาปลีก
) {
  const data = await getBotData();
  if (!data) {
    await handoff(userId, text, "sheet_error");
    return;
  }
  const label = await readBoxLabel(images, !!data.tacs?.length);
  const isProduct = label && (label.model || label.model_code || label.sku || label.tacs?.length);
  if (productOnly && !isProduct) {
    console.log(JSON.stringify({ intent: "price_from_image", images: images.length, skipped: "not_product" }));
    return;
  }
  // รูปมีแต่เลข IMEI → ตอบแบบเดียวกับพิมพ์เลขมา (ถามความจุให้ถ้ามีหลายความจุ)
  if (label?.tacs?.length && !label.model && !label.model_code && !label.sku && !label.storage_gb) {
    await replyFromCode(token, userId, { tacs: label.tacs });
    return;
  }
  const found = label ? findBoxPrice(data, label) : undefined;
  const row = found?.row;
  console.log(
    JSON.stringify({
      intent: "price_from_image",
      images: images.length,
      label,
      matched: row?.[1],
      matchedBy: found?.by,
      capacityUnread: found?.capacityUnread,
      codeFound: found?.codeFound,
      skuRows: data.skus?.length ?? 0,
      tacRows: data.tacs?.length ?? 0,
    }),
  );
  const note = found?.capacityUnread
    ? "แอดมินอ่านความจุจากรูปได้ไม่ครบ รบกวนเช็กความจุบนกล่อง หากไม่ตรง แจ้งได้เลยนะคะ"
    : "หากไม่ตรงรุ่น แจ้งได้เลยนะคะ";
  const answer = row
    ? `จากรูป: ${row[1]} ราคาตัดสด ${row[2]} บาท ค่ะ 😊
${note}`
    : CASH_PRICE_ASK_REPLY;
  // พบราคา → ส่งเป็นการ์ด (ข้อความ answer ใช้เก็บในประวัติแชท)
  if (row) {
    await reply(token, userId, "", undefined, cashPriceCard(row[0], row[1], row[2], note, row[3], withRetail ? undefined : "ราคาตัดสด"));
  } else await reply(token, userId, answer);
  // ใส่ชื่อรุ่นในประวัติ เพื่อให้คำถามต่อเนื่องรู้ว่าคุยรุ่นไหน
  pushHistory(userId, "user", row ? `ตัดสด ${row[1]}` : label?.model ? `ตัดสด ${label.model}` : text);
  pushHistory(userId, "admin", answer);
}

// ส่งรูปแล้วถาม "มีสีอะไร / มีของไหม" → อ่านรุ่นกับความจุ แล้วตรวจสต๊อกจากชีท
async function replyStockFromImage(token: string, userId: string, text: string, images: string[]) {
  const data = await getBotData();
  if (!data) {
    await handoff(userId, text, "sheet_error");
    return;
  }
  const label = await readBoxLabel(images);
  const result = imageStockReply(qtyView(data, wantsQty(text, [])), label, text);
  console.log(
    JSON.stringify({
      intent: "stock_from_image",
      images: images.length,
      label,
      product: result.product,
      inStock: result.inStock,
    }),
  );
  await reply(token, userId, result.reply);
  // ใส่ชื่อรุ่นในประวัติ เพื่อให้คำถามต่อเนื่องรู้ว่าคุยรุ่นไหน
  pushHistory(userId, "user", result.product ? `${result.product} ${text}` : text);
  pushHistory(userId, "admin", result.reply);
  if (result.inStock === false) {
    await handoff(userId, text, "out_of_stock", undefined, result.product);
  }
}

async function replyFromCode(token: string, userId: string, code: TypedCode) {
  // ข้อความที่บันทึกใช้คำแทน ห้ามใช้ข้อความจริงเพราะมีเลข IMEI/Serial
  const kind = "serial" in code ? "Serial" : "IMEI";
  const asked = `ตัดสด (ส่ง ${kind})`;
  const data = await getBotData();
  if (!data) {
    await handoff(userId, asked, "sheet_error");
    return;
  }
  const result = codePriceReply(data, code);
  console.log(
    JSON.stringify({
      intent: `price_from_${kind.toLowerCase()}`,
      tacs: "tacs" in code ? code.tacs : undefined, // ห้าม log เลข Serial
      matched: result.row?.[1],
      options: result.options?.length,
      tacRows: data.tacs?.length ?? 0,
      serialRows: data.serials?.length ?? 0,
    }),
  );
  if (result.options) setCapacityOptions(userId, result.options);
  await reply(token, userId, result.reply);
  pushHistory(userId, "user", result.row ? `ตัดสด ${result.row[1]}` : asked);
  pushHistory(userId, "admin", result.reply);
}

async function replyRegister(token: string, userId: string) {
  const name = await lineClient
    .getProfile(userId)
    .then((p) => p.displayName)
    .catch(() => "");
  const out = await registerDealer(userId, name);
  console.log(JSON.stringify({ intent: "dealer_register", status: out?.status ?? "error" }));
  let answer = DEALER_ERROR_REPLY;
  if (out?.status === "new") answer = REGISTER_REPLY;
  if (out?.status === "pending") answer = PENDING_REPLY;
  if (out?.status === "approved") answer = approvedReply(out.warehouse ?? "");
  await reply(token, userId, answer);
}

// พบร้าน → การ์ด (ส่งการ์ดไม่ผ่านจึงส่งเป็นตัวอักษร) · กรณีอื่นเป็นข้อความ
async function replyShopResult(token: string, userId: string, found: ShopStock, brand?: StockBrand) {
  let result = found;
  // ถามเฉพาะยี่ห้อ → กรองรายการของร้าน
  if (brand && result.status === "ok") {
    const items = ofBrand(result.items, brand);
    if (!items.length) {
      await reply(token, userId, `ร้าน ${result.shop} ไม่มี ${brand.label} ในสต๊อกค่ะ`);
      return;
    }
    result = { ...result, shop: `${result.shop} (${brand.label})`, items };
  }
  const texts = () => shopStockMessages(result).map((t) => ({ type: "text" as const, text: t }));
  const send = (messages: Parameters<typeof lineClient.replyMessage>[0]["messages"]) =>
    lineClient.replyMessage({ replyToken: token, messages });
  try {
    if (result.status === "ok" && result.items.length) {
      try {
        const cards = shopStockCards(result.shop, result.items, result.code, result.devices);
        if (cards.length) {
          await send(cards);
          return;
        }
      } catch (e) {
        console.error("shop card failed", String(e));
      }
    }
    // หลายร้าน → การ์ดให้กดเลือกร้าน
    if (result.status === "many" && result.shops.length) {
      try {
        await send(shopPickCard(result.shops, result.sameName, brand?.label));
        return;
      } catch (e) {
        console.error("shop card failed", String(e));
      }
    }
    await send(texts());
  } catch (e) {
    console.error("reply failed", userId, String(e));
  }
}

// false = ดึงชีทไม่ได้ ให้เข้าขั้นตอนปกติ
async function replyBrandStock(
  token: string,
  userId: string,
  text: string,
  ask: NonNullable<ReturnType<typeof parseBrandStock>>,
) {
  const data = await getBotData();
  if (!data) return false;
  const { brand, area } = ask;
  const names = area ? (data.warehouses?.[area] ?? []) : data.warehouseStock;
  const cards = brandStockCards(names, brand, area);
  const note = cards.length
    ? `(ส่งสต๊อกคลัง ${brand.label})`
    : `ตอนนี้ ${brand.label} ไม่มีสินค้าใน${area ? `คลัง${area}` : "คลัง"}ค่ะ`;
  console.log(JSON.stringify({ intent: "stock", topic: "brand", by: "code", found: cards.length > 0 }));
  if (cards.length) {
    try {
      await lineClient.replyMessage({ replyToken: token, messages: cards });
    } catch (e) {
      console.error("reply failed", userId, String(e));
    }
  } else await reply(token, userId, note);
  pushHistory(userId, "user", text);
  pushHistory(userId, "admin", note);
  return true;
}

// false = ไม่ใช่ชื่อร้าน (เช่น "ขอสต๊อก A07") ให้เข้าขั้นตอนปกติ
// onlyIfFound: พิมพ์ไม่ครบรูปแบบคำสั่ง → ตอบเมื่อพบร้านจริงเท่านั้น ไม่พบก็ให้ขั้นตอนปกติทำต่อ
async function replyShopStock(
  token: string,
  userId: string,
  text: string,
  name: string,
  onlyIfFound = false,
) {
  if (!name) {
    await reply(token, userId, SHOP_NAME_ASK);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", SHOP_NAME_ASK);
    return true;
  }
  let result = await fetchShopStock(name);
  const withCode = result?.status === "none" ? splitShopCode(name) : undefined;
  if (withCode) {
    const byCode = await fetchShopStock(withCode.name, withCode.code);
    if (byCode?.status === "ok") result = byCode;
  }
  // "ชื่อร้าน + ยี่ห้อ" → ค้นด้วยชื่อร้าน แล้วกรองยี่ห้อ
  const split = result?.status === "none" ? splitShopBrand(name) : undefined;
  const query = split?.shop ?? name;
  let brand: StockBrand | undefined;
  if (split) {
    const byShop = await fetchShopStock(split.shop);
    if (byShop && byShop.status !== "none") {
      result = byShop;
      brand = split.brand;
    }
  }
  // พิมพ์อังกฤษแต่ชื่อร้านเป็นไทย → ค้นอีกรอบด้วยคำอ่านไทย
  if (result?.status === "none" && needsThaiReading(query)) {
    const alts = await thaiReadings(query);
    const byReading = alts.length ? await fetchShopStock(query, undefined, alts) : null;
    if (byReading && byReading.status !== "none") {
      result = byReading;
      brand = split?.brand;
    }
  }
  if (onlyIfFound && (!result || result.status === "none")) return false;
  console.log(JSON.stringify({ intent: "shop_stock", status: result?.status ?? "error" }));
  // ดึงไม่ได้ หรือไม่พบร้านแต่ดูเหมือนชื่อสินค้า
  if (!result) return false;
  if (result.status === "none" && /\d|iphone|samsung|oppo|vivo|realme|honor|redmi|tecno|infinix|zte/i.test(name)) {
    return false;
  }
  // ชื่อซ้ำ → การ์ดเลือกรหัสร้าน (ไม่มีรายชื่อ = สคริปต์รุ่นเก่า จึงถามรหัสเป็นข้อความ)
  // เก็บคำถามรหัสลงประวัติไว้ด้วย จะพิมพ์รหัสตอบแทนการกดก็ได้
  const ask =
    result.status === "many" && result.sameName ? shopCodeAsk(query) : undefined;
  if (ask && result.status === "many" && !result.shops.length) await reply(token, userId, ask);
  else await replyShopResult(token, userId, result, brand);
  pushHistory(userId, "user", text);
  pushHistory(userId, "admin", ask ?? "(ส่งสต๊อกร้าน)");
  return true;
}

// ร้านตอบรหัสหลังบอทถาม · false = ดึงไม่ได้
async function replyShopCode(
  token: string,
  userId: string,
  text: string,
  picked: { name: string; code: string; ask: string },
) {
  const result = await fetchShopStock(picked.name, picked.code);
  console.log(JSON.stringify({ intent: "shop_stock", byCode: true, status: result?.status ?? "error" }));
  if (!result) return false;
  const wrong = result.status === "none" ? `${picked.ask}\n${SHOP_CODE_WRONG}` : undefined;
  if (wrong) await reply(token, userId, wrong);
  else await replyShopResult(token, userId, result);
  pushHistory(userId, "user", text);
  pushHistory(userId, "admin", wrong ?? "(ส่งสต๊อกร้าน)");
  return true;
}

async function handleEvent(ev: WebhookEvent, baseUrl: string) {
  if (ev.type === "join") {
    const src = ev.source;
    const id = !src ? "" : src.type === "group" ? src.groupId : src.type === "room" ? src.roomId : "";
    console.log("joined, id:", id);
    await lineClient
      .replyMessage({
        replyToken: ev.replyToken,
        messages: [{ type: "text", text: `groupId ของกลุ่มนี้: ${id}` }],
      })
      .catch((e) => console.error("join reply failed", String(e)));
    return;
  }
  if (ev.type !== "message" || ev.source?.type !== "user" || !ev.source.userId) return;
  const userId = ev.source.userId;
  const token = ev.replyToken;
  if (!token) return;

  // โหมดทดสอบ: มี TEST_USER_IDS → ตอบเฉพาะคนในรายการ
  const testIds = (process.env.TEST_USER_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (testIds.length && !testIds.includes(userId)) {
    console.log("skip non-test user", userId);
    return;
  }

  // รูป/สติกเกอร์/วิดีโอ/ไฟล์/เสียง/ตำแหน่ง → ไม่ตอบ ไม่แจ้ง
  if (ev.message.type !== "text") {
    if (ev.message.type === "image") notePhoto(userId); // ใช้กับแจ้งค้าง/ล็อคนาน
    // รูป: จำแค่ messageId เผื่อมีข้อความถามตามมา (ต้องจำก่อน await ใด ๆ) · ไม่ดาวน์โหลด/ส่งให้ AI จนกว่าจะมีข้อความ
    if (ev.message.type === "image") rememberImage(userId, ev.message.id);
    if (ev.message.type === "image" && imagePriceEnabled(userId)) {
      takeCode(userId); // ส่งรูปใหม่ → ยกเลิกเลข IMEI/Serial ที่รออยู่
      // พิมพ์ "ตัดสด" ไว้ก่อนแล้ว → ตอบราคาจากรูปนี้เลย
      if (takeWaiting(userId)) {
        await replyFromImage(token, userId, "ตัดสด", takeImages(userId), true);
        return;
      }
    }
    console.log("skip non-text", ev.message.type, ev.message.type === "image" ? userId : "");
    return;
  }

  // สะกดผิดที่พบบ่อย → คำมาตรฐาน (เช่น "ตัดสต" → "ตัดสด") แล้วตอบตามปกติ
  const text = fixTypos(ev.message.text);
  takeWaiting(userId); // มีข้อความใหม่ → เลิกรอรูปของข้อความก่อน

  // รับคำ/ขอบคุณ/ทักทายล้วน ๆ เช่น "คะ" "ค่ะ" → ไม่ตอบ ไม่ถามเมนู (ไม่ผ่าน AI)
  if (isAcknowledgement(text)) {
    console.log(JSON.stringify({ intent: "other", topic: "acknowledgement", by: "code" }));
    pushHistory(userId, "user", text);
    return;
  }

  // ร้านขอสลิปค่าคอมล่าสุด → บอทส่งรูปของร้านนั้นเอง (ผูกกับ userId ที่ทักมา ไม่ส่งของร้านอื่น) · ตอบด้วย reply ไม่เสียโควต้า push
  if (asksSlip(text)) {
    const url = await latestSlipUrl(userId).catch(() => undefined);
    console.log(JSON.stringify({ intent: "other", topic: "commission_slip", found: !!url, by: "code" }));
    if (url) await reply(token, userId, "", url);
    else await reply(token, userId, "ยังไม่พบสลิปค่าคอมของร้านนี้ในระบบค่ะ หากต้องการ รอเจ้าหน้าที่ส่งให้นะคะ");
    pushHistory(userId, "user", text);
    return;
  }

  // สมาชิก CRM: ลงทะเบียน/เช็คแต้ม (ต้องพิมพ์คำสั่งเดี่ยว ๆ) · ตอบแล้วข้ามตรรกะเดิม
  if (await handleCrmText(ev.message.text, userId, token)) return;

  // ร้านตัวแทนลงทะเบียน
  if (isRegisterCommand(text)) {
    await replyRegister(token, userId);
    return;
  }

  // ขอสต๊อกของยี่ห้อ (ไม่ระบุร้าน) → รุ่นและสีที่มีของในคลัง (ต้องอยู่ก่อนกฎชื่อร้าน)
  const brandAsk = parseBrandStock(text);
  if (brandAsk && (await replyBrandStock(token, userId, text, brandAsk))) return;

  // ขอสต๊อก + ชื่อร้าน → ส่งสต๊อกของร้านตัวแทนนั้น
  const shopName = parseShopStockCommand(text);
  if (shopName !== undefined && (await replyShopStock(token, userId, text, shopName))) return;

  const looseShop = shopName === undefined ? parseLooseShopStock(text) : undefined;
  if (looseShop && (await replyShopStock(token, userId, text, looseShop, true))) return;

  const shopPick = parseShopCodeReply(text, getHistory(userId));
  if (shopPick && (await replyShopCode(token, userId, text, shopPick))) return;

  // ขอโค้ต S-Phone / S-Leasing → ส่งข้อความ HUB Master
  if (asksHubCode(text)) {
    console.log(JSON.stringify({ intent: "other", topic: "hub_code", by: "code" }));
    await reply(token, userId, HUB_CODE_REPLY);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", HUB_CODE_NOTE);
    return;
  }

  // ถามวิธีกรอกบัตรประชาชนที่ไม่มีวันหมดอายุ/ไม่มีวันเดือนเกิด → ส่งภาพวิธีกรอก
  if (asksIdCardHelp(text)) {
    console.log(JSON.stringify({ intent: "other", topic: "id_card_help", by: "code" }));
    await reply(token, userId, "", `${baseUrl}${ID_CARD_HELP_PATH}`);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", ID_CARD_HELP_NOTE);
    return;
  }

  // ส่งภาพหน้าจอสมัครสินเชื่อ Samsung Finance+ ที่ขึ้น "มีบางอย่างผิดพลาด" แล้วพิมพ์ถามตาม → ตอบข้อความที่ร้านกำหนด
  if (asksAboutScreen(text)) {
    const shots = peekImages(userId);
    if (shots.length && (await isSamsungFinanceError(shots))) {
      takeImages(userId);
      console.log(JSON.stringify({ intent: "other", topic: "finance_error_screen", by: "code" }));
      await reply(token, userId, FINANCE_ERROR_REPLY);
      pushHistory(userId, "user", text);
      pushHistory(userId, "admin", FINANCE_ERROR_NOTE);
      return;
    }
  }

  // คำถามเล่น ๆ ที่ร้านกำหนดคำตอบไว้ (เช่น "จริงมั๊ยเนี่ย" → "จริงสิ")
  const chat = smallTalkReply(text);
  if (chat) {
    console.log(JSON.stringify({ intent: "other", topic: "small_talk", by: "code" }));
    await reply(token, userId, chat);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", chat);
    return;
  }

  // ลูกค้าพิมพ์ "สอบถามเพิ่มเติม" → การ์ดเมนูหัวข้อ
  if (asksMoreInfo(text)) {
    console.log(JSON.stringify({ intent: "other", topic: "more_info_menu", by: "code" }));
    await reply(token, userId, DEFAULT_REPLY);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", DEFAULT_REPLY);
    return;
  }

  // กดหัวข้อจากการ์ด "ลูกค้าต้องการสอบถามข้อมูลด้านไหนคะ" → ถามต่อ (แจ้งปัญหาแอพ → ส่งเรื่องให้เจ้าหน้าที่)
  const menuPick = menuFollowUp(text);
  if (menuPick) {
    console.log(JSON.stringify({ intent: "product_ask", topic: "menu_pick", by: "code" }));
    if (menuPick.howTo) await reply(token, userId, menuPick.intro ?? "", undefined, exampleCard(menuPick.howTo, baseUrl));
    else await reply(token, userId, menuPick.reply);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", menuPick.reply);
    if (menuPick.handoff) await handoff(userId, text, menuPick.handoff);
    return;
  }

  // กดเลือกสาขาจากการ์ดตัดของ → ตรวจกับชีทแล้วส่งเรื่องให้เจ้าหน้าที่
  if (text.startsWith("ตัดของสาขา ") && text.includes("\n")) {
    const data = await getBotData();
    const picked = data ? pickedBranchReply(text, qtyView(data, wantsQty(text, [])).branchStock) : undefined;
    if (picked) {
      console.log(JSON.stringify({ intent: "cut_branch", by: "card", inStock: picked.inStock }));
      const card = cutBranchCard(picked.reply);
      await reply(token, userId, card ? "" : picked.reply, undefined, card);
      pushHistory(userId, "user", text);
      pushHistory(userId, "admin", picked.reply);
      const reason = picked.inStock ? "cut_branch" : "out_of_stock";
      await handoff(userId, text, reason, picked.branch, picked.product);
      return;
    }
  }

  // เลือกสี/ความจุที่บอทถามตอนตัดของ (กดการ์ดหรือพิมพ์ตอบ)
  const lastAsked = [...getHistory(userId)].reverse().find((h) => h.role === "admin")?.text ?? "";
  if ((text.startsWith("เลือก") && text.includes("\n")) || lastAsked.includes(VARIANT_HEAD)) {
    const data = await getBotData();
    const showQty = wantsQty(text, getHistory(userId), lastAsked.includes(VARIANT_HEAD));
    const chosen = data
      ? variantReply(text, getHistory(userId), qtyView(data, showQty).branchStock)
      : undefined;
    if (chosen) {
      console.log(JSON.stringify({ intent: chosen.intent, by: "variant_pick", inStock: chosen.inStock }));
      const card = cutBranchCard(chosen.reply);
      await reply(token, userId, card ? "" : chosen.reply, undefined, card);
      pushHistory(userId, "user", text);
      pushHistory(userId, "admin", chosen.reply);
      if (chosen.intent === "cut_branch" && chosen.inStock !== undefined) {
        const reason = chosen.inStock ? "cut_branch" : "out_of_stock";
        await handoff(userId, text, reason, chosen.branch, chosen.product);
      }
      return;
    }
  }

  // แจ้งเครื่องหาย → ขั้นตอนเร่งด่วน + แจ้งเจ้าหน้าที่ (ต้องอยู่ก่อนกฎเรื่องผ่อน)
  if (isLostDevice(text)) {
    console.log(JSON.stringify({ intent: "lost_device", by: "code" }));
    await reply(token, userId, "", undefined, lostDeviceCard(text));
    pushHistory(userId, "user", stripLongNumbers(text));
    pushHistory(userId, "admin", LOST_NOTE);
    // ตัดเลขยาว (เช่น IMEI) ก่อนส่งเข้ากลุ่มและบันทึกลงชีท
    await handoff(userId, stripLongNumbers(text), "lost_device");
    return;
  }

  // ค้าง/ล็อคเครื่องนานเกิน 15 นาที + ส่งรูปหน้าจอแล้ว → ส่งลิงก์กลุ่มติดตามเคส
  if (reportsLockDelay(text)) {
    const photo = hasRecentPhoto(userId);
    console.log(JSON.stringify({ intent: "app_issue", topic: "lock_delay", by: "code", photo }));
    const answer = photo ? LOCK_DELAY_REPLY : LOCK_DELAY_PHOTO_ASK;
    if (photo) await reply(token, userId, "", undefined, lockDelayCard());
    else await reply(token, userId, answer);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", answer);
    return;
  }

  // จ่ายค่าคอมวันไหน → รอบการจ่าย (ต้องอยู่ก่อนกฎเรื่องชำระเงินและผ่อน)
  if (asksCommissionDay(text)) {
    console.log(JSON.stringify({ intent: "faq", topic: "commission_day", by: "code" }));
    await reply(token, userId, COMMISSION_DAY_REPLY);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", COMMISSION_DAY_REPLY);
    return;
  }

  // ขอเบอร์ติดต่อไฟแนนซ์/สินเชื่อ → การ์ดเบอร์โทร (ต้องอยู่ก่อนกฎเรื่องผ่อน)
  if (asksFinanceContact(text)) {
    const names = financeList(text);
    console.log(JSON.stringify({ intent: "faq", topic: "finance_contact", by: "code", n: names.length }));
    await reply(token, userId, "", undefined, financeContactCard(names));
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", financeContactReply(names));
    return;
  }

  // เงินดาวน์โอนบัญชีไหน → ส่ง QR ไฟแนนซ์ (ต้องอยู่ก่อนกฎเรื่องผ่อน)
  if (asksDownPaymentAccount(text)) {
    console.log(JSON.stringify({ intent: "bank_account", payType: "down_payment", by: "code" }));
    await reply(token, userId, DOWN_PAYMENT_QR_TEXT, `${baseUrl}${FINANCE_QR_PATH}`);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", DOWN_PAYMENT_QR_TEXT);
    return;
  }

  // ต้องการชำระค่างวด → ถามไฟแนนซ์ แล้วส่งวิธีชำระ (ต้องอยู่ก่อนกฎ "ผ่อน บอทเงียบ")
  const payAnswer = installmentPayReply(text, getHistory(userId));
  if (payAnswer) {
    console.log(
      JSON.stringify({ intent: "installment_pay", menu: payAnswer === PAY_MENU_REPLY, by: "code" }),
    );
    const card = payCard(payAnswer);
    await reply(token, userId, card ? "" : payAnswer, undefined, card);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", payAnswer);
    return;
  }

  // ขอช่องทางการชำระโดยไม่บอกว่าเรื่องอะไร → การ์ดให้เลือก
  if (asksPayChannel(text)) {
    console.log(JSON.stringify({ intent: "bank_account", topic: "pay_channel", by: "code" }));
    await reply(token, userId, PAY_CHANNEL_REPLY);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", PAY_CHANNEL_REPLY);
    return;
  }

  // ถามค่าคอม iPhone → ส่งภาพตารางผลตอบแทน
  if (asksIphoneCommission(text)) {
    console.log(JSON.stringify({ intent: "price_list", topic: "iphone_commission", by: "code" }));
    await reply(token, userId, "", `${baseUrl}${IPHONE_COMMISSION_PATH}`);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", IPHONE_COMMISSION_NOTE);
    return;
  }

  // ขอราคาผ่อน/ไฟแนนซ์ iPhone → ส่งภาพตาราง
  if (asksIphoneInstallment(text)) {
    console.log(JSON.stringify({ intent: "price_list", topic: "iphone_installment", by: "code" }));
    await reply(token, userId, "", `${baseUrl}${IPHONE_TABLE_PATH}`);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", IPHONE_TABLE_NOTE);
    return;
  }

  // ขอตารางผ่อน/โปร TECNO → การ์ดภาพเลื่อนข้าง 3 หน้า
  if (asksTecnoInstallment(text)) {
    console.log(JSON.stringify({ intent: "price_list", topic: "tecno_installment", by: "code" }));
    await reply(token, userId, "", undefined, tecnoTableCard(baseUrl));
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", TECNO_TABLE_NOTE);
    return;
  }

  // เรื่องผ่อนอื่น ๆ ให้เจ้าหน้าที่ดูแล → บอทเงียบ ไม่แจ้งกลุ่ม
  if (text.includes("ผ่อน")) {
    console.log(JSON.stringify({ intent: "other", topic: "installment", by: "code" }));
    pushHistory(userId, "user", text);
    return;
  }

  // "ขายเครื่อง ZTE A36e <IMEI>" → ตรวจเลข IMEI กับชีทแล้วตอบราคาตัดสด (เลขเครื่องไม่ลงประวัติ/log/AI)
  if (text.match(IMEI_NUMBER) && !parseImeiText(text)) {
    const lastUser = [...getHistory(userId)].reverse().find((h) => h.role === "user")?.text ?? "";
    if (/ตัดสด|ขายเครื่อง/.test(text) || isBareCashCut(lastUser, [])) {
      const sheet = await getBotData();
      const sold = sheet ? sellImeiReply(sheet, text) : undefined;
      if (sold) {
        console.log(JSON.stringify({ intent: "price", by: "code", topic: "sell_with_imei", matched: sold.row?.[1] }));
        const { row, note } = sold;
        if (row) {
          await reply(token, userId, "", undefined, cashPriceCard(row[0], row[1], row[2], note ?? "", row[3], "ราคาตัดสด"));
        } else await reply(token, userId, sold.reply ?? "");
        const answer = row ? `${row[1]} ราคาตัดสด ${row[2]} บาท ค่ะ 😊` : (sold.reply ?? "");
        pushHistory(userId, "user", `ตัดสด ${sellModelText(text)}`.trim());
        pushHistory(userId, "admin", answer);
        return;
      }
    }
  }

  // พิมพ์เลข IMEI/Serial + "ตัดสด" → โค้ดค้นราคาเอง (ต้องดักก่อนขั้นตอนอื่น ไม่ให้เลขไปถึง AI)
  const imei = parseImeiText(text);
  const typed = imei ?? parseSerialText(text);
  if (typed) {
    const code: TypedCode | undefined =
      "serial" in typed
        ? { serial: typed.serial }
        : typed.tacs.length
          ? { tacs: typed.tacs }
          : undefined; // เลข IMEI ผิด
    if (!typed.cashCut) {
      // มีแต่เลข → ยังไม่ตอบ รอคำว่า "ตัดสด"
      if (code) rememberCode(userId, code);
      console.log("code without cash-cut word: waiting");
    } else if (code) {
      takeCode(userId);
      await replyFromCode(token, userId, code);
    } else {
      await reply(token, userId, IMEI_INVALID_REPLY);
    }
    return;
  }

  // ส่ง IMEI/Serial มาก่อน แล้วพิมพ์ "ตัดสด" ตามมา
  if (isBareCashCut(text, getHistory(userId))) {
    const code = takeCode(userId);
    if (code) {
      takeImages(userId); // ใช้เลขแล้ว ไม่ใช้รูปค้างกับข้อความถัดไป
      await replyFromCode(token, userId, code);
      return;
    }
  }

  // ตอบความจุที่ถามไว้หลังส่ง IMEI
  const picked = takeCapacityAnswer(userId, text);
  if (picked) {
    console.log(JSON.stringify({ intent: "price_from_imei", capacityPicked: picked.row?.[1] ?? null }));
    await reply(token, userId, picked.reply);
    pushHistory(userId, "user", picked.row ? `ตัดสด ${picked.row[1]}` : text);
    pushHistory(userId, "admin", picked.reply);
    return;
  }

  // พิมพ์แค่ชื่อรุ่น → เงียบ
  if (isBareProduct(text, getHistory(userId))) {
    console.log(JSON.stringify({ intent: "other", topic: "bare_product", by: "code" }));
    pushHistory(userId, "user", text);
    return;
  }

  // ขอราคาแท็บเล็ตทั้งหมด → ทำรายการจากชีท (ต้องอยู่ก่อนกฎใบราคา) · ไม่ใช่ = คืน undefined
  if (/แท[็]?[บป]|tablet/i.test(text)) {
    const sheet = await getBotData();
    const list = sheet ? tabletListReply(sheet.price, text) : undefined;
    if (list) {
      console.log(JSON.stringify({ intent: "price", topic: "tablet_list", by: "code" }));
      await reply(token, userId, list);
      pushHistory(userId, "user", text);
      pushHistory(userId, "admin", list);
      return;
    }
  }

  // ขอใบราคา → ตอบได้ทันทีโดยไม่ต้องใช้ข้อมูลชีทหรือ AI และไม่แจ้งกลุ่ม
  if (asksPriceList(text)) {
    console.log(JSON.stringify({ intent: "price_list", by: "code" }));
    await reply(token, userId, PRICE_LIST_REPLY);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", PRICE_LIST_REPLY);
    return;
  }

  // ส่งรูปกล่องแล้วพิมพ์ "ตัดสด" → อ่านฉลาก เทียบชีทราคา
  if (imagePriceEnabled(userId) && isBareCashCut(text, getHistory(userId))) {
    const images = takeImages(userId);
    if (images.length) {
      await replyFromImage(token, userId, text, images);
      return;
    }
    console.log("price_from_image: no recent image");
    waitForImage(userId);
    // ยังไม่เคยคุยรุ่นไหน และไม่ได้ถามราคา → เงียบ รอรูป
    const history = getHistory(userId);
    const talked = history.some((h) => h.role === "user" && queryTokens(h.text).length > 0);
    if (!talked && !asksCashPriceWithoutModel(text, history)) {
      pushHistory(userId, "user", text);
      return;
    }
  }

  // ส่งรูปกล่องแล้วถามแค่ "ขอราคา" → อ่านฉลาก แจ้งราคาตัดสดและราคาปลีก
  if (imagePriceEnabled(userId) && isBarePriceAsk(text)) {
    const images = takeImages(userId);
    if (images.length) {
      await replyFromImage(token, userId, text, images, false, true);
      return;
    }
  }

  // ส่งรูปแล้วถามสีหรือถามว่ามีของไหม
  if (imagePriceEnabled(userId) && isImageStockAsk(text)) {
    const images = takeImages(userId);
    if (images.length) {
      await replyStockFromImage(token, userId, text, images);
      return;
    }
  }

  if (asksCashPriceWithoutModel(text, getHistory(userId))) {
    console.log(JSON.stringify({ intent: "product_ask", topic: "cash_price", by: "code" }));
    await reply(token, userId, CASH_PRICE_ASK_REPLY);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", CASH_PRICE_ASK_REPLY);
    return;
  }

  // ตัดของสาขากันทรลักษ์โดยไม่บอกโซน → ถามโซนก่อน
  if (needsZoneAsk(text, getHistory(userId))) {
    console.log(JSON.stringify({ intent: "product_ask", topic: "kantharalak_zone", by: "code" }));
    await reply(token, userId, ZONE_ASK_REPLY);
    pushHistory(userId, "user", text);
    pushHistory(userId, "admin", ZONE_ASK_REPLY);
    return;
  }

  const sheet = await getBotData();
  if (!sheet) {
    // ระบบขัดข้อง → ไม่ตอบ บันทึกลงชีทอย่างเดียว (ไม่ส่งเข้ากลุ่ม)
    await handoff(userId, text, "sheet_error");
    return;
  }

  const history = getHistory(userId);
  // จำนวนในสต๊อกแสดงเฉพาะเมื่อพิมพ์ ST
  const data = qtyView(sheet, wantsQty(text, history));
  const payType = detectPayType(text, history);
  // ถามราคาที่ระบุรุ่นชัด → โค้ดตอบจากชีทเอง ไม่ผ่าน AI
  const priced = payType ? undefined : priceAnswer(data.price, text, history);
  // ถามว่ามีของไหมโดยระบุรุ่นชัด → โค้ดตอบสีและสต๊อกที่มีของ
  const stocked =
    priced || payType
      ? undefined
      : (stockAnswer(data, text, detectArea(text, history)) ?? branchStockAnswer(data, text));
  // ขอตัดของที่บอกรุ่นชัด → โค้ดถามสี/ความจุ/สาขาเอง
  const cut = payType ? undefined : cutRequest(text, history, data.branchStock);
  let r: GeminiResult;
  if (cut) {
    console.log(JSON.stringify({ intent: cut.intent, by: "code", topic: "cut_branch" }));
    r = cut;
  } else if (stocked) {
    console.log(JSON.stringify({ intent: "stock", by: "code" }));
    r = { intent: "stock", reply: stocked.reply, inStock: true, product: stocked.product };
  } else if (priced) {
    console.log(JSON.stringify({ intent: "price", by: "code" }));
    r = { intent: "price", reply: priced };
  } else if (payType) {
    console.log(JSON.stringify({ intent: "bank_account", payType, by: "code" }));
    const bank = bankReply(data.faq, payType);
    r = {
      intent: "bank_account",
      reply: payType === "finance" ? bank || FINANCE_QR_TEXT : bank,
      sendFinanceQr: payType === "finance",
    };
  } else {
    const zone = chosenZone(text, history);
    const otherBranch = zone && ZONE_BRANCHES[zone === "event" ? "inside" : "event"];
    const context = buildContext(data, text, history, otherBranch);
    // บอก AI ว่าลูกค้าเลือกสาขาไหน (ข้อความจริงอาจมีแค่ "1" หรือ "2")
    const question = zone ? `${text} (สาขาที่เลือก: ${ZONE_BRANCHES[zone]})` : text;
    const answer = await askGemini(buildPrompt(context.text, history, question), data.faq);
    // ตรวจกับรายการเดียวกับที่ส่งให้ AI (รวม 3 คลัง หรือเฉพาะพื้นที่ที่ถาม) · เบิกใช้รายการรวมเสมอ
    r =
      answer.intent === "requisition" && context.area
        ? answer
        : verifyStock(answer, context.stockList, context.area);
    // คำตอบเรื่องสาขา ตรวจและเขียนใหม่จากข้อมูลสต๊อกสาขาจริง
    r = verifyCutBranch(r, text, history, data.branchStock);
    // ตัวเลขราคาต้องตรงกับชีท
    r = verifyPrice(r, data.price);
    // มีของ → แจ้งสีและสต๊อกที่มีของจากชีท
    r = addStockLocation(r, data, context.area, text);
  }

  // reply ว่าง (intent other หรือ error) → ไม่ส่งอะไร
  if (r.reply) {
    const qr = r.sendFinanceQr ? `${baseUrl}${FINANCE_QR_PATH}` : undefined;
    // ถามตัดสดไว้ก่อนแล้วตอบชื่อรุ่น → การ์ดตัดสด+ปลีก หัว "ราคาตัดสด" พร้อมบัญชีรับโอน
    const cashPrice = priced && isCashContext(text, history);
    const card = qr
      ? undefined
      : (cutBranchCard(r.reply) ?? (cashPrice ? asCashCard(priceCard(r.reply)) : undefined));
    await reply(token, userId, card ? "" : r.reply, qr, card);
  }
  pushHistory(userId, "user", text);
  if (r.reply) pushHistory(userId, "admin", r.reply);

  if (r.errorReason) {
    await handoff(userId, text, r.errorReason === "max_tokens" ? "max_tokens" : "gemini_error");
  } else if (r.intent === "cut_branch" && r.inStock === true) {
    await handoff(userId, text, "cut_branch", r.branch, r.product);
  } else if (r.intent === "requisition" && r.inStock !== undefined) {
    const reason = r.inStock ? "requisition" : "order_check";
    await handoff(userId, text, reason, undefined, r.product);
  } else if ((r.intent === "stock" || r.intent === "cut_branch") && r.inStock === false) {
    await handoff(userId, text, "out_of_stock", r.branch, r.product);
  } else if (r.intent === "product_not_found") {
    await handoff(userId, text, "not_in_sheet", undefined, r.product);
  } else if (r.intent === "special_order") {
    await handoff(userId, text, "special_order", undefined, r.product);
  } else if (r.intent === "app_issue") {
    await handoff(userId, text, "app_issue");
  } else if (r.intent === "bank_account" && !r.reply) {
    // ไม่มีคำตอบบัญชีในชีท → บอทเงียบ บันทึกลงชีท
    await handoff(userId, text, "not_in_faq");
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.text();
    const sig = req.headers.get("x-line-signature") ?? "";
    if (!validateSignature(body, process.env.LINE_CHANNEL_SECRET ?? "", sig)) {
      console.warn("bad signature");
      return new Response("unauthorized", { status: 401 });
    }
    const events: WebhookEvent[] = JSON.parse(body).events ?? [];
    // LINE ต้องดึงรูปผ่าน https · ใช้โดเมนเดียวกับที่ LINE เรียก webhook เข้ามา
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "";
    const baseUrl = `https://${host}`;
    const results = await Promise.allSettled(events.map((ev) => handleEvent(ev, baseUrl)));
    results.forEach((r) => {
      if (r.status === "rejected") console.error("event failed", r.reason?.stack ?? String(r.reason));
    });
  } catch (e) {
    console.error("handler error", (e as Error)?.stack ?? String(e));
  }
  return new Response("ok", { status: 200 });
}

export async function GET() {
  return new Response("ok");
}
