// ---------- Liquid: the Share day / week / month P&L card, as LiquidJournal's "Share day" ----------
// One dialog with Daily / Weekly / Monthly tabs and four option tabs: Background, Adjust, Format and Text. The card:
// a small label (DAILY), the date, the result in a glass pill that counts up, Trades, Win rate and Best trade, the
// period's equity line, and the brand at the foot. This replaces the old Flex card dialog in the Liquid look.

const PERIOD_UNITS = [['day', 'Daily', 'Share day'], ['week', 'Weekly', 'Share week'], ['month', 'Monthly', 'Share month']];
const PERIOD_SIZES = [['wide', 'Wide', 1280, 720], ['photo', 'Photo', 1200, 900], ['square', 'Square', 1080, 1080], ['portrait', 'Portrait', 1080, 1350], ['story', 'Story', 1080, 1920]];
/** The grounds: a base colour and soft lights (x, y, radius as shares of the card, colour). Drawn, not pictures. */
const PERIOD_BACKGROUNDS = [
  { key: 'graphite', name: 'Graphite', base: '#050506', lights: [[0.85, 0.05, 0.7, 'rgba(120,130,150,0.22)']] },
  { key: 'aurora', name: 'Aurora', base: '#04100f', lights: [[0.9, 0.1, 0.8, 'rgba(62,207,142,0.38)'], [0.1, 1, 0.7, 'rgba(56,140,255,0.28)']] },
  { key: 'ember', name: 'Ember', base: '#120605', lights: [[0.9, 0.0, 0.8, 'rgba(255,120,60,0.42)'], [0.0, 1, 0.7, 'rgba(240,60,90,0.28)']] },
  { key: 'violet', name: 'Violet', base: '#0a0612', lights: [[0.85, 0.1, 0.8, 'rgba(150,110,255,0.42)'], [0.1, 0.95, 0.7, 'rgba(255,90,200,0.22)']] },
  { key: 'ocean', name: 'Ocean', base: '#030a14', lights: [[0.8, 0.1, 0.85, 'rgba(60,150,255,0.4)'], [0.05, 1, 0.7, 'rgba(40,220,230,0.24)']] },
  { key: 'gold', name: 'Gold', base: '#0c0904', lights: [[0.9, 0.05, 0.8, 'rgba(255,196,80,0.4)'], [0.05, 1, 0.6, 'rgba(255,140,40,0.2)']] },
];
const PERIOD_DEFAULTS = { bg: 'graphite', dim: 58, blur: 0, glow: 60, card: 'full', border: false, corners: 'rounded', size: 'wide', quality: 'standard' };

/** The first and last day ("YYYY-MM-DD") of the day, week or month around `date`. */
function cardPeriodBounds(date, unit) {
  const [, from, to] = shareRange(date, unit).split(':');
  return [from, to];
}

/** What the card says about `trades` (already narrowed to the period): count, result, win rate, best trade, equity.
 *  When `hideMoney` is true and no trade has a stop (R), total is null and equity is empty so the card shows '—'. */
function periodFacts(trades, hideMoney) {
  const sorted = [...trades].sort(byTime);
  const value = (t) => (hideMoney ? rMultiple(t) : netPnl(t));
  const knownVals = sorted.map(value).filter((v) => v !== null && Number.isFinite(v));
  const total = hideMoney && !knownVals.length ? null : knownVals.reduce((a, v) => a + v, 0);
  const wins = sorted.filter((t) => netPnl(t) > 0).length;
  const best = sorted.length ? sorted.reduce((a, t) => (netPnl(t) > netPnl(a) ? t : a), sorted[0]) : null;
  let run = 0;
  const equity = hideMoney && !knownVals.length ? [] : [0, ...sorted.map((t) => (run += value(t) || 0))];
  return { count: sorted.length, total, winRate: sorted.length ? (wins / sorted.length) * 100 : 0, best, bestValue: best ? value(best) : null, equity, useR: hideMoney };
}

/** Paints a ground (a preset, or your picture) into `ctx`. */
function paintPeriodGround(ctx, W, H, o, picture) {
  // laid over a video file by ffmpeg: only the dimming is drawn, the video itself is the ground
  if (picture === SEE_THROUGH) { if (o.bg === 'picture') { ctx.fillStyle = `rgba(0,0,0,${Math.max(0, Math.min(0.9, o.dim / 100))})`; ctx.fillRect(0, 0, W, H); } return; }
  const preset = PERIOD_BACKGROUNDS.find((b) => b.key === o.bg) || PERIOD_BACKGROUNDS[0];
  if (o.bg === 'picture' && picture) {
    ctx.fillStyle = '#050506'; ctx.fillRect(0, 0, W, H);
    const pw = picture.videoWidth || picture.naturalWidth || picture.width, ph = picture.videoHeight || picture.naturalHeight || picture.height;
    const s = Math.max(W / pw, H / ph), w = pw * s, h = ph * s;
    if (o.blur > 0 && 'filter' in ctx) ctx.filter = `blur(${o.blur}px)`;
    ctx.drawImage(picture, (W - w) / 2, (H - h) / 2, w, h);
    if ('filter' in ctx) ctx.filter = 'none';
    ctx.fillStyle = `rgba(0,0,0,${Math.max(0, Math.min(0.9, o.dim / 100))})`; ctx.fillRect(0, 0, W, H);
    return;
  }
  ctx.fillStyle = preset.base; ctx.fillRect(0, 0, W, H);
  for (const [x, y, r, color] of preset.lights) {
    const g = ctx.createRadialGradient(W * x, H * y, 0, W * x, H * y, Math.max(W, H) * r);
    g.addColorStop(0, color); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
}

/** The Liquid mark (two drops pulling into one, with a light on each), `size` pixels square at (x, y), in white and silver. */
function drawLiquidMarkOnCanvas(ctx, x, y, size) {
  const k = size / 32;
  ctx.save();
  ctx.translate(x, y); ctx.scale(k, k);
  const g = ctx.createLinearGradient(5, 0, 24, 32);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, '#cfd4de'); g.addColorStop(1, 'rgba(180,186,200,0.6)');
  ctx.fillStyle = g;
  for (const [cx, cy, r] of [[12.5, 19, 9.5], [19.5, 12.5, 3.6], [24, 7.5, 5]]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.ellipse(9.6, 15, 4, 2.3, (-32 * Math.PI) / 180, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.65)'; ctx.beginPath(); ctx.arc(22.6, 6, 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

/** Draws `text` at (x, y) with its digits rolling like an odometer: each digit spins through the numbers and settles on its own, the
 *  left ones first and the last one (the cents) last. `px` is the font size, `p` (0 to 1) how far the roll has gone. */
function drawRollingAmount(ctx, text, x, y, px, p) {
  if (p >= 1) { ctx.fillText(text, x, y); return; }
  const chars = [...text], digits = chars.reduce((a, c, i) => (/\d/.test(c) ? [...a, i] : a), []), n = digits.length;
  const band = px * 1.12, top = y - px * 0.9, mod = (v) => ((v % 10) + 10) % 10;
  let cx = x;
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i], w = ctx.measureText(ch).width, k = digits.indexOf(i);
    if (k < 0) { ctx.fillText(ch, cx, y); cx += w; continue; }
    const settle = 0.5 + 0.5 * (n > 1 ? k / (n - 1) : 1);
    const q = 1 - Math.pow(1 - Math.min(1, p / settle), 3);
    const pos = Number(ch) - (1 - q) * (16 + 7 * k), base = Math.floor(pos), frac = pos - base;
    ctx.save();
    ctx.beginPath(); ctx.rect(cx - 2, top, w + 4, band); ctx.clip();
    ctx.fillText(String(mod(base)), cx, y - frac * band);
    ctx.fillText(String(mod(base + 1)), cx, y + (1 - frac) * band);
    ctx.restore();
    cx += w;
  }
}

/** Draws the card on `canvas` at its size (`o.size`), at `scale` times that. `p` (0 to 1) is the count-up. */
function drawPeriodCard(canvas, d, o, picture, scale = 1, p = 1, inPlace = false, square = false) {
  const [, , W, H] = PERIOD_SIZES.find(([k]) => k === o.size) || PERIOD_SIZES[0];
  const ctx = canvas.getContext('2d');
  // `inPlace`: the sheet a video render hands over is already sized and scaled to the card; draw into it as it is
  if (!inPlace) { canvas.width = W * scale; canvas.height = H * scale; ctx.setTransform(scale, 0, 0, scale, 0, 0); }
  const tall = H > W * 1.1, u = tall ? W / 900 : W / 1280, PAD = Math.round(72 * u);
  const up = '#3ecf8e', down = '#f0616d';
  const tone = d.total > 0 ? up : d.total < 0 ? down : '#ffffff';
  const fmt = (v, sign = true) => (v === null || !Number.isFinite(v) ? '—' : d.useR ? `${sign && v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(2)}R` : `${sign && v > 0 ? '+' : v < 0 ? '−' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
  const font = (w, s) => { ctx.font = `${w} ${Math.round(s * u)}px ${SANS}`; };
  const ease = 1 - Math.pow(1 - Math.max(0, Math.min(1, p)), 3);
  // a video frame is a plain rectangle (no transparent corners): `inPlace` renders and the on-screen card (`square`, rounded by CSS) draw square; saved pictures round their own corners
  const radius = o.corners === 'straight' || inPlace || square ? 0 : Math.round(44 * u);
  if (inPlace) ctx.clearRect(0, 0, W, H); // every frame of a video render starts clean, so earlier frames do not ghost through

  ctx.save();
  if (radius) { ctx.beginPath(); ctx.roundRect(0, 0, W, H, radius); ctx.clip(); }
  paintPeriodGround(ctx, W, H, o, picture);
  // a soft light in the result's colour behind the pill
  if (o.glow > 0 && d.total !== 0) {
    const gx = tall ? W * 0.5 : W * 0.3, gy = tall ? H * 0.3 : H * 0.45, g = ctx.createRadialGradient(gx, gy, 0, gx, gy, Math.max(W, H) * 0.5);
    g.addColorStop(0, `${tone}${Math.round((o.glow / 100) * 0.34 * 255).toString(16).padStart(2, '0')}`); g.addColorStop(1, `${tone}00`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

  // ----- the card in Vision's language: a mono kicker row, one huge thin numeral, hairlines, mono facts, a tiny foot -----
  const MONO = "'TJ Geist Mono', ui-monospace, monospace", THIN = '"TJ Inter Tight", "TJ Inter", ' + SANS;
  const mono = (w, size) => { ctx.font = `${w} ${Math.round(size * u)}px ${MONO}`; };
  const track = (px) => { if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(px * u)}px`; };
  const hair = 'rgba(255,255,255,0.16)';
  const rule = (x0, y0, x1) => { ctx.fillStyle = hair; ctx.fillRect(x0, Math.round(y0), x1 - x0, Math.max(1, Math.round(1.5 * u))); };
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

  // the kicker row: what it is on the left, the date on the right
  const topY = (tall ? 128 : 92) * u;
  mono(500, 21); track(5); ctx.fillStyle = 'rgba(255,255,255,0.62)'; ctx.fillText(tx(d.label).toUpperCase(), PAD, topY);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.fillText(String(d.title).toUpperCase(), W - PAD, topY); ctx.textAlign = 'left'; track(0);
  rule(PAD, topY + 26 * u, W - PAD);

  // the result: one huge, thin numeral that shrinks to fit; its colour is a thin line under it, never the digits
  const whole = d.count ? fmt(d.total) : fmt(0);
  let size = tall ? 190 : 250; ctx.font = `200 ${Math.round(size * u)}px ${THIN}`;
  const room = W - PAD * 2;
  while (ctx.measureText(whole).width > room && size > 60) { size -= 4; ctx.font = `200 ${Math.round(size * u)}px ${THIN}`; }
  const ruleTop = topY + 26 * u, ruleBottom = H - Math.round(52 * u) - (tall ? 22 * u : 0) - 48 * u;
  // with only the result on the card it sits in the middle of the page; with the facts it sits up top
  const baseY = o.card === 'pnl' ? (ruleTop + ruleBottom) / 2 + size * u * 0.3 : ruleTop + (tall ? 70 : 52) * u + size * u * 0.82;
  if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(-size * 0.035 * u)}px`;
  ctx.save();
  if (o.glow > 0 && d.total !== 0) { ctx.shadowColor = tone; ctx.shadowBlur = (o.glow / 100) * 30 * u; }
  ctx.fillStyle = '#fff'; drawRollingAmount(ctx, whole, PAD - Math.round(size * 0.04 * u), baseY, Math.round(size * u), d.count ? p : 1);
  ctx.restore();
  track(0);
  const tw = Math.min(ctx.measureText(whole).width, room);
  ctx.fillStyle = tone; ctx.fillRect(PAD, baseY + 22 * u, Math.max(40 * u, tw * 0.16) * ease, Math.max(2, Math.round(4 * u)));
  let y = baseY + 22 * u;

  if (o.card !== 'pnl') {
    // the equity of the period: a thin line across the width, over a faint fill
    const eq = d.equity, footTop = H - 118 * u;
    const factsH = tall ? 3 * 92 * u : 150 * u, factsTop = footTop - factsH - 22 * u;
    const ex0 = PAD, ex1 = W - PAD, ey0 = y + 44 * u, ey1 = factsTop - 36 * u;
    if (eq.length > 2 && ey1 - ey0 > 70 * u) {
      const lo = Math.min(...eq), hi = Math.max(...eq), span = hi - lo || 1;
      const X = (i) => ex0 + (i / (eq.length - 1)) * (ex1 - ex0), Y = (v) => ey1 - ((v - lo) / span) * (ey1 - ey0);
      ctx.save();
      ctx.beginPath(); ctx.rect(ex0 - 10, 0, (ex1 - ex0 + 20) * ease, H); ctx.clip();
      ctx.beginPath(); eq.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      ctx.lineTo(ex1, ey1 + 12 * u); ctx.lineTo(ex0, ey1 + 12 * u); ctx.closePath();
      const g = ctx.createLinearGradient(0, ey0, 0, ey1); g.addColorStop(0, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fill();
      ctx.beginPath(); eq.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
      ctx.lineWidth = Math.max(2, 2.6 * u); ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.restore();
      if (ease > 0.98) { ctx.beginPath(); ctx.arc(X(eq.length - 1), Y(eq[eq.length - 1]), 6 * u, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); }
    }
    // the facts: a hairline strip (three columns on a wide card, three rows on a tall one), mono labels, light values
    const facts = [['Trades', String(d.count)], ['Win rate', d.count ? `${Math.round(d.winRate)}%` : '—'], ['Best trade', d.best ? `${fmt(d.bestValue)} ${d.best.symbol || ''}`.trim() : '—']];
    rule(PAD, factsTop, W - PAD);
    if (tall) {
      facts.forEach(([k, v], i) => {
        const ry = factsTop + (i + 1) * 92 * u - 30 * u;
        mono(500, 19); track(4); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillText(tx(k).toUpperCase(), PAD, ry); track(0);
        ctx.textAlign = 'right'; ctx.font = `300 ${Math.round(40 * u)}px ${THIN}`; ctx.fillStyle = '#fff'; ctx.fillText(v, W - PAD, ry); ctx.textAlign = 'left';
        if (i < 2) rule(PAD, factsTop + (i + 1) * 92 * u, W - PAD);
      });
    } else {
      const colW = (W - PAD * 2) / 3;
      facts.forEach(([k, v], i) => {
        const cx = PAD + i * colW + (i ? 28 * u : 0);
        if (i) { ctx.fillStyle = hair; ctx.fillRect(PAD + i * colW, factsTop, Math.max(1, Math.round(1.5 * u)), factsH); }
        mono(500, 18); track(4); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillText(tx(k).toUpperCase(), cx, factsTop + 46 * u); track(0);
        let vs = 58; ctx.font = `300 ${Math.round(vs * u)}px ${THIN}`;
        while (ctx.measureText(v).width > colW - 40 * u && vs > 28) { vs -= 3; ctx.font = `300 ${Math.round(vs * u)}px ${THIN}`; }
        ctx.fillStyle = '#fff'; ctx.fillText(v, cx, factsTop + 112 * u);
      });
    }
    if (d.message) {
      mono(500, 20); ctx.fillStyle = 'rgba(255,255,255,0.78)';
      let m = d.message;
      while (m.length > 1 && ctx.measureText(m).width > W - PAD * 2) m = `${m.slice(0, -2)}…`;
      ctx.fillText(m, PAD, footTop - 4 * u);
    }
  } else if (d.message) {
    mono(500, 22); ctx.fillStyle = 'rgba(255,255,255,0.78)'; ctx.fillText(d.message, PAD, y + 70 * u);
  }

  // the foot: a hairline, the mark and VISION on the left, who on the right
  const fy = H - Math.round(52 * u) - (tall ? 22 * u : 0), mark = Math.round(34 * u);
  rule(PAD, fy - 48 * u, W - PAD);
  drawLiquidMarkOnCanvas(ctx, PAD, fy - mark * 0.86, mark);
  mono(500, 21); track(5); ctx.fillStyle = '#fff'; ctx.fillText('VISION', PAD + mark + 16 * u, fy); track(0);
  if (d.holder) {
    mono(500, 20); track(4);
    const name = String(d.holder).toUpperCase(), r = 15 * u;
    const nameW = ctx.measureText(name).width;
    ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.textAlign = 'right'; ctx.fillText(name, W - PAD, fy); ctx.textAlign = 'left'; track(0);
    const cx = W - PAD - nameW - 16 * u - r, cy = fy - 8 * u;
    ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    if (d.avatar) {
      const aw = d.avatar.naturalWidth || d.avatar.width, ah = d.avatar.naturalHeight || d.avatar.height, k = Math.max((r * 2) / aw, (r * 2) / ah);
      ctx.drawImage(d.avatar, cx - (aw * k) / 2, cy - (ah * k) / 2, aw * k, ah * k);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      mono(600, 16); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(name.charAt(0), cx, fy - 3 * u); ctx.textAlign = 'left';
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.lineWidth = Math.max(1, 1.5 * u); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.stroke();
  }
  ctx.restore();
  if (o.border) {
    ctx.lineWidth = 3 * u; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.beginPath();
    if (radius) ctx.roundRect(1.5 * u, 1.5 * u, W - 3 * u, H - 3 * u, radius); else ctx.rect(1.5 * u, 1.5 * u, W - 3 * u, H - 3 * u);
    ctx.stroke();
  }
}

class PeriodCardModal extends ThemedModal {
  /** `date`: any day in the period; `unit`: 'day', 'week' or 'month'. */
  constructor(app, plugin, scope, date, unit = 'day') {
    super(app);
    this.plugin = plugin;
    this.accountScope = scope || 'all';
    this.date = date || isoDay(new Date());
    this.unit = PERIOD_UNITS.some(([u]) => u === unit) ? unit : 'day';
    this.hideMoney = false;
    this.opt = { ...PERIOD_DEFAULTS, ...(plugin.settings.periodCard || {}) };
    this.moving = new MovingCard(plugin);
    this.message = '';
    this.tab = 'background';
    this.played = false;
  }

  onOpen() {
    this.modalEl.addClass('tvj-flex-modal', 'tvj-period-modal');
    this.render();
  }

  /** Builds the Vision period controls (optional Daily/Weekly/Monthly switch, account scope, date stepper) and card
   *  into `host`, returning `{ sync, stateOf }` so period/date/account changes update the card in place. */
  mountVisionPeriod(host, opts = {}) {
    const plugin = this.plugin;
    const groups = parseGroups(plugin.settings.groups);
    const items = plugin.getTrades();
    const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';
    const short = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(loc, { month: 'short', day: 'numeric' });
    const stateOf = () => {
      const unit = PERIOD_UNITS.some(([u]) => u === this.unit) ? this.unit : 'day';
      const [, label, heading] = PERIOD_UNITS.find(([u]) => u === unit);
      const [from, to] = cardPeriodBounds(this.date, unit);
      const title = unit === 'day' ? new Date(`${from}T12:00:00`).toLocaleDateString(loc, { weekday: 'short', month: 'short', day: 'numeric' })
        : unit === 'week' ? `${tx('Week')} ${isoWeek(from)} · ${short(from)} - ${short(to)}`
          : new Date(`${from}T12:00:00`).toLocaleDateString(loc, { month: 'long', year: 'numeric' });
      const trades = filterScope(items.map((x) => x.trade), this.accountScope, groups).filter((t) => isCounted(t) && t.date >= from && t.date <= to);
      return { unit, label, heading, from, to, title, trades };
    };
    const s0 = stateOf();
    const top = host.createDiv({ cls: 'tvj-options tvj-period-top' });
    let unitTabs = null, stepLabel = null;
    const sync = () => {
      const s = stateOf();
      if (opts.headingEl) accentTitle(opts.headingEl, null, s.heading, undefined, 'first');
      if (unitTabs && unitTabs.vkSet) unitTabs.vkSet(s.unit);
      if (stepLabel) { stepLabel.setText(s.title); labKeyed(`period-stepper:${s.unit}`, stepLabel, 'roll'); }
      this.vcPeriodState = { trades: s.trades, info: { label: s.label, title: s.title, from: s.from, unit: s.unit } };
      if (this.vcLive) {
        this.vcLive.draw();
        if (this.vcLive.moving) this.vcLive.replay();
      }
    };
    if (!opts.hideUnitTabs) {
      unitTabs = vkSwitch(top, PERIOD_UNITS.map(([u, label]) => [u, tx(label)]), s0.unit, (u) => {
        if (u !== this.unit) { this.unit = u; sync(); }
      }, { role: 'tablist' });
    }
    plugin.scopeSelect(top, items.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; sync(); }, { every: true });
    const step = top.createDiv({ cls: 'tvj-lq-stepper' });
    const move = (icon, label, n) => {
      const b = step.createEl('button', { cls: 'tvj-lq-icon-btn', attr: { 'aria-label': tx(label) } });
      setIcon(b, icon);
      b.addEventListener('click', () => {
        const d = new Date(`${this.date}T12:00:00`);
        if (this.unit === 'month') d.setMonth(d.getMonth() + n); else d.setDate(d.getDate() + n * (this.unit === 'week' ? 7 : 1));
        this.date = isoDay(d);
        sync();
      });
    };
    move('chevron-left', 'Older', -1);
    stepLabel = step.createSpan({ cls: 'tvj-lq-stepper-label', text: s0.title });
    labKeyed(`period-stepper:${s0.unit}`, stepLabel, 'roll');
    move('chevron-right', 'Newer', 1);
    PeriodCardModal.prototype.renderVisionPeriod.call(this, host, s0.trades, { label: s0.label, title: s0.title, from: s0.from, unit: s0.unit });
    return { sync, stateOf };
  }

  render() {
    const { contentEl } = this;
    const modal = this;
    contentEl.empty();
    if (this.stopPlay) this.stopPlay();
    this.moving.stop();
    const plugin = this.plugin, unit = this.unit, o = this.opt;
    const visionCard = isLiquid() || vcLook(plugin.settings, 'period', 'studio').skin !== 'studio';
    const [, label0, heading0] = PERIOD_UNITS.find(([u]) => u === unit);
    const headingEl = accentTitle(contentEl, 'h2', heading0, undefined, 'first');
    if (visionCard) {
      this.mountVisionPeriod(contentEl, { headingEl });
      return;
    }
    const replay = contentEl.createEl('button', { cls: 'tvj-lq-icon-btn tvj-period-replay', attr: { 'aria-label': tx('Replay the animation') } });
    setIcon(replay, 'rotate-ccw');

    // Daily / Weekly / Monthly, the account, and the period
    const top = contentEl.createDiv({ cls: 'tvj-options tvj-period-top' });
    vkSwitch(top, PERIOD_UNITS.map(([u, label]) => [u, tx(label)]), unit, (u) => { if (u !== unit) { this.unit = u; rerender(this); } }, { role: 'tablist' });
    const groups = parseGroups(plugin.settings.groups);
    const items = plugin.getTrades();
    plugin.scopeSelect(top, items.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; rerender(this); }, { every: true });
    const [from, to] = cardPeriodBounds(this.date, unit);
    const step = top.createDiv({ cls: 'tvj-lq-stepper' });
    const move = (icon, label, n) => {
      const b = step.createEl('button', { cls: 'tvj-lq-icon-btn', attr: { 'aria-label': tx(label) } });
      setIcon(b, icon);
      b.addEventListener('click', () => {
        const d = new Date(`${this.date}T12:00:00`);
        if (unit === 'month') d.setMonth(d.getMonth() + n); else d.setDate(d.getDate() + n * (unit === 'week' ? 7 : 1));
        this.date = isoDay(d); rerender(this);
      });
    };
    move('chevron-left', 'Older', -1);
    const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';
    const short = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString(loc, { month: 'short', day: 'numeric' });
    const title = unit === 'day' ? new Date(`${from}T12:00:00`).toLocaleDateString(loc, { weekday: 'short', month: 'short', day: 'numeric' })
      : unit === 'week' ? `${tx('Week')} ${isoWeek(from)} · ${short(from)} - ${short(to)}`
        : new Date(`${from}T12:00:00`).toLocaleDateString(loc, { month: 'long', year: 'numeric' });
    labKeyed(`period-stepper:${unit}`, step.createSpan({ cls: 'tvj-lq-stepper-label', text: title }), 'roll');
    move('chevron-right', 'Newer', 1);

    const trades = filterScope(items.map((x) => x.trade), this.accountScope, groups).filter((t) => isCounted(t) && t.date >= from && t.date <= to);
    const data = { ...periodFacts(trades, this.hideMoney), label: label0, title, holder: plugin.settings.profileName, message: this.message };
    vcCardRow(this, contentEl.createDiv({ cls: 'tvj-vc-controls' }), 'period', ['studio', 'Studio']);

    const preview = contentEl.createDiv({ cls: 'tvj-report-preview tvj-period-preview' });
    const canvas = preview.createEl('canvas', { cls: 'tvj-period-canvas' });
    let picture = this.picture || null; // kept across redraws, so a tab switch never repaints without it
    const paint = (p = 1) => {
      drawPeriodCard(canvas, data, o, picture, 1, p, false, true);
      // the card on screen is a square canvas (so a recorded video has no black corners); its rounding is CSS
      const [, , cw, ch] = PERIOD_SIZES.find(([k]) => k === o.size) || PERIOD_SIZES[0];
      const tall = ch > cw * 1.1, u = tall ? cw / 900 : cw / 1280, r = Math.round(44 * u);
      canvas.style.borderRadius = o.corners === 'straight' ? '0' : `${((r / cw) * 100).toFixed(3)}% / ${((r / ch) * 100).toFixed(3)}%`;
    };
    // your profile picture goes in the foot's round avatar; loaded once and kept
    data.avatar = this.avatar || null;
    if (this.avatar === undefined) plugin.avatarImage().then((img) => { this.avatar = img || null; data.avatar = this.avatar; if (canvas.isConnected) paint(1); });
    // the card counts up when the dialog opens and on Replay
    const play = () => {
      if (this.stopPlay) this.stopPlay();
      if (typeof motionLevel === 'function' && motionLevel() === 'still') { paint(1); return; }
      const start = performance.now(), len = 1800;
      let stop = false;
      this.stopPlay = () => { stop = true; };
      const tick = (now) => { if (stop || !canvas.isConnected) return; const p = Math.min(1, (now - start) / len); paint(p); if (p < 1) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    };
    replay.addEventListener('click', play);
    if (this.played) paint(1); else { this.played = true; paint(0); play(); }
    // your picture or video: loaded once and kept, so a tab switch repaints with it at once
    const ready = this.picture ? Promise.resolve(this.picture) : plugin.loadPicture('period-card');
    ready.then((pic) => {
      if (pic && !(pic instanceof HTMLVideoElement)) this.picture = pic; // a video is loaded again each time: its player lets go of the file when it stops
      if (!pic || !canvas.isConnected) return;
      picture = pic; paint(1);
      if (pic instanceof HTMLVideoElement && o.bg === 'picture') startVideo(pic);
    });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (canvas.isConnected) paint(1); });

    // the option tabs
    vkSwitch(contentEl, [['background', 'Background'], ['adjust', 'Adjust'], ['format', 'Format'], ['text', 'Text']].map(([k, l]) => [k, tx(l)]), this.tab, (key) => { if (key !== this.tab) { this.tab = key; this.render(); } }, { role: 'tablist', classic: 'tvj-period-tabs', cls: 'vk-period-tabs' });
    const panel = contentEl.createDiv({ cls: 'tvj-period-panel' });
    const save = () => { plugin.settings.periodCard = { ...o }; plugin.saveData(plugin.settings); };
    const choice = (parent, label, key, options) => {
      const row = parent.createDiv({ cls: 'tvj-period-row' });
      row.createSpan({ cls: 'tvj-period-row-label', text: tx(label) });
      const pick = options.find(([v]) => String(o[key]) === String(v));
      vkSwitch(row, options.map(([v, text]) => [v, tx(text)]), pick ? pick[0] : undefined, (v) => { o[key] = v; save(); this.render(); }, { aria: tx(label) });
    };
    const slider = (parent, label, key, min, max, unitText) => {
      const row = parent.createDiv({ cls: 'tvj-period-row' });
      row.createSpan({ cls: 'tvj-period-row-label', text: tx(label) });
      const input = row.createEl('input', { type: 'range', attr: { min: String(min), max: String(max), step: '1' } });
      input.value = String(o[key]);
      const read = row.createSpan({ cls: 'tvj-muted tvj-period-read', text: `${o[key]}${unitText}` });
      let timer = 0;
      input.addEventListener('input', () => { o[key] = Number(input.value); read.setText(`${o[key]}${unitText}`); paint(1); window.clearTimeout(timer); timer = window.setTimeout(save, 250); });
      input.addEventListener('change', () => { window.clearTimeout(timer); save(); });
    };
    if (this.tab === 'background') {
      const grid = panel.createDiv({ cls: 'tvj-period-swatches' });
      const swatch = (key, name, draw) => {
        const b = grid.createEl('button', { cls: `tvj-period-swatch${o.bg === key ? ' is-on' : ''}`, attr: { 'aria-label': tx(name), 'aria-pressed': String(o.bg === key) } });
        const c = b.createEl('canvas'); c.width = 192; c.height = 108;
        draw(c.getContext('2d'));
        b.createSpan({ text: tx(name) });
        b.addEventListener('click', () => { o.bg = key; save(); this.render(); });
      };
      for (const bg of PERIOD_BACKGROUNDS) swatch(bg.key, bg.name, (ctx) => paintPeriodGround(ctx, 192, 108, { bg: bg.key }, null));
      if (plugin.pictureFile && plugin.pictureFile('period-card')) swatch('picture', 'Your picture', (ctx) => { if (picture) paintPeriodGround(ctx, 192, 108, { bg: 'picture', dim: 30, blur: 0 }, picture); else { ctx.fillStyle = '#222'; ctx.fillRect(0, 0, 192, 108); } });
      if (plugin.source === 'own') plugin.pictureButtons(panel.createDiv({ cls: 'tvj-options' }), 'period-card', (has) => { this.picture = null; if (has) o.bg = 'picture'; else if (o.bg === 'picture') o.bg = PERIOD_DEFAULTS.bg; save(); rerender(this); });
    } else if (this.tab === 'adjust') {
      slider(panel, 'Glow', 'glow', 0, 100, '%');
      slider(panel, 'Dim your picture', 'dim', 0, 90, '%');
      slider(panel, 'Blur your picture', 'blur', 0, 24, 'px');
      panel.createDiv({ cls: 'tvj-muted tvj-profile-note', text: tx('A video background plays under the card. Dim is kept when you save the video; Blur shows in the preview and in the image only.') });
    } else if (this.tab === 'format') {
      choice(panel, 'Show', 'card', [['full', 'Full card'], ['pnl', 'P&L only']]);
      const unitRow = panel.createDiv({ cls: 'tvj-period-row' });
      unitRow.createSpan({ cls: 'tvj-period-row-label', text: tx('Unit') });
      vkSwitch(unitRow, [[false, '$'], [true, 'R']], this.hideMoney, (v) => { this.hideMoney = v; rerender(this); }, { aria: tx('Unit') });
      choice(panel, 'Border', 'border', [[true, 'Border'], [false, 'No border']]);
      choice(panel, 'Corners', 'corners', [['rounded', 'Rounded'], ['straight', 'Straight']]);
      choice(panel, 'Size', 'size', PERIOD_SIZES.map(([k, name]) => [k, name]));
      choice(panel, 'Quality', 'quality', [['standard', 'Standard'], ['4k', '4K']]);
    } else {
      const area = panel.createEl('input', { type: 'text', cls: 'tvj-period-message', attr: { placeholder: tx('Say something about it'), 'aria-label': tx('Your message'), maxlength: '80' } });
      area.value = this.message;
      area.addEventListener('input', () => { this.message = area.value; data.message = this.message; paint(1); });
    }

    const actions = contentEl.createDiv({ cls: 'tvj-options' });
    // a video as the background plays under the card; Save video lays the card over the file itself (ffmpeg) or records it
    function startVideo(video) {
      video.loop = true;
      const [, , cw, ch] = PERIOD_SIZES.find(([k]) => k === o.size) || PERIOD_SIZES[0];
      modal.moving.start(canvas, video, () => paint(1), actions, `${from}${unit === 'day' ? '' : ` ${unit}`} P&L`, {
        file: plugin.pictureFile('period-card'),
        overlay: (sheet, counts, sec) => drawPeriodCard(sheet, data, o, SEE_THROUGH, 1, sec === null || sec === undefined ? 1 : Math.min(1, sec / COUNT_LENGTH), true),
        counted: true,
        size: () => [cw, ch],
        replay: play,
      });
    }
    const sharp = () => { const sheet = document.createElement('canvas'); drawPeriodCard(sheet, data, o, picture, o.quality === '4k' ? 3 : 1, 1); return sheet; };
    actions.createEl('button', { text: tx('Copy image'), cls: 'mod-cta' }).addEventListener('click', () => copyCanvas(sharp(), 'Card copied to the clipboard.'));
    actions.createEl('button', { text: tx('Save to vault') }).addEventListener('click', async () => {
      const blob = await pngOf(sharp());
      const file = await plugin.saveFlexCard(blob, `${from}${unit === 'day' ? '' : ` ${unit}`} P&L`);
      if (file) notify(`Saved: ${file.path}`);
    });
    // a still background: the count-up itself can be recorded as a video. Videos go to the Location folder.
    const bgFile = o.bg === 'picture' ? plugin.pictureFile('period-card') : null;
    if (!(bgFile && CARD_VIDEO_EXTS.includes(bgFile.extension))) addCountVideoButton(plugin, actions, `${from}${unit === 'day' ? '' : ` ${unit}`} P&L`, canvas, { replay: play });
    addLocationButton(plugin, actions);
  }

  onClose() {
    if (this.stopPlay) this.stopPlay();
    this.moving.stop();
    this.contentEl.empty();
  }
}
