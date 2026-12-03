(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const R = window.Receipt;
  const K = { set: 'rx.v1.settings', pr: 'rx.v1.prices', sv: 'rx.v1.saved', dr: 'rx.v1.draft' };
  const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { toast('الذاكرة مليانة، مش قادر أحفظ'); return false; } };
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  let tt;
  function toast(m) { const t = $('toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => { t.hidden = true; }, 3200); }

  let settings = Object.assign({ name: 'صيدلية د. سامح رأفت عبد الوهاب', sub: '', foot: 'مع تمنياتنا بالشفاء العاجل', paper: 80, pct: 0, showItems: false, layout: 'claim', claimName: 'صيدلية د. سامح رأفت' }, load(K.set, {}));
  let prices = load(K.pr, []); // [{n,p}]
  let saved = load(K.sv, []);
  let rec = load(K.dr, null) || newRec();
  function newRec() { return { id: null, name: '', card: '', date: today(), items: [], ins: { on: false, count: '', copay: '', gross: '', disc: '' } }; }

  // ---------- Arabic-aware text normalisation and matching ----------
  function norm(s) {
    return String(s).toLowerCase()
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[إأآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ؤئ]/g, 'ء')
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
      .replace(/[^a-z0-9\u0621-\u064A ]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function grams(s) { const t = ' ' + s + ' '; const g = new Set(); for (let i = 0; i < t.length - 2; i++) g.add(t.substr(i, 3)); return g; }
  let index = [];
  function buildIndex() { index = prices.map((x, i) => { const n = norm(x.n); return { i, n, g: grams(n), t: n.split(' ') }; }); }
  function search(q, limit) {
    const nq = norm(q); if (!nq) return [];
    const qt = nq.split(' '); const out = [];
    for (const e of index) {
      let s = 0;
      if (e.n.startsWith(nq)) s = 3; else if (e.n.includes(nq)) s = 2.5;
      else if (qt.every((t) => e.n.includes(t))) s = 2;
      if (s) { out.push([s - e.n.length / 1000, e.i]); }
    }
    out.sort((a, b) => b[0] - a[0]);
    return out.slice(0, limit || 8).map((o) => prices[o[1]]);
  }
  function similar(text, limit) { // fuzzy, used for OCR lines
    const nq = norm(text); if (nq.length < 3) return [];
    const gq = grams(nq); const out = [];
    for (const e of index) {
      let inter = 0; for (const x of gq) if (e.g.has(x)) inter++;
      const j = inter / (gq.size + e.g.size - inter);
      let bonus = 0; for (const t of nq.split(' ')) if (t.length >= 4 && e.t.some((u) => u === t || (u.length >= 4 && (u.startsWith(t) || t.startsWith(u))))) bonus += 0.25;
      const s = j + Math.min(bonus, 0.5);
      if (s >= 0.3) out.push([s, e.i]);
    }
    out.sort((a, b) => b[0] - a[0]);
    return out.slice(0, limit || 2).map((o) => prices[o[1]]);
  }

  // ---------- Views ----------
  function show(v) {
    document.querySelectorAll('.view').forEach((s) => { s.hidden = s.id !== 'v-' + v; });
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === v));
    if (v === 'saved') renderSaved();
    if (v === 'items') renderPrices();
    if (v === 'rec') renderRec();
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.v)));
  $('skipScan').addEventListener('click', () => show('rec'));

  // ---------- Receipt editor ----------
  function persistDraft() { store(K.dr, rec); }
  function renderRec() {
    if (!rec.ins) rec.ins = { on: false, count: '', copay: '', gross: '', disc: '' };
    $('iOn').checked = !!rec.ins.on; $('iCount').value = rec.ins.count; $('iCopay').value = rec.ins.copay; $('iGross').value = rec.ins.gross; $('iDisc').value = rec.ins.disc;
    $('fName').value = rec.name; $('fCard').value = rec.card; $('fDate').value = rec.date;
    renderItems();
  }
  function renderItems() {
    const box = $('items');
    box.innerHTML = '';
    rec.items.forEach((it, i) => {
      const inList = prices.some((p) => norm(p.n) === norm(it.n));
      const d = document.createElement('div'); d.className = 'item';
      d.innerHTML = '<div class="nm"><input type="text" value="' + esc(it.n) + '" data-f="n" aria-label="اسم الصنف"><button class="x" data-del aria-label="حذف">×</button></div>' +
        '<div class="nums"><input type="number" inputmode="numeric" min="0" step="1" value="' + esc(it.q) + '" data-f="q" aria-label="الكمية">' +
        '<input type="number" inputmode="decimal" min="0" step="0.01" value="' + esc(it.p) + '" data-f="p" placeholder="السعر" aria-label="السعر">' +
        '<input type="text" value="' + esc(it.u || '') + '" data-f="u" placeholder="الوحدة (Strip)" aria-label="الوحدة" style="max-width:90px">' +
        '<span class="lt">' + R.fmt((Number(it.q) || 0) * (Number(it.p) || 0)) + '</span>' +
        (inList || !it.n || !Number(it.p) ? '<span></span>' : '<button class="btn sm" data-keep title="حفظ في قائمة الأصناف">💾</button>') + '</div>';
      d.querySelectorAll('input').forEach((inp) => inp.addEventListener('input', () => {
        const f = inp.dataset.f; it[f] = (f === 'n' || f === 'u') ? inp.value : inp.value === '' ? '' : Number(inp.value);
        persistDraft(); updateTotals(); d.querySelector('.lt').textContent = R.fmt((Number(it.q) || 0) * (Number(it.p) || 0));
      }));
      d.querySelector('[data-del]').addEventListener('click', () => { rec.items.splice(i, 1); persistDraft(); renderItems(); });
      const k = d.querySelector('[data-keep]');
      if (k) k.addEventListener('click', () => { addPrice(it.n, it.p); renderItems(); toast('اتحفظ في قائمة الأصناف'); });
      box.appendChild(d);
    });
    $('cnt').textContent = rec.items.length;
    updateTotals();
  }
  function updateTotals() {
    if (rec.ins) {
      $('insBox').hidden = !rec.ins.on;
      const t = R.totals(rec, 0); $('iNet').textContent = R.fmt(t.insurer);
    }
    const t = R.totals(rec, Number(settings.pct) || 0);
    $('total').textContent = R.fmt(t.total);
    const s = $('shares');
    if ((Number(settings.pct) || 0) > 0) {
      s.hidden = false;
      s.innerHTML = '<div><span>على المريض (' + Number(settings.pct) + '%)</span><b>' + R.fmt(t.patient) + '</b></div><div><span>على الجهة</span><b>' + R.fmt(t.insurer) + '</b></div>';
    } else s.hidden = true;
  }
  function addItem(n, p) {
    const ex = rec.items.find((i) => norm(i.n) === norm(n) && Number(i.p) === Number(p));
    if (ex) ex.q = (Number(ex.q) || 0) + 1; else rec.items.push({ n, q: 1, p: p == null ? '' : p });
    persistDraft(); renderItems();
  }
  $('fName').addEventListener('input', (e) => { rec.name = e.target.value; persistDraft(); });
  $('fCard').addEventListener('input', (e) => { rec.card = e.target.value; persistDraft(); });
  $('fDate').addEventListener('input', (e) => { rec.date = e.target.value; persistDraft(); });
  $('q').addEventListener('input', () => {
    const q = $('q').value.trim(); const box = $('qres'); box.innerHTML = '';
    if (!q) return;
    search(q, 8).forEach((p) => {
      const b = document.createElement('button'); b.className = 'sug';
      b.innerHTML = '<span>' + esc(p.n) + '</span><small>' + R.fmt(p.p) + '</small>';
      b.addEventListener('click', () => { addItem(p.n, p.p); $('q').value = ''; box.innerHTML = ''; });
      box.appendChild(b);
    });
    const nb = document.createElement('button'); nb.className = 'sug';
    nb.innerHTML = '<span>إضافة «' + esc(q) + '» كصنف جديد (اكتب سعره بعدها)</span><small>+</small>';
    nb.addEventListener('click', () => { addItem(q, ''); $('q').value = ''; box.innerHTML = ''; });
    box.appendChild(nb);
  });

  // ---------- Price list ----------
  function addPrice(n, p) {
    n = String(n).trim(); p = Number(p);
    if (!n || !isFinite(p)) return false;
    const k = norm(n); const ex = prices.find((x) => norm(x.n) === k);
    if (ex) ex.p = p; else prices.push({ n, p });
    store(K.pr, prices); buildIndex(); return true;
  }
  function renderPrices() {
    $('pcnt').textContent = prices.length;
    const q = $('pq').value.trim();
    const list = q ? search(q, 50) : prices.slice(-50).reverse();
    const box = $('plist'); box.innerHTML = '';
    if (!list.length) box.innerHTML = '<p class="hint">' + (prices.length ? 'مفيش نتيجة' : 'القائمة فاضية. أضف أصناف أو استورد ملف.') + '</p>';
    list.forEach((p) => {
      const d = document.createElement('div'); d.className = 'pl';
      d.innerHTML = '<span>' + esc(p.n) + '</span><span class="pp">' + R.fmt(p.p) + '</span><button class="x" aria-label="حذف">×</button>';
      d.querySelector('button').addEventListener('click', () => { prices = prices.filter((x) => x !== p); store(K.pr, prices); buildIndex(); renderPrices(); });
      box.appendChild(d);
    });
    if (!q && prices.length > 50) { const h = document.createElement('p'); h.className = 'hint'; h.textContent = 'ظاهر آخر 50 صنف. استخدم البحث للباقي.'; box.appendChild(h); }
  }
  $('pq').addEventListener('input', renderPrices);
  $('nAdd').addEventListener('click', () => {
    if (addPrice($('nName').value, $('nPrice').value)) { $('nName').value = ''; $('nPrice').value = ''; renderPrices(); toast('اتضاف'); } else toast('اكتب الاسم والسعر');
  });
  function importText(txt) {
    let ok = 0, bad = 0; const next = new Map(prices.map((x) => [norm(x.n), x]));
    for (let line of String(txt).split(/\r?\n/)) {
      line = line.replace(/^\uFEFF/, '').trim(); if (!line) continue;
      let name, price;
      const m = line.match(/^(.*?)[,;\t|]\s*"?([0-9٠-٩]+(?:[.,٫][0-9٠-٩]+)?)"?\s*$/) || line.match(/^(.*\S)\s+([0-9]+(?:\.[0-9]+)?)\s*$/);
      if (m) { name = m[1].replace(/^"|"$/g, '').trim(); price = parseFloat(m[2].replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632).replace(/[,٫]/, '.')); }
      if (!name || !isFinite(price)) { bad++; continue; }
      const k = norm(name); if (!k) { bad++; continue; }
      const ex = next.get(k); if (ex) ex.p = price; else { const o = { n: name, p: price }; next.set(k, o); }
      ok++;
    }
    prices = Array.from(next.values()); store(K.pr, prices); buildIndex(); renderPrices();
    $('impMsg').textContent = 'اتستورد ' + ok + ' صنف' + (bad ? '، وتخطيت ' + bad + ' سطر مفهمتوش (مفيش سعر واضح).' : '.');
  }
  $('impGo').addEventListener('click', () => { importText($('impText').value); $('impText').value = ''; });
  $('impFile').addEventListener('change', async (e) => { const f = e.target.files[0]; if (f) importText(await f.text()); e.target.value = ''; });
  $('expCsv').addEventListener('click', () => {
    const csv = '\uFEFF' + prices.map((p) => '"' + p.n.replace(/"/g, '""') + '",' + p.p).join('\n');
    download(new Blob([csv], { type: 'text/csv' }), 'pharmacy-prices.csv');
  });
  $('clrPrices').addEventListener('click', (e) => {
    const b = e.target;
    if (b.dataset.sure) { prices = []; store(K.pr, prices); buildIndex(); renderPrices(); b.textContent = 'مسح القائمة'; delete b.dataset.sure; return; }
    b.dataset.sure = 1; b.textContent = 'اضغط تاني للتأكيد'; setTimeout(() => { b.textContent = 'مسح القائمة'; delete b.dataset.sure; }, 3500);
  });

  // ---------- Output: print / PDF ----------
  [['iCount', 'count'], ['iCopay', 'copay'], ['iGross', 'gross'], ['iDisc', 'disc']].forEach(([id, k]) => $(id).addEventListener('input', (e) => {
    rec.ins[k] = e.target.value === '' ? '' : Number(e.target.value); persistDraft(); updateTotals();
  }));
  $('iOn').addEventListener('change', (e) => { rec.ins.on = e.target.checked; persistDraft(); updateTotals(); });
  $('sLayout').value = settings.layout; $('sClaimName').value = settings.claimName;
  $('sLayout').addEventListener('change', (e) => { settings.layout = e.target.value; store(K.set, settings); });
  $('sClaimName').addEventListener('input', (e) => { settings.claimName = e.target.value; store(K.set, settings); });
  $('sShowItems').checked = !!settings.showItems;
  $('sShowItems').addEventListener('change', (e) => { settings.showItems = e.target.checked; store(K.set, settings); });
  function validate() {
    if (rec.ins && rec.ins.on) {
      const g = R.totals(rec, 0).total;
      if (!(g > 0)) { toast('اكتب Gross Amount أو أضف أصناف بأسعارها'); return false; }
      if (!settings.showItems) return true;
    }
    if (!rec.items.length) { toast('الريسيت فاضي'); return false; }
    if (rec.items.some((i) => !i.n || !(Number(i.q) > 0) || i.p === '' || !isFinite(Number(i.p)))) { toast('في صنف ناقص اسم أو كمية أو سعر'); return false; }
    return true;
  }
  const stObj = () => ({ name: settings.name, sub: settings.sub, foot: settings.foot, paper: settings.paper, pct: settings.pct, showItems: settings.showItems, layout: settings.layout, claimName: settings.claimName });
  async function fontsReady() { try { await document.fonts.load('400 20px "NotoAr"'); await document.fonts.load('700 20px "NotoAr"'); await document.fonts.load('600 20px "NotoAr"'); } catch (e) { /* ignore */ } }
  function printCanvases(cs, wmm, hmm) {
    const area = $('printArea'); area.innerHTML = '';
    cs.forEach((c) => { const im = new Image(); im.src = c.toDataURL('image/png'); im.style.width = (wmm || c.width / R.S) + 'mm'; area.appendChild(im); });
    $('pageStyle').textContent = '@page{size:' + (wmm ? wmm + 'mm auto' : '210mm 297mm') + ';margin:0}';
    const imgs = Array.from(area.querySelectorAll('img'));
    Promise.all(imgs.map((im) => im.decode().catch(() => {}))).then(() => setTimeout(() => window.print(), 50));
  }
  function download(blob, name) {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  }
  async function sharePdf(blob, name) {
    const f = new File([blob], name, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    download(blob, name);
  }
  const fileStem = (r) => 'receipt_' + (r.card || 'new').replace(/\W+/g, '') + '_' + (r.date || today());
  async function showPreview() { await fontsReady(); const c = R.renderReceipt(rec, stObj()); $('prev').innerHTML = ''; const im = new Image(); im.src = c.toDataURL('image/png'); $('prev').appendChild(im); return c; }
  $('bPrint').addEventListener('click', async () => { if (!validate()) return; const c = await showPreview(); printCanvases([c], settings.paper); });
  $('bPdf').addEventListener('click', async () => { if (!validate()) return; const c = await showPreview(); await sharePdf(R.makePdf([c]), fileStem(rec) + '_' + settings.paper + 'mm.pdf'); });
  $('bSave').addEventListener('click', () => {
    if (!validate()) return;
    const copy = JSON.parse(JSON.stringify(rec)); copy.id = rec.id || String(Date.now()); copy.saved = Date.now(); rec.id = copy.id;
    const i = saved.findIndex((s) => s.id === copy.id); if (i >= 0) saved[i] = copy; else saved.unshift(copy);
    if (store(K.sv, saved)) { persistDraft(); toast('اتحفظ'); }
  });
  $('bNew').addEventListener('click', (e) => {
    const b = e.target;
    if (rec.items.length && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'اضغط تاني للتأكيد'; setTimeout(() => { b.textContent = 'ريسيت جديد'; delete b.dataset.sure; }, 3500); return; }
    delete b.dataset.sure; b.textContent = 'ريسيت جديد'; rec = newRec(); persistDraft(); $('prev').innerHTML = ''; renderRec(); show('scan');
  });

  // ---------- Saved + A4 ----------
  const sel = new Set();
  function renderSaved() {
    const box = $('savedList'); box.innerHTML = '';
    if (!saved.length) box.innerHTML = '<p class="hint">مفيش ريسيتات محفوظة لسه.</p>';
    saved.forEach((r) => {
      const t = R.totals(r, Number(settings.pct) || 0).total;
      const d = document.createElement('div'); d.className = 'sv';
      d.innerHTML = '<input type="checkbox"' + (sel.has(r.id) ? ' checked' : '') + ' aria-label="تحديد"><div class="t"><b>' + esc(r.name || 'من غير اسم') + '</b> ' + esc(r.card || '') + '<br><small>' + R.fmtDate(r.date) + ' · ' + r.items.length + ' صنف · ' + R.fmt(t) + '</small></div><button class="btn sm" data-o>فتح</button><button class="x" data-d aria-label="حذف">×</button>';
      d.querySelector('input').addEventListener('change', (e) => { if (e.target.checked) sel.add(r.id); else sel.delete(r.id); });
      d.querySelector('[data-o]').addEventListener('click', () => { rec = JSON.parse(JSON.stringify(r)); persistDraft(); show('rec'); });
      d.querySelector('[data-d]').addEventListener('click', (e) => {
        const b = e.target; if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = '؟'; setTimeout(() => { b.textContent = '×'; delete b.dataset.sure; }, 3000); return; }
        saved = saved.filter((s) => s.id !== r.id); sel.delete(r.id); store(K.sv, saved); renderSaved();
      });
      box.appendChild(d);
    });
  }
  async function a4pages() {
    const list = saved.filter((r) => sel.has(r.id));
    if (!list.length) { toast('علّم على ريسيت واحد على الأقل'); return null; }
    await fontsReady();
    const pages = R.renderA4(list, stObj());
    $('a4prev').innerHTML = pages.map((p) => '<img alt="" src="' + p.toDataURL('image/jpeg', 0.7) + '">').join('');
    return pages;
  }
  $('a4Print').addEventListener('click', async () => { const p = await a4pages(); if (p) printCanvases(p, 0); });
  $('a4Pdf').addEventListener('click', async () => { const p = await a4pages(); if (p) await sharePdf(R.makePdf(p), 'receipts_A4_' + today() + '.pdf'); });

  // ---------- Settings ----------
  function fillSettings() { $('sName').value = settings.name; $('sSub').value = settings.sub; $('sFoot').value = settings.foot; $('sPaper').value = String(settings.paper); $('sPct').value = settings.pct; }
  [['sName', 'name'], ['sSub', 'sub'], ['sFoot', 'foot'], ['sPaper', 'paper'], ['sPct', 'pct']].forEach(([id, k]) => $(id).addEventListener('input', (e) => {
    settings[k] = (k === 'paper' || k === 'pct') ? Number(e.target.value) || 0 : e.target.value; store(K.set, settings);
  }));

  // ---------- OCR (all on device) ----------
  let bmp = null, rot = 0, worker = null;
  const pc = $('photo');
  function drawPhoto() {
    if (!bmp) return;
    const max = 2200; const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * sc), h = Math.round(bmp.height * sc);
    const sw = rot % 2 ? h : w, sh = rot % 2 ? w : h;
    pc.width = sw; pc.height = sh;
    const x = pc.getContext('2d'); x.save(); x.translate(sw / 2, sh / 2); x.rotate(rot * Math.PI / 2); x.drawImage(bmp, -w / 2, -h / 2, w, h); x.restore();
  }
  async function onFile(f) {
    if (!f) return;
    $('cands').hidden = true;
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) { await onPdf(f); return; }
    try { bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch (e) { toast('مقدرتش أفتح الصورة'); return; }
    rot = 0; drawPhoto(); $('photoBox').hidden = false; $('ocrStatus').textContent = 'اتأكد إن الروشتة مستقيمة وواضحة، وبعدين اضغط «اقرأ الأصناف».';
  }
  $('cam').addEventListener('change', (e) => { onFile(e.target.files[0]); e.target.value = ''; });
  $('gal').addEventListener('change', (e) => { onFile(e.target.files[0]); e.target.value = ''; });
  $('rotL').addEventListener('click', () => { rot = (rot + 3) % 4; drawPhoto(); });
  $('rotR').addEventListener('click', () => { rot = (rot + 1) % 4; drawPhoto(); });
  function enhanced() { // grayscale + auto-levels, on a copy
    const c = document.createElement('canvas'); c.width = pc.width; c.height = pc.height;
    const x = c.getContext('2d'); x.drawImage(pc, 0, 0);
    const im = x.getImageData(0, 0, c.width, c.height), d = im.data; const hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) { const g = (d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114) | 0; d[i] = g; hist[g]++; }
    const n = c.width * c.height; let acc = 0, lo = 0, hi = 255;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.02) { lo = i; break; } }
    acc = 0; for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= n * 0.2) { hi = i; break; } }
    if (hi - lo < 30) { lo = 0; hi = 255; }
    for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / (hi - lo))); d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; }
    x.putImageData(im, 0, 0); return c;
  }
  async function getWorker() {
    if (worker) return worker;
    $('ocrStatus').textContent = 'بجهّز القراءة (أول مرة بتاخد ثواني)…';
    worker = await Tesseract.createWorker('ara+eng', 1, {
      workerPath: new URL('worker.min.js', location.href).href,
      corePath: new URL('./', location.href).href,
      langPath: new URL('./', location.href).href,
      cacheMethod: 'none', gzip: true, workerBlobURL: false,
      logger: (m) => { if (m.status === 'recognizing text') { $('ocrProg').value = Math.round(m.progress * 100); } }
    });
    await worker.setParameters({ tessedit_pageseg_mode: '4', preserve_interword_spaces: '1' });
    return worker;
  }
  $('doOcr').addEventListener('click', async () => {
    const b = $('doOcr'); b.disabled = true; $('ocrProg').hidden = false; $('ocrProg').value = 0;
    try {
      const w = await getWorker();
      $('ocrStatus').textContent = 'بقرا الروشتة…';
      const t0 = Date.now();
      const res = await w.recognize(enhanced()); window.__lastOcr = res.data.text;
      const lines = (res.data.lines || []).map((l) => ({ t: l.text.replace(/[\u200E\u200F\u202A-\u202E]/g, '').replace(/\s+/g, ' ').trim(), c: Math.round(l.confidence) })).filter((l) => (l.t.match(/[A-Za-z\u0621-\u064A0-9]/g) || []).length >= 3);
      const rows = lines.map((l) => parseLine(l.t.split(' '), l.c)).filter(Boolean);
      applyMeta(lines.map((l) => l.t));
      showCands(rows);
      $('ocrStatus').textContent = 'خلصت في ' + Math.round((Date.now() - t0) / 1000) + ' ثانية. لقيت ' + rows.length + ' سطر.';
    } catch (e) {
      $('ocrStatus').textContent = 'القراءة فشلت: ' + (e && e.message ? e.message : e) + '. تقدر تضيف الأصناف بالبحث.';
    } finally { b.disabled = false; $('ocrProg').hidden = true; }
  });
  // ---------- Parsing a priced line into name / qty / price ----------
  const NUM = /^[0-9٠-٩]{1,5}(?:[.,٫][0-9٠-٩]{1,2})?$/;
  const toNum = (t) => parseFloat(t.replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 1632).replace(/[,٫]/, '.'));
  const near = (a, b) => Math.abs(a - b) < 0.011 * Math.max(1, Math.abs(b));
  function qpFrom(nums) { // nums: numeric values from the line; returns {q,p,flag}
    if (nums.length === 1) return { q: 1, p: nums[0], flag: false };
    if (nums.length >= 3) {
      const n = nums.slice(-3); const perms = [[0, 1, 2], [1, 0, 2], [0, 2, 1], [2, 0, 1], [1, 2, 0], [2, 1, 0]]; let best = null;
      for (const [i, j, k] of perms) if (Number.isInteger(n[i]) && n[i] > 0 && n[i] < 1000 && near(n[i] * n[j], n[k]) && (!best || n[i] < best.q)) best = { q: n[i], p: n[j], flag: false };
      if (best) return best;
      return { q: 1, p: n[n.length - 1], flag: true };
    }
    const [a, b] = nums;
    if (Number.isInteger(a) && a > 0 && a <= 99 && !(Number.isInteger(b) && b <= 99 && b < a)) return { q: a, p: b, flag: true };
    if (Number.isInteger(b) && b > 0 && b <= 99) return { q: b, p: a, flag: true };
    return { q: 1, p: b, flag: true };
  }
  const SKIP = /\b(report|request|status|details|member|insurance|diagnosis|medication|reason|notes|contact|hotline|email|sehaone|rejected|approved|company|name|page|total|subtotal|date|tel|phone|mobile|invoice|receipt|qty|price|item)\b|الطلب|التأمين|التامين|العميل|التشخيص|الدواء|السبب|مرفوض|موافقه|موافقة|ملاحظات|اتصل|الاجمالي|الإجمالي|المجموع|اجمالي|تاريخ|تليفون|فاتورة|كارت|كارنيه|الصنف|الكميه|الكمية|السعر|صيدلي/i;
  function parseLine(tokens, conf) {
    tokens = tokens.join(' ').replace(/[\u200E\u200F\u202A-\u202E]/g, '').replace(/(\d+[.,]\d{2})(?=\d)/g, '$1 ').split(/\s+/).filter((t) => t && !/^[-–—_.:|]+$/.test(t)); if (!tokens.length) return null;
    // Nice Deer claim lines: "<name> 3.0/Strip 516.0" (price column = line total). Also reversed "Strip/3.0".
    let qu = null;
    for (let i = tokens.length - 1; i >= 0 && !qu; i--) {
      let m = tokens[i].match(/^(\d+\.\d+)\/([A-Za-z][A-Za-z.]*)$/);
      if (m) qu = { i, q: parseFloat(m[1]), u: m[2] };
      else if ((m = tokens[i].match(/^([A-Za-z][A-Za-z.]*)\/(\d+\.\d+)$/))) qu = { i, q: parseFloat(m[2]), u: m[1] };
    }
    if (qu && qu.q > 0) {
      tokens.splice(qu.i, 1);
      let ti = -1;
      tokens.forEach((t, k) => { if (NUM.test(t) && /[.,٫]/.test(t)) ti = k; });
      if (ti < 0) tokens.forEach((t, k) => { if (NUM.test(t)) ti = k; });
      const nm = tokens.filter((t, k) => k !== ti).join(' ').trim();
      if (ti >= 0 && nm.length >= 2 && /[A-Za-z\u0621-\u064A]{2}/.test(nm) && !SKIP.test(nm)) {
        const total = toNum(tokens[ti]);
        return { n: nm, q: qu.q, u: qu.u, p: total / qu.q, c: conf == null ? 100 : conf, flag: conf != null && conf < 60 };
      }
      return null;
    }
    let nums = [];
    while (tokens.length && (NUM.test(tokens[tokens.length - 1]) || /^(ج\.?م?|egp|le|جنيه)$/i.test(tokens[tokens.length - 1]))) {
      const t = tokens.pop(); if (NUM.test(t)) nums.unshift(toNum(t));
    }
    // numbers at the start of the line (RTL tables put price first): only if nothing trailing
    if (!nums.length) { while (tokens.length && NUM.test(tokens[0])) nums.push(toNum(tokens.shift())); }
    nums = nums.filter((v) => v > 0);
    let name = tokens.join(' ').replace(/^[\s\d.)\-–•*]+(?=[A-Za-z\u0621-\u064A])/, '').trim();
    if (name.length < 2 || !/[A-Za-z\u0621-\u064A]{2}/.test(name)) return null;
    if (SKIP.test(tokens.join(' '))) return null;
    const o = nums.length ? qpFrom(nums) : { q: 1, p: '', flag: true };
    return { n: name, q: o.q, p: o.p, c: conf == null ? 100 : conf, flag: o.flag || (conf != null && conf < 60) };
  }

  // Pulls member name / card number from document header lines, only to prefill empty fields.
  function metaFrom(lines) {
    const m = {};
    for (const t of lines) {
      let x;
      if (!m.card && (x = t.match(/(?:Card Number|رقم الكارت|رقم الكارنيه|Card No)\D{0,25}?(\d{5,})|(\d{5,})\D{0,25}?(?:Card Number|رقم الكارت|رقم الكارنيه)/i))) m.card = x[1] || x[2];
      if (!m.name && (x = t.match(/Member Name[^:]*:\s*([A-Za-z]+(?: [A-Za-z]+){0,4}?)(?=\s+[^A-Za-z\s]|\s+Card|$)/i))) m.name = x[1].trim();
    }
    return m;
  }
  function applyMeta(lines) {
    const m = metaFrom(lines); const got = [];
    if (m.card && !rec.card) { rec.card = m.card; got.push('رقم الكارت'); }
    if (m.name && !rec.name) { rec.name = m.name; got.push('الاسم'); }
    if (got.length) { persistDraft(); toast('اتملّى تلقائي: ' + got.join(' و') + '. راجعهم.'); }
  }

  function showCands(rows) {
    const priced = rows.filter((r) => r.p !== '');
    const noPrice = priced.length === 0 && rows.length > 0;
    if (priced.length && priced.length < rows.length) rows = priced;
    const box = $('candList'); box.innerHTML = ''; $('cands').hidden = false;
    if (noPrice) { const w = document.createElement('p'); w.className = 'hint warn'; w.textContent = 'الورقة دي مفيهاش أسعار. الأصناف ظاهرة بس، والسعر لازم تكتبه أو تاخده من قائمة الأصناف. مش بخمّن أسعار.'; box.appendChild(w); }
    if (!rows.length) { box.innerHTML = '<p class="hint">ماقدرتش أقرا أصناف واضحة. جرّب صورة أوضح أو ضيف الأصناف بالبحث.</p>'; }
    const els = [];
    rows.forEach((r) => {
      const d = document.createElement('div'); d.className = 'cand';
      d.innerHTML = '<label class="cl"><input type="checkbox" class="ck"' + (r.p !== '' ? ' checked' : '') + '> <span>أضف</span></label>' +
        '<input type="text" class="cn" value="' + esc(r.n) + '"><div class="nums2"><label>الكمية<input type="number" class="cq" inputmode="decimal" min="0" step="any" value="' + esc(r.q) + '"></label><label>الوحدة<input type="text" class="cu" value="' + esc(r.u || '') + '"></label>' +
        '<label>السعر<input type="number" class="cp" inputmode="decimal" min="0" step="any" value="' + esc(r.p) + '"></label></div><div class="s"></div>' +
        '<span class="conf' + (r.flag ? ' lo' : '') + '">' + (r.flag ? 'راجع الكمية والسعر. ' : '') + 'ثقة القراءة ' + r.c + '%</span>';
      const s = d.querySelector('.s'); const inp = d.querySelector('.cn'); const pi = d.querySelector('.cp');
      const refresh = () => {
        s.innerHTML = '';
        const exact = prices.find((p) => norm(p.n) === norm(inp.value));
        const sims = exact ? [exact] : similar(inp.value, 2);
        sims.forEach((p) => {
          const b = document.createElement('button'); b.className = 'btn sm'; b.textContent = 'من القائمة: ' + p.n + ' (' + R.fmt(p.p) + ')';
          b.addEventListener('click', () => { inp.value = p.n; pi.value = p.p; refresh(); }); s.appendChild(b);
        });
        const b3 = document.createElement('button'); b3.className = 'btn sm'; b3.textContent = 'تجاهل'; b3.addEventListener('click', () => { d.remove(); els.splice(els.indexOf(d), 1); }); s.appendChild(b3);
      };
      inp.addEventListener('change', refresh); refresh(); box.appendChild(d); els.push(d);
    });
    const go = document.createElement('button'); go.className = 'btn primary block'; go.textContent = 'أضف المحدد للريسيت ←';
    go.addEventListener('click', () => {
      let n = 0;
      els.forEach((d) => {
        if (!d.querySelector('.ck').checked) return;
        const name = d.querySelector('.cn').value.trim(); if (!name) return;
        rec.items.push({ n: name, u: d.querySelector('.cu').value.trim(), q: Number(d.querySelector('.cq').value) || 1, p: d.querySelector('.cp').value === '' ? '' : Number(d.querySelector('.cp').value) }); n++;
      });
      persistDraft(); toast('اتضاف ' + n + ' صنف. راجعهم في الريسيت.'); show('rec');
    });
    box.appendChild(go);
  }

  // ---------- PDF input ----------
  async function onPdf(f) {
    if (!window.pdfjsLib) { toast('قارئ PDF مش متاح'); return; }
    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.js', location.href).href;
    $('photoBox').hidden = false; $('ocrStatus').textContent = 'بفتح الـ PDF…';
    try {
      const pdf = await pdfjsLib.getDocument({ data: await f.arrayBuffer() }).promise;
      const rows = [], allText = []; let chars = 0, prevClaim = null;
      for (let pn = 1; pn <= Math.min(pdf.numPages, 5); pn++) {
        const page = await pdf.getPage(pn);
        if (pn === 1) {
          const vp = page.getViewport({ scale: 2200 / Math.max(...page.getViewport({ scale: 1 }).viewBox.slice(2)) });
          const c = document.createElement('canvas'); c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
          const cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
          await page.render({ canvasContext: cx, viewport: vp }).promise;
          bmp = await createImageBitmap(c); rot = 0; drawPhoto();
        }
        const tc = await page.getTextContent();
        const items = tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5] }));
        chars += items.reduce((a, i) => a + i.s.length, 0);
        items.sort((a, b) => b.y - a.y);
        const lines = [];
        for (const it of items) { const L = lines.find((l) => Math.abs(l.y - it.y) < 3.5); if (L) L.it.push(it); else lines.push({ y: it.y, it: [it] }); }
        for (const L of lines) {
          const ar = L.it.filter((i) => /[\u0600-\u06FF]/.test(i.s)).length > L.it.length / 2;
          L.it.sort((a, b) => (ar ? b.x - a.x : a.x - b.x));
          allText.push(L.it.map((i) => i.s).join(' '));
          const r = parseLine(L.it.flatMap((i) => i.s.split(/\s+/)), 100);
          if (r && prevClaim && r.p === '' && !r.u) { prevClaim.n += ' ' + r.n; prevClaim = null; continue; }
          prevClaim = r && r.u ? r : null;
          if (r) rows.push(r);
        }
      }
      const hasAr = !rows.some((r) => r.u) && rows.some((r) => /[\u0600-\u06FF\uFB50-\uFEFF]/.test(r.n));
      if (chars > 20 && rows.length && !hasAr) { applyMeta(allText); showCands(rows); $('ocrStatus').textContent = 'اتقرت الأصناف من نص الـ PDF مباشرة (' + rows.length + ' سطر). لو ناقص حاجة اضغط «اقرأ الأصناف» للقراءة من الصورة.'; }
      else if (hasAr) { $('ocrStatus').textContent = 'الـ PDF فيه عربي، هقراه من الصورة عشان يطلع صح…'; $('doOcr').click(); }
      else $('ocrStatus').textContent = 'الـ PDF ده صورة مش نص. اضغط «اقرأ الأصناف».';
    } catch (e) { $('ocrStatus').textContent = 'مقدرتش أفتح الـ PDF: ' + (e && e.message ? e.message : e); }
  }

  // ---------- Boot ----------
  buildIndex(); fillSettings(); renderRec();
  window.addEventListener('online', () => { $('offline').hidden = true; });
  window.addEventListener('offline', () => { $('offline').hidden = false; });
  $('offline').hidden = navigator.onLine;
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then((ok) => { $('storeInfo').textContent = ok ? 'الأصناف والريسيتات محفوظة بشكل دائم على الموبايل.' : 'لو مسحت بيانات المتصفح هتتمسح الأصناف والريسيتات. استخدم «نسخة احتياطية CSV» من تبويب الأصناف.'; });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  window.__rx = { get rec() { return rec; }, set rec(v) { rec = v; }, importText, show, similar, search, parseLine };
})();
