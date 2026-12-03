/* Receipt renderer (canvas), PDF writer, A4 layout. No dependencies. */
(function () {
  const S = 12; // pixels per mm (about 305 dpi)
  const FONT = '"NotoAr", "Noto Sans Arabic", sans-serif';

  function fmt(n) {
    n = Number(n) || 0;
    return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtDate(iso) {
    if (!iso) return '';
    const p = iso.split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : iso;
  }
  function insVals(r) {
    const n = (v) => (v === '' || v == null || !isFinite(Number(v)) ? 0 : Number(v));
    const sum = r.items.reduce((a, i) => a + (Number(i.q) || 0) * (Number(i.p) || 0), 0);
    const i = r.ins || {};
    const gross = i.gross === '' || i.gross == null ? Math.round(sum * 100) / 100 : n(i.gross);
    const copay = n(i.copay), disc = n(i.disc);
    const count = i.count === '' || i.count == null ? r.items.length : n(i.count);
    const net = Math.round((gross - copay - disc) * 100) / 100;
    return { gross, copay, disc, net, count };
  }
  function fmt1(n) { const t = String(Math.round(n * 100) / 100); return t.indexOf('.') < 0 ? t + '.0' : t; }
  function totals(r, pct) {
    if (r.ins && r.ins.on) {
      const i = insVals(r);
      return { total: i.gross, patient: i.copay, insurer: i.net };
    }
    const total = r.items.reduce((a, i) => a + (Number(i.q) || 0) * (Number(i.p) || 0), 0);
    const patient = pct > 0 ? Math.round(total * pct) / 100 : 0;
    return { total, patient, insurer: total - patient };
  }

  function wrap(ctx, text, maxW) {
    const words = String(text).split(/\s+/).filter(Boolean);
    const lines = [];
    let cur = '';
    for (const w of words) {
      const t = cur ? cur + ' ' + w : w;
      if (ctx.measureText(t).width <= maxW || !cur) cur = t;
      else { lines.push(cur); cur = w; }
    }
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }


  // "Claim invoice" layout (Nice Deer style): name/date/card lines, 3-column table, boxed total.
  function drawClaim(ctx, r, st, Wmm) {
    const W = Wmm * S, m = Math.round(W * 0.05), R = W - m, L = m, inner = W - 2 * m;
    const pad = 0.3 * S;
    let y = 4 * S;
    ctx.fillStyle = '#000'; ctx.textBaseline = 'alphabetic';
    const font = (mm, w) => { ctx.font = (w || 400) + ' ' + Math.round(mm * S) + 'px ' + FONT; };
    const lh = (mm) => Math.round(mm * S * 1.4);
    const AR = /[\u0600-\u06FF]/;
    const putText = (text, mm, w, align, x, maxW) => {
      font(mm, w); ctx.textAlign = align;
      ctx.direction = AR.test(text) ? 'rtl' : 'ltr';
      const lines = wrap(ctx, text, maxW);
      lines.forEach((ln, i) => ctx.fillText(ln, x, y + lh(mm) * (i + 1)));
      return lines.length * lh(mm);
    };
    const solid = () => { ctx.save(); ctx.lineWidth = Math.max(2, S * 0.26); ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke(); ctx.restore(); };
    const dashL = () => { y += 0.8 * S; ctx.save(); ctx.setLineDash([S * 0.8, S * 0.6]); ctx.lineWidth = Math.max(2, S * 0.26); ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke(); ctx.restore(); y += 0.8 * S; };
    y += putText(st.claimName || 'صيدلية', 4.5, 700, 'center', W / 2, inner); y += 0.5 * S;
    y += putText('فاتورة مطالبة تأمين طبي', 2.9, 400, 'center', W / 2, inner); y += 0.5 * S;
    dashL();
    y += 0.5 * S;
    y += putText('الاسم: ' + (r.name || ''), 2.65, 400, 'right', R, inner) + 0.5 * S;
    y += putText('التاريخ: ' + fmtDate(r.date), 2.65, 400, 'right', R, inner) + 0.5 * S;
    y += putText('رقم الكارنيه: ' + (r.card || ''), 2.65, 400, 'right', R, inner) + 0.5 * S;
    dashL();
    const wI = inner * 0.48, wQ = inner * 0.22, wP = inner * 0.30;
    const xI = R, xQ = R - wI - wQ / 2, xP = L + wP / 2;
    y += 0.5 * S;
    y += 0.5 * S;
    putText('الصنف', 2.4, 700, 'center', R - wI / 2, wI);
    putText('العدد', 2.4, 700, 'center', xQ, wQ);
    y += putText('سعر الجمهور', 2.4, 700, 'center', xP, wP);
    y += 0.5 * S; solid();
    const one = (n) => (Number(n) || 0).toFixed(1);
    r.items.forEach((it) => {
      const q = Number(it.q) || 0, p = Number(it.p) || 0;
      y += 0.8 * S;
      const qty = one(q) + (it.u ? '/' + it.u : '');
      const h1 = putText(it.n || '', 2.65, 400, 'right', xI - pad, wI - 2 * pad);
      putText(qty, 2.65, 400, 'center', xQ, wQ);
      putText(one(q * p), 2.65, 400, 'center', xP, wP);
      y += h1 + 0.8 * S;
    });
    dashL();
    y += 0.9 * S; solid();
    const t = totals(r, 0);
    y += 0.9 * S;
    putText('المجموع:', 3.4, 700, 'right', R, inner);
    y += putText(fmt(t.total), 3.4, 700, 'left', L, inner);
    y += 0.9 * S; solid();
    y += 3 * S; dashL();
    y += 2 * S;
    return Math.ceil(y);
  }

  // Draws the receipt; returns the final y (px). ctx may be a throwaway for measuring.
  function draw(ctx, r, st, Wmm) {
    if (!(r.ins && r.ins.on) && st.layout !== 'classic') return drawClaim(ctx, r, st, Wmm);
    const W = Wmm * S, m = 2 * S, R = W - m, L = m, inner = W - 2 * m;
    const pct = Number(st.pct) || 0;
    let y = 2.5 * S;
    ctx.fillStyle = '#000';
    ctx.textBaseline = 'alphabetic';
    const font = (mm, w) => { ctx.font = (w || 400) + ' ' + Math.round(mm * S) + 'px ' + FONT; };
    const lh = (mm) => Math.round(mm * S * 1.45);
    const center = (text, mm, w) => {
      font(mm, w); ctx.direction = 'rtl'; ctx.textAlign = 'center';
      for (const ln of wrap(ctx, text, inner)) { y += lh(mm); ctx.fillText(ln, W / 2, y); }
    };
    const right = (text, mm, w) => {
      font(mm, w); ctx.direction = 'rtl'; ctx.textAlign = 'right';
      for (const ln of wrap(ctx, text, inner)) { y += lh(mm); ctx.fillText(ln, R, y); }
    };
    const pair = (rt, lt, mm, w) => {
      font(mm, w); y += lh(mm);
      ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillText(rt, R, y);
      ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.fillText(lt, L, y);
    };
    const dash = () => {
      y += 1.8 * S; ctx.save(); ctx.setLineDash([S * 0.6, S * 0.5]); ctx.lineWidth = Math.max(2, S * 0.18);
      ctx.strokeStyle = '#000'; ctx.beginPath(); ctx.moveTo(L, y); ctx.lineTo(R, y); ctx.stroke(); ctx.restore(); y += 0.8 * S;
    };

    center(st.name || 'الصيدلية', 4.0, 700);
    if (st.sub) center(st.sub, 2.7, 400);
    dash();
    const ins = r.ins && r.ins.on;
    if (!ins && r.name) right('المريض: ' + r.name, 3.0, 600);
    if (!ins && r.card) right('رقم الكارت: ' + r.card, 3.0, 600);
    pair('التاريخ', fmtDate(r.date), 3.0, 600);
    dash();
    font(2.7, 700); y += lh(2.7);
    ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillText('الصنف / الكمية × السعر', R, y);
    ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.fillText('القيمة', L, y);
    y += 0.6 * S;
    (ins && !st.showItems ? [] : r.items).forEach((it, idx) => {
      const q = Number(it.q) || 0, p = Number(it.p) || 0;
      y += 0.6 * S;
      font(3.0, 600); ctx.direction = 'rtl'; ctx.textAlign = 'right';
      for (const ln of wrap(ctx, '\u200F' + (it.n || ''), inner)) { y += lh(3.0); ctx.fillText(ln, R, y); }
      font(2.9, 400); y += lh(2.9);
      ctx.direction = 'ltr'; ctx.textAlign = 'right'; ctx.fillText(q + ' × ' + fmt(p), R, y);
      ctx.textAlign = 'left'; ctx.font = '700 ' + Math.round(2.9 * S) + 'px ' + FONT; ctx.fillText(fmt(q * p), L, y);
    });
    const insRow = (label, q, v) => {
      y += 0.6 * S;
      font(2.9, 700); y += lh(2.9); ctx.direction = 'ltr'; ctx.textAlign = 'right'; ctx.fillText(label, R, y);
      if (v != null) {
        font(2.9, 400); y += lh(2.9); ctx.direction = 'ltr'; ctx.textAlign = 'right'; ctx.fillText(q + ' × ' + fmt(v), R, y);
        ctx.textAlign = 'left'; ctx.font = '700 ' + Math.round(2.9 * S) + 'px ' + FONT; ctx.fillText(fmt(v), L, y);
      }
    };
    if (ins) {
      const v = insVals(r);
      if (st.showItems && r.items.length) y += 0.4 * S;
      insRow('No. Of Items ' + v.count + ' Co-Payment', 1, v.copay);
      insRow('Gross Amount ' + fmt1(v.gross), 1, null);
      insRow('Discount Amount', 1, v.disc);
      insRow('Net Amount', 1, v.net);
      dash();
      pair('الاجمالي', fmt(v.gross), 4.0, 700);
    } else {
    dash();
    const t = totals(r, pct);
    pair('الإجمالي', fmt(t.total), 4.0, 700);
    if (pct > 0) {
      pair('على المريض (' + pct + '%)', fmt(t.patient), 3.0, 600);
      pair('على الجهة', fmt(t.insurer), 3.0, 600);
    }
    }
    dash();
    if (st.foot) center(st.foot, 2.7, 400);
    y += 3 * S;
    return Math.ceil(y);
  }

  function renderReceipt(r, st) {
    const Wmm = Number(st.paper) || 45;
    const probe = document.createElement('canvas');
    probe.width = Wmm * S; probe.height = 10;
    const h = draw(probe.getContext('2d'), r, st, Wmm);
    const c = document.createElement('canvas');
    c.width = Wmm * S; c.height = h;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    draw(ctx, r, st, Wmm);
    return c;
  }

  // A4 pages: receipts flow into columns; returns array of 210x297 mm canvases.
  function renderA4(list, st) {
    const PW = 210 * S, PH = 297 * S, M = 6 * S, G = 3 * S;
    const cs = list.map((r) => renderReceipt(r, st));
    const colW = Math.max(...cs.map((c) => c.width));
    if (st.layout !== 'classic' && colW >= 70 * S && colW <= 95 * S) {
      // Grid matched to the pharmacy's 4-in-one A4 PDF: 2 columns (right to left), equal side margins and gap,
      // first row starting 19 mm from the top, row pitch at least 88.2 mm, no outlines.
      const gapX = Math.floor((PW - 2 * colW) / 3), top = Math.round(19 * S), minRow = Math.round(88.2 * S), padY = Math.round(4 * S);
      const pgs = []; const mk = () => { const p = document.createElement('canvas'); p.width = PW; p.height = PH; const x = p.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, PW, PH); pgs.push({ c: p, x }); return pgs[pgs.length - 1]; };
      let pg = mk(), y = top;
      for (let i = 0; i < cs.length; i += 2) {
        const row = cs.slice(i, i + 2);
        const rh = Math.max(minRow, Math.max(...row.map((c) => c.height)) + padY);
        if (y + Math.max(...row.map((c) => c.height)) > PH - M && y > top) { pg = mk(); y = top; }
        row.forEach((c, k) => { pg.x.drawImage(c, k === 0 ? PW - gapX - colW : gapX, y); });
        y += rh;
      }
      return pgs.map((q) => q.c);
    }
    const cols = Math.max(1, Math.floor((PW - 2 * M + G) / (colW + G)));
    const pages = [];
    const newPage = () => {
      const p = document.createElement('canvas'); p.width = PW; p.height = PH;
      const x = p.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, PW, PH);
      const o = { c: p, x, used: new Array(cols).fill(M) }; pages.push(o); return o;
    };
    let page = newPage();
    for (const c0 of cs) {
      let c = c0, h = c.height;
      const maxH = PH - 2 * M;
      let scale = 1;
      if (h > maxH) { scale = maxH / h; h = maxH; }
      const w = Math.round(c.width * scale);
      let best = -1;
      for (let i = 0; i < cols; i++) if (page.used[i] + h <= PH - M && (best < 0 || page.used[i] < page.used[best])) best = i;
      if (best < 0) { page = newPage(); best = 0; }
      // RTL: fill columns from the right edge
      const x0 = PW - M - (best + 1) * colW - best * G + (colW - w);
      const y0 = page.used[best];
      page.x.drawImage(c, x0, y0, w, h);
      page.x.strokeStyle = '#9ca3af'; page.x.lineWidth = 2; page.x.setLineDash([12, 8]);
      page.x.strokeRect(x0, y0, w, h);
      page.used[best] = y0 + h + G;
    }
    return pages.map((p) => p.c);
  }

  // ---- minimal PDF writer: one JPEG per page ----
  function dataUrlToBytes(u) {
    const b = atob(u.split(',')[1]); const a = new Uint8Array(b.length);
    for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a;
  }
  function makePdf(canvases) {
    const enc = new TextEncoder();
    const parts = []; const offs = []; let len = 0;
    const push = (d) => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); len += b.length; };
    const obj = (n, d) => { offs[n] = len; push(n + ' 0 obj\n'); push(d); push('\nendobj\n'); };
    push('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const n = canvases.length;
    const kids = canvases.map((_, i) => (3 + i * 3) + ' 0 R').join(' ');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Kids [' + kids + '] /Count ' + n + ' >>');
    canvases.forEach((c, i) => {
      const pg = 3 + i * 3, im = pg + 1, ct = pg + 2;
      const wpt = (c.width / S) * 72 / 25.4, hpt = (c.height / S) * 72 / 25.4;
      const jpg = dataUrlToBytes(c.toDataURL('image/jpeg', 0.92));
      obj(pg, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + wpt.toFixed(2) + ' ' + hpt.toFixed(2) + '] /Resources << /XObject << /Im0 ' + im + ' 0 R >> >> /Contents ' + ct + ' 0 R >>');
      offs[im] = len; push(im + ' 0 obj\n<< /Type /XObject /Subtype /Image /Width ' + c.width + ' /Height ' + c.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>\nstream\n'); push(jpg); push('\nendstream\nendobj\n');
      const cs = 'q ' + wpt.toFixed(2) + ' 0 0 ' + hpt.toFixed(2) + ' 0 0 cm /Im0 Do Q';
      obj(ct, '<< /Length ' + cs.length + ' >>\nstream\n' + cs + '\nendstream');
    });
    const total = 3 + n * 3;
    const xref = len;
    push('xref\n0 ' + total + '\n0000000000 65535 f \n');
    for (let i = 1; i < total; i++) push(String(offs[i]).padStart(10, '0') + ' 00000 n \n');
    push('trailer\n<< /Size ' + total + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF');
    return new Blob(parts, { type: 'application/pdf' });
  }

  window.Receipt = { S, fmt, fmtDate, totals, renderReceipt, renderA4, makePdf };
})();
