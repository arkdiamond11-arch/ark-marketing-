/* ============================================================
   THE BANK STATEMENT (v37, database update 25) — Accounts
   Upload the statement your bank gives (CSV, XLS or XLSX). Each money-in
   line is matched to a shop: by the names the bank wrote for it before
   (its UPI id, the payer's name — remembered), its mobile number, its
   name, or the amount it owes. One tap makes the receipt; "Not a shop"
   puts a line aside. A line done once is never done twice, even when the
   same statement is uploaded again.
   ============================================================ */
'use strict';

function bankOn() { return x25() && typeof billsOn === 'function' && billsOn(); }
const XLSX_URL = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
function loadXlsx() {
  if (window.XLSX) return Promise.resolve(window.XLSX);
  return new Promise((ok, bad) => {
    const s = document.createElement('script');
    s.src = XLSX_URL; s.onload = () => (window.XLSX ? ok(window.XLSX) : bad(new Error('no XLSX')));
    s.onerror = () => bad(new Error('could not load'));
    document.head.appendChild(s);
  });
}

/* ---------------- reading the file ---------------- */
function csvRows(text) {
  const rows = [];
  let row = [], cur = '', q = false;
  const sep = (text.split('\n').slice(0, 20).join('\n').split('\t').length > text.split('\n').slice(0, 20).join('\n').split(',').length) ? '\t' : ',';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); rows.push(row); row = []; cur = '';
    } else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows.map((r) => r.map((c) => String(c == null ? '' : c).trim()));
}
async function fileRows(file) {
  const name = String(file.name || '').toLowerCase();
  if (/\.(csv|txt)$/.test(name)) return csvRows(await file.text());
  const X = await loadXlsx();
  const wb = X.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
  let best = [];
  wb.SheetNames.forEach((n) => {   // the sheet with the most rows
    const r = X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, dateNF: 'dd/mm/yyyy', defval: '' });
    if (r.length > best.length) best = r;
  });
  return best.map((r) => (r || []).map((c) => String(c == null ? '' : c).trim()));
}

/* ---------------- the columns ---------------- */
const BANK_MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function bankDate(s) {
  s = String(s || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(s);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})/.exec(s);
  if (m) return ymd(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[\s\-\/]([A-Za-z]{3,4})[A-Za-z]*[\s\-\/,]*(\d{2,4})/.exec(s);
  if (m && BANK_MON[m[2].toLowerCase()]) return ymd(m[3].length === 2 ? 2000 + +m[3] : +m[3], BANK_MON[m[2].toLowerCase()], +m[1]);
  return null;
  function ymd(y, mo, d) {
    if (!(y > 2000 && y < 2100 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31)) return null;
    return y + '-' + String(mo).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
}
function bankAmt(s) {
  const t = String(s || '').replace(/[,₹\s]|INR|Rs\.?/gi, '').replace(/(cr|dr)\.?$/i, '');
  if (!/^-?\d+(\.\d+)?$/.test(t)) return null;
  return Math.round(parseFloat(t) * 100) / 100;
}
function findCols(rows) {
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const h = rows[i].map((x) => String(x || '').toLowerCase().replace(/\s+/g, ' ').trim());
    const at = (re, not) => h.findIndex((x) => re.test(x) && !(not && not.test(x)));
    let date = at(/^(txn|tran|transaction|trans|posting)\.? ?date|^date$/);
    if (date < 0) date = at(/date/, /value/);
    if (date < 0) date = at(/date/);
    const narr = at(/narration|description|particulars|remarks|details|transaction info/);
    const ref = at(/ref|chq|cheque|utr/, /date/);
    const cr = at(/deposit|credit|\bcr\b|money in/, /debit|dr\b|balance/);
    const dr = at(/withdraw|debit|\bdr\b|money out/, /credit|balance/);
    const amt = at(/^amount|transaction amount|^amt/);
    const kind = at(/dr ?\/ ?cr|cr ?\/ ?dr|^type$|txn type|debit\/credit/);
    if (date > -1 && narr > -1 && (cr > -1 || (amt > -1 && kind > -1))) return { head: i, date, narr, ref, cr, dr, amt, kind };
  }
  return null;
}
function readLines(rows, C) {
  const out = [];
  for (let i = C.head + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const date = bankDate(r[C.date]);
    if (!date) continue;
    let amt = null;
    if (C.cr > -1) amt = bankAmt(r[C.cr]);
    else if (C.amt > -1 && /^c|credit|deposit/i.test(String(r[C.kind] || ''))) amt = bankAmt(r[C.amt]);
    if (!(amt > 0)) continue;   // money out, or nothing: not for the shops
    const narr = String(r[C.narr] || '').replace(/\s+/g, ' ').trim();
    const ref = C.ref > -1 ? String(r[C.ref] || '').trim() : '';
    out.push({ date, amt, narr, ref, key: (date + '|' + amt.toFixed(2) + '|' + ref + '|' + narr).toLowerCase().replace(/\s+/g, ' ').slice(0, 300) });
  }
  return out;
}

/* ---------------- who paid ---------------- */
const BANK_WORDS = new Set(['upi', 'neft', 'rtgs', 'imps', 'ib', 'inb', 'mob', 'to', 'from', 'by', 'the', 'and', 'pvt', 'ltd', 'private', 'limited', 'llp', 'co', 'm/s', 'ms',
  'jewellers', 'jewellery', 'jewelers', 'jewels', 'jewel', 'gold', 'ornaments', 'ornament', 'gems', 'diamonds', 'shop', 'store', 'sons', 'son', 'brothers', 'bros', 'and', 'company', 'enterprise', 'enterprises',
  'payment', 'transfer', 'trf', 'ref', 'bank', 'sbin', 'hdfc', 'icic', 'utib', 'kkbk', 'yesb', 'cr', 'credit', 'p2a', 'p2m', 'collect', 'pay', 'paid', 'cheque', 'chq', 'clg', 'deposit', 'cash', 'shree', 'shri', 'sri']);
function words(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9@.\s]/g, ' ').split(/[\s.]+/).filter((w) => w.length >= 3 && !BANK_WORDS.has(w) && !/^\d+$/.test(w)); }
function vpas(narr) { return (String(narr || '').toLowerCase().match(/[a-z0-9._]{2,}@[a-z]{2,}/g) || []); }
function phones(narr) { return (String(narr || '').match(/(?:^|\D)([6-9]\d{9})(?!\d)/g) || []).map((x) => x.replace(/\D/g, '')); }
function payerName(narr) {   // "UPI/HARDIK SHAH/..." → "hardik shah"; "NEFT-XXXX-MAHAVIR GOLD-..." → "mahavir gold"
  const parts = String(narr || '').split(/[\/|\-]+/).map((x) => x.trim()).filter((x) => /^[A-Za-z][A-Za-z .&]{3,40}$/.test(x) && !/^(upi|neft|rtgs|imps|payment|transfer|cr|credit|inb|mob)$/i.test(x));
  return parts.length ? parts[0].toLowerCase().replace(/\s+/g, ' ') : '';
}
function bankMode(narr) { const n = String(narr || '').toUpperCase(); return /\bUPI\b/.test(n) ? 'upi' : /\b(CHQ|CHEQUE|CLG|CLEARING)\b/.test(n) ? 'cheque' : 'bank'; }
function bankMatch(L, B) {
  const n = L.narr.toLowerCase();
  // 1. a name the bank wrote for a shop before (remembered)
  for (const [k, id] of B.names) if (n.indexOf(k) > -1 && B.shop.has(id)) return { id, score: 100, why: 'seen before' };
  // 2. its mobile number
  for (const p of phones(L.narr)) { const id = B.mobile.get(p); if (id) return { id, score: 95, why: 'its mobile number' }; }
  // 3. its name, and the amount it owes
  const nw = new Set(words(L.narr));
  let best = null;
  B.shops.forEach((s) => {
    const sw = [...new Set(words([s.trade_name, s.company_name, s.contact_person, s.owner_name].filter(Boolean).join(' ')))];
    const hit = sw.filter((w) => nw.has(w));
    let score = hit.length >= 2 ? 80 : hit.length === 1 && hit[0].length >= 5 ? 60 : 0;
    let why = score ? 'by name: ' + hit.join(' ') : '';
    const due = B.due.get(s.id) || 0;
    if (due > 0 && Math.abs(due - L.amt) < 1) { score += score ? 15 : 45; why = why ? why + ' · the amount it owes' : 'the amount it owes'; }
    if (score && (!best || score > best.score)) best = { id: s.id, score, why };
  });
  return best && best.score >= 45 ? best : null;
}

/* ---------------- the screen ---------------- */
/* "by name: kiran patel · the amount it owes" — the bank's words are not translated */
function bankWhy(w) { return esc(w).replace(/^by name: (.+?)( · |$)/, (_, a, b) => 'by name: <span class="noi18n">' + a + '</span>' + b); }
async function bankLoadInfo() {
  const [cl, nm, du] = await Promise.all([
    db.from('clients').select('id, trade_name, company_name, contact_person, owner_name, mobile, city').limit(5000),
    db.from('bank_names').select('name_key, client_id').limit(10000),
    db.rpc('party_dues'),
  ]);
  const shops = cl.data || [];
  const mobile = new Map();
  shops.forEach((s) => { const m = String(s.mobile || '').replace(/\D/g, '').slice(-10); if (m.length === 10) mobile.set(m, s.id); });
  return { shops, shop: new Map(shops.map((s) => [s.id, s])), mobile, names: (nm.data || []).map((x) => [x.name_key, x.client_id]).sort((a, b) => b[0].length - a[0].length),
    due: new Map((du.data || []).map((x) => [x.client_id, num(x.money_due)])) };
}
async function bankDone(lines) {
  const done = new Map();
  const keys = lines.map((l) => l.key);
  for (let i = 0; i < keys.length; i += 100) {
    const { data } = await db.from('bank_lines').select('line_key, status, client_id, receipt_id').in('line_key', keys.slice(i, i + 100));
    (data || []).forEach((x) => done.set(x.line_key, x));
  }
  return done;
}
function renderBank() {
  const c = $('#content');
  const B = S.bank;
  if (!B || !B.lines) {
    c.innerHTML = '<div class="card bs-up"><b>' + esc('Upload the bank statement') + '</b><p class="hint">' +
      esc('From your bank\'s app or net banking: download the account statement as Excel (XLS / XLSX) or CSV. The money that came in is matched to the shops — you check and tap.') + '</p>' +
      '<label class="btn btn-primary bs-file">📄 ' + esc('Choose the file') + '<input type="file" id="bs-file" accept=".csv,.txt,.xls,.xlsx" hidden></label>' +
      (B && B.err ? '<p class="err-text">' + esc(B.err) + '</p>' : '') + '</div>';
    $('#bs-file').onchange = (e) => { const f = e.target.files && e.target.files[0]; if (f) bankRead(f); };
    return;
  }
  const todo = B.lines.filter((l) => !B.done.has(l.key)), sure = todo.filter((l) => l.m && l.m.score >= 95);
  const shop = (id) => (B.info.shop.get(id) || {}).trade_name || '—';
  c.innerHTML = '<div class="st-tot"><div><b>' + B.lines.length + '</b><span>Money in</span></div><div><b>' + (B.lines.length - todo.length) + '</b><span>Done</span></div>' +
    '<div><b>' + todo.length + '</b><span>To check</span></div></div>' +
    '<p class="hint">' + esc(B.file + ' · ' + rsWhole(B.lines.reduce((s, l) => s + l.amt, 0)) + ' came in · money that went out is not shown') + '</p>' +
    '<div class="action-row">' + (sure.length ? '<button class="btn btn-primary" data-action="bs-sure">✓ ' + esc('Make the sure ones') + ' (' + sure.length + ')</button>' : '') +
    '<button class="btn btn-secondary" data-action="bs-again">' + esc('Another file') + '</button></div>' +
    B.lines.map((l, i) => {
      const d = B.done.get(l.key);
      const head = '<div class="bs-top"><b>' + esc(rsWhole(l.amt)) + '</b><span>' + esc(fmtD(l.date)) + '</span></div><div class="bs-narr noi18n">' + esc(l.narr || l.ref || '—') + '</div>';
      if (d) return '<div class="card bs-line done">' + head + '<div class="bs-st">' + (d.status === 'matched' ? '✓ ' + esc('Receipt made') + ' · <span class="noi18n">' + esc(shop(d.client_id)) + '</span>' : esc('Not a shop')) + '</div></div>';
      const pick = l.pick || (l.m && l.m.id);
      return '<div class="card bs-line">' + head +
        (pick ? '<div class="bs-sug"><span class="noi18n"><b>' + esc(shop(pick)) + '</b></span>' + (l.pick ? '' : '<small>' + bankWhy(l.m.why) + '</small>') + '</div>' : '<div class="bs-sug none">' + esc('Which shop?') + '</div>') +
        '<div class="bs-acts">' + (pick ? '<button class="btn btn-small btn-primary" data-action="bs-take" data-i="' + i + '">✓ ' + esc('Receipt') + '</button>' : '') +
        '<button class="btn btn-small btn-secondary" data-action="bs-shop" data-i="' + i + '">' + esc(pick ? 'Another shop' : 'Choose the shop') + '</button>' +
        '<button class="btn btn-small btn-ghost" data-action="bs-skip" data-i="' + i + '">' + esc('Not a shop') + '</button></div></div>';
    }).join('');
}
async function bankRead(file) {
  S.bank = { err: '' };
  $('#content').innerHTML = loadingHTML();
  let rows;
  try { rows = await fileRows(file); } catch (e) { S.bank.err = 'Could not read this file — download it again from the bank as Excel or CSV.'; renderBank(); return; }
  const C = findCols(rows);
  if (!C) { S.bank.err = 'Could not find the date, details and money-in columns in this file. Download the statement again as Excel or CSV.'; renderBank(); return; }
  const lines = readLines(rows, C);
  if (!lines.length) { S.bank.err = 'No money came in on this statement.'; renderBank(); return; }
  const [info, done] = await Promise.all([bankLoadInfo(), bankDone(lines)]);
  lines.forEach((l) => { l.m = bankMatch(l, info); });
  S.bank = { file: file.name, lines, done, info };
  renderBank();
}
async function bankTake(i, quiet) {
  const B = S.bank, l = B && B.lines[i];
  if (!l || B.done.has(l.key)) return false;
  const id = l.pick || (l.m && l.m.id);
  if (!id) return false;
  const names = [...vpas(l.narr), payerName(l.narr)].filter((x) => x && x.length >= 3);
  const { data, error } = await db.rpc('bank_take', { p_key: l.key, p_date: l.date, p_amount: l.amt, p_narration: l.narr.slice(0, 500) || null, p_ref: l.ref.slice(0, 80) || null,
    p_client: id, p_bill: null, p_mode: bankMode(l.narr), p_names: names });
  if (error) {
    if (/already done/i.test(error.message || '')) { B.done.set(l.key, { status: 'matched', client_id: id }); return true; }
    if (!quiet) toast('Could not save — try again.', 'err');
    return false;
  }
  B.done.set(l.key, { status: 'matched', client_id: id, receipt_id: data && data.receipt });
  names.forEach((n) => { if (!B.info.names.some((x) => x[0] === n)) B.info.names.push([n, id]); });
  return true;
}

onAct('bs-open', () => { S.bank = null; showSub('Bank statement', renderBank); });
onAct('bs-again', () => { S.bank = null; renderBank(); });
onAct('bs-take', async (el) => {
  el.disabled = true;
  if (await bankTake(+el.dataset.i)) { toast('Receipt made ✓', 'ok'); renderBank(); } else el.disabled = false;
});
onAct('bs-sure', () => {
  const B = S.bank; if (!B) return;
  const sure = B.lines.map((l, i) => [l, i]).filter((x) => !B.done.has(x[0].key) && x[0].m && x[0].m.score >= 95 && !x[0].pick);
  confirmModal('Make ' + sure.length + ' receipts?', 'For the lines the app is sure of — a name the bank wrote for the shop before, or its mobile number.', 'Make them', async () => {
    let n = 0;
    for (const x of sure) if (await bankTake(x[1], true)) n++;
    toast(n + ' receipts made ✓', 'ok'); renderBank();
  });
});
onAct('bs-shop', (el) => {
  const i = +el.dataset.i;
  pickClientThen('Which shop paid?', (cl) => {
    S.suppressPop = true; try { history.back(); } catch (e) { /* ignore */ } goBack();
    const l = S.bank && S.bank.lines[i];
    if (l) { l.pick = cl.id; if (!S.bank.info.shop.has(cl.id)) S.bank.info.shop.set(cl.id, cl); }
    renderBank();
  });
});
onAct('bs-skip', async (el) => {
  const B = S.bank, l = B && B.lines[+el.dataset.i];
  if (!l) return;
  el.disabled = true;
  const { error } = await db.from('bank_lines').insert({ line_key: l.key, txn_date: l.date, amount: l.amt, narration: l.narr.slice(0, 500) || null, ref_no: l.ref.slice(0, 80) || null, status: 'ignored', created_by: S.me.id });
  if (error && !/duplicate|unique/i.test(error.message || '')) { el.disabled = false; toast('Could not save — try again.', 'err'); return; }
  B.done.set(l.key, { status: 'ignored' });
  renderBank();
});
