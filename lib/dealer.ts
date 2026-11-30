// ร้านตัวแทน: ลงทะเบียนบัญชี LINE (พนักงานอนุมัติในแท็บ "ตัวแทน")
const CALL_TIMEOUT_MS = 12_000;

// ต้องพิมพ์คำสั่งเดี่ยว ๆ
export const isRegisterCommand = (text: string) =>
  text.replace(/\s+/g, "").replace(/(ครับ|คับ|ค่ะ|คะ|ค่า|จ้า)$/, "") === "ลงทะเบียนร้าน";

export type DealerResponse = {
  dealer?: boolean;
  error?: string;
  status?: "new" | "pending" | "approved";
  warehouse?: string;
};

// คืน undefined เมื่อติดต่อไม่ได้ หรือ Apps Script เป็นรุ่นที่ไม่รองรับ
export async function registerDealer(
  userId: string,
  displayName: string,
): Promise<DealerResponse | undefined> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), CALL_TIMEOUT_MS);
  try {
    const res = await fetch(process.env.APPS_SCRIPT_URL ?? "", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "follow",
      cache: "no-store",
      signal: ctrl.signal,
      body: JSON.stringify({
        action: "dealer_register",
        userId,
        displayName,
        key: process.env.APPS_SCRIPT_KEY,
      }),
    });
    const json = (await res.json()) as DealerResponse;
    if (!json?.dealer || json.error) throw new Error(json?.error ?? "no dealer support");
    return json;
  } catch (e) {
    console.error("dealer register failed:", String(e).slice(0, 200));
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

export const DEALER_ERROR_REPLY = "ตอนนี้ลงทะเบียนไม่ได้ค่ะ รบกวนลองใหม่อีกครั้งนะคะ 🙏";
export const REGISTER_REPLY =
  "แอดมินรับคำขอลงทะเบียนร้านแล้วค่ะ รอเจ้าหน้าที่ตรวจสอบและอนุมัตินะคะ 🙏";
export const PENDING_REPLY = "คำขอลงทะเบียนร้านรอเจ้าหน้าที่อนุมัติอยู่ค่ะ 🙏";
export const approvedReply = (warehouse: string) =>
  `บัญชีนี้ลงทะเบียนร้าน ${warehouse} เรียบร้อยแล้วค่ะ 😊`;
