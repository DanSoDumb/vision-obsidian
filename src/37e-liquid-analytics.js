// ---------- Liquid Analytics: six sub-tabs, as in LiquidJournal (Overview, Performance, Time, Psychology, Insights, Risk) ----------

const AN_TABS = [['overview', 'layout-dashboard', 'Overview'], ['performance', 'target', 'Performance'], ['time', 'clock', 'Time'], ['psychology', 'brain', 'Psychology'], ['insights', 'lightbulb', 'Insights'], ['risk', 'shield-alert', 'Risk']];
/** The page: each section's key, its small line over the big heading, its heading, and what draws it. */
const AN_SECTIONS = [
  ['overview', null, null, (root, ctx) => lqAnOverview.call(ctx.view, root, ctx)],
  ['performance', 'What you trade, and which setups pay.', 'Performance', (root, ctx) => lqAnPerformance.call(ctx.view, root, ctx)],
  ['time', 'When you trade best.', 'Time', (root, ctx) => lqAnTime.call(ctx.view, root, ctx)],
  ['psychology', 'How your head shows up in the numbers.', 'Psychology', (root, ctx) => lqAnPsychology.call(ctx.view, root, ctx)],
  ['insights', 'Patterns your journal found.', 'Insights', (root, ctx) => lqAnInsights.call(ctx.view, root, ctx)],
  ['risk', 'How much you put on the line.', 'Risk', (root, ctx) => lqAnRisk.call(ctx.view, root, ctx)],
];

/** Redraws the page and keeps the scroll place (a long page must not jump to the top on a switch). */
function lqAnRedraw(view, from) {
  // a control inside a section redraws only that section; anything else redraws the page
  const sec = from && from.closest ? from.closest('[data-an]') : null;
  const again = sec && view.anRedraws && view.anRedraws.get(sec.dataset.an);
  if (again) { again(); return; }
  softRender(view);
}

/** Scrolls to a section; the pills do this, and the page keeps the active pill in step as it scrolls. */
function lqAnScrollTo(view, key) {
  const hit = (view.anSections || []).find(([k]) => k === key);
  if (!hit) return;
  if (key === 'overview') view.contentEl.scrollTo({ top: 0, behavior: 'smooth' });
  else {
    // a jump needs real heights, so every section is drawn while the page travels
    const all = view.anSections.map(([, sec]) => sec);
    for (const sec of all) sec.style.contentVisibility = 'visible';
    hit[1].scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => { for (const sec of all) sec.style.contentVisibility = ''; }, 1500);
  }
}

/** The whole Analytics page, one long scroll: the pills (sticky), then Overview, then a section for each of the others. */
function lqAnPage(view, root, base) {
  const ctx = { ...base, view };
  const nav = root.createDiv({ cls: 'tvj-lq-an-tabs' });
  // the clicked pill lights up at once; the page's own scroll then catches up, and the pills follow it again once you scroll yourself
  const seg = vkTabs(nav, AN_TABS.map(([key, icon, label]) => [key, tx(label), icon]), 'overview', (key) => { view.anLock = key; vkTabsSet(seg, key); lqAnScrollTo(view, key); });
  // the page's own header floats at the top as a sticky bar: the pills stick just under it
  const place = () => {
    const head = root.querySelector(':scope > .tvj-head');
    const stuck = !!head && window.getComputedStyle(head).position === 'sticky'; // on a phone the header scrolls away, so the pills stick at the top
    const top = 8 + (stuck ? head.offsetHeight + 10 : 0);
    nav.style.setProperty('--tvj-an-top', `${top}px`);
    root.style.setProperty('--tvj-an-scroll', `${top + nav.offsetHeight + 16}px`);
  };
  place();
  window.requestAnimationFrame(place);
  view.anSections = [];
  view.anRedraws = new Map();
  for (const [key, tagline, title, draw] of AN_SECTIONS) {
    const sec = root.createDiv({ cls: `tvj-lq-an-section is-${key}`, attr: { 'data-an': key } });
    if (title) {
      sec.createDiv({ cls: 'tvj-lq-an-tagline', text: tx(tagline) });
      sec.createEl('h2', { cls: 'tvj-lq-an-bigtitle', text: tx(title) });
    }
    view.anSections.push([key, sec]);
    // off-screen sections are not laid out or painted (styles.css); a redraw reuses the last height so the scroll does not move
    const tall = view.anHeights && view.anHeights[key];
    if (tall) sec.style.containIntrinsicSize = `auto ${tall}px`;
    draw(sec, ctx);
    const fixed = title ? 2 : 0;
    view.anRedraws.set(key, () => { while (sec.children.length > fixed) sec.lastElementChild.remove(); draw(sec, ctx); });
  }
  // the active pill follows the scroll: the last section whose top has passed the pills
  const mark = () => {
    const edge = root.getBoundingClientRect().top + (parseFloat(root.style.getPropertyValue('--tvj-an-scroll')) || 130);
    let on = 'overview';
    view.anHeights = view.anHeights || {};
    for (const [key, sec] of view.anSections) {
      const box = sec.getBoundingClientRect();
      const pad = window.getComputedStyle(sec);
      const inner = Math.round(box.height - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom));
      if (inner > 0) view.anHeights[key] = inner;
      if (box.top <= edge) on = key;
    }
    if (view.anLock) { if (on === view.anLock) view.anLock = null; else on = view.anLock; } // a clicked pill stays lit while the page scrolls to it
    vkTabsSet(seg, on);
  };
  view.anMark = mark;
  if (view.anPlace === undefined && typeof ResizeObserver !== 'undefined') { view.anPlace = place; const watch = new ResizeObserver(() => { if (view.anPlace) view.anPlace(); }); watch.observe(root); view.register(() => watch.disconnect()); }
  view.anPlace = place;
  if (!view.anWatch) {
    view.anWatch = true;
    let busy = false;
    for (const type of ['wheel', 'touchstart', 'keydown']) view.registerDomEvent(root, type, () => { view.anLock = null; }, { passive: true });
    view.registerDomEvent(root, 'scroll', () => { if (busy) return; busy = true; window.requestAnimationFrame(() => { busy = false; if (view.anMark) view.anMark(); }); }, { passive: true });
  }
}

/** One number tile: a label, a value, and an optional picture or note under it. */
function lqAnTile(parent, label, value, i, o = {}) {
  const el = parent.createDiv({ cls: `tvj-lq-home-tile tvj-lq-an-stat${o.open ? ' is-link' : ''}`, attr: { style: `--i:${i}` } });
  el.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(label) });
  const row = el.createDiv({ cls: 'tvj-lq-an-stat-row' });
  visionNumber(row.createDiv({ cls: `tvj-lq-home-num ${o.tone || ''}${o.money ? ' tvj-lq-money' : ''}` }), value);
  if (o.ring !== undefined) lqRing(row, o.ring, '', o.tone);
  if (o.bar !== undefined) el.createDiv({ cls: 'tvj-lq-an-meter' }).createDiv({ cls: `tvj-lq-an-meter-fill ${o.tone || ''}`, attr: { style: `--w:${Math.round(Math.max(0, Math.min(1, o.bar)) * 100)}%` } });
  if (o.note) el.createDiv({ cls: 'tvj-lq-home-sub', text: o.note });
  if (o.open) { el.setAttr('tabindex', '0'); el.addEventListener('click', o.open); el.addEventListener('keydown', (e) => { if (e.key === 'Enter') o.open(); }); }
  return el;
}

function lqAnOverview(root, { s, trades, cash, allItems }) {
  const view = this;
  const wins = trades.filter((t) => netPnl(t) > 0);
  const winRAvg = avgWinR(trades);
  const best = trades.reduce((a, t) => (netPnl(t) > netPnl(a) ? t : a), trades[0]);
  const worst = trades.reduce((a, t) => (netPnl(t) < netPnl(a) ? t : a), trades[0]);
  const itemOf = (t) => allItems.find((x) => x.trade === t);
  const strip = root.createDiv({ cls: 'tvj-lq-an-strip tvj-lq-an-six tvj-vh-statrow' });
  lqAnTile(strip, 'Total P&L', cash(s.net), 0, { tone: lqTone(s.net), money: true });
  lqAnTile(strip, 'Win rate', `${Math.round(s.winRate)}%`, 1, { ring: s.winRate / 100, tone: s.winRate >= 50 ? 'is-up' : 'is-down' });
  lqAnTile(strip, 'Avg win RR', winRAvg === null ? '—' : `${winRAvg.toFixed(2)}R`, 2, { bar: winRAvg === null ? 0 : winRAvg / 5, tone: 'is-up' });
  lqAnTile(strip, 'Profit factor', s.profitFactor === null ? '∞' : s.profitFactor.toFixed(2), 3, { bar: s.profitFactor === null ? 1 : s.profitFactor / 3, tone: s.profitFactor === null || s.profitFactor >= 1 ? 'is-up' : 'is-down' });
  const pick = (t) => { const it = itemOf(t); return it ? () => view.plugin.openInSide(it.file) : null; };
  lqAnTile(strip, 'Best trade', cash(netPnl(best)), 4, { tone: lqTone(netPnl(best)), money: true, note: `${best.symbol || ''} · ${best.date}`, open: pick(best) });
  lqAnTile(strip, 'Worst trade', cash(netPnl(worst)), 5, { tone: lqTone(netPnl(worst)), money: true, note: `${worst.symbol || ''} · ${worst.date}`, open: pick(worst) });

  const grid = root.createDiv({ cls: 'tvj-lq-home-grid tvj-lq-an-grid' });
  // cumulative P&L
  const eq = lqCard(grid, 'Cumulative P&L', 6, 'tvj-lq-home-curve tvj-lq-an-wide');
  const curve = underwaterCurve(trades);
  const W = 600, H = 190;
  const line = lqLine([0, ...curve.map((c) => c.total)], W, H);
  const svg = svgEl(eq.createDiv({ cls: 'tvj-lq-home-curve-plot' }), 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': tx('Cumulative P&L') });
  svgEl(svg, 'line', { x1: 0, x2: W, y1: line.y(0), y2: line.y(0), class: 'tvj-lq-home-zero' });
  svgEl(svg, 'path', { d: line.d, class: `tvj-lq-home-line ${lqTone(s.net)}`, pathLength: 1 });

  // the P&L calendar, with $ / R / % and a month either side
  const cal = lqCard(grid, null, 7, 'tvj-lq-an-wide tvj-lq-an-cal');
  const months = [...new Set(trades.map((t) => String(t.date).slice(0, 7)))].sort();
  if (!view.calMonth) view.calMonth = months.length ? months[months.length - 1] : isoDay(new Date()).slice(0, 7);
  // only this card is redrawn when the unit or the month changes (not the whole page)
  const drawCal = () => {
  cal.empty();
  const month = view.calMonth, unit = ['$', 'R', '%'].includes(view.anUnit) ? view.anUnit : '$';
  const [y, m] = month.split('-').map(Number);
  const head = cal.createDiv({ cls: 'tvj-lq-an-cal-head' });
  const words = head.createDiv();
  words.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('P&L Calendar') });
  words.createDiv({ cls: 'tvj-lq-home-sub', text: new Date(y, m - 1, 1).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'long', year: 'numeric' }) });
  const tools = head.createDiv({ cls: 'tvj-lq-an-cal-tools' });
  vkTabs(tools, ['$', 'R', '%'].map((u) => [u, u]), unit, (u) => { view.anUnit = u; drawCal(); });
  vkIconRow(tools, [['chevron-left', 'Previous month', -1], ['chevron-right', 'Next month', 1]].map(([icon, label, n]) => [icon, tx(label), () => { view.calMonth = shiftMonth(month, n); drawCal(); }]));
  cal.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Click a day to see trades') });
  const body = cal.createDiv({ cls: 'tvj-lq-an-cal-body' });
  lqCalGrid(view, body, month, trades, cash, unit);
  };
  drawCal();
}

const PERF_MIN = 5; // under this many trades a figure is faded: too few to say anything
/** A letter for a win rate: LiquidJournal grades each setup this way. */
const gradeOfRate = (wr) => (wr >= 70 ? 'A+' : wr >= 60 ? 'A' : wr >= 50 ? 'B' : wr >= 40 ? 'C' : 'F');
const pct = (n) => `${Math.round(n)}%`;

/** Rows where the bar is the win rate and the colour is the money. */
function lqRateBars(parent, rows, cash, open) {
  rows.forEach((r, i) => {
    const row = parent.createDiv({ cls: `tvj-lq-bars-row${open ? ' is-link' : ''}${r.trades < PERF_MIN ? ' is-faded' : ''}`, attr: { style: `--i:${i};--w:${Math.round(r.winRate)}%` } });
    const name = row.createDiv({ cls: 'tvj-lq-bars-name' });
    name.createDiv({ cls: 'tvj-lq-bars-title', text: r.name, attr: { title: r.name } });
    name.createDiv({ cls: 'tvj-lq-home-sub', text: `${r.trades} ${tx(r.trades === 1 ? 'trade' : 'trades')}` });
    row.createDiv({ cls: 'tvj-lq-bars-track' }).createDiv({ cls: `tvj-lq-bars-fill ${lqTone(r.net)}` });
    row.createDiv({ cls: `tvj-lq-bars-value ${lqTone(r.net)}`, text: pct(r.winRate) });
    if (open) { row.setAttr('tabindex', '0'); row.addEventListener('click', () => open(r.name)); row.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(r.name); }); }
  });
}

/** A ring cut into slices by `rows` ({ name, trades }), with the total in the middle and a key beside it. */
function lqDonut(parent, rows, total) {
  const wrap = parent.createDiv({ cls: 'tvj-lq-donut' });
  const R = 38, C = 2 * Math.PI * R;
  const svg = svgEl(wrap.createDiv({ cls: 'tvj-lq-donut-plot' }), 'svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' });
  svgEl(svg, 'circle', { cx: 50, cy: 50, r: R, class: 'tvj-lq-donut-track' });
  let acc = 0;
  rows.forEach((r, i) => {
    const len = (r.trades / total) * C;
    svgEl(svg, 'circle', { cx: 50, cy: 50, r: R, class: 'tvj-lq-donut-seg', 'stroke-dasharray': `${Math.max(0, len - 1.5).toFixed(2)} ${(C - Math.max(0, len - 1.5)).toFixed(2)}`, 'stroke-dashoffset': (-acc).toFixed(2), style: `--k:${i}` });
    acc += len;
  });
  wrap.createDiv({ cls: 'tvj-lq-donut-word', text: String(total) });
  const key = wrap.createDiv({ cls: 'tvj-lq-donut-key' });
  rows.forEach((r, i) => {
    const li = key.createDiv({ cls: 'tvj-lq-donut-li' });
    li.createSpan({ cls: 'tvj-lq-donut-dot', attr: { style: `--k:${i}` } });
    li.createSpan({ cls: 'tvj-lq-donut-name', text: r.name });
    li.createSpan({ cls: 'tvj-lq-home-sub', text: `${r.trades}` });
  });
}

/** The chips a trade carries, by kind: win rate with a chip, against the same trades without it. */
const CHIP_KINDS = [['confluences', 'Confluences'], ['confirmations', 'Confirmations'], ['bonus', 'Bonuses']];

function lqAnPerformance(root, { s, proc, open, trades, cash, hidden }) {
  const view = this;
  const grid = root.createDiv({ cls: 'tvj-lq-home-grid tvj-lq-an-grid' });
  const card = (label, i, cls, hint) => { const c = lqCard(grid, label, i, cls); if (hint) c.createDiv({ cls: 'tvj-lq-home-sub', text: tx(hint) }); return c; };
  const setupRows = groupStats(trades, (t) => ((t.setups || []).length ? t.setups : [])).sort((a, b) => b.trades - a.trades);

  // each setup graded on its win rate
  const rc = card('Playbook report card', 0, '', 'Each setup graded on its win rate');
  if (!setupRows.length) rc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });
  setupRows.slice(0, 8).forEach((r, i) => {
    const row = rc.createDiv({ cls: `tvj-lq-grade-row is-link${r.trades < PERF_MIN ? ' is-faded' : ''}`, attr: { style: `--i:${i}`, tabindex: '0' } });
    row.createDiv({ cls: `tvj-lq-grade-letter is-${gradeOfRate(r.winRate).replace('+', 'plus')}`, text: gradeOfRate(r.winRate) });
    const w = row.createDiv({ cls: 'tvj-lq-grade-words' });
    w.createDiv({ cls: 'tvj-lq-bars-title', text: r.name, attr: { title: r.name } });
    w.createDiv({ cls: 'tvj-lq-home-sub', text: `${r.trades < PERF_MIN ? `${tx('Low sample')} · ` : ''}${pct(r.winRate)} ${tx('win rate')} · ${tx('avg')} ${cash(r.expectancy)} · ${r.trades} ${tx(r.trades === 1 ? 'trade' : 'trades')}` });
    const go = () => open((n) => ({ setup: n }))(r.name);
    row.addEventListener('click', go); row.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });

  // the strategies written in the playbook: bar = win rate, colour = money
  const sc = card('Win rate by strategy', 1, 'tvj-lq-an-by', 'The strategies you wrote down: bar = win rate, colour = money');
  const strategies = groupStats(trades.filter((t) => t.playbook), (t) => t.playbook).sort((a, b) => b.trades - a.trades).slice(0, 8);
  if (strategies.length) lqRateBars(sc, strategies, cash); else sc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('No trades tagged to a strategy yet. Tag them on a trade to see which of your defined edges is working.') });

  // what you trade: market and symbol, slices by number of trades
  const wc = card('What you trade', 2, 'tvj-lq-an-trade', 'Slice size = number of trades');
  const pair = wc.createDiv({ cls: 'tvj-lq-an-two' });
  const donut = (title, rows) => { const d = pair.createDiv(); d.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(title) }); lqDonut(d, rows, trades.length); };
  donut('By market', groupStats(trades, (t) => (t.market === 'cfd' ? 'CFD' : tx('Futures'))).sort((a, b) => b.trades - a.trades));
  donut('By symbol', groupStats(trades, (t) => String(t.symbol || '—').toUpperCase()).sort((a, b) => b.trades - a.trades).slice(0, 6));

  // money by the grade you gave the trade
  const gc = card('P&L by trade grade', 3, 'tvj-lq-an-by');
  const graded = groupStats(trades.filter((t) => t.grade), (t) => t.grade).sort((a, b) => TRADE_GRADES.indexOf(a.name) - TRADE_GRADES.indexOf(b.name));
  if (graded.length) lqBars(gc, graded, open((n) => ({ grade: n })), cash); else gc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });

  // long against short
  const sides = lqCard(grid, 'Long and short', 4, 'tvj-lq-an-sides');
  const split = sides.createDiv({ cls: 'tvj-lq-an-split' });
  for (const side of ['long', 'short']) {
    const st = computeStats(trades.filter((t) => t.direction === side));
    const half = split.createDiv({ cls: 'tvj-lq-an-half is-link', attr: { tabindex: '0' } });
    half.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(side === 'long' ? 'Long' : 'Short') });
    half.createDiv({ cls: `tvj-lq-home-num ${lqTone(st.net)} tvj-lq-money`, text: cash(st.net) });
    half.createDiv({ cls: 'tvj-lq-home-sub', text: `${st.trades} · ${Math.round(st.winRate)}%` });
    half.addEventListener('click', () => open((v) => ({ side: v }))(side));
  }


  // setups against sessions: a faded cell has fewer than 5 trades
  const mc = card('Setups by session', 5, 'tvj-lq-an-wide', 'A faded cell has fewer than 5 trades.');
  const SESS = [['Asia', 'Asia'], ['London', 'London'], ['NY AM', 'NY AM'], ['NY PM', 'NY PM'], ['', 'Between']];
  const mrows = setupRows.slice(0, 8);
  if (!mrows.length) mc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });
  else {
    const mx = mc.createDiv({ cls: 'tvj-lq-an-matrix', attr: { style: `--cols:${SESS.length + 2}` } }); // a column for the names, each session and the total
    mx.createDiv({ cls: 'tvj-lq-an-mx-corner' });
    for (const [, label] of [...SESS, [0, 'Total']]) mx.createDiv({ cls: 'tvj-lq-home-eyebrow tvj-lq-an-mx-head', text: tx(label) });
    for (const r of mrows) {
      mx.createDiv({ cls: 'tvj-lq-an-mx-name', text: r.name, attr: { title: r.name } });
      for (const [key] of SESS) {
        const list = r.list.filter((t) => tradeSession(t.date, t.time) === key), net = list.reduce((a, t) => a + netPnl(t), 0);
        const cell = mx.createDiv({ cls: `tvj-lq-an-mx-cell ${list.length ? lqTone(net) : ''}${list.length && list.length < PERF_MIN ? ' is-faded' : ''}${list.length ? ' tvj-lq-money' : ''}`, text: list.length ? cash(net) : '—' });
        if (list.length) cell.setAttr('title', `${list.length} ${tx(list.length === 1 ? 'trade' : 'trades')}`);
      }
      mx.createDiv({ cls: `tvj-lq-an-mx-cell tvj-lq-money ${lqTone(r.net)}`, text: cash(r.net) });
    }
  }

  // confluences, confirmations, bonuses: your win rate with each chip against without it
  const kind = CHIP_KINDS.some(([k]) => k === view.anChip) ? view.anChip : 'confluences';
  const cc = card('Confluences that pay', 6, 'tvj-lq-an-wide', 'Most traded first: your win rate with each chip, and the gap against your trades without it. Faded: fewer than 5 trades.');
  vkTabs(cc, CHIP_KINDS.map(([k, label]) => [k, tx(label)]), kind, (k) => { view.anChip = k; lqAnRedraw(view, cc); });
  const chips = groupStats(trades, (t) => t[kind] || []).sort((a, b) => b.trades - a.trades).slice(0, 10);
  if (!chips.length) cc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });
  else {
    const tb = cc.createDiv({ cls: 'tvj-lq-an-chiptable' });
    for (const h of ['', 'Trades', 'Win rate', 'vs without', 'Avg a trade']) tb.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(h) });
    for (const r of chips) {
      const without = trades.filter((t) => !(t[kind] || []).includes(r.name));
      const wo = without.length ? computeStats(without).winRate : null, gap = wo === null ? null : r.winRate - wo;
      const low = r.trades < PERF_MIN ? ' is-faded' : '';
      tb.createDiv({ cls: `tvj-lq-bars-title${low}`, text: r.name });
      tb.createDiv({ cls: low.trim(), text: String(r.trades) });
      tb.createDiv({ cls: low.trim(), text: pct(r.winRate) });
      tb.createDiv({ cls: `${gap === null ? '' : gap >= 0 ? 'is-up' : 'is-down'}${low}`, text: gap === null ? '—' : `${gap >= 0 ? '+' : '−'}${Math.abs(Math.round(gap))} ${tx('pts')}` });
      tb.createDiv({ cls: `tvj-lq-money ${lqTone(r.expectancy)}${low}`, text: cash(r.expectancy) });
    }
  }

  // combos: tick two or more chips to see the trades that carry all of them
  const kc = card('Combos that pay', 7, 'tvj-lq-an-wide', 'Trades with all of these chips: your win rate and what each one makes. Faded: fewer than 5 trades.');
  const all = groupStats(trades, (t) => [...(t.setups || []), ...(t.confluences || []), ...(t.confirmations || []), ...(t.bonus || [])]).sort((a, b) => b.trades - a.trades).slice(0, 18);
  const picked = new Set((view.anCombo || []).filter((n) => all.some((r) => r.name === n)));
  const row = kc.createDiv({ cls: 'tvj-lq-an-chips' });
  for (const r of all) {
    const on = picked.has(r.name);
    const b = row.createEl('button', { cls: `tvj-lq-an-chip${on ? ' is-on' : ''}`, text: r.name, attr: { 'aria-pressed': String(on) } });
    b.addEventListener('click', () => { if (on) picked.delete(r.name); else picked.add(r.name); view.anCombo = [...picked]; lqAnRedraw(view, b); });
  }
  if (!all.length) kc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });
  else if (picked.size < 2) kc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Tick 2 or more chips on a trade to see which combos pay.') });
  else {
    const have = (t) => { const mine = new Set([...(t.setups || []), ...(t.confluences || []), ...(t.confirmations || []), ...(t.bonus || [])]); return [...picked].every((n) => mine.has(n)); };
    const hit = trades.filter(have), st = computeStats(hit);
    const res = kc.createDiv({ cls: `tvj-lq-an-combo${hit.length && hit.length < PERF_MIN ? ' is-faded' : ''}` });
    { const both = [...picked].join(' + '); res.createDiv({ cls: 'tvj-lq-bars-title', text: both, attr: { title: both } }); }
    res.createDiv({ cls: 'tvj-lq-home-sub', text: hit.length ? `${hit.length} ${tx(hit.length === 1 ? 'trade' : 'trades')} · ${pct(st.winRate)} ${tx('win rate')} · ${tx('avg')} ${cash(st.expectancy)}` : tx('No trade has all of these.') });
  }
}

// ----- Time: when you trade best -----
const NY_SESSIONS = [['Asia', 18 * 60, 26 * 60], ['London', 2 * 60, 7 * 60], ['NY AM', 7 * 60, 12 * 60], ['NY PM', 12 * 60, 17 * 60]];
/** "9:30 AM" or "09:30" for minutes after midnight. */
function lqClock(min, h24) {
  const m = ((Math.round(min) % 1440) + 1440) % 1440, h = Math.floor(m / 60);
  return h24 ? `${pad2(h)}:${pad2(m % 60)}` : `${h % 12 || 12}:${pad2(m % 60)} ${h < 12 ? 'AM' : 'PM'}`;
}
/** Minutes to add to a New York clock time to get the local one. */
function lqNyShift() { const ny = nyMinutes(isoDay(new Date()), '12:00'); return Number.isFinite(ny) ? ((720 - ny) % 1440 + 1440) % 1440 : 0; }
/** The minute of the day a trade was opened, on the local clock or New York's. */
function lqMinuteOf(t, zone) {
  if (zone === 'ny') return nyMinutes(t.date, t.time);
  const [h, m] = String(t.time || '').split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN;
}
const lqDur = (sec) => (sec < 60 ? `${Math.round(sec)}s` : sec < 3600 ? `${Math.round(sec / 60)}m` : `${Math.floor(sec / 3600)}h ${Math.round((sec % 3600) / 60)}m`);
/** A small row of text buttons that sets a view field and redraws. */
function lqAnToggle(view, parent, field, items, current) {
  vkTabs(parent, items.map(([k, label]) => [k, tx(label)]), current, (k) => { view[field] = k; lqAnRedraw(view, parent); });
}

function lqAnTime(root, { s, proc, open, trades, cash, hidden }) {
  const view = this;
  const zone = view.anZone === 'ny' ? 'ny' : 'my', h24 = view.anClock !== '12', metric = view.anMetric === 'win' ? 'win' : 'pnl';
  const bar = root.createDiv({ cls: 'tvj-lq-an-controls' });
  lqAnToggle(view, bar, 'anZone', [['my', 'My time'], ['ny', 'New York']], zone);
  lqAnToggle(view, bar, 'anClock', [['12', 'AM/PM'], ['24', '24h']], h24 ? '24' : '12');
  lqAnToggle(view, bar, 'anMetric', [['pnl', '$'], ['win', 'Win %']], metric);
  const shift = zone === 'ny' ? 0 : lqNyShift();
  const val = (list) => (metric === 'win' ? computeStats(list).winRate : list.reduce((a, t) => a + netPnl(t), 0));
  const show = (v) => (metric === 'win' ? pct(v) : cash(v));
  const tone = (v) => (metric === 'win' ? (v >= 50 ? 'is-up' : 'is-down') : lqTone(v));
  const stamped = trades.map((t) => ({ t, m: lqMinuteOf(t, zone) })).filter((x) => Number.isFinite(x.m));
  const grid = root.createDiv({ cls: 'tvj-lq-home-grid tvj-lq-an-grid' });
  const card = (label, i, cls, hint) => { const c = lqCard(grid, label, i, cls); if (hint) c.createDiv({ cls: 'tvj-lq-home-sub', text: tx(hint) }); return c; };

  // session clock: every half hour of the day as a spoke; the sessions sit on the rim
  const dial = card('Session clock', 0, 'tvj-lq-an-clock', 'Every half hour of the day. A bar out made money, a bar in lost it. The sessions sit on the rim.');
  const slots = Array.from({ length: 48 }, () => []);
  for (const { t, m } of stamped) slots[Math.floor((((m % 1440) + 1440) % 1440) / 30)].push(t);
  const vals = slots.map((l) => (l.length ? val(l) : null));
  const top = Math.max(1, ...vals.filter((v) => v !== null).map((v) => (metric === 'win' ? v : Math.abs(v))));
  const C0 = 130, svg = svgEl(dial.createDiv({ cls: 'tvj-lq-clock-plot' }), 'svg', { viewBox: '0 0 260 260', role: 'img', 'aria-label': tx('Session clock') });
  const pt = (min, r) => { const a = (min / 1440) * 2 * Math.PI - Math.PI / 2; return [C0 + r * Math.cos(a), C0 + r * Math.sin(a)]; };
  NY_SESSIONS.forEach(([name, from, to], i) => {
    const f = from + shift, e = to + shift, [x1, y1] = pt(f, 104), [x2, y2] = pt(e, 104), len = to - from;
    svgEl(svg, 'path', { d: `M${x1.toFixed(1)},${y1.toFixed(1)} A104,104 0 ${len > 720 ? 1 : 0} 1 ${x2.toFixed(1)},${y2.toFixed(1)}`, class: 'tvj-lq-clock-rim', style: `--k:${i}` }).appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'title')).textContent = name;
  });
  slots.forEach((l, k) => {
    const v = vals[k], min = k * 30 + 15, [x1, y1] = pt(min, 52);
    if (v === null) { svgEl(svg, 'circle', { cx: x1.toFixed(1), cy: y1.toFixed(1), r: 1.2, class: 'tvj-lq-clock-dot' }); return; }
    const len = 4 + (Math.abs(metric === 'win' ? v : v) / top) * 40, [x2, y2] = pt(min, 52 + len);
    svgEl(svg, 'line', { x1: x1.toFixed(1), y1: y1.toFixed(1), x2: x2.toFixed(1), y2: y2.toFixed(1), class: `tvj-lq-clock-spoke ${tone(v)}`, style: `animation-delay:${k * 14}ms` }).appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'title')).textContent = `${lqClock(k * 30, h24)} · ${l.length} ${tx(l.length === 1 ? 'trade' : 'trades')} ${hidden ? '' : ` · ${show(v)}`}`;
  });
  for (let h = 0; h < 24; h += 3) { const [x, y] = pt(h * 60, 122); svgEl(svg, 'text', { x: x.toFixed(1), y: y.toFixed(1), class: 'tvj-lq-clock-hour', 'text-anchor': 'middle', 'dominant-baseline': 'middle' }).textContent = pad2(h); }

  // the sessions, best first
  const rk = card('Sessions, ranked', 1, 'tvj-lq-an-ranked', `01 ${tx('made the most')}.`);
  const sess = groupStats(trades.filter((t) => tradeSession(t.date, t.time)), (t) => tradeSession(t.date, t.time)).map((r) => ({ ...r, v: val(r.list) })).sort((a, b) => (metric === 'win' ? b.v - a.v : b.net - a.net));
  if (!sess.length) rk.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });
  sess.forEach((r, i) => {
    const range = NY_SESSIONS.find(([n]) => n === r.name);
    const row = rk.createDiv({ cls: `tvj-lq-rank-row is-link${r.trades < PERF_MIN ? ' is-faded' : ''}`, attr: { style: `--i:${i}`, tabindex: '0' } });
    row.createDiv({ cls: 'tvj-lq-rank-n', text: pad2(i + 1) });
    const w = row.createDiv({ cls: 'tvj-lq-grade-words' });
    w.createDiv({ cls: 'tvj-lq-bars-title', text: tx(r.name) });
    w.createDiv({ cls: 'tvj-lq-home-sub', text: `${pct(r.winRate)} ${tx('win')} · ${r.trades} ${tx(r.trades === 1 ? 'trade' : 'trades')} · ${r.avgR === null || r.avgR === undefined ? '—' : `${r.avgR.toFixed(2)}R`} ${tx('avg')}${range ? ` · ${lqClock(range[1] + shift, h24)} - ${lqClock(range[2] + shift, h24)}` : ''}` });
    row.createDiv({ cls: `tvj-lq-bars-value ${tone(r.v)}${metric === 'pnl' ? ' tvj-lq-money' : ''}`, text: show(r.v) });
    const go = () => open((n) => ({ session: n }))(r.name);
    row.addEventListener('click', go); row.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  });

  // hour by weekday
  const hc = card('Hour by weekday', 2, 'tvj-lq-an-wide', 'A faded cell has fewer than 5 trades.');
  const DAYN = [1, 2, 3, 4, 5, 6, 0], DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const used = DAYN.filter((d) => stamped.some(({ t }) => new Date(`${t.date}T12:00:00`).getDay() === d && (d >= 1 && d <= 5)) || stamped.some(({ t }) => new Date(`${t.date}T12:00:00`).getDay() === d));
  const hours = [...new Set(stamped.map(({ m }) => Math.floor((((m % 1440) + 1440) % 1440) / 60)))].sort((a, b) => a - b);
  if (!hours.length) hc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });
  else {
    const hm = hc.createDiv({ cls: 'tvj-lq-an-heat', attr: { style: `--cols:${used.length + 2}` } });
    hm.createDiv();
    for (const d of used) hm.createDiv({ cls: 'tvj-lq-home-eyebrow tvj-lq-an-mx-head', text: tx(DAYS[DAYN.indexOf(d)]) });
    hm.createDiv({ cls: 'tvj-lq-home-eyebrow tvj-lq-an-mx-head', text: tx('Total') });
    const cell = (list) => { const v = list.length ? val(list) : null; const e = hm.createDiv({ cls: `tvj-lq-an-mx-cell ${v === null ? '' : tone(v)}${list.length && list.length < PERF_MIN ? ' is-faded' : ''}${metric === 'pnl' && v !== null ? ' tvj-lq-money' : ''}`, text: v === null ? '—' : show(v) }); if (v !== null) e.setAttr('title', `${list.length} ${tx(list.length === 1 ? 'trade' : 'trades')}`); };
    for (const h of hours) {
      hm.createDiv({ cls: 'tvj-lq-an-mx-name', text: lqClock(h * 60, h24) });
      const inHour = stamped.filter(({ m }) => Math.floor((((m % 1440) + 1440) % 1440) / 60) === h);
      for (const d of used) cell(inHour.filter(({ t }) => new Date(`${t.date}T12:00:00`).getDay() === d).map((x) => x.t));
      cell(inHour.map((x) => x.t));
    }
  }

  // how long winners and losers are held
  const dc = card('Hold time', 3, 'tvj-lq-an-by', 'Average hold of winners and losers, all trades and each session');
  const timed = trades.filter((t) => t.duration > 0);
  const avg = (l) => (l.length ? l.reduce((a, t) => a + t.duration, 0) / l.length : null);
  if (!timed.length) dc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });
  else {
    const groups = [[tx('All trades'), timed], ...NY_SESSIONS.map(([n]) => [tx(n), timed.filter((t) => tradeSession(t.date, t.time) === n)]).filter(([, l]) => l.length)];
    const longest = Math.max(1, ...groups.flatMap(([, l]) => [avg(l.filter((t) => netPnl(t) > 0)), avg(l.filter((t) => netPnl(t) < 0))]).filter((v) => v !== null));
    groups.forEach(([name, l], i) => {
      const row = dc.createDiv({ cls: 'tvj-lq-hold-row', attr: { style: `--i:${i}` } });
      row.createDiv({ cls: 'tvj-lq-bars-title', text: name, attr: { title: name } });
      for (const [cls, label, list] of [['is-up', 'Winners', l.filter((t) => netPnl(t) > 0)], ['is-down', 'Losers', l.filter((t) => netPnl(t) < 0)]]) {
        const v = avg(list), line = row.createDiv({ cls: 'tvj-lq-hold-line' });
        line.createSpan({ cls: 'tvj-lq-home-sub', text: tx(label) });
        line.createDiv({ cls: 'tvj-lq-bars-track' }).createDiv({ cls: `tvj-lq-bars-fill ${cls}`, attr: { style: `--w:${v === null ? 0 : Math.round((v / longest) * 100)}%` } });
        line.createSpan({ cls: 'tvj-lq-home-sub', text: v === null ? '—' : lqDur(v) });
      }
    });
  }
  const held = durationBuckets(trades).rows.filter((r) => r.count);
  const pc = card('P&L by hold time', 4, 'tvj-lq-an-by');
  if (held.length) lqBars(pc, held.map((r) => ({ name: r.label, trades: r.count, winRate: r.count ? (r.wins / r.count) * 100 : 0, net: r.net })), open((n) => ({ duration: n })), cash); else pc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });

  // the year by rules kept (not money), and the hour-of-day strip of clean trades
  const lvRk = rulesDayLevels(trades);
  const ycRk = lqCard(grid, 'Year by rules kept', 5, 'tvj-lq-an-by');
  if (!lvRk.size) ycRk.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Review a trade to see this.') });
  else {
    const ygRk = activityGrid(trades, []);
    for (const w of ygRk.weeks) for (const d of w) { const l = lvRk.get(d.date); d.level = l ? l.level : 0; d.clean = l; }
    view.plugin.renderHeat(ycRk, ygRk, (d) => (d.clean ? `${d.clean.clean}/${d.clean.total} ${tx('clean trades')}` : ''));
  }
  const hsRk = cleanByHour(trades);
  const hcRk = lqCard(grid, 'Clean trades by hour (New York)', 6, 'tvj-lq-an-by');
  if (!hsRk.length) hcRk.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Review a trade to see this.') });
  else {
    const strip2Rk = hcRk.createDiv({ cls: 'tvj-lq-hourstrip' });
    for (const e of hsRk) {
      const c = strip2Rk.createDiv({ cls: 'tvj-lq-hourstrip-cell', attr: { style: `--heat:${(e.pct / 100).toFixed(2)}`, title: `${String(e.hour).padStart(2, '0')}:00 · ${e.clean}/${e.n}` } });
      c.createDiv({ cls: 'tvj-lq-heat-col', text: String(e.hour).padStart(2, '0') });
      c.createDiv({ text: `${e.pct}%` });
    }
  }
}

function lqAnPsychology(root, { s, proc, open, trades, cash, hidden }) {
  const strip = root.createDiv({ cls: 'tvj-lq-an-strip tvj-lq-an-six' });
  const reviewed = trades.filter((t) => t.reviewed);
  const kept = reviewed.filter((t) => t.followedPlan === true), broke = reviewed.filter((t) => t.followedPlan === false);
  lqAnTile(strip, 'Process', proc.score === null ? '—' : `${Math.round(proc.score)}%`, 0, { bar: proc.score === null ? 0 : proc.score / 100, tone: proc.score !== null && proc.score >= 60 ? 'is-up' : 'is-down' });
  lqAnTile(strip, 'Followed the plan', reviewed.length ? `${Math.round((kept.length / Math.max(1, kept.length + broke.length)) * 100)}%` : '—', 1, { note: `${kept.length} ${tx('of')} ${kept.length + broke.length} ${tx('reviewed')}` });
  lqAnTile(strip, 'Reviewed', `${reviewed.length}/${trades.length}`, 2, { bar: trades.length ? reviewed.length / trades.length : 0 });
  const grid = root.createDiv({ cls: 'tvj-lq-home-grid tvj-lq-an-grid' });
  const card = (label, i, cls, hint) => { const c = lqCard(grid, label, i, cls); if (hint) c.createDiv({ cls: 'tvj-lq-home-sub', text: tx(hint) }); return c; };

  // each feeling: your win rate with it, next to your win rate without it; the bar shows the gap
  const feelings = (label, i, names, good) => {
    const c = card(label, i, 'tvj-lq-an-by', 'Your win rate on trades with that feeling, next to your win rate without it. The bar shows the gap.');
    const rows = groupStats(trades, (t) => (t.feelings || []).filter((f) => names.includes(f))).sort((a, b) => b.trades - a.trades);
    if (!rows.length) { c.createDiv({ cls: 'tvj-lq-home-sub', text: tx(good ? 'No positive emotions logged' : 'No negative emotions logged') }); return; }
    const tb = c.createDiv({ cls: 'tvj-lq-an-feel' });
    for (const h of ['', 'With', 'Without', 'Trades']) tb.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(h) });
    for (const r of rows) {
      const without = trades.filter((t) => !(t.feelings || []).includes(r.name));
      const wo = without.length ? computeStats(without).winRate : null, gap = wo === null ? 0 : r.winRate - wo;
      const low = r.trades < PERF_MIN ? ' is-faded' : '';
      const name = tb.createDiv({ cls: `tvj-lq-feel-name${low}` });
      name.createDiv({ cls: 'tvj-lq-bars-title', text: r.name, attr: { title: r.name } });
      name.createDiv({ cls: 'tvj-lq-an-gap' }).createDiv({ cls: `tvj-lq-an-gap-fill ${gap >= 0 ? 'is-up' : 'is-down'}`, attr: { style: `--w:${Math.min(50, Math.round(Math.abs(gap) / 2))}%;--side:${gap >= 0 ? 'left' : 'right'}` } });
      tb.createDiv({ cls: low.trim(), text: pct(r.winRate) });
      tb.createDiv({ cls: low.trim(), text: wo === null ? '—' : pct(wo) });
      tb.createDiv({ cls: low.trim(), text: String(r.trades) });
    }
  };
  feelings('Negative emotions', 0, TRADE_FEELINGS.bad, false);
  feelings('Positive emotions', 1, TRADE_FEELINGS.good, true);

  // what you did after a loss
  const pl = card('After a loss', 2, 'tvj-lq-an-by');
  const after = groupStats(trades.filter((t) => t.postLoss), (t) => tx(TRADE_POST_LOSS[t.postLoss])).sort((a, b) => b.trades - a.trades);
  if (after.length) lqBars(pl, after, null, cash); else pl.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Nothing yet') });

  // why trades ended, and how much of the best run the exits kept
  const ex = card('How trades end', 5, 'tvj-lq-an-by');
  const ended = groupStats(trades.filter((t) => t.exitReason), (t) => tx(t.exitReason)).sort((a, b) => b.trades - a.trades);
  if (ended.length) lqBars(ex, ended, null, cash); else ex.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Pick why a trade ended when you log it.') });
  const runs = trades.filter((t) => Number.isFinite(t.mae) || Number.isFinite(t.mfe));
  if (runs.length) {
    const avg = (k) => { const v = runs.map((t) => t[k]).filter(Number.isFinite); return v.length ? Math.round((sum(v) / v.length) * 100) / 100 : null; };
    ex.createDiv({ cls: 'tvj-lq-home-sub', text: `${tx('Average')} MAE ${avg('mae') === null ? '—' : avg('mae')} ${tx('pts')} · MFE ${avg('mfe') === null ? '—' : avg('mfe')} ${tx('pts')} (${runs.length} ${tx(runs.length === 1 ? 'trade' : 'trades')})` });
  }

  // the plan kept or broken
  const pc = card('Plan kept or broken', 3, 'tvj-lq-an-by');
  const plan = [['Followed the plan', kept], ['Went off plan', broke]].filter(([, l]) => l.length).map(([name, l]) => ({ name: tx(name), list: l, ...computeStats(l) }));
  if (plan.length) lqBars(pc, plan, null, cash); else pc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Review a trade to see this.') });

  // where the money goes when the plan breaks
  const by = (label, i, rows, filter) => {
    const c = lqCard(grid, label, i, 'tvj-lq-an-by');
    if (!rows.length) { c.createDiv({ cls: 'tvj-lq-home-sub', text: tx('No mistakes logged') }); return; }
    lqBars(c, rows, filter && open(filter), cash);
  };
  by('Cost of mistakes', 4, groupStats(trades, (t) => t.mistakes || []).sort((a, b) => a.net - b.net), (n) => ({ mistake: n }));

  // where mistakes cluster: by hour (New York, ETH order) and by setup, with the stop number line
  const heat = mistakeHeat(trades, this && this.plugin ? this.plugin.settings.mistakeStop : 0);
  const hc = lqCard(grid, 'Mistake heat', 5, 'tvj-lq-an-by tvj-lq-heat');
  if (!heat.rows.length) { hc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('No mistakes logged') }); return; }
  hc.createDiv({ cls: 'tvj-lq-home-sub', text: heat.stop ? `${tx('Stop number')}: ${heat.stop} ${tx('a day')} · ${tx('reached on')} ${heat.stopDays} ${tx(heat.stopDays === 1 ? 'day' : 'days')} ${tx('of')} ${heat.days}` : tx('Set a stop number in the Session tab to see the days you reached it.') });
  const table = (cols, label, get) => {
    if (!cols.length) return;
    hc.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(label) });
    const t = hc.createDiv({ cls: `tvj-lq-heat-grid${typeof cols[0] === 'number' ? '' : ' is-named'}`, attr: { style: `grid-template-columns: minmax(80px, 1.4fr) repeat(${cols.length}, minmax(26px, 1fr))` } });
    t.createDiv();
    for (const c of cols) t.createDiv({ cls: 'tvj-lq-heat-col', text: typeof c === 'number' ? `${String(c).padStart(2, '0')}` : c, attr: typeof c === 'number' ? {} : { title: c } });
    for (const r of heat.rows.slice(0, 8)) {
      t.createDiv({ cls: 'tvj-lq-heat-name', text: r.name, attr: { title: r.name } });
      for (const c of cols) {
        const n = get(r, c) || 0;
        t.createDiv({ cls: `tvj-lq-heat-cell${n ? ' is-on' : ''}`, text: n ? String(n) : '', attr: { style: `--heat:${(n / heat.max).toFixed(2)}`, title: `${r.name} · ${n}` } });
      }
    }
  };
  table(heat.hours, 'By hour (New York)', (r, c) => r.byHour[c]);
  table(heat.setups, 'By setup', (r, c) => r.bySetup[c]);
}

function lqAnRisk(root, { s, proc, open, trades, cash, hidden }) {
  const strip = root.createDiv({ cls: 'tvj-lq-an-strip tvj-lq-an-six' });
  lqAnTile(strip, 'Max drawdown', s.maxDrawdown ? cash(-s.maxDrawdown) : '—', 0, { tone: s.maxDrawdown ? 'is-down' : '', money: true });
  lqAnTile(strip, 'Expectancy', cash(s.expectancy), 1, { tone: lqTone(s.expectancy), money: true });
  const worst = trades.length ? Math.min(...trades.map((t) => netPnl(t))) : 0;
  lqAnTile(strip, 'Largest loss', worst < 0 ? cash(worst) : '—', 2, { tone: worst < 0 ? 'is-down' : '', money: true });
  lqAnTile(strip, 'Avg loss', s.avgLoss ? cash(-Math.abs(s.avgLoss)) : '—', 3, { tone: s.avgLoss ? 'is-down' : '', money: true });
  const grid = root.createDiv({ cls: 'tvj-lq-home-grid tvj-lq-an-grid' });
  // how far each trade went, in R (1R is the stop): the trades that have one
  const rs = trades.map((t) => rMultiple(t)).filter((r) => r !== null && Number.isFinite(r));
  const rc = lqCard(grid, 'R distribution', 4, 'tvj-lq-an-by');
  rc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('How far each trade went, in R. 1R is your stop.') });
  if (!rs.length) rc.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Add a stop to your trades to see this.') });
  else {
    const lo = Math.max(-4, Math.floor(Math.min(...rs))), hi = Math.min(6, Math.ceil(Math.max(...rs)));
    const edges = []; for (let x = lo; x < hi; x++) edges.push(x);
    const bins = edges.map((x) => ({ x, n: rs.filter((r) => r >= x && r < x + 1 || (x === edges[0] && r < x) || (x === edges[edges.length - 1] && r >= x + 1)).length }));
    const most = Math.max(1, ...bins.map((b) => b.n));
    const hist = rc.createDiv({ cls: 'tvj-lq-hist' });
    bins.forEach((b, i) => {
      const col = hist.createDiv({ cls: 'tvj-lq-hist-col', attr: { style: `--i:${i}`, title: `${b.x}R to ${b.x + 1}R · ${b.n}` } });
      col.createDiv({ cls: `tvj-lq-hist-bar ${b.x >= 0 ? 'is-up' : 'is-down'}`, attr: { style: `--h:${Math.round((b.n / most) * 100)}%` } });
      col.createDiv({ cls: 'tvj-lq-home-sub', text: `${b.x}R` });
    });
  }
  // how much each trade put on the line, in money
  const rk = lqCard(grid, 'Risk per trade', 5, 'tvj-lq-an-by');
  rk.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Money at your stop, trade by trade.') });
  const risks = [...trades].sort(byTime).filter((t) => t.stop !== null).map((t) => Math.abs((t.entry - t.stop) * t.qty * t.pointValue)).filter((v) => Number.isFinite(v));
  if (!risks.length) rk.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Add a stop to your trades to see this.') });
  else {
    const last = risks.slice(-40), big = Math.max(1, ...last);
    const rows = rk.createDiv({ cls: 'tvj-lq-hist' });
    last.forEach((v, i) => rows.createDiv({ cls: 'tvj-lq-hist-col', attr: { style: `--i:${i}`, title: hidden ? '' : cash(v) } }).createDiv({ cls: 'tvj-lq-hist-bar', attr: { style: `--h:${Math.round((v / big) * 100)}%` } }));
    rk.createDiv({ cls: 'tvj-lq-home-sub tvj-lq-money', text: `${tx('Average')} ${cash(risks.reduce((a, b) => a + b, 0) / risks.length)} · ${tx('largest')} ${cash(Math.max(...risks))}` });
  }
  // the curve, with the dips under it
  const eq = lqCard(grid, 'Equity and drawdown', 6, 'tvj-lq-home-curve');
  const curve = underwaterCurve(trades);
  const W = 600, H = 170, DH = 50;
  const line = lqLine([0, ...curve.map((c) => c.total)], W, H);
  const svg = svgEl(eq.createDiv({ cls: 'tvj-lq-home-curve-plot' }), 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': tx('Equity and drawdown') });
  svgEl(svg, 'line', { x1: 0, x2: W, y1: line.y(0), y2: line.y(0), class: 'tvj-lq-home-zero' });
  svgEl(svg, 'path', { d: line.d, class: `tvj-lq-home-line ${lqTone(s.net)}`, pathLength: 1 });
  const deep = Math.min(-1, ...curve.map((c) => c.under));
  const dsvg = svgEl(eq.createDiv({ cls: 'tvj-lq-an-under' }), 'svg', { viewBox: `0 0 ${W} ${DH}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const pts = [0, ...curve.map((c) => c.under)].map((v, i, a) => `${((i / Math.max(1, a.length - 1)) * W).toFixed(1)},${((v / deep) * DH).toFixed(1)}`);
  svgEl(dsvg, 'path', { d: `M0,0 L${pts.join(' L')} L${W},0 Z`, class: 'tvj-lq-an-under-area' });

  // the last 30 trading days as bars
  const days = [...dailyResults(trades)].sort(([a], [b]) => (a < b ? -1 : 1)).slice(-30);
  const dc = lqCard(grid, 'Daily P&L', 7, 'tvj-lq-an-daily');
  const most = Math.max(1, ...days.map(([, d]) => Math.abs(d.pnl)));
  const cols = dc.createDiv({ cls: 'tvj-lq-an-days' });
  days.forEach(([day, d], i) => {
    const c = cols.createDiv({ cls: `tvj-lq-an-day ${lqTone(d.pnl)}`, attr: { style: `--h:${Math.round((Math.abs(d.pnl) / most) * 50)}%;--i:${i}`, title: hidden ? `${day} · ${d.trades}` : `${day} · ${cash(d.pnl)} · ${d.trades}` } });
    c.createDiv({ cls: 'tvj-lq-an-day-bar' });
  });
  const green = days.filter(([, d]) => d.pnl > 0).length;
  dc.createDiv({ cls: 'tvj-lq-home-sub', text: `${green} ${tx('green')} · ${days.length - green} ${tx('red')}` });

}

// ----- Insights: patterns the journal found. Each detector compares two groups and speaks only with enough trades on both sides -----
function lqAnInsights(root, { s, trades, cash, hidden }) {
  const MIN = PERF_MIN, GAP = 12; // trades on each side; win-rate points between the sides
  const found = [];
  const side = (list) => ({ n: list.length, wr: computeStats(list).winRate, avg: computeStats(list).expectancy });
  /** Compares `list` with `rest`: a finding when both are big enough and the win rates are `GAP` points apart. */
  const compare = (title, name, list, rest, note) => {
    if (list.length < MIN || rest.length < MIN) return;
    const a = side(list), b = side(rest), gap = a.wr - b.wr;
    if (Math.abs(gap) >= GAP) found.push({ title, name, a, b, gap, note });
  };
  const extremes = (groups, best, worst, restLabel) => {
    const ok = groups.filter((g) => g.list.length >= MIN && trades.length - g.list.length >= MIN).sort((x, y) => y.expectancy - x.expectancy);
    if (ok.length < 2) return;
    const rest = (g) => trades.filter((t) => !g.list.includes(t));
    compare(best, g0(ok[0]), ok[0].list, rest(ok[0]), restLabel); compare(worst, g0(ok[ok.length - 1]), ok[ok.length - 1].list, rest(ok[ok.length - 1]), restLabel);
  };
  const g0 = (g) => g.name;
  const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  extremes(groupStats(trades, (t) => tx(DAYS[new Date(`${t.date}T12:00:00`).getDay()])), 'Your best weekday', 'Your weakest weekday', 'on other days');
  extremes(groupStats(trades.filter((t) => tradeSession(t.date, t.time)), (t) => tx(tradeSession(t.date, t.time))), 'Your best session', 'Your weakest session', 'in other sessions');
  extremes(groupStats(trades, (t) => (t.setups || []).length ? t.setups : []).map((g) => ({ ...g, name: g.name })), 'Your best setup', 'Your weakest setup', 'on other setups');
  const longs = trades.filter((t) => t.direction === 'long'), shorts = trades.filter((t) => t.direction === 'short');
  if (longs.length >= MIN && shorts.length >= MIN) { const l = side(longs), sh = side(shorts); if (Math.abs(l.wr - sh.wr) >= GAP) compare('Your stronger side', tx(l.wr > sh.wr ? 'Long' : 'Short'), l.wr > sh.wr ? longs : shorts, l.wr > sh.wr ? shorts : longs, 'on the other side'); }
  compare('Trades with a mistake', tx('With a mistake'), trades.filter((t) => (t.mistakes || []).length), trades.filter((t) => !(t.mistakes || []).length), 'without one');
  compare('Trades that broke the plan', tx('Off plan'), trades.filter((t) => t.followedPlan === false), trades.filter((t) => t.followedPlan === true), 'when it was kept');
  compare('Revenge trades', tx('Revenge trade'), trades.filter((t) => t.postLoss === 'revenge'), trades.filter((t) => t.postLoss !== 'revenge'), 'all other trades');
  // winners cut short, losers carried
  const w = trades.filter((t) => t.duration > 0 && netPnl(t) > 0), l = trades.filter((t) => t.duration > 0 && netPnl(t) < 0);
  if (w.length >= MIN && l.length >= MIN) {
    const aw = w.reduce((a, t) => a + t.duration, 0) / w.length, al = l.reduce((a, t) => a + t.duration, 0) / l.length;
    if (al > aw * 1.5) found.push({ title: 'Losers are held longer', name: `${lqDur(al)} ${tx('vs')} ${lqDur(aw)}`, a: null, b: null, gap: 100, note: tx('Winners are closed faster than losers: the loss runs and the win is cut.') });
  }
  found.sort((x, y) => Math.abs(y.gap) - Math.abs(x.gap));

  const head = root.createDiv({ cls: 'tvj-lq-an-controls' });
  head.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Patterns your journal found.') });
  if (!found.length) { lqEmpty(root, 'lightbulb', 'No patterns have triggered yet', 'Each detector needs enough trades on both sides of a comparison before it will claim anything. Keep logging and they will start firing.'); return; }
  const grid = root.createDiv({ cls: 'tvj-lq-home-grid tvj-lq-an-grid' });
  found.forEach((f, i) => {
    const c = lqCard(grid, f.title, i, 'tvj-lq-an-insight');
    c.createDiv({ cls: `tvj-lq-home-num ${f.gap >= 0 ? 'is-up' : 'is-down'}`, text: f.name });
    if (f.a) {
      c.createDiv({ cls: 'tvj-lq-home-sub', text: `${pct(f.a.wr)} ${tx('win rate')} · ${tx('avg')} ${cash(f.a.avg)} · ${f.a.n} ${tx(f.a.n === 1 ? 'trade' : 'trades')}` });
      c.createDiv({ cls: 'tvj-lq-home-sub', text: `${tx('vs')} ${pct(f.b.wr)} · ${tx('avg')} ${cash(f.b.avg)} · ${f.b.n} ${tx(f.b.n === 1 ? 'trade' : 'trades')} ${tx(f.note)}` });
    } else c.createDiv({ cls: 'tvj-lq-home-sub', text: f.note });
  });
}
