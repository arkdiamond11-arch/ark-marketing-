/* ============================================================
   PRICES ON THE SHOWROOM LINKS (v37, database update 25)
   · Your price list (the owner): making ₹ per g, wastage %, diamonds
     ₹ per ct, colour stones ₹ per ct, GST %. It stays with you — the
     shop's customer sees only the final price.
   · For each shop's link: prices on or off, the shop's own margin, and
     the old gold calculator with its "less %". The shop can set them
     on its own page too.
   ============================================================ */
'use strict';

function priceList() { const p = appOpts().price; return p && typeof p === 'object' ? p : {}; }
function priceListSet() { return num(priceList().making) > 0; }

/* in the showroom box of a shop */
function showroomPriceFields(s) {
  if (!x25()) return '';
  s = s || {};
  return '<label class="sw-row"><span class="sw-t"><b>Prices for its customers</b><span>' + esc(priceListSet() ? 'Your price list + the shop\'s margin + GST, at today\'s rate' : 'Set your price list first (Showroom links)') + '</span></span>' +
    '<input type="checkbox" class="sw" id="sr-price"' + (s.show_price ? ' checked' : '') + '></label>' +
    '<div class="field"><label>The shop\'s margin (%)</label><input type="text" inputmode="decimal" id="sr-margin" value="' + esc(s.margin_pct != null ? String(num(s.margin_pct)) : '0') + '"></div>' +
    '<label class="sw-row"><span class="sw-t"><b>Old gold calculator</b><span>Its customers see what their old gold is worth today</span></span>' +
    '<input type="checkbox" class="sw" id="sr-og"' + (s.old_gold ? ' checked' : '') + '></label>' +
    '<div class="field"><label>Less on old gold (%)</label><input type="text" inputmode="decimal" id="sr-less" value="' + esc(s.old_less != null ? String(num(s.old_less)) : '0') + '"></div>';
}
function showroomPriceRow() {
  if (!x25() || !$('#sr-price')) return {};
  const m = num($('#sr-margin').value), l = num($('#sr-less').value);
  return { show_price: $('#sr-price').checked, margin_pct: Math.min(300, Math.max(0, m)), old_gold: $('#sr-og').checked, old_less: Math.min(50, Math.max(0, l)) };
}

/* on the Showroom links screen */
function priceListCard() {
  if (!x25()) return '';
  const p = priceList(), on = priceListSet();
  return '<div class="card pl-card"><div><b>💰 ' + esc('Your price list for the showroom links') + '</b><div class="rc-sub">' +
    esc(on ? ['Making ' + rsWhole(p.making) + '/g', num(p.wastage) ? 'wastage ' + num(p.wastage) + '%' : '', num(p.dia) ? 'diamonds ' + rsWhole(p.dia) + '/ct' : '', num(p.cs) ? 'stones ' + rsWhole(p.cs) + '/ct' : '', 'GST ' + (p.gst != null && p.gst !== '' ? num(p.gst) : 3) + '%'].filter(Boolean).join(' · ')
      : 'Not set — the shops\' customers see no prices') + '</div></div>' +
    (isOwner() ? '<button class="btn btn-small btn-secondary" data-action="pl-edit">' + esc(on ? 'Change' : 'Set it') + '</button>' : '') + '</div>';
}
async function priceListModal() {
  if (!isOwner()) return;
  const p = priceList();
  let last = null;
  if (!priceListSet() && typeof lastBillRates === 'function') { try { last = await lastBillRates(); } catch (e) { last = null; } }
  const v = (k, lk) => esc(p[k] != null && p[k] !== '' ? String(p[k]) : last && last[lk] != null ? String(num(last[lk])) : '');
  const ov = openModal('<h3>Your price list</h3><p class="hint">For the prices on the showroom links: (gold + making + stones) + the shop\'s margin + GST, at today\'s rate. The customer sees only the final price.</p>' +
    '<div class="o-2col"><div class="field"><label>Making (₹ per g, net)</label><input type="text" inputmode="decimal" id="pl-making" value="' + v('making', 'labour_rate') + '" placeholder="e.g. 650"></div>' +
    '<div class="field"><label>Wastage (%)</label><input type="text" inputmode="decimal" id="pl-wastage" value="' + v('wastage', 'wastage_pct') + '" placeholder="0"></div></div>' +
    '<div class="o-2col"><div class="field"><label>Diamonds (₹ per ct)</label><input type="text" inputmode="decimal" id="pl-dia" value="' + v('dia', 'dia_rate') + '"></div>' +
    '<div class="field"><label>Colour stones (₹ per ct)</label><input type="text" inputmode="decimal" id="pl-cs" value="' + v('cs', 'cs_rate') + '"></div></div>' +
    '<div class="field"><label>GST (%)</label><input type="text" inputmode="decimal" id="pl-gst" value="' + esc(p.gst != null && p.gst !== '' ? String(p.gst) : '3') + '"></div>' +
    '<p class="hint">A piece with diamonds or stones shows no price till their rate is here.</p>' +
    '<div class="modal-actions"><button class="btn btn-secondary" data-m="no">Cancel</button><button class="btn btn-primary" data-m="yes">Save</button></div>');
  ov.querySelector('[data-m=no]').onclick = closeModal;
  ov.querySelector('[data-m=yes]').onclick = async (e) => {
    const f = (id) => { const x = String($('#' + id).value || '').replace(/[^\d.]/g, ''); return /^\d{1,9}(\.\d{1,4})?$/.test(x) ? x : ''; };
    const making = f('pl-making');
    if (!(num(making) > 0)) { toast('Write the making for 1 g.', 'err'); return; }
    e.target.disabled = true;
    const { data: b } = await db.from('business_settings').select('app_options').eq('id', 1).maybeSingle();
    const opts = Object.assign({}, (b && b.app_options) || {});
    opts.price = { making, wastage: f('pl-wastage'), dia: f('pl-dia'), cs: f('pl-cs'), gst: f('pl-gst') || '3' };
    const { error } = await db.from('business_settings').update({ app_options: opts }).eq('id', 1);
    if (error) { e.target.disabled = false; toast('Could not save — try again.', 'err'); return; }
    if (S.biz) S.biz.app_options = opts;
    closeModal(); toast('Saved ✓', 'ok');
    if ($('#content') && $('#content').querySelector('[data-action="sr-new"]')) renderShowrooms();
  };
}
onAct('pl-edit', () => priceListModal());
