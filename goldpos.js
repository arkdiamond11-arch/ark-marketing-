/* ============================================================
   GOLD POSITION (v37, database update 25) — for the owner
   · The fine gold that is ours (raw, with karigars, in ready stock,
     on approval) and owed to us by shops on their bills, less the
     gold we must still give: rate bookings not billed yet, and gold
     loans / gold bought with the rate not fixed (written here).
   · The net, and what a ₹ 100 move in the 24K rate does to it.
   · A limit: above it, a warning here and on the Today screen.
   Gold a shop gave for its own order (job work) is the shop's — not
   counted.
   ============================================================ */
'use strict';

function x25() { return !!S.dbv25; }
function goldPosOn() { return x25() && isOwner() && typeof goldOn === 'function' && goldOn(); }
function g3(x) { return grams(Math.round(num(x) * 1000) / 1000); }
function gSigned(x) { const v = Math.round(num(x) * 1000) / 1000; return (v > 0 ? '+ ' : v < 0 ? '− ' : '') + grams(Math.abs(v)); }
function gpLimit() { return num(((S.biz && S.biz.app_options) || {}).gold_limit_g); }

async function goldPosData() {
  await loadTodayRate();
  const [en, rc, kt, ps, du, bk, ow] = await Promise.all([
    db.from('gold_entries').select('kind, metal, fine_g').limit(10000),
    db.from('receipts').select('fine_g').eq('kind', 'metal').limit(10000),
    db.from('karigar_txns').select('kind, metal, fine_g').in('kind', ['issue', 'receive', 'wastage']).limit(20000),
    db.from('catalogue_items').select('metal, purity, net_wt, status').in('status', ['available', 'reserved', 'approval']).limit(10000),
    db.rpc('party_dues'),
    typeof bookingsWithUse === 'function' ? bookingsWithUse(db.from('rate_bookings').select('*, clients(trade_name)').eq('status', 'open').limit(1000)) : Promise.resolve([]),
    db.from('gold_owed').select('*').is('settled_on', null).order('since', { ascending: true }).limit(500),
  ]);
  const isG = (m) => (m || 'Gold') !== 'Silver';
  const raw = (en.data || []).filter((e) => isG(e.metal)).reduce((s, e) => s + (e.kind === 'out' ? -1 : 1) * num(e.fine_g), 0)
    + (rc.data || []).reduce((s, r) => s + num(r.fine_g), 0)
    - (kt.data || []).filter((t) => t.kind === 'issue' && isG(t.metal)).reduce((s, t) => s + num(t.fine_g), 0);
  const withK = (kt.data || []).filter((t) => isG(t.metal)).reduce((s, t) => s + (t.kind === 'issue' ? 1 : -1) * num(t.fine_g), 0);
  const fine = (st) => (ps.data || []).filter((p) => isG(p.metal) && st.indexOf(p.status) > -1).reduce((s, p) => s + num(p.net_wt) * num(p.purity) / 100, 0);
  const owedToUs = (du.data || []).reduce((s, x) => s + Math.max(0, num(x.gold_due)), 0);
  const books = (bk || []).map((k) => Object.assign({ left: Math.max(0, num(k.fine_g) - num(k.used)) }, k)).filter((k) => k.left > 0.0005);
  const loans = ow.data || [];
  const have = [['Raw gold with us', raw], ['With karigars', withK], ['In ready stock', fine(['available', 'reserved'])], ['On approval with shops', fine(['approval'])],
    ['Shops owe us (raw gold on bills)', owedToUs]];
  const give = [['Rate bookings not billed yet', books.reduce((s, k) => s + k.left, 0)], ['Gold loans and unfixed gold', loans.reduce((s, l) => s + num(l.fine_g), 0)]];
  const H = have.reduce((s, x) => s + x[1], 0), G = give.reduce((s, x) => s + x[1], 0);
  const r = S.rateToday || S.rateLast || {};
  const P = { have, give, H, G, net: H - G, r24: num(r.r24), rateDay: r.rate_date || null, books, loans, ok: !ow.error };
  try { localStorage.setItem('goldPos', JSON.stringify({ day: todayStr(), net: P.net })); } catch (e) { /* private mode */ }
  return P;
}

async function renderGoldPos() {
  const c = $('#content');
  c.innerHTML = loadingHTML();
  const P = await goldPosData();
  if (!$('#content')) return;
  if (!P.ok) { c.innerHTML = '<div class="empty">Could not load — try again.</div>'; return; }
  S.gp = P;
  const lim = gpLimit(), over = lim > 0 && Math.abs(P.net) > lim;
  const row = (k, v, cls) => '<div class="bf-row' + (cls ? ' ' + cls : '') + '"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>';
  const move = Math.round(Math.abs(P.net) * 100);
  c.innerHTML = '<div class="card gp-head ' + (P.net >= 0 ? 'long' : 'short') + '"><span>' + esc('Net gold') + '</span><b>' + esc(gSigned(P.net)) + '</b>' +
    '<p>' + esc(P.net >= 0 ? 'You have more gold than you must give — a higher rate is good for you.' : 'You must give more gold than you have — a higher rate costs you.') + '</p>' +
    (P.r24 ? '<div class="gp-move"><div><span>' + esc('24K up ₹ 100 a gram') + '</span><b class="' + (P.net >= 0 ? 'up' : 'down') + '">' + esc((P.net >= 0 ? '+ ' : '− ') + rsWhole(move)) + '</b></div>' +
      '<div><span>' + esc('24K down ₹ 100 a gram') + '</span><b class="' + (P.net >= 0 ? 'down' : 'up') + '">' + esc((P.net >= 0 ? '− ' : '+ ') + rsWhole(move)) + '</b></div></div>' +
      '<p class="gp-at">' + esc('At today\'s rate (' + rsWhole(P.r24) + ' a gram) it is ' + rsWhole(Math.abs(P.net) * P.r24)) + '</p>' : '<p class="gp-at">' + esc('Set today\'s gold rate to see it in rupees.') + '</p>') + '</div>' +
    (over ? '<div class="notice warn">⚠ ' + esc('Over your limit of ' + g3(lim) + ' — think of fixing the rate on some of it.') + '</div>' : '') +
    '<div class="section-label">Gold that is ours, or owed to us</div><div class="card bf-total">' + P.have.map((x) => row(x[0], g3(x[1]))).join('') + row('In all', g3(P.H), 'tot gold') + '</div>' +
    '<div class="section-label">Gold we must still give</div><div class="card bf-total">' + P.give.map((x) => row(x[0], g3(x[1]))).join('') + row('In all', g3(P.G), 'tot') + '</div>' +
    (P.books.length ? '<div class="hint" style="margin:-4px 2px 10px">' + esc(P.books.map((k) => ((k.clients || {}).trade_name || '—') + ' ' + g3(k.left) + ' @ ' + rsWhole(k.rate)).join(' · ')) + '</div>' : '') +
    '<div class="action-row"><button class="btn btn-primary" data-action="gp-owe">＋ Gold we owe</button><button class="btn btn-secondary" data-action="gp-limit">' + esc(lim ? 'Limit: ' + g3(lim) : 'Set a limit') + '</button></div>' +
    '<div class="hint" style="margin:-4px 2px 10px">Gold taken on loan, or bought with the rate not fixed yet. Gold a shop gave for its own order is the shop\'s — it is not counted.</div>' +
    (P.loans.length ? P.loans.map((l) => '<div class="card rc-item"><div><b>' + esc(g3(l.fine_g)) + '</b> · <span class="noi18n">' + esc(l.party) + '</span>' +
      '<div class="rc-sub">' + esc(['since ' + fmtD(l.since), l.note || ''].filter(Boolean).join(' · ')) + '</div></div>' +
      '<button class="btn btn-small btn-secondary" data-action="gp-settle" data-id="' + l.id + '">Settled</button></div>').join('') : '');
}

function goldOweModal() {
  const ov = openModal('<h3>Gold we owe</h3><p class="hint">Gold taken on loan, or gold bought with the rate not fixed yet.</p>' +
    '<div class="field"><label>To whom</label><input type="text" id="go-party" maxlength="120" autocomplete="off" placeholder="e.g. the bullion dealer"></div>' +
    '<div class="o-2col"><div class="field"><label>Fine gold (g)</label><input type="text" inputmode="decimal" id="go-g" placeholder="e.g. 500"></div>' +
    '<div class="field"><label>Since</label><input type="date" id="go-since" value="' + todayStr() + '"></div></div>' +
    '<div class="field"><label>Note (optional)</label><input type="text" id="go-note" maxlength="500" autocomplete="off"></div>' +
    '<div class="modal-actions"><button class="btn btn-secondary" data-m="no">Cancel</button><button class="btn btn-primary" data-m="yes">Save</button></div>');
  ov.querySelector('[data-m=no]').onclick = closeModal;
  ov.querySelector('[data-m=yes]').onclick = async (e) => {
    const party = $('#go-party').value.trim(), g = num($('#go-g').value);
    if (!party) { toast('Write to whom.', 'err'); return; }
    if (!(g > 0)) { toast('Write the fine gold in grams.', 'err'); return; }
    e.target.disabled = true;
    const { error } = await db.from('gold_owed').insert({ party, fine_g: Math.round(g * 1000) / 1000, since: $('#go-since').value || todayStr(), note: $('#go-note').value.trim() || null, created_by: S.me.id });
    if (error) { e.target.disabled = false; toast('Could not save — try again.', 'err'); return; }
    closeModal(); toast('Saved ✓', 'ok'); renderGoldPos();
  };
}
function goldLimitModal() {
  const ov = openModal('<h3>Your limit</h3><p class="hint">Warn me when the net gold goes over this, up or down.</p>' +
    '<div class="field"><label>Net gold, either way (g)</label><input type="text" inputmode="decimal" id="gl-g" value="' + esc(gpLimit() ? String(gpLimit()) : '') + '" placeholder="e.g. 500"></div>' +
    '<div class="modal-actions"><button class="btn btn-secondary" data-m="no">Cancel</button><button class="btn btn-primary" data-m="yes">Save</button></div>');
  ov.querySelector('[data-m=no]').onclick = closeModal;
  ov.querySelector('[data-m=yes]').onclick = async (e) => {
    const g = num($('#gl-g').value);
    e.target.disabled = true;
    const { data: b } = await db.from('business_settings').select('app_options').eq('id', 1).maybeSingle();
    const opts = Object.assign({}, (b && b.app_options) || {});
    if (g > 0) opts.gold_limit_g = Math.round(g * 1000) / 1000; else delete opts.gold_limit_g;
    const { error } = await db.from('business_settings').update({ app_options: opts }).eq('id', 1);
    if (error) { e.target.disabled = false; toast('Could not save — try again.', 'err'); return; }
    if (S.biz) S.biz.app_options = opts;
    closeModal(); toast('Saved ✓', 'ok'); renderGoldPos();
  };
}

/* the Today screen (owner): a warning when the net gold is over the limit — worked out once a day */
async function goldPosToday(el) {
  if (!el || !goldPosOn() || !gpLimit()) { if (el) el.innerHTML = ''; return; }
  let k = null;
  try { k = JSON.parse(localStorage.getItem('goldPos') || 'null'); } catch (e) { k = null; }
  if (!k || k.day !== todayStr()) { try { const P = await goldPosData(); k = { net: P.net }; } catch (e) { return; } }
  if (!$('#today-gold') || Math.abs(num(k.net)) <= gpLimit()) { if ($('#today-gold')) el.innerHTML = ''; return; }
  el.innerHTML = '<div class="card gp-warn" data-action="gp-open" role="button">⚠ <b>' + esc('Gold position ' + gSigned(k.net)) + '</b><span>' +
    esc('Over your limit of ' + g3(gpLimit()) + ' ›') + '</span></div>';
}

onAct('gp-open', () => showSub('Gold position', renderGoldPos));
onAct('gp-owe', () => goldOweModal());
onAct('gp-limit', () => goldLimitModal());
onAct('gp-settle', (el) => confirmModal('Settled?', 'This gold is no longer owed — it is taken off the gold you must give.', 'Settled', async () => {
  const { error } = await db.from('gold_owed').update({ settled_on: todayStr() }).eq('id', el.dataset.id);
  if (error) { toast('Could not save — try again.', 'err'); return; }
  toast('Settled ✓', 'ok'); renderGoldPos();
}));
