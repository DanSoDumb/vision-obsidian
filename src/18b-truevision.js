// ---------- TrueVision levels: the day's trade plan from the TrueVision server ----------
//
// TrueVision sends a trade plan each session: a text, pictures and its key levels on QQQ (walls, flip, nodes). With
// a server address and key in Settings, the Plan tab loads that plan into the day note: the levels converted to NQ
// (by NQ's price at the minute the plan's spot was taken), the pictures, and the text. The key stays in this vault's
// plugin settings and is only ever sent to that server.

// the ETF TrueVision prices a plan on -> [the future it is traded as, that future on Yahoo]
const TV_FUTURES = { QQQ: ['NQ', 'NQ=F'], SPY: ['ES', 'ES=F'], GLD: ['GC', 'GC=F'] };
const TV_KINDS = { pos: 'Positive gamma', neg: 'Negative gamma', flip: 'Flip', neutral: 'Neutral' };

/** What a TrueVision answer's status means, as an error ('' when it is fine). A web page (its sign-in page, when
 *  the address is TrueVision's website rather than its data server) is an error too. */
function tvError(status, contentType) {
  if (status >= 200 && status < 300) return /text\/html/i.test(String(contentType || '')) ? 'This address is TrueVision\'s website, not its data server. Check the server in Settings.' : '';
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
  return [head, table, plan.extra || '', images.map((p) => `![[${p}]]`).join('\n'), callout].filter(Boolean).join('\n\n');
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

// ---------- the Option API (keys that start with tvopt_) ----------
// TrueVision's Option API (`/api/opt/v1` on its website's address) answers levels?ticker=… with named fields instead of a
// line; these are the fields Vision shows, with the names the live book uses.
const TV_OPT_LEVELS = [['call_wall', 'Call wall', 'pos'], ['put_wall', 'Put wall', 'neg'], ['gamma_flip', 'Flip', 'flip'],
  ['zero_gamma', 'Zero gamma', 'flip'], ['max_pain', 'Max pain', 'neutral'], ['gamma_call_wall', 'Gamma call', 'pos'],
  ['gamma_put_wall', 'Gamma put', 'neg'], ['highest_oi.call', 'OI call', 'pos'], ['highest_oi.put', 'OI put', 'neg'], ['highest_oi.total', 'OI total', 'neutral'], ['front.magnet', 'Magnet', 'neutral'], ['front.max_pain', 'Front max pain', 'neutral']];

/** An Option API levels answer -> the same shape as tvBookLine's (levels high to low; the five biggest GEX strikes
 *  give strength 5 to 1; net in $M over all expiries; iv in %); null when it holds no levels. */
function tvOptLevels(json) {
  const l = json && json.levels, meta = (json && json.meta) || {};
  if (!l || typeof l !== 'object') return null;
  const num = (x) => (x === null || x === undefined || x === '' || !Number.isFinite(+x) ? null : +x);
  const pick = (path) => path.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), l);
  const nodes = ((l.top_nodes || {}).data || []).map((r) => num(r[0])).filter((k) => k !== null);
  const strength = (k) => { const i = nodes.findIndex((n) => Math.abs(n - k) < 1e-9); return i < 0 ? 0 : Math.max(1, 5 - i); };
  const levels = TV_OPT_LEVELS.filter(([path]) => num(pick(path)) > 0).map(([path, name, kind]) => ({ name, kind, k: +pick(path), strength: strength(+pick(path)) }))
    .sort((a, b) => b.k - a.k);
  if (!levels.length) return null;
  const front = l.front || {}, net = num((l.regime || {}).net_gex), iv = num(front.atm_iv);
  // the front expiry's move is often empty: the next expiry's, from the term structure, stands in
  const next = (((json.term || {}).expiries || [])[0]) || {};
  return {
    ticker: String(meta.ticker || l.symbol || ''), date: String(l.date || meta.date || ''), time: String(l.ts || meta.minute || '').slice(0, 5),
    spot: num(l.spot) ?? num((json.summary || {}).spot), book: 'ALL', net: net === null ? null : Math.round(net / 1e6),
    em: num(front.expected_move) ?? num(next.expected_move), iv: iv === null ? null : Math.round(iv * 1000) / 10, sent: String(l.published_at || ''), levels,
  };
}

// ---------- everything else the Option API holds ----------
// The snapshot answer (levels, GEX and DEX by strike, the volatility surface and term structure, IV rank) and the ATAS
// answer (exposure by strike over all expiries, the Hau gamma levels, the smile), in plain names. Money is in $M, IV in %.

/** Dollars -> $M to 0.1 (anything not a number -> null). */
const tvM = (x) => (x === null || x === undefined || x === '' || !Number.isFinite(+x) ? null : Math.round(+x / 1e5) / 10);
const tvNum = (x) => (x === null || x === undefined || x === '' || !Number.isFinite(+x) ? null : +x);
/** A decimal IV (0.289) -> % to 0.1 (28.9). */
const tvPct = (x) => (tvNum(x) === null ? null : Math.round(+x * 1000) / 10);
/** { fields, data } -> [{ field: value }]. */
const tvRows = (o) => (o && Array.isArray(o.fields) && Array.isArray(o.data) ? o.data.map((r) => Object.fromEntries(o.fields.map((f, i) => [f, r[i]]))) : []);
/** Contract size of each future in units of its ETF's price: NQ $20, ES $50, GC 100 oz. */
const TV_MULT = { NQ: 20, ES: 50, GC: 100 };

/** Exposure by strike from the snapshot's per-metric answers (gex, dex, vex, cex: rows of strike, total, call, put, in
 *  dollars) -> { strikes (low to high), gex, gexC, gexP, dex, dexC, dexP, vex, … } in $M; a metric it lacks stays out. */
function tvSnapExposure(snap) {
  const out = { strikes: [] }, byK = new Map();
  for (const m of ['gex', 'dex', 'vex', 'cex']) {
    const rows = tvRows(snap && snap[m]);
    if (!rows.length) continue;
    for (const r of rows) {
      const k = tvNum(r.strike);
      if (k === null) continue;
      if (!byK.has(k)) byK.set(k, {});
      byK.get(k)[m] = [tvM(r[m]), tvM(r[`call_${m}`]), tvM(r[`put_${m}`])];
    }
    out[m] = true;
  }
  out.strikes = [...byK.keys()].sort((a, b) => a - b);
  for (const m of ['gex', 'dex', 'vex', 'cex']) {
    if (!out[m]) { delete out[m]; continue; }
    const cell = (k, i) => { const v = byK.get(k)[m]; return v ? v[i] : null; };
    out[m] = out.strikes.map((k) => cell(k, 0));
    out[`${m}C`] = out.strikes.map((k) => cell(k, 1));
    out[`${m}P`] = out.strikes.map((k) => cell(k, 2));
  }
  return out.strikes.length ? out : null;
}

/** The ATAS answer's exposure over all expiries ($M already) -> the same shape as tvSnapExposure's. */
function tvAtasExposure(atas) {
  const e = atas && atas.exposure, all = e && e.all;
  if (!all || !Array.isArray(e.strikes) || !e.strikes.length) return null;
  const order = e.strikes.map((k, i) => [+k, i]).sort((a, b) => a[0] - b[0]);
  const col = (arr) => (Array.isArray(arr) ? order.map(([, i]) => tvNum(arr[i])) : undefined);
  const out = { strikes: order.map(([k]) => k), gex: col(all.gex), gexC: col(all.gex_c), gexP: col(all.gex_p), dex: col(all.dex), vex: col(all.vex), cex: col(all.cex) };
  for (const k of Object.keys(out)) if (out[k] === undefined) delete out[k];
  return out;
}

/** A snapshot's volatility at its minute: { ts, spot, expiries: [{ expiry, dte, atm, call, put }], smile: { expiry: [[strike, iv]] } },
 *  all IV in percent (call and put are the 25-delta sides); null without a surface. */
function tvVolPoint(snap) {
  const s = snap || {}, surf = s.surface || {}, vol = surf.vol || {};
  const expiries = (Array.isArray(vol.expiries) ? vol.expiries : []).map((e) => ({ expiry: String(e.expiry || ''), dte: tvNum(e.dte), atm: tvPct(e.atm_iv), call: tvPct(e.call25), put: tvPct(e.put25) })).filter((e) => e.expiry && e.atm !== null);
  if (!expiries.length) return null;
  const smile = {};
  for (const r of Array.isArray(surf.data) ? surf.data : []) if (Array.isArray(r) && +r[1] > 0 && +r[2] > 0) (smile[r[0]] = smile[r[0]] || []).push([+r[1], tvPct(r[2])]);
  for (const k of Object.keys(smile)) smile[k].sort((x, y) => x[0] - y[0]);
  return { ts: String(surf.ts || ''), spot: tvNum((s.summary || {}).spot), expiries, smile };
}

/** The ATAS answer's net drift rows: { call, put: [[epoch seconds, $M since the session began]] } (the first two
 *  columns, checked against TrueVision's own Net Drift chart; the third is unnamed and left alone). */
function tvDrift(atas) {
  const rows = ((atas && atas.drift && atas.drift.rows) || []).filter((r) => Array.isArray(r) && r.slice(0, 3).length === 3 && r.slice(0, 3).every((x) => Number.isFinite(x)));
  if (rows.length < 2) return null;
  return { call: rows.map((r) => [r[0], tvM(r[1])]), put: rows.map((r) => [r[0], tvM(r[2])]) };
}

/** A volatility point's smiles on one strike grid around spot, for the 3D surface: { strikes, rows: [{ expiry, dte,
 *  iv: [% or null outside that expiry's own strikes] }] }; null with fewer than two expiries to join. */
function tvSurfaceGrid(vol, spot, span = 0.06, n = 33) {
  const at = spot || (vol && vol.spot);
  if (!vol || !at) return null;
  const strikes = Array.from({ length: n }, (_, i) => at * (1 - span + (2 * span * i) / (n - 1)));
  const rows = [];
  for (const e of vol.expiries) {
    const pts = (vol.smile[e.expiry] || []).filter(([, v]) => v !== null);
    const iv = strikes.map((k) => {
      const j = pts.findIndex(([x]) => x >= k);
      if (j < 0 || (j === 0 && pts[0][0] > k)) return null;
      if (j === 0) return pts[0][1];
      const [x0, y0] = pts[j - 1], [x1, y1] = pts[j];
      return y0 + ((y1 - y0) * (k - x0)) / (x1 - x0 || 1);
    });
    if (iv.filter((v) => v !== null).length >= 4) rows.push({ expiry: e.expiry, dte: e.dte, iv });
  }
  return rows.length < 2 ? null : { strikes, rows };
}

/** What the surface is pricing, from the term table: the nearest expiry with a day left against the one nearest a month,
 *  its 25Δ put-minus-call, the one-day move its IV implies, and up to four expiries across the curve. */
function tvSurfaceRead(term, spot) {
  const all = (term || []).filter((e) => e.iv !== null && e.dte !== null).sort((a, z) => a.dte - z.dte);
  const live = all.filter((e) => e.dte >= 1);
  if (!live.length) return null;
  const closest = (d) => live.reduce((m, e) => (Math.abs(e.dte - d) < Math.abs(m.dte - d) ? e : m));
  const near = live[0], month = closest(30), r1 = (x) => Math.round(x * 10) / 10;
  const gap = month === near ? null : r1(near.iv - month.iv);
  const skew = near.p25 === null || near.c25 === null ? null : r1(near.p25 - near.c25);
  const day = near.iv / Math.sqrt(252);
  return {
    near, month, gap, skew, day: { pct: Math.round(day * 100) / 100, pts: spot ? (spot * day) / 100 : null },
    shape: gap === null ? null : gap >= 1 ? 'front' : gap <= -1 ? 'back' : 'flat',
    lean: skew === null ? null : skew >= 6 ? 'puts' : skew <= 1 ? 'calls' : 'normal',
    expiries: [...new Set([all[0], closest(7), month, live[live.length - 1]])].sort((a, z) => a.dte - z.dte),
  };
}

/** Everything in the Option API's snapshot (and ATAS answer, when there is one) besides the levels themselves. */
function tvOptDeep(snap, atas) {
  const s = snap || {}, l = s.levels || {}, a = atas && atas.ok !== false ? atas : null;
  const regime = l.regime || {}, t = l.totals || {}, fr = l.front || {}, hf = l.hedge_flow || {};
  const termSrc = (s.term && s.term.expiries) || ((s.surface || {}).vol || {}).expiries || [];
  const term = termSrc.map((e) => ({
    expiry: String(e.expiry || ''), dte: tvNum(e.dte), iv: tvPct(e.atm_iv), c25: tvPct(e.call25_iv ?? e.call25), p25: tvPct(e.put25_iv ?? e.put25),
    em: tvNum(e.expected_move), emPct: tvNum(e.expected_move_pct), low: tvNum(e.range_low), high: tvNum(e.range_high),
    rr: tvPct(e.rr25), skew: tvPct(e.skew25), bf: tvPct(e.bf25),
  })).filter((e) => e.expiry && e.iv !== null);
  const cmSrc = (s.term && s.term.constant_maturity_iv) || ((s.surface || {}).vol || {}).iv || {};
  const cm = Object.entries(cmSrc).map(([d, v]) => [+d, tvPct(v)]).filter(([d, v]) => Number.isFinite(d) && v !== null).sort((x, y) => x[0] - y[0]);
  const ivr = s.iv_rank || {};
  const hau = a && a.hau ? { flip: tvNum(a.hau.flip), short: tvNum(a.hau.short), long: tvNum(a.hau.long), net: tvNum(a.hau.net), std: tvNum(a.hau.std) } : null;
  const smile = a && a.smile && Array.isArray(a.smile.expiries)
    ? a.smile.expiries.map((e) => ({ expiry: String(e.expiry || ''), dte: tvNum(e.dte), atm: tvNum(e.atm_iv), rows: (e.rows || []).map((r) => [tvNum(r[0]), tvNum(r[1])]).filter((r) => r[0] !== null && r[1] !== null) })).filter((e) => e.rows.length)
    : [];
  const extra = hau ? [['flip', 'Hau flip', 'flip'], ['short', 'Short gamma', 'neg'], ['long', 'Long gamma', 'pos']].filter(([k]) => hau[k] > 0).map(([k, name, kind]) => ({ name, kind, k: hau[k], strength: 0 })) : [];
  return {
    regime: { sign: String(regime.sign || ''), vsZero: String(regime.spot_vs_zero_gamma || '') },
    totals: { gex: tvM(t.gex ?? regime.net_gex), dex: tvM(t.dex), vex: tvM(t.vex), cex: tvM(t.cex) },
    gex0: tvM((s.gex || {}).total), dex0: tvM((s.dex || {}).total),
    nodes: tvRows(l.top_nodes).map((r) => ({ k: tvNum(r.strike), gex: tvM(r.gex), dist: tvNum(r.dist_pct) })).filter((r) => r.k !== null),
    hedge: tvRows(hf).map((r) => ({ move: tvNum(r.move_pct), spot: tvNum(r.spot), shares: tvNum(r.hedge_shares), usd: tvM(r.hedge_usd) })).filter((r) => r.move !== null),
    charm: hf.charm_to_close ? { minutes: tvNum(hf.charm_to_close.minutes), usd: tvM(hf.charm_to_close.hedge_usd) } : null,
    front: {
      expiry: String(fr.expiry || ''), dte: tvNum(fr.dte), magnet: tvNum(fr.magnet), magnetGex: tvM(fr.magnet_gex), maxPain: tvNum(fr.max_pain),
      pin: tvNum(fr.pin_score), pinGex: tvM(fr.pin_net_gex), gross: tvM(fr.gross_gex), share: tvNum(fr.gex_share), iv: tvPct(fr.atm_iv), settle: tvNum(fr.minutes_to_settle),
    },
    maxPain: { k: tvNum(l.max_pain), dist: tvNum(l.max_pain_dist_pct) },
    oi: { call: tvNum((l.highest_oi || {}).call), put: tvNum((l.highest_oi || {}).put), total: tvNum((l.highest_oi || {}).total) },
    term, cm, shape: String((s.term || {}).shape || ''), skew30: tvPct((s.term || {}).skew25_30d ?? ((s.surface || {}).vol || {}).skew25),
    ivRank: ivr.iv_rank === undefined ? null : { rank: tvNum(ivr.iv_rank), pct: tvNum(ivr.iv_percentile), iv30: tvPct(ivr.iv30), days: tvNum(ivr.history_days) },
    exposure: { '0dte': tvSnapExposure(s), all: tvAtasExposure(a) },
    hau, smile, extra,
    vol: tvVolPoint(s), drift: tvDrift(a),
    meta: { source: String((s.meta || {}).source || ''), age: tvNum((s.meta || {}).age_sec) },
  };
}

/** The rows of an exposure chart: strikes within ±span of spot (all of them without a spot) that have a value, high to
 *  low: [{ k, net, c, p }] ($M; c and p null when the metric has no call / put split), and `max` (the biggest size). */
function tvExposureRows(exp, metric, spot, span = 0.05) {
  if (!exp || !Array.isArray(exp[metric])) return { rows: [], max: 0 };
  const C = exp[`${metric}C`], P = exp[`${metric}P`], rows = [];
  exp.strikes.forEach((k, i) => {
    if (spot && Math.abs(k / spot - 1) > span) return;
    const net = exp[metric][i], c = C ? C[i] : null, p = P ? P[i] : null;
    if (!net && !c && !p) return;
    rows.push({ k, net: net || 0, c, p });
  });
  rows.sort((a, b) => b.k - a.k);
  const max = rows.reduce((m, r) => Math.max(m, Math.abs(r.net), Math.abs(r.c || 0), Math.abs(r.p || 0)), 0);
  return { rows, max };
}

/** One frame of a replay answer (fields strike, call_gex, put_gex, call_dex, …; dollars) -> { minute, spot, totals ($M),
 *  exposure (tvSnapExposure's shape), callWall, putWall, node }. */
function tvReplayFrame(rep, i) {
  const f = rep && Array.isArray(rep.frames) ? rep.frames[i] : null;
  if (!f) return null;
  const fields = rep.fields || [], at = (name) => fields.indexOf(name);
  const rows = (f.rows || []).map((r) => r).sort((a, b) => a[0] - b[0]);
  const exp = { strikes: rows.map((r) => +r[0]) };
  for (const m of ['gex', 'dex', 'vex', 'cex']) {
    const ci = at(`call_${m}`), pi = at(`put_${m}`);
    if (ci < 0 || pi < 0) continue;
    exp[`${m}C`] = rows.map((r) => tvM(r[ci]));
    exp[`${m}P`] = rows.map((r) => tvM(r[pi]));
    exp[m] = rows.map((r) => tvM((+r[ci] || 0) + (+r[pi] || 0)));
  }
  const best = (arr, cmp) => { let k = null, v = null; (arr || []).forEach((x, j) => { if (x !== null && (v === null || cmp(x, v))) { v = x; k = exp.strikes[j]; } }); return v ? k : null; };
  const t = f.totals || {};
  return {
    minute: String(f.minute || ''), spot: tvNum(f.spot), totals: { gex: tvM(t.gex), dex: tvM(t.dex), vex: tvM(t.vex), cex: tvM(t.cex) }, exposure: exp,
    callWall: best(exp.gexC, (x, v) => x > v), putWall: best(exp.gexP, (x, v) => x < v), node: best(exp.gex, (x, v) => Math.abs(x) > Math.abs(v)),
  };
}

/** $M -> "+$1.25B" / "−$420M" (signed: the sign always shows). */
function tvMoney(m) {
  if (m === null || m === undefined || !Number.isFinite(+m)) return '—';
  const a = Math.abs(+m), sign = +m > 0 ? '+' : +m < 0 ? '−' : '';
  return a >= 1000 ? `${sign}$${(a / 1000).toFixed(2)}B` : `${sign}$${a >= 10 ? a.toFixed(0) : a.toFixed(1)}M`;
}

/** The extra lines a day note keeps with the option levels: the brief first (what to do), then the numbers behind it:
 *  regime, totals, expected move, volatility, dealer hedging. `data` is the plan's data, with `em` (ETF dollars) if known. */
function tvOptNoteMarkdown(deep, data) {
  if (!deep) return '';
  const r = data && data.ratio, fut = (data && data.future) || '', mult = TV_MULT[fut];
  const brief = tvBriefMarkdown(tvBrief({ ...data, opt: deep }));
  const onF = (x) => (r && x !== null ? futTick(fut, x * r).toFixed(2) : String(x));
  const out = brief ? [brief, '', `**${tx('Numbers')}**`, ''] : [];
  const reg = deep.regime.sign ? `${tx(deep.regime.sign === 'negative' ? 'Negative gamma' : 'Positive gamma')}${deep.regime.vsZero ? ` · ${tx(`spot ${deep.regime.vsZero} zero gamma`)}` : ''}` : '';
  if (reg) out.push(`- **${tx('Regime')}:** ${reg}`);
  const tt = deep.totals;
  out.push(`- **${tx('Totals')}:** GEX ${tvMoney(tt.gex)} · DEX ${tvMoney(tt.dex)} · ${tx('Vanna')} ${tvMoney(tt.vex)} · ${tx('Charm')} ${tvMoney(tt.cex)}`);
  const t0 = deep.term[0];
  if (t0 && t0.em) out.push(`- **${tx('Expected move')} (${t0.expiry}):** ±${r ? (t0.em * r).toFixed(0) : t0.em} · ${onF(t0.low)} – ${onF(t0.high)}`);
  const vol = [t0 && t0.iv !== null ? `ATM IV ${t0.iv}%` : '', deep.ivRank ? `${tx('IV rank')} ${deep.ivRank.rank} · ${tx('IV percentile')} ${deep.ivRank.pct}` : '',
    deep.shape ? tx(`Term ${deep.shape}`) : '', deep.skew30 !== null ? `25Δ skew ${deep.skew30}` : ''].filter(Boolean).join(' · ');
  if (vol) out.push(`- **${tx('Volatility')}:** ${vol}`);
  if (deep.hedge.length) {
    out.push('', `| ${tx('Move')} | ${fut || data.ticker} | ${tx('Dealers')} | $ |${mult && r ? ` ${fut} ${tx('contracts')} |` : ''}`, `|--:|--:|---|--:|${mult && r ? '--:|' : ''}`);
    for (const h of deep.hedge) {
      const c = mult && r && h.usd !== null ? ` ${Math.round((h.usd * 1e6) / (h.spot * r * mult)).toLocaleString('en-US')} |` : '';
      out.push(`| ${h.move > 0 ? '+' : ''}${h.move}% | ${onF(h.spot)} | ${tx(h.usd > 0 ? 'buy' : 'sell')} | ${tvMoney(h.usd)} |${c}`);
    }
  }
  return out.join('\n');
}

// ---------- the levels as a price ladder ----------

/** What a price means, in one line: the first of its names that has something to say, the walls and flips first. */
const TV_RUNG_NOTES = [
  [['Call wall'], 'Most call gamma: the usual ceiling. Once price is above it, watch it as support.'],
  [['Put wall'], 'Most put gamma: the usual floor. A clean break can speed the fall.'],
  [['Zero gamma', 'Flip', 'Hau flip'], 'Above it dealers tend to damp moves, below it they add to them.'],
  [['Magnet'], 'The front expiry pulls here: price can drift back to it into the close.'],
  [['Gamma call'], 'A large call gamma strike: likely to slow a rise.'],
  [['Gamma put'], 'A large put gamma strike: a place to watch for a reaction on the way down.'],
  [['Long gamma'], 'Dealer hedging damps moves around here.'],
  [['Short gamma'], 'Dealer hedging adds to moves around here.'],
  [['Max pain', 'Front max pain'], 'Where the most options expire worthless. A weak pull, mostly near expiry.'],
  [['OI call', 'OI put', 'OI total'], 'Most open contracts. A marker, not a wall by itself.'],
];
function tvRungNote(names) {
  const has = new Set((names || []).map((n) => n.name));
  const hit = TV_RUNG_NOTES.find(([keys]) => keys.some((k) => has.has(k)));
  return hit ? hit[1] : '';
}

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
