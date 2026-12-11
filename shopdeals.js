/* ============================================================
   THE SHOP'S OWN PAGE — flash deals and the showroom's prices
   (v37, database update 25), used by shop.html:
   · flash deals: pieces at less making till a time — "I'll take it"
     (first come; the piece is kept for the shop)
   · its showroom link: today's prices for its customers (our price +
     its own margin + GST), and the old gold calculator
   No login: everything goes through the shop's own link.
   ============================================================ */
(function () {
  'use strict';
  var T = {
    hi: {
      'off making': 'मेकिंग पर छूट', 'ends in': 'खत्म होने में', 'h': 'घं', 'min': 'मि', 'days': 'दिन', "I'll take it": 'मैं लूँगा', 'Taken': 'ले लिया गया',
      'Kept for you till': 'आपके लिए रखा है —', 'Sorry — another shop took it first': 'माफ़ कीजिए — दूसरी दुकान ने पहले ले लिया',
      'This deal has ended': 'यह डील खत्म हो गई', 'The first shop to tap gets the piece.': 'जो दुकान पहले टैप करे, पीस उसका।', 'Making': 'मेकिंग',
      'Prices on your showroom link': 'आपके शोरूम लिंक पर दाम', "Your customers see today's price of each piece — our price, your margin and GST.": 'आपके ग्राहक हर पीस का आज का दाम देखते हैं — हमारा दाम, आपका मार्जिन और GST।',
      'Show prices': 'दाम दिखाएँ', 'Your margin (%)': 'आपका मार्जिन (%)', 'Old gold calculator': 'पुराने सोने का कैलकुलेटर',
      'Your customers work out what their old gold is worth.': 'आपके ग्राहक देख सकते हैं कि उनका पुराना सोना कितने का है।', 'Less on old gold (%)': 'पुराने सोने पर कटौती (%)',
      'Save': 'सेव करें', 'Saved ✓': 'सेव हो गया ✓', 'Prices show once we set our price list — ask us.': 'हमारी प्राइस लिस्ट लगते ही दाम दिखेंगे — हमसे पूछें।',
      'Could not send — check the internet and try again.': 'भेजा नहीं जा सका — इंटरनेट देखें और फिर से कोशिश करें।', 'Ring': 'अंगूठी', 'Necklace': 'हार', 'Earrings': 'बालियाँ', 'Bangles': 'चूड़ियाँ', 'Pendant': 'पेंडेंट', 'Chain': 'चेन'
    },
    gu: {
      'off making': 'મેકિંગ પર છૂટ', 'ends in': 'પૂરું થવામાં', 'h': 'કલાક', 'min': 'મિ', 'days': 'દિવસ', "I'll take it": 'હું લઈશ', 'Taken': 'લેવાઈ ગયું',
      'Kept for you till': 'તમારા માટે રાખ્યું છે —', 'Sorry — another shop took it first': 'માફ કરશો — બીજી દુકાને પહેલાં લઈ લીધું',
      'This deal has ended': 'આ ડીલ પૂરી થઈ ગઈ', 'The first shop to tap gets the piece.': 'જે દુકાન પહેલાં ટેપ કરે, પીસ તેનો.', 'Making': 'મેકિંગ',
      'Prices on your showroom link': 'તમારી શોરૂમ લિંક પર ભાવ', "Your customers see today's price of each piece — our price, your margin and GST.": 'તમારા ગ્રાહકો દરેક પીસનો આજનો ભાવ જુએ છે — અમારો ભાવ, તમારું માર્જિન અને GST.',
      'Show prices': 'ભાવ બતાવો', 'Your margin (%)': 'તમારું માર્જિન (%)', 'Old gold calculator': 'જૂના સોનાનું કેલ્ક્યુલેટર',
      'Your customers work out what their old gold is worth.': 'તમારા ગ્રાહકો જોઈ શકે છે કે તેમનું જૂનું સોનું કેટલાનું છે.', 'Less on old gold (%)': 'જૂના સોના પર કપાત (%)',
      'Save': 'સેવ કરો', 'Saved ✓': 'સેવ થઈ ગયું ✓', 'Prices show once we set our price list — ask us.': 'અમારી પ્રાઇસ લિસ્ટ મુકાતાં જ ભાવ દેખાશે — અમને પૂછો.',
      'Could not send — check the internet and try again.': 'મોકલી ન શકાયું — ઇન્ટરનેટ તપાસો અને ફરી પ્રયત્ન કરો.', 'Ring': 'વીંટી', 'Necklace': 'હાર', 'Earrings': 'બુટ્ટી', 'Bangles': 'બંગડી', 'Pendant': 'પેન્ડન્ટ', 'Chain': 'ચેન'
    }
  };
  var CSS = '.fd{border:2px solid #e8b33f;background:linear-gradient(180deg,#fff8e6,#fff)}.fd .fd-h{display:flex;justify-content:space-between;gap:8px;align-items:baseline}' +
    '.fd .fd-h b{font-size:16px}.fd .fd-end{color:#b45309;font-weight:750;font-size:13px;white-space:nowrap}.fd .fd-sub{color:var(--muted);font-size:13px;margin:2px 0 10px}' +
    '.fd-pcs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}@media(min-width:560px){.fd-pcs{grid-template-columns:repeat(3,minmax(0,1fr))}}' +
    '.fd-pc{background:#fff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(40,20,30,.1);font-size:12.5px}.fd-pc img{width:100%;aspect-ratio:1;object-fit:cover;display:block;background:#f1ede7}' +
    '.fd-pc .in{padding:6px 8px 8px}.fd-pc b{display:block;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.fd-pc span{display:block;color:var(--muted)}' +
    '.fd-pc button{width:100%;margin-top:6px;padding:8px 4px;border-radius:9px;border:0;background:#b45309;color:#fff;font:inherit;font-weight:800;cursor:pointer}' +
    '.fd-pc.mine button{background:var(--green,#1a7f4e)}.fd-pc.gone{opacity:.55}.fd-pc.gone button{background:#9a949e}.fd-msg{margin-top:8px;font-weight:700;color:var(--red,#b3372f)}' +
    '.sr-set label.sw{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line)}.sr-set label.sw:first-of-type{border-top:0}' +
    '.sr-set .sw span{flex:1}.sr-set .sw small{display:block;color:var(--muted);font-size:12.5px}.sr-set input[type=checkbox]{width:22px;height:22px;accent-color:var(--maroon)}' +
    '.sr-set .num{display:flex;align-items:center;gap:8px;margin:2px 0 8px}.sr-set .num input{width:90px;font:inherit;padding:8px 10px;border:1.5px solid var(--line);border-radius:10px}' +
    '.sr-set .save{padding:9px 16px;border-radius:10px;border:0;background:var(--maroon);color:#fff;font:inherit;font-weight:750;cursor:pointer;margin-top:6px}' +
    '.sr-set .note{color:#9a6b00;font-size:13px;margin-top:6px}.sd-ok{color:var(--green,#1a7f4e);font-weight:700;margin-top:6px}';
  var st = { msg: {}, ok: '', err: '', urls: {} };
  function M(lang) { return function (s) { return (T[lang] && T[lang][s]) || s; }; }
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function gr(n) { return (Math.round(Number(n || 0) * 1000) / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 }) + ' g'; }
  function kt(p) { var n = Number(p); if (!n) return ''; var m = { 99.9: '24K', 91.6: '22K', 91.7: '22K', 75: '18K', 58.5: '14K', 58.3: '14K', 92.5: '925' }; return m[n] || (n + '%'); }
  var MON = { en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    hi: ['जन', 'फ़र', 'मार्च', 'अप्रै', 'मई', 'जून', 'जुला', 'अग', 'सित', 'अक्टू', 'नव', 'दिस'],
    gu: ['જાન્યુ', 'ફેબ્રુ', 'માર્ચ', 'એપ્રિ', 'મે', 'જૂન', 'જુલા', 'ઑગ', 'સપ્ટે', 'ઑક્ટો', 'નવે', 'ડિસે'] };
  function day(iso, lang) { if (!iso) return ''; var d = new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso); return d.getDate() + ' ' + (MON[lang] || MON.en)[d.getMonth()]; }
  function left(iso, lang) {
    var t = M(lang), ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return t('This deal has ended');
    var h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return t('ends in') + ' ' + (h >= 48 ? Math.round(h / 24) + ' ' + t('days') : (h ? h + ' ' + t('h') + ' ' : '') + m + ' ' + t('min'));
  }
  function css() { if (!document.getElementById('sd-css')) { var s = document.createElement('style'); s.id = 'sd-css'; s.textContent = CSS; document.head.appendChild(s); } }

  /* the flash deals, at the top of the page */
  function deals(d, lang) {
    if (!('deals' in d) || !(d.deals || []).length) return '';
    css();
    var t = M(lang);
    return d.deals.map(function (x) {
      return '<div class="card fd"><div class="fd-h"><b>⚡ ' + esc(x.title) + '</b><span class="fd-end" data-sd-end="' + esc(x.ends) + '">' + esc(left(x.ends, lang)) + '</span></div>' +
        '<div class="fd-sub">' + esc(Number(x.off) + '% ' + t('off making') + ' · ' + t('The first shop to tap gets the piece.')) + (x.note ? '<br>' + esc(x.note) : '') + '</div>' +
        '<div class="fd-pcs">' + (x.items || []).map(function (p) {
          var mine = p.state === 'mine', gone = p.state === 'gone';
          return '<div class="fd-pc' + (mine ? ' mine' : gone ? ' gone' : '') + '"><img data-sd-ph="' + esc(p.photo || '') + '" alt=""' + (st.urls[p.photo] ? ' src="' + esc(st.urls[p.photo]) + '"' : '') + '>' +
            '<div class="in"><b>' + esc(t(p.category || '') + (p.tag ? ' · ' + p.tag : '')) + '</b><span>' + esc([p.metal === 'Silver' ? 'Silver' : kt(p.purity), p.net_wt != null ? gr(p.net_wt) : '', Number(p.dia_ct) ? Number(p.dia_ct) + ' ct' : ''].filter(Boolean).join(' · ')) + '</span>' +
            '<button data-sd-take="' + esc(p.id) + '"' + (gone || mine ? ' disabled' : '') + '>' + esc(mine ? '✓ ' + t('Kept for you till') + ' ' + day(p.till || (st.till && st.till[p.id]) || addDays(x.hold_days), lang) : gone ? t('Taken') : t("I'll take it")) + '</button>' +
            (st.msg[p.id] ? '<div class="fd-msg">' + esc(t(st.msg[p.id])) + '</div>' : '') + '</div></div>';
        }).join('') + '</div></div>';
    }).join('');
  }
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + (Number(n) || 3)); return d.toISOString().slice(0, 10); }

  /* its showroom link: prices for its customers, the old gold calculator */
  function showroom(d, lang) {
    var s = d.showroom_set;
    if (!s) return '';
    css();
    var t = M(lang);
    return '<div class="card sr-set"><label class="sw"><span><b>' + esc(t('Prices on your showroom link')) + '</b><small>' + esc(t("Your customers see today's price of each piece — our price, your margin and GST.")) + '</small></span>' +
      '<input type="checkbox" id="sd-pr"' + (s.price ? ' checked' : '') + '></label>' +
      '<div class="num"><span>' + esc(t('Your margin (%)')) + '</span><input id="sd-mg" inputmode="decimal" value="' + esc(Number(s.margin) || 0) + '"></div>' +
      (s.price && !s.list ? '<div class="note">' + esc(t('Prices show once we set our price list — ask us.')) + '</div>' : '') +
      '<label class="sw"><span><b>' + esc(t('Old gold calculator')) + '</b><small>' + esc(t('Your customers work out what their old gold is worth.')) + '</small></span>' +
      '<input type="checkbox" id="sd-og"' + (s.old_gold ? ' checked' : '') + '></label>' +
      '<div class="num"><span>' + esc(t('Less on old gold (%)')) + '</span><input id="sd-ls" inputmode="decimal" value="' + esc(Number(s.less) || 0) + '"></div>' +
      '<button class="save" data-sd-save="1">' + esc(t('Save')) + '</button>' + (st.ok ? '<div class="sd-ok">' + esc(t(st.ok)) + '</div>' : '') +
      (st.err ? '<div class="fd-msg">' + esc(t(st.err)) + '</div>' : '') + '</div>';
  }

  var timer = null;
  function wire(root, ctx) {
    var db = ctx.db, token = ctx.token, d = ctx.data;
    function again() { ctx.redraw(); }
    function reload() {
      return db.rpc('shop_page', { p_token: token }).then(function (r) { if (!r.error && r.data) { Object.keys(r.data).forEach(function (k) { d[k] = r.data[k]; }); } again(); });
    }
    root.querySelectorAll('[data-sd-take]').forEach(function (b) {
      b.onclick = function () {
        var id = b.dataset.sdTake;
        b.disabled = true; st.msg[id] = '';
        db.rpc('shop_deal_take', { p_token: token, p_item: id }).then(function (r) {
          if (r.error) { st.msg[id] = String(r.error.message || '').replace(/\.$/, '') || 'Could not send — check the internet and try again.'; reload(); return; }
          if (r.data && r.data.taken) st.msg[id] = 'Sorry — another shop took it first';
          if (r.data && r.data.till) { st.till = st.till || {}; st.till[id] = r.data.till; }
          reload();
        }, function () { st.msg[id] = 'Could not send — check the internet and try again.'; b.disabled = false; again(); });
      };
    });
    var save = root.querySelector('[data-sd-save]');
    if (save) save.onclick = function () {
      var v = function (id) { var el = root.querySelector('#' + id); return el ? el : {}; };
      var mg = Number(String(v('sd-mg').value || '0').replace(/[^\d.]/g, '')) || 0, ls = Number(String(v('sd-ls').value || '0').replace(/[^\d.]/g, '')) || 0;
      st.ok = ''; st.err = ''; save.disabled = true;
      db.rpc('shop_showroom_set', { p_token: token, p_show_price: !!v('sd-pr').checked, p_margin: mg, p_old_gold: !!v('sd-og').checked, p_old_less: ls }).then(function (r) {
        if (r.error) { st.err = String(r.error.message || '').replace(/\.$/, ''); again(); return; }
        st.ok = 'Saved ✓'; reload();
      }, function () { st.err = 'Could not send — check the internet and try again.'; again(); });
    };
    /* the deal photos */
    var need = [];
    root.querySelectorAll('img[data-sd-ph]').forEach(function (im) { var p = im.dataset.sdPh; if (p && !st.urls[p] && need.indexOf(p) === -1) need.push(p); });
    if (need.length) db.storage.from('catalogue').createSignedUrls(need, 3600).then(function (r) {
      (r.data || []).forEach(function (x) { if (x && x.signedUrl) st.urls[x.path] = x.signedUrl; });
      root.querySelectorAll('img[data-sd-ph]').forEach(function (im) { var u = st.urls[im.dataset.sdPh]; if (u) im.src = u; });
    }, function () {});
    /* the time left, every minute */
    if (timer) clearInterval(timer);
    if (root.querySelector('[data-sd-end]')) timer = setInterval(function () {
      var els = document.querySelectorAll('[data-sd-end]');
      if (!els.length) { clearInterval(timer); timer = null; return; }
      els.forEach(function (el) { el.textContent = left(el.dataset.sdEnd, ctx.lang); });
    }, 30000);
  }
  window.ShopDeals = { deals: deals, showroom: showroom, wire: wire };
})();
