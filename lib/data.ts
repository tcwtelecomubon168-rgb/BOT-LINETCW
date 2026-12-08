import { waitUntil } from "@vercel/functions";

export type BotData = {
  updatedAt: string;
  faq: [string, string, string][]; // [หมวด, คำถาม, คำตอบ]
  price: [string, string, string, string][]; // [ยี่ห้อ, รุ่น, ราคาตัดสด, ราคาปลีก]
  branchStock: [string, string, number?][]; // [สาขา, ชื่อสินค้า, จำนวน] เฉพาะที่มีของ
  warehouseQty?: Record<string, Record<string, number>>; // {พื้นที่: {ชื่อสินค้า: จำนวน}} (Code.gs รุ่นใหม่)
  warehouseStock: string[]; // ชื่อสินค้าที่ 3 คลังรวมกันมีของ
  warehouses?: Record<string, string[]>; // ชื่อสินค้าที่มีของ แยกตามพื้นที่ (Code.gs รุ่นใหม่)
  skus?: [string, string][]; // [SKU, ชื่อสินค้า] จากแท็บ "รหัสสินค้า" (ไม่บังคับ)
  tacs?: [string, string][]; // [IMEI 8 หลักแรก, ชื่อสินค้า] จากแท็บ "รหัส IMEI" (ไม่บังคับ)
  serials?: [string, string][]; // [Serial สินค้า Apple, ชื่อสินค้า] จากแท็บเดียวกัน
  dealers?: [string, string][]; // [userId, ชื่อร้าน] เฉพาะที่อนุมัติแล้ว (แท็บ "ตัวแทน")
  problems: string[];
};

const TTL_MS = 60_000; // ข้อมูลใหม่กว่านี้ใช้ได้เลย
// เก่ากว่า TTL แต่ไม่เกินนี้: ตอบจากข้อมูลเดิมทันที แล้วดึงใหม่เบื้องหลัง · เก่ากว่านี้ต้องรอดึง
const MAX_STALE_MS = 10 * 60_000;
const TIMEOUT_MS = 25_000; // Apps Script บางช่วงใช้เวลาเกิน 15 วินาที
let cache: { data: BotData; at: number } | null = null;
let inFlight: Promise<BotData | null> | null = null;

function valid(d: unknown): d is BotData {
  const x = d as BotData;
  return (
    !!x &&
    Array.isArray(x.faq) &&
    Array.isArray(x.price) &&
    Array.isArray(x.branchStock) &&
    Array.isArray(x.warehouseStock)
  );
}

// คืน null เมื่อดึงไม่สำเร็จ (ไม่แตะ cache เดิม)
async function load(): Promise<BotData | null> {
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const url = process.env.APPS_SCRIPT_URL;
    const key = process.env.APPS_SCRIPT_KEY;
    if (!url || !key) throw new Error("APPS_SCRIPT_URL / APPS_SCRIPT_KEY not set");

    const res = await fetch(`${url}?key=${encodeURIComponent(key)}`, {
      cache: "no-store",
      redirect: "follow",
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const json = await res.json();
    if (json?.error === "forbidden") throw new Error("bad APPS_SCRIPT_KEY");
    if (!valid(json)) throw new Error("bad data shape");

    if (json.problems?.length) console.error("sheet problems:", JSON.stringify(json.problems));
    console.log(
      JSON.stringify({
        faq: json.faq.length,
        price: json.price.length,
        branchStock: json.branchStock.length,
        warehouseStock: json.warehouseStock.length,
        ms: Date.now() - started,
      }),
    );
    cache = { data: json, at: Date.now() };
    return json;
  } catch (e) {
    console.error(`data fetch failed (${Date.now() - started}ms):`, String(e));
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// ข้อความที่เข้ามาพร้อมกันใช้การดึงครั้งเดียวกัน
function refresh(): Promise<BotData | null> {
  inFlight ??= load().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

export async function getBotData(): Promise<BotData | null> {
  if (cache) {
    const age = Date.now() - cache.at;
    if (age < TTL_MS) return cache.data;
    if (age < MAX_STALE_MS) {
      // waitUntil: ให้ Vercel ทำงานต่อจนดึงเสร็จ แม้ตอบ webhook ไปแล้ว
      waitUntil(refresh());
      return cache.data;
    }
  }
  return (await refresh()) ?? cache?.data ?? null;
}
