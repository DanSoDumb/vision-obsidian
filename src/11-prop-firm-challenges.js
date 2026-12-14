// ---------- prop firm challenges ----------
//
// A challenge is a firm's program at one account size, with its steps in order (evaluation → sim funded → live) and
// the rules of each step. Challenges come from the list built into the plugin, PROP_FIRMS (end of this file):
// { firms: [{ name, challenges: [{ id, name, size, notes, steps: [{ name, stage, start, rules }] }] }] }.
// An account keeps a copy of its current step's rules (accountInfo[name].rules), so a newer list does not change
// past accounts. Rule fields:
//   target · maxLoss + drawdown ('static' | 'eod' trails the best end-of-day balance | 'intraday' trails the best
//   closed-trade balance) + lockAt (the line stops trailing at start + lockAt) · dailyLoss + dailyHard (fails the
//   account; otherwise it only ends the day) with dailyAfter { profitPct, amount }, dailyTiers [{ profit, amount }],
//   dailyScale { atBalance, pctOfPeakProfit } · minDays · minProfitableDays { days, minProfit } · consistency
//   (+ consistencyCushion) · maxContracts / initialContracts / sizeTiers [{ profit, max }] / profitPerContract /
//   maxContractsCap, counted in minis (microsPerContract micros = 1) · reviewDayProfit · payout (funded steps; see
//   payoutCheck): cycle { kind: qualifying_days | trading_days | calendar_days | none, days, minimumDailyProfit,
//   anchor }, availability { kind: profit_above_starting_balance | profit_above_balance_floor, balanceFloor,
//   requestPercent }, minimumRequest, maximumRequest { kind: fixed | schedule | none, amount, amounts, repeatLast },
//   profitSplit { percent, schedule: [percent for the 1st payout, 2nd, ...] }, afterPayout { balanceAction: deduct_request | reset_to_starting_balance, drawdownAction:
//   lock_at_balance (at drawdownFloor: a balance, or an amount above the start when below it) | unchanged | reset_from_starting_balance, resetCycle,
//   maximumPayoutOutcome }, and optionally maxBestDayPercent(Schedule), minimumCycleProfit(Schedule),
//   firstPayoutCycleProfitExempt, requirePositiveCycleProfitAfterFirst, minimumBalance, maximumPayouts,
//   minimumElapsedHours, newProfitPercentOfRequest.

const DRAWDOWN_LABELS = { static: 'Fixed from the start', eod: 'Trailing, end of day', intraday: 'Trailing, intraday (closed trades)' };
const STAGE_LABELS = { evaluation: 'Evaluation', sim_funded: 'Sim funded', live_funded: 'Live funded' };
const MICRO_ROOTS = new Set(['MNQ', 'MES', 'MYM', 'M2K', 'MCL', 'MGC', 'SIL', 'MBT', 'MET', 'M6E']);
const sizeLabel = (n) => (n >= 1000 ? `${Math.round(n / 100) / 10}K` : String(n));
const positive = (v) => { const n = Number(v); return v !== null && v !== '' && v !== undefined && Number.isFinite(n) && n > 0 ? n : null; };
/** The market a firm on the list trades: 'cfd' or 'futures' (the default). */
const firmMarket = (firm) => (firm && firm.market === 'cfd' ? 'cfd' : 'futures');
const stageKind = (stage) => (stage === 'evaluation' ? 'eval' : 'funded');
/** Obsidian's text fields only accept text (numbers are ignored), so every value goes in as a string. */
const fieldText = (v) => (v === null || v === undefined ? '' : String(v));

// Each firm's logo (an image URL), by its name on the list; filled from art/firm when the plugin loads (loadBundledArt).
let FIRM_LOGOS = {};
/** Each firm's colour, read from its mark, for its tile on Add account. Black or white marks get a quiet one of their own. */
const FIRM_LABELS = { 'MyFundedFutures': 'MFFU', 'FFN': 'Funded Futures Network' };
/** The name a firm is shown by. The list's own name stays the key that accounts and prices use. */
const firmLabel = (name) => FIRM_LABELS[name] || name;
const FIRM_TINTS = {
  'MyFundedFutures': '#E0B04A', 'Lucid Trading': '#7C93B8', 'Tradeify': '#12E45C', 'Take Profit Trader': '#E4573D',
  'FundedNext Futures': '#7B5CFF', 'FundedNext': '#7B5CFF', 'Apex Trader Funding': '#1E3CFF', 'Topstep': '#A8AFB8',
  'FTMO Futures': '#D8DCE2', 'FTMO': '#D8DCE2', 'FFN': '#C9A227', 'TradeDay': '#45C6C8',
  'Bulenox': '#0A78B8', 'Phidias Propfirm': '#5566B8', 'Earn2Trade': '#FF7A00', 'The5ers Futures': '#CBB89A', 'The5ers': '#CBB89A',
  'Elite Trader Funding': '#4DE68A', 'GOAT Funded Futures': '#2F6BFF', 'Legends Trading': '#F26A21', 'The Trading Pit': '#A77BF3',
};
// the import platforms' marks, by platform choice id (art/platform, listed in art.json under "platforms")
let PLATFORM_LOGOS = {};

/** A logo that is a circle or a rounded square on a clear background leaves empty corners in a square tile. Such a
 *  logo is cropped to its shape and set on its own edge colour, so the tile is filled; a mark drawn on a clear
 *  background (a glyph) and a logo that is already square are kept as they are. Gives an image URL. */
function filledLogo(image) {
  try {
    const w = image.naturalWidth, h = image.naturalHeight;
    if (!w || !h) return image.src;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d');
    g.drawImage(image, 0, 0);
    const px = g.getImageData(0, 0, w, h).data;
    const alpha = (x, y) => px[(y * w + x) * 4 + 3];
    if ([[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]].every(([x, y]) => alpha(x, y) > 200)) return image.src; // square already
    let x0 = w, y0 = h, x1 = -1, y1 = -1, solid = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (alpha(x, y) > 40) { solid++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return image.src;
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
    // a disc fills ~79% of its box; a disc with its mark cut out (Bulenox's "b") less, but its outline still meets
    // the middle of each side of its box while the box's corners stay clear
    const opaque = (x, y) => alpha(Math.min(w - 1, Math.max(0, x)), Math.min(h - 1, Math.max(0, y))) > 200;
    const outline = [[x0 + (bw >> 1), y0 + 2], [x0 + 2, y0 + (bh >> 1)], [x1 - 2, y0 + (bh >> 1)], [x0 + (bw >> 1), y1 - 2]].every(([x, y]) => opaque(x, y))
      && [[x0 + 1, y0 + 1], [x1 - 1, y0 + 1], [x0 + 1, y1 - 1], [x1 - 1, y1 - 1]].every(([x, y]) => !opaque(x, y));
    const square = Math.abs(bw - bh) <= 0.08 * Math.max(bw, bh);
    const shape = square && (solid / (bw * bh) >= 0.7 || (outline && solid / (bw * bh) >= 0.4));
    if (!shape) return image.src;
    // the shape's own colour, just inside its edge on four sides
    let r = 0, gr = 0, b = 0, n = 0;
    for (const [x, y] of [[x0 + (bw >> 1), y0 + 3], [x0 + 3, y0 + (bh >> 1)], [x1 - 3, y0 + (bh >> 1)], [x0 + (bw >> 1), y1 - 3]]) {
      const i = (y * w + x) * 4;
      if (px[i + 3] > 200) { r += px[i]; gr += px[i + 1]; b += px[i + 2]; n++; }
    }
    if (!n) return image.src;
    const out = document.createElement('canvas');
    out.width = out.height = 128;
    const o = out.getContext('2d');
    o.fillStyle = `rgb(${Math.round(r / n)}, ${Math.round(gr / n)}, ${Math.round(b / n)})`;
    o.fillRect(0, 0, 128, 128);
    // white inside the shape, so a mark cut out of it (shown through as the background) stays white
    o.fillStyle = '#fff';
    o.beginPath();
    o.ellipse(64, 64, 62, 62, 0, 0, Math.PI * 2);
    o.fill();
    o.drawImage(image, x0, y0, bw, bh, 0, 0, 128, 128);
    return out.toDataURL('image/png');
  } catch (e) {
    return image.src;
  }
}

/** A challenge's plan: its name without the account size ("50K Trading Combine · DLL Off" -> "Trading Combine · DLL Off"). */
const planName = (ch) => String(ch.name).replace(/(^|\s)\$?\d+(?:\.\d+)?K(?=\s|$)/i, ' ').replace(/\s{2,}/g, ' ').replace(/^[\s·]+|[\s·]+$/g, '').trim() || 'Standard';
/** The funded paths that share a challenge's evaluation: the challenge itself (Standard) and the ones named
 *  "<its name> · <path>" at the same size with the same evaluation steps. Topstep's XFA Consistency payout path is
 *  one: it is chosen at activation, after the Combine is passed, so it is not a plan of its own. */
function fundedPaths(firm, ch) {
  const evals = (c) => JSON.stringify(c.steps.filter((st) => st.stage === 'evaluation'));
  const all = (firm && firm.challenges) || [];
  const sibling = (base, c) => c !== base && c.size === base.size && c.name.startsWith(`${base.name} · `) && evals(base) !== '[]' && evals(c) === evals(base);
  const base = all.find((c) => sibling(c, ch)) || ch;
  return [{ name: 'Standard', challenge: base }, ...all.filter((c) => sibling(base, c)).map((c) => ({ name: c.name.slice(base.name.length + 3), challenge: c }))];
}

/** A firm's plans in the list's order, each with its account sizes smallest first: [{ name, challenges }]. A funded
 *  path (see fundedPaths) stays with the plan it follows. */
function firmPlans(firm) {
  const plans = new Map();
  for (const ch of ((firm && firm.challenges) || []).filter((c) => fundedPaths(firm, c)[0].challenge === c)) {
    const name = planName(ch);
    if (!plans.has(name)) plans.set(name, []);
    plans.get(name).push(ch);
  }
  return [...plans].map(([name, challenges]) => ({ name, challenges: [...challenges].sort((a, b) => a.size - b.size) }));
}
/** "12 plans · $25K to $150K": how many challenges a firm has, and its smallest and largest account. */
function firmSummary(firm) {
  const sizes = firmPlans(firm).flatMap((x) => x.challenges).map((c) => c.size).filter((n) => n > 0);
  if (!sizes.length) return '';
  const lo = Math.min(...sizes), hi = Math.max(...sizes);
  const count = `${sizes.length} ${sizes.length === 1 ? 'plan' : 'plans'}`;
  return lo === hi ? `${count} · $${sizeLabel(lo)}` : `${count} · $${sizeLabel(lo)} to $${sizeLabel(hi)}`;
}
/** "Trades on Tradovate, NinjaTrader, Rithmic": the platforms a firm lets you trade on, or '' when the list has none. */
function firmPlatforms(firm) {
  const list = (firm && Array.isArray(firm.platforms) ? firm.platforms : []).filter(Boolean);
  return list.length ? `Trades on ${list.join(', ')}` : '';
}
/** The balance a funded step needs before its first payout can be requested, or null when it has no payout rules:
 *  the payout floor (or the start) plus the minimum request, grossed up when only part of the profit can be taken,
 *  and never under the firm's minimum balance or the start plus the cycle's minimum profit. */
function firstPayoutBalance(step) {
  const policy = step && step.rules && step.rules.payout;
  if (!policy) return null;
  const start = Number(step.start) || 0;
  const a = policy.availability || {};
  const floor = a.kind === 'profit_above_balance_floor' && Number.isFinite(Number(a.balanceFloor)) ? Number(a.balanceFloor) : start;
  const share = (Number(a.requestPercent) || 100) / 100;
  const minCycle = policy.minimumCycleProfitSchedule ? nthOf(policy.minimumCycleProfitSchedule.amounts, 1, policy.minimumCycleProfitSchedule.repeatLast) : positive(policy.minimumCycleProfit);
  return Math.max(floor + (Number(policy.minimumRequest) || 0) / share, positive(policy.minimumBalance) || 0, start + (minCycle || 0));
}

/** The first funded step of a challenge (the one "Log funded" starts on), or -1 when it has none. */
const fundedStep = (ch) => ch.steps.findIndex((st) => st.stage !== 'evaluation');

/** { firm, challenge } for a catalog challenge id, or null. */
function catalogChallenge(catalog, id) {
  for (const firm of (catalog && catalog.firms) || []) for (const challenge of firm.challenges || []) if (challenge.id === id) return { firm, challenge };
  return null;
}
/** A step of a catalog challenge -> the rule set an account keeps. */
function rulesFromStep(firm, challenge, index) {
  const step = challenge.steps[index];
  return { ...step.rules, firm: firm.name, challenge: challenge.name, challengeId: challenge.id, step: index, stepName: step.name,
    stage: step.stage, size: challenge.size, steps: challenge.steps.map((s) => s.name) };
}
/** The daily loss limit for a day that starts at `dayStart`; it can change with profit (dailyAfter, dailyTiers, dailyScale). */
function dailyLimitFor(rules, start, dayStart, peakEodProfit) {
  let limit = positive(rules.dailyLoss);
  if (!limit) return null;
  const profit = dayStart - start;
  if (rules.dailyAfter && profit >= ((positive(rules.size) || start) * rules.dailyAfter.profitPct) / 100) limit = rules.dailyAfter.amount;
  for (const t of rules.dailyTiers || []) if (profit >= t.profit) limit = t.amount;
  if (rules.dailyScale && dayStart >= rules.dailyScale.atBalance && peakEodProfit > 0) limit = (peakEodProfit * rules.dailyScale.pctOfPeakProfit) / 100;
  return limit;
}
/** The most contracts (minis) allowed at this profit, or null when the step has no size rule. */
function maxContractsFor(rules, profit) {
  if (rules.sizeTiers && rules.sizeTiers.length) {
    let max = positive(rules.initialContracts) || positive(rules.maxContracts);
    for (const t of rules.sizeTiers) if (profit >= t.profit) max = t.max;
    return max || null;
  }
  if (positive(rules.profitPerContract)) {
    const max = (positive(rules.initialContracts) || 1) + Math.floor(Math.max(0, profit) / rules.profitPerContract);
    return positive(rules.maxContractsCap) ? Math.min(max, rules.maxContractsCap) : max;
  }
  return positive(rules.maxContracts) || positive(rules.initialContracts) || null;
}
const contractsIn = (t, rules) => (MICRO_ROOTS.has(String(t.symbol || '').toUpperCase()) ? t.qty / (positive(rules.microsPerContract) || 10) : t.qty);

// The payouts recorded in the settings; the plugin points this at them when it loads, and challengeStatus reads them.
let payoutsSource = () => [];
/** What a payout paid you: `received` (after the firm's split) when it was requested here, else the amount typed in. */
/** Where the max loss locks after a payout: the list gives it as an amount above the start (100) or as the balance
 *  itself (50,100 for a 50K account); a value at or above the starting balance is read as the balance. */
const lockedLine = (start, floor) => { const f = Number(floor) || 0; return f >= start && f > 0 ? f : start + f; };
const payoutReceived = (p) => (Number.isFinite(p.received) ? p.received : Number(p.amount) || 0);
const addDays = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
const nthOf = (list, n, repeatLast) => (!list || !list.length ? null : n <= list.length ? list[n - 1] : repeatLast === false ? null : list[list.length - 1]);

/** A funded step's payout rules: the account's own copy, or the list's for accounts set up before it had them. */
function payoutPolicyOf(rules) {
  if (!rules || rules.stage === 'evaluation') return null;
  if (rules.payout) return rules.payout;
  const found = rules.challengeId ? catalogChallenge(PROP_FIRMS, rules.challengeId) : null;
  const step = found && found.challenge.steps[rules.step || 0];
  return (step && step.stage !== 'evaluation' && step.rules.payout) || null;
}

/** Whether a funded account can take a payout now, and how much. s: { start, balance, days (Map date -> P&L),
 *  cycleStart (first day of this payout cycle, '' = from the start), paidCount, lastPayout, firstTrade, today }. */
function payoutCheck(policy, s) {
  const nth = s.paidCount + 1;
  const cycle = [...s.days].filter(([d]) => !s.cycleStart || d >= s.cycleStart).sort((a, b) => a[0].localeCompare(b[0]));
  const cycleNet = sum(cycle.map(([, v]) => v));
  const checks = [];
  const check = (label, value, ok, calc, more) => checks.push({ label, value, ok: !!ok, ...(calc ? { calc } : {}), ...(more || {}) });
  const c = policy.cycle || { kind: 'none' };
  if (c.kind === 'qualifying_days') {
    const n = cycle.filter(([, v]) => v >= (Number(c.minimumDailyProfit) || 0.01)).length;
    check(`Winning days (${moneyUsd(Number(c.minimumDailyProfit) || 0)}+)`, `${n} of ${c.days}`, n >= c.days, null, { need: Math.max(0, c.days - n), unit: 'winning', min: moneyUsd(Number(c.minimumDailyProfit) || 0) });
  } else if (c.kind === 'trading_days') check('Trading days', `${cycle.length} of ${c.days}`, cycle.length >= c.days, null, { need: Math.max(0, c.days - cycle.length), unit: 'trading' });
  else if (c.kind === 'calendar_days') {
    const from = c.anchor === 'first_trade' ? (cycle.length ? cycle[0][0] : '') : s.cycleStart || s.firstTrade;
    const n = from ? Math.max(0, daysBetween(from, s.today)) : 0;
    check('Days in this cycle', `${n} of ${c.days}`, !!from && n >= c.days, null, { need: Math.max(0, c.days - n), unit: 'calendar' });
  }
  const pct = policy.maxBestDayPercentSchedule ? nthOf(policy.maxBestDayPercentSchedule.percents, nth, policy.maxBestDayPercentSchedule.repeatLast) : positive(policy.maxBestDayPercent);
  if (pct) {
    const best = cycle.length ? Math.max(...cycle.map(([, v]) => v)) : 0;
    const share = cycleNet > 0 && best > 0 ? (best / cycleNet) * 100 : null;
    check(`Consistency (best day ${pct}% max)`, share === null ? 'no profit yet' : `${Math.round(share)}%`, share !== null && share <= pct + 1e-9, consistencyPlan({ best, net: cycleNet, limit: pct }));
  }
  const minCycle = policy.minimumCycleProfitSchedule ? nthOf(policy.minimumCycleProfitSchedule.amounts, nth, policy.minimumCycleProfitSchedule.repeatLast) : positive(policy.minimumCycleProfit);
  if (minCycle && !(policy.firstPayoutCycleProfitExempt && nth === 1)) check(`Profit this cycle (${moneyUsd(minCycle)}+)`, moneyUsd(Math.round(cycleNet * 100) / 100), cycleNet >= minCycle - 1e-9);
  if (policy.requirePositiveCycleProfitAfterFirst && nth > 1) check('Profit since the last payout', moneyUsd(Math.round(cycleNet * 100) / 100), cycleNet > 0);
  if (positive(policy.minimumBalance)) check(`Balance (${moneyUsd(policy.minimumBalance)}+)`, moneyUsd(Math.round(s.balance)), s.balance >= policy.minimumBalance - 1e-9);
  if (positive(policy.maximumPayouts)) check('Payouts left', `${Math.max(0, policy.maximumPayouts - s.paidCount)} of ${policy.maximumPayouts}`, s.paidCount < policy.maximumPayouts);
  if (positive(policy.minimumElapsedHours) && s.lastPayout) {
    const hours = Math.max(0, daysBetween(s.lastPayout, s.today)) * 24;
    check(`Time since the last payout (${policy.minimumElapsedHours} h)`, `${hours} h`, hours >= policy.minimumElapsedHours);
  }
  const a = policy.availability || {};
  const floor = a.kind === 'profit_above_balance_floor' && Number.isFinite(Number(a.balanceFloor)) ? Number(a.balanceFloor) : s.start;
  let max = (Math.max(0, s.balance - floor) * (Number(a.requestPercent) || 100)) / 100;
  const m = policy.maximumRequest || { kind: 'none' };
  const cap = m.kind === 'fixed' ? Number(m.amount) : m.kind === 'schedule' ? nthOf(m.amounts, nth, m.repeatLast) : m.kind === 'first_fixed_then_none' && nth === 1 ? Number(m.amount) : null;
  if (Number.isFinite(cap) && cap !== null) max = Math.min(max, cap);
  if (positive(policy.newProfitPercentOfRequest)) max = Math.min(max, (Math.max(0, cycleNet) * 100) / policy.newProfitPercentOfRequest);
  max = Math.floor(max * 100) / 100;
  const min = Number(policy.minimumRequest) || 0;
  check(min ? `Available to request (${moneyUsd(min)} minimum)` : 'Available to request', moneyUsd(max), max > 0 && max >= min - 1e-9);
  const ps = policy.profitSplit || {};
  const scheduled = Array.isArray(ps.schedule) && ps.schedule.length ? Number(nthOf(ps.schedule, nth, true)) : NaN; // a split that rises with the payout number (Phidias Premium)
  const split = Number.isFinite(scheduled) ? scheduled : Number.isFinite(Number(ps.percent)) ? Number(ps.percent) : 100;
  return { eligible: checks.every((x) => x.ok), checks, max, min, cap: Number.isFinite(cap) ? cap : null, split, nth, cycleStart: s.cycleStart, cycleNet, floor, policy };
}

/** How far a funded account is from its next payout, from a payoutCheck() result and the balance now. `needBalance` is
 *  the balance that satisfies every condition about money (minimum request, minimum balance, profit in the cycle);
 *  `toGo` what is still missing; `others` the unmet conditions money alone does not settle (days, consistency, the
 *  number of payouts, time since the last one), so the bar never reads as the only gate. */
function payoutProgress(payout, balance) {
  if (!payout || !payout.policy) return null;
  const p = payout.policy, share = (Number((p.availability || {}).requestPercent) || 100) / 100;
  const min = payout.min || 0, cycleNet = payout.cycleNet || 0, short = (want) => balance + Math.max(0, want - cycleNet);
  const wants = [payout.floor + (min || 0.01) / share];
  if (positive(p.minimumBalance)) wants.push(p.minimumBalance);
  const minCycle = p.minimumCycleProfitSchedule ? nthOf(p.minimumCycleProfitSchedule.amounts, payout.nth, p.minimumCycleProfitSchedule.repeatLast) : positive(p.minimumCycleProfit);
  // a threshold of a cent just means "be in profit": a condition to name, not money to put on the bar
  if (minCycle >= 1 && !(p.firstPayoutCycleProfitExempt && payout.nth === 1)) wants.push(short(minCycle));
  if (positive(p.newProfitPercentOfRequest)) wants.push(short((min * p.newProfitPercentOfRequest) / 100));
  const needBalance = Math.round(Math.max(...wants) * 100) / 100;
  const money = /^(Profit this cycle|Balance \(|Available to request)/;
  const others = payout.checks.filter((c) => !c.ok && (!money.test(c.label) || (minCycle > 0 && minCycle < 1 && /^Profit this cycle/.test(c.label))));
  return { needBalance, toGo: Math.max(0, Math.round((needBalance - balance) * 100) / 100), others, eligible: payout.eligible };
}
/** One unmet condition in a few words. */
function payoutNeedText(c, lang) {
  const vi = lang === 'vi';
  if (c.need > 0 && c.unit === 'winning') return vi ? `thêm ${c.need} ngày lãi (${c.min}+)` : `${c.need} more winning ${c.need === 1 ? 'day' : 'days'} (${c.min}+)`;
  if (c.need > 0 && c.unit === 'trading') return vi ? `thêm ${c.need} ngày giao dịch` : `${c.need} more trading ${c.need === 1 ? 'day' : 'days'}`;
  if (c.need > 0 && c.unit === 'calendar') return vi ? `thêm ${c.need} ngày` : `${c.need} more ${c.need === 1 ? 'day' : 'days'} in the cycle`;
  const best = c.label.match(/^Consistency \(best day (\d+(?:\.\d+)?)% max\)/);
  if (best) return vi ? `ngày tốt nhất tối đa ${best[1]}% (hiện ${c.value})` : `best day at most ${best[1]}% of profit (now ${c.value})`;
  if (/^Profit since the last payout|^Profit this cycle \(\$0(\.\d+)?\+\)/.test(c.label)) return vi ? 'có lãi kể từ lần payout trước' : 'a profit since the last payout';
  if (/^Payouts left/.test(c.label)) return vi ? 'đã hết lượt payout' : 'no payouts left on this plan';
  return `${c.label}: ${c.value}`;
}

/** Where an account stands against its step's rules, from its trades in order; null when it has no rules.
 *  The trading day is the trade's date, the same day the calendar and daily stats use. */
// A screen asks for an account's challenge state from every card, picker row and badge it draws: the answer is kept
// with the list of trades it was worked out from (a fresh list is made for each draw), for that account, day, rules and
// payouts. The object returned is shared: read it, never change it.
const CHALLENGE_STATUS = new WeakMap();
function challengeStatus(name, trades, accountInfo, today = isoDay(new Date()), payouts = payoutsSource()) {
  const info = (accountInfo && accountInfo[name]) || {};
  if (!info.rules) return null;
  let kept = CHALLENGE_STATUS.get(trades);
  if (!kept || kept.size !== trades.length) { kept = { size: trades.length, by: new Map() }; CHALLENGE_STATUS.set(trades, kept); }
  const key = JSON.stringify([name, today, info, (payouts || []).filter((x) => x.account === name)]);
  if (!kept.by.has(key)) kept.by.set(key, workChallengeStatus(name, trades, accountInfo, today, payouts));
  return kept.by.get(key);
}
function workChallengeStatus(name, trades, accountInfo, today, payouts) {
  const info = (accountInfo && accountInfo[name]) || {};
  const rules = info.rules;
  if (!rules) return null;
  const start = info.start !== undefined && info.start !== '' && Number.isFinite(Number(info.start)) ? Number(info.start) : (rules.size || 0);
  const maxLoss = positive(rules.maxLoss), target = positive(rules.target), minDays = positive(rules.minDays), consistency = positive(rules.consistency);
  const lock = rules.lockAt !== null && rules.lockAt !== undefined && rules.lockAt !== '' && Number.isFinite(Number(rules.lockAt)) ? start + Number(rules.lockAt) : Infinity;
  let fixedLine = null; // where a payout locked the max loss
  const lineFrom = (high) => (maxLoss ? (fixedLine !== null ? fixedLine : Math.min(lock, high - maxLoss)) : -Infinity);
  const list = accountTrades(trades, name);
  let balance = start, peak = start, eodPeak = start, line = lineFrom(start), day = null, dayPnl = 0, dayLimit = dailyLimitFor(rules, start, start, 0);
  let breachedOn = '', reason = '';
  const days = new Map(), softHits = [], oversize = [], reviewDays = [];
  const closeDay = () => { if (day !== null && positive(rules.reviewDayProfit) && dayPnl >= rules.reviewDayProfit) reviewDays.push(day); };
  // payouts come out after their day's trading; what happens next follows the step's payout rules
  const policy = payoutPolicyOf(rules), after = (policy && policy.afterPayout) || {};
  const paid = (payouts || []).filter((x) => x.account === name && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date))).sort((x, y) => String(x.date).localeCompare(String(y.date)));
  let taken = 0, paidTotal = 0, cycleStart = '', lastPayout = '';
  const takePayouts = (beforeDay) => {
    while (taken < paid.length && (beforeDay === null || paid[taken].date < beforeDay)) {
      const x = paid[taken++];
      const amount = Number(x.amount) || 0;
      paidTotal += amount;
      lastPayout = x.date;
      if (after.balanceAction === 'reset_to_starting_balance') balance = start;
      else balance -= amount;
      if (after.drawdownAction === 'lock_at_balance') { fixedLine = lockedLine(start, after.drawdownFloor); line = fixedLine; }
      else if (after.drawdownAction === 'reset_from_starting_balance') { fixedLine = null; peak = eodPeak = balance; line = lineFrom(balance); }
      if (after.resetCycle !== false) cycleStart = addDays(x.date, 1);
      if (!breachedOn && maxLoss && balance <= line + 1e-9) { breachedOn = x.date; reason = 'a payout took it to the max loss'; }
    }
  };
  for (const t of list) {
    if (t.date !== day) {
      closeDay();
      if (day !== null) eodPeak = Math.max(eodPeak, balance);
      takePayouts(t.date);
      day = t.date;
      dayPnl = 0;
      if (rules.drawdown === 'eod') line = lineFrom(eodPeak);
      dayLimit = dailyLimitFor(rules, start, balance, eodPeak - start);
    }
    const allowed = maxContractsFor(rules, balance - start);
    if (allowed && contractsIn(t, rules) > allowed + 1e-9) oversize.push({ date: t.date, time: t.time, symbol: t.symbol, qty: t.qty, allowed });
    const p = netPnl(t);
    balance += p;
    dayPnl += p;
    days.set(t.date, (days.get(t.date) || 0) + p);
    if (!breachedOn && maxLoss && balance <= line + 1e-9) { breachedOn = t.date; reason = 'hit the max loss'; }
    if (dayLimit && dayPnl <= -dayLimit + 1e-9) {
      if (rules.dailyHard && !breachedOn) { breachedOn = t.date; reason = 'hit the daily loss limit'; }
      else if (!rules.dailyHard && !softHits.includes(t.date)) softHits.push(t.date);
    }
    if (rules.drawdown === 'intraday') { peak = Math.max(peak, balance); line = lineFrom(peak); }
  }
  closeDay();
  const afterClose = day !== null && day < today;
  if (rules.drawdown === 'eod' && afterClose) { eodPeak = Math.max(eodPeak, balance); line = lineFrom(eodPeak); } // the line moves up after the close
  takePayouts(null);
  const todayLimit = day === today ? dayLimit : dailyLimitFor(rules, start, balance, Math.max(eodPeak, afterClose ? balance : eodPeak) - start);
  const net = balance - start;
  const dayValues = [...days.values()];
  const bestDay = dayValues.length ? Math.max(...dayValues) : 0;
  const share = net > 0 && bestDay > 0 ? (bestDay / net) * 100 : null;
  const consistencyLimit = consistency ? consistency + (positive(rules.consistencyCushion) || 0) : null;
  const consistencyOk = !consistency || (share !== null && share <= consistencyLimit + 1e-9);
  const mp = rules.minProfitableDays && positive(rules.minProfitableDays.days) ? rules.minProfitableDays : null;
  const profitableDays = mp ? dayValues.filter((v) => v >= (Number(mp.minProfit) || 0.01)).length : null;
  const todayPnl = days.get(today) || 0;
  const targetHit = !!target && net >= target - 1e-9;
  const daysOk = !minDays || days.size >= minDays;
  const profitableOk = !mp || profitableDays >= mp.days;
  return {
    rules, start, balance, net, target, progress: target ? net / target : null, targetHit,
    maxLoss, line: maxLoss ? line : null, room: maxLoss ? balance - line : null, drawdown: rules.drawdown || 'static',
    dailyLoss: todayLimit, dailyHard: !!rules.dailyHard, todayPnl, todayRoom: todayLimit ? todayLimit + todayPnl : null, softHits,
    daysTraded: days.size, minDays, daysOk, minProfitableDays: mp, profitableDays, profitableOk,
    bestDay, consistency, consistencyLimit, consistencyShare: share, consistencyOk,
    maxContractsNow: maxContractsFor(rules, net), oversize, reviewDays,
    lastTrade: list.length ? list[list.length - 1].date : '',
    breachedOn, reason, ready: !breachedOn && targetHit && daysOk && consistencyOk && profitableOk,
    payouts: paid, paidTotal, received: sum(paid.map(payoutReceived)),
    payout: policy ? payoutCheck(policy, { start, balance, days, cycleStart, paidCount: paid.length, lastPayout, firstTrade: list.length ? list[0].date : '', today }) : null,
  };
}
/** Plain-language lines for the rules a step has beyond the editable fields (in Vietnamese when the language is). */
function extraRuleLines(r) {
  const out = [], vi = LANG === 'vi';
  const say = (en, v) => (vi ? v : en);
  if (r.dailyAfter) out.push(say(`Daily loss limit becomes ${moneyUsd(r.dailyAfter.amount)} once profit reaches ${r.dailyAfter.profitPct}% of the account.`, `Giới hạn lỗ ngày thành ${moneyUsd(r.dailyAfter.amount)} khi lợi nhuận đạt ${r.dailyAfter.profitPct}% tài khoản.`));
  for (const t of r.dailyTiers || []) out.push(say(`Daily loss limit becomes ${moneyUsd(t.amount)} from ${moneyUsd(t.profit)} profit.`, `Giới hạn lỗ ngày thành ${moneyUsd(t.amount)} từ mức lãi ${moneyUsd(t.profit)}.`));
  if (r.dailyScale) out.push(say(`From a ${moneyUsd(r.dailyScale.atBalance)} balance, the daily loss limit is ${r.dailyScale.pctOfPeakProfit}% of the best end-of-day profit.`, `Từ số dư ${moneyUsd(r.dailyScale.atBalance)}, giới hạn lỗ ngày bằng ${r.dailyScale.pctOfPeakProfit}% lợi nhuận cuối ngày cao nhất.`));
  const contracts = (n) => say(`${n} contract${Number(n) === 1 ? '' : 's'}`, `${n} hợp đồng`);
  if (r.sizeTiers && r.sizeTiers.length) out.push(say(`Position size: ${contracts(r.initialContracts || r.maxContracts || '?')}, then ${r.sizeTiers.map((t) => `${t.max} from ${moneyUsd(t.profit)} profit`).join(', ')}.`, `Khối lượng: ${contracts(r.initialContracts || r.maxContracts || '?')}, rồi ${r.sizeTiers.map((t) => `${t.max} từ mức lãi ${moneyUsd(t.profit)}`).join(', ')}.`));
  if (positive(r.profitPerContract)) out.push(say(`Position size: ${contracts(r.initialContracts || 1)}, +1 per ${moneyUsd(r.profitPerContract)} profit${positive(r.maxContractsCap) ? `, up to ${r.maxContractsCap}` : ''}.`, `Khối lượng: ${contracts(r.initialContracts || 1)}, +1 cho mỗi ${moneyUsd(r.profitPerContract)} lãi${positive(r.maxContractsCap) ? `, tối đa ${r.maxContractsCap}` : ''}.`));
  if (positive(r.consistencyCushion)) out.push(say(`Consistency has a ${r.consistencyCushion}% cushion.`, `Consistency được nới thêm ${r.consistencyCushion}%.`));
  if (positive(r.reviewDayProfit)) out.push(say(`A day above ${moneyUsd(r.reviewDayProfit)} profit triggers a live review.`, `Một ngày lãi trên ${moneyUsd(r.reviewDayProfit)} sẽ bị quỹ xét duyệt.`));
  if (positive(r.microsPerContract)) out.push(say(`${r.microsPerContract} micros count as 1 contract.`, `${r.microsPerContract} micro tính là 1 hợp đồng.`));
  return [...out, ...payoutRuleLines(payoutPolicyOf(r))];
}
/** A step's payout rules in words (in Vietnamese when the language is). The last line, when there is one, is what
 *  happens after a payout. */
function payoutRuleLines(policy) {
  if (!policy) return [];
  const out = [], vi = LANG === 'vi';
  const say = (en, v) => (vi ? v : en);
  const c = policy.cycle || {};
  const cycle = c.kind === 'qualifying_days' ? say(`${c.days} winning days of ${moneyUsd(c.minimumDailyProfit || 0)}+`, `${c.days} ngày lãi từ ${moneyUsd(c.minimumDailyProfit || 0)}`)
    : c.kind === 'trading_days' ? say(`${c.days} trading days`, `${c.days} ngày giao dịch`)
      : c.kind === 'calendar_days' ? say(`${c.days} days${c.anchor === 'first_trade' ? ' from the first trade' : ''}`, `${c.days} ngày${c.anchor === 'first_trade' ? ' kể từ lệnh đầu tiên' : ''}`) : '';
  const pct = positive(policy.maxBestDayPercent) || (policy.maxBestDayPercentSchedule ? policy.maxBestDayPercentSchedule.percents.join('% / ') : null);
  out.push(say(`Payouts: ${[cycle ? `${cycle} per payout` : 'no waiting days', pct ? `best day ${pct}% of the cycle's profit at most` : ''].filter(Boolean).join(', ')}.`,
    `Payout: ${[cycle ? `${cycle} cho mỗi lần payout` : 'không cần chờ ngày', pct ? `ngày tốt nhất tối đa ${pct}% lợi nhuận của chu kỳ` : ''].filter(Boolean).join(', ')}.`));
  const a = policy.availability || {};
  const m = policy.maximumRequest || {};
  const max = m.kind === 'fixed' ? say(`up to ${moneyUsd(m.amount)}`, `tối đa ${moneyUsd(m.amount)}`)
    : m.kind === 'schedule' ? say(`up to ${m.amounts.map((x) => moneyUsd(x)).join(', ')}${m.repeatLast === false ? '' : ' (then the last)'}`, `tối đa ${m.amounts.map((x) => moneyUsd(x)).join(', ')}${m.repeatLast === false ? '' : ' (sau đó giữ mức cuối)'}`) : '';
  const above = a.kind === 'profit_above_balance_floor' ? say(`the profit above a ${moneyUsd(a.balanceFloor)} balance`, `phần lãi trên số dư ${moneyUsd(a.balanceFloor)}`) : say('the profit', 'lợi nhuận');
  const share = policy.profitSplit ? policy.profitSplit.percent : 100;
  out.push(say(`You can request ${a.requestPercent && a.requestPercent !== 100 ? `${a.requestPercent}% of ` : ''}${above}${max ? `, ${max}` : ''}${policy.minimumRequest ? `, ${moneyUsd(policy.minimumRequest)} minimum` : ''}; your share is ${share}%.`,
    `Bạn có thể rút ${a.requestPercent && a.requestPercent !== 100 ? `${a.requestPercent}% ` : ''}${above}${max ? `, ${max}` : ''}${policy.minimumRequest ? `, tối thiểu ${moneyUsd(policy.minimumRequest)}` : ''}; bạn nhận ${share}%.`));
  const af = policy.afterPayout || {};
  const parts = [];
  if (af.balanceAction === 'reset_to_starting_balance') parts.push(say('the balance goes back to the start', 'số dư về lại mức ban đầu'));
  // (the list gives the lock as an amount above the start, like 100, or as the balance itself, like 50,100)
  const floor = Number(af.drawdownFloor) || 0;
  if (af.drawdownAction === 'lock_at_balance') {
    parts.push(!floor ? say('the max loss locks at the starting balance', 'mức lỗ tối đa khoá ở số dư ban đầu')
      : floor >= 1000 ? say(`the max loss locks at a ${moneyUsd(floor)} balance`, `mức lỗ tối đa khoá ở số dư ${moneyUsd(floor)}`)
        : say(`the max loss locks at ${moneyUsd(floor)} above the starting balance`, `mức lỗ tối đa khoá ở ${moneyUsd(floor)} trên số dư ban đầu`));
  }
  if (af.drawdownAction === 'reset_from_starting_balance') parts.push(say('the max loss starts again from the start', 'mức lỗ tối đa tính lại từ đầu'));
  if (positive(policy.maximumPayouts)) {
    const then = af.maximumPayoutOutcome === 'conclude_account' ? say('the account closes', 'tài khoản đóng lại')
      : af.maximumPayoutOutcome === 'eligible_for_live_review' ? say('you move to a live account', 'bạn được chuyển lên tài khoản live') : say('no more payouts', 'không còn payout');
    parts.push(say(`after ${policy.maximumPayouts} payouts ${then}`, `sau ${policy.maximumPayouts} lần payout thì ${then}`));
  }
  if (parts.length) out.push(say(`After a payout ${parts.join('; ')}.`, `Sau mỗi lần payout: ${parts.join('; ')}.`));
  return out;
}

function careerStats(trades, accounts, accountInfo, payouts) {
  const st = computeStats(trades);
  const pnl = trades.map(netPnl);
  const days = [...dailyResults(trades)].map(([date, d]) => ({ date, pnl: d.pnl }));
  const pick = (cmp) => days.reduce((best, d) => (best === null || cmp(d.pnl, best.pnl) ? d : best), null);
  // a blown account is gone: it stays in the trade statistics, but its balance no longer counts as money you hold
  const statuses = new Map(accounts.map((a) => [a, accountStatus(a, trades, accountInfo)]));
  const blown = accounts.filter((a) => statuses.get(a).blown);
  const passed = accounts.filter((a) => !statuses.get(a).blown && statuses.get(a).passed); // a passed stage is closed: its next stage holds the money
  const balances = accounts.filter((a) => !blown.includes(a) && !passed.includes(a)).map((a) => accountBalance(a, trades, accountInfo, payouts)).filter(Boolean);
  const paid = (payouts || []).filter((p) => accounts.includes(p.account));
  return {
    ...st,
    bestDay: pick((a, b) => a > b), worstDay: pick((a, b) => a < b),
    biggestWin: pnl.length ? Math.max(0, ...pnl) : 0, biggestLoss: pnl.length ? Math.min(0, ...pnl) : 0,
    balance: balances.length ? sum(balances.map((b) => b.balance)) : null,
    startBalance: sum(balances.map((b) => b.start)), balanceAccounts: balances.length, accounts: accounts.length,
    payouts: sum(paid.map(payoutReceived)), payoutCount: paid.length,
    blownAccounts: blown.length, passedAccounts: passed.length, activeAccounts: accounts.length - blown.length - passed.length,
  };
}

