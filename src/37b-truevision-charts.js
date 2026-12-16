// ---------- TrueVision's drawings: the price map, dot gauges, tracks and the strike profile (SVG sized to the pixel, so text stays 11px) ----------
// Pure helpers (tvLabelSpread, tvGaugeFrac) are tested; the rest draw into a parent element. Used by the TrueVision screen (37b-truevision-view.js).

/** Pulls labels apart: `ys` (any order) -> new positions, at least `gap` apart, kept inside [lo, hi]. Same order out as in. */
function tvLabelSpread(ys, gap, lo, hi) {
  const order = ys.map((y, i) => [y, i]).sort((a, b) => a[0] - b[0]);
  const out = order.map((o) => o[0]);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], lo, i ? out[i - 1] + gap : lo);
  for (let i = out.length - 1; i >= 0; i--) out[i] = Math.min(out[i], hi, i < out.length - 1 ? out[i + 1] - gap : hi);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(out[i], lo, i ? out[i - 1] + gap : lo); // when it all cannot fit: keep the top ones apart
  const res = [];
  order.forEach((o, k) => { res[o[1]] = out[k]; });
  return res;
}

/** A $M figure -> -1..1 on a log scale (about 10M = 0.2, 1B = 0.8, 10B and up = 1), for a dot gauge. 0 or no figure -> 0. */
function tvGaugeFrac(m) {
  if (!Number.isFinite(+m) || !+m) return 0;
  return Math.sign(+m) * Math.min(1, Math.log10(Math.abs(+m) + 1) / 4);
}

/** A price with thousands commas and at most 2 decimals. */
function tvPx(x) { return x === null || x === undefined || !Number.isFinite(+x) ? '—' : (+x).toLocaleString('en-US', { maximumFractionDigits: 2 }); }

/** A chart drawn in real pixels: `draw(svg, W)` runs once the box has a width, and again when the width changes (not for a few pixels).
 *  Returns the svg's wrapper. */
function tvChart(parent, H, label, draw, cls = '') {
  const wrap = parent.createDiv({ cls: `vk-tvb-chart ${cls}`.trim() });
  let drawn = 0;
  const paint = () => {
    const W = Math.max(240, Math.round(wrap.clientWidth || 640));
    if (Math.abs(W - drawn) < 6) return;
    drawn = W;
    wrap.empty();
    const svg = svgEl(wrap, 'svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, role: 'img', 'aria-label': label });
    svgEl(svg, 'title').textContent = label;
    draw(svg, W);
  };
  paint();
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(paint).observe(wrap);
  return wrap;
}

const tvText = (svg, x, y, text, cls, anchor) => { const t = svgEl(svg, 'text', { x, y, class: cls, ...(anchor ? { 'text-anchor': anchor } : {}) }); t.textContent = text; return t; };
const tvCut = (s, n) => (s.length > n ? `${s.slice(0, Math.max(1, n - 1))}…` : s);

/** The price map: price runs down the page, each key level is a dot (bigger when more measures agree) with its price, name and distance,
 *  the expected move is a shaded band, the spot a bold line. Labels are pulled apart so none overlap. `brief` is tvBrief()'s answer. */
function tvPriceMap(parent, brief) {
  const lv = brief.keyLevels.map((l) => ({ px: l.future ?? l.etf, name: tvBriefName(l), role: l.role, pts: l.pts, strength: l.strength || 0, note: l.note }));
  const spot = brief.spot, edges = brief.em && brief.em.low != null ? [brief.em.low, brief.em.high] : [];
  const all = [...lv.map((l) => l.px), spot, ...edges];
  const hi = Math.max(...all), lo = Math.min(...all), pad = (hi - lo) * 0.05 || 1;
  const GAP = 24, T = 14, B = 14, H = Math.max(260, (lv.length + 1) * GAP + 60);
  const Y = (p) => T + ((hi + pad - p) / (hi - lo + 2 * pad)) * (H - T - B);
  const items = [...lv.map((l) => ({ ...l })), { px: spot, name: tx('Spot'), spot: true }].sort((a, b) => b.px - a.px);
  const label = `${tx('Price map')}: ${items.map((i) => `${i.name} ${tvPx(i.px)}`).join(', ')}`;
  return tvChart(parent, H, label, (svg, W) => {
    if (edges.length) {
      const y0 = Y(edges[1]), y1 = Y(edges[0]);
      svgEl(svg, 'rect', { x: 0, y: y0, width: W, height: y1 - y0, class: 'vk-tvb-band' });
      svgEl(svg, 'line', { x1: 0, x2: W, y1: y0, y2: y0, class: 'vk-tvb-edge' });
      svgEl(svg, 'line', { x1: 0, x2: W, y1: y1, y2: y1, class: 'vk-tvb-edge' });
    }
    const AX = 14, X0 = 34;
    svgEl(svg, 'line', { x1: AX, x2: AX, y1: T, y2: H - B, class: 'vk-tvb-rail' });
    const ly = tvLabelSpread(items.map((i) => Y(i.px)), GAP, T + 6, H - B - 6);
    const avail = W - X0 - 80 - 58;
    items.forEach((it, i) => {
      const y = Y(it.px), yl = ly[i], g = svgEl(svg, 'g', { class: `vk-tvb-lv${it.spot ? ' is-spot' : ''}${it.role === 'pivot' ? ' is-pivot' : ''}` });
      svgEl(g, 'title').textContent = it.spot ? `${tx('Spot')} ${tvPx(it.px)}` : `${it.name} · ${tvPx(it.px)} · ${tx(it.role)}. ${it.note || ''}`;
      const end = ly.some((v) => Math.abs(v - y) < 10) ? X0 - 6 : W; // never strike through a label
      if (it.spot) svgEl(g, 'line', { x1: 0, x2: end, y1: y, y2: y, class: 'vk-tvb-spotline' });
      else if (it.role === 'pivot') svgEl(g, 'line', { x1: AX, x2: end, y1: y, y2: y, class: 'vk-tvb-pivot' });
      if (Math.abs(yl - y) > 1) svgEl(g, 'polyline', { points: `${AX},${y} ${AX + 8},${y} ${X0 - 6},${yl}`, class: 'vk-tvb-lead' });
      svgEl(g, 'circle', { cx: AX, cy: y, r: it.spot ? 6 : 3.5 + Math.min(3, it.strength) * 0.9, class: 'vk-tvb-dot' });
      tvText(g, X0, yl + 4, tvPx(it.px), 'vk-tvb-px');
      tvText(g, X0 + 80, yl + 4, tvCut(it.name, Math.max(6, Math.floor(avail / 6.2))), 'vk-tvb-name');
      if (!it.spot && it.pts !== null && it.pts !== undefined) tvText(g, W - 4, yl + 4, `${it.pts > 0 ? '+' : it.pts < 0 ? '−' : ''}${Math.abs(Math.round(it.pts))}`, `vk-tvb-dist ${it.pts > 0 ? 'is-up' : 'is-down'}`, 'end');
    });
  }, 'vk-tvb-map');
}

/** A diverging dot gauge: `frac` -1..1, n dots each side of a centre mark; negative fills left in the down colour, positive right in the up colour. */
function tvGauge(parent, frac, n = 5, label = '') {
  const g = parent.createDiv({ cls: 'vk-tvb-gauge', attr: { role: 'img', 'aria-label': label } });
  const on = Math.round(Math.abs(frac) * n) || (frac ? 1 : 0);
  for (let i = n; i >= 1; i--) g.createSpan({ cls: `vk-tvb-gdot${frac < 0 && i <= on ? ' is-down' : ''}` });
  g.createSpan({ cls: 'vk-tvb-gmid' });
  for (let i = 1; i <= n; i++) g.createSpan({ cls: `vk-tvb-gdot${frac > 0 && i <= on ? ' is-up' : ''}` });
  return g;
}

/** A 0-100 track with a dot at `pct` (and an optional second tick at `tick`), for IV rank. */
function tvTrack(parent, pct, tick, label = '') {
  const t = parent.createDiv({ cls: 'vk-tvb-track', attr: { role: 'img', 'aria-label': label } });
  const at = (v) => `${Math.max(0, Math.min(100, v))}%`;
  t.createDiv({ cls: 'vk-tvb-trackfill', attr: { style: `width:${at(pct)}` } });
  if (tick !== null && tick !== undefined) t.createDiv({ cls: 'vk-tvb-tick', attr: { style: `left:${at(tick)}` } });
  t.createDiv({ cls: 'vk-tvb-thumb', attr: { style: `left:${at(pct)}` } });
  return t;
}

/** Gamma (or delta, vanna, charm) by strike, drawn as a profile: price runs down the page, a thin bar per strike goes left when negative and
 *  right when positive (calls and puts apart when the data has them), the spot is a line, and key levels carry tags. `marks` maps a rounded ETF
 *  strike to its levels. Hovering a strike says its numbers. */
function tvProfile(parent, exp, metric, spot, c, marks, label) {
  const { rows, max } = tvExposureRows(exp, metric, spot, 0.03);
  if (!rows.length) { parent.createEl('p', { cls: 'tvj-muted', text: tx('TrueVision has nothing for this yet.') }); return null; }
  const split = rows.some((r) => r.c !== null || r.p !== null);
  const key = parent.createDiv({ cls: 'vk-tvb-key' });
  if (split) { key.createSpan({ cls: 'is-down', text: tx('puts') }); key.createSpan({ cls: 'is-up', text: tx('calls') }); } else { key.createSpan({ cls: 'is-down', text: tx('negative') }); key.createSpan({ cls: 'is-up', text: tx('positive') }); }
  const ks = rows.map((r) => r.k).sort((a, b) => a - b), kLo = ks[0], kHi = ks[ks.length - 1];
  let step = Infinity;
  for (let i = 1; i < ks.length; i++) step = Math.min(step, ks[i] - ks[i - 1]);
  if (!Number.isFinite(step) || step <= 0) step = 1;
  const T = 12, B = 12, H = Math.max(280, Math.min(520, rows.length * 9 + T + B));
  const Y = (p) => T + ((kHi + step / 2 - p) / (kHi - kLo + step)) * (H - T - B);
  const bh = Math.max(2, Math.min(10, (step / (kHi - kLo + step)) * (H - T - B) - 1.5));
  const lead = Math.max(1, Math.ceil(24 / ((step / (kHi - kLo + step)) * (H - T - B)))); // a price label every Nth strike, at least 24px apart
  return tvChart(parent, H, label || tx('Exposure by strike'), (svg, W) => {
    const L = 64, R = W - 8, mid = (L + R) / 2, half = (R - L) / 2 - 2;
    svgEl(svg, 'line', { x1: mid, x2: mid, y1: T, y2: H - B, class: 'vk-tvb-rail' });
    const sorted = [...rows].sort((a, b) => b.k - a.k);
    const tags = [], keyAt = sorted.map((r) => !!(marks && marks.get(Math.round(r.k * 100) / 100)));
    sorted.forEach((r, i) => {
      const y = Y(r.k), lv = marks ? marks.get(Math.round(r.k * 100) / 100) : null;
      const g = svgEl(svg, 'g', { class: 'vk-tvb-row' });
      const bars = split ? [[r.p, 'is-down'], [r.c, 'is-up']].filter((b) => b[0]).sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])) : [[r.net, r.net < 0 ? 'is-down' : 'is-up']];
      for (const [v, tone] of bars) {
        const w = max ? Math.max(1.5, (Math.abs(v) / max) * half) : 0;
        svgEl(g, 'rect', { x: v < 0 ? mid - w : mid, y: y - bh / 2, width: w, height: bh, rx: Math.min(2, bh / 2), class: `vk-tvb-bar ${tone}` });
      }
      svgEl(g, 'rect', { x: 0, y: y - Math.max(bh, 8) / 2, width: W, height: Math.max(bh, 8), class: 'vk-tvb-hit' });
      svgEl(g, 'title').textContent = `${c.price(r.k)}${c.r ? ` (${r.k})` : ''} · ${tvMoney(r.net)}${split ? ` · ${tx('puts')} ${tvMoney(r.p)} · ${tx('calls')} ${tvMoney(r.c)}` : ''}${lv ? ` · ${lv.map((l) => l.name).join(', ')}` : ''}`;
      if (lv || (i % lead === 0 && !keyAt.slice(Math.max(0, i - lead + 1), i + lead).some(Boolean))) tvText(svg, L - 8, y + 4, c.price(r.k), `vk-tvb-axis${lv ? ' is-key' : ''}`, 'end');
      if (lv) tags.push({ y, text: [...new Set(lv.map((l) => l.name))].join(' · '), px: r.k });
    });
    if (spot) {
      const y = Y(spot);
      svgEl(svg, 'line', { x1: L - 4, x2: W, y1: y, y2: y, class: 'vk-tvb-spotline' });
      tags.push({ y, text: `${tx('Spot')} ${c.price(spot)}`, spot: true });
    }
    const ty = tvLabelSpread(tags.map((t) => t.y), 15, T + 6, H - B - 6);
    tags.forEach((t, i) => {
      if (!t.spot) svgEl(svg, 'line', { x1: L - 4, x2: R, y1: t.y, y2: t.y, class: 'vk-tvb-keyline' });
      tvText(svg, R, ty[i] - 3, tvCut(t.text, Math.max(8, Math.floor((R - L) / 6.4))), `vk-tvb-tag${t.spot ? ' is-spot' : ''}`, 'end');
    });
  }, 'vk-tvb-profile');
}

/** The biggest positive and negative strike of a profile, as one plain sentence. */
function tvProfileReading(exp, metric, spot, c) {
  const { rows } = tvExposureRows(exp, metric, spot, 0.03);
  if (!rows.length) return '';
  const top = (sign) => rows.filter((r) => r.net * sign > 0).sort((a, b) => Math.abs(b.net) - Math.abs(a.net))[0];
  const pos = top(1), neg = top(-1);
  if (pos && neg) return bt('Biggest positive at {a} ({b}), biggest negative at {c} ({d}).', { a: c.price(pos.k), b: tvMoney(pos.net), c: c.price(neg.k), d: tvMoney(neg.net) });
  const one = pos || neg;
  return bt('Biggest {a} at {b} ({c}).', { a: tx(pos ? 'positive' : 'negative'), b: c.price(one.k), c: tvMoney(one.net) });
}
