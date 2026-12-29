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
 *  - สมาชิกคือ "ร้านตัวแทน": เจ้าของร้านกรอกชื่อร้าน ที่อยู่ ชื่อ-สกุลเจ้าของ เบอร์โทรเองในหน้า LINE
 *      เจ้าหน้าที่ผูกคลัง F- ให้ที่คอลัมน์ "คลัง F-" ในแท็บ "สมาชิก" (หลายคลังคั่นด้วย , )
 *      ผูกแล้วแต้มของคลังเหล่านั้นจึงขึ้นให้ร้าน
 *  - แท็บ "รายการแต้ม": ข้อมูลยอดขายเข้าร้าน เพิ่มแถวต่อท้ายหรือนำเข้าไฟล์ (File > Import > Append to current sheet)
 *      คอลัมน์: วันที่ | คลัง F- | ประเภท | รายการ | ยอดเงิน | แต้ม
 *      ประเภท: ซื้อ (+แต้ม) · ยกมา (แต้มเดิม +) · แลก (หักแต้ม) · ปรับ (พิมพ์แต้มเป็น + หรือ − ได้)
 *      ช่อง "แต้ม" ว่างและมี "ยอดเงิน" ที่ประเภท ซื้อ → คำนวณจาก ยอดเงิน ÷ บาทต่อแต้ม × ตัวคูณของระดับ
 *  - เพิ่มร้านเดิมไว้ล่วงหน้าได้ที่แท็บ "สมาชิก" (ชื่อร้าน ชื่อเจ้าของ นามสกุล เบอร์โทร คลัง F- เว้น LINE userId)
 *      เจ้าของร้านลงทะเบียนด้วยเบอร์เดียวกันและชื่อตรงกัน ระบบผูกบัญชี LINE ให้อัตโนมัติ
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
const MEMBER_HEADERS = ['รหัสสมาชิก', 'ชื่อร้าน', 'ที่อยู่', 'จังหวัด', 'อำเภอ', 'ตำบล', 'รหัสไปรษณีย์', 'ชื่อเจ้าของ', 'นามสกุล',
  'เบอร์โทร', 'คลัง F-', 'LINE userId', 'ชื่อ LINE', 'ยินยอมข้อมูล', 'วันที่ลงทะเบียน', 'หมายเหตุ'];
const POINT_HEADERS = ['วันที่', 'คลัง F-', 'ประเภท', 'รายการ', 'ยอดเงิน', 'แต้ม'];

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
  // เบอร์โทรและรหัสไปรษณีย์เก็บเป็นข้อความ (กันชีทตัดเลข 0 หน้า)
  const mh = MEMBER_HEADERS;
  ss.getSheetByName(TAB.members).getRange(1, mh.indexOf('เบอร์โทร') + 1, 2000, 1).setNumberFormat('@');
  ss.getSheetByName(TAB.members).getRange(1, mh.indexOf('รหัสไปรษณีย์') + 1, 2000, 1).setNumberFormat('@');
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

/* ---------------- นำเข้ารายงานยอดขาย ----------------
 * วิธีใช้: เปิดไฟล์ CSV "รายงานยอดขายแสดง Serial" ด้วย Excel → คัดลอกทั้งหมด (รวมหัวตาราง)
 *         วางที่ A1 ของแท็บ "ยอดขาย" (สร้างอัตโนมัติ) → เมนู "TCW CRM" > "นำเข้ายอดขาย → แต้ม"
 * กติกา: นับทั้งบิล CA… และ CO… · เฉพาะแถวที่มี Serial (แถวแยกวิธีชำระเงินไม่นับ) · เฉพาะคลังที่ขึ้นต้น F-
 * ความปลอดภัย: ไม่เก็บ Serial/IMEI ลงรายการแต้ม และล้างแท็บ "ยอดขาย" ทันทีหลังนำเข้า
 * กันซ้ำ: คีย์ = เลขที่เอกสาร + ลำดับเครื่องในบิล · นำเข้าไฟล์ช่วงวันที่ทับกันได้ แต้มไม่เบิ้ล
 * แต้มต่อเครื่อง (ดู salePoints_): Apple = 0.25 · Android ราคา <7,000 = 0.25 · 7,000–9,999 = 0.5 · ≥10,000 = 1
 *       ใช้ราคาต่อเครื่องในแถวนั้น (บิล CO ราคาขายส่ง, บิล CA ราคาเต็ม)
 */

function salePoints_(name, price) {
  if (/^\s*(APPLE|IPHONE|IPAD)/i.test(name)) return 0.25;
  if (price >= 10000) return 1;
  if (price >= 7000) return 0.5;
  return 0.25;
}

const SALES_TAB = 'ยอดขาย';
const COL_SALES = { doc: 1, date: 2, serial: 3, name: 5, price: 6, qty: 7, wh: 12 }; // ตำแหน่งคอลัมน์ (เริ่ม 0)

function onOpen() {
  SpreadsheetApp.getUi().createMenu('TCW CRM')
    .addItem('นำเข้ายอดขาย → แต้ม', 'importSales')
    .addItem('ดูคลังที่ยังไม่ผูกร้าน', 'showUnlinked')
    .addItem('ตั้งเตือนแคมเปญอัตโนมัติ (30 วันก่อนหมดเวลา)', 'installReminderTrigger')
    .addToUi();
}

/* ---------------- ช่วยผูกคลัง F- กับร้าน ----------------
 * สร้างแท็บ "คลังที่ยังไม่ผูก": คลัง F- ที่มีแต้มแต่ยังไม่อยู่ในช่อง "คลัง F-" ของร้านใดเลย เรียงตามแต้ม
 * พร้อม "ร้านที่น่าจะตรง" (เทียบชื่อร้านที่ลงทะเบียนกับชื่อท้ายรหัสคลัง) ให้เจ้าหน้าที่ตรวจแล้วคัดลอกรหัสไปวางเอง
 * ระบบไม่ผูกให้อัตโนมัติ เพราะชื่อคลังซ้ำ/คล้ายกันได้ และผูกผิดร้านแต้มจะไปขึ้นให้คนผิด
 */
function whLabel_(wh) {
  const m = /^F-[^-\s]*[-\s]?(.*)$/i.exec(wh);
  return nameKey_(m ? m[1] : wh);
}

function lcs_(a, b) {
  let best = 0;
  let prev = new Array(b.length + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    const cur = new Array(b.length + 1).fill(0);
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) { cur[j] = prev[j - 1] + 1; if (cur[j] > best) best = cur[j]; }
    }
    prev = cur;
  }
  return best;
}

function showUnlinked() {
  const r = buildUnlinked_();
  SpreadsheetApp.getUi().alert('สร้างแท็บ "คลังที่ยังไม่ผูก" แล้ว: ' + r.count + ' คลังที่ยังไม่ผูกร้านใด\nร้านที่ลงทะเบียนแต่ยังไม่มีคลัง: ' + r.noWh + ' ร้าน');
}

// สร้าง/รีเฟรชแท็บ "คลังที่ยังไม่ผูก" (เรียกอัตโนมัติหลังนำเข้ายอดขายด้วย)
function buildUnlinked_() {
  const ss = SpreadsheetApp.getActive();
  const members = memberRows_().rows;
  const linked = {};
  members.forEach(function (m) { m.wh.forEach(function (w) { linked[w] = true; }); });
  const g = grid_(TAB.points);
  const iWh = g.head.indexOf('คลัง F-'), iPts = g.head.indexOf('แต้ม'), iType = g.head.indexOf('ประเภท');
  const sum = {};
  for (let r = 1; r < g.values.length; r++) {
    const w = trim_(g.values[r][iWh]).toUpperCase();
    if (!w || linked[w] || trim_(g.values[r][iType]) !== 'ซื้อ') continue;
    const s = sum[w] || (sum[w] = { units: 0, pts: 0 });
    s.units += 1;
    s.pts += Number(g.values[r][iPts]) || 0;
  }
  const list = Object.keys(sum).map(function (w) { return { wh: w, units: sum[w].units, pts: sum[w].pts }; })
    .sort(function (a, b) { return b.pts - a.pts; });
  const out = list.map(function (x) {
    const label = whLabel_(x.wh);
    let best = null, bestScore = 0;
    members.forEach(function (m) {
      const key = nameKey_(m.store);
      if (!key || !label) return;
      const s = lcs_(label, key);
      if (s > bestScore) { bestScore = s; best = m; }
    });
    const ok = best && bestScore >= 4;
    return [x.wh, x.units, x.pts, ok ? best.store : '', ok ? best.phone : ''];
  });
  let sh = ss.getSheetByName('คลังที่ยังไม่ผูก');
  if (!sh) sh = ss.insertSheet('คลังที่ยังไม่ผูก');
  sh.clear();
  sh.getRange(1, 1, 1, 5).setValues([['คลัง F- (คัดลอกไปวางในแท็บ สมาชิก)', 'จำนวนเครื่อง', 'แต้มรวม', 'ร้านที่น่าจะตรง (ตรวจก่อนวาง)', 'เบอร์ร้านนั้น']]).setFontWeight('bold');
  if (out.length) {
    sh.getRange(2, 1, out.length, 1).setNumberFormat('@');
    sh.getRange(2, 4, out.length, 2).setNumberFormat('@');
    sh.getRange(2, 1, out.length, 5).setValues(out);
  }
  sh.setFrozenRows(1);
  const noWh = members.filter(function (m) { return !m.wh.length; }).length;
  return { count: out.length, noWh: noWh };
}

function importSales() {
  const ss = SpreadsheetApp.getActive();
  const ui = SpreadsheetApp.getUi();
  let src = ss.getSheetByName(SALES_TAB);
  if (!src) {
    ss.insertSheet(SALES_TAB);
    ui.alert('สร้างแท็บ "ยอดขาย" แล้ว วางรายงานยอดขาย (รวมหัวตาราง) ที่ A1 แล้วสั่งนำเข้าอีกครั้ง');
    return;
  }
  const data = src.getDataRange().getValues();
  if (data.length < 2) { ui.alert('แท็บ "ยอดขาย" ว่าง'); return; }
  const st = settings_();
  const pts = ensure_(ss, TAB.points, POINT_HEADERS);
  let head = pts.getRange(1, 1, 1, pts.getLastColumn()).getValues()[0].map(trim_);
  if (head.indexOf('อ้างอิง') < 0) { pts.getRange(1, head.length + 1).setValue('อ้างอิง').setFontWeight('bold'); head.push('อ้างอิง'); }
  const iRef = head.indexOf('อ้างอิง');
  const seen = {};
  if (pts.getLastRow() > 1) pts.getRange(2, iRef + 1, pts.getLastRow() - 1, 1).getValues().forEach(function (r) { if (r[0]) seen[r[0]] = true; });
  const perDoc = {};
  const rows = [];
  const gains = {}; // แต้มใหม่ของแต่ละคลังในรอบนี้ (ไว้แจ้งลูกค้า)
  let skipped = 0, dup = 0;
  for (let i = 1; i < data.length; i++) {
    const v = data[i];
    const doc = trim_(v[COL_SALES.doc]).toUpperCase();
    const wh = trim_(v[COL_SALES.wh]).toUpperCase();
    if (!trim_(v[COL_SALES.serial]) || !/^C[AO]/.test(doc) || wh.indexOf('F-') !== 0) { skipped++; continue; }
    perDoc[doc] = (perDoc[doc] || 0) + 1;
    const ref = doc + '#' + perDoc[doc];
    if (seen[ref]) { dup++; continue; }
    seen[ref] = true;
    const qty = Number(String(v[COL_SALES.qty]).replace(/,/g, '')) || 1;
    const amount = (Number(String(v[COL_SALES.price]).replace(/,/g, '')) || 0) * qty;
    const d = v[COL_SALES.date];
    const row = new Array(head.length).fill('');
    row[head.indexOf('วันที่')] = d instanceof Date ? d : trim_(d);
    row[head.indexOf('คลัง F-')] = wh;
    row[head.indexOf('ประเภท')] = 'ซื้อ';
    row[head.indexOf('รายการ')] = safe_(v[COL_SALES.name]);
    row[head.indexOf('ยอดเงิน')] = amount;
    const earned = salePoints_(trim_(v[COL_SALES.name]), Number(String(v[COL_SALES.price]).replace(/,/g, '')) || 0) * qty;
    row[head.indexOf('แต้ม')] = earned;
    gains[wh] = (gains[wh] || 0) + earned;
    row[iRef] = ref;
    rows.push(row);
  }
  if (rows.length) pts.getRange(pts.getLastRow() + 1, 1, rows.length, head.length).setValues(rows);
  src.clear(); // ล้างข้อมูลที่มี Serial ทิ้งทันที
  const un = buildUnlinked_(); // รีเฟรชแท็บ "คลังที่ยังไม่ผูก" ให้ตรงกับแต้มล่าสุดทันที
  ui.alert('นำเข้าแล้ว ' + rows.length + ' เครื่อง · ซ้ำ(ข้าม) ' + dup + ' · ไม่เข้าเงื่อนไข ' + skipped +
    '\nอัปเดตแท็บ "คลังที่ยังไม่ผูก" แล้ว: ค้างผูก ' + un.count + ' คลัง');
  if (rows.length) notifyGains_(gains, ui);
}

/* ---------------- แจ้งแต้มใหม่เข้า LINE ลูกค้า (ถามยืนยันก่อนส่งทุกครั้ง) ----------------
 * ส่งผ่านเว็บบอท /api/crm-notify (ใช้ CRM_API_KEY เดียวกัน) · ข้อความสั้น 1 ข้อความต่อร้านต่อรอบนำเข้า
 * ตั้ง Script property NOTIFY_URL ได้ถ้าโดเมนเปลี่ยน (ค่าเริ่มต้นด้านล่าง)
 */
const NOTIFY_URL_DEFAULT = 'https://bot-linetcw.vercel.app/api/crm-notify';

function notifyGains_(gains, ui) {
  const items = [];
  memberRows_().rows.forEach(function (m) {
    if (!m.line) return;
    let gained = 0;
    m.wh.forEach(function (w) { gained += gains[w] || 0; });
    if (gained <= 0) return;
    const built = build_(m);
    items.push({ userId: m.line, gained: gained, balance: built.points, tier: built.tier, store: m.store });
  });
  if (!items.length) { ui.alert('ไม่มีร้านที่ผูก LINE และได้แต้มใหม่ในรอบนี้ จึงไม่มีอะไรให้แจ้ง'); return; }
  const preview = items.slice(0, 10).map(function (i) { return '• ' + (i.store || '(ไม่มีชื่อร้าน)') + ' +' + i.gained; }).join('\n');
  const ans = ui.alert('แจ้งแต้มใหม่เข้า LINE',
    'จะส่งข้อความสั้นถึง ' + items.length + ' ร้าน\n' + preview + (items.length > 10 ? '\n…และอีก ' + (items.length - 10) + ' ร้าน' : '') +
    '\n\n(ถ้าเป็นการนำเข้ายอดย้อนหลังครั้งแรก ควรกด "ไม่ส่ง")\nส่งเลยไหม?', ui.ButtonSet.YES_NO);
  if (ans !== ui.Button.YES) { ui.alert('ไม่ได้ส่งข้อความ'); return; }
  const props = PropertiesService.getScriptProperties();
  const url = props.getProperty('NOTIFY_URL') || NOTIFY_URL_DEFAULT;
  const payload = {
    key: props.getProperty('CRM_API_KEY'),
    items: items.map(function (i) { return { userId: i.userId, gained: i.gained, balance: i.balance, tier: i.tier }; }),
  };
  const res = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true,
  });
  let r = {};
  try { r = JSON.parse(res.getContentText()); } catch (e) { /* ignore */ }
  ui.alert(r.ok ? 'ส่งแล้ว ' + r.sent + ' ร้าน · ส่งไม่สำเร็จ ' + r.failed : 'ส่งไม่สำเร็จ: ' + (r.error || res.getResponseCode()));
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
    if (b.action === 'adminList') return out_(adminList_());
    if (b.action === 'adminMember') return out_(adminMember_(trim_(b.id)));
    if (b.action === 'adminWhIndex') return out_(adminWhIndex_());
    if (b.action === 'adminLine') return out_(adminLine_(trim_(b.id)));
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

// คลัง F- หลายคลังคั่นด้วย , ; หรือขึ้นบรรทัดใหม่ → รายการตัวพิมพ์ใหญ่ ไม่มีช่องว่างหัวท้าย
function whList_(v) {
  return trim_(v).split(/[,;\n]+/).map(function (x) { return trim_(x).toUpperCase(); }).filter(Boolean);
}

function nameKey_(v) {
  return trim_(v).replace(/\s+/g, '').toLowerCase();
}

function fmtDate_(d) {
  return d instanceof Date ? Utilities.formatDate(d, TZ, 'dd/MM/yyyy') : trim_(d);
}

let GRID_CACHE = null; // เปิดเฉพาะตอนดึงรายการร้านทั้งหมด (อ่านแต่ละแท็บครั้งเดียว) · ห้ามเปิดตอนมีการเขียนชีต

function grid_(name) {
  if (GRID_CACHE && GRID_CACHE[name]) return GRID_CACHE[name];
  const sheet = SpreadsheetApp.getActive().getSheetByName(name);
  if (!sheet) throw new Error('missing tab ' + name + ' (รัน setup ก่อน)');
  const g = { sheet: sheet, values: sheet.getDataRange().getValues(), head: sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(trim_) };
  if (GRID_CACHE) GRID_CACHE[name] = g;
  return g;
}

/* ---------------- สำหรับหน้าแอดมิน (เว็บบอทตรวจรหัสผ่านแอดมินแล้วเรียกมา) ---------------- */

function adminList_() {
  GRID_CACHE = {};
  try {
    const list = memberRows_().rows.map(function (m) {
      const p = pointsOf_(m.wh);
      const tier = tierFor_(tiers_(), p.earned);
      return {
        id: m.id, store: m.store, owner: (m.first + ' ' + m.last).trim(), phone: m.phone,
        wh: m.wh.length, linked: !!m.line, points: p.balance, tier: tier.name,
      };
    });
    return { ok: true, members: list };
  } finally {
    GRID_CACHE = null;
  }
}

function adminMember_(id) {
  const all = memberRows_().rows;
  const m = all.filter(function (x) { return x.id && x.id === id; })[0];
  if (!m) return { ok: false, error: 'ไม่พบร้านนี้' };
  const card = build_(m);
  return { ok: true, member: card, info: { store: m.store, owner: (m.first + ' ' + m.last).trim(), phoneFull: m.phone, wh: m.wh, linked: !!m.line } };
}

// ดัชนีร้าน (รหัสสมาชิก ชื่อร้าน คลัง F- สถานะผูก LINE) ไว้จับคู่สลิปค่าคอม · ไม่มีชื่อเจ้าของ/เบอร์/LINE userId
function adminWhIndex_() {
  GRID_CACHE = {};
  try {
    const list = memberRows_().rows.filter(function (m) { return m.id; }).map(function (m) {
      return { id: m.id, store: m.store, wh: m.wh, linked: !!m.line };
    });
    return { ok: true, index: list };
  } finally {
    GRID_CACHE = null;
  }
}

// LINE userId ของร้าน (ใช้ฝั่งเซิร์ฟเวอร์เว็บบอทเท่านั้น เพื่อส่งสลิป · ไม่ส่งไปเบราว์เซอร์)
function adminLine_(id) {
  const m = memberRows_().rows.filter(function (x) { return x.id && x.id === id; })[0];
  if (!m) return { ok: false, error: 'ไม่พบร้านนี้' };
  if (!m.line) return { ok: false, error: 'ร้านนี้ยังไม่ผูก LINE' };
  return { ok: true, userId: m.line };
}

function settings_() {
  const out = {};
  grid_(TAB.settings).values.slice(1).forEach(function (r) { out[trim_(r[0])] = trim_(r[1]); });
  return out;
}

/* ---------------- ระยะเวลาสะสมแต้ม ----------------
 * ค่าตั้งต้น 1 ธ.ค. 2026 (2569) – 30 พ.ย. 2027 (2570) · เปลี่ยนได้ที่แท็บ "ตั้งค่า": หัวข้อ "เริ่มสะสม" / "สิ้นสุดสะสม" (พิมพ์เป็น ปปปป-ดด-วว แบบ ค.ศ. เช่น 2027-11-30)
 * daysLeft: จำนวนวันที่เหลือจนถึงวันสิ้นสุด (0 = วันสุดท้าย, ติดลบ = หมดเวลาแล้ว)
 */
const CAMPAIGN_DEFAULT = { start: '2026-12-01', end: '2027-11-30' };

function ymd_(v, fallback) {
  if (v instanceof Date) return Utilities.formatDate(v, TZ, 'yyyy-MM-dd');
  const s = trim_(v);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : fallback;
}

function campaign_() {
  const st = settings_();
  const start = ymd_(st['เริ่มสะสม'], CAMPAIGN_DEFAULT.start);
  const end = ymd_(st['สิ้นสุดสะสม'], CAMPAIGN_DEFAULT.end);
  const today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd');
  const day = function (s) { return Date.parse(s + 'T00:00:00Z'); };
  return { start: start, end: end, daysLeft: Math.round((day(end) - day(today)) / 86400000), started: today >= start };
}

/* ---------------- แจ้งเตือนก่อนหมดเวลาสะสม 30 วัน (อัตโนมัติ) ----------------
 * ติดตั้งครั้งเดียวจากเมนู "ตั้งเตือนแคมเปญอัตโนมัติ" → ตั้งทริกเกอร์รายวันเวลา ~9 โมง
 * เมื่อเหลือ 1–30 วันจะส่งข้อความสั้นถึงทุกร้านที่ผูก LINE ครั้งเดียว (จำสถานะด้วย Script property กันส่งซ้ำ)
 */
function installReminderTrigger() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'campaignReminder') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('campaignReminder').timeBased().everyDays(1).atHour(9).create();
  SpreadsheetApp.getUi().alert('ตั้งเตือนอัตโนมัติแล้ว: ระบบตรวจทุกวัน และจะส่งแจ้งเตือนครั้งเดียวเมื่อเหลือไม่เกิน 30 วันก่อนหมดเวลาสะสม');
}

function campaignReminder() {
  const c = campaign_();
  if (!(c.daysLeft > 0 && c.daysLeft <= 30)) return;
  const props = PropertiesService.getScriptProperties();
  const flag = 'REMIND_SENT_' + c.end;
  if (props.getProperty(flag)) return;
  const items = [];
  memberRows_().rows.forEach(function (m) {
    if (!m.line) return;
    const b = build_(m);
    items.push({ userId: m.line, balance: b.points, tier: b.tier });
  });
  if (!items.length) return;
  const url = props.getProperty('NOTIFY_URL') || NOTIFY_URL_DEFAULT;
  let okAll = true;
  for (let i = 0; i < items.length; i += 300) {
    const res = UrlFetchApp.fetch(url, {
      method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      payload: JSON.stringify({ key: props.getProperty('CRM_API_KEY'), kind: 'expiry', end: c.end, daysLeft: c.daysLeft, items: items.slice(i, i + 300) }),
    });
    let r = {};
    try { r = JSON.parse(res.getContentText()); } catch (e) { /* ignore */ }
    if (!r.ok) okAll = false;
  }
  if (okAll) props.setProperty(flag, Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'));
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
    id: col('รหัสสมาชิก'), store: col('ชื่อร้าน'), address: col('ที่อยู่'), province: col('จังหวัด'), district: col('อำเภอ'),
    subdistrict: col('ตำบล'), postcode: col('รหัสไปรษณีย์'), first: col('ชื่อเจ้าของ'), last: col('นามสกุล'),
    phone: col('เบอร์โทร'), wh: col('คลัง F-'), line: col('LINE userId'), lineName: col('ชื่อ LINE'),
    consent: col('ยินยอมข้อมูล'), date: col('วันที่ลงทะเบียน'),
  };
  const get = function (v, i) { return i < 0 ? '' : trim_(v[i]); };
  const rows = [];
  for (let r = 1; r < g.values.length; r++) {
    const v = g.values[r];
    const phone = phoneKey_(v[idx.phone]);
    if (!phone) continue;
    rows.push({
      row: r + 1, id: get(v, idx.id), store: get(v, idx.store), first: get(v, idx.first), last: get(v, idx.last),
      phone: phone, wh: whList_(get(v, idx.wh)), line: get(v, idx.line), date: idx.date < 0 ? '' : v[idx.date],
      blank: { address: !get(v, idx.address), province: !get(v, idx.province), district: !get(v, idx.district),
        subdistrict: !get(v, idx.subdistrict), postcode: !get(v, idx.postcode), store: !get(v, idx.store) },
    });
  }
  return { sheet: g.sheet, idx: idx, rows: rows };
}

function memberByLine_(lineUserId) {
  if (!lineUserId) return null;
  const row = memberRows_().rows.filter(function (m) { return m.line === lineUserId; })[0];
  return row ? build_(row) : null;
}

// รวมแต้มของร้าน (ทุกคลัง F- ที่ผูกไว้) + ประวัติล่าสุด · ยังไม่ผูกคลัง = 0 แต้ม
function pointsOf_(warehouses) {
  const want = {};
  warehouses.forEach(function (w) { want[w] = true; });
  const g = grid_(TAB.points);
  const c = function (n) { return g.head.indexOf(n); };
  const iDate = c('วันที่'), iWh = c('คลัง F-'), iType = c('ประเภท'), iItem = c('รายการ'), iAmt = c('ยอดเงิน'), iPts = c('แต้ม');
  const st = settings_();
  const baht = Number(st['บาทต่อแต้ม']) || 0;
  const tiers = tiers_();
  let balance = 0, earned = 0, spent = 0;
  const hist = [];
  // เรียงตามลำดับแถว: ตัวคูณของรายการอัตโนมัติใช้ระดับ ณ ตอนนั้น
  for (let r = 1; r < g.values.length; r++) {
    const v = g.values[r];
    if (iWh < 0 || !want[trim_(v[iWh]).toUpperCase()]) continue;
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
  const p = pointsOf_(m.wh);
  const st = settings_();
  const tiers = tiers_();
  const tier = tierFor_(tiers, p.earned);
  const next = tiers.filter(function (t) { return t.min > tier.min; })[0];
  const rewards = grid_(TAB.rewards).values.slice(1)
    .filter(function (r) { return trim_(r[0]) && Number(r[1]) > 0; })
    .map(function (r) {
      const need = Number(r[1]);
      // สิทธิ์ทริป: ได้เมื่อ "แต้มสะสมทั้งหมด" ถึงเกณฑ์ (ไม่หักแต้ม)
      // คอลัมน์ C (ไม่บังคับ) "แสดงเมื่อสะสมถึง": ซ่อนแถวนี้จนกว่าแต้มสะสมจะถึงค่านี้
      return { name: trim_(r[0]), points: need, need: Math.max(0, need - p.earned), reveal: Number(r[2]) || 0 };
    });
  // สรุปสิทธิ์: แต่ละแถวในแท็บ "ของรางวัล" = 1 ที่นั่ง · แถวที่ชื่อปลายทางเดียวกันนับรวมกัน
  const seats = {}, order = [];
  rewards.forEach(function (r) {
    if (r.need !== 0) return;
    const key = r.name.replace(/\s*(เพิ่ม(อีก)?\s*)?\d*\s*ที่นั่ง\s*$/, '').trim();
    if (!seats[key]) { seats[key] = 0; order.push(key); }
    seats[key] += 1;
  });
  // ลูกค้าเลือกไปได้ทริปเดียว: ถ้าปลดล็อกมากกว่า 1 ปลายทาง แสดงเป็นตัวเลือก "หรือ" พร้อมจำนวนที่นั่งของแต่ละทริป
  const parts = order.map(function (k) { return k + ' ' + seats[k] + ' ที่นั่ง'; });
  // แสดงรายละเอียดสิทธิ์/เลือกทริปเมื่อมีแถวที่ซ่อนไว้ถูกเปิดแล้วเท่านั้น (เช่น สะสมถึง 300)
  const detail = rewards.some(function (r) { return r.reveal > 0 && p.earned >= r.reveal; });
  const entitlement = !detail ? '' : parts.length > 1 ? 'เลือกทริปใดทริปหนึ่ง: ' + parts.join(' หรือ ') : parts.join('');
  return {
    id: m.id,
    name: m.store || (m.first + ' ' + m.last).trim(),
    phone: m.phone.slice(0, 3) + '-' + m.phone.slice(3, 6) + '-' + m.phone.slice(6),
    tier: tier.name,
    points: p.balance,
    totalSpent: p.spent,
    multiplier: tier.mult,
    joined: fmtDate_(m.date),
    nextTier: next ? { name: next.name, need: Math.max(0, next.min - p.earned), target: next.min } : null,
    bahtPerPoint: Number(st['บาทต่อแต้ม']) || 0,
    rule: st['กติกา'] || '',
    campaign: campaign_(),
    shopName: st['ชื่อร้าน'] || 'TCW',
    tagline: st['สโลแกน'] || '',
    rewards: rewards.filter(function (r) { return p.earned >= r.reveal; }).map(function (r) { return { name: r.name, points: r.points, need: r.need }; }),
    entitlement: entitlement,
    totalEarned: p.earned,
    history: p.history,
  };
}

function register_(b) {
  const lineUserId = trim_(b.lineUserId);
  const store = trim_(b.storeName).slice(0, 80);
  const address = trim_(b.address).slice(0, 200);
  const province = trim_(b.province).slice(0, 60);
  const district = trim_(b.district).slice(0, 60);
  const subdistrict = trim_(b.subdistrict).slice(0, 60);
  const postcode = trim_(b.postcode).replace(/\D/g, '').slice(0, 5);
  const first = trim_(b.firstName).slice(0, 40);
  const last = trim_(b.lastName).slice(0, 40);
  const phone = phoneKey_(b.phone);
  if (!lineUserId) return { ok: false, error: 'bad request' };
  if (b.consent !== true) return { ok: false, error: 'กรุณาติ๊กยินยอมเก็บข้อมูลก่อนลงทะเบียน' };
  if (!store) return { ok: false, error: 'กรุณากรอกชื่อร้าน' };
  if (!province || !district || !subdistrict || postcode.length !== 5) return { ok: false, error: 'กรุณาเลือกจังหวัด อำเภอ ตำบล ให้ครบ' };
  if (!first || !last || /\d/.test(first + last)) return { ok: false, error: 'กรุณากรอกชื่อและนามสกุลเจ้าของร้านให้ถูกต้อง' };
  if (!/^0\d{9}$/.test(phone)) return { ok: false, error: 'เบอร์โทรต้องเป็นเบอร์มือถือ 10 หลัก' };

  const all = memberRows_();
  const mine = all.rows.filter(function (m) { return m.line === lineUserId; })[0];
  if (mine) return { ok: true, status: 'exists', member: build_(mine) };

  const byPhone = all.rows.filter(function (m) { return m.phone === phone; })[0];
  const now = new Date();
  const idx = all.idx;
  const sh = all.sheet;
  if (byPhone) {
    if (byPhone.line) return { ok: false, error: 'เบอร์นี้ลงทะเบียนกับบัญชี LINE อื่นแล้ว กรุณาติดต่อพนักงานที่ร้าน' };
    // ร้านที่เจ้าหน้าที่บันทึกไว้ก่อน: ผูกบัญชี LINE ได้เมื่อชื่อเจ้าของตรงกัน (กันคนรู้เบอร์มาเอาแต้ม)
    if (byPhone.first && nameKey_(byPhone.first) !== nameKey_(first)) {
      return { ok: false, error: 'ชื่อไม่ตรงกับข้อมูลร้านเดิมของเบอร์นี้ กรุณาติดต่อพนักงานที่ร้าน' };
    }
    const set = function (col, val) { if (col >= 0) sh.getRange(byPhone.row, col + 1).setValue(val); };
    set(idx.line, safe_(lineUserId));
    set(idx.lineName, safe_(b.displayName));
    set(idx.consent, 'ยินยอม');
    if (!byPhone.first) set(idx.first, safe_(first));
    if (!byPhone.last) set(idx.last, safe_(last));
    if (byPhone.blank.store) set(idx.store, safe_(store));
    if (byPhone.blank.address) set(idx.address, safe_(address));
    if (byPhone.blank.province) set(idx.province, safe_(province));
    if (byPhone.blank.district) set(idx.district, safe_(district));
    if (byPhone.blank.subdistrict) set(idx.subdistrict, safe_(subdistrict));
    if (byPhone.blank.postcode) set(idx.postcode, postcode);
    if (!byPhone.date) set(idx.date, now);
    if (!byPhone.id) set(idx.id, nextId_(all.rows));
    return { ok: true, status: 'linked', member: build_(memberRows_().rows.filter(function (m) { return m.line === lineUserId; })[0]) };
  }

  const values = {
    id: nextId_(all.rows), store: safe_(store), address: safe_(address), province: safe_(province), district: safe_(district),
    subdistrict: safe_(subdistrict), postcode: postcode, first: safe_(first), last: safe_(last), phone: phone,
    line: safe_(lineUserId), lineName: safe_(b.displayName), consent: 'ยินยอม', date: now,
  };
  const row = new Array(sh.getLastColumn()).fill('');
  Object.keys(values).forEach(function (k) { if (idx[k] >= 0) row[idx[k]] = values[k]; });
  sh.appendRow(row);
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
