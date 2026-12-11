/* ============================================================
   ORDERS add-on — job work, ready stock and custom orders.
   Every order starts as a quotation: Approved → it becomes an order
   and moves through its stages (CAD done, Wax, In production,
   Diamond setting, Finished, Delivered); Not approved → declined.
   Vendor who makes it, diamonds to give the vendor (vendors.js),
   client gold and karigar sections. No prices or payments here —
   a party's payment status (due / done) is on the party's page.
   Loaded before app.js. Uses app.js helpers ($, db, S, esc,
   toast, showSub, openModal …) only at call time.
   ============================================================ */
'use strict';

const OTYPE_LABEL = { job_work: 'Job work', ready_stock: 'Ready stock', custom: 'Custom order' };
const OTYPE_KEY = { 'Job work': 'job_work', 'Ready stock': 'ready_stock', 'Custom order': 'custom' };
const OSTATUS_LABEL = { quote: 'Quotation', declined: 'Not approved', new: 'Approved', cad: 'CAD done', wax: 'Wax', in_production: 'In production',
  setting: 'Diamond setting', finished: 'Finished', igi: 'IGI certification', ready: 'Ready', delivered: 'Delivered', cancelled: 'Cancelled' };
/* the stages an approved order moves through (tap any one on the order page) */
const ORDER_STAGES = ['cad', 'wax', 'in_production', 'setting', 'finished', 'igi', 'delivered'];
const OPEN_STATUSES = ['new', 'cad', 'wax', 'in_production', 'setting', 'finished', 'igi', 'ready'];   // approved, not delivered yet
const FINISHED_STATUSES = ['finished', 'igi', 'ready'];   // made, not delivered yet (the "Finished" filter)
const CLOSED_STATUSES = ['declined', 'cancelled'];
/* why a quotation was not approved (database update 13) */
const LOST_REASONS = [['rate', 'Rate too high'], ['design', 'Did not like the design'], ['time', 'Delivery time too long'],
  ['elsewhere', 'Ordered from someone else'], ['later', 'Will order later'], ['other', 'Other reason']];
function lostLabel(k) { const x = LOST_REASONS.find((r) => r[0] === k); return x ? x[1] : ''; }
const PURITY = [['24K', 99.5], ['22K', 91.6], ['18K', 75], ['14K', 58.5], ['9K', 37.5]];
const SILVER_PURITY = [['999', 99.9], ['925', 92.5]];
const ALL_PURITY = PURITY.concat(SILVER_PURITY);
const ITEM_CATS = ['Necklace', 'Choker', 'Long haar', 'Earrings', 'Jhumka', 'Bangles', 'Kada', 'Ring', 'Pendant set',
  'Maang tikka', 'Bracelet', 'Nath', 'Other'];
const ORD_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M6 3.5h8.5L18.5 7.5v13H6z" stroke-linejoin="round"/><path d="M14 3.5v4.5h4.5" stroke-linejoin="round"/><path d="M9 12h6.5M9 15.5h6.5M9 19h3.5" stroke-linecap="round"/></svg>';

/* ---------------- helpers ---------------- */
function ordNo(n) { return 'ORD-' + String(n || 0).padStart(4, '0'); }
function num(v) {
  const x = parseFloat(String(v == null ? '' : v).replace(/,/g, '').trim());
  return isFinite(x) ? x : 0;
}
function numOrNull(v) {
  const s = String(v == null ? '' : v).replace(/,/g, '').trim();
  if (!s) return null;
  const x = parseFloat(s);
  return isFinite(x) ? x : null;
}
function round2(x) { return Math.round(x * 100) / 100; }
function grams(n) { return (Math.round(num(n) * 1000) / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 }) + ' g'; }
function carats(n) { return (Math.round(num(n) * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 }) + ' ct'; }
function purityKey(p) {
  if (p == null || p === '') return null;
  const f = ALL_PURITY.find((x) => Math.abs(x[1] - num(p)) < 0.01);
  return f ? f[0] : null;
}
function purityVal(key) {
  const f = ALL_PURITY.find((x) => x[0] === key);
  return f ? f[1] : null;
}
function purityLabel(p) {
  if (p == null) return '';
  const k = purityKey(p);
  return k ? k + ' (' + num(p) + ')' : num(p) + '%';
}
function purityOptions(metal) { return (metal === 'Silver' ? SILVER_PURITY : PURITY).map((p) => p[0]); }
function defaultPurity(metal) { return metal === 'Silver' ? '925' : '22K'; }
function chipStatus(s) {
  return '<span class="chip chip-st-' + esc(s) + '">' + esc(OSTATUS_LABEL[s] || s) + '</span>';
}
function chipOType(t) {
  return '<span class="chip chip-otype">' + esc(OTYPE_LABEL[t] || t) + '</span>';
}
function isOpenStatus(s) { return OPEN_STATUSES.indexOf(s) !== -1; }
function isLive(o) { return o.status !== 'quote' && CLOSED_STATUSES.indexOf(o.status) === -1; }
function dueHTML(o) {
  if (!o.due_date || !isOpenStatus(o.status)) return o.due_date ? 'Due ' + esc(fmtD(o.due_date)) : '';
  const late = o.due_date < todayStr();
  return '<span class="' + (late ? 'o-late' : '') + '">' + (late ? '' : 'Due ') + esc(dueLabel(o.due_date)) + '</span>';
}
function isLate(o) { return isOpenStatus(o.status) && !!o.due_date && o.due_date < todayStr(); }

/* the stages this business uses (owner: More → App settings). An order that sits
   in a stage that was switched off still shows that stage. */
function activeStages(cur) {
  if (!S.dbv6) return ['delivered'];   // before database update 06 there is only Approved → Delivered
  const on = typeof stepsOn === 'function' ? stepsOn() : ORDER_STAGES.slice(0, -1);
  const c = cur === 'ready' ? 'finished' : cur;
  return ORDER_STAGES.filter((k) => k === 'delivered' || k === c || (on.indexOf(k) > -1 && (k !== 'igi' || S.dbv7)));   // IGI needs database update 07
}
/* the stage that comes after the order's current one (null when there is none) */
function nextStage(o) {
  if (!isOpenStatus(o.status)) return null;
  const list = activeStages(o.status);
  const at = o.status === 'new' ? -1 : list.indexOf(o.status === 'ready' ? 'finished' : o.status);
  return list[at + 1] || null;
}
/* one-tap "next stage" button for an order card */
function nextBtnHTML(o, cls) {
  const n = nextStage(o);
  if (!n) return '';
  return '<button type="button" class="' + (cls || 'o-next') + (n === 'delivered' ? ' o-next-done' : '') + '" data-action="o-next" data-id="' + o.id + '" data-s="' + n + '">' +
    (n === 'delivered' ? '✓ ' : '→ ') + esc(OSTATUS_LABEL[n]) + '</button>';
}

/* ---------------- weights ---------------- */
function orderCalc(o, items) {
  let net = 0, gross = 0, pcs = 0, ct = 0;
  (items || []).forEach((it) => {
    net += num(it.net_wt); gross += num(it.gross_wt); ct += it.diamond_type ? num(it.diamond_ct) : 0;
    pcs += Math.max(0, parseInt(it.qty, 10) || 0);
  });
  return { net, gross, pcs, ct };
}

/* Job work: client's fine gold in vs fine gold used (incl. wastage). */
function jwLedger(o, net) {
  if (o.order_type !== 'job_work' || numOrNull(o.client_metal_g) == null) return null;
  const inFine = num(o.client_metal_g) * num(o.client_metal_purity) / 100;
  const usedFine = net * num(o.purity) / 100 * (1 + num(o.wastage_pct) / 100);
  return { inFine, usedFine, bal: inFine - usedFine };
}
function jwLedgerHTML(led) {
  if (!led) return '';
  const b = led.bal;
  const msg = Math.abs(b) < 0.0005 ? 'Settled — no gold due either way.'
    : b > 0 ? 'Client\'s gold left with us: <b>' + grams(b) + ' fine</b> (return or adjust).'
      : 'Client owes us: <b>' + grams(-b) + ' fine gold</b>.';
  return '<div class="o-ledger">' +
    '<div class="o-lrow"><span>Fine gold received</span><b>' + grams(led.inFine) + '</b></div>' +
    '<div class="o-lrow"><span>Fine gold used (incl. wastage)</span><b>' + grams(led.usedFine) + '</b></div>' +
    '<div class="o-lnote ' + (b < -0.0005 ? 'neg' : '') + '">' + msg + '</div></div>';
}
function karigarHTML(o) {
  if (!o.karigar_name && numOrNull(o.karigar_issued_g) == null) return '';
  const issued = num(o.karigar_issued_g), recd = num(o.karigar_received_g);
  const pending = numOrNull(o.karigar_received_g) == null;
  return '<div class="o-ledger">' +
    (o.karigar_name ? '<div class="o-lrow"><span>Karigar</span><b>' + (o.karigar_id ? '<a href="#" data-action="k-open" data-id="' + o.karigar_id + '">' + esc(o.karigar_name) + ' ›</a>' : esc(o.karigar_name)) + '</b></div>' : '') +
    (o.karigar_due && pending ? '<div class="o-lrow"><span>Due back on</span><b' + (o.karigar_due < todayStr() ? ' class="o-red"' : '') + '>' + esc(fmtD(o.karigar_due)) + '</b></div>' : '') +
    '<div class="o-lrow"><span>' + (o.metal === 'Silver' ? 'Silver issued' : 'Gold issued') + (o.karigar_issued_on ? ' · ' + esc(fmtD(o.karigar_issued_on)) : '') + '</span><b>' + grams(issued) + '</b></div>' +
    (pending && o.karigar_ready_at ? '<div class="o-lnote kg-ready">🔨 ' + esc('The karigar says it is ready — ' + fmtD(o.karigar_ready_at) + ', ' + fmtTime(o.karigar_ready_at)) + '</div>' : '') +
    (pending ? '<div class="o-lnote">Still with the karigar — nothing received yet.</div>' :
      '<div class="o-lrow"><span>Received back' + (o.karigar_received_on ? ' · ' + esc(fmtD(o.karigar_received_on)) : '') + '</span><b>' + grams(recd) + '</b></div>' +
      '<div class="o-lnote ' + (issued - recd > 0.0005 ? 'neg' : '') + '">Difference (loss / wastage): <b>' + grams(issued - recd) + '</b></div>') +
    '</div>';
}

/* ---------------- catalogue status follows the order ---------------- */
function catStatusFor(orderStatus) {
  return orderStatus === 'quote' ? null : CLOSED_STATUSES.indexOf(orderStatus) > -1 ? 'available' : orderStatus === 'delivered' ? 'sold' : 'reserved';
}
const HOLDING_STATUSES = OPEN_STATUSES.concat(['delivered']);   // orders that hold their catalogue pieces

/* make pieces available again — unless another open or delivered order still has them */
async function releaseCatalogue(ids, orderId) {
  if (!ids || !ids.length) return;
  const { data } = await db.from('order_items').select('catalogue_id, orders!inner(id, status)')
    .in('catalogue_id', ids).in('orders.status', HOLDING_STATUSES);
  const held = new Set((data || []).filter((r) => r.orders && r.orders.id !== orderId).map((r) => r.catalogue_id));
  const free = ids.filter((x) => !held.has(x));
  if (free.length) await db.from('catalogue_items').update({ status: 'available' }).in('id', free);
}
async function syncCatalogueStatus(orderStatus, ids, removedIds, orderId) {
  if (S.dbv18) {   // update 18: the database works out where each piece is (orders, approval memos, bills)
    const all = (ids || []).concat(removedIds || []);
    if (all.length) await db.rpc('stock_refresh', { p_ids: all });
    return;
  }
  if (HOLDING_STATUSES.indexOf(orderStatus) > -1 && removedIds && removedIds.length) await releaseCatalogue(removedIds, orderId);
  const st = catStatusFor(orderStatus);
  if (!st || !ids || !ids.length) return;
  if (st === 'available') await releaseCatalogue(ids, orderId);
  else await db.from('catalogue_items').update({ status: st }).in('id', ids);
}
async function syncCatalogueForOrder(orderId, orderStatus) {
  const { data } = await db.from('order_items').select('catalogue_id').eq('order_id', orderId);
  const ids = (data || []).map((x) => x.catalogue_id).filter(Boolean);
  if (ids.length) await syncCatalogueStatus(orderStatus, ids, [], orderId);
}

/* ---------------- karigar account entries that come from an order ----------------
   metal issued and received back (an older labour entry is left as it is) */
async function syncOrderKarigarTxns(orderId, o, label) {
  const { data: old } = await db.from('karigar_txns').select('id, kind').eq('order_id', orderId).eq('auto', true).in('kind', ['issue', 'receive']);
  const have = {};
  const extra = [];
  (old || []).forEach((t) => { if (!have[t.kind]) have[t.kind] = t.id; else extra.push(t.id); });
  if (extra.length) await db.from('karigar_txns').delete().in('id', extra);
  const pur = o.purity != null ? o.purity : 100;
  const metal = o.metal === 'Silver' ? 'Silver' : 'Gold';
  const want = {};
  if (o.karigar_id && o.karigar_issued_g != null) want.issue = { txn_date: o.karigar_issued_on || o.order_date, weight_g: o.karigar_issued_g, purity: pur, amount: null, metal };
  if (o.karigar_id && o.karigar_received_g != null) want.receive = { txn_date: o.karigar_received_on || o.order_date, weight_g: o.karigar_received_g, purity: pur, amount: null, metal };
  for (const kind of ['issue', 'receive']) {
    const row = want[kind] ? Object.assign({ karigar_id: o.karigar_id, note: label }, want[kind]) : null;
    if (have[kind] && row) await db.from('karigar_txns').update(row).eq('id', have[kind]);
    else if (have[kind] && !row) await db.from('karigar_txns').delete().eq('id', have[kind]);
    else if (!have[kind] && row) {
      await db.from('karigar_txns').insert(Object.assign({ kind, order_id: orderId, auto: true, created_by: S.me.id }, row));
    }
  }
}

/* ============================================================
   ORDERS TAB — list
   ============================================================ */
async function renderOrders() {
  setHeader('Orders', false);
  S.olist = S.olist || { status: 'open', type: 'all', q: '' };
  const L = S.olist;
  const chip = (grp, v, label) => '<button class="' + (L[grp] === v ? 'on' : '') + '" data-action="o-filter" data-g="' + grp + '" data-v="' + v + '">' + label + '</button>';
  const finUsed = !S.dbv6 || activeStages().indexOf('finished') > -1;
  if (L.status === 'finished' && !finUsed) L.status = 'open';
  $('#content').innerHTML =
    '<div class="action-row o-top-row" style="margin-bottom:12px">' +
    '<button class="btn btn-primary" data-action="o-tab-new">＋ New order</button>' +
    (typeof renderBoard === 'function' && !boardIsTab() ? '<button class="btn btn-secondary" data-action="bd-open">Board</button>' : '') +
    (typeof renderVendors === 'function' && appOn('vendors') ? '<button class="btn btn-secondary" data-action="v-list">Vendors</button>' : '') +
    (typeof renderPayDues === 'function' && appOn('payments') ? '<button class="btn btn-secondary" data-action="dues-open">Payment dues</button>' : '') +
    (typeof renderWorkload === 'function' ? '<button class="btn btn-secondary" data-action="wl-open">Workload</button>' : '') +
    (typeof qrScanOn === 'function' && qrScanOn() ? '<button class="btn btn-secondary" data-action="qr-scan">Scan QR</button>' : '') +
    '</div>' +
    (typeof billsOn === 'function' && billsOn() ? '<button class="o-bills-bar" data-action="bl-list"><span>🧾</span><span><b>Ready-stock bills</b><span>Sale bills, quotations and what shops owe</span></span><span>›</span></button>' : '') +
    '<div class="search-box"><input type="text" id="o-search" placeholder="Search client or order no…" autocomplete="off" value="' + esc(L.q) + '"></div>' +
    '<div class="filter-chips">' + chip('status', 'open', 'Open') + chip('status', 'quote', 'Quotations') + (finUsed ? chip('status', 'finished', 'Finished') : '') +
    chip('status', 'delivered', 'Delivered') + chip('status', 'closed', 'Not approved') + chip('status', 'all', 'All') + '</div>' +
    '<div class="filter-chips">' + chip('type', 'all', 'All types') + chip('type', 'job_work', 'Job work') + chip('type', 'ready_stock', 'Ready stock') +
    chip('type', 'custom', 'Custom') + '</div>' +
    '<div id="o-list"><div class="empty">Loading…</div></div>';
  const inp = $('#o-search');
  inp.addEventListener('input', () => {
    clearTimeout(S.searchTimer);
    S.searchTimer = setTimeout(() => { L.q = inp.value; loadOrderList(); }, 300);
  });
  loadOrderList();
}

async function loadOrderList() {
  const box = $('#o-list');
  if (!box) return;
  const L = S.olist;
  let q = db.from('orders').select('id, order_no, order_type, status, order_date, due_date' + (S.dbv6 ? ', vendor_id' : '') + finCol() + ', clients!inner(trade_name, city), ' + ORDER_PHOTO_COLS + stepTickCols());
  if (L.status === 'open') q = q.in('status', OPEN_STATUSES);
  else if (L.status === 'finished') q = q.in('status', FINISHED_STATUSES);
  else if (L.status === 'closed') q = q.in('status', CLOSED_STATUSES);
  else if (L.status !== 'all') q = q.eq('status', L.status);
  if (L.type !== 'all') q = q.eq('order_type', L.type);
  const s = String(L.q || '').trim();
  const m = s.match(/^(ord-?)?0*(\d+)$/i);
  if (m) q = q.eq('order_no', parseInt(m[2], 10));
  else if (s) q = q.ilike('clients.trade_name', '%' + s.replace(/[%,()]/g, ' ') + '%');
  if (L.status === 'open') q = q.order('due_date', { ascending: true, nullsFirst: false }).order('order_no', { ascending: true });
  else q = q.order('order_date', { ascending: false }).order('order_no', { ascending: false });
  const { data, error } = await stepTicked(q).limit(300);
  if (!$('#o-list')) return;
  if (error) { box.innerHTML = '<div class="empty">Could not load orders.<br>If you just installed an add-on, check its database step was run.</div>'; return; }
  const rows = data || [];
  if (!rows.length) {
    box.innerHTML = '<div class="empty"><div class="big">📦</div>' + (s ? 'No order matches "' + esc(s) + '".' : 'No orders here yet.<br>Tap “New order”, or open a client and add one there.') + '</div>';
    return;
  }
  const quotesOnly = L.status === 'quote';
  const t = todayStr();
  const late = rows.filter((o) => isOpenStatus(o.status) && o.due_date && o.due_date < t).length;
  const finished = rows.filter((o) => FINISHED_STATUSES.indexOf(o.status) > -1).length;
  box.innerHTML =
    '<div class="stat-row">' +
    '<div class="stat"><div class="st-num">' + rows.length + (rows.length >= 300 ? '+' : '') + '</div><div class="st-label">' + (quotesOnly ? 'Quotations' : 'Orders') + '</div></div>' +
    (quotesOnly ? '' : '<div class="stat"><div class="st-num' + (late ? ' o-red' : '') + '">' + late + '</div><div class="st-label">Delivery late</div></div>' +
      '<div class="stat"><div class="st-num">' + finished + '</div><div class="st-label">Finished</div></div>') +
    '</div><div style="height:8px"></div>' +
    rows.map((o) => orderListItemHTML(o, true)).join('');
  fillOrderThumbs(box);
}

/* opt.late: also a "New date" button (Today's late orders) */
function orderListItemHTML(o, showClient, opt) {
  const cl = o.clients || {};
  S.oRows = S.oRows || new Map();
  S.oRows.set(o.id, o);   // kept so a card can be redrawn after a one-tap stage change
  const late = opt && opt.late;
  const st = typeof stuckInfo === 'function' ? stuckInfo(o) : null;
  return '<div class="list-item o-li" data-action="o-open" data-id="' + o.id + '"' + (showClient ? ' data-sc="1"' : '') + (late ? ' data-late="1"' : '') + '>' +
    '<div class="li-main">' +
    '<div class="li-title">' + ordNo(o.order_no) + (showClient ? ' · ' + esc(cl.trade_name || '') : '') + '</div>' +
    '<div class="li-sub">' + esc(OTYPE_LABEL[o.order_type] || '') + ' · ' + esc(fmtD(o.order_date)) +
    (o.due_date ? ' · ' + dueHTML(o) : '') + '</div>' +
    '<div class="li-chips">' + chipStatus(o.status) +
    (o.vendor_id && typeof vendorName === 'function' && appOn('vendors') && vendorName(o.vendor_id) ? '<span class="chip chip-vendor">' + esc(vendorName(o.vendor_id)) + '</span>' : '') +
    '</div>' +
    (st ? '<div class="o-stuck">' + esc('⏳ ' + stuckText(st)) + '</div>' : '') +
    (isOpenStatus(o.status) ? '<div class="o-acts">' + nextBtnHTML(o) +
      (late ? '<button type="button" class="o-next o-date" data-action="o-due" data-id="' + o.id + '">📅 New date</button>' : '') + '</div>' : '') +
    '</div>' + (orderThumbHTML(o) || '<div class="li-go">›</div>') + '</div>';
}
function finCol() { return S.dbv7 ? ', final_photo_paths' : ''; }
/* each order's newest step tick, for "stuck" (flow.js) */
function stepTickCols() { return typeof STEP_TICK_COLS === 'string' ? ', ' + STEP_TICK_COLS : ''; }
function stepTicked(q) { return typeof withStepTick === 'function' ? withStepTick(q) : q; }

/* ---------------- order photos in the lists ----------------
   Each order in a list shows a photo: the finished piece if one was added,
   else its first item's photo (the item's own photo, else its catalogue
   piece's photo). Tapping the photo shows all the order's photos full
   screen, without opening the order. */
const ORDER_PHOTO_COLS = 'order_items(sort, photo_path, catalogue_id, category, design_code)';
const CAT_PHOTO = new Map();   // catalogue piece id → its first photo path ('' = none)

function orderPhotoEntry(o) {
  const all = (o.order_items || []).slice().sort((a, b) => num(a.sort) - num(b.sort));
  const fin = (o.final_photo_paths || []).filter(Boolean);
  if (!fin.length && !all.some((it) => it.photo_path || it.catalogue_id)) return null;
  S.oPhotos = S.oPhotos || new Map();
  const e = { o, all, fin };
  S.oPhotos.set(o.id, e);
  return e;
}
/* [bucket, path, caption] of every photo of an order: finished piece first, then the items */
function orderShots(e) {
  const fin = (e.fin || []).map((p, i) => ['orders', p, (e.fin.length > 1 ? 'Finished piece ' + (i + 1) : 'Finished piece')]);
  const its = [];
  e.all.forEach((it, i) => {
    const r = itemPhotoRef(it);
    if (r) its.push([r[0], r[1], (i + 1) + '. ' + [it.category || 'Item', it.design_code].filter(Boolean).join(' · ')]);
  });
  return fin.concat(its);
}
function orderThumbHTML(o) {
  if (!orderPhotoEntry(o)) return '';
  return '<div class="o-thumb" data-action="o-photos" data-id="' + o.id + '" aria-label="Photos">' +
    '<img alt="" loading="lazy" decoding="async" data-oph="' + esc(o.id) + '"><span class="o-thumb-n"></span></div>';
}

/* the first photo of each catalogue piece, a few at a time, remembered */
async function catPhotoPaths(ids) {
  const need = Array.from(new Set(ids)).filter((id) => id && !CAT_PHOTO.has(id));
  for (let i = 0; i < need.length; i += 100) {
    const part = need.slice(i, i + 100);
    const { data, error } = await db.from('catalogue_items').select('id, photo_paths').in('id', part);
    if (error) break;
    part.forEach((id) => CAT_PHOTO.set(id, ''));
    (data || []).forEach((c) => CAT_PHOTO.set(c.id, (c.photo_paths || [])[0] || ''));
  }
  return CAT_PHOTO;
}

/* [bucket, path] of each item's photo (own photo first, else the catalogue piece's), or null */
function itemPhotoRef(it) {
  if (it.photo_path) return ['orders', it.photo_path];
  const p = it.catalogue_id ? CAT_PHOTO.get(it.catalogue_id) : '';
  return p ? ['catalogue', p] : null;
}

/* signed links for a list of [bucket, path, …] photo refs → Map 'bucket|path' → url */
async function shotUrls(refs) {
  const own = refs.filter((f) => f[0] === 'orders').map((f) => f[1]);
  const cat = refs.filter((f) => f[0] === 'catalogue').map((f) => f[1]);
  const inb = refs.filter((f) => f[0] === 'inbox').map((f) => f[1]);   // a design a shop sent (update 16)
  const [a, b, d] = await Promise.all([signedUrls('orders', own), signedUrls('catalogue', cat), inb.length ? signedUrls('inbox', inb) : new Map()]);
  const m = new Map();
  a.forEach((u, p) => m.set('orders|' + p, u));
  b.forEach((u, p) => m.set('catalogue|' + p, u));
  d.forEach((u, p) => m.set('inbox|' + p, u));
  if (typeof promoUrl === 'function') refs.filter((f) => f[0] === 'promo').forEach((f) => m.set('promo|' + f[1], promoUrl(f[1])));   // design picks
  return m;
}

/* put the photos into the thumbnails of a list (or board) that was just drawn */
async function fillOrderThumbs(root) {
  if (!root || !S.oPhotos) return;
  const imgs = Array.from(root.querySelectorAll('img[data-oph]:not([src])'));
  if (!imgs.length) return;
  try {
    const entries = imgs.map((im) => S.oPhotos.get(im.dataset.oph)).filter(Boolean);
    await catPhotoPaths([].concat(...entries.map((e) => e.all.filter((it) => !it.photo_path).map((it) => it.catalogue_id))));
    const firsts = entries.map((e) => orderShots(e)[0]).filter(Boolean);
    const urls = await shotUrls(firsts);
    imgs.forEach((im) => {
      const e = S.oPhotos.get(im.dataset.oph);
      const box = im.closest('.o-thumb, .bd-img');
      if (!box) return;
      const shots = e ? orderShots(e) : [];
      const f = shots[0];
      const url = f ? urls.get(f[0] + '|' + f[1]) : null;
      if (!url) {   // no photo after all
        if (box.classList.contains('bd-img')) { box.classList.add('bd-noimg'); im.remove(); } else box.outerHTML = '<div class="li-go">›</div>';
        return;
      }
      im.src = url;
      const n = box.querySelector('.o-thumb-n');
      if (n) n.textContent = shots.length > 1 ? '+' + (shots.length - 1) : '';
    });
  } catch (err) { /* the list still works without photos */ }
}

/* all the photos of one order, full screen; swipe across, tap Open order */
async function openOrderPhotos(orderId) {
  const e = S.oPhotos && S.oPhotos.get(orderId);
  if (!e) { openOrder(orderId); return; }
  let slides = [];
  try {
    await catPhotoPaths(e.all.filter((it) => !it.photo_path).map((it) => it.catalogue_id));
    const shots = orderShots(e);
    const urls = await shotUrls(shots);
    slides = shots.map((f) => ({ u: urls.get(f[0] + '|' + f[1]), cap: f[2] })).filter((x) => x.u);
  } catch (err) { slides = []; }
  if (!slides.length) { openOrder(orderId); return; }
  const cl = e.o.clients || {};
  photoViewer(ordNo(e.o.order_no) + (cl.trade_name ? ' · ' + cl.trade_name : ''), slides, 'Open order ›', () => openOrder(orderId));
}

/* full-screen photo viewer: slides [{u, cap}]; an optional button at the bottom */
function photoViewer(title, slides, btnLabel, onBtn, startAt) {
  closeModal();
  const many = slides.length > 1;
  const ov = document.createElement('div');
  ov.id = 'modal-ov';   // the phone's Back button, or any new box, closes it like the other boxes
  ov.className = 'ph-view';
  ov.innerHTML =
    '<div class="ph-top"><div class="ph-title">' + esc(title) + '</div>' +
    (many ? '<span class="ph-count noi18n">1 / ' + slides.length + '</span>' : '') +
    '<button type="button" class="ph-x" aria-label="Close">✕</button></div>' +
    '<div class="ph-strip">' + slides.map((x) =>
      '<figure class="ph-slide"><a href="' + esc(x.u) + '" target="_blank" rel="noopener"><img src="' + esc(x.u) + '" alt=""></a>' +
      (x.cap ? '<figcaption>' + esc(x.cap) + '</figcaption>' : '') + '</figure>').join('') + '</div>' +
    '<div class="ph-bottom">' +
    (many ? '<button type="button" class="ph-nav" data-d="-1" aria-label="Previous" disabled>‹</button>' : '') +
    (btnLabel ? '<button type="button" class="btn btn-primary" data-m="open">' + esc(btnLabel) + '</button>' : '<span style="flex:1"></span>') +
    (many ? '<button type="button" class="ph-nav" data-d="1" aria-label="Next">›</button>' : '') + '</div>';
  document.body.appendChild(ov);
  const strip = ov.querySelector('.ph-strip');
  const count = ov.querySelector('.ph-count');
  const navs = ov.querySelectorAll('.ph-nav');
  const at = () => Math.round(strip.scrollLeft / Math.max(1, strip.clientWidth));
  const show = () => {
    const i = Math.min(slides.length - 1, Math.max(0, at()));
    if (count) count.textContent = (i + 1) + ' / ' + slides.length;
    navs.forEach((b) => { b.disabled = +b.dataset.d < 0 ? i === 0 : i === slides.length - 1; });
  };
  strip.addEventListener('scroll', () => { clearTimeout(ov._t); ov._t = setTimeout(show, 60); }, { passive: true });
  navs.forEach((b) => { b.onclick = () => strip.scrollTo({ left: (at() + +b.dataset.d) * strip.clientWidth, behavior: 'smooth' }); });
  ov.querySelector('.ph-x').onclick = closeModal;
  const ob = ov.querySelector('[data-m=open]');
  if (ob) ob.onclick = () => { closeModal(); onBtn(); };
  if (startAt > 0) { strip.scrollLeft = startAt * strip.clientWidth; show(); }
  const onKey = (k) => {
    if (!document.body.contains(ov)) { document.removeEventListener('keydown', onKey); return; }
    if (k.key === 'Escape') closeModal();
    else if (k.key === 'ArrowRight' || k.key === 'ArrowLeft') strip.scrollBy({ left: (k.key === 'ArrowRight' ? 1 : -1) * strip.clientWidth, behavior: 'smooth' });
  };
  document.addEventListener('keydown', onKey);
  ov._cleanup = () => document.removeEventListener('keydown', onKey);   // closeModal (✕, Back, a new box) takes the listener away
}

/* pick a client for a new order */
function renderPickClient() {
  $('#content').innerHTML =
    '<div class="search-box"><input type="text" id="op-search" placeholder="Search client name, mobile, city…" autocomplete="off"></div>' +
    '<div id="op-results"><div class="empty">Loading…</div></div>' +
    '<div class="notice">Client not in the list? Add them first from the <b>Clients</b> tab, then create the order from their page.</div>';
  const inp = $('#op-search');
  inp.addEventListener('input', () => {
    clearTimeout(S.searchTimer);
    S.searchTimer = setTimeout(() => loadPickClient(inp.value), 280);
  });
  loadPickClient('');
  setTimeout(() => { try { inp.focus(); } catch (_) {} }, 50);
}
async function loadPickClient(qRaw) {
  const box = $('#op-results');
  if (!box) return;
  const q = String(qRaw || '').trim().replace(/[,%()]/g, ' ').trim();
  let query = db.from('clients').select('id, trade_name, contact_person, city');
  if (q) {
    const pat = '%' + q + '%';
    query = query.or('trade_name.ilike.' + pat + ',contact_person.ilike.' + pat + ',mobile.ilike.' + pat + ',city.ilike.' + pat).limit(40);
  } else query = query.order('created_at', { ascending: false }).limit(20);
  const { data, error } = await query;
  if (!$('#op-results')) return;
  if (error) { box.innerHTML = '<div class="empty">Search failed — try again.</div>'; return; }
  box.innerHTML = (data || []).length ? data.map((cl) =>
    '<div class="list-item" data-action="o-pick-client" data-id="' + cl.id + '">' +
    '<div class="li-main"><div class="li-title">' + esc(cl.trade_name) + '</div>' +
    '<div class="li-sub">' + esc([cl.contact_person, cl.city].filter(Boolean).join(' · ')) + '</div></div>' +
    '<div style="color:var(--muted)">›</div></div>').join('')
    : '<div class="empty">No client matches.</div>';
}

/* ============================================================
   ORDER FORM (new + edit)
   ============================================================ */
function blankItem(prev) {
  const it = { category: '', description: '', design_code: '', qty: '1', gross_wt: '', net_wt: '', stone_details: '', stone_amount: '', size: '',
    photo_path: null, _photo: null, catalogue_id: null, cat_photo: null };
  Object.assign(it, JEWEL_BLANK);
  if (prev && prev.metal_color) it.metal_color = prev.metal_color;   // a new line keeps the colour of the one before
  return it;
}

function startNewOrder(client, typeKey, replace) {
  const pending = S.pendingCatItems || null;
  S.pendingCatItems = null;
  const pick = S.pendingPick || null;   // the designs a shop picked (picks.js) — set just before this call
  S.pendingPick = null;
  if (pending && pending.length && !typeKey) typeKey = 'ready_stock';
  S.ord = {
    id: null, orderNo: null, status: null, oldItemIds: [], oldCatIds: [], fromPick: pick && !pick.kind ? pick.id : null,
    fromDesign: pick && pick.kind === 'design' ? pick.id : null, fromStock: pick && pick.kind === 'stock' ? pick.id : null,   // update 16 (inbox.js)
    fromPrebook: pick && pick.kind === 'prebook' ? pick.id : null,   // update 26 (collections.js)
    client: { id: client.id, trade_name: client.trade_name, city: client.city },
    items: pick && pick.items.length ? pick.items : [blankItem()],
    o: { order_date: todayStr(), due_date: '', karigar_id: '', vendor_id: '', notes: pick && pick.note ? pick.note : '' },
  };
  S.formState = { o_type: typeKey ? OTYPE_LABEL[typeKey] : null, o_metal: 'Gold', o_purity: (pick && pick.purity) || '22K', o_jw_purity: '22K' };
  if (pending && pending.length && typeof addCatItemsToOrder === 'function') addCatItemsToOrder(pending);
  S.formState.o_color = commonColor(S.ord.items) || null;
  showSub('New Order', renderOrderForm, replace);
}

async function startEditOrder(id) {
  const [or, ir] = await Promise.all([
    db.from('orders').select('*, clients(id, trade_name, city)').eq('id', id).maybeSingle(),
    db.from('order_items').select('*').eq('order_id', id).order('sort', { ascending: true }),
  ]);
  if (or.error || !or.data) { toast('Could not open the order.', 'err'); return; }
  const o = or.data;
  const s = (v) => (v == null ? '' : String(v));
  const items = ir.data || [];
  const catIds = items.map((it) => it.catalogue_id).filter(Boolean);
  const catPhoto = new Map();
  if (catIds.length) {
    const { data } = await db.from('catalogue_items').select('id, photo_paths').in('id', catIds);
    (data || []).forEach((c) => catPhoto.set(c.id, (c.photo_paths || [])[0] || null));
  }
  S.ord = {
    id: o.id, orderNo: o.order_no, status: o.status, oldItemIds: items.map((x) => x.id), oldCatIds: catIds, origDue: o.due_date || '',
    client: o.clients || { id: o.client_id, trade_name: 'Client' },
    items: items.map((it) => Object.assign({
      category: s(it.category), description: s(it.description), design_code: s(it.design_code), qty: s(it.qty || 1),
      gross_wt: s(it.gross_wt), net_wt: s(it.net_wt), stone_details: s(it.stone_details),
      stone_amount: num(it.stone_amount) ? s(it.stone_amount) : '',   // not shown — an older value is kept when saved again
      size: s(it.size), photo_path: it.photo_path, _photo: null,
      catalogue_id: it.catalogue_id || null, cat_photo: it.catalogue_id ? catPhoto.get(it.catalogue_id) || null : null,
    }, jewelForm(it))),
    o: {
      order_date: s(o.order_date), due_date: s(o.due_date), wastage_pct: s(o.wastage_pct),
      client_metal_g: s(o.client_metal_g), client_metal_on: s(o.client_metal_on), karigar_id: s(o.karigar_id), vendor_id: s(o.vendor_id),
      karigar_issued_g: s(o.karigar_issued_g), karigar_issued_on: s(o.karigar_issued_on),
      karigar_received_g: s(o.karigar_received_g), karigar_received_on: s(o.karigar_received_on), karigar_due: s(o.karigar_due),
      notes: s(o.notes), legacy_karigar: o.karigar_id ? '' : s(o.karigar_name),
    },
  };
  if (!S.ord.items.length) S.ord.items.push(blankItem());
  S.formState = {
    o_type: OTYPE_LABEL[o.order_type], o_metal: o.metal || 'Gold', o_purity: purityKey(o.purity),
    o_jw_purity: purityKey(o.client_metal_purity) || '22K',
  };
  S.formState.o_color = commonColor(S.ord.items) || null;
  showSub('Edit · ' + ordNo(o.order_no), renderOrderForm);
}

/* Repeat order: a new order for the same client, filled from an earlier one — the same
   items with their photos (copied), metal, vendor and notes; dated today, with as many
   days to delivery as last time. A catalogue piece is not taken again (one piece can be
   in one order) — its photo comes along. Certificate numbers belong to the old piece. */
async function startRepeatOrder(id) {
  const [or, ir] = await Promise.all([
    db.from('orders').select('*, clients(id, trade_name, city)').eq('id', id).maybeSingle(),
    db.from('order_items').select('*').eq('order_id', id).order('sort', { ascending: true }),
  ]);
  if (or.error || !or.data) { toast('Could not open the order.', 'err'); return; }
  const o = or.data;
  const s = (v) => (v == null ? '' : String(v));
  const items = ir.data || [];
  await catPhotoPaths(items.filter((it) => it.catalogue_id && !it.photo_path).map((it) => it.catalogue_id));
  const lead = o.order_date && o.due_date ? daysBetween(o.order_date, o.due_date) : null;
  S.pendingCatItems = null;
  S.ord = {
    id: null, orderNo: null, status: null, oldItemIds: [], oldCatIds: [], repeatOf: o.order_no,
    client: o.clients || { id: o.client_id, trade_name: 'Client' },
    items: items.map((it) => {
      const cp = it.photo_path ? ['orders', it.photo_path] : it.catalogue_id && CAT_PHOTO.get(it.catalogue_id) ? ['catalogue', CAT_PHOTO.get(it.catalogue_id)] : null;
      return Object.assign({
        category: s(it.category), description: s(it.description), design_code: s(it.design_code), qty: s(it.qty || 1),
        gross_wt: s(it.gross_wt), net_wt: s(it.net_wt), stone_details: s(it.stone_details), stone_amount: '',
        size: s(it.size), photo_path: null, _photo: null, _copy: cp, catalogue_id: null, cat_photo: null,
      }, jewelForm(it), { diamond_rate: '', diamond_cert_no: '', jewel_cert_no: '' });
    }),
    o: {
      order_date: todayStr(), due_date: lead != null && lead >= 0 ? todayStr(lead) : '', wastage_pct: s(o.wastage_pct),
      karigar_id: s(o.karigar_id), vendor_id: s(o.vendor_id), notes: s(o.notes),
    },
  };
  if (!S.ord.items.length) S.ord.items.push(blankItem());
  S.formState = {
    o_type: OTYPE_LABEL[o.order_type], o_metal: o.metal || 'Gold', o_purity: purityKey(o.purity) || defaultPurity(o.metal || 'Gold'),
    o_jw_purity: purityKey(o.client_metal_purity) || '22K',
  };
  S.formState.o_color = commonColor(S.ord.items) || null;
  showSub('Repeat · ' + ordNo(o.order_no), renderOrderForm);
}

/* save time: copy a repeated item's photo into the new order's folder (null if it could not be copied) */
async function copyItemPhoto(src, orderId, i) {
  const dst = orderId + '/item-' + Date.now() + '-' + i + '.jpg';
  try {
    if (src[0] === 'orders' && typeof db.storage.from('orders').copy === 'function') {
      const { error } = await db.storage.from('orders').copy(src[1], dst);
      if (!error) return dst;
    }
    const { data: blob, error: dErr } = await db.storage.from(src[0]).download(src[1]);
    if (dErr || !blob) return src[0] === 'orders' ? src[1] : null;   // keep using the old order's photo
    const { error: uErr } = await db.storage.from('orders').upload(dst, blob, { contentType: 'image/jpeg' });
    if (!uErr) return dst;
  } catch (e) { /* below */ }
  return src[0] === 'orders' ? src[1] : null;
}

function curOType() { return OTYPE_KEY[S.formState.o_type] || null; }
/* an approved order's delivery date is a promise: it changes only with a reason (📅 Change date) */
function dueLocked() { return !!(S.ord && S.ord.id && isOpenStatus(S.ord.status) && typeof openDueModal === 'function'); }

/* gold colour / silver finish for the whole order — kept in step with the items */
function orderColorSegHTML() { return segHTML('o_color', colorOptions(S.formState.o_metal || 'Gold'), S.formState.o_color || null); }
function syncOrderColor() {
  if (!S.ord) return;
  S.formState.o_color = commonColor(S.ord.items) || null;
  const w = $('#o-color-wrap');
  if (w) w.innerHTML = orderColorSegHTML();
  const l = $('#o-color-label');
  if (l) l.textContent = colorFieldLabel(S.formState.o_metal || 'Gold');
}

/* The order-level values from the form. */
function formOrderObj() {
  const o = Object.assign({}, S.ord.o);
  o.order_type = curOType();
  o.metal = S.formState.o_metal || 'Gold';
  // a purity left over from the other metal is never saved
  o.purity = purityOptions(o.metal).indexOf(S.formState.o_purity) > -1 ? purityVal(S.formState.o_purity) : null;
  o.client_metal_purity = purityVal(S.formState.o_jw_purity);
  return o;
}

function karigarOptionsHTML(sel) {
  const list = (S.karigars || []).filter((k) => k.active || k.id === sel);
  return '<option value="">— None —</option>' +
    list.map((k) => '<option value="' + esc(k.id) + '"' + (k.id === sel ? ' selected' : '') + '>' + esc(k.name) + '</option>').join('') +
    '<option value="__new">＋ Add new karigar…</option>';
}

function renderOrderForm() {
  const o = S.ord.o, isNew = !S.ord.id, isQuote = S.ord.status === 'quote';
  const fv = (k) => esc(o[k] == null ? '' : o[k]);
  const numIn = (k, ph, id) => '<input type="text" inputmode="decimal" autocomplete="off" data-of="' + k + '"' + (id ? ' id="' + id + '"' : '') + ' value="' + fv(k) + '" placeholder="' + (ph || '') + '">';
  const dateIn = (k) => '<input type="date" data-of="' + k + '" value="' + fv(k) + '">';
  $('#content').innerHTML =
    '<div id="order-form">' +
    '<div class="card" style="padding:13px 15px"><b>' + esc(S.ord.client.trade_name) + '</b>' +
    (S.ord.client.city ? ' <span style="color:var(--muted);font-size:13px">· ' + esc(S.ord.client.city) + '</span>' : '') +
    (S.ord.orderNo ? ' <span style="color:var(--muted);font-size:13px">· ' + ordNo(S.ord.orderNo) + (isQuote ? ' · Quotation' : '') + '</span>' : '') +
    (S.ord.repeatOf ? '<div class="hint" style="margin-top:4px">Repeat of ' + ordNo(S.ord.repeatOf) + ' — check the items and the delivery date, then save.</div>' : '') + '</div>' +

    '<div class="section-label">Order type <span class="req-dot">*</span></div>' +
    '<div class="card"><div class="field" style="margin-bottom:2px">' + segHTML('o_type', (typeof billsOn === 'function' && billsOn() && S.formState.o_type !== 'Ready stock'
      ? ['Job work', 'Custom order'] : ['Job work', 'Ready stock', 'Custom order']), S.formState.o_type) +   // ready stock: bills.js (update 18)
    '<div class="hint" id="o-type-hint"></div></div></div>' +

    '<div class="section-label">Dates</div>' +
    '<div class="card"><div class="o-2col">' +
    '<div class="field"><label>Order date</label>' + dateIn('order_date') + '</div>' +
    '<div class="field"><label>Delivery by</label>' + (dueLocked()
      ? '<input type="date" id="o-due-locked" value="' + fv('due_date') + '" disabled>' +
        '<button type="button" class="btn btn-small btn-secondary o-due-change" data-action="o-due-form">📅 Change date</button>'
      : dateIn('due_date')) + '</div>' +
    '</div></div>' +

    (S.dbv6 && typeof vendorOptionsHTML === 'function' && appOn('vendors') ?
      '<div class="section-label">Vendor</div>' +
      '<div class="card"><div class="field" style="margin-bottom:2px"><label>Who makes this order</label><select id="o-vendor" data-of="vendor_id">' + vendorOptionsHTML(o.vendor_id) + '</select>' +
      '<div class="hint">Add the diamonds to give the vendor on the order page, after saving.</div></div></div>' : '') +

    '<div class="section-label">Items</div>' +
    '<div id="o-items"></div>' +
    '<div class="action-row" style="margin-bottom:4px">' +
    '<button class="btn btn-secondary" data-action="o-item-add">＋ Add item</button>' +
    (typeof openCatPicker === 'function' && appOn('catalogue') ? '<button class="btn btn-secondary" data-action="o-cat-pick">Pick from catalogue</button>' : '') +
    '</div>' +

    '<div class="section-label">Metal</div>' +
    '<div class="card">' +
    '<div class="field"><label>Metal</label>' + segHTML('o_metal', ['Gold', 'Silver'], S.formState.o_metal) + '</div>' +
    '<div class="field"><label>Purity</label><div id="o-purity-wrap">' + segHTML('o_purity', purityOptions(S.formState.o_metal), S.formState.o_purity) + '</div></div>' +
    '<div class="field" style="margin-bottom:2px"><label id="o-color-label">' + colorFieldLabel(S.formState.o_metal) + '</label><div id="o-color-wrap">' + orderColorSegHTML() + '</div>' +
    '<div class="hint">Sets every item. If one item is different, change it in that item\'s box.</div></div>' +
    '</div>' +

    '<div id="o-sec-jw">' +
    '<div class="section-label">Client\'s gold received</div>' +
    '<div class="card">' +
    '<div class="o-2col">' +
    '<div class="field"><label>Weight (g)</label>' + numIn('client_metal_g', 'e.g. 150.500') + '</div>' +
    '<div class="field"><label>Received on</label>' + dateIn('client_metal_on') + '</div>' +
    '</div>' +
    '<div class="field"><label>Purity of their gold</label>' + segHTML('o_jw_purity', PURITY.map((p) => p[0]), S.formState.o_jw_purity) + '</div>' +
    '<div class="field" style="margin-bottom:2px"><label>Wastage %</label>' + numIn('wastage_pct', 'e.g. 4') + '<div class="hint">Gold used up in making — deducted from the client\'s gold.</div></div>' +
    '<div id="o-jw-ledger"></div>' +
    '</div></div>' +

    '<div id="o-sec-karigar">' +
    '<div class="section-label">Karigar (optional)</div>' +
    '<div class="card">' +
    '<div class="field"><label>Karigar</label><select id="o-karigar" data-of="karigar_id">' + karigarOptionsHTML(o.karigar_id) + '</select>' +
    (o.legacy_karigar ? '<div class="hint">Typed earlier: ' + esc(o.legacy_karigar) + '</div>' : '') +
    '<div class="hint">What you issue and receive here is also written in the karigar\'s account.</div></div>' +
    '<div class="o-2col">' +
    '<div class="field"><label>Issued (g)</label>' + numIn('karigar_issued_g') + '</div>' +
    '<div class="field"><label>Issued on</label>' + dateIn('karigar_issued_on') + '</div>' +
    '<div class="field"><label>Received back (g)</label>' + numIn('karigar_received_g') + '</div>' +
    '<div class="field"><label>Received on</label>' + dateIn('karigar_received_on') + '</div>' +
    (S.dbv14 ? '<div class="field"><label>Due back from karigar</label>' + dateIn('karigar_due') + '</div>' : '') +
    '</div>' +
    '<div id="o-kg-ledger"></div>' +
    '</div></div>' +

    '<div class="card o-totals" id="o-totals"></div>' +

    '<div class="section-label">Notes</div>' +
    '<div class="card"><div class="field" style="margin-bottom:0"><textarea data-of="notes" style="min-height:80px" placeholder="Design details, finish, colour of stones, packing, special instructions…">' + fv('notes') + '</textarea></div></div>' +

    (isNew
      ? '<button class="btn btn-primary" data-action="o-save" data-quote="1" id="o-quote-btn">Save quotation</button>' +
        '<div class="hint" style="text-align:center;margin:6px 0 10px">Approve it — or mark it not approved — on the next screen.</div>' +
        '<button class="btn btn-secondary" data-action="o-save" id="o-save-btn">Already approved — save as order</button>'
      : '<button class="btn btn-primary" data-action="o-save" id="o-save-btn">' + (isQuote ? 'Save quotation' : 'Save changes') + '</button>') +
    '<div style="height:10px"></div>' +
    '</div>';
  redrawOrderItems();
  applyOTypeVisibility();
  orderRecalcView();
}

function redrawOrderItems() {
  const box = $('#o-items');
  if (!box) return;
  const many = S.ord.items.length > 1;
  box.innerHTML = S.ord.items.map((it, i) => {
    const f = (k, label, ph, dec, full) => '<div class="' + (full ? 'full' : '') + '"><div class="oi-l">' + label + '</div>' +
      '<input type="text"' + (dec ? ' inputmode="decimal"' : '') + ' autocomplete="off" data-oi="' + k + '" data-idx="' + i + '" value="' + esc(it[k]) + '" placeholder="' + (ph || '') + '"></div>';
    const cats = ITEM_CATS.slice();
    if (it.category && cats.indexOf(it.category) === -1) cats.unshift(it.category);
    let photo;
    if (it._photo) {
      photo = '<img class="oi-thumb" src="' + URL.createObjectURL(it._photo.blob) + '" alt="Design photo">' +
        '<div class="photo-row">' +
        (it._photo.src && typeof cropPhotoFile === 'function' ? '<button type="button" class="btn btn-small btn-secondary" data-action="o-item-crop" data-idx="' + i + '">Crop</button>' : '') +
        '<button type="button" class="btn btn-small btn-secondary" data-action="o-item-photo" data-idx="' + i + '">Retake</button>' +
        '<button type="button" class="btn btn-small btn-ghost" data-action="o-item-photo-del" data-idx="' + i + '">Remove</button></div>';
    } else if (it.photo_path) {
      photo = '<div class="photo-row" style="align-items:center"><span class="ps-saved" style="font-size:13px;font-weight:650">Photo saved ✓</span>' +
        '<button type="button" class="btn btn-small btn-secondary" data-action="o-item-photo" data-idx="' + i + '">Replace</button>' +
        '<button type="button" class="btn btn-small btn-ghost" data-action="o-item-photo-del" data-idx="' + i + '">Remove</button></div>';
    } else if (it.cat_photo) {
      photo = '<img class="oi-thumb" data-catphoto="' + esc(it.cat_photo) + '" alt="Catalogue photo">' +
        '<div class="photo-row"><button type="button" class="btn btn-small btn-secondary" data-action="o-item-photo" data-idx="' + i + '">Use another photo</button></div>';
    } else if (it._copy) {   // repeat order: the photo of the earlier order's item
      photo = '<img class="oi-thumb" data-copyphoto="' + esc(it._copy[0] + '|' + it._copy[1]) + '" alt="Design photo">' +
        '<div class="photo-row"><button type="button" class="btn btn-small btn-secondary" data-action="o-item-photo" data-idx="' + i + '">Use another photo</button>' +
        '<button type="button" class="btn btn-small btn-ghost" data-action="o-item-photo-del" data-idx="' + i + '">Remove</button></div>';
    } else {
      photo = '<button type="button" class="btn btn-small btn-secondary" data-action="o-item-photo" data-idx="' + i + '">📷 Add design photo</button>';
    }
    return '<div class="fu-row oi-row">' +
      '<div class="fu-top"><span class="chip chip-type">Item ' + (i + 1) + '</span>' +
      (it.catalogue_id ? '<span class="chip chip-cat" style="margin-right:auto;margin-left:6px">From catalogue</span>' : '') +
      (many ? '<button type="button" class="fu-x" data-action="o-item-del" data-idx="' + i + '">✕</button>' : '') + '</div>' +
      '<div class="oi-grid">' +
      '<div><div class="oi-l">Type of piece</div><select data-oi="category" data-idx="' + i + '"><option value="">Choose…</option>' +
      cats.map((c) => '<option value="' + esc(c) + '"' + (c === it.category ? ' selected' : '') + '>' + esc(c) + '</option>').join('') + '</select></div>' +
      f('design_code', 'Tag / design no.', 'e.g. PK-1042') +
      f('description', 'Description', 'e.g. Polki choker with emerald drops', false, true) +
      f('qty', 'Qty (pcs)', '1', true) +
      f('size', 'Size', 'e.g. 2.6 / 16 in') +
      f('gross_wt', 'Gross wt (g)', '0.000', true) +
      f('net_wt', 'Net metal wt (g)', '0.000', true) +
      jewelItemFieldsHTML(it, i, S.formState.o_metal || 'Gold') +
      f('stone_details', 'Other stones', 'e.g. kundan, emerald drops', false, true) +
      '</div>' +
      '<div class="oi-photo">' + photo + '</div>' +
      '</div>';
  }).join('');
  // catalogue photos load after the boxes are drawn
  const imgs = box.querySelectorAll('img[data-catphoto]');
  if (imgs.length && typeof signedUrls === 'function') {
    signedUrls('catalogue', Array.from(imgs).map((im) => im.dataset.catphoto)).then((m) => {
      imgs.forEach((im) => { const u = m.get(im.dataset.catphoto); if (u) im.src = u; });
    });
  }
  const cps = box.querySelectorAll('img[data-copyphoto]');
  if (cps.length) {
    shotUrls(Array.from(cps).map((im) => im.dataset.copyphoto.split('|'))).then((m) => {
      cps.forEach((im) => { const u = m.get(im.dataset.copyphoto); if (u) im.src = u; });
    }).catch(() => {});
  }
}

function applyOTypeVisibility() {
  const t = curOType();
  const show = (sel, on) => { const e = $(sel); if (e) e.style.display = on ? '' : 'none'; };
  show('#o-sec-jw', t === 'job_work');
  show('#o-sec-karigar', appOn('karigars') && (t === 'job_work' || t === 'custom'));
  const hint = $('#o-type-hint');
  if (hint) hint.textContent =
    t === 'job_work' ? 'The client gives the gold. Record their gold below so the balance is tracked.'
      : t === 'ready_stock' ? 'Pieces from your ready stock. Note the tag number and weight of each piece the client picked.'
        : t === 'custom' ? 'Made to the client\'s design. Add a reference photo for each item.'
          : 'Choose one to continue.';
}

function orderRecalcView() {
  const box = $('#o-totals');
  if (!box || !S.ord) return;
  const o = formOrderObj();
  const c = orderCalc(o, S.ord.items);
  const row = (k, v, cls) => '<div class="o-lrow' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>';
  box.innerHTML =
    (c.gross ? row('Gross weight', grams(c.gross)) : '') +
    (c.ct ? row('Diamonds / stones', carats(c.ct)) : '') +
    row('Net metal weight', grams(c.net) + (c.pcs ? ' · ' + c.pcs + ' pc' + (c.pcs === 1 ? '' : 's') : ''), 'o-total');
  const jl = $('#o-jw-ledger');
  if (jl) jl.innerHTML = jwLedgerHTML(jwLedger(o, c.net));
  const kl = $('#o-kg-ledger');
  if (kl) kl.innerHTML = numOrNull(o.karigar_issued_g) != null ? karigarHTML(Object.assign({}, o, { karigar_name: '', karigar_id: null, metal: S.formState.o_metal })) : '';
}

function onOrderInput(e) {
  const t = e.target;
  if (!S.ord || !$('#order-form')) return;
  if (t.dataset.oi != null) {
    const idx = +t.dataset.idx, key = t.dataset.oi;
    const it = S.ord.items[idx];
    if (it) it[key] = t.value;
    if (key === 'metal_color') syncOrderColor();
    if (it && JEWEL_TOGGLE_KEYS.indexOf(key) > -1) {
      if (key === 'diamond_type' && !t.value) { it.diamond_ct = ''; it.diamond_pcs = ''; it.diamond_quality = ''; it.diamond_rate = ''; it.diamond_cert_lab = ''; it.diamond_cert_no = ''; }
      redrawOrderItems();
    }
    orderRecalcView();
  } else if (t.dataset.of) {
    if (t.id === 'o-vendor' && t.value === '__new') {
      t.value = S.ord.o.vendor_id || '';
      if (typeof openVendorModal === 'function') {
        openVendorModal(null, (v) => {
          S.ord.o.vendor_id = v.id;
          const sel = $('#o-vendor');
          if (sel) sel.innerHTML = vendorOptionsHTML(v.id);
        });
      }
      return;
    }
    if (t.id === 'o-karigar' && t.value === '__new') {
      t.value = S.ord.o.karigar_id || '';
      if (typeof openKarigarModal === 'function') {
        openKarigarModal(null, (k) => {
          S.ord.o.karigar_id = k.id;
          const sel = $('#o-karigar');
          if (sel) sel.innerHTML = karigarOptionsHTML(k.id);
        });
      }
      return;
    }
    S.ord.o[t.dataset.of] = t.value;
    orderRecalcView();
  }
}

function onSegChange(group) {
  if (!S.ord || !$('#order-form')) return;
  if (group === 'o_type') applyOTypeVisibility();
  if (group === 'o_metal') {
    const metal = S.formState.o_metal || 'Gold';
    if (!S.formState.o_metal) S.formState.o_metal = 'Gold';
    if (purityOptions(metal).indexOf(S.formState.o_purity) === -1) S.formState.o_purity = defaultPurity(metal);
    const w = $('#o-purity-wrap');
    if (w) w.innerHTML = segHTML('o_purity', purityOptions(metal), S.formState.o_purity);
    // a gold colour does not fit silver (and the other way round)
    S.ord.items.forEach((it) => { if (it.metal_color && colorOptions(metal).indexOf(it.metal_color) === -1) it.metal_color = ''; });
    redrawOrderItems();
    syncOrderColor();
  }
  if (group === 'o_color') {
    const c = S.formState.o_color || '';
    S.ord.items.forEach((it) => { it.metal_color = c; });
    redrawOrderItems();
  }
  orderRecalcView();
}
window.INPUT_HOOKS.push(onOrderInput);
window.SEG_HOOKS.push(onSegChange);

function orderItemPhoto(idx) {
  const ov = openModal(
    '<h3>Design photo — item ' + (idx + 1) + '</h3>' +
    '<p>Photo of the piece, a sketch, or the client\'s reference design.</p>' +
    '<div style="display:flex;flex-direction:column;gap:10px">' +
    '<button class="btn btn-primary" data-m="cam">📷 Take photo</button>' +
    '<button class="btn btn-secondary" data-m="gal">🖼️ Choose from gallery</button>' +
    '</div>');
  const go = (fromGallery) => {
    closeModal();
    pickImage(async (file) => {
      const p = await photoFromFile(file, 'Design photo');   // the crop screen; null = cancelled
      const it = p && S.ord && S.ord.items[idx];
      if (!it) return;
      it._photo = p;
      redrawOrderItems();
    }, fromGallery);
  };
  ov.querySelector('[data-m=cam]').onclick = () => go(false);
  ov.querySelector('[data-m=gal]').onclick = () => go(true);
}

/* "Crop" under a design photo that was just added (not saved yet) */
async function recropItemPhoto(idx) {
  const it = S.ord && S.ord.items[idx];
  if (!it || !it._photo || !it._photo.src || typeof cropPhotoFile !== 'function') return;
  const p = await cropPhotoFile(it._photo.src.file, 'Design photo', it._photo.src);
  if (!p || !S.ord || S.ord.items[idx] !== it) return;
  it._photo = p;
  redrawOrderItems();
}

function itemHasContent(it) {
  return !!(String(it.category || '').trim() || String(it.description || '').trim() || String(it.design_code || '').trim() ||
    num(it.net_wt) || num(it.gross_wt) || it._photo || it.photo_path || it._copy || it.catalogue_id || it.diamond_type);
}

async function saveOrder(asQuote, credit) {
  const t = curOType();
  if (!t) { toast('Choose the order type first.', 'err'); try { $('#order-form').scrollIntoView({ behavior: 'smooth' }); } catch (_) {} return; }
  const items = S.ord.items.filter(itemHasContent);
  if (!items.length) { toast('Add at least one item.', 'err'); return; }
  const o = formOrderObj();
  const isNew = !S.ord.id;
  // credit rules (credit.js): a new approved order for a shop that is late to pay, on hold or at its limit
  if (isNew && !asQuote && !credit && typeof creditOn === 'function' && creditOn()) {
    const ord = S.ord;
    const probs = await creditProblems(ord.client.id);
    if (S.ord !== ord) return;   // left the form meanwhile
    if (probs.length) {
      creditAskOrder(probs, ord.client.trade_name, () => saveOrder(false, { ok: probs }), () => saveOrder(true, { quote: probs }));
      return;
    }
  }
  const kg = t !== 'ready_stock';
  const kid = kg ? (o.karigar_id || null) : null;
  const kRow = kid ? (S.karigars || []).find((k) => k.id === kid) : null;
  const row = {
    client_id: S.ord.client.id,
    order_type: t,
    order_date: o.order_date || todayStr(),
    due_date: o.due_date || null,
    metal: o.metal,
    purity: o.purity,
    wastage_pct: numOrNull(o.wastage_pct),
    client_metal_g: t === 'job_work' ? numOrNull(o.client_metal_g) : null,
    client_metal_purity: t === 'job_work' && numOrNull(o.client_metal_g) != null ? o.client_metal_purity : null,
    client_metal_on: t === 'job_work' ? (o.client_metal_on || null) : null,
    karigar_id: kid,
    karigar_name: kRow ? kRow.name : (kg ? (o.legacy_karigar || null) : null),
    karigar_issued_g: kg ? numOrNull(o.karigar_issued_g) : null,
    karigar_issued_on: kg ? (o.karigar_issued_on || null) : null,
    karigar_received_g: kg ? numOrNull(o.karigar_received_g) : null,
    karigar_received_on: kg ? (o.karigar_received_on || null) : null,
    notes: String(o.notes || '').trim() || null,
  };
  if (S.dbv6) row.vendor_id = o.vendor_id || null;
  if (S.dbv14) row.karigar_due = kid ? (o.karigar_due || null) : null;   // update 14: when the karigar gives it back

  const btns = [$('#o-save-btn'), $('#o-quote-btn')].filter(Boolean);
  const labels = btns.map((b) => b.textContent);
  btns.forEach((b) => { b.disabled = true; });
  const mainBtn = asQuote ? $('#o-quote-btn') : $('#o-save-btn');
  if (mainBtn) mainBtn.textContent = 'Saving…';
  const fail = (msg) => { btns.forEach((b, i) => { b.disabled = false; b.textContent = labels[i]; }); toast(msg, 'err'); };

  let id = S.ord.id;
  let orderNo = S.ord.orderNo;
  let status = S.ord.status || 'new';
  if (isNew) {
    status = asQuote ? 'quote' : 'new';
    row.created_by = S.me.id;
    row.status = status;
    const { data, error } = await db.from('orders').insert(row).select('id, order_no').single();
    if (error) { fail('Could not save the order — please try again.'); return; }
    id = data.id;
    orderNo = data.order_no;
  } else {
    const { error } = await db.from('orders').update(row).eq('id', id);
    if (error) { fail('Could not save — please try again.'); return; }
  }

  // design photos
  let photoFail = false;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!it._photo) {
      if (it._copy && !it.photo_path) {   // repeat order: copy the earlier order's photo
        const p = await copyItemPhoto(it._copy, id, i);
        if (p) { it.photo_path = p; it._copy = null; } else photoFail = true;
      }
      continue;
    }
    const path = id + '/item-' + Date.now() + '-' + i + '.jpg';
    const { error: upErr } = await db.storage.from('orders').upload(path, it._photo.blob, { contentType: 'image/jpeg' });
    if (upErr) photoFail = true; else { it.photo_path = path; it._photo = null; it._copy = null; }
  }

  // items: add the new set first, then remove the old one (so nothing is lost if a step fails)
  const itemRows = items.map((it, i) => Object.assign({
    order_id: id, sort: i,
    category: String(it.category || '').trim() || null,
    description: String(it.description || '').trim() || null,
    design_code: String(it.design_code || '').trim() || null,
    qty: Math.max(1, parseInt(it.qty, 10) || 1),
    gross_wt: numOrNull(it.gross_wt), net_wt: numOrNull(it.net_wt),
    stone_details: String(it.stone_details || '').trim() || null,
    stone_amount: round2(num(it.stone_amount)),   // not shown any more — keeps an older value
    size: String(it.size || '').trim() || null,
    photo_path: it.photo_path || null,
    catalogue_id: it.catalogue_id || null,
  }, jewelRow(it)));
  const { error: itErr } = await db.from('order_items').insert(itemRows);
  if (itErr) toast('Order saved, but the items could not be saved — open the order and tap Edit to add them again.', 'err');
  else if (S.ord.oldItemIds.length) await db.from('order_items').delete().in('id', S.ord.oldItemIds);

  // catalogue pieces: reserved while the order is open, sold when delivered
  const newCat = itemRows.map((r) => r.catalogue_id).filter(Boolean);
  const removedCat = (S.ord.oldCatIds || []).filter((x) => newCat.indexOf(x) === -1);
  if (newCat.length || removedCat.length) await syncCatalogueStatus(status, itErr ? [] : newCat, itErr ? [] : removedCat, id);

  // karigar account entries
  if (row.karigar_id || !isNew) await syncOrderKarigarTxns(id, row, ordNo(orderNo) + ' · ' + (S.ord.client.trade_name || ''));

  const dueMoved = !isNew && (S.ord.origDue || '') !== (row.due_date || '');
  const crNote = credit && typeof creditNoteText === 'function' ? ' · ' + (credit.ok ? creditNoteText(credit.ok, true) : creditNoteText(credit.quote, false)) : '';
  await db.from('order_updates').insert({
    order_id: id, status: isNew ? status : null,
    note: isNew ? (asQuote ? 'Quotation created' : 'Order created') + (S.ord.repeatOf ? ' · ' + ordNo(S.ord.repeatOf) + ' repeated' : '') +
      (S.ord.fromPick ? ' · From the designs the shop picked' : '') + (S.ord.fromDesign ? ' · From a design the shop sent' : '') +
      (S.ord.fromStock ? ' · From the shop\'s ready-stock choice' : '') + (S.ord.fromPrebook ? ' · From the shop\'s pre-booking' : '') + crNote
      : 'Details edited' + (dueMoved ? ' · ' + (typeof dueChangeText === 'function' ? dueChangeText(S.ord.origDue, row.due_date) : 'Delivery date changed') : ''),
    created_by: S.me.id,
  });
  if (isNew && S.ord.fromPick && typeof pickOrdered === 'function') await pickOrdered(S.ord.fromPick, id, S.ord.client.id);
  if (isNew && S.ord.fromDesign && typeof designOrdered === 'function') await designOrdered(S.ord.fromDesign, id, S.ord.client.id);
  if (isNew && S.ord.fromStock && typeof stockOrdered === 'function') await stockOrdered(S.ord.fromStock, id);
  if (isNew && S.ord.fromPrebook && typeof prebookOrdered === 'function') await prebookOrdered(S.ord.fromPrebook, id);

  if (!itErr) {
    toast(photoFail ? 'Saved — but a design photo could not be uploaded.' : (isNew ? (asQuote ? 'Quotation saved ✓' : 'Order saved ✓') : 'Saved ✓'), photoFail ? 'err' : 'ok');
  }
  S.ord = null;
  S.roData = null;   // re-order reminders count this order
  // editing: drop the Edit screen so Back doesn't lead to a stale copy of the order
  if (!isNew && S.sub.length > 1) { S.suppressPop = true; try { history.back(); } catch (_) {} S.sub.pop(); }
  openOrder(id, true);
}

/* ============================================================
   ORDER PAGE
   ============================================================ */
async function fetchOrder(id) {
  const { data, error } = await db.from('orders').select('*, clients(id, trade_name, city, mobile)').eq('id', id).maybeSingle();
  if (error || !data) { toast('Could not open the order.', 'err'); return null; }
  return data;
}

async function openOrder(id, replace) {
  const o = await fetchOrder(id);
  if (!o) return;
  const title = ordNo(o.order_no);
  let first = o;
  showSub(title, () => {
    const use = (x) => {
      const top = S.sub[S.sub.length - 1];
      if (!x || !top || top.title !== title) return;   // user already moved on
      renderOrderPage(x); loadOrderDetails(x);
      if (typeof drawCadBox === 'function') drawCadBox(x);
      if (typeof loadOrderVendorBox === 'function' && appOn('vendors')) loadOrderVendorBox(x);
    };
    if (first) { const x = first; first = null; use(x); }
    else { $('#content').innerHTML = '<div class="empty">Loading…</div>'; fetchOrder(id).then(use); }   // fresh data after Back
  }, replace);
}

function renderOrderPage(o) {
  const cl = o.clients || {};
  const quote = o.status === 'quote';
  const approved = isLive(o);
  const docBtn = (kind, label) => '<button class="btn btn-small btn-secondary" data-action="d-order" data-id="' + o.id + '" data-kind="' + kind + '">' + label + '</button>';

  $('#content').innerHTML =
    '<div class="client-head">' +
    '<h2>' + ordNo(o.order_no) + '</h2>' +
    '<div class="co"><span class="o-headlink" data-action="open-client" data-id="' + o.client_id + '">' + esc(cl.trade_name || 'Client') + ' ›</span>' +
    (cl.city ? ' · ' + esc(cl.city) : '') + '</div>' +
    '<div class="chips">' + chipOType(o.order_type) + chipStatus(o.status) +
    '<span class="chip">' + esc(fmtD(o.order_date)) + '</span>' +
    (o.due_date ? '<span class="chip">' + (isOpenStatus(o.status) && o.due_date < todayStr() ? '⚠ ' : '') + 'Due ' + esc(fmtD(o.due_date)) + '</span>' : '') +
    (o.due_date && o.first_due_date && o.first_due_date !== o.due_date ? '<span class="chip">' + esc('First promised ' + fmtD(o.first_due_date)) + '</span>' : '') +
    '</div></div>' +

    (quote ? '<div class="card o-approve"><div class="o-approve-q">Did the client approve this quotation?</div>' +
      '<div class="action-row" style="margin:0">' +
      '<button class="btn btn-primary" data-action="o-convert" data-id="' + o.id + '">✓ Approved</button>' +
      '<button class="btn btn-secondary" data-action="o-status" data-id="' + o.id + '" data-s="declined">✗ Not approved</button>' +
      '</div></div>' : '') +
    (o.status === 'declined' ? '<div class="notice">The client did not approve this quotation.' +
      (o.lost_reason ? '<div class="lost-why">' + esc('Reason: ' + lostLabel(o.lost_reason)) + (o.lost_note ? ' — <span class="noi18n">' + esc(o.lost_note) + '</span>' : '') + '</div>' : '') + '</div>' +
      '<button class="btn btn-secondary" data-action="o-status" data-id="' + o.id + '" data-s="quote" style="margin-bottom:10px">Reopen quotation</button>' : '') +
    (o.status === 'cancelled' ? '<button class="btn btn-primary" data-action="o-status" data-id="' + o.id + '" data-s="new" style="margin-bottom:10px">Reopen order</button>' : '') +

    (approved ? '<div class="section-label">Order status</div><div class="card os-card" id="o-stage-view"><div class="empty" style="padding:6px">Loading…</div></div>' : '') +

    '<div class="action-row">' +
    '<button class="btn btn-secondary" data-action="o-edit" data-id="' + o.id + '">Edit</button>' +
    '<button class="btn btn-secondary" data-action="o-note" data-id="' + o.id + '">＋ Note</button>' +
    '<button class="btn btn-secondary" data-action="o-share" data-id="' + o.id + '">WhatsApp</button>' +
    '</div>' +
    '<div class="o-more-acts">' +
    (isOpenStatus(o.status) ? '<button class="btn btn-small btn-secondary" data-action="o-due" data-id="' + o.id + '">📅 Change delivery date</button>' : '') +
    '<button class="btn btn-small btn-secondary" data-action="o-repeat" data-id="' + o.id + '">↻ Repeat order</button>' +
    (S.dbv8 && approved && typeof openStatusLink === 'function' ? '<button class="btn btn-small btn-secondary" data-action="o-link" data-id="' + o.id + '">🔗 Status link for the shop</button>' : '') +
    (approved && typeof x23 === 'function' && x23() ? '<button class="btn btn-small btn-secondary" data-action="tr-open" data-id="' + o.id + '">🔗 Link for the shop\'s customer</button>' : '') +   // customers.js
    (typeof workOn === 'function' && workOn() ? '<button class="btn btn-small btn-secondary" data-action="wo-give-for" data-c="' + (o.client_id || '') + '" data-o="' + (o.order_no || '') + '">📝 Give work</button>' : '') +   // work.js
    (typeof careOn === 'function' && careOn() ? '<button class="btn btn-small btn-secondary" data-action="cs-new-for" data-c="' + (o.client_id || '') + '" data-o="' + (o.order_no || '') + '">🙋 Complaint</button>' : '') +   // care.js
    '</div>' +

    '<div id="o-cad-view"></div>' +
    '<div id="o-final-view"></div>' +
    '<div id="o-igi-view"></div>' +
    '<div id="o-delivery-view"></div>' +
    '<div id="o-vendor-view"></div>' +

    '<div class="section-label">Documents (PDF)</div>' +
    '<div class="doc-row">' +
    (quote || o.status === 'declined' ? docBtn('quote', 'Quotation') : docBtn('slip', 'Order slip')) +
    (approved ? docBtn('challan', o.order_type === 'job_work' ? 'Job-work challan' : 'Delivery challan') : '') +
    (isOpenStatus(o.status) && typeof buildJobCardPdf === 'function' ? '<button class="btn btn-small btn-secondary" data-action="d-jobcard" data-id="' + o.id + '">Job card (QR)</button>' : '') +
    (o.order_type === 'job_work' && numOrNull(o.client_metal_g) != null ? docBtn('receipt', 'Gold receipt') : '') +
    (o.karigar_id && numOrNull(o.karigar_issued_g) != null && appOn('karigars') ? '<button class="btn btn-small btn-secondary" data-action="o-kchallan" data-id="' + o.id + '">Karigar challan</button>' : '') +
    '</div>' +

    '<div class="section-label">Weight</div>' +
    '<div class="card" id="o-sum"><div class="empty" style="padding:6px">Loading…</div></div>' +
    '<div id="o-items-view"></div>' +
    '<div id="o-ledgers"></div>' +
    (o.notes ? '<div class="section-label">Notes</div><div class="card" style="white-space:pre-wrap;font-size:14.5px">' + esc(o.notes) + '</div>' : '') +
    '<div id="o-timeline"></div>' +

    '<div style="display:flex;gap:10px;justify-content:center;margin:18px 0 6px">' +
    (isOpenStatus(o.status) ? '<button class="btn btn-small btn-ghost" data-action="o-status" data-id="' + o.id + '" data-s="cancelled">Cancel order</button>' : '') +
    '<button class="btn btn-small btn-danger-ghost" data-action="o-delete" data-id="' + o.id + '">Delete</button>' +
    '</div>';
}

/* the stages of an approved order: tap one to set it. Every tick shows when it was ticked
   (date, time) and who ticked it; a step the order went past without a tick says so. */
function tickStamp(u) {
  if (!u) return '';
  const who = u.created_by ? String(nameOf(u.created_by)).split(' ')[0] : '';
  return fmtD(u.created_at) + ', ' + fmtTime(u.created_at) + (who && who !== '—' ? ' · ' + who : '');
}
function stageCardHTML(o, ups) {
  const tick = {};   // the newest tick of each stage ("ready" is the old name of Finished)
  (ups || []).slice().reverse().forEach((u) => { if (u.status) tick[u.status === 'ready' ? 'finished' : u.status] = u; });
  const cur = o.status === 'ready' ? ORDER_STAGES.indexOf('finished') : ORDER_STAGES.indexOf(o.status);
  const row = (key, label, state, sub, tap) => '<div class="os-row ' + state + (tap ? ' tap' : '') + '"' + (tap ? ' data-action="o-status" data-id="' + o.id + '" data-s="' + key + '"' : '') + '>' +
    '<span class="os-dot">' + (state === 'pending' ? '' : state === 'skip' ? '–' : '✓') + '</span>' +
    '<span class="os-name">' + esc(label) + (sub ? '<span class="os-when">' + esc(sub) + '</span>' : '') + '</span>' +
    '<span class="os-date">' + (state === 'pending' && tap ? 'Tap to set' : '') + '</span></div>';
  const approved = tick.new ? tickStamp(tick.new) : (o.order_date ? fmtD(o.order_date) : '');
  const delivered = tick.delivered ? tickStamp(tick.delivered) : (o.delivered_on ? fmtD(o.delivered_on) : '');
  if (!S.dbv6) {
    return '<div class="notice" style="margin:0 0 8px">CAD, wax, diamond setting and the other stages need the database update (ark-update-payments-vendors.sql) — ask the owner to run it.</div>' +
      row('new', 'Approved', 'done', approved, false) +
      row('delivered', 'Delivered', o.status === 'delivered' ? 'cur' : 'pending', o.status === 'delivered' ? delivered : '', o.status !== 'delivered');
  }
  // only the stages in use (More → App settings); the order's own stage always shows
  return row('new', 'Approved', 'done', approved, false) +
    activeStages(o.status).map((k) => {
      const i = ORDER_STAGES.indexOf(k);
      const when = k === 'delivered' ? delivered : tickStamp(tick[k]);
      if (i < cur) return row(k, OSTATUS_LABEL[k], tick[k] ? 'done' : 'skip', tick[k] ? when : 'Not ticked', true);
      if (i === cur) return row(k, OSTATUS_LABEL[k], 'cur', when, false);
      return row(k, OSTATUS_LABEL[k], 'pending', '', true);
    }).join('');
}

async function loadOrderDetails(o) {
  const [ir, ur] = await Promise.all([
    db.from('order_items').select('*').eq('order_id', o.id).order('sort', { ascending: true }),
    db.from('order_updates').select('*').eq('order_id', o.id).order('created_at', { ascending: false }).limit(100),
  ]);
  if (!$('#o-sum')) return;
  const items = ir.data || [], ups = ur.data || [];
  const c = orderCalc(o, items);
  const row = (k, v, cls) => '<div class="o-lrow' + (cls ? ' ' + cls : '') + '"><span>' + k + '</span><b>' + v + '</b></div>';
  const silver = o.metal === 'Silver';

  // stages
  const sv = $('#o-stage-view');
  if (sv) sv.innerHTML = stageCardHTML(o, ups);

  // weights
  $('#o-sum').innerHTML =
    '<div class="o-ledger" style="margin:0;border:0;padding:0;background:none">' +
    row('Net metal weight', grams(c.net) + (o.purity ? ' · ' + esc(purityLabel(o.purity)) : ''), 'o-total') +
    (o.purity && c.net ? row(silver ? 'Fine silver' : 'Fine gold', grams(c.net * num(o.purity) / 100)) : '') +
    (c.gross ? row('Gross weight', grams(c.gross)) : '') +
    (c.pcs ? row('Pieces', String(c.pcs)) : '') +
    (c.ct ? row('Diamonds / stones', carats(c.ct)) : '') +
    '</div>';

  // items
  const urls = await orderItemPhotoUrls(items);
  const iv = $('#o-items-view');
  if (!iv) return;
  iv.innerHTML = '<div class="section-label">Items (' + items.length + ')</div>' +
    (items.length ? items.map((it, i) => {
      const u = urls[i];
      const bits = [];
      if (num(it.qty) > 1) bits.push(it.qty + ' pcs');
      if (it.gross_wt != null) bits.push('Gross ' + grams(it.gross_wt));
      if (it.net_wt != null) bits.push('Net ' + grams(it.net_wt));
      if (it.size) bits.push('Size ' + esc(it.size));
      return '<div class="card o-item">' +
        (u ? '<a href="' + u + '" target="_blank" rel="noopener"><img class="o-item-img" src="' + u + '" alt="Design ' + (i + 1) + '"></a>' : '') +
        '<div class="o-item-body">' +
        '<div class="o-item-title">' + (i + 1) + '. ' + esc(it.category || 'Item') + (it.design_code ? ' <span class="o-tag">' + esc(it.design_code) + '</span>' : '') + '</div>' +
        (it.description ? '<div class="o-item-desc">' + esc(it.description) + '</div>' : '') +
        (bits.length ? '<div class="o-item-meta">' + bits.join(' · ') + '</div>' : '') +
        jewelMetaHTML(it, o.metal) +
        (it.stone_details ? '<div class="o-item-meta">' + (it.diamond_type ? 'Other stones: ' : 'Stones: ') + esc(it.stone_details) + '</div>' : '') +
        (it.catalogue_id ? '<div class="o-item-meta"><a href="#" data-action="cat-open" data-id="' + it.catalogue_id + '">Catalogue piece ›</a></div>' : '') +
        (typeof canStockItem === 'function' && canStockItem(o, it) ? '<div class="o-item-meta"><button class="btn btn-small btn-secondary" data-action="it-stock" data-order="' + o.id + '" data-id="' + it.id + '">📦 Add to stock</button></div>' : '') +
        '</div></div>';
    }).join('') : '<div class="empty" style="padding:10px">No items — tap Edit to add them.</div>');

  if (typeof markStockedItems === 'function') markStockedItems(o.id);   // pieces already added to the stock (update 19)
  // the finished piece next to the design
  if (typeof drawFinalBox === 'function') drawFinalBox(o, items, urls);
  // IGI certificate · who received it
  if (typeof drawIgiBox === 'function') drawIgiBox(o, items, ups);
  if (typeof drawDeliveryBox === 'function') drawDeliveryBox(o);

  // gold ledgers
  const led = jwLedger(o, c.net);
  const kgH = appOn('karigars') ? karigarHTML(o) : '';
  const lg = $('#o-ledgers');
  if (lg) lg.innerHTML =
    (o.order_type === 'job_work' ? '<div class="section-label">Client\'s gold</div><div class="card">' +
      (led ? '<div class="o-lrow"><span>Received' + (o.client_metal_on ? ' · ' + esc(fmtD(o.client_metal_on)) : '') + '</span><b>' + grams(o.client_metal_g) + ' · ' + esc(purityLabel(o.client_metal_purity)) + '</b></div>' + jwLedgerHTML(led)
        : '<div class="empty" style="padding:6px">Client\'s gold not recorded yet — tap Edit.</div>') + '</div>' : '') +
    (kgH ? '<div class="section-label">Karigar</div><div class="card">' + kgH + '</div>' : '');

  // timeline
  const tv = $('#o-timeline');
  if (tv) tv.innerHTML = ups.length ? '<div class="section-label">History</div>' + ups.map((u) =>
    '<div class="timeline-item"><div class="t-meta"><span>' + esc(!u.created_by && /^The shop /.test(u.note || '') ? 'The shop' : !u.created_by && /^The karigar /.test(u.note || '') ? (o.karigar_name || 'The karigar') : nameOf(u.created_by)) + '</span><span>' + fmtDT(u.created_at) + '</span></div>' +
    (u.status ? '<div style="margin:2px 0 4px">' + chipStatus(u.status) + '</div>' : '') +
    (u.note ? '<div class="t-notes">' + esc(u.note) + '</div>' : '') + '</div>').join('') : '';
}

/* ---------------- order actions ---------------- */
function stageIndex(st) { return st === 'ready' ? ORDER_STAGES.indexOf('finished') : ORDER_STAGES.indexOf(st); }

/* change an order's status, write it in the history and keep its catalogue pieces in step.
   Returns the history line's id (for Undo; null if that line could not be written),
   or false when the status could not be changed. */
async function applyStatus(o, s, opt) {
  const patch = Object.assign({ status: s, delivered_on: s === 'delivered' ? todayStr() : null }, (opt && opt.patch) || {});
  if (S.dbv13 && s === 'quote' && o.lost_reason) Object.assign(patch, { lost_reason: null, lost_note: null });   // reopened: the old reason goes
  // only if nobody changed it meanwhile (another phone, or a box left open)
  const { data, error } = await db.from('orders').update(patch).eq('id', o.id).eq('status', o.status).select('id');
  if (error) {
    toast(String(error.code) === '23514' ? (s === 'igi' ? 'IGI certification needs the database update (ark-update-07.sql).' : 'This needs the database update (ark-update-payments-vendors.sql).') : 'Could not update — try again.', 'err');
    return false;
  }
  if (!data || !data.length) {
    toast(ordNo(o.order_no) + ' was just changed on another phone — check it again.', 'err');
    if (typeof refreshOrderViews === 'function') refreshOrderViews(o, { reload: true });
    return false;
  }
  S.roData = null;
  const { data: up } = await db.from('order_updates').insert({ order_id: o.id, status: s, note: (opt && opt.note) || null, created_by: S.me.id }).select('id').single();
  if (typeof alertStep === 'function') alertStep(o.id, s);   // phone alerts for the others
  // a quotation never held its pieces; a cancelled order already let them go
  if (CLOSED_STATUSES.indexOf(s) === -1 || HOLDING_STATUSES.indexOf(o.status) > -1) await syncCatalogueForOrder(o.id, s);
  return (up && up.id) || null;
}

async function setOrderStatus(id, s) {
  const o = await fetchOrder(id);
  if (!o) return;
  if (s === 'declined' && !S.dbv6) s = 'cancelled';   // before the database update "not approved" is kept as cancelled
  const go = async (opt) => {
    if (await applyStatus(o, s, opt && opt.patch ? opt : null) === false) return;
    openOrder(id, true);
    if (s === 'finished' && typeof offerFinalPhoto === 'function' && S.dbv7) offerFinalPhoto(o, null);   // a photo of the finished piece?
    else if (s === 'delivered' && typeof offerHandover === 'function' && S.dbv8) offerHandover(Object.assign({}, o, { status: s, prev_status: o.status }), null);   // who received it
    else toast(s === 'quote' ? 'Quotation reopened ✓' : 'Marked ' + OSTATUS_LABEL[s] + ' ✓', 'ok');
  };
  if (o.status === 'cancelled' && s === 'new') {
    const taken = await piecesTaken(id);
    if (taken.length) { warnPiecesTaken(taken, 'Reopen anyway', go); return; }
  }
  if (s === 'declined' && S.dbv13) lostAsk(o, go);
  else if (s === 'declined' || (s === 'cancelled' && o.status === 'quote')) {
    confirmModal('Not approved?', 'The quotation will be marked Not approved. You can reopen it later.', 'Not approved', () => go(), true);
  } else if (s === 'cancelled') {
    confirmModal('Cancel this order?', 'It stays on record as Cancelled. You can reopen it later.', 'Cancel order', go, true);
  } else if (ORDER_STAGES.indexOf(s) > -1 && stageIndex(o.status) > ORDER_STAGES.indexOf(s)) {
    confirmModal('Move back to ' + OSTATUS_LABEL[s] + '?', 'The order is at ' + OSTATUS_LABEL[o.status] + ' now.', 'Move back', go);
  } else if (s === 'delivered' && typeof creditCheckDelivery === 'function') creditCheckDelivery(o, go);
  else go();
}

/* "Not approved": why? (one tap) — counted in Reports → Quotations not approved */
function lostAsk(o, go) {
  let why = '';
  const ov = openModal('<h3>Not approved — why?</h3><p>The quotation will be marked Not approved (you can reopen it later). Why did the client say no?</p>' +
    '<div class="seg lost-seg">' + LOST_REASONS.map((r) => '<button type="button" data-r="' + r[0] + '">' + esc(r[1]) + '</button>').join('') + '</div>' +
    '<div class="field" style="margin-top:12px"><input type="text" id="lost-note" maxlength="300" autocomplete="off" placeholder="Anything more? (optional)"></div>' +
    '<div class="modal-actions"><button class="btn btn-secondary" data-m="no">Cancel</button>' +
    '<button class="btn btn-primary" data-m="yes" style="background:#b3372f">Not approved</button></div>');
  ov.querySelectorAll('.lost-seg button').forEach((b) => {
    b.onclick = () => { why = why === b.dataset.r ? '' : b.dataset.r; ov.querySelectorAll('.lost-seg button').forEach((x) => x.classList.toggle('on', x.dataset.r === why)); };
  });
  ov.querySelector('[data-m=no]').onclick = closeModal;
  ov.querySelector('[data-m=yes]').onclick = () => {
    const note = ($('#lost-note').value || '').trim();
    closeModal();
    if (!why && !note) { go(); return; }
    go({ patch: { lost_reason: why || 'other', lost_note: note || null }, note: [why ? lostLabel(why) : '', note].filter(Boolean).join(' — ') });
  };
}

/* a catalogue piece can only be in one order — pieces of this order that were taken meanwhile */
async function piecesTaken(orderId) {
  const { data: its } = await db.from('order_items').select('catalogue_id').eq('order_id', orderId);
  const cids = (its || []).map((x) => x.catalogue_id).filter(Boolean);
  if (!cids.length) return [];
  const { data } = await db.from('catalogue_items').select('tag_no, title, status').in('id', cids).neq('status', 'available');
  return data || [];
}
function warnPiecesTaken(taken, yesLabel, onYes) {
  confirmModal('Piece not available', taken.map((c) => (c.tag_no || c.title || 'A piece') + ' (' + String(CAT_STATUS_LABEL[c.status] || c.status).toLowerCase() + ')').join(', ') +
    ' — already in another order or sold. Continue anyway?', yesLabel, onYes);
}
async function convertQuote(id, credit) {
  if (!credit && typeof creditOn === 'function' && creditOn()) {   // credit rules (credit.js)
    const o = await fetchOrder(id);
    if (!o) return;
    const probs = await creditProblems(o.client_id);
    if (probs.length) { creditAskApprove(probs, o.clients && o.clients.trade_name, () => convertQuote(id, probs)); return; }
  }
  const taken = await piecesTaken(id);
  if (taken.length) { warnPiecesTaken(taken, 'Approve anyway', () => doConvertQuote(id, credit)); return; }
  doConvertQuote(id, credit);
}
/* the client approved the quotation → it becomes an order (dated today) */
async function doConvertQuote(id, credit) {
  const { error } = await db.from('orders').update({ status: 'new', order_date: todayStr() }).eq('id', id);
  if (error) { toast('Could not update — try again.', 'err'); return; }
  await db.from('order_updates').insert({ order_id: id, status: 'new', note: 'Quotation approved' + (credit && credit.length ? ' · ' + creditNoteText(credit, true) : ''), created_by: S.me.id });
  await syncCatalogueForOrder(id, 'new');
  toast('Quotation approved ✓', 'ok');
  openOrder(id, true);
}

function openNoteModal(orderId) {
  const ov = openModal(
    '<h3>Add a note</h3><p>Progress update, client request, karigar message — it goes on the order\'s history.</p>' +
    '<div class="field"><textarea id="on-text" style="min-height:90px" placeholder="e.g. Polki setting done, polishing pending"></textarea></div>' +
    '<div class="modal-actions"><button class="btn btn-secondary" data-m="no">Cancel</button><button class="btn btn-primary" data-m="yes">Save note</button></div>');
  ov.querySelector('[data-m=no]').onclick = closeModal;
  ov.querySelector('[data-m=yes]').onclick = async (e) => {
    const t = $('#on-text').value.trim();
    if (!t) { toast('Write the note first.', 'err'); return; }
    e.target.disabled = true;
    const { error } = await db.from('order_updates').insert({ order_id: orderId, note: t, created_by: S.me.id });
    if (error) { e.target.disabled = false; toast('Could not save — try again.', 'err'); return; }
    closeModal(); toast('Note added ✓', 'ok');
    openOrder(orderId, true);
  };
}

async function shareOrderWhatsApp(id) {
  const o = await fetchOrder(id);
  if (!o) return;
  const { data: items } = await db.from('order_items').select('*').eq('order_id', id).order('sort', { ascending: true });
  const cl = o.clients || {};
  const quote = o.status === 'quote';
  const lines = [];
  lines.push('*' + (typeof bizName === 'function' ? bizName() : BRAND) + ' — ' + (quote ? 'Quotation ' : 'Order ') + ordNo(o.order_no) + '*');
  lines.push(OTYPE_LABEL[o.order_type] + (quote ? '' : ' · ' + OSTATUS_LABEL[o.status]));
  lines.push('Client: ' + (cl.trade_name || ''));
  lines.push((quote ? 'Date: ' + fmtD(todayStr()) : 'Order date: ' + fmtD(o.order_date)) + (o.due_date ? ' · Delivery by: ' + fmtD(o.due_date) : ''));
  lines.push('');
  lines.push('*Items*');
  (items || []).forEach((it, i) => {
    const w = [];
    if (num(it.qty) > 1) w.push(it.qty + ' pcs');
    if (it.net_wt != null) w.push('net ' + grams(it.net_wt));
    lines.push((i + 1) + '. ' + [it.category, it.design_code, it.description].filter(Boolean).join(' — ') + (w.length ? ' (' + w.join(', ') + ')' : ''));
    const jb = jewelPdfBits(it, o.metal);
    if (jb.length) lines.push('   ' + jb.join(' · '));
  });
  if (o.order_type === 'job_work' && o.client_metal_g != null) {
    lines.push('');
    lines.push('Your gold received: ' + grams(o.client_metal_g) + (o.client_metal_purity ? ' (' + purityLabel(o.client_metal_purity) + ')' : ''));
  }
  const c = orderCalc(o, items || []);
  if (c.net) lines.push('Total net weight: ' + grams(c.net) + (o.purity ? ' (' + purityLabel(o.purity) + ')' : ''));
  lines.push('');
  lines.push('Thank you!');
  window.open(waUrl(cl.mobile, lines.join('\n')), '_blank');
}

async function deleteOrder(id) {
  const o = await fetchOrder(id);
  if (!o) return;
  const isQuote = o.status === 'quote' || o.status === 'declined';
  const keep = o.status === 'quote' ? ' To keep a record, use “Not approved” instead.' : isOpenStatus(o.status) ? ' To keep a record, use “Cancel order” instead.' : '';
  confirmModal(isQuote ? 'Delete this quotation?' : 'Delete this order?',
    'It will be removed permanently with its items and history.' + keep, 'Delete', async () => {
    if (HOLDING_STATUSES.indexOf(o.status) > -1) await syncCatalogueForOrder(id, 'cancelled');
    await db.from('karigar_txns').delete().eq('order_id', id).eq('auto', true);
    const { error } = await db.from('orders').delete().eq('id', id);
    if (error) { toast('Could not delete — try again.', 'err'); return; }
    toast('Order deleted', 'ok');
    if (S.sub.length) { S.suppressPop = true; try { history.back(); } catch (_) {} goBack(); }
  }, true);
}

async function orderKarigarChallan(orderId) {
  const { data } = await db.from('karigar_txns').select('id').eq('order_id', orderId).eq('kind', 'issue').limit(1);
  if (!data || !data.length) { toast('Choose the karigar and gold issued on the order first (Edit).', 'err'); return; }
  makeAndOfferPdf(() => buildKarigarChallanPdf(data[0].id));
}

/* ============================================================
   HOOKS used by app.js
   ============================================================ */

/* delegated clicks with data-action starting "o-" */
async function onOrderAction(a, el) {
  if (a === 'o-tab-new') { S.pendingCatItems = null; showSub('Choose client', renderPickClient); }
  else if (a === 'o-pick-client') {
    const c = await fetchClient(el.dataset.id);
    if (!c) return;
    // ready stock or an order to make (update 18: ready stock goes on a bill)
    if (!S.pendingCatItems && typeof orderOrStock === 'function') orderOrStock(c, () => startNewOrder(c, null, true), true);
    else startNewOrder(c, null, true);
  }
  else if (a === 'o-new') {
    S.pendingCatItems = null;
    const c = await fetchClient(el.dataset.id);
    if (!c) return;
    if (!el.dataset.type && typeof orderOrStock === 'function') orderOrStock(c, () => startNewOrder(c, null));
    else startNewOrder(c, el.dataset.type || null);
  }
  else if (a === 'o-open') openOrder(el.dataset.id);
  else if (a === 'o-photos') openOrderPhotos(el.dataset.id);
  else if (a === 'o-filter') { S.olist[el.dataset.g] = el.dataset.v; renderOrders(); }
  else if (a === 'o-item-add') {
    const ni = blankItem(S.ord.items[S.ord.items.length - 1]);
    if (S.formState.o_color) ni.metal_color = S.formState.o_color;
    S.ord.items.push(ni); redrawOrderItems(); orderRecalcView();
  }
  else if (a === 'o-item-del') { S.ord.items.splice(+el.dataset.idx, 1); if (!S.ord.items.length) S.ord.items.push(blankItem()); redrawOrderItems(); syncOrderColor(); orderRecalcView(); }
  else if (a === 'o-item-photo') orderItemPhoto(+el.dataset.idx);
  else if (a === 'o-item-crop') recropItemPhoto(+el.dataset.idx);
  else if (a === 'o-item-photo-del') { const it = S.ord.items[+el.dataset.idx]; if (it) { it._photo = null; it.photo_path = null; it._copy = null; } redrawOrderItems(); }
  else if (a === 'o-next') { if (typeof quickMove === 'function') quickMove(el.dataset.id, el.dataset.s, el); }
  else if (a === 'o-due') { if (typeof openDueModal === 'function') openDueModal(el.dataset.id); }
  else if (a === 'o-due-form' && S.ord && S.ord.id) {   // from the Edit form: saved at once, the form keeps the new date
    openDueModal(S.ord.id, (d) => { S.ord.o.due_date = d; S.ord.origDue = d; const inp = $('#o-due-locked'); if (inp) inp.value = d; });
  }
  else if (a === 'o-repeat') startRepeatOrder(el.dataset.id);
  else if (a === 'o-save') saveOrder(el.dataset.quote === '1');
  else if (a === 'o-status') setOrderStatus(el.dataset.id, el.dataset.s);
  else if (a === 'o-convert') convertQuote(el.dataset.id);
  else if (a === 'o-edit') startEditOrder(el.dataset.id);
  else if (a === 'o-note') openNoteModal(el.dataset.id);
  else if (a === 'o-share') shareOrderWhatsApp(el.dataset.id);
  else if (a === 'o-delete') deleteOrder(el.dataset.id);
  else if (a === 'o-kchallan') orderKarigarChallan(el.dataset.id);
  else if (a === 'o-cat-pick') { if (typeof openCatPicker === 'function') openCatPicker(); }
  else if (a === 'o-report-type') { S.olist = { status: 'all', type: el.dataset.v, q: '' }; switchTab('orders'); }
  else if (a === 'o-goto') { S.olist = { status: el.dataset.s || 'open', type: 'all', q: '' }; switchTab('orders'); }
}

/* the client page's Orders section */
async function loadClientOrders(cl) {
  const el = $('#client-orders');
  if (!el) return;
  const { data, error } = await stepTicked(db.from('orders').select('id, order_no, order_type, status, order_date, due_date' + finCol() + ', ' + ORDER_PHOTO_COLS + stepTickCols())
    .eq('client_id', cl.id).order('order_date', { ascending: false })).limit(100);
  if (!$('#client-orders')) return;
  if (error) { el.innerHTML = ''; return; }
  const rows = data || [];
  if (!rows.length) { el.innerHTML = ''; return; }
  const open = rows.filter((o) => isOpenStatus(o.status)).length;
  el.innerHTML = '<div class="section-label">Orders (' + rows.length + ')' + (open ? ' · ' + open + ' open' : '') + '</div>' +
    rows.map((o) => orderListItemHTML(o, false)).join('');
  fillOrderThumbs(el);
}

/* the Today screen: late orders at the very top, then orders stuck too long in one step,
   orders due in the next 3 days further down */
async function loadTodayOrders() {
  const el = $('#today-orders');
  if (!el) return;
  const t = todayStr(), t3 = todayStr(3);
  const { data, error } = await stepTicked(db.from('orders').select('id, order_no, order_type, status, order_date, due_date' + finCol() + ', clients(trade_name), ' + ORDER_PHOTO_COLS + stepTickCols())
    .in('status', OPEN_STATUSES).order('due_date', { ascending: true, nullsFirst: false }).order('order_no', { ascending: true })).limit(500);
  if (!$('#today-orders') || error || !data) return;
  const late = data.filter((o) => o.due_date && o.due_date < t), soon = data.filter((o) => o.due_date && o.due_date >= t && o.due_date <= t3);
  const over = (o) => { const x = stuckInfo(o); return x ? x.days - stuckLimit(o.status) : -1; };
  const stuck = typeof stuckInfo === 'function' ? data.filter((o) => !(o.due_date && o.due_date < t) && stuckInfo(o)).sort((a, b) => over(b) - over(a)) : [];
  const lateEl = $('#today-late');
  if (lateEl) {
    lateEl.innerHTML = late.length ? '<div class="due-group-label overdue sl-row"><span>⚠ Late orders (' + late.length + ')</span>' +
      (typeof renderBoard === 'function' ? '<a href="#" data-action="bd-late">See on the board ›</a>' : '') + '</div>' +
      late.map((o) => orderListItemHTML(o, true, { late: true })).join('') : '';
    fillOrderThumbs(lateEl);
  }
  const stEl = $('#today-stuck');
  if (stEl) {
    stEl.innerHTML = stuck.length ? '<div class="due-group-label stuck sl-row"><span>⏳ Stuck orders (' + stuck.length + ')</span>' +
      (typeof renderBoard === 'function' ? '<a href="#" data-action="bd-stuck">See on the board ›</a>' : '') + '</div>' +
      stuck.map((o) => orderListItemHTML(o, true)).join('') : '';
    fillOrderThumbs(stEl);
  }
  el.innerHTML = soon.length ? '<div class="due-group-label due-soon">Orders due in the next 3 days (' + soon.length + ')</div>' +
    soon.map((o) => orderListItemHTML(o, true)).join('') : '';
  fillOrderThumbs(el);
}

/* the owner Report's Orders block */
function periodStartDate(p) {
  return p === 'all' ? null : p === 'today' ? todayStr() : p === '7d' ? todayStr(-7) : todayStr(-30);
}
async function loadReportOrders(period) {
  const el = $('#report-orders');
  if (!el) return;
  const start = periodStartDate(period);
  let q = db.from('orders').select('order_type, status, created_by').limit(5000);
  if (start) q = q.gte('order_date', start);
  // deliveries in the period: on time (by the first promised date) and how many days they took
  let dq = db.from('orders').select('order_date, due_date, delivered_on' + (S.dbv7 ? ', first_due_date' : '')).eq('status', 'delivered').not('delivered_on', 'is', null).limit(5000);
  if (start) dq = dq.gte('delivered_on', start);
  const pays = typeof payAllEntries === 'function' && appOn('payments');
  const [r, payRows, dr, lr, sr] = await Promise.all([
    q,
    pays ? payAllEntries().catch(() => []) : Promise.resolve([]),
    dq,
    db.from('orders').select('id', { count: 'exact', head: true }).in('status', OPEN_STATUSES).lt('due_date', todayStr()),
    typeof stuckInfo === 'function' ? stepTicked(db.from('orders').select('id, status, order_date' + stepTickCols()).in('status', OPEN_STATUSES)).limit(1000) : Promise.resolve({ data: [] }),
  ]);
  if (!$('#report-orders')) return;
  if (r.error) { el.innerHTML = ''; return; }
  const all = r.data || [];
  const rows = all.filter(isLive);
  const cancelled = all.filter((o) => CLOSED_STATUSES.indexOf(o.status) > -1).length;
  const quotes = all.filter((o) => o.status === 'quote');
  const PG = pays && typeof payDueGroups === 'function' ? payDueGroups(payIndex(payRows)) : { all: [], late: [] };
  const del = (dr && !dr.error && dr.data) || [];
  const promised = del.filter((o) => o.first_due_date || o.due_date);
  const onTime = promised.filter((o) => o.delivered_on <= (o.first_due_date || o.due_date)).length;
  const took = del.filter((o) => o.order_date && o.delivered_on >= o.order_date).map((o) => daysBetween(o.order_date, o.delivered_on));
  const avgDays = took.length ? Math.round(took.reduce((a, b) => a + b, 0) / took.length) : null;
  const lateNow = (lr && !lr.error && lr.count) || 0;
  const stuckNow = sr && !sr.error && sr.data ? sr.data.filter(stuckInfo).length : 0;
  const byType = { job_work: 0, ready_stock: 0, custom: 0 };
  const byStatus = {};
  ['new'].concat(ORDER_STAGES).forEach((k) => { byStatus[k] = 0; });
  const byExec = new Map();
  rows.forEach((o) => {
    byType[o.order_type] = (byType[o.order_type] || 0) + 1;
    const st = o.status === 'ready' ? 'finished' : o.status;
    byStatus[st] = (byStatus[st] || 0) + 1;
    if (o.created_by) byExec.set(o.created_by, (byExec.get(o.created_by) || 0) + 1);
  });
  const tchip = (k) => '<button class="brk-chip"' + (byType[k] ? ' data-action="o-report-type" data-v="' + k + '"' : ' style="opacity:.45"') + '>' + OTYPE_LABEL[k] + ' <b>' + byType[k] + '</b></button>';
  el.innerHTML =
    '<div class="section-label">Orders ' + esc(periodLabel(period)) + '</div>' +
    '<div class="stat-row">' +
    '<div class="stat"><div class="st-num">' + rows.length + '</div><div class="st-label">Orders</div></div>' +
    '<div class="stat"><div class="st-num">' + rows.filter((o) => isOpenStatus(o.status)).length + '</div><div class="st-label">Open</div></div>' +
    '<div class="stat"><div class="st-num">' + byStatus.delivered + '</div><div class="st-label">Delivered</div></div>' +
    '</div>' +
    '<div class="brk-row">' + tchip('job_work') + tchip('ready_stock') + tchip('custom') + '</div>' +
    '<div class="brk-row">' + ['new'].concat(ORDER_STAGES).filter((s) => byStatus[s] || s === 'new' || activeStages().indexOf(s) > -1).map((s) =>
      '<span class="brk-chip" style="cursor:default' + (byStatus[s] ? '' : ';opacity:.45') + '">' + OSTATUS_LABEL[s] + ' <b>' + byStatus[s] + '</b></span>').join('') +
    (cancelled ? '<span class="brk-chip" style="cursor:default;opacity:.6">Not approved / cancelled <b>' + cancelled + '</b></span>' : '') +
    (quotes.length ? '<button class="brk-chip" data-action="o-goto" data-s="quote">Quotations <b>' + quotes.length + '</b></button>' : '') + '</div>' +
    (byExec.size ? '<div class="brk-row">' + Array.from(byExec.entries()).sort((a, b) => b[1] - a[1]).map((e) =>
      '<span class="brk-chip" style="cursor:default">' + esc(nameOf(e[0])) + ' <b>' + e[1] + '</b></span>').join('') + '</div>' : '') +
    (PG.all.length ? '<div class="notice" style="margin-top:8px">Payments due: <b>' + PG.all.length + '</b>' +
      (PG.late.length ? ' · <span class="o-red">' + PG.late.length + ' overdue</span>' : '') + ' · <a href="#" data-action="dues-open">See who ›</a></div>' : '') +
    '<div class="section-label">Delivery ' + esc(periodLabel(period)) + '</div>' +
    '<div class="stat-row">' +
    '<div class="stat"><div class="st-num' + (promised.length && onTime / promised.length < 0.7 ? ' o-red' : '') + '">' + (promised.length ? Math.round(onTime / promised.length * 100) + '%' : '—') + '</div><div class="st-label">On time</div></div>' +
    '<div class="stat"><div class="st-num">' + (avgDays != null ? avgDays : '—') + '</div><div class="st-label">Average days</div></div>' +
    '<div class="stat"' + (lateNow && typeof renderBoard === 'function' ? ' data-action="bd-late" style="cursor:pointer"' : '') + '><div class="st-num' + (lateNow ? ' o-red' : '') + '">' + lateNow + '</div><div class="st-label">Late now</div></div>' +
    '</div>' +
    '<div class="hint" style="margin:2px 2px 10px">' + (del.length
      ? esc(onTime + ' of ' + promised.length + ' delivered on or before the date first promised') + (avgDays != null ? esc(' · order to delivery ' + avgDays + ' days on average') : '')
      : 'No order delivered ' + esc(periodLabel(period)) + '.') + '</div>' +
    (stuckNow ? '<div class="notice">' + esc('⏳ ' + (stuckNow === 1 ? '1 order is' : stuckNow + ' orders are') + ' stuck in one step right now.') +
      (typeof renderBoard === 'function' ? ' <a href="#" data-action="bd-stuck">See them ›</a>' : '') +
      (typeof renderReports === 'function' ? ' · <a href="#" data-action="rep-go" data-type="steps">Step times ›</a>' : '') + '</div>' : '');
}

/* extra CSV files for Export */
async function exportOrdersData(pName, cName, today) {
  const results = await Promise.all([
    fetchAll('orders', 'created_at'),
    fetchAll('order_items', 'created_at'),
  ]);
  const orders = results[0], items = results[1];
  const oNo = new Map(orders.map((o) => [o.id, ordNo(o.order_no)]));
  const oClient = new Map(orders.map((o) => [o.id, cName.get(o.client_id) || '']));
  await new Promise((r) => setTimeout(r, 450));
  downloadFile('bj-orders-' + today + '.csv', buildCsv(
    ['Order no', 'Client', 'Type', 'Status', 'Order date', 'Delivery by', 'First promised date', 'Delivered on', 'Vendor', 'Metal', 'Purity', 'Wastage %',
      'Client gold (g)', 'Client gold purity', 'Client gold on',
      'Karigar', 'Issued to karigar (g)', 'Issued on', 'Received from karigar (g)', 'Received on', 'Notes', 'Finished piece photos', 'Created by', 'Created on'],
    orders.map((o) => [ordNo(o.order_no), cName.get(o.client_id) || '', OTYPE_LABEL[o.order_type], OSTATUS_LABEL[o.status], o.order_date, o.due_date || '',
      o.first_due_date || '', o.delivered_on || '', o.vendor_id && typeof vendorName === 'function' ? vendorName(o.vendor_id) : '', o.metal, o.purity, o.wastage_pct,
      o.client_metal_g, o.client_metal_purity, o.client_metal_on || '', o.karigar_name, o.karigar_issued_g, o.karigar_issued_on || '',
      o.karigar_received_g, o.karigar_received_on || '', o.notes, (o.final_photo_paths || []).length || '', pName.get(o.created_by) || '', fmtExp(o.created_at)])));
  await new Promise((r) => setTimeout(r, 450));
  downloadFile('bj-order-items-' + today + '.csv', buildCsv(
    ['Order no', 'Client', '#', 'Piece', 'Tag / design no', 'Description', 'Qty', 'Gross wt (g)', 'Net wt (g)', 'Colour / finish',
      'Diamonds / stones', 'Carats', 'Diamond pcs', 'Diamond quality', 'Diamond certificate', 'Diamond cert no',
      'Jewellery certificate', 'Jewellery cert / HUID no', 'Other stones', 'Size'],
    items.map((it) => [oNo.get(it.order_id) || '', oClient.get(it.order_id) || '', it.sort + 1, it.category, it.design_code, it.description, it.qty,
      it.gross_wt, it.net_wt, it.metal_color, diamondLabel(it.diamond_type), it.diamond_ct, it.diamond_pcs, it.diamond_quality,
      it.diamond_type ? (it.diamond_cert_lab || 'Not certified') : '', it.diamond_cert_no, it.jewel_cert_type || '', it.jewel_cert_no,
      it.stone_details, it.size])));
}
