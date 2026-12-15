// ---------- Vision Wrapped: the pure parts (which week, its days, the cards, the seen key).  ----------
const wrSay = (en, vi) => (LANG === 'vi' ? vi : en);
/** The colour fields a card takes in turn: [background, text, ambient glow, accent]. Every pair reads at 4.5:1 or more. */
const WRAPPED_FIELDS = [
  ['#0b0d12', '#f4f1ea', 'rgba(90,212,154,0.22)', '#5ad49a'],
  ['#f4f1ea', '#0b0d12', 'rgba(29,42,138,0.12)', '#1d2a8a'],
  ['#1d2a8a', '#f4f1ea', 'rgba(130,170,255,0.26)', '#9cc0ff'],
  ['#cfe3d4', '#0b0d12', 'rgba(14,138,82,0.18)', '#0e8a52'],
];
const WRAPPED_NAME = 'Vision Wrapped';

/** Saturday or Sunday (local) of a YYYY-MM-DD date. */
const wrappedIsWeekend = (day) => { const g = new Date(`${day}T12:00:00`).getDay(); return g === 0 || g === 6; };

/** Today's date on the clock the trades' dates use. A trade's date is the wall-clock date as written in its file (or, for a
 *  hand-entered trade, this computer's date); when Import keeps trades in a zone ("Keep the trades in"), their dates are in
 *  that zone. So today is read in that zone when one is set, else on this computer's clock. */
function wrappedToday(zone, now = new Date()) {
  if (!zone) return isoDay(now);
  const ms = now.getTime();
  return new Date(ms + zoneOffsetMinutes(zone, ms) * 60000).toISOString().slice(0, 10);
}

/** Monday of the week Wrapped shows on `day`: this week at the weekend, else the last completed week. */
function wrappedMonday(day) {
  const d = new Date(`${day}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - (wrappedIsWeekend(day) ? 0 : 7));
  return isoDay(d);
}

/** The Monday Wrapped shows on `day` (see wrappedMonday), or the Monday of the latest earlier week with counted trades; '' if none. */
function wrappedLatestMonday(trades, day) {
  const monday = wrappedMonday(day);
  if (wrappedTrades(trades, monday).length) return monday;
  const before = trades.filter((t) => t && t.date && isCounted(t) && t.date < monday).map((t) => t.date).sort();
  if (!before.length) return '';
  const d = new Date(`${before[before.length - 1]}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // that trade's own week
  return isoDay(d);
}

/** The key of the ISO week that starts on `monday` (the plugin keeps the newest one it has opened: settings.wrappedSeen) that starts on `monday`. */
function wrappedSeenKey(monday) {
  const d = new Date(`${monday}T12:00:00`);
  d.setDate(d.getDate() + 3); // the Thursday names the ISO year
  return `vision-wrap-seen-${d.getFullYear()}-W${String(isoWeek(monday)).padStart(2, '0')}`;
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

/** The counted trades of the week that starts on `monday` (Monday to Sunday). */
function wrappedTrades(trades, monday) {
  const end = new Date(`${monday}T12:00:00`);
  end.setDate(end.getDate() + 6);
  const to = isoDay(end);
  return trades.filter((t) => t && t.date && isCounted(t) && t.date >= monday && t.date <= to);
}

/** Each trading day of the week, oldest first: { date, name, net, count, wins, losses, trades }. */
function wrappedDays(weekTrades) {
  const by = new Map();
  for (const t of weekTrades) by.set(t.date, [...(by.get(t.date) || []), t]);
  return [...by.keys()].sort().map((date) => {
    const list = by.get(date);
    const nets = list.map(netPnl);
    return { date, name: wrappedWeekday(date), net: nets.reduce((a, b) => a + b, 0), count: list.length, wins: nets.filter((n) => n > 0).length, losses: nets.filter((n) => n < 0).length, trades: list };
  });
}

/** The cards: intro, one per trading day, summaries, end. Each { kind, kicker, value, money, headline, sub, trades, bg, fg }. */
function wrappedCards(allTrades, monday, cash = money) {
  const week = wrappedTrades(allTrades, monday);
  if (!week.length) return { cards: [], count: 0, net: 0 };
  const days = wrappedDays(week);
  const s = computeStats(week);
  const n = (k) => `${k} ${wrSay(k === 1 ? 'trade' : 'trades', 'lệnh')}`;
  const short = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'short', day: 'numeric' });
  const sun = new Date(`${monday}T12:00:00`); sun.setDate(sun.getDate() + 6);
  const cards = [{ kind: 'intro', kicker: WRAPPED_NAME, value: `${short(monday)} – ${short(isoDay(sun))}`, headline: wrSay('Your week', 'Tuần của bạn'), sub: wrSay(`${n(week.length)} across ${days.length} ${days.length === 1 ? 'day' : 'days'}.`, `${n(week.length)} trong ${days.length} ngày.`), trades: week }];
  for (const d of days) cards.push({ kind: 'day', kicker: short(d.date), value: cash(d.net), money: true, headline: d.name, sub: wrSay(`${n(d.count)} · ${d.wins} won, ${d.losses} lost`, `${n(d.count)} · ${d.wins} thắng, ${d.losses} thua`), trades: d.trades });
  const best = days.reduce((a, b) => (b.net > a.net ? b : a));
  cards.push({ kind: 'best', kicker: wrSay('Best day', 'Ngày tốt nhất'), value: cash(best.net), money: true, headline: best.name, sub: n(best.count), trades: best.trades });
  const busy = days.reduce((a, b) => (b.count > a.count ? b : a));
  if (days.length > 1) cards.push({ kind: 'busy', kicker: wrSay('Busiest day', 'Ngày nhiều lệnh nhất'), value: String(busy.count), headline: busy.name, sub: wrSay(`${n(busy.count)}, ${cash(busy.net)} net.`, `${n(busy.count)}, ròng ${cash(busy.net)}.`), trades: busy.trades });
  const rules = rulesKeptStats(week, undefined);
  cards.push(rules.pct !== null
    ? { kind: 'rules', kicker: wrSay('Rules kept', 'Giữ quy tắc'), value: `${rules.pct}%`, headline: wrSay('Rules kept', 'Giữ quy tắc'), sub: wrSay(`${rules.kept} of ${rules.total} rules kept on ${n(rules.checked)}.`, `${rules.kept}/${rules.total} quy tắc được giữ trong ${n(rules.checked)}.`), trades: [] }
    : { kind: 'rate', kicker: wrSay('Win rate', 'Tỉ lệ thắng'), value: `${Math.round(s.winRate)}%`, headline: wrSay('Win rate', 'Tỉ lệ thắng'), sub: wrSay(`${s.wins} won, ${s.losses} lost.`, `${s.wins} thắng, ${s.losses} thua.`), trades: [] });
  cards.push({ kind: 'end', kicker: wrSay('That was your week', 'Vậy là hết tuần'), value: cash(s.net), money: true, headline: wrSay('Week net', 'Lãi ròng tuần'), sub: wrSay('After costs.', 'Sau phí.'), trades: week });
  cards.forEach((c, i) => { [c.bg, c.fg] = WRAPPED_FIELDS[i % WRAPPED_FIELDS.length]; });
  return { cards, count: week.length, net: s.net };
}

/** All Mondays (YYYY-MM-DD, newest first) that have counted trades, for week-to-week navigation in Wrapped. */
function wrappedWeeks(trades) {
  const out = new Set();
  for (const t of trades || []) {
    if (!t || !t.date || !isCounted(t)) continue;
    const d = new Date(`${t.date}T12:00:00`);
    if (Number.isNaN(d.getTime())) continue;
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    out.add(isoDay(d));
  }
  return [...out].sort().reverse();
}

/** Short human span of a Monday's week ("Dec 7 – Dec 13"). */
function wrappedWeekLabel(monday) {
  const short = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'short', day: 'numeric' });
  const sun = new Date(`${monday}T12:00:00`);
  sun.setDate(sun.getDate() + 6);
  return `${short(monday)} – ${short(isoDay(sun))}`;
}

/** Honest trading persona derived from the week's real stats, discipline rules, and trade rhythm. */
function wrappedArchetype(week, stats, rules, days) {
  const avgPerDay = days.length ? week.length / days.length : week.length;
  const bestNet = week.reduce((m, t) => Math.max(m, netPnl(t)), 0);
  const grossWin = week.filter((t) => netPnl(t) > 0).reduce((s, t) => s + netPnl(t), 0);
  if (avgPerDay <= 2.2 && (stats.winRate >= 60 || (stats.profitFactor && stats.profitFactor >= 2))) {
    return { name: wrSay('The Sniper', 'Xạ Thủ'), italic: wrSay('Sniper', 'Xạ Thủ'), line: wrSay('Selective entries, clean follow-through, zero wasted risk.', 'Chọn lọc điểm vào chuẩn xác, không lãng phí rủi ro.') };
  }
  if (rules && rules.pct !== null && rules.pct >= 90) {
    return { name: wrSay('The Disciplined', 'Người Kỷ Luật'), italic: wrSay('Disciplined', 'Kỷ Luật'), line: wrSay('Your process held the wheel from Monday to close.', 'Quy trình của bạn được giữ vững suốt cả tuần.') };
  }
  if (days.length >= 4 && week.length >= 8 && stats.net > 0) {
    return { name: wrSay('The Builder', 'Người Bền Bỉ'), italic: wrSay('Builder', 'Bền Bỉ'), line: wrSay('Steady daily reps stacked into a green week.', 'Nhịp giao dịch đều đặn tạo nên tuần có lãi.') };
  }
  if (grossWin > 0 && bestNet / grossWin >= 0.5 && stats.net > 0) {
    return { name: wrSay('The Closer', 'Người Chốt Hạ'), italic: wrSay('Closer', 'Chốt Hạ'), line: wrSay('You let one A+ winner pay for the whole week.', 'Để một lệnh thắng xuất sắc gánh toàn bộ tuần.') };
  }
  return { name: wrSay('The Steady Hand', 'Vững Tay Lái'), italic: wrSay('Steady', 'Vững Vàng'), line: wrSay('Measured risk and clarity heading into next week.', 'Giữ vững kiểm soát rủi ro, sẵn sàng cho tuần mới.') };
}

/** Rich Spotify-Wrapped-style story slides for one week: Intro, Day-by-Day Rhythm Bars, Signature Setup/Symbol,
 *  Best Day & Peak Trade, Trading Persona, Discipline/Win Rate, and a Shareable Finale Bento Card. */
function wrappedStory(allTrades, monday, cash = money, opts = {}) {
  const week = wrappedTrades(allTrades, monday);
  if (!week.length) return { cards: [], count: 0, net: 0, meta: null };
  const days = wrappedDays(week);
  const s = computeStats(week);
  const rules = rulesKeptStats(week, undefined);
  const n = (k) => `${k} ${wrSay(k === 1 ? 'trade' : 'trades', 'lệnh')}`;
  const short = (day) => new Date(`${day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'short', day: 'numeric' });
  const span = wrappedWeekLabel(monday);
  const wkNum = `W${String(isoWeek(monday)).padStart(2, '0')}`;
  const rs = week.map(rMultiple).filter((r) => r !== null && Number.isFinite(r));
  const sumR = rs.length ? rs.reduce((a, b) => a + b, 0) : null;
  const rText = (r) => (r === null || !Number.isFinite(r) ? '—' : `${r > 0 ? '+' : ''}${r.toFixed(2)}R`);
  const bestDay = days.reduce((a, b) => (b.net > a.net ? b : a));
  const bestTrade = week.reduce((a, b) => (netPnl(b) > netPnl(a) ? b : a), week[0]);
  const bestTradeR = rMultiple(bestTrade);

  // Top setup or top symbol
  const setupMap = new Map();
  const symMap = new Map();
  for (const t of week) {
    const net = netPnl(t);
    for (const raw of t.setups || []) {
      const k = String(raw || '').trim();
      if (!k) continue;
      const cur = setupMap.get(k) || { name: k, count: 0, wins: 0, net: 0 };
      cur.count += 1; cur.net += net; if (net > 0) cur.wins += 1;
      setupMap.set(k, cur);
    }
    const sym = String(t.symbol || '').trim().toUpperCase();
    if (sym) {
      const cur = symMap.get(sym) || { name: sym, count: 0, wins: 0, net: 0 };
      cur.count += 1; cur.net += net; if (net > 0) cur.wins += 1;
      symMap.set(sym, cur);
    }
  }
  const topSetup = [...setupMap.values()].sort((a, b) => b.count - a.count || b.net - a.net)[0] || null;
  const topSymbol = [...symMap.values()].sort((a, b) => b.count - a.count || b.net - a.net)[0] || null;

  // Mistakes summary
  const misMap = new Map();
  for (const t of week) for (const m of t.mistakes || []) if (String(m).trim()) misMap.set(String(m).trim(), (misMap.get(String(m).trim()) || 0) + 1);
  const topMistake = [...misMap.entries()].sort((a, b) => b[1] - a[1])[0] || null;

  const archetype = wrappedArchetype(week, s, rules, days);
  const pfStr = s.profitFactor !== null && Number.isFinite(s.profitFactor) ? s.profitFactor.toFixed(2) : '—';
  const greenDays = days.filter((d) => d.net > 0).length;

  const cards = [];
  // 1. Intro cover
  cards.push({
    kind: 'intro',
    kicker: `${WRAPPED_NAME} · ${wkNum}`,
    value: span,
    ghost: wkNum,
    headline: wrSay('Your week, wrapped', 'Tuần giao dịch của bạn'),
    italic: wrSay('wrapped', 'của bạn'),
    sub: wrSay(`${n(week.length)} across ${days.length} ${days.length === 1 ? 'session day' : 'session days'}.`, `${n(week.length)} trong ${days.length} ngày giao dịch.`),
    bento: [
      [wrSay('Trades', 'Số lệnh'), String(week.length)],
      [wrSay('Green days', 'Ngày xanh'), `${greenDays}/${days.length}`],
      [wrSay('Win rate', 'Tỉ lệ thắng'), `${Math.round(s.winRate)}%`],
    ],
    trades: week,
  });

  // 2. Daily Rhythm skyline bars
  const maxAbs = Math.max(1, ...days.map((d) => Math.abs(d.net)));
  cards.push({
    kind: 'rhythm',
    kicker: wrSay('Daily rhythm', 'Nhịp từng ngày'),
    value: `${days.length} ${wrSay(days.length === 1 ? 'day' : 'days', 'ngày')}`,
    ghost: `${greenDays}/${days.length}`,
    headline: wrSay('How the week moved', 'Nhịp điệu cả tuần'),
    italic: wrSay('moved', 'cả tuần'),
    sub: wrSay(`${greenDays} green ${greenDays === 1 ? 'day' : 'days'} · ${days.length - greenDays} red or flat.`, `${greenDays} ngày xanh · ${days.length - greenDays} ngày đỏ hoặc hoà.`),
    bars: days.map((d) => ({
      label: new Date(`${d.date}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short' }),
      date: short(d.date),
      val: cash(d.net),
      pct: Math.max(14, Math.round((Math.abs(d.net) / maxAbs) * 100)),
      sign: d.net > 0 ? 'up' : d.net < 0 ? 'down' : 'even',
      count: d.count,
      money: true,
    })),
    trades: [],
  });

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

  // 4. Best day + sharpest trade
  const btNet = cash(netPnl(bestTrade));
  const btStr = `${bestTrade.symbol || '—'} ${String(bestTrade.direction || '').toUpperCase()} · ${btNet}${bestTradeR !== null ? ` (${rText(bestTradeR)})` : ''}`;
  cards.push({
    kind: 'best',
    kicker: wrSay('Peak day', 'Ngày đỉnh cao'),
    value: cash(bestDay.net),
    money: true,
    ghost: short(bestDay.date),
    headline: bestDay.name,
    sub: wrSay(`${n(bestDay.count)} · Top trade: ${btStr}`, `${n(bestDay.count)} · Lệnh hay nhất: ${btStr}`),
    trades: bestDay.trades,
  });

  // 5. Trading Persona (Spotify Wrapped Personality)
  cards.push({
    kind: 'persona',
    kicker: wrSay('Trading archetype', 'Chân dung tuần'),
    value: archetype.name,
    ghost: pfStr !== '—' ? pfStr : `${Math.round(s.winRate)}%`,
    headline: wrSay('Your style this week', 'Phong cách tuần này'), // the archetype is the big word already; not said twice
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
    monday,
    span,
    wkNum,
    netText: endVal,
    money: !opts.useR,
    count: week.length,
    daysCount: days.length,
    winRate: `${Math.round(s.winRate)}%`,
    bestDay: `${bestDay.name} · ${cash(bestDay.net)}`,
    archetype: archetype.name,
    highlight: topSetup ? topSetup.name : (rules.pct !== null ? `${rules.pct}% ${wrSay('rules', 'quy tắc')}` : `${pfStr} PF`),
    highlightLabel: topSetup ? wrSay('Top setup', 'Setup chính') : (rules.pct !== null ? wrSay('Rules kept', 'Kỷ luật') : wrSay('Profit factor', 'Hệ số LN')),
    trades: week,
    points: wrappedPath(week).points,
  };
  cards.push({
    kind: 'end',
    kicker: wrSay('That was your week', 'Tổng kết tuần'),
    value: endVal,
    money: true,
    ghost: wkNum,
    headline: wrSay('Week wrapped', 'Khép lại tuần'),
    sub: wrSay(`${archetype.name} · ${n(week.length)}, ${Math.round(s.winRate)}% win rate.`, `${archetype.name} · ${n(week.length)}, tỉ lệ thắng ${Math.round(s.winRate)}%.`),
    bento: [
      [wrSay('Trades', 'Số lệnh'), String(week.length)],
      [wrSay('Win rate', 'Tỉ lệ thắng'), `${Math.round(s.winRate)}%`],
      [meta.highlightLabel, meta.highlight],
      [wrSay('Best day', 'Ngày tốt nhất'), cash(bestDay.net), true],
    ],
    trades: week,
    meta,
  });

  cards.forEach((c, i) => {
    const f = WRAPPED_FIELDS[i % WRAPPED_FIELDS.length];
    c.bg = f[0]; c.fg = f[1]; c.glow = f[2]; c.accent = f[3];
  });
  return { cards, count: week.length, net: s.net, meta };
}

/** Curated Spotify-Wrapped colour fields for the share poster picker: [id, label, bg, fg, glow, accent]. */
const WRAPPED_POSTER_PALETTES = [
  ['night', 'Night', '#0b0d12', '#f4f1ea', 'rgba(90,212,154,0.28)', '#5ad49a'],
  ['cream', 'Cream', '#f4f1ea', '#0b0d12', 'rgba(29,42,138,0.14)', '#1d2a8a'],
  ['cobalt', 'Cobalt', '#1d2a8a', '#f4f1ea', 'rgba(130,170,255,0.32)', '#9cc0ff'],
  ['sage', 'Sage', '#cfe3d4', '#0b0d12', 'rgba(14,138,82,0.22)', '#0e8a52'],
];

/** Renders a bold, Spotify-Wrapped-style poster onto `canvas` for any Wrapped slide (`card`) or recap (`meta`).
 *  Visually distinct from normal Vision Share Cards: full colour fields, orbital geometry, cropped display marks,
 *  and open hairline rows (no rounded glass tiles). Supports 4:5 Poster (`1080x1350`) and 9:16 Story (`1080x1920`). */
function drawWrappedShareCard(canvas, cardOrMeta, o = {}) {
  const isMeta = cardOrMeta && !cardOrMeta.kind && cardOrMeta.netText !== undefined;
  const meta = o.meta || (isMeta ? cardOrMeta : {});
  const card = isMeta ? {
    kind: 'end',
    kicker: wrSay('That was your week', 'Tổng kết tuần'),
    value: cardOrMeta.netText,
    ghost: cardOrMeta.wkNum,
    headline: wrSay('Week wrapped', 'Khép lại tuần'),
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

  const W = o.w || 1080, H = o.h || 1350;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const picked = o.palette && o.palette !== 'slide' ? WRAPPED_POSTER_PALETTES.find((p) => p[0] === o.palette) : null;
  const bg = (picked && picked[2]) || card.bg || (o.skin === 'light' ? '#f4f1ea' : '#0b0d12');
  const fg = (picked && picked[3]) || card.fg || (o.skin === 'light' ? '#0b0d12' : '#f4f1ea');
  const glow = (picked && picked[4]) || card.glow || 'rgba(90,212,154,0.24)';
  const accent = (picked && picked[5]) || card.accent || fg;
  const softLine = vcAlpha ? vcAlpha(fg, 0.2) : 'rgba(255,255,255,0.2)';
  const mutedFg = vcAlpha ? vcAlpha(fg, 0.68) : 'rgba(244,241,234,0.68)';

  const u = Math.min(W, H) / 100;
  const pad = Math.round(u * 7.8);
  const innerW = W - pad * 2;
  const micro = Math.max(18, Math.round(u * 2.05));

  // 1. Colour field + expressive radial aura + orbital arcs (signature Wrapped aesthetic)
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  const rg = ctx.createRadialGradient(W * 0.84, H * 0.22, u * 3, W * 0.84, H * 0.22, Math.max(W, H) * 0.72);
  rg.addColorStop(0, glow);
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = vcAlpha ? vcAlpha(fg, 0.08) : 'rgba(255,255,255,0.08)';
  ctx.lineWidth = Math.max(2, u * 0.22);
  for (const r of [W * 0.36, W * 0.56, W * 0.78]) {
    ctx.beginPath();
    ctx.arc(W * 0.88, H * 0.16, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // 2. Cropped ghost watermark (edge-bleeding 800 Inter Tight)
  if (card.ghost) {
    ctx.save();
    ctx.font = `800 ${Math.round(u * 30)}px ${VC_SANS}`;
    ctx.fillStyle = vcAlpha ? vcAlpha(fg, 0.065) : 'rgba(255,255,255,0.065)';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.fillText(String(card.ghost).toUpperCase(), W - pad * 0.35, pad * 0.72);
    ctx.restore();
  }

  // 3. Top colophon & rule
  const topY = pad + micro;
  vcLabel(ctx, `${WRAPPED_NAME} · ${meta.wkNum || ''}`.replace(/\s·\s$/, ''), pad, topY, micro, mutedFg, 'left', innerW * 0.62);
  vcLabel(ctx, meta.span || '', W - pad, topY, micro, mutedFg, 'right', innerW * 0.42);
  ctx.fillStyle = softLine;
  ctx.fillRect(pad, topY + u * 2.3, innerW, Math.max(1, Math.round(u * 0.15)));

  // 4. Bottom colophon & hairline spec strip
  const footY = H - pad;
  const handle = o.holder ? `@${String(o.holder).replace(/^@/, '')}` : 'VISION';
  vcLabel(ctx, handle, pad, footY, micro, mutedFg, 'left', innerW * 0.55);
  vcLabel(ctx, meta.span || WRAPPED_NAME, W - pad, footY, micro, mutedFg, 'right', innerW * 0.45);

  const items = Array.isArray(card.bento) ? card.bento.slice(0, 4) : [];
  const specH = items.length ? u * 13.5 : 0;
  const specY = footY - u * 5.2 - specH;
  if (items.length) {
    ctx.fillStyle = softLine;
    ctx.fillRect(pad, specY, innerW, Math.max(1, Math.round(u * 0.15)));
    const cols = items.length;
    const colW = innerW / cols;
    items.forEach(([lbl, val], idx) => {
      const cx = pad + idx * colW;
      vcLabel(ctx, String(lbl), cx, specY + u * 4.2, Math.max(15, micro * 0.88), mutedFg, 'left', colW - u * 1.6);
      const vs = vcFit ? vcFit(ctx, String(val), (s) => `600 ${s}px ${VC_SANS}`, Math.round(u * 4.1), colW - u * 1.6) : Math.round(u * 3.8);
      ctx.font = `600 ${vs}px ${VC_SANS}`;
      ctx.fillStyle = fg;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(String(val), cx, specY + u * 10.4, colW - u * 1.6);
    });
  }

  // 5. Center Stage: Poster headline + bespoke slide graphic
  const stageTop = topY + u * 6.5;
  const stageBottom = (items.length ? specY : footY - u * 4) - u * 3.5;
  const stageH = Math.max(180, stageBottom - stageTop);

  // Kicker pill
  vcLabel(ctx, `( ${card.kicker || ''} )`, pad, stageTop + micro, micro, accent, 'left', innerW);

  // Primary poster display figure/word
  const valStr = String(card.value || '');
  const maxValSize = card.kind === 'persona' || card.kind === 'intro' ? Math.round(u * 10.5) : Math.round(u * 15.5);
  const valSize = vcFit ? vcFit(ctx, valStr, (s) => `300 ${s}px ${VC_SANS}`, maxValSize, innerW) : maxValSize;
  const valY = stageTop + micro + u * 3.6 + valSize * 0.92;
  ctx.font = `300 ${valSize}px ${VC_SANS}`;
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(valStr, pad, valY);

  // Bold uppercase Inter Tight headline + subline
  const headText = String(card.headline || '').toUpperCase();
  const headSize = vcFit ? vcFit(ctx, headText, (s) => `800 ${s}px ${VC_SANS}`, Math.round(u * 5.4), innerW) : Math.round(u * 5);
  const headY = valY + u * 6.2;
  ctx.font = `800 ${headSize}px ${VC_SANS}`;
  ctx.fillStyle = fg;
  ctx.fillText(headText, pad, headY);

  let afterTextY = headY + u * 4.5;
  if (card.sub) {
    ctx.font = `400 ${Math.round(u * 2.8)}px ${VC_SANS}`;
    ctx.fillStyle = mutedFg;
    const lines = typeof quoteCardLines === 'function' ? quoteCardLines(ctx, card.sub, innerW) : [card.sub];
    lines.slice(0, 2).forEach((ln, k) => {
      ctx.fillText(ln, pad, afterTextY + k * u * 3.9, innerW);
    });
    afterTextY += Math.min(2, lines.length) * u * 3.9;
  }

  // Bespoke graphic in remaining center room
  const visTop = afterTextY + u * 3.5;
  const visH = stageBottom - visTop;
  if (visH > u * 10) {
    if (card.kind === 'rhythm' && Array.isArray(card.bars) && card.bars.length) {
      const bars = card.bars;
      const bw = innerW / bars.length;
      const maxBarH = visH - u * 8;
      const baseY = visTop + maxBarH + u * 3.5;
      ctx.fillStyle = softLine;
      ctx.fillRect(pad, baseY, innerW, Math.max(1, Math.round(u * 0.15)));
      bars.forEach((b, k) => {
        const x0 = pad + k * bw + bw * 0.18;
        const barW = bw * 0.64;
        const bh = Math.max(u * 1.4, (b.pct / 100) * maxBarH);
        ctx.fillStyle = b.sign === 'down' ? (vcAlpha ? vcAlpha(fg, 0.32) : mutedFg) : fg;
        vcRound(ctx, x0, baseY - bh, barW, bh, Math.min(10, barW * 0.2));
        ctx.fill();
        vcLabel(ctx, String(b.val), pad + k * bw + bw * 0.5, baseY - bh - u * 1.4, Math.max(13, micro * 0.72), fg, 'center', bw * 0.92);
        vcLabel(ctx, String(b.label), pad + k * bw + bw * 0.5, baseY + u * 3.2, Math.max(13, micro * 0.72), mutedFg, 'center', bw * 0.92);
      });
    } else if (card.kind === 'persona') {
      const cx = W * 0.5, cy = visTop + visH * 0.5, rad = Math.min(innerW, visH) * 0.36;
      ctx.save();
      ctx.strokeStyle = vcAlpha ? vcAlpha(fg, 0.25) : softLine;
      ctx.lineWidth = Math.max(2, u * 0.3);
      ctx.setLineDash([u * 1.1, u * 0.9]);
      ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = accent;
      ctx.lineWidth = Math.max(3, u * 0.45);
      ctx.beginPath(); ctx.arc(cx, cy, rad * 0.68, -Math.PI * 0.35, Math.PI * 1.15); ctx.stroke();
      vcLabel(ctx, meta.wkNum || 'WRAPPED', cx, cy + micro * 0.35, micro, fg, 'center', rad * 1.2);
      ctx.restore();
    } else {
      const pts = card.points || (Array.isArray(card.trades) && card.trades.length > 1 ? wrappedPath(card.trades).points : null);
      if (pts && pts.length >= 2) {
        const box = { x: pad, y: visTop + u * 1.5, w: innerW, h: visH - u * 3 };
        let lo = Math.min(0, ...pts), hi = Math.max(0, ...pts);
        if (!(hi > lo)) hi = lo + 1;
        const X = (i) => box.x + (i / (pts.length - 1)) * box.w;
        const Y = (v) => box.y + box.h - ((v - lo) / (hi - lo)) * box.h;
        const y0 = Y(0);
        ctx.save();
        ctx.fillStyle = softLine;
        ctx.fillRect(box.x, Math.round(y0), box.w, 1);
        const g = ctx.createLinearGradient(0, box.y, 0, box.y + box.h);
        g.addColorStop(0, vcAlpha ? vcAlpha(fg, 0.24) : 'rgba(255,255,255,0.2)');
        g.addColorStop(1, vcAlpha ? vcAlpha(fg, 0) : 'rgba(255,255,255,0)');
        ctx.beginPath();
        pts.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
        ctx.lineTo(X(pts.length - 1), y0);
        ctx.lineTo(X(0), y0);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
        ctx.strokeStyle = fg;
        ctx.lineWidth = Math.max(4, u * 0.65);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        pts.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
        ctx.stroke();
        ctx.fillStyle = fg;
        ctx.beginPath();
        ctx.arc(X(pts.length - 1), Y(pts[pts.length - 1]), Math.max(6, u * 0.9), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }
}
