// ---------- TrueVision levels: the day's trade plan from the TrueVision server ----------
//
// TrueVision sends a trade plan each session: a text, pictures and its key levels on QQQ (walls, flip, nodes). With
// a server address and key in Settings, the Plan tab loads that plan into the day note: the levels converted to NQ
// (by NQ's price at the minute the plan's spot was taken), the pictures, and the text. The key stays in this vault's
// plugin settings and is only ever sent to that server.

// the ETF TrueVision prices a plan on -> [the future it is traded as, that future on Yahoo]
const TV_FUTURES = { QQQ: ['NQ', 'NQ=F'], SPY: ['ES', 'ES=F'], GLD: ['GC', 'GC=F'] };
const TV_KINDS = { pos: 'Positive gamma', neg: 'Negative gamma', flip: 'Flip', neutral: 'Neutral' };

/** What a TrueVision answer's status means, as an error ('' when it is fine). */
function tvError(status) {
  if (status >= 200 && status < 300) return '';
  if (status === 401) return 'TrueVision did not accept the key.';
  if (status === 403) return 'This is not in your TrueVision plan.';
  if (status === 404) return 'TrueVision has nothing for this yet.';
  return `TrueVision answered with an error (${status}).`;
}

/** A plan line ("tr1|QQQ|2026-11-17|09:11|663.72|PLAN|L=Call Wall:669:pos,…|key=669:6,…") ->
 *  { ticker, date, time, spot, levels: [{ name, kind, k, strength }] } with the levels high to low; null if it is not one. */
function tvPlanLine(line) {
  const f = String(line || '').split('|');
  if (f.length < 6 || !/^\d{4}-\d{2}-\d{2}$/.test(f[2])) return null;
  const part = (p) => (f.find((x) => x.startsWith(p)) || '').slice(p.length);
  const strength = Object.fromEntries(part('key=').split(',').map((e) => e.split(':')).filter((a) => a.length === 2).map(([k, n]) => [+k, +n]));
  const levels = part('L=').split(',').map((e) => e.split(':')).filter((a) => a.length === 3 && a[1] !== '' && Number.isFinite(+a[1]))
    .map(([name, k, kind]) => ({ name: name.trim(), kind: TV_KINDS[kind] ? kind : 'neutral', k: +k, strength: strength[+k] || 0 }))
    .sort((a, b) => b.k - a.k);
  return { ticker: f[1], date: f[2], time: f[3], spot: Number(f[4]) || null, levels };
}

/** The moment (ms) of a wall-clock date and time in New York. */
function nyMoment(date, time) {
  const d = String(date).split('-').map(Number), t = String(time).split(':').map(Number);
  const naive = Date.UTC(d[0], d[1] - 1, d[2], t[0] || 0, t[1] || 0);
  const first = naive - zoneOffsetMinutes('America/New_York', naive) * 60000;
  return naive - zoneOffsetMinutes('America/New_York', first) * 60000;
}

/** The future's price at `ms` from minute points [{ ms, price }]: the close of the minute that ends there (or the
 *  nearest one within 10 minutes); null when there is none. */
function priceAt(points, ms) {
  let best = null;
  for (const p of points || []) {
    const gap = Math.abs(p.ms + 60000 - ms);
    if (gap <= 600000 && (!best || gap < best.gap)) best = { gap, price: p.price };
  }
  return best ? best.price : null;
}

/** A price on the future's tick (0.25 for NQ and ES, 0.1 for GC). */
const futTick = (fut, x) => { const tick = fut === 'GC' ? 0.1 : 0.25; return Math.round(x / tick) * tick; };

/** What the day note keeps of a plan (its properties): { ticker, future, sent, spot, ratio, levels: [{ name, kind, etf, future }] }.
 *  `ratio` is the future's price over the ETF's at the plan's spot (null when unknown: the levels stay on the ETF). */
function tvPlanData(plan, parsed, ratio) {
  const fut = (TV_FUTURES[parsed.ticker] || [''])[0];
  return {
    ticker: parsed.ticker, future: fut, sent: String(plan.sent_at || ''), spot: parsed.spot,
    ratio: ratio ? Math.round(ratio * 10000) / 10000 : null,
    levels: parsed.levels.map((l) => ({ name: l.name, kind: l.kind, etf: l.k, future: ratio ? futTick(fut, l.k * ratio) : null, strength: l.strength || 0 })),
  };
}

/** The "## TrueVision" section of the day note: when it was sent, the levels table, the pictures, then the text in a
 *  folded callout (so its own headings never break the note's sections). `images` are vault paths. */
function tvPlanMarkdown(plan, data, images, lang) {
  const fut = data.future || 'Future';
  const head = [`**${data.ticker} · ${plan.mode_name || 'Trade plan'}**`, plan.sent_at ? `${tx('sent')} ${String(plan.sent_at).slice(11, 16)} ET` : '',
    data.spot ? `spot ${data.spot}` : '', data.ratio ? `${fut} = ${data.ticker} × ${data.ratio}` : tx(`No ${fut} price for that minute: levels on ${data.ticker} only.`)].filter(Boolean).join(' · ');
  const rows = data.levels.map((l) => `| ${l.name} | ${l.future === null ? '—' : l.future.toFixed(2)} | ${l.etf} | ${tx(TV_KINDS[l.kind])} |`);
  const table = rows.length ? [`| ${tx('Level')} | ${fut} | ${data.ticker} | ${tx('Kind')} |`, '|---|--:|--:|---|', ...rows].join('\n') : '';
  const text = String((lang === 'en' && plan.text_en) || plan.text || '').trim();
  const callout = text ? [`> [!note]- ${tx('Plan text')}`, ...text.split('\n').map((l) => `> ${l}`)].join('\n') : '';
  return [head, table, images.map((p) => `![[${p}]]`).join('\n'), callout].filter(Boolean).join('\n\n');
}

// ---------- the nearest level on each trade ----------
// A trade on the plan's future (NQ or MNQ for a QQQ plan) gets the level its entry and its exit were nearest to,
// from the day's loaded plan, in its note's properties. A level counts only within TV_NEAR of the price (0.1%, about
// 27 points on NQ at 27,000): further away the trade was not taken "at" any level, and nothing is written.
const TV_NEAR = 0.001;
const TV_TRADE_FIELDS = ['tvEntry', 'tvExit', 'tvLevel', 'tvKind', 'tvPoints'];

/** The plan level nearest to `price`: { name, kind, level, points } where points = price − level (on the quarter
 *  point); null when there is none within TV_NEAR. `levels` are the day's [{ name, kind, future }]. */
function nearestTvLevel(levels, price) {
  const p = Number(price);
  if (!Number.isFinite(p) || p <= 0) return null;
  let best = null;
  for (const l of levels || []) {
    const at = Number(l.future);
    if (l.future === null || l.future === '' || !Number.isFinite(at)) continue;
    if (!best || Math.abs(p - at) < Math.abs(best.points)) best = { name: l.name, kind: l.kind, level: at, points: p - at };
  }
  if (!best || Math.abs(best.points) > p * TV_NEAR) return null;
  best.points = Math.round(best.points * 4) / 4;
  return best;
}

/** "short at Call Wall +4 pts" ("+": above the level, "-": below; none when right on it). `what`: long, short or exit. */
function tvMarkText(what, m, lang) {
  const pts = m.points === 0 ? '' : ` ${m.points > 0 ? '+' : '-'}${Math.abs(m.points)} ${lang === 'vi' ? 'điểm' : 'pts'}`;
  if (lang === 'vi') return `${what === 'exit' ? 'thoát' : what} tại ${m.name}${pts}`;
  return `${what} at ${m.name}${pts}`;
}

/** What a trade note records of the day's plan: { tvEntry, tvExit, tvLevel, tvKind, tvPoints } (the last three are the
 *  entry's level), only the parts that have a level near them; null when the trade is not on the plan's future, the
 *  plan has no future prices, or no level is near. */
function tvTradeMark(trade, plan, lang) {
  if (!tvOnFuture(trade, plan)) return null;
  const entry = nearestTvLevel(plan.levels, trade.entry), exit = nearestTvLevel(plan.levels, trade.exit);
  if (!entry && !exit) return null;
  const out = {};
  if (entry) Object.assign(out, { tvEntry: tvMarkText(trade.direction === 'short' ? 'short' : 'long', entry, lang), tvLevel: entry.name, tvKind: entry.kind, tvPoints: entry.points });
  if (exit) out.tvExit = tvMarkText('exit', exit, lang);
  return out;
}

/** Whether the plan's levels apply to a trade: one with prices on the plan's future (NQ or MNQ), not a CFD. */
function tvOnFuture(trade, plan) {
  if (!trade || !plan || !plan.ratio || !plan.future || trade.pnlOnly || trade.market === 'cfd') return false;
  return [`${plan.future}=F`, `M${plan.future}=F`].includes(yahooSymbol(trade.symbol));
}

/** The day review's view of the plan: how many of the day's trades on its future were entered at a level
 *  ({ at, of }), and each level with the trades entered at it ({ ...level, trades }). null without levels on the future. */
function tvDaySummary(trades, plan) {
  if (!plan || !plan.ratio || !Array.isArray(plan.levels) || !plan.levels.length) return null;
  const on = (trades || []).filter((t) => tvOnFuture(t, plan));
  const at = on.map((t) => nearestTvLevel(plan.levels, t.entry)).filter(Boolean);
  return { at: at.length, of: on.length, levels: plan.levels.map((l) => ({ ...l, trades: at.filter((m) => m.name === l.name && m.level === Number(l.future)).length })) };
}

// ---------- the live book: every level TrueVision has now ----------
// The live book's line (`qo1` of tv?ticker=…) gives each level under a short code; these are their names as
// TrueVision's own dashboard shows them, and the kind that colours them.
const TV_BOOK_LEVELS = [['cw', 'Call wall', 'pos'], ['pw', 'Put wall', 'neg'], ['flip', 'Flip', 'flip'], ['zg', 'Zero gamma', 'flip'],
  ['mp', 'Max pain', 'neutral'], ['gc', 'Gamma call', 'pos'], ['gp', 'Gamma put', 'neg'], ['dc', 'Delta call', 'neutral'],
  ['dp', 'Delta put', 'neutral'], ['oic', 'OI call', 'pos'], ['oip', 'OI put', 'neg'], ['cwa', 'Call wall ALL', 'pos'],
  ['pwa', 'Put wall ALL', 'neg'], ['mag', 'Magnet', 'neutral'], ['hfl', 'Hau flip', 'flip'], ['hsg', 'Hau short γ', 'neg'], ['hlg', 'Hau long γ', 'pos']];

/** A live book line ("tr1|QQQ|2026-11-17|12:25|656.19|0DTE|net=-575|cw=669|…|key=655:3,…") -> { ticker, date, time,
 *  spot, book, net, em, iv, levels: [{ name, kind, k, strength }] } high to low (the same shape as a plan line's, so
 *  tvPlanData puts it on the future); null if it is not one. */
function tvBookLine(line) {
  const f = String(line || '').split('|');
  if (f.length < 7 || !/^\d{4}-\d{2}-\d{2}$/.test(f[2])) return null;
  const v = Object.fromEntries(f.slice(6).map((x) => [x.slice(0, x.indexOf('=')), x.slice(x.indexOf('=') + 1)]));
  const num = (x) => (x === undefined || x === '' || !Number.isFinite(+x) ? null : +x);
  const strength = Object.fromEntries(String(v.key || '').split(',').map((e) => e.split(':')).filter((a) => a.length === 2).map(([k, n]) => [+k, +n]));
  const levels = TV_BOOK_LEVELS.filter(([code]) => num(v[code]) > 0).map(([code, name, kind]) => ({ name, kind, k: +v[code], strength: strength[+v[code]] || 0 }))
    .sort((a, b) => b.k - a.k);
  return { ticker: f[1], date: f[2], time: f[3], spot: num(f[4]), book: f[5], net: num(v.net), em: num(v.em), iv: num(v.iv), levels };
}

// ---------- the levels as a price ladder ----------

/** Levels -> rungs, high to low: levels at one price share a rung. `book` = { spot, ratio, em } (spot and em on the ETF).
 *  Each rung: { etf, future, names: [{ name, kind }], kind, strength, pts, pct, side, inEm, nearest: 'up'|'down'|'' }. */
function tvLadder(levels, book = {}) {
  const { spot, ratio, em } = book, rungs = [];
  for (const l of [...(levels || [])].sort((a, b) => b.etf - a.etf)) {
    let r = rungs[rungs.length - 1];
    if (!r || Math.abs(r.etf - l.etf) > 1e-9) { r = { etf: l.etf, future: l.future == null ? null : Number(l.future), names: [], kinds: new Set(), strength: 0 }; rungs.push(r); }
    r.names.push({ name: l.name, kind: l.kind });
    r.kinds.add(l.kind);
    r.strength = Math.max(r.strength, l.strength || 0);
  }
  for (const r of rungs) {
    const k = r.kinds;
    r.kind = k.has('flip') ? 'flip' : k.has('pos') && k.has('neg') ? 'mixed' : k.has('pos') ? 'pos' : k.has('neg') ? 'neg' : 'neutral';
    delete r.kinds;
    const away = spot ? r.etf - spot : 0;
    r.pts = !spot ? null : ratio ? Math.round(away * ratio * 4) / 4 : Math.round(away * 100) / 100;
    r.pct = spot ? (r.etf / spot - 1) * 100 : null;
    r.side = !spot || Math.abs(away) < 1e-9 ? 'at' : away > 0 ? 'above' : 'below';
    r.inEm = !!(spot && em) && Math.abs(away) <= em + 1e-9;
    r.nearest = '';
  }
  const above = rungs.filter((r) => r.side === 'above'), below = rungs.filter((r) => r.side === 'below');
  if (above.length) above[above.length - 1].nearest = 'up';
  if (below.length) below[0].nearest = 'down';
  return rungs;
}
/** Where the spot line goes: before the first rung under spot (after them all when none is). */
function tvLadderSpotIndex(rungs) {
  const i = rungs.findIndex((r) => r.side === 'below');
  return i < 0 ? rungs.length : i;
}
