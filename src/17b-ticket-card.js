// ---------- the ticket: a trade as a ticket you keep ----------
//
// A second layout for a single trade's card, drawn as a ticket: a main part and a stub, torn along a perforation.
// The main part reads like a journey: the symbol and its direction (the direction in the heavier accent face), the
// result, and the route from ENTRY to EXIT with the points and the time held along it. The stub keeps the
// particulars: the day, the time, the size, the result, and the ticket's number. Drawn once, still.

/** What a symbol is called, for the panel's header. Unknown symbols are left to speak for themselves. */
const INSTRUMENT_NAMES = {
  NQ: 'E-mini Nasdaq', MNQ: 'Micro Nasdaq', ES: 'E-mini S&P 500', MES: 'Micro S&P 500', YM: 'E-mini Dow', MYM: 'Micro Dow',
  RTY: 'E-mini Russell 2000', M2K: 'Micro Russell 2000', GC: 'Gold', MGC: 'Micro Gold', SI: 'Silver', CL: 'Crude Oil', MCL: 'Micro Crude',
  XAUUSD: 'Gold', XAGUSD: 'Silver', EURUSD: 'Euro / Dollar', GBPUSD: 'Pound / Dollar', AUDUSD: 'Aussie / Dollar', NZDUSD: 'Kiwi / Dollar',
  NAS100: 'Nasdaq 100', US100: 'Nasdaq 100', SP500: 'S&P 500', US500: 'S&P 500', US30: 'Dow 30', BTCUSD: 'Bitcoin', ETHUSD: 'Ether',
};
function instrumentName(symbol) {
  const s = String(symbol || '').toUpperCase().replace(/[.\s].*$/, '');
  return INSTRUMENT_NAMES[s] || INSTRUMENT_NAMES[s.replace(/[A-Z]\d{1,2}$/, '')] || '';
}

/** The ticket's number: the trade's own id, short and steady (the same trade always prints the same number). */
function ticketSerial(t) {
  const id = String(t.id || `${t.date}${t.time}${t.symbol}${t.entry}`);
  let h = 2166136261;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return `TJ-${String(h % 1e8).padStart(8, '0')}`;
}

/** The points a trade made or lost, signed by the result: a short that fell 20 points is +20. */
function ticketPoints(t) {
  return (t.exit - t.entry) * (t.direction === 'short' ? -1 : 1);
}

/** Any CSS colour as #rrggbb, so it can be made see-through with alpha(). */
function hexOf(color, fallback) {
  try {
    const c = document.createElement('canvas').getContext('2d');
    c.fillStyle = fallback;
    c.fillStyle = color || fallback;
    return /^#[0-9a-f]{6}$/i.test(c.fillStyle) ? c.fillStyle : fallback;
  } catch (e) {
    return fallback;
  }
}

/** The ticket's typefaces, loaded once (the card designs draw the ticket at once and again as the card counts up). */
let TICKET_FONTS = null, TICKET_FONTS_READY = false;
const ticketFonts = () => TICKET_FONTS || (TICKET_FONTS = (document.fonts ? Promise.all([`700 100px 'TJ Inter Tight'`, `800 100px ${SANS}`, `400 40px ${DISPLAY}`].map((f) => document.fonts.load(f).catch(() => null))) : Promise.resolve()).then(() => { TICKET_FONTS_READY = true; }));
/** Draws the ticket for trade `t` on ctx (CARD_W × CARD_H), at once. opts: { tone: 'light' | 'dark', up, down, holder,
 *  mode } — mode 'r' prints the result in R instead of dollars. */
function drawTicketOn(ctx, t, opts = {}) {
  const W = CARD_W, H = CARD_H;
  const dark = opts.tone === 'dark';
  const pnl = netPnl(t);
  const win = pnl >= 0;
  const tint = hexOf(win ? opts.up : opts.down, win ? '#22c55e' : '#ef4444');
  const ground = dark ? '#060708' : '#e4e5e9';
  const paper = dark ? '#121417' : '#fbfbfa';
  const ink = dark ? '#f2f3f5' : '#101114';
  const muted = dark ? '#8d939c' : '#6b7079';
  const faint = dark ? 'rgba(255,255,255,0.1)' : 'rgba(16,17,20,0.1)';
  const serif = (px) => `700 ${px}px 'TJ Inter Tight', 'TJ Inter', sans-serif`;
  const spaced = (v) => { if ('letterSpacing' in ctx) ctx.letterSpacing = v; };
  const label = (text, x, y, align = 'left') => {
    spaced('2.4px');
    ctx.font = `700 13px ${SANS}`;
    ctx.fillStyle = muted;
    ctx.textAlign = align;
    ctx.fillText(tx(text), x, y);
    ctx.textAlign = 'left';
  };
  const dir = t.direction === 'short' ? 'short' : 'long';
  const rr = rMultiple(t);
  const money = opts.mode === 'r'
    ? (rr === null ? '—' : `${rr < 0 ? '−' : '+'}${Math.abs(rr).toFixed(2)}R`)
    : `${pnl < 0 ? '−' : '+'}$${Math.round(Math.abs(pnl)).toLocaleString('en-US')}`;

  // the ground the ticket lies on, lit faintly in the result's colour
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.3, H * 0.15, 30, W * 0.3, H * 0.15, 760);
  glow.addColorStop(0, alpha(tint, dark ? 0.12 : 0.1));
  glow.addColorStop(1, alpha(tint, 0));
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // the ticket, with a notch bitten out top and bottom where it tears: cut from the paper itself, so only the
  // ground shows through, and the shadow follows the cut
  const x = 56, y = 56, w = W - 112, h = H - 112, tear = x + 772, notch = 18;
  // the paper is cut on a sheet of its own, at the scale the card is being drawn at (a copy is drawn larger)
  const m = ctx.getTransform ? ctx.getTransform() : { a: 1, b: 0 };
  const k = Math.max(1, Math.hypot(m.a, m.b));
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(W * k);
  sheet.height = Math.round(H * k);
  const sc = sheet.getContext('2d');
  sc.scale(k, k);
  sc.beginPath();
  sc.roundRect(x, y, w, h, 26);
  sc.fillStyle = paper;
  sc.fill();
  sc.globalCompositeOperation = 'destination-out';
  for (const ny of [y, y + h]) { sc.beginPath(); sc.arc(tear, ny, notch, 0, Math.PI * 2); sc.fill(); }
  ctx.save();
  ctx.shadowColor = dark ? 'rgba(0,0,0,0.55)' : 'rgba(16,17,20,0.16)';
  ctx.shadowBlur = 36 * k; // a shadow is measured in the canvas's own pixels, not the drawing's
  ctx.shadowOffsetY = 14 * k;
  ctx.drawImage(sheet, 0, 0, W, H);
  ctx.restore();
  ctx.save();
  ctx.setLineDash([2, 9]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.22)' : 'rgba(16,17,20,0.22)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(tear, y + notch + 12);
  ctx.lineTo(tear, y + h - notch - 12);
  ctx.stroke();
  ctx.restore();

  // ---- the main part ----
  const L = x + 56, R = tear - 56;
  ctx.textBaseline = 'alphabetic';
  spaced('0px');
  drawWordmark(ctx, L, y + 70, 26, ink, ink, `400 30px ${DISPLAY}`);
  label('TRADE TICKET', R, y + 66, 'right');

  // the headline: the symbol, and its direction as the accent word
  // (a long symbol shrinks the pair until it fits before the perforation)
  const sym = String(t.symbol).toUpperCase().slice(0, 7);
  let big = 112, symW = 0, dirW = 0;
  for (; big >= 64; big -= 4) {
    spaced('-3px');
    ctx.font = `800 ${big}px ${SANS}`;
    symW = ctx.measureText(sym).width;
    spaced('-1px');
    ctx.font = serif(big + 8);
    dirW = ctx.measureText(tx(dir)).width;
    if (symW + 14 + dirW <= R - L) break;
  }
  spaced('-3px');
  ctx.font = `800 ${big}px ${SANS}`;
  ctx.fillStyle = ink;
  ctx.fillText(sym, L - 4, y + 196);
  spaced('-1px');
  ctx.font = serif(big + 8);
  ctx.fillStyle = muted;
  ctx.fillText(tx(dir), L - 4 + symW + 14, y + 196);

  // the result
  spaced('-3px');
  ctx.font = `800 88px ${SANS}`;
  ctx.fillStyle = tint;
  ctx.fillText(money, L - 4, y + 308);

  // the route: entry → exit, with the points above the line and the time held below it
  const hasPrices = !t.pnlOnly && Number.isFinite(t.entry) && Number.isFinite(t.exit);
  const ry = y + 404;
  label('ENTRY', L, ry - 22);
  label('EXIT', R, ry - 22, 'right');
  spaced('-0.5px');
  ctx.font = `700 30px ${SANS}`;
  ctx.fillStyle = ink;
  const inText = hasPrices ? tickPrice(t.entry, t) : '—', outText = hasPrices ? tickPrice(t.exit, t) : '—';
  ctx.fillText(inText, L, ry + 16);
  const inW = ctx.measureText(inText).width;
  ctx.textAlign = 'right';
  ctx.fillText(outText, R, ry + 16);
  const outW = ctx.measureText(outText).width;
  ctx.textAlign = 'left';
  const a = L + inW + 28, b = R - outW - 28, mid = (a + b) / 2, line = ry + 5;
  if (b - a > 80) {
    ctx.strokeStyle = faint;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(a, line);
    ctx.lineTo(b, line);
    ctx.stroke();
    ctx.strokeStyle = tint;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(a, line);
    ctx.lineTo(b - 2, line);
    ctx.stroke();
    ctx.fillStyle = tint;
    ctx.beginPath();
    ctx.arc(a, line, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(b + 2, line);
    ctx.lineTo(b - 11, line - 7);
    ctx.lineTo(b - 11, line + 7);
    ctx.closePath();
    ctx.fill();
    if (hasPrices) {
      const pts = ticketPoints(t);
      spaced('0px');
      ctx.font = `700 18px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText(`${pts >= 0 ? '+' : '−'}${Math.abs(pts).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${tx('pts')}`, mid, line - 14);
    }
    if (t.duration > 0) {
      ctx.font = serif(22);
      ctx.fillStyle = muted;
      ctx.textAlign = 'center';
      ctx.fillText(`${tx('held')} ${shortDuration(t.duration)}`, mid, line + 30);
    }
    ctx.textAlign = 'left';
  }

  // who
  ctx.fillStyle = faint;
  ctx.fillRect(L, y + h - 92, R - L, 1);
  spaced('-0.2px');
  ctx.font = `700 22px ${SANS}`;
  ctx.fillStyle = ink;
  const who = String(opts.holder || 'Trader').slice(0, 24);
  ctx.fillText(who, L, y + h - 54);
  const whoW = ctx.measureText(who).width;
  ctx.font = `500 22px ${SANS}`;
  ctx.fillStyle = muted;
  if (t.account && t.account !== NO_ACCOUNT) ctx.fillText(`  ·  ${String(t.account).slice(0, 26)}`, L + whoW, y + h - 54);
  spaced('0px');
  ctx.font = `500 13px ${SANS}`;
  ctx.fillText(tx('Self-reported trade. Not financial advice.'), L, y + h - 28);

  // ---- the stub ----
  const S = tear + 44, SR = x + w - 44;
  label('DATE', S, y + 66);
  const day = dayAt(t.date);
  spaced('-2px');
  ctx.font = `800 64px ${SANS}`;
  ctx.fillStyle = ink;
  const dd = String(day.getDate());
  ctx.fillText(dd, S - 2, y + 136);
  const ddW = ctx.measureText(dd).width;
  spaced('0px');
  ctx.font = serif(46);
  ctx.fillStyle = muted;
  ctx.fillText(day.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { month: 'short' }).replace('.', ''), S + ddW + 10, y + 136);
  ctx.font = `500 16px ${SANS}`;
  ctx.fillText(`${day.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'long' })} · ${day.getFullYear()}`, S, y + 164);

  const facts = [
    ['TIME', t.time],
    ['SIZE', `×${t.qty} ${instrumentName(t.symbol) || sym}`],
    ['RESULT', tx(win ? 'Win' : 'Loss')],
  ];
  facts.forEach(([key, value], i) => {
    const fy = y + 222 + i * 78;
    label(key, S, fy);
    spaced('-0.3px');
    ctx.font = `700 24px ${SANS}`;
    ctx.fillStyle = key === 'RESULT' ? tint : ink;
    let size = 24;
    while (size > 15 && ctx.measureText(value).width > SR - S) { size -= 1; ctx.font = `700 ${size}px ${SANS}`; }
    ctx.fillText(value, S, fy + 32);
  });

  // the ticket's number, with a strip of bars made from it
  const serialText = ticketSerial(t);
  const bars = serialText.replace(/\D/g, '');
  let bx = S;
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.55)' : 'rgba(16,17,20,0.7)';
  for (const d of (bars + bars).split('').map(Number)) {
    const bw = 1 + (d % 3);
    if (bx + bw > SR) break;
    ctx.fillRect(bx, y + h - 96, bw, 34);
    bx += bw + 2 + (d % 2) * 2;
  }
  spaced('2px');
  ctx.font = `600 12px ${SANS}`;
  ctx.fillStyle = muted;
  ctx.fillText(serialText, S, y + h - 44);
  spaced('0px');
}
