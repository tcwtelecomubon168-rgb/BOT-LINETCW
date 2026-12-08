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
  lost_device: 'ลูกค้าแจ้งเครื่องหาย',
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
  // ส่งชุดที่เตรียมไว้ (เร็ว) · ไม่มี หรือขอ &fresh=1 จึงอ่านชีทใหม่
  const ready = e.parameter.fresh ? null : readCache_();
  return ContentService.createTextOutput(ready || rebuild_())
    .setMimeType(ContentService.MimeType.JSON);
}

/* ---------------- เตรียมข้อมูลไว้ล่วงหน้า ---------------- */
// ติดตั้งครั้งเดียว: เลือกฟังก์ชัน setupRefresh ด้านบนของ editor แล้วกด Run
// ทุก 5 นาที: ถ้ามีคนแก้ชีท หรือข้อมูลเก่าเกิน 60 นาที → อ่านชีทใหม่เก็บไว้
// อยากให้มีผลทันที: เลือกฟังก์ชัน rebuild แล้วกด Run

const CACHE_SECONDS = 21600; // สูงสุดที่ CacheService ให้ (6 ชม.)
const CHUNK = 30000; // ตัวอักษรต่อก้อน (ไทย 3 ไบต์ ต้องไม่เกิน 100KB)
const FORCE_MS = 60 * 60 * 1000;

function rebuild() {
  rebuild_();
}

function rebuild_() {
  const props = PropertiesService.getScriptProperties();
  props.deleteProperty('dirty'); // ลบก่อนอ่าน: ถ้ามีคนแก้ระหว่างอ่าน รอบหน้าจะอ่านอีก
  const text = JSON.stringify(buildData_());
  try {
    writeCache_(text);
  } catch (err) {
    console.error('cache write failed: ' + err);
  }
  return text;
}

function writeCache_(text) {
  const id = String(Date.now());
  const parts = {};
  let n = 0;
  for (let i = 0; i < text.length; i += CHUNK) parts[id + ':' + n++] = text.slice(i, i + CHUNK);
  const cache = CacheService.getScriptCache();
  cache.putAll(parts, CACHE_SECONDS);
  // เขียน meta ทีหลังสุด คนที่อ่านอยู่จะไม่ได้ข้อมูลครึ่งชุด
  cache.put('meta', JSON.stringify({ id: id, n: n, at: Date.now() }), CACHE_SECONDS);
}

function meta_() {
  const raw = CacheService.getScriptCache().get('meta');
  return raw ? JSON.parse(raw) : null;
}

function readCache_() {
  const meta = meta_();
  if (!meta) return null;
  const keys = [];
  for (let i = 0; i < meta.n; i++) keys.push(meta.id + ':' + i);
  const parts = CacheService.getScriptCache().getAll(keys);
  if (keys.some(function (k) { return !parts[k]; })) return null;
  return keys.map(function (k) { return parts[k]; }).join('');
}

function refreshTick() {
  const meta = meta_();
  const dirty = PropertiesService.getScriptProperties().getProperty('dirty');
  if (dirty || !meta || Date.now() - meta.at > FORCE_MS) rebuild_();
}

// มีคนแก้ชีท → จดไว้ ให้รอบถัดไปอ่านใหม่ (ไม่นับแท็บ "รอติดต่อกลับ")
function markDirty(e) {
  const sheet = e && e.range ? e.range.getSheet().getName() : '';
  if (sheet !== SHEET_NAMES.handoff) {
    PropertiesService.getScriptProperties().setProperty('dirty', '1');
  }
}

// onChange: แทรก/ลบแถว เพิ่มแท็บ · การพิมพ์แก้ค่าใช้ onEdit อยู่แล้ว
function markChanged(e) {
  if (e && e.changeType !== 'EDIT' && e.changeType !== 'FORMAT') markDirty();
}

function setupRefresh() {
  const mine = ['refreshTick', 'markDirty', 'markChanged'];
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (mine.indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  const ss = SpreadsheetApp.getActive();
  ScriptApp.newTrigger('refreshTick').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('markDirty').forSpreadsheet(ss).onEdit().create();
  ScriptApp.newTrigger('markChanged').forSpreadsheet(ss).onChange().create();
  rebuild_();
  console.log('ติดตั้งเรียบร้อย');
}

function doPost(e) {
  let b;
  try {
    b = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ error: 'bad request' });
  }
  if (b.key !== KEY) return json_({ error: 'forbidden' });
  if (b.action === 'shop_stock') return json_(shopStock_(b.name, b.code, b.alts));
  if (b.action) return json_(dealerAction_(b)); // ลงทะเบียนร้านตัวแทน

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

/* ---------------- สต๊อกร้านตัวแทน (ขอสต๊อก ชื่อร้าน) ---------------- */

// ตัดรหัสนำหน้า เช่น "F-ANHP-" ช่องว่าง และคำว่า "ร้าน" เพื่อเทียบชื่อ
function shopLabel_(s) {
  return trim_(s).replace(/^F-[A-Za-z0-9]+-/, '');
}
function shopKey_(s) {
  return shopLabel_(s).toLowerCase().replace(/\s+/g, '').replace(/^ร้าน/, '');
}

// เทียบแบบหลวม: ไม่สนวรรณยุกต์ ไม้ไต่คู้ การันต์ ช่องว่าง และเครื่องหมาย
function shopLoose_(s) {
  return String(s).toLowerCase().replace(/[็-์\s.\-_()\/]/g, '');
}

// ชื่อร้านภาษาอังกฤษแต่พิมพ์คำอ่านไทย เช่น "เจเจโฟน" = JJPHONE → แปลงเป็นคำอ่านไทยทั้งสองฝั่งแล้วเทียบ
const SHOP_WORDS = [
  [/phone|fone/g, 'โฟน'],
  [/mobile/g, 'โมบาย'],
  [/service/g, 'เซอร์วิส'],
  [/apple/g, 'แอปเปิล'],
  [/angie/g, 'แองจี้'],
  [/lotus/g, 'โลตัส'],
  [/dr(?![a-z])|ด็?อกเตอร์/g, 'ดร'],
];
const LETTER_NAMES = {
  a: 'เอ', b: 'บี', c: 'ซี', d: 'ดี', e: 'อี', f: 'เอฟ', g: 'จี', h: 'เอช', i: 'ไอ', j: 'เจ',
  k: 'เค', l: 'แอล', m: 'เอ็ม', n: 'เอ็น', o: 'โอ', p: 'พี', q: 'คิว', r: 'อาร์', s: 'เอส', t: 'ที',
  u: 'ยู', v: 'วี', w: 'ดับเบิลยู', x: 'เอ็กซ์', y: 'วาย', z: 'แซด',
};
function shopSound_(s) {
  let t = String(s).toLowerCase();
  SHOP_WORDS.forEach(function (w) { t = t.replace(w[0], w[1]); });
  // ตัวย่อ (ไม่เกิน 4 ตัว) อ่านทีละตัวอักษร · คำยาวที่ไม่รู้จักคงไว้
  t = t.replace(/[a-z]+/g, function (w) {
    return w.length > 4 ? w : w.split('').map(function (c) { return LETTER_NAMES[c]; }).join('');
  });
  return shopLoose_(t).replace(/โมบายล/g, 'โมบาย');
}

// prefix = เฉพาะร้านที่คำอ่านขึ้นต้นตรงกัน ("ทีโฟน" ต้องไม่ติด BT PHONE)
function soundShops_(all, name, prefix) {
  const query = trim_(name).replace(/^ร้าน/, '');
  if (shopLoose_(query).length < 3) return [];
  const sound = shopSound_(query);
  return all.filter(function (x) {
    const at = shopSound_(shopLabel_(x).replace(/^ร้าน/, '')).indexOf(sound);
    return prefix ? at === 0 : at >= 0;
  });
}

// ไม่ต้องพิมพ์ชื่อครบ: ตรงบางส่วน → มีครบทุกคำ (สลับลำดับได้) → คำอ่านไทยของชื่ออังกฤษ → พิมพ์แค่รหัสร้าน
function partialShops_(all, name) {
  const query = shopLoose_(trim_(name).replace(/^ร้าน/, ''));
  if (query.length < 3) return [];
  const loose = function (x) { return shopLoose_(shopKey_(x)); };
  let found = all.filter(function (x) { return loose(x).indexOf(query) >= 0; });
  if (!found.length) {
    const words = trim_(name).split(/\s+/).map(shopLoose_)
      .filter(function (w) { return w && w !== shopLoose_('ร้าน'); });
    if (words.length > 1) {
      found = all.filter(function (x) {
        return words.every(function (w) { return loose(x).indexOf(w) >= 0; });
      });
    }
  }
  if (!found.length) found = soundShops_(all, name);
  if (!found.length) {
    const code = trim_(name).replace(/^F-/i, '').toUpperCase();
    found = all.filter(function (x) { return shopCode_(x) === code; });
  }
  return found;
}

// ส่งชื่อสินค้า จำนวน และเลขเครื่องเต็มของร้านเดียว (ร้านกำหนดให้ทุกคนที่ขอเห็นได้)
// ชื่อร้านซ้ำกันแยกด้วยรหัส (ส่วน XXXX ใน F-XXXX-ชื่อร้าน)
function shopCode_(s) {
  const m = trim_(s).match(/^F-([A-Za-z0-9]+)/);
  return m ? m[1].toUpperCase() : '';
}

// ชื่อเต็มพร้อมรหัส → ชื่อร้านตรงกัน → ตรงบางส่วน (อย่างน้อย 3 ตัวอักษร)
function matchShops_(all, name) {
  const query = shopKey_(name);
  if (query.length < 2) return [];
  const full = trim_(name).toLowerCase();
  let found = all.filter(function (x) { return x.toLowerCase() === full; });
  if (found.length) return found;
  found = all.filter(function (x) { return shopKey_(x) === query; });
  if (!found.length) found = partialShops_(all, name);
  // พิมพ์ไทยล้วน และมีร้านชื่ออังกฤษที่อ่านเหมือนกันด้วย (เจเจโฟน / JJPHONE) → ให้เลือก
  if (!/[a-z]/i.test(name)) {
    soundShops_(all, name, true).forEach(function (x) {
      if (/[a-z]/i.test(shopLabel_(x)) && found.indexOf(x) < 0) found.push(x);
    });
  }
  return found;
}

// alts = คำอ่านไทยของชื่อที่พิมพ์เป็นอังกฤษ ใช้เมื่อค้นชื่อเดิมไม่พบ
function shopStock_(name, code, alts) {
  const query = shopKey_(name);
  if (query.length < 2) return { status: 'none' };
  const sheet = SpreadsheetApp.getActive().getSheetByName(SHEET_NAMES.tac);
  if (!sheet) return { status: 'none' };
  const grid = sheet.getDataRange().getDisplayValues();
  const head = grid[0].map(trim_);
  const c = head.indexOf('TAC');
  const p = head.indexOf('ชื่อสินค้า');
  const s = head.indexOf('ชื่อร้านค้า');
  if (p < 0 || s < 0) return { status: 'none' };

  const shops = {};
  for (let r = 1; r < grid.length; r++) {
    const shop = trim_(grid[r][s]);
    if (shop) shops[shop] = true;
  }
  const all = Object.keys(shops);
  let found = matchShops_(all, name);
  const viaAlt = !found.length;
  if (viaAlt && Array.isArray(alts)) {
    alts.slice(0, 5).forEach(function (alt) {
      matchShops_(all, String(alt)).forEach(function (x) {
        if (found.indexOf(x) < 0) found.push(x);
      });
    });
  }
  if (code) {
    found = found.filter(function (x) { return shopCode_(x) === String(code).toUpperCase(); });
  }
  if (!found.length) return { status: 'none' };
  if (found.length > 1) {
    // sameName = ชื่อเดียวกันคนละรหัส → การ์ดเลือกรหัส (ส่งครบทุกร้าน) · คนละชื่อ → แสดงให้เลือก (เยอะเกินไม่แสดง)
    const same = !viaAlt && found.every(function (x) { return shopKey_(x) === shopKey_(found[0]); });
    return { status: 'many', count: found.length, sameName: same,
      shops: same || found.length <= 10 ? found.sort() : [] };
  }

  const counts = {};
  const devices = {};
  const seen = {};
  for (let r = 1; r < grid.length; r++) {
    if (trim_(grid[r][s]) !== found[0]) continue;
    const product = trim_(grid[r][p]);
    if (!product) continue;
    const device = c < 0 ? '' : trim_(grid[r][c]);
    if (device.length >= 10) { // เลขเครื่องเดียวกันถูกวางซ้ำ นับครั้งเดียว
      if (seen[device]) continue;
      seen[device] = true;
      (devices[product] = devices[product] || []).push(device);
    }
    counts[product] = (counts[product] || 0) + 1;
  }
  return {
    status: 'ok',
    shop: shopLabel_(found[0]),
    code: shopCode_(found[0]),
    items: Object.keys(counts).sort().map(function (k) { return [k, counts[k]]; }),
    devices: devices,
  };
}

/* ---------------- ร้านตัวแทน: ลงทะเบียนบัญชี LINE ---------------- */

const DEALER_TAB = 'ตัวแทน';
const DEALER_HEADERS = ['userId', 'ชื่อ LINE', 'คลัง', 'อนุมัติ', 'เวลาขอ'];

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
  return { error: 'bad request' };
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

// ทุกบัญชีในแท็บ "ตัวแทน" · อนุมัติแล้ว = ช่องอนุมัติเป็น "ใช่" และมีชื่อคลัง
function dealerAccounts_() {
  const sheet = SpreadsheetApp.getActive().getSheetByName(DEALER_TAB);
  if (!sheet) return [];
  const grid = sheet.getDataRange().getDisplayValues();
  const head = grid[0].map(trim_);
  const u = head.indexOf('userId');
  const n = head.indexOf('ชื่อ LINE');
  const w = head.indexOf('คลัง');
  const a = head.indexOf('อนุมัติ');
  if (u < 0 || w < 0) return []; // คอลัมน์อื่นไม่บังคับ
  const out = [];
  const seen = {};
  for (let r = 1; r < grid.length; r++) {
    const userId = trim_(grid[r][u]);
    if (!userId || seen[userId]) continue;
    seen[userId] = true;
    const warehouse = trim_(grid[r][w]);
    const answer = a < 0 ? '' : trim_(grid[r][a]);
    out.push({ userId: userId, name: n < 0 ? '' : trim_(grid[r][n]), warehouse: warehouse,
      approved: answer === 'ใช่' && !!warehouse, rejected: answer === 'ไม่' });
  }
  return out;
}

function dealerRegister_(userId, displayName) {
  const me = dealerAccounts_().filter(function (d) { return d.userId === userId; })[0];
  if (me) {
    return me.approved ? { status: 'approved', warehouse: me.warehouse } : { status: 'pending' };
  }
  const sheet = sheetWithHeaders_(DEALER_TAB, DEALER_HEADERS);
  // เขียนตามชื่อหัวคอลัมน์ (เจ้าหน้าที่อาจสร้างตารางเอง มีบางคอลัมน์หรือสลับลำดับ)
  const head = sheet.getDataRange().getDisplayValues()[0].map(trim_);
  const values = { userId: safe_(userId), 'ชื่อ LINE': safe_(displayName), 'เวลาขอ': new Date() };
  sheet.appendRow(head.map(function (h) { return values[h] || ''; }));
  const approval = head.indexOf('อนุมัติ');
  if (approval >= 0) {
    sheet.getRange(2, approval + 1, 1000, 1).setDataValidation(
      SpreadsheetApp.newDataValidation().requireValueInList(['ใช่', 'ไม่'], true).build());
  }
  return { status: 'new' };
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
    warehouseQty: warehouse.qty,
    skus: parseSkus_(problems),
    tacs: codes.tacs,
    serials: codes.serials,
    // [userId, ชื่อร้าน] ใช้แสดงชื่อร้านในข้อความแจ้งเจ้าหน้าที่
    // มี userId กับคลังก็พอ · ใส่ "ไม่" ในช่องอนุมัติ (ถ้ามีคอลัมน์นี้) = ไม่ใช้แถวนั้น
    dealers: dealerAccounts_()
      .filter(function (d) { return d.warehouse && !d.rejected; })
      .map(function (d) { return [d.userId, d.warehouse]; }),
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
  // เหนือตารางอาจมีหัวใบราคา (ชื่อบริษัท ที่อยู่) → หาแถวหัวตารางใน 20 แถวแรก
  let top = 0;
  for (let r = 0; r < Math.min(grid.length, 20); r++) {
    const cells = grid[r].map(trim_);
    if (cells.indexOf('รุ่น') >= 0 && cells.indexOf('ราคาตัดสด') >= 0) {
      top = r;
      break;
    }
  }
  const head = grid[top].map(trim_);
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
  for (let r = top + 1; r < grid.length; r++) {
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

// สต๊อกสาขา → [สาขา, ชื่อสินค้า, จำนวน] เฉพาะผลรวม > 0 ตัด "RT-" ออก · แถวซ้ำรวมจำนวนกัน
function parseBranchStock_(grid, problems) {
  if (!grid || !grid.length) return [];
  const name = SHEET_NAMES.branch;
  const head = grid[0].map(trim_);
  const b = colIndex_(head, 'คลัง', name, problems);
  const p = colIndex_(head, 'ชื่อสินค้า', name, problems);
  const q = colIndex_(head, 'ผลรวม', name, problems);
  if (b < 0 || p < 0 || q < 0) return [];
  const out = [];
  const seen = {};
  // วางจากตาราง Pivot: ชื่อสาขา/สินค้าที่ซ้ำจะเว้นว่าง → ใช้ค่าจากแถวบน
  let branch = '';
  let product = '';
  for (let r = 1; r < grid.length; r++) {
    const rawBranch = trim_(grid[r][b]).replace(/^RT-/, '');
    if (/ผลรวม$|^รวมทั้งหมด/.test(rawBranch)) { // แถวสรุปของ Pivot
      branch = '';
      product = '';
      continue;
    }
    if (rawBranch && rawBranch !== branch) {
      branch = rawBranch;
      product = '';
    }
    if (trim_(grid[r][p])) product = trim_(grid[r][p]);
    const n = toNum_(grid[r][q]);
    if (!branch || !product || !(n > 0)) continue;
    const key = branch + '|' + product;
    if (seen[key]) {
      seen[key][2] += n;
      continue;
    }
    seen[key] = [branch, product, n];
    out.push(seen[key]);
  }
  return out;
}

// all = รายชื่อสินค้าที่ 3 คลังรวมกันมีของ · byArea = รายชื่อที่มีของแยกตามพื้นที่
// qty = จำนวนของแต่ละพื้นที่ {พื้นที่: {ชื่อสินค้า: จำนวน}}
function parseWarehouseStock_(problems) {
  const totals = {};
  const order = [];
  const byArea = {};
  const qty = {};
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
    const area = sheetName.replace('สต๊อกคลัง', '');
    byArea[area] = Object.keys(areaTotals).filter(function (k) {
      return areaTotals[k] > 0;
    });
    qty[area] = {};
    byArea[area].forEach(function (k) { qty[area][k] = areaTotals[k]; });
  });
  return {
    all: order.filter(function (n) { return totals[n] > 0; }),
    byArea: byArea,
    qty: qty,
  };
}
