// ---------- Vision cards: one drawing kit for every card Vision shares ----------
// Sizes, the two skins (Glass and Light report), the header and footer, text that shrinks to fit, and the fonts
// awaited before drawing. A card draws only its own middle. Cards keep their own scheme: they never read Obsidian's
// light or dark mode. Vision only (the Classic card family keeps its own designs).

const VC_SIZES = { tall: [1080, 1350, '4:5'], square: [1080, 1080, 'Square'], wide: [1200, 675, '16:9'] };
const VC_SKINS = {
  glass: { name: 'Night', bg: '#000000', ink: '#f2f2f0', muted: 'rgba(242,242,240,0.56)', line: 'rgba(255,255,255,0.12)', tile: 'rgba(255,255,255,0.05)', up: '#5ad49a', down: '#ff6b6b', even: '#a7a7ad' },
  light: { name: 'Day', bg: '#f7f6f2', ink: '#111214', muted: 'rgba(17,18,20,0.58)', line: 'rgba(17,18,20,0.13)', tile: null, up: '#0e8a52', down: '#c62f28', even: '#6b6b70' },
};
const VC_SANS = "'TJ Inter Tight', 'TJ Inter', system-ui, sans-serif";
const VC_MONO = "'TJ Geist Mono', 'Geist Mono', ui-monospace, monospace";
const VC_ACCENT = VC_SANS; // the accent word is Inter Tight too (three faces only)

/** A card's settings, with defaults (Settings: visionCard). Size and Name are shared by every card; each card keeps
 *  its own skin (the trade card's is `skin`, the others' `skin_<card>`), and `third` is that card's older design. */
function vcLook(settings, card = 'trade', third = 'chart') {
  const s = (settings && settings.visionCard) || {};
  const raw = card === 'trade' ? s.skin : s[`skin_${card}`];
  const skins = ['glass', 'light', third].filter(Boolean);
  return { skin: skins.includes(raw) ? raw : 'glass', size: VC_SIZES[s.size] ? s.size : 'tall', chart: s.chart !== false, name: !!s.name };
}
/** What a card shows (Settings: visionCard.show): the price line's entry and exit dots, its stop and target lines, and
 *  which facts sit under the result. Everything is on until you turn it off. */
const VC_SHOW = { usd: true, marks: true, sl: true, tp: true, prices: true, size: true, r: true, held: true, setup: true, rules: true };
function vcShown(settings) {
  const s = (settings && settings.visionCard && settings.visionCard.show) || {};
  const out = {};
  for (const k of Object.keys(VC_SHOW)) out[k] = typeof s[k] === 'boolean' ? s[k] : VC_SHOW[k];
  return out;
}
/** The stop and target lines a trade card can draw: [{ price, label }], only the ones that are on and known. */
function vcLevels(t, show) {
  const out = [];
  if (show.sl && Number.isFinite(t.stop) && t.stop !== null) out.push({ price: Number(t.stop), label: `SL ${tickPrice(t.stop, t)}` });
  if (show.tp && Number.isFinite(t.target) && t.target !== null) out.push({ price: Number(t.target), label: `TP ${tickPrice(t.target, t)}` });
  return out;
}
/** The price span a trade card's line is fitted to: the prices themselves and any level drawn, with a thin margin, so
 *  the move fills its band instead of floating in the middle of it. */
function vcPriceSpan(prices, levels) {
  let lo = Math.min(...prices), hi = Math.max(...prices);
  for (const l of levels || []) { lo = Math.min(lo, l.price); hi = Math.max(hi, l.price); }
  const pad = (hi - lo || Math.abs(hi) * 0.001 || 1) * 0.07;
  return { lo: lo - pad, hi: hi + pad };
}
/** The room an entry or exit dot and its ENTRY / EXIT tag take, so a level label can keep clear of them. */
function vcMarkRoom(x, y, dot, micro) {
  const ls = Math.max(9, Math.round(micro * 0.85));
  return { x0: x - Math.max(dot * 1.4, ls * 2.4), x1: x + Math.max(dot * 1.4, ls * 2.4), y0: y - dot - ls - 8, y1: y + dot + ls + 8 };
}
/** Entry and exit dot centres, pushed apart along x (about their midpoint) when they would touch: a quick scalp or a
 *  scratch keeps two readable dots instead of one smudge. */
function vcMarkSpread(ex, ey, xx, xy, dot) {
  const need = dot * 2.6, dx = xx - ex, dy = xy - ey;
  if (Math.hypot(dx, dy) >= need) return { ex, ey, xx, xy };
  const half = Math.sqrt(Math.max(0, need * need - dy * dy)) / 2, mid = (ex + xx) / 2;
  return { ex: mid - half, ey, xx: mid + half, xy };
}
/** Dashed level lines (SL, TP) across a box, each labelled at an end on a side where it meets no dot (`avoid`: rooms from
 *  vcMarkRoom) and no other label: the higher level reads above its line, the lower one below. */
function vcLevelLines(ctx, box, levels, Y, pal, micro, avoid = [], path = []) {
  if (!levels || !levels.length) return;
  ctx.save();
  ctx.setLineDash([Math.max(3, box.h / 90), Math.max(6, box.h / 45)]);
  ctx.lineWidth = Math.max(1, box.h / 400);
  ctx.strokeStyle = pal.muted;
  const ls = Math.max(9, Math.round(micro * 0.85));
  ctx.font = `500 ${ls}px ${VC_MONO}`;
  const hits = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
  // `path`: the price line's screen points; a label never sits where the line runs through it
  const crossed = (r) => path.some((p, i) => {
    const q = path[i + 1];
    if (!q) return p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 - 3 && p.y <= r.y1 + 3;
    for (let k = 0; k <= 8; k++) { const x = p.x + (q.x - p.x) * k / 8, y = p.y + (q.y - p.y) * k / 8; if (x >= r.x0 && x <= r.x1 && y >= r.y0 - 3 && y <= r.y1 + 3) return true; }
    return false;
  });
  const placed = [];
  const top = Math.max(...levels.map((l) => l.price));
  for (const l of levels) {
    const y = Math.round(Y(l.price)) + 0.5;
    ctx.beginPath(); ctx.moveTo(box.x, y); ctx.lineTo(box.x + box.w, y); ctx.stroke();
    const w = ctx.measureText(l.label.toUpperCase()).width + ls * 0.14 * l.label.length;
    const prefer = levels.length > 1 && l.price !== top ? ['below', 'above'] : ['above', 'below'];
    let pick = null, clear = false;
    for (const side of prefer) for (const at of ['right', 'left']) {
      if (clear) break;
      const by = side === 'above' ? y - 6 : y + ls + 4;
      const r = { x0: at === 'right' ? box.x + box.w - w : box.x, x1: at === 'right' ? box.x + box.w : box.x + w, y0: by - ls, y1: by, side, at, by };
      if (!pick) pick = r;
      if (!avoid.some((a) => hits(r, a)) && !placed.some((a) => hits(r, a)) && !crossed(r)) { pick = r; clear = true; }
    }
    placed.push(pick);
    vcLabel(ctx, l.label, pick.at === 'right' ? box.x + box.w : box.x, pick.by, ls, pal.muted, pick.at === 'right' ? 'right' : 'left');
  }
  ctx.restore();
}

function vcDim(settings) {
  const d = settings && settings.visionCard && settings.visionCard.dim;
  return typeof d === 'number' && Number.isFinite(d) ? Math.max(0, Math.min(0.9, d)) : 0.55;
}
function vcCrop(settings) {
  const c = settings && settings.visionCard && settings.visionCard.crop;
  if (!c || typeof c !== 'object') return { zoom: 1, x: 0.5, y: 0.5, start: 0, end: null };
  const zoom = Number.isFinite(Number(c.zoom)) ? Math.max(1, Math.min(3, Number(c.zoom))) : 1;
  const x = Number.isFinite(Number(c.x)) ? Math.max(0, Math.min(1, Number(c.x))) : 0.5;
  const y = Number.isFinite(Number(c.y)) ? Math.max(0, Math.min(1, Number(c.y))) : 0.5;
  const start = Number.isFinite(Number(c.start)) && Number(c.start) > 0 ? Number(c.start) : 0;
  const end = Number.isFinite(Number(c.end)) && Number(c.end) > start + 0.2 ? Number(c.end) : null;
  return { zoom, x, y, start, end };
}

/** Source rectangle { sx, sy, cw, ch, zoom, fx, fy } when covering W x H from sw x sh with optional zoom/pan crop. */
function vcVideoCropRect(sw, sh, W, H, crop) {
  if (!(sw > 0 && sh > 0 && W > 0 && H > 0)) return { sx: 0, sy: 0, cw: Math.max(1, sw || 1), ch: Math.max(1, sh || 1), zoom: 1, fx: 0.5, fy: 0.5 };
  const zoom = crop && Number.isFinite(Number(crop.zoom)) ? Math.max(1, Math.min(3, Number(crop.zoom))) : 1;
  const fx = crop && Number.isFinite(Number(crop.x)) ? Math.max(0, Math.min(1, Number(crop.x))) : 0.5;
  const fy = crop && Number.isFinite(Number(crop.y)) ? Math.max(0, Math.min(1, Number(crop.y))) : 0.5;
  const baseScale = Math.max(W / sw, H / sh);
  const cw = Math.min(sw, W / (baseScale * zoom));
  const ch = Math.min(sh, H / (baseScale * zoom));
  const sx = Math.max(0, Math.min(sw - cw, (sw - cw) * fx));
  const sy = Math.max(0, Math.min(sh - ch, (sh - ch) * fy));
  return { sx, sy, cw, ch, zoom, fx, fy };
}

/** Trimmed playback window { start, end, length } for a video of `duration` seconds. */
function vcVideoClipRange(duration, crop) {
  const dur = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const rawStart = crop && Number.isFinite(Number(crop.start)) ? Math.max(0, Number(crop.start)) : 0;
  const start = dur > 0 ? Math.min(Math.max(0, dur - 0.5), rawStart) : rawStart;
  const rawEnd = crop && Number.isFinite(Number(crop.end)) ? Number(crop.end) : null;
  const end = dur > 0 ? (rawEnd && rawEnd > start + 0.4 ? Math.min(dur, rawEnd) : dur) : (rawEnd || 0);
  return { start, end, length: Math.max(0, end - start) };
}

/** The skin's colours, with the win, loss and break-even colours from Style → Money when set. */
function vcPalette(skin, settings) {
  const base = VC_SKINS[skin] || VC_SKINS.glass;
  const hex = (v) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : null);
  const s = settings || {};
  return { ...base, up: hex(s.winColour) || base.up, down: hex(s.lossColour) || base.down, even: hex(s.evenColour) || base.even };
}

/** win, loss or even: a result inside the break-even range (Style → Money) counts as break-even. */
function vcOutcome(pnl) {
  const be = MONEY_FX.breakEven > 0 ? MONEY_FX.breakEven : 0;
  if (!(Math.abs(pnl) > be) || pnl === 0) return 'even';
  return pnl > 0 ? 'win' : 'loss';
}

/** Waits for Vision's fonts, so no card is drawn in a fallback face. */
async function vcFonts(plugin) {
  try { if (plugin && plugin.loadFonts) await plugin.loadFonts(); } catch (e) { /* fallbacks are drawn */ }
  try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) { /* same */ }
}

/** The largest size (≤ max) at which `text` fits `width`. */
function vcFit(ctx, text, font, max, width, min = 8) {
  let size = max;
  ctx.font = font(size);
  const w = ctx.measureText(text).width;
  if (w > width) size = Math.max(min, Math.floor(max * (width / w)));
  ctx.font = font(size);
  while (size > min && ctx.measureText(text).width > width) { size -= 1; ctx.font = font(size); }
  return size;
}

/** Text spaced out (micro-labels), drawn from x to the right or, with align 'right', ending at x. */
function vcTracked(ctx, text, x, y, track, align = 'left') {
  const chars = [...String(text)];
  const total = chars.reduce((w, c) => w + ctx.measureText(c).width, 0) + track * Math.max(0, chars.length - 1);
  let cx = align === 'right' ? x - total : x;
  ctx.textAlign = 'left';
  for (const c of chars) { ctx.fillText(c, cx, y); cx += ctx.measureText(c).width + track; }
  return total;
}

/** A micro-label (Geist Mono, upper case, tracked) that shrinks to fit `width` when given. */
function vcLabel(ctx, text, x, y, size, colour, align = 'left', width = 0) {
  const t = String(text).toUpperCase();
  let s = size;
  ctx.font = `500 ${s}px ${VC_MONO}`;
  const span = () => ctx.measureText(t).width + s * 0.14 * Math.max(0, t.length - 1);
  while (width && s > 9 && span() > width) { s -= 1; ctx.font = `500 ${s}px ${VC_MONO}`; }
  ctx.fillStyle = colour;
  ctx.textBaseline = 'alphabetic';
  return vcTracked(ctx, t, x, y, s * 0.14, align);
}

function vcRound(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/** The frame every Vision card shares: a flat skin, Inter Tight wordmark, date and one top divider.
 *  Returns the box the card's middle goes in: { x, y, w, h, u } (u: one unit, 1% of the card's short-side measure). */
/** A still picture scaled and cropped to the card once, then reused: a replay redraws the card every frame, and scaling
 *  a 12-megapixel photo each time dropped frames. Null for a video (its frames change) or with no document to cache in. */
const VC_PICTURE_CACHE = new WeakMap();
function vcPictureAt(picture, r, W, H) {
  if (typeof document === 'undefined' || (typeof HTMLVideoElement !== 'undefined' && picture instanceof HTMLVideoElement)) return null;
  const key = [r.sx, r.sy, r.cw, r.ch, W, H].join(',');
  const hit = VC_PICTURE_CACHE.get(picture);
  if (hit && hit.key === key) return hit.canvas;
  const c = document.createElement('canvas');
  const cx = c && c.getContext && c.getContext('2d');
  if (!cx) return null;
  c.width = W; c.height = H;
  cx.drawImage(picture, r.sx, r.sy, r.cw, r.ch, 0, 0, W, H);
  VC_PICTURE_CACHE.set(picture, { key, canvas: c });
  return c;
}
/** The Glass blur option of a share card: a frosted pane over whatever is painted so far, blurred under it. `through`
 *  (a moving background painted by the video itself) leaves only the tint. */
function vcGlass(ctx, W, H, light, through) {
  const short = Math.min(W, H);
  const m = Math.round(short * 0.035);
  const pane = () => { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(m, m, W - m * 2, H - m * 2, m * 1.2); else ctx.rect(m, m, W - m * 2, H - m * 2); };
  ctx.save();
  pane();
  ctx.clip();
  const from = ctx.canvas;
  if (!through && from) {
    if (typeof ctx.filter === 'string') {
      ctx.filter = `blur(${Math.round(short * 0.03 * (from.width / W))}px)`;
      ctx.drawImage(from, 0, 0, from.width, from.height, 0, 0, W, H);
      ctx.filter = 'none';
    } else if (typeof document !== 'undefined') { // no canvas filters (iPhone): shrink and stretch back
      const small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(W / 28));
      small.height = Math.max(1, Math.round(H / 28));
      small.getContext('2d').drawImage(from, 0, 0, small.width, small.height);
      ctx.drawImage(small, 0, 0, W, H);
    }
  }
  ctx.fillStyle = light ? 'rgba(255,255,255,0.4)' : 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
  ctx.save();
  pane();
  ctx.lineWidth = Math.max(1, short * 0.0015);
  ctx.strokeStyle = light ? 'rgba(0,0,0,0.1)' : 'rgba(255,255,255,0.18)';
  ctx.stroke();
  ctx.restore();
}

function vcFrame(ctx, W, H, pal, skin, opts = {}) {
  const { right, picture, dim, crop } = opts;
  const u = Math.min(W, H * 1.25) / 100; // 16:9 cards keep readable type instead of shrinking to their height
  const pad = Math.round(Math.min(W, H) * 0.075);
  ctx.save();
  const through = picture === SEE_THROUGH;
  const hasPic = !through && picture && (picture.videoWidth || picture.width);
  if (through) {
    ctx.clearRect(0, 0, W, H);
  } else if (hasPic) {
    const sw = picture.videoWidth || picture.width, sh = picture.videoHeight || picture.height;
    const r = vcVideoCropRect(sw, sh, W, H, crop);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, W, H);
    const still = vcPictureAt(picture, r, W, H);
    if (still) ctx.drawImage(still, 0, 0, W, H);
    else ctx.drawImage(picture, r.sx, r.sy, r.cw, r.ch, 0, 0, W, H);
  } else {
    ctx.fillStyle = skin === 'glass' ? '#000000' : pal.bg;
    ctx.fillRect(0, 0, W, H);
  }
  if (through || hasPic) {
    const shade = typeof dim === 'number' && Number.isFinite(dim) ? Math.max(0, Math.min(0.92, dim)) : 0.55;
    if (skin === 'light') {
      ctx.fillStyle = `rgba(247,246,242,${shade})`;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = `rgba(0,0,0,${shade})`;
      ctx.fillRect(0, 0, W, H);
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, 'rgba(0,0,0,0.32)');
      grad.addColorStop(0.5, 'rgba(0,0,0,0.08)');
      grad.addColorStop(1, 'rgba(0,0,0,0.48)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }
  }
  if (opts.glass) vcGlass(ctx, W, H, skin === 'light', through);
  const micro = Math.max(11, Math.round(u * 2.2));
  const headY = pad + micro;
  ctx.font = `700 ${Math.round(micro * 1.2)}px ${VC_SANS}`;
  ctx.fillStyle = pal.ink;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('VISION', pad, headY);
  const markW = ctx.measureText('VISION').width;
  if (right) vcLabel(ctx, right, W - pad, headY, micro, pal.muted, 'right', W - pad * 2 - markW - micro * 2);
  ctx.fillStyle = pal.line;
  ctx.fillRect(pad, headY + micro * 1.1, W - pad * 2, 1);
  ctx.restore();
  const top = headY + micro * 1.1 + u * 5;
  return { x: pad, y: top, w: W - pad * 2, h: H - pad - top, u, micro };
}

function vcAlpha(hex, a) {
  const n = parseInt(String(hex).slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Draws a dot and its quiet ENTRY / EXIT micro-label clamped inside `box`. */
function vcMarkDot(ctx, box, x, y, dot, pal, tone, filled, tag, below, micro) {
  ctx.beginPath();
  ctx.arc(x, y, dot, 0, Math.PI * 2);
  ctx.fillStyle = filled ? tone : pal.bg;
  ctx.fill();
  ctx.lineWidth = Math.max(2, box.h / 70);
  ctx.strokeStyle = tone;
  ctx.stroke();
  if (!tag) return;
  const ls = Math.max(9, Math.round(micro * 0.85));
  ctx.font = `500 ${ls}px ${VC_MONO}`;
  const up = tag.toUpperCase();
  const track = ls * 0.12;
  const tw = [...up].reduce((w, c) => w + ctx.measureText(c).width, 0) + track * Math.max(0, up.length - 1);
  const lx = Math.max(box.x, Math.min(box.x + box.w - tw, x - tw / 2));
  const ly = below
    ? (y + dot + ls + 4 <= box.y + box.h ? y + dot + ls + 4 : Math.max(box.y + ls, y - dot - 6))
    : (y - dot - 6 >= box.y + ls ? y - dot - 6 : Math.min(box.y + box.h, y + dot + ls + 4));
  ctx.fillStyle = filled ? tone : pal.muted;
  ctx.textBaseline = 'alphabetic';
  vcTracked(ctx, up, lx, ly, track, 'left');
}

/** A price line in a box: the trade's stretch in the result's colour, dots and labels at the entry and exit. */
function vcPriceLine(ctx, box, chart, t, pal, tone, progress = 1, micro = 11, opts = {}) {
  const raw = (chart && chart.points) || [];
  if (raw.length < 2) return false;
  // the stretch around the trade, passing through the trade's own entry and exit
  const view = chartWindow(raw, t, chart.plan, 'tight');
  const pts = view.points, marks = view;
  if (pts.length < 2) return false;
  const drawn = easeInOut(Math.max(0, Math.min(1, progress / 0.75)));
  const levels = opts.levels || [];
  const { lo, hi } = vcPriceSpan(pts.map((p) => p.price), levels);
  const marksOn = opts.marks !== false;
  const first = pts[0].ms, span = pts[pts.length - 1].ms - first;
  const X = (i) => box.x + (span > 0 ? (pts[i].ms - first) / span : i / (pts.length - 1)) * box.w;
  const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
  const dot = Math.max(4, box.h / 26);
  ctx.save();
  if (drawn < 1) { ctx.beginPath(); ctx.rect(box.x - dot * 2, box.y - dot * 2 - micro, dot * 4 + box.w * drawn, box.h + dot * 4 + micro * 2); ctx.clip(); }
  // where the entry and exit dots go: on the line, but held apart when a quick trade would put one on top of the other
  const both = marks.entry >= 0 && marks.exit > marks.entry;
  const at = both ? vcMarkSpread(X(marks.entry), Y(pts[marks.entry].price), X(marks.exit), Y(pts[marks.exit].price), dot) : null;
  const room = [];
  if (marksOn && marks.entry >= 0) {
    room.push(vcMarkRoom(at ? at.ex : X(marks.entry), at ? at.ey : Y(pts[marks.entry].price), dot, micro));
    if (at) room.push(vcMarkRoom(at.xx, at.xy, dot, micro));
  }
  // the entry price as a quiet hairline, so SL, entry and TP read as three levels
  if (marks.entry >= 0 && levels.length) { ctx.fillStyle = pal.line; ctx.fillRect(box.x, Math.round(Y(pts[marks.entry].price)), box.w, 1); }
  vcLevelLines(ctx, box, levels, Y, pal, micro, room, pts.map((p, i) => ({ x: X(i), y: Y(p.price) })));
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.5, box.h / 90);
  ctx.strokeStyle = vcAlpha(pal.ink.startsWith('#') ? pal.ink : '#888888', 0.42);
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(X(i), Y(p.price)) : ctx.moveTo(X(i), Y(p.price))));
  ctx.stroke();
  if (marks.entry >= 0 && marks.exit > marks.entry) {
    ctx.strokeStyle = tone;
    ctx.lineWidth *= 1.6;
    ctx.beginPath();
    for (let i = marks.entry; i <= marks.exit; i++) (i === marks.entry ? ctx.moveTo(X(i), Y(pts[i].price)) : ctx.lineTo(X(i), Y(pts[i].price)));
    ctx.stroke();
    const goUp = pts[marks.exit].price >= pts[marks.entry].price;
    if (!marksOn) { ctx.restore(); return true; }
    if (X(marks.entry) <= box.x + box.w * drawn + 0.5) vcMarkDot(ctx, box, at.ex, at.ey, dot, pal, tone, false, tx('Entry'), goUp, micro);
    if (X(marks.exit) <= box.x + box.w * drawn + 0.5) vcMarkDot(ctx, box, at.xx, at.xy, dot, pal, tone, true, tx('Exit'), !goUp, micro);
  } else if (marksOn && marks.entry >= 0 && X(marks.entry) <= box.x + box.w * drawn + 0.5) {
    vcMarkDot(ctx, box, X(marks.entry), Y(pts[marks.entry].price), dot, pal, tone, false, tx('Entry'), true, micro);
  }
  ctx.restore();
  return true;
}

/** Direct Entry → Exit price vector when market bars are unavailable (older trades, weekends, or offline). */
function vcDirectPriceLine(ctx, box, t, pal, tone, progress = 1, micro = 11, opts = {}) {
  const entry = Number(t.entry), exit = Number(t.exit);
  if (t.pnlOnly || !Number.isFinite(entry) || !Number.isFinite(exit)) return false;
  const drawn = easeInOut(Math.max(0, Math.min(1, progress / 0.75)));
  const levels = opts.levels || [];
  const { lo, hi } = vcPriceSpan([entry, exit], levels);
  const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
  const x0 = box.x + box.w * 0.14, x1 = box.x + box.w * 0.86;
  const y0 = Y(entry), y1 = Y(exit);
  const dot = Math.max(4, box.h / 26);
  ctx.save();
  vcLevelLines(ctx, box, levels, Y, pal, micro, opts.marks === false ? [] : [vcMarkRoom(x0, y0, dot, micro), vcMarkRoom(x1, y1, dot, micro)]);
  ctx.fillStyle = pal.line;
  ctx.fillRect(box.x, Math.round(y0), box.w, 1);
  const curX = x0 + (x1 - x0) * drawn, curY = y0 + (y1 - y0) * drawn;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2.2, box.h / 56);
  ctx.strokeStyle = tone;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(curX, curY);
  ctx.stroke();
  const goUp = exit >= entry;
  if (opts.marks === false) { ctx.restore(); return true; }
  vcMarkDot(ctx, box, x0, y0, dot, pal, tone, false, tx('Entry'), goUp, micro);
  if (drawn >= 0.99) vcMarkDot(ctx, box, x1, y1, dot, pal, tone, true, tx('Exit'), !goUp, micro);
  ctx.restore();
  return true;
}

/** The facts under a trade's result, in order; empty ones are left out. Money is never among them with Hide P&L. */
function vcTradeFacts(t, show = VC_SHOW) {
  const out = [];
  const r = rMultiple(t);
  if (show.prices && !t.pnlOnly && Number.isFinite(Number(t.entry))) out.push(['Entry', tickPrice(t.entry, t)]);
  if (show.prices && !t.pnlOnly && Number.isFinite(Number(t.exit))) out.push(['Exit', tickPrice(t.exit, t)]);
  if (show.size && !t.pnlOnly && t.qty) out.push(['Size', sizeText(t)]);
  if (show.r && r !== null) out.push(['R', rLabel(r)]);
  if (show.held && t.duration > 0) out.push(['Held', shortDuration(t.duration)]);
  if (show.setup && (t.setups || []).length) out.push(['Setup', t.setups[0]]);
  const rules = tradeRules(t);
  if (show.rules && rules.total) out.push(['Rules kept', `${rules.kept} / ${rules.total}`]);
  return out;
}

const VC_TONE = { win: 'up', loss: 'down', even: 'even' };
const VC_WORD = { win: 'win', loss: 'loss', even: 'break-even' };
const vcSignedR = (r) => (r === null || !Number.isFinite(r) ? '' : rLabel(r));
const vcSignedMoney = (n) => `${n > 0 ? '+' : ''}${money(n)}`;

/** How tall a facts grid of `n` figures is. */
function vcGridHeight(n, cellH, gap) {
  const rows = Math.ceil(n / 2);
  return rows ? rows * cellH + (rows - 1) * gap : 0;
}

/** A facts grid: two columns of hairline rows, in every skin (trade cards carry no boxes). */
function vcFactsGrid(ctx, grid, facts, pal, u, micro, cellH, gap) {
  const colW = (grid.w - gap) / 2;
  facts.forEach(([label, value], i) => {
    const cx = grid.x + (i % 2) * (colW + gap);
    const cy = grid.y + Math.floor(i / 2) * (cellH + gap);
    ctx.fillStyle = pal.line;
    ctx.fillRect(cx, cy, colW, 1);
    vcLabel(ctx, tx(label), cx, cy + micro * 1.9, micro, pal.muted, 'left', colW);
    const vSize = vcFit(ctx, String(value), (s) => `400 ${s}px ${VC_SANS}`, Math.round(u * 4.2), colW);
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'left';
    ctx.fillText(String(value), cx, cy + cellH - u * 1.6 - vSize * 0.05);
  });
}

/** An equity line in a box: the running result in the tone, a soft fill toward zero and a hairline at zero. */
function vcSpark(ctx, box, values, pal, tone, progress = 1) {
  if (!values || values.length < 2) return false;
  let lo = Math.min(0, ...values), hi = Math.max(0, ...values);
  if (!(hi > lo)) hi = lo + 1;
  const X = (i) => box.x + (i / (values.length - 1)) * box.w;
  const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
  const drawn = easeInOut(Math.max(0, Math.min(1, progress / 0.75)));
  const dotR = Math.max(4, box.h / 30);
  const y0 = Y(0);
  ctx.save();
  if (drawn < 1) { ctx.beginPath(); ctx.rect(box.x - dotR * 2, box.y - dotR * 2, dotR * 4 + box.w * drawn, box.h + dotR * 4); ctx.clip(); }
  ctx.fillStyle = pal.line;
  ctx.fillRect(box.x, Math.round(y0), box.w, 1);
  const peakA = pal.tile ? 0.22 : 0.12;
  const g = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
  if (hi > 0 && lo < 0) {
    const z = Math.max(0.01, Math.min(0.99, (y0 - box.y) / (box.h || 1)));
    g.addColorStop(0, vcAlpha(tone, peakA));
    g.addColorStop(z, vcAlpha(tone, 0.02));
    g.addColorStop(1, vcAlpha(tone, peakA));
  } else if (lo < 0) {
    g.addColorStop(0, vcAlpha(tone, 0));
    g.addColorStop(1, vcAlpha(tone, peakA));
  } else {
    g.addColorStop(0, vcAlpha(tone, peakA));
    g.addColorStop(1, vcAlpha(tone, 0));
  }
  ctx.beginPath();
  values.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
  ctx.lineTo(X(values.length - 1), y0);
  ctx.lineTo(X(0), y0);
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(2, box.h / 70);
  ctx.strokeStyle = tone;
  ctx.beginPath();
  values.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
  ctx.stroke();
  ctx.restore();
  // live tip dot while drawing, settled end dot once complete
  const last = values.length - 1;
  const f = drawn * last;
  const i0 = Math.min(last, Math.floor(f)), i1 = Math.min(last, i0 + 1), frac = f - i0;
  const tipX = drawn >= 1 ? X(last) : X(i0) + (X(i1) - X(i0)) * frac;
  const tipY = drawn >= 1 ? Y(values[last]) : Y(values[i0] + (values[i1] - values[i0]) * frac);
  ctx.save();
  ctx.beginPath();
  ctx.arc(tipX, tipY, dotR, 0, Math.PI * 2);
  ctx.fillStyle = tone;
  ctx.fill();
  ctx.restore();
  return true;
}

/** Bars around a zero line, one per value (a day: one per trade; a week: one per day). A win stands above the line,
 *  a loss hangs below it, each as tall as its size against the largest, so a big win and a small loss look different.
 *  The zero line sits where the largest win and loss put it. `labels` (short, optional) go under the bars. */
function vcBars(ctx, box, values, pal, progress = 1, micro = 11, labels = null, useR = false) {
  const vals = (values || []).map((v) => (Number.isFinite(v) ? v : 0));
  if (!vals.length) return false;
  const up = Math.max(0, ...vals), down = Math.max(0, ...vals.map((v) => -v));
  const labelH = labels && labels.length === vals.length ? micro * 2 : 0;
  const area = { x: box.x, y: box.y, w: box.w, h: box.h - labelH };
  const span = up + down || 1;
  const zero = area.y + area.h * (up / span || (down ? 0 : 1));
  const grow = easeInOut(Math.max(0, Math.min(1, progress / 0.75)));
  const slot = area.w / vals.length;
  const bw = Math.max(2, Math.min(slot * 0.56, area.h * 0.12));
  ctx.save();
  ctx.fillStyle = pal.line;
  ctx.fillRect(area.x, Math.round(zero), area.w, 1);
  vals.forEach((v, i) => {
    const h = (Math.abs(v) / span) * area.h * grow;
    const x = area.x + slot * i + (slot - bw) / 2;
    // R is not dollars: the break-even range (Style > Money) only applies to money
    const tone = pal[VC_TONE[useR ? (v > 0 ? 'win' : v < 0 ? 'loss' : 'even') : vcOutcome(v)]];
    if (h >= 1) {
      vcRound(ctx, x, v >= 0 ? zero - h : zero + 1, bw, h, Math.min(bw / 2, h / 2, 999));
      ctx.fillStyle = tone;
      ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(x + bw / 2, zero, Math.max(2, bw / 4), 0, Math.PI * 2); ctx.fillStyle = tone; ctx.fill();
    }
    if (labelH && labels[i]) vcLabel(ctx, labels[i], x + bw / 2 + vcLabelHalf(ctx, labels[i], micro), box.y + box.h - micro * 0.2, micro, pal.muted, 'right');
  });
  ctx.restore();
  return true;
}
/** Half a micro-label's width, to centre it under a bar. */
function vcLabelHalf(ctx, text, size) {
  const t = String(text).toUpperCase();
  ctx.font = `500 ${size}px ${VC_MONO}`;
  return (ctx.measureText(t).width + size * 0.14 * Math.max(0, t.length - 1)) / 2;
}

/** What a period card draws in its middle: a day has one bar per trade in the order taken (an equity line over one
 *  day says little), a week one bar per trading day, and a month its equity line. `null` when there is nothing. */
function vcPeriodChart(trades, unit, useR) {
  const sorted = [...(trades || [])].sort(byTime);
  const value = (t) => { const v = useR ? rMultiple(t) : netPnl(t); return Number.isFinite(v) ? v : 0; };
  if (!sorted.length) return null;
  if (unit === 'day') return { kind: 'bars', values: sorted.map(value), labels: sorted.length <= 12 ? sorted.map((_, i) => String(i + 1)) : null };
  if (unit === 'week') {
    const byDay = new Map();
    for (const t of sorted) byDay.set(t.date, (byDay.get(t.date) || 0) + value(t));
    const days = [...byDay.keys()].sort();
    const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    return { kind: 'bars', values: days.map((d) => byDay.get(d)), labels: days.map((d) => tx(names[new Date(`${d}T12:00:00`).getDay()])) };
  }
  if (sorted.length < 2) return null;
  let run = 0;
  return { kind: 'line', values: [0, ...sorted.map((t) => (run += value(t)))] };
}

/** The layout Vision's cards share: an eyebrow (a big word and a micro tag), the hero figure, the accent word with a
 *  note beside it, an optional line of text, something in the middle (a price line, an equity line, a calendar), then
 *  the facts grid. Wide cards put the facts on the right. `c`: { pal, tone, right, eyebrow, tag, hero, word, wordNote,
 *  note, facts, limit, middle(ctx, box), middleMax }. */
function vcHeroCard(canvas, o, c) {
  const W = o.w, H = o.h;
  const ctx = canvas.getContext('2d');
  const pal = c.pal;
  const box = vcFrame(ctx, W, H, pal, o.skin, { right: c.right, holder: o.holder, tone: c.tone, picture: o.picture, dim: o.dim, crop: o.crop, glass: o.glass });
  const { u, micro } = box;
  const wide = W / H > 1.4;
  const left = wide ? { x: box.x, y: box.y, w: box.w * 0.5, h: box.h } : box;
  const right = wide ? { x: box.x + box.w * 0.56, y: box.y, w: box.w * 0.44, h: box.h } : null;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  // the eyebrow
  let y = left.y + micro;
  const eyebrow = String(c.eyebrow || '');
  // `avatar`: { img, initial } — a round picture before the eyebrow (the profile card)
  const av = c.avatar ? Math.round(u * (wide ? 8 : 7.4)) : 0;
  const ex = left.x + (av ? av + micro * 1.1 : 0);
  const ebSize = vcFit(ctx, eyebrow, (s) => `500 ${s}px ${VC_SANS}`, Math.round(u * (wide ? 5.4 : 4.6)), left.w * 0.7 - (ex - left.x));
  if (av) {
    y += Math.max(0, av / 2 - micro); // the picture's top sits on the frame line's gap
    const cx = left.x + av / 2, cy = y;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, av / 2, 0, Math.PI * 2);
    ctx.clip();
    if (c.avatar.img) ctx.drawImage(c.avatar.img, cx - av / 2, cy - av / 2, av, av);
    else {
      ctx.fillStyle = vcAlpha(pal.ink, 0.12);
      ctx.fillRect(cx - av / 2, cy - av / 2, av, av);
      ctx.fillStyle = pal.ink;
      ctx.font = `500 ${Math.round(av * 0.44)}px ${VC_SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText(String(c.avatar.initial || '').slice(0, 1).toUpperCase(), cx, cy + av * 0.16);
      ctx.textAlign = 'left';
    }
    ctx.restore();
    ctx.strokeStyle = pal.line;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, av / 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.font = `500 ${ebSize}px ${VC_SANS}`;
  ctx.fillStyle = pal.ink;
  const ebY = y + ebSize * 0.35;
  ctx.fillText(eyebrow, ex, ebY);
  const ebW = ctx.measureText(eyebrow).width;
  if (c.tag) vcLabel(ctx, c.tag, ex + ebW + micro * 1.2, ebY, micro, pal.muted, 'left', left.x + left.w - ex - ebW - micro * 1.2);
  y += Math.max(ebSize * 0.35, av / 2) + u * (wide ? 4 : 3);
  // the hero figure (never clipped: it shrinks to the column)
  if (c.hero) {
    const size = vcFit(ctx, c.heroFit || c.hero, (s) => `200 ${s}px ${VC_SANS}`, Math.round(u * (wide ? 15 : 19)), left.w);
    y += size * 0.8;
    ctx.fillStyle = pal.ink;
    ctx.fillText(c.hero, left.x - size * 0.03, y);
    y += u * 1.5;
  }
  // the accent word in the tone, with its note
  const accSize = c.hero ? Math.round(u * (wide ? 6 : 6.4)) : Math.round(u * 16);
  y += accSize * 0.85;
  const accFit = vcFit(ctx, c.word || '', (s) => `700 ${s}px ${VC_ACCENT}`, accSize, left.w);
  ctx.fillStyle = c.tone;
  ctx.fillText(c.word || '', left.x, y);
  const wordW = ctx.measureText(c.word || '').width;
  if (c.wordNote) vcLabel(ctx, c.wordNote, left.x + wordW + micro * 1.4, y, micro, pal.muted, 'left', left.w - wordW - micro * 1.4);
  y += accFit * 0.35 + u * 4;
  // a line of your own words
  if (c.note) {
    const ns = vcFit(ctx, c.note, (s) => `400 ${s}px ${VC_SANS}`, Math.round(u * 3.4), left.w);
    y += ns * 0.4;
    ctx.fillStyle = pal.muted;
    ctx.fillText(c.note, left.x, y);
    y += u * 3.5;
  }
  // the facts, then the middle in what is left
  const limit = c.limit ?? (wide ? 6 : W === H ? 4 : 6);
  let shown = (c.facts || []).slice(0, limit);
  const cellH = u * (wide ? 9.6 : 10.5) * (pal.tile ? 1.22 : 1.12);
  const gap = u * 1.6;
  // `sideMiddle`: on a wide card the middle takes the right column and the facts sit under the hero
  const side = wide && c.sideMiddle;
  const place = () => {
    const gridH = vcGridHeight(shown.length, cellH, gap);
    const grid = side ? { x: left.x, y: box.y + box.h - gridH, w: left.w }
      : wide ? { x: right.x, y: right.y + (right.h - gridH) / 2, w: right.w } : { x: box.x, y: box.y + box.h - gridH, w: box.w };
    return { grid, space: (wide && !side ? box.y + box.h : grid.y - u * 4) - y };
  };
  let { grid, space } = place();
  // `middleMin` (in u): the middle keeps at least this much height, a row of facts giving way for it
  if (c.middle && !side && c.middleMin) while (space < u * c.middleMin && shown.length > 2) { shown = shown.slice(0, shown.length - (shown.length % 2 || 2)); ({ grid, space } = place()); }
  // facts under the hero give way, a row at a time, rather than run into the result
  if (side) while (grid.y < y && shown.length > 2) { shown = shown.slice(0, shown.length - (shown.length % 2 || 2)); ({ grid, space } = place()); }
  if (side && c.middle) c.middle(ctx, right, { u, micro });
  else if (c.middle && space > u * 10) c.middle(ctx, { x: left.x, y: y + u, w: left.w, h: Math.min(space - u * 2, c.middleMax || u * 30) }, { u, micro });
  vcFactsGrid(ctx, grid, shown, pal, u, micro, cellH, gap);
}

/** A figure on its way up: whole while the final one is whole, so it never grows wider than where it lands. */
const vcCount = (v, f) => (f >= 1 ? v : Math.abs(v - Math.round(v)) < 0.005 ? Math.round(v * f) : Math.round(v * f * 100) / 100);

/** The trade P&L card. `o`: { w, h, skin, settings, hideMoney, chart (price data or null), showChart, holder }. */
function drawVisionTradeCard(canvas, t, o) {
  const pal = vcPalette(o.skin, o.settings);
  const pnl = netPnl(t);
  const outcome = vcOutcome(pnl);
  const tone = pal[VC_TONE[outcome]];
  const r = vcSignedR(rMultiple(t));
  const progress = o.progress === undefined ? 1 : o.progress;
  const counted = easeOut(progress);
  const heroFit = o.hideMoney ? r : vcSignedMoney(pnl);
  const hero = progress >= 1 ? heroFit : o.hideMoney ? (r ? vcSignedR(rMultiple(t) * counted) : r) : vcSignedMoney(vcCount(pnl, counted));
  const side = String(t.direction || '').toUpperCase();
  const show = vcShown(o.settings);
  const line = { levels: vcLevels(t, show), marks: show.marks };
  vcHeroCard(canvas, o, {
    pal, tone,
    right: [t.date, t.time].filter(Boolean).join(' · '),
    eyebrow: t.symbol,
    tag: side ? tx(side === 'SHORT' ? 'Short' : 'Long') : '',
    hero, heroFit,
    word: tx(VC_WORD[outcome]),
    wordNote: o.hideMoney || !show.r ? '' : r,
    facts: vcTradeFacts(t, show).filter(([k]) => !(k === 'R' && o.hideMoney && hero)),
    sideMiddle: !!o.showChart && !t.pnlOnly, // chart first: on a wide card the line takes the right column, the facts sit under the result
    middleMin: 24, middleMax: o.h * 0.5, // the price line gets a tall band, so a trade reads as a move and not a flat stroke
    middle: !o.showChart || t.pnlOnly ? null : (ctx, b, k) => {
      const m = (k && k.micro) || 11;
      // the fetched line when it draws, the trade's own entry and exit otherwise (a share card never goes without its line)
      if (o.chart && o.chart.points && o.chart.points.length >= 2 && vcPriceLine(ctx, b, o.chart, t, pal, tone, progress, m, line)) return true;
      if (o.loading) { vcLabel(ctx, tx('Loading price line…'), b.x, b.y + b.h / 2, m, pal.muted, 'left', b.w); return true; }
      return vcDirectPriceLine(ctx, b, t, pal, tone, progress, m, line);
    },
  });
}

/** What the Share day / week / month card says, rules kept first: periodFacts plus rules, worst trade and green days. */
function vcPeriodFacts(d, useR) {
  const fmt = (v) => (useR ? vcSignedR(v) : vcSignedMoney(v));
  const out = [];
  if (!d.count) return out;
  if (d.rules && d.rules.total) out.push(['Rules kept', `${d.rules.kept} / ${d.rules.total}`]);
  out.push(['Win rate', `${Math.round(d.winRate)}%`]);
  if (d.bestValue !== null && Number.isFinite(d.bestValue)) out.push(['Best trade', fmt(d.bestValue)]);
  if (d.count > 1 && d.worstValue !== null && Number.isFinite(d.worstValue)) out.push(['Worst trade', fmt(d.worstValue)]);
  if (d.days > 1) out.push(['Green days', `${d.greenDays} / ${d.days}`]);
  return out;
}

/** Worst trade and green days for the period card (periodFacts has the rest). */
function vcPeriodExtra(trades, useR) {
  const value = (t) => (useR ? rMultiple(t) : netPnl(t));
  const worst = trades.length ? trades.reduce((a, t) => (netPnl(t) < netPnl(a) ? t : a), trades[0]) : null;
  const byDay = new Map();
  for (const t of trades) byDay.set(t.date, (byDay.get(t.date) || 0) + netPnl(t));
  return { worstValue: worst ? value(worst) : null, days: byDay.size, greenDays: [...byDay.values()].filter((v) => vcOutcome(v) === 'win').length };
}

/** The Share day / week / month card. `d`: periodFacts + { label, title, rules, message }; `o` as for the trade card. */
function drawVisionPeriodCard(canvas, d, o) {
  const pal = vcPalette(o.skin, o.settings);
  const useR = !!d.useR;
  const known = d.total !== null && Number.isFinite(d.total);
  const outcome = !d.count || !known ? 'even' : useR ? (d.total > 0 ? 'win' : d.total < 0 ? 'loss' : 'even') : vcOutcome(d.total);
  const tone = pal[VC_TONE[outcome]];
  const prog = easeOut(o.progress === undefined ? 1 : o.progress);
  vcHeroCard(canvas, o, {
    pal, tone,
    right: d.title,
    eyebrow: tx(d.label),
    tag: d.count ? `${d.count} ${tx(d.count === 1 ? 'trade' : 'trades')}` : '',
    hero: !d.count ? '' : !known ? '—' : (useR ? vcSignedR(d.total * prog) : vcSignedMoney(vcCount(d.total, prog))),
    heroFit: d.count ? (!known ? '—' : useR ? vcSignedR(d.total) : vcSignedMoney(d.total)) : '',
    word: d.count ? tx(VC_WORD[outcome]) : tx('No trades'),
    note: d.message || '',
    facts: vcPeriodFacts(d, useR),
    middleMin: d.chart ? 22 : 0, middleMax: o.h * 0.42,
    middle: d.chart && d.chart.kind === 'bars' ? (ctx, b, k) => vcBars(ctx, b, d.chart.values, pal, o.progress === undefined ? 1 : o.progress, (k && k.micro) || 11, d.chart.labels, useR)
      : (d.chart ? d.chart.values : d.equity) && (d.chart ? d.chart.values : d.equity).length >= 2 ? (ctx, b) => vcSpark(ctx, b, d.chart ? d.chart.values : d.equity, pal, tone, o.progress === undefined ? 1 : o.progress) : null,
  });
}

/** Wrap a quote at word boundaries for the share card; ctx.measureText uses the selected Vision face. */
function quoteCardLines(ctx, text, width) {
  const lines = [];
  let line = '';
  for (const word of String(text || '').trim().split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; }
    else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** The quote card's minimal frame: one Inter Tight wordmark at the top, a date, and no repeat brand at the foot. */
function vcQuoteFrame(ctx, W, H, pal, skin, date, opts = {}) {
  return vcFrame(ctx, W, H, pal, skin, { right: date, ...opts });
}

/** The daily line as a Vision share image: the quote is the only headline, with its source and the shared card frame. */
function drawVisionQuoteCard(canvas, data, o) {
  const W = o.w, H = o.h, ctx = canvas.getContext('2d');
  const pal = vcPalette(o.skin, o.settings);
  const box = vcQuoteFrame(ctx, W, H, pal, o.skin, data.date, { picture: o.picture, dim: o.dim, crop: o.crop, glass: o.glass });
  const maxWidth = box.w * 0.88;
  let size = Math.round(Math.min(box.w * 0.06, box.h * 0.12));
  const min = Math.max(20, Math.round(size * 0.58));
  let lines;
  do {
    ctx.font = `500 ${size}px ${VC_SANS}`;
    lines = quoteCardLines(ctx, data.line, maxWidth);
    if (lines.length * size * 1.28 <= box.h * 0.72 || size <= min) break;
    size -= 1;
  } while (size > min);
  ctx.font = `500 ${size}px ${VC_SANS}`;
  ctx.fillStyle = pal.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const lineH = size * 1.28;
  const totalH = lines.length * lineH;
  const firstY = box.y + box.h * 0.47 - totalH / 2 + lineH / 2;
  lines.forEach((line, i) => ctx.fillText(line, W / 2, firstY + i * lineH, maxWidth));
  vcLabel(ctx, data.by, box.x, box.y + box.h - box.u * 4.5, box.micro, pal.muted, 'left', box.w * 0.88);
  ctx.restore();
}

class QuoteCardModal extends ThemedModal {
  constructor(app, plugin, line, by, date) {
    super(app);
    this.plugin = plugin;
    this.data = { line, by, date };
  }
  onOpen() {
    this.modalEl.addClass('tvj-flex-modal', 'tvj-vc-quote-modal');
    accentTitle(this.contentEl, 'h2', "Share today's quote");
    vcDialog(this, this.contentEl, {
      card: 'period', label: "Today's quote", noName: true,
      draw: (canvas, o) => drawVisionQuoteCard(canvas, this.data, o),
      saveName: () => `${this.data.date} quote card`,
    });
  }
  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}

/** The Card row: Night, Day and, on the cards with a line to draw, Replay (`third`: [saved key, name]). */
function vcCardRow(modal, parent, card, third) {
  const look = vcLook(modal.plugin.settings, card, third && third[0]);
  vcSeg(parent, 'Card', [['glass', 'Night'], ['light', 'Day'], ...(third ? [third] : [])], look.skin, (v) => vcKeep(modal, { [card === 'trade' ? 'skin' : `skin_${card}`]: v }));
}

/** Keeps a card setting. While a card dialog is open (modal.vcLive) it changes in place: the canvas is redrawn at its new
 *  size or skin and nothing else is rebuilt. Only a switch to or from the card's older design draws the dialog again. */
async function vcKeep(modal, patch) {
  const settings = modal.plugin.settings;
  settings.visionCard = { ...(settings.visionCard || {}), ...patch };
  const saved = modal.plugin.saveData(settings);
  if (modal.vcLive && modal.vcLive.apply(patch)) return saved;
  await saved;
  rerender(modal);
}

/** A labelled row of on/off chips, each saved under visionCard.show (several can be on at once). `items`: [[key, label]];
 *  the row is left out when no item is given (a trade with no stop and no target has no Stop or Target chip). */
function vcToggles(modal, parent, label, items) {
  if (!items.length) return null;
  const row = parent.createDiv({ cls: 'tvj-chart-row tvj-vc-row' });
  row.createDiv({ cls: 'tvj-tf-label', text: tx(label) });
  const liquid = isLiquid();
  const box = row.createDiv({ cls: liquid ? 'vk-tabs vk-vc-seg' : 'tvj-seg', attr: { role: 'group', 'aria-label': tx(label) } });
  for (const [key, text] of items) {
    const b = box.createEl('button', { cls: liquid ? 'vk-tab' : '', attr: { type: 'button' } });
    if (liquid) b.createSpan({ cls: 'vk-tab-text', text: tx(text) }); else b.setText(tx(text));
    const paint = () => { const on = vcShown(modal.plugin.settings)[key]; b.toggleClass(liquid ? 'is-active' : 'is-on', on); b.setAttribute('aria-pressed', String(on)); };
    paint();
    b.addEventListener('click', () => {
      const show = { ...vcShown(modal.plugin.settings) };
      show[key] = !show[key];
      vcKeep(modal, { show });
      paint();
    });
  }
  return row;
}

/** The Glass blur switch of a share dialog, one setting for every card. */
function vcGlassRow(parent, settings, pick) {
  vcSeg(parent, 'Glass blur', [['off', 'Off'], ['on', 'Blur']], (settings.visionCard || {}).glass ? 'on' : 'off', (v) => pick(v === 'on'));
}

/** A labelled segment row of choices. */
function vcSeg(parent, label, options, now, pick) {
  const row = parent.createDiv({ cls: 'tvj-chart-row tvj-vc-row' });
  row.createDiv({ cls: 'tvj-tf-label', text: tx(label) });
  let cur = now;
  // Vision: kit tabs; Classic keeps the old segmented control. pick(value) runs once per change
  const sw = vkSwitch(row, options.map(([value, text]) => [value, tx(text)]), cur, (value) => {
    if (cur === value) return;
    cur = value;
    sw.vkSet(value);
    pick(value);
  }, { aria: tx(label), cls: 'vk-vc-seg', pressed: true });
}

/** Interactive crop & trim modal for the card background video (or image): drag preview to pan, zoom slider, and
 *  start/end trim sliders with live looping playback. Saves to `settings.visionCard.crop` via `onApply(crop)`. */
class VideoCropModal extends ThemedModal {
  constructor(app, plugin, picture, size, initial, onApply) {
    super(app);
    this.plugin = plugin;
    this.picture = picture;
    this.size = size || [1080, 1350];
    this.crop = { ...vcCrop({ visionCard: { crop: initial } }) };
    this.onApply = onApply;
    this.raf = 0;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass('tvj-vc-crop-modal');
    const pic = this.picture;
    const isVid = typeof HTMLVideoElement !== 'undefined' && pic instanceof HTMLVideoElement;
    accentTitle(contentEl, 'h2', tx(isVid ? 'Crop video' : 'Crop background'), undefined, 'first');
    const dur = isVid && Number.isFinite(pic.duration) && pic.duration > 0 ? pic.duration : 0;
    if (dur > 0 && (this.crop.end === null || this.crop.end > dur)) this.crop.end = dur;

    const [W, H] = this.size;
    const scaleDown = Math.min(440 / W, 420 / H, 1);
    const pw = Math.max(160, Math.round(W * scaleDown)), ph = Math.max(120, Math.round(H * scaleDown));
    const stage = contentEl.createDiv({ cls: 'tvj-vc-crop-stage' });
    const canvas = stage.createEl('canvas', { cls: 'tvj-vc-crop-canvas' });
    canvas.width = pw;
    canvas.height = ph;
    stage.createDiv({ cls: 'tvj-muted tvj-vc-crop-hint', text: tx('Drag preview to reframe') });

    const fmtSec = (s) => {
      const n = Math.max(0, Number(s) || 0);
      const m = Math.floor(n / 60), sec = (n % 60).toFixed(1).padStart(4, '0');
      return `${m}:${sec}`;
    };
    const paint = () => {
      if (!canvas.isConnected) return;
      const ctx = canvas.getContext('2d');
      const sw = pic.videoWidth || pic.width || 1, sh = pic.videoHeight || pic.height || 1;
      const r = vcVideoCropRect(sw, sh, pw, ph, this.crop);
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, pw, ph);
      ctx.drawImage(pic, r.sx, r.sy, r.cw, r.ch, 0, 0, pw, ph);
      // subtle rule-of-thirds & framing hairline guides
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1;
      for (const k of [1 / 3, 2 / 3]) {
        ctx.beginPath(); ctx.moveTo(Math.round(pw * k) + 0.5, 0); ctx.lineTo(Math.round(pw * k) + 0.5, ph); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, Math.round(ph * k) + 0.5); ctx.lineTo(pw, Math.round(ph * k) + 0.5); ctx.stroke();
      }
      ctx.restore();
    };

    // drag to pan x/y within cropped headroom
    let drag = null;
    canvas.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY, fx: this.crop.x, fy: this.crop.y };
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const sw = pic.videoWidth || pic.width || 1, sh = pic.videoHeight || pic.height || 1;
      const r = vcVideoCropRect(sw, sh, pw, ph, this.crop);
      const spanX = Math.max(1, sw - r.cw), spanY = Math.max(1, sh - r.ch);
      const dx = (drag.x - e.clientX) / pw, dy = (drag.y - e.clientY) / ph;
      this.crop.x = spanX > 1 ? Math.max(0, Math.min(1, drag.fx + dx * (sw / spanX))) : 0.5;
      this.crop.y = spanY > 1 ? Math.max(0, Math.min(1, drag.fy + dy * (sh / spanY))) : 0.5;
      paint();
    });
    const endDrag = () => { drag = null; };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);

    const ctl = contentEl.createDiv({ cls: 'tvj-vc-crop-controls' });
    const addSlider = (label, min, max, step, val, fmt, onInput) => {
      const row = ctl.createDiv({ cls: 'tvj-chart-row tvj-vc-row' });
      row.createDiv({ cls: 'tvj-tf-label', text: tx(label) });
      const box = row.createDiv({ cls: 'tvj-vc-dim-ctl' });
      const inp = box.createEl('input', { type: 'range', attr: { min: String(min), max: String(max), step: String(step), 'aria-label': tx(label) } });
      inp.value = String(val);
      const read = box.createSpan({ cls: 'tvj-muted tvj-period-read', text: fmt(val) });
      inp.addEventListener('input', () => {
        const next = Number(inp.value);
        read.setText(fmt(next));
        onInput(next, inp, read);
      });
      return { inp, read };
    };
    const zoomRow = addSlider('Zoom', 1, 3, 0.05, this.crop.zoom, (v) => `${v.toFixed(2)}×`, (v) => { this.crop.zoom = v; paint(); });

    let startCtl = null, endCtl = null;
    if (isVid && dur > 0.5) {
      const rng = vcVideoClipRange(dur, this.crop);
      this.crop.start = rng.start;
      this.crop.end = rng.end;
      startCtl = addSlider('Start', 0, Math.max(0, dur - 0.5), 0.1, this.crop.start, fmtSec, (v) => {
        this.crop.start = Math.min(v, (this.crop.end || dur) - 0.4);
        startCtl.inp.value = String(this.crop.start);
        startCtl.read.setText(fmtSec(this.crop.start));
        try { pic.currentTime = this.crop.start; } catch (e) {}
        paint();
      });
      endCtl = addSlider('End', 0.4, dur, 0.1, this.crop.end, fmtSec, (v) => {
        this.crop.end = Math.max(v, this.crop.start + 0.4);
        endCtl.inp.value = String(this.crop.end);
        endCtl.read.setText(fmtSec(this.crop.end));
        try { pic.currentTime = Math.max(this.crop.start, this.crop.end - 0.2); } catch (e) {}
        paint();
      });
    }

    if (isVid) {
      const tick = () => {
        this.raf = 0;
        if (!canvas.isConnected) return;
        const rng = vcVideoClipRange(dur, this.crop);
        if (dur > 0 && (pic.currentTime >= rng.end - 0.04 || pic.currentTime < rng.start - 0.08)) {
          try { pic.currentTime = rng.start; } catch (e) {}
        }
        paint();
        this.raf = window.requestAnimationFrame(tick);
      };
      pic.play().catch(() => {});
      tick();
    } else {
      paint();
    }

    const actions = contentEl.createDiv({ cls: 'tvj-options tvj-vc-actions' });
    actions.createEl('button', { text: tx('Reset') }).addEventListener('click', () => {
      this.crop = { zoom: 1, x: 0.5, y: 0.5, start: 0, end: dur || null };
      zoomRow.inp.value = '1'; zoomRow.read.setText('1.00×');
      if (startCtl && endCtl) {
        startCtl.inp.value = '0'; startCtl.read.setText(fmtSec(0));
        endCtl.inp.value = String(dur); endCtl.read.setText(fmtSec(dur));
        try { pic.currentTime = 0; } catch (e) {}
      }
      paint();
    });
    actions.createEl('button', { text: tx('Done'), cls: 'mod-cta' }).addEventListener('click', () => {
      const out = { zoom: this.crop.zoom, x: this.crop.x, y: this.crop.y, start: this.crop.start, end: dur > 0 && this.crop.end >= dur - 0.05 ? null : this.crop.end };
      const isDefault = out.zoom <= 1.01 && Math.abs(out.x - 0.5) < 0.01 && Math.abs(out.y - 0.5) < 0.01 && out.start < 0.05 && out.end === null;
      this.close();
      this.onApply(isDefault ? null : out);
    });
  }
  onClose() {
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.contentEl.empty();
  }
}

/** The dialog every Vision card shares: 2-column studio split on desktop (sticky live preview + stage tools on left,
 *  hairline controls + 3-button action bar + overflow More menu on right). */
function vcDialog(modal, contentEl, spec) {
  const plugin = modal.plugin;
  const settings = plugin.settings;
  if (modal.modalEl && modal.modalEl.addClass) modal.modalEl.addClass('tvj-vc-modal');
  let look = vcLook(settings, spec.card, spec.third && spec.third[0]);
  modal.vcLive = null;
  if (modal.stopCount) modal.stopCount();
  if (modal.moving) modal.moving.stop();
  else if (typeof MovingCard === 'function' && plugin) modal.moving = new MovingCard(plugin);
  const moving = !!spec.third && look.skin === spec.third[0];
  let [w, h] = VC_SIZES[look.size];
  let bgPicture = null;
  let dim = vcDim(settings);
  let crop = vcCrop(settings);
  const hasBg = !!(plugin && typeof plugin.pictureFile === 'function' && plugin.pictureFile('vision-card'));

  const shell = contentEl.createDiv({ cls: 'tvj-vc-shell' });
  const stage = shell.createDiv({ cls: 'tvj-vc-stage' });
  const frame = stage.createDiv({ cls: `tvj-vc-preview is-${look.size}` });
  const canvas = frame.createEl('canvas', { cls: 'tvj-vc-canvas', attr: { role: 'img', 'aria-label': spec.label } });
  canvas.width = w;
  canvas.height = h;
  const stageTools = stage.createDiv({ cls: 'tvj-vc-stage-tools' });
  const side = shell.createDiv({ cls: 'tvj-vc-side' });

  let wallPic = null; // with glass on and no card picture, the app's own wallpaper is what gets blurred
  const glassOn = () => !!(settings.visionCard || {}).glass;
  const opts = () => ({ ...look, ...(moving ? { skin: 'glass' } : {}), w, h, settings, picture: bgPicture || (glassOn() ? wallPic : null), dim, crop, glass: glassOn() });
  const motion = { start: -Infinity, raf: 0 };
  const seconds = () => (performance.now() - motion.start) / 1000;
  const draw = () => { if (canvas.isConnected || !contentEl.isConnected) spec.draw(canvas, moving ? { ...opts(), progress: chartProgress(seconds()) } : opts()); };
  const tick = () => {
    motion.raf = 0;
    if (!canvas.isConnected) return;
    draw();
    if (seconds() < CHART_DRAW) motion.raf = window.requestAnimationFrame(tick);
  };
  modal.stopCount = () => { window.cancelAnimationFrame(motion.raf); motion.raf = 0; };
  const ctl = {
    replay() { motion.start = performance.now(); draw(); if (!motion.raf) motion.raf = window.requestAnimationFrame(tick); },
    finish() { modal.stopCount(); motion.start = -Infinity; draw(); },
  };
  // by itself the motion plays unless animations are off; the Replay button always plays it
  const autoplay = () => { if (moving && settings.cardAnimate !== false && motionLevel() !== 'still') ctl.replay(); };
  // a tap on Card, Size, Name or a card's own row changes the card in place; the dialog is not drawn again
  modal.vcLive = {
    draw,
    moving,
    replay: autoplay,
    apply: () => {
      const next = vcLook(settings, spec.card, spec.third && spec.third[0]);
      if (spec.third && (next.skin === spec.third[0]) !== (look.skin === spec.third[0])) return false;
      look = next;
      [w, h] = VC_SIZES[look.size];
      frame.className = `tvj-vc-preview is-${look.size}`;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      draw();
      return true;
    },
  };
  vcFonts(plugin).then(draw);
  draw();

  const controls = side.createDiv({ cls: 'tvj-vc-controls' });
  vcCardRow(modal, controls, spec.card, spec.third);
  vcSeg(controls, 'Size', Object.entries(VC_SIZES).map(([k, [, , name]]) => [k, name]), look.size, (v) => vcKeep(modal, { size: v }));
  vcGlassRow(controls, settings, (on) => vcKeep(modal, { glass: on }));
  if (!hasBg && plugin && plugin.wallpaperUrl && !plugin.wallVideoUrl && typeof Image === 'function') {
    const img = new Image();
    img.onload = () => { wallPic = img; if (canvas.isConnected && glassOn()) draw(); };
    img.src = plugin.wallpaperUrl;
  }
  if (spec.rows) spec.rows(controls, look);

  let cropBtn = null, cropBadge = null, syncExtra = () => {};
  const cropSummary = () => {
    const c = vcCrop(settings);
    const parts = [];
    if (c.zoom > 1.02) parts.push(`${c.zoom.toFixed(1)}×`);
    const dur = typeof HTMLVideoElement !== 'undefined' && bgPicture instanceof HTMLVideoElement && Number.isFinite(bgPicture.duration) ? bgPicture.duration : 0;
    const rng = vcVideoClipRange(dur, c);
    if (dur > 0 && (rng.start > 0.05 || (c.end !== null && c.end < dur - 0.05))) parts.push(`${rng.start.toFixed(1)}–${rng.end.toFixed(1)}s`);
    return parts.join(' · ');
  };
  const openCrop = () => {
    if (!bgPicture) return;
    new VideoCropModal(plugin.app, plugin, bgPicture, [w, h], (settings.visionCard || {}).crop, async (next) => {
      settings.visionCard = { ...(settings.visionCard || {}), crop: next };
      crop = vcCrop(settings);
      await plugin.saveData(settings);
      if (cropBadge) cropBadge.setText(cropSummary());
      draw();
      syncExtra();
    }).open();
  };

  if (plugin && plugin.source === 'own' && typeof plugin.pictureButtons === 'function') {
    const bgRow = controls.createDiv({ cls: 'tvj-chart-row tvj-vc-row' });
    bgRow.createDiv({ cls: 'tvj-tf-label', text: tx('Background') });
    const bgBtns = bgRow.createDiv({ cls: 'tvj-options tvj-vc-bg-actions' });
    plugin.pictureButtons(bgBtns, 'vision-card', () => {
      if (modal.moving) modal.moving.stop();
      rerender(modal);
    }, {
      compact: true,
      extra: (parent, has) => {
        if (!has) return;
        cropBtn = parent.createEl('button', { text: tx('Crop') });
        cropBtn.disabled = !bgPicture;
        cropBtn.addEventListener('click', openCrop);
      },
    });
    if (hasBg) {
      const dimRow = controls.createDiv({ cls: 'tvj-chart-row tvj-vc-row tvj-vc-dim' });
      const dimLabel = dimRow.createDiv({ cls: 'tvj-tf-label', text: tx('Dim') });
      cropBadge = dimLabel.createSpan({ cls: 'tvj-muted tvj-vc-crop-badge', text: cropSummary() });
      const dimCtl = dimRow.createDiv({ cls: 'tvj-vc-dim-ctl' });
      const range = dimCtl.createEl('input', { type: 'range', attr: { min: '0', max: '90', step: '5', 'aria-label': tx('Dim') } });
      range.value = String(Math.round(dim * 100));
      const read = dimCtl.createSpan({ cls: 'tvj-muted tvj-period-read', text: `${Math.round(dim * 100)}%` });
      let saveTimer = 0;
      range.addEventListener('input', () => {
        dim = Number(range.value) / 100;
        read.setText(`${Math.round(dim * 100)}%`);
        draw();
        window.clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => {
          settings.visionCard = { ...(settings.visionCard || {}), dim };
          plugin.saveData(settings);
        }, 250);
      });
      range.addEventListener('change', () => {
        window.clearTimeout(saveTimer);
        settings.visionCard = { ...(settings.visionCard || {}), dim };
        plugin.saveData(settings);
      });
    }
  }
  if (settings.hideMoney) controls.createDiv({ cls: 'tvj-muted tvj-vc-note', text: tx('Hide P&L is on: the card shows R, not money.') });
  if (spec.extra) spec.extra(controls, draw);

  const actions = side.createDiv({ cls: 'tvj-options tvj-vc-actions' });
  const sharp = async () => { await vcFonts(plugin); return sharpCard((sheet) => spec.draw(sheet, opts()), w, h); };
  actions.createEl('button', { text: tx('Copy image'), cls: 'mod-cta' }).addEventListener('click', async () => copyCanvas(await sharp(), tx('Card copied to the clipboard.')));
  actions.createEl('button', { text: tx('Save to vault') }).addEventListener('click', async () => {
    const file = await plugin.saveFlexCard(await pngOf(await sharp()), spec.saveName(look));
    if (file) notify(`${tx('Saved')}: ${file.path}`);
  });
  const baseCount = actions.children.length;
  const title = () => spec.saveName(look);

  syncExtra = () => {
    if (modal.moving) modal.moving.stop();
    stageTools.empty();
    while (actions.children.length > baseCount) {
      const last = actions.children[actions.children.length - 1];
      if (last && last.remove) last.remove(); else break;
    }
    const isVid = typeof HTMLVideoElement !== 'undefined' && bgPicture instanceof HTMLVideoElement;
    if (moving) {
      const rep = stageTools.createEl('button', { cls: 'tvj-vc-stage-pill', text: `↻ ${tx('Replay')}`, attr: { type: 'button' } });
      rep.addEventListener('click', () => ctl.replay());
    }
    const addMoreMenu = (gifSrc) => {
      const more = actions.createEl('button', { cls: 'tvj-lq-icon-btn tvj-vc-more-btn', attr: { 'aria-label': tx('More export options'), title: tx('More export options') } });
      setIcon(more, 'more-horizontal');
      more.addEventListener('click', (e) => {
        const menu = new Menu();
        menu.addItem((item) => item.setTitle(tx('Export GIF')).setIcon('film').onClick(async () => {
          const notice = new Notice(tx('Encoding the GIF…'), 0);
          try {
            const blob = await renderCardGif(gifSrc, (d, tot) => notice.setMessage(`${tx('Encoding the GIF…')} ${d}/${tot}`), clipSeconds(plugin.settings));
            const saved = blob ? await plugin.saveClip(blob, title(), 'gif') : null;
            if (saved) notify(`Saved: ${saved}`);
          } catch (err) { notify('Could not make a GIF of this card.'); } finally { notice.hide(); }
        }));
        if (spec.actions) {
          const tmp = createDiv();
          spec.actions(tmp, { sharp, look });
          for (const b of [...tmp.querySelectorAll('button')]) {
            menu.addItem((item) => item.setTitle(b.textContent || tx('Copy summary')).setIcon('copy').onClick(() => b.click()));
          }
        }
        menu.addSeparator();
        menu.addItem((item) => item.setTitle(`${tx('GIFs and videos are saved in:')} ${plugin.gifFolder()}`).setDisabled(true));
        menu.addItem((item) => item.setTitle(tx('Open that folder')).setIcon('folder-open').onClick(() => plugin.openGifFolder()));
        menu.addItem((item) => item.setTitle(tx('Choose another folder…')).setIcon('folder-plus').onClick(() => plugin.chooseGifFolder()));
        menu.showAtMouseEvent(e);
      });
    };
    if (isVid && modal.moving) {
      bgPicture.loop = true;
      const dur = Number.isFinite(bgPicture.duration) ? bgPicture.duration : 0;
      const rng = vcVideoClipRange(dur, crop);
      modal.moving.start(canvas, bgPicture, draw, actions, title, {
        file: plugin.pictureFile('vision-card'),
        overlay: (sheet, _counts, sec) => spec.draw(sheet, {
          ...opts(),
          picture: SEE_THROUGH,
          ...(moving && sec !== null && sec !== undefined ? { progress: chartProgress(sec) } : {}),
        }),
        counted: moving ? CHART_DRAW : false,
        size: () => [w, h],
        crop,
        range: rng,
        soundEl: stageTools,
        soundIconOnly: true,
        replay: moving ? () => ctl.replay() : null,
      });
      const clip = videoSource(canvas, bgPicture, (sheet, sec) => spec.draw(sheet, {
        ...opts(),
        picture: bgPicture,
        ...(moving ? { progress: chartProgress(sec) } : {}),
      }), rng);
      Object.defineProperties(clip, { w: { get: () => w }, h: { get: () => h } });
      addMoreMenu(clip);
    } else if (moving) {
      addCountVideoButton(plugin, actions, title, canvas, ctl);
      addMoreMenu({ canvas, get w() { return w; }, get h() { return h; }, render: (sheet, sec) => spec.draw(sheet, { ...opts(), progress: chartProgress(sec) }) });
    } else if (spec.actions) {
      spec.actions(actions, { sharp, look });
    }
  };
  syncExtra();
  // a card still fetching its line waits for it (spec.waiting) and plays once, instead of playing a stand-in and restarting
  if (moving && !(spec.waiting && spec.waiting())) autoplay();
  if (hasBg && typeof plugin.loadPicture === 'function') {
    plugin.loadPicture('vision-card').then((pic) => {
      if (!pic || !canvas.isConnected) return;
      bgPicture = pic;
      if (cropBtn) cropBtn.disabled = false;
      if (cropBadge) cropBadge.setText(cropSummary());
      draw();
      if (typeof HTMLVideoElement !== 'undefined' && pic instanceof HTMLVideoElement) syncExtra();
    }).catch(() => {});
  }
  if (modal.modalEl && !modal.vcCopyBound) {
    modal.vcCopyBound = true;
    modal.modalEl.addEventListener('keydown', async (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'c') return;
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
      const sel = typeof window !== 'undefined' && window.getSelection ? String(window.getSelection()) : '';
      if (sel) return;
      e.preventDefault();
      copyCanvas(await sharp(), tx('Card copied to the clipboard.'));
    });
  }
  return { draw, replay: autoplay, moving, get look() { return look; } };
}

/** Formats one or more trades as a short text summary for sharing in chat or notes (respects Hide P&L). */
function tradeShareText(trades, hideMoney = false) {
  const list = Array.isArray(trades) ? trades.filter(Boolean) : trades ? [trades] : [];
  if (!list.length) return '';
  const lineOf = (t) => {
    const net = netPnl(t);
    const r = rMultiple(t);
    const side = tx(t.direction === 'short' ? 'Short' : 'Long');
    const head = `${t.symbol || '—'} ${side}`;
    const cash = hideMoney ? '' : vcSignedMoney(net);
    const rStr = r === null ? '' : rLabel(r);
    const result = cash && rStr ? `${cash} (${rStr})` : (cash || rStr);
    const when = [t.date, t.time].filter(Boolean).join(' ');
    const setups = (t.setups || []).join(', ');
    return { head, result, when, setups, t };
  };
  if (list.length === 1) {
    const { head, result, when, setups, t } = lineOf(list[0]);
    const top = [head, result, when].filter(Boolean).join(' · ');
    const details = [
      !t.pnlOnly && Number.isFinite(Number(t.entry)) && Number.isFinite(Number(t.exit)) ? `${tickPrice(t.entry, t)} → ${tickPrice(t.exit, t)}` : '',
      !t.pnlOnly && t.qty ? sizeText(t) : '',
      t.duration > 0 ? `${tx('Held')} ${shortDuration(t.duration)}` : '',
      setups,
    ].filter(Boolean).join(' · ');
    return [top, details].filter(Boolean).join('\n');
  }
  const st = computeStats(list);
  const rs = list.map(rMultiple).filter((v) => v !== null);
  const sumR = rs.length ? rs.reduce((a, b) => a + b, 0) : null;
  const totalStr = !hideMoney ? vcSignedMoney(Math.round(st.net * 100) / 100) : (sumR !== null ? `${sumR > 0 ? '+' : ''}${sumR.toFixed(2)}R` : '');
  const head = [`${list.length} ${tx('trades')}`, totalStr, `${Math.round(st.winRate)}% ${tx('WR')} (${st.wins}W / ${st.losses}L)`].filter(Boolean).join(' · ');
  const rows = list.map((t) => {
    const f = lineOf(t);
    return `- ${[f.when, f.head, f.result, f.setups].filter(Boolean).join(' · ')}`;
  });
  return [head, ...rows].join('\n');
}

/** Copies a crisp text summary of one or more trades to the clipboard. */
async function copyTradeSummary(plugin, trades) {
  const text = tradeShareText(trades, !!(plugin && plugin.settings && plugin.settings.hideMoney));
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    notify(tx('Summary copied to the clipboard.'));
  } catch (e) {
    notify(tx('Could not copy summary.'));
  }
}

/** Renders the Vision trade card in the current look and copies it straight to the clipboard without opening a dialog. */
async function copyVisionTradeCard(plugin, item) {
  const t = item && item.trade ? item.trade : item;
  if (!t) return;
  const settings = (plugin && plugin.settings) || {};
  const look = vcLook(settings, 'trade', 'chart');
  const [w, h] = VC_SIZES[look.size];
  const showChart = look.chart || look.skin === 'chart';
  const skin = look.skin === 'chart' ? 'glass' : look.skin;
  const buildPng = async () => {
    await vcFonts(plugin);
    let chart = null;
    if (showChart && !t.pnlOnly) {
      try {
        chart = await Promise.race([
          tradeChart(t, 'auto', settings.databentoKey || ''),
          new Promise((resolve) => window.setTimeout(() => resolve(null), 3500)),
        ]);
      } catch (e) { chart = null; }
    }
    const sheet = await sharpCard((c) => drawVisionTradeCard(c, t, { ...look, skin, w, h, settings, hideMoney: !!settings.hideMoney, showChart, chart }), w, h);
    return new Promise((resolve, reject) => sheet.toBlob((b) => (b ? resolve(b) : reject(new Error('the card could not be turned into a picture'))), 'image/png'));
  };
  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw new Error('this browser cannot copy pictures');
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': buildPng() })]);
    notify(tx('Card copied to the clipboard.'));
  } catch (error) {
    console.error('TrueVision Journal: copying the card failed', error);
    notify(tx('Could not copy the image — use "Save to vault" instead.'));
  }
}

/** Fuzzy trade picker to jump straight into sharing any trade card. */
class TradeShareSuggest extends FuzzySuggestModal {
  constructor(app, plugin, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.preferredPath = opts.preferredPath || '';
    this.setPlaceholder(tx('Search symbol, date, account, setup…'));
    if (this.modalEl && this.modalEl.addClass) this.modalEl.addClass('tvj-palette', 'tvj-trade-share-suggest');
  }
  onOpen() {
    if (super.onOpen) super.onOpen();
    if (isLiquid() && typeof vkModalSkin === 'function') vkModalSkin(this);
  }
  getItems() {
    const items = this.plugin.getTrades(null, true).slice().sort((a, b) => byTime(b.trade, a.trade));
    if (this.preferredPath) {
      const idx = items.findIndex((x) => x.file && x.file.path === this.preferredPath);
      if (idx > 0) { const [hit] = items.splice(idx, 1); items.unshift(hit); }
    }
    return items;
  }
  getItemText(x) {
    const t = x.trade;
    return [t.symbol, t.direction, t.date, t.time, t.account, ...(t.setups || []), t.playbook].filter(Boolean).join(' ');
  }
  renderSuggestion(m, el) {
    const t = m.item.trade;
    const row = el.createDiv({ cls: 'tvj-trade-pick-row' });
    const left = row.createSpan({ cls: 'tvj-trade-pick-left' });
    left.createSpan({ cls: 'tvj-trade-pick-sym', text: `${t.symbol || '—'} ${tx(t.direction === 'short' ? 'Short' : 'Long')}` });
    left.createSpan({ cls: 'tvj-muted', text: [t.date, t.time, t.account].filter(Boolean).join(' · ') });
    const hidden = !!(this.plugin.settings && this.plugin.settings.hideMoney);
    const r = rMultiple(t);
    const metric = hidden ? (r === null ? '' : rLabel(r)) : vcSignedMoney(netPnl(t));
    if (metric) row.createSpan({ cls: 'tvj-trade-pick-right tvj-muted', text: metric });
  }
  onChooseItem(x) {
    new TradeCardModal(this.app, this.plugin, x).open();
  }
}

/** Opens the Share trade card for the active trade note, or a picker when none is active. */
function shareTradeNow(plugin) {
  const file = plugin.app.workspace.getActiveFile();
  const cache = file && plugin.app.metadataCache.getFileCache(file);
  const trade = file && tradeFromFrontmatter(cache && cache.frontmatter);
  if (trade) new TradeCardModal(plugin.app, plugin, { file, trade }).open();
  else new TradeShareSuggest(plugin.app, plugin).open();
}

/** Vision's trade P&L card in the trade dialog: Night, Day, or Replay with the price line drawing itself. */
TradeCardModal.prototype.renderVisionTrade = function renderVisionTrade(contentEl, t) {
  const settings = this.plugin.settings;
  const state = { chart: null, loading: false };
  let ui = null;
  // the price data is fetched once, the first time the line is shown
  const loadChart = () => {
    if (state.chart || state.loading || t.pnlOnly) return;
    state.loading = true;
    tradeChart(t, 'auto', settings.databentoKey || '').then((chart) => {
      state.loading = false;
      state.chart = chart;
      if (this.vcLive) { this.vcLive.draw(); if (ui && ui.moving) ui.replay(); }
    }).catch(() => { state.loading = false; if (this.vcLive) { this.vcLive.draw(); if (ui && ui.moving) ui.replay(); } });
  };
  this.moving.stop();
  // the line is asked for before the first draw, so Replay never starts on the stand-in and jumps when the data lands
  const first = vcLook(settings, 'trade', 'chart');
  if (first.chart || first.skin === 'chart') loadChart();
  ui = vcDialog(this, contentEl, {
    waiting: () => state.loading,
    card: 'trade',
    third: ['chart', 'Replay'],
    label: `${t.symbol} ${tx(t.direction === 'short' ? 'Short' : 'Long')} ${tx('card')}`,
    draw: (canvas, o) => drawVisionTradeCard(canvas, t, { ...o, hideMoney: !!settings.hideMoney || (!vcShown(settings).usd && rMultiple(t) !== null), showChart: o.chart || vcLook(settings, 'trade').skin === 'chart', chart: state.chart, loading: state.loading }),
    // Replay always has the line: it is what moves
    rows: (controls, look) => {
      if (look.skin !== 'chart') vcSeg(controls, 'Price line', [[true, 'Show'], [false, 'Hide']], look.chart, (v) => { vcKeep(this, { chart: v }); if (v) loadChart(); });
      // what the line and the card show; a chip only for what this trade has
      if (!t.pnlOnly) vcToggles(this, controls, 'Line', [['marks', 'Entry · exit'], ...(Number.isFinite(t.stop) && t.stop !== null ? [['sl', 'Stop loss']] : []), ...(Number.isFinite(t.target) && t.target !== null ? [['tp', 'Target']] : [])]);
      const hasR = rMultiple(t) !== null;
      vcToggles(this, controls, 'Show', [...(hasR && !settings.hideMoney ? [['usd', '$']] : []), ...(hasR ? [['r', 'R']] : []), ...(!t.pnlOnly && t.qty ? [['size', 'Size']] : []), ...(t.duration > 0 ? [['held', 'Hold']] : [])]);
    },
    actions: (actions) => { actions.createEl('button', { text: tx('Copy summary') }).addEventListener('click', () => copyTradeSummary(this.plugin, [t])); },
    saveName: (look) => `${t.date} ${t.symbol} ${t.direction} ${look.skin === 'light' ? 'report' : 'card'}`,
  });
  if (ui.look.chart || ui.moving) loadChart();
};

/** Vision's Share day / week / month card, under the dialog's Daily / Weekly / Monthly, account and period row.
 *  Replay draws the equity line and counts the result up. Reads `this.vcPeriodState` dynamically so period/date/account switches happen in place. */
PeriodCardModal.prototype.renderVisionPeriod = function renderVisionPeriod(contentEl, trades, info) {
  const settings = this.plugin.settings;
  this.vcPeriodState = { trades, info };
  const cur = () => this.vcPeriodState || { trades, info };
  const build = () => {
    const c = cur();
    const useR = !!settings.hideMoney || this.hideMoney;
    return { ...periodFacts(c.trades, useR), ...vcPeriodExtra(c.trades, useR), chart: c.info.unit ? vcPeriodChart(c.trades, c.info.unit, useR) : null, rules: rulesKeptStats(c.trades), label: c.info.label, title: c.info.title, message: this.message };
  };
  let d = build();
  vcDialog(this, contentEl, {
    card: 'period',
    third: ['studio', 'Replay'],
    label: `${tx(info.label)} ${info.title} ${tx('card')}`,
    draw: (canvas, o) => { d = { ...build(), message: this.message }; drawVisionPeriodCard(canvas, d, o); },
    rows: (controls) => { if (!settings.hideMoney) vcSeg(controls, 'Unit', [[false, '$'], [true, 'R']], this.hideMoney, (v) => { this.hideMoney = v; this.vcLive.draw(); }); },
    extra: (controls, draw) => {
      const input = controls.createEl('input', { type: 'text', cls: 'tvj-period-message tvj-vc-message', attr: { placeholder: tx('Say something about it'), 'aria-label': tx('Your message'), maxlength: '80' } });
      input.value = this.message;
      input.addEventListener('input', () => { this.message = input.value; draw(); });
    },
    saveName: (look) => { const i = cur().info; return `${i.from}${i.unit === 'day' ? '' : ` ${i.unit}`} P&L ${look.skin === 'light' ? 'report' : 'card'}`; },
  });
};

/** A day's figure for the month calendar. One rule for every cell: R to one place through rLabel (true minus, so a day under
 *  0.05R reads "0.0R", never "-0.0R"), money in whole dollars with "k" from 1,000 (1.2k, 12.4k); '' when unknown. */
function vcDayFigure(day, useR) {
  if (useR) return day.r === null || !Number.isFinite(day.r) ? '' : rLabel(day.r, 1);
  const v = Math.round(day.pnl);
  const shown = Math.abs(v) * (MONEY_FX.rate || 1);
  const body = shown >= 1000 ? `${MONEY_FX.symbol}${(shown / 1000).toFixed(1).replace(/\.0$/, '')}k` : money(Math.abs(v));
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${body}`;
}

/** A day's outcome on the month card: by the sign of its R in R, else by its money and the break-even range. */
function vcDayOutcome(day, useR) {
  if (useR) return day.r > 0 ? 'win' : day.r < 0 ? 'loss' : 'even';
  return vcOutcome(day.pnl);
}

/** The month card's facts: rules first, then days, then the best and worst day. */
function vcMonthFacts(data, rules, useR) {
  const t = data.totals;
  if (!t.trades) return [];
  const list = [...data.days.values()];
  const vals = list.map((d) => (useR ? d.r : d.pnl)).filter((v) => v !== null && Number.isFinite(v));
  const fmt = (v) => (useR ? vcSignedR(v) : vcSignedMoney(v));
  const out = [];
  if (rules && rules.total) out.push(['Rules kept', `${rules.kept} / ${rules.total}`]);
  out.push(['Green days', `${list.filter((d) => vcDayOutcome(d, useR) === 'win').length} / ${t.traded}`]);
  if (vals.length) out.push(['Best day', fmt(Math.max(...vals))]);
  if (vals.length > 1) out.push(['Worst day', fmt(Math.min(...vals))]);
  if (t.ntd) out.push(['No-trade days', String(t.ntd)]);
  return out;
}

/** The month as a calendar: Monday to Friday (Saturday and Sunday too when one was traded), each traded day tinted
 *  in its outcome with its figure, passed weekdays without a trade outlined, days still to come faint. */
function vcCalendar(ctx, box, data, pal, useR, u, micro, today) {
  const { year, month, days } = data;
  const ym = `${year}-${String(month).padStart(2, '0')}`;
  const daysIn = new Date(year, month, 0).getDate();
  const weekend = [...days.keys()].some((k) => { const wd = new Date(`${k}T12:00:00`).getDay(); return wd === 0 || wd === 6; });
  const cols = weekend ? 7 : 5;
  const colOf = (wd) => (wd + 6) % 7; // Monday first
  const cells = [];
  let row = 0, lastCol = -1;
  for (let n = 1; n <= daysIn; n++) {
    const col = colOf(new Date(year, month - 1, n).getDay());
    if (col < lastCol) row++;
    lastCol = col;
    if (col >= cols) continue;
    cells.push({ n, col, row, date: `${ym}-${String(n).padStart(2, '0')}` });
  }
  // a month that starts on a weekend has no first week on a weekday calendar
  const first = cells.length ? cells[0].row : 0;
  for (const cell of cells) cell.row -= first;
  const rows = row - first + 1;
  const gap = u * 0.9;
  const headH = micro * 2.1;
  const cellW = (box.w - gap * (cols - 1)) / cols;
  const cellH = Math.min((box.h - headH - gap * (rows - 1)) / rows, cellW * 0.8);
  if (cellH < micro * 1.4) return;
  const names = LANG === 'vi' ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  for (let c = 0; c < cols; c++) vcLabel(ctx, names[c], box.x + c * (cellW + gap), box.y + micro, micro, pal.muted, 'left', cellW);
  const radius = pal.tile ? u * 1.4 : u * 0.5;
  const inset = Math.min(u * 1.3, cellW * 0.1);
  const showFigure = cellH > micro * 1.9;
  // short cells put the day number and the figure on one line; taller ones stack them
  const oneLine = cellH < micro * 3.6;
  // one size for every figure, so the calendar reads as a grid (fits the longest one; the day number may be two digits)
  const room = oneLine ? cellW - inset * 2 - micro * 1.8 - u : cellW - inset * 2;
  const max = Math.round(Math.min(u * 3.4, oneLine ? cellH * 0.42 : cellH * 0.36));
  const figSize = showFigure ? Math.min(max, ...[...days.values()].map((day) => vcFit(ctx, vcDayFigure(day, useR), (s) => `400 ${s}px ${VC_SANS}`, max, room))) : 0;
  for (const cell of cells) {
    const x = box.x + cell.col * (cellW + gap);
    const y = box.y + headH + cell.row * (cellH + gap);
    const day = days.get(cell.date);
    const future = cell.date >= today && !day;
    vcRound(ctx, x, y, cellW, cellH, radius);
    if (day) {
      const tone = pal[VC_TONE[vcDayOutcome(day, useR)]];
      ctx.fillStyle = vcAlpha(tone, pal.tile ? 0.2 : 0.13);
      ctx.fill();
    } else if (!future) {
      ctx.strokeStyle = pal.line;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const numY = oneLine ? y + cellH / 2 + micro * 0.32 : y + inset + micro * 0.75;
    ctx.save();
    ctx.globalAlpha = future ? 0.35 : 1;
    vcLabel(ctx, String(cell.n), x + inset, numY, micro * 0.9, pal.muted, 'left', cellW - inset * 2);
    ctx.restore();
    const fig = day && showFigure ? vcDayFigure(day, useR) : '';
    if (fig) {
      const size = figSize;
      ctx.font = `400 ${size}px ${VC_SANS}`;
      ctx.fillStyle = pal.ink;
      ctx.textAlign = oneLine ? 'right' : 'left';
      ctx.fillText(fig, oneLine ? x + cellW - inset : x + inset, oneLine ? y + cellH / 2 + size * 0.36 : y + cellH - inset);
      ctx.textAlign = 'left';
    }
  }
}

/** Vision's month card: the month's total, its calendar, and the facts. `d`: monthCardData + { rules, name, scope,
 *  useR, today }. */
function drawVisionMonthCard(canvas, d, o) {
  const pal = vcPalette(o.skin, o.settings);
  const useR = !!d.useR;
  const t = d.totals;
  const total = useR ? t.r : t.pnl;
  const known = total !== null && Number.isFinite(total);
  const outcome = !t.trades || !known ? 'even' : useR ? (total > 0 ? 'win' : total < 0 ? 'loss' : 'even') : vcOutcome(total);
  const wide = o.w / o.h > 1.4;
  vcHeroCard(canvas, o, {
    pal, tone: pal[VC_TONE[outcome]],
    right: [d.scope, String(d.year)].filter(Boolean).join(' · '),
    eyebrow: d.name,
    tag: t.trades ? `${t.trades} ${tx(t.trades === 1 ? 'trade' : 'trades')}` : '',
    hero: t.trades ? (known ? (useR ? vcSignedR(total) : vcSignedMoney(total)) : '—') : '',
    word: t.trades ? tx(VC_WORD[outcome]) : tx('No trades'),
    facts: vcMonthFacts(d, d.rules, useR),
    limit: !wide && o.h / o.w < 1.1 ? 0 : 2, // the calendar already shows the best and worst day; a square card keeps the room for it
    sideMiddle: true,
    middleMax: o.h,
    middle: (ctx, box, k) => vcCalendar(ctx, box, d, pal, useR, k.u, k.micro, d.today || isoDay(new Date())),
  });
}

/** Vision's month card in the month dialog, under the account and month row. "Original" is the older calendar card. */
MonthCardModal.prototype.renderVisionMonth = function renderVisionMonth(contentEl, trades) {
  const settings = this.plugin.settings;
  this.vcMonthTrades = trades;
  const build = () => {
    const useR = !!settings.hideMoney || !!this.useR;
    const [yy, mm] = this.month.split('-').map(Number);
    const name = new Date(yy, mm - 1, 1).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'long' });
    return { ...monthCardData(this.vcMonthTrades, this.month), rules: rulesKeptStats(this.vcMonthTrades), name: name.charAt(0).toUpperCase() + name.slice(1), scope: this.accountScope === 'all' ? '' : scopeLabel(this.accountScope), useR };
  };
  let d = build();
  vcDialog(this, contentEl, {
    card: 'month',
    label: `${d.name} ${this.month.slice(0, 4)} ${tx('Month card')}`,
    draw: (canvas, o) => { d = build(); drawVisionMonthCard(canvas, d, o); },
    rows: (controls) => { if (!settings.hideMoney) vcSeg(controls, 'Unit', [[false, '$'], [true, 'R']], !!this.useR, (v) => { this.useR = v; if (this.vcLive) this.vcLive.draw(); }); },
    saveName: (look) => `${this.month} month ${look.skin === 'light' ? 'report' : 'card'}`,
  });
};

/** What the profile card says, rules kept first; the rest follow the profile's Show choices (`on`). Money facts are
 *  left out when the card shows R. `x`: { rules, paid, funded }. */
function vcProfileFacts(st, x, on, useR) {
  const out = [];
  if (x.rules && x.rules.total) out.push(['Rules kept', `${x.rules.kept} / ${x.rules.total}`]);
  if (on.winRate && st.trades) out.push(['Win rate', `${Math.round(st.winRate)}%`]);
  if (on.profitFactor && st.profitFactor !== null && Number.isFinite(st.profitFactor)) out.push(['Profit factor', st.profitFactor.toFixed(2)]);
  if (on.trades) out.push(['Trades', String(st.trades)]);
  if (on.avgR && st.avgR !== null) out.push(['Avg R', vcSignedR(st.avgR)]);
  if (!useR && on.drawdown && st.maxDrawdown > 0) out.push(['Max drawdown', money(st.maxDrawdown)]);
  if (!useR && on.payouts && x.paid > 0) out.push(['Payouts', money(x.paid)]);
  if (on.funded && x.funded) out.push(['Funded accounts', String(x.funded)]);
  return out;
}

/** The profile card's middle: your line (up to three lines) and your socials as micro label + handle. */
function vcProfileAbout(ctx, box, d, pal, u, micro) {
  let y = box.y;
  const bottom = box.y + box.h;
  ctx.textAlign = 'left';
  if (d.bio) {
    const size = Math.round(u * 3.1);
    const lh = size * 1.38;
    ctx.font = `400 ${size}px ${VC_SANS}`;
    const lines = [];
    let line = '';
    for (const w of d.bio.split(/\s+/)) {
      const t = line ? `${line} ${w}` : w;
      if (ctx.measureText(t).width > box.w && line) { lines.push(line); line = w; } else line = t;
    }
    if (line) lines.push(line);
    const room = Math.max(0, Math.min(3, Math.floor((bottom - y - (d.socials.length ? micro * 3 : 0)) / lh)));
    ctx.fillStyle = pal.muted;
    lines.slice(0, room).forEach((l, i) => {
      const last = i === room - 1 && lines.length > room;
      let text = last ? `${l}…` : l;
      while (last && text.length > 2 && ctx.measureText(text).width > box.w) text = `${text.slice(0, -2)}…`;
      ctx.fillText(text, box.x, y + size + i * lh, box.w);
    });
    y += Math.min(room, lines.length) * lh + micro * 1.6;
  }
  // socials: one row, wrapping while there is room
  let x = box.x;
  const size = Math.round(micro * 1.25);
  y += size;
  for (const [label, value] of d.socials.slice(0, 6)) {
    if (y > bottom) break;
    const handle = socialText(value);
    ctx.font = `500 ${micro}px ${VC_MONO}`;
    const lt = label.toUpperCase();
    const lw = ctx.measureText(lt).width + micro * 0.14 * Math.max(0, lt.length - 1) + micro * 1.2;
    ctx.font = `400 ${size}px ${VC_SANS}`;
    const w = lw + ctx.measureText(handle).width + micro * 2.4;
    if (x > box.x && x + w > box.x + box.w) { x = box.x; y += size * 1.9; if (y > bottom) break; }
    vcLabel(ctx, label, x, y, micro, pal.muted, 'left', box.w);
    ctx.font = `400 ${size}px ${VC_SANS}`;
    ctx.fillStyle = pal.ink;
    ctx.fillText(handle, x + lw, y, Math.max(micro, box.x + box.w - x - lw));
    x += w;
  }
}

/** Vision's profile card: your picture and @name, the period's P&L big (R when money is hidden), your line and
 *  socials, then your numbers. `d`: { name, tag, avatar, period, st, totalR, rules, paid, funded, on, bio, socials, useR }. */
function drawVisionProfileCard(canvas, d, o) {
  const pal = vcPalette(o.skin, o.settings);
  const useR = !!d.useR;
  const st = d.st;
  const total = useR ? d.totalR : st.net;
  const known = total !== null && Number.isFinite(total);
  const outcome = !st.trades || !known ? 'even' : useR ? (total > 0 ? 'win' : total < 0 ? 'loss' : 'even') : vcOutcome(total);
  vcHeroCard(canvas, { ...o, holder: '' }, {
    pal, tone: pal[VC_TONE[outcome]],
    right: '',
    avatar: { img: d.avatar, initial: d.name },
    eyebrow: `@${d.name}`,
    tag: d.tag,
    hero: d.on.pnl && st.trades && known ? (useR ? vcSignedR(total) : vcSignedMoney(total)) : '',
    word: tx(PERIODS[d.period] || 'All time'),
    facts: vcProfileFacts(st, d, d.on, useR),
    // your line and socials need room: fewer facts when there is something to say
    limit: d.bio || d.socials.length ? (o.w / o.h > 1.4 ? 6 : o.h > o.w ? 4 : 2) : undefined,
    middle: d.bio || d.socials.length ? (ctx, box, k) => vcProfileAbout(ctx, box, d, pal, k.u, k.micro) : null,
  });
}

/** Vision's profile card in the Share profile dialog, under the period row. Updates in place when periods switch. */
ShareStatsModal.prototype.renderVisionProfile = function renderVisionProfile(contentEl, d) {
  const get = () => this.vcProfileState || d;
  const ui = vcDialog(this, contentEl, {
    card: 'profile',
    label: `@${d.name} ${tx('card')}`,
    draw: (canvas, o) => drawVisionProfileCard(canvas, get(), o),
    noName: true, // the name is the card's eyebrow
    saveName: (look) => `Profile ${look.skin === 'light' ? 'report' : 'card'}`,
  });
  if (ui) this.plugin.avatarImage().then((img) => { d.avatar = img || null; if (this.vcProfileState) this.vcProfileState.avatar = img || null; ui.draw(); }).catch(() => {});
};

// ---------- the review card on the kit ----------

/** The review card's facts, rules first, mistakes second, money last. `d`: { trades, count, total, winRate, rules, mistakes: [name, n] | null,
 *  mistakeCount, money (show money), useR }. */
function vcReviewFacts(d) {
  const out = [];
  const ruled = !!(d.rules && d.rules.total);
  if (ruled) out.push(['Rules kept', `${d.rules.kept} / ${d.rules.total}`]);
  out.push(['Mistakes', d.mistakeCount ? `${d.mistakes[0]} ×${d.mistakes[1]}${d.mistakeCount > d.mistakes[1] ? ` +${d.mistakeCount - d.mistakes[1]}` : ''}` : tx('None')]);
  if (ruled) out.push(['Win rate', d.count ? `${Math.round(d.winRate)}%` : '—']);
  if (d.showMoney) out.push([d.useR ? 'Net R' : 'Net P&L', d.useR ? (vcSignedR(d.total) || '—') : vcSignedMoney(d.total)]);
  return out;
}

/** The review card: the hero is rules kept ("5 / 6" with one accent word), then the day's own words, an equity line,
 *  and the facts. `d`: periodFacts + vcReviewFacts' fields + { title, label, words }. */
function drawVisionReviewCard(canvas, d, o) {
  const pal = vcPalette(o.skin, o.settings);
  const r = d.rules || { kept: 0, total: 0, pct: null };
  // no rule was ticked on these trades: the hero falls back to the win rate, so the card still says something
  const outcome = !r.total ? (d.useR ? (d.total > 0 ? 'win' : d.total < 0 ? 'loss' : 'even') : vcOutcome(d.total)) : r.pct >= 100 ? 'win' : r.pct < 50 ? 'loss' : 'even';
  const tone = pal[VC_TONE[outcome]];
  const word = !r.total ? tx(VC_WORD[outcome]) : r.pct >= 100 ? tx('clean') : r.pct < 50 ? tx('broken') : tx('mixed');
  vcHeroCard(canvas, o, {
    pal, tone,
    right: d.title,
    eyebrow: tx(d.label),
    tag: d.count ? `${d.count} ${tx(d.count === 1 ? 'trade' : 'trades')}` : '',
    hero: r.total ? `${r.kept} / ${r.total}` : (d.count ? `${Math.round(d.winRate)}%` : ''),
    word: d.count ? word : tx('No trades'),
    wordNote: d.count ? tx(r.total ? 'rules kept' : 'win rate') : '',
    note: d.words || '',
    facts: d.count ? vcReviewFacts(d) : [],
    middle: d.equity && d.equity.length >= 2 ? (ctx, b) => vcSpark(ctx, b, d.equity, pal, tone) : null,
  });
}

/** The Review card dialog's Vision body: Night or Day. */
ReviewCardModal.prototype.renderVisionReview = async function renderVisionReview(contentEl, mine, trades) {
  const settings = this.plugin.settings;
  const vc = settings.visionCard || {};
  const day = this.range === 'day' ? await this.plugin.readDayReview(this.date, this.accountScope) : null;
  const happened0 = day && day.happened ? String(day.happened).replace(/\s+/g, ' ').trim() : '';
  const label = { day: 'Day review', week: 'Week review', month: 'Month review' }[this.range] || 'Day review';
  const title = this.range === 'month' ? this.date.slice(0, 7) : this.range === 'week' ? `${tx('Week')} ${isoWeek(this.date)} · ${mondayOf(this.date)}` : this.date;
  const data = () => {
    const cur = this.vcReviewTrades || trades;
    const stats = rulesKeptStats(cur);
    const mistakes = new Map();
    let mistakeCount = 0;
    for (const t of cur) for (const m of t.mistakes || []) { mistakes.set(m, (mistakes.get(m) || 0) + 1); mistakeCount++; }
    const top = [...mistakes.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    const words = this.vcReviewWords !== undefined ? this.vcReviewWords : happened0;
    const lbl = { day: 'Day review', week: 'Week review', month: 'Month review' }[this.range] || 'Day review';
    const ttl = this.range === 'month' ? this.date.slice(0, 7) : this.range === 'week' ? `${tx('Week')} ${isoWeek(this.date)} · ${mondayOf(this.date)}` : this.date;
    const show = (settings.visionCard || {}).rvMoney !== false;
    const useR = !!settings.hideMoney || !show;
    const pf = periodFacts(cur, useR);
    return { ...pf, rules: stats, mistakes: top, mistakeCount, showMoney: true, useR, label: lbl, title: ttl,
      words: words.length > 90 ? `${words.slice(0, 87)}…` : words, equity: (settings.visionCard || {}).rvEquity === false ? null : pf.equity };
  };
  this.vcReviewTrades = trades;
  this.vcReviewWords = happened0;
  vcDialog(this, contentEl, {
    card: 'review',
    label: `${tx(label)} ${title}`,
    draw: (canvas, o) => drawVisionReviewCard(canvas, data(), o),
    rows: (controls) => {
      if (!settings.hideMoney) vcSeg(controls, 'Money', [[true, 'Show'], [false, 'Hide']], (vc.rvMoney !== false), (v) => vcKeep(this, { rvMoney: v }));
      vcSeg(controls, 'Equity line', [[true, 'Show'], [false, 'Hide']], (vc.rvEquity !== false), (v) => vcKeep(this, { rvEquity: v }));
    },
    saveName: (look) => `Review ${this.date}${this.range === 'day' ? '' : ` ${this.range}`}${look.skin === 'light' ? ' report' : ''}`,
  });
};
