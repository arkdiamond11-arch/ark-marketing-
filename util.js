/* ============================================================
   Shared helpers for the add-on screens + Business details.
   Loaded after orders.js and before app.js. Uses app.js helpers
   ($, db, S, esc, toast, showSub …) only at call time.
   ============================================================ */
'use strict';

/* register a handler for <… data-action="name"> */
function onAct(name, fn) { window.ACTIONS[name] = fn; }

function isOwner() { return !!(S.me && S.me.role === 'owner'); }

/* leave the current sub-screen (same as the ‹ back arrow) */
function backOne() {
  if (!S.sub.length) return;
  S.suppressPop = true;
  try { history.back(); } catch (_) {}
  goBack();
}

/* ---------------- dates ---------------- */
function ymd(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function monthStart(d) {
  d = d ? new Date(d) : new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
}
function addMonths(ms, n) {
  const d = new Date(ms + 'T00:00:00');
  d.setMonth(d.getMonth() + n);
  return monthStart(d);
}
function monthLabel(ms) {
  return new Date(ms + 'T00:00:00').toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}
function daysInMonth(ms) {
  const d = new Date(ms + 'T00:00:00');
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}
/* the moment a local calendar day starts, as an ISO timestamp */
function dayStartISO(ds) { return new Date(ds + 'T00:00:00').toISOString(); }
function fmtDLong(ds) {
  if (!ds) return '';
  const d = new Date(String(ds).length === 10 ? ds + 'T00:00:00' : ds);
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}
function fmtTime(iso) {
  return new Date(iso).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
}
function daysBetween(a, b) { return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000); }

/* ---------------- periods (reports) ---------------- */
const ACC_PERIODS = [['today', 'Today'], ['7d', '7 days'], ['month', 'This month'], ['lastmonth', 'Last month'], ['fy', 'This year'], ['all', 'All'], ['custom', 'Dates']];
/* financial year: 1 April – 31 March */
function fyStart() {
  const d = new Date();
  const y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1;
  return y + '-04-01';
}
function periodRange(p, from, to) {
  const t = todayStr();
  if (p === 'today') return [t, t];
  if (p === '7d') return [todayStr(-6), t];
  if (p === 'month') return [monthStart(), t];
  if (p === 'lastmonth') { const s = addMonths(monthStart(), -1); return [s, todayStr(-new Date().getDate())]; }
  if (p === 'fy') return [fyStart(), t];
  if (p === 'custom') return [from || null, to || null];
  return [null, null];
}
function rangeLabel(r) {
  if (!r[0] && !r[1]) return 'All dates';
  if (r[0] === r[1]) return fmtDLong(r[0]);
  return (r[0] ? fmtD(r[0]) : '…') + ' – ' + (r[1] ? fmtD(r[1]) : '…');
}
function inRange(q, col, r) {
  if (r[0]) q = q.gte(col, r[0]);
  if (r[1]) q = q.lte(col, r[1]);
  return q;
}

/* ---------------- phone / WhatsApp / maps ---------------- */
function waUrl(mobile, text) {
  const m = normMobile(mobile || '');
  return 'https://wa.me/' + (isIndianMobile(m) ? '91' + m : '') + '?text=' + encodeURIComponent(text || '');
}
function openWa(mobile, text) { window.open(waUrl(mobile, text), '_blank'); }
function telHref(m) { const d = normMobile(m); return 'tel:' + (d || String(m || '')); }
function mapsSearchUrl(lat, lng) { return 'https://www.google.com/maps/search/?api=1&query=' + lat + ',' + lng; }
function mapsDirUrl(lat, lng) { return 'https://www.google.com/maps/dir/?api=1&destination=' + lat + ',' + lng; }
function distKm(lat1, lng1, lat2, lng2) {
  const R = 6371, toR = Math.PI / 180;
  const dLat = (lat2 - lat1) * toR, dLng = (lng2 - lng1) * toR;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toR) * Math.cos(lat2 * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
function fmtDist(km) { return km < 1 ? Math.round(km * 1000) + ' m' : (Math.round(km * 10) / 10) + ' km'; }

/* ---------------- files ---------------- */
function downloadBlob(blob, filename) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}
/* Share a file to WhatsApp etc. where the phone allows it; otherwise download it. */
async function shareBlob(blob, filename, text) {
  try {
    const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: filename, text: text || '' });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancelled';
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}
function safeFileName(s) {
  return String(s || 'file').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

/* signed photo links, cached for 50 minutes */
const SIGNED = new Map();
async function signedUrls(bucket, paths) {
  const out = new Map();
  const need = [];
  const now = Date.now();
  (paths || []).filter(Boolean).forEach((p) => {
    const c = SIGNED.get(bucket + '|' + p);
    if (c && c.exp > now) out.set(p, c.url); else need.push(p);
  });
  for (let i = 0; i < need.length; i += 100) {
    const { data } = await db.storage.from(bucket).createSignedUrls(need.slice(i, i + 100), 3600);
    (data || []).forEach((d) => {
      if (d && d.signedUrl) {
        out.set(d.path, d.signedUrl);
        SIGNED.set(bucket + '|' + d.path, { url: d.signedUrl, exp: now + 50 * 60000 });
      }
    });
  }
  return out;
}

/* every row of a query, 1000 at a time (the server sends at most 1000 per request).
   makeQuery() must build a fresh, ordered query each time. */
async function fetchPaged(makeQuery, max) {
  const out = [];
  for (let from = 0; from < (max || 50000); from += 1000) {
    const { data, error } = await makeQuery().range(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}

/* ---------------- small UI bits ---------------- */
function loadingHTML() { return '<div class="empty">Loading…</div>'; }
/* progress bar: actual of target, coloured by whether it keeps pace with the month */
function progressHTML(label, actual, target, fmt, pace) {
  const a = num(actual), t = num(target);
  const pct = t > 0 ? Math.min(100, Math.round(a / t * 100)) : 0;
  const ok = t <= 0 || a >= t * (pace == null ? 1 : pace) - 1e-9;
  const f = fmt || ((x) => String(Math.round(x)));
  return '<div class="pg-row"><div class="pg-top"><span>' + esc(label) + '</span><b>' + esc(f(a)) +
    (t > 0 ? ' <span class="pg-of">/ ' + esc(f(t)) + '</span>' : '') + '</b></div>' +
    (t > 0 ? '<div class="pg-bar"><i class="' + (a >= t ? 'done' : ok ? 'ok' : 'behind') + '" style="width:' + pct + '%"></i></div>' : '') +
    '</div>';
}

/* ---------------- GST state codes ---------------- */
const GST_STATE_CODES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka',
  '30': 'Goa', '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry',
  '35': 'Andaman and Nicobar Islands', '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh',
};
function isValidGstin(g) { return /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(g || '').trim().toUpperCase()); }
function stateCodeFor(stateName, gstin) {
  const g = String(gstin || '').trim();
  if (/^\d{2}/.test(g) && GST_STATE_CODES[g.slice(0, 2)]) return g.slice(0, 2);
  const s = String(stateName || '').trim().toLowerCase();
  if (!s) return '';
  const hit = Object.keys(GST_STATE_CODES).find((k) => GST_STATE_CODES[k].toLowerCase() === s);
  return hit || '';
}
function stateFromGstin(gstin) {
  const g = String(gstin || '').trim();
  return /^\d{2}/.test(g) ? (GST_STATE_CODES[g.slice(0, 2)] || '') : '';
}

/* ============================================================
   BUSINESS DETAILS (owner) — printed on slips, quotations, challans
   ============================================================ */
/* returns the row, or null when it could not be read — then what was loaded before stays */
async function loadBiz() {
  const get = () => db.from('business_settings').select('*').eq('id', 1).maybeSingle();
  const v8 = probeTable('repairs'), v9 = probeTable('push_subscriptions'), v11 = probeDbVersion();
  let r = await get();
  if (r.error || !r.data) { await new Promise((ok) => setTimeout(ok, 1200)); r = await get(); }   // a phone waking up often fails its first request
  const [has8, has9, ver] = await Promise.all([v8, v9, v11]);
  if (has8 !== null) S.dbv8 = has8;
  if (has9 !== null) S.dbv9 = has9;
  if (ver !== null) { S.dbv11 = ver >= 11; S.dbv12 = ver >= 12; S.dbv13 = ver >= 13; S.dbv14 = ver >= 14; S.dbv15 = ver >= 15; S.dbv16 = ver >= 16; S.dbv17 = ver >= 17; S.dbv18 = ver >= 18; S.dbv19 = ver >= 19; S.dbv20 = ver >= 20; S.dbv21 = ver >= 21; S.dbv22 = ver >= 22; S.dbv23 = ver >= 23; S.dbv24 = ver >= 24; S.dbv25 = ver >= 25; S.dbv26 = ver >= 26; }
  if (r.error || !r.data) { if (!S.biz) S.biz = {}; return null; }
  S.biz = r.data;
  S.bizAt = Date.now();
  S.dbv7 = Object.prototype.hasOwnProperty.call(S.biz, 'app_options');   // database update 07 has been run
  return S.biz;
}
/* update 11 and later say which update is in (ark_db_version); before that: 0.
   null when it could not be checked (no internet) */
async function probeDbVersion() {
  let r = await db.rpc('ark_db_version');
  if (r.error && !dbFnMissing(r.error)) { await new Promise((ok) => setTimeout(ok, 1200)); r = await db.rpc('ark_db_version'); }
  if (!r.error) return +r.data || 0;
  return dbFnMissing(r.error) ? 0 : null;
}
function dbFnMissing(error) {
  const c = String((error && error.code) || '');
  return c === 'PGRST202' || c === '42883' || c === '404';
}
/* has a database update been run? (its table is there) — 08: repairs, 09: push_subscriptions.
   true / false, or null when it could not be checked (no internet) */
async function probeTable(name) {
  const q = () => db.from(name).select('id').limit(1);
  let r = await q();
  if (r.error && !dbObjMissing(r.error)) { await new Promise((ok) => setTimeout(ok, 1200)); r = await q(); }
  if (!r.error) return true;
  return dbObjMissing(r.error) ? false : null;
}

/* ---------------- app settings (owner: More → App settings) ----------------
   business_settings.app_options = { off: [section keys], steps: [order steps in use] }
   Nothing set (or before database update 07) = everything on, as before. */
const APP_SECTIONS = [
  ['catalogue', 'Stock', 'Your ready stock and designs with photos, tags and weights'],
  ['vendors', 'Vendors & diamonds', 'Who makes each order · diamonds to give them'],
  ['karigars', 'Karigars', 'Metal given to karigars and received back'],
  ['payments', 'Payment dues', 'Which party has to pay and by when'],
  ['targets', 'Targets', 'Monthly targets for the team'],
  ['location', 'Visit location', 'Shop location, visit check-in, clients near me'],
  // these need database update 08
  ['repairs', 'Repairs', 'Pieces shops send back for resizing, polish or repair', 8],
  ['approvals', 'Pieces on approval', 'Pieces given to shops to show their customers', 8],
  ['messages', 'Messages to shops', 'New designs or an offer, sent to many shops on WhatsApp', 8],
  ['wishes', 'Birthdays and anniversaries', 'Reminders on Today to wish your clients', 8],
  ['visits', 'Visit plan', 'Shops due for a visit, by customer category A / B / C'],
  ['reorder', 'Re-order reminders', 'Shops that usually order again by now — on Today'],
  // database update 12
  ['credit', 'Credit rules', 'Check before taking orders from shops that are late to pay', 12],
  // database update 15
  ['workday', 'Day start / end', 'The team starts and ends the day in the app; the owner sees the team\'s day', 15],
  ['expenses', 'Expense claims', 'The team claims what they spent, with the bill; the owner approves', 15],
  ['samples', 'Sample bag', 'Catalogue pieces a team member carries to shops', 15],
  ['events', 'Exhibitions', 'Visitors and meetings at a trade show, kept together', 15],
  // database update 16
  ['designs', 'Designs from shops', 'Shops send photos of a design they want made', 16],
  ['stock', 'Ready-stock links', 'Chosen catalogue pieces on a page for one shop — it taps what it wants', 16],
  ['festivals', 'Festival calendar', 'Selling days and days to send wishes, on Today', 16],
  ['watermark', 'Name on shared photos', 'Your business name on the photos you share or send to shops'],
  // database update 18
  ['bills', 'Ready-stock bills', 'Sale bills, quotations and payments for pieces from your stock', 18],
  // database update 20
  ['work', 'Work (to-do)', 'Give work to anyone in the team — started, finished, files, comments', 20],
  // database update 23
  ['showrooms', 'Showroom links', 'A link each shop gives its own customers — its name on top, your pieces inside', 23],
  ['passport_name', 'Your name on piece passports', 'The page the QR on a piece\'s tag opens says who made it', 23],
];
function appSectionsShown() { return APP_SECTIONS.filter((s) => !s[3] || !!S['dbv' + s[3]]); }
const STEP_CHOICES = ['cad', 'wax', 'in_production', 'setting', 'finished', 'igi'];   // between Approved and Delivered
function appOpts() {
  const o = S.biz && S.biz.app_options;
  return o && typeof o === 'object' && !Array.isArray(o) ? o : {};
}
function appOn(key) {
  const off = appOpts().off;
  return !(Array.isArray(off) && off.indexOf(key) > -1);
}
function stepsOn() {
  const s = appOpts().steps;
  return Array.isArray(s) ? STEP_CHOICES.filter((k) => s.indexOf(k) > -1) : STEP_CHOICES.slice();
}
function bizName() { return String((S.biz && S.biz.legal_name) || BRAND).trim(); }

/* ---------------- your name on the photos you share (App settings: "Name on shared photos") ---------------- */
function wmOn() { return appOn('watermark'); }
function wmText() { const t = String(appOpts().wm_text || '').trim(); return t || bizName(); }
/* the photo with the name at the bottom right, as a JPEG — the photo as it was if it cannot be drawn */
async function watermarkBlob(blob) {
  if (!blob || !wmOn()) return blob;
  const text = wmText();
  if (!text) return blob;
  let url = null;
  try {
    url = URL.createObjectURL(blob);
    const img = await new Promise((ok, bad) => { const im = new Image(); im.onload = () => ok(im); im.onerror = bad; im.src = url; });
    const w = img.naturalWidth, h = img.naturalHeight;
    if (!w || !h) return blob;
    const cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    const g = cv.getContext('2d');
    g.drawImage(img, 0, 0);
    let fs = Math.max(14, Math.round(Math.min(w, h) * 0.045));
    const font = (n) => '700 ' + n + 'px -apple-system, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Noto Sans Gujarati", sans-serif';
    g.font = font(fs);
    while (fs > 10 && g.measureText(text).width > w * 0.8) { fs -= 2; g.font = font(fs); }
    const pad = Math.round(fs * 0.7);
    g.textAlign = 'right';
    g.textBaseline = 'bottom';
    g.shadowColor = 'rgba(0, 0, 0, .55)';
    g.shadowBlur = Math.max(2, Math.round(fs * 0.25));
    g.shadowOffsetY = Math.max(1, Math.round(fs * 0.06));
    g.fillStyle = 'rgba(255, 255, 255, .85)';
    g.fillText(text, w - pad, h - pad);
    return await new Promise((ok) => cv.toBlob((b) => ok(b || blob), 'image/jpeg', 0.9));
  } catch (e) {
    return blob;
  } finally {
    if (url) URL.revokeObjectURL(url);
  }
}

function renderBizForm() {
  const b = S.biz || {};
  const v = (k) => esc(b[k] == null ? '' : b[k]);
  $('#content').innerHTML =
    '<div class="notice">These details are printed on order slips, quotations and challans.</div>' +
    '<div class="card">' +
    '<div class="field"><label>Business / legal name</label><input type="text" id="biz-name" value="' + esc(b.legal_name || BRAND) + '"></div>' +
    '<div class="field"><label>Address</label><textarea id="biz-address" style="min-height:70px" placeholder="Shop no., building, street, area">' + v('address') + '</textarea></div>' +
    '<div class="o-2col">' +
    '<div class="field"><label>City</label><input type="text" id="biz-city" value="' + v('city') + '"></div>' +
    '<div class="field"><label>PIN code</label><input type="text" id="biz-pin" inputmode="numeric" value="' + v('pincode') + '"></div>' +
    '</div>' +
    '<div class="field"><label>State</label><div class="combo"><input type="text" id="biz-state" autocomplete="off" value="' + v('state') + '" placeholder="Type or pick a state"><button type="button" class="combo-arr" tabindex="-1" aria-label="Show states">▾</button><div class="combo-list" id="cl-biz-state"></div></div></div>' +
    '<div class="field"><label>GSTIN</label><input type="text" id="biz-gstin" autocapitalize="characters" value="' + v('gstin') + '" placeholder="15-character GST number"></div>' +
    '<div class="o-2col">' +
    '<div class="field"><label>Phone</label><input type="tel" id="biz-phone" value="' + v('phone') + '"></div>' +
    '<div class="field"><label>Email</label><input type="email" id="biz-email" value="' + v('email') + '"></div>' +
    '</div>' +
    (S.dbv22 ? '<div class="o-2col"><div class="field"><label>UPI ID (a QR on sale bills)</label><input type="text" id="biz-upi" autocomplete="off" autocapitalize="none" value="' + v('upi_id') + '" placeholder="e.g. arkjewels@okhdfcbank"></div>' +
      '<div class="field"><label>Name for UPI</label><input type="text" id="biz-upin" autocomplete="off" value="' + v('upi_name') + '" placeholder="As in your bank"></div></div>' : '') +   // database update 22
    '<div class="field" style="margin-bottom:2px"><label>Terms (printed at the bottom)</label><textarea id="biz-terms" style="min-height:80px" placeholder="e.g. Goods once sold will not be taken back. Subject to Jaipur jurisdiction.">' + v('terms') + '</textarea></div>' +
    '</div>' +
    '<button class="btn btn-primary" data-action="biz-save" id="biz-save-btn">Save details</button><div style="height:10px"></div>';
  attachCombo('#biz-state', '#cl-biz-state', INDIAN_STATES);
}

async function saveBiz() {
  const g = $('#biz-gstin').value.trim().toUpperCase();
  const row = {
    legal_name: $('#biz-name').value.trim() || null,
    address: $('#biz-address').value.trim() || null,
    city: $('#biz-city').value.trim() || null,
    pincode: $('#biz-pin').value.trim() || null,
    state: $('#biz-state').value.trim() || stateFromGstin(g) || null,
    gstin: g || null,
    phone: $('#biz-phone').value.trim() || null,
    email: $('#biz-email').value.trim() || null,
    terms: $('#biz-terms').value.trim() || null,
    updated_by: S.me.id,
  };
  if ($('#biz-upi')) {   // database update 22
    const u = $('#biz-upi').value.trim();
    if (u && !/^[A-Za-z0-9._-]{2,200}@[A-Za-z][A-Za-z0-9.-]{1,63}$/.test(u)) { toast('Check the UPI ID — like name@bank.', 'err'); return; }
    row.upi_id = u || null; row.upi_name = $('#biz-upin').value.trim() || null;
  }
  const go = async () => {
    const btn = $('#biz-save-btn'); if (btn) { btn.disabled = true; btn.textContent = 'Saving…'; }
    const { error } = await db.from('business_settings').update(row).eq('id', 1);
    if (btn) { btn.disabled = false; btn.textContent = 'Save details'; }
    if (error) { toast('Could not save — try again.', 'err'); return; }
    S.biz = Object.assign({}, S.biz, row);
    toast('Business details saved ✓', 'ok');
    backOne();
  };
  if (g && !isValidGstin(g)) confirmModal('GSTIN looks wrong', '"' + g + '" is not in the usual 15-character GSTIN format. Save it anyway?', 'Save anyway', go);
  else go();
}

onAct('biz-open', () => showSub('Business details', renderBizForm));
onAct('biz-save', () => saveBiz());

window.LOGIN_HOOKS.push(loadBiz);
