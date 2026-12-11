/* ============================================================
   FIND BY PHOTO (v38, database update 26) — Stock / Design / Sales
   Every stock photo gets a small fingerprint, worked out on the phone:
   the piece's outline against the background, which way its lines run
   in each part of the picture, its colours, and a picture hash. A photo
   you take (or one a shop sent) is compared with all of them — the
   pieces that look most alike come first. A photo is fingerprinted when
   it is added; the older ones once, from this screen.
   ============================================================ */
'use strict';

const PS_V = 1;
function psOn() { return typeof x26 === 'function' && x26() && appOn('catalogue'); }

/* ---------------- the fingerprint (120 bytes) ---------------- */
const PS_COS = (() => { const t = []; for (let u = 0; u < 8; u++) { t[u] = new Float32Array(32); for (let x = 0; x < 32; x++) t[u][x] = Math.cos((2 * x + 1) * u * Math.PI / 64); } return t; })();
const PS_POP = (() => { const t = new Uint8Array(256); for (let i = 0; i < 256; i++) { let n = 0, v = i; while (v) { n += v & 1; v >>= 1; } t[i] = n; } return t; })();
function psCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function psB64(bytes) { let s = ''; for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function psUnB64(s) {
  const t = String(s).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '==='.slice((t.length + 3) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
/* src: a canvas or an image; flip: the mirror picture */
function psSig(src, w0, h0, flip) {
  const sc = Math.min(1, 192 / Math.max(w0, h0));
  const w = Math.max(16, Math.round(w0 * sc)), h = Math.max(16, Math.round(h0 * sc));
  const c1 = psCanvas(w, h), g1 = c1.getContext('2d', { willReadFrequently: true });
  g1.fillStyle = '#fff'; g1.fillRect(0, 0, w, h);
  if (flip) { g1.translate(w, 0); g1.scale(-1, 1); }
  g1.drawImage(src, 0, 0, w, h);
  const px = g1.getImageData(0, 0, w, h).data;
  // the background: a smooth plane fitted to the colours of the border (the light falls off across a photo)
  const bw = Math.max(1, Math.round(Math.min(w, h) * 0.04));
  const S0 = new Float64Array(6), SV = [new Float64Array(3), new Float64Array(3), new Float64Array(3)], bs = [];
  const take = (x, y) => {
    const i = (y * w + x) * 4, u = x / w, v = y / h;
    S0[0]++; S0[1] += u; S0[2] += v; S0[3] += u * u; S0[4] += u * v; S0[5] += v * v;
    for (let c = 0; c < 3; c++) { const val = px[i + c]; SV[c][0] += val; SV[c][1] += u * val; SV[c][2] += v * val; }
    bs.push(i, u, v);
  };
  for (let y = 0; y < h; y++) {
    if (y < bw || y >= h - bw) { for (let x = 0; x < w; x++) take(x, y); }
    else { for (let x = 0; x < bw; x++) take(x, y); for (let x = w - bw; x < w; x++) take(x, y); }
  }
  const M = [[S0[0], S0[1], S0[2]], [S0[1], S0[3], S0[4]], [S0[2], S0[4], S0[5]]];
  const det3 = (m) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det3(M);
  const coef = [0, 1, 2].map((c) => {
    if (Math.abs(D) < 1e-9) return [SV[c][0] / S0[0], 0, 0];
    const col = (k) => M.map((row, i) => row.map((x, j) => (j === k ? SV[c][i] : x)));
    return [det3(col(0)) / D, det3(col(1)) / D, det3(col(2)) / D];
  });
  const far = (i, u, v) => {   // how far a pixel is from the background there
    const dr = px[i] - (coef[0][0] + coef[0][1] * u + coef[0][2] * v), dg = px[i + 1] - (coef[1][0] + coef[1][1] * u + coef[1][2] * v),
      db2 = px[i + 2] - (coef[2][0] + coef[2][1] * u + coef[2][2] * v);
    return dr * dr + dg * dg + db2 * db2;
  };
  const res = [];
  for (let k = 0; k < bs.length; k += 3) res.push(far(bs[k], bs[k + 1], bs[k + 2]));
  res.sort((a, b) => a - b);
  const T = Math.min(90, Math.max(36, Math.sqrt(res[res.length >> 1]) * 2.5 + 30)), T2 = T * T;
  const bg = coef.map((k) => Math.max(0, Math.min(255, Math.round(k[0] + k[1] * 0.5 + k[2] * 0.5))));
  // the piece: what is far from the background
  const fg = new Uint8Array(w * h), rowN = new Int32Array(h), colN = new Int32Array(w);
  let n = 0, sx0 = 0, sy0 = 0, sxx = 0, syy = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (far((y * w + x) * 4, x / w, y / h) > T2) { fg[y * w + x] = 1; n++; rowN[y]++; colN[x]++; sx0 += x; sy0 += y; sxx += x * x; syy += y * y; }
  }
  const frac = n / (w * h), clear = frac > 0.01 && frac < 0.97;
  // two ways to frame it: its outer box, and its middle and spread (a small part lost against the
  // background, like a white stone on a white cloth, changes the box a lot but these only a little)
  let box = [w / 2, h / 2, Math.max(w, h)], mom = box;
  if (clear) {
    let x0 = 0, x1 = w - 1, y0 = 0, y1 = h - 1;
    const mr = Math.max(1, Math.round(w * 0.01)), mc = Math.max(1, Math.round(h * 0.01));
    while (y0 < h - 1 && rowN[y0] < mr) y0++;
    while (y1 > y0 && rowN[y1] < mr) y1--;
    while (x0 < w - 1 && colN[x0] < mc) x0++;
    while (x1 > x0 && colN[x1] < mc) x1--;
    box = [(x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, Math.max(x1 - x0 + 1, y1 - y0 + 1) * 1.06];
    const rg = Math.sqrt(Math.max(1, sxx / n - (sx0 / n) * (sx0 / n) + syy / n - (sy0 / n) * (sy0 / n)));
    mom = [sx0 / n + 0.5, sy0 / n + 0.5, Math.max(16, 3.6 * rg)];
  }
  const out = new Uint8Array(224);
  out[0] = PS_V;
  psFrame(c1, w, h, coef, T2, clear, bg, box, out, 1, true);
  psFrame(c1, w, h, coef, T2, clear, bg, mom, out, 120, false);
  return 'v1.' + psB64(out);
}
/* one framing of the piece, 64 × 64: its picture hash (8 bytes), its colours (15, only with col), its lines (64), its outline (32) */
function psFrame(c1, w, h, coef, T2, clear, bg, fr, out, at, col) {
  const cx = fr[0], cy = fr[1], side = fr[2];
  const c2 = psCanvas(64, 64), g2 = c2.getContext('2d', { willReadFrequently: true });
  g2.fillStyle = 'rgb(' + bg.join(',') + ')'; g2.fillRect(0, 0, 64, 64);
  g2.drawImage(c1, cx - side / 2, cy - side / 2, side, side, 0, 0, 64, 64);
  const p2 = g2.getImageData(0, 0, 64, 64).data;
  const gray = new Float32Array(4096), m64 = new Uint8Array(4096);
  for (let i = 0; i < 4096; i++) {
    const r = p2[i * 4], gg = p2[i * 4 + 1], b = p2[i * 4 + 2];
    gray[i] = 0.299 * r + 0.587 * gg + 0.114 * b;
    if (!clear) { m64[i] = 1; continue; }
    const sx = cx - side / 2 + ((i & 63) + 0.5) * side / 64, sy = cy - side / 2 + ((i >> 6) + 0.5) * side / 64;
    if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;   // outside the photo: background
    const u = sx / w, v = sy / h;
    const dr = r - (coef[0][0] + coef[0][1] * u + coef[0][2] * v), dg = gg - (coef[1][0] + coef[1][1] * u + coef[1][2] * v),
      db2 = b - (coef[2][0] + coef[2][1] * u + coef[2][2] * v);
    m64[i] = dr * dr + dg * dg + db2 * db2 > T2 ? 1 : 0;
  }
  // the picture hash: 32 × 32 grey → the 8 × 8 lowest waves, above or below their middle
  const g32 = new Float32Array(1024);
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) { const i = 2 * y * 64 + 2 * x; g32[y * 32 + x] = (gray[i] + gray[i + 1] + gray[i + 64] + gray[i + 65]) / 4; }
  const rows = new Float32Array(32 * 8);
  for (let y = 0; y < 32; y++) for (let u = 0; u < 8; u++) { let s = 0; const c = PS_COS[u]; for (let x = 0; x < 32; x++) s += g32[y * 32 + x] * c[x]; rows[y * 8 + u] = s; }
  const dct = new Float32Array(64);
  for (let v = 0; v < 8; v++) for (let u = 0; u < 8; u++) { let s = 0; const c = PS_COS[v]; for (let y = 0; y < 32; y++) s += rows[y * 8 + u] * c[y]; dct[v * 8 + u] = s; }
  const mid = Array.from(dct).slice(1).sort((a, b) => a - b)[31];
  for (let k = 0; k < 64; k++) if (dct[k] > mid) out[at + (k >> 3)] |= 1 << (k & 7);
  at += 8;
  if (col) {   // its colours: 12 hues, and 3 greys (dark, middle, light)
    const cc = new Float32Array(15);
    let cn = 0;
    for (let i = 0; i < 4096; i++) {
      if (!m64[i]) continue;
      const r = p2[i * 4] / 255, gg = p2[i * 4 + 1] / 255, b = p2[i * 4 + 2] / 255;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), s = mx ? (mx - mn) / mx : 0;
      let bin;
      if (s < 0.2 || mx < 0.15) bin = 12 + (mx < 0.35 ? 0 : mx < 0.7 ? 1 : 2);
      else {
        const d = mx - mn;
        const hh = mx === r ? ((gg - b) / d + 6) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
        bin = Math.floor(hh * 2) % 12;
      }
      cc[bin]++; cn++;
    }
    for (let k = 0; k < 15; k++) out[at + k] = cn ? Math.round(cc[k] / cn * 255) : 0;
    at += 15;
  }
  // its lines: which way the edges run, in each of 4 × 4 parts
  const ed = new Float32Array(64);
  let et = 0;
  for (let y = 1; y < 63; y++) for (let x = 1; x < 63; x++) {
    const i = y * 64 + x;
    const gx = gray[i - 63] + 2 * gray[i + 1] + gray[i + 65] - gray[i - 65] - 2 * gray[i - 1] - gray[i + 63];
    const gy = gray[i + 63] + 2 * gray[i + 64] + gray[i + 65] - gray[i - 65] - 2 * gray[i - 64] - gray[i - 63];
    const mag = Math.sqrt(gx * gx + gy * gy);
    if (mag < 24) continue;
    let a = Math.atan2(gy, gx);
    if (a < 0) a += Math.PI;
    ed[((y >> 4) * 4 + (x >> 4)) * 4 + (Math.floor(a / (Math.PI / 4)) % 4)] += mag; et += mag;
  }
  for (let k = 0; k < 64; k++) out[at + k] = et ? Math.min(255, Math.round(ed[k] / et * 512)) : 0;
  at += 64;
  // its outline: how much of each of 8 × 8 parts is the piece (0–15)
  for (let by = 0; by < 8; by++) for (let bx = 0; bx < 8; bx++) {
    let s = 0;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) s += m64[(by * 8 + y) * 64 + bx * 8 + x];
    const v = Math.round(s / 64 * 15), k = by * 8 + bx;
    out[at + (k >> 1)] |= (k & 1) ? v << 4 : v;
  }
}
function psParse(s) {
  if (!s || String(s).slice(0, 3) !== 'v1.') return null;
  let b;
  try { b = psUnB64(String(s).slice(3)); } catch (e) { return null; }
  if (b.length !== 224) return null;
  const nib = (at) => { const m = new Uint8Array(64); for (let k = 0; k < 64; k++) m[k] = (b[at + (k >> 1)] >> ((k & 1) * 4)) & 15; return m; };
  const c = b.subarray(9, 24);
  return { a: { h: b.subarray(1, 9), c, e: b.subarray(24, 88), m: nib(88) }, b: { h: b.subarray(120, 128), c, e: b.subarray(128, 192), m: nib(192) } };
}
/* 0 = the same, 1 = nothing alike: the two framings, half each */
function psDist1(a, b) {
  let hd = 0, cs = 0, ca = 0, es = 0, ea = 0, ms = 0;
  for (let k = 0; k < 8; k++) hd += PS_POP[a.h[k] ^ b.h[k]];
  for (let k = 0; k < 15; k++) { cs += Math.abs(a.c[k] - b.c[k]); ca += a.c[k] + b.c[k]; }
  for (let k = 0; k < 64; k++) { es += Math.abs(a.e[k] - b.e[k]); ea += a.e[k] + b.e[k]; ms += Math.abs(a.m[k] - b.m[k]); }
  return 0.25 * hd / 64 + 0.2 * (ca ? cs / ca : 0) + 0.35 * (ea ? es / ea : 0) + 0.2 * ms / 960;
}
function psDist(x, y) { return (psDist1(x.a, y.a) + psDist1(x.b, y.b)) / 2; }
async function psSigOf(blob) {
  const cv = await decodeImage(blob, 384);
  return psSig(cv, cv.width, cv.height, false);
}
/* a photo just added to a piece (catalogue.js, tags.js): its fingerprint right away */
async function psIndexBlob(catId, path, blob) {
  if (!psOn() || !catId || !path || !blob) return;
  try {
    const sig = await psSigOf(blob);
    await db.from('photo_sigs').upsert({ path, catalogue_id: catId, v: PS_V, sig }, { onConflict: 'path' });
  } catch (e) { /* done later, from the Find by photo screen */ }
}

/* ---------------- the screen ---------------- */
async function psLoad() {
  const all = async (make) => {
    const out = [];
    for (let i = 0; i < 50000; i += 1000) {
      const { data, error } = await make().range(i, i + 999);
      if (error) throw error;
      out.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    return out;
  };
  const [sigs, pcs] = await Promise.all([
    all(() => db.from('photo_sigs').select('path, catalogue_id, sig').eq('v', PS_V).order('path')),
    all(() => db.from('catalogue_items').select('id, status, photo_paths').order('id')),
  ]);
  const have = new Set(sigs.map((s) => s.path));
  const photos = [];
  pcs.forEach((p) => (p.photo_paths || []).forEach((path) => photos.push({ id: p.id, path })));
  return { sigs: sigs.map((s) => ({ path: s.path, id: s.catalogue_id, f: psParse(s.sig) })).filter((s) => s.f), status: new Map(pcs.map((p) => [p.id, p.status])),
    missing: photos.filter((x) => !have.has(x.path)), total: photos.length };
}
async function renderPhotoSearch() {
  const c = $('#content');
  const P = S.ps || (S.ps = { stock: true });
  if (!P.data) {
    c.innerHTML = loadingHTML();
    try { P.data = await psLoad(); } catch (e) { if ($('#content')) c.innerHTML = '<div class="empty">Could not load — try again.</div>'; return; }
    if (!$('#content')) return;
    if (P.data.missing.length && P.data.missing.length <= 40 && !P.busy) psPrepare(true);   // a few new photos: at once
  }
  const D = P.data, ready = D.total - D.missing.length;
  c.innerHTML = '<div class="card ps-take"><div class="action-row" style="margin:0"><button class="btn btn-primary" data-action="ps-pick" data-g="0">📷 Take a photo</button>' +
      '<button class="btn btn-secondary" data-action="ps-pick" data-g="1">🖼️ From the gallery</button></div>' +
      '<p class="hint" style="margin:8px 0 0">' + esc('A clear photo of one piece on a plain background works best.') + '</p></div>' +
    '<div class="ps-ready">' + esc(ready + (ready === 1 ? ' stock photo ready to search' : ' stock photos ready to search')) +
      (D.missing.length ? ' · <span>' + esc(P.busy ? 'preparing… ' + (P.done || 0) + ' / ' + P.todo : D.missing.length + (D.missing.length === 1 ? ' photo is not ready yet' : ' photos are not ready yet')) + '</span>' +
        (P.busy ? ' <button type="button" class="link-btn" data-action="ps-stop">' + esc('Stop') + '</button>' : ' <button type="button" class="link-btn" data-action="ps-prep">' + esc('Prepare them') + '</button>') : '') + '</div>' +
    '<div class="bf-days"><button type="button" class="chip-btn' + (P.stock ? ' on' : '') + '" data-action="ps-scope" data-v="1">' + esc('In stock') + '</button>' +
      '<button type="button" class="chip-btn' + (!P.stock ? ' on' : '') + '" data-action="ps-scope" data-v="0">' + esc('Sold too') + '</button></div>' +
    '<div id="ps-res"></div>';
  psDrawResults();
}
function psDrawResults() {
  const box = $('#ps-res'), P = S.ps;
  if (!box || !P) return;
  if (!P.q) { box.innerHTML = ''; return; }
  const live = { available: 1, reserved: 1, approval: 1 };
  const best = new Map();
  P.data.sigs.forEach((s) => {
    if (P.stock && !live[P.data.status.get(s.id)]) return;
    const d = Math.min(psDist(P.q.f[0], s.f), psDist(P.q.f[1], s.f));
    const b = best.get(s.id);
    if (!b || d < b.d) best.set(s.id, { id: s.id, d, path: s.path });
  });
  const top = Array.from(best.values()).sort((a, b) => a.d - b.d).slice(0, 12);
  P.top = top;
  box.innerHTML = '<div class="ps-q"><img src="' + P.q.url + '" alt=""><div><b>' + esc(P.q.label || 'Your photo') + '</b><span>' +
    esc(top.length ? 'The ' + top.length + ' most alike' + (P.stock ? ' in the stock' : '') : 'Nothing to compare with yet') + '</span></div></div>' +
    (top.length ? '<div class="ps-grid">' + top.map((x) => '<button type="button" class="ps-it" data-action="ps-open" data-id="' + x.id + '"><img data-catimg="' + esc(x.path) + '" alt="">' +
      '<i>' + Math.max(0, Math.round((1 - x.d) * 100)) + '%</i><span class="noi18n" data-ps-info="' + x.id + '"></span></button>').join('') + '</div>' : '');
  if (typeof fillCatImages === 'function') fillCatImages(box);
  psFillInfo(top.map((x) => x.id));
}
async function psFillInfo(ids) {
  if (!ids.length) return;
  const { data } = await db.from('catalogue_items').select('id, tag_no, design_no, category, net_wt, status').in('id', ids);
  (data || []).forEach((p) => {
    const el = document.querySelector('[data-ps-info="' + p.id + '"]');
    if (el) el.textContent = [p.tag_no || p.design_no, p.category, p.net_wt != null ? grams(p.net_wt) : '', p.status !== 'available' ? (CAT_STATUS_LABEL[p.status] || p.status) : ''].filter(Boolean).join(' · ');
  });
}
async function psSearchBlob(blob, label) {
  const P = S.ps || (S.ps = { stock: true });
  let cv;
  try { cv = await decodeImage(blob, 384); } catch (e) { toast(typeof imageErrMsg === 'function' ? imageErrMsg(e) : 'Could not read that image — try another photo.', 'err'); return; }
  P.q = { url: cv.toDataURL('image/jpeg', 0.8), label, f: [psParse(psSig(cv, cv.width, cv.height, false)), psParse(psSig(cv, cv.width, cv.height, true))] };
  if (P.data && $('#ps-res')) psDrawResults();   // else the screen shows them when it is ready
}
async function psPrepare(quiet) {
  const P = S.ps;
  if (!P || !P.data || P.busy) return;
  const list = P.data.missing.slice();
  P.busy = true; P.stop = false; P.done = 0; P.todo = list.length;
  if (!quiet) renderPhotoSearch();
  for (let i = 0; i < list.length && !P.stop; i += 10) {
    const part = list.slice(i, i + 10);
    const urls = await signedUrls('catalogue', part.map((x) => x.path));
    const rows = [];
    for (const x of part) {
      const u = urls.get(x.path);
      if (!u) continue;
      try {
        const r = await fetch(u);
        if (!r.ok) continue;
        rows.push({ path: x.path, catalogue_id: x.id, v: PS_V, sig: await psSigOf(await r.blob()) });
      } catch (e) { /* a photo that cannot be read: left out */ }
    }
    if (rows.length) {
      const { error } = await db.from('photo_sigs').upsert(rows, { onConflict: 'path' });
      if (!error) {
        rows.forEach((x) => { P.data.sigs.push({ path: x.path, id: x.catalogue_id, f: psParse(x.sig) }); });
        const done = new Set(rows.map((x) => x.path));
        P.data.missing = P.data.missing.filter((x) => !done.has(x.path));
      }
    }
    P.done = Math.min(list.length, i + part.length);
    const el = document.querySelector('.ps-ready span');
    if (el) el.textContent = trText('preparing…') + ' ' + P.done + ' / ' + P.todo;
  }
  P.busy = false;
  if ($('.ps-ready')) renderPhotoSearch();
}
/* from a design a shop sent: the pieces in the stock like it */
async function psLike(bucket, path) {
  const m = await signedUrls(bucket, [path]);
  const u = m.get(path);
  if (!u) { toast('Could not open the photo.', 'err'); return; }
  try {
    const r = await fetch(u);
    const blob = await r.blob();
    S.ps = { stock: true };
    showSub('Find by photo', renderPhotoSearch);
    await psSearchBlob(blob, 'The shop\'s photo');
  } catch (e) { toast('Could not open the photo.', 'err'); }
}

onAct('ps-open', (el) => { if (el.dataset.id) { if (typeof openCatItem === 'function') openCatItem(el.dataset.id); } else { S.ps = { stock: true }; showSub('Find by photo', renderPhotoSearch); } });
onAct('ps-pick', (el) => pickImage((file) => psSearchBlob(file, 'Your photo'), el.dataset.g === '1'));
onAct('ps-scope', (el) => { if (S.ps) { S.ps.stock = el.dataset.v === '1'; renderPhotoSearch(); } });
onAct('ps-prep', () => psPrepare(false));
onAct('ps-stop', () => { if (S.ps) S.ps.stop = true; });
onAct('ps-like', (el) => psLike(el.dataset.b || 'inbox', el.dataset.p));
