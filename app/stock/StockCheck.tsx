"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import styles from "./stock.module.css";

type Item = { id: string; name: string; tail: string };
type Result = { total: number; found: number; missing: number; extra: number };
type Row = { id: string; name: string; head: string };
type Stock = { warehouse: string; total: number; version: string; items: Row[] };
type Note = { ok: boolean; text: string; row?: string }; // row ว่าง = ช่องสแกนด้านล่าง

const ERRORS: Record<string, string> = {
  expired: "ลิงก์หมดอายุหรือไม่ถูกต้อง กลับไปที่แชทแล้วพิมพ์ เช็คสต๊อก เพื่อรับลิงก์ใหม่",
  "not approved": "บัญชีนี้ยังไม่ได้รับสิทธิ์ดูสต๊อก กรุณาติดต่อเจ้าหน้าที่",
  "stock changed": "สต๊อกในระบบมีการอัปเดต กดโหลดข้อมูลใหม่ แล้วตรวจจำนวนอีกครั้ง",
  "too many": "กรอกเลขไม่ตรงหลายครั้งเกินไป กรุณาติดต่อเจ้าหน้าที่",
};
const GENERIC = "ติดต่อระบบไม่ได้ กรุณาลองใหม่อีกครั้ง";
const message = (e: unknown) => (e instanceof Error ? e.message : GENERIC);

export default function StockCheck() {
  const token = useRef("");
  const submission = useRef("");
  const input = useRef<HTMLInputElement>(null);
  const [stock, setStock] = useState<Stock>();
  const [found, setFound] = useState<Item[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [code, setCode] = useState("");
  const [note, setNote] = useState<Note>();
  const [typed, setTyped] = useState<Record<string, string>>({}); // 6 ตัวท้ายที่กำลังพิมพ์
  const [search, setSearch] = useState("");
  const [unknown, setUnknown] = useState(""); // เลขเต็มที่ไม่อยู่ในรายการ รอกดบันทึก
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result>();

  // เก็บสิ่งที่กรอกแล้วไว้ในเครื่อง เผื่อปิดหน้าแล้วเปิดใหม่
  const storeKey = (warehouse: string) => `stock:${warehouse}`;
  function keep(items: Item[], others: string[]) {
    setFound(items);
    setExtra(others);
    setConfirming(false);
    try {
      localStorage.setItem(storeKey(stock!.warehouse), JSON.stringify({ items, others }));
    } catch {}
  }

  async function call(body: Record<string, unknown>) {
    const res = await fetch("/api/stock", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...body, token: token.current }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(ERRORS[data.error] ?? GENERIC);
    return data;
  }

  async function load() {
    setError("");
    setBusy(true);
    try {
      const data: Stock = await call({ action: "load" });
      setStock(data);
      try {
        const saved = JSON.parse(localStorage.getItem(storeKey(data.warehouse)) ?? "null");
        if (saved) {
          setFound(saved.items);
          setExtra(saved.others);
        }
      } catch {}
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    // token อยู่หลัง # จึงไม่ถูกส่งไปกับ URL
    token.current = window.location.hash.slice(1);
    submission.current = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    load();
    // โหลดครั้งเดียวตอนเปิดหน้า
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function add(e: FormEvent) {
    e.preventDefault();
    const value = code.trim();
    if (!value || busy) return;
    setBusy(true);
    setNote(undefined);
    setUnknown("");
    try {
      const data = await call({ action: "check", code: value.slice(0, 40) });
      if (data.match === "one") {
        const item: Item = data.item;
        if (found.some((f) => f.id === item.id)) {
          setNote({ ok: false, text: `เครื่องนี้กรอกแล้ว: ${item.name} …${item.tail}` });
        } else {
          keep([item, ...found], extra);
          setNote({ ok: true, text: `ตรงกับ ${item.name} …${item.tail}` });
        }
        setCode("");
      } else if (data.match === "many") {
        setNote({ ok: false, text: "เลขท้ายนี้ตรงมากกว่า 1 เครื่อง กรุณากรอกเลขเต็ม" });
      } else if (data.match === "invalid") {
        setNote({ ok: false, text: "กรอกเลขอย่างน้อย 6 ตัว เป็นตัวเลขหรือตัวอักษรอังกฤษ" });
      } else {
        const full = value.replace(/[\s-]/g, "").length >= 10;
        if (full) setUnknown(value);
        setNote({
          ok: false,
          text: full
            ? "ไม่พบเลขนี้ในรายการของร้าน ตรวจเลขอีกครั้ง หรือบันทึกเป็นเครื่องนอกรายการ"
            : "ไม่พบเลขนี้ ตรวจเลขอีกครั้ง หรือกรอกเลขเต็ม",
        });
      }
    } catch (err) {
      setNote({ ok: false, text: message(err) });
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  }

  // กรอก 6 ตัวท้ายในแถว → ต่อกับเลขส่วนหน้าแล้วให้ชีทเทียบแบบเลขเต็ม
  async function confirmRow(row: Row, tail: string) {
    if (tail.length !== 6 || busy) return;
    setBusy(true);
    setNote(undefined);
    try {
      const data = await call({ action: "check", code: row.head + tail });
      if (data.match === "one") {
        const item: Item = data.item;
        if (!found.some((f) => f.id === item.id)) keep([item, ...found], extra);
        setTyped((t) => ({ ...t, [row.id]: "" }));
        if (item.id !== row.id) {
          setNote({ ok: false, row: row.id, text: `เลขนี้เป็นของอีกเครื่องในรายการ บันทึกให้ที่ ${item.name} …${item.tail} แล้ว` });
        }
      } else {
        setNote({ ok: false, row: row.id, text: "เลขไม่ตรง ตรวจเลขบนเครื่องอีกครั้ง" });
      }
    } catch (err) {
      setNote({ ok: false, row: row.id, text: message(err) });
    } finally {
      setBusy(false);
    }
  }

  function addExtra() {
    if (!extra.includes(unknown) && extra.length < 100) keep(found, [unknown, ...extra]);
    setUnknown("");
    setCode("");
    setNote({ ok: true, text: "บันทึกเป็นเครื่องนอกรายการแล้ว" });
  }

  async function send() {
    if (!stock) return;
    setBusy(true);
    setError("");
    try {
      const data = await call({
        action: "submit",
        submission: submission.current,
        version: stock.version,
        found: found.map((f) => f.id),
        extra,
      });
      setResult(data.result);
      try {
        localStorage.removeItem(storeKey(stock.warehouse));
      } catch {}
    } catch (e) {
      setError(message(e));
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <main className={styles.page}>
        <h1>ส่งผลแล้ว</h1>
        <p className={styles.sub}>{stock?.warehouse}</p>
        <p className={styles.summary}>
          ในระบบ {result.total} เครื่อง · พบ {result.found} · ยังไม่พบ {result.missing}
          {result.extra > 0 && ` · นอกรายการ ${result.extra}`}
        </p>
        <p>
          {result.missing > 0 || result.extra > 0
            ? "เจ้าหน้าที่จะตรวจสอบรายการที่ไม่ตรง"
            : "จำนวนเครื่องตรงกับในระบบ"}
        </p>
      </main>
    );
  }

  if (!stock) {
    return (
      <main className={styles.page}>
        <h1>เช็กสต๊อกร้าน</h1>
        <p role="status">{error || "กำลังโหลดข้อมูล…"}</p>
        {error && (
          <button className={styles.button} onClick={load} disabled={busy}>
            ลองใหม่
          </button>
        )}
      </main>
    );
  }

  const done = new Map(found.map((f) => [f.id, f]));
  const count = stock.items.filter((i) => done.has(i.id)).length;
  const left = stock.total - count;
  const q = search.trim().toLowerCase();
  const visible = q
    ? stock.items.filter((i) => `${i.name} ${i.head}`.toLowerCase().includes(q))
    : stock.items;
  const noteLine = (row?: string) =>
    note && note.row === row ? (
      <p className={note.ok ? styles.good : styles.bad} role="status">
        {note.text}
      </p>
    ) : null;

  return (
    <main className={styles.page}>
      <h1>เช็กสต๊อกร้าน</h1>
      <p className={styles.sub}>{stock.warehouse}</p>
      <p>ดูเลขจากเครื่องหน้าร้าน แล้วกรอก 6 ตัวท้ายของ IMEI หรือ Serial ในช่องว่าง</p>
      {!stock.total && <p role="status">ไม่พบสินค้าของร้านนี้ในระบบ กรุณาติดต่อเจ้าหน้าที่</p>}

      <input
        className={styles.search}
        type="search"
        placeholder="ค้นหารุ่น"
        aria-label="ค้นหารุ่น"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
      <ul className={styles.list}>
        {visible.map((row) => {
          const hit = done.get(row.id);
          const value = typed[row.id] ?? "";
          return (
            <li key={row.id} className={hit ? styles.itemOn : styles.item}>
              <span>{row.name}</span>
              {hit ? (
                <div className={styles.line}>
                  <span className={styles.code}>
                    {row.head}
                    <strong>{hit.tail}</strong> ✓
                  </span>
                  <button
                    className={styles.link}
                    onClick={() => keep(found.filter((v) => v.id !== row.id), extra)}
                  >
                    ลบ
                  </button>
                </div>
              ) : (
                <form
                  className={styles.line}
                  onSubmit={(e) => {
                    e.preventDefault();
                    confirmRow(row, value);
                  }}
                >
                  <span className={styles.code}>{row.head}</span>
                  <input
                    className={styles.tailInput}
                    aria-label={`6 ตัวท้ายของ ${row.name}`}
                    placeholder="______"
                    autoCapitalize="characters"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={6}
                    value={value}
                    onChange={(e) =>
                      setTyped((t) => ({ ...t, [row.id]: e.target.value.replace(/\s/g, "") }))
                    }
                  />
                  <button className={styles.add} disabled={busy || value.length !== 6}>
                    ยืนยัน
                  </button>
                </form>
              )}
              {noteLine(row.id)}
            </li>
          );
        })}
      </ul>

      <h2>สแกนเลขเต็ม หรือเครื่องที่ไม่อยู่ในรายการ</h2>
      <form className={styles.entry} onSubmit={add}>
        <input
          ref={input}
          className={styles.search}
          placeholder="เลขเต็ม IMEI หรือ Serial"
          aria-label="เลขเต็ม IMEI หรือ Serial"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setUnknown("");
          }}
        />
        <button className={styles.add} disabled={busy || !code.trim() || !stock.total}>
          เพิ่ม
        </button>
      </form>
      {noteLine()}
      {unknown && (
        <button className={styles.link} onClick={addExtra}>
          บันทึกเป็นเครื่องนอกรายการ
        </button>
      )}
      <ul className={styles.list}>
        {extra.map((x) => (
          <li key={x} className={styles.row}>
            <span>
              เครื่องนอกรายการ<span className={styles.tail}>{x}</span>
            </span>
            <button
              className={styles.link}
              onClick={() => keep(found, extra.filter((v) => v !== x))}
            >
              ลบ
            </button>
          </li>
        ))}
      </ul>

      <div className={styles.footer}>
        <p>
          กรอกแล้ว <strong>{count}</strong> จาก {stock.total} เครื่อง
        </p>
        {error && (
          <p className={styles.bad} role="alert">
            {error}{" "}
            <button className={styles.link} onClick={load}>
              โหลดข้อมูลใหม่
            </button>
          </p>
        )}
        {confirming && left > 0 && (
          <p className={styles.bad} role="alert">
            ยังไม่ได้กรอกอีก {left} เครื่อง กดยืนยันถ้าตรวจหน้าร้านครบแล้ว
          </p>
        )}
        <button
          className={styles.button}
          disabled={busy || !stock.total}
          onClick={() => (left > 0 && !confirming ? setConfirming(true) : send())}
        >
          {busy ? "กรุณารอ…" : confirming && left > 0 ? "ยืนยันส่งผล" : "ส่งผลเช็กสต๊อก"}
        </button>
      </div>
    </main>
  );
}
