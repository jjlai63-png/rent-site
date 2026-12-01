// Offline meter reading OCR for the rent ledger.
//
// Runs entirely in the browser: no API key, no network, no Tesseract. It finds
// the row of digits on a single-meter photo, decodes each 32x48 glyph with a
// small template bank, applies the previous reading as a sanity constraint,
// and rounds the 0.1 kWh wheel half-up.
//
// Templates come from three places:
//   1. six glyphs seeded from the first real photo (2 4 7 2 3 0),
//   2. digits rendered at runtime with the device's own fonts,
//   3. glyphs the user confirms on previous bills (IndexedDB, self-learning).
(function () {
  if (window.rentMeter) return;

  const GW = 32, GH = 48;
  const MAX_UP = 2500;          // kWh a room can plausibly add in one period
  const FONT_FAMILIES = ['sans-serif', 'Arial', 'Helvetica', 'Verdana', 'Tahoma', 'Trebuchet MS', 'system-ui', 'monospace', 'Courier New', 'Georgia'];
  const SEEDS = [[2, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAAAAAAAAAAAAAQAAAQAAAAAAAAAAAQEBAQEBAQEBAQEAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"], [4, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEAAAABAQEBAQEAAAAAAAAAAAAAAAAAAAABAQEBAQEBAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQAAAAABAQEBAQEAAAAAAAAAAAAAAAAAAAEBAQEBAQEAAAAAAAEBAQEBAQAAAAAAAAAAAAAAAAEBAQEBAQEBAQAAAAAAAQEBAQEBAQAAAAAAAAAAAAAAAQEBAQEBAQEAAAAAAAABAQEBAQEBAAAAAAAAAAAAAQEBAQEBAQEBAQAAAAAAAQEBAQEBAQEAAAAAAAAAAQEBAQEBAQEBAQEAAAAAAAABAQEBAQEBAAAAAAAAAAABAQEBAQEBAQEBAAAAAAAAAAEBAQEBAQEBAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"], [7, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"], [2, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAABAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"], [3, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAEAAQEAAQAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQABAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAEBAQEBAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAQEBAQEBAQEBAAAAAAAAAAAAAQEBAQEAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"], [0, "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAQEBAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAABAQEBAAAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAAAAQEBAQEAAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAAAAQEBAQEAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAABAQEBAQAAAAAAAAAAAAAAAAAAAAABAQEBAQEAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQAAAAABAQEBAQEAAAAAAAAAAAAAAAAAAAABAQEBAQEAAAAAAAEBAQEBAQEBAAAAAAAAAAAAAAAAAAEBAQEBAQAAAAAAAQEBAQEBAQEBAQEAAAAAAAABAQEBAQEBAQEBAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"]];

  /* ---------- tiny canvas + array helpers ---------- */
  const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };
  const g2d = c => c.getContext('2d', { willReadFrequently: true });
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

  function drawTo(src, maxW) {
    const iw = src.width || src.naturalWidth || src.videoWidth || 0;
    const ih = src.height || src.naturalHeight || src.videoHeight || 0;
    if (!iw || !ih) throw new Error('empty image');
    const s = Math.min(1, maxW / iw);
    const c = mkCanvas(Math.round(iw * s), Math.round(ih * s));
    const x = g2d(c);
    x.imageSmoothingEnabled = true;
    x.imageSmoothingQuality = 'high';
    x.drawImage(src, 0, 0, c.width, c.height);
    return c;
  }

  function rotateCanvas(src, ang) {
    const co = Math.abs(Math.cos(ang)), si = Math.abs(Math.sin(ang));
    const w = Math.round(src.width * co + src.height * si);
    const h = Math.round(src.width * si + src.height * co);
    const c = mkCanvas(w, h), x = g2d(c);
    x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    x.translate(w / 2, h / 2);
    x.rotate(ang);
    x.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }

  function percentile(hist, p) {
    let total = 0;
    for (let i = 0; i < 256; i++) total += hist[i];
    const want = total * p;
    let acc = 0;
    for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc >= want) return i; }
    return 255;
  }

  // Grayscale with a percentile stretch so the same thresholds work on dim
  // and bright photos.
  function analyze(canvas) {
    const w = canvas.width, h = canvas.height;
    const d = g2d(canvas).getImageData(0, 0, w, h).data;
    const gray = new Uint8Array(w * h), hist = new Uint32Array(256);
    for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
      const v = (d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114) / 1000 | 0;
      gray[i] = v; hist[v]++;
    }
    const lo = percentile(hist, 0.02), hi = percentile(hist, 0.985);
    const span = Math.max(1, hi - lo), lut = new Uint8Array(256);
    for (let i = 0; i < 256; i++) lut[i] = clamp(Math.round((i - lo) * 255 / span), 0, 255);
    for (let i = 0; i < gray.length; i++) gray[i] = lut[gray[i]];
    return { w, h, gray, rgb: d };
  }

  /* ---------- connected components (run-length union-find) ---------- */
  function components(mask, w, h) {
    const parent = [];
    const find = x => { while (parent[x] !== x) { parent[x] = parent[parent[x]]; x = parent[x]; } return x; };
    const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[b] = a; };

    const runs = [];      // flat y,x0,x1,label
    let prev = null;
    for (let y = 0; y < h; y++) {
      const off = y * w, cur = [];
      let x = 0;
      while (x < w) {
        while (x < w && !mask[off + x]) x++;
        if (x >= w) break;
        const x0 = x;
        while (x < w && mask[off + x]) x++;
        const x1 = x - 1;
        const lab = parent.length; parent.push(lab);
        cur.push(x0, x1, lab);
        runs.push(y, x0, x1, lab);
      }
      if (prev) {
        let i = 0, j = 0;
        while (i < prev.length && j < cur.length) {
          const a0 = prev[i], a1 = prev[i + 1], al = prev[i + 2];
          const b0 = cur[j], b1 = cur[j + 1], bl = cur[j + 2];
          if (a1 < b0) i += 3;
          else if (b1 < a0) j += 3;
          else {
            union(al, bl);
            if (a1 <= b1) i += 3;
            if (b1 <= a1) j += 3;
          }
        }
      }
      prev = cur;
    }

    const agg = new Map();
    for (let k = 0; k < runs.length; k += 4) {
      const y = runs[k], x0 = runs[k + 1], x1 = runs[k + 2], r = find(runs[k + 3]);
      let a = agg.get(r);
      if (!a) { a = { x0, x1, y0: y, y1: y, area: 0 }; agg.set(r, a); }
      if (x0 < a.x0) a.x0 = x0;
      if (x1 > a.x1) a.x1 = x1;
      if (y < a.y0) a.y0 = y;
      if (y > a.y1) a.y1 = y;
      a.area += x1 - x0 + 1;
    }
    const out = [];
    for (const a of agg.values()) {
      a.w = a.x1 - a.x0 + 1; a.h = a.y1 - a.y0 + 1;
      a.cx = (a.x0 + a.x1) / 2; a.cy = (a.y0 + a.y1) / 2;
      out.push(a);
    }
    return out;
  }

  const maskAt = (gray, thr, w, h) => {
    const m = new Uint8Array(w * h);
    for (let i = 0; i < m.length; i++) m[i] = gray[i] >= thr ? 1 : 0;
    return m;
  };

  const mean = a => a.reduce((x, y) => x + y, 0) / (a.length || 1);
  const std = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) * (v - m)))); };

  /* ---------- find the digit row ---------- */
  function scoreGroup(part, thr) {
    if (part.length < 4 || part.length > 8) return null;
    part.sort((a, b) => a.cx - b.cx);
    const hs = part.map(c => c.h), xs = part.map(c => c.cx);
    const hm = mean(hs), hsd = std(hs) / Math.max(1, hm);
    const gaps = [];
    for (let i = 1; i < xs.length; i++) gaps.push(xs[i] - xs[i - 1]);
    const gm = mean(gaps), gsd = gm ? std(gaps) / gm : 1;
    const pitch = gm / Math.max(1, hm);
    let score = part.length * 10 - hsd * 45 - gsd * 30 + hm * 0.80;
    if (pitch < 1.0 || pitch > 3.0) score -= 25;
    if (part.length > 6) score -= (part.length - 6) * 10;
    return { comps: part, score, thr, hm, pitch, angle: fitAngle(part) };
  }

  function pickGroup(comps, w, h, thr) {
    const cand = [];
    for (const c of comps) {
      if (c.x0 <= 1 || c.x1 >= w - 2) continue;
      if (c.h < Math.max(16, h * 0.010) || c.h > h * 0.45) continue;
      if (c.w < 8 || c.w / c.h < 0.18 || c.w / c.h > 2.2) continue;
      if (c.area < 50) continue;
      cand.push(c);
    }
    if (cand.length < 4) return null;

    // Group by vertical overlap rather than y-centre: a hand-held photo is
    // tilted, so the digits' centres drift by tens of pixels across the row.
    const seen = new Uint8Array(cand.length), clusters = [];
    for (let i = 0; i < cand.length; i++) {
      if (seen[i]) continue;
      seen[i] = 1;
      const q = [i], group = [];
      while (q.length) {
        const k = q.pop(), a = cand[k];
        group.push(a);
        for (let j = 0; j < cand.length; j++) {
          if (seen[j]) continue;
          const b = cand[j];
          if (Math.abs(a.cx - b.cx) > Math.max(a.h, b.h) * 8) continue;
          const ov = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
          if (ov > Math.max(4, 0.35 * Math.min(a.h, b.h))) { seen[j] = 1; q.push(j); }
        }
      }
      if (group.length >= 4) clusters.push(group);
    }

    let best = null;
    for (const cl of clusters) {
      const parts = [];
      let part = [cl[0]];
      for (let i = 1; i < cl.length; i++) {
        const c = cl[i], hm = mean(part.map(x => x.h));
        if (c.cx - part[part.length - 1].cx > hm * 2.6) {
          if (part.length >= 4) parts.push(part);
          part = [c];
        } else part.push(c);
      }
      if (part.length >= 4) parts.push(part);
      for (const p of parts) {
        const g = scoreGroup(p, thr);
        if (g && (!best || g.score > best.score)) best = g;
      }
    }
    return best;
  }

  function findDigits(an, opts = {}) {
    let best = null;
    for (const thr of [140, 155, 170, 185]) {
      let comps = components(maskAt(an.gray, thr, an.w, an.h), an.w, an.h);
      if (opts.floor) {
        let maxH = 0;
        const cap = an.h * 0.45;
        for (const c of comps) {
          if (c.x0 <= 1 || c.x1 >= an.w - 2) continue;
          if (c.h < 16 || c.h > cap) continue;
          const asp = c.w / c.h;
          if (asp >= 0.18 && asp <= 2.2 && c.area >= 50 && c.h > maxH) maxH = c.h;
        }
        if (maxH > 0) { const fl = maxH * opts.floor; comps = comps.filter(c => c.h >= fl); }
      }
      const g = pickGroup(comps, an.w, an.h, thr);
      if (g && (!best || g.score > best.score)) best = g;
    }
    return best;
  }

  // The meter's display is a bright, hollow frame around a dark strip. Its
  // component bbox is a reliable region of interest; the digits inside are
  // otherwise merged with the frame at every threshold.
  function frameCandidates(an, comps) {
    const w = an.w, h = an.h;
    const out = [];
    for (const c of comps) {
      if (c.w < 0.10 * w || c.w > 0.85 * w) continue;
      if (c.h < 0.03 * h || c.h > 0.18 * h) continue;
      const asp = c.w / c.h, fill = c.area / (c.w * c.h);
      if (asp < 1.7 || asp > 7 || fill < 0.08 || fill > 0.7) continue;
      let score = Math.log(c.w * c.h);
      score += 4 * (1 - Math.min(1, Math.abs(Math.log(asp / 2.8))));
      score += 3 * (1 - Math.min(1, Math.abs(fill - 0.24) / 0.2));
      if (c.h > 0.12 * h) score -= 2;
      // The display strip is dark with bright digits; the meter case is a
      // fairly uniform bright texture. Inner contrast separates the two.
      const ix0 = Math.round(c.x0 + c.w * 0.15), ix1 = Math.round(c.x1 - c.w * 0.15);
      const iy0 = Math.round(c.y0 + c.h * 0.15), iy1 = Math.round(c.y1 - c.h * 0.15);
      const hist = new Uint32Array(256);
      let n = 0;
      for (let y = iy0; y < iy1; y += 3) for (let x = ix0; x < ix1; x += 3) { hist[an.gray[y * an.w + x]]++; n++; }
      let p20 = 0, p50 = 0, p90 = 0, acc = 0;
      if (n) {
        const q = f => { const want = n * f; let a = 0; for (let i = 0; i < 256; i++) { a += hist[i]; if (a >= want) return i; } return 255; };
        p20 = q(0.20); p50 = q(0.50); p90 = q(0.90);
      }
      score += (p90 - p20) * 0.04 - p20 * 0.015;
      out.push({ ...c, score });
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }

  const bboxIoU = (a, b) => {
    const x0 = Math.max(a.x0, b.x0), x1 = Math.min(a.x1, b.x1);
    const y0 = Math.max(a.y0, b.y0), y1 = Math.min(a.y1, b.y1);
    if (x1 < x0 || y1 < y0) return 0;
    const inter = (x1 - x0 + 1) * (y1 - y0 + 1);
    return inter / (a.w * a.h + b.w * b.h - inter);
  };

  const cropCanvas = (c, x0, y0, w, h) => {
    const o = mkCanvas(w, h);
    g2d(o).drawImage(c, x0, y0, w, h, 0, 0, o.width, o.height);
    return o;
  };

  const median = a => {
    const b = a.slice().sort((x, y) => x - y);
    return b.length ? b[(b.length - 1) >> 1] : 0;
  };

  // When one or two digit wheels are merged with a reflection/frame and the
  // component trail is short, rebuild the six cell boxes from the pitch and
  // the baseline of the digits that were found.
  function latticeCells(an, comps) {
    const cs = comps.slice().sort((a, b) => a.cx - b.cx);
    if (cs.length < 3) return null;
    const gaps = [];
    for (let i = 1; i < cs.length; i++) gaps.push(cs[i].cx - cs[i - 1].cx);
    const minGap = Math.min(...gaps);
    const base = gaps.filter(g => g < minGap * 1.6);
    const pitch = median(base);
    if (!(pitch > 0)) return null;

    const fit = get => {
      let sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (const c of cs) { const x = c.cx, y = get(c); sx += x; sy += y; sxx += x * x; sxy += x * y; }
      const n = cs.length, den = n * sxx - sx * sx;
      return den ? { a: (n * sxy - sx * sy) / den, b: (sy - ((n * sxy - sx * sy) / den) * sx) / n } : { a: 0, b: sy / n };
    };
    const topLine = fit(c => c.y0), botLine = fit(c => c.y1);
    const hm = median(cs.map(c => c.h));

    // The rightmost found digit anchors the last cell; the TATUNG display has
    // five kWh digits plus one 0.1 wheel.
    const last = cs[cs.length - 1].cx;
    const N = 6;
    const cells = [];
    for (let i = 0; i < N; i++) {
      const cx = last + (i - (N - 1)) * pitch;
      const hit = cs.find(c => Math.abs(c.cx - cx) < pitch * 0.30);
      if (hit) {
        cells.push({ x0: hit.x0, x1: hit.x1, y0: hit.y0, y1: hit.y1, h: hit.h, clean: true });
        continue;
      }
      const hw = pitch * 0.37;
      const y0 = clamp(Math.round(topLine.a * cx + topLine.b) - 8, 0, an.h - 1);
      const y1 = clamp(Math.round(botLine.a * cx + botLine.b) + 8, 0, an.h - 1);
      cells.push({
        x0: clamp(Math.round(cx - hw), 0, an.w - 1), x1: clamp(Math.round(cx + hw), 0, an.w - 1),
        y0, y1, h: Math.max(8, y1 - y0 + 1), clean: false,
      });
    }
    // Reject nonsense: cells must stay inside the strip and have sane width.
    if (cells[0].x0 <= 1 || cells[N - 1].x1 >= an.w - 2) return null;
    return cells;
  }

  function fitAngle(comps) {
    const n = comps.length;
    let sx = 0, sy = 0, sxx = 0, sxy = 0;
    for (const c of comps) { sx += c.cx; sy += c.cy; sxx += c.cx * c.cx; sxy += c.cx * c.cy; }
    const den = n * sxx - sx * sx;
    return den ? Math.atan((n * sxy - sx * sy) / den) : 0;
  }

  /* ---------- glyph normalization ---------- */
  function normalizeMask(mask, w, h) {
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (mask[y * w + x]) {
      if (x < x0) x0 = x; if (x > x1) x1 = x;
      if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < x0) return null;
    const tw = x1 - x0 + 1, th = y1 - y0 + 1;
    const s = Math.min((GW - 4) / tw, (GH - 4) / th);
    const nw = Math.max(1, Math.round(tw * s)), nh = Math.max(1, Math.round(th * s));
    const ox = (GW - nw) >> 1, oy = (GH - nh) >> 1;
    const out = new Uint8Array(GW * GH);
    for (let y = 0; y < nh; y++) {
      const sy = y0 + Math.min(th - 1, Math.floor(y * th / nh));
      for (let x = 0; x < nw; x++) {
        const sx = x0 + Math.min(tw - 1, Math.floor(x * tw / nw));
        if (mask[sy * w + sx]) out[(oy + y) * GW + ox + x] = 1;
      }
    }
    return out;
  }

  function glyphOf(an, c, thr) {
    const pad = 1;
    const x0 = clamp(c.x0 - pad, 0, an.w - 1), x1 = clamp(c.x1 + pad, 0, an.w - 1);
    const y0 = clamp(c.y0 - pad, 0, an.h - 1), y1 = clamp(c.y1 + pad, 0, an.h - 1);
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const sub = new Uint8Array(w * h);
    let rr = 0, gg = 0, bb = 0, n = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const gi = (y0 + y) * an.w + (x0 + x);
      if (an.gray[gi] >= thr) {
        sub[y * w + x] = 1;
        const ri = gi * 4;
        rr += an.rgb[ri]; gg += an.rgb[ri + 1]; bb += an.rgb[ri + 2]; n++;
      }
    }
    if (!n) return null;
    const m = normalizeMask(sub, w, h);
    if (!m) return null;
    return { m, red: (rr - (gg + bb) / 2) / n, area: n };
  }

  function dilate(m) {
    const out = new Uint8Array(GW * GH);
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
      let v = 0;
      for (let dy = -1; dy <= 1 && !v; dy++) for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy, xx = x + dx;
        if (yy >= 0 && yy < GH && xx >= 0 && xx < GW && m[yy * GW + xx]) { v = 1; break; }
      }
      out[y * GW + x] = v;
    }
    return out;
  }

  /* ---------- templates ---------- */
  const b64Bytes = s => { const t = atob(s), a = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) a[i] = t.charCodeAt(i); return a; };
  const seedTemplates = SEEDS.map(([label, b64]) => ({ label, m: b64Bytes(b64), bonus: 0.06 }));
  let synth = null, learned = [], bank = null;

  function buildSynth() {
    if (synth) return synth;
    const out = [], c = mkCanvas(140, 180), x = g2d(c);
    for (const fam of FONT_FAMILIES) for (const wt of ['400', '700']) for (let d = 0; d < 10; d++) {
      x.clearRect(0, 0, c.width, c.height);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = wt + ' 140px ' + fam;
      x.fillText(String(d), 70, 92);
      const im = x.getImageData(0, 0, c.width, c.height).data;
      const m = new Uint8Array(c.width * c.height);
      for (let i = 0, j = 3; i < m.length; i++, j += 4) m[i] = im[j] > 128 ? 1 : 0;
      const n = normalizeMask(m, c.width, c.height);
      if (!n) continue;
      out.push({ label: d, m: n, bonus: 0 });
      out.push({ label: d, m: dilate(n), bonus: 0.01 });
    }
    synth = out;
    return out;
  }

  function templates() {
    if (!bank) bank = seedTemplates.concat(learned, buildSynth());
    return bank;
  }
  const invalidate = () => { bank = null; };

  /* ---------- matching ---------- */
  function iou0(a, b) {
    let inter = 0, uni = 0;
    for (let i = 0; i < a.length; i++) { const x = a[i], y = b[i]; inter += x & y; uni += x | y; }
    return uni ? inter / uni : 0;
  }

  function iouShift(a, b) {
    let best = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      let inter = 0, uni = 0;
      for (let y = 0; y < GH; y++) {
        const ay = y * GW, by = (y + dy) * GW;
        if (y + dy < 0 || y + dy >= GH) { for (let x = 0; x < GW; x++) uni += a[ay + x]; continue; }
        for (let x = 0; x < GW; x++) {
          const av = a[ay + x];
          const xx = x + dx;
          const bv = (xx >= 0 && xx < GW) ? b[by + xx] : 0;
          inter += av & bv; uni += av | bv;
        }
      }
      if (uni && inter / uni > best) best = inter / uni;
    }
    return best;
  }

  function classify(mask, tpl) {
    const coarse = [];
    for (let i = 0; i < tpl.length; i++) coarse.push([iou0(mask, tpl[i].m), i]);
    coarse.sort((a, b) => b[0] - a[0]);
    const scores = new Float32Array(10), best = new Array(10).fill(null);
    for (let k = 0; k < coarse.length && k < 50; k++) {
      const t = tpl[coarse[k][1]];
      const s = iouShift(mask, t.m) + t.bonus;
      if (s > scores[t.label]) { scores[t.label] = s; best[t.label] = t; }
    }
    const order = [];
    for (let d = 0; d < 10; d++) order.push([scores[d], d]);
    order.sort((a, b) => b[0] - a[0]);
    return { scores, best, order };
  }

  /* ---------- previous reading constraint + half-up rounding ---------- */
  function beamRead(per, nInt, nDec, prev) {
    const cands = per.map(p => p.order.slice(0, 5).map(([s, d]) => ({ d, s })));
    let beams = [{ s: 0, ds: [] }];
    for (let i = 0; i < cands.length; i++) {
      const next = [];
      for (const b of beams) for (const c of cands[i]) next.push({ s: b.s + c.s, ds: b.ds.concat(c) });
      next.sort((a, b) => b.s - a.s);
      beams = next.slice(0, 48);
    }
    for (const b of beams) {
      let int = 0;
      for (let i = 0; i < nInt; i++) int = int * 10 + b.ds[i].d;
      const dec = nDec ? b.ds[nInt].d : 0;
      b.raw = int + dec / 10;
      b.reading = Math.round(b.raw);         // 四捨五入
      b.diff = prev == null ? null : b.reading - prev;
      let bonus = 0;
      if (b.diff != null) {
        if (b.diff >= 0 && b.diff <= MAX_UP) bonus = 0.45;
        else if (b.diff < 0) bonus = -0.9;
        else bonus = -0.25;
      }
      b.total = b.s + bonus;
    }
    beams.sort((a, b) => b.total - a.total);
    return beams[0];
  }

  /* ---------- main pipeline ---------- */
  function readCanvas(src, ctx = {}) {
    let canvas = src, an = analyze(canvas), g = null;

    // 1) Find the bright display frame and work on the dark strip inside it.
    try {
      const cands = [];
      for (const t of [150, 170, 185, 200]) {
        for (const f of frameCandidates(an, components(maskAt(an.gray, t, an.w, an.h), an.w, an.h))) {
          if (!cands.some(u => bboxIoU(u, f) > 0.7)) cands.push(f);
        }
      }
      cands.sort((a, b) => b.score - a.score);
      let best = null;
      for (const f of cands.slice(0, 5)) {
        try {
          const x0 = clamp(Math.round(f.x0 + f.w * 0.02), 0, an.w - 1);
          const x1 = clamp(Math.round(f.x1 - f.w * 0.02), 0, an.w - 1);
          const y0 = clamp(Math.round(f.y0 + f.h * 0.04), 0, an.h - 1);
          const y1 = clamp(Math.round(f.y0 + f.h * 0.77), 0, an.h - 1);
          const box = { x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
          const strip = cropCanvas(canvas, box.x0, box.y0, box.w, box.h);
          const a2 = analyze(strip), g2 = findDigits(a2, { floor: 0.66 });
          const n = g2 ? g2.comps.length : 0, hm = g2 ? g2.hm : 0;
          if (!g2 || hm < a2.h * 0.14) continue;
          const s = g2.score + hm * 1.5 + (n >= 5 && n <= 6 ? 20 : 0);
          if (!best || s > best.s) best = { s, canvas: strip, an: a2, g: g2 };
        } catch (e) {}
      }
      if (best) { canvas = best.canvas; an = best.an; g = best.g; }
    } catch (e) {}

    // 2) Fallback: digits that are not enclosed by a frame.
    if (!g) g = findDigits(an);
    if (!g) return null;

    // 3) Level the digit row, then look again.
    if (Math.abs(g.angle || 0) > 0.008 && Math.abs(g.angle) < 0.4) {
      const c = rotateCanvas(canvas, -g.angle), a = analyze(c), gg = findDigits(a);
      if (gg) { canvas = c; an = a; g = gg; }
    }
    if (!g) return null;

    let parts = g.comps.slice().sort((a, b) => a.cx - b.cx);
    if (parts.length > 6) {
      // drop the worst-fitting extra component until six remain
      while (parts.length > 6) {
        let worst = 1, worstv = 1e9;
        for (let i = 1; i < parts.length - 1; i++) {
          const v = Math.abs((parts[i].cx - parts[i - 1].cx) - (parts[i + 1].cx - parts[i].cx));
          if (v < worstv) { worstv = v; worst = i; }
        }
        parts.splice(worst, 1);
      }
    }
    if (parts.length < 3) return null;

    let boxes = parts;
    if (parts.length < 6) {
      const lat = latticeCells(an, parts);
      if (lat) boxes = lat;
    }
    if (boxes.length > 6) boxes = boxes.slice(boxes.length - 6);

    let glyphs = boxes.map(p => glyphOf(an, p, g.thr));
    if (glyphs.some(x => !x)) {
      boxes = parts; glyphs = parts.map(p => glyphOf(an, p, g.thr));
      if (glyphs.some(x => !x)) return null;
    }

    // A five-digit meter has no decimal wheel: do not let the lattice add a
    // bogus sixth cell unless the last glyph is actually the red 0.1 wheel.
    if (boxes.length === 6 && parts.length === 5 && !(glyphs[5].red > 12)) {
      boxes = parts;
      glyphs = parts.map(p => glyphOf(an, p, g.thr));
      if (glyphs.some(x => !x)) return null;
    }
    const reds = glyphs.map(x => x.red > 12);
    let nInt = boxes.length, nDec = 0;
    if (boxes.length === 6 && (reds[5] || !reds.some(Boolean))) { nInt = 5; nDec = 1; }
    else if (boxes.length === 5) { nInt = 5; nDec = 0; }
    else if (boxes.length === 6) { nInt = 6; nDec = 0; }
    else if (boxes.length > 6) { nInt = boxes.length; }

    const tpl = templates();
    const per = glyphs.slice(0, nInt + nDec).map(gl => classify(gl.m, tpl));
    const bestBeam = beamRead(per, nInt, nDec, ctx.prev);
    if (!bestBeam) return null;

    const ds = bestBeam.ds;
    let minScore = 1, minMargin = 1;
    for (let i = 0; i < ds.length; i++) {
      const o = per[i].order;
      minScore = Math.min(minScore, ds[i].s);
      if (o.length > 1) minMargin = Math.min(minMargin, o[0][0] - o[1][0]);
    }
    const warn = [];
    if (bestBeam.diff != null && (bestBeam.diff < 0 || bestBeam.diff > MAX_UP)) warn.push('與上期差距異常');
    if (nDec && (per[nInt]?.order?.[0]?.[0] || 0) < 0.42) warn.push('小數點不清楚');
    const confidence = minScore >= 0.50 && minMargin >= 0.05 && !warn.length ? 'high'
      : minScore >= 0.40 ? 'medium' : 'low';

    // crop of the digit row for the review dialog
    let crop = '';
    try {
      const pad = Math.round(g.hm * 0.35);
      const x0 = clamp(Math.round(boxes[0].x0 - pad), 0, an.w - 1);
      const x1 = clamp(Math.round(boxes[boxes.length - 1].x1 + pad), 0, an.w - 1);
      const y0 = clamp(Math.round(Math.min(...boxes.map(p => p.y0)) - pad), 0, an.h - 1);
      const y1 = clamp(Math.round(Math.max(...boxes.map(p => p.y1)) + pad), 0, an.h - 1);
      const w = x1 - x0 + 1, h = y1 - y0 + 1;
      const s = Math.min(1, 620 / w);
      const c = mkCanvas(Math.round(w * s), Math.round(h * s));
      g2d(c).drawImage(canvas, x0, y0, w, h, 0, 0, c.width, c.height);
      crop = c.toDataURL('image/jpeg', 0.85);
    } catch (e) {}

    return {
      reading: bestBeam.reading,
      raw: Math.round(bestBeam.raw * 10) / 10,
      diff: bestBeam.diff,
      confidence,
      note: warn.join('・'),
      crop,
      digits: ds.map((c, i) => ({ label: c.d, mask: Array.from(glyphs[i].m), clean: boxes[i].clean !== false })),
    };
  }

  /* ---------- self-learning (IndexedDB) ---------- */
  let dbPromise = null, learnedReady = null;
  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no indexedDB'));
      const r = indexedDB.open('rent-ocr', 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('templates')) r.result.createObjectStore('templates', { keyPath: 'id', autoIncrement: true }); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbPromise;
  }
  const idbRun = (mode, fn) => new Promise(async (res, rej) => {
    try {
      const db = await openDb();
      const t = db.transaction('templates', mode), store = t.objectStore('templates');
      const req = fn(store);
      t.oncomplete = () => res(req ? req.result : undefined);
      t.onerror = t.onabort = () => rej(t.error);
    } catch (e) { rej(e); }
  });

  function loadLearned() {
    if (!learnedReady) learnedReady = idbRun('readonly', s => s.getAll()).then(all => {
      learned = (all || []).filter(r => r && r.label >= 0 && r.label <= 9 && r.m && r.m.length === GW * GH)
        .map(r => ({ label: r.label, m: new Uint8Array(r.m), bonus: 0.12 }));
      invalidate();
    }).catch(() => {});
    return learnedReady;
  }

  function learn(digits) {
    if (!Array.isArray(digits) || !digits.length) return;
    const clean = digits.filter(d => d && d.label >= 0 && d.label <= 9 && d.clean !== false && Array.isArray(d.mask) && d.mask.length === GW * GH);
    if (!clean.length) return;
    idbRun('readonly', s => s.getAll()).then(all => {
      all = all || [];
      for (const d of clean) {
        const m = Uint8Array.from(d.mask);
        const dup = all.some(t => t.label === d.label && iou0(new Uint8Array(t.m), m) > 0.96);
        if (dup || all.length >= 600) continue;
        idbRun('readwrite', s => s.add({ label: d.label, m: Array.from(m), ts: Date.now() })).catch(() => {});
        learned.push({ label: d.label, m, bonus: 0.12 });
        all.push({ label: d.label, m: Array.from(m) });
      }
      invalidate();
    }).catch(() => {});
  }

  /* ---------- file loading ---------- */
  async function fileToBitmap(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {}
    }
    return new Promise((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error('bad image'));
      i.src = URL.createObjectURL(file);
    });
  }

  const codeErr = (code, msg) => { const e = new Error(msg || code); e.code = code; return e; };

  const sample = {
    async limits() { return { images: { mediaTypes: ['image/jpeg', 'image/png', 'image/webp'] }, floor: false }; },
    async json(prompt, opts = {}) {
      const ctx = opts.context || {};
      if (ctx.mode === 'floor') throw codeErr('not_supported', '整層電箱請改用單顆電表拍照');
      await loadLearned();
      const input = Array.isArray(opts.images) ? opts.images[0] : opts.images;
      if (!input) throw codeErr('image_rejected', '沒有照片');
      let bmp;
      try { bmp = await fileToBitmap(input); } catch (e) { throw codeErr('image_rejected', '這張照片無法讀取'); }
      const canvas = drawTo(bmp, 2000);
      const res = readCanvas(canvas, ctx);
      if (!res) throw codeErr('image_rejected', '找不到電表數字，請靠近一點重拍');
      return {
        meters: [{
          room: ctx.room || '', reading: res.reading, raw: res.raw,
          confidence: res.confidence, matchedBy: 'ocr', note: res.note, digits: res.digits,
        }],
        unassigned: [], note: res.note, crop: res.crop,
      };
    },
  };

  // Keep claude.ai's own sample capability if it exists; otherwise use this one.
  const origUse = window.claude && window.claude.use;
  window.claude = window.claude || {};
  window.claude.use = async name => {
    if (name === 'sample') {
      if (origUse) { try { const s = await origUse('sample'); if (s) return s; } catch (e) {} }
      return sample;
    }
    return origUse ? origUse(name) : null;
  };

  window.rentMeter = { readCanvas, drawTo, learn, sample, templates: () => templates().length, version: '1' };
})();

//foxconn+ jason 2026/11/30 offline reading of a whole meter box (one photo per floor)
// Whole meter box (整層電箱) reader for the TATUNG E-31 meters, fully offline.
//
//   1. find every counter window: the white hollow frame around the wheels,
//      on a 2400px copy of the photo (several thresholds, same-size / same-row
//      filter, a missing meter in a double gap is filled in as a guess);
//   2. per window, crop the full-resolution photo, level it by the frame's top
//      edge, locate the digit band (busy rows) and the 5-cell lattice (comb fit);
//   3. each cell -> 26x38 grey patch, horizontal glare / frame lines removed
//      (per-row median over the 5 cells), matched by normalised correlation
//      (±3px) against templates: 70 built-in glyphs from this building's meters
//      plus glyphs learned from confirmed readings (IndexedDB);
//   4. meters -> rooms: for each pair the best value in [prev, prev+2000] by
//      digit scores, then the cheapest assignment (brute force, <= 5 meters),
//      with the confirmed left-to-right layout of that floor as a prior;
//   5. the red 0.1 wheel rounds half-up.
// Leave-one-photo-out on the three box photos (2026/11/30): 67/70 digits.
(function () {
  if (!window.rentMeter || window.rentMeter.readFloor) return;

  const PW = 20, PH = 32, M = 3, W = PW + 2 * M, H = PH + 2 * M;
  const CELLS = [0.135, 0.28, 0.425, 0.57, 0.715, 0.867], BAND = 0.44, MAX_UP = 2000;
  const BUILTIN = [[1,"APv3Avz2BRYcCfcB/v4NBP7+/QH79/0FAAUOLUcd/f75/gf+Af37+/sCAf72+hdCTxf38vAA/PkB9uzu3/gGAQEMGFNqOfTv5gED/gMG9ffT6AYPCRYmXm459fL2ARsWHSEUAafK5wYLECZARysRGhMKEQ8NBAP+qc3tFBcfKS80MSMpIA8LCA0H/vqjyvINDxodIyMjIiAeGgwFAQH8+4Ksz+r5+xAhJSAaGxwVAQP9/fX3gaXAxdDjAyMpC/cH///e5t3W1+GIpr21ydz6JSoB7/Lo5MbAu7m8t6W/1s3l7gk2QRX79vnt4dTJycu3xt31+QELMVxnJwEHFw4A9uXu6ty9zwMPAgUxYGonERweFgoG+f347LzT8f77CCxcYzccIxcYCQH8+PLxtdfp8P4PJGFkRBMfEhIH+fbw6e/C3+buCAMZU2JIHyoQDwfv6NnY5sXZ3PMRAxVFWzYdFgwPCv705erts83i7QkFGFBiLh4ZDBAKA/Tl6PC8yt/zCQEgYG1DMjEWEfz+9+vo48vY2vgA/hVYdEohHA4N+wD6+PbkyNDe8Pf+Gkl2RhkTEQ8L//737uzW0d/z+/YQRXBYJQEEAQn8/vfq8ODY2u/68Po/blgsDAwCBfn69Ozs5Ofl9vXu9jZlTCIM//cFAQMC6+rn6+728/P3HEc1Fg/7CA0H/vv59uzv9/fy9wAHJh0HEv4KCwL+/QH/8vf3+Pb3/QIIBgEK/f4BA/r49fv2/Pj9Agn59/0HCAUC+/n98PLs8t/s6OTm69vZ4e3n3u/y5u/l6eXkyc/Tw8LEydrg5+bX4/Hp+fLn2dz19Pfp9O7y+/8CA/v5/v35+O/n6w=="],[0,"5+Xo4eX4/f4JBAgK/vn38+/s8vLr5+z3AyMgIjMzJiET+/Hf4ebn7uDlByE3a1pKYXhaUEYR8svT7Ojqz+4YLlZqPT5heWp0bz36wsTe1ePG6RpFUUIKEis/RFJhUg3dx+LY4bzYGjcqHOz0/wIIIzs4HOvJ3ODWw+ceJh4WA/r++vYSJSYi/NPT693c9AwQDwcJAAD26/oPEQ701L7Ku+P+DxIG/AAAAu/n9hISBufRvcDA0u8VFu7l/vrs69npIBoQ7trS0NXC4x4U8dby7uPj19odJwneycC0wL/3PiwA4OTe1crW5hsyCNq4rbGs4yFaUhbp3uHX2Nn8QUAq7NXMxb7vJVtUGPPz2+Xd2v1NRTXl3dbPyfAgYmE3EQnp8uTkDEVDMQ3w19fS6RVlaz0ZAfTy6uUDQFgx/vLh1tDnD1heJgrr7Onr3ewkWjkR3dXRyeUWUlwd7uH16eHT3hBXPwfT1s3J2f9UYSn55vfl39XiDU1BCd7i1NXm/ktfIfvr6/Ds3ucPVUEK3Nrb5Nr2M1Y8D/jl7O/u/StxQg7a2+fg0eknUWo2Dvn1AAUSPWo1/NXb6NfU5hRMelU5Lx8YJDVOZzP12+Dp2tPa+x5icGlgTkRXY2RiJfDe1dHY5d3j8Cpdcn98cXBzck8k7urQ0+jW0+ba+CVUZW1qUEtKIxXo4tPQ5+Ll59/uASQ3NjEcFwjv5Nnc2N3f4/bx6+z3BAkLDwT+8Nnd4OTb4N7f6+7p6fX07Nvt6vD27ffr1dDg3sLFurPEx9LUxuXR3Nzf2uDT1efvvL2xrby5s8nH07TB19rW4N7w8+fe3+Tj3d3W49/VztTr6+Th6e7k4A=="],[2,"8Obo7/kHIS0xMSsjHAX7+PDz5eTz5uwCBx82PURDQj45JBT+/Pbf3OTq8hs7O0Q5ODo4OlZEIfjw6ufZ0ezyJE04IxgSDhIZSUQt4cPAybrc1+slSSsB8urp6vkQOCrhr66yrtTE2AclDvzv1d7h4OoVHfO3rrK74uLnBxME+vfk6u3p8Q0cAMy4w8vi6+z/+/Pt8e7p5+H1Bwv/1LC8u+7z9f707foAAf30+AYPDgHdzMnA6vv8APn1/QsH/f0VHSEeCuDW2Mjj8/H+9+/w8u7qDSg4Oy4A3tbezuDZ2fDv7Obo6vwsNlFNJPjY2tjX49jW5urm3Ov0GTdSVjkb7+Di0djj3+Dr5+LY5wAjSF86Dvne3NrS19nn8Pf35vcLJERcTSoC7+fi3Nra3+ru6erm/BIzVFM0Efb69+fm3eHt8Ofm6fMKJ0hOOCP77O/04ODW1vDq7enwACtQVkQlDO3p8e/e2szM7Ork6P4YPkxGJg/27fQA7OPl287p6Oz8FTRRRzcU+vLzAAnw4fDn1+/g3v83T1RbNhYLCggSGAzp9Ovi2NjgCkhaXGJNOCsnKCwuGgDs6tnV3ewcX2NnYVxTTlVOW1MuAOrt4dzl6QhMZXNuYlVvcmVpay347uHn2uboBThif21XSVliU1JoOgbp4+je1tTmCSs+MBwgJCUgKEIlAeXY2uLe2uT9BgUB+/kAAQEPCPfk4tvc497g5PH09ejs5evx8/7l3Nvm8evo4tLT0d3l3uDn4Obp5OPr7Pb48enr4ujw4+be3Onx+vHl9gD48Oru59/l5vTm4dbc6u7w6u3/++/q8/zn4uro6Ovq3+Dk5eLl6vTv6unx8A=="],[7,"8e/x8N/X4efo6eXk5fXt4+fo6+z07ery7Ozh3dvd3drg7/Xj39/j6u/m6v4GA/739vH8/PoDJQPb0dvoxsTkCyI2LzA/LSMZJCA0Ct7L2t2ssdb8KkQ/QUtNSzpCRTcY3cTPuZWUrN0DHCglMzo+My8wLh7vtrmwmaq81+gQHx8pKygnJyYhEem0t7WfrMDZ7f4HDhITCQsQFRIDzZqVnb3M1O30+QAHCAkECRQYFgvLqaCt1fEAA/z9DxYOChIgJickF9rGytnv/QUIDhIWIBUPHDhFQTMZ6d3d+QAaFQ4bFg8dJholSmFbLxLn39Xy9hEYGBMKEhQYHDJOalw7E+DT0t3t9fn8AQEG//f/KUNgOxrv1tbFzfD6/fX9+/rz7PsoVVco/efW18LG6e/z8/nu+f4BEjpkVSoI/NzdzMLq6ur4/vT8AQwXQ2VYKAPy4uDX0+X08vv8CQb4/x5SZU0iFQHy5dnV4/f27/cFAvn8KVBeOiQWEPHs3N7p+Pvw/gcA/ww2WF43CwEL+O3k6O/29/UDFAX8DDxqZi759wX48+rp6/v37PX/8O/6SG1jIfX8/+7w6dvhAfr27ejl6exOf2Qh/wcK6ubj4dvg5vLp3N/k9kF0TBT2AALh2dzf3Nvr7erk4+L/TnRNB/IB+uLj5+Po5O3z8ezo3/FYfE/34+rw6ejo5efi5ujy6+vm9FJvRQbu4u7y6ejv5Ofk6fLs7ewAPm48Bv3u7PXv6+rk5e/r8+ns6/YxaD8D8u7s9vf+9f389/f6/Pzu+h04Iv/p9P4BAwsODBH7CRQbFwIG/Az07vUEDQ0QCgv9A/wCCQoF+/fw/Ojp+v8DBAUDAQ=="],[5,"zsm8uLu3x9DB0NHR3NLT0NDi5ee/wbm/wsXN1MjZ08/W1dzb3+Ld56qpob/N2uDo4u7k7/D1AfrPrrPAmI6guPUhMDwwLh8vKS09FsKBiKGYjKPCAz5SU01JQklHSU0r1I2Lo6evpdgGGyglJCssMCwuKhviraKgt7fB5gsOFwwPERMUDRUVA9O9urG0vrvoAwH78PPl6enr9PLt0aq0qsfW3P4JCPDr7eDl6vXz+/LTzMa30u//HSIfEPn9/fv/CgMP/Njk6OXj+AEoQDchFRYfFR4dJSMV+fwN/Ovx/ydRRyYsOz85OSw1MRn4/QwI2/IFL1NiQUZXR1BDNywhE/Pj4eXF2OsdVGZNUU44RUJDKvzw3sW8tMjM0xlhZ2JoYlJWX2U7D/PNwcG7y7fHCUlZbnNkWVxebV5OFdDAzb/NxNj2Nk5gXU9CQD5NW2Io2b3PvcfGxeU3SkEwIAwSCx1MZk3zxcTAwri51xchGvj48+vd/j5vZQXLtr/AxcHb/QL36Ozg0croHWNcBNLIw9DUy9fu9eLe4tLBxs//T2AT2MzG09PO1uz25Ojr4svS1/lCaTPqzcnTz9Le+w79/fn04OPhBUtxMf/u1MnL2eYGHCYSAvXm4fAZW34r6eDY3tjY4QA0VUAmF//7CzRifzjr1uzl2tfb/kBrZ05BLzM0TmFcKOnY6uPX39/jKGVwbWtycm9wY0ML4+fm3NrX38sCQ2Rtc3xxaVpNL/HY5ufk4djp4P8pU2FpbWNaSDkf+/sD6vf08vLw8PoaMy0sHCodCAMB8/v48vkB6dbJ2u3n5dzL5u3z+wL4CBDk6Ovg293j49zj4tLX4+jl4+bq6w=="],[0,"4eLb2uTc0s7T193Z3N3g4dvY2tne3djX2dDKys7T2NnZ3d3X1tfd3tbW0tLQzMzMzc3SzdLX2dbT1+Dg09DMz9jj5enm4dvNy8zJ1NfT29rSzcra8BAlLSMhD/HXz8PN0c3Y1tPNzvAWOE1NSlNNH/DYxcrHx9DRzs/fCzNNVVFUXWxXMPzNy8nGx83N3gQoR1dST0xZcXdvPeLW0s7N0dbzKFBdUTw4M0Ricn9jBdrS1tLX2Ps5W1IyFQUDES9TeG4c2dHW1tTcA0RVOA314+Lq/zBncS7h19za1dwISlIk8t7Y19bbFVl0OufY29rY0gJITxnq3trWyckIWnI34c/W19TR/0lOEObf4NrXzvlWbjXczNHW1M78SEwN497h1dfO9FVtL9jKy9bWzPpKUhbm3NzV0sz8V3Aw1c3L1NLP/ktUHePh2NvY2whRcDrfyMXLz8/3TlYi5+jb19LX/01tMtzFxsjQzPVTWyHz7uPb09L6UG4338nMz9XS/VRhIPry5+DW0vdTcDzizcrW2NsGWWUo+fPn4dfV8U5yPePNzdPT3QRWYib67ezi2dnuTnRH5sjM0dLdBU1fGvfr7uXc2+1Kdkvlxc7T1NsBSlwV6ufn5drX8ENySuzQ0tbS3PRDWhnn3drc2tX1O2pM+NvQ09DY8DxeLvrk1tnf2f47Z0/60c3O0NvvM1tHHPLa29/lEERmP/DJ09PO6fAmVlc8D/f39AIjVGY08NHh3tLm6Q1SXFI5LikhMENhVSjp2t/b1d/o+T9VWktEPz1HUVo9DN/f3eTe3+zuHT5KRUFFREhFQCn43N3d4tzR3N76ExkcJS4sLB8XDeTTz87PzA=="],[2,"39jY1NPJ0tfj39nW2dLT2t7c3t7e0tLT0Mjf7QMA8uLgzsjQ2tnd2tzV0tba4AQkMTcwGAfex8/V1tvb3NbO1vofP1Zjb2FeUSLqzcvPz9XSzcvlIU1lanFzZXN6ajXYyMzN0cvF0wlEWmBbVU1RZn1/YvzMys7RysfkJVphTTIiFSM5Y354IdbN0NPMxu83YVUl/+rp5eYJV3483c7O0tvM6DxfPv/j19vT0dQedk7m0NXX4dvkIj8e6uXb3tbY1wlrWu/L0tjd4uf+FQDb4dzm19TZEm5b+MvR193g4ufx7NnZ1uDW2vM6d1T5zc/T297d49/d3t7X19fnH1txQ+7Q0c/d4uHk3Nve4N3Y3Pw/aWUt487Qzt3l5OPZ4N/Y3t3rGllsVhPdz8/T3+jq4tvg3dfb4wtDbmJC/9vW1tjj5eno3d3Z3OURRGtrQg/o1djY1+Pg4uLc3NfhADdiblYm7d7W1dXV5eDd4+Ph1+wkUHBiPAnf2tPS19Xg4+Lo5ODaBkhpakcX7d/d19bc2N3h6eTX3fE5Zm1QF+7i3eHc2t3Y29rc2NfpJWRzXCz13+Db3tnX29bS2tra3QdPdGhFCuLZ2NjZ2tna1tPb3t3yKV9oRyTz2dfV2tnb29zZ1NbU5x9LYVIvAebk5ePl3tPY4NzPzcoDQ2BqUykFAQgRFQr51tbf19HPzxZTY2ZXPSYrLDlANR/l0dbO1tbXHlljY1VVTE9JUFFZRvbR083U1NYWUlpZUFVbXlhaWGNV/9HU0dHR0QQ/QEA/QEJCQkRFQUEC0dDV0dHU9R0VGhobHhwWFhoZIwLY2NXQzdTd6O738/f79/Lv7/X369PW0g=="],[1,"8vn48fTx7e4CNmk+/Pv69fP29vDy8/Lu9O3t8AZAbz/58PT29vX59PPw7/Dw7e7yBERtRfjp7vX29fj68/Ly9/Xt7PEGS3NPAuvq8vPw8fju7PDz8+7v7AtbfUsE7+jw7+3x9Ojl6unq7/PqBmJ/SAXy7fHw7u3u5OXi5ezt7OkFX31K/+/y9O/r6+vk5+bo6+3p5QVbekr56vPy7Onp6u/v8vLy8e3pBFd3TALv8/Lu6+np8fL0+Pnv7ewBWHNMAu7y8urq6+vu9PT4+fHp7ABYdEn/7vDz7enq5/D1+vn39evrA1tyTP3z8fXx6Ojl9Pj6+Pjw6+gGW29K/vL19O/n5uny9vf19fLt6QNac0cD8PTz7+nq6vT1+vf59/DoAllzSgTw7/Lt6u3q9Pb++Pr37uUDWXRWA/Lt8erp7erz9vr6+PLr6QxcdlEB7PD39PHs6/X18/n39O/pBlh0TQfv8vX69Ozt+fjz+PXz6+X/V3ZUCPL29fvy7ez4+ff49vLr5AJgelUG7vD4+vLv7vL1+fn48u/mAF14UQrt7fn69fTy7/L1+Pfv6+f5UXhbDPPz+/f08vHt7vT19e/t6flTfGIN7e33+PPx7uzs8fLz7/Hp+FJ4YBLs7fX6+Pbx6+zv8PLw7+j3TXZgFPTz9/n08/Hk6O/u8vHx6fJBc2oe8ev09fPw8uLr6+ru7fHs8DFgYRzs7PPy8PDx5+rt8O7x8OztHUNEC+/59/Pt7O7m6Ovt7PDv6uv6EA338/j19fHu8OXo6evv7e/r6OXt7Ozw8vP39PHy7O3v8PHu7fDs6Ozx7fD38/f39/Hq7e/t7O3r7unq7vPw9/zy9/P18w=="],[9,"2tXV1M3GytTd1dPS0tLV0dTW1djY1NXQy8nW5/X5/fr07N7Qy83S2dfU1c/L2u4MJzY4PToiAtzNyc/Y09LOzs/wEz1bZ1tpc102B9/K0NjSzMLD2A48ZG9rW2l7eG1E+M3L19HIvMLlLVltZVlOS2Rwf2Mj2M7X0ce+yuo8ZVxHPSgbNVN6c0vlzNrRy8jTAU1dLwv96eDsAlh6XfzA09PQ0tcbZl8c59rS1MvSOHpwGcfR1dLV1h5zXxDZ19DV09IpcnIiys7R0tfWGnFYANTQz9HU1BhrcSbNyNfd2dUMY10B1MnIztjgGGxtJ9PG1d3W0vlXaR3v3dLT7gU4cG8iz8fQ19PS8E5wRhsI+/QJJlJwbBTJyNDU0dPjNnBoRzgtICxBXHBjBcLFz9XU2tgQXXVmWVZSWFpmc134v8fM1dnX1OUXXGhsd3JvcnluTALLzMvV2tnV3vEuTVttZFlsd2lLAdHNzNvf3tzW4fslN0U/QV5xbT/1ztLP3dfZ3dfc3+0ACwooWnJmHebS19Pg2drY19jWztvj5RdhdlUJ3NbT2uPe29vT0tDM0dnnLGpvOu7S1dTb497g3dTNy8fP5QxVdF4k4NPY1tje3ODY1tPLzN/8N2t2SATZ19rZ197e2tbT2trtBRtRalwi19LV1dnV3t/a2dPc+iIySGRZOfrJ0NbY1Nba19je2tcQR1RdXz8W4MzO1NPV1dXU1dnX1BVkaGBUMAHVzs/Qz9fV1tPV0dPXBGJfTTkV7tfV19jS1NnW1dvW19roLzQe/Ofa2NrV19fT08/V2dbW2t0CCwHi2tbW2NXY2tnU1dzb2dTX2t/r8Nzb29XX2NrZ2g=="],[1,"8vT39fPz8Ovp7QIV/+rs6/H08vXw8PP08Ovv7OzuHEwp7urt7vLx9PDy8/Ty7/Lv8/EubVP86+/u8vLx8Pf18vXx8uzt8Th4Yw/p7/Hz8PLw9vP09u3v7+fxPH9jGu3w8fHw9Ovy8/jz7fDv6fI8fGIX9fb29/T27PDy9/Dw8u3t9Dl4Yw/z9Pbz7fLx8PDx9PTy8+/yPnlkD+3t8vPw8/D09/X79/f48vZGfWoW8vH3/fn47/P1+Pr4+fbz+EF7axH39vn89vPu8vP5+/v59PH3QXhmCvb39/jx7+71+Pn//fj28fc9dl0J8vn09+/r7/P4+P36+vry9zh0WQ3x9PLy5uXv8ff6+vn5+fH3OnNZCvXw8+/k5Onw+fz9+fn18PQ6cVcC9/D07uTk6vD2+f/7+vXx9DtxXAb38PPu5Ofu8vT1+vr38Or0P3NgDvHv8e/p7Ont7/Dz+PXu5/E8clwL8Ozx7+vp5uzt7vD28vLs7zZuVQfq6/Hv7+3m6+3v8vLw9O3vNm9QBenp8O/u7Onv7O3u7/Hw6u84b1QH7uzx8vHu6fHw8vPz8Ovo7TJwWAnu7O/29vTq8vPv9/bx7ejuLHJaBvDp7/f69+rx8u729/Pr6/EsbF8J8e/w+fz65+3y8PP29u3s7jFxYwzl6Oz29fbu6vPx9vn48+vuNntlDeXm7vXz8vDq8PDz9PPw6u0ueGYT6+/w9fXy8fDx9/Ly9e7r7R9vaRvs8vDy8/Lw8PP49Pf48vDqCldZGOrq6u7t6+3v8O3t9PP27ej1LDYS7eji6enj7fHz7+/w8PDw7+8LFAny9ubn6uPt8PDs6ezs8O/w8vr69+v79PPz7g=="],[2,"2dnh5vn9+/fs4t/Z2tbZ3tvg39/Y3/sLHykoJhYK9eDV0t3g3eTk49TtHS86Q0tSRjkW89HO29/a3eHf3RRJST5DVGJjY1Yn4M/W3Nja29n0OVZJLis/S1JlfV0Cys3Y193Y2gZGTDMXCRYiKEt1cifN0NjZ2NPcEUxDGQDu6vUEK2B5QOLa19rZ19saRTMC7uPi4uIJUX9W79vX297V2QoqGOzf3t7b1vBCf1/w2djb3NbW+Qf85Nnc3NbY9Ed8XuvV1tfb3Nb09Onf19fd09kLWnpS5tfQ0NfW0efp5N7Z2tvW9jFhdzrb0NDR1tXT4uLl3dzb3eMdVGpxHM7HzNHY1tDe3uDW1tnd+z1mbFsEycDIzc3Py9/c29jX3/cpWnBgO+zQy8vIy9DJ3dvV1tvuIFNpaEoc3tPR0MnR0c3V19Xb8SlSaWpLBOXe2MjNzNDS0dXU1+MCQmFsXivm2tvYz8/Nzs3Q2tzd7R5ZbWZGCN3i2dnY1dLSz9Dc3+kOQ2puVCDy2+Lg2tna09jZ0tbfBT1ia2E0+eHe4eDV19vX3dvW3PMpWWpaQQzg39vd2tjY1tje3tfjCz5na0wk/Nzi397b2tnZ2d3f2fMmT2xoRRr/6evs7OHZ29vd3d7bCT9bamBBIx0TEBQW/NzY1Nna19YeT15mZFJBRUNLUE0q3s3Q1NvX1iBNWVtmXVdbW2JhYEvlytHR29jYETpKSlJWWldaWFVWQuHEx8vR0dEDJjA1O0RNSE1PTEkl3MnP2djb3un8+wUMERISGiElIQDa0Nbf4N/l2t7k6+nn5ezp7PHz5tDR393j4OTW1t7h2dzc3tvb2d3Yz9Ti2+Dh5Q=="],[3,"09/y9u728fj28Ozy8+/Xz9TU293Z9RMcHysgGRYMAAoVB9vU09nc3dYKP0VPWU9COzgkLzkj7NHM1NTVzhViXV1hX1dPRUxaYUr+zcnPzcvKBllWT0xNS0U5XGduXf6+vMfLxMbuJiAaFhseHihfaGdQ9LGzv8K+x9jy5uHd3t3wEFlrYzritrrBw8De2NzV1MzMz+0pZ2dDE9bJ0NLRyuLe29LWzdDvKl1wVRnu0Nfa2dnP4OLh2tvV3iNUaGk//eDV4t7d1tPj5+bh3tz3S2NvZSLe1tbf2+DY1+7t6ePa3SJidXhsEdLV0tfd2dTW7vDt5NrjPHN8eXcw99zMzNbU0tTw7+3j4eYrc3hyd1ol7czIzc/Nz+zr6OPi4wVUcm5yb0oD1NPOzs3P6Oro4eLc5h1dZGZtYyfdzsvPy8zg3uTk3tjW7BQgLVp1WvG9x8jMyuLj4dre393k9erzP3tm+sLGyc7N5efj3ODh397o0tApfGwCyczN0M/f3t7h4ODf1uLV0CF5cQnGy83Oztze3d7d4ePY4NnWH3dyC8jHys7R3eDg2t3e3Nnf19QednEG0M7O0tbc7P/859jV2d3U2SV9cQfT09bY19sBKy4B3NTb3NPiMX9tDdbU2dzW2AdOVC764u7p5whMdVcA0cvN0tLPBGFzXTMcKRweRnJkLubNys3O0Mn3UW5mVUtNTFBnc0oK0cfIzsvMyeguWWRjXlhfY2hcLPPAu8LFv8DX4gU7YGlhXV1kZk4P3sDCycjFyeDf6QMnPjk2MjpFK/PXzMzQ0NLS5OLi4vILCQQACh4E5Nze3dvc3d3e4eTd3+jr5ub1/u7m4OTl4+Dh4g=="],[4,"3NfY3tvi4ufg3d3e2djg3t3f297d2drZ297g5dzV1drc2t7c3eDc3NrV19fe2t3e18/S4efe3N/a2t3Uz8/Q0drT1drW1/AOFuze4trX3tjGxs7L0s3I0MrcJ1FaE+Dm4t3X3MbHz8zUy83Kx/VXcHEq4OPf2dbYy8vS1dzT3M/TGGt7dTHh4t/V1tPW1Nzc4NTc3vRCcH97POTW3NvX093d5uTe2t/kG194fnk75NXX19TP397m5uLn5e41and3dzPh1t3W1s3i4ebi4uDjBVFuam93MOLW2dTUyuDk5tzd2+w6b2dUanQy39vY2dHJ3+Tk3t3kFmB5Tj9scjHZ2tjWyMnk4+Pa2uwuZm0qK2dzKtHS087Ew+nh4Nvd+kBwXhQdZnQn1NPVzszH59/Z2N0XXHBKBhJqdyXV1dLOy8nj2tTP8UJvZyjhBml3MtfP0svJyuLa09cTWGpcDM0HZHYw2NXY08zQ4tXV6TRnZUP3zw5ofCzT1NTXz9Pc0tYDUG1dH+nYEGt+ItLW1dPP0trY3i1oaz/94dcKbHUW2NXVzs3T29P3U3JoIfDl5BZudhzm1tDOz9fZ1Qxab2QtCf4AJ3F/QwXhzM/L1NXSEmFrYkQzLSs9cnpjI+LFzczRzc4VZGdkXFtZVV5zb2xN7cPEyMzK1xxaXVxoaGhkZG1scGT8y8rLxsjUDklSUVxdWlZYZWJjS/PEwsbBxMn2LDkzNjgwKj5XTjwf3La2vLfKzeMIDhMTCwIEMVxKFP/Yvr3EvtDS1uPh3+PV2+gqXUv93dXHxMTI2tfV3dLN0cjN0iBbTvjO1M3Iy9bi3tni2dnb2dbTEExE+8/Y2tXa2w=="],[8,"1NXOycvFx9Lb29vYzcrIy8/Ky9bbz8rEycXX7f/9BPjp2svLzM7Q2NbMxb/I2wQiMDI4LSQC1sbEztPWzsrFzOASOE1QW2FbV0MU1sDO2tvIy7vRCUJZaFlda25pak8RztLd3cnAutceUGFeSjpXX2dpXTnd0dXayr7A6ThfVj4tDyg4SV1kV/TU1tbPx8L6Umo8DfXo5+z+OWxpBc7Sz9TIyAhbahjc19PIyMwJaGkOysbN0cjLDl9o+7zQwr/Cw/pjaxrGwcvOzdAKYGf5u9HCvsHGBmFsF8DDx83P0O5Wbh/W1tDL1eknZ2YEwcXE187G2kFuUhsC+vINLVRtW/nEvsfYz8jWK2ZiSTQlGzdPY2g+3r6+wNXQzNIbZ2lhV0hFVmNwYiPNvMPC18/IzBRjbmtoZGVnb3VlKNK7w8bXz8PGF1hoZ2pgYGBnaG84z73BvNfSytIqY2hZUEM5P1lidETNtLy80tHM3ThxakouHQUTRWR2Wuq+vMHIzczrR3ddJPvn4ecUT3FwEsTBxMvLz/tYdzrs2M7Vyt0SWnwhvb/Fz8fODGx4GtDW1eDKyO5KdSPCxsjQx8sPdn8axsvP3cfNBFVwH8vKyc/FxQBreh/L0tXb1uIkYWoWzMvHx8e+50VsNPHl4N3rCEBmU/zDxsS9vLXLIGBXLxMPAwo0XWpB4b2/vLSxsLHwRmJUQDcrL05qXSTNtbO0uLWxoMwnTk5PRkNQUk827ripparLxb2sx/8pPkdCRUs/IwDQt6yts83GwcDJzvgiLR8dGhDtzsO3s7O4zc/LxM3A1PT9+PLv7dK8ubi4ur7S0dHKzsbL1NXd3N/b0sfDxsbGyg=="],[6,"19jb1tvb297d39/T2NzY2Nze5Oja3+De4N/h4dra3dTd5eDZ2dzj59ri3N3h297b1dDT2O716t7Y3d7k3+Xc3drf4tvb0+T/Hif5597g39/k6eDg2N/j3+DpETlOVBTq3d/c3OXh2d/Y1t/Y5gg6V2dnLubd29bb4+DX393X3t/9N2JwbWs67N/Z19ni5d3e4Nvg7SlnfXJiWSnw4dzd4eDf3dvi2d/8SXVyUDEfBOTa2uDZ4N7b3OTX3hZgcVs1CPzy3dXT4N3f3djf39nrL2deNwvt6OPh4Nzk2uDd293Z4hBLYDsD3NjX2Ofl4dzY3Nzf2tvtNGZaHu/d2dnc4t/W0NHY293W0/1GZ1QP7+zl2trW29HOy9zg29nZF11vVxYKDgj139DW0MvQ2tzZ1+IlanNjO0JAPiz949jPxs7R1tjX4zlvbWxrb21kXkMk68rGytTY2dTqSXNzc3J1cGVqZE77zMzM19vX1PtWenhvX2FgW2lxaRTSytLc4NfWC2J6c1o7ODg4U293PODM1N7h3tsacndfMgsGAvwbXHpi9tHQ3+Tc1xt8dzoF7Ofh1OlBd3MN0NHi6tvWIH9xJO7g4NvQ2idxdg3J1N/o29ojdmAY4Nrc0s/YFm5yAcTL1NPO0BVnUAfR19fNztUaal36xMnTy8zOEGFWF9rUz9HT6z9qUO3BzcnGxscGWFcy+eDP3u0QTmVH2brJvcO3u+tGVDwU/ebwCi9JTB/Err2/y7260ShOSTYkHBs2UEgx88S8wMjLwbjD+jU/Oz46O0tROw3QwMHA0s/NxMbhHSkyOkA1NC8a6cjDxMbb29nT198EFygtNSIiFwfl29LT0g=="],[0,"+/Lj4NnV5djd3N/e5enw7+zi5eNLOx8A6OgFAPju/wAI7v359+Th2XFWHP/s7f3+9Orx4+rW2NHZ0MnHdVsQ7uLm6eLa2eDQ08rOxcvJz85tUP/k393Y2tXW2dfYzdLM0MvPzWdL++Ho29nZ2NfRz8zHzMfNzdDKZEju4OPg19zZ2tHGzc7M1dXL0MtcQ+3Z5N7vFA4SC/TazMvOxbzFwlJA9eX6AyhBTEJDQRv60bC0usnBUybp9A4dLTg6KygzOzYOvLiyvrhMI+kGHiorKh8VEh87Pi7iua++t0Qe3vwjLhb97N7n8g44MhbPsrq8Sh3iBzQl/OPU0dnZ7i9EOevOzspQF+gNMhzs1NbW2NDoNlg/483TzE4U5xYwGerb4N3Y0ug7VkPbyc/KURHkGzwe8uHm5N3W4zxcReLL1M5ZHuQfPyjp4evp4NXiRmhA5cfOy1go9So/J+rv8+zn3u1DZEHcy9DSShT5NEMm8fH48vDg901kUuTO1ttVGv47Rir1+P317+P4U2pN48rX21YZ90BHI/b4+Pfv7gZVYz3j09vgXiQFSE0iAAP8/vf2GF5vQ+3l5OFaLRFEQR0GBwAD9+oSX3A98+vp4lkoCzxBJPz5/fnz8BNRaDPw4ePfZSsJPS4iCP/59fL2H05UGOje2uBgGv0xKiIWDf4A//4qWUP33NfP3VwW9CosLS8mJiUhKj9VLeTPzs7MYizxFiI5Qjo+M0NFRzz/ztDh3dV1J+kBBxguMDozNyckCujb2Nze2n8u+///AgoiIBseCvnk5+nZ2t/fWAnm4evu7/Hq6One1tre2NDSzskJ3b7G0dXT1dDQysvT3dDP2NvQyA=="],[1,"AgANAAYFAP7++/f7AgYIAf8EAQP2+/Lv9PHz9vv78e3r9vbx6PHt7PsE+fv39PDu7+zs6e3s6+/o6N7aAAT+APz7/vP48fLu8PHu8Ofv5+T+//z++vn/7QL79vPs7+7t6erl4/8BAv78+PvuFh4C8fDy8fHt6+/l/vwGAfz4+vczQRrw8PTu8e3v7uj+Agf8+vT68EVRL+7u8Ojr6u7o6fv/AgAA8/j1TWVC8ejp6u3q6eLi9vj5+vv3+P5FZUHy5Ofx6unm5Nb3/PwB/Pnx+DxdQPHo8vfz6unk2Pn6/gT+8u3xPl1B9Orq7fHv7+Tc/wAFBwb58vNBZk0D9vL1+/Xv5t8CAAIIB/7y8j5oTgT48vf++e/o2wcFCg4HAvT3Q21Q//Hy+fz66uXaCwgNEAsB+/tFbk376/by9/ft5doFCA8OB//+9j5rSPPx8/X27+Pe0wYNEA0KAAX+Rm5D9O/w9fbs5t7WEQ8TDwn8AQZMbkb99/n29ezm3NYUDxEPDf0CDVVuSQD5/ff06+bd2BYXFRISAQURWnRLAf78+PDm5eLaHRkaFQ4EDBFcf1gI+vf29uzp5eIfGRoTCQkSE1l6QP7++ffx7efo5BUVDg8ICQwJUHA28PL28uvo4eHcDQkFCQb+/QVPbDbu6enr5tra1tIGAwMB//bu+EdkIO7n5t7c1dXPzQD/AwH/++r1OE0L5N/h3t7Z1NDNAggHBwf++/keJvTt5/Ps6OTd29kLCwwODwIA9P7/8vTz/vjv7u3t5hEPDQ8QBwgDBwT99fLy9fDv7enoBAgGBgL8AwMB/vj59vPt7fD07uwKCQQDAv4FBAL//AgDAQD7+AL89A=="],[7,"CQAC9gH2Af8PAA3+CQ0RCAQKEx3t5OTu9fUFDyAPEyQ8JyUXAA4oONfb2+Pr9wseIiIZIzIlIhwGCQgP293Y3+Lk8v0BDwkJDwb+Bw4RBQfV2NLU1tzf5N/t7unr7ejxBQYQEdnY19XU0dHW19nY19fP1un0/AUQ2Nrb2drV09bd1NXP29bX4Onv/QXZ2+T1B///Agn9/AADFhD92+X0+trY3ipRVVNVXFZRVVJlWzzs6fL018nRMWRwZmJrbmRmaVxmXwba4eLc0dsiWWZdV1xuYlFdaGxiBdrc5N7Q2vogLiYjHiYYETJjXUHq4d/l6tze6gIBA//5+vb5Km9qMOTm4ejn3drn7eXp6Obr4/ZCemQi5OPf5eXi3uDf397h4uDS+lN1SQrn6uXj6uXh4+Hj4eXh5d8hb24o8ePj4d7m3eTh4uTd29rg6UR5Vgbf4Nre4ebf6OLp5+Hc2tcBZXw06Obm4ePo4+Tp4+bl4d3T3ihubw3l7+Xi5OPi6Ofq5+jh49vwRXZY++ru6eXf3+bn6O3q6OHk2v1ff0z87fDn4+Xm7u7s8+zp5enkJnd/Ofj09PDs8PDr6urz7+3o5f5OenIb6/X09fbw7urn6+7q5+HdDWB8T/fn8u/z9fHv4eXu7Ofo5OQncnA37O7y6+7x8erh3+Hu5Nzh3zh2Yxvl5+nv7/Ps6OXd4OXh3dziOGxL9tXa3OXe4+Pg5enz7urt4PBRcivo6Ozv7ebv5+fo5/Hy6+bn/WlwJO719/b07vLv9PDx8uzr7OoRWkMM9/z7+Pr39/n3/gT28vLx9g88D/8KEgb+AAX+8vHy++/z9O309w7u6wINEgYDCwb39A=="],[8,"vsSruNTa2+zf5u3s6uX49+/v3tjY2NPd19TZ6OLl8Ojg1fUZIC0VLPXv7PTt1tLb2+Ll1M7N1/USGw4a+vX5//nq1dbk4+LXzdHQ2vEDA/r6+wAEAfLf0Nrb4tfV19jZ0+T08/36AQkM++jT1tDN0tHT2dbK1unp+fsDCAT96tbN0MrJw8TM1NPf6evz+vXx8v76+/P99OXRycXFzdHX5e3z6OjuBidNUllWRS4Z7MLEz9DY39bb6AkeSFpVSldRWFg49eft4NLS2dwGQkZbWko5QEhXXVEb7dbTzsK/yAhVX1M1IAcJHi5HV0AV3dPLw8bOCF1hQRH45tzxBC1kVCno29fGvcEBY1Yu8eDk193kFVdhLtnS08G7vQxrSQzb09/Z3dIIUVknz8bOyMLIBF1PG+bU09bY6CthVRrNwcjFwMLjQWdOJQLu8foQQmEw4MTIzMS7xc4obGRQPURPUkpcbBTCxMzSysvL1xdicmNbYmphYm1wG8PJzM3TzsXQF2J4cWVpb2lsbWsnztLSzczHx+Q8bW5lUktRU2ViazLa1tLRzsfKC2hxTzAO/u3xLG9/T+3X1MrJv8cYblcY7eTZzsfTQHpnD+PW08PAzi10Qe3PxdHRwsAfYmD908jNvrbJLHFG69vCy8280yxSPNrAwce9uc4mZVEC5M3O1s/6Ok4dvb7Fwby0vwZJQBoO+PDxACxLRfastrq/zcTH8kBFOTs1NCo8SEgu3r7Iysn15dzuJzFCQUlSV1tSIvPa19bb1DItDfgOJT44SFVNQy8F4uDf3drXKykR9gQACBMoLhwI/fny6urr6d3w8eXS4cvM2/D86eTn6+Xl/QcG8w=="],[3,"n7/s/gIaBNjIwcDn37e70MHA29fE0/MKH0c/JhcdDxAN9dvLw7q+xO3t+f8TJzE5MTUkIx8XCfbj2cvL+/gC9voRGSEpLiAhHxUSCPzs3doHAgr/Aw4eHyYfKh8YHhgP+e/t5g0QFQ0MEiUyKyQrKB8jGBIDA/v8CxAWGhwkJC0qLSUjJDEfEwD++v3p9/oKHykjJSglJCcoLi0aAfjv+Ovx7vUDBxERHiQiLjJFOy4G6tzr+vHx8+/q8+/1/QIULEpHKwbi0Nvv7/nx9P377eXs9Cc+Skk3DPvt6Ov2+u7v+fHl2tnnJ0VUPx8P++bi6uv7+Pn77evh5QMfQUo+IBwS/Pni6/nn+f318fLyEB02OjIaDQ/5/OPf49vx9/br+BE2LygfHx4N//Py1dTf5/Lj9PIGKV5UMB8VFxH96vPL0dHM29Tp+BIuU1EvGQ8UFAfl5czW09Tf1t7r8QwvNCUbFhkbG+7l1uDY1M/Y3djd5gcXHSMdJx0jAO7N1cjSz9TX09je7gcOHCAmFRUD9M3LxdDQy8bW0NfV6vwIMEEaAPbrzcvDz9Td2NrRztLf5/Q4XSrw7+/S2crN7ykdA+Tb2uLsCk1/SOPs+s/Kx88SaFsu8ubs6wArZnxY9ur10snMy/9caFpZRS0fM0RfVDr/4+3WxMS53ClTXXFuY1JdWU4s/uLo7si+w7vG6ChKT1FUUVNGKvPS0tn2yszKydjgACozJyU4ORT20MXX1O/b29vT4uro9fz2+AEN/vbi3+Tq7Nzg8OX26ebo6efu6fz3/Obj6+ztAOvo+fXk+gXt7+Xj8vDo5NvS298Q+N3y7tPY9evu4tnr/e738Nrh5A=="],[2,"6eDp5uPq8vj6Bw4AAPrx6+nn6unr4OHm4uwCFx8sLRMSCvjw7Oju7uvh2ufr+hM2SEhJNzYjBvnv6/P46d7b9wsfOVheWFxcWT4T/Ovp8vXc1toIKEJZZFtMT11ZRhv75+ft7c3P7i9GVFRFOicwQkRJMhDy5Onpw8r9RFRNNBUFAAEPJ0M/F+rV2t66u+o0SjkS6d/j2eENMjgQ2sXIz5OOsfcJ9tKtqLSqrtcIFfW7pKGvhYGTusW5p5yYp6CoxP8N6q+ak6eMjZSfqKego6OtqLfVCRTorZ+Ypa+tsLK9wsHCxsbB3w0wL/bEvrW3zc7U1uDh5uXo3NkYSlhGA+Hd09jZ2+Tl6+fw8+7mAVFrZUIE7eni5uDe5+jq7PX06AVKeHZeJPfu7O/u4N7m5evv7efuMmt3ZTwA6fHr8PDf4OTj8/Lg5xVddmxGFvTq9vHu6uDi4OTx7OYNSXJ2ViH89vH18e3r397f7Orn/jtodWk5BfX18e7r6+7g3uLv5+gZVnVvUST89vHv7uzu693c5evnAD9kb1EkDfvz7+/v6e3q3Nzk5/otW2lWKQX//PLx8O3o6+vX2d/tGkZiYzcO+fj79vPu5+fq7dHT3gdAWGFPJwgCCAoFBPLj4uTn0NXlJVhmYEg4JCcuLCQhAeji5ObM0uYoWWVaSEY/PURBQDUR7eTi5M7S5SZNWFFMUFRPVE1MQCP34uLfyM3fHjo7P0RETkpKQTs4KPvY09Tb3e0fOzs9PjpLQDgzNC0lAu3l6OXi7ggXFxkWFx0TBwgTCQf37err6+bw+vz+BAEC/P72+P38Afvw6Obp5u3w7vDx8PHs9PD19vf9+fTs5Q=="],[3,"8fLw9g8hIiIbHRgYFxkYBf3q6err6Ob0HDdAQTY7Nzw3PkkxD+3n8eno6P0lPkRIOkFGTk5UZlgp8ef27O/sByk2Nz8yNERVYGh4ZzDt5vjm6ucBGh4eIyIgKkZjcXtYGPDk9dva4fYC/gIBBAkOL11rZT4B797sz8vZ5+bk6+zmAhs9XFY9GOzX1t3AxM/X0tHS3dwLM0dRPhX12MbU05CanaenpqWvzw0oJiIH1LqtqL21gYuLl5qUlKDbGyQaEPS8oZ+epqCKlJWfopaXsewiJxsYAsmno5yXlKyyt7zBt7nWEEBNREU3Asq/tquqz9HV19vd2+YcVHFrbWRA8N/X0c/f397f4uXj4w1BY216c2Uc7efi2+Xl4uTn4ePh9RY1UW92ek316One5+bg4+Pj4uHp+AshP216V/vl5uXk49/i5urh4ufs+AMdYHxa/eTg6eTk4ejp6d/i4OTt8ANHc1cC7OTp4+Df49rc2uDi5unn9jdsWQPr5+jh3t/f197i5+vu6+j7QG9eB+fj6OHg3e0G/+7m6Ozu7gxQc18J5t/l5ObgFVpKEuzo6O/1GVt6WwTq5eff4t0dcGs/EAUDBxAuYXNM/uPf49bY0wxfY2JJSEE7RVNrYS3x19HX1NfU/09ncGJpYl9nanNaE+XW1NfT1tPnJVhqaG1qbXFnY0wI2NPT1NPR0dbpGkVaaGVnZFVFIffPzMzQyMbCwsXWASpERklFNhjs1sbFwsbX19LQ1tryDR4cHyUW9ubg3N3a2t7a2Nbe3uTz+vPz8enf4eTl4+Di39na2OPm5Ozu6ufj4+Xn5Ofm5OXh293f6enq8O/r6Obt7O/h4uTh4A=="],[4,"3tzc39fd2tvk5N7f2dbS1NjR3tff4N7g1NzY0tXc3ODU0s7R2tXm3uPi3+PY2djS09jQ1dzd19Pd3+fg4N3b3NjV1dXW1tPjDBLx3tnd4dvY1tXW1tvX2Nna5Ak9Rgnk1M3T0drZ2OLh5uLb0+D6M1VZFuTPxsjM0NjZ5OXe3NXO5RJSaGcr6s7Iw8q/zMzb3tnb19/6KlZhZDL329PJzaO3udDZ2dja2AAqPDw8GevSzs7Gq8G/zd7e2+HfDzY+NywU7drZ3daxvrvB0tLQ4PQjRE5CLxTm1tre17a9wsjFyMjlGUtVXltHGN7FzdfRydHV2MrN2QdCZltbamMn6s7J0dDU2NjZz9P0MGRtUERobS3w3NHT0tvV3N3Y5RhdfWw9NXJyI+nh29rZ2tfa3eMFP318XSc0e3IV6uLb4t3X2tXa8SNUf20+DS17dhPs4Nnh29jY0uEBQWRyWBT1J3VxEenh3N/Y1tTR5RBXb2U//vIqc2gR5+Hg4NbV1djsHWZ2Wy79+SpzZxvt5N7d19PV2PE1bnJQFvP5JmxsJ/Ph1tTY0tLU/VBwcEsU+QYpaXQ0/9/V1drPztIQWmtnSSkbGi5ocj4W69XT1sfI0B9cYV5NRD88PmVpRiv/1sfQycjVJWJiX1tcXV9eaWtbRBHZw83JxdMeWVlZW1pcYGhobGhPEdTFzca/yQ89PkhLUUpLWGVtakwKy8THu7i+6A4TFh4wLCYnUWFXL+27trbO0tfk9fLr9goJEhJEZ1gY5szIzNPX1tff3trc5+nv+S5YPf7c1dbb09TV1dbc4eDj4d/zKlU6/uPg29rU1NfZ1tvf4ePZ1e0XLB3x4dvX0w=="],[2,"zc/Q0sfT3OXt6ejk4ebj39zR09HX29jV1OD4CRcQDAn+9u3j3NPV09LV0c7X7xktNDEzMiwgB+rc1dPSyc7I0OknTVVJOTw9RVQ7/d7RzM3Hx8ndDldkXEUrLzU/Y10c3MzDxMjJzvU3YllGNBQPJDZcX0Dw0cLCxcvWFExYQSEcAfIHIkFMTxnq2tfV2ekhREUkDA317fUTMUZRJ/Tm5trf8AkgHP33+OTq7AcdNTYR8Onv1eP6BQ8M+vX28vX9BhQyLhL8+/jI1PP+AQX79fj7AQz8HEIxEOrr4Nnb6PP7AgABAAAACB5PXD4I393S2d3j6e/z8fbq39r3SnBjKurV0dHa2+Hi4+Tb4N7X4R5ldFMF19DK0ePi4eDc39bT4PIgV3ZwNu7b18/Y4d7c3Nja2NPnFFVxdFsP3Nrb2Nzf29jZ1tvb2/9AcXVqQfjZ19nb2d3a2NfZ3d/tM29/ckoT6t3b2NbV293X19fX5yFofnte/9rd3dvX0tLa3NbX194MVnp+cjne1Nja2NjV09TU09vb+EpxeWY0++LY19fV093W09PU3eEiaXZmNfTe39XZ19TS5NnPzs/W80RqbE4a6d/e3N3Z08/b1sfHyuEsWmVXNxb9+/z67urVycjNyMrPAFtjYlA7KCIkKiUSCuDMx8vEw80HYWZcUUk+PjtARDcn7czFxr65yQdaX1hXU1BVUE9UV0L8ysPDtbC+/EJHQkVASE9DRlVUPPe/ubrHxs/7LjozNTA6Rjs0TkYxBdLKzszMz+X3AwYEAwgQDAQRDPzx1tPVz9DV4uXn7O/18/T57uzt4OLZ3NXT1NLY293c4OHf5Onn4ebZ4dzb1g=="],[6,"z8/O0svK0Nff5eLg3dnSycjFyM/Mzc7O0NPR19ne3trV1dDR0MzLzMzN0M/T1NHV0dHY0c7Qz9HSz8/KxcLGzM7MxsrLzdTQ0M3KxsrL0cq7vLvFxsK4ucTL1+Tp2sjDxsTIxMLEw8/Py76/zOYMIyD52M/NzczJxcLM4N7b4OPpGEdOQR3r1tTS0szHytfw9/oEBAk3WllFLgLr7dzY1N3o7AEIDAgNIj5MSTMgC/sE6+Lj/AYFDxcXGipBSUc8MCUUCwz7+/0ADBESHyM3SlJNQCooJxYREQYHCP4OGhUeNVZnXkQuGCApHxYRDRUW6P0DBBNDanFXLxABCBQJ/gD+BATc6+74EkZvbEUcAPLu7+PW2tre3tPi5/YRRW1qOQ0A9ere187JzM7Ozc3T8xxSb3A+HiMZDuzf187PzsvNyMvrKVtveFVFRj42COra0s/PzM3Q0us6anl+cGljXl06D+LS0M/OyM7O+ld3f392cnBvbF5C/9HNzc7Jy80MZnh8em5nYm1ta2Ip3s3Lz8nJ0RZkcnRaQjQrOFJqbj/pz8vPyczVG2VwYy3+7uPpF1ZtUvrRzc/Dx84UZWVGDuTY1NLsLltgFNPLysC/xw5fVirx2tLWztQIQlci18bFxcbXEVFSIuLX09jK0QBAWybUxci9vtoWR0wi4NHP2M3UBUVWJ9LCybq2xQRFTTDy2dLV098dT0EV0sLHtLCw2yVCNgzt3tfY5ShKMPfCvbzJyszdAy4+PiweIB8pS1ZAAdTSztDV2t7sDj1OQjpERUdFQCLp2d7Y1tnc4/EFOUk6NkJLRiwl/tXW3tjX3d3h7fUOKC4vN0AwDgTo1Nfc0w=="],[2,"2drT1NLLyMze3ePe1dzf4evh7Ojl6drXzMvU4vL3+PLj3dna5Nbj5OPq1trW2/MPJDEtJg/y497b09rW2eLP3PkRMFJgYFpeUCsN8dra1NjM3NblEU1VZmVYV2JYTS3z1tnQ18ff6+8jZV5jUURMUlFROwDW19nTv9309jVeWFY+Lzg5Q01BFtzU4NW63O8STVxALyQWIS01TFIy6tvh3rfS3RhIRxsGDQUMGBYxSjru1tDLtsTWDTAqDggNCAYCBCBCPvDJw7ezwdP6FQsABwX+AfYCGUJA8r26sKa/zuD48fD8/vP+/AwoRzrssrSsqb/Q4u7l7foF+v0HHUZQL+i1tqyxytLn7uju8v3x8gYqVFIa27ewpbfR3ebs6ejr7ezzG0ZcTQTOuqyos8je6PDh3urn+BY7YVgu58K3rqqzyNzj7+ji5+gPQVRiPgjPwre2r7jP3ODo5eHn+TlgVEcW89jUvLq1udzh3ufb3/soYmhBF/nw6dzFurq33eXc7uP0H1l0ZjP58O7s282+vrbS4Nvv8A4/cmxNF+Th5efXzL67tcTQ1u8DM2FxTRru39vo5NXHwb22v8jbARpMZ1gn6d7k5Oze1snMxLPByN0PNFliQRDX4ebr697ZyszGuMXO9TlWYmIxCOrz6/r07t/Oy9K6wNsfamtmXjIUDhH/FgwD5M/Gz7PJ6DBwdnBnUkFJRzhGOSj50ry6pc/mN3B/cW1rbHVwZmhcRgjUrq6lxecrX2pnY2V1bm5fZWZMAdS3xbTE5hQ+RUpKTFdOUUxZVUAA29Ljy9Lk/xodHBYaGyUfHygbEvDf3e3c29rp+vX89PDvAPTu9fPu4uXi6Q=="],[5,"3N7l5+LV2Nfb5Obo1srR097f3c7Ky9Lf4NXb2Nnp5t7W0tjT39bS18jLzdPn6O/p6ff28O/x8ejm2ODe2Ofh4hUoLyo0OTctJiYmIgnm2sXV4N/6QltfWmJoZ1ZSUERLJuzCrc3I1v5FX2VhVFpjWldXSE4t/dXSwrnG7jlWW1JAQEVNRUE6QSDy1ta0ucPtPVlINCQoJzAqLiozFtjLy6Wzw/E8TCoPAAP/BAUSFQnxuLm8rbvO+zs6E/nt7u3z9gAB8tujsLO3v9L9MyT57e7s4+nu8fTy1aSwsrzJz+8oHOXl8unh5eTi6fTMpbW1vNbR7jYq7/T5/ffs7+jl7s+uwbew0dL2Qi0FEQsdGP0C9ebo0rO/ra3Q2f9OOyo2MkVALCoaCvTOr6+gt9LZ/VNTWFpWYFpVVk47A8uwq53D0tsGXmZsY1tiXF9nYksS07Kzq8bJ1/9XdWxXQ0Q8PlNdUyXmtrKvxc3Q70RkUzIIAgQBG0JPSf+6tLPN3tTvM0E2EOfg4d72NUleG8W5vNrl1+YFDQbr3tbV0OUzSmMyzre62+PW3eTl4Nra193f5BtUazHFsrrW39zZ4+DZ1NHM1+HlBExmH8CvudHb4tjn4tvXzcnT3d7+P1gdvamyz87X1+n5+vHh2tnZ4QdMVxq+srDSx8XV/jEoB+/o5ukEJ2RdDbu0t9jPwtYdYlgyCQQEDzFOclwKv73C1dLH0h5sd2E1MDc9Vml3WP2/xsrJz97cBUl3f2dicHR9dm9E48DP2M3S5trhDU5vcmt4e3dgSRnPx87T2Nvn4OH5NlxmYW5mWj4W8srNy8ja2+Pe4fUaND44PDMjFvHdzdPNzw=="],[0,"39vj7uzm2+sC//339vDm5efk3N7e1+Li4u32CxkhMzUsCvDs7ejh3dzX19PkFzc9N1NubFs5GPrv6OPdysfAwvhLcWxSaXx7bFtKEeXY1NG3wLzIE11sVDxATE5HX2c+/OHY3sHL0eInW1kwGBggKCZKX04W9vDwwszV4ilTRBH79voJEDVWVCjw5N7Iy9b2O1Iy/fT08/wPJE9bOerU0rvI2f86RBv17ezx7gIVQFU158nDv9DlATY/Evjw5uvo9gk2USTYvLzN4/YKN0QU8+/r5+Xv/DRNH8exs9Tv+g1BSBDr6ebo6un3OVEjyK+x0/DyEkxABevp5vD26fU6VifUurnN4+oSTDn96OPo7vLl8TdXI9a/vM/V5wZCPvni4+ro5eP1N1om0Li+zdPjAD5B+d/f7Obn5fcvVirMr7/N2d0LQDj+493l4+Xi+zVWJc6xusrR0QpDRALn4N3h4uL6NVQiza6vxM7VAU9hDubd3uLi7fgsVCnTsK/J0tsOWFwJ3NLa5N3l9DVmNt62t8vX4BBSTvvQx9Hg1NLqOWw33rm9yNXc+lFXA9vN0NnR1P1ReDbevb/NzMrlUWAb89jY3N/tGmZ8KuHBvtHQwN5DWDgY7Ozx9xMyYmoc38fE0NrH1i5LYFQxJikqTl5hUg/cy8a80czNEE90dW1eYGB1dl0w7M64s7PH1tT2SG18f3t8e39yUR3n0K2yu8bX3esmTmFmbnJwY1AmAO3XubHM2Nva4AAcLSs9RUc5Hv3u5NfJutDY09Dc6fL17v4A/ffw5ODX0NfZ0tbX193d4NbY4NrQy9rT1tze3e7U1NfW2dDTyMvRxsK/09HN3tzR3A=="],[0,"29fh5Ofu7vD4/QD//QH89vHn4OHf2eDe4e/5BhAdIB4dEwT88eTf3eDg4t/j9BcvN0NDPz81E/zq4uDdxcG/wM3/Lzw3Ozs5OzgX9tPDwL2mm5aYtv4hGgT7BAoPEBDzvJWSkaOUlaDKBhcB4tHV3+btD/q9hYWBvbm2zfsiGevGuru8wtEMA9SSlpvf5+P6JUUn7szFysPE2hkwCsXFzNvl8wkvTSj04eXu6u33H0Ui2tfW1en7DDZNJvvv9v72+fweQyfVzdHR7fcDOk0rBvr4//Ly+CNIK8/B0NHt8v86TisE+Pf78PX0I1Arx77I2O/z/zxSLQf8+/z1+vYkVS/Gw8TY8/X8OlMuCP7//fX59ydWNM7Gwtr1+P01VC8C+wH78/j6MFk52tHP1e/y/jhXKvv0/vnv8fcqWjjUytDU8e8DQl8p/vT6/e/w9CRZNcm/yd3y9gE+Yyr69Pb37fDyJFg0ycHM5vH6ATlmL//x8vXv8vEpXT/XyM3m8/wFPGw2BvT2+Pbz7ytlSdzLz+Px+gJBbjUD9fz79u/uJmRF3cvU3+/2BElpNQL4AP7z8PYuZEHfz9fe7+8CR2Y/DAf/9/H0ATllQdvT2t/s6/c0XkwcFQP69PsPQ2I62tHX5OXv+B5MWTwvGhoYJz9gYy3b09bb4+/6DTZYVFNGSEdbbWtUF9fR0NPq7vsIIEVaY2JeXmhuYjwG2M7N0+Tp+QUPKkpYZmpmV1VKHO/Uyc7Z4OXz+AYSJzVER0AqIyME6trS1OLj5ejj9fj8AhEJBAHy/PXy5+Dg5efq5+jz8/bx9Oro8OXv8/jr6O3q6fDv9fr09Ozn4uLo5+319Onu7w=="],[1,"6ujm4+Ha3+fo5RkzC+rj6eTg6efs6ezl4N/f5u3/RFMh9ebm4Nvi5Ovo8Onh4tvi5xNmbSj77+jl4N3i4t/h39nY1dnUEGhxFeTg2NbSzszUyM/a1dXVysP/V2EQ1crPy8fIyOPd7vHm5t/T2QdhYCbz5fLu6+nl7fD+/fPr8OXsF2ljMwf+CAP+9+3w9/z+/v0K+PMpbG42EQEJBv349/D2/v4D/AH8/ipiZiwK+f/+9+3s6ff++f78+/j+IFtWIQr79/Pu39jh9P74/vj28PYgVk4YB/v6+OnXz8ruAPf+8fDx8CVSTxgD9Pv66dfOy/H89//39/fyKl1bGAL5/ffs28vS7vX6/Pnz9vYuZFsS/v/+8eHTws7r9/v59vH3+ixqWQ0ABPv34dDJzu77+fz09f3/K2tjFgL+/vzp09DW8fn3+vf7Agc3cm4kCAAD/OrX0eH19/f49vj6B0B/eCYNCwP+6djP6vb0+fv18/L9Nn57JAgMCAXv29Hv+P4B/fr69f0reHsn/QMLBfTe0fD8CgD9+/75ASN2fC3/AwoF9t/W6fQBAv7+Bfz/JX1/NhALDgTx3d7e9P4J//4G+P0mdXg3FAwPBO3g6tjy+QT+/AL3+CNvci4EBQf+6d/r1er2/QACBwD+HHN7KfP9APbw5eTT6vL3AAAC/f4Zbnov7//67ujm4d/19fwF/ffy9RZlazD3Bf7v4uPl5vr2Awz+8+/1DVhTKP3/9/Dq3tzk7/L+BwL48fv6HyoV+QP68O7b2ujx7fT+Afr1/PHsAP/4Bf348OPi8fzw9f3++Pz89+np8Pb9/Pj08Or6+fP4/Pr1/vwC/Pf4+v4F+/r/+w=="],[2,"6err5+r0AP/3AfTn5ujn5ePl4+Tp6Ozw/RszNiQvFwDu5+jl4eHi5OXk7wsiRlleU1dAMQ3r5OHi4uDh3+YJOk1aV1dVWFRMNPrh5ubq5uLX6iJFTUs3MC45Ozo3Et3f3N/Z2snrIjIqGQQD/AoMHy4V0cbGysnO1gA2PBbu6fPq8vkYOCjhz9DV2trwF0Az/+Lq8Ojp9ho8NPbl5+bk3/wULBb06+3u6ur0Gj05Au7s7OXe9f8OB/Ts6u3r6vYhRDj95+Pl4t7x9fj98urq6e3pATNHK/Dc29zc2vf59/j08O3r8O4cQ0Uh6tra3tza9vf49fPz8O3vAzNGQBbk2dfd393t7PLw7uzt7PMmPkEzB97U1Nrb2O3p7Ozq5uzvGEJCNxvy2dPY39rV6uDh4eDf5Ak8SUAnAeXX1Nrk3dTf2N/e2Nz0ME1LMwbs5t/X2eHe1t/i7+jh9jFaXUUK5eXw6d/h5+He7PL47vorY21fIuvm5/fv4+Xp5Oj6/vr1I2F4dVME7vHw+u7k4eTp7P0A+QdTeX9wL/H19PT06OPf4enq+v4BOHJ3bTX16/Xx8ejj4uHi5Ob3/SBgdGhE+uPs6+rp4OHf4+Ti5PAAQGRrVSTz6evq7OXe4Nrf4t/i3xBOW1pNMCMgGBscFQff0dXX19jbIEhPT1RPU1dWUkxIPOjMzM3O0NcWOkNITEpPU1FKS0c/6sTBw8bHygIpNj8/PEE/OTA4PDfkvbu+wMDT9hQeJCUjHBgWFx4hF9rIyMvMy9vm7O3q7u/m5ujx9O/m1dXV1tbX4eDh4+Lj4uLf3+Pj4uXl5ePk5OXj4eXo6err5eLi5OPj5+nq6ujp6Q=="],[5,"1dnZ2dzb3+Ld4ePd4eHb2tvd3N/W3ePh4NjY2dvh3Nrf4d3W2tzb3t3f7PDt5eXj4ePg4OPj59vV1tnY3OD4ER0jIR4eGhodGBcV8NTU2Na/2BRCUU9NR09MT09JTDHpxsLHy7HWIkRLREM8QUBDPz5FKNO5sbW8x+owTlZKSkhGQkRFQkk238vHx8nZ9jNUVjYvMissMDcxLynezNPU0Oj6O1JCCPj++fn6/AcDC9vR19bR8P4+Ui3y4ujm4d3g8vD53t3X2NTv+z1NIurk5OXp4ejy8e7f4djZ0uv9RFMm6+vn7eni7e/t6uTk5d/U5ftHWSfn6OXp39ng4OLn3drg3tfe8DZQHu3z7ezn5+DV2uDNxcnQ093qJ0UtHygmKCkrHv/u5cm+w8zP3O4qRk1SVFNVVFRIMg7mxsLFzczU9DZZYWJgWl5cXlRLI+rDwr7FxNUBTm5ya2thZWVpamxJDtDJwsjI2wNUeH5fOjMyMD5be2001s3O0s7c+Uh2dTTu7enp+yx2fkjd1NbX09jtITwv+dLV0tPeBWF/WenZ2NbW1tji5OPa2NvZ2NnvS3le893X09bV1tXS2dfY2Nzf2+VBeFr12tbT1NLW19HW1dTS0tXW30F2U+zT0dHTxczR3uPPycrIysnbSG5E3srIzdG+y/QdH+bFyMfEzu1VZzXQxMTIybjIE0xLEd/bzs7pBFRWHby4u7+8sbj9SU82Gg0CCh0wT0T/rq+xtLW8vNkpTklPQkhQVF5WM+S8vLu6vsnLzwZHVmZYXmFjZU4G0s3Ly8bK3eDc7itMal5aWFlPKeng397h2dvk5N7g/RQ3NCwmJxT34uPh4eLb2w=="],[0,"6OXk5+bp5+Tj4+Ti3+Hi4eHg39/q49/h4ujr9Pb5/fbl39zc3drc3Ofc2+To8wsiKSotH/ri2NjX1tfY1c/d6v0eS2FkWlpUMAXj19LS0dG/vs/wHz9YXlxQUFZNOALQycnDx7WzwfkxPz0+OjQ3PURDE8q4vLe5w8PUFEdQQTInJCo3SVEx7crKxMHX0uYlTFArAvDv9gcsUEYQ4tXRyd/e7i9FMv3f39rc4wVBUCXv2djO2uLyNkUg5t3l4eHk8jVUL+7X1M/X3vo5RB/p2OTj5eXpK1Eu3srJy97h/jhDIfLY5ubo4+UpTirXxMjJ4OH2NEMd7t3p6efh6StOKuLIy8zd3OwyQBfl4+bi4NvuLU0p5srJzOHb8zlCFOLk59/e2fEtSyjiycrP494BREYR4uPr4eTe7ChKK+LLzc/g4AlRUBjl5ufi4d3pLFMx5NXW0ePkDGBeKunp5ODi3+85Zznl2t3Z3d8BX2cx59/Z2t/l7jduOeDR0dLa2vxhbTLm29ra2+DmNXZA5tPR0NraAWpzLuXb3d7d3OQ2fEft1tXX1tb+ZXkx5dze3drZ5Td8TOzb3NzY0/NVeTnr29zd3NfnO39U8eLn39bU81FyQf7i3N/e2/pOf03u4ejhzc3tRWdVLgTs7/P/NWx3MtvY4ODExdkwXmldRCckMEJncWgT1tPW2729xQ9JXWJcVE1TYm1iSvbSzsvPtbW24h1CVFpdXWBnYVAa3MzKy86/wL/K7Rk+VGNmaWVUNvHY1dbc39HS0tPZ6AwvQURBNhr62dne3uDl4eDj4uLg7AAHCgQB7eLc3+Pi4+ne3eHi5eDh5eTo5OTh4+Hi4uDe3w=="],[2,"3+Hg4eHj5+vv9vr79Ozn5ubj4eLc39zd3+Tr+hAgHyIYAezj4d/k59zd2tvi7A4uRlNLUEouCOfb3N/f19LX2OQPTV9kZ2FmaFlDCdnW3trExcfM7S5TVE9IRklUVVUo38nO07a9ucLzMUA4JRQMEyM1Pynlt7a9wszK1xJFQyH75t3o+h04OQXGxcjU2djtLkoq8tXPydPf+SpGHtvY3eXm5fYrLgHq2tTV3N3jH0ot8eDm7fHt8xIJ7+fg3N7f3OElTTHz4eDt7u3r7Onl4+Da2d3f7zVNKuHSzuzu8Orf5uTn5Nza4OYRREoe1c3M6fHx6uDr6Ojk4eLj/zNKRBHWzM3h6evo4Ofo5eDj5vEiQkY1/9XKy+Po6e3q5ufk4uPnG0JFPxzs1c3M5+rq7Ork5ebl4QRATEYq9t7Z1NPr7ujo5+Xj6er6OlhTRxLg3+Hf4evv4+Tn5uDl/z9kaVMp89zc29rf5OXd4+ff3OcmcGpmJujZ2dbR0NXk5eDm6uXhC1l8a0362tvf2tnd3+Hl5Obp6/lMenpkI+Hg5OTi4+bk293g4+jyN3l9Ziny3ubn5eXh3uHe3dzf6BVtf3pE9OXk6OTk5uPh497e3d/9S3p5bh/w7fDx7u3z7enp2d7d4yhhcG5bKB8hJCsoHxny4+Te3uDrQllpZVpbXVtcXFZUO/LY2dza3eUxVFxWU15fX1xXVVg56c/P1tPS2xdJSkdIT1BSUEtMSzDqzMjb2tvrETU2OzY4Pj88NTg2JPLd2+Th3+32/wQG/PsAA/35/vrz4+br6ufh6OTh4eXh3+Dj4uTh3t7h6+3l4t3h4t7e5OPh4ePl5uPf3+Lm5Q=="],[5,"3dnX1tvj3+Li4+Pd3eDm5ODg4d3g2djU1uDg5uXl5uPh4OLi3dzZ1dPP0s3R6Pb49fb39fXv7/Lo4c7JxMfJxt8aOj41NzgyMjI1MiIH28a2tbK26DdMTk1OVUxFT09KPw7Vv52fmZ/cJTU3NjI8ODE9Ojcw/byyp6qur+oyRUQ+OD5AO0JDQz0Kxr61usrG9EBQMBcSEhkUEhcaFe3Gw7/V2dX+RUwG2dXX39zS0tfa0MPCxeHe2wNESf3P0Nbb2tTS1dvb08zI293XAT9D+NPU19va2Nve3uLc1sfY2tn7OkL919LR1dPP1dfW4tvYxdbY4fo6SAjj2tre3dPS1tnm2tLF1dfd+jhHDv//AgUI9+HV2uDMxsXX2tH3OEswNz08O0AwF/fg18HAxdzgyPY+VVVbWVNQVFBCLgjYv8LK4eXK+UdkaWdgWVpdXFlRL+3KyMne3tYFVHZ9YlFGSUpUbGpYC9nNxtPQ1gZRdmYqA/8GABlWdnAd3s/T2dbU/jpQIe7Z2eHd7zN6eSbi09nb3NfsDgzo2NnY3t7gF3R7K+jX2d3d3uDl4eDb4OHm6t8EZX016Nrb5d/e4d3g5d3i4+ju3Ptcfzzm29vi3tvc4OXk3+Pi6e3ZAmF7N+PX29vZ2N/8FgDl3Nff39sSanQq2dXa2NnX6SJaO/7g1drZ8jtvaBTW19HPz8vdImRZKA36AQYmXGhO9cnLycvEv80UV2RUSzw+RVRlXTDewcPV2NPO1gZNZm1vamtrb2tdGNfM0Nvb293i8ChNanNucG9pXTvx1dbY2dvf4OHiAyNEV1RSVEkqBebk4d/d3eHd29zp+AMWGRMWEv3v7evg4Q=="],[3,"4tHNzMvNzM/KzNHU0tLQz9HS1tcfEhQUEBIVGhcWFhUVDg0NDw4OCyEaIzY3Ozc4OjU3NTomFRMVFxUWGRQnVmVqYF1kWFpaXUcWDQ8RFhYUCDhmcXlzd398eXVxThMHCAUJDPjsFjpBSUdJTVZeZFk19+nl3uDk8t/7FBshIBwgMFJkYjL47efi5OLs2ejw7/X49fcfVWRXHe7j5ODf3/j2+fXz+gIDEERuaEgR+fPt6uXq8O/z8fLw8QQsV1s3DfXq6uHd2Nr49PPy8vD3HlFjQwr2+Ojo49nW2fnz9PP0+ws8ZGQzBfz86ube2tbX8+nv9PT/G0NgXkAlCPzr3dPV09Lt4ez09AEXO1ZaTkIeAOXXzcvNzO7k6/Hz9gEcQExIRTMK3tDKyMfK4dfg6u/v9AQVIS48ORDf0MvHxcbPxsrW1uPj4trX+C85FOzTycfDxcC7wczL0MzNxcbXGTcM3snBwbu8zMjJ1NnZ1dTS1dsQQx/gzszNzcvn4uXp6vHt7Onu8R9WM/Tj5OXl4vz2+wQICAMB/f4BOm9FCPj4+fn28+8HKiYVB/jv7/c7bD0C9fP38/Lu5xxWSS0R+vT3DEplL/739PDr7d/cDE5LNCIaFQ0tUlAU7+vk3NjZvLjcJDYyMDIuJTQ6JePCwru2tramnLLtFCUrMS0qKyP6t6WloKOkopuQl7jiBxUcFxcM9sqhm5mZnJyawLa3u8zuAgEBBvTRxsG/wsHAwcLh1N3Z3OHh3+Dn59rf4d7k3tvd3wL7BP8CAPj79/YA+v8A+wAA/v8CGxMUEBUTEREVEBUSFg8NDxIQEBMlGRQSFBMWFxgYHBkWEQ0MDg0NDQ=="],[2,"+fb18+/u7Obn5ujr7e/r7e/19PcgISIhFg4NB/369fDx8u7v7+/u8SckJSMcHyMgFAkEA/348vPy7+3uJyEiJDdJU1Y8IA8I//j3+fXq5+odIixQW2VkaVxFLQny9fX18ejj4PgONGBbWERBSERADuHa2NDPy8O59iBQZFxKKSg7R1cy++Lj3dbVxrv3MmJdNhX9/hIuUkoK4uXl3NfMwx1adVkbDwQBCCJWYyr6/frx7ebjHFBdNRASDgQHG1JlQQ4NBfnx8fQLKzQcFRMRBgcdVWtMHhoZDgUCBQAVIBgUEAYB/xlVXjMPDhcSCwgL+AIRCwUF9/X7JVFHDOTt/P///QPy9wP//Pjr6go6SCrgwNHd5u7v+fH09fr37uXuJ0A8CLuou8vZ3drj7O3u9PHq4w48PSTtr52zvsnKv8no4+Pm6uQRRUcp/NG8rq20urixvODf4d3e+zpKOwjiyb6xoqWpqqy05evs3/U6W1Ig5dvRy7appKWmrLX1/ffxOmVpSALi6OPWvrOysrO8xAYJAy57fWwo+fX39uPLxMLCxdHZ+f8XYH9pMPns7Ovt28bEvb/Bx9DsGUlpbTj88vHp5uTVycjAvr7AyOc2VF5bLAMJEAH9AubMx7yzs7O+1yZCRUA3LS4qHx4h8MCyoJ2en7POFTQ2MjU9PDMsLSjlspuOjpOZr8kHIiQlIyYlIh0fGdOmlpSSnKWw5gsXGhMUDxcUFxob58rJxsXS3dz4/Pn48vXx+Pv8/QHr5+ni4+799w8NCgUDAvn4+fbz9/L8/v39BxIFExwjIhwaExMKCQMAAAMDBQkSEgUdJjAwMC4lIiIhIA8JA//9AwkJAg=="],[2,"5/D8+wMHDA0VIB4bJCEhKCctNTTo8//6/QMHCgwMCAQIAQYNFBYaGubw8Ozw8vb5+v359/f19fb8/AD96erm8/789vj7+vf9+/r19vz2/vXS3PkaMzkoGgv18vPp7Ojp7Orn6JPXICw5PDkrGeK5saipqayqq6aktxI9QjksMjU6ELyhmpWWmZGUj5DiIDUhAvUDFzInzJaNhYGHgoOFhxg9Lua6t8XtITX9rJiRkpOTkpugOUH9xLKpr8P1NB/DnZaZl5unuMVLRBX59+jp6AFJWQvh6t/i4Oz9DDw5KxQOEhMWK2FwMxUcDg0ICA8gHSglIRgXICVGc2krFhIIBgUGDyENHSAkHhYcM1h4ZSIKCAMGAAERIv8PFRwZExxCaHFTDv7+/wMDBhUh8QkHFBsXKFpxZTkH+Pv6/QYIFiHyAAIKFitceHVULBUEBf4ECA0aLtno7PQSSHBxXjAXBfj29fr3AxgsvczP3CVoc1ovDgP03t3j4uHxAhu3xM70S3RoK/f38NnExcvMz9fd/8zX/kR/f0wF9fzz39HU0NbX2N8Cw90vbHpaD+jq7uXTz83FyM3P1/rPH1tnTgHm2t/d2cjLzMjLzs7V9e1GXEoP0MvQ09TMxMXHx8bDwM/uCTpCKvbR2dTj49XCr7KwsbC6yeQYLy8pDwcUEBgYBMaeop6jr8HT6RMhJywnJSktMjEWv5GYmaW2wdHcNEdOUldPUFVYWDTpxs7Q2ubo8/w3U1NWV1NgXWBdQQXx+vj9AwMJChUaJSowLDY5OTQqHBghHhwbHyUY8vDy8/7+BAkEAg4XIi8xKyknKyDw+PTy9fj+/wMEAQACChEXFRURCQ=="],[5,"+Pr+CREVFxkdJThDSlBbW1xlZmng4d/g6fL1/gUOIzg+RmNqbXN3f72/vry/xMTHzN7vCREaNz5ITVJUtba1tra5t7i9y+H8BxIrMjg/QECxsrCvs7SxsrO80+30CSMpLC0xNJuZm5icoZ6gnJyhtL3X7PH3+Pn4z8/X1dfV1dPVxKqyusvg5/H29vX1+f4ABgAA/f/duLi9zd/l7PH1+BcTFBUaGhgVEe/U0tnr9P7/AQQHDPzx+v7/AP304c7O1+Pq+Pz+/fn83NLY4+rl5eLa097g5vH6+gEEA/jU1NHW3tza19jV6unt9vr6AggH/tvZ1czT19LP19fr7eru9fv9AAb93dnYzNTU0c/X3evt5+jt8fb+BP/g2NrU3uPa1NLV5OLh5uXp+AL/B/Lv8vTv9OPe0czZ2ODk4u38BAAlIiUjIhoVAvHUw9Xc5uTn8wUQDistLiwqJysiC+LN193m6fH7DhMVLy4oJCMoNTwtA+Ho7PcACBEhISgnDfL6CRwwTk4i9PsKGB0mLDU4PQPm1+gDEi1caT4PFR4uMTg4RU1O18/Z5/X/FENaNRASERskLSw5PkHQ1+ft9fsMOk8yCQgQFB8qKTg8P8LQ3+rv8gQ0Syj6/gQNFx4bKiwxtb/M1NHX7SE1B93k7fkHCwcUHR7eysnKyMrlGif91d/l6/4HBAoREwfp29/f4f0hGe7U3OHo+gD+BQ0QNy0pKysxP0UpA/n6+woaHyMrMjQ9RkdIS1BPRiD89fr6ECAkKjJARDxQUlZXVkwp++rv/QMYHSU1OkNJIDhCQD05I/Pg6fD+CxohKTU4PUXX5Ozk6Ori19jb5fADERohKjM6Pg=="],[5,"Q0FCQkJHSUlJSUhISElKSEY0BO1aWFtdYWltb3BxbGxraW9xbVs1LSEgICQqKiUoKCcjJCIgJSktKB4fCggIDRATCw4HBAMKCwoMDRIPEhX7/P0BAwcB//T29vz9AAMDBQUMDMnIxsbHyMfHwMC/xcTHzMzOzc/K1tPPzdXV0szDu7a7v8DFwsG/v7n7/f/7/f7+6tG3tby8vby+vry7thYWHRoYGRkK687Q0M7S0tHT1NPRCQEDBQMFB/3n0c3MzdPWzs/NzNH69fP1+Pb07+PZ1tzb3d3Z19rZ4fHt6+jr6+Th3drZ2dfa2drc4ebr3+De3Nzd2NHV0tHR0M3Oztjf4evV0tHQz9PUy87Ny8jIxcfK0dXa6tHJyMzO0M/LyMjHwcLCwsbP0Nbg087L09TS0cvHxsO+vr2/wszR0NL19PX18urp3s7Iwb/BwcrS0tfQ2AEBAQAA/vrs08LFwsLFzNXb3tbeFhUVFhYWE//j1NbU1dzj5/L48PIwMDAvLDAvHwHx8vP4/AAFCxIPEjk2ODkwQUY/IhATFBUaGiEqLCcpIB0gIyE2Qz4fExMQEhgZHCElIR4aGh4bHiw/Ph8KBgwNEhMUHB0aGg4LDAsSGi8uEvj3/wIEBwoPDAcD9vDw8/T9Ew/y4ODm6uvw8fX18O3r5OHk5fEH/tvS1Nvb3ePg5+rj3+/r5+Xr+AL21c/Q19bW1dnh4tnUKCgkJSw0MCIG/AUMBQD/BAgQBARWU1NaXV1UQSsdJikfHRwmKiclMnd3en99emFCOCwxOS0xNDxCPkFbdHRyc25mPismHyczMjQvMThAP11CPzc0MSsYGhMSDxUcHB0fIScmPA=="],[1,"axL06gEWBQDq5+Xj5+Hi4Obo5uVtE/XqCjAS/uzn5OLl4+Tg4+jm42wN7+cQPx366+bk4uLi4NvZ4OLcXw3o4yFNNP3p5uXl4t3f2tnc3NpUFeXlOF1MBebk5ubh3uXf4OLZ3FEX5/JCYlcM5uDj4drd39zd4NrfQgjn/jtbVRLo5uDZ19jW1tza2eI5AeoBOFpUFO3x7N3f393i4tvd5D4J7v89ZFwX8vH36OXl7fbs5+fqQwPs+zxmXxPr6fXp4+bp7+np6OpPCPX+P25mHfL2+Off4t7m5uXv8U8M9/o6cGQf8/v149zg1Nbd3/DuUgnzAD9zaB3w8/Hn4eTe19ng7u5TBe8AQHFqGfDt6OXf2uLf3eDm6ksF6/c6cWob7e3p6N/a5uDm4uHnSA3s8zhyaSDs7erm4+Ti3uPg3+dNDvH4PnVtJPTt5ufj5Nzc3Nzf6k8G9fxCdW0i9Ovn7eTe29va3d/lVgj0+UF0bCH27+/x5uHi3dvf3+RbCfDzP3VtJPbz7vDo5eXg4uLi5VoH8PZBdmwn9vXr7Ojl5Obm4+bmVgf1/kR1ayj49PDq6OXj6OTj5uZPA/P/RHxnIvLr7+zs5OTk4+Tr61MI8vtFf1kX8vDx7u7l6ebl4uvvVwzy+kVwWBH2/PPx6+np5+bg5OlPCe35P2VYFvjz8Ozk5uLf3+Lh31IL6fY8bVMX+ejo6eTe3tzb4d7eXQ7r+UN0UxHx6enx6eHk4+Pk4uJfDukBSWpKB+jv8/Hp5eTm7uvu6lwS7AMsPiD28PPv6enj3eLn5evnUhHy+gQH+e/08Ozp6Ojk5d/i6+VNFvvt7evr6+zs7+zn7e7v5eTv5g=="],[6,"0NnX1dnR3OPd5eHW1NXc383M1NHZ3tzY2tDc7fD/69jU09rf0MzZ19fX083R0vkRGyIC287Q0dfY0t7czcnEvcr1MU5ROxXmzNLT0trT2dfKw8DK8jVUbmI6FebS0tnW1dHS08fJzuQiWF5oUib/1tLM0M/LysjLxc7b/EhjVjwdANzJycbCwb/CwsDKztciXGU9Aezn1s/JxsO/wMXIw9LR80deVxLp4eLk3dvX18rRzc7P1OAVUVY++N7X29zb3tbZytHJy83W7jBfWi714+Lo3N/h0c/M0snQztr0SWxdIwL9AwPp4+PMyMfOzM/S3wJdcWJBP0c/LAz4583IxMjN0NPeDWh2bG1vcWdQNBPozcnFxcnMzNwbbnZ0f3lzcGZWOwfb0MfLzsvK2ylzcXdzb3BsbmddOvfRxc3Q0s7iNXRvc1tQTldoZmJMDNTFy83S0OhFcWhXLA8IGThSW1Ic2MjDzNPR6ExvUiD34ubm+ixRYDXWzMjP1c/zVGw6+9zY4N3iD1BoPNPKzdHQywNgZy7n0tzm398HUmg40sfL0s/KCGhjId7U4efk4QFLZTfUyM3Q0s8FaGIO5ePj4+DgB1VnMtLLztDU0ABgZyQC6uLY0vEuamcj0M3Q0tPO9FBmWDn68PP6MmFyXA3PztLU0s/dMl5qXzNEVltpc3BE68rN0dDQzdEWWWptZXJzcXFyYibVysbQzc/N0wFIanF2d3Z3c2dEBc3Lx9DT08/R7SBcaHFwdHJjSQne0MzO09fX0M/g8CZDRUhFNB//1MzT0dTU19PU1N/d9Af9Avbh2MvH0M/S08/T0dTW39zc3dTX1M3Ly9Pa0tXS0tLW2A=="],[9,"2dnbztLc1dTV1dnW0dPSz8/Y1tHY3djR3drS1M3L09bQ09DLzdfWz9rZz8nU0Nfc08/R0cvLxsjQ1NvV2c/Kv87kAhETEAf349DAws7O1NXPy9LUAj1UXmZlYVAyBtS9wsXJzsfN0+4zYm5ucW5tal5G/L+8xcrKys3LA0dhamNjYWNhXlwkzL7DycfPytUhUl1YTkhLTE9ZWUTw0MPIxtDU/kdkVDMeCgsLHkddWQ7Sx8XH09kQUF03Aurb2eDwIVJYEsXCvL/e5xxbVBXj1tLW4+YHS18YysrExN7oGl9ZDNvYztHc4ABRZyDO0c7M3NwZXFoR5uHUztHW+FVuK9DQ0c/f2xxbThnv4dbOy8/7WWkvzcrQ0OHjF1dTLAjt5N7c7i5qZy7OysnO3tr6RmZbUDQjIS5FaXpsKs/Px87b0uYyaXJ1bWFhb3R4f2wezM7L0NjO2BVUanF5d3h7fHl4YQnHy9LT2M3T8yxSZW5zeHp6d3FU+MrN09bW0tTiBStOWV9jaG93b0fpy87P19TRz97l+xswNTJCXXVsNNfEzs7W1tHP29nX4uzx7BFNb2EYz8bS0tTX2dbd29Xb0M3aFl1rRfTL09nW1tnb0dnW1tzOyftJc2Is4MrT2NTV3tjO0tTR1NXvN3B0Sw/Wy9TY0dHf29rX2NLeCkFqeGEj583O2NbV09bT2N7q+xtEbHdqQv3NxtTa1drY1dHO4QRCYGx2cUgL2MjM2NXS1trZ29XbC1pscGdNEtrM0tfXztXR1dze3NIHTV1XPQncytLW2NbP29HS3d3a0v44QyoD4czM3NbQzszWz87c2N3V6gcJ/ODVztPh1s/R0tXV0Q=="],[7,"5evk4Orb293m4uDi39zj4Ofj4ODc493W49/e5Ozl6+7v9v/s5N/X2dbUz9j0Cg4UGhMgKTM8NhHq39bc2NLT6CdYW2FjY2dqa2xoUBLq3OPk4+sET3h5f31/eXZzcnd0Ovng5Onk8A9Xdnp9e3hxamVuc3NI+djb5NvuEVVrbW5rY1tRQ15qa1f6zdDd2ej7KTwxKywiIxkbRmNiU/fIzdzf5N/n8+3m4eDp5wI4Zl477czO2tjd3dbb29PN0NjY9jdoUhniy8/q5ODg2trb2djc5eH6Rm0/AN/Q3uno3dzf3d7e4uXl5AtXaCvu3dPe5eTc4ufi4+Xl5uPqLGplI+zd2d3k5+Lm5+Pi4uDf4vRLbFwY59bc2ubm5uXn6OTi4d3kCF5sTwjg2tzb5d3i4efp4+Hf3/AeanlD+t7f2eDd3Ojn5OPh3tzh8jNzdjXw4NzW3Nzi7ero5OTi3eLtTHhhJOfd29jW4OXm5ejr6Obc4vNfdksN4tne3tzh5+Tg5eje393iB2dwM/zi2uHe4OTq6efr6N7c3uMhbXEm8uHb4Nvf5ubp8PHm4d3e5zh1dSXs3t/h3t/i3+br6ebd29zyTn1vHuvh39/k4+Hg4+bm6OLX1/5hfGQU5eTk4ejn4+fj6efn4dbYEWl5TwHg3ePo5+Tj5OHo5+Pc2uEwcHY18N3d4ejm4+Tf4efl3dzh6ERxdCLr4ePn6Ojk5+Xn5uTi4+DxTnJsGOXj5+nu5+Xg5+nm5Obo3vRVdV8M4N/m5u3l5N/j5Ofo3+bl+FxxWwTi3+Pl6eTg6+jm5+rf4uf+WWY78OHl4N3i39zo7Ozq6ubl6AVPURHn5+vo4eDe3w=="],[7,"5urp8Ozs9Ovr8e7s7e307vPs6u/i6eTw6+r/BAkeHBcOEB4bJBDx5uXp2uHg6RM+RldXWUhJUExaSQzk5ebV2d0ES2pxdnV6bm5oW2dkIufn49vl3xVgc395fH5zdG9kZmk07uTg3ufjCkxldG1xdmplZ2Vsbj7w29rV2+P5HTFES0dJQzdAUGRnOOzb2tnd4Ono8/4OAvn6+BU0TE0u4dzc29ve4tvk3+fh2dXcFENUPBfb1dbT0tXQz9HU2NPQytASV14z9NDX2dbX1s7WztXZ19fT2RlpXirj0dnf3Nzf2ubc2dzd3eDsNnBTGN/X5u3m5OXj7uTl6eTk6RJcdU8P5eDh5+Hj5uTr4ufr4+XqNGtuRgDd29jb2dnp6Ozk4eLg4+dCamY08dXS3+Hd2efq7OXh29vh8lVwbCjs19Tg4+He5Obo5ubc2toIXHRpHejZ1d3e4+Pp5ujn5N3Y2iFic1cJ4NfV3t7l5+vu8ebd3dzrN25wQPre2trg5uXk6uzs59/e5vtKdm0x8t7e3OHm5uXk5ebk4t/j/ll2Xxrp3Nvc5ePn6Ojl5t/c3NsBZHhVBuTd2N3l5OLm7efo4tvV2g9peUv13uHf5OHi3+To6Ojh29fdJmp3M+Td4OHh4OPm7Ons593b2utHZnEY3uLe4+Tj6efs7ezh29vY8k9magnc4t7l6ubs5Ofs6uPc29j3Umpb+tXa3+To5ebk5OTm5+Hg3/9ca0Dq1tvk5ejf4OLi4+Pi4OTsD2lmGuHg3+Xk6OPj5eTq5+Hi5+0bZ2MJ4ODe4OPk5OXl4ubo5+fo7h1dVv/j3t7h4uPk5uPc3N7h5eDrDkIr9Obi5uXe4g=="],[0,"6ebm6unq6eTg29zj6Onr6O3r8PLq6OTm5Ofg3+Hg4eHf3uLj5eXt8+js4ubl5N7s8/n/8+zm4ODg5uvu4ePi6ub0ESUlMTU1MR8Q/Ons6eXc2t/y9iRARUlQTFNQQzoa8Ofl4tjh4vkRRERMU1RQUkZLSyDw2trc0d3b8ipQRUlMRkFBQVBWL/vQztC7xcXxMT81LSQdHBggOUYw+MrBx5+vwe8dJA0B/fH17PMHGhrsyr3VnLLH8hQj/u/x4ufj6f0dG/Lex9SyusLyGSD+7+bh5ubm/Cgi7d/X0am6yPMUFfbk3N7d4eT1Hx3v1tLTiZW05w8T79zg4dzm8wAiH/HTx8+BgZ7lDhHm0trc2N3u9yUf4sbEyJ+grwMqGt3Ky8vGytv8OzLtvsPCx9LaLk087+Dk4t7i8iBfTw/d4d3T2uZAUT316ens6+j0HFdSBtvh4NXT6ERUM/Pr6uvy7PIYUFAA2+Di0tboPFE29unt6vTu7hVRSQLg4uTS2ec5TEAA7O3t9PLtF1BLBeLj4tHT5DlOO//t7Oru7usXTEn/393g09XoOFY8++rr5ezs8RlPSv3g4efT3vI4Vz7+4ubk6On1IFFNA+Hm68/X8jFOOgzo6uzt5/IoUkoD3OPlztHjLEs3Jg778vXp/jhRSALa4+bO1N8sU0Q4LBcGChEsTFJFAdvi6NPb5h1LS0k7MTEwPlBaUjz44OHl2+HqCDhKVU9IRURIVF5TJu3j5eXd3eT0K0pTVVFPUkxQVUME5+jm6N7h4uoEJUZQS0pGSUZCGfHp6uTj4uTm6vP+ITk9QTMtIhP67ern5uXe3d7i8fb+CxQgGRQA9fHp5ufp6A=="],[3,"3ePe5v0WFBEKBgP+BAgH/vXs3+fg4N3nGkBAPjMrKCEcLSwbAuje4eDb2fE0SUdJSUhGQDRDRDgW6trW297Y+zk/QDxCQUNJRFpgTiPy2tDU2tfwISctKSspKD5HbHhXGOva1dDLzOQDCRodHBgSJUBvc0gI4dXSycXL4vDu/wQMAQQWPmpjKe/g1su1wrrU1drY1Nng/SM/Tj0J1c/Nzpq3s8TKzLmsrssCLSYdBOu/rLrJpsbQ0tzXyMHEAy42GQTj2LiowMTL3u/i5ePd4fgqOzgfBOfVx7jGyuTs8ujj7ObwEy83NiQNCO3b0cnK8vj48eHu8vISNDg9NBoN9tvUzMjr8vHv5eXx7AErM0NGNRT74dfNyObr8e3t4uvq+iNATFZeOgnRwr+95+Xx6+rk4eUAIT8+R3VyNerV1NDi3+jh4uHc2un3EAEEV39K99/e2t/d4uPh4+Pg3+Pr4+tFdlLz3tja2OHd5+fi4eHl5Obn7UFvVvDc2djZ4N/o5uTl4uXl6vLuNm1a+d7f3dve4eHh5+zj4eHo8ewvaFf92t7b3N7e5OTt7+nm5ufm5i9lUfjb3dvZ3N8AGhr07eLk49zkNGdO9d/i4Njc4hVaUg//5OXo8ApEZkrw3ODh2NjfAlhlOyIKAREqQV1mP+ra3N/a2N3nPWVSO0o1SVhXaV8b4dva3t3Z4egmYF9LXltga2duUPnb2dzg4dzh5wY9Y19bc3J1cmQq5tfX2+Pf3OHn8AU0SE9hXF9IIfbe3t3e49fb4+zq8/oOGRoTEgXv6ePh4Nvg1tzf5Oz49vf3+fT6/vTy6OTk3eHd3d3b6PHu6uXo6ery7u/p5eLd3g=="],[4,"9hEH3+Dh4uPj4+Ld1tvo3Nna2djw9e/a4eLk4eDe4uLm7O/c1tbb2eTo5dvc3dzY2Nfc4gkG9uPU0dbV3N/a2N3W09Lb1+D7Rz8K9dfTzd3S1M/U4tPW2Ofc9CdobiH83tHS5L/Ey9LX0dfe5eEUSXVuLfPc0tfitMDM09LUz+Dj9i5YdWI08NzU0tizvbu9xcW3z+EWQ1FhVCzry8DCw7C0sLCzs6m+4yY7O0I9F86/s8XJw8rR2dDQzd0AMTo3NzYZ0MvF0NzM09fo6OLl/x0tNC80OBvr0tfV2NLY1eLr5dwIKywgGC80D/PT1M7Jx9fd4fDz7Bw0LwgEMTQG5NTTzMzN2+bl7fQGLjwj7/czM/3gycvKz9rf5+bV9y9HRgjaAT9HDvnLvMHA6fL17+AtbG9VAugpaW4xB9XP0szp6Ovh7kZ2cjjt7i1wbi3008jMytjd298PXHJUCej1MGhqFePRysnN0Nrb9zNraizw7/c4bGcO1sbMysra3dwNTXBjFPHu7zFyaB7txszOy9rc2SlhbVoF8+vnK3JjGPjOztDO1dfhRmxrXSAXFw5FdmMiFejQz9DS1OtXb2pqW1dUTGl/a1hN/dnN1NLa8FZvaGpqbWtteXtwcmD83dXWy+DyUnFqaWdqbHBwbHBxZQXT1tXN2u1JZmxtaWViZV5pd2xN+s/U1NPT3xsfOUlEPjkyQml4Wizoz9HV1dLW8+jv/Pz38ekianxFD9zV0dbR0tPd49/f3dza0hd4fT/52dvW2NPZ2dzk5eDj4d/f/mBsJ/Df29fX29/g4ubl4+nm6ejgFUEN7uHUz9TX3N7e4eHg5+bk4dHY/Orf18zJzA=="],[7,"5uLn6Ofn4d7u8ezt6OXj5OHj5ODp4uXi3+vq6fT06/Pt5unq4ePg5erf293nEAgLBgcAB/4OFBX23dvk4eDYCSlUT1RIQjY3Q09ZTyfu19jT1s4jVlpgaWdiYl5tanViMwHg2NfRzhlUTlZeY15oX2Z4eGMzBOrc7uHeDUpCRk1RTVBNTXB2YjH34dzf4uf3JycpLCctJyYlYXJYGunk5sHI1fEA/Pr1+f/9+QlIVjb75ubox9He8fX08+3z9+r3EUFHKPHh4OPR4u/v+Pn7+Pj+7QcqQTcd7tbZ383c4+Lv7+3u8Pz5DC02FvjUys3Szt3h5/Py8O/1/AIRNzQF5dLQ0dHV5uft/v8B//0DCh8+NQbl4uHh3Nbi4Of+AP7+/AUbQ1lBDe7q5eDZ5ePg5Ofo6O/+DjZvf0oO+enc1tPl4+Lm5uXo6/IEP3V8Nfjt49jX1t7h5+br6uXo5v5Lb2wh7+ji2tzb3eHm5+jm5ubqDVpuXwrq5+LY2dvf4ujo6OXo6usjbHVRAuff39fV1+Di5ebp5Ojr7EB1dEH26d7d29jX5ebm5unj5envS3lzLfDr597i4d7n5ezp7unh5PFOemoW7eXm3eLg4Ofh6uft6OHj+V95YAvq5d/e39/m5+Pr5efh4uIFZ3RS++jm4eHg3ujn5erk5uLk5BFmcUXw5uLf3d/b4Onn6ejt6eTnG2ZyQfPp49/e39/g5uTo6Ojm5ekdZXE/++vn5eLf4N/m5efr6eTr6Rplcyv77Ojo5+Xi3+Pp5+fr5u3rH11aB/Hs5+bk49/f3+bm5Ovo7u8WRkEC8+7p4uDg3t3c4eHk6u3s8ggdKgL17Obc3OHh2Q=="],[6,"2NfW2NrY2NnWz8zQ0tLU2NjU1tLX1NbW2dbW1dPS09fW1dDU1NPVz8/V0tPW0dPT0d/r+Pzs0dHJz8nKzdXQ0dDNzNne+yE0PyLi0sbHvsjc1djZ0NPN4/olTE9VOPjWy8e9yd/P1NTX1NfwGkxiTkky/NjPx8TM08PCyNXS5Q1JZmpKNCH72dLK0dLizsfd4e8RQWBgTzIcAu/k193c3+nb1+nm/S1CRzodBfXn4eTc397o4+Pm5eD5LjY4JArz7fLy7N/c4unf5e3u5xQzNCERAfXz9fTv5t/c3dbf5+/+JzMqC/739u/s6+Xh2M3M0Nnh6w0xNx4KAwH/+fTu6N/W1NTR3uf1Gjw/IxkVGRgOBPr159nd3dXr8P8xU1VIRUNDRjomGQHbzc7Lz93bCVNzcm1ycXN3cFpKGNXNycLM1NQSYXBwdXd2e397cFwn0M3Gws7W1x5laGhoXFdYWWJyYz/lyr6+0dLaJ2heVDMZFBAOKl5kUf/MubzR0ts0bls+A/Tz8ewCRGVZBNTBv8/T2jptYiTv5Onp6PImYV0E08W/ztPZMmtcC+bc3+jq4xZbWgnQxMPO0doqZ1cC4dzd5+LXFVpYEs/ExM7P2iRpYBTj3efl1dYeV1QQzcjI0M7YCl9iMfzo7Onj+z5YTgXNyczLytbrP1dOMBAA/AczW1tD89HFyMrK0eg6ZVhPOjAyPVRjYDnh0cfEzcvM3y1kXFtbWF9iZWdbJ9bNx8nPy87gCTBPXmZsbmxgXTf9zMbGy8/P0N7u8RdCS1JRSTom+trMyMjJz9LQ0tzU5QMIDhEZDfPe1c/OzczQ0c3V29Pj5OXp7fTq4NvUzsvLyA=="],[1,"+Pb4+fP4ECkvG/Xz8Ozo7O/w6/T48/X59/gYPkUm7+vt7unp7vDn7fLx7fP29BdRVSPv5uvp6ezk5uPk7vPw9fjxI2RmJPbp6eDr8+Pi4+bx+/7//QI/dmcs9u/t4+ft6uvq5+zy+wL+DEd/YB717e7r4uDw7u/q3tX2AP0GO3JZEvPp7Ozn5PDw8fPc1P0VChNHd14aBv8GAPvz9/35/cvd/BYKGExyURsNBBEOAu31++/yvNv/Cg8dUG5PGg4BCQoE7/L07eu90QIMESVZak8YDAMCAP3u6unm57vTAQ0FGVJhQxILBQH+7+nl3+HfsdX7A/wIRVo/DwUF+/Ll39/R3NSr1gL6BApGX0QMAgL47tzW4M/Y0q/ZBPwHD0hmRAUGBPrx19ff0trZpM/4/fcNUWtIAQUL/fLf4d/g5N6fyfD79RFRbkcGBBAC+N/g4OPm36HM+fgAGFFvQxAJDw8E5+Pn4eLir9MC+gMdVHJJFQsMFw3u5ebk6OXD6AgABSZeelUXDRAVEvDq6ezw7L/rDAcII2J8ThsPEBQP9+/y7evmu+kFEAgeXn9KFRYSFg369vXu6uHH8PsB+hZTe1UbEQ0JBvL18ffs3831+vPyD09vUxwOCAgB8O3r8eXmzesEAPsZWWtQEAUGBvnv6OLg4+3K3P4H+w5PXUMF/PwE9uTk2tnf5Mff/fz7/DhHIwH/9gkB3ePa3NzdyOMG+wP9Gx8GAAX4BAHh5+Hk3+C21gAAAf8H/vH/Afbz8eTs5Onh5bbO7/j39P709v/59vj07Pfz7uTmw8/g8vP0+/YDCv4AAPfx9fzz9OfM2N/3AwgAAQIIB/316e7s8O7v5w=="],[9,"0tfZ3+Dc3OHr2tzq1tbY1NfV29rW1tva3+sBDiUYDB356Nnc19PW09DX3NPsIkBAWV5OTzgb4ubSz9HNytbZ2glXY1pwcWFiZEr54srHx83Dzdv9QGhfXmhZV2RzXSPiwsbI0MLa5iNkXz82LyY2PGNrTfzOztjSyNzsLmBBFwbx6vwEPmdQ/9TN083T3QFIajP07eLg9PUzal4U6eLp5c7YDVNmLd7W3Or37iFfXRzo6ezm098TVFwo8uLg+PXxF1hUFdzn6+Hc7xdPUhn96+Xv6PMcVVMP1dXaz+zzEE5UHfDk1c/c+SpUTf3KyMm+5OkER1Aw/uzc1eYLNVNG9bq8ubHc6QM8S08zDP/7DTNFWEf8ubitrNzl9ydMYFg4JSY1SFJdRO66urOu3NvkA0NjYltTVVVaYls+0Lm6uLrZ29zcEU1UVmBfVVxjVC3Dtraywtve1srlGSQ6Uk5GVGJZIMy3t7vG4OHg1Njr8wsPDSpVX08A1b69ycrp6erj3+Ph7NPiIF5sSujSxcvUz/Xw6ODf5Nfh0ew4bXND68/Gy8vK+evn4+Hg1+LeCll1XiD31cjGxcnw6vLu5tzc4fg/bHI89Pjj1cfKyfTz9PDn3uoBKmBwZxri8ebc0MzQ8vHx8ufp/DBkenBL+tzp39HOz9Xi5Obm6QkmV3l2YBvt49zSxcHKzt7d3tnwMVx5e2E58u/s0svDwsrJ4uDp7Ac9aX9sQQ/r8eXX08TExcXf5uvyESxPYEIc/fDv4eDWyLq6wtzj3OX6Cy8g/eX45efr5drQw8LH4d3T5+jwCOXW0OXf4+/k39XOz8fd1tbj4uDf5Ofg3N3i7uTY3M/e0g=="],[0,"0tLP1c7W3N7l7eDZ3N3T0s/T0NvQzs/QzN37DRMhFQX67NjZ0tPO2M7FycrN+jFATV1TPSkV7NjQ0M7UxsHH1PpEa2l1empjZV0f5cfEx8+3wM33T396bnBmW2Nwd0v+v7q9vsrN2SxsclU5KB8rPEtgXP+4ubeyz8zcRmVQHgDt7/cOJllqD7issLHLzvlbc0f+6+3w8gUgZH063cvR08LLBFNtN/Xq7e3u+BJScTnj3N/bydUKUmIp+vTs7e3zDUVnLt/k4tfT6RBMXSTw6+bs6e8AN1wk29nLv8/uE0xeIeXf4Obk7PEsUA/OwrWrz+ELVFUO3Njc29ra5yZPBsO0rqni6BBZUwTg29zX19DgMlQNwLKsqtfgGVxR/Nrc29jR0eE5WhK7q6ivy9YTWkz819za2tPX8T1hHMCpqrPQ0/9SVBLa29nZ2tP0N2Eox662vtTVAmBjFOPe3dXZ0+s4YijEsbu/2uEQbWYG6ebd2dvY8ERoJMO3uLzg5xRqYwni5tzg3eH6Rm4o1sTDwuTqEVpSEdvh3NvY4vg6byvayca/2ukeY1QI3uLg2tzfBEh2NsjJy8DJ2h10agbf4t/a5OMMXHg3xczMy8vN/nF1Me3d293o4BVnby3JycXO0MTmZXpkF+rg6vb2O3RhFc7Gx9HHv+NUdXNQGv4EHDVnelr1ycXFyszD2TpscXNONDNIZnluTuDFxsTD1NXWBFNxfGxvYFx0c1Ac2MXCwsPR2tTZFkZoa3NfWmVNIO7ewbq7w9TU3NjpE0VZV1JHQhv14tvCwsLG0tbT2dvrGCMrLh0Q7OXYzsDLzMvO1cfY5tTn2ufz5+XW6uDTx9DX1A=="],[5,"5u3i4Obi4OPj5Ovl5ejz8u/d2NrY3dng8vv3BwAIAf8GCgUJ/dna19nX2O8jMjI/PUMzLjQyMCwX3tvc39vZC1RfXWZpZF9aXFVtZCnf3tnO0dMITl9aVFxYVVthaH9zGdLVvK2zu+w+TT0nLSguN0E6RjHvtLKgoqeq4Dsv/u7u6vny9/Pz38+po6K3vcb8TTDc0NHS3NDV4ODW0cbFwMLA0Q5WP+TPzs7Wx9be6ufe2NXOzMnTE1ZE/d3V1eHT397r5+vf3tnN1toVTzD25d/h6u7w6unb4OTn48vO2wpEKv7x8fn///js7+TV19nSydLZ9zouGAkTGhET/+fm3sm9w7rL3eQEQzc4NkNDNzMs/OLaxLW0tMvd6RtWR05cYl5UWFoz9ODEs6iv0eTwLGRdXmVlYFRna1oh8LqkpLPb6PcwaWxlS0ZTRU5VYUUErpuktdzk6ydnaVoYAikWGzBdZDO8p6yv2uHgC0tCLfDQ8unqD1VzWNGzs7Ta5uLgEwz33dLg5+MCRXRg4727wtnl5NHn7+Lc3d3i6PQqbWPrwcLI3uXn5ODi4OHc3dnu6BtfX+3JyMrb4ODk4drp6uDc2PDnGlxU5MTBzuDa4uLq7//g497N3eMgZ1HYu7zP5dzl8hUlENPS1szW9ztpT9fAu8vd2eAJUFYo2czS2+IVVWZJ17+8w9bT2fxcak4SAwcHEz9gbTvMwsnF0dDT4z1vZV1WV1BfamxpFr/O0s/Hy8zhFVdnbm1tc3ppZjjxxdXKz8DOyOH8Ll9oX2NoZldOAu3Uy8XSydTL4PYLO0M7QDo8QC3s793Dz9bf3tvm7gD68g4DDRUD8eLl2czS0w=="],[5,"4N7h4+fu5+Xk5+ri4+DV5/Le3eDb3OHh8AQBAAIDEv8CA/b99+DZ3NjY3t0LNC43NUJMNzdCRD0a8NjW1tbV1iVmW2Vga3Rtb3V7cEP/1NHHzs/gLntxdGllb3JxeHFeN+zPy7G1wt4mZE5KPzhEQzM/OjIU08K5o5ioxBpKG/Pt8gIJ9vn07uG4oJy0oa/UM14fzMbV1+Tg4+POyLCkocW8wPBFbB7Gx9jGxs7Q3cXGsrOzy8/Q8URnDc7W49HK0svbz9rLxcvI2ODgNFEA3N7k197f3eHl8uLQ3MTb5eI3RP/s5+zn6vDm6O704NjayNbf7kQ8DQYDCQsLCezs5eTW1s/H2Nz5Tk86Ozg+QEM0Cfra1szExMPZ2/VOYVxiXGBbXlU3It/Xybq8yNzf90xrbWxmTE5WXVtR9NzAuLHK3ecIWXZyYUgxNC9IYmYSyK6qrcze6Q1fcm82CBIVBhNLbkLRqauy0OTsAEFPQ/rX7/bm3xpuZfyysbTX6/D3CxEF29Lf59rbAW5yF766wN7t7vPr5+fZ2djh2uYIa3YewMHJ4/Ly5+jk4+Xe2ubd3ANsfCXHxc3i5uXc497p7eXd5Nza7GN/LtLCy+Df3dTf6PDn7OLj2d7uXHgt1cbN5eTg2u0RDe7z5Nvf5gZlbh7LyMzk5+De+SoxCfbo2uf2I2hb/bjGyeDa3NsAMUAqEQwBABU5ZEXdt9DY2c/Z3AhBVVRRVk0yMjtRIM7C3uTMys7d/D1ncnl1bWFQOC77w8LMztHPydrvGVRteW5lZ19DEufIzMfB29rS1+37ME9ZWU1LSTfw1tnd0cfo6Ond5+oBDQwVDQoHAd3c6Ovg1Q=="],[1,"8vXw9fQHFgn49/f6+Pr5+Pn79/f19vH2+jVOKwH39/f5/Pbz9Pr6+PPy7fH6SWtCBfPz8vP28O/u8vj16Obn6fRDckn97Ozt7fHu7uzv8O3n5ePh8kh2V/zs7/Hs7O3v7Orn4uPg2trzQmtZ+OLt7uXn6unq5OPg49/W2/Q8aVT64erq5enr6evn6Ojy8ezwAkd5Vwv19PLv7/Hx8u7u7Pz9/P0KT3xYEv39+PLv8O/z6ejm/wD7/Q1LeVsP/gH67+zs6ezj6ekBAfz9D0p2YA79APrt5eLk5+bq5wcFAAEKS3RkE/4A/fPl3ePm6OfoAv78/f9IcWEO/QL69Ofg4+Hk4+f3+Pj0+0ZsWwj4/vnu5dzc3N/g4fr49vQBSmlZCPkB//Lo3t3f3dzdAfj1+ARHZVcI+wP+9+zk3uDe29r9+Pf4BklsWwj8A/757uXj4eXe2/n49/YFTXJfCvsB/vTq5ePi397e+vj09ANMbWEN/QEA8efl4uXg4OP7+vTzAEZnXhADAAH06Orm6+bm4vv5+PX7Q2hZDwUBAffs8e3x7enlA/4A//1DcF8WBgkE+fX39fXy6+wIBwgJBUt4aR0HDAcBAvz8+fjt8wwPDQ0JUH9sHQ0SDxALCgoJ+e/2AQD7+vxCc2EP+f0G+fbu9vDi4ub//fb2/URyZBDw6e/n5dvc3t/g3vr49PP6R3RpD/Hn4uPj297g393c+PTy8fQ6d2cJ8ejm5eXh4ubk4uL08Ozs8AtJMfHo5eXh4uDi4OLi4PPz7uvz8Pjw4+Tl5uPi4+bj5eHh9vb3+Pr07ezr7u/u6uvv7uzs5Oj4+f0C/vv2+Pf39vXy9Pbv7ezn6Q=="],[9,"4Obw9PT8Ef/g39vX1tXa2dnY3Nzb4eXh4+8F++jo5tza2dzd29fb29jZ393k+AcKEhIB7efh2tjZ2dzYz9DW6QssMD9NSToqDO/Y0NTU09HDzNQDQFdXV2BeX180/t/O1tXT0bvI7zlcYllLW2RlblcZ5s/P09POv84YaGpkTz9IUFptdUX12M7V1M/Q4kF8dUcdDgkYK1R+axTl3+Pi2tbwXn9pEuXh4O3zHG94IeLg4uHa2fxieU3039vh4uUAYnkw39rc29bdBWNzNeLe2ODk5PFTcTvj0tDRz+EGanUv39jY3+PZ+1NpM93Mz87K3/9gbTbv3tvf2tUZY20k08jMy8nb8U5qSBD46Nvb80JubhrOxsTDw9/tO25lQSgUBRM6YXFpE8vFxMLC3eINW2xgUFZTWGVpamYOyMbEw8Te2OxBZGlkbW9ub25uYwLLzMnGxd/U2wk8U15gamVlbW5R79LOycrI3NXT2v4iOEVGOUJkZD7m0M7Pzszd2Nfb5vcHGhIML2RhKd7Pz9LO0OHi4N/n6eft4PU+aF8R2NHQ0MvQ6uvo5uzx5uLZFGFpTPvg2NjRy8vr5+fm6ujj6QlZcWgo6ufY2dPXzvDs5ujm3977SHt2Zgfa39ra19zR29rT1dHV8TFod2cw2MrO0c7MxsPLysrL1QBAbXBrVPHOztDOzc7FxMTFw8n1RWt1algmzM3MzcnHzMfFw8bK0Q1reHNgQ/PKz8/MysbMx8TGyMrR+FxxWzH/1dDP1NDSysrHyMjQz9PZKk8a4s3V0NfX09fU0NDRztfV1NUBFO3X1tvY2tzb3d/f39vU19PU1eLe39/g39/e4uLl5+fn4Q=="],[2,"29zX2+Dh6PP19uzx6OPc29zf29/Z3dve5fkLFBolIxsA69zd3t3f4dzc2eD8KTdASFlXUDoX7uLZ2dzf1dXX6y1UV1ZbYVtiWlAX5NPP097O1doUVmdeUklHQEdVZDLt3dLZ2NDQ3DJiY0ckFg8SH0VdQ/jk3uLb2NTpRWhNDOXo3+L3KmNjEt/f4t7b3P9YXyLf1tnc3uACZHos29ve39Ta/EIy++Hh3+Xl3PBVdyrY2Nba3N/0DQLn4eTj4N7d/VVuItTS0tbk5u7w6d7d4N/d4OUcaGgTzsrP0ejp5+jl5eDg3d7o+Ul1YP/Ly9LO6uzn5uXl393i3u0mZ3BL8s/Lzczo6ubm5OHb1dzcB1dyZSbkzsfGx+Xn5+jh4NvV2flDcG1B/N3OyMnI4OTo49/d2dPsPm5xVQLi28/Iycnf6erg4Nra2RJkc2gr3+Hcz8zMyeHk49/e2dn9QmxpPvHa4dnU1dHL4+Hi4dzc80JlZkUD4ODf3NPW1c3k4eHh2ucraGtTC+Dc2uDfz9HRzOfl4OHeEl1wZjfo293g5t7S087Q7+7n4gZWdWxGBObi4uXp3tra1tXs6ODuR3V8VP3f397h4ePb19jWz9fV1xFsfH848PLz8fv9/ffZ1dDOx8bWNGltazslLSolNTU6E9PLyc3OzN5Ka2hlY2ltYl9qXmYhy8nJzsvL3ENiZl1jaXRoZ29fYiLKyszGxsjaOU9dVltbY1xeYltXFM7S0crMztooLCsiKSgqJiksLin31NTTz9vZ3ff57O7t7uz28/v68eHg4OHc4Nzi5ern4eDn4enm7ebi3uvy7Ojf4ePm5eje3OXi4d/h3uHd5uzi4A=="],[3,"2Nfb3vcEB/v7Af0BBQoH/Ozc29rY2t7lFzQ2LSw1MC84Oj02Dd3Z2tfc4fM5WFdSUFhUT1FTX1kd39rcztjcBElZWFJVVVpRT291aCzd3dzJz9gDLjQxLzMxOC5GfnZxJ9zh3M7Q2fIJCQcDAgAABERuZWAJ3NvV09bX4/Lu6eHh5uUCW29nR/Hg29vW1NXd5uXf2Nzh9Dp+fVwd4Nve4NXZ2eLo29rW0twkZX9nG+3W0tjY2+Tg5ujh3+LY/VhxdTLt39DU1NTd5+Pk5OTk4/E/cXh1G+zfysvKy+Lm5+fn5eHeFGl0dn1HDfDRxMrK4evq6eLf2uAXXnF3e2k7B+TGy8rg5uLf3dvT2/oxWG90bl0n5r/DxePh29bd3dTW4gIoUFdhc03pwcTF4OLb1tzb19be6QALAixzZwPEysrk5t/d3Nrd2drh5+HKAGBtFcTLzOLn4d3f2+Hd193a1tD3S2kTyMfK5+jm4uPe3t3d3dfU2fREZhbJxsTm6Onn5eDe3OLZ1dHM7z5nG8fHwd7i6ebj5ObW3drX0cb5QmgWysvG3dvi5eX7B9nU3dTVyftLYAHHxMTUy9DpCC8w5cTT0crBAFVW9Li5ucnGy+swY1YF3Nfi1uY4b2Dyv8nFxMLCyxtzcT4nFSUgPm13XOfK0tDGwsfF+Ft2cWlkbGp3fnZB5N3e3sPFxcnkPF9qeHZ0dnt1Ywra2t/fx9DK0+AmQ1tpaXF3clwu4trY4t/M0djr7/ocP0tKTk1PHO3a293k6NXW4vTx8PIJCgkOChLn4eLi4+rx3d7c5ePp4N7S0drd5tzh5+Xm5uXf39rZ29vZ087Q1djf3Nve3OHi3A=="],[5,"4eDf3Nvc3d7f4eHb3+Xd3uDe3uDh4d/Z2trb2tnd29je5OLf5ODf4d7e3trd3+Th3uHe3Ofm6+br6uLf3t/g3e75BgcGBAIABgAKBQX56+bd3drd9Cc4Nzk7Pzw4OD5ALwTv6trW0tn3QU9PTlFSTUhLUFRLCujj2NXQ1wFJW1ZRU09NT1JUVlgU5uLY19XZD1dlWU1OS0dHRkZISAzh49PP09sZV2FFHiYYFg4PDRUJ5NXa09HV3BVQVyDm9Ofr7PPt8OTZ1tvU2dnaDkxMCdfg397j6efm3djX3tLc2toKTEwL4Nve3OTk4uHi2tPcz9va3QdNTg7p3N3d4+Pd3uXZzNTN2trcBEpNDfDq4uXo4d7f49PJzNbe3N4IS1IgEREQEhYOCPDgzsrJ2+Pe3AVNTzs+P0JFR0U3CeLOysjc4+PdAk1RTlJNS0ZLTkci7NPHyeDj5d/+Sk9SUEJBPjxESUMQ2sLG3urj3vxCSkc1IyIfHSZBUjrqxcjT5ePh/T5GORH5+vz0BjJPSvjP0M/b4uP3KSwU8tzm6dvnFUxR+9DX0dPW1dfh4NDNys7Qx8TiQVD5xMbJycbCvLu9vLu+vMHAtMMxQ/C6s9LW1s7KztDTzMrOzc7G1TtI88TC5Ovo39zm6PDg19fU0svtSE33ysn09e/r7xQrKPjk3+De1ARYUPzQ1u7s5Or2SGlNE/Tt8vTzL2FN9dXf6Onh7gJZf180IhkdJjdiZT703uTq6uTo/DJsa1FPTk9TYGhaH+Xm4+rl5uDf+S1cUVBYWFdcWD//1+Hf4uPn6d/e8yhEQUhDTFJFCN/c3dvh5efq4N/m9RsmIg8YIQzi2t3e3g=="],[2,"7ejl6PDy8vDz+fDv7OXw9ff19fbr6u79Cw8MB/717u3w7e7y9QH9/PT4CyE4PCwjEv/w7u318ff3AAD88Rw6RFZcTUA5HQP36Ofo7Onu8O4BRVBUUlFRRU1JJgPv1tnZ5OTw5ClYV0g9NDc9UV9SGADZ3dft6/frRFVFIhcNEiJHZGgj9d3d2+zo7uhHSRj59u/0+x9TWS/n2tzY4uDd3D8t9u/y7PLnAjpRO+7V4Nfe3tnYLg7w5+7o6eHwMltA7dLW3NzX29UA8/Lq8ebg7fhLd0jk1tDb3NzX0+Po7evt5uDvDGN3R+HX0dvd4NfY6+7q6eju5foxcmw349rZ3trb4ebw8urn6fPsFFl5YRvg29ne2tjl6fTx7ezv9gpKeHo+/eHb1t3f2uXo9Ojp6+oBPXZ+WxLq3+Dc3OHc4urv5ufs7yxhenEzAezg497c4t/e5+fr6vQgZ3ZlQw337+Xg2tvh3uTi4+rnF1t4dkwI+PHq3dnX293X4uLm5/RGdntnLPP19unZ2NnZ2dfe5+fqFWN/dUkB7vb74tfc297f2dzp6f1Ba2xPB+ju+Pnc1t7P2Nvb2t3iG1ZjRhXV2Ony6M7R0sPMyM7N0O0wTFgb5NbW6+Tgzc/GxcrMyMvSFDU5OvLa3efz7PDOwsLFyNLM0NYYISYgBw8IEhsXCsq6v8HCy83Q1RsTGyAzPzgqOzkoBM/JysrX2N3fJBwrNkBESDZJTEcm6eHn5fLu+PcVGSkvOj09OkZTTAvw8fv+Av0JD/v6+/UMAQENGyUk7+nv9/P69wwO4OXk3dnQ29zf7fzl5+jp4+/xAfzZ5uTu6+Pl6Ofs9/Tw5+7u8/v7+w=="],[3,"8xYbHRoOCw0FCg4hCgL79u/r7fEGKi8+ODQwMi42Lz8oB/D08evr7Q03QVxVU0VKTE9ST0EX7Pbv6u7tCDZNWkpGPkpFUGpgWSHv9OXw7Or9ES0yIigfMC5PbnZlDenn3+3k5eHwAAD6Af0LEEx1f1P76tna7d7fzt7r5t7j5/INV3ZyMurh3dnm4dfP1t7Z0NjUBUxuc0wH0s/f197Z0djc3M/T1uA8b3ZfE/HVyeDT2dXS2eHZ1eLlGFpubzzt4N7U2tDUztDX4Nzh5gJPanVpMfPj3tXMzdDP0Nzn5ebmFV9vb2pHHfTU0cXBy8nM6Ojs6/IdWnBscmNLDNfK0MjJxsvq4/Hy9Q08aG1tbGIz5cXRycTIyeTo7/Dq9x1ARkZgZ0nv1crBwsfI5PLv8u/vBgoSFzxnV/LY0MvJx8Th7+/t7u70+Pr+IWNmD9rP1dLGut7v6url7ejp4uwKTWcK3crJzMS93/Ds6Obg4+DZ3PI2YPLPxsjIv7/v8evq4dzl5uTd7D1k+8/KzczEwPLq7/Xj3+fj5enuS2oF0dHOysbF7uwUF/Xm29zW6PVLaQbS0tLIw8LnCD0z/NrQ2dfdDldeA8/O1MbAtugtTi4G7eby8/Y2YlLuxsvGuLux5ydGOTAYIywcMVlgL9G9ybqytq3ZByZJVTc9Tj1OXk71wrzJvbm6q9HxID5dV1ZiXF1gNNrGwcfCw8Sz4OgQLFFdZGhqWU4S3dTIxsfMyb369wEZO0E+O0I3Jvzs8+bi3d3VzvTvCAkICQYDAv0GCv4DBQT69O3l4N/q8ePe39vk4Ob88vDz+fTx7ubV1tbh3N7l4ufr4Ofj6d/m4+Xn7w=="],[8,"08zP0cbG1dfU3N3p4t/b2dfV1NfNxNbU1O71/vn9+wPr4drQyc7L0MrK1dbuNEM8NjwwIhD75dTQ087RxczK6Rxhcl5ZYGBORAzc1MzKw82zussZVWNrTUNOY2FTK+PNxMa30Kin1UVzaFw3MztIVFRcC9fDwcPQoKHrV2xgPBILFBwvSGsq7NK9ycmosRFjZDby4t3n6gY3YUIA08LFx8PKJ3VmB8HL0dPX5SRnYgXP0cvMxdIyfGX9xc3Hy9PYHGZvBMvW0MnI1T9/Zwjx2s7OzeI2cXQFz9HOzsXKNnBaGAvt5+He/kp4a/jHu7zKwcMeY2MzGxD79gczX3hS576yucbIweRLclpDMyMgPGl3dyvQv7rEx8O8uCFobmpRUl1rdnlxC72+wMnFwaapDGB2dmVianV3eGgLvb68wcHHoq4baHp1a2dfcHJ1YhnPysPAw7alxC5vdVZGUEVUU19mON/KwMfIt6nmSWlcFPkHCREhTHJa8sW4v8TFrwhlaSfb19Ta6AZQeGr8xb64xL+zIHBd58TdzsbS6Th3bfK7wb7FtL0ub0jTxtfWzcjQEGZo87e/x8mwsidhQeXVz9jXy9UOXGP0uL3Qy6ipDEs2+NzQxtjS4ylgUeu9wM3Dlp/wKy8f/M3A3OwOTF0r0cfAtK+Sld0YJzszD/cOKlFiWAi0sayjo5+c1xw1RElLPkVdZFpE8Keknqamq6zP/jRKUlZjWV9MQBLMpaWbn6S9v8fSEC9VWmxZT0In5bq1q6aiot/u4+wUI0peXlEzOBTc2dHFzcjC6fPx8voGGRgXFu3+6NHi3Njk09jb3+3W493WytvUxtPN0dfV1uLO1w=="],[6,"0tXU2NjX19jW2t7V0+Df2+Pi4ePW0tXS1tPQ1dPZ1eP2+enj4t7e3drR09TRzc7S09TT/Coj9t3i2dfU0MzEysfKz8fF1gAxXVAQ2dfPzdLSxcS8wb+9ws3/QGNrWCXf2eDb19G3wbjByLPJ+DhbdmI/Gd/i5OPW07e8uMHFvOk3YmFwRhwH2dfW19jazsa2xcnSF2p/aEAD6eje4NfX2Nng1cLW4us8dn5QAd7e5O315+Ti0+DSytvpA1Jzbynl3+rz9Pbg4dzb5djR5fgqZGtM/+Lr9PP19ODe1dna29LoET5lVCH47fT09PPq5NvS2tbY3N8ZTV9HGhEOCwQF7+Td0c7k2trl2xRWYU8xOjk3KyID8NbOyeDf4d7cH2FnYF1jX1lVQCf94dnL4uXl198vaWhnZmhfWGJdRBnt5NHm4d/a6j1paWtnYVVYYGZfP/7l1eTf3dv3UWhpZFA/QUJNYGhMBujX5ODa1vtaZmNEGgoODh1NZVUZ79no4dvVCWBoTBP99vf19ylfYSPp3ebg2dkRZGgi5/L5/OztElxgIdza3ODW2ApZXBfg6PDq4ukQVmIn19jZ3dnT9UhBHe7f19ng5wxMXibc1tfb28vzREAfBezR3+XlElJXGd7d0dLSvvQ3UzAP/e/t9A04WEwD3ufRyL6s1xhJSiQJCQwiPVhSL+TX3NLMs7PYAS5PQh4pQVJOXFIX18/Lw8Szs9PzIT5MPEJaaFtRPf3Iv7y8vcCuudMKG0FJTlNRRCX63cG0utHQ0s7K1u0OLTg3OCoaAOfk0sLF2dfP3tji5/kVDgsPDgX57u/h2NDh29Tf49jq7ffx9/j8+fPz7Obo3Q=="],[9,"1uHa3NnZ1dfd0Njb3OLh6Nnc4OPU3eLb2N7S1srR7+7t8O3439vb49TU39vO4Nzd5wYsJycuJA355t3Uz8fHx77R0t8jVF5VX1lTPir53NXJwLevvs3J+VplZFhXTk5gVif24s3Hxb3DzdcadWdQTDsxL1RmUR7719bZz8PI6kB/XiwjFxESOlpiLQrXztfOuckPZXpCBf329PsaOWM6GtTRzsi3yRxgbx727+7q8AMqYVwi0trR18XYHlRaDfTn6uHm9BxdZxXC2eDl2+YlXk4T8ezj5NvsGGJnFsDT4+bi5xhhVB/19uDl3fIuYWETy9Pm5+veAlRjNQL/5OHtC0xjXg7I0+nk7OP+SGVTLR4D+gstXmJfEdHS7vDp5/w+YWNRPEE+RlNiZF4G1dj58Ojj6xlIW1tXX2JjYmJjTunQ3/jt7+bo+CZKW19jZWVjY2BB3MXY7e/y5efrDDA9TFZNV1RfXS7czNrz+PDf59/uBgIYJwoqSl1VENXU4vH9AO3u5uPs5PL64AtRY0bx28ze7fT67PDv5OPf4+TgE1piNd7hzNTs6+bZ4uff3tzd3QJCYFcZ49jFzuL1593k3Nfg1d3pJ1lbN/Hm08HO1+3o4uXU0eXe+xhEWEoF3dPSxNDZ3NnP1dHX8P0mSlRTK+vj1tnC0NzZ0sfMzuAJOE1UUTz/6+Pa3MXS5Ojf2t/f9CZcY1hFF+vt4tzbzt3s7uTj5uj2Kl9mVjP67vXq2dXF3tHQ1dDV2esZTUco8en19+rdy73Qwr3Nxs3W5xYgBODB1ufy5N7AxsTOx8rEyNra+dzLz87M1ODR0rzf2OLd1tza4tzXxc/i4+Hf3tfc1g=="],[2,"Qu/g2+Ph5OTi19LMzM7LzM3NystB7dvb+vn8++/w1M/HysbHyMvGxUDq4P0lKC4rJC3649LJwsXFxsTEN+UGMUNFQT9MUDIW9NnCwMPFw8oe/DM3RUI5OEZGRDsW3b6xtL68xR0YMTY8LRoYHyU+TjbwyLKzwcTDJhYhJRr76ebt+ChSPvrOwcHHysQ8LS4eDPbt5ez4JVhNHNjOzc7Qz0U3JRAA8u7l6vQWUls68NfRztHUOhoM/vrw7+jp6RBTZEL95dPZ2Nk3CAL7+fL17ObqKWFkQ/be0NzU0Tn8+PXy8PXv7QdceWo48djP2c7MM/jt6+3u7vH+NXl/YBfTyczS0c82/u/v6u7x+BNdfXZI+cDDzM/Qzzj35+jl7O4GP3B3UxrcwcXHzsvOPe3i3+Hm7iRzf2cu68nBxcXPy9FB6+Pd3+MNVnt3RP7by8PGzdDM1UTw5eblA097d1MF2tbTxsnR0c7TS/Th5f1Dc35hF9vS3M/Gy8rS0dJK9dvjG2R2aDnu1trhz8XLytPR1kTx2gVNc243+dva4tvQx8/O0tHTRfLvPmNpVhHc4uPl29XN087S0dE/9w1TXVY+EuPr7uvp4tTTzM3Q0zkMLk5VSC4hAwoAAgoF2MvGycrKRCxCSUxFNzQ2OCkqNTDawsTHxMRSP0ZKTUlKTllYTERPO+HEyMvIzE01LjpGR0xWXF1TR0Yi1MLGxcTFWDkqM01KS09RUklBOxfV09XQ0tBSJQgGIhUQDQ0UDgIB8NbZ19TU1UoJ+On09PPy8O7t3d7b3N3Z3NfUO/n68PLz8vPm4+bd4N3c3dja1dAj6PLt6uzu59zi5OHf393e2s/K0A=="],[3,"09Te6O7t6+fq5uLd3dja2+Lj4+jO2vAAAwf39ff17vn46uPW2+Dj4tDiDS0vNi0wKywqOzcfCuPj4uPd0e0rUklKT05MSlZYWEIo9uPd2dzE6yZURkJJQ0hAV1VaUjT21NTN0sjoEi8pIiclJyBEY2pfLuLJ1dbL2OPy9/bw8vXz+jRlaFAM08zT2M/h5ujq6ujq7eYDU29qRQHf39rg4uPq5OTo5+nt8DJuclon9+Hd393a5ujj4evs6+sRYHNtOgXu49fa2dLj4uTm7/Dp70BydVsa9Ozf09Pb1uXk5e7w7ugVbX95VSEG8+LZ1NrZ4OXi5uTp6TNwem9hSjf54trW1Nfc5OXf4+XoJ1RmZWVbUAzl1tfX2t3l493h6OkKMklZY2RcNu/S1Nba3N/g4ufr5/MUNj9dXmhF7dLO1NPd3d3i5OXj5vISIz5HZkXs0crU1uLd3+Tg4eLm5vD+CzZiSvfPzNPY39ze4+Dh4ubm5O3yHFpS+dHP0tXg4eHk4eDk5uLg7esGWF750tDS2Nvf3t/l3+Dj5+bs5wdVXvbUzNHX397Z2OTh3uTo6erkFlxb9d3T0dXf3/ETGQvz3eDg4ekmY1Lq2dLR1NXZBU9WPwjd7+Ti9DpmSNrSycrN0M4GSEw6FQseDx0xXGo829DJx83U0hJJS0E/QkM5UVprYR7XzcrKzs7T7zJUU1FVWVhhTU4y5MnFwcTG3N/a/kBlZWVrbnNYSgjY2dDN0tHg4OHtASk/RkZMTCoc6N3c19HV093n7Pjx6fH49/nz3Nra39vV1tfU3OXq7ujm5ufl4ODc297c3NLV1tXZ2tjb3eHl5eXe5uvl4uDc2tjW1Q=="],[6,"3ODb5Ovu8Ovy6+Xl3d/i4Ojj3eDd3drf5eTk5ODh2M/Y3OXj5eHX2tzY19nf4eDi3ODTy9rS3uHj4tbX2dLT0NHc2tjZ1czg5c/X4efn3NrOz9LNy9HPxs7I4Az/3dfX49/c2szV09PU0M/N1fs5SyPp4dXY0tTZzM/NzMbMytYGR1pfNuzk5dnKz87b2NfWz9baA0hraWdC/ujx4tfW1N/g3NnV3QJEZ3RjUy/w4OLf2Njc19za19foMml0Y0Mk+eXl2d3Z2dXV09DR2fpRcWhHGPHe6Ofa2dbSztnW19jhH2hyUBz15OLg4t7a1tbV1NPa2/A9bmY29Obj4NjY2NfX2NnQz9jcCVtuVhLp5uTd3NjU2trV29LT1twwb2059+rs6eXt3NnU2dPY0tTZ5kpubjEOGSIiBQXp2tPW1dTW0tftT2lwVFJcWVg0GgXe0tXW1NfY2gFZand6fXt1c2VJLPHY2NfZ2N3gH291fX52anNzcWtCA93W1NnZ2981en15cWlVW2Bra1or3NTU19TT2UV/f244KSUgIERlZ0jb0tXV1dHZR395S/Hq39zcBFdqVOHS0tTUz9pHem0Z4enU1tbuPmhT4dHM0svK2UZwYPvZ2N7d1fAxWkfVyMvNyMfXRWdO7dbR2NrR7S9OQtHDxsbOzN5LZz743NXWz8zjNFdH1snFxsnK3z9ZPhfu4ejk5QxNVjDPycXF1tjqJ0ZTPCYdIjVDZWxdDtjW1NLZ2eUZLk5IOTo8R11oWzXi3NbW1t3d3wIlR0dBR1FPV1Q6BNDY1tjX2d7Y3fYrPERNT0lHQBnhytXX1tTS19fV3fknPDw1LCgjCufZ4eHe4A=="],[0,"2d3b3Nrf3Ofn6fLw5uXc3drX2Nza29XPztrjBAoWEf3u9Nzd19HV09TX1M3R6A0zOT1EIxAY9dfQys3N0tPP0OUmT1dfVmVZQTsy8tXFy9bM0crSDkxhX1dQYGNSRFYn9sPIy8vMz+44aWVQOC9ARklQaT0Gwc7LysfMEFNoVi4L+wAHHTtoSQW9zcvOzNMdX2dEEe3r7/ULFGZYHMPQy9HT1RdhXjXp3t/f4e73XmEpvcfA1dTUDWJeMt3g2tTTze5TairCxbzQz9EDWV4v393U0svL7k5qJsPCvtbU1PxTYDXl4Nrc1dT0VnIuxsHG3drX9VhoN+bj3uHc1fNUdzfEu8Td3NrxXnRB4+Lh4t3W8VV6PsTCwdnc2/RjeEHj4uHh4N7tUnxBxMrI2tzZ9mBtO+Tj4+Pl5epNfEnOxcvd29n0XGc84+Pk4uPg5UV5SdbGyOHf3PNdbkPn4uXj4uLnOnlO1svH4eDe8VtwROfg4+Tk5egzclvaycff397zWm9G493g4+bl4z52YOHPzNzd3fRXbkfh29/g4d3gUX9i4s/S293d7lJ0OeXe4uDa1u5ge1zf0tvX19rtTHlJ+PPk4NvhE2t1SdXO0c7N0uo7bWEnHQv5/A9NcWkfw8bAy8rN4xxRVFFHSktKU2tqSO6+vrXNzc/dBTZIZWtrc3BtamEn3cC/vcTFyMzlGUNgZ2lsaWpcLO/NtbnC0NDS1934HjxWX2NcWifp1MrDzMvU0dDY2+Lk9QsRGxMK4s3NzczOzdPR19jb4uDd6d3Y193g1NPR0M7P19Xe3d/i4dri19XR2+Th39rY0dDd2N7b1tTTz9jV1NTd4ebi4dzW1w=="],[3,"3t3X3PQNHh8VFBYIDA4P+Pjh4d3e2dTjDyc4PDQ2My0zMzclD9vZ3tjS1vMoOkNFRTxASVNMUVEm2t7i4Nff9CU+Qzs/OjpBTFFnWS7h4dro4OHmByQpHh8iHCEsVnNfHt/a0d7a29/zAgQB/QEABy5tdGQb2NbWzczQzuLl4eTj5+79PHBpQwbIx8zQ0NLI1eLb2Nnk9iNcc2gm6M3OztXU1dDU2d3Y0+kXUWxpO/3W1tTP19XU1tvW3t/YA0RobFwV9dbZzsvSztTQ1c3U2OQoXmpoUh0W2NC/wdbQ2dbT0dbV6TJqbmdcOzbizL7D2Nfc3dvd29joDlBrbXBmVwrLytDa3uHe3+Df2eb+KlpqbmJqQODW0eHh3t7c3NvY4O//KzU4SXJV/tPI4ePf4NvZ1Nji4OX79v5Cf2L4zcnb4dzf3NjV2+Tg4+rn5x59bPrQzt/f3tvd297c3ubm397dB3p0DeHW4dzc2dvX39rZ4ubg39oGb3EQ4Nbe2tfa2tPa4Nzh5OPn4QxiaxHX0t3d29ja5fn849zp2uHdEGhq+87S3NnW1toPPDTv1e/b09kbdWvxz9jW09HR6U1dR/7q+PPb9UV3XfbS19HRzczrWGRMLSQoJwkoZWc16dDPzcvJ0NsoTERQRk1RR09eUQLMys3Qy8jR1QFDUl1aWllXWFk57c7MzMzHxsfN3iFMW1lTVVBKORfi1NHK2dfX2tzg7hNFQyw+ODQWB/be5N7b3Nrd3ODh4wER+xEaGAwB+eTp4t/e3N/b3+Xl3ezv/AYSEQUB9fXo3t/e397i3+Hd7vwDDBIKBwb49u3R2Nre29vZ3uP3BA4TEQsDAwMN/g=="]];

  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, w | 0); c.height = Math.max(1, h | 0); return c; };
  const ctx = c => c.getContext('2d', { willReadFrequently: true });
  const medOf = a => a.slice().sort((x, y) => x - y)[a.length >> 1];
  function grayOf(c) {
    const d = ctx(c).getImageData(0, 0, c.width, c.height).data, g = new Uint8Array(c.width * c.height);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (d[j] * 299 + d[j + 1] * 587 + d[j + 2] * 114) / 1000;
    return { w: c.width, h: c.height, g };
  }
  function comps(mask, w, h) {
    const lab = new Int32Array(w * h).fill(-1), out = [], st = [];
    for (let i = 0; i < w * h; i++) {
      if (!mask[i] || lab[i] >= 0) continue;
      const id = out.length; let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0; st.push(i); lab[i] = id;
      while (st.length) {
        const p = st.pop(), x = p % w, y = (p / w) | 0; n++;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x > 0 && mask[p - 1] && lab[p - 1] < 0) { lab[p - 1] = id; st.push(p - 1); }
        if (x < w - 1 && mask[p + 1] && lab[p + 1] < 0) { lab[p + 1] = id; st.push(p + 1); }
        if (y > 0 && mask[p - w] && lab[p - w] < 0) { lab[p - w] = id; st.push(p - w); }
        if (y < h - 1 && mask[p + w] && lab[p + w] < 0) { lab[p + w] = id; st.push(p + w); }
      }
      out.push({ id, x0, x1, y0, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, n, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 });
    }
    return { list: out, lab };
  }
  const rowFill = (lab, w, c, y) => { let n = 0; for (let x = c.x0; x <= c.x1; x++) if (lab[y * w + x] === c.id) n++; return n / c.w; };
  const hollow = (lab, w, c) => { const yc = Math.round(c.cy); let o = 0; for (let x = c.x0; x <= c.x1; x++) if (lab[yc * w + x] !== c.id) o++; return o / c.w; };
  const overlap = (a, b) => !(a.x1 < b.x0 || a.x0 > b.x1 || a.y1 < b.y0 || a.y0 > b.y1);

  /* ---------- 1. counter windows in the whole photo ---------- */
  function frames(an) {
    const { w, h, g } = an, found = [];
    for (const t of [110, 125, 140, 155, 170, 185, 200, 215, 230, 245]) {
      const m = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) m[i] = g[i] >= t ? 1 : 0;
      const { list, lab } = comps(m, w, h);
      for (const c of list) {
        const asp = c.w / c.h, fill = c.n / (c.w * c.h);
        if (c.w < w * 0.03 || c.w > w * 0.4 || asp < 2.6 || asp > 6.5 || fill < 0.12 || fill > 0.6) continue;
        if (hollow(lab, w, c) < 0.6) continue;
        let top = 0, bot = 0;
        for (let y = c.y0; y < c.y0 + Math.max(2, c.h * 0.15); y++) top = Math.max(top, rowFill(lab, w, c, y));
        for (let y = c.y1; y > c.y1 - Math.max(2, c.h * 0.15); y--) bot = Math.max(bot, rowFill(lab, w, c, y));
        if (top < 0.6 || bot < 0.5) continue;
        found.push({ x0: c.x0, y0: c.y0, x1: c.x1, y1: c.y1, w: c.w, h: c.h, score: top + bot + (1 - Math.abs(asp - 4) / 3) });
      }
    }
    found.sort((a, b) => b.score - a.score);
    const keep = [];
    for (const f of found) if (!keep.some(k => overlap(f, k))) keep.push(f);
    if (!keep.length) return [];
    const medW = medOf(keep.map(f => f.w)), sized = keep.filter(f => f.w > medW * 0.6 && f.w < medW * 1.4);
    const medH = medOf(sized.map(f => f.h)), medY = medOf(sized.map(f => (f.y0 + f.y1) / 2));
    const ok = f => f.w > medW * 0.6 && f.w < medW * 1.4 && Math.abs((f.y0 + f.y1) / 2 - medY) < medH * 2.5;
    const fin = [];
    for (const f of found) if (ok(f) && !fin.some(k => overlap(f, k))) fin.push(f);
    fin.sort((a, b) => a.x0 - b.x0);
    if (fin.length >= 2) {   // a double-width gap hides one meter
      const ps = []; for (let i = 1; i < fin.length; i++) ps.push(fin[i].x0 - fin[i - 1].x0);
      const pitch = medOf(ps);
      for (let i = fin.length - 1; i > 0; i--) {
        const a = fin[i - 1], b = fin[i], n = Math.round((b.x0 - a.x0) / pitch) - 1;
        for (let k = n; k >= 1; k--) {
          const f = k / (n + 1), x0 = Math.round(a.x0 + (b.x0 - a.x0) * f), y0 = Math.round(a.y0 + (b.y0 - a.y0) * f);
          fin.splice(i, 0, { x0, y0, x1: x0 + medW - 1, y1: y0 + medH - 1, w: medW, h: medH, guess: true });
        }
      }
    }
    for (const f of fin) { f.medW = medW; f.medH = medH; }
    return fin;
  }

  /* ---------- 2. one window at full resolution ---------- */
  function cropOf(src, fr, scale) {
    const Wd = fr.medW * 1.5, Hd = fr.medH * 2.2, cx = (fr.x0 + fr.x1) / 2, cy = (fr.y0 + fr.y1) / 2;
    const x0 = Math.max(0, Math.round((cx - Wd / 2) * scale)), y0 = Math.max(0, Math.round((cy - Hd / 2) * scale));
    const x1 = Math.min(src.width, Math.round((cx + Wd / 2) * scale)), y1 = Math.min(src.height, Math.round((cy + Hd / 2) * scale));
    const k = 1050 / (Wd * scale);   // the frame ends up ~700px wide
    const c = mk(Math.round((x1 - x0) * k), Math.round((y1 - y0) * k)), x = ctx(c);
    x.imageSmoothingQuality = 'high'; x.drawImage(src, x0, y0, x1 - x0, y1 - y0, 0, 0, c.width, c.height);
    return c;
  }
  function rotate(src, ang) {
    const c = mk(src.width, src.height), x = ctx(c);
    x.fillStyle = '#000'; x.fillRect(0, 0, c.width, c.height);
    x.translate(c.width / 2, c.height / 2); x.rotate(ang); x.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }
  function frameIn(an) {
    const { w, h, g } = an; let best = null;
    for (const t of [100, 120, 140, 160, 180, 200, 215, 230, 245]) {
      const m = new Uint8Array(w * h); for (let i = 0; i < g.length; i++) m[i] = g[i] >= t ? 1 : 0;
      const { list, lab } = comps(m, w, h);
      for (const c of list) {
        const asp = c.w / c.h;
        if (c.w < 560 || c.w > 860 || asp < 3.2 || asp > 5.5) continue;
        if (c.x0 < 2 || c.x1 > w - 3 || c.y0 < 2 || c.y1 > h - 3) continue;
        if (Math.abs(c.cx - w / 2) > w * 0.12 || Math.abs(c.cy - h / 2) > h * 0.25) continue;
        if (hollow(lab, w, c) < 0.5) continue;
        let top = 0, bot = 0;
        for (let y = c.y0; y < c.y0 + c.h * 0.15; y++) top = Math.max(top, rowFill(lab, w, c, y));
        for (let y = c.y1; y > c.y1 - c.h * 0.15; y--) bot = Math.max(bot, rowFill(lab, w, c, y));
        const s = top + bot - Math.abs(c.w - 700) / 200;
        if (best && s <= best.s) continue;
        const pts = [];
        for (let x = Math.round(c.x0 + c.w * 0.1); x < c.x1 - c.w * 0.1; x += 3)
          for (let y = c.y0; y < c.y0 + c.h * 0.3; y++) if (lab[y * w + x] === c.id) { pts.push([x, y]); break; }
        let sx = 0, sy = 0, sxx = 0, sxy = 0; for (const [x, y] of pts) { sx += x; sy += y; sxx += x * x; sxy += x * y; }
        const n = pts.length, den = n * sxx - sx * sx;
        best = { s, x0: c.x0, y0: c.y0, w: c.w, h: c.h, angle: den ? Math.atan((n * sxy - sx * sy) / den) : 0 };
      }
    }
    return best;
  }
  function level(crop) {
    let c = crop, an = grayOf(c), fr = frameIn(an);
    if (fr && Math.abs(fr.angle) > 0.004) { c = rotate(crop, -fr.angle); an = grayOf(c); fr = frameIn(an) || fr; }
    if (!fr) {   // no clean frame: assume the detected one, centred in the crop
      const fw = c.width / 1.5, fh = fw / 4.2;
      fr = { x0: Math.round((c.width - fw) / 2), y0: Math.round((c.height - fh) / 2), w: Math.round(fw), h: Math.round(fh), angle: 0, assumed: true };
    }
    return { c, an, fr };
  }
  function register(an, fr) {
    const { w, g } = an;
    const xa = Math.round(fr.x0 + fr.w * 0.06), xb = Math.round(fr.x0 + fr.w * 0.78);
    const ya = Math.max(0, Math.round(fr.y0 + fr.h * 0.08)), yb = Math.min(an.h - 1, Math.round(fr.y0 + fr.h * 0.92));
    const rs = [];
    for (let y = ya; y <= yb; y++) {
      let s = 0, s2 = 0, n = 0;
      for (let x = xa; x <= xb; x += 2) { const v = g[y * w + x]; s += v; s2 += v * v; n++; }
      const m = s / n; rs.push({ m, sd: Math.sqrt(Math.max(0, s2 / n - m * m)) });
    }
    const at = y => rs[y - ya], mid = Math.round(fr.y0 + fr.h * 0.5);
    let sdMax = 0; for (let y = ya; y <= yb; y++) if (Math.abs(y - mid) < fr.h * 0.15) sdMax = Math.max(sdMax, at(y).sd);
    let top = mid, bot = mid;
    while (top - 1 >= ya && at(top - 1).sd > sdMax * 0.45) top--;
    while (bot + 1 <= yb && at(bot + 1).sd > sdMax * 0.45) bot++;
    const maxH = Math.round(fr.h * BAND), minH = Math.round(fr.h * 0.3);
    while (bot - top + 1 > maxH) { if (at(top).m > at(bot).m) top++; else bot--; }
    while (bot - top + 1 < minH) { if (top > ya) top--; if (bot < yb) bot++; if (top <= ya && bot >= yb) break; }
    const col = new Float32Array(fr.w);
    for (let x = 0; x < fr.w; x++) { let s = 0; for (let y = top; y <= bot; y++) s += g[y * w + fr.x0 + x] || 0; col[x] = s / (bot - top + 1); }
    let best = null;
    for (let p = 0.135; p <= 0.155; p += 0.002) for (let o = 0.11; o <= 0.16; o += 0.0025) {
      let sc = 0;
      for (let i = 0; i < 5; i++) {
        const c = (o + i * p) * fr.w, hw = 0.035 * fr.w;
        let a = 0, n = 0; for (let x = Math.round(c - hw); x <= c + hw; x++) { a += col[x] || 0; n++; }
        let b = 0, m = 0;
        for (const gx of [c - p * fr.w / 2, c + p * fr.w / 2]) for (let x = Math.round(gx - 0.012 * fr.w); x <= gx + 0.012 * fr.w; x++) { b += col[x] || 0; m++; }
        sc += a / n - b / m;
      }
      if (!best || sc > best.sc) best = { sc, p, o };
    }
    const cells = []; for (let i = 0; i < 5; i++) cells.push(best.o + i * best.p);
    cells.push(CELLS[5]);
    return { top, bot, cells };
  }

  /* ---------- 3. cells -> patches -> digit scores ---------- */
  function patches(an, fr, reg) {
    const out = [], bh = reg.bot - reg.top + 1, y0 = reg.top - bh * 0.06, y1 = reg.bot + bh * 0.06;
    for (const r of reg.cells) {
      const cx = fr.x0 + r * fr.w, hw = fr.w * 0.055, sx = (2 * hw) / PW, sy = (y1 - y0) / PH, p = new Float32Array(W * H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const fx0 = cx - hw + (i - M) * sx, fy0 = y0 + (j - M) * sy;
        let s = 0, n = 0;
        for (let y = Math.floor(fy0); y < fy0 + sy; y++) for (let x = Math.floor(fx0); x < fx0 + sx; x++) {
          if (x < 0 || y < 0 || x >= an.w || y >= an.h) continue; s += an.g[y * an.w + x]; n++;
        }
        p[j * W + i] = n ? s / n : 0;
      }
      out.push(p);
    }
    // glare bands and frame lines run across the whole strip: remove the per-row median
    for (let j = 0; j < H; j++) {
      const vals = [];
      for (let c = 0; c < 5; c++) for (let i = 0; i < W; i++) vals.push(out[c][j * W + i]);
      vals.sort((a, b) => a - b);
      const med = vals[vals.length >> 1];
      for (let c = 0; c < 6; c++) for (let i = 0; i < W; i++) out[c][j * W + i] -= med;
    }
    return out;
  }
  function norm(t) {
    let m = 0; for (const v of t) m += v; m /= t.length;
    let s = 0; for (let i = 0; i < t.length; i++) { t[i] -= m; s += t[i] * t[i]; }
    s = Math.sqrt(s) || 1; for (let i = 0; i < t.length; i++) t[i] /= s;
    return t;
  }
  function tplOf(p) {
    const t = new Float32Array(PW * PH);
    for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) t[j * PW + i] = p[(j + M) * W + i + M];
    return norm(t);
  }
  // all shifted, normalised windows of a patch (computed once per cell)
  function windows(p) {
    const out = [];
    for (let dy = 0; dy <= 2 * M; dy++) for (let dx = 0; dx <= 2 * M; dx++) {
      const win = new Float32Array(PW * PH);
      for (let j = 0; j < PH; j++) for (let i = 0; i < PW; i++) win[j * PW + i] = p[(j + dy) * W + i + dx];
      out.push(norm(win));
    }
    return out;
  }
  function scores(p, bank) {
    const ws = windows(p), sc = new Array(10).fill(-1);
    for (const b of bank) {
      let best = -1;
      for (const win of ws) { let s = 0; for (let k = 0; k < win.length; k++) s += win[k] * b.t[k]; if (s > best) best = s; }
      if (best > sc[b.label]) sc[b.label] = best;
    }
    return sc;
  }
  const i8 = b64 => { const s = atob(b64), a = new Int8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = (s.charCodeAt(i) << 24) >> 24; return a; };
  const toB64 = t => {   // Float32 normalised template -> int8 base64
    let mx = 0; for (const v of t) mx = Math.max(mx, Math.abs(v));
    const q = new Uint8Array(t.length); for (let j = 0; j < t.length; j++) q[j] = Math.round(t[j] / (mx || 1) * 127) & 255;
    let bin = ''; for (const b of q) bin += String.fromCharCode(b); return btoa(bin);
  };
  const fromB64 = b64 => norm(Float32Array.from(i8(b64)));

  /* ---------- learned glyphs (IndexedDB) ---------- */
  let learned = null;
  const idb = () => new Promise((res, rej) => {
    if (!window.indexedDB) return rej(new Error('no indexedDB'));
    const r = indexedDB.open('rent-meter-floor', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('tpl', { autoIncrement: true });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  async function loadLearned() {
    if (learned) return learned;
    try {
      const db = await idb();
      learned = await new Promise((res, rej) => { const q = db.transaction('tpl').objectStore('tpl').getAll(); q.onsuccess = () => res(q.result || []); q.onerror = () => rej(q.error); });
    } catch (e) { learned = []; }
    learned = learned.map(x => ({ label: x.label, t: fromB64(x.t) }));
    return learned;
  }
  let builtin = null;
  const bank = async () => (builtin ||= BUILTIN.map(([label, b]) => ({ label, t: fromB64(b) }))).concat(await loadLearned());

  // items: [{ int: 12345, cells: [b64 x5] }] from confirmed readings
  async function learnFloor(items) {
    const add = [];
    for (const it of items || []) {
      if (!Number.isInteger(it.int) || it.int < 0 || it.int > 99999 || !Array.isArray(it.cells)) continue;
      const ds = String(it.int).padStart(5, '0');
      it.cells.slice(0, 5).forEach((t, d) => add.push({ label: +ds[d], t }));
    }
    if (!add.length) return;
    try {
      const db = await idb();
      await new Promise((res, rej) => {
        const tx = db.transaction('tpl', 'readwrite'), s = tx.objectStore('tpl');
        for (const a of add) s.add(a);
        // keep the newest 500
        const kq = s.getAllKeys(); kq.onsuccess = () => { const ks = kq.result; for (let i = 0; i < ks.length + add.length - 500 && i < ks.length; i++) s.delete(ks[i]); };
        tx.oncomplete = res; tx.onerror = tx.onabort = () => rej(tx.error);
      });
      learned = null;
    } catch (e) {}
  }

  /* ---------- 4. meters -> rooms ---------- */
  function bestIn(sc, lo, hi) {
    let best = null;
    for (let v = Math.max(0, lo); v <= Math.min(99999, hi); v++) {
      let s = 0, x = v;
      for (let d = 4; d >= 0; d--) { s += sc[d][x % 10]; x = (x / 10) | 0; }
      if (!best || s > best.s) best = { v, s };
    }
    return best;
  }
  function free(sc) { let s = 0, v = 0; for (let d = 0; d < 5; d++) { const m = Math.max(...sc[d]); s += m; v = v * 10 + sc[d].indexOf(m); } return { v, s }; }
  function assign(meters, rooms, layout) {
    const useLayout = Array.isArray(layout) && layout.length === meters.length && layout.every(id => rooms.some(r => r.id === id));
    const byId = rooms.map(r => r.id).sort();
    const cost = meters.map((m, i) => { const f = free(m.sc); return rooms.map(r => {
      let c, v;
      if (r.prev == null) { v = f.v; c = 0.5; }
      else { const b = bestIn(m.sc, r.prev, r.prev + MAX_UP); v = b.v; c = f.s - b.s; }
      c += useLayout ? (layout[i] === r.id ? 0 : 0.25) : 0.005 * Math.abs(byId.indexOf(r.id) - i);
      return { v, c };
    }); });
    const n = meters.length, k = rooms.length, NONE = 1.5;
    let best = null;
    const pick = (i, used, acc, sel) => {
      if (best && acc >= best.acc) return;
      if (i === n) { best = { acc, sel: sel.slice() }; return; }
      for (let j = 0; j < k; j++) if (!used[j]) { used[j] = 1; sel.push(j); pick(i + 1, used, acc + cost[i][j].c, sel); sel.pop(); used[j] = 0; }
      sel.push(-1); pick(i + 1, used, acc + NONE, sel); sel.pop();
    };
    pick(0, new Array(k).fill(0), 0, []);
    return { useLayout, sel: best.sel.map((j, i) => j < 0 ? null : { room: rooms[j].id, v: cost[i][j].v, c: cost[i][j].c }) };
  }

  /* ---------- 5. the whole photo ---------- */
  async function fileToBitmap(file) {
    if (window.createImageBitmap) { try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) {} }
    return new Promise((res, rej) => {
      const i = new Image(), u = URL.createObjectURL(file);
      i.onload = () => res(i); i.onerror = () => rej(new Error('bad image')); i.src = u;
    });
  }
  const pause = () => new Promise(r => setTimeout(r, 0));   // let the page repaint between meters

  // rooms: [{ id, prev }] for this floor; layout: confirmed room ids left->right, or null
  async function readFloor(file, { rooms = [], layout = null } = {}) {
    const src = await fileToBitmap(file);
    const sw = src.width || src.naturalWidth, sh = src.height || src.naturalHeight;
    if (!sw || !sh) throw new Error('這張照片無法讀取');
    const DW = 2400, ds = Math.min(1, DW / sw), det = mk(Math.round(sw * ds), Math.round(sh * ds));
    { const x = ctx(det); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, det.width, det.height); }
    const frs = frames(grayOf(det));
    if (!frs.length) return { meters: [], note: '找不到電表的數字窗，請正對電箱、光線充足再拍一次' };
    const tpl = await bank(), meters = [];
    for (const f of frs) {
      await pause();
      const { c, an, fr } = level(cropOf(src, f, 1 / ds));
      const reg = register(an, fr), ps = patches(an, fr, reg);
      const sc = ps.slice(0, 5).map(p => scores(p, tpl)), dsc = scores(ps[5], tpl);
      const dec = dsc.indexOf(Math.max(...dsc));
      // crop of the window for the review dialog
      let crop = '';
      try {
        const k = Math.min(1, 360 / (fr.w * 1.12)), x0 = Math.max(0, fr.x0 - fr.w * 0.06), y0 = Math.max(0, fr.y0 - fr.h * 0.1);
        const cc = mk(fr.w * 1.12 * k, fr.h * 1.2 * k); ctx(cc).drawImage(c, x0, y0, fr.w * 1.12, fr.h * 1.2, 0, 0, cc.width, cc.height);
        crop = cc.toDataURL('image/jpeg', 0.8);
      } catch (e) {}
      const dsort = dsc.slice().sort((a, b) => b - a);
      meters.push({ sc, dec, decConf: dsort[0], decMargin: dsort[0] - dsort[1], crop, guess: !!f.guess || !!fr.assumed, cells: ps.slice(0, 5).map(p => toB64(tplOf(p))) });
    }
    const { useLayout, sel } = assign(meters, rooms, layout);
    const out = meters.map((m, i) => {
      const a = sel[i], int = a ? a.v : free(m.sc).v, ds5 = String(int).padStart(5, '0');
      let margin = 1;
      for (let d = 0; d < 5; d++) { const want = +ds5[d], s = m.sc[d][want]; let other = -1; m.sc[d].forEach((v, j) => { if (j !== want && v > other) other = v; }); margin = Math.min(margin, s - other); }
      // the 0.1 wheel often sits between two digits: round up only when it is clearly >= 5
      const decSure = m.decConf >= 0.65 && m.decMargin >= 0.08;
      const up = m.dec >= 5 && decSure ? 1 : 0, warn = [], info = [];
      if (a && a.c > 0.05) warn.push('和照片字形不太吻合');
      if (m.guess) warn.push('數字窗不完整');
      if (m.dec >= 5 && !decSure) info.push('小數位看不清楚，未進位');
      const confidence = !warn.length && margin >= 0.05 && (!a || a.c < 0.02) ? 'high' : (a ? a.c : 1) < 0.08 && margin > -0.05 ? 'medium' : 'low';
      return {
        room: a ? a.room : null, reading: int + up, raw: decSure ? int + m.dec / 10 : int, int, decUp: !!up,
        confidence, matchedBy: useLayout ? 'layout' : 'reading', note: warn.concat(info).join('・'), crop: m.crop, cells: m.cells, x: i,
      };
    });
    return {
      meters: out.filter(m => m.room),
      unassigned: out.filter(m => !m.room).map(m => m.reading),
      order: out.map(m => m.room),     // left -> right, null where nothing matched
      note: `找到 ${frs.length} 個電表` + (rooms.length !== frs.length ? `（這層有 ${rooms.length} 個，請核對）` : ''),
    };
  }

  window.rentMeter.readFloor = readFloor;
  window.rentMeter.learnFloor = learnFloor;
})();
//foxconn- jason 2026/11/30
