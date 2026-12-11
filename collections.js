/* ============================================================
   NEW COLLECTIONS — PRE-BOOKING (v38, database update 26)
   Marketing / Sales / Design. Photos of the designs you will make, a
   launch date and a "book till" date. Every shop books on its own page:
   how many of each, the purity, the size. You see how many of each
   design to make, and each shop's booking becomes an order in one tap.
   "I want this" on the shops' "Trending now" comes here too.
   ============================================================ */
'use strict';

function colOn() { return typeof x26 === 'function' && x26(); }
const COL_PUR = ['24K', '22K', '18K', '14K', '9K', 'Silver'];
const PB_ST = { new: 'New', seen: 'Seen', ordered: 'Order made', declined: 'Not now' };
function colUrl(path) { try { return db.storage.from('promo').getPublicUrl(path).data.publicUrl; } catch (e) { return ''; } }
function colPieces(items) { return (items || []).reduce((s, x) => s + (+x.qty || 0), 0); }
function colOpen(k) { return k.active && (!k.book_till || k.book_till >= todayStr()); }
function colDates(k) {
  return [k.launch_on ? 'Launch ' + fmtD(k.launch_on) : '', k.book_till ? (k.book_till >= todayStr() ? 'book till ' + fmtD(k.book_till) : 'booking closed') : ''].filter(Boolean).join(' · ');
}

/* ---------------- the list ---------------- */
async function renderCollections() {
  const c = $('#content');
  c.innerHTML = loadingHTML();
  const [cs, its, pbs] = await Promise.all([
    db.from('collections').select('*').order('created_at', { ascending: false }).limit(60),
    db.from('collection_items').select('id, collection_id, photo_path, sort').order('sort').limit(3000),
    db.from('prebooks').select('id, collection_id, client_id, items, status').neq('status', 'declined').gte('created_at', todayStr(-400)).limit(5000),
  ]);
  if (!$('#content')) return;
  if (cs.error) { c.innerHTML = '<div class="empty">Could not load — try again.</div>'; return; }
  const cover = new Map(), nItems = new Map();
  (its.data || []).forEach((i) => { if (!cover.has(i.collection_id)) cover.set(i.collection_id, i.photo_path); nItems.set(i.collection_id, (nItems.get(i.collection_id) || 0) + 1); });
  const by = new Map();
  (pbs.data || []).forEach((p) => {
    const k = p.collection_id || 'trend';
    const o = by.get(k) || { shops: new Set(), pcs: 0, fresh: 0, open: 0 };
    o.shops.add(p.client_id); o.pcs += colPieces(p.items); if (p.status === 'new') o.fresh++; if (p.status === 'new' || p.status === 'seen') o.open++;
    by.set(k, o);
  });
  const card = (k) => {
    const o = by.get(k.id) || { shops: new Set(), pcs: 0, fresh: 0 };
    return '<div class="card col-card tap" data-action="col-open" data-id="' + k.id + '">' +
      '<div class="col-cov">' + (cover.get(k.id) ? '<img src="' + esc(colUrl(cover.get(k.id))) + '" alt="">' : '<span class="cat-noimg">🆕</span>') + '</div>' +
      '<div class="col-tx"><b class="noi18n">' + esc(k.title) + '</b><div class="rc-sub">' + esc([colDates(k), (nItems.get(k.id) || 0) + ' designs'].filter(Boolean).join(' · ')) + '</div>' +
      '<div class="rc-sub">' + esc(o.shops.size + (o.shops.size === 1 ? ' shop' : ' shops') + ' · ' + o.pcs + (o.pcs === 1 ? ' piece booked' : ' pieces booked')) +
      (o.fresh ? ' <span class="chip col-new">' + esc(o.fresh + (o.fresh === 1 ? ' new booking' : ' new bookings')) + '</span>' : '') + '</div></div><span class="mr-go">›</span></div>';
  };
  const list = cs.data || [];
  const live = list.filter(colOpen), rest = list.filter((k) => !colOpen(k));
  const tw = by.get('trend');
  c.innerHTML = '<button class="btn btn-primary" data-action="col-new" style="margin-bottom:12px">＋ New collection</button>' +
    '<p class="hint">Photos of the designs you will make. Every shop books them on its own page — you see how many of each to make.</p>' +
    '<div class="card col-card tap" data-action="col-wants"><div class="col-cov"><span class="cat-noimg">🔥</span></div><div class="col-tx"><b>' + esc('"Trending now" — what shops asked for') + '</b>' +
      '<div class="rc-sub">' + esc(tw ? tw.open + (tw.open === 1 ? ' shop waiting' : ' shops waiting') + ' · ' + tw.pcs + ' pieces' : 'Nothing yet') + '</div></div><span class="mr-go">›</span></div>' +
    (live.length ? '<div class="section-label">Booking open</div>' + live.map(card).join('') : '') +
    (rest.length ? '<div class="section-label">Booking closed</div>' + rest.map(card).join('') : '') +
    (list.length ? '' : '<div class="empty">No collections yet.</div>');
}

/* ---------------- make or change one ---------------- */
async function colEdit(id) {
  if (id) {
    const [{ data: k }, { data: its }] = await Promise.all([db.from('collections').select('*').eq('id', id).maybeSingle(),
      db.from('collection_items').select('*').eq('collection_id', id).order('sort')]);
    if (!k) { toast('Could not open — try again.', 'err'); return; }
    S.colF = { id, title: k.title, note: k.note || '', launch_on: k.launch_on || '', book_till: k.book_till || '', purities: k.purities || ['22K'],
      items: (its || []).map((i) => ({ id: i.id, path: i.photo_path, url: colUrl(i.photo_path), design_no: i.design_no || '', category: i.category || '', approx_wt: i.approx_wt != null ? String(num(i.approx_wt)) : '' })), removed: [] };
  } else S.colF = { id: null, title: '', note: '', launch_on: '', book_till: '', purities: ['22K'], items: [], removed: [] };
  showSub(id ? 'Change the collection' : 'New collection', renderColForm);
}
function renderColForm() {
  const F = S.colF;
  if (!F) return;
  $('#content').innerHTML = '<div class="card">' +
      '<div class="field"><label>Name of the collection <span class="req">*</span></label><input type="text" id="cf-title" maxlength="120" placeholder="e.g. Wedding 2027" value="' + esc(F.title) + '"></div>' +
      '<div class="field"><label>A line for the shops</label><input type="text" id="cf-note" maxlength="500" placeholder="e.g. Light bridal sets, ready in 4 weeks" value="' + esc(F.note) + '"></div>' +
      '<div class="o-2col"><div class="field"><label>Launch</label><input type="date" id="cf-launch" value="' + esc(F.launch_on) + '"></div>' +
      '<div class="field"><label>Book till</label><input type="date" id="cf-till" value="' + esc(F.book_till) + '"></div></div>' +
      '<div class="field"><label>Purities the shops can choose</label><div class="bf-days" id="cf-pur">' + COL_PUR.map((p) =>
        '<button type="button" class="chip-btn' + (F.purities.indexOf(p) > -1 ? ' on' : '') + '" data-action="cf-pur" data-v="' + p + '">' + esc(p) + '</button>').join('') + '</div></div>' +
    '</div>' +
    '<div class="section-label">The designs (' + F.items.length + ')</div>' +
    (F.items.length ? F.items.map((it, i) => '<div class="card cf-it"><div class="cf-ph"><img src="' + esc(it.url) + '" alt=""><button type="button" class="ps-x" data-action="cf-del" data-i="' + i + '" aria-label="Remove">✕</button></div>' +
      '<div class="cf-f"><input type="text" data-cf="design_no" data-i="' + i + '" maxlength="40" placeholder="' + esc(trText('Design no.')) + '" value="' + esc(it.design_no) + '">' +
      '<input type="text" data-cf="category" data-i="' + i + '" maxlength="40" list="cf-cats" placeholder="' + esc(trText('Necklace, ring…')) + '" value="' + esc(it.category) + '">' +
      '<input type="text" data-cf="approx_wt" data-i="' + i + '" inputmode="decimal" placeholder="' + esc(trText('About … g')) + '" value="' + esc(it.approx_wt) + '"></div></div>').join('') : '<div class="empty">Add a photo of each design.</div>') +
    '<datalist id="cf-cats">' + (typeof ITEM_CATS !== 'undefined' ? ITEM_CATS : []).map((x) => '<option value="' + esc(x) + '">').join('') + '</datalist>' +
    '<button class="btn btn-secondary" data-action="cf-add" style="margin-bottom:12px">📷 Add a design photo</button>' +
    '<button class="btn btn-primary" data-action="cf-save" id="cf-save">' + esc(F.id ? 'Save the changes' : 'Save the collection') + '</button><div style="height:10px"></div>';
  const keep = (id, k) => { const x = $('#' + id); if (x) x.addEventListener('input', () => { F[k] = x.value; }); };
  keep('cf-title', 'title'); keep('cf-note', 'note'); keep('cf-launch', 'launch_on'); keep('cf-till', 'book_till');
  document.querySelectorAll('[data-cf]').forEach((x) => x.addEventListener('input', () => { const it = F.items[+x.dataset.i]; if (it) it[x.dataset.cf] = x.value; }));
}
async function colSave(btn) {
  const F = S.colF;
  if (!F) return;
  const title = F.title.trim();
  if (!title) { toast('Give the collection a name.', 'err'); return; }
  if (!F.items.length) { toast('Add a photo of each design.', 'err'); return; }
  if (!F.purities.length) { toast('Choose a purity.', 'err'); return; }
  if (F.book_till && F.launch_on && F.book_till > F.launch_on) { toast('Booking must close before the launch.', 'err'); return; }
  const bad = F.items.find((it) => it.approx_wt && !(num(it.approx_wt) > 0));
  if (bad) { toast('Write the weight in grams.', 'err'); return; }
  const editing = !!F.id;
  btn.disabled = true; btn.textContent = trText('Saving…');
  const fail = (m) => { btn.disabled = false; btn.textContent = trText(editing ? 'Save the changes' : 'Save the collection'); toast(m || 'Could not save — try again.', 'err'); };
  const row = { title, note: F.note.trim() || null, launch_on: F.launch_on || null, book_till: F.book_till || null, purities: COL_PUR.filter((p) => F.purities.indexOf(p) > -1) };
  let id = F.id;
  if (id) { const { error } = await db.from('collections').update(row).eq('id', id); if (error) { fail(); return; } }
  else {
    const { data, error } = await db.from('collections').insert(Object.assign({ created_by: S.me.id }, row)).select('id').single();
    if (error || !data) { fail(); return; }
    id = data.id; F.id = id;
  }
  let upFail = false;
  for (let i = 0; i < F.items.length; i++) {
    const it = F.items[i];
    const vals = { sort: i, design_no: it.design_no.trim() || null, category: it.category.trim() || null, approx_wt: it.approx_wt ? Math.round(num(it.approx_wt) * 1000) / 1000 : null };
    if (it.id) { await db.from('collection_items').update(vals).eq('id', it.id); continue; }
    if (!it.path) {
      const path = 'col/' + id + '/' + Date.now() + '-' + i + '.jpg';
      const blob = typeof watermarkBlob === 'function' ? await watermarkBlob(it.blob) : it.blob;   // your name on the photo
      const up = await db.storage.from('promo').upload(path, blob, { contentType: 'image/jpeg' });
      if (up.error) { upFail = true; continue; }
      it.path = path;
    }
    const { data, error } = await db.from('collection_items').insert(Object.assign({ collection_id: id, photo_path: it.path }, vals)).select('id').single();
    if (error || !data) upFail = true; else it.id = data.id;
  }
  if (F.removed.length) {
    await db.from('collection_items').delete().in('id', F.removed.map((x) => x.id));
    db.storage.from('promo').remove(F.removed.map((x) => x.path)).then(() => {}, () => {});
  }
  toast(upFail ? 'Saved — but a photo could not be uploaded.' : 'Saved ✓', upFail ? 'err' : 'ok');
  S.colF = null;
  S.colTab = 'designs';
  if (editing) { S.suppressPop = true; try { history.back(); } catch (e) { /* ignore */ } goBack(); }   // the collection shows again, changed
  else showSub('Collection', () => renderCollection(id), true);   // the new collection, in place of the form
}

/* ---------------- one collection ---------------- */
async function renderCollection(id) {
  const c = $('#content');
  c.innerHTML = loadingHTML();
  const [{ data: k }, { data: its }, { data: pbs }] = await Promise.all([
    db.from('collections').select('*').eq('id', id).maybeSingle(),
    db.from('collection_items').select('*').eq('collection_id', id).order('sort'),
    db.from('prebooks').select('*, clients(trade_name, city, mobile)').eq('collection_id', id).order('updated_at', { ascending: false }).limit(1000),
  ]);
  if (!$('#content')) return;
  if (!k) { c.innerHTML = '<div class="empty">Could not load — try again.</div>'; return; }
  S.col = { k, items: its || [], pbs: pbs || [] };
  const fresh = S.col.pbs.filter((p) => p.status === 'new').map((p) => p.id);
  if (fresh.length) db.from('prebooks').update({ status: 'seen' }).in('id', fresh).then(() => {}, () => {});   // the team has seen them
  const live = S.col.pbs.filter((p) => p.status !== 'declined');
  const mine = isOwner() || k.created_by === S.me.id, open = colOpen(k);
  const tab = S.colTab || 'designs';
  const tot = new Map();
  live.forEach((p) => (p.items || []).forEach((x) => {
    const o = tot.get(x.item) || { pcs: 0, shops: new Set(), pur: {}, size: {} };
    o.pcs += +x.qty || 0; o.shops.add(p.client_id);
    o.pur[x.purity || '—'] = (o.pur[x.purity || '—'] || 0) + (+x.qty || 0);
    if (x.size) o.size[x.size] = (o.size[x.size] || 0) + (+x.qty || 0);
    tot.set(x.item, o);
  }));
  const shops = new Set(live.map((p) => p.client_id));
  c.innerHTML = '<div class="card col-head"><b class="noi18n">' + esc(k.title) + '</b>' + (k.note ? '<div class="rc-sub noi18n">' + esc(k.note) + '</div>' : '') +
      '<div class="rc-sub">' + esc([colDates(k), !k.active ? 'switched off' : ''].filter(Boolean).join(' · ')) + ' · <span class="noi18n">' + esc((k.purities || []).join(' / ')) + '</span></div></div>' +
    '<div class="st-tot"><div><b>' + S.col.items.length + '</b><span>Designs</span></div><div><b>' + shops.size + '</b><span>Shops</span></div>' +
      '<div><b>' + live.reduce((s, p) => s + colPieces(p.items), 0) + '</b><span>Pieces booked</span></div></div>' +
    '<div class="action-row">' + (open ? '<button class="btn btn-primary" data-action="col-tell" data-id="' + k.id + '">💬 Tell the shops</button>' : '') +
      '<button class="btn btn-secondary" data-action="col-book" data-id="' + k.id + '">＋ Booking for a shop</button>' +
      (mine ? '<button class="btn btn-ghost" data-action="col-more" data-id="' + k.id + '">⋯</button>' : '') + '</div>' +
    '<div class="seg hl-tabs"><button type="button" class="' + (tab === 'designs' ? 'on' : '') + '" data-action="col-tab" data-v="designs">' + esc('How many to make') + '</button>' +
      '<button type="button" class="' + (tab === 'shops' ? 'on' : '') + '" data-action="col-tab" data-v="shops">' + esc('Each shop') + ' (' + live.length + ')</button></div>' +
    (tab === 'designs' ? S.col.items.map((it, i) => {
      const o = tot.get(it.id);
      return '<div class="card col-it"><img src="' + esc(colUrl(it.photo_path)) + '" alt=""><div><b class="noi18n">' + esc(it.design_no || trText('Design') + ' ' + (i + 1)) + '</b>' +
        '<div class="rc-sub">' + esc([it.category, it.approx_wt != null ? '~' + grams(it.approx_wt) : ''].filter(Boolean).join(' · ')) + '</div>' +
        (o ? '<div class="col-tot"><b>' + esc(o.pcs + (o.pcs === 1 ? ' piece' : ' pieces')) + '</b> · ' + esc(o.shops.size + (o.shops.size === 1 ? ' shop' : ' shops')) + '</div>' +
          '<div class="rc-sub"><span class="noi18n">' + esc(Object.keys(o.pur).map((p) => p + ' ' + o.pur[p]).join(' · ')) + '</span>' +
            (Object.keys(o.size).length ? ' · ' + esc(trText('size')) + ' <span class="noi18n">' + esc(Object.keys(o.size).map((z) => z + ' ×' + o.size[z]).join(', ')) + '</span>' : '') + '</div>'
          : '<div class="rc-sub">' + esc('Not booked yet') + '</div>') + '</div></div>';
    }).join('') : (S.col.pbs.length ? S.col.pbs.map((p) => pbCardHTML(p, S.col.items)).join('') : '<div class="empty">No bookings yet.</div>'));
}
function pbItemLine(x, items) {
  if (x.cat) return { photo: x.photo, bucket: 'catalogue', name: x.design_no || x.category || trText('Design'), sub: [x.category, x.size ? trText('size') + ' ' + x.size : ''] };
  const i = (items || []).findIndex((it) => it.id === x.item), it = i > -1 ? items[i] : {};
  return { photo: it.photo_path, bucket: 'promo', name: it.design_no || trText('Design') + ' ' + (i + 1), sub: [x.purity, x.size ? trText('size') + ' ' + x.size : ''] };
}
function pbCardHTML(p, items) {
  const cl = p.clients || {};
  const done = p.status === 'ordered' || p.status === 'declined';
  return '<div class="card pb-card' + (done ? ' closed' : '') + '" id="pb-' + p.id + '"><div class="dr-top"><a href="#" class="noi18n" data-action="open-client" data-id="' + p.client_id + '">' + esc(cl.trade_name || 'A shop') + '</a>' +
    '<span class="chip pb-st-' + esc(p.status) + '">' + esc(PB_ST[p.status] || p.status) + '</span></div>' +
    '<div class="rc-sub">' + esc([cl.city, fmtD(String(p.updated_at || p.created_at).slice(0, 10)), p.created_by ? 'written by the team' : 'from their page'].filter(Boolean).join(' · ')) + '</div>' +
    (p.items || []).map((x) => {
      const L = pbItemLine(x, items);
      return '<div class="pb-line">' + (L.photo ? (L.bucket === 'promo' ? '<img src="' + esc(colUrl(L.photo)) + '" alt="">' : '<img data-catimg="' + esc(L.photo) + '" alt="">') : '<span class="cat-noimg">💍</span>') +
        '<span><b class="noi18n">' + esc(L.name) + '</b> × ' + (+x.qty || 0) + '<small class="noi18n">' + esc(L.sub.filter(Boolean).join(' · ')) + '</small></span></div>';
    }).join('') +
    (p.note ? '<div class="dr-note noi18n">' + esc(p.note) + '</div>' : '') +
    '<div class="photo-row">' + (p.status === 'ordered' && p.order_id ? '<button class="btn btn-small btn-secondary" data-action="open-order" data-id="' + p.order_id + '">' + esc('Open the order ›') + '</button>' : '') +
    (!done ? '<button class="btn btn-small btn-primary" data-action="pb-order" data-id="' + p.id + '">＋ Make the order</button>' : '') +
    (cl.mobile ? '<button class="btn btn-small btn-secondary" data-action="pb-wa" data-id="' + p.id + '">💬 WhatsApp</button>' : '') +
    (!done ? '<button class="btn btn-small btn-ghost" data-action="pb-set" data-id="' + p.id + '" data-s="declined">Not now</button>'
      : p.status === 'declined' ? '<button class="btn btn-small btn-ghost" data-action="pb-set" data-id="' + p.id + '" data-s="seen">Open again</button>' : '') + '</div></div>';
}
function pbFind(id) { return ((S.col && S.col.pbs) || []).concat((S.wants && S.wants.pbs) || []).find((p) => p.id === id); }

/* ---------------- "Trending now": what shops asked for ---------------- */
async function renderWants() {
  const c = $('#content');
  c.innerHTML = loadingHTML();
  const { data, error } = await db.from('prebooks').select('*, clients(trade_name, city, mobile)').is('collection_id', null).gte('created_at', todayStr(-180))
    .order('updated_at', { ascending: false }).limit(500);
  if (!$('#content')) return;
  if (error) { c.innerHTML = '<div class="empty">Could not load — try again.</div>'; return; }
  S.wants = { pbs: data || [] };
  const fresh = S.wants.pbs.filter((p) => p.status === 'new').map((p) => p.id);
  if (fresh.length) db.from('prebooks').update({ status: 'seen' }).in('id', fresh).then(() => {}, () => {});
  c.innerHTML = '<p class="hint">' + esc('Shops tap "I want this" on the designs in "Trending now" on their own page.') + '</p>' +
    (S.wants.pbs.length ? S.wants.pbs.map((p) => pbCardHTML(p, [])).join('') : '<div class="empty">Nothing asked for yet.</div>');
  if (typeof fillCatImages === 'function') fillCatImages(c);
}

/* ---------------- a booking → an order ---------------- */
async function pbOrder(id) {
  const p = pbFind(id);
  if (!p) return;
  const cl = await fetchClient(p.client_id);
  if (!cl) return;
  const items = (S.col && p.collection_id === S.col.k.id) ? S.col.items : [];
  const title = (S.col && p.collection_id === S.col.k.id) ? S.col.k.title : 'Trending';
  const pur = {};
  const lines = (p.items || []).map((x, n) => {
    const it = blankItem(), L = pbItemLine(x, items);
    const multi = S.col && (S.col.k.purities || []).length > 1;
    it.description = (title + ' — ' + L.name + (x.purity && multi ? ' · ' + x.purity : '')).slice(0, 200);
    it.design_code = (x.cat ? x.design_no : (items.find((i) => i.id === x.item) || {}).design_no) || '';
    it.category = x.category || (items.find((i) => i.id === x.item) || {}).category || '';
    it.qty = String(+x.qty || 1);
    it.size = x.size || '';
    if (L.photo) it._copy = [L.bucket, L.photo];   // the photo is copied into the order when it is saved
    if (x.purity) pur[x.purity] = (pur[x.purity] || 0) + (+x.qty || 0);
    return it;
  });
  const top = Object.keys(pur).sort((a, b) => pur[b] - pur[a])[0];
  S.pendingCatItems = null;
  S.pendingPick = { kind: 'prebook', id: p.id, items: lines, note: p.note || '', purity: top && typeof purityOptions === 'function' && purityOptions('Gold').indexOf(top) > -1 ? top : null };
  startNewOrder(cl, 'custom');
}
/* from a phone alert (#pb=…): the booking's collection, or the "Trending now" list */
async function pbOpen(id) {
  const { data: p } = await db.from('prebooks').select('id, collection_id').eq('id', id).maybeSingle();
  if (p && p.collection_id) { S.colTab = 'shops'; showSub('Collection', () => renderCollection(p.collection_id)); }
  else if (p) showSub('"Trending now" — asked for', renderWants);
  else showSub('New collections', renderCollections);
}
/* the order was saved (orders.js) */
async function prebookOrdered(id, orderId) {
  await db.from('prebooks').update({ status: 'ordered', order_id: orderId, handled_by: S.me.id }).eq('id', id).then(() => {}, () => {});
}

/* ---------------- tell the shops ---------------- */
async function colTell(id) {
  const [{ data: k }, { data: shops }] = await Promise.all([db.from('collections').select('*').eq('id', id).maybeSingle(),
    db.from('clients').select('id, trade_name, city, mobile').not('mobile', 'is', null).order('trade_name').limit(3000)]);
  if (!k) return;
  const list = (shops || []).filter((s) => String(s.mobile || '').replace(/\D/g, '').length >= 10);
  const ov = openModal('<h3>💬 Tell the shops</h3><p class="hint">Each shop gets a message with its own page — the collection is there, to book.</p>' +
    '<div class="fl-tell">' + (list.length ? list.map((s) => '<div class="ra-row"><div><b class="noi18n">' + esc(s.trade_name) + '</b>' + (s.city ? '<div class="rc-sub noi18n">' + esc(s.city) + '</div>' : '') + '</div>' +
      '<button class="btn btn-small btn-primary" data-m="wa" data-id="' + s.id + '">💬 Send</button></div>').join('') : '<div class="empty">No shops with a mobile number.</div>') + '</div>' +
    '<div class="modal-actions"><button class="btn btn-secondary" data-m="no">Close</button></div>');
  ov.querySelector('[data-m=no]').onclick = closeModal;
  const byId = new Map(list.map((s) => [s.id, s]));
  ov.querySelectorAll('[data-m=wa]').forEach((b) => {
    b.onclick = async () => {
      const s = byId.get(b.dataset.id);
      if (!s) return;
      b.disabled = true;
      let token = null;
      try { const r = await db.rpc('client_share_link', { p_client: s.id, p_on: true }); token = !r.error && r.data ? r.data : null; } catch (e) { token = null; }
      if (!token) { b.disabled = false; toast('Could not make the link — try again.', 'err'); return; }
      openWa(s.mobile, 'Namaste 🙏\n🆕 ' + k.title + ' — our new collection' + (k.launch_on ? ', launching ' + fmtD(k.launch_on) : '') + '.\n' +
        'Book the designs you want on your page' + (k.book_till ? ' (till ' + fmtD(k.book_till) + ')' : '') + ':\n' + shopLinkUrl(token) + '\n— ' + bizName());
      b.textContent = '✓';
    };
  });
}

/* ---------------- a booking the team writes for a shop (it called) ---------------- */
function colBookFor(id) {
  const C = S.col;
  if (!C || C.k.id !== id) return;
  pickClientThen('Which shop?', (cl) => {
    S.suppressPop = true; try { history.back(); } catch (e) { /* ignore */ } goBack();
    const open = C.pbs.find((p) => p.client_id === cl.id && (p.status === 'new' || p.status === 'seen'));
    const had = new Map(((open && open.items) || []).map((x) => [x.item, x]));
    const ov = openModal('<h3 class="noi18n">' + esc(cl.trade_name) + '</h3><p class="hint">' + esc(open ? 'Its booking — change it.' : 'How many of each design?') + '</p>' +
      C.items.map((it, i) => { const x = had.get(it.id) || {};
        return '<div class="cb-row"><img src="' + esc(colUrl(it.photo_path)) + '" alt=""><b class="noi18n">' + esc(it.design_no || trText('Design') + ' ' + (i + 1)) + '</b>' +
          '<input type="text" inputmode="numeric" data-cb-q="' + it.id + '" placeholder="0" value="' + esc(x.qty ? String(x.qty) : '') + '">' +
          ((C.k.purities || []).length > 1 ? '<select data-cb-p="' + it.id + '">' + C.k.purities.map((p) => '<option' + (x.purity === p ? ' selected' : '') + '>' + esc(p) + '</option>').join('') + '</select>' : '') +
          '<input type="text" data-cb-s="' + it.id + '" maxlength="40" placeholder="' + esc(trText('Size')) + '" value="' + esc(x.size || '') + '"></div>'; }).join('') +
      '<div class="modal-actions"><button class="btn btn-secondary" data-m="no">Cancel</button><button class="btn btn-primary" data-m="yes">Save</button></div>');
    ov.querySelector('[data-m=no]').onclick = closeModal;
    ov.querySelector('[data-m=yes]').onclick = async (e) => {
      const items = [];
      for (const it of C.items) {
        const q = parseInt(ov.querySelector('[data-cb-q="' + it.id + '"]').value, 10);
        if (!q) continue;
        if (!(q >= 1 && q <= 999)) { toast('How many: 1 to 999.', 'err'); return; }
        const ps = ov.querySelector('[data-cb-p="' + it.id + '"]'), sz = ov.querySelector('[data-cb-s="' + it.id + '"]').value.trim();
        items.push({ item: it.id, qty: q, purity: ps ? ps.value : C.k.purities[0], size: sz || null });
      }
      if (!items.length) { toast('Write how many of at least one design.', 'err'); return; }
      e.target.disabled = true;
      const r = open ? await db.from('prebooks').update({ items, updated_at: new Date().toISOString() }).eq('id', open.id)
        : await db.from('prebooks').insert({ client_id: cl.id, collection_id: id, items, created_by: S.me.id });
      if (r.error) { e.target.disabled = false; toast('Could not save — try again.', 'err'); return; }
      closeModal(); toast('Saved ✓', 'ok'); S.colTab = 'shops'; renderCollection(id);
    };
  });
}

onAct('col-list', () => showSub('New collections', renderCollections));
onAct('col-new', () => colEdit(null));
onAct('col-open', (el) => { S.colTab = 'designs'; showSub('Collection', () => renderCollection(el.dataset.id)); });
onAct('col-wants', () => showSub('"Trending now" — asked for', renderWants));
onAct('col-tab', (el) => { S.colTab = el.dataset.v; if (S.col) renderCollection(S.col.k.id); });
onAct('col-tell', (el) => colTell(el.dataset.id));
onAct('col-book', (el) => colBookFor(el.dataset.id));
onAct('col-more', (el) => {
  const k = S.col && S.col.k;
  if (!k) return;
  const ov = openModal('<h3 class="noi18n">' + esc(k.title) + '</h3><div style="display:flex;flex-direction:column;gap:10px">' +
    '<button class="btn btn-secondary" data-m="edit">✏️ Change it</button>' +
    (colOpen(k) ? '<button class="btn btn-secondary" data-m="close">⏹ Close the booking now</button>' : '') +
    '<button class="btn btn-secondary" data-m="off">' + esc(k.active ? 'Take it off the shops\' pages' : 'Show it on the shops\' pages again') + '</button>' +
    '<button class="btn btn-ghost" data-m="no">Cancel</button></div>');
  ov.querySelector('[data-m=no]').onclick = closeModal;
  ov.querySelector('[data-m=edit]').onclick = () => { closeModal(); colEdit(k.id); };
  const cl = ov.querySelector('[data-m=close]');
  if (cl) cl.onclick = async () => {
    const r = await db.from('collections').update({ book_till: todayStr(-1), launch_on: k.launch_on && k.launch_on < todayStr(-1) ? todayStr(-1) : k.launch_on }).eq('id', k.id);
    closeModal(); if (r.error) toast('Could not save — try again.', 'err'); else { toast('Booking closed ✓', 'ok'); renderCollection(k.id); }
  };
  ov.querySelector('[data-m=off]').onclick = async () => {
    const r = await db.from('collections').update({ active: !k.active }).eq('id', k.id);
    closeModal(); if (r.error) toast('Could not save — try again.', 'err'); else { toast('Saved ✓', 'ok'); renderCollection(k.id); }
  };
});
onAct('cf-pur', (el) => {
  const F = S.colF; if (!F) return;
  const v = el.dataset.v, i = F.purities.indexOf(v);
  if (i > -1) F.purities.splice(i, 1); else F.purities.push(v);
  el.classList.toggle('on', i === -1);
});
onAct('cf-add', () => pickImage(async (file) => {
  const p = await photoFromFile(file, 'Design photo');   // the crop screen; null = cancelled
  if (!p || !S.colF) return;
  S.colF.items.push({ blob: p.blob, url: URL.createObjectURL(p.blob), design_no: '', category: '', approx_wt: '' });
  renderColForm();
}, true));
onAct('cf-del', (el) => {
  const F = S.colF; if (!F) return;
  const it = F.items.splice(+el.dataset.i, 1)[0];
  if (it && it.id) F.removed.push(it);
  renderColForm();
});
onAct('cf-save', (el) => colSave(el));
onAct('pb-order', (el) => pbOrder(el.dataset.id));
onAct('pb-set', async (el) => {
  const p = pbFind(el.dataset.id);
  if (!p) return;
  const { error } = await db.from('prebooks').update({ status: el.dataset.s, handled_by: S.me.id }).eq('id', p.id);
  if (error) { toast('Could not save — try again.', 'err'); return; }
  if (S.col && p.collection_id === S.col.k.id) renderCollection(S.col.k.id); else renderWants();
});
onAct('pb-wa', (el) => {
  const p = pbFind(el.dataset.id);
  if (!p || !p.clients || !p.clients.mobile) return;
  openWa(p.clients.mobile, 'Namaste 🙏\nThank you for your booking' + (S.col && p.collection_id === S.col.k.id ? ' — ' + S.col.k.title : '') + '. ' + '\n— ' + bizName());
});
