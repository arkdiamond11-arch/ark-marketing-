/* ============================================================
   FLASH DEALS ON OLD STOCK (v37, database update 25) — Sales / Stock
   Choose pieces lying long in the stock, a % off making and an end
   time. The deal shows on every shop's own page; the first shop to tap
   "I'll take it" gets the piece, kept for it for a few days (and your
   phone rings). On the shop's sale bill, the % off making for those
   pieces is one tap.
   ============================================================ */
'use strict';

function dealsOn() { return x25() && typeof stock19On === 'function' && stock19On(); }
function dealLeft(iso) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'ended ' + fmtD(String(iso).slice(0, 10));
  const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
  return 'ends in ' + (h >= 48 ? Math.round(h / 24) + ' days' : h ? h + ' h ' + m + ' min' : m + ' min');
}
function dealLive(d) { return d.active && new Date(d.ends_at).getTime() > Date.now(); }

/* ---------------- the list ---------------- */
async function renderDeals() {
  const c = $('#content');
  c.innerHTML = loadingHTML();
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  const { data, error } = await db.from('deals').select('*, deal_items(catalogue_id, claimed_by)').gte('ends_at', since).order('ends_at', { ascending: false }).limit(100);
  if (!$('#content')) return;
  if (error) { c.innerHTML = '<div class="empty">Could not load — try again.</div>'; return; }
  const list = data || [];
  const card = (d) => {
    const n = (d.deal_items || []).length, t = (d.deal_items || []).filter((x) => x.claimed_by).length;
    return '<div class="card rc-item tap" data-action="dl-open" data-id="' + d.id + '"><div><b class="noi18n">' + esc(d.title) + '</b>' +
      '<div class="rc-sub">' + esc([num(d.making_off) + '% off making', n + (n === 1 ? ' piece' : ' pieces'), t + ' taken', dealLive(d) ? dealLeft(d.ends_at) : d.active ? dealLeft(d.ends_at) : 'stopped'].join(' · ')) + '</div></div>' +
      '<span class="mr-go">›</span></div>';
  };
  const live = list.filter(dealLive), past = list.filter((d) => !dealLive(d));
  c.innerHTML = '<button class="btn btn-primary" data-action="dl-new" style="margin-bottom:12px">⚡ New flash deal</button>' +
    '<p class="hint">Pieces lying long in the stock, at less making, till a time. Every shop sees them on its own page — the first to tap gets the piece.</p>' +
    (live.length ? '<div class="section-label">On now</div>' + live.map(card).join('') : '') +
    (past.length ? '<div class="section-label">Ended</div>' + past.map(card).join('') : '') +
    (list.length ? '' : '<div class="empty">No flash deals yet.</div>');
}

/* ---------------- a new deal: the pieces ---------------- */
async function renderDealPick() {
  const c = $('#content');
  const P = S.dlPick || (S.dlPick = { sel: new Set(), band: 90, cat: '' });
  if (!P.rows) {
    c.innerHTML = loadingHTML();
    const [ps, live] = await Promise.all([
      db.from('catalogue_items').select('id, tag_no, design_no, category, metal, purity, net_wt, gross_wt, diamond_ct, status, created_at, photo_paths, hold_client, hold_till')
        .eq('status', 'available').order('created_at', { ascending: true }).limit(3000),
      db.from('deal_items').select('catalogue_id, deals!inner(active, ends_at)').eq('deals.active', true).gte('deals.ends_at', new Date().toISOString()).limit(5000),
    ]);
    if (!$('#content')) return;
    const inDeal = new Set((live.data || []).map((x) => x.catalogue_id));
    const now = Date.now(), today = todayStr();
    P.rows = (ps.data || []).filter((p) => !inDeal.has(p.id) && !(p.hold_client && p.hold_till && p.hold_till >= today))
      .map((p) => Object.assign({ age: Math.max(0, Math.round((now - new Date(p.created_at).getTime()) / 86400000)) }, p));
    const ok = new Set(P.rows.map((p) => p.id));
    P.sel = new Set([...P.sel].filter((id) => ok.has(id)));   // chosen elsewhere (the hit list): only pieces that can go in a deal
  }
  const cats = [...new Set(P.rows.map((p) => p.category).filter(Boolean))];
  const rows = P.rows.filter((p) => p.age >= P.band && (!P.cat || p.category === P.cat));
  const chip = (on, act, val, label, cls) => '<button type="button" class="chip-btn' + (on ? ' on' : '') + '" data-action="' + act + '" data-v="' + esc(val) + '">' + (cls ? '<span class="' + cls + '">' + esc(label) + '</span>' : esc(label)) + '</button>';
  c.innerHTML = '<div class="bf-days">' + [[180, 'Over 6 months'], [90, 'Over 3 months'], [0, 'All in stock']].map((b) => chip(P.band === b[0], 'dl-band', b[0], b[1])).join('') + '</div>' +
    (cats.length > 1 ? '<div class="bf-days">' + chip(!P.cat, 'dl-cat', '', 'All') + cats.map((k) => chip(P.cat === k, 'dl-cat', k, k, 'noi18n')).join('') + '</div>' : '') +
    '<p class="hint">' + esc(rows.length + ' pieces · tap the ones for the deal (' + P.sel.size + ' chosen)') + '</p>' +
    (rows.length ? '<div class="se-pcs sd-grid">' + rows.slice(0, 300).map((p) => '<button type="button" class="se-pc' + (P.sel.has(p.id) ? ' on' : '') + '" data-action="dl-pc" data-id="' + p.id + '">' +
      ((p.photo_paths || [])[0] ? '<img data-catimg="' + esc(p.photo_paths[0]) + '" alt="">' : '<span class="cat-noimg">💍</span>') +
      '<span class="noi18n">' + esc((p.tag_no || p.design_no || '') + ' · ' + grams(p.net_wt)) + '</span><span class="fl-age">' + esc(p.age + ' days') + '</span>' +
      (P.sel.has(p.id) ? '<i class="sd-tick">✓</i>' : '') + '</button>').join('') + '</div>' : '<div class="empty">No pieces this old in the stock.</div>') +
    '<div class="sticky-act"><button class="btn btn-primary" data-action="dl-next"' + (P.sel.size ? '' : ' disabled') + '>' + esc('Next — ' + P.sel.size + ' pieces') + '</button></div>';
  if (typeof fillCatImages === 'function') fillCatImages(c);
}
function dealEndAt(k) {
  const d = new Date();
  if (k === 'today') { d.setHours(20, 0, 0, 0); if (d.getTime() < Date.now() + 3600000) d.setDate(d.getDate() + 1); return d; }
  return new Date(Date.now() + { h24: 24, h48: 48, d3: 72, d7: 168 }[k] * 3600000);
}
function dealNewModal() {
  const P = S.dlPick;
  if (!P || !P.sel.size) return;
  let ends = 'h24';
  const ov = openModal('<h3>⚡ Flash deal</h3><p class="hint">' + esc(P.sel.size + (P.sel.size === 1 ? ' piece' : ' pieces')) + '</p>' +
    '<div class="field"><label>Title (the shops see it)</label><input type="text" id="dl-title" maxlength="120" autocomplete="off" value="' + esc('Flash deal — less making') + '"></div>' +
    '<div class="o-2col"><div class="field"><label>Off making (%)</label><input type="text" inputmode="decimal" id="dl-off" value="20"></div>' +
    '<div class="field"><label>Kept for the shop (days)</label><input type="text" inputmode="numeric" id="dl-hold" value="3"></div></div>' +
    '<div class="field"><label>Ends</label><div class="bf-days" id="dl-ends">' + [['today', 'Today 8 pm'], ['h24', 'In 24 hours'], ['h48', 'In 48 hours'], ['d3', 'In 3 days'], ['d7', 'In a week']]
      .map((x) => '<button type="button" class="chip-btn' + (x[0] === ends ? ' on' : '') + '" data-k="' + x[0] + '">' + esc(x[1]) + '</button>').join('') + '</div></div>' +
    '<div class="field"><label>Note (optional)</label><input type="text" id="dl-note" maxlength="500" autocomplete="off" placeholder="e.g. Only for this week — no exchange"></div>' +
    '<div class="modal-actions"><button class="btn btn-secondary" data-m="no">Cancel</button><button class="btn btn-primary" data-m="yes">Start the deal</button></div>');
  ov.querySelectorAll('#dl-ends .chip-btn').forEach((b) => { b.onclick = () => { ends = b.dataset.k; ov.querySelectorAll('#dl-ends .chip-btn').forEach((x) => x.classList.toggle('on', x === b)); }; });
  ov.querySelector('[data-m=no]').onclick = closeModal;
  ov.querySelector('[data-m=yes]').onclick = async (e) => {
    const title = $('#dl-title').value.trim(), off = num($('#dl-off').value), hold = parseInt($('#dl-hold').value, 10);
    if (!title) { toast('Write the title.', 'err'); return; }
    if (!(off > 0 && off <= 100)) { toast('Off making: 1 to 100%.', 'err'); return; }
    if (!(hold >= 1 && hold <= 15)) { toast('Kept for 1 to 15 days.', 'err'); return; }
    e.target.disabled = true;
    const { data: d, error } = await db.from('deals').insert({ title, making_off: off, hold_days: hold, ends_at: dealEndAt(ends).toISOString(), note: $('#dl-note').value.trim() || null, created_by: S.me.id })
      .select('id').single();
    if (error || !d) { e.target.disabled = false; toast('Could not save — try again.', 'err'); return; }
    const { error: e2 } = await db.from('deal_items').insert([...P.sel].map((id) => ({ deal_id: d.id, catalogue_id: id })));
    if (e2) { await db.from('deals').delete().eq('id', d.id); e.target.disabled = false; toast('Could not save — try again.', 'err'); return; }
    closeModal(); S.dlPick = null;
    toast('The deal is on ✓', 'ok');
    showSub('Flash deal', () => renderDeal(d.id), true);
    dealTell(d.id);
  };
}

/* ---------------- one deal ---------------- */
async function renderDeal(id) {
  const c = $('#content');
  c.innerHTML = loadingHTML();
  const { data: d, error } = await db.from('deals').select('*, deal_items(id, catalogue_id, claimed_by, claimed_at, clients(trade_name, mobile))').eq('id', id).maybeSingle();
  if (!$('#content')) return;
  if (error || !d) { c.innerHTML = '<div class="empty">Could not load — try again.</div>'; return; }
  const ids = (d.deal_items || []).map((x) => x.catalogue_id);
  const pcs = new Map();
  for (let i = 0; i < ids.length; i += 150) {
    const { data } = await db.from('catalogue_items').select('id, tag_no, design_no, category, net_wt, purity, status, photo_paths').in('id', ids.slice(i, i + 150));
    (data || []).forEach((p) => pcs.set(p.id, p));
  }
  S.deal = d;
  const live = dealLive(d), mine = isOwner() || d.created_by === S.me.id;
  const items = (d.deal_items || []).map((x) => Object.assign({ p: pcs.get(x.catalogue_id) || {} }, x));
  const taken = items.filter((x) => x.claimed_by);
  c.innerHTML = '<div class="card fl-head"><b class="noi18n">' + esc(d.title) + '</b><div class="rc-sub">' + esc([num(d.making_off) + '% off making', 'kept ' + d.hold_days + ' days for the shop that takes it',
    live ? dealLeft(d.ends_at) : d.active ? dealLeft(d.ends_at) : 'stopped'].join(' · ')) + '</div>' + (d.note ? '<div class="rc-sub noi18n">' + esc(d.note) + '</div>' : '') + '</div>' +
    '<div class="st-tot"><div><b>' + items.length + '</b><span>Pieces</span></div><div><b>' + taken.length + '</b><span>Taken</span></div><div><b>' + (items.length - taken.length) + '</b><span>Not taken</span></div></div>' +
    (live ? '<div class="action-row"><button class="btn btn-primary" data-action="dl-tell" data-id="' + d.id + '">💬 Tell the shops</button>' +
      (mine ? '<button class="btn btn-secondary" data-action="dl-more" data-id="' + d.id + '">+ 24 hours</button><button class="btn btn-ghost" data-action="dl-stop" data-id="' + d.id + '">End now</button>' : '') + '</div>' : '') +
    '<div class="section-label">Pieces</div>' +
    items.map((x) => '<div class="card rc-item"><div><b class="noi18n">' + esc([x.p.tag_no || x.p.design_no, x.p.category].filter(Boolean).join(' · ')) + '</b> · ' + esc(grams(x.p.net_wt)) +
      '<div class="rc-sub">' + (x.claimed_by ? '✓ <span class="noi18n">' + esc((x.clients || {}).trade_name || '—') + '</span> · ' + esc(fmtD(ymd(new Date(x.claimed_at)))) + ', <span class="noi18n">' + esc(fmtTime(x.claimed_at)) + '</span>' : esc(x.p.status === 'available' ? 'Not taken yet' : 'Sold or given')) + '</div></div>' +
      (x.claimed_by && mine ? '<button class="btn btn-small btn-ghost" data-action="dl-free" data-id="' + x.id + '">Free it</button>' : '') + '</div>').join('');
}
async function dealTell(id) {
  const [{ data: d }, { data: shops }] = await Promise.all([db.from('deals').select('id, title, making_off, ends_at').eq('id', id).maybeSingle(),
    db.from('clients').select('id, trade_name, city, mobile').not('mobile', 'is', null).order('trade_name').limit(3000)]);
  if (!d) return;
  const list = (shops || []).filter((s) => String(s.mobile || '').replace(/\D/g, '').length >= 10);
  S.dlTell = { d, list: new Map(list.map((s) => [s.id, s])) };
  const ov = openModal('<h3>💬 Tell the shops</h3><p class="hint">Each shop gets a message with its own page — the deal is there, with "I\'ll take it".</p>' +
    '<div class="fl-tell">' + (list.length ? list.map((s) => '<div class="ra-row"><div><b class="noi18n">' + esc(s.trade_name) + '</b>' + (s.city ? '<div class="rc-sub noi18n">' + esc(s.city) + '</div>' : '') + '</div>' +
      '<button class="btn btn-small btn-primary" data-m="wa" data-id="' + s.id + '">💬 Send</button></div>').join('') : '<div class="empty">No shops with a mobile number.</div>') + '</div>' +
    '<div class="modal-actions"><button class="btn btn-secondary" data-m="no">Close</button></div>');
  ov.querySelector('[data-m=no]').onclick = closeModal;
  ov.querySelectorAll('[data-m=wa]').forEach((b) => {
    b.onclick = async () => {
      const s = S.dlTell.list.get(b.dataset.id);
      if (!s) return;
      b.disabled = true;
      let token = null;
      try { const r = await db.rpc('client_share_link', { p_client: s.id, p_on: true }); token = !r.error && r.data ? r.data : null; } catch (e) { token = null; }
      if (!token) { b.disabled = false; toast('Could not make the link — try again.', 'err'); return; }
      openWa(s.mobile, 'Namaste 🙏\n⚡ ' + d.title + ' — ' + num(d.making_off) + '% off making on pieces from our stock, ' + dealLeft(d.ends_at) + '.\n' +
        'The first shop to tap "I\'ll take it" gets the piece:\n' + shopLinkUrl(token) + '\n— ' + bizName());
      b.textContent = '✓';
    };
  });
}

/* ---------------- on the sale bill: the % off making for the deal pieces the shop took ---------------- */
async function billDealOffer(F) {
  const box = $('#bf-deal');
  if (!box) return;
  if (!x25() || !F || F.kind !== 'sale' || !F.client || !F.pieces.length) { box.innerHTML = ''; return; }
  const ids = F.pieces.map((p) => p.id).filter(Boolean);
  const { data } = await db.from('deal_items').select('catalogue_id, deals(making_off, title)').eq('claimed_by', F.client.id).in('catalogue_id', ids.slice(0, 150))
    .gte('claimed_at', new Date(Date.now() - 30 * 86400000).toISOString());
  if (!$('#bf-deal')) return;
  const got = (data || []).filter((x) => x.deals);
  F.deal = new Map(got.map((x) => [x.catalogue_id, num(x.deals.making_off)]));
  if (!got.length) { box.innerHTML = ''; return; }
  const tags = F.pieces.filter((p) => F.deal.has(p.id)).map((p) => p.tag_no || p.design_no || '').filter(Boolean);
  const off = [...new Set(got.map((x) => num(x.deals.making_off)))];
  box.innerHTML = '<div class="bf-offer fl-offer' + (F.dealUsed ? ' on' : '') + '"><span>⚡ ' + esc('Flash deal: ' + off.join(' / ') + '% off making') + ' — <span class="noi18n">' + esc(tags.join(', ')) + '</span></span>' +
    (F.dealUsed ? '<b>' + esc('Applied ✓') + '</b>' : '<button type="button" class="btn btn-small btn-primary" data-action="bf-deal">Apply</button>') + '</div>';
}

onAct('dl-list', () => showSub('Flash deals', renderDeals));
onAct('dl-new', () => { S.dlPick = null; showSub('Pieces for the deal', renderDealPick); });
onAct('dl-band', (el) => { if (S.dlPick) { S.dlPick.band = +el.dataset.v; renderDealPick(); } });
onAct('dl-cat', (el) => { if (S.dlPick) { S.dlPick.cat = el.dataset.v; renderDealPick(); } });
onAct('dl-pc', (el) => {
  const P = S.dlPick; if (!P) return;
  const id = el.dataset.id;
  if (P.sel.has(id)) P.sel.delete(id); else P.sel.add(id);
  renderDealPick();
});
onAct('dl-next', () => dealNewModal());
onAct('dl-open', (el) => showSub('Flash deal', () => renderDeal(el.dataset.id)));
onAct('dl-tell', (el) => dealTell(el.dataset.id));
onAct('dl-more', async (el) => {
  const d = S.deal; if (!d) return;
  const { error } = await db.from('deals').update({ ends_at: new Date(Math.max(Date.now(), new Date(d.ends_at).getTime()) + 24 * 3600000).toISOString() }).eq('id', el.dataset.id);
  if (error) { toast('Could not save — try again.', 'err'); return; }
  toast('24 hours more ✓', 'ok'); renderDeal(el.dataset.id);
});
onAct('dl-stop', (el) => confirmModal('End the deal now?', 'The shops cannot take pieces any more. Pieces already taken stay kept for them.', 'End now', async () => {
  const { error } = await db.from('deals').update({ active: false }).eq('id', el.dataset.id);
  if (error) { toast('Could not save — try again.', 'err'); return; }
  toast('Ended ✓', 'ok'); renderDeal(el.dataset.id);
}));
onAct('dl-free', (el) => confirmModal('Free this piece?', 'The shop does not have it kept any more — it is back in the deal and in the stock.', 'Free it', async () => {
  const d = S.deal, x = d && (d.deal_items || []).find((i) => i.id === el.dataset.id);
  if (!x) return;
  const { error } = await db.from('deal_items').update({ claimed_by: null, claimed_at: null }).eq('id', x.id);
  if (error) { toast('Could not save — try again.', 'err'); return; }
  await db.rpc('stock_hold', { p_id: x.catalogue_id, p_client: null });
  toast('Freed ✓', 'ok'); renderDeal(d.id);
}));
onAct('bf-deal', () => {
  const F = S.bf;
  if (!F || !F.deal || F.dealUsed) return;
  const lab = num(F.r.labour_rate);
  if (!lab) { toast('Write the labour first.', 'err'); return; }
  F.pieces.forEach((p) => { if (F.deal.has(p.id)) p.labour_rate = String(Math.round(lab * (100 - F.deal.get(p.id))) / 100); });
  F.dealUsed = true;
  if (typeof billRecalcView === 'function') billRecalcView();
  toast('Off making on the deal pieces ✓', 'ok');
  billDealOffer(F);
});
