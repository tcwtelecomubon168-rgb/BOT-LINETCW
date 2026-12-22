/**
 * TCW CRM API — ระบบสมาชิกสะสมแต้ม (แยกจากสคริปต์บอทหลัก Code.gs)
 *
 * ติดตั้ง
 *  1) สร้าง Google Sheet ใหม่ชื่อ "TCW CRM" → ส่วนขยาย > Apps Script → วางไฟล์นี้ทั้งหมด
 *  2) ตั้งค่าโปรเจกต์ > Script properties > เพิ่ม CRM_API_KEY = รหัสลับยาว ๆ (ค่าเดียวกับ CRM_API_KEY ใน Vercel)
 *  3) เลือกฟังก์ชัน setup แล้วกด Run หนึ่งครั้ง (อนุญาตสิทธิ์) → สร้างแท็บให้ครบ
 *  4) Deploy > New deployment > Web app: Execute as = Me, Who has access = Anyone
 *     คัดลอกลิงก์ลงท้าย /exec ใส่ CRM_API_URL ใน Vercel
 *     (แก้สคริปต์ภายหลัง: Deploy > Manage deployments > แก้ deployment เดิมเป็น New version ห้ามสร้างใหม่ ลิงก์จะเปลี่ยน)
 *
 * ใช้งานประจำ (เจ้าหน้าที่)
 *  - แท็บ "รายการแต้ม": เพิ่มแถวต่อท้าย (วันที่ | เบอร์โทร | ประเภท | รายการ | ยอดเงิน | แต้ม)
 *      ประเภท: ซื้อ (+แต้ม) · ยกมา (แต้มเดิมจากระบบเก่า +) · แลก (หักแต้ม) · ปรับ (พิมพ์แต้มเป็น + หรือ − ได้)
 *      ช่อง "แต้ม" ว่างและมี "ยอดเงิน" ที่ประเภท ซื้อ → คำนวณจาก ยอดเงิน ÷ บาทต่อแต้ม × ตัวคูณของระดับ
 *      นำเข้าไฟล์: File > Import > Append to current sheet (หัวคอลัมน์ตามลำดับเดิม)
 *  - แท็บ "สมาชิก": เพิ่มสมาชิกเดิมของร้านไว้ล่วงหน้าได้ (ชื่อ นามสกุล เบอร์โทร เว้น LINE userId)
 *      ลูกค้าลงทะเบียนใน LINE ด้วยเบอร์และชื่อเดียวกัน แต้มเดิมจะขึ้นให้อัตโนมัติ
 *  - แท็บ "ระดับ" "ของรางวัล" "ตั้งค่า": ปรับได้เอง (ค่าตั้งต้นเป็นตัวอย่าง ร้านกำหนดเอง)
 *
 * ความปลอดภัย: ทุกคำขอต้องมี key ตรงกับ CRM_API_KEY · บอทเรียกจากฝั่งเซิร์ฟเวอร์เท่านั้น
 *  userId ที่ส่งมาผ่านการตรวจ ID token กับ LINE ที่ฝั่งบอทแล้ว
 */

const TZ = 'Asia/Bangkok';
const TAB = {
  members: 'สมาชิก',
  points: 'รายการแต้ม',
  tiers: 'ระดับ',
  rewards: 'ของรางวัล',
  settings: 'ตั้งค่า',
};
const MEMBER_HEADERS = ['รหัสสมาชิก', 'ชื่อ', 'นามสกุล', 'เบอร์โทร', 'LINE userId', 'ชื่อ LINE', 'ยินยอมข้อมูล', 'วันที่ลงทะเบียน', 'หมายเหตุ'];
const POINT_HEADERS = ['วันที่', 'เบอร์โทร', 'ประเภท', 'รายการ', 'ยอดเงิน', 'แต้ม'];

/* ---------------- ติดตั้งครั้งแรก ---------------- */

function setup() {
  const ss = SpreadsheetApp.getActive();
  ensure_(ss, TAB.members, MEMBER_HEADERS);
  ensure_(ss, TAB.points, POINT_HEADERS);
  const tiers = ensure_(ss, TAB.tiers, ['ระดับ', 'แต้มสะสมขั้นต่ำ', 'ตัวคูณแต้ม']);
  if (tiers.getLastRow() < 2) {
    // ตัวอย่างเท่านั้น: ร้านกำหนดเกณฑ์จริงเอง
    tiers.getRange(2, 1, 3, 3).setValues([['Silver', 0, 1], ['Gold', 1000, 1], ['Platinum', 3000, 1]]);
  }
  const rewards = ensure_(ss, TAB.rewards, ['ชื่อของรางวัล', 'แต้มที่ใช้แลก']);
  if (rewards.getLastRow() < 2) rewards.getRange(2, 1, 1, 2).setValues([['(ตัวอย่าง) ฟิล์มกระจก', 100]]);
  const settings = ensure_(ss, TAB.settings, ['หัวข้อ', 'ค่า']);
  if (settings.getLastRow() < 2) {
    settings.getRange(2, 1, 4, 2).setValues([
      ['ชื่อร้าน', 'TCW Telecom'],
      ['สโลแกน', 'สะสมแต้มทุกการซื้อ แลกของรางวัลได้ที่หน้าร้าน'],
      ['บาทต่อแต้ม', ''],
      ['กติกา', ''],
    ]);
  }
  // เบอร์โทรเก็บเป็นข้อความ (กันชีทตัดเลข 0 หน้าเบอร์)
  ss.getSheetByName(TAB.members).getRange('D:D').setNumberFormat('@');
  ss.getSheetByName(TAB.points).getRange('B:B').setNumberFormat('@');
  ss.getSheetByName(TAB.points).getRange('C2:C2000').setDataValidation(
    SpreadsheetApp.newDataValidation().requireValueInList(['ซื้อ', 'ยกมา', 'แลก', 'ปรับ'], true).build());
}

function ensure_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
    sheet.appendRow(headers);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  }
  return sheet;
}

/* ---------------- Web app ---------------- */

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return out_({ ok: true, service: 'TCW CRM API' });
}

function doPost(e) {
  let b;
  try {
    b = JSON.parse(e.postData.contents);
  } catch (err) {
    return out_({ ok: false, error: 'bad request' });
  }
  const key = PropertiesService.getScriptProperties().getProperty('CRM_API_KEY');
  if (!key || b.key !== key) return out_({ ok: false, error: 'forbidden' });
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    if (b.action === 'member') return out_({ ok: true, member: memberByLine_(trim_(b.lineUserId)) });
    if (b.action === 'register') return out_(register_(b));
    return out_({ ok: false, error: 'bad request' });
  } catch (err) {
    return out_({ ok: false, error: 'ระบบสมาชิกขัดข้อง กรุณาลองใหม่อีกครั้ง' });
  } finally {
    lock.releaseLock();
  }
}

/* ---------------- ตัวช่วย ---------------- */

function trim_(v) {
  return String(v === undefined || v === null ? '' : v).trim();
}

// ข้อความจากภายนอก: กันชีทตีความเป็นสูตร
function safe_(v) {
  const s = trim_(v);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function phoneKey_(v) {
  let d = trim_(v).replace(/\D/g, '');
  if (d.indexOf('66') === 0 && d.length === 11) d = '0' + d.slice(2);
  if (d.length === 9) d = '0' + d; // ชีทตัดเลข 0 หน้าเบอร์
  return d;
}

function nameKey_(v) {
  return trim_(v).replace(/\s+/g, '').toLowerCase();
}

function fmtDate_(d) {
  return d instanceof Date ? Utilities.formatDate(d, TZ, 'dd/MM/yyyy') : trim_(d);
}

function grid_(name) {
  const sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet) throw new Error('missing tab ' + name + ' (รัน setup ก่อน)');
  return { sheet: sheet, values: sheet.getDataRange().getValues(), head: sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(trim_) };
}

function settings_() {
  const out = {};
  grid_(TAB.settings).values.slice(1).forEach(function (r) { out[trim_(r[0])] = trim_(r[1]); });
  return out;
}

function tiers_() {
  const t = grid_(TAB.tiers).values.slice(1)
    .filter(function (r) { return trim_(r[0]); })
    .map(function (r) { return { name: trim_(r[0]), min: Number(r[1]) || 0, mult: Number(r[2]) || 1 }; })
    .sort(function (a, b) { return a.min - b.min; });
  return t.length ? t : [{ name: 'Silver', min: 0, mult: 1 }];
}

function tierFor_(tiers, earned) {
  let cur = tiers[0];
  tiers.forEach(function (t) { if (earned >= t.min) cur = t; });
  return cur;
}

/* ---------------- สมาชิก ---------------- */

function memberRows_() {
  const g = grid_(TAB.members);
  const col = function (n) { return g.head.indexOf(n); };
  const idx = {
    id: col('รหัสสมาชิก'), first: col('ชื่อ'), last: col('นามสกุล'), phone: col('เบอร์โทร'),
    line: col('LINE userId'), lineName: col('ชื่อ LINE'), consent: col('ยินยอมข้อมูล'), date: col('วันที่ลงทะเบียน'),
  };
  const rows = [];
  for (let r = 1; r < g.values.length; r++) {
    const v = g.values[r];
    const phone = phoneKey_(v[idx.phone]);
    if (!phone) continue;
    rows.push({
      row: r + 1, id: trim_(v[idx.id]), first: trim_(v[idx.first]), last: trim_(v[idx.last]),
      phone: phone, line: trim_(v[idx.line]), date: v[idx.date],
    });
  }
  return { sheet: g.sheet, idx: idx, rows: rows };
}

function memberByLine_(lineUserId) {
  if (!lineUserId) return null;
  const row = memberRows_().rows.filter(function (m) { return m.line === lineUserId; })[0];
  return row ? build_(row) : null;
}

// รวมแต้มของเบอร์เดียว + ประวัติล่าสุด
function pointsOf_(phone) {
  const g = grid_(TAB.points);
  const c = function (n) { return g.head.indexOf(n); };
  const iDate = c('วันที่'), iPhone = c('เบอร์โทร'), iType = c('ประเภท'), iItem = c('รายการ'), iAmt = c('ยอดเงิน'), iPts = c('แต้ม');
  const st = settings_();
  const baht = Number(st['บาทต่อแต้ม']) || 0;
  const tiers = tiers_();
  let balance = 0, earned = 0, spent = 0;
  const hist = [];
  // เรียงตามลำดับแถว: ตัวคูณของรายการอัตโนมัติใช้ระดับ ณ ตอนนั้น
  for (let r = 1; r < g.values.length; r++) {
    const v = g.values[r];
    if (phoneKey_(v[iPhone]) !== phone) continue;
    const type = trim_(v[iType]);
    const amount = Number(String(v[iAmt]).replace(/,/g, '')) || 0;
    let pts = trim_(v[iPts]) === '' ? NaN : Number(String(v[iPts]).replace(/,/g, ''));
    if (isNaN(pts)) pts = type === 'ซื้อ' && baht > 0 ? Math.floor((amount / baht) * tierFor_(tiers, earned).mult) : 0;
    let delta = pts;
    if (type === 'แลก') delta = -Math.abs(pts);
    else if (type === 'ซื้อ' || type === 'ยกมา') delta = Math.abs(pts);
    balance += delta;
    if (delta > 0) earned += delta;
    if (type === 'ซื้อ') spent += amount;
    hist.push({ type: type === 'แลก' ? 'redeem' : 'buy', date: fmtDate_(v[iDate]), item: trim_(v[iItem]) || type, points: delta, order: r });
  }
  hist.sort(function (a, b) { return b.order - a.order; });
  return { balance: balance, earned: earned, spent: spent, history: hist.slice(0, 15).map(function (h) { delete h.order; return h; }) };
}

function build_(m) {
  const p = pointsOf_(m.phone);
  const st = settings_();
  const tiers = tiers_();
  const tier = tierFor_(tiers, p.earned);
  const next = tiers.filter(function (t) { return t.min > tier.min; })[0];
  const rewards = grid_(TAB.rewards).values.slice(1)
    .filter(function (r) { return trim_(r[0]) && Number(r[1]) > 0; })
    .map(function (r) {
      const need = Number(r[1]);
      return { name: trim_(r[0]), points: need, need: Math.max(0, need - p.balance) };
    });
  return {
    id: m.id,
    name: (m.first + ' ' + m.last).trim(),
    phone: m.phone.slice(0, 3) + '-' + m.phone.slice(3, 6) + '-' + m.phone.slice(6),
    tier: tier.name,
    points: p.balance,
    totalSpent: p.spent,
    multiplier: tier.mult,
    joined: fmtDate_(m.date),
    nextTier: next ? { name: next.name, need: Math.max(0, next.min - p.earned), target: next.min } : null,
    bahtPerPoint: Number(st['บาทต่อแต้ม']) || 0,
    rule: st['กติกา'] || '',
    shopName: st['ชื่อร้าน'] || 'TCW',
    tagline: st['สโลแกน'] || '',
    rewards: rewards,
    history: p.history,
  };
}

function register_(b) {
  const lineUserId = trim_(b.lineUserId);
  const first = trim_(b.firstName).slice(0, 40);
  const last = trim_(b.lastName).slice(0, 40);
  const phone = phoneKey_(b.phone);
  if (!lineUserId) return { ok: false, error: 'bad request' };
  if (b.consent !== true) return { ok: false, error: 'กรุณาติ๊กยินยอมเก็บข้อมูลก่อนลงทะเบียน' };
  if (!first || !last || /\d/.test(first + last)) return { ok: false, error: 'กรุณากรอกชื่อและนามสกุลให้ถูกต้อง' };
  if (!/^0\d{9}$/.test(phone)) return { ok: false, error: 'เบอร์โทรต้องเป็นเบอร์มือถือ 10 หลัก' };

  const all = memberRows_();
  const mine = all.rows.filter(function (m) { return m.line === lineUserId; })[0];
  if (mine) return { ok: true, status: 'exists', member: build_(mine) };

  const byPhone = all.rows.filter(function (m) { return m.phone === phone; })[0];
  const now = new Date();
  const idx = all.idx;
  if (byPhone) {
    if (byPhone.line) return { ok: false, error: 'เบอร์นี้ลงทะเบียนกับบัญชี LINE อื่นแล้ว กรุณาติดต่อพนักงานที่ร้าน' };
    // สมาชิกเดิมของร้าน: ผูกบัญชี LINE ได้เมื่อชื่อตรงกับที่ร้านบันทึกไว้ (กันคนรู้เบอร์มาเอาแต้ม)
    if (byPhone.first && nameKey_(byPhone.first) !== nameKey_(first)) {
      return { ok: false, error: 'ชื่อไม่ตรงกับข้อมูลสมาชิกเดิมของเบอร์นี้ กรุณาติดต่อพนักงานที่ร้าน' };
    }
    const sh = all.sheet;
    const set = function (col, val) { if (col >= 0) sh.getRange(byPhone.row, col + 1).setValue(val); };
    set(idx.line, safe_(lineUserId));
    set(idx.lineName, safe_(b.displayName));
    set(idx.consent, 'ยินยอม');
    if (!byPhone.first) set(idx.first, safe_(first));
    if (!byPhone.last) set(idx.last, safe_(last));
    if (!byPhone.date) set(idx.date, now);
    if (!byPhone.id) set(idx.id, nextId_(all.rows));
    return { ok: true, status: 'linked', member: build_(memberRows_().rows.filter(function (m) { return m.line === lineUserId; })[0]) };
  }

  const values = {
    id: nextId_(all.rows), first: safe_(first), last: safe_(last), phone: phone, line: safe_(lineUserId),
    lineName: safe_(b.displayName), consent: 'ยินยอม', date: now,
  };
  const width = all.sheet.getLastColumn();
  const row = new Array(width).fill('');
  Object.keys(values).forEach(function (k) { if (idx[k] >= 0) row[idx[k]] = values[k]; });
  all.sheet.appendRow(row);
  const created = memberRows_().rows.filter(function (m) { return m.line === lineUserId; })[0];
  return { ok: true, status: 'created', member: build_(created) };
}

function nextId_(rows) {
  let max = 0;
  rows.forEach(function (m) {
    const n = Number(String(m.id).replace(/\D/g, ''));
    if (n > max) max = n;
  });
  return 'TCW' + ('000000' + (max + 1)).slice(-6);
}
