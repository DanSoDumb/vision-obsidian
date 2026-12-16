// ---------- pure logic (also used by the tests) ----------

const sign = (t) => (t.direction === 'long' ? 1 : -1);
const grossPnl = (t) => (t.exit - t.entry) * sign(t) * t.qty * t.pointValue;
/** What the prices say the trade made, after fees. */
const computedPnl = (t) => grossPnl(t) - t.fees;
/** Net P&L. A result typed in by hand (pnlOverride: the figure the broker shows, fees included) wins over the maths. */
const netPnl = (t) => (Number.isFinite(t.pnlOverride) ? t.pnlOverride : computedPnl(t));

function rMultiple(t) {
  if (t.stop === null) return null;
  const perUnit = (t.entry - t.stop) * sign(t);
  return perUnit > 0 ? netPnl(t) / (perUnit * t.qty * t.pointValue) : null;
}

// two ISO days compare as plain strings (the same order the collator gives digits), so the collator is only asked
// about times on one day, or odd dates: a new "date time" string per comparison was a good part of a screen's draw
const byTime = (a, b) => {
  if (a.date !== b.date) return typeof a.date === 'string' && typeof b.date === 'string' && a.date.length === 10 && b.date.length === 10 ? (a.date < b.date ? -1 : 1) : `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`);
  return a.time === b.time ? 0 : `${a.time}`.localeCompare(`${b.time}`);
};
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

/** Average RR: for one account, the average winning trade ÷ the average losing trade (total profit ÷ total loss
 *  would be the profit factor, which also counts how often you win). Several accounts together show the plain
 *  average of the accounts' figures. An account with losses but no win counts as 0. One with no loss yet has no
 *  average loss, so its winners' R-multiples stand in (reward ÷ the risk its stops set); with no stops either it
 *  has no figure and is left out. Returns { rr, accounts } — rr is null when no account has a figure. */
function rewardRisk(trades) {
  const byAccount = new Map();
  for (const t of trades) {
    const key = t.account || '';
    if (!byAccount.has(key)) byAccount.set(key, []);
    byAccount.get(key).push(t);
  }
  const ratios = [];
  for (const list of byAccount.values()) {
    const pnl = list.map(netPnl);
    const wins = pnl.filter((p) => p > 0), losses = pnl.filter((p) => p < 0);
    if (losses.length) { ratios.push(wins.length ? (sum(wins) / wins.length) / (-sum(losses) / losses.length) : 0); continue; }
    // no loss yet: the risk is what the stops put at stake, so the winners' R-multiples stand in
    const rs = list.filter((t) => netPnl(t) > 0).map(rMultiple).filter((r) => r !== null);
    if (rs.length) ratios.push(sum(rs) / rs.length);
  }
  return { rr: ratios.length ? sum(ratios) / ratios.length : null, accounts: ratios.length };
}

/** "Avg win RR": the average R-multiple of the winning trades (reward over the risk their stop set). The one definition the Dashboard, the
 *  Journal and Analytics share. Winners without a stop are left out; null when no winner has one. */
function avgWinR(trades) {
  const rs = trades.filter((t) => netPnl(t) > 0).map((t) => rMultiple(t)).filter((r) => r !== null && Number.isFinite(r));
  return rs.length ? sum(rs) / rs.length : null;
}

function computeStats(trades) {
  const pnl = [...trades].sort(byTime).map(netPnl);
  const be = MONEY_FX.breakEven > 0 ? MONEY_FX.breakEven : 0; // a win or loss smaller than the break-even range counts as break-even
  const wins = pnl.filter((p) => p > be);
  const losses = pnl.filter((p) => p < -be);
  const rs = trades.map(rMultiple).filter((r) => r !== null);
  let equity = 0, peak = 0, maxDrawdown = 0;
  for (const p of pnl) {
    equity += p;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, peak - equity);
  }
  const decided = wins.length + losses.length;
  return {
    trades: trades.length, wins: wins.length, losses: losses.length, net: sum(pnl),
    winRate: decided ? (wins.length / decided) * 100 : 0,
    profitFactor: losses.length ? sum(wins) / -sum(losses) : null,
    avgWin: wins.length ? sum(wins) / wins.length : 0,
    avgLoss: losses.length ? sum(losses) / losses.length : 0,
    expectancy: trades.length ? sum(pnl) / trades.length : 0,
    avgR: rs.length ? sum(rs) / rs.length : null, // average R-multiple (needs stops); the rank formula uses it
    rr: rewardRisk(trades).rr, rrAccounts: rewardRisk(trades).accounts,
    maxDrawdown,
  };
}

/** "$1,250", "$5,131.10", "−$717.56": whole dollars stay whole; an amount with cents always shows both digits. */
// the two number formats are made once: toLocaleString builds a new formatter on every call, and a screen formats
// thousands of amounts
const MONEY_WHOLE = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const MONEY_CENTS = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** The currency the journal shows amounts in (Appearance → Money), and the break-even range: set by applyAppearanceExtras. */
const MONEY_FX = { symbol: '$', rate: 1, whole: false, breakEven: 0 };
/** The home ruler's ticks: wins rise from a midline, losses fall, each sized by R when every trade has one (else by
 *  net P&L), on a square-root scale so one big trade doesn't flatten the rest. half = the tallest tick, in px. */
function rulerTicks(rows, half = 30, breakEven = 0) {
  const useR = rows.length > 0 && rows.every((x) => Number.isFinite(x.r));
  const val = (x) => (useR ? x.r : x.pnl);
  const max = Math.max(1e-9, ...rows.map((x) => Math.abs(val(x)) || 0));
  return rows.map((x) => {
    const v = val(x) || 0;
    const kind = Math.abs(x.pnl) <= breakEven ? 'be' : x.pnl > 0 ? 'win' : 'loss';
    const h = kind === 'be' ? 3 : Math.max(4, Math.round(Math.sqrt(Math.abs(v) / max) * half));
    return { kind, h, unit: useR ? 'R' : '$' };
  });
}

/** The colour class of a result: green, red, or the break-even colour when it is zero or inside the break-even range (Style > Money). */
const pnlClass = (n) => (n === 0 || Math.abs(n) <= MONEY_FX.breakEven ? 'tvj-even' : n < 0 ? 'tvj-neg' : 'tvj-pos');
/** An amount in dollars, always (prop firm rules and plan prices stay in dollars). */
const moneyUsd = (n) => {
  const abs = Math.abs(n);
  const cents = Math.round(abs * 100) % 100 !== 0;
  return `${n < 0 ? '−' : ''}$${(cents ? MONEY_CENTS : MONEY_WHOLE).format(abs)}`;
};
/** An amount in the chosen currency: the figures are kept in dollars and converted when shown. */
const money = (n) => {
  if (MONEY_FX.rate === 1 && MONEY_FX.symbol === '$') return moneyUsd(n);
  const abs = Math.abs(n * MONEY_FX.rate);
  const cents = !MONEY_FX.whole && Math.round(abs * 100) % 100 !== 0;
  return `${n < 0 ? '−' : ''}${MONEY_FX.symbol}${(cents ? MONEY_CENTS : MONEY_WHOLE).format(MONEY_FX.whole ? Math.round(abs) : abs)}`;
};
const yamlString = (s) => JSON.stringify(s);
const yamlList = (xs) => `[${xs.map(yamlString).join(', ')}]`;
const safeName = (s) => s.replace(/[\\/:*?"<>|#^[\]]/g, '-').trim();
const tradeFileName = (t) => `${t.date} ${t.time.replace(':', '')} ${safeName(t.symbol)} ${t.direction}.md`;

/** Trades journaled without being taken: a setup you saw but missed, or one from a backtest. They are written and
 *  reviewed like any trade, but stay out of every total: P&L, the calendar, accounts, the rank and the tracker. */
const TRADE_KINDS = { missed: 'Missed', backtest: 'Backtest' };
const isCounted = (t) => !(t && TRADE_KINDS[t.kind]);

/** The links that put a trade in its place in Obsidian's graph: its day note and its account's note, written as
 *  properties so a rename only has to rewrite the frontmatter. */
function tradeLinks(t, folder) {
  const base = folder ? `${folder}/` : '';
  const out = { dayNote: `[[${base}Days/${t.date}|${t.date}]]` };
  if (t.account) out.accountNote = `[[${base}Accounts/${daySlug(t.account)}|${t.account}]]`;
  return out;
}

function tradeToMarkdown(t, folder) {
  const r = rMultiple(t);
  const front = [
    'type: tv-trade', `id: ${yamlString(t.id)}`, `date: ${t.date}`, `time: ${yamlString(t.time)}`,
    `symbol: ${yamlString(t.symbol)}`, `direction: ${t.direction}`, `entry: ${t.entry}`, `exit: ${t.exit}`,
    `stop: ${t.stop === null ? '' : t.stop}`, `qty: ${t.qty}`, `pointValue: ${t.pointValue}`, `fees: ${t.fees}`,
    `duration: ${Number.isFinite(t.duration) && t.duration > 0 ? Math.round(t.duration) : ''}`,
    `market: ${t.market === 'cfd' ? 'cfd' : 'futures'}`, `pnlOverride: ${Number.isFinite(t.pnlOverride) ? t.pnlOverride : ''}`,
    `pnl: ${Number(netPnl(t).toFixed(2))}`, `r: ${r === null ? '' : Number(r.toFixed(2))}`,
    `account: ${yamlString(t.account)}`, `setups: ${yamlList(t.setups || [])}`, `tags: ${yamlList(t.tags)}`,
    `mistakes: ${yamlList(t.mistakes)}`, `reviewed: ${t.reviewed}`,
  ];
  const links = tradeLinks(t, folder);
  front.splice(front.findIndex((l) => l.startsWith('account:')) + 1, 0, ...Object.entries(links).map(([k, v]) => `${k}: ${yamlString(v)}`));
  if (t.entries && t.entries.length > 1) front.splice(front.indexOf(`qty: ${t.qty}`) + 1, 0, `entries: ${yamlList(t.entries)}`);
  // partial exits (scaling out), "20:56:29 · 1 @ 29529.25" each, after the exit price they average to
  if (t.exits && t.exits.length > 1) front.splice(front.findIndex((l) => l.startsWith('exit:')) + 1, 0, `exits: ${yamlList(t.exits)}`);
  // a P&L typed in directly (one trade, or the whole day) has no prices: its entry and exit are written as 0
  if (t.pnlOnly) front.splice(front.findIndex((l) => l.startsWith('pnlOverride:')) + 1, 0, 'pnlOnly: true');
  if (Number.isFinite(t.moveBe)) front.splice(front.findIndex((l) => l.startsWith('stop:')) + 1, 0, `moveBe: ${t.moveBe}`);
  // the take-profit price you aimed for, when given (the share card can draw it)
  if (Number.isFinite(t.target)) front.splice(front.findIndex((l) => l.startsWith('stop:')) + 1, 0, `target: ${t.target}`);
  if (TRADE_KINDS[t.kind]) front.splice(1, 0, `kind: ${t.kind}`);
  // the review from the form, written only when given: a grade, whether the plan was followed, how it felt
  const review = [];
  if (TRADE_GRADES.includes(t.grade)) review.push(`grade: ${yamlString(t.grade)}`);
  if (t.followedPlan === true || t.followedPlan === false) review.push(`followedPlan: ${t.followedPlan}`);
  if (t.feelings && t.feelings.length) review.push(`feelings: ${yamlList(t.feelings)}`);
  if (t.playbook) review.push(`playbook: ${yamlString(t.playbook)}`);
  for (const key of ['targets', 'confluences', 'confirmations', 'bonus']) if (t[key] && t[key].length) review.push(`${key}: ${yamlList(t[key])}`);
  if (TRADE_POST_LOSS[t.postLoss]) review.push(`postLoss: ${t.postLoss}`);
  // the setup's rules this trade kept and broke (see setupRules)
  for (const key of ['rulesKept', 'rulesBroken']) if (t[key] && t[key].length) review.push(`${key}: ${yamlList(t[key])}`);
  // the excursions (points against you and for you while it was open) and why it ended
  if (Number.isFinite(t.mae)) review.push(`mae: ${t.mae}`);
  if (Number.isFinite(t.mfe)) review.push(`mfe: ${t.mfe}`);
  if (t.exitReason) review.push(`exitReason: ${yamlString(t.exitReason)}`);
  if (review.length) front.splice(front.findIndex((l) => l.startsWith('reviewed:')), 0, ...review);
  const body = ['## Thesis', t.thesis || '_—_', '', '## Notes', t.notes || '_—_'];
  if (t.review.length) {
    body.push('', '## Review');
    for (const a of t.review) body.push(`- **${a.question}** ${a.answer}`);
  }
  return `---\n${front.join('\n')}\n---\n\n${body.join('\n')}\n`;
}

/** A trade's setups: `setups` (a list), and `setup` from notes written before a trade could have several. */
function setupsOf(fm) {
  const list = (v) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => String(x).trim()).filter(Boolean);
  return [...new Set([...list(fm.setups), ...list(fm.setup)])];
}

// Ready-made setups and mistakes for the review's tagging step, so a trade can be tagged without typing names first.
// Settings → Ready-made tags can replace them (settings.tagPresets = { setups, mistakes }). The names are what gets
// written to the trade notes, so they are never translated.
/** Futures tick sizes: how fine each contract's price moves (and so how many decimals it is quoted with). */
const TICK_SIZES = { NQ: 0.25, MNQ: 0.25, ES: 0.25, MES: 0.25, RTY: 0.1, M2K: 0.1, YM: 1, MYM: 1, GC: 0.1, MGC: 0.1, CL: 0.01, MCL: 0.01, SI: 0.005 };
const FX_CODES = 'USD EUR GBP JPY CHF AUD NZD CAD SGD HKD NOK SEK DKK MXN ZAR TRY PLN CNH CZK HUF'.split(' ');
const CFD_TWO_DECIMALS = /^(XAU|NAS100|US100|USTEC|NDX|SP500|US500|SPX|US30|DJ30|DJI|GER40|GER30|DE40|DE30|DAX|UK100|FTSE|JP225|NIKKEI|HK50|AUS200|FRA40|EU50|US2000|BTC|ETH|SOL|XRP|LTC|DOGE|BNB|ADA)/;

/** 'jpy' for a yen pair, 'fx' for any other FX pair (CFD market, two currency codes), else ''. */
function fxKind(t) {
  const sym = String((t && t.symbol) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!t || t.market !== 'cfd' || sym.length < 6 || sym.length > 9 || !FX_CODES.includes(sym.slice(0, 3)) || !FX_CODES.includes(sym.slice(3, 6))) return '';
  return sym.slice(0, 6).includes('JPY') ? 'jpy' : 'fx';
}

/** How many decimals this trade's instrument is quoted with, or null when it is not known: futures from the tick size
 *  of the contract (NQ 2, YM 0, GC 1, SI 3); CFDs by kind (FX pairs 5, JPY pairs 3, gold/indices/crypto 2, silver 3). */
function priceDigits(t) {
  const sym = String((t && t.symbol) || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!sym) return null;
  if (t.market === 'cfd') {
    if (/^XAG/.test(sym)) return 3;
    if (CFD_TWO_DECIMALS.test(sym)) return 2;
    const fx = fxKind(t);
    return fx === 'jpy' ? 3 : fx ? 5 : null;
  }
  const tick = [sym, sym.replace(/\d+$/, ''), sym.replace(/[FGHJKMNQUVXZ]\d{1,2}$/, '')].map((k) => TICK_SIZES[k]).find(Boolean);
  return tick ? (String(tick).split('.')[1] || '').length : null;
}

/** A price as people read it: futures and stocks to two decimals (an average of several fills is 29,640.92, not
 *  29,640.916667), small FX prices to five. Give the trade as `t` and the price keeps its instrument's own decimals
 *  (EURUSD 1.08500, USDJPY 151.234, NQ 21,460.25, YM 39,512). */
function tickPrice(v, t) {
  const n = Number(v);
  const d = t ? priceDigits(t) : null;
  if (d !== null) return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  return n.toLocaleString('en-US', { maximumFractionDigits: Math.abs(n) >= 100 ? 2 : 5 });
}

/** A price as the trade lists show it: the same as everywhere else (thousands separators, the instrument's decimals),
 *  so an average of several fills reads 28,190.54, not 28190.53947368421 (the note keeps the exact number). */
function shownPrice(v, t) {
  const n = Number(v);
  return Number.isFinite(n) ? tickPrice(n, t) : String(v ?? '—');
}

/** A partial fill as the note writes it ("10:55 · 1 @ 21460.25"), with its price read like every other price. */
function legText(s, t) {
  return String(s).replace(/@\s*(-?\d[\d.]*)\s*$/, (m, n) => (Number.isFinite(Number(n)) ? `@ ${tickPrice(n, t)}` : m));
}

/** The planned reward:risk of a trade, |target − entry| ÷ |entry − stop|, or null unless both levels are set on the
 *  right sides (long: stop < entry < target; short: target < entry < stop). */
function plannedRR(t) {
  const e = Number(t.entry), s = Number(t.stop), g = Number(t.target);
  if (t.stop == null || t.target == null || t.stop === '' || t.target === '' || ![e, s, g].every(Number.isFinite)) return null;
  const ok = t.direction === 'short' ? g < e && e < s : s < e && e < g;
  return ok ? Math.abs(g - e) / Math.abs(e - s) : null;
}

/** The move of a trade in the unit its instrument is quoted in: pips on FX pairs (0.0001, yen pairs 0.01), else points. */
function moveUnit(t) {
  const fx = fxKind(t);
  return fx ? { name: 'pips', size: fx === 'jpy' ? 0.01 : 0.0001 } : { name: 'pts', size: 1 };
}

/** A trade's prices in one line for lists: "21,460.25 → 21,472.50 · SL 21,440.25 · TP 21,500.00". Empty for a P&L-only
 *  trade or one without both prices; stop and target only when set. */
function priceLine(t) {
  const has = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
  if (t.pnlOnly || !has(t.entry) || !has(t.exit)) return '';
  const out = [`${tickPrice(t.entry, t)} → ${tickPrice(t.exit, t)}`];
  if (has(t.stop)) out.push(`SL ${tickPrice(t.stop, t)}`);
  if (has(t.target)) out.push(`TP ${tickPrice(t.target, t)}`);
  return out.join(' · ');
}

/** A trade's size as it is said: futures give the count, CFDs name the unit (1 lot, 0.5 lots, 2 lots). */
function sizeText(t) {
  return `${t.qty}${t.market === 'cfd' ? (Number(t.qty) === 1 ? ' lot' : ' lots') : ''}`;
}

/** R as every trade screen writes it: a real minus (−1.25R), a plus on a gain, no sign on a zero. */
function rLabel(r, digits = 2) {
  const n = Number(r);
  if (r === null || r === undefined || !Number.isFinite(n)) return '—';
  const a = Number(Math.abs(n).toFixed(digits));
  return `${a > 0 ? (n > 0 ? '+' : '−') : ''}${a.toFixed(digits)}R`;
}

/** A trade in one spec-sheet line, as a hardware maker labels a part: MNQ · SHORT · 23 CT · 28,216 → 28,236 · −1.05R.
 *  `side` is the direction as the screen says it (translated by the caller); `r` is the R multiple or null. */
function specLine(t, r = null, side = t.direction) {
  const parts = [String(t.symbol || '—').toUpperCase(), String(side || '').toUpperCase()].filter(Boolean);
  if (!t.pnlOnly) {
    if (Number(t.qty) > 0) parts.push(t.market === 'cfd' ? sizeText(t).toUpperCase() : `${t.qty} CT`);
    if (t.entry != null && t.exit != null && t.entry !== '' && t.exit !== '') parts.push(`${shownPrice(t.entry, t)} → ${shownPrice(t.exit, t)}`);
  }
  if (r !== null && r !== undefined && Number.isFinite(Number(r))) parts.push(rLabel(r));
  return parts.join(' · ');
}

/** Each account's own anodized colour, picked from its name so it is the same on every screen and every computer. */
const ACCOUNT_TONES = ['#8fcaff', '#6f86ff', '#b48cff', '#5fe0d0', '#c3ccd8', '#ff8f7f', '#f0c75a', '#ff86d6'];
function accountTone(name) {
  const s = String(name || '');
  let h = 7;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 1000003;
  return ACCOUNT_TONES[h % ACCOUNT_TONES.length];
}

/** A trade's grade, best first. */
const TRADE_GRADES = ['A+', 'A', 'B', 'C', 'F'];
/** How a trade felt: what kept you steady, and what got in the way. Written to the note as they are. */
const TRADE_FEELINGS = {
  good: ['Patient', 'Disciplined', 'Focused', 'Calm', 'Confident', 'Rule-following', 'Selective', 'Prepared'],
  bad: ['FOMO', 'Revenge', 'Overconfident', 'Impatient', 'Fearful', 'Greedy', 'Distracted', 'Frustrated', 'Anxious'],
};
/** The advanced review (New trade, Full): the playbook it came from (one), the liquidity it went for, the breakdown
 *  of why it was taken (confluences, confirmations, the bonus ones), and whether it came straight after a loss. */
const TRADE_PLAYBOOKS = ['Reversal', 'Continuation', 'Retracement', 'Manipulation'];
const TRADE_TARGETS = ['Call wall', 'Put wall', 'Gamma flip', 'HVN', 'LVN', 'Ledge', 'POC', 'Value area high', 'Value area low', 'Session high', 'Session low', 'Major high', 'Major low'];
const TRADE_BREAKDOWN = {
  confluences: ['GEX wall', 'Gamma flip', 'DEX bias', 'HVN', 'LVN', 'Ledge', 'POC', 'Value area edge'],
  confirmations: ['Big trades at level', 'Absorption', 'Delta divergence', 'Retest holds', 'Rejection'],
  bonus: ['Options flow aligned', 'Volume expanding', 'Higher timeframe level'],
};
/** How a trade ended, for the exit review (one per trade, written to the note as it is). */
const TRADE_EXIT_REASONS = ['Hit target', 'Hit stop', 'Trailed out', 'Break-even', 'Flow changed', 'Level failed', 'Time stop', 'News', 'Fear / manual', 'End of session'];
/** Why a day was left alone (No trade day). */
const NO_TRADE_REASONS = ['No setup', 'Waited for flow', 'Daily loss rule hit', 'Weekly target hit', 'News day', 'Tired or unwell', 'Away', 'Market closed'];
const TRADE_POST_LOSS = { none: 'No revenge trade', revenge: 'Revenge trade', planned: 'Planned re-entry' };
/** The sessions, by when they open on the New York clock. */
const TRADE_SESSIONS = { Asia: '20:00', London: '02:00', 'NY AM': '09:30', 'NY PM': '13:30' };
/** The New York clock (minutes after midnight) at a local date and time, or NaN. */
const NY_CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }); // built once: making one per call was the slowest thing on Analytics
const NY_CACHE = new Map();
function nyMinutes(date, time) {
  const key = `${date}T${time}`;
  const hit = NY_CACHE.get(key);
  if (hit !== undefined) return hit;
  const d = new Date(`${date}T${time}:00`);
  let out = NaN;
  if (Number.isFinite(d.getTime())) {
    const parts = Object.fromEntries(NY_CLOCK.formatToParts(d).map((p) => [p.type, p.value]));
    out = Number(parts.hour) * 60 + Number(parts.minute);
  }
  if (NY_CACHE.size > 20000) NY_CACHE.clear();
  NY_CACHE.set(key, out);
  return out;
}
/** The session a trade's local entry time falls in: Asia 18:00–02:00, London 02:00–07:00, NY AM 07:00–12:00,
 *  NY PM 12:00–17:00 (New York clock), or '' in the hour between. */
function tradeSession(date, time) {
  const m = nyMinutes(date, time);
  if (!Number.isFinite(m)) return '';
  return m >= 18 * 60 || m < 2 * 60 ? 'Asia' : m < 7 * 60 ? 'London' : m < 12 * 60 ? 'NY AM' : m < 17 * 60 ? 'NY PM' : '';
}
/** The local time on `date` when the New York clock reads `ny` ("HH:MM"), or '' when it doesn't that day. */
function localTimeAt(date, ny) {
  const [h, m] = ny.split(':').map(Number), want = h * 60 + m;
  for (let k = 0; k < 1440; k++) {
    const hhmm = `${String(Math.floor(k / 60)).padStart(2, '0')}:${String(k % 60).padStart(2, '0')}`;
    if (nyMinutes(date, hhmm) === want) return hhmm;
  }
  return '';
}

const PRESET_TAGS = {
  setups: ['GEX Wall Bounce', 'GEX Wall Break', 'Gamma Flip', 'DEX Shift', 'Big Trade Absorption', 'Big Trade Sweep', 'HVN Reaction',
    'LVN Rotation', 'LVN Fast Move', 'Ledge Reaction', 'POC Retest', 'Value Area Rotation', 'Failed Auction', 'Continuation', 'Reversal Pattern', 'Gamble'],
  mistakes: ['Early Entry', 'FOMO', 'Revenge Trade', 'Overtrade', 'Poor Position Sizing', 'Early TP', 'Moved Stop', 'No Stop',
    'Held a Loser', 'Against Bias', 'Traded the News', 'Outside Killzone', 'Hesitated', 'Multiple Accounts', 'Broke Daily Loss Rule',
    'Ignored GEX Level', 'Against DEX', 'Chased Into HVN', 'Entered Mid-Range', 'Faded a Big Trade', 'No Flow Confirmation'],
};
/** The rule groups of a setup's checklist, in the order they are shown. */
const RULE_GROUPS = ['Best Conditions', 'Entry', 'Invalidation', 'Risk', 'Avoid When', 'Common Mistakes'];
/** A setup's rules from settings.setupRules ({ [setup]: { [group]: [text] } }), the setup matched ignoring case:
 *  [{ group, text }] in group order, blank and repeated lines left out. */
function setupRules(settings, setup) {
  const all = (settings && settings.setupRules) || {};
  const key = Object.keys(all).find((k) => k.toLowerCase() === String(setup || '').trim().toLowerCase());
  const mine = (key && all[key]) || {};
  const seen = new Set(), out = [];
  for (const group of RULE_GROUPS) {
    for (const raw of Array.isArray(mine[group]) ? mine[group] : []) {
      const text = String(raw || '').trim();
      if (text && !seen.has(text.toLowerCase())) { seen.add(text.toLowerCase()); out.push({ group, text }); }
    }
  }
  return out;
}
/** Rules kept on one trade: only trades whose rules were ticked count (kept + broken > 0). pct is null with none. */
function tradeRules(t) {
  const kept = (t && t.rulesKept || []).length, broken = (t && t.rulesBroken || []).length;
  return { kept, broken, total: kept + broken, pct: kept + broken ? Math.round(kept / (kept + broken) * 100) : null };
}
/** Rules kept across trades (optionally of one setup): every rule ticked or missed, not money. */
function rulesKeptStats(trades, setup) {
  let kept = 0, total = 0, checked = 0, clean = 0;
  for (const t of trades) {
    if (setup && !(t.setups || []).some((s) => s.toLowerCase() === String(setup).toLowerCase())) continue;
    const r = tradeRules(t);
    if (!r.total) continue;
    checked++; kept += r.kept; total += r.total;
    if (!r.broken) clean++;
  }
  return { kept, total, checked, clean, pct: total ? Math.round(kept / total * 100) : null };
}

/** The rules-kept streak: days in a row where every trade kept its rules (no rule missed, no mistake, plan followed) and the day stayed
 *  within maxTrades (0 or unset = no limit). Days with a trade still unreviewed are not judged yet: they neither add nor break.
 *  Missed and backtest trades do not count. Money is never looked at. Returns { cur, best, days } (days judged). */
function rulesStreak(trades, maxTrades = 0) {
  const byDay = new Map();
  for (const t of trades) { if (!isCounted(t) || !t.date) continue; if (!byDay.has(t.date)) byDay.set(t.date, []); byDay.get(t.date).push(t); }
  const limit = Math.round(Number(maxTrades)) || 0;
  let cur = 0, best = 0, days = 0;
  for (const d of [...byDay.keys()].sort()) {
    const list = byDay.get(d);
    if (list.some((t) => !t.reviewed)) continue;
    days++;
    const kept = list.every((t) => !(t.rulesBroken || []).length && !(t.mistakes || []).length && t.followedPlan !== false) && !(limit > 0 && list.length > limit);
    cur = kept ? cur + 1 : 0;
    best = Math.max(best, cur);
  }
  return { cur, best, days };
}

/** The weekly statement in the trader's own voice (first person, medium length) from one week's trades: rules kept, the repeated mistake,
 *  the cleanest hour and what is still unreviewed. Money is left out on purpose. `linkOf(t)` makes a link to a trade (default: none);
 *  `week` is { n, from, to } for the heading line. The text is a draft to edit, so it ends on an open sentence. */
function weeklyStatement(trades, { vi = false, week = null, linkOf = () => '' } = {}) {
  const say = (en, v) => (vi ? v : en);
  const list = trades.filter(isCounted);
  if (!list.length) return say('I did not trade this week.', 'Tuần này mình không giao dịch.');
  const links = (ts) => ts.slice(0, 3).map(linkOf).filter(Boolean).join(', ');
  const days = new Set(list.map((t) => t.date)).size;
  const out = [];
  out.push(say(`${week ? `Week ${week.n} (${week.from} to ${week.to}). ` : ''}I took ${list.length} ${list.length === 1 ? 'trade' : 'trades'} over ${days} ${days === 1 ? 'day' : 'days'}.`,
    `${week ? `Tuần ${week.n} (${week.from} đến ${week.to}). ` : ''}Mình vào ${list.length} lệnh trong ${days} ngày.`));
  const rk = rulesKeptStats(list);
  const reviewed = list.filter((t) => t.reviewed);
  if (rk.total) {
    out.push(say(`Rules: I kept ${rk.pct}% of my rules. Every rule held on ${rk.clean} of ${rk.checked} checked ${rk.checked === 1 ? 'trade' : 'trades'}.`,
      `Quy tắc: mình giữ ${rk.pct}% quy tắc. Mọi quy tắc được giữ ở ${rk.clean}/${rk.checked} lệnh đã tick.`));
    const broke = list.filter((t) => (t.rulesBroken || []).length);
    if (broke.length) out.push(say(`I missed a rule on ${links(broke)}.`, `Mình bỏ lỡ quy tắc ở ${links(broke)}.`));
  } else if (reviewed.length) {
    const k = reviewed.filter((t) => t.followedPlan !== false).length;
    out.push(say(`Plan: I followed it on ${k} of ${reviewed.length} reviewed ${reviewed.length === 1 ? 'trade' : 'trades'}.`, `Kế hoạch: mình làm đúng ở ${k}/${reviewed.length} lệnh đã review.`));
  }
  const counts = new Map();
  for (const t of list) for (const m of t.mistakes || []) counts.set(m, [...(counts.get(m) || []), t]);
  const top = [...counts].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0];
  out.push(top
    ? say(`Mistake: the one I repeated most was ${top[0]} (${top[1].length} ${top[1].length === 1 ? 'time' : 'times'}), on ${links(top[1])}.`, `Lỗi: lỗi mình lặp lại nhiều nhất là ${top[0]} (${top[1].length} lần), ở ${links(top[1])}.`)
    : say('Mistake: I logged none this week.', 'Lỗi: tuần này mình không ghi lỗi nào.'));
  const byHour = new Map();
  for (const t of list) { const m = /^(\d{1,2}):/.exec(String(t.time || '')); if (m) { const h = Number(m[1]); const e = byHour.get(h) || { n: 0, clean: 0 }; e.n++; if (!(t.mistakes || []).length && !(t.rulesBroken || []).length && t.followedPlan !== false) e.clean++; byHour.set(h, e); } }
  const hours = [...byHour].filter(([, e]) => e.n >= 2 && e.clean > 0).sort((a, b) => b[1].clean / b[1].n - a[1].clean / a[1].n || b[1].n - a[1].n)[0];
  if (hours) { const hh = String(hours[0]).padStart(2, '0'); out.push(say(`Hours: my cleanest trades came around ${hh}:00 (${hours[1].clean} of ${hours[1].n} with nothing to fix).`, `Giờ: các lệnh sạch nhất của mình quanh ${hh}:00 (${hours[1].clean}/${hours[1].n} lệnh không có gì phải sửa).`)); }
  const waiting = list.filter((t) => !t.reviewed);
  if (waiting.length) out.push(say(`Still to review: ${waiting.length} ${waiting.length === 1 ? 'trade' : 'trades'}, starting with ${links(waiting)}.`, `Còn chờ review: ${waiting.length} lệnh, bắt đầu từ ${links(waiting)}.`));
  out.push(say('Next week I will ', 'Tuần tới mình sẽ '));
  return out.join('\n\n');
}

/** Where named mistakes cluster: per mistake its count by New York hour (columns in ETH order, from 18:00) and by setup, plus the days the
 *  mistake stop number was reached (stop 0 = off). Counts of mistakes, never money. Missed and backtest trades are left out. */
function mistakeHeat(trades, stop = 0, maxSetups = 6) {
  const rows = new Map(), perDay = new Map(), hourSet = new Set(), setupTotals = new Map();
  for (const t of trades) {
    if (!isCounted(t) || !(t.mistakes || []).length) continue;
    const m = nyMinutes(t.date, t.time), h = Number.isFinite(m) ? Math.floor(m / 60) : null;
    perDay.set(t.date, (perDay.get(t.date) || 0) + t.mistakes.length);
    for (const name of t.mistakes) {
      const r = rows.get(name) || { name, total: 0, byHour: {}, bySetup: {} };
      r.total++;
      if (h !== null) { r.byHour[h] = (r.byHour[h] || 0) + 1; hourSet.add(h); }
      for (const su of t.setups && t.setups.length ? t.setups : ['—']) { r.bySetup[su] = (r.bySetup[su] || 0) + 1; setupTotals.set(su, (setupTotals.get(su) || 0) + 1); }
      rows.set(name, r);
    }
  }
  const hours = [...hourSet].sort((a, b) => ((a - 18 + 24) % 24) - ((b - 18 + 24) % 24));
  const setups = [...setupTotals].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, maxSetups).map(([n]) => n);
  const list = [...rows.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  const cap = Math.max(0, Math.round(Number(stop)) || 0);
  return { rows: list, hours, setups, stop: cap, stopDays: cap ? [...perDay.values()].filter((n) => n >= cap).length : 0, days: perDay.size,
    max: Math.max(1, ...list.flatMap((r) => [...Object.values(r.byHour), ...Object.values(r.bySetup)])) };
}

/** Each judged day's level for the year heatmap, by rules kept (not money): 4 every trade clean, 3 at least 75% clean, 2 at least half,
 *  1 less. A trade is clean with no mistake, no rule missed and the plan followed. Days with an unreviewed trade, and missed or backtest
 *  trades, are not judged. Returns Map(date -> { level, clean, total }). */
function rulesDayLevels(trades) {
  const days = new Map();
  for (const t of trades) { if (!isCounted(t) || !t.date) continue; if (!days.has(t.date)) days.set(t.date, []); days.get(t.date).push(t); }
  const out = new Map();
  for (const [date, list] of days) {
    if (list.some((t) => !t.reviewed)) continue;
    const clean = list.filter((t) => !(t.mistakes || []).length && !(t.rulesBroken || []).length && t.followedPlan !== false).length;
    const r = clean / list.length;
    out.set(date, { level: r === 1 ? 4 : r >= 0.75 ? 3 : r >= 0.5 ? 2 : 1, clean, total: list.length });
  }
  return out;
}
/** The hour-of-day strip: for each New York hour (ETH order from 18:00) with trades, how many were clean and the share. */
function cleanByHour(trades) {
  const by = new Map();
  for (const t of trades) {
    if (!isCounted(t) || !t.reviewed) continue;
    const m = nyMinutes(t.date, t.time);
    if (!Number.isFinite(m)) continue;
    const h = Math.floor(m / 60), e = by.get(h) || { hour: h, n: 0, clean: 0 };
    e.n++;
    if (!(t.mistakes || []).length && !(t.rulesBroken || []).length && t.followedPlan !== false) e.clean++;
    by.set(h, e);
  }
  return [...by.values()].sort((a, b) => ((a.hour - 18 + 24) % 24) - ((b.hour - 18 + 24) % 24)).map((e) => ({ ...e, pct: Math.round(e.clean / e.n * 100) }));
}

/** The ready-made setups or mistakes (key 'setups' | 'mistakes'): your own list from Settings, or the built-in one. */
const presetTags = (settings, key) => (settings && settings.tagPresets && Array.isArray(settings.tagPresets[key]) ? settings.tagPresets[key] : PRESET_TAGS[key]);
/** Names in order with repeats left out, ignoring case ("fvg" after "FVG" is the same tag). */
function uniqueTags(names) {
  const seen = new Set();
  return names.map((x) => String(x || '').trim()).filter((x) => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase()));
}

/** Frontmatter of a trade note -> trade object, or null when the note is not a usable trade. */
function tradeFromFrontmatter(fm) {
  if (!fm || fm.type !== 'tv-trade') return null;
  const num = (v) => (v === null || v === undefined || v === '' ? NaN : Number(v));
  const list = (v) => (Array.isArray(v) ? v.map(String) : v ? [String(v)] : []);
  const t = {
    id: String(fm.id || ''), date: String(fm.date || '').slice(0, 10), time: String(fm.time || '00:00'),
    symbol: String(fm.symbol || ''), direction: fm.direction === 'short' ? 'short' : 'long',
    entry: num(fm.entry), exit: num(fm.exit), stop: Number.isFinite(num(fm.stop)) ? num(fm.stop) : null,
    moveBe: Number.isFinite(num(fm.moveBe)) ? num(fm.moveBe) : null, // the price you moved your stop to break-even at, if you did
    target: Number.isFinite(num(fm.target)) ? num(fm.target) : null, // the take-profit price, if given
    qty: num(fm.qty), pointValue: num(fm.pointValue), fees: Number.isFinite(num(fm.fees)) ? num(fm.fees) : 0,
    account: String(fm.account || ''), setups: setupsOf(fm), tags: list(fm.tags), mistakes: list(fm.mistakes),
    reviewed: fm.reviewed === true, chart: typeof fm.chart === 'string' && fm.chart ? fm.chart : '', thesis: '', notes: '', review: [],
    duration: num(fm.duration) > 0 ? num(fm.duration) : null, // seconds in the trade, when the exit time is known
    market: fm.market === 'cfd' ? 'cfd' : 'futures', pnlOverride: Number.isFinite(num(fm.pnlOverride)) ? num(fm.pnlOverride) : null,
    pnlOnly: fm.pnlOnly === true, // typed in as a P&L: no prices
    entries: list(fm.entries), // pyramid entries, "21:21:05 · 7 @ 30912" (see mergePyramid)
    exits: list(fm.exits), // partial exits, "20:56:29 · 1 @ 29529.25" (see mergePartialExits)
    kind: TRADE_KINDS[fm.kind] ? fm.kind : '', // '' for a trade you took; 'missed' or 'backtest' count nowhere (see isCounted)
    grade: TRADE_GRADES.includes(String(fm.grade)) ? String(fm.grade) : '',
    followedPlan: fm.followedPlan === true || fm.followedPlan === false ? fm.followedPlan : null,
    feelings: list(fm.feelings),
    playbook: typeof fm.playbook === 'string' ? fm.playbook : '',
    targets: list(fm.targets), confluences: list(fm.confluences), confirmations: list(fm.confirmations), bonus: list(fm.bonus),
    postLoss: TRADE_POST_LOSS[fm.postLoss] ? fm.postLoss : '',
    rulesKept: list(fm.rulesKept), rulesBroken: list(fm.rulesBroken),
    mae: Number.isFinite(num(fm.mae)) ? Math.abs(num(fm.mae)) : null, mfe: Number.isFinite(num(fm.mfe)) ? Math.abs(num(fm.mfe)) : null, // points, always positive
    exitReason: typeof fm.exitReason === 'string' ? fm.exitReason : '',
  };
  return [t.entry, t.exit, t.qty, t.pointValue].every(Number.isFinite) && t.symbol && t.date ? t : null;
}

