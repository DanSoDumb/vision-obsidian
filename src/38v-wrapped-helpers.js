// ---------- Vision Wrapped: the pure parts (which month, its days, the story cards, the seen key, the poster). ----------
const wrSay = (en, vi) => (LANG === 'vi' ? vi : en);
/** The colour fields an on-screen card takes in turn: [background, text, ambient glow, accent]. Every pair reads at 4.5:1 or more. */
const WRAPPED_FIELDS = [
  ['#0b0d12', '#f4f1ea', 'rgba(90,212,154,0.22)', '#5ad49a'],
  ['#f4f1ea', '#0b0d12', 'rgba(29,42,138,0.12)', '#1d2a8a'],
  ['#1d2a8a', '#f4f1ea', 'rgba(130,170,255,0.26)', '#9cc0ff'],
  ['#cfe3d4', '#0b0d12', 'rgba(14,138,82,0.18)', '#0e8a52'],
];
const WRAPPED_NAME = 'Vision Wrapped';
const wrLocale = () => (LANG === 'vi' ? 'vi-VN' : 'en-US');


/** Today's date on the clock the trades' dates use. A trade's date is the wall-clock date as written in its file (or, for a
 *  hand-entered trade, this computer's date); when Import keeps trades in a zone ("Keep the trades in"), their dates are in
 *  that zone. So today is read in that zone when one is set, else on this computer's clock. */
function wrappedToday(zone, now = new Date()) {
  if (!zone) return isoDay(now);
  const ms = now.getTime();
  return new Date(ms + zoneOffsetMinutes(zone, ms) * 60000).toISOString().slice(0, 10);
}

/** The month ('YYYY-MM') before the one `day` is in. */
function wrappedPrevMonth(day) {
  const d = new Date(`${String(day).slice(0, 7)}-01T12:00:00`);
  d.setMonth(d.getMonth() - 1);
  return isoDay(d).slice(0, 7);
}

/** Every month ('YYYY-MM', newest first) that has counted trades, for month-to-month navigation in Wrapped. */
function wrappedMonths(trades) {
  const out = new Set();
  for (const t of trades || []) if (t && t.date && isCounted(t)) out.add(String(t.date).slice(0, 7));
  return [...out].sort().reverse();
}

/** The month Wrapped shows on `day`: the latest finished month with trades; with none, this month so far if it has trades; else ''. */
function wrappedLatestMonth(trades, day) {
  const now = String(day).slice(0, 7), months = wrappedMonths(trades);
  return months.find((m) => m < now) || (months.includes(now) ? now : '');
}

/** "December 2026" (localised); when `day` falls in that month it is still running, so "· so far" follows. */
function wrappedMonthLabel(key, day = '') {
  const name = new Date(`${key}-15T12:00:00`).toLocaleDateString(wrLocale(), { month: 'long', year: 'numeric' });
  return String(day).slice(0, 7) === key ? `${name} · ${wrSay('so far', 'đến nay')}` : name;
}

/** The seen key of a month (the plugin keeps the newest one it has opened in settings.wrappedSeen). */
const wrappedSeenKey = (month) => `vision-wrap-seen-${month}`;

/** The month ('YYYY-MM') a stored seen key names. An old week key ("…-2026-W50", "…-2026-12-07") names no month: '' (unseen). */
function wrappedSeenMonth(stored) {
  const m = /^vision-wrap-seen-(\d{4}-\d{2})$/.exec(String(stored || ''));
  return m ? m[1] : '';
}

/** One scrambled frame of a number: digits settle left to right as t goes 0..1, other characters stay. */
function wrappedFrame(real, t, rand = Math.random) {
  const text = String(real);
  const total = [...text].filter((c) => /\d/.test(c)).length;
  let seen = 0;
  return Array.from(text, (c) => {
    if (!/\d/.test(c)) return c;
    return t >= ++seen / total ? c : String(Math.floor(rand() * 10));
  }).join('');
}

/** The running total after each trade, from 0, as an SVG path (high values up) with its points. */
function wrappedPath(trades, W = 1000, H = 240, P = 14) {
  let sum = 0;
  const pts = [0, ...[...trades].sort(byTime).map((t) => (sum += netPnl(t)))];
  const lo = Math.min(...pts), hi = Math.max(...pts), span = hi - lo || 1;
  const xy = pts.map((v, i) => [P + (i / Math.max(1, pts.length - 1)) * (W - 2 * P), P + (1 - (v - lo) / span) * (H - 2 * P)]);
  return { points: pts, xy, d: xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' '), zero: P + (1 - (0 - lo) / span) * (H - 2 * P) };
}

const wrappedWeekday = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'long' });

/** The counted trades of one month ('YYYY-MM'). */
function wrappedTrades(trades, month) {
  return trades.filter((t) => t && t.date && isCounted(t) && String(t.date).slice(0, 7) === month);
}

/** Each trading day of the month, oldest first: { date, name, net, count, wins, losses, trades }. */
function wrappedDays(monthTrades) {
  const by = new Map();
  for (const t of monthTrades) by.set(t.date, [...(by.get(t.date) || []), t]);
  return [...by.keys()].sort().map((date) => {
    const list = by.get(date);
    const nets = list.map(netPnl);
    return { date, name: wrappedWeekday(date), net: nets.reduce((a, b) => a + b, 0), count: list.length, wins: nets.filter((n) => n > 0).length, losses: nets.filter((n) => n < 0).length, trades: list };
  });
}

/** Honest trading persona derived from the month's real stats, discipline rules, and trade rhythm. */
function wrappedArchetype(month, stats, rules, days) {
  const avgPerDay = days.length ? month.length / days.length : month.length;
  const bestNet = month.reduce((m, t) => Math.max(m, netPnl(t)), 0);
  const grossWin = month.filter((t) => netPnl(t) > 0).reduce((s, t) => s + netPnl(t), 0);
  if (avgPerDay <= 2.2 && (stats.winRate >= 60 || (stats.profitFactor && stats.profitFactor >= 2))) {
    return { name: wrSay('The Sniper', 'Xạ Thủ'), italic: wrSay('Sniper', 'Xạ Thủ'), line: wrSay('Selective entries, clean follow-through, zero wasted risk.', 'Chọn lọc điểm vào chuẩn xác, không lãng phí rủi ro.') };
  }
  if (rules && rules.pct !== null && rules.pct >= 90) {
    return { name: wrSay('The Disciplined', 'Người Kỷ Luật'), italic: wrSay('Disciplined', 'Kỷ Luật'), line: wrSay('Your process held the wheel from the first day to the last.', 'Quy trình của bạn được giữ vững từ ngày đầu đến ngày cuối tháng.') };
  }
  if (days.length >= 8 && month.length >= 16 && stats.net > 0) {
    return { name: wrSay('The Builder', 'Người Bền Bỉ'), italic: wrSay('Builder', 'Bền Bỉ'), line: wrSay('Steady daily reps stacked into a green month.', 'Nhịp giao dịch đều đặn tạo nên tháng có lãi.') };
  }
  if (grossWin > 0 && bestNet / grossWin >= 0.5 && stats.net > 0) {
    return { name: wrSay('The Closer', 'Người Chốt Hạ'), italic: wrSay('Closer', 'Chốt Hạ'), line: wrSay('You let one A+ winner pay for the whole month.', 'Để một lệnh thắng xuất sắc gánh toàn bộ tháng.') };
  }
  return { name: wrSay('The Steady Hand', 'Vững Tay Lái'), italic: wrSay('Steady', 'Vững Vàng'), line: wrSay('Measured risk and clarity heading into next month.', 'Giữ vững kiểm soát rủi ro, sẵn sàng cho tháng mới.') };
}

/** Rich Spotify-Wrapped-style story slides for one month ('YYYY-MM'): Intro, Weekly Rhythm Bars, Signature Setup/Symbol,
 *  Trading Persona, Discipline/Win Rate, and a Shareable Finale Bento Card. `opts.today` marks a month still running. */
function wrappedStory(allTrades, monthKey, cash = money, opts = {}) {
  const month = wrappedTrades(allTrades, monthKey);
  if (!month.length) return { cards: [], count: 0, net: 0, meta: null };
  const days = wrappedDays(month);
  const s = computeStats(month);
  const rules = rulesKeptStats(month, undefined);
  const n = (k) => `${k} ${wrSay(k === 1 ? 'trade' : 'trades', 'lệnh')}`;
  const short = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(wrLocale(), { month: 'short', day: 'numeric' });
  const span = wrappedMonthLabel(monthKey, opts.today);
  const first = new Date(`${monthKey}-01T12:00:00`);
  const tag = first.toLocaleDateString(wrLocale(), { month: 'short' });
  const dim = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const rText = (r) => rLabel(r, 2);
  const rOf = (list) => { const rs = list.map(rMultiple).filter((r) => r !== null && Number.isFinite(r)); return rs.length ? rs.reduce((a, b) => a + b, 0) : null; };
  const sumR = rOf(month);
  const bestDay = days.reduce((a, b) => (b.net > a.net ? b : a));
  const bestTrade = month.reduce((a, b) => (netPnl(b) > netPnl(a) ? b : a), month[0]);

  // Top setup or top symbol (and the ranked lists the Ranking poster prints)
  const setupMap = new Map();
  const symMap = new Map();
  const bump = (map, name, t, net) => {
    const cur = map.get(name) || { name, count: 0, wins: 0, net: 0, list: [] };
    cur.count += 1; cur.net += net; cur.list.push(t); if (net > 0) cur.wins += 1;
    map.set(name, cur);
  };
  for (const t of month) {
    const net = netPnl(t);
    for (const raw of t.setups || []) { const k = String(raw || '').trim(); if (k) bump(setupMap, k, t, net); }
    const sym = String(t.symbol || '').trim().toUpperCase();
    if (sym) bump(symMap, sym, t, net);
  }
  const byUse = (a, b) => b.count - a.count || b.net - a.net;
  const topSetup = [...setupMap.values()].sort(byUse)[0] || null;
  const topSymbol = [...symMap.values()].sort(byUse)[0] || null;
  const val = (net, list) => { const r = opts.useR ? rOf(list) : null; return r !== null ? rText(r) : cash(net); }; // Hide P&L: R, never an amount
  const rankMap = setupMap.size ? setupMap : symMap;
  const rank = {
    label: setupMap.size ? wrSay('Top setups', 'Setup hàng đầu') : wrSay('Top symbols', 'Mã hàng đầu'),
    rows: [...rankMap.values()].sort((a, b) => b.net - a.net).slice(0, 4).map((g) => [g.name, val(g.net, g.list)]),
    dayLabel: wrSay('Best days', 'Ngày tốt nhất'),
    days: [...days].sort((a, b) => b.net - a.net).slice(0, 3).map((d) => [short(d.date), val(d.net, d.trades)]),
  };

  // Mistakes summary
  const misMap = new Map();
  for (const t of month) for (const m of t.mistakes || []) if (String(m).trim()) misMap.set(String(m).trim(), (misMap.get(String(m).trim()) || 0) + 1);
  const topMistake = [...misMap.entries()].sort((a, b) => b[1] - a[1])[0] || null;

  const archetype = wrappedArchetype(month, s, rules, days);
  const pfStr = s.profitFactor !== null && Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '—';
  const greenDays = days.filter((d) => d.net > 0).length;

  const cards = [];
  // 1. Intro cover
  cards.push({
    kind: 'intro',
    kicker: `${WRAPPED_NAME} · ${tag}`,
    value: span,
    ghost: tag,
    headline: wrSay('Your month, wrapped', 'Tháng giao dịch của bạn'),
    italic: wrSay('wrapped', 'của bạn'),
    sub: wrSay(`${n(month.length)} across ${days.length} ${days.length === 1 ? 'session day' : 'session days'}.`, `${n(month.length)} trong ${days.length} ngày giao dịch.`),
    bento: [
      [wrSay('Trades', 'Số lệnh'), String(month.length)],
      [wrSay('Green days', 'Ngày xanh'), `${greenDays}/${days.length}`],
      [wrSay('Win rate', 'Tỉ lệ thắng'), `${Math.round(s.winRate)}%`],
    ],
    trades: month,
  });

  // 2. The nine picture cards (38x): one fact each, drawn from the month's own trades
  const weeks = [];
  for (let from = 1; from <= dim; from += 7) {
    const list = month.filter((t) => Number(String(t.date).slice(8, 10)) >= from && Number(String(t.date).slice(8, 10)) < from + 7);
    if (list.length) weeks.push({ no: weeks.length + 1, trades: list, net: list.reduce((a, t) => a + netPnl(t), 0) });
  }
  cards.push(...wrappedArtCards({ month, days, blocks: weeks, monthName: first.toLocaleDateString(wrLocale(), { month: 'long' }), val, short, hidden: !!opts.useR }));

  // 3. Signature setup or top symbol
  if (topSetup) {
    cards.push({
      kind: 'setup',
      kicker: wrSay('Signature setup', 'Setup chủ lực'),
      value: wrSay(`${Math.round((topSetup.wins / topSetup.count) * 100)}% WR`, `${Math.round((topSetup.wins / topSetup.count) * 100)}% thắng`),
      ghost: `×${topSetup.count}`,
      headline: topSetup.name,
      sub: wrSay(`${n(topSetup.count)} · ${cash(topSetup.net)} net on this setup.`, `${n(topSetup.count)} · ròng ${cash(topSetup.net)} với setup này.`),
      bento: [
        [wrSay('Taken', 'Số lần'), String(topSetup.count)],
        [wrSay('Won', 'Thắng'), String(topSetup.wins)],
        [wrSay('Net', 'Ròng'), cash(topSetup.net), true],
      ],
      trades: [],
    });
  } else if (topSymbol) {
    cards.push({
      kind: 'setup',
      kicker: wrSay('Main instrument', 'Mã giao dịch chính'),
      value: `${topSymbol.count}×`,
      ghost: topSymbol.name,
      headline: topSymbol.name,
      sub: wrSay(`${Math.round((topSymbol.wins / topSymbol.count) * 100)}% win rate · ${cash(topSymbol.net)} net.`, `Tỉ lệ thắng ${Math.round((topSymbol.wins / topSymbol.count) * 100)}% · ròng ${cash(topSymbol.net)}.`),
      trades: [],
    });
  }

  const btNet = cash(netPnl(bestTrade));

  // 5. Trading Persona (Spotify Wrapped Personality)
  cards.push({
    kind: 'persona',
    kicker: wrSay('Trading archetype', 'Chân dung tháng'),
    value: archetype.name,
    ghost: pfStr !== '—' ? pfStr : `${Math.round(s.winRate)}%`,
    headline: wrSay('Your style this month', 'Phong cách tháng này'), // the archetype is the big word already; not said twice
    italic: archetype.italic,
    sub: archetype.line,
    bento: [
      [wrSay('Win rate', 'Tỉ lệ thắng'), `${Math.round(s.winRate)}%`],
      [wrSay('Profit factor', 'Hệ số lợi nhuận'), pfStr],
      [sumR !== null ? wrSay('Net R', 'Tổng R') : wrSay('Best trade', 'Lệnh tốt nhất'), sumR !== null ? rText(sumR) : btNet, sumR === null],
    ],
    trades: [],
  });

  // 6. Discipline / Win rate
  if (rules.pct !== null) {
    cards.push({
      kind: 'rules',
      kicker: wrSay('Discipline', 'Kỷ luật'),
      value: `${rules.pct}%`,
      ghost: `${rules.pct}%`,
      headline: wrSay('Rules kept', 'Giữ quy tắc'),
      sub: topMistake
        ? wrSay(`${rules.kept}/${rules.total} rules kept · Watch out for ${topMistake[0]} (×${topMistake[1]}).`, `Giữ ${rules.kept}/${rules.total} quy tắc · Chú ý lỗi ${topMistake[0]} (×${topMistake[1]}).`)
        : wrSay(`${rules.kept}/${rules.total} rules kept · Zero logged mistakes.`, `Giữ ${rules.kept}/${rules.total} quy tắc · Không ghi nhận lỗi nào.`),
      trades: [],
    });
  } else {
    cards.push({
      kind: 'rate',
      kicker: wrSay('Execution', 'Thực thi'),
      value: `${Math.round(s.winRate)}%`,
      ghost: `${s.wins}W`,
      headline: wrSay('Win rate', 'Tỉ lệ thắng'),
      sub: wrSay(`${s.wins} won, ${s.losses} lost · Profit factor ${pfStr}.`, `${s.wins} thắng, ${s.losses} thua · Hệ số lợi nhuận ${pfStr}.`),
      trades: [],
    });
  }

  // 7. Shareable Finale Bento Card
  const endVal = opts.useR && sumR !== null ? rText(sumR) : cash(s.net);
  const meta = {
    monthKey,
    label: span,
    tag,
    netText: endVal,
    money: !opts.useR,
    count: month.length,
    daysCount: days.length,
    winRate: `${Math.round(s.winRate)}%`,
    bestDay: `${bestDay.name} · ${cash(bestDay.net)}`,
    archetype: archetype.name,
    highlight: topSetup ? topSetup.name : (rules.pct !== null ? `${rules.pct}% ${wrSay('rules', 'quy tắc')}` : `${pfStr} PF`),
    highlightLabel: topSetup ? wrSay('Top setup', 'Setup chính') : (rules.pct !== null ? wrSay('Rules kept', 'Kỷ luật') : wrSay('Profit factor', 'Hệ số LN')),
    trades: month,
    points: wrappedPath(month).points,
    dim,
    firstDow: (first.getDay() + 6) % 7, // Monday = 0
    dayNets: days.map((d) => ({ d: Number(d.date.slice(8)), net: d.net })),
    rank,
  };
  cards.push({
    kind: 'end',
    kicker: wrSay('That was your month', 'Tổng kết tháng'),
    value: endVal,
    money: true,
    ghost: tag,
    headline: wrSay('Month wrapped', 'Khép lại tháng'),
    sub: wrSay(`${archetype.name} · ${n(month.length)}, ${Math.round(s.winRate)}% win rate.`, `${archetype.name} · ${n(month.length)}, tỉ lệ thắng ${Math.round(s.winRate)}%.`),
    bento: [
      [wrSay('Trades', 'Số lệnh'), String(month.length)],
      [wrSay('Win rate', 'Tỉ lệ thắng'), `${Math.round(s.winRate)}%`],
      [meta.highlightLabel, meta.highlight],
      [wrSay('Best day', 'Ngày tốt nhất'), cash(bestDay.net), true],
    ],
    trades: month,
    meta,
  });

  cards.forEach((c, i) => { [c.bg, c.fg, c.glow, c.accent] = WRAPPED_FIELDS[i % WRAPPED_FIELDS.length]; });
  return { cards, count: month.length, net: s.net, meta };
}

/** The poster palettes: [id, label, background, text, accent, glow]. Text on background reads at 4.5:1 or more, accent at 3:1. */
const WRAPPED_POSTER_PALETTES = [
  ['night', 'Night', '#0b0d12', '#f4f1ea', '#5ad49a', 'rgba(90,212,154,0.24)'],
  ['cream', 'Cream', '#f4f1ea', '#0b0d12', '#1d2a8a', 'rgba(29,42,138,0.14)'],
  ['cobalt', 'Cobalt', '#1d2a8a', '#f4f1ea', '#ffd166', 'rgba(130,170,255,0.30)'],
  ['sage', 'Sage', '#cfe3d4', '#0b0d12', '#0e6a40', 'rgba(14,138,82,0.20)'],
  ['ember', 'Ember', '#1a0b08', '#fbeee6', '#ff7a45', 'rgba(255,122,69,0.26)'],
  ['violet', 'Violet', '#1b1030', '#f3ecff', '#c39bff', 'rgba(195,155,255,0.28)'],
  ['ocean', 'Ocean', '#06222b', '#e6f7fa', '#3ed6d0', 'rgba(62,214,208,0.24)'],
  ['rose', 'Rose', '#f6dcdc', '#3a0f1a', '#b01f43', 'rgba(196,38,77,0.18)'],
  ['citron', 'Citron', '#e9f04a', '#101108', '#3b4a00', 'rgba(255,255,255,0.40)'],
];

/** The poster compositions, the type treatments (face, weights, case; only faces the plugin bundles) and the decorations. */
const WRAPPED_VARIANTS = ['numeral', 'calendar', 'curve', 'ranking'];
const WR_INTER = "'TJ Inter', 'TJ Inter Tight', system-ui, sans-serif";
const WRAPPED_TYPES = [
  { id: 'tight', face: () => VC_SANS, head: 800, val: 300, upper: true },
  { id: 'mono', face: () => VC_MONO, head: 600, val: 500, upper: true },
  { id: 'inter', face: () => WR_INTER, head: 900, val: 200, upper: false },
  { id: 'soft', face: () => VC_SANS, head: 500, val: 700, upper: false },
];
const WRAPPED_DECOR = ['rings', 'grain', 'stripes', 'blobs', 'none'];

/** A small stable hash (FNV-1a with a final mix) of a string: the same text always gives the same number. */
function wrappedHash(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
  return h >>> 0;
}

/** One person's look for a month: palette, layout, type and decoration, each picked on its own from hash(seed, month, shuffle).
 *  The same seed and month always give the same look; another seed or month usually gives another. `shuffle` is the dialog's offset. */
function wrappedLook(seed, monthKey, shuffle = 0) {
  const base = `${seed || ''}|${monthKey || ''}|${Number(shuffle) || 0}`;
  const pick = (salt, n) => wrappedHash(`${base}|${salt}`) % n;
  return {
    palette: WRAPPED_POSTER_PALETTES[pick('palette', WRAPPED_POSTER_PALETTES.length)][0],
    variant: WRAPPED_VARIANTS[pick('layout', WRAPPED_VARIANTS.length)],
    type: pick('type', WRAPPED_TYPES.length),
    decor: WRAPPED_DECOR[pick('decor', WRAPPED_DECOR.length)],
  };
}

/** The person's seed: a random string made once and kept in the settings (never a name or an email). */
function wrappedSeed(plugin) {
  const st = plugin && plugin.settings;
  if (!st) return '';
  if (!st.wrappedSeed) {
    st.wrappedSeed = Array.from({ length: 12 }, () => Math.floor(Math.random() * 256).toString(16).padStart(2, '0')).join('');
    if (plugin.saveData) plugin.saveData(st);
  }
  return st.wrappedSeed;
}

/** Paints a poster's decoration under the text: rings, grain, stripes, soft blobs or nothing. Seeded, so it is the same each time. */
function wrappedDecor(ctx, kind, W, H, c) {
  let r = c.seed || 1;
  const rnd = () => ((r = (Math.imul(r, 1664525) + 1013904223) >>> 0) / 4294967296);
  const wash = (x, y, rad, col) => { const g = ctx.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); };
  if (kind === 'rings') {
    wash(W * 0.82, H * 0.18, Math.max(W, H) * 0.6, c.glow);
    ctx.strokeStyle = vcAlpha(c.accent, 0.22); ctx.lineWidth = Math.max(2, W * 0.002);
    for (const k of [0.22, 0.36, 0.52]) { ctx.beginPath(); ctx.arc(W * 0.86, H * 0.18, W * k, 0, Math.PI * 2); ctx.stroke(); }
  } else if (kind === 'grain') {
    ctx.fillStyle = vcAlpha(c.fg, 0.1);
    for (let i = 0; i < 900; i++) ctx.fillRect(rnd() * W, rnd() * H, 2.5, 2.5);
  } else if (kind === 'stripes') {
    ctx.strokeStyle = vcAlpha(c.accent, 0.12); ctx.lineWidth = Math.max(2, W * 0.004);
    for (let x = -H; x < W; x += W * 0.07) { ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x + H, 0); ctx.stroke(); }
  } else if (kind === 'blobs') {
    wash(W * (0.15 + rnd() * 0.3), H * 0.15, W * 0.7, c.glow);
    wash(W * (0.6 + rnd() * 0.3), H * 0.85, W * 0.7, c.glow);
  }
}

/** Renders a poster onto `canvas` for any Wrapped slide (`card`) or the recap (`meta`). Each person's poster is their own: the
 *  look (palette, one of four compositions, type treatment, decoration) comes from wrappedLook(o.seed, month, o.shuffle); the
 *  dialog can override the palette (o.palette) or layout (o.variant). 4:5 Poster (1080x1350) and 9:16 Story (1080x1920). */
function drawWrappedShareCard(canvas, cardOrMeta, o = {}) {
  if (cardOrMeta && cardOrMeta.kind === 'art') return drawWrappedArt(canvas, cardOrMeta, o.meta || {}, o);
  const isMeta = cardOrMeta && !cardOrMeta.kind && cardOrMeta.netText !== undefined;
  const meta = o.meta || (isMeta ? cardOrMeta : {});
  const card = isMeta ? {
    kind: 'end',
    kicker: wrSay('That was your month', 'Tổng kết tháng'),
    value: cardOrMeta.netText,
    headline: wrSay('Month wrapped', 'Khép lại tháng'),
    sub: `${cardOrMeta.archetype} · ${cardOrMeta.count} ${wrSay(cardOrMeta.count === 1 ? 'trade' : 'trades', 'lệnh')}`,
    bento: [
      [wrSay('Win rate', 'Tỉ lệ thắng'), cardOrMeta.winRate],
      [cardOrMeta.highlightLabel, cardOrMeta.highlight],
      [wrSay('Best day', 'Ngày tốt nhất'), cardOrMeta.bestDay],
      [wrSay('Archetype', 'Phong cách'), cardOrMeta.archetype],
    ],
    trades: cardOrMeta.trades || [],
    points: cardOrMeta.points || [],
  } : cardOrMeta;
  const look = wrappedLook(o.seed, meta.monthKey, o.shuffle);
  const variant = WRAPPED_VARIANTS.includes(o.variant) ? o.variant : look.variant;
  const ty = WRAPPED_TYPES[look.type];
  const face = ty.face();
  const cs = (x) => (ty.upper ? String(x).toUpperCase() : String(x));

  const W = o.w || 1080, H = o.h || 1350;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const slide = o.palette === 'slide' && card.bg ? [null, null, card.bg, card.fg, card.accent || card.fg, card.glow || 'rgba(255,255,255,0.12)'] : null;
  const pal = slide || WRAPPED_POSTER_PALETTES.find((x) => x[0] === o.palette) || WRAPPED_POSTER_PALETTES.find((x) => x[0] === look.palette);
  const [, , bg, fg, accent, glow] = pal;
  const softLine = vcAlpha(fg, 0.2);
  const mutedFg = vcAlpha(fg, 0.68);

  const u = Math.min(W, H) / 100;
  const pad = Math.round(u * 7.8);
  const innerW = W - pad * 2;
  const micro = Math.max(18, Math.round(u * 2.05));
  const hair = Math.max(1, Math.round(u * 0.15));

  // 1. The field and its decoration (under everything)
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  wrappedDecor(ctx, look.decor, W, H, { fg, accent, glow, seed: wrappedHash(`${o.seed}|${meta.monthKey}`) });
  if (o.glass) vcGlass(ctx, W, H, readableOn(bg) !== '#ffffff', false);

  // 2. Top colophon & rule
  const topY = pad + micro;
  vcLabel(ctx, `${WRAPPED_NAME} · ${meta.tag || ''}`.replace(/\s·\s$/, ''), pad, topY, micro, mutedFg, 'left', innerW * 0.5);
  vcLabel(ctx, meta.label || '', W - pad, topY, micro, mutedFg, 'right', innerW * 0.46);
  ctx.fillStyle = softLine;
  ctx.fillRect(pad, topY + u * 2.3, innerW, hair);

  // 3. Bottom colophon & hairline spec strip
  const footY = H - pad;
  const handle = o.holder ? `@${String(o.holder).replace(/^@/, '')}` : 'VISION';
  vcLabel(ctx, handle, pad, footY, micro, mutedFg, 'left', innerW * 0.55);
  vcLabel(ctx, meta.label || WRAPPED_NAME, W - pad, footY, micro, mutedFg, 'right', innerW * 0.45);
  const items = Array.isArray(card.bento) ? card.bento.slice(0, 4) : [];
  const specH = items.length ? u * 13.5 : 0;
  const specY = footY - u * 5.2 - specH;
  if (items.length) {
    ctx.fillStyle = softLine;
    ctx.fillRect(pad, specY, innerW, hair);
    const colW = innerW / items.length;
    items.forEach(([lbl, val], idx) => {
      const cx = pad + idx * colW;
      vcLabel(ctx, String(lbl), cx, specY + u * 4.2, Math.max(15, micro * 0.88), mutedFg, 'left', colW - u * 1.6);
      const vs = vcFit(ctx, String(val), (s) => `600 ${s}px ${face}`, Math.round(u * 4.1), colW - u * 1.6);
      ctx.font = `600 ${vs}px ${face}`;
      ctx.fillStyle = fg;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(String(val), cx, specY + u * 10.4, colW - u * 1.6);
    });
  }

  // 4. The stage between the colophons
  const stageTop = topY + u * 6.5;
  const stageBottom = (items.length ? specY : footY - u * 4) - u * 3.5;
  const valStr = String(card.value || '');
  const headText = cs(card.headline || '');
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  vcLabel(ctx, `( ${card.kicker || ''} )`, pad, stageTop + micro, micro, accent, 'left', innerW * 0.7);

  /** The kicker is up; value, headline and two lines of sub under it. Returns the y just below. */
  const header = (valMax) => {
    const valSize = vcFit(ctx, valStr, (s) => `${ty.val} ${s}px ${face}`, valMax, innerW);
    const valY = stageTop + micro + u * 3.6 + valSize * 0.92;
    ctx.font = `${ty.val} ${valSize}px ${face}`; ctx.fillStyle = accent; ctx.fillText(valStr, pad, valY);
    return headSub(valY + u * 6.2, Math.round(u * 5.4));
  };
  /** Bold uppercase headline at `y`, then the sub in up to two lines. Returns the y just below. */
  const headSub = (y, headMax) => {
    const hs = vcFit(ctx, headText, (s) => `${ty.head} ${s}px ${face}`, headMax, innerW);
    ctx.font = `${ty.head} ${hs}px ${face}`; ctx.fillStyle = fg; ctx.fillText(headText, pad, y);
    let at = y + u * 4.5;
    if (card.sub) {
      ctx.font = `400 ${Math.round(u * 2.8)}px ${face}`;
      ctx.fillStyle = mutedFg;
      const lines = typeof quoteCardLines === 'function' ? quoteCardLines(ctx, card.sub, innerW) : [card.sub];
      lines.slice(0, 2).forEach((ln, k) => ctx.fillText(ln, pad, at + k * u * 3.9, innerW));
      at += Math.min(2, lines.length) * u * 3.9;
    }
    return at;
  };

  if (variant === 'numeral') {
    // (a) The value, as big as the poster allows, filling the poster's width without leaving it; the whole value also stands small top right.
    vcLabel(ctx, valStr, W - pad, stageTop + micro, micro, mutedFg, 'right', innerW * 0.34);
    const textTop = stageBottom - u * 14;
    const room = textTop - (stageTop + micro + u * 4) - u * 3;
    ctx.font = `${ty.head} 100px ${face}`;
    const fit = (100 * innerW) / Math.max(1, ctx.measureText(valStr).width);
    const size = Math.max(u * 6, Math.min(H * 0.42, fit, room / 0.74));
    ctx.font = `${ty.head} ${size}px ${face}`;
    ctx.fillStyle = accent;
    ctx.fillText(valStr, pad, stageTop + micro + u * 4 + room / 2 + size * 0.37);
    headSub(textTop + u * 5, Math.round(u * 5.4));
  } else {
    const below = header(Math.round(u * (variant === 'curve' ? 13 : 9.5)));
    const top = below + u * 3.5;
    if (variant === 'calendar') {
      // (b) The month's days in mono: a won day is solid, a lost day outlined, a quiet day faint.
      const dim = meta.dim || 30, first = meta.firstDow || 0;
      const byDay = new Map((meta.dayNets || []).map((x) => [x.d, x.net]));
      const rows = Math.ceil((first + dim) / 7);
      const cw = innerW / 7, gap = Math.max(4, u * 0.5);
      const ch = Math.max(u * 3, Math.min(cw * 0.9, (stageBottom - top - micro * 2.4) / rows));
      const gTop = stageBottom - rows * ch;
      for (let c = 0; c < 7; c++) {
        const wd = new Date(2024, 0, 1 + c).toLocaleDateString(wrLocale(), { weekday: 'narrow' });
        vcLabel(ctx, wd, pad + c * cw + gap * 1.6, gTop - micro * 0.9, Math.max(13, micro * 0.8), mutedFg, 'left', cw - gap * 2);
      }
      for (let d = 1; d <= dim; d++) {
        const idx = first + d - 1, x = pad + (idx % 7) * cw + gap / 2, y = gTop + Math.floor(idx / 7) * ch + gap / 2;
        const w = cw - gap, h = ch - gap, net = byDay.get(d);
        const fs = Math.round(Math.max(12, Math.min(micro * 1.15, h * 0.42)));
        ctx.font = `500 ${fs}px ${VC_MONO}`;
        if (net > 0) { ctx.fillStyle = accent; ctx.fillRect(x, y, w, h); }
        else if (net < 0) { ctx.strokeStyle = fg; ctx.lineWidth = Math.max(2, u * 0.28); ctx.strokeRect(x + ctx.lineWidth / 2, y + ctx.lineWidth / 2, w - ctx.lineWidth, h - ctx.lineWidth); }
        ctx.fillStyle = net > 0 ? bg : net < 0 ? fg : vcAlpha(fg, 0.38);
        ctx.fillText(String(d), x + gap * 1.6, y + fs * 1.25);
      }
    } else if (variant === 'curve') {
      // (c) The month's running P&L as one thick line, edge to edge.
      const pts = meta.points && meta.points.length > 1 ? meta.points : (card.points && card.points.length > 1 ? card.points : wrappedPath(card.trades || []).points);
      if (pts && pts.length >= 2) {
        const lw = Math.max(8, u * 1.5), y0 = top + lw, y1 = stageBottom - lw;
        let lo = Math.min(0, ...pts), hi = Math.max(0, ...pts);
        if (!(hi > lo)) hi = lo + 1;
        const X = (i) => (i / (pts.length - 1)) * W, Y = (v) => y1 - ((v - lo) / (hi - lo)) * (y1 - y0);
        ctx.fillStyle = softLine;
        ctx.fillRect(0, Math.round(Y(0)), W, hair);
        ctx.strokeStyle = accent; ctx.lineWidth = lw; ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
        ctx.beginPath();
        pts.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
        ctx.stroke();
        ctx.fillStyle = fg;
        ctx.beginPath(); ctx.arc(X(pts.length - 1) - lw, Y(pts[pts.length - 1]), lw * 1.1, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      // (d) Best setups (or symbols) and best days, set as a typographic list.
      const rk = meta.rank || { rows: [], days: [] };
      const sections = [[rk.label, rk.rows], [rk.dayLabel, rk.days]].filter((s) => s[1] && s[1].length);
      const count = sections.reduce((a, s) => a + s[1].length, 0);
      if (count) {
        const rh = Math.min(u * 8.6, (stageBottom - top - sections.length * u * 5) / count);
        let y = top;
        sections.forEach(([label, rows]) => {
          vcLabel(ctx, label, pad, y + u * 2.4, micro, mutedFg, 'left', innerW);
          y += u * 5;
          rows.forEach(([name, value], k) => {
            const base = y + rh * 0.68;
            ctx.fillStyle = softLine; ctx.fillRect(pad, y, innerW, hair);
            vcLabel(ctx, String(k + 1).padStart(2, '0'), pad, base, micro, mutedFg);
            const vSize = vcFit(ctx, String(value), (s) => `${ty.val} ${s}px ${face}`, Math.round(Math.min(u * 4.6, rh * 0.6)), innerW * 0.34);
            ctx.font = `${ty.val} ${vSize}px ${face}`; ctx.fillStyle = accent; ctx.textAlign = 'right';
            ctx.fillText(String(value), W - pad, base, innerW * 0.34);
            const vW = ctx.measureText(String(value)).width;
            const nSize = vcFit(ctx, cs(name), (s) => `${ty.head} ${s}px ${face}`, Math.round(Math.min(u * 4.8, rh * 0.62)), innerW - u * 6 - vW - u * 2);
            ctx.font = `${ty.head} ${nSize}px ${face}`; ctx.textAlign = 'left'; ctx.fillStyle = fg;
            ctx.fillText(cs(name), pad + u * 6, base);
            y += rh;
          });
        });
        ctx.fillStyle = softLine; ctx.fillRect(pad, y, innerW, hair);
      }
    }
  }
}
