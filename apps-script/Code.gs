/**
 * Code.gs — Apps Script ผูกกับไฟล์ Google Sheet "ข้อมูลบอท" (ห้าม Publish to web)
 *   doGet  = ส่งข้อมูลที่ล้างแล้วให้บอท (ต้องส่ง ?key=KEY)
 *   doPost = บันทึกเรื่องส่งต่อเจ้าหน้าที่ลงชีท "รอติดต่อกลับ"
 * ติดตั้ง: Extensions → Apps Script → วางไฟล์นี้ → แก้ KEY
 *   → Deploy → New deployment → Web app → Execute as: Me → Who has access: Anyone
 */
const KEY = 'CHANGE_ME'; // ต้องตรงกับ APPS_SCRIPT_KEY ใน Vercel

const SHEET_NAMES = {
  faq: 'FAQ',
  price: 'ราคา',
  branch: 'สต๊อกสาขา',
  warehouses: ['สต๊อกคลังอุบล', 'สต๊อกคลังสุรินทร์', 'สต๊อกคลังร้อยเอ็ด'],
  handoff: 'รอติดต่อกลับ',
  sku: 'รหัสสินค้า', // ไม่บังคับ: หัวคอลัมน์ SKU, ชื่อสินค้า
  tac: 'รหัส IMEI', // ไม่บังคับ: หัวคอลัมน์ TAC (IMEI หรือ Serial สินค้า Apple), ชื่อสินค้า
};

const REASON = {
  cut_branch: 'ขอตัดของสาขา',
  requisition: 'ขอเบิกสินค้า',
  order_check: 'ตรวจสอบการสั่งสินค้า',
  out_of_stock: 'สินค้าไม่มีในสต๊อก',
  special_order: 'สั่งสินค้ารุ่นพิเศษ',
  app_issue: 'ปัญหาการใช้งานแอป',
  installment: 'ถามเรื่องผ่อน',
  not_in_faq: 'ไม่มีข้อมูลใน FAQ',
  not_in_sheet: 'ไม่มีข้อมูลสินค้าในชีท',
  sheet_error: 'ดึงชีทไม่ได้',
  gemini_error: 'AI ขัดข้อง/เกินเวลา',
  max_tokens: 'AI ตอบไม่จบ',
  non_text: 'ส่งสติกเกอร์/รูป',
};

const HANDOFF_HEADERS = [
  'เวลา', 'ชื่อลูกค้า', 'userId', 'สาเหตุ', 'สาขา', 'สินค้า', 'คำถาม', 'สถานะ', 'ผู้รับเรื่อง',
];

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  if (!e || !e.parameter || e.parameter.key !== KEY) return json_({ error: 'forbidden' });
  return json_(buildData_());
}

function doPost(e) {
  let b;
  try {
    b = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ error: 'bad request' });
  }
  if (b.key !== KEY) return json_({ error: 'forbidden' });
  if (b.action) return json_(dealerAction_(b)); // ระบบเช็กสต๊อกร้านตัวแทน

  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const sheet = handoffSheet_();
    sheet.appendRow([
      new Date(),
      safe_(b.displayName),
      safe_(b.userId),
      safe_(REASON[b.reason] || b.reason),
      safe_(b.branch),
      safe_(b.product),
      safe_(String(b.question || '').slice(0, 500)),
      'รอดำเนินการ',
      '',
    ]);
  } finally {
    lock.releaseLock();
  }
  return json_({ ok: true });
}

// ข้อความจากภายนอก: กันชีทตีความเป็นสูตร
function safe_(v) {
  const s = String(v === undefined || v === null ? '' : v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

/* ---------------- เช็กสต๊อกร้านตัวแทน ---------------- */

const DEALER_TAB = 'ตัวแทน';
const DEALER_STOCK_TAB = 'สต๊อกตัวแทน'; // หัวคอลัมน์: คลัง, ชื่อสินค้า, serial1
const DEALER_RESULT_TAB = 'ผลเช็คสต๊อก';
const DEALER_HEADERS = ['userId', 'ชื่อ LINE', 'คลัง', 'อนุมัติ', 'เวลาขอ'];
// สองคอลัมน์ท้ายให้พนักงานกรอกเอง ไม่แก้ช่อง "ผล" ที่เป็นสิ่งที่ร้านแจ้ง
const RESULT_HEADERS = ['เวลา', 'รหัสการส่ง', 'ร้าน', 'ผู้ส่ง', 'สินค้า', 'IMEI/Serial', 'ผล',
  'ผลตรวจจริง', 'หมายเหตุ'];
const MAX_MISSES = 60; // กรอกเลขไม่ตรงเกินนี้ใน 6 ชั่วโมง = พักการใช้งาน (กันการสุ่มเลข)

// ทุกคำตอบมี dealer: true เพื่อให้บอทแยกจากสคริปต์รุ่นเก่า
function dealerAction_(b) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const out = dealerRoute_(b);
    out.dealer = true;
    return out;
  } finally {
    lock.releaseLock();
  }
}

function dealerRoute_(b) {
  const userId = trim_(b.userId);
  if (!userId) return { error: 'bad request' };
  if (b.action === 'dealer_register') return dealerRegister_(userId, b.displayName);

  // สิทธิ์ตรวจจากชีททุกครั้ง · ร้านมาจากชีทเท่านั้น ไม่รับจากผู้ใช้
  const me = dealerFind_(userId);
  if (b.action === 'dealer_info') return dealerStatus_(me);
  if (!me || !me.approved) return { error: 'not approved' };

  const stock = dealerStock_(me.warehouse);
  if (stock.error) return stock;
  // ส่งรุ่นกับเลขส่วนหน้า ไม่ส่ง 6 ตัวท้าย ร้านต้องดูจากเครื่องแล้วกรอกเอง
  if (b.action === 'dealer_stock') {
    return {
      warehouse: me.warehouse,
      total: stock.items.length,
      version: stockVersion_(stock.items),
      items: stock.items.map(function (i) {
        return { id: i.id, name: i.name, head: i.code.slice(0, -6) };
      }),
    };
  }
  if (b.action === 'dealer_check') return dealerCheck_(userId, b.code, stock.items);
  if (b.action === 'dealer_submit') return dealerSubmit_(b, me, stock.items);
  return { error: 'bad request' };
}

// เปลี่ยนเมื่อรายการเครื่องของร้านเปลี่ยน
function stockVersion_(items) {
  return deviceId_(items.map(function (i) { return i.id; }).sort().join(','));
}

// เทียบเลขที่กรอก: เลขเต็ม หรือเลขท้ายอย่างน้อย 6 ตัว · บาร์โค้ด Apple มี S นำหน้า
function dealerCheck_(userId, value, items) {
  const cache = CacheService.getScriptCache();
  const key = 'miss:' + userId;
  const misses = Number(cache.get(key) || 0);
  if (misses >= MAX_MISSES) return { error: 'too many' };

  const code = trim_(value).replace(/[\s-]/g, '').toUpperCase().split('/')[0];
  if (!/^[A-Z0-9]{6,20}$/.test(code)) return { match: 'invalid' };
  const bare = function (v) { return v.length === 11 && v.charAt(0) === 'S' ? v.slice(1) : v; };
  let matches = items.filter(function (i) { return bare(i.code) === bare(code); });
  if (!matches.length) {
    matches = items.filter(function (i) { return i.code.slice(-code.length) === code; });
  }
  if (matches.length > 1) return { match: 'many' };
  if (!matches.length) {
    cache.put(key, String(misses + 1), 21600);
    return { match: 'none' };
  }
  const found = matches[0];
  return { match: 'one', item: { id: found.id, name: found.name, tail: found.code.slice(-6) } };
}

function sheetWithHeaders_(name, headers) {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName(name);
  if (sheet) return sheet;
  sheet = ss.insertSheet(name);
  sheet.appendRow(headers);
  sheet.setFrozenRows(1);
  return sheet;
}

function dealerFind_(userId) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(DEALER_TAB);
  if (!sheet) return null;
  const grid = sheet.getDataRange().getDisplayValues();
  const head = grid[0].map(trim_);
  const u = head.indexOf('userId');
  const w = head.indexOf('คลัง');
  const a = head.indexOf('อนุมัติ');
  if (u < 0 || w < 0 || a < 0) return null;
  for (let r = 1; r < grid.length; r++) {
    if (trim_(grid[r][u]) !== userId) continue;
    const warehouse = trim_(grid[r][w]);
    return { warehouse: warehouse, approved: trim_(grid[r][a]) === 'ใช่' && !!warehouse,
      name: trim_(grid[r][head.indexOf('ชื่อ LINE')]) };
  }
  return null;
}

function dealerStatus_(me) {
  if (!me) return { status: 'none' };
  return me.approved ? { status: 'approved', warehouse: me.warehouse } : { status: 'pending' };
}

function dealerRegister_(userId, displayName) {
  const me = dealerFind_(userId);
  if (me) return dealerStatus_(me);
  const sheet = sheetWithHeaders_(DEALER_TAB, DEALER_HEADERS);
  sheet.appendRow([safe_(userId), safe_(displayName), '', '', new Date()]);
  sheet.getRange(2, 4, 1000, 1).setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['ใช่', 'ไม่'], true).build());
  return { status: 'new' };
}

// อ่านสต๊อกของร้านเดียว · รับได้ทั้งข้อมูลดิบ และตาราง Pivot ที่เว้นช่องคลัง/ชื่อสินค้าที่ซ้ำ
function dealerStock_(warehouse) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(DEALER_STOCK_TAB);
  if (!sheet) return { error: 'no stock tab' };
  const grid = sheet.getDataRange().getDisplayValues();
  let top = -1;
  let head = [];
  for (let r = 0; r < Math.min(grid.length, 5) && top < 0; r++) {
    head = grid[r].map(trim_);
    if (head.indexOf('คลัง') >= 0 && head.indexOf('serial1') >= 0) top = r;
  }
  const w = head.indexOf('คลัง');
  const p = head.indexOf('ชื่อสินค้า');
  const s = head.indexOf('serial1');
  if (top < 0 || p < 0) return { error: 'bad stock headers' };
  const q = head.indexOf('จำนวน') >= 0 ? head.indexOf('จำนวน') : head.indexOf('ผลรวม');

  const items = [];
  const seen = {};
  let store = '';
  let product = '';
  for (let r = top + 1; r < grid.length; r++) {
    const rawStore = trim_(grid[r][w]);
    if (/ผลรวม$|^รวมทั้งหมด/.test(rawStore)) continue; // แถวสรุปของ Pivot
    if (rawStore && rawStore !== store) {
      store = rawStore;
      product = '';
    }
    if (trim_(grid[r][p])) product = trim_(grid[r][p]);
    if (store !== warehouse) continue;
    const code = trim_(grid[r][s]).replace(/[\s-]/g, '').toUpperCase();
    if (!code || !product) continue;
    if (q >= 0 && trim_(grid[r][q]) && !(toNum_(grid[r][q]) > 0)) continue;
    // ชีทแสดงเลขยาวเป็น 8.6E+14 ได้ ใช้เทียบไม่ได้
    if (!/^[A-Z0-9]{6,20}$/.test(code)) return { error: 'bad serial format', row: r + 1 };
    if (seen[code]) continue;
    seen[code] = true;
    items.push({ id: deviceId_(code), name: product, code: code });
  }
  return { items: items };
}

// รหัสแทนเลขเครื่อง ย้อนกลับเป็นเลขเดิมไม่ได้ถ้าไม่มี KEY
function deviceId_(code) {
  return Utilities.computeHmacSha256Signature(code, KEY).slice(0, 8)
    .map(function (n) { return ('0' + (n & 255).toString(16)).slice(-2); })
    .join('');
}

// เทียบกับสต๊อกในชีท ณ ตอนส่ง แล้วบันทึกผลทีละเครื่อง
function dealerSubmit_(b, me, items) {
  const submission = trim_(b.submission).slice(0, 40);
  const found = {};
  (b.found || []).forEach(function (id) { found[id] = true; });
  if (!submission || b.version !== stockVersion_(items)) return { error: 'stock changed' };

  const matched = items.filter(function (i) { return found[i.id]; }).length;
  const extra = (b.extra || []).slice(0, 100)
    .map(function (v) { return trim_(v).slice(0, 40); })
    .filter(String);
  // บอกร้านแค่จำนวน ไม่บอกว่าเครื่องไหนยังไม่พบ (กันนำเลขไปกรอกรอบใหม่)
  const summary = {
    total: items.length,
    found: matched,
    missing: items.length - matched,
    extra: extra.length,
  };

  const sheet = sheetWithHeaders_(DEALER_RESULT_TAB, RESULT_HEADERS);
  const last = sheet.getLastRow();
  if (last > 1) {
    const ids = sheet.getRange(2, 2, last - 1, 1).getDisplayValues();
    // กดส่งซ้ำ → ไม่บันทึกซ้ำ
    if (ids.some(function (r) { return r[0] === submission; })) return { result: summary };
  }
  const when = new Date();
  const who = safe_(me.name);
  const rows = items.map(function (i) {
    return [when, safe_(submission), safe_(me.warehouse), who, safe_(i.name), "'" + i.code,
      found[i.id] ? 'เจอ' : 'ไม่เจอ'];
  }).concat(extra.map(function (v) {
    return [when, safe_(submission), safe_(me.warehouse), who, '', "'" + v, 'นอกรายการ'];
  }));
  if (rows.length) {
    sheet.getRange(last + 1, 1, rows.length, rows[0].length).setValues(rows);
  }
  return { result: summary };
}

// สร้างชีท "รอติดต่อกลับ" ให้เองครั้งแรก (พร้อม dropdown สถานะ)
function handoffSheet_() {
  const ss = SpreadsheetApp.getActive();
  let sheet = ss.getSheetByName(SHEET_NAMES.handoff);
  if (sheet) return sheet;
  sheet = ss.insertSheet(SHEET_NAMES.handoff);
  sheet.appendRow(HANDOFF_HEADERS);
  sheet.setFrozenRows(1);
  const rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(['รอดำเนินการ', 'ติดต่อแล้ว', 'ปิดเรื่อง'], true)
    .build();
  sheet.getRange(2, 8, 1000, 1).setDataValidation(rule);
  return sheet;
}

/* ---------------- สร้างข้อมูลให้บอท ---------------- */

function buildData_() {
  const problems = [];
  const warehouse = parseWarehouseStock_(problems);
  const codes = parseTacs_(problems);
  return {
    updatedAt: new Date().toISOString(),
    faq: parseFaq_(grid_(SHEET_NAMES.faq, problems), problems),
    price: parsePrice_(grid_(SHEET_NAMES.price, problems), problems),
    branchStock: parseBranchStock_(grid_(SHEET_NAMES.branch, problems), problems),
    warehouseStock: warehouse.all,
    warehouses: warehouse.byArea,
    skus: parseSkus_(problems),
    tacs: codes.tacs,
    serials: codes.serials,
    problems: problems,
  };
}

// แท็บ "รหัสสินค้า" → [SKU, ชื่อสินค้า] · ไม่มีแท็บ = ไม่ใช้การเทียบ SKU
function parseSkus_(problems) {
  const name = SHEET_NAMES.sku;
  const sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet) return [];
  const grid = sheet.getDataRange().getDisplayValues();
  if (!grid.length) return [];
  const head = grid[0].map(trim_);
  const code = colIndex_(head, 'SKU', name, problems);
  const product = colIndex_(head, 'ชื่อสินค้า', name, problems);
  if (code < 0 || product < 0) return [];
  const out = [];
  for (let r = 1; r < grid.length; r++) {
    const c = trim_(grid[r][code]);
    const p = trim_(grid[r][product]);
    if (c && p) out.push([c, p]);
  }
  return out;
}

// Serial ของสินค้า Apple ต้องส่งเต็มเลข · ตัดตัว S จากบาร์โค้ดออก (ต้องตรงกับ lib/serial.ts)
function serial_(value, product) {
  if (!/^\s*(apple|ipad|iphone)/i.test(product)) return '';
  let s = value.toUpperCase();
  if (s.length === 11 && s.charAt(0) === 'S') s = s.slice(1);
  return /^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{10,12}$/.test(s) ? s : '';
}

// แท็บ "รหัส IMEI" → tacs: [IMEI 8 หลักแรก, ชื่อสินค้า] (IMEI เต็มไม่ส่งออก)
//                  serials: [Serial สินค้า Apple, ชื่อสินค้า]
function parseTacs_(problems) {
  const none = { tacs: [], serials: [] };
  const name = SHEET_NAMES.tac;
  const sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet) return none;
  const grid = sheet.getDataRange().getDisplayValues();
  if (!grid.length) return none;
  const head = grid[0].map(trim_);
  const code = colIndex_(head, 'TAC', name, problems);
  const product = colIndex_(head, 'ชื่อสินค้า', name, problems);
  if (code < 0 || product < 0) return none;
  const out = [];
  const serials = [];
  const seen = {};
  const bad = []; // เก็บแค่เลขแถว ไม่ส่งค่าในช่องออกไป
  for (let r = 1; r < grid.length; r++) {
    let t = trim_(grid[r][code]).replace(/[\s-]/g, '');
    const p = trim_(grid[r][product]);
    if (!t || !p) continue;
    const s = serial_(t, p);
    if (s) {
      if (!seen[s + '|' + p]) serials.push([s, p]);
      seen[s + '|' + p] = true;
      continue;
    }
    if (/^\d{15}$/.test(t)) t = t.slice(0, 8); // IMEI เต็ม: ส่งออกแค่ 8 หลักแรก
    if (/^\d{7}$/.test(t)) t = '0' + t; // ชีทตัดเลข 0 ตัวหน้าออก
    if (!/^\d{8}$/.test(t)) {
      bad.push(r + 1);
      continue;
    }
    if (seen[t + '|' + p]) continue;
    seen[t + '|' + p] = true;
    out.push([t, p]);
  }
  // สรุปเป็นข้อความเดียว (แจ้งทีละแถวทำให้ข้อมูลใหญ่จนบอทดึงไม่ทัน)
  if (bad.length) {
    problems.push(name + ': ไม่ใช่ IMEI หรือ Serial สินค้า Apple ' + bad.length +
      ' แถว เช่น แถว ' + bad.slice(0, 5).join(', '));
  }
  return { tacs: out, serials: serials };
}

function grid_(name, problems) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet) {
    problems.push('ไม่พบชีท "' + name + '"');
    return null;
  }
  return sheet.getDataRange().getDisplayValues();
}

function trim_(v) {
  return String(v === undefined || v === null ? '' : v).trim();
}

function toNum_(v) {
  const n = Number(trim_(v).replace(/,/g, ''));
  return isFinite(n) ? n : NaN;
}

// หา index ของหัวคอลัมน์ ไม่พบ → บันทึก problem
function colIndex_(head, title, sheetName, problems) {
  const i = head.indexOf(title);
  if (i < 0) problems.push(sheetName + ': ไม่พบหัวตาราง "' + title + '"');
  return i;
}

function parseFaq_(grid, problems) {
  if (!grid || !grid.length) return [];
  const head = grid[0].map(trim_);
  const cat = colIndex_(head, 'หมวด', SHEET_NAMES.faq, problems);
  const q = colIndex_(head, 'คำถาม', SHEET_NAMES.faq, problems);
  const a = colIndex_(head, 'คำตอบ', SHEET_NAMES.faq, problems);
  if (q < 0 || a < 0) return [];
  const on = head.indexOf('เปิดใช้'); // ไม่บังคับ: N = ซ่อน
  const out = [];
  for (let r = 1; r < grid.length; r++) {
    const row = grid[r];
    if (on >= 0 && trim_(row[on]).toUpperCase() === 'N') continue;
    const question = trim_(row[q]);
    const answer = String(row[a] === undefined ? '' : row[a]).trim();
    if (!question || !answer) continue;
    out.push([cat >= 0 ? trim_(row[cat]) : '', question, answer]);
  }
  return out;
}

// ชีทราคาวาง 3 ช่องคู่กัน: รุ่น, ราคาตัดสด, ราคาปลีก, กำไร, (ว่าง) ×3
// แถวที่มีแต่ชื่อ = ยี่ห้อ · ตัดคอลัมน์กำไรทิ้ง · แถวที่ไม่มีราคาปลีกข้าม
function parsePrice_(grid, problems) {
  if (!grid || !grid.length) return [];
  const name = SHEET_NAMES.price;
  const head = grid[0].map(trim_);
  const blocks = [];
  head.forEach(function (h, j) {
    if (h !== 'รุ่น') return;
    let end = head.indexOf('รุ่น', j + 1);
    if (end < 0) end = head.length;
    let cash = -1;
    let retail = -1;
    for (let k = j + 1; k < end; k++) {
      if (head[k] === 'ราคาตัดสด' && cash < 0) cash = k;
      if (head[k] === 'ราคาปลีก' && retail < 0) retail = k;
    }
    if (cash < 0 || retail < 0) {
      problems.push(name + ': ช่องที่คอลัมน์ ' + (j + 1) + ' ขาด ราคาตัดสด/ราคาปลีก');
      return;
    }
    blocks.push({ m: j, cash: cash, retail: retail });
  });
  if (!blocks.length) {
    problems.push(name + ': ไม่พบหัวตาราง รุ่น/ราคาตัดสด/ราคาปลีก');
    return [];
  }
  const brands = blocks.map(function () { return ''; });
  const out = [];
  for (let r = 1; r < grid.length; r++) {
    blocks.forEach(function (b, i) {
      const model = trim_(grid[r][b.m]);
      if (!model) return;
      const cash = trim_(grid[r][b.cash]);
      const retail = trim_(grid[r][b.retail]);
      if (!cash && !retail) {
        brands[i] = model; // แถวยี่ห้อ
        return;
      }
      if (!(toNum_(cash) > 0) || !(toNum_(retail) > 0)) return;
      out.push([brands[i], model, cash, retail]);
    });
  }
  return out;
}

// สต๊อกสาขา → [สาขา, ชื่อสินค้า] เฉพาะผลรวม > 0 ตัด "RT-" ออก ไม่ส่งจำนวน
function parseBranchStock_(grid, problems) {
  if (!grid || !grid.length) return [];
  const name = SHEET_NAMES.branch;
  const head = grid[0].map(trim_);
  const b = colIndex_(head, 'คลัง', name, problems);
  const p = colIndex_(head, 'ชื่อสินค้า', name, problems);
  const q = colIndex_(head, 'ผลรวม', name, problems);
  if (b < 0 || p < 0 || q < 0) return [];
  const out = [];
  for (let r = 1; r < grid.length; r++) {
    const branch = trim_(grid[r][b]).replace(/^RT-/, '');
    const product = trim_(grid[r][p]);
    if (branch && product && toNum_(grid[r][q]) > 0) out.push([branch, product]);
  }
  return out;
}

// all = รายชื่อสินค้าที่ 3 คลังรวมกันมีของ · byArea = รายชื่อที่มีของแยกตามพื้นที่ (ไม่ส่งจำนวน)
function parseWarehouseStock_(problems) {
  const totals = {};
  const order = [];
  const byArea = {};
  SHEET_NAMES.warehouses.forEach(function (sheetName) {
    const grid = grid_(sheetName, problems);
    if (!grid || !grid.length) return;
    const head = grid[0].map(trim_);
    const p = colIndex_(head, 'ชื่อสินค้า', sheetName, problems);
    const q = colIndex_(head, 'ผลรวม', sheetName, problems);
    if (p < 0 || q < 0) return;
    const areaTotals = {};
    for (let r = 1; r < grid.length; r++) {
      const product = trim_(grid[r][p]);
      if (!product) continue;
      areaTotals[product] = (areaTotals[product] || 0) + (toNum_(grid[r][q]) > 0 ? toNum_(grid[r][q]) : 0);
      if (!(product in totals)) {
        totals[product] = 0;
        order.push(product);
      }
      const n = toNum_(grid[r][q]);
      totals[product] += n > 0 ? n : 0;
    }
    byArea[sheetName.replace('สต๊อกคลัง', '')] = Object.keys(areaTotals).filter(function (k) {
      return areaTotals[k] > 0;
    });
  });
  return {
    all: order.filter(function (n) { return totals[n] > 0; }),
    byArea: byArea,
  };
}
