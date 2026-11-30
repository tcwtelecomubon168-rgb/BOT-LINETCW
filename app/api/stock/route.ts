// หน้าเช็กสต๊อกเรียกใช้: ตรวจลิงก์ แล้วให้ Apps Script ตรวจสิทธิ์และคำนวณผล
import { callDealerSheet, readToken } from "@/lib/dealer";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_BODY = 200_000;

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const strings = (v: unknown, max: number): string[] | undefined =>
  Array.isArray(v) && v.length <= max && v.every((x) => typeof x === "string" && x.length <= 40)
    ? v
    : undefined;

export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json({ error: "bad request" }, 400);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ error: "bad request" }, 400);
  }

  // userId มาจากลิงก์ที่เซิร์ฟเวอร์เซ็นเท่านั้น
  const userId = typeof body?.token === "string" ? readToken(body.token) : undefined;
  if (!userId) return json({ error: "expired" }, 401);

  let action = "dealer_stock";
  let payload: Record<string, unknown> = { userId };
  if (body.action === "check") {
    const code = typeof body.code === "string" ? body.code : "";
    if (!code || code.length > 40) return json({ error: "bad request" }, 400);
    action = "dealer_check";
    payload = { userId, code };
  } else if (body.action === "submit") {
    const found = strings(body.found, 3000);
    const extra = strings(body.extra, 100);
    const submission = typeof body.submission === "string" ? body.submission : "";
    const version = typeof body.version === "string" ? body.version : "";
    if (!found || !extra || !submission || !version) return json({ error: "bad request" }, 400);
    action = "dealer_submit";
    payload = { userId, found, extra, submission, version };
  } else if (body.action !== "load") {
    return json({ error: "bad request" }, 400);
  }

  const out = await callDealerSheet(action, payload);
  if (!out) return json({ error: "unavailable" }, 502);
  if (out.error) {
    const codes: Record<string, number> = {
      "not approved": 403,
      "stock changed": 409,
      "too many": 429,
    };
    return json({ error: out.error }, codes[out.error] ?? 502);
  }
  const { warehouse, total, version, items, match, item, result } = out;
  return json({ warehouse, total, version, items, match, item, result });
}
