/* ============================================================
   THE DESIGN HIT LIST (v38, database update 26) — Design / Sales / Reports
   For each design (its design number; pieces without one count by
   their category): pieces sold to shops and to how many shops, what
   the shops sold on to their customers, what was asked for (ready-stock
   lists, the shops' customers on the showroom links, flash deals), what
   was sent back, and what is in the stock. Three lists: the hits, the
   ones to make more of (selling, little left), and the ones not moving.
   The same sales make "Trending now" on the shops' own pages.
   ============================================================ */
'use strict';

function x26() { return !!S.dbv26; }
function hitsOn() { return x26() && typeof billsOn === 'function' && billsOn(); }
function hitScore(r) { return r.sold * 3 + r.shops * 2 + r.shop_sold * 3 + r.asked - r.back * 2; }
function hitIsCat(r) { return String(r.key || '').indexOf('cat:') === 0; }
function hitTitle(r) { return hitIsCat(r) ? (r.category || 'Other') : (r.design_no || r.key); }
function hitTrendOn() { return ((S.biz && S.biz.app_options) || {}).trending !== 'off'; }

async function renderHits() {
  const c = $('#content');
  c.innerHTML = loadingHTML();
  const days = S.hitDays || 90;
  const { data, error } = await db.rpc('design_hits', { p_days: days });
  if (!$('#content')) return;
  if (error || !data) { c.innerHTML = '<div class="empty">Could not load — try again.</div>'; return; }
  const rows = (data.rows || []).map((r) => Object.assign({ score: hitScore(r) }, r));
  S.hits = new Map(rows.map((r) => [r.key, r]));
  const hits = rows.filter((r) => r.sold + r.asked + r.shop_sold > 0).sort((a, b) => b.score - a.score || b.sold - a.sold).slice(0, 40);
  const more = hits.filter((r) => !hitIsCat(r) && (r.sold >= 2 || r.shops >= 2 || r.shop_sold >= 1) && r.stock <= 1);
  const still = rows.filter((r) => r.stock > 0 && !r.sold && !r.asked && !r.shop_sold && (r.oldest || 0) >= 60)
    .sort((a, b) => (b.oldest || 0) - (a.oldest || 0) || b.stock - a.stock).slice(0, 40);
  const tab = S.hitTab || 'hits';
  const list = tab === 'more' ? more : tab === 'still' ? still : hits;
  const chip = (on, act, v, label) => '<button type="button" class="chip-btn' + (on ? ' on' : '') + '" data-action="' + act + '" data-v="' + v + '">' + esc(label) + '</button>';
  const cats = (data.cats || []).filter((x) => x.sold || x.sold0).slice(0, 8);
  const before = cats.some((x) => x.sold0);   // sales in the time before: the % up or down (else no comparison)
  c.innerHTML = '<div class="bf-days">' + [[30, 'Last 30 days'], [90, 'Last 3 months'], [365, 'Last 12 months']].map((x) => chip(days === x[0], 'hl-days', x[0], x[1])).join('') + '</div>' +
    (cats.length ? '<div class="card hl-cats">' + cats.map((x) => {
      const up = x.sold0 ? Math.round((x.sold - x.sold0) / x.sold0 * 100) : null;
      return '<div class="hl-cat"><span>' + esc(x.category) + '</span><b>' + x.sold + '</b>' +
        (!before ? '' : up == null ? (x.sold ? '<i class="up">' + esc('new') + '</i>' : '') : '<i class="' + (up >= 0 ? 'up' : 'down') + '">' + (up >= 0 ? '▲ ' : '▼ ') + Math.abs(up) + '%</i>') + '</div>';
    }).join('') + '<div class="hint">' + esc(before ? 'Pieces sold to shops, against the ' + (days === 365 ? '12 months' : days === 90 ? '3 months' : '30 days') + ' before' : 'Pieces sold to shops') + '</div></div>' : '') +
    '<div class="seg hl-tabs">' + [['hits', 'Selling', hits.length], ['more', 'Make more', more.length], ['still', 'Not moving', still.length]]
      .map((x) => '<button type="button" class="' + (tab === x[0] ? 'on' : '') + '" data-action="hl-tab" data-v="' + x[0] + '">' + esc(x[1]) + ' (' + x[2] + ')</button>').join('') + '</div>' +
    '<p class="hint">' + esc(tab === 'more' ? 'Selling well, and little or nothing left in the stock.' : tab === 'still' ? 'In the stock 2 months and more — nobody bought or asked for them.'
      : 'Sold to shops, sold on by the shops, asked for — the best first.') + '</p>' +
    (list.length ? list.map(hitRowHTML).join('') : '<div class="empty">' + esc(tab === 'more' ? 'Nothing to make more of right now.' : tab === 'still' ? 'Nothing lying long — good.' : 'No sales in this time.') + '</div>') +
    (isOwner() ? '<label class="sw-row hl-trend"><span class="sw-t"><b>"Trending now" on the shops\' pages</b><span>The designs most shops bought this month — no shop names. A shop can tap "I want this".</span></span>' +
      '<input type="checkbox" class="sw" id="hl-trend"' + (hitTrendOn() ? ' checked' : '') + '></label>' : '');
  const tr = $('#hl-trend');
  if (tr) tr.onchange = () => hitTrendSet(tr.checked);
  if (typeof fillCatImages === 'function') fillCatImages(c);
}
function hitRowHTML(r) {
  const bits = [];
  if (r.sold) bits.push(r.sold + (r.sold === 1 ? ' sold' : ' sold') + (r.shops ? ' to ' + r.shops + (r.shops === 1 ? ' shop' : ' shops') : ''));
  if (r.shop_sold) bits.push(r.shop_sold + ' sold on by shops');
  if (r.asked) bits.push('asked for ' + r.asked + (r.asked === 1 ? ' time' : ' times'));
  if (r.back) bits.push(r.back + ' sent back');
  bits.push(r.stock ? r.stock + ' in stock' + (r.oldest && !r.sold ? ' · ' + r.oldest + ' days' : '') : 'none in stock');
  return '<div class="card hl-row" data-action="hl-open" data-k="' + esc(r.key) + '" role="button">' +
    '<div class="hl-ph">' + (r.photo ? '<img data-catimg="' + esc(r.photo) + '" alt="">' : '<span class="cat-noimg">💍</span>') + '</div>' +
    '<div class="hl-tx"><b class="noi18n">' + esc(hitTitle(r)) + '</b>' + (hitIsCat(r) ? '<small>' + esc('no design number') + '</small>' : r.category ? '<small>' + esc(r.category) + '</small>' : '') +
    '<div class="rc-sub">' + esc(bits.join(' · ')) + '</div></div><span class="mr-go">›</span></div>';
}
function hitOpen(key) {
  const r = S.hits && S.hits.get(key);
  if (!r) return;
  const row = (k, v) => '<div class="bf-row"><span>' + esc(k) + '</span><b>' + esc(String(v)) + '</b></div>';
  const ov = openModal('<h3 class="noi18n">' + esc(hitTitle(r)) + '</h3>' +
    (r.photo ? '<div class="hl-big"><img data-catimg="' + esc(r.photo) + '" alt=""></div>' : '') +
    '<div class="bf-total">' + row('Sold to shops', r.sold) + row('Shops that bought it', r.shops) + row('The period before', r.sold0) +
      row('Sold on by the shops', r.shop_sold) + row('Asked for', r.asked) + row('Sent back', r.back) + row('In stock', r.stock) +
      (r.last ? row('Last sold', fmtD(r.last)) : '') + '</div>' +
    ((r.who || []).length ? '<div class="section-label">Shops that bought it</div><div class="hl-who">' + r.who.map((w) =>
      '<button type="button" class="chip-btn noi18n" data-m="cl" data-id="' + esc(w.id) + '">' + esc(w.name) + '</button>').join('') + '</div>' : '') +
    '<div class="modal-actions">' +
    (!hitIsCat(r) && typeof giveWork === 'function' && typeof workOn === 'function' && workOn() ? '<button class="btn btn-secondary" data-m="make">🔨 Make more</button>' : '') +
    (r.stock && typeof dealsOn === 'function' && dealsOn() && !r.sold ? '<button class="btn btn-secondary" data-m="deal">⚡ Flash deal</button>' : '') +
    (r.piece ? '<button class="btn btn-secondary" data-m="piece">In stock ›</button>' : '') +
    '<button class="btn btn-primary" data-m="no">Close</button></div>');
  if (typeof fillCatImages === 'function') fillCatImages(ov);
  ov.querySelector('[data-m=no]').onclick = closeModal;
  ov.querySelectorAll('[data-m=cl]').forEach((b) => { b.onclick = () => { closeModal(); if (typeof openClient === 'function') openClient(b.dataset.id); }; });
  const mk = ov.querySelector('[data-m=make]');
  if (mk) mk.onclick = () => {
    closeModal();
    giveWork({ title: ('Make more: ' + hitTitle(r) + (r.category ? ' (' + r.category + ')' : '')).slice(0, 200),
      details: 'Sold ' + r.sold + ' to ' + r.shops + (r.shops === 1 ? ' shop' : ' shops') + ' in the last ' + (S.hitDays || 90) + ' days' +
        (r.shop_sold ? ', ' + r.shop_sold + ' sold on by the shops' : '') + ' — ' + (r.stock ? 'only ' + r.stock + ' left in the stock.' : 'none left in the stock.') });
  };
  const dl = ov.querySelector('[data-m=deal]');
  if (dl) dl.onclick = async () => {
    let q = db.from('catalogue_items').select('id').eq('status', 'available').limit(300);
    q = hitIsCat(r) ? q.ilike('category', r.category || '').or('design_no.is.null,design_no.eq.') : q.ilike('design_no', r.design_no || '');
    const { data } = await q;
    closeModal();
    S.dlPick = { sel: new Set((data || []).map((x) => x.id)), band: 0, cat: '' };
    showSub('Pieces for the deal', renderDealPick);
  };
  const pc = ov.querySelector('[data-m=piece]');
  if (pc) pc.onclick = () => { closeModal(); if (typeof openCatItem === 'function') openCatItem(r.piece); };
}
async function hitTrendSet(on) {
  const { data: b } = await db.from('business_settings').select('app_options').eq('id', 1).maybeSingle();
  const opts = Object.assign({}, (b && b.app_options) || {});
  if (on) delete opts.trending; else opts.trending = 'off';
  const { error } = await db.from('business_settings').update({ app_options: opts }).eq('id', 1);
  if (error) { toast('Could not save — try again.', 'err'); renderHits(); return; }
  if (S.biz) S.biz.app_options = opts;
  toast(on ? 'On the shops\' pages ✓' : 'Taken off the shops\' pages ✓', 'ok');
}

onAct('hl-open', (el) => { if (el.dataset.k) hitOpen(el.dataset.k); else showSub('Design hit list', renderHits); });
onAct('hl-days', (el) => { S.hitDays = +el.dataset.v; renderHits(); });
onAct('hl-tab', (el) => { S.hitTab = el.dataset.v; renderHits(); });
