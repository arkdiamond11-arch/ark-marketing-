/* ============================================================
   THE SHOP'S OWN PAGE — new collections and "Trending now"
   (v38, database update 26), used by shop.html:
   · a new collection: the designs, the launch and "book till" dates —
     the shop books how many of each, the purity, the size
   · "Trending now": the designs most shops bought this month (no shop
     names) — "I want this"
   No login: everything goes through the shop's own link.
   ============================================================ */
(function () {
  'use strict';
  var T = {
    hi: {
      'New collection': 'नया कलेक्शन', 'Launch': 'लॉन्च', 'Book till': 'बुकिंग', 'Booking closed': 'बुकिंग बंद', 'Size': 'साइज़',
      'A note (optional)': 'नोट (अगर चाहें)', 'Send my booking': 'मेरी बुकिंग भेजें', 'Change my booking': 'मेरी बुकिंग बदलें',
      'Booked ✓': 'बुक हो गया ✓', 'pieces': 'पीस', 'piece': 'पीस', 'Your booking is with us — we will call you.': 'आपकी बुकिंग हमें मिल गई — हम आपको फ़ोन करेंगे।',
      'Your order is made — it is in work.': 'आपका ऑर्डर बन गया — काम चल रहा है।', 'Choose how many of at least one design.': 'कम से कम एक डिज़ाइन के कितने चाहिए, चुनें।',
      'Trending now': 'अभी ट्रेंड में', 'What shops are buying this month': 'इस महीने दुकानें क्या ख़रीद रही हैं', 'Bought by': 'ख़रीदा', 'shops': 'दुकानों ने',
      'In stock': 'स्टॉक में है', 'I want this': 'मुझे यह चाहिए', 'Asked': 'माँगा', 'Send': 'भेजें', 'Remove': 'हटाएँ', 'Cancel': 'रद्द करें', 'How many': 'कितने',
      'Sent ✓ — we will call you.': 'भेज दिया ✓ — हम आपको फ़ोन करेंगे।', 'Could not send — check the internet and try again.': 'भेजा नहीं जा सका — इंटरनेट देखें और फिर से कोशिश करें।',
      'Ring': 'अंगूठी', 'Necklace': 'हार', 'Earrings': 'बालियाँ', 'Bangles': 'चूड़ियाँ', 'Pendant': 'पेंडेंट', 'Chain': 'चेन', 'Design': 'डिज़ाइन', 'about': 'लगभग'
    },
    gu: {
      'New collection': 'નવું કલેક્શન', 'Launch': 'લોન્ચ', 'Book till': 'બુકિંગ', 'Booking closed': 'બુકિંગ બંધ', 'Size': 'સાઇઝ',
      'A note (optional)': 'નોંધ (જો જોઈએ તો)', 'Send my booking': 'મારું બુકિંગ મોકલો', 'Change my booking': 'મારું બુકિંગ બદલો',
      'Booked ✓': 'બુક થઈ ગયું ✓', 'pieces': 'પીસ', 'piece': 'પીસ', 'Your booking is with us — we will call you.': 'તમારું બુકિંગ અમને મળી ગયું — અમે તમને ફોન કરીશું.',
      'Your order is made — it is in work.': 'તમારો ઓર્ડર બની ગયો — કામ ચાલુ છે.', 'Choose how many of at least one design.': 'ઓછામાં ઓછી એક ડિઝાઇનના કેટલા જોઈએ, પસંદ કરો.',
      'Trending now': 'હમણાં ટ્રેન્ડમાં', 'What shops are buying this month': 'આ મહિને દુકાનો શું ખરીદે છે', 'Bought by': 'ખરીદ્યું', 'shops': 'દુકાનોએ',
      'In stock': 'સ્ટોકમાં છે', 'I want this': 'મારે આ જોઈએ', 'Asked': 'માંગ્યું', 'Send': 'મોકલો', 'Remove': 'કાઢો', 'Cancel': 'રદ કરો', 'How many': 'કેટલા',
      'Sent ✓ — we will call you.': 'મોકલી દીધું ✓ — અમે તમને ફોન કરીશું.', 'Could not send — check the internet and try again.': 'મોકલી ન શકાયું — ઇન્ટરનેટ તપાસો અને ફરી પ્રયત્ન કરો.',
      'Ring': 'વીંટી', 'Necklace': 'હાર', 'Earrings': 'બુટ્ટી', 'Bangles': 'બંગડી', 'Pendant': 'પેન્ડન્ટ', 'Chain': 'ચેન', 'Design': 'ડિઝાઇન', 'about': 'આશરે'
    }
  };
  var CSS = '.cl{border:2px solid #7c3aed33;background:linear-gradient(180deg,#f5f0ff,#fff)}.cl .cl-h{display:flex;justify-content:space-between;gap:8px;align-items:baseline}' +
    '.cl .cl-h b{font-size:16px}.cl .cl-h span{color:#6d28d9;font-weight:750;font-size:13px;white-space:nowrap}.cl .cl-sub{color:var(--muted);font-size:13px;margin:2px 0 10px}' +
    '.cl-its{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}@media(min-width:560px){.cl-its{grid-template-columns:repeat(3,minmax(0,1fr))}}' +
    '.cl-it{background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(40,20,30,.1);font-size:12.5px;min-width:0}.cl-it img{width:100%;aspect-ratio:1;object-fit:cover;display:block;background:#f1ede7}' +
    '.cl-it .in{padding:6px 8px 8px}.cl-it b{display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.cl-it span.m{display:block;color:var(--muted)}' +
    '.cl-q{display:flex;align-items:center;gap:6px;margin-top:6px}.cl-q button{width:32px;height:32px;border-radius:9px;border:1.5px solid var(--line);background:#fff;font:inherit;font-size:18px;font-weight:700;cursor:pointer;flex:none}' +
    '.cl-q input{width:100%;min-width:0;text-align:center;font:inherit;font-weight:800;padding:6px 2px;border:1.5px solid var(--line);border-radius:9px}' +
    '.cl-pu{display:flex;gap:4px;flex-wrap:wrap;margin-top:6px}.cl-pu button{border:1.5px solid var(--line);background:#fff;border-radius:999px;padding:3px 9px;font:inherit;font-size:12px;cursor:pointer}' +
    '.cl-pu button.on{background:#6d28d9;border-color:#6d28d9;color:#fff}.cl-it input.sz{width:100%;box-sizing:border-box;margin-top:6px;font:inherit;padding:6px 8px;border:1.5px solid var(--line);border-radius:9px}' +
    '.cl-it.on{outline:2.5px solid #6d28d9}.cl textarea{width:100%;box-sizing:border-box;margin-top:10px;font:inherit;padding:8px 10px;border:1.5px solid var(--line);border-radius:10px;min-height:44px}' +
    '.cl .send,.tr .send{width:100%;margin-top:8px;padding:11px;border-radius:11px;border:0;background:#6d28d9;color:#fff;font:inherit;font-weight:800;cursor:pointer}' +
    '.cl-ok{color:var(--green,#1a7f4e);font-weight:700;margin-top:8px}.cl-err{color:var(--red,#b3372f);font-weight:700;margin-top:8px}.cl-done{background:#e8f6ee;border-radius:10px;padding:8px 10px;margin-bottom:8px;font-weight:700;color:#1a7f4e}' +
    '.tr .tr-h b{font-size:16px}.tr .tr-h span{display:block;color:var(--muted);font-size:13px;margin:2px 0 10px}' +
    '.tr-its{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}@media(min-width:560px){.tr-its{grid-template-columns:repeat(3,minmax(0,1fr))}}' +
    '.tr-it{background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(40,20,30,.1);font-size:12.5px;min-width:0}.tr-it img{width:100%;aspect-ratio:1;object-fit:cover;display:block;background:#f1ede7}' +
    '.tr-it .in{padding:6px 8px 8px}.tr-it b{display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.tr-it span{display:block;color:var(--muted)}.tr-it .ok{color:var(--green,#1a7f4e);font-weight:700}' +
    '.tr-it button.want{width:100%;margin-top:6px;padding:8px 4px;border-radius:9px;border:0;background:#b45309;color:#fff;font:inherit;font-weight:800;cursor:pointer}.tr-it button.want.asked{background:var(--green,#1a7f4e)}' +
    '.tr-form{grid-column:1/-1;background:#fff8e6;border-radius:12px;padding:10px}.tr-form .row2{display:flex;gap:8px}.tr-form input{min-width:0;flex:1;font:inherit;padding:8px 10px;border:1.5px solid var(--line);border-radius:10px}' +
    '.tr-form .acts{display:flex;gap:8px;margin-top:8px}.tr-form .acts button{flex:1;padding:10px;border-radius:10px;border:1.5px solid var(--line);background:#fff;font:inherit;font-weight:750;cursor:pointer}.tr-form .acts button.go{background:#b45309;border-color:#b45309;color:#fff}';
  var st = { col: {}, msg: {}, urls: {}, want: null };
  function M(lang) { return function (s) { return (T[lang] && T[lang][s]) || s; }; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function kt(p) { var n = Number(p); if (!n) return ''; var m = { 99.9: '24K', 99.5: '24K', 91.6: '22K', 91.7: '22K', 75: '18K', 58.5: '14K', 58.3: '14K', 92.5: '925' }; return m[n] || (n + '%'); }
  var MON = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    hi: ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'],
    gu: ['જાન્યુ', 'ફેબ્રુ', 'માર્ચ', 'એપ્રિ', 'મે', 'જૂન', 'જુલા', 'ઑગ', 'સપ્ટે', 'ઑક્ટો', 'નવે', 'ડિસે'] };
  function day(iso, lang) { if (!iso) return ''; var d = new Date(String(iso).slice(0, 10) + 'T00:00:00'); return d.getDate() + ' ' + (MON[lang] || MON.en)[d.getMonth()]; }
  function css() { if (!document.getElementById('sc-css')) { var s = document.createElement('style'); s.id = 'sc-css'; s.textContent = CSS; document.head.appendChild(s); } }
  function pubUrl(db, path) { try { return db.storage.from('promo').getPublicUrl(path).data.publicUrl; } catch (e) { return ''; } }

  /* the shop's booking for a collection: what it has chosen on this page (kept while the page redraws) */
  function state(k) {
    if (!st.col[k.id]) {
      var s = { q: {}, p: {}, z: {}, note: (k.mine && k.mine.note) || '' };
      if (k.mine && (k.mine.status === 'new' || k.mine.status === 'seen')) (k.mine.items || []).forEach(function (x) { s.q[x.item] = x.qty; s.p[x.item] = x.purity; s.z[x.item] = x.size || ''; });
      st.col[k.id] = s;
    }
    return st.col[k.id];
  }
  function collections(d, lang, db) {
    if (!('collections' in d) || !(d.collections || []).length || !db) return '';
    css();
    var t = M(lang);
    return d.collections.map(function (k) {
      var s = state(k), mine = k.mine, ordered = mine && mine.status === 'ordered', multi = (k.purities || []).length > 1;
      var total = 0; Object.keys(s.q).forEach(function (i) { total += Number(s.q[i]) || 0; });
      return '<div class="card cl" data-cl="' + esc(k.id) + '"><div class="cl-h"><b>🆕 ' + esc(k.title) + '</b>' + (k.launch_on ? '<span>' + esc(t('Launch') + ' ' + day(k.launch_on, lang)) + '</span>' : '') + '</div>' +
        '<div class="cl-sub">' + esc([t('New collection'), k.note || '', k.open ? (k.book_till ? t('Book till') + ' ' + day(k.book_till, lang) : '') : t('Booking closed')].filter(Boolean).join(' · ')) + '</div>' +
        (ordered ? '<div class="cl-done">✓ ' + esc(t('Your order is made — it is in work.')) + '</div>' : '') +
        '<div class="cl-its">' + (k.items || []).map(function (it, i) {
          var q = Number(s.q[it.id]) || 0, pu = s.p[it.id] || k.purities[0];
          return '<div class="cl-it' + (q ? ' on' : '') + '"><img src="' + esc(pubUrl(db, it.photo)) + '" alt="" loading="lazy"><div class="in"><b>' + esc([t(it.category || ''), it.design_no].filter(Boolean).join(' · ') || t('Design') + ' ' + (i + 1)) + '</b>' +
            '<span class="m">' + esc([it.wt != null ? t('about') + ' ' + Number(it.wt) + ' g' : '', it.note || ''].filter(Boolean).join(' · ')) + '</span>' +
            (k.open ? '<div class="cl-q"><button type="button" data-cl-m="' + esc(it.id) + '" aria-label="−">−</button><input inputmode="numeric" data-cl-q="' + esc(it.id) + '" value="' + (q || '') + '" placeholder="0">' +
              '<button type="button" data-cl-p="' + esc(it.id) + '" aria-label="+">+</button></div>' +
              (multi ? '<div class="cl-pu">' + k.purities.map(function (p) { return '<button type="button" class="' + (p === pu ? 'on' : '') + '" data-cl-pu="' + esc(it.id) + '" data-v="' + esc(p) + '">' + esc(p) + '</button>'; }).join('') + '</div>' : '') +
              '<input class="sz" data-cl-z="' + esc(it.id) + '" maxlength="40" placeholder="' + esc(t('Size')) + '" value="' + esc(s.z[it.id] || '') + '">'
              : (q ? '<span class="m"><b>× ' + q + '</b> ' + esc((multi ? pu + ' ' : '') + (s.z[it.id] ? t('Size') + ' ' + s.z[it.id] : '')) + '</span>' : '')) +
            '</div></div>';
        }).join('') + '</div>' +
        (k.open ? '<textarea data-cl-n="' + esc(k.id) + '" maxlength="500" placeholder="' + esc(t('A note (optional)')) + '">' + esc(s.note) + '</textarea>' +
          '<button class="send" data-cl-send="' + esc(k.id) + '">' + esc((mine && (mine.status === 'new' || mine.status === 'seen') ? t('Change my booking') : t('Send my booking')) + (total ? ' — ' + total + ' ' + t(total === 1 ? 'piece' : 'pieces') : '')) + '</button>' : '') +
        (st.msg[k.id] ? '<div class="' + (st.msg[k.id].ok ? 'cl-ok' : 'cl-err') + '">' + esc(t(st.msg[k.id].text)) + '</div>' : '') + '</div>';
    }).join('');
  }

  /* "Trending now" */
  function wantsOf(d) { var m = {}; ((d.wants && d.wants.items) || []).forEach(function (x) { m[x.cat] = x; }); return m; }
  function trending(d, lang) {
    if (!(d.trending || []).length || d.trending.length < 2) return '';
    css();
    var t = M(lang), asked = wantsOf(d);
    var h = '<div class="card tr"><div class="tr-h"><b>🔥 ' + esc(t('Trending now')) + '</b><span>' + esc(t('What shops are buying this month')) + '</span></div><div class="tr-its">';
    d.trending.forEach(function (x) {
      var a = asked[x.cat];
      h += '<div class="tr-it"><img data-sc-ph="' + esc(x.photo || '') + '" alt=""' + (st.urls[x.photo] ? ' src="' + esc(st.urls[x.photo]) + '"' : '') + '>' +
        '<div class="in"><b>' + esc([t(x.category || ''), x.design_no].filter(Boolean).join(' · ')) + '</b>' +
        '<span>' + esc(t('Bought by') + ' ' + x.shops + ' ' + t('shops') + (x.wt != null ? ' · ~' + Number(x.wt) + ' g' : '') + (kt(x.purity) ? ' · ' + kt(x.purity) : '')) + '</span>' +
        (x.in_stock ? '<span class="ok">' + esc(t('In stock')) + '</span>' : '') +
        '<button class="want' + (a ? ' asked' : '') + '" data-tr-want="' + esc(x.cat) + '">' + esc(a ? '✓ ' + t('Asked') + ' · ' + a.qty : t('I want this')) + '</button></div></div>';
      if (st.want === x.cat) {
        h += '<div class="tr-form"><div class="row2"><input inputmode="numeric" data-tr-q value="' + esc(a ? a.qty : 1) + '" aria-label="' + esc(t('How many')) + '" placeholder="' + esc(t('How many')) + '">' +
          '<input data-tr-z maxlength="40" value="' + esc((a && a.size) || '') + '" placeholder="' + esc(t('Size')) + '"></div>' +
          '<div class="acts">' + (a ? '<button data-tr-del="' + esc(x.cat) + '">' + esc(t('Remove')) + '</button>' : '<button data-tr-x="1">' + esc(t('Cancel')) + '</button>') +
          '<button class="go" data-tr-send="' + esc(x.cat) + '">' + esc(t('Send')) + '</button></div></div>';
      }
    });
    h += '</div>' + (st.msg.tr ? '<div class="' + (st.msg.tr.ok ? 'cl-ok' : 'cl-err') + '">' + esc(t(st.msg.tr.text)) + '</div>' : '') + '</div>';
    return h;
  }

  function wire(root, ctx) {
    var db = ctx.db, token = ctx.token, d = ctx.data;
    function again() { ctx.redraw(); }
    function reload() {
      return db.rpc('shop_page', { p_token: token }).then(function (r) { if (!r.error && r.data) { Object.keys(r.data).forEach(function (k) { d[k] = r.data[k]; }); } again(); });
    }
    var find = function (id) { return (d.collections || []).filter(function (k) { return k.id === id; })[0]; };
    function owner(el) { var x = el.closest('[data-cl]'); return x ? find(x.dataset.cl) : null; }
    function setQ(k, id, q) { var s = state(k); q = Math.max(0, Math.min(999, Math.round(Number(q) || 0))); if (q) s.q[id] = q; else delete s.q[id]; }
    root.querySelectorAll('[data-cl-m],[data-cl-p]').forEach(function (b) {
      b.onclick = function () {
        var k = owner(b); if (!k) return;
        var id = b.dataset.clM || b.dataset.clP, s = state(k);
        setQ(k, id, (Number(s.q[id]) || 0) + (b.dataset.clM ? -1 : 1)); st.msg[k.id] = null; again();
      };
    });
    root.querySelectorAll('[data-cl-q]').forEach(function (inp) { inp.onchange = function () { var k = owner(inp); if (k) { setQ(k, inp.dataset.clQ, inp.value); again(); } }; });
    root.querySelectorAll('[data-cl-pu]').forEach(function (b) { b.onclick = function () { var k = owner(b); if (k) { state(k).p[b.dataset.clPu] = b.dataset.v; again(); } }; });
    root.querySelectorAll('[data-cl-z]').forEach(function (inp) { inp.oninput = function () { var k = owner(inp); if (k) state(k).z[inp.dataset.clZ] = inp.value; }; });
    root.querySelectorAll('[data-cl-n]').forEach(function (inp) { inp.oninput = function () { var k = find(inp.dataset.clN); if (k) state(k).note = inp.value; }; });
    root.querySelectorAll('[data-cl-send]').forEach(function (b) {
      b.onclick = function () {
        var k = find(b.dataset.clSend); if (!k) return;
        var s = state(k), items = [];
        (k.items || []).forEach(function (it) { var q = Number(s.q[it.id]) || 0; if (q) items.push({ item: it.id, qty: q, purity: s.p[it.id] || k.purities[0], size: String(s.z[it.id] || '').trim() || null }); });
        var had = k.mine && (k.mine.status === 'new' || k.mine.status === 'seen');
        if (!items.length && !had) { st.msg[k.id] = { text: 'Choose how many of at least one design.' }; again(); return; }
        b.disabled = true;
        db.rpc('shop_prebook', { p_token: token, p_collection: k.id, p_items: items, p_note: String(s.note || '').trim() || null }).then(function (r) {
          if (r.error) { st.msg[k.id] = { text: String(r.error.message || '').replace(/\.$/, '') || 'Could not send — check the internet and try again.' }; b.disabled = false; again(); return; }
          st.msg[k.id] = { ok: true, text: items.length ? 'Your booking is with us — we will call you.' : 'Booked ✓' };
          delete st.col[k.id]; reload();
        }, function () { st.msg[k.id] = { text: 'Could not send — check the internet and try again.' }; b.disabled = false; again(); });
      };
    });
    /* "Trending now": I want this */
    function sendWants(list, ok) {
      db.rpc('shop_prebook', { p_token: token, p_collection: null, p_items: list, p_note: null }).then(function (r) {
        if (r.error) { st.msg.tr = { text: String(r.error.message || '').replace(/\.$/, '') || 'Could not send — check the internet and try again.' }; again(); return; }
        st.want = null; st.msg.tr = ok ? { ok: true, text: 'Sent ✓ — we will call you.' } : null; reload();
      }, function () { st.msg.tr = { text: 'Could not send — check the internet and try again.' }; again(); });
    }
    function current() { return ((d.wants && d.wants.items) || []).map(function (x) { return { cat: x.cat, qty: x.qty, size: x.size || null }; }); }
    root.querySelectorAll('[data-tr-want]').forEach(function (b) { b.onclick = function () { st.want = st.want === b.dataset.trWant ? null : b.dataset.trWant; st.msg.tr = null; again(); }; });
    var x = root.querySelector('[data-tr-x]');
    if (x) x.onclick = function () { st.want = null; again(); };
    var del = root.querySelector('[data-tr-del]');
    if (del) del.onclick = function () { sendWants(current().filter(function (w) { return w.cat !== del.dataset.trDel; }), false); };
    var go = root.querySelector('[data-tr-send]');
    if (go) go.onclick = function () {
      var q = Math.round(Number((root.querySelector('[data-tr-q]') || {}).value) || 0), z = String((root.querySelector('[data-tr-z]') || {}).value || '').trim();
      if (!(q >= 1 && q <= 999)) { st.msg.tr = { text: 'Choose how many of at least one design.' }; again(); return; }
      go.disabled = true;
      var list = current().filter(function (w) { return w.cat !== go.dataset.trSend; });
      list.push({ cat: go.dataset.trSend, qty: q, size: z || null });
      sendWants(list, true);
    };
    /* the trending photos (the stock photos) */
    var need = [];
    root.querySelectorAll('img[data-sc-ph]').forEach(function (im) { var p = im.dataset.scPh; if (p && !st.urls[p] && need.indexOf(p) === -1) need.push(p); });
    if (need.length) db.storage.from('catalogue').createSignedUrls(need, 3600).then(function (r) {
      (r.data || []).forEach(function (y) { if (y && y.signedUrl) st.urls[y.path] = y.signedUrl; });
      root.querySelectorAll('img[data-sc-ph]').forEach(function (im) { var u = st.urls[im.dataset.scPh]; if (u) im.src = u; });
    }, function () {});
  }
  window.ShopCol = { collections: collections, trending: trending, wire: wire };
})();
