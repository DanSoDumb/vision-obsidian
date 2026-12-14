// ---------- flex card: the studio designs (Editorial, Receipt, Poster, ...) ----------
// Each one lays the same numbers out its own way: net P&L (or R), win rate, profit factor, trades, best day, and
// where the design has room the equity line, the month's calendar or the latest trades. drawFlexCard hands a design
// whose layout is in FLEX_STUDIO to it; `prog[0]` counts the big number up, as on the other cards.

// Your rank's colour, as the original designs wear theirs (Bronze, Gold, Diamond…): the plugin sets this from your
// rank; '' (unranked, or on a site that does not) leaves each studio design its own colours.
let STUDIO_TINT = () => '';
/** '#rrggbb' mixed toward `other` by k (0-1). */
function studioMix(hex, other, k) {
  const a = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)), b = [1, 3, 5].map((i) => parseInt(other.slice(i, i + 2), 16));
  return `#${a.map((v, i) => Math.round(v + (b[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
}
const studioAlpha = (hex, a) => `rgba(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',')},${a})`;
/** The rank colour in three strengths: bright (on dark cards), deep (on light cards, and under white text), soft. */
function studioTint(hex) {
  if (!/^#[0-9a-f]{6}$/i.test(String(hex || ''))) return {};
  return { bright: studioMix(hex, '#ffffff', 0.12), deep: studioMix(hex, '#000000', 0.38), soft: studioMix(hex, '#ffffff', 0.72) };
}

const STUDIO_SERIF = "'TJ Inter Tight', 'TJ Inter', system-ui, sans-serif"; // the accent face (the serif was dropped: three faces only)
const STUDIO_MONO = "'TJ Geist Mono', ui-monospace, monospace";
const STUDIO_HAND = "'Caveat', 'Bradley Hand', 'Segoe Print', cursive";
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** The numbers every studio design prints, worked out once per draw. */
function studioFacts(trades, title, period, mode, prog) {
  const stats = computeStats(trades);
  const rs = trades.map(rMultiple).filter((r) => r !== null);
  const days = dailySeries(trades);
  const best = days.reduce((m, d) => (d.pnl > m ? d.pnl : m), -Infinity);
  const last = trades.reduce((m, t) => (String(t.date) > m ? String(t.date) : m), '');
  const month = last ? { y: Number(last.slice(0, 4)), m: Number(last.slice(5, 7)) - 1 } : { y: new Date().getFullYear(), m: new Date().getMonth() };
  const k = Math.max(0, Math.min(1, prog && prog[0] !== undefined ? prog[0] : 1));
  const r = rs.length ? rs.reduce((a, b) => a + b, 0) : null;
  const signed = (v, cents) => `${v < 0 ? '−' : '+'}${money(Math.abs(cents ? Math.round(v * 100) / 100 : Math.round(v))).replace(/^[−-]/, '')}`;
  const signedR = (v) => (v === null ? '—' : `${v < 0 ? '−' : '+'}${Math.abs(v).toFixed(1)}R`);
  return {
    stats, days, month, r, k,
    net: stats.net,
    up: (mode === 'r' ? (r || 0) : stats.net) >= 0,
    money: mode !== 'r',
    hero: mode === 'r' ? signedR(r === null ? null : r * k) : signed(stats.net * k),
    heroCents: mode === 'r' ? signedR(r === null ? null : r * k) : signed(stats.net * k, true),
    bare: mode === 'r' ? signedR(r === null ? null : r * k) : signed(stats.net * k).replace('$', ''),
    win: `${Math.round(stats.winRate)}%`,
    pf: stats.profitFactor === null ? '—' : stats.profitFactor.toFixed(2),
    count: String(stats.trades),
    bestDay: !Number.isFinite(best) ? '—' : mode === 'r' ? '••••' : signed(best),
    signed, signedR,
    title: String(title || 'All accounts'),
    period: String(period || ''),
    monthName: MONTHS[month.m],
    monthLabel: `${MONTHS[month.m].toUpperCase()} ${month.y}`,
  };
}

/** A rounded rectangle path. */
function studioRound(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h);
}
/** Text at (x, y) shrunk until it fits `max` wide; returns the size used. */
function studioFit(ctx, text, x, y, px, max, font) {
  let size = px;
  ctx.font = font(size);
  while (size > 24 && ctx.measureText(text).width > max) { size -= 4; ctx.font = font(size); }
  ctx.fillText(text, x, y);
  return size;
}
/** A small spaced caption in capitals. */
function studioLabel(ctx, text, x, y, color, px = 19, spacing = 4, align = 'left') {
  ctx.letterSpacing = `${spacing}px`;
  ctx.font = `700 ${px}px ${SANS}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(String(text).toUpperCase(), x, y);
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';
}
/** "All accounts" with its last word in heavier Inter Tight, as the journal's screens write it. Returns where it ends. */
function studioTitle(ctx, text, x, y, px, ink, weight = 600) {
  const words = String(text).trim().split(/\s+/);
  const lastWord = words.length > 1 ? words.pop() : '';
  ctx.fillStyle = ink;
  ctx.font = `${weight} ${px}px ${SANS}`;
  const head = words.join(' ') + (lastWord ? ' ' : '');
  ctx.fillText(head, x, y);
  let end = x + ctx.measureText(head).width;
  if (lastWord) {
    ctx.font = `700 ${Math.round(px * 1.15)}px ${STUDIO_SERIF}`;
    ctx.fillText(lastWord, end, y);
    end += ctx.measureText(lastWord).width;
  }
  return end;
}
/** The app's mark (the two liquid drops), its foot on the baseline y, `px` tall, in `ink` with its light in `star`. */
function studioMonogram(ctx, x, y, px, ink, star) {
  drawMonogram(ctx, x + px * 0.5, y - px * 0.5, px, ink, star);
}
/** A pill with text, centred on y; returns its width. `align` 'right' puts its right edge at x. */
function studioPill(ctx, text, x, y, opts) {
  const { px = 22, fill, ink, line, align = 'left', h = 50 } = opts;
  ctx.font = `600 ${px}px ${SANS}`;
  const w = ctx.measureText(text).width + 40;
  const left = align === 'right' ? x - w : x;
  studioRound(ctx, left, y - h / 2, w, h, h / 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (line) { ctx.strokeStyle = line; ctx.lineWidth = 2; ctx.stroke(); }
  ctx.fillStyle = ink;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, left + 20, y + 1);
  ctx.textBaseline = 'alphabetic';
  return w;
}
/** The equity line of the days in the box, filled down to its floor. */
function studioEquity(ctx, days, x, y, w, h, stroke, fill, k = 1) {
  const pts = [0, ...days.map((d) => d.cum)];
  if (pts.length < 2) return;
  const lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
  const n = Math.max(2, Math.ceil(pts.length * k));
  const at = (i) => [x + (i / (pts.length - 1)) * w, y + h - ((pts[i] - lo) / span) * h];
  ctx.beginPath();
  ctx.moveTo(...at(0));
  for (let i = 1; i < n; i++) ctx.lineTo(...at(i));
  if (fill) {
    ctx.save();
    ctx.lineTo(at(n - 1)[0], y + h + 400);
    ctx.lineTo(x, y + h + 400);
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(...at(0));
    for (let i = 1; i < n; i++) ctx.lineTo(...at(i));
  }
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** Neo Graphite's flex card, in the manner of Baion's posters: flat solid colours that glow, nothing metallic. A
 *  near-black ground; the month drawn huge in a pale ice colour, glowing, along the bottom edge; the number in solid
 *  white with a glow of its profit or loss colour; the equity line on a flat plate; a few thin accent level lines
 *  sweeping behind, two of them lit. Very little text. */
function neoGraphiteCard(ctx, W, H, f, P) {
  const acc = P.acc, M = 60, ice = '#CFE6E4', ground = '#0A0C0D';
  const upC = NEO_GRAPHITE_PNL.dark[0], downC = NEO_GRAPHITE_PNL.dark[1], pnlC = f.up ? upC : downC;
  const glow = (color, blur) => { ctx.shadowColor = color; ctx.shadowBlur = blur; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; };

  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, W, H);

  // the level lines: thin strokes of the accent sweeping up from the bottom right, two of them lit
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 16; i++) {
    const o = i * 14, lit = i === 4 || i === 9;
    ctx.beginPath();
    ctx.moveTo(W * 0.38 + o * 1.4, H + 20);
    ctx.bezierCurveTo(W * 0.62 + o, H * 0.72 - o * 0.5, W * 0.7 - o * 0.6, H * 0.22 + o * 0.4, W + 30, H * 0.12 + o * 1.6);
    ctx.strokeStyle = studioAlpha(acc, lit ? 0.9 : 0.07 + (i % 3) * 0.035);
    ctx.lineWidth = lit ? 1.8 : 1.1;
    glow(lit ? acc : 'transparent', lit ? 18 : 0);
    ctx.stroke();
  }
  ctx.restore();

  // the month, huge, one solid pale colour, glowing, along the bottom edge
  const word = f.monthName.toLowerCase();
  const unit = neoLayout(word).width / 10;
  // it sits on the bottom edge; a month with a tail (may, july) is lifted so the tail shows, or y reads as u
  const xh = Math.min(124, (W - M + 40) / unit), base = H - 4 - (/[gjpqy]/.test(word.normalize('NFD')) ? xh * 0.6 + 4 : 0);
  ctx.save();
  glow(studioAlpha(acc, 0.55), 40);
  neoDrawText(ctx, word, M - 8, base, xh, ice, { stroke: 3.4 });
  glow(studioAlpha(ice, 0.6), 12);
  neoDrawText(ctx, word, M - 8, base, xh, ice, { stroke: 3.4 });
  ctx.restore();

  // the masthead: small spaced capitals, a short lit tick between
  studioLabel(ctx, 'vision', M, 82, '#C9D4D7', 13, 6);
  ctx.save();
  glow(acc, 10);
  ctx.fillStyle = acc;
  ctx.fillRect(M + 182, 76, 34, 2);
  ctx.restore();
  studioLabel(ctx, `${String(f.month.m + 1).padStart(2, '0')} / ${f.month.y}`, M + 232, 82, P.label, 13, 6);
  // the account on the right, cut short with an ellipsis before it can reach the date
  let title = f.title;
  ctx.font = `700 13px ${SANS}`;
  const room = W - M - (M + 232 + 150), wide = (t) => ctx.measureText(t.toUpperCase()).width + t.length * 6;
  while (title.length > 1 && wide(title) > room) title = title.slice(0, -2) + '…';
  studioLabel(ctx, title, W - M, 82, P.label, 13, 6, 'right');

  // the caption above the number, in its profit or loss colour
  ctx.save();
  glow(pnlC, 12);
  ctx.fillStyle = pnlC;
  ctx.fillRect(M, 158, 10, 10);
  studioLabel(ctx, `${f.money ? 'Net P&L' : 'Net R'}  ${f.up ? '▲' : '▼'}`, M + 22, 168, pnlC, 13, 6);
  ctx.restore();
  // the number in the same drawn lettering as the month: solid white, glowing in its colour
  const heroXh = Math.min(60, 560 / Math.max(1, neoLayout(f.hero).width / 10));
  ctx.save();
  glow(studioAlpha(pnlC, 0.7), 36);
  neoDrawText(ctx, f.hero, M + 2, 296, heroXh, '#F2FAFB', { stroke: 3 });
  glow(studioAlpha('#F2FAFB', 0.5), 10);
  neoDrawText(ctx, f.hero, M + 2, 296, heroXh, '#F2FAFB', { stroke: 3 });
  ctx.restore();

  // the specs: four short lines, label and value
  [['Win rate', f.win], ['Profit factor', f.pf], ['Best day', f.bestDay], ['Trades', `${f.count} / ${f.days.length}d`]].forEach(([l, v], i) => {
    const x = M + i * 156;
    ctx.fillStyle = 'rgba(214,236,240,0.16)';
    ctx.fillRect(x, 332, 136, 1);
    studioLabel(ctx, l, x, 356, P.label, 11, 3);
    // the value shrinks to stay inside its own column
    let size = 26;
    do ctx.font = `700 ${size}px ${SANS}`; while (ctx.measureText(String(v)).width > 146 && --size > 14);
    ctx.fillStyle = '#E4EEF0';
    ctx.fillText(String(v), x, 390);
  });

  // the plate: one flat dark colour with a thin lit edge, the equity line glowing in the accent
  const px = 690, py = 118, pw = W - M - px, ph = 290;
  ctx.save();
  glow(studioAlpha(acc, 0.22), 36);
  ctx.fillStyle = '#121618';
  ctx.beginPath(); ctx.roundRect(px, py, pw, ph, 16); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = studioAlpha(acc, 0.28); ctx.lineWidth = 1;
  ctx.beginPath(); ctx.roundRect(px + 0.5, py + 0.5, pw - 1, ph - 1, 16); ctx.stroke();
  // the month's progress as a lit bar along the top
  ctx.fillStyle = 'rgba(214,236,240,0.08)';
  ctx.beginPath(); ctx.roundRect(px + 34, py + 22, pw - 68, 4, 2); ctx.fill();
  ctx.save();
  glow(acc, 12);
  ctx.fillStyle = acc;
  ctx.beginPath(); ctx.roundRect(px + 34, py + 22, Math.max(6, (pw - 68) * f.k), 4, 2); ctx.fill();
  ctx.restore();
  studioLabel(ctx, 'equity', px + 34, py + 56, P.label, 11, 5);

  const gx = px + 34, gy = py + 76, gw = pw - 68, gh = ph - 150;
  const pts = [0, ...f.days.map((d) => d.cum)];
  const lo = Math.min(0, ...pts), hi = Math.max(0, ...pts), span = hi - lo || 1;
  const at = (i) => [gx + (i / Math.max(1, pts.length - 1)) * gw, gy + gh - ((pts[i] - lo) / span) * gh];
  const zeroY = gy + gh - ((0 - lo) / span) * gh;
  ctx.save();
  ctx.setLineDash([3, 6]);
  ctx.strokeStyle = 'rgba(214,236,240,0.18)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(gx, zeroY); ctx.lineTo(gx + gw, zeroY); ctx.stroke();
  ctx.restore();
  const n = Math.max(2, Math.ceil(pts.length * f.k));
  if (pts.length > 1) {
    ctx.save();
    ctx.beginPath(); ctx.moveTo(...at(0));
    for (let i = 1; i < n; i++) ctx.lineTo(...at(i));
    ctx.lineTo(at(n - 1)[0], zeroY); ctx.lineTo(gx, zeroY); ctx.closePath();
    ctx.fillStyle = studioAlpha(acc, 0.1); ctx.fill();
    ctx.beginPath(); ctx.moveTo(...at(0));
    for (let i = 1; i < n; i++) ctx.lineTo(...at(i));
    ctx.strokeStyle = acc; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    glow(acc, 20);
    ctx.stroke();
    const [ex, ey] = at(n - 1);
    glow('#F4FBFC', 18);
    ctx.beginPath(); ctx.arc(ex, ey, 4.5, 0, Math.PI * 2); ctx.fillStyle = '#F4FBFC'; ctx.fill();
    ctx.restore();
  }
  // the days as lit segments along the foot of the plate
  const days = f.days.slice(0, Math.ceil(f.days.length * f.k)), sg = 4;
  const sw = Math.min(14, (gw - sg * Math.max(0, f.days.length - 1)) / Math.max(1, f.days.length));
  ctx.save();
  days.forEach((d, i) => {
    const c = d.pnl > 0 ? upC : d.pnl < 0 ? downC : 'rgba(214,236,240,0.2)';
    glow(d.pnl ? c : 'transparent', 8);
    ctx.fillStyle = c;
    ctx.fillRect(gx + i * (sw + sg), py + ph - 44, sw, 5);
  });
  ctx.restore();

  neoDrawGrain(ctx, 0, 0, W, H, P.grain);
}

/** Brushed: the month as a brushed-aluminium card lying on a white table. Matte grain, no mirror shine; big
 * slanted shapes cut into the plate with the grain running another way; the type stamped into the metal. */
function brushedCard(ctx, W, H, f) {
  const MONO = STUDIO_MONO;
  let seed = 4721;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  // the table, and the card's soft shadow on it
  ctx.fillStyle = '#F6F6F5';
  ctx.fillRect(0, 0, W, H);
  const ch = H - 96, cw = Math.round(ch * 1.586), cx = Math.round((W - cw) / 2), cy = 44, r = 30;
  const card = () => { ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, r); };
  ctx.save();
  ctx.shadowColor = 'rgba(20,22,26,0.32)'; ctx.shadowBlur = 46; ctx.shadowOffsetY = 22;
  card(); ctx.fillStyle = '#A9ACAF'; ctx.fill();
  ctx.restore();

  // brushed metal: a pale grey with a soft band of light across it, then thousands of fine streaks along one direction
  const brush = (x, y, w, h, angle, tone) => {
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(angle);
    const d = Math.hypot(w, h) / 2 + 4;
    const light = ctx.createLinearGradient(-d, -d, d, d);
    light.addColorStop(0, tone[0]); light.addColorStop(0.45, tone[1]); light.addColorStop(1, tone[2]);
    ctx.fillStyle = light;
    ctx.fillRect(-d, -d, d * 2, d * 2);
    // fine hairlines, dense and faint, so it reads as a grain rather than as scratches
    const n = Math.round((d * d * 4) / 26);
    for (let i = 0; i < n; i++) {
      const sy = -d + rnd() * d * 2, sx = -d - 100 + rnd() * (d * 2 + 100), len = 24 + rnd() * 220;
      ctx.fillStyle = rnd() < 0.5 ? `rgba(255,255,255,${0.04 + rnd() * 0.07})` : `rgba(48,50,54,${0.03 + rnd() * 0.05})`;
      ctx.fillRect(sx, sy, len, 0.5 + rnd() * 0.6);
    }
    ctx.restore();
  };
  ctx.save();
  card(); ctx.clip();
  brush(cx, cy, cw, ch, 0, ['#B7BABD', '#D2D4D6', '#ACAFB2']);

  // the cut shapes: a tall slanted bar and three parallelograms rising to the right, a little darker, grain turned
  // (in the card's own fractions: across, down) one tall bar leaning right, parallelograms rising beside it
  const at = ([u, v]) => [cx + u * cw, cy + v * ch];
  const shapes = [
    [[0.567, -0.01], [0.691, -0.01], [0.9, 1.01], [0.776, 1.01]],
    [[0.505, 0.332], [0.633, 0.332], [0.52, 0.666], [0.394, 0.666]],
    [[0.904, -0.01], [1.04, -0.01], [0.939, 0.275], [0.811, 0.275]],
    [[0.939, 0.332], [1.07, 0.332], [0.959, 0.666], [0.831, 0.666]],
    [[0.52, 0.72], [0.648, 0.72], [0.559, 1.01], [0.431, 1.01]],
  ].map((pts) => pts.map(at));
  const path = (pts) => { ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); };
  shapes.forEach((pts) => {
    ctx.save();
    path(pts); ctx.clip();
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const bx = Math.min(...xs), by = Math.min(...ys);
    brush(bx, by, Math.max(...xs) - bx, Math.max(...ys) - by, -0.05, ['#A8ABAE', '#BDBFC2', '#A2A5A8']);
    ctx.restore();
    // engraved edge: a dark line with a pale one just under it
    ctx.save(); ctx.translate(0, 1.2); path(pts); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1; ctx.stroke(); ctx.restore();
    path(pts); ctx.strokeStyle = 'rgba(52,54,58,0.55)'; ctx.lineWidth = 1; ctx.stroke();
  });
  ctx.restore();

  // the rim: a thin pale edge on top, darker underneath
  ctx.save();
  card(); ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.roundRect(cx + 0.5, cy + 0.5, cw - 1, ch - 1, r); ctx.strokeStyle = 'rgba(40,42,46,0.35)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.restore();

  // stamped type: a pale catch of light just below each letter, the letter in dark graphite
  const stamp = (text, x, y, px, weight = 600, spacing = 0, ink = '#2E3034', align = 'left') => {
    ctx.save();
    ctx.font = `${weight} ${px}px ${MONO}`;
    ctx.letterSpacing = `${spacing}px`;
    ctx.textAlign = align;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.fillText(text, x + px * 0.02, y + Math.max(1.2, px * 0.035));
    ctx.fillStyle = 'rgba(30,32,36,0.35)';
    ctx.fillText(text, x, y - Math.max(0.8, px * 0.02));
    ctx.fillStyle = ink;
    ctx.fillText(text, x, y);
    ctx.restore();
    return ctx;
  };
  const L = cx + 70;
  // the account, cut short so it never reaches the cut shapes
  let title = f.title.toUpperCase().replace(/\s+/g, '_');
  ctx.font = `600 26px ${MONO}`; ctx.letterSpacing = '2px';
  while (title.length > 4 && ctx.measureText(title).width > cw * 0.5 - 40) title = title.slice(0, -2) + '…';
  ctx.letterSpacing = '0px';
  stamp(title, L, cy + 92, 26, 600, 2);

  // the chip: a small brushed pad with its contact lines, the month's equity engraved across it
  const kx = L, ky = cy + 150, kw = 128, kh = 98;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(kx, ky, kw, kh, 16); ctx.clip();
  brush(kx, ky, kw, kh, 0, ['#C9CBCD', '#E4E5E6', '#B4B7BA']);
  ctx.restore();
  ctx.strokeStyle = 'rgba(46,48,52,0.6)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.roundRect(kx, ky, kw, kh, 16); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(kx, ky + kh * 0.36); ctx.lineTo(kx + kw * 0.3, ky + kh * 0.36); ctx.moveTo(kx, ky + kh * 0.66); ctx.lineTo(kx + kw * 0.3, ky + kh * 0.66);
  ctx.moveTo(kx + kw * 0.7, ky + kh * 0.36); ctx.lineTo(kx + kw, ky + kh * 0.36); ctx.moveTo(kx + kw * 0.7, ky + kh * 0.66); ctx.lineTo(kx + kw, ky + kh * 0.66);
  ctx.moveTo(kx + kw * 0.3, ky); ctx.lineTo(kx + kw * 0.3, ky + kh); ctx.moveTo(kx + kw * 0.7, ky); ctx.lineTo(kx + kw * 0.7, ky + kh);
  ctx.stroke();
  const pts = [0, ...f.days.map((d) => d.cum)].slice(0, Math.max(2, Math.ceil((f.days.length + 1) * f.k)));
  if (pts.length > 1) {
    const lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
    const ex = kx + kw * 0.3 + 6, ew = kw * 0.4 - 12, ey = ky + 14, eh = kh - 28;
    ctx.beginPath();
    pts.forEach((v, i) => { const x = ex + (i / (pts.length - 1)) * ew, y = ey + eh - ((v - lo) / span) * eh; i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); });
    ctx.strokeStyle = 'rgba(30,32,36,0.8)'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round'; ctx.stroke();
  }

  // the number, stamped big where a card number would be
  ctx.save();
  let size = 92;
  ctx.font = `600 ${size}px ${MONO}`; ctx.letterSpacing = '4px';
  while (size > 40 && ctx.measureText(f.hero).width > cw - 140) { size -= 4; ctx.font = `600 ${size}px ${MONO}`; }
  ctx.restore();
  stamp(`${f.money ? 'NET P&L' : 'NET R'} · ${f.monthName.toUpperCase()} ${f.month.y}`, L, cy + 318, 17, 600, 4, '#3C3F44');
  stamp(f.hero, L - 4, cy + 404, size, 600, 4);

  // the specs in a row of small stamped capitals, and the journal's name where the holder's would be
  stamp(`WIN ${f.win}   PF ${f.pf}   BEST ${f.bestDay}   ${f.count} TRADES`, L, cy + 450, 17, 600, 2, '#3C3F44');
  // the liquid mark machined into the plate, brushed a shade darker with engraved walls, then the name
  // stamped beside it: TRUE heavy, JOURNAL light, both in the same monospace as the rest of the card
  const ms = 0.52, mx = L - 10 * ms, my = cy + ch - 46 - 80 * ms;
  const mark = new Path2D(ICON_DROP_PATH);
  const inMark = (dx, dy, paint) => { ctx.save(); ctx.translate(mx + dx, my + dy); ctx.scale(ms, ms); paint(); ctx.restore(); };
  inMark(0, 1.4, () => { ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill(mark); });
  inMark(0, -1, () => { ctx.fillStyle = 'rgba(40,42,46,0.55)'; ctx.fill(mark); });
  ctx.save();
  ctx.translate(mx, my); ctx.scale(ms, ms); ctx.clip(mark); ctx.scale(1 / ms, 1 / ms); ctx.translate(-mx, -my);
  brush(mx, my, 100 * ms, 100 * ms, -0.05, ['#6E7175', '#8C8F93', '#666A6E']);
  ctx.restore();
  inMark(0, 0, () => { ctx.strokeStyle = 'rgba(30,32,36,0.45)'; ctx.lineWidth = 1 / ms; ctx.stroke(mark); });
  ctx.save();
  ctx.font = `700 26px ${MONO}`; ctx.letterSpacing = '6px';
  const wx = mx + 90 * ms + 14, tw = ctx.measureText('TRUE').width;
  ctx.restore();
  stamp('TRUE', wx, cy + ch - 46, 26, 700, 6);
  stamp('JOURNAL', wx + tw + 8, cy + ch - 46, 26, 400, 6, '#4A4E53');
}

const FLEX_STUDIO = {
  // warm paper, the number in heavy Inter Tight, the stats in a column
  editorial(ctx, W, H, f) {
    ctx.fillStyle = '#F1EFEA';
    ctx.fillRect(0, 0, W, H);
    studioMonogram(ctx, 78, 112, 56, '#1C1C1C', (f.tint.deep || '#3355CC'));
    studioLabel(ctx, `${f.monthLabel} · ${f.title}`, 175, 102, '#2A2A2A', 20, 6);
    ctx.fillStyle = '#D4D0C8';
    ctx.fillRect(820, 70, 2, H - 140);
    studioLabel(ctx, 'The month, net', 80, 300, '#2A2A2A', 20, 6);
    ctx.fillStyle = f.up ? '#2F6B45' : '#A23B32';
    studioFit(ctx, f.hero, 76, 480, 200, 700, (s) => `700 ${s}px ${STUDIO_SERIF}`);
    ctx.font = `400 34px ${STUDIO_SERIF}`;
    ctx.fillStyle = '#2A2A2A';
    const lead = f.up ? 'Patience paid: ' : 'A red month, ';
    ctx.fillText(lead, 80, 600);
    const at = 80 + ctx.measureText(lead).width;
    ctx.font = `700 36px ${STUDIO_SERIF}`;
    ctx.fillStyle = (f.tint.deep || '#3355CC');
    ctx.fillText(f.up ? 'fewer trades, better ones.' : 'every trade on the record.', at, 600);
    [['Win rate', f.win], ['Profit factor', f.pf], ['Trades', f.count], ['Best day', f.bestDay]].forEach(([l, v], i) => {
      const y = 132 + i * 128;
      studioLabel(ctx, l, 872, y, '#2A2A2A', 17, 4);
      ctx.font = `400 54px ${STUDIO_SERIF}`;
      ctx.fillStyle = '#1C1C1C';
      ctx.fillText(v, 870, y + 58);
      if (i < 3) { ctx.fillStyle = '#D4D0C8'; ctx.fillRect(872, y + 84, 248, 2); }
    });
  },

  // a till receipt on a dark table, in a typewriter face, with a barcode
  receipt(ctx, W, H, f) {
    ctx.fillStyle = '#17181B';
    ctx.fillRect(0, 0, W, H);
    const x = 315, w = 570, y = 34, h = H - 68;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 12;
    studioRound(ctx, x, y, w, h, 10);
    ctx.fillStyle = '#F7F6F1';
    ctx.fill();
    ctx.restore();
    const L = x + 40, R = x + w - 40;
    ctx.font = `700 38px ${STUDIO_SERIF}`;
    ctx.fillStyle = (f.tint.deep || '#3355CC');
    ctx.fillText(brandName(), L, 112);
    ctx.font = `400 18px ${STUDIO_MONO}`;
    ctx.fillStyle = '#6A6A6A';
    ctx.textAlign = 'right';
    ctx.fillText(`No. ${String(f.stats.trades).padStart(4, '0')}`, R, 110);
    ctx.textAlign = 'left';
    const dash = (yy) => { ctx.setLineDash([6, 6]); ctx.strokeStyle = '#9A9A9A'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(R, yy); ctx.stroke(); ctx.setLineDash([]); };
    dash(138);
    const rows = [['Accounts', f.title === 'All accounts' ? 'ALL' : f.title.toUpperCase().slice(0, 22)], ['Period', f.period.toUpperCase().slice(0, 24)], ['Trades', f.count], ['Win rate', f.win], ['Profit factor', f.pf]];
    rows.forEach(([l, v], i) => {
      const yy = 182 + i * 38;
      ctx.font = `400 21px ${STUDIO_MONO}`;
      ctx.fillStyle = '#1C1C1C';
      ctx.fillText(l.toUpperCase(), L, yy);
      ctx.textAlign = 'right';
      ctx.fillText(v, R, yy);
      ctx.textAlign = 'left';
    });
    dash(378);
    ctx.font = `400 21px ${STUDIO_MONO}`;
    ctx.fillStyle = '#1C1C1C';
    ctx.fillText(f.money ? 'NET P&L' : 'NET R', L, 470);
    ctx.fillStyle = f.up ? '#2F6B45' : '#A23B32';
    ctx.textAlign = 'right';
    studioFit(ctx, f.heroCents, R, 474, 60, 330, (s) => `700 ${s}px ${STUDIO_MONO}`);
    ctx.textAlign = 'left';
    // a barcode from the numbers: the same card always prints the same bars
    let seed = Math.abs(Math.round(f.net)) + f.stats.trades * 7919 + 1;
    let bx = L;
    ctx.fillStyle = '#1C1C1C';
    while (bx < L + 190) {
      seed = (seed * 16807) % 2147483647;
      const bw = 2 + (seed % 3) * 1.5;
      ctx.fillRect(bx, 556, bw, 54);
      bx += bw + 2 + ((seed >> 3) % 3) * 1.5;
    }
    ctx.font = `400 16px ${STUDIO_MONO}`;
    ctx.fillStyle = '#6A6A6A';
    ctx.textAlign = 'right';
    ctx.fillText(f.up ? 'THANK YOU, PATIENCE' : 'SEE YOU TOMORROW', R, 608);
    ctx.textAlign = 'left';
  },

  // a fight poster: the number in condensed capitals, a blue band under it
  poster(ctx, W, H, f) {
    ctx.fillStyle = '#0B0C0F';
    ctx.fillRect(0, 0, W, H);
    studioMonogram(ctx, 58, 112, 64, '#FFFFFF', (f.tint.bright || '#5B7BFF'));
    ctx.letterSpacing = '5px';
    ctx.font = `400 34px ${DISPLAY}`;
    ctx.fillStyle = '#E2E2E2';
    ctx.textAlign = 'right';
    ctx.fillText(`${f.money ? 'NET P&L' : 'NET R'} · ${f.monthName.toUpperCase()}`, W - 58, 104);
    ctx.textAlign = 'left';
    ctx.letterSpacing = '0px';
    ctx.fillStyle = '#FFFFFF';
    studioFit(ctx, f.bare, 52, 545, 330, W - 104, (s) => `400 ${s}px ${DISPLAY}`);
    ctx.fillStyle = (f.tint.deep || '#3B5BDB');
    ctx.fillRect(0, 560, W, H - 560);
    ctx.font = `700 58px ${STUDIO_SERIF}`;
    ctx.fillStyle = (f.tint.bright || '#FFFFFF');
    ctx.fillText(brandName(), 58, 638);
    ctx.letterSpacing = '3px';
    ctx.font = `400 34px ${DISPLAY}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${f.win} WIN · PF ${f.pf} · ${f.count} TRADES`, W - 58, 634);
    ctx.textAlign = 'left';
    ctx.letterSpacing = '0px';
  },

  // the equity line across the bottom, the number over it
  equity(ctx, W, H, f) {
    ctx.fillStyle = '#111318';
    ctx.fillRect(0, 0, W, H);
    studioEquity(ctx, f.days, 0, 330, W, 300, (f.tint.bright || '#6F8CFF'), (f.tint.bright ? studioAlpha(f.tint.bright, 0.13) : 'rgba(111,140,255,0.13)'), f.k);
    drawWordmark(ctx, 72, 132, 40, '#FFFFFF', (f.tint.bright || '#6F8CFF'));
    let x = W - 72;
    for (const p of [`${f.count} trades`, `PF ${f.pf}`, `${f.win} win`]) x -= studioPill(ctx, p, x, 118, { fill: '#23262E', ink: '#FFFFFF', align: 'right' }) + 12;
    ctx.font = `400 30px ${SANS}`;
    ctx.fillStyle = '#C9CCD4';
    const lead = `${f.monthName}, `;
    ctx.fillText(lead, 74, 470);
    const after = 74 + ctx.measureText(lead).width;
    ctx.font = `700 34px ${STUDIO_SERIF}`;
    ctx.fillText(f.title.toLowerCase(), after, 470);
    ctx.fillStyle = '#F2F3F6';
    studioFit(ctx, f.hero, 66, 600, 150, 760, (s) => `800 ${s}px ${SANS}`);
  },

  // the number beside the month's calendar, each day tinted by its P&L
  calendar(ctx, W, H, f, skin) {
    ctx.fillStyle = '#111216';
    ctx.fillRect(0, 0, W, H);
    drawWordmark(ctx, 72, 132, 40, '#FFFFFF', (f.tint.bright || '#6F8CFF'));
    const byDay = new Map(f.days.map((d) => [d.date, d.pnl]));
    const { y, m } = f.month;
    const pad = (n) => String(n).padStart(2, '0');
    const inMonth = f.days.filter((d) => d.date.startsWith(`${y}-${pad(m + 1)}`));
    const green = inMonth.filter((d) => d.pnl > 0).length;
    studioLabel(ctx, `${f.monthName} · ${f.money ? 'Net P&L' : 'Net R'}`, 74, 360, '#B9BCC6', 19, 5);
    ctx.fillStyle = f.up ? skin.up : skin.down;
    studioFit(ctx, f.hero, 68, 470, 124, 580, (s) => `800 ${s}px ${SANS}`);
    ctx.font = `500 30px ${SANS}`;
    ctx.fillStyle = '#E4E6EC';
    ctx.fillText(`${green} green day${green === 1 ? '' : 's'} of ${inMonth.length}`, 74, 525);
    [['Win rate', f.win], ['Profit factor', f.pf], ['Trades', f.count]].forEach(([l, v], i) => {
      const x = 74 + i * 190;
      studioLabel(ctx, l, x, 598, '#9A9DA8', 16, 3);
      ctx.font = `800 36px ${SANS}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(v, x, 640);
    });
    // weekdays of the month, Monday first; weekends left out
    const cells = [];
    const daysIn = new Date(y, m + 1, 0).getDate();
    let row = 0;
    for (let d = 1; d <= daysIn; d++) {
      const wd = (new Date(y, m, d).getDay() + 6) % 7;
      if (wd > 4) { if (wd === 6) row++; continue; }
      cells.push({ d, wd, row });
    }
    const rows = Math.max(...cells.map((c) => c.row)) + 1;
    const top = 225, cw = 74, gap = 12, ch = Math.min(60, (H - 40 - top - gap * (rows - 1)) / rows), x0 = W - 72 - 5 * cw - 4 * gap;
    ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].forEach((n, i) => studioLabel(ctx, n, x0 + i * (cw + gap) + cw / 2, 202, '#8A8D97', 15, 2, 'center'));
    const most = Math.max(1, ...inMonth.map((d) => Math.abs(d.pnl)));
    for (const c of cells) {
      const v = byDay.get(`${y}-${pad(m + 1)}-${pad(c.d)}`);
      const cx = x0 + c.wd * (cw + gap), cy = top + c.row * (ch + gap);
      const t = v === undefined ? 0 : 0.35 + 0.65 * Math.min(1, Math.abs(v) / most);
      studioRound(ctx, cx, cy, cw, ch, 12);
      ctx.fillStyle = v === undefined ? '#1E1F25' : v >= 0 ? `rgba(72,186,120,${t})` : `rgba(196,72,82,${t * 0.8})`;
      ctx.fill();
      ctx.font = `600 16px ${SANS}`;
      ctx.fillStyle = v === undefined ? '#7A7D88' : '#0D0E11';
      ctx.textAlign = 'right';
      ctx.fillText(String(c.d), cx + cw - 9, cy + ch - 9);
      ctx.textAlign = 'left';
    }
  },

  // brushed chrome with a soft frame, pills along the bottom
  chrome(ctx, W, H, f) {
    const g = ctx.createLinearGradient(0, 0, W, H);
    [['#ECEEF1', 0], ['#B4BAC3', 0.22], ['#F5F6F8', 0.42], ['#A6ADB7', 0.62], ['#E2E5E9', 0.8], ['#C3C8CF', 1]].forEach(([c, at]) => g.addColorStop(at, c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    studioRound(ctx, 30, 30, W - 60, H - 60, 30);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    ctx.stroke();
    studioMonogram(ctx, 78, 140, 50, '#111318', (f.tint.deep || '#6D3FE0'));
    drawWordmark(ctx, 168, 138, 40, '#111318', (f.tint.deep || '#6D3FE0'));
    studioLabel(ctx, f.monthLabel, W - 80, 132, '#1A1C20', 24, 6, 'right');
    studioLabel(ctx, f.money ? 'Net P&L' : 'Net R', 82, 288, (f.tint.deep || '#6D3FE0'), 19, 5);
    ctx.fillStyle = '#111318';
    studioFit(ctx, f.hero, 74, 440, 170, W - 180, (s) => `800 ${s}px ${SANS}`);
    studioTitle(ctx, f.title, 82, 505, 36, '#22252B');
    let x = 80;
    for (const p of [`${f.win} win`, `PF ${f.pf}`, `${f.count} trades`]) x += studioPill(ctx, p, x, 588, { line: 'rgba(17,19,24,0.35)', fill: 'rgba(255,255,255,0.35)', ink: '#111318' }) + 14;
    studioPill(ctx, `Best day ${f.bestDay}`, x, 588, { fill: (f.tint.deep || '#6D3FE0'), ink: '#FFFFFF' });
  },

  // R on purple, dollars on black
  split(ctx, W, H, f, skin) {
    ctx.fillStyle = '#131316';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = (f.tint.deep || '#6633DD');
    ctx.fillRect(0, 0, 560, H);
    drawWordmark(ctx, 72, 128, 40, '#FFFFFF', (f.tint.soft || '#E3D9FF'));
    studioLabel(ctx, 'In risk units', 74, 360, (f.tint.soft || '#E3D9FF'), 19, 5);
    ctx.fillStyle = '#FFFFFF';
    studioFit(ctx, f.signedR(f.r === null ? null : f.r * f.k), 68, 500, 150, 450, (s) => `800 ${s}px ${SANS}`);
    ctx.font = `500 26px ${SANS}`;
    ctx.fillText(f.r === null ? 'Add stops to see R' : `Avg ${(f.r / Math.max(1, f.stats.trades)).toFixed(2)}R a trade`, 74, 612);
    studioLabel(ctx, f.monthLabel, 620, 128, '#BDBDC6', 21, 1);
    studioLabel(ctx, f.title, W - 72, 128, '#BDBDC6', 21, 1, 'right');
    studioLabel(ctx, 'In dollars', 622, 300, '#BDBDC6', 19, 5);
    ctx.fillStyle = f.money ? (f.net >= 0 ? skin.up : skin.down) : '#5A5A63';
    studioFit(ctx, f.money ? f.signed(f.net * f.k) : '$ ••••', 616, 420, 120, 500, (s) => `800 ${s}px ${SANS}`);
    ctx.fillStyle = '#2C2C33';
    ctx.fillRect(620, 520, W - 692, 2);
    [['Win rate', f.win], ['PF', f.pf], ['Trades', f.count]].forEach(([l, v], i) => {
      const x = 622 + i * 180;
      studioLabel(ctx, l, x, 568, '#9A9AA4', 16, 3);
      ctx.font = `800 38px ${SANS}`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(v, x, 616);
    });
  },

  // a terminal window: the latest trades as a log, the totals beside it
  terminal(ctx, W, H, f, skin, trades) {
    ctx.fillStyle = '#0C0D10';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#121419';
    ctx.fillRect(0, 0, W, 72);
    ctx.fillStyle = '#23252B';
    ctx.fillRect(0, 72, W, 2);
    ctx.fillRect(772, 74, 2, H - 74);
    ['#3A3C43', '#3A3C43', '#3A3C43'].forEach((c, i) => { ctx.beginPath(); ctx.arc(40 + i * 30, 36, 9, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill(); });
    ctx.font = `700 24px ${STUDIO_MONO}`;
    const name = `${f.monthName.toLowerCase()}.log`;
    const w1 = ctx.measureText('true').width;
    ctx.font = `700 28px ${STUDIO_SERIF}`;
    const w2 = ctx.measureText('journal').width;
    ctx.font = `700 24px ${STUDIO_MONO}`;
    const w3 = ctx.measureText(` — ${name}`).width;
    let x = W / 2 - (w1 + w2 + w3) / 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('true', x, 45);
    ctx.font = `700 28px ${STUDIO_SERIF}`;
    ctx.fillStyle = (f.tint.bright || '#9C7BFF');
    ctx.fillText('journal', x + w1, 45);
    ctx.font = `700 24px ${STUDIO_MONO}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(` — ${name}`, x + w1 + w2, 45);
    ctx.font = `400 20px ${STUDIO_MONO}`;
    ctx.fillStyle = '#7B7E88';
    ctx.textAlign = 'right';
    ctx.fillText(f.title.toLowerCase(), W - 34, 44);
    ctx.textAlign = 'left';
    const latest = [...trades].sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`)).slice(0, 10);
    const shown = Math.max(0, Math.ceil(latest.length * f.k));
    latest.slice(0, shown).forEach((t, i) => {
      const yy = 130 + i * 42;
      const p = netPnl(t), r = rMultiple(t);
      ctx.font = `400 21px ${STUDIO_MONO}`;
      ctx.fillStyle = '#80838D';
      ctx.fillText(`${String(t.date).slice(5)} ${String(t.time || '').slice(0, 5)}`, 34, yy);
      ctx.fillStyle = '#E8E9EC';
      ctx.fillText(`${String(t.symbol || '').slice(0, 6)} ${t.direction || ''}`, 330, yy);
      ctx.fillStyle = p >= 0 ? '#5FD38D' : '#F07575';
      ctx.textAlign = 'right';
      ctx.fillText(f.money ? f.signed(p) : f.signedR(r), 740, yy);
      ctx.textAlign = 'left';
    });
    ctx.font = `400 22px ${STUDIO_MONO}`;
    ctx.fillStyle = '#80838D';
    ctx.fillText('$', 34, 640);
    ctx.fillStyle = (f.tint.bright || '#9C7BFF');
    ctx.fillRect(58, 620, 13, 26);
    ctx.font = `400 21px ${STUDIO_MONO}`;
    ctx.fillStyle = '#80838D';
    ctx.fillText(f.money ? 'net_pnl' : 'net_r', 808, 132);
    ctx.fillStyle = f.up ? skin.up : skin.down;
    studioFit(ctx, f.hero, 806, 212, 64, 360, (s) => `700 ${s}px ${STUDIO_MONO}`);
    [['win_rate', f.win], ['profit_factor', f.pf], ['trades', f.count], ['best_day', f.bestDay]].forEach(([l, v], i) => {
      const yy = 520 + i * 40;
      ctx.font = `400 21px ${STUDIO_MONO}`;
      ctx.fillStyle = '#80838D';
      ctx.fillText(l, 808, yy);
      ctx.fillStyle = '#E8E9EC';
      ctx.textAlign = 'right';
      ctx.fillText(v, W - 34, yy);
      ctx.textAlign = 'left';
    });
  },

  // a snapshot pinned beside the trade: your picture (or the equity line), the trade's numbers
  snapshot(ctx, W, H, f, skin, trades, picture) {
    ctx.fillStyle = '#17181C';
    ctx.fillRect(0, 0, W, H);
    const t = trades.length === 1 ? trades[0] : [...trades].sort((a, b) => netPnl(b) - netPnl(a))[0];
    ctx.save();
    ctx.translate(400, 345);
    ctx.rotate(-0.035);
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = '#F4F2EA';
    ctx.fillRect(-330, -235, 660, 470);
    ctx.shadowColor = 'transparent';
    const px = -305, py = -212, pw = 610, ph = 340;
    ctx.fillStyle = '#E7E8EC';
    ctx.fillRect(px, py, pw, ph);
    const img = picture && picture !== SEE_THROUGH && (picture.videoWidth || picture.width) ? picture : null;
    if (img) {
      const sw = img.videoWidth || img.width, sh = img.videoHeight || img.height, s = Math.max(pw / sw, ph / sh);
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, pw, ph);
      ctx.clip();
      ctx.drawImage(img, px + (pw - sw * s) / 2, py + (ph - sh * s) / 2, sw * s, sh * s);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#D3D5DB';
      ctx.lineWidth = 1.5;
      for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(px, py + (ph / 6) * i); ctx.lineTo(px + pw, py + (ph / 6) * i); ctx.stroke(); }
      studioEquity(ctx, f.days, px + 20, py + 40, pw - 40, ph - 80, (f.tint.deep || '#6D3FE0'), null, f.k);
    }
    ctx.font = `600 40px ${STUDIO_HAND}`;
    ctx.fillStyle = '#1C1C22';
    const words = t ? `${t.symbol || 'The trade'}${t.setup ? `, ${String(t.setup).split(',')[0].trim()}` : t.grade ? `, the ${t.grade} setup` : ''}` : 'The month';
    ctx.fillText(words, px + 8, py + ph + 78);
    const end = px + 8 + ctx.measureText(words).width + 14;
    ctx.fillStyle = (f.tint.bright || '#9C7BFF');
    ctx.fillText('✓', end, py + ph + 78);
    ctx.restore();
    const L = 790, R = W - 56;
    drawWordmark(ctx, L, 180, 40, '#FFFFFF', (f.tint.bright || '#A88BFF'));
    studioLabel(ctx, trades.length === 1 ? 'This trade' : 'Best trade', L + 2, 240, '#C9CBD3', 18, 4);
    const p = t ? netPnl(t) : 0, r = t ? rMultiple(t) : null;
    ctx.fillStyle = p >= 0 ? skin.up : skin.down;
    studioFit(ctx, f.money ? f.signed(p * f.k) : f.signedR(r === null ? null : r * f.k), L - 4, 330, 100, R - L, (s) => `800 ${s}px ${SANS}`);
    if (t) {
      ctx.font = `600 28px ${SANS}`;
      ctx.fillStyle = '#FFFFFF';
      const sym = `${t.symbol} · `;
      ctx.fillText(sym, L, 380);
      let x = L + ctx.measureText(sym).width;
      ctx.font = `700 32px ${STUDIO_SERIF}`;
      ctx.fillText(String(t.direction || ''), x, 380);
      x += ctx.measureText(String(t.direction || '')).width;
      ctx.font = `600 28px ${SANS}`;
      if (r !== null) ctx.fillText(` · ${f.signedR(r)}`, x, 380);
      const held = Number.isFinite(t.duration) && t.duration > 0 ? (t.duration >= 3600 ? `${(t.duration / 3600).toFixed(1)} h` : `${Math.max(1, Math.round(t.duration / 60))} min`) : '—';
      [['Entry', t.entry], ['Exit', t.exit], ['Held', held], ['Grade', t.grade || '—']].forEach(([l, v], i) => {
        const yy = 450 + i * 42;
        ctx.font = `500 24px ${SANS}`;
        ctx.fillStyle = '#C9CBD3';
        ctx.fillText(l, L, yy);
        ctx.textAlign = 'right';
        ctx.fillStyle = l === 'Grade' ? (f.tint.bright || '#A88BFF') : '#FFFFFF';
        ctx.fillText(typeof v === 'number' ? v.toLocaleString('en-US', { maximumFractionDigits: 2 }) : String(v === undefined || v === null || v === '' ? '—' : v), R, yy);
        ctx.textAlign = 'left';
      });
    }
  },

  // a certificate on cream with a purple seal
  seal(ctx, W, H, f) {
    ctx.fillStyle = '#1A1714';
    ctx.fillRect(0, 0, W, H);
    studioRound(ctx, 34, 34, W - 68, H - 68, 18);
    ctx.fillStyle = '#F0ECE3';
    ctx.fill();
    studioRound(ctx, 48, 48, W - 96, H - 96, 12);
    ctx.strokeStyle = '#CFC6B4';
    ctx.lineWidth = 2;
    ctx.stroke();
    studioLabel(ctx, `Vision · ${f.monthLabel}`, 106, 238, '#6B5B45', 20, 6);
    const parts = f.up ? ['A month of ', 'patient', ' trading'] : ['A month of ', 'honest', ' trading'];
    let x = 106;
    parts.forEach((p, i) => {
      ctx.font = i === 1 ? `700 62px ${STUDIO_SERIF}` : `600 56px ${STUDIO_SERIF}`;
      ctx.fillStyle = i === 1 ? (f.tint.deep || '#6633DD') : '#1E1B17';
      ctx.fillText(p, x, 318);
      x += ctx.measureText(p).width;
    });
    ctx.fillStyle = f.up ? '#2F6B45' : '#A23B32';
    studioFit(ctx, f.hero, 100, 482, 156, 580, (s) => `600 ${s}px ${STUDIO_SERIF}`);
    ctx.font = `500 26px ${SANS}`;
    ctx.fillStyle = '#4A4238';
    ctx.fillText(`${f.win} won      PF ${f.pf}      ${f.count} trades`, 106, 548);
    const cx = 950, cy = 345;
    ctx.beginPath(); ctx.arc(cx, cy, 166, 0, Math.PI * 2); ctx.strokeStyle = (f.tint.deep || '#6633DD'); ctx.lineWidth = 4; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, 152, 0, Math.PI * 2); ctx.fillStyle = (f.tint.deep || '#6633DD'); ctx.fill();
    ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.arc(cx, cy, 120, 0, Math.PI * 2); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.setLineDash([]);
    ctx.textAlign = 'center';
    drawMonogram(ctx, cx, cy - 30, 78, '#FFFFFF', (f.tint.deep || '#6633DD'));
    studioLabel(ctx, 'Journaled', cx, cy + 46, '#FFFFFF', 19, 4, 'center');
    ctx.textAlign = 'center';
    ctx.font = `700 34px ${STUDIO_SERIF}`;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('every trade', cx, cy + 92);
    ctx.textAlign = 'left';
  },

  // a Swiss grid: black rules on white, the number huge, a purple dot
  // Neo: a flat spec-sheet poster. The month in the drawn lettering as a small wordmark, one big number, the equity
  // line in its own box over a zero rule, a strip of the month's days (up / down) and the stats in a ruled table.
  // No glow, no glass: grain and hairlines only. Graphite is the dark sheet; Volt the grey case in purple and volt.
  neo(ctx, W, H, f) {
    const P = neoCardPalette(), ink = P.ink, M = 64;
    if (!P.volt) { neoGraphiteCard(ctx, W, H, f, P); return; }
    const upC = P.volt ? NEO_PURPLE : NEO_GRAPHITE_PNL.dark[0];
    const downC = P.volt ? '#B0263F' : NEO_GRAPHITE_PNL.dark[1];
    const rule = P.volt ? 'rgba(42,20,96,0.22)' : 'rgba(214,236,240,0.14)';
    const mark = P.volt ? NEO_VOLT : P.acc;
    const ground = ctx.createLinearGradient(0, 0, 0, H);
    ground.addColorStop(0, P.volt ? '#D6D7DA' : '#13171A');
    ground.addColorStop(1, P.volt ? '#C4C5C9' : '#0A0C0E');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 0, W, H);
    const hair = (x, y, w, h) => { ctx.fillStyle = rule; ctx.fillRect(x, y, w, h); };

    // the masthead: the month as the wordmark, the year and whose numbers on the right, a rule under them
    neoDrawText(ctx, f.monthName.toLowerCase(), M, 104, 24, ink, { glow: 'transparent', blur: 0, stroke: 2.6 });
    studioLabel(ctx, `${f.month.y}  /  ${f.title}`, W - M, 100, P.label, 15, 4, 'right');
    hair(M, 132, W - 2 * M, 2);

    // the number: a square of the accent before its caption, then the figure in the profit or loss colour
    ctx.fillStyle = mark;
    ctx.fillRect(M, 183, 12, 12);
    if (P.volt) { ctx.strokeStyle = NEO_PURPLE; ctx.lineWidth = 1.5; ctx.strokeRect(M + 0.75, 183.75, 10.5, 10.5); }
    studioLabel(ctx, f.money ? 'Net P&L' : 'Net R', M + 26, 195, P.label, 15, 5);
    ctx.letterSpacing = '-5px';
    ctx.fillStyle = f.up ? upC : downC;
    studioFit(ctx, f.hero, M - 6, 338, 156, 600, (z) => `800 ${z}px ${SANS}`);
    ctx.letterSpacing = '0px';
    ctx.font = `500 22px ${SANS}`;
    ctx.fillStyle = P.label;
    ctx.fillText(`${f.count} trades  ·  ${f.days.length} days`, M, 386);

    // the equity line in its box, over a dashed zero rule, with a ringed dot where it ends
    const cx = 716, cy = 180, cw = W - M - cx, ch = 206;
    const pts = [0, ...f.days.map((d) => d.cum)];
    const lo = Math.min(0, ...pts), hi = Math.max(0, ...pts), span = hi - lo || 1;
    const at = (i) => [cx + (i / Math.max(1, pts.length - 1)) * cw, cy + ch - ((pts[i] - lo) / span) * ch];
    const zeroY = cy + ch - ((0 - lo) / span) * ch;
    ctx.save();
    ctx.setLineDash([4, 6]);
    ctx.strokeStyle = rule;
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx, zeroY); ctx.lineTo(cx + cw, zeroY); ctx.stroke();
    ctx.restore();
    studioLabel(ctx, 'Equity', cx, cy - 16, P.label, 13, 4);
    const n = Math.max(2, Math.ceil(pts.length * f.k));
    if (pts.length > 1) {
      const lineC = P.volt ? NEO_PURPLE : f.up ? upC : downC;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(...at(0));
      for (let i = 1; i < n; i++) ctx.lineTo(...at(i));
      ctx.lineTo(at(n - 1)[0], zeroY);
      ctx.lineTo(cx, zeroY);
      ctx.closePath();
      const g = ctx.createLinearGradient(0, cy, 0, cy + ch);
      g.addColorStop(0, studioAlpha(P.volt ? '#D6F21E' : lineC, P.volt ? 0.75 : 0.22));
      g.addColorStop(1, studioAlpha(P.volt ? '#D6F21E' : lineC, 0));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(...at(0));
      for (let i = 1; i < n; i++) ctx.lineTo(...at(i));
      ctx.strokeStyle = lineC;
      ctx.lineWidth = 4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
      const [ex, ey] = at(n - 1);
      ctx.beginPath(); ctx.arc(ex, ey, 11, 0, Math.PI * 2); ctx.fillStyle = P.volt ? '#D6D7DA' : '#101316'; ctx.fill();
      ctx.lineWidth = 3; ctx.stroke();
      ctx.beginPath(); ctx.arc(ex, ey, 4.5, 0, Math.PI * 2); ctx.fillStyle = lineC; ctx.fill();
      ctx.restore();
    }

    // the month's days, one tile each: up, down or flat
    const days = f.days, dy = 432, gap = 6;
    const tw = Math.min(46, (W - 2 * M - 150 - gap * Math.max(0, days.length - 1)) / Math.max(1, days.length));
    studioLabel(ctx, 'Days', M, dy + 17, P.label, 13, 4);
    days.slice(0, Math.ceil(days.length * f.k)).forEach((d, i) => {
      ctx.beginPath();
      ctx.roundRect(M + 150 + i * (tw + gap), dy, tw, 22, 5);
      ctx.fillStyle = d.pnl > 0 ? (P.volt ? NEO_VOLT : upC) : d.pnl < 0 ? (P.volt ? NEO_PURPLE : downC) : rule;
      ctx.fill();
      if (P.volt && d.pnl > 0) { ctx.strokeStyle = 'rgba(42,20,96,0.35)'; ctx.lineWidth = 1.5; ctx.stroke(); }
    });

    // the stats as a ruled table: four columns between hairlines
    const ty = 492, cols = [['Win rate', f.win], ['Profit factor', f.pf], ['Best day', f.bestDay], ['Trades', f.count]];
    const colW = (W - 2 * M) / cols.length;
    hair(M, ty, W - 2 * M, 2);
    hair(M, H - M, W - 2 * M, 2);
    cols.forEach(([l, v], i) => {
      const x = M + i * colW;
      if (i) hair(x, ty + 2, 2, H - M - ty - 2);
      studioLabel(ctx, l, x + (i ? 24 : 0), ty + 40, P.label, 13, 4);
      ctx.fillStyle = ink;
      studioFit(ctx, v, x + (i ? 22 : -2), ty + 98, 46, colW - 40, (z) => `700 ${z}px ${SANS}`);
    });
    neoDrawGrain(ctx, 0, 0, W, H, P.grain);
  },

  // brushed aluminium, a card on a table, the type stamped in (brushedCard)
  brushed(ctx, W, H, f) { brushedCard(ctx, W, H, f); },

  swiss(ctx, W, H, f) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#111111';
    const rule = (x, y, w, h) => ctx.fillRect(x, y, w, h);
    rule(0, 150, W, 2);
    rule(0, 520, W, 2);
    rule(720, 0, 2, 150);
    rule(960, 0, 2, 150);
    [300, 600, 900].forEach((x) => rule(x, 520, 2, H - 520));
    drawWordmark(ctx, 58, 100, 42, '#111111', (f.tint.deep || '#6633DD'));
    const two = (text, x) => {
      const words = String(text).split(' ');
      const a = words.length > 1 ? words.slice(0, -1).join(' ') : words[0], b = words.length > 1 ? words[words.length - 1] : '';
      ctx.font = `700 24px ${SANS}`;
      ctx.fillStyle = '#111111';
      ctx.fillText(a, x, 72);
      if (b) ctx.fillText(b, x, 102);
    };
    two(`${f.monthName} ${f.month.y}`, 752);
    two(f.title, 992);
    ctx.fillStyle = '#111111';
    studioFit(ctx, f.bare, 54, 445, 230, 900, (s) => `900 ${s}px ${SANS}`);
    ctx.beginPath();
    ctx.arc(1084, 340, 64, 0, Math.PI * 2);
    ctx.fillStyle = f.up ? (f.tint.deep || '#6633DD') : '#D23B3B';
    ctx.fill();
    [[f.money ? 'Net P&L' : 'Net R', f.money ? 'US dollars' : 'In R'], ['Win rate', f.win], ['Profit factor', f.pf], ['Trades', f.count]].forEach(([l, v], i) => {
      const x = 40 + i * 300;
      ctx.font = `700 22px ${SANS}`;
      ctx.fillStyle = '#111111';
      ctx.fillText(l, x, 572);
      ctx.font = i === 0 ? `500 28px ${SANS}` : `800 50px ${SANS}`;
      ctx.fillText(v, x, 640);
    });
  },
};

/** Draws a studio design (skin.layout = 'studio:<name>') on ctx. */
function drawStudioCard(ctx, skin, trades, title, period, mode, picture, prog) {
  const name = String(skin.layout).slice(7);
  const draw = FLEX_STUDIO[name];
  if (!draw) return false;
  const f = studioFacts(trades, title, period, mode, prog);
  f.tint = studioTint(STUDIO_TINT());
  ctx.save();
  ctx.clearRect(0, 0, CARD_W, CARD_H);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.letterSpacing = '0px';
  draw(ctx, CARD_W, CARD_H, f, skin, trades, picture);
  ctx.restore();
  return true;
}
