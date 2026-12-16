// ---------- the month card: a month's calendar, each day's result in R and dollars, for sharing ----------

const MONTH_W = 1080;
const MONTH_H = 1440;

/** What the month card shows for `trades` in month `ym` ('2026-10'), up to `today` (no-trade days are counted only
 *  for weekdays that have passed). { year, month, days: Map(date -> { pnl, r, count }), totals }. */
function monthCardData(trades, ym, today = isoDay(new Date())) {
  const [year, month] = ym.split('-').map(Number);
  const days = new Map();
  for (const t of trades) {
    if (!String(t.date).startsWith(ym)) continue;
    const d = days.get(t.date) || { pnl: 0, r: 0, count: 0 };
    d.pnl += netPnl(t);
    // a day's R counts only when every trade in it has a stop: a part of the day in R would contradict its dollars
    const r = rMultiple(t);
    d.r = d.r === null || r === null ? null : d.r + r;
    d.count += 1;
    days.set(t.date, d);
  }
  const list = [...days.values()];
  const daysIn = new Date(year, month, 0).getDate();
  let ntd = 0;
  for (let n = 1; n <= daysIn; n++) {
    const date = `${ym}-${String(n).padStart(2, '0')}`;
    const wd = new Date(year, month - 1, n).getDay();
    if (wd !== 0 && wd !== 6 && date < today && !days.has(date)) ntd++; // today is not over yet
  }
  const rs = list.every((d) => d.r !== null) ? list : []; // the month in R only when every day has it
  return {
    year, month, days,
    totals: {
      trades: sum(list.map((d) => d.count)), pnl: sum(list.map((d) => d.pnl)), r: rs.length ? sum(rs.map((d) => d.r)) : null,
      green: list.filter((d) => d.pnl > 0).length, red: list.filter((d) => d.pnl < 0).length, even: list.filter((d) => d.pnl === 0).length,
      ntd, traded: list.length,
    },
  };
}

/** Draws the month card on `canvas` (MONTH_W × MONTH_H), in the journal's own look: near black, hairline rules,
 *  small spaced capitals, the year in the italic accent in your rank's colour. opts: { show: 'both' | 'money' | 'r',
 *  up, down, accent, holder, scope (its name), today }. */
function drawMonthCard(canvas, data, opts = {}) {
  const ctx = canvas.getContext('2d');
  const W = MONTH_W, H = MONTH_H, P = 72;
  // the journal's own colours, as it looks right now (Classic's theme and mode, or the Neo finish in use)
  const L = recapLook();
  const up = L.up, down = L.down;
  // the accent: on Classic your rank's colour when you have one (as the wordmark's), else the theme's; Neo's own
  const accent = L.neo ? L.accent : (studioTint(STUDIO_TINT()).bright || L.accent);
  const ink = L.text, muted = L.muted, faint = L.faint, hair = L.line;
  const rr = (r) => (L.square ? 2 : r);
  const even = '#8B93A7'; // breakeven: its own slate, never the accent (it can be the profit colour too)
  const show = opts.show || 'both';
  const signedR = (v) => { const a = Math.round(Math.abs(v) * 10) / 10; return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Number.isInteger(a) ? a : a.toFixed(1)}R`; };
  const signedMoney = (v, whole) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${money(Math.abs(whole ? Math.round(v) : Math.round(v * 100) / 100))}`;
  const tint = (color, a) => { ctx.save(); ctx.globalAlpha = a; ctx.fillStyle = color; ctx.fill(); ctx.restore(); };
  const box = (x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };
  const rule = (x1, y1, x2, y2, color = hair) => { ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore(); };
  const label = (text, x, y, color = muted, px = 16, align = 'left') => {
    ctx.save();
    if ('letterSpacing' in ctx) ctx.letterSpacing = '3px';
    ctx.font = `600 ${px}px ${SANS}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.fillText(String(text).toUpperCase(), x, y);
    ctx.restore();
  };
  // Classic's italic serif accent; Neo keeps to its own upright lettering
  const serif = (px) => (L.neo ? `800 ${Math.round(px / 1.12)}px ${SANS}` : `italic 400 ${px}px ${STUDIO_SERIF}`);
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  paintRecapGround(ctx, L, W, H);
  // a faint light from the top in the accent, and a hairline frame, as the journal's cards sit on the page
  const glow = ctx.createRadialGradient(W * 0.5, -H * 0.15, 0, W * 0.5, -H * 0.15, H * 0.75);
  const soft = /^#[0-9a-f]{6}$/i.test(accent) ? studioAlpha(accent, 0.1) : String(accent).replace(/rgba\((\d+),(\d+),(\d+),[\d.]+\)/, 'rgba($1,$2,$3,0.1)');
  glow.addColorStop(0, L.glow ? 'rgba(0,0,0,0)' : soft);
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);
  box(24, 24, W - 48, H - 48, rr(36));
  ctx.strokeStyle = hair;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // the head: the wordmark, and whose card it is in a hairline pill
  ctx.textBaseline = 'alphabetic';
  drawWordmark(ctx, P, 118, 34, ink, accent);
  if (opts.holder) {
    ctx.font = `500 22px ${SANS}`;
    const name = `@${String(opts.holder).replace(/\s+/g, '').toLowerCase().slice(0, 20)}`;
    const w = ctx.measureText(name).width + 40;
    box(W - P - w, 84, w, 46, 23);
    ctx.strokeStyle = hair;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.textAlign = 'right';
    ctx.fillText(name, W - P - 20, 115);
    ctx.textAlign = 'left';
  }

  // the month, its year in the italic accent; under it what the card counts
  const t = data.totals;
  const monthName = new Date(data.year, data.month - 1, 1).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'long' });
  const m = `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} `;
  let px = 108;
  for (; px > 56; px -= 4) {
    ctx.font = `700 ${px}px ${SANS}`;
    const a = ctx.measureText(m).width;
    ctx.font = serif(Math.round(px * 1.12));
    if (a + ctx.measureText(String(data.year)).width <= W - P * 2) break;
  }
  if ('letterSpacing' in ctx) ctx.letterSpacing = '-2px';
  ctx.font = `700 ${px}px ${SANS}`;
  ctx.fillStyle = ink;
  ctx.fillText(m, P - 4, 268);
  const mw = ctx.measureText(m).width;
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  ctx.font = serif(Math.round(px * 1.12));
  ctx.fillStyle = accent;
  ctx.fillText(String(data.year), P - 4 + mw, 268);
  ctx.font = `400 26px ${SANS}`;
  ctx.fillStyle = muted;
  const what = show === 'money' ? tx('dollars') : show === 'r' ? 'R' : tx('R and dollars');
  ctx.fillText(`${t.traded} ${t.traded === 1 ? tx('trading day') : tx('trading days')} · ${what}${opts.scope ? ` · ${opts.scope}` : ''}`, P, 318);
  rule(P, 362, W - P, 362);

  // the month's result, big on the left; the counts as a hairline list on the right
  const resultR = !(show === 'money' || t.r === null);
  const main = resultR ? signedR(t.r) : signedMoney(t.pnl, true);
  const mainV = resultR ? t.r : t.pnl;
  const mainColor = mainV < 0 ? down : mainV > 0 ? up : even;
  label(tx('Month result'), P, 418);
  let size = 132;
  for (; size > 60; size -= 4) { ctx.font = `700 ${size}px ${SANS}`; if (ctx.measureText(main).width <= W * 0.5 - P) break; }
  if ('letterSpacing' in ctx) ctx.letterSpacing = '-3px';
  ctx.fillStyle = mainColor;
  ctx.fillText(main, P - 4, 540);
  if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
  if (show === 'both' && t.r !== null) {
    ctx.font = serif(40);
    ctx.fillStyle = t.pnl < 0 ? down : t.pnl > 0 ? up : even;
    ctx.fillText(signedMoney(t.pnl, true), P, 598);
  }
  const lx = W * 0.58, rows = [['Trades', t.trades, ink], ['Green days', t.green, up], ['Red days', t.red, down], ['BE days', t.even, even], ['No-trade days', t.ntd, muted]];
  rows.forEach(([name, value, color], i) => {
    const y = 404 + i * 44;
    label(tx(name), lx, y + 6, muted, 14);
    ctx.font = `600 28px ${SANS}`;
    ctx.fillStyle = color;
    ctx.textAlign = 'right';
    ctx.fillText(String(value), W - P, y + 8);
    ctx.textAlign = 'left';
    if (i < rows.length - 1) rule(lx, y + 24, W - P, y + 24);
  });
  rule(P, 640, W - P, 640);

  // the calendar: Sunday first, a cell per day; a traded day tinted by its result, a weekday without trades NTD
  const cols = 7, cg = 10, cw = (W - P * 2 - cg * 6) / cols;
  const first = new Date(data.year, data.month - 1, 1).getDay();
  const daysIn = new Date(data.year, data.month, 0).getDate();
  const nrows = Math.ceil((first + daysIn) / 7);
  const top = 712, bottom = H - 168, ch = Math.min(140, (bottom - top - cg * (nrows - 1)) / nrows);
  ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].forEach((d, i) => label(tx(d), P + i * (cw + cg) + 4, top - 24, faint, 14));
  const today = opts.today || isoDay(new Date());
  for (let n = 1; n <= daysIn; n++) {
    const k = first + n - 1, x = P + (k % 7) * (cw + cg), y = top + Math.floor(k / 7) * (ch + cg);
    const date = `${data.year}-${String(data.month).padStart(2, '0')}-${String(n).padStart(2, '0')}`;
    const d = data.days.get(date);
    const wd = k % 7, weekend = wd === 0 || wd === 6;
    const color = d ? (d.pnl > 0 ? up : d.pnl < 0 ? down : even) : null;
    box(x, y, cw, ch, rr(14));
    tint(color || ink, color ? 0.1 : weekend ? 0.015 : 0.03);
    ctx.save();
    ctx.globalAlpha = color ? 0.42 : 1;
    ctx.strokeStyle = color || hair;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    // today: a ring in the accent
    if (date === today) { box(x - 3, y - 3, cw + 6, ch + 6, rr(17)); ctx.strokeStyle = accent; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.font = `500 20px ${SANS}`;
    ctx.fillStyle = weekend ? faint : muted;
    ctx.fillText(String(n), x + 14, y + 32);
    if (d) {
      const big = show === 'money' || d.r === null ? signedMoney(d.pnl, true) : signedR(d.r);
      let s = 32;
      for (; s > 15; s -= 2) { ctx.font = `700 ${s}px ${SANS}`; if (ctx.measureText(big).width <= cw - 26) break; }
      ctx.fillStyle = color;
      ctx.fillText(big, x + 13, y + ch - (show === 'both' && d.r !== null ? 40 : 18));
      if (show === 'both' && d.r !== null) {
        let small = 20;
        for (; small > 12; small -= 1) { ctx.font = serif(small); if (ctx.measureText(signedMoney(d.pnl, true)).width <= cw - 28) break; }
        ctx.save();
        ctx.globalAlpha = 0.8;
        ctx.fillText(signedMoney(d.pnl, true), x + 14, y + ch - 15);
        ctx.restore();
      }
    } else if (!weekend && date < today) {
      label('NTD', x + 14, y + ch - 18, faint, 15);
    }
  }

  // the foot: a hairline, the legend as dots, the line in the accent, and the QR code to the site
  rule(P, H - 132, W - P, H - 132);
  let fx = P;
  for (const [name, color] of [['Profit', up], ['Loss', down], ['Breakeven', even], ['NTD = no trade day', faint]]) {
    ctx.beginPath();
    ctx.arc(fx + 7, H - 89, 7, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.font = `400 20px ${SANS}`;
    ctx.fillStyle = muted;
    ctx.fillText(tx(name), fx + 24, H - 82);
    fx += 24 + ctx.measureText(tx(name)).width + 30;
  }
  // "Every trade, journaled.": its last word in the accent, as the journal's titles
  const motto = tx('Every trade, journaled.'), cut = motto.lastIndexOf(' ');
  ctx.font = `400 22px ${SANS}`;
  ctx.fillStyle = faint;
  ctx.fillText(motto.slice(0, cut + 1), P, H - 46);
  const ow = ctx.measureText(motto.slice(0, cut + 1)).width;
  ctx.font = serif(26);
  ctx.fillStyle = muted;
  ctx.fillText(motto.slice(cut + 1), P + ow, H - 46);
  const cell = 3, q = SITE_QR.length * cell, pad = 2 * cell, qx = W - P - q - pad, qy = H - 44 - q - pad;
  box(qx - pad, qy - pad, q + 2 * pad, q + 2 * pad, 8);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.fillStyle = '#000000';
  SITE_QR.forEach((row, r) => { for (let c = 0; c < row.length; c++) if (row[c] === '1') ctx.fillRect(qx + c * cell, qy + r * cell, cell, cell); });
  ctx.restore();
}

/** The month card: pick the accounts and the month, what it shows, then copy or save it. */
class MonthCardModal extends ThemedModal {
  constructor(app, plugin, scope) {
    super(app);
    this.plugin = plugin;
    this.accountScope = scope || homeScope(plugin);
    this.month = isoDay(new Date()).slice(0, 7);
    this.show = plugin.settings.monthCardShow || 'both';
    this.moving = new MovingCard(plugin);
  }
  onOpen() { this.render(); }
  render() {
    const { contentEl } = this;
    const plugin = this.plugin, settings = plugin.settings;
    contentEl.empty();
    this.modalEl.addClass('tvj-month-modal');
    const title = accentTitle(contentEl, 'h2', 'Month card', undefined, 'first');
    const groups = parseGroups(settings.groups);
    const all = plugin.getTrades().map((x) => x.trade);
    const vision = isLiquid();
    const bar = contentEl.createDiv({ cls: 'tvj-options tvj-month-bar' });
    let monthLabel = null;
    const fmtMonth = () => {
      const [yy, mm] = this.month.split('-').map(Number);
      return new Date(yy, mm - 1, 1).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'long', year: 'numeric' });
    };
    const syncMonth = () => {
      if (vision && this.vcLive) {
        this.vcMonthTrades = filterScope(all.filter(isCounted), this.accountScope, groups);
        if (monthLabel) monthLabel.setText(fmtMonth());
        this.vcLive.draw();
        return;
      }
      this.redraw(() => this.render());
    };
    plugin.scopeSelect(bar, all, groups, this.accountScope, (v) => { this.accountScope = v; syncMonth(); }, { every: true });
    const nav = bar.createDiv({ cls: 'tvj-month-nav' });
    const step = (n) => { const [y, m] = this.month.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); this.month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; syncMonth(); };
    nav.createEl('button', { text: '‹', attr: { 'aria-label': tx('Previous month') } }).addEventListener('click', () => step(-1));
    monthLabel = nav.createSpan({ cls: 'tvj-month-name', text: fmtMonth() });
    nav.createEl('button', { text: '›', attr: { 'aria-label': tx('Next month') } }).addEventListener('click', () => step(1));
    // Vision: the month card from the cards kit
    if (vision) {
      this.renderVisionMonth(contentEl, filterScope(all.filter(isCounted), this.accountScope, groups));
      return;
    }
    vkSwitch(bar, [['both', tx('R and $')], ['money', tx('$')], ['r', tx('R')]], this.show, async (v) => {
      if (this.show === v) return;
      this.show = v;
      settings.monthCardShow = v;
      await plugin.saveData(settings);
      this.render();
    }, { aria: tx('Show') });
    const trades = filterScope(all.filter(isCounted), this.accountScope, groups);
    const data = monthCardData(trades, this.month);
    const css = getComputedStyle(document.body);
    const opts = { show: this.show, up: css.getPropertyValue('--tvj-up').trim(), down: css.getPropertyValue('--tvj-down').trim(), accent: css.getPropertyValue('--tvj-accent').trim(), holder: settings.profileName, scope: this.accountScope === 'all' ? '' : scopeLabel(this.accountScope) };
    const canvas = contentEl.createEl('canvas', { cls: 'tvj-flex-canvas tvj-month-canvas' });
    canvas.width = MONTH_W;
    canvas.height = MONTH_H;
    drawMonthCard(canvas, data, opts);
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (canvas.isConnected) drawMonthCard(canvas, data, opts); });
    const actions = contentEl.createDiv({ cls: 'tvj-options' });
    const saveName = `${this.month} month card`;
    const sharp = () => sharpCard((sheet) => drawMonthCard(sheet, data, opts), MONTH_W, MONTH_H);
    actions.createEl('button', { text: 'Copy image', cls: 'mod-cta' }).addEventListener('click', async () => copyCanvas(await sharp(), tx('Month card copied to the clipboard.')));
    actions.createEl('button', { text: 'Save to vault' }).addEventListener('click', async () => {
      const file = await plugin.saveFlexCard(await pngOf(await sharp()), saveName);
      if (file) notify(`${tx('Saved')}: ${file.path}`);
    });
  }
  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}
