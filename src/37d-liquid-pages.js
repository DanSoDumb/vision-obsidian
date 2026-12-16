// ---------- Liquid's own pages: Analytics, Calendar, Accounts and Strategy, drawn new rather than restyled ----------

/** Trades grouped by `keyOf` (a key or a list of keys; a trade with two counts in both), each with its stats. */
function groupStats(trades, keyOf) {
  const m = new Map();
  for (const t of trades) for (const k of [].concat(keyOf(t))) { if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
  return [...m].map(([name, ts]) => ({ name, list: ts, ...computeStats(ts) }));
}

/** The equity curve with how far below its last peak it sits after each trade: [{ total, under }]. */
function underwaterCurve(trades) {
  let total = 0, peak = 0;
  return [...trades].sort(byTime).map((t) => { total += netPnl(t); peak = Math.max(peak, total); return { total, under: total - peak }; });
}

/** A month ("YYYY-MM") as weeks of seven days, Monday first, with each day's P&L and each week's total. */
function monthWeeks(month, trades) {
  const [y, m] = month.split('-').map(Number);
  const daily = dailyResults(trades);
  const first = new Date(y, m - 1, 1);
  const lead = (first.getDay() + 6) % 7;
  const count = new Date(y, m, 0).getDate();
  const cells = [...Array(lead).fill(null), ...Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)];
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) {
    const days = cells.slice(i, i + 7).map((day) => (day ? { day, ...(daily.get(day) || { pnl: 0, trades: 0 }) } : null));
    const live = days.filter(Boolean);
    weeks.push({ days, pnl: live.reduce((a, d) => a + d.pnl, 0), trades: live.reduce((a, d) => a + d.trades, 0) });
  }
  return weeks;
}

// the small parts every Liquid page is built from
const lqTone = (n) => (n !== 0 && Math.abs(n) <= MONEY_FX.breakEven ? 'is-even' : n > 0 ? 'is-up' : n < 0 ? 'is-down' : ''); // break-even range from Style > Money
/** A page button on the Vision Kit: 'mod-cta' in `cls` makes it the primary (one per page header), 'tvj-lq-btn-quiet' a quiet text button, anything else secondary. */
function lqButton(parent, icon, label, run, cls, extra) {
  const c = String(cls || '');
  const kind = /\bmod-cta\b/.test(c) ? 'primary' : /\btvj-lq-btn-quiet\b/.test(c) ? 'quiet' : 'secondary';
  const rest = c.split(/\s+/).filter((x) => x && !/^(mod-cta|tvj-lq-btn-quiet|tvj-lq-eye)$/.test(x)).join(' ');
  return vkButton(parent, tx(label), run, { ...(extra || {}), kind, icon, cls: rest });
}
/** Hide P&L: the one switch every screen shares (the same as the eye in the tab bar of the other looks). */
function lqEye(plugin, parent) {
  const hidden = !!plugin.settings.hideMoney;
  const b = lqButton(parent, hidden ? 'eye' : 'eye-off', hidden ? 'Show P&L' : 'Hide P&L', () => plugin.toggleHideMoney(), 'tvj-lq-btn-quiet tvj-lq-eye');
  b.setAttribute('aria-pressed', String(hidden));
  return b;
}
/** `accent` (optional): one word of the sub line in the italic accent face (see accentTitle; the One-Accent Rule). */
function lqPageHead(root, title, sub, accent) {
  const top = root.createDiv({ cls: 'tvj-lq-pagehead' });
  const words = top.createDiv({ cls: 'tvj-lq-pagehead-words' });
  if (title) words.createDiv({ cls: 'tvj-lq-pagetitle', text: tx(title) });
  if (sub && accent) accentTitle(words, 'div', sub, 'tvj-lq-pagesub', accent);
  else if (sub) words.createDiv({ cls: 'tvj-lq-pagesub', text: sub });
  return top.createDiv({ cls: 'tvj-lq-pagehead-actions' });
}
function lqCard(parent, label, i, cls) {
  const el = parent.createDiv({ cls: `tvj-lq-home-card ${cls || ''}`, attr: { style: `--i:${i || 0}` } });
  if (label) el.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(label) });
  return el;
}
function lqEmpty(root, icon, title, text) {
  const empty = root.createDiv({ cls: 'tvj-card tvj-lq-empty' });
  setIcon(empty.createDiv({ cls: 'tvj-lq-empty-icon' }), icon);
  empty.createDiv({ cls: 'tvj-lq-empty-title', text: tx(title) });
  if (text) empty.createDiv({ cls: 'tvj-muted', text: tx(text) });
}
/** Ranked glass bars: a name with its count and win rate, a bar as long as its P&L, and the P&L. */
function lqBars(parent, rows, open, cash) {
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
  rows.forEach((r, i) => {
    const row = parent.createDiv({ cls: `tvj-lq-bars-row${open ? ' is-link' : ''}`, attr: { style: `--i:${i};--w:${Math.round((Math.abs(r.net) / max) * 100)}%` } });
    const name = row.createDiv({ cls: 'tvj-lq-bars-name' });
    name.createDiv({ cls: 'tvj-lq-bars-title', text: r.name, attr: { title: r.name } });
    name.createDiv({ cls: 'tvj-lq-home-sub', text: `${r.trades} · ${Math.round(r.winRate)}%` });
    row.createDiv({ cls: 'tvj-lq-bars-track' }).createDiv({ cls: `tvj-lq-bars-fill ${lqTone(r.net)}` });
    row.createDiv({ cls: `tvj-lq-bars-value ${lqTone(r.net)} tvj-lq-money`, text: cash(r.net) });
    if (open) {
      row.setAttr('tabindex', '0');
      row.addEventListener('click', () => open(r.name));
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(r.name); });
    }
  });
}
/** A line through `vals`, drawn into an SVG box: returns the path's d. */
function lqLine(vals, W, H, P = 4) {
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals), span = hi - lo || 1;
  const x = (i) => P + (i / Math.max(1, vals.length - 1)) * (W - 2 * P);
  const y = (v) => P + (1 - (v - lo) / span) * (H - 2 * P);
  return { d: vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' '), x, y };
}
/** Account and period pickers in a glass pill row. */
function lqScope(view, parent, allTrades, groups) {
  const scope = parent.createDiv({ cls: 'tvj-lq-home-scope' });
  view.plugin.scopeSelect(scope, allTrades, groups, view.accountScope, (v) => { view.accountScope = v; view.render(); }, { onAdd: (name) => { view.accountScope = `account:${name}`; view.render(); } });
  if (view.period !== undefined) view.plugin.periodSelect(scope, allTrades, view.period, (v) => { view.period = v; view.render(); });
}

// ----- Analytics -----
DashboardView.prototype.renderLiquidAnalytics = function (root, allItems, groups) {
  const allTrades = allItems.map((x) => x.trade);
  const picked = new Set(filterScope(filterPeriod(allTrades, this.period), this.accountScope, groups));
  const trades = allTrades.filter((t) => picked.has(t));
  const hidden = !!this.plugin.settings.hideMoney;
  const cash = (n) => money(Math.round(n)); // Hide P&L blurs these (.tvj-lq-money)
  const right = lqPageHead(root, 'Analytics', trades.length ? `${periodLabel(this.period, trades)} · ${trades.length} ${tx(trades.length === 1 ? 'trade' : 'trades')}` : '');
  this.lqAnalyticsTabs(right);
  lqScope(this, right, allTrades, groups);
  lqEye(this.plugin, right);
  if (!trades.length) { lqEmpty(root, 'chart-no-axes-combined', allTrades.length ? 'No trades in this view' : 'No trades yet', 'Log your first trade, or import them from your platform.'); return; }

  const s = computeStats(trades);
  const proc = processStats(trades);
  const open = (filter) => (name) => this.plugin.showInJournal(this.accountScope, this.period, filter(name));

  lqAnPage(this, root, { s, proc, open, trades, cash, hidden, allItems, groups });
};

/** The month grid (seven days and the week's total), drawn into `parent`. `unit`: '$' P&L, 'R' R-multiples, '%' win rate. */
function lqCalGrid(view, parent, month, trades, cash, unit) {
  const U = unit || '$';
  const byDay = new Map();
  for (const t of trades) { if (!String(t.date).startsWith(month)) continue; const l = byDay.get(t.date); if (l) l.push(t); else byDay.set(t.date, [t]); }
  const rOf = (list) => list.reduce((a, t) => a + (rMultiple(t) || 0), 0);
  const show = (list, pnl) => (U === 'R' ? `${rOf(list) >= 0 ? '+' : '−'}${Math.abs(rOf(list)).toFixed(1)}R` : U === '%' ? `${Math.round((list.filter((t) => netPnl(t) > 0).length / Math.max(1, list.length)) * 100)}%` : cash(pnl));
  // the grid: seven days and the week's total
  const today = isoDay(new Date());
  const weeks = monthWeeks(month, trades);
  const most = Math.max(1, ...weeks.flatMap((w) => w.days.filter(Boolean).map((d) => Math.abs(d.pnl))));
  const cal = parent.createDiv({ cls: 'tvj-lq-cal' });
  const names = LANG === 'vi' ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  for (const n of [...names, tx('Week')]) cal.createDiv({ cls: 'tvj-lq-cal-name', text: n });
  let i = 0;
  for (const w of weeks) {
    for (const d of w.days) {
      i += 1;
      if (!d) { cal.createDiv({ cls: 'tvj-lq-cal-cell is-blank' }); continue; }
      const cell = cal.createDiv({ cls: `tvj-lq-cal-cell ${d.trades ? lqTone(d.pnl) || 'is-flat' : ''}${d.day === today ? ' is-today' : ''}${d.day > today ? ' is-ahead' : ''}`, attr: { style: `--i:${i};--a:${(0.12 + (Math.abs(d.pnl) / most) * 0.45).toFixed(2)}`, tabindex: '0', role: 'button', 'aria-label': `${d.day}${d.trades ? ` · ${cash(d.pnl)}` : ''}` } });
      cell.createDiv({ cls: 'tvj-lq-cal-date', text: String(Number(d.day.slice(8))) });
      if (d.trades) {
        cell.createDiv({ cls: 'tvj-lq-cal-pnl tvj-lq-money', text: show(byDay.get(d.day) || [], d.pnl) });
        cell.createDiv({ cls: 'tvj-lq-cal-n', text: `${d.trades} ${tx(d.trades === 1 ? 'trade' : 'trades')}` });
      }
      const openDay = () => new DayReviewModal(view.app, view.plugin, d.day, view.accountScope).open();
      cell.addEventListener('click', openDay);
      cell.addEventListener('keydown', (e) => { if (e.key === 'Enter') openDay(); });
    }
    const wk = cal.createDiv({ cls: `tvj-lq-cal-week ${w.trades ? lqTone(w.pnl) : ''}` });
    wk.createDiv({ cls: 'tvj-lq-cal-pnl tvj-lq-money', text: w.trades ? show(trades.filter((t) => w.days.some((d) => d && d.day === t.date)), w.pnl) : '—' });
    if (w.trades) wk.createDiv({ cls: 'tvj-lq-cal-n', text: `${w.trades} ${tx(w.trades === 1 ? 'trade' : 'trades')}` });
  }
}

// ----- Calendar -----
DashboardView.prototype.renderLiquidCalendar = function (root, allItems, groups) {
  const allTrades = allItems.map((x) => x.trade);
  const trades = filterScope(allTrades, this.accountScope, groups);
  const hidden = !!this.plugin.settings.hideMoney;
  const cash = (n) => money(Math.round(n)); // Hide P&L blurs these (.tvj-lq-money)
  const months = [...new Set(trades.map((t) => String(t.date).slice(0, 7)))].sort();
  if (!this.calMonth) this.calMonth = months.length ? months[months.length - 1] : isoDay(new Date()).slice(0, 7);
  const month = this.calMonth;
  const [y, m] = month.split('-').map(Number);
  const name = new Date(y, m - 1, 1).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'long', year: 'numeric' });
  const inMonth = trades.filter((t) => String(t.date).startsWith(month));
  const ms = computeStats(inMonth);
  const right = lqPageHead(root, 'Calendar', name, 'first'); // "November 2026": the month in italic (plain in Vietnamese)
  const scope = right.createDiv({ cls: 'tvj-lq-home-scope' });
  this.plugin.scopeSelect(scope, allTrades, groups, this.accountScope, (v) => { this.accountScope = v; this.render(); }, { onAdd: (n) => { this.accountScope = `account:${n}`; this.render(); } });
  lqEye(this.plugin, right);
  const go = (n) => { this.calMonth = shiftMonth(month, n); softRender(this); };
  vkIconRow(right, [['chevron-left', 'Previous month', -1], ['calendar-check', 'This month', 0], ['chevron-right', 'Next month', 1]].map(([icon, label, n]) => [icon, tx(label), () => (n ? go(n) : (() => { this.calMonth = isoDay(new Date()).slice(0, 7); softRender(this); })())]));

  // the month in one line
  const sum = root.createDiv({ cls: 'tvj-lq-home-hero tvj-lq-cal-hero' });
  const sw = sum.createDiv({ cls: 'tvj-lq-home-hero-words' });
  sw.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('This month') });
  sw.createDiv({ cls: `tvj-lq-home-total ${lqTone(ms.net)} tvj-lq-money`, text: cash(ms.net) });
  const days = [...dailyResults(inMonth)];
  const chips = sw.createDiv({ cls: 'tvj-lq-home-chips' });
  chips.createSpan({ cls: 'tvj-lq-home-chip', text: `${days.length} ${tx(days.length === 1 ? 'day traded' : 'days traded')}` });
  chips.createSpan({ cls: 'tvj-lq-home-chip is-up', text: `${days.filter(([, d]) => d.pnl > 0).length} ${tx('green')}` });
  chips.createSpan({ cls: 'tvj-lq-home-chip is-down', text: `${days.filter(([, d]) => d.pnl < 0).length} ${tx('red')}` });
  if (days.length) {
    const best = days.reduce((a, b) => (b[1].pnl > a[1].pnl ? b : a));
    const worst = days.reduce((a, b) => (b[1].pnl < a[1].pnl ? b : a));
    chips.createSpan({ cls: 'tvj-lq-home-chip tvj-lq-money', text: `${tx('Best day')} ${cash(best[1].pnl)}` });
    chips.createSpan({ cls: 'tvj-lq-home-chip tvj-lq-money', text: `${tx('Worst day')} ${cash(worst[1].pnl)}` });
  }

  lqCalGrid(this, root, month, trades, cash, 'money');
};

// ----- Accounts -----
AccountsView.prototype.renderLiquid = function (root) {
  if (this.tab === 'tracker') { this.renderLiquidTracker(root); return; }
  const settings = this.plugin.settings;
  const info = settings.accountInfo || {};
  const trades = this.plugin.getTrades().map((x) => x.trade);
  const accounts = [...new Set([...this.plugin.allAccounts(trades), ...(settings.accounts || [])])].filter((a) => a && a !== NO_ACCOUNT);
  let rows = accounts.map((a) => {
    const st = accountStatus(a, trades, info);
    const ch = challengeStatus(a, trades, info);
    const funded = isFundedAccount(a, info);
    const state = st.blown ? 'breached' : st.passed ? 'passed' : funded && ch && ch.payout && ch.payout.eligible ? 'payout' : !funded && ch && ch.ready ? 'ready' : 'active';
    const bal = ch ? { balance: ch.balance, net: ch.net } : accountBalance(a, trades, info, settings.payouts);
    return { a, st, ch, state, funded, bal, group: groupOf(settings.groups, a) };
  });
  const open = rows.filter((r) => r.state !== 'passed' && r.state !== 'breached');
  const right = lqPageHead(root, 'Accounts', `${open.length} ${tx(open.length === 1 ? 'open account' : 'open accounts')}`);
  this.lqTabs(right);
  lqButton(right, 'scale', 'Balances and status', () => new BalancesModal(this.app, this.plugin).open());
  lqButton(right, 'plus', 'Account', () => new AddAccountModal(this.app, this.plugin, () => rerender(this)).open(), 'mod-cta');
  if (!accounts.length) { lqEmpty(root, 'wallet', 'No accounts yet', 'Add an account to track its balance and its rules.'); return; }

  // the money across every open account
  const paid = (settings.payouts || []).filter((p) => accounts.includes(p.account));
  const balance = open.reduce((a, r) => a + (r.bal ? r.bal.balance : 0), 0);
  const net = open.reduce((a, r) => a + (r.bal ? r.bal.net : 0), 0);
  const hero = root.createDiv({ cls: 'tvj-lq-home-hero' });
  const hw = hero.createDiv({ cls: 'tvj-lq-home-hero-words' });
  hw.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('Open balance') });
  hw.createDiv({ cls: 'tvj-lq-home-total', text: money(Math.round(balance)) });
  const chips = hw.createDiv({ cls: 'tvj-lq-home-chips' });
  chips.createSpan({ cls: `tvj-lq-home-chip ${lqTone(net)}`, text: `${net > 0 ? '+' : ''}${money(Math.round(net))} ${tx('P&L')}` });
  if (paid.length) chips.createSpan({ cls: 'tvj-lq-home-chip is-up', text: `${money(Math.round(paid.reduce((a, p) => a + payoutReceived(p), 0)))} ${tx('paid out')}` });
  for (const [state, label] of [['payout', 'Payout ready'], ['ready', 'Ready to advance'], ['passed', 'Passed'], ['breached', 'Breached']]) {
    const n = rows.filter((r) => r.state === state).length;
    if (n) chips.createSpan({ cls: `tvj-lq-home-chip tvj-lq-acc-chip is-${state}`, text: `${n} ${tx(label)}` });
  }

  // which accounts: all, a group, or the closed ones
  const groupList = parseGroups(settings.groups).filter((g) => g.accounts.some((a) => accounts.includes(a)));
  const closed = rows.length - open.length;
  const choices = [['', 'Open'], ...groupList.map((g) => [`group:${g.name}`, g.name]), ...(closed ? [['closed', `${tx('Closed')} · ${closed}`]] : [])];
  if (!choices.some(([k]) => k === (this.lqWhich || ''))) this.lqWhich = '';
  vkTabs(root, choices.map(([key, label]) => [key, key.startsWith('group:') || key === 'closed' ? label : tx(label)]), this.lqWhich || '', (key) => smoothly(() => { this.lqWhich = key; this.render(); }, 'tab'), { cls: 'vk-acc-which' });
  const which = this.lqWhich || '';
  rows = which === 'closed' ? rows.filter((r) => !open.includes(r)) : which ? open.filter((r) => r.group === which.slice(6)) : open;
  const order = { payout: 0, ready: 0, active: 1, passed: 2, breached: 3 };
  rows.sort((p, q) => order[p.state] - order[q.state] || p.a.localeCompare(q.a));
  if (!rows.length) { lqEmpty(root, 'wallet', 'No accounts here', null); return; }

  const grid = root.createDiv({ cls: 'tvj-lq-acc-grid' });
  rows.forEach((r, i) => this.lqAccountCard(grid, r, i));
};

AccountsView.prototype.lqAccountCard = function (grid, { a, ch, state, funded, bal, group }, i) {
  const label = { payout: 'Payout ready', ready: 'Ready to advance', active: 'Active', passed: 'Passed', breached: 'Breached' }[state];
  const body = vkCard(grid, {
    label: [group, tx(funded ? 'Funded' : ch ? 'Challenge' : 'Account')].filter(Boolean).join(' · '),
    chip: { text: tx(label), tone: state === 'breached' ? 'lose' : state === 'active' ? '' : 'gain' },
    cls: `vk-acct is-${state}`,
    attr: { style: `--i:${i};--tone:${accountTone(a)}`, tabindex: '0', role: 'button' },
  });
  const card = body.vkCard;
  body.createDiv({ cls: 'vk-acct-name', text: a });
  if (bal) vkFigure(body, money(Math.round(bal.balance)), `${bal.net > 0 ? '+' : ''}${money(Math.round(bal.net))} ${tx('P&L')}`, { size: 'l', tone: bal.net > 0 ? 'gain' : bal.net < 0 ? 'lose' : '' });
  if (ch) {
    // fail below / start / target on one track; a funded account has no target, so its far end mirrors the drawdown floor
    const low = Number.isFinite(ch.line) ? ch.line : ch.start;
    const high = ch.target ? ch.start + ch.target : Number.isFinite(ch.line) ? ch.start + (ch.start - ch.line) : null;
    // a funded account's track runs to its next payout, like an evaluation's runs to its target
    const next = funded && state !== 'breached' && state !== 'passed' && ch.payout ? payoutProgress(ch.payout, ch.balance) : null;
    if (next) {
      const end = Math.max(next.needBalance, low + 1);
      vkTrack(body, { low, start: ch.start, high: end, now: ch.balance, labels: {
        ...(Number.isFinite(ch.line) ? { low: [money(Math.round(ch.line)), tx('Fail below')] } : {}),
        ...(end > ch.start ? { start: [money(Math.round(ch.start)), tx('Start')] } : {}),
        high: [money(Math.round(next.needBalance)), tx('Next payout')],
      } });
      body.createDiv({ cls: 'vk-acct-next', text: next.toGo > 0 ? `${money(Math.ceil(next.toGo))} ${tx('to go')}` : tx('Payout amount reached') });
      if (next.others.length) body.createDiv({ cls: 'vk-acct-also', text: `${tx('Also needed')}: ${next.others.map((c) => payoutNeedText(c, LANG)).join(' · ')}` });
    } else if (high !== null && high > low) {
      vkTrack(body, { low, start: ch.start, high, now: ch.balance, labels: {
        ...(Number.isFinite(ch.line) ? { low: [money(Math.round(ch.line)), tx('Fail below')] } : {}),
        start: [money(Math.round(ch.start)), tx('Start')],
        ...(ch.target ? { high: [money(Math.round(ch.start + ch.target)), tx('Target')] } : {}),
      } });
    }
    const rows = [];
    if (ch.target && !funded) rows.push([tx('Profit target'), `${money(Math.round(ch.net))} / ${money(Math.round(ch.target))}`]);
    if (ch.maxLoss && Number.isFinite(ch.room)) rows.push([tx('Drawdown room'), money(Math.round(ch.room)), '', ch.room / ch.maxLoss < 0.3 ? 'lose' : '']);
    if (ch.dailyLoss && Number.isFinite(ch.todayRoom)) rows.push([tx('Room today'), money(Math.round(ch.todayRoom)), '', ch.todayRoom / ch.dailyLoss < 0.3 ? 'lose' : '']);
    if (ch.minDays) rows.push([tx('Days'), `${ch.daysTraded}/${ch.minDays}`, '', ch.daysOk ? 'gain' : '']);
    if (ch.consistencyLimit) rows.push([tx('Best day'), `${Math.round(ch.consistencyShare || 0)}%`, '', ch.consistencyOk ? '' : 'lose']);
    if (rows.length) vkRows(body, rows);
    if (funded && ch.payout && ch.payout.eligible) vkChip(body, `${tx('Payout')} · ${tx('up to')} ${money(Math.round(ch.payout.max))}`, 'gain');
    else if (funded && ch.payout && !next) vkChip(body, `${tx('Payout')} · ${tx('Not yet')}`, '');
    // no rule on file for this plan: say so rather than guess a threshold
    if (funded && !ch.payout && state !== 'breached') body.createDiv({ cls: 'vk-acct-also', text: tx('Payout rules for this plan are not in Vision, so no payout bar.') });
    if (ch.breachedOn && ch.reason) body.createDiv({ cls: 'vk-acct-note is-lose', text: `${ch.breachedOn} · ${ch.reason}` });
  } else {
    body.createDiv({ cls: 'vk-acct-note', text: tx('No challenge rules yet.') });
  }
  const openIt = () => new AccountOverviewModal(this.app, this.plugin, a).open();
  card.addEventListener('click', openIt);
  card.addEventListener('keydown', (e) => { if (e.key === 'Enter') openIt(); });
  card.addEventListener('contextmenu', (e) => {
    const menu = new Menu();
    menu.addItem((it) => it.setTitle(tx('Open the account overview')).setIcon('panel-top-open').onClick(openIt));
    if (this.plugin.canRenameAccount(a)) menu.addItem((it) => it.setTitle(tx('Rename')).setIcon('pencil').onClick(() => this.plugin.askRenameAccount(a, () => rerender(this))));
    menu.showAtMouseEvent(e);
  });
};

/** Edits one setup's rule checklist: one rule a line in each of the six groups, saved in settings.setupRules. */
class SetupRulesModal extends ThemedModal {
  constructor(app, plugin, setup, done) {
    super(app);
    this.plugin = plugin;
    this.setup = setup;
    this.done = done;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Setup rules', undefined, 'last');
    contentEl.createDiv({ cls: 'tvj-muted', text: tx('One rule a line. In a review you tick the ones you kept, and Strategy shows the share of rules kept per setup.') });
    const s = this.plugin.settings;
    const names = uniqueTags([...presetTags(s, 'setups'), ...this.plugin.getTrades().flatMap((x) => x.trade.setups || []), ...Object.keys(s.setupRules || {}), this.setup].filter(Boolean));
    const pick = contentEl.createEl('select', { cls: 'dropdown tvj-prompt' });
    for (const n of names) pick.createEl('option', { text: n, value: n });
    pick.value = this.setup && names.includes(this.setup) ? this.setup : names[0] || '';
    const fields = contentEl.createDiv();
    const areas = {};
    const fill = () => {
      fields.empty();
      const mine = s.setupRules && s.setupRules[Object.keys(s.setupRules).find((k) => k.toLowerCase() === pick.value.toLowerCase())] || {};
      for (const g of RULE_GROUPS) {
        fields.createDiv({ cls: 'tvj-card-title tvj-review-label', text: tx(g) });
        const ta = fields.createEl('textarea', { cls: 'tvj-prompt', attr: { rows: '3', 'aria-label': tx(g) } });
        ta.value = (Array.isArray(mine[g]) ? mine[g] : []).join('\n');
        areas[g] = ta;
      }
    };
    fill();
    pick.addEventListener('change', fill);
    const foot = contentEl.createDiv({ cls: 'tvj-options' });
    foot.createEl('button', { text: tx('Cancel') }).addEventListener('click', () => this.close());
    foot.createEl('button', { text: tx('Save'), cls: 'mod-cta' }).addEventListener('click', async () => {
      if (!pick.value) { this.close(); return; }
      const rules = {};
      for (const g of RULE_GROUPS) { const lines = uniqueTags(areas[g].value.split('\n')); if (lines.length) rules[g] = lines; }
      const all = { ...(s.setupRules || {}) };
      for (const k of Object.keys(all)) if (k.toLowerCase() === pick.value.toLowerCase()) delete all[k];
      if (Object.keys(rules).length) all[pick.value] = rules;
      s.setupRules = all;
      await this.plugin.saveData(s);
      this.close();
      if (this.done) this.done();
    });
  }
  onClose() { this.contentEl.empty(); }
}

// ----- Strategy: a playbook of your setups, and the rule trees -----
LogicView.prototype.renderLiquid = async function (root, files, file) {
  const items = this.plugin.getTrades();
  const trades = items.map((x) => x.trade);
  const setups = groupStats(trades.filter((t) => (t.setups || []).length), (t) => t.setups).sort((a, b) => b.net - a.net);
  const mode = this.lqMode || 'playbook';
  const right = lqPageHead(root, 'Strategy', `${setups.length} ${tx(setups.length === 1 ? 'setup' : 'setups')} · ${files.length} ${tx(files.length === 1 ? 'rule tree' : 'rule trees')}`);
  lqSwitch(right, [['playbook', 'book-open', 'Playbook'], ['rules', 'git-fork', 'Rules']], mode, (k) => { this.lqMode = k; this.render(); });
  lqButton(right, 'list-checks', 'Setup rules', () => new SetupRulesModal(this.app, this.plugin, '', () => this.render()).open());
  lqButton(right, 'plus', 'New tree',() => new TextPromptModal(this.app, 'Name of the new tree', 'Entry checklist', async (name) => {
    const created = await this.plugin.createLogicNote(name);
    if (created) { this.current = created.path; this.lqMode = 'rules'; this.render(); }
  }).open(), 'mod-cta');

  if (mode === 'playbook') {
    if (!setups.length) { lqEmpty(root, 'book-open', 'Your playbook is empty', 'Tag a setup on your trades and each one gets a page here with its numbers.'); return; }
    const grid = root.createDiv({ cls: 'vk-grid' });
    setups.forEach((r, i) => {
      const last = r.list.reduce((a, t) => (t.date > a ? t.date : a), '');
      const rk = rulesKeptStats(r.list);
      const body = vkCard(grid, { label: `${tx('Last used')} ${last}`, cls: 'vk-play', attr: { style: `--i:${i}`, tabindex: '0', role: 'link' } });
      const card = body.vkCard;
      body.createDiv({ cls: 'vk-card-name', text: r.name });
      vkFigure(body, money(Math.round(r.net)), '', { size: 'l', money: true, numTone: lqTone(r.net) === 'is-up' ? 'gain' : lqTone(r.net) === 'is-down' ? 'lose' : '' });
      const vals = [0];
      for (const t of [...r.list].sort(byTime)) vals.push(vals[vals.length - 1] + netPnl(t));
      vkSpark(body, lqLine(vals, 260, 54, 3).d, { W: 260, H: 54, tone: lqTone(r.net) === 'is-up' ? 'gain' : lqTone(r.net) === 'is-down' ? 'lose' : '' });
      vkRows(body, [
        [tx('Rules kept'), rk.pct === null ? '—' : String(rk.pct), rk.pct === null ? '' : '%'],
        [tx('Trades'), String(r.trades)],
        [tx('Win rate'), String(Math.round(r.winRate)), '%'],
        [tx('Profit factor'), r.profitFactor === null ? '—' : r.profitFactor.toFixed(2)],
        [tx('Avg R'), r.avgR === null ? '—' : r.avgR.toFixed(2), r.avgR === null ? '' : 'R'],
      ]);
      if (rk.checked) body.createDiv({ cls: 'vk-note', text: `${rk.clean}/${rk.checked} ${tx('trades with every rule kept')}` });
      const edit = vkButton(body, tx('Setup rules'), null, { kind: 'quiet', icon: 'list-checks', cls: 'vk-play-rules' });
      edit.addEventListener('click', (e) => { e.stopPropagation(); new SetupRulesModal(this.app, this.plugin, r.name, () => this.render()).open(); });
      edit.addEventListener('keydown', (e) => e.stopPropagation());
      const go = () => this.plugin.showInJournal('all', 'all', { setup: r.name });
      card.addEventListener('click', go);
      card.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    });
    return;
  }

  // the rules: the trees on a rail, the chosen one as a flow of steps
  const body = root.createDiv({ cls: 'tvj-lq-rules' });
  const rail = body.createDiv({ cls: 'tvj-lq-rules-rail' });
  const pick = (value, label, icon) => {
    const on = value === this.current;
    const b = rail.createEl('button', { cls: `tvj-lq-rules-pick${on ? ' is-active' : ''}` });
    setIcon(b.createSpan({ cls: 'tvj-lq-rules-pick-icon' }), icon);
    b.createSpan({ text: label });
    b.addEventListener('click', () => { if (!on) smoothly(() => { this.current = value; this.render(); }, 'tab'); });
  };
  for (const f of files) pick(f.path, f.basename, 'git-fork');
  rail.createDiv({ cls: 'tvj-lq-home-eyebrow tvj-lq-rules-built', text: tx('Built in') });
  pick('builtin:loss', tx('Review questions — losing trade'), 'circle-help');
  pick('builtin:win', tx('Review questions — winning trade'), 'circle-help');

  const editable = !!file;
  const roots = editable ? parseOutline(await this.app.vault.cachedRead(file))
    : reviewTree(this.current === 'builtin:win' ? WIN_REVIEW : LOSS_REVIEW, this.current === 'builtin:win' ? 'Winning trade' : 'Losing trade');
  const save = async () => { await this.app.vault.modify(file, outlineToMarkdown(roots)); this.render(); };
  const sheet = body.createDiv({ cls: 'tvj-lq-home-card tvj-lq-flow' });
  const head = sheet.createDiv({ cls: 'tvj-lq-flow-head' });
  head.createDiv({ cls: 'tvj-lq-flow-title', text: file ? file.basename : rail.querySelector('.is-active span:last-child')?.textContent || '' });
  if (file) labArrow(lqButton(head, 'file-text', 'Open note', () => this.plugin.openInSide(file), 'tvj-lq-btn-quiet'));
  else head.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Read-only') });
  if (!roots.length) {
    sheet.createDiv({ cls: 'tvj-lq-home-sub', text: tx('This tree is empty.') });
    if (editable) lqButton(sheet, 'plus', 'Add the first box', () => new TextPromptModal(this.app, 'First box', '', (text) => { roots.push({ text, children: [] }); save(); }).open());
    return;
  }
  let n = 0;
  const step = (parent, node, list, depth) => {
    const li = parent.createDiv({ cls: `tvj-lq-flow-step${node.children.length ? '' : ' is-leaf'}${/\?\s*$/.test(node.text) ? ' is-question' : ''}`, attr: { style: `--i:${n++};--d:${depth}` } });
    const row = li.createDiv({ cls: 'tvj-lq-flow-row' });
    setIcon(row.createSpan({ cls: 'tvj-lq-flow-mark' }), /\?\s*$/.test(node.text) ? 'circle-help' : node.children.length ? 'git-branch' : 'circle-check');
    row.createDiv({ cls: 'tvj-lq-flow-text', text: node.text });
    if (editable) {
      const tools = row.createDiv({ cls: 'tvj-lq-flow-tools' });
      const tool = (icon, label, run) => { const b = tools.createEl('button', { cls: 'tvj-lq-flow-tool', attr: { 'aria-label': tx(label) } }); setIcon(b, icon); b.addEventListener('click', (e) => { e.stopPropagation(); run(); }); };
      tool('plus', 'Add a branch', () => new TextPromptModal(this.app, 'New branch', '', (text) => { node.children.push({ text, children: [] }); save(); }).open());
      tool('pencil', 'Rename', () => new TextPromptModal(this.app, 'Rename', node.text, (text) => { node.text = text; save(); }).open());
      tool('x', 'Delete', () => { list.splice(list.indexOf(node), 1); save(); });
    }
    if (node.children.length) {
      const kids = li.createDiv({ cls: 'tvj-lq-flow-kids' });
      for (const c of node.children) step(kids, c, node.children, depth + 1);
    }
  };
  const flow = sheet.createDiv({ cls: 'tvj-lq-flow-list' });
  for (const r of roots) step(flow, r, roots, 0);
  if (editable) lqButton(sheet, 'plus', 'Add a box', () => new TextPromptModal(this.app, 'New box', '', (text) => { roots.push({ text, children: [] }); save(); }).open(), 'tvj-lq-btn-quiet');
};

/** A glass switch between two sister pages: [[key, icon, label]], the one on now, and what a click does. */
function lqSwitch(parent, items, current, go) {
  return vkTabs(parent, items.map(([key, icon, label]) => [key, tx(label), icon]), current, (key) => smoothly(() => go(key), 'tab'));
}
DashboardView.prototype.lqAnalyticsTabs = function (right) {
  lqSwitch(right, [['analytics', 'chart-no-axes-combined', 'Analytics'], ['simulation', 'dices', 'Simulation']], this.tab, (k) => { this.tab = k; this.render(); });
};
AccountsView.prototype.lqTabs = function (right) {
  lqSwitch(right, [['accounts', 'wallet', 'Accounts'], ['tracker', 'receipt', 'Challenge tracker']], this.tab === 'tracker' ? 'tracker' : 'accounts', (k) => { this.tab = k; this.render(); });
  lqEye(this.plugin, right);
};

/** A ring that fills to `share` (0–1), with a word in the middle. */
function lqRing(parent, share, label, cls) {
  const R = 34, C = 2 * Math.PI * R;
  const wrap = parent.createDiv({ cls: `tvj-lq-ring ${cls || ''}` });
  const svg = svgEl(wrap, 'svg', { viewBox: '0 0 80 80', 'aria-hidden': 'true' });
  svgEl(svg, 'circle', { cx: 40, cy: 40, r: R, class: 'tvj-lq-ring-track' });
  svgEl(svg, 'circle', { cx: 40, cy: 40, r: R, class: 'tvj-lq-ring-arc', 'stroke-dasharray': C.toFixed(1), 'stroke-dashoffset': (C * (1 - Math.max(0, Math.min(1, share)))).toFixed(1), style: `--c:${C.toFixed(1)}` });
  wrap.createDiv({ cls: 'tvj-lq-ring-word', text: label });
  return wrap;
}

// ----- Simulation: a thousand futures drawn from your own trades -----
DashboardView.prototype.renderLiquidSimulation = function (root, allItems, groups) {
  const allTrades = allItems.map((x) => x.trade);
  const picked = new Set(filterScope(filterPeriod(allTrades, this.period), this.accountScope, groups));
  const trades = allTrades.filter((t) => picked.has(t));
  const right = lqPageHead(root, 'Simulation', `${trades.length} ${tx(trades.length === 1 ? 'trade' : 'trades')} · ${tx('drawn at random, 1,000 times')}`);
  this.lqAnalyticsTabs(right);
  lqScope(this, right, allTrades, groups);

  // how far ahead, and where the account would stop you
  const knobs = root.createDiv({ cls: 'tvj-lq-sim-knobs' });
  const ahead = knobs.createDiv({ cls: 'tvj-lq-sim-knob' });
  ahead.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('Trades ahead') });
  vkTabs(ahead, [100, 250, 500, 1000].map((n) => [n, String(n)]), this.simTrades, (n) => { this.simTrades = n; softRender(this); });
  const lim = knobs.createDiv({ cls: 'tvj-lq-sim-knob' });
  lim.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('Drawdown limit') });
  const field = lim.createDiv({ cls: 'tvj-lq-sim-field' });
  field.createSpan({ text: '$' });
  const input = field.createEl('input', { type: 'text', attr: { inputmode: 'decimal', placeholder: tx('none'), 'aria-label': tx('Drawdown limit') }, value: this.simLimit || '' });
  input.addEventListener('change', () => { this.simLimit = input.value; softRender(this); });

  const ddLimit = Number(this.simLimit) > 0 ? Number(this.simLimit) : null;
  const pnls = trades.map(netPnl), key = `${this.simTrades}|${ddLimit}|${pnls.join(',')}`;
  if (!this.simKept || this.simKept.key !== key) this.simKept = { key, result: simulate(pnls, this.simTrades, ddLimit) };
  const p = this.simKept.result;
  if (!p) { lqEmpty(root, 'dices', 'Not enough trades yet', 'At least 5 trades in the selected account and period are needed for a simulation.'); return; }
  const m = (n) => money(Math.round(n));

  // the typical future, and the odds it ends up
  const hero = root.createDiv({ cls: 'tvj-lq-home-hero tvj-lq-sim-hero' });
  const hw = hero.createDiv({ cls: 'tvj-lq-home-hero-words' });
  hw.createDiv({ cls: 'tvj-lq-home-eyebrow', text: `${tx('Typical result after')} ${this.simTrades} ${tx('trades')}` });
  hw.createDiv({ cls: `tvj-lq-home-total ${lqTone(p.final.p50)}`, text: m(p.final.p50) });
  const chips = hw.createDiv({ cls: 'tvj-lq-home-chips' });
  chips.createSpan({ cls: `tvj-lq-home-chip ${lqTone(p.final.p10)}`, text: `${tx('Bad case')} ${m(p.final.p10)}` });
  chips.createSpan({ cls: `tvj-lq-home-chip ${lqTone(p.final.p90)}`, text: `${tx('Good case')} ${m(p.final.p90)}` });
  const rings = hero.createDiv({ cls: 'tvj-lq-sim-rings' });
  const r1 = rings.createDiv({ cls: 'tvj-lq-sim-ringbox' });
  lqRing(r1, p.probProfit / 100, `${Math.round(p.probProfit)}%`, p.probProfit >= 50 ? 'is-up' : 'is-down');
  r1.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Chance of profit') });
  if (p.ruinProb !== null) {
    const r2 = rings.createDiv({ cls: 'tvj-lq-sim-ringbox' });
    lqRing(r2, p.ruinProb / 100, `${Math.round(p.ruinProb)}%`, p.ruinProb > 20 ? 'is-down' : 'is-up');
    r2.createDiv({ cls: 'tvj-lq-home-sub', text: tx('Chance of hitting the limit') });
  }

  // the fan: where 80% of the runs land, and the middle one
  const fan = lqCard(root, 'Where the runs end up', 3, 'tvj-lq-sim-fan');
  const W = 640, H = 230, P = 8;
  const lo = Math.min(0, ...p.points.map((q) => q.p10)), hi = Math.max(0, ...p.points.map((q) => q.p90)), span = hi - lo || 1;
  const x = (n) => P + (n / this.simTrades) * (W - 2 * P);
  const y = (v) => P + ((hi - v) / span) * (H - 2 * P);
  const pts = (k) => p.points.map((q) => `${x(q.n).toFixed(1)},${y(q[k]).toFixed(1)}`);
  const svg = svgEl(fan.createDiv({ cls: 'tvj-lq-sim-plot' }), 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': tx('Where the runs end up') });
  svgEl(svg, 'line', { x1: 0, x2: W, y1: y(0), y2: y(0), class: 'tvj-lq-home-zero' });
  if (ddLimit) svgEl(svg, 'line', { x1: 0, x2: W, y1: y(-ddLimit), y2: y(-ddLimit), class: 'tvj-lq-sim-limit' });
  svgEl(svg, 'polygon', { points: [...pts('p90'), ...pts('p10').reverse()].join(' '), class: 'tvj-lq-sim-band' });
  for (const k of ['p10', 'p90']) svgEl(svg, 'path', { d: `M${pts(k).join(' L')}`, class: 'tvj-lq-sim-edge', pathLength: 1 });
  svgEl(svg, 'path', { d: `M${pts('p50').join(' L')}`, class: `tvj-lq-home-line ${lqTone(p.final.p50)}`, pathLength: 1 });
  const ends = fan.createDiv({ cls: 'tvj-lq-home-curve-ends' });
  ends.createSpan({ text: tx('Now') });
  ends.createSpan({ text: `${this.simTrades} ${tx('trades')}` });

  // what the bad stretches look like
  const tiles = root.createDiv({ cls: 'tvj-lq-home-tiles tvj-lq-sim-tiles' });
  [['Typical max drawdown', m(-p.ddMedian), 'is-down'], ['1 run in 10 is worse than', m(-p.ddP90), 'is-down'], ['Spread of results', `${m(p.final.p10)} → ${m(p.final.p90)}`, '']]
    .forEach(([label, value, cls], i) => {
      const el = tiles.createDiv({ cls: 'tvj-lq-home-tile', attr: { style: `--i:${i + 4}` } });
      el.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(label) });
      el.createDiv({ cls: `tvj-lq-home-num ${cls}`, text: value });
    });
  root.createDiv({ cls: 'tvj-lq-home-sub tvj-lq-sim-note', text: tx('Each run draws results at random from your selected trades. It assumes future trades look like these ones.') });
};

// ----- Challenge tracker: what the challenges cost against what came back -----
AccountsView.prototype.renderLiquidTracker = function (root) {
  const plugin = this.plugin, settings = plugin.settings;
  const demo = demoAccountsOf(settings.accountInfo);
  const costs = (settings.costs || []).filter((x) => !demo.has(x.account)), payouts = (settings.payouts || []).filter((x) => !demo.has(x.account));
  const shownCosts = filterPeriod(costs, this.trackerPeriod), shownPayouts = filterPeriod(payouts, this.trackerPeriod);
  const right = lqPageHead(root, 'Challenge tracker', tx('What the challenges cost, and what the payouts brought back'));
  this.lqTabs(right);
  const scope = right.createDiv({ cls: 'tvj-lq-home-scope' });
  plugin.periodSelect(scope, [...costs, ...payouts], this.trackerPeriod, (v) => { this.trackerPeriod = v; this.render(); });
  lqButton(right, 'plus', 'Cost', () => new CostModal(this.app, plugin, null, () => rerender(this)).open(), 'mod-cta');
  if (!shownCosts.length && !shownPayouts.length) {
    lqEmpty(root, 'receipt', costs.length || payouts.length ? 'No costs or payouts in this period.' : 'No costs yet', costs.length || payouts.length ? null : 'Add what each evaluation cost, plus activation fees and resets, and this shows what you spent, what the payouts brought back and your ROI.');
    return;
  }
  const t = challengeTracker(shownCosts, shownPayouts, settings.accountInfo);

  // the bottom line: net, ROI, and how much came back for each dollar spent
  const hero = root.createDiv({ cls: 'tvj-lq-home-hero tvj-lq-trk-hero' });
  const hw = hero.createDiv({ cls: 'tvj-lq-home-hero-words' });
  hw.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('Net') });
  hw.createDiv({ cls: `tvj-lq-home-total ${lqTone(t.net)}`, text: signedMoney(t.net) });
  const chips = hw.createDiv({ cls: 'tvj-lq-home-chips' });
  chips.createSpan({ cls: 'tvj-lq-home-chip is-down', text: `${tx('Spent')} ${cents(t.spent)}` });
  chips.createSpan({ cls: 'tvj-lq-home-chip is-up', text: `${tx('Received')} ${cents(t.received)}` });
  const rb = hero.createDiv({ cls: 'tvj-lq-sim-ringbox' });
  lqRing(rb, t.spent > 0 ? t.received / t.spent / 2 : 0, roiText(t.roi), lqTone(t.net));
  rb.createDiv({ cls: 'tvj-lq-home-sub', text: tx('ROI') });

  const extras = [['activation', t.activations], ['reset', t.resets], ['other', t.others]].filter(([, n]) => n).map(([k, n]) => `${tx(COST_KINDS[k])} ×${n}`).join(' · ');
  const tiles = root.createDiv({ cls: 'tvj-lq-home-tiles tvj-vh-statrow' });
  [['Spent on evaluations', cents(t.evals), `${t.bought} ${tx('bought')}`], ['Activation fees & resets', cents(t.extra), extras || tx('none')], ['Payouts received', cents(t.received), `${t.payoutCount} ${tx(t.payoutCount === 1 ? 'payout' : 'payouts')}`]]
    .forEach(([label, value, sub], i) => {
      const el = tiles.createDiv({ cls: 'tvj-lq-home-tile', attr: { style: `--i:${i}` } });
      el.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(label) });
      visionNumber(el.createDiv({ cls: `tvj-lq-home-num${i === 2 && t.received > 0 ? ' is-up' : ''}` }), value);
      el.createDiv({ cls: 'tvj-lq-home-sub', text: sub });
    });

  const grid = root.createDiv({ cls: 'tvj-lq-home-grid tvj-lq-an-grid' });
  // each firm: what went in against what came out
  if (t.firms.length) {
    const fc = lqCard(grid, 'By firm', 3, 'tvj-lq-trk-firms');
    const most = Math.max(1, ...t.firms.flatMap((r) => [r.spent, r.received]));
    t.firms.forEach((r, i) => {
      const row = fc.createDiv({ cls: 'tvj-lq-trk-firm', attr: { style: `--i:${i}` } });
      const top = row.createDiv({ cls: 'tvj-lq-trk-firm-top' });
      if (FIRM_LOGOS[r.firm]) top.createEl('img', { cls: 'tvj-lq-trk-logo', attr: { src: FIRM_LOGOS[r.firm], alt: '' } });
      else top.createSpan({ cls: 'tvj-lq-trk-logo is-blank' });
      top.createDiv({ cls: 'tvj-lq-trk-firm-name', text: r.firm || tx('No firm') });
      top.createSpan({ cls: `tvj-lq-acc-state ${r.net >= 0 ? 'is-passed' : 'is-breached'}`, text: roiText(r.roi) });
      for (const [label, v, cls] of [['Spent', r.spent, 'is-down'], ['Received', r.received, 'is-up']]) {
        const b = row.createDiv({ cls: 'tvj-lq-trk-bar' });
        b.createSpan({ cls: 'tvj-lq-home-sub', text: tx(label) });
        b.createDiv({ cls: 'tvj-lq-bars-track' }).createDiv({ cls: `tvj-lq-bars-fill ${cls}`, attr: { style: `--w:${Math.round((v / most) * 100)}%;--i:${i}` } });
        b.createSpan({ cls: 'tvj-lq-trk-bar-value', text: cents(v) });
      }
    });
  }
  // every cost and payout, newest first, as a timeline
  const lc = lqCard(grid, 'Costs and payouts', 4, 'tvj-lq-trk-ledger');
  const entries = [...shownCosts.map((x) => ({ x, cost: true })), ...shownPayouts.map((x) => ({ x, cost: false }))]
    .sort((p, q) => String(q.x.date).localeCompare(String(p.x.date)) || (p.cost === q.cost ? 0 : p.cost ? 1 : -1));
  const list = lc.createDiv({ cls: 'tvj-lq-trk-list' });
  entries.forEach(({ x, cost }, i) => {
    const row = list.createDiv({ cls: `tvj-lq-trk-item ${cost ? 'is-cost' : 'is-payout'}`, attr: { style: `--i:${i}`, tabindex: '0', role: 'button' } });
    setIcon(row.createSpan({ cls: 'tvj-lq-trk-icon' }), cost ? 'receipt' : 'banknote');
    const words = row.createDiv({ cls: 'tvj-lq-trk-words' });
    words.createDiv({ cls: 'tvj-lq-trk-what', text: cost ? tx(COST_KINDS[x.kind] || COST_KINDS.other) : tx('Payout') });
    words.createDiv({ cls: 'tvj-lq-home-sub', text: [x.date, x.account, cost ? x.note : ''].filter(Boolean).join(' · ') });
    row.createDiv({ cls: `tvj-lq-trk-amount ${cost ? 'is-down' : 'is-up'}`, text: cost ? cents(-(Number(x.amount) || 0)) : `+${cents(payoutReceived(x))}` });
    if (!cost) {
      // the payout's certificate again, any time (the row itself still opens the account)
      const cert = vkButton(row, tx('View certificate'), null, { kind: 'quiet', icon: 'award', iconOnly: true, cls: 'vk-trk-cert' });
      cert.setAttribute('title', tx('View certificate'));
      cert.addEventListener('click', (e) => { e.stopPropagation(); new CertificateModal(this.app, plugin, x).open(); });
      cert.addEventListener('keydown', (e) => e.stopPropagation());
    }
    const go = cost ? () => new CostModal(this.app, plugin, x, () => rerender(this)).open() : x.account ? () => new AccountOverviewModal(this.app, plugin, x.account).open() : null;
    if (go) {
      row.addEventListener('click', go);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    }
  });
  root.createDiv({ cls: 'tvj-lq-home-sub tvj-lq-sim-note', text: tx('ROI = (payouts received − money spent) ÷ money spent. Payouts count what you received after the split.') });
};
