// ---------- the landscape: your trades as a 3D surface ----------
//
// Every trade puts a soft bump where it was taken: the time of day across, and the weekday, how long it was held or
// the date in depth. The bumps blend into one surface, so the times that pay rise as hills in your win colour and the
// times that cost sink as valleys in your loss colour; where little happens the ground stays flat. Drawn on a canvas
// with its own projection and light (no 3D library), turned by dragging, and copied or saved like the cards.

const LANDSCAPE_AXES = [['weekday', 'Weekday'], ['hold', 'Hold time'], ['date', 'Date']];
const LANDSCAPE_VALUES = [['money', '$'], ['r', 'R'], ['count', 'Trades']];
const LANDSCAPE_DEFAULTS = { axis: 'weekday', value: 'money', smooth: 6, spin: true, lines: false };
const LANDSCAPE_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The hour of the day a trade was taken (9.5 for 09:30), or null without a time. */
function tradeHour(t) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t.time || ''));
  return m ? Number(m[1]) + Number(m[2]) / 60 : null;
}

/** The trades as points for the landscape: x the hour, y the depth axis, v what the height shows. Returns the points
 *  with the ranges and the tick labels of both axes; trades without what an axis needs are left out. */
function landscapePoints(trades, axis = 'weekday', value = 'money') {
  const pts = [];
  const dates = axis === 'date' ? [...new Set(trades.filter((t) => tradeHour(t) !== null).map((t) => t.date).filter(Boolean))].sort() : [];
  const dayAt = new Map(dates.map((d, i) => [d, i]));
  const timed = trades.filter((t) => t.date && tradeHour(t) !== null);
  const weekdays = axis === 'weekday' ? [...new Set(timed.map((t) => (new Date(`${t.date}T12:00:00`).getDay() + 6) % 7))].filter((d) => d >= 0).sort((a, b) => a - b) : [];
  const rowOf = new Map(weekdays.map((d, i) => [d, i]));
  for (const t of trades) {
    const x = tradeHour(t);
    if (x === null || !t.date) continue;
    let y;
    if (axis === 'weekday') y = rowOf.get((new Date(`${t.date}T12:00:00`).getDay() + 6) % 7);
    else if (axis === 'hold') y = Number(t.duration) > 0 ? Math.log10(Math.max(10, t.duration) / 60) : null; // minutes, on a log scale
    else y = dayAt.get(t.date);
    if (y === undefined || y === null || !Number.isFinite(y)) continue;
    const r = rMultiple(t);
    const v = value === 'r' ? r : value === 'count' ? 1 : netPnl(t);
    if (v === null || !Number.isFinite(v)) continue;
    pts.push({ x, y, v });
  }
  if (!pts.length) return { pts, x: [0, 1], y: [0, 1], xTicks: [], yTicks: [] };
  // the hours traded, to whole hours, at least two wide
  let x0 = Math.floor(Math.min(...pts.map((p) => p.x))), x1 = Math.ceil(Math.max(...pts.map((p) => p.x)));
  if (x1 - x0 < 2) { x0 = Math.max(0, x0 - 1); x1 = Math.min(24, x0 + 2); }
  const step = x1 - x0 > 12 ? 4 : x1 - x0 > 6 ? 2 : 1;
  const xTicks = [];
  for (let h = Math.ceil(x0 / step) * step; h <= x1; h += step) xTicks.push({ at: h, label: `${String(h % 24).padStart(2, '0')}:00` });
  let y0, y1, yTicks;
  if (axis === 'weekday') {
    y0 = 0; y1 = Math.max(1, weekdays.length - 1);
    yTicks = weekdays.map((d, i) => ({ at: i, label: LANDSCAPE_DAYS[d] }));
  } else if (axis === 'hold') {
    y0 = Math.min(...pts.map((p) => p.y)); y1 = Math.max(...pts.map((p) => p.y));
    if (y1 - y0 < 0.5) { y0 -= 0.25; y1 += 0.25; }
    yTicks = [[1, '1m'], [5, '5m'], [15, '15m'], [60, '1h'], [240, '4h'], [1440, '1d']].map(([m, label]) => ({ at: Math.log10(m), label })).filter((k) => k.at >= y0 - 0.05 && k.at <= y1 + 0.05);
  } else {
    y0 = 0; y1 = Math.max(1, dates.length - 1);
    // a tick where each month starts
    yTicks = [];
    let month = '';
    dates.forEach((d, i) => { if (d.slice(0, 7) !== month) { month = d.slice(0, 7); yTicks.push({ at: i, label: new Date(`${d}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { month: 'short' }) }); } });
  }
  return { pts, x: [x0, x1], y: [y0, y1], xTicks, yTicks, dates };
}

/** The surface: an N × M grid of heights from the points, each point a soft bump `smooth` (1–10) wide. An average
 *  ($ or R) fades to flat ground where few trades are near; Trades shows how many were taken there. */
function landscapeGrid(data, { value = 'money', smooth = 6, N = 96, M = 58 } = {}) {
  const [x0, x1] = data.x, [y0, y1] = data.y;
  const nx = (x) => (x - x0) / (x1 - x0 || 1), ny = (y) => (y - y0) / (y1 - y0 || 1);
  const pts = data.pts.map((p) => ({ x: nx(p.x), y: ny(p.y), v: p.v }));
  const bw = 0.025 + Math.max(1, Math.min(10, smooth)) * 0.018;
  const k = 1 / (2 * bw * bw);
  const z = new Float64Array(N * M), near = new Float64Array(N * M);
  let max = 0;
  for (let j = 0; j < M; j++) {
    const gy = j / (M - 1);
    for (let i = 0; i < N; i++) {
      const gx = i / (N - 1);
      let num = 0, den = 0;
      for (const p of pts) {
        const d2 = (p.x - gx) ** 2 + (p.y - gy) ** 2;
        if (d2 > 9 * bw * bw) continue;
        const w = Math.exp(-d2 * k);
        num += w * p.v;
        den += w;
      }
      const at = j * N + i;
      near[at] = den;
      z[at] = value === 'count' ? den : den ? (num / den) * (den / (den + 0.5)) : 0;
      max = Math.max(max, Math.abs(z[at]));
    }
  }
  return { N, M, z, near, max: max || 1, value };
}

/** Draws the landscape on ctx, W × H. view: { yaw, pitch }; look: { up, down, ink, muted, dark, lines }. Returns the
 *  surface's cells as they landed on screen, nearest last, for pointing at them. */
function drawLandscape(ctx, W, H, grid, data, view, look) {
  const { N, M, z, max } = grid;
  const yaw = view.yaw, pitch = view.pitch;
  const cyaw = Math.cos(yaw), syaw = Math.sin(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
  const S = Math.min(W / 13.5, H / 8.6);
  const P = (x, y, h) => {
    const cx = x * cyaw - y * syaw, cy = x * syaw + y * cyaw;
    return [W / 2 + cx * S, H * 0.5 + cy * sp * S - h * cp * S, cy];
  };
  const X = (i) => (i / (N - 1)) * 8 - 4, Y = (j) => (j / (M - 1)) * 4.6 - 2.3;
  const peak = grid.value === 'count' ? 2.2 : 1.6;
  const Hh = (v) => (v / max) * peak;
  // the block's base: a little under the deepest valley
  let low = 0;
  for (let q = 0; q < z.length; q++) low = Math.min(low, Hh(z[q]));
  const BASE = low - 0.45;
  const rgb = (hex, fb) => { const f = /^rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/i.exec(String(hex || '').trim()); if (f) return [1, 2, 3].map((i) => Math.round(+f[i])); const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim()); const n = parseInt(m ? m[1] : fb, 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  // a grey win or loss colour (a monochrome look) would make hills and valleys alike: those take green and red
  const vivid = (c) => Math.max(...c) - Math.min(...c) > 60;
  let UP = rgb(look.up, '22c55e'), DOWN = rgb(look.down, 'ef4444');
  if (!vivid(UP) || !vivid(DOWN)) { UP = [34, 197, 94]; DOWN = [239, 68, 68]; }
  const GROUND = look.dark ? [92, 96, 104] : [176, 180, 188];
  // the light: high on the left, behind you; the eye: where the view looks from (for the shine)
  const L = [-0.42, -0.5, 0.76], ll = Math.hypot(...L);
  const lx = L[0] / ll, ly = L[1] / ll, lz = L[2] / ll;
  const vx = cp * syaw, vy = cp * cyaw, vz = sp;
  let hx = lx + vx, hy = ly + vy, hz = lz + vz;
  const hl = Math.hypot(hx, hy, hz); hx /= hl; hy /= hl; hz /= hl;
  const tone = (v, lam, spec) => {
    const t = Math.max(-1, Math.min(1, v / max));
    const a = Math.abs(t) ** 0.7, to = grid.value === 'count' || t >= 0 ? UP : DOWN;
    const c = [0, 1, 2].map((q) => GROUND[q] + (to[q] - GROUND[q]) * a);
    return `rgb(${c.map((q) => Math.round(Math.min(255, q * (0.42 + 0.68 * lam) + 255 * 0.16 * spec))).join(',')})`;
  };

  ctx.save();
  // the shadow the block lays on the table
  const sh = [[-4.3, -2.6], [4.3, -2.6], [4.3, 2.6], [-4.3, 2.6]].map(([x, y]) => P(x, y, BASE - 0.02));
  // soft edges from a few widening, faint fills, not a blur filter: a filter on every frame made the canvas flicker
  const mid = sh.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4], [0, 0]);
  const shadowAlpha = look.dark ? 0.1 : 0.025;
  for (const grow of [1.16, 1.1, 1.05, 1]) {
    ctx.beginPath();
    sh.forEach((p, n) => { const q = [mid[0] + (p[0] - mid[0]) * grow, mid[1] + (p[1] - mid[1]) * grow]; n ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); });
    ctx.closePath();
    ctx.fillStyle = `rgba(0,0,0,${shadowAlpha})`;
    ctx.fill();
  }

  // the value axis: two faint walls behind the block (the sides farthest from you), a line at each level and its
  // value at the outer edge, so a hill can be read as an amount
  let high = 0;
  for (let q = 0; q < z.length; q++) high = Math.max(high, Hh(z[q]));
  const TOP = Math.max(high, 0.2) + 0.35;
  const foot = [[-4, -2.3], [4, -2.3], [4, 2.3], [-4, 2.3]];
  const far = foot.reduce((a, c, n) => (P(c[0], c[1], 0)[2] < P(foot[a][0], foot[a][1], 0)[2] ? n : a), 0);
  const wings = [foot[(far + 1) % 4], foot[(far + 3) % 4]];
  const corner = foot[far];
  const label = look.zLabel || ((v) => String(Math.round(v)));
  const span = (TOP - BASE) / peak * max;
  const raw = span / 4, mag = 10 ** Math.floor(Math.log10(raw || 1));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((m) => m >= raw) || raw;
  const lineCol = look.dark ? 'rgba(255,255,255,0.09)' : 'rgba(0,0,0,0.08)';
  // the labels go on the wing that sits further out on the screen, just past its end
  const outer = wings.reduce((a, w) => (Math.abs(P(w[0], w[1], 0)[0] - W / 2) > Math.abs(P(a[0], a[1], 0)[0] - W / 2) ? w : a));
  const out = P(outer[0], outer[1], 0)[0] < W / 2 ? -1 : 1;
  // as the block turns, the far corner and the label side change over; jumping in one frame read as a flicker, so
  // the axis fades out as a change nears and back in on the new side
  const depths = foot.map((c) => P(c[0], c[1], 0)[2]).sort((a, b) => a - b);
  const reach = wings.map((w) => Math.abs(P(w[0], w[1], 0)[0] - W / 2));
  const clamp01 = (q) => Math.max(0, Math.min(1, q));
  ctx.globalAlpha = Math.min(clamp01((depths[1] - depths[0]) / 0.9), clamp01(Math.abs(reach[0] - reach[1]) / (S * 1.2))) ** 1.5;
  for (const wing of wings) {
    const pane = [P(corner[0], corner[1], BASE), P(wing[0], wing[1], BASE), P(wing[0], wing[1], TOP), P(corner[0], corner[1], TOP)];
    ctx.beginPath();
    pane.forEach((p, n) => (n ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.fillStyle = look.dark ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.025)';
    ctx.fill();
    ctx.strokeStyle = lineCol;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.font = `500 ${Math.max(11, Math.round(S * 0.17))}px ${SANS}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = out < 0 ? 'right' : 'left';
  for (let v = Math.ceil((BASE / peak * max) / step) * step; v <= (TOP / peak) * max + 1e-9; v += step) {
    const h = Hh(v);
    if (h < BASE + 0.05) continue;
    const zero = Math.abs(v) < step / 1000;
    ctx.strokeStyle = zero ? (look.dark ? 'rgba(255,255,255,0.26)' : 'rgba(0,0,0,0.22)') : lineCol;
    ctx.lineWidth = zero ? 1.2 : 1;
    ctx.beginPath();
    for (const wing of wings) {
      const a = P(wing[0], wing[1], h), b = P(corner[0], corner[1], h);
      ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    }
    ctx.stroke();
    const at = P(outer[0], outer[1], h);
    ctx.fillStyle = zero ? look.ink : look.muted;
    ctx.fillText(label(zero ? 0 : v), at[0] + out * 10, at[1]);
  }
  ctx.globalAlpha = 1;

  const cells = [];
  const lit = new Float64Array(N * M), shine = new Float64Array(N * M);
  const dxw = 8 / (N - 1), dyw = 4.6 / (M - 1);
  for (let j = 0; j < M; j++) {
    for (let i = 0; i < N; i++) {
      const zl = Hh(z[j * N + Math.max(0, i - 1)]), zr = Hh(z[j * N + Math.min(N - 1, i + 1)]);
      const zu = Hh(z[Math.max(0, j - 1) * N + i]), zd = Hh(z[Math.min(M - 1, j + 1) * N + i]);
      let nx = -(zr - zl) / (dxw * (i > 0 && i < N - 1 ? 2 : 1)), ny = -(zd - zu) / (dyw * (j > 0 && j < M - 1 ? 2 : 1)), nz = 1;
      const nl = Math.hypot(nx, ny, nz); nx /= nl; ny /= nl; nz /= nl;
      lit[j * N + i] = Math.max(0, nx * lx + ny * ly + nz * lz);
      shine[j * N + i] = Math.max(0, nx * hx + ny * hy + nz * hz) ** 18;
    }
  }
  // painted far to near in grid order, which for a surface seen from above is always right; sorting every cell by
  // its depth instead let neighbours swap places from frame to frame as it turned, and their edges flickered
  const iUp = syaw >= 0, jUp = cyaw >= 0;
  const gridLine = look.dark ? 'rgba(255,255,255,0.13)' : 'rgba(0,0,0,0.11)';
  const EVERY = 4;
  ctx.lineJoin = 'round';
  for (let jj = 0; jj < M - 1; jj++) {
    const j = jUp ? jj : M - 2 - jj;
    for (let ii = 0; ii < N - 1; ii++) {
      const i = iUp ? ii : N - 2 - ii;
      const v = [z[j * N + i], z[j * N + i + 1], z[(j + 1) * N + i + 1], z[(j + 1) * N + i]];
      const corners = [j * N + i, j * N + i + 1, (j + 1) * N + i + 1, (j + 1) * N + i];
      const lam = (lit[corners[0]] + lit[corners[1]] + lit[corners[2]] + lit[corners[3]]) / 4;
      const spec = (shine[corners[0]] + shine[corners[1]] + shine[corners[2]] + shine[corners[3]]) / 4;
      const pts = [P(X(i), Y(j), Hh(v[0])), P(X(i + 1), Y(j), Hh(v[1])), P(X(i + 1), Y(j + 1), Hh(v[2])), P(X(i), Y(j + 1), Hh(v[3]))];
      // a cell turned away from you (the far side of a steep slope) is always behind a nearer one: painting it let
      // its dark edge show through in steps that crawled as the view turned, so it's skipped
      let area = 0;
      for (let q = 0; q < 4; q++) { const a = pts[q], b = pts[(q + 1) % 4]; area += a[0] * b[1] - b[0] * a[1]; }
      if (area <= 0) continue;
      const avg = (v[0] + v[1] + v[2] + v[3]) / 4;
      const fill = tone(avg, lam, spec);
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); ctx.lineTo(pts[2][0], pts[2][1]); ctx.lineTo(pts[3][0], pts[3][1]);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      // the same colour round each cell hides the seams between them
      ctx.strokeStyle = fill;
      ctx.lineWidth = 0.75;
      ctx.stroke();
      // grid lines: whole lines along every fourth row and column, not a box round each cell
      if (look.lines && (i % EVERY === 0 || j % EVERY === 0)) {
        ctx.beginPath();
        if (i % EVERY === 0) { ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[3][0], pts[3][1]); }
        if (j % EVERY === 0) { ctx.moveTo(pts[0][0], pts[0][1]); ctx.lineTo(pts[1][0], pts[1][1]); }
        ctx.strokeStyle = gridLine;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      cells.push({ pts, i, j, v: avg });
    }
  }
  // the block's sides that face you, each one shape from the surface's edge down to the base (no seams to flicker)
  const wall = (edge, shade) => {
    const top = edge.map(([x, y, h]) => P(x, y, h));
    const end = edge[edge.length - 1], start = edge[0];
    const pb = P(end[0], end[1], BASE), pa = P(start[0], start[1], BASE);
    ctx.beginPath();
    top.forEach((p, n) => (n ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.lineTo(pb[0], pb[1]); ctx.lineTo(pa[0], pa[1]);
    ctx.closePath();
    const c = GROUND.map((q) => Math.round(q * shade * (look.dark ? 0.55 : 0.8)));
    ctx.fillStyle = `rgb(${c.join(',')})`;
    ctx.fill();
  };
  const row = (j) => Array.from({ length: N }, (_, i) => [X(i), Y(j), Hh(z[j * N + i])]);
  const col = (i) => Array.from({ length: M }, (_, j) => [X(i), Y(j), Hh(z[j * N + i])]);
  if (cyaw >= 0) wall(row(M - 1), 0.95); else wall(row(0), 0.7);
  if (syaw >= 0) wall(col(N - 1), 0.6); else wall(col(0), 0.82);

  // the axes, along the base of the two sides nearest you
  ctx.font = `500 ${Math.max(11, Math.round(S * 0.2))}px ${SANS}`;
  ctx.fillStyle = look.muted;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const nearY = P(0, 2.3, 0)[2] > P(0, -2.3, 0)[2] ? 2.3 : -2.3;
  const nearX = P(4, 0, 0)[2] > P(-4, 0, 0)[2] ? 4 : -4;
  const [ax0, ax1] = data.x, [ay0, ay1] = data.y;
  for (const t of data.xTicks) {
    const x = ((t.at - ax0) / (ax1 - ax0 || 1)) * 8 - 4;
    const p = P(x, nearY + Math.sign(nearY) * 0.42, BASE);
    ctx.fillText(t.label, p[0], p[1]);
  }
  for (const t of data.yTicks) {
    const y = ((t.at - ay0) / (ay1 - ay0 || 1)) * 4.6 - 2.3;
    const p = P(nearX + Math.sign(nearX) * 0.55, y, BASE);
    ctx.fillText(tx(t.label), p[0], p[1]);
  }
  ctx.restore();
  return cells;
}

/** The landscape of the trades the Dashboard shows: turned by dragging, its axes and height chosen above it, copied or
 *  saved as a picture. The choices are kept (Settings: landscapeLook). */
class LandscapeModal extends ThemedModal {
  constructor(app, plugin, trades, scope) {
    super(app);
    this.plugin = plugin;
    this.trades = trades;
    this.scope = scope || tx('All accounts');
    this.view = { yaw: -0.62, pitch: 0.72 };
    this.raf = 0;
  }
  get look() {
    return { ...LANDSCAPE_DEFAULTS, ...(this.plugin.settings.landscapeLook || {}) };
  }
  async setLook(patch) {
    this.plugin.settings.landscapeLook = { ...this.look, ...patch };
    await this.plugin.saveData(this.plugin.settings);
  }
  onOpen() {
    this.modalEl.addClass('tvj-modal', 'tvj-landscape-modal');
    this.render();
  }
  colours() {
    // the journal's look: a Neo finish's own ground, text and win/loss colours, or the Classic theme's
    const L = recapLook();
    return { up: L.up, down: L.down, ink: L.text, muted: L.muted, dark: L.dark, L };
  }
  rebuild() {
    const look = this.look;
    this.data = landscapePoints(this.trades, look.axis, look.value);
    this.grid = landscapeGrid(this.data, { value: look.value, smooth: look.smooth });
  }
  /** How a level on the value axis reads: a short amount, an R, or a share of your busiest time. */
  zLabel(v) {
    const value = this.look.value, a = Math.abs(v), sign = v < 0 ? '−' : v > 0 ? '+' : '';
    if (value === 'count') return `${Math.round((v / this.grid.max) * 100)}%`;
    if (value === 'r') return `${sign}${a.toFixed(a < 1 && a > 0 ? 2 : 1)}R`;
    if (this.plugin.settings.hideMoney && v) return '••••';
    return `${sign}$${a >= 1000 ? `${(a / 1000).toFixed(a >= 10000 ? 0 : 1)}K` : Math.round(a)}`;
  }
  render() {
    const { contentEl } = this;
    this.stop();
    contentEl.empty();
    const look = this.look;
    this.rebuild();
    const n = this.data.pts.length;
    const depthName = (LANDSCAPE_AXES.find(([k]) => k === look.axis) || LANDSCAPE_AXES[0])[1];
    const heightName = look.value === 'count' ? tx('how many trades') : look.value === 'r' ? tx('average R') : tx('average P&L');

    // the heading, with the picture's two actions beside it
    const head = contentEl.createDiv({ cls: 'tvj-land-head' });
    const titles = head.createDiv({ cls: 'tvj-land-titles' });
    accentTitle(titles, 'h2', 'Trading landscape', undefined, 'last');
    titles.createDiv({ cls: 'tvj-muted tvj-land-sub', text: `${n} ${tx(n === 1 ? 'trade' : 'trades')} · ${this.scope}` });
    const tools = head.createDiv({ cls: 'tvj-land-tools' });
    const copyButton = tools.createEl('button', { cls: 'tvj-land-icon', attr: { 'aria-label': tx('Copy image'), title: tx('Copy image') } });
    setIcon(copyButton, 'copy');
    const saveButton = tools.createEl('button', { cls: 'tvj-land-icon', attr: { 'aria-label': tx('Save to vault'), title: tx('Save to vault') } });
    setIcon(saveButton, 'download');

    // what it shows: two segmented choices and how smooth, in one quiet bar
    const bar = contentEl.createDiv({ cls: 'tvj-land-bar' });
    const seg = (label, options, key) => {
      const wrap = bar.createDiv({ cls: 'tvj-land-group' });
      wrap.createSpan({ cls: 'tvj-land-label', text: tx(label) });
      vkSwitch(wrap, options.map(([value, text]) => [value, tx(text)]), look[key], async (value) => {
        if (this.look[key] === value) return;
        await this.setLook({ [key]: value });
        this.redraw(() => this.render());
      }, { on: 'is-active', role: 'group' });
    };
    seg('Depth', LANDSCAPE_AXES, 'axis');
    seg('Height', LANDSCAPE_VALUES, 'value');
    const smooth = bar.createDiv({ cls: 'tvj-land-group tvj-land-smooth' });
    smooth.createSpan({ cls: 'tvj-land-label', text: tx('Smoothness') });
    const range = smooth.createEl('input', { type: 'range', attr: { min: '1', max: '10', step: '1', 'aria-label': tx('Smoothness') } });
    range.value = String(look.smooth);
    range.addEventListener('input', () => {
      this.plugin.settings.landscapeLook = { ...this.look, smooth: Number(range.value) };
      this.rebuild();
      this.dirty = true;
      scheduleFrame();
    });
    range.addEventListener('change', () => this.plugin.saveData(this.plugin.settings));

    if (n < 3) {
      contentEl.createEl('p', { cls: 'tvj-muted tvj-land-empty', text: look.value === 'r' ? tx('Too few trades with a stop (and so an R) to draw a landscape.') : look.axis === 'hold' ? tx('Too few trades with a hold time to draw a landscape.') : tx('Too few trades with a time to draw a landscape.') });
      copyButton.disabled = saveButton.disabled = true;
      return;
    }
    const stage = contentEl.createDiv({ cls: 'tvj-land-stage' });
    const canvas = stage.createEl('canvas', { cls: 'tvj-land-canvas' });
    const tip = stage.createDiv({ cls: 'tvj-land-tip' });
    // on the stage: spin, grid lines and a fresh view in one corner; what the axes mean and the colours in the others
    const view = stage.createDiv({ cls: 'tvj-land-view' });
    const toggle = (icon, label, key) => {
      const b = view.createEl('button', { cls: `tvj-land-icon ${look[key] ? 'is-on' : ''}`, attr: { 'aria-label': tx(label), title: tx(label), 'aria-pressed': String(!!look[key]) } });
      setIcon(b, icon);
      b.addEventListener('click', async () => {
        await this.setLook({ [key]: !this.look[key] });
        b.toggleClass('is-on', !!this.look[key]);
        b.setAttribute('aria-pressed', String(!!this.look[key]));
        this.dirty = true;
        scheduleFrame();
      });
    };
    toggle('rotate-3d', 'Spin', 'spin');
    toggle('grid', 'Grid lines', 'lines');
    const reset = view.createEl('button', { cls: 'tvj-land-icon', attr: { 'aria-label': tx('Reset the view'), title: tx('Reset the view') } });
    setIcon(reset, 'rotate-ccw');
    reset.addEventListener('click', () => { this.view = { yaw: -0.62, pitch: 0.72 }; this.dirty = true; scheduleFrame(); });
    const axes = stage.createDiv({ cls: 'tvj-land-axes' });
    for (const [k, v] of [['Across', tx('time of day')], ['Deep', tx(depthName).toLowerCase()], ['Up', heightName]]) {
      const chip = axes.createSpan({ cls: 'tvj-land-axis' });
      chip.createSpan({ cls: 'tvj-land-axis-key', text: tx(k) });
      chip.createSpan({ text: v });
    }
    const key = stage.createDiv({ cls: 'tvj-land-key' });
    for (const [cls, text] of look.value === 'count' ? [['is-up', tx('busier')]] : [['is-up', tx('pays')], ['is-down', tx('costs')]]) {
      const k = key.createSpan({ cls: `tvj-land-swatch ${cls}` });
      k.createSpan({ cls: 'tvj-land-dot' });
      k.createSpan({ text });
    }

    const colours = this.colours();
    const stageFill = getComputedStyle(stage).backgroundColor || (colours.dark ? '#131313' : '#ffffff');
    let cells = [];
    const draw = () => {
      // the layout size, not getBoundingClientRect: that one shrinks while the modal's open animation scales it,
      // and resizing the canvas mid-spin blanks it for a frame
      const box = { width: canvas.clientWidth, height: canvas.clientHeight };
      const k = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(box.width * k)), h = Math.max(1, Math.round(box.height * k));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      // opaque, filled with the stage's own colour, so the window's translucency never blends through it each frame
      const ctx = canvas.getContext('2d', { alpha: false });
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.fillStyle = stageFill;
      ctx.fillRect(0, 0, box.width, box.height);
      cells = drawLandscape(ctx, box.width, box.height, this.grid, this.data, this.view, { ...colours, lines: this.look.lines, zLabel: (v) => this.zLabel(v) });
    };
    this.dirty = true;
    let frame;
    const scheduleFrame = () => { if (!this.raf) this.raf = window.requestAnimationFrame(frame); };
    frame = () => {
      this.raf = 0;
      if (!canvas.isConnected) return;
      const spinning = this.look.spin && !this.drag && motionLevel() === 'full';
      if (spinning) { this.view.yaw += 0.0032; this.dirty = true; }
      if (this.dirty) { this.dirty = false; draw(); }
      if (spinning) this.raf = window.requestAnimationFrame(frame);
    };
    const motionChanged = () => scheduleFrame();
    document.addEventListener('tvj-motion-change', motionChanged);
    this.register(() => document.removeEventListener('tvj-motion-change', motionChanged));
    scheduleFrame();

    const inside = (p, x, y) => {
      let c = false;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) c = !c;
      return c;
    };
    const say = (cell) => {
      if (!cell) { tip.setText(''); tip.toggleClass('is-on', false); return; }
      const d = this.data, g = this.grid;
      const hour = d.x[0] + (cell.i / (g.N - 1)) * (d.x[1] - d.x[0]);
      const hh = Math.floor(hour), mm = Math.round(((hour - hh) * 60) / 5) * 5;
      const time = `${String((hh + (mm === 60 ? 1 : 0)) % 24).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`;
      const at = d.y[0] + (cell.j / (g.M - 1)) * (d.y[1] - d.y[0]);
      let where;
      if (look.axis === 'weekday') { const t = d.yTicks[Math.round(at)]; where = t ? tx(t.label) : ''; }
      else if (look.axis === 'hold') { const m = 10 ** at; where = `${tx('held')} ${m >= 60 ? `${(m / 60).toFixed(1)}h` : `${Math.round(m)}m`}`; }
      else where = d.dates[Math.round(at)] || '';
      const near = Math.round(g.near[cell.j * g.N + cell.i]);
      let what;
      if (look.value === 'count') what = `${Math.round((cell.v / g.max) * 100)}% ${tx('of your busiest')}`;
      else if (near < 1) what = tx('little traded here');
      else if (look.value === 'r') what = `${tx('avg')} ${cell.v < 0 ? '−' : '+'}${Math.abs(cell.v).toFixed(2)}R`;
      else what = this.plugin.settings.hideMoney ? `${tx('avg')} ••••••` : `${tx('avg')} ${money(Math.round(cell.v))}`;
      tip.setText(`${where} ${time} · ${what}`);
      tip.toggleClass('is-on', true);
    };
    canvas.addEventListener('pointerdown', (e) => {
      this.drag = { x: e.clientX, y: e.clientY, yaw: this.view.yaw, pitch: this.view.pitch };
      canvas.setPointerCapture(e.pointerId);
      canvas.addClass('is-dragging');
    });
    const end = () => { this.drag = null; canvas.removeClass('is-dragging'); scheduleFrame(); };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointermove', (e) => {
      if (this.drag) {
        this.view.yaw = this.drag.yaw + (e.clientX - this.drag.x) * 0.01;
        this.view.pitch = Math.max(0.28, Math.min(1.3, this.drag.pitch + (e.clientY - this.drag.y) * 0.006));
        this.dirty = true;
        scheduleFrame();
      }
      const box = canvas.getBoundingClientRect();
      const x = e.clientX - box.left, y = e.clientY - box.top;
      let found = null;
      for (let i = cells.length - 1; i >= 0 && !found; i--) if (inside(cells[i].pts, x, y)) found = cells[i];
      say(found);
    });
    canvas.addEventListener('pointerleave', () => say(null));

    // the picture to share: the landscape with the wordmark, what it shows and whose trades
    const sheet = (out) => {
      const ctx = out.getContext('2d');
      const W = 1600, H = 1000;
      paintRecapGround(ctx, colours.L, W, H);
      // a finer surface than the one that spins, at the angle you left it, between the heading and the footer
      const fine = landscapeGrid(this.data, { value: this.look.value, smooth: this.look.smooth, N: 180, M: 110 });
      ctx.save();
      ctx.translate(0, 150);
      drawLandscape(ctx, W, H - 250, fine, this.data, this.view, { ...colours, lines: this.look.lines, zLabel: (v) => this.zLabel(v) });
      ctx.restore();
      drawWordmark(ctx, 64, 92, 34, colours.ink);
      ctx.font = `500 22px ${SANS}`;
      ctx.fillStyle = colours.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`${tx('Trading landscape')} · ${tx('time of day')} × ${tx(depthName).toLowerCase()} · ${heightName}`, 64, 132);
      ctx.fillText(`${n} ${tx(n === 1 ? 'trade' : 'trades')} · ${this.scope} · ${this.plugin.settings.profileName || 'Trader'}`, 64, H - 52);
    };
    const sharp = () => sharpCard(sheet, 1600, 1000, 1.5);
    copyButton.addEventListener('click', async () => copyCanvas(await sharp(), 'Landscape copied to the clipboard.'));
    saveButton.addEventListener('click', async () => {
      const file = await this.plugin.saveFlexCard(await pngOf(await sharp()), `${new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)} trading landscape`);
      if (file) notify(`Saved: ${file.path}`);
    });
  }
  stop() {
    if (this.raf) window.cancelAnimationFrame(this.raf);
    this.raf = 0;
  }
  onClose() {
    this.stop();
    this.contentEl.empty();
  }
}
