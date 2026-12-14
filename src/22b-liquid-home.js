// ---------- Liquid's home: one P&L hero, three numbers, the curve, the week and a score shape ----------

/** The five spokes of Liquid's score shape, each 0–100: how often you win, how much wins outweigh losses, the
 *  average R, how many trading days end green, and how many reviewed trades kept to the plan. */
function homeScore(trades) {
  const s = computeStats(trades);
  const clamp = (n) => Math.max(0, Math.min(100, Math.round(n)));
  const days = [...dailyResults(trades).values()];
  const green = days.filter((d) => d.pnl > 0).length;
  const clean = trades.map(tradeCleanScore).filter((n) => n !== null);
  const pf = s.profitFactor === null ? (s.wins ? 3 : 0) : s.profitFactor;
  return [
    ['Win rate', clamp(s.winRate)],
    ['Profit factor', clamp((pf / 3) * 100)],
    ['Avg R', clamp(s.avgR === null ? 0 : (s.avgR / 2) * 100)],
    ['Consistency', clamp(days.length ? (green / days.length) * 100 : 0)],
    ['Discipline', clamp(clean.length ? clean.reduce((a, b) => a + b, 0) / clean.length : 0)],
  ];
}

/** The running total after each trading day, oldest first: [{ day, total }]. */
function cumulativeByDay(trades) {
  let total = 0;
  return [...dailyResults(trades).entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([day, d]) => ({ day, total: (total += d.pnl) }));
}

/** P&L for each day of the week that holds `today`, Monday first: [{ day, pnl, trades }]. */
function weekPnl(trades, today) {
  const d = new Date(`${today}T12:00:00`);
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const daily = dailyResults(trades);
  return Array.from({ length: 7 }, (_, i) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    const key = isoDay(day);
    const r = daily.get(key) || { pnl: 0, trades: 0 };
    return { day: key, pnl: r.pnl, trades: r.trades };
  });
}

const SVG_NS = 'http://www.w3.org/2000/svg';
const svgEl = (parent, tag, attrs) => {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs || {})) el.setAttribute(k, String(v));
  parent.appendChild(el);
  return el;
};

/** Keep one blurred copy of a static raw wallpaper under the active Dashboard glass. The mask follows the pane;
 *  the image filter itself stays fixed so scrolling only recomposites the clip instead of sampling the scene again. */
function syncLqWallpaperBlurCache(plugin) {
  const container = plugin.app.workspace.containerEl;
  const workspace = container.matches && container.matches('.workspace') ? container : container.querySelector('.workspace') || document.querySelector('.workspace');
  if (!workspace) return;
  let state = plugin.lqWallpaperBlurCache;
  if (!state || state.workspace !== workspace) {
    if (state) state.dispose();
    let frame = 0;
    let observedPane = null;
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(update); };
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    const bodyWatch = typeof MutationObserver !== 'undefined' ? new MutationObserver(schedule) : null;
    const update = () => {
      frame = 0;
      const pane = workspace.querySelector('.workspace-leaf.mod-active .tvj-dashboard.tvj-lq-home .tvj-vh-glass');
      const enabled = document.body.classList.contains('tvj-wallraw') && !document.body.classList.contains('tvj-wallvideo') && pane;
      if (observedPane !== pane) {
        if (resize && observedPane) resize.unobserve(observedPane);
        observedPane = pane || null;
        if (resize && observedPane) resize.observe(observedPane);
      }
      if (!enabled) {
        workspace.classList.remove('tvj-glass-cache-active');
        workspace.style.removeProperty('--tvj-glass-cache-clip');
        return;
      }
      const wr = workspace.getBoundingClientRect();
      const r = pane.getBoundingClientRect();
      const radius = getComputedStyle(pane).borderTopLeftRadius || '40px';
      const clip = `inset(${(r.top - wr.top).toFixed(2)}px ${(wr.right - r.right).toFixed(2)}px ${(wr.bottom - r.bottom).toFixed(2)}px ${(r.left - wr.left).toFixed(2)}px round ${radius})`;
      workspace.style.setProperty('--tvj-glass-cache-clip', clip);
      workspace.classList.add('tvj-glass-cache-active');
    };
    const dispose = () => {
      if (frame) window.cancelAnimationFrame(frame);
      document.removeEventListener('scroll', schedule, true);
      window.removeEventListener('resize', schedule);
      if (resize) resize.disconnect();
      if (bodyWatch) bodyWatch.disconnect();
      workspace.classList.remove('tvj-glass-cache-active');
      workspace.style.removeProperty('--tvj-glass-cache-clip');
    };
    document.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    if (resize) resize.observe(workspace);
    if (bodyWatch) bodyWatch.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
    plugin.registerEvent(plugin.app.workspace.on('active-leaf-change', schedule));
    plugin.registerEvent(plugin.app.workspace.on('layout-change', schedule));
    state = plugin.lqWallpaperBlurCache = { workspace, schedule, dispose };
    plugin.register(() => { if (plugin.lqWallpaperBlurCache === state) { dispose(); plugin.lqWallpaperBlurCache = null; } });
  }
  state.schedule();
}

/** Priority's Dashboard: the session itself (phase and countdown, ritual, mistakes, Trade Gate, timeline) and nothing
 *  from past weeks. It keeps time by itself, but never redraws under a hand that is typing in it. */
function prioritySession(view, root) {
  const scope = root.querySelector && root.querySelector('.tvj-lq-home-scope');
  if (scope) scope.remove(); // account and period shape past figures, which are not on this screen
  const box = root.createDiv({ cls: 'tvj-ses tvj-prio-ses' });
  renderSessionTab(view, box, { lean: true });
  if (view.prioTick) window.clearInterval(view.prioTick);
  view.prioTick = window.setInterval(() => {
    if (!box.isConnected) { window.clearInterval(view.prioTick); view.prioTick = 0; return; }
    if (box.contains(box.ownerDocument.activeElement) || box.matches(':hover')) return;
    box.empty();
    renderSessionTab(view, box, { lean: true });
    if (LANG === 'vi') localize(box);
  }, 30000);
  view.registerInterval(view.prioTick);
}

DashboardView.prototype.renderLiquidHome = function (root, allItems, groups) {
  root.addClass('tvj-lq-home');
  syncLqWallpaperBlurCache(this.plugin);
  root.toggleClass('tvj-lq-hide-pnl', false); // one switch only, on <body>: a class left on the page kept other tabs blurred
  const allTrades = allItems.map((x) => x.trade);
  const picked = new Set(filterScope(filterPeriod(allTrades, this.period), this.accountScope, groups));
  const items = allItems.filter((x) => picked.has(x.trade));
  const trades = items.map((x) => x.trade);
  const today = isoDay(new Date());
  const hidden = !!this.plugin.settings.hideMoney;
  const cash = (n) => money(n); // Hide P&L blurs these (.tvj-lq-money), it does not swap them for dots
  const tone = (n) => (n !== 0 && Math.abs(n) <= MONEY_FX.breakEven ? 'is-even' : n > 0 ? 'is-up' : n < 0 ? 'is-down' : '');

  if (isPriority(this.plugin.settings)) { prioritySession(this, root); return; }

  // ----- the head: a quiet mono strip (what you are looking at, the scope, the date), one solid button -----
  const button = lqButton;
  const hud = root.createDiv({ cls: 'tvj-vh-hud' });
  const words = hud.createDiv({ cls: 'tvj-lq-pagehead-words' }); // the same heading as every other screen, the date under it
  words.createDiv({ cls: 'tvj-lq-pagetitle', text: tx('Dashboard') });
  words.createSpan({ cls: 'tvj-vh-mono', text: new Date().toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'long', month: 'long', day: 'numeric' }) });
  const scope = hud.createDiv({ cls: 'tvj-lq-home-scope' });
  this.plugin.scopeSelect(scope, allTrades, groups, this.accountScope, (v) => { this.accountScope = v; this.render(); }, { onAdd: (name) => { this.accountScope = `account:${name}`; this.render(); } });
  this.plugin.periodSelect(scope, allTrades, this.period, (v) => { this.period = v; this.render(); });
  button(hud, 'plus', 'New trade', () => new NewTradeModal(this.app, this.plugin).open(), 'mod-cta');

  if (!allItems.length || !trades.length) {
    const empty = root.createDiv({ cls: 'tvj-card tvj-lq-empty' });
    setIcon(empty.createDiv({ cls: 'tvj-lq-empty-icon' }), 'layout-dashboard');
    empty.createDiv({ cls: 'tvj-lq-empty-title', text: tx(allItems.length ? 'No trades in this view' : 'No trades yet') });
    empty.createDiv({ cls: 'tvj-muted', text: tx('Log your first trade, or import them from your platform.') });
    visionEmptyPills(this, empty);
    return;
  }

  const s = computeStats(trades);

  // ----- the headline: the total, huge and thin, paired with a precision monochrome tick ruler (one hairline per trade) -----
  const hero = root.createDiv({ cls: 'tvj-vh-hero' });
  const heroMain = hero.createDiv({ cls: 'tvj-vh-hero-main' });
  heroMain.createDiv({ cls: 'tvj-vh-kicker', text: tx('Total P&L') });
  lqRollUp(heroMain.createDiv({ cls: `tvj-vh-total ${tone(s.net)} tvj-lq-money`, text: cash(s.net) }), s.net, cash);
  const chips = heroMain.createDiv({ cls: 'tvj-vh-line' });
  const since = new Date();
  since.setDate(since.getDate() - 6);
  const weekTrades = trades.filter((t) => t.date >= isoDay(since));
  const week = weekTrades.reduce((a, t) => a + netPnl(t), 0);
  const info = this.plugin.settings.accountInfo || {};
  const starts = [...new Set(trades.map((t) => t.account).filter(Boolean))].map((a) => accountBalance(a, allTrades, info, this.plugin.settings.payouts)).filter(Boolean);
  const base = sum(starts.map((b) => b.start));
  const weekLine = chips.createSpan({ cls: `tvj-lq-home-weekline ${tone(week)}` });
  setIcon(weekLine.createSpan({ cls: 'tvj-lq-home-weekline-arrow' }), week < 0 ? 'arrow-down-right' : 'arrow-up-right');
  weekLine.createSpan({ cls: `tvj-lq-home-weekline-num${base > 0 ? '' : ' tvj-lq-money'}`, text: base > 0 ? `${(week / base * 100).toFixed(1)}%` : `${week > 0 ? '+' : ''}${cash(week)}` });
  weekLine.createSpan({ cls: 'tvj-lq-home-weekline-words', text: ` ${tx('in 7 days')}` });
  const weekW = weekTrades.filter((t) => netPnl(t) > 0).length, weekL = weekTrades.filter((t) => netPnl(t) < 0).length;
  chips.createSpan({ cls: 'tvj-lq-home-wl', text: `${weekW}W / ${weekL}L` });
  const streak = rulesStreak(trades, this.plugin.settings.maxTradesPerDay);
  if (streak.cur > 0) chips.createSpan({ cls: 'tvj-lq-home-wl tvj-lq-home-streak', text: `${streak.cur} ${tx(streak.cur === 1 ? 'day with every rule kept' : 'days in a row with every rule kept')}` });
  const plan = chips.createEl('button', { cls: 'tvj-lq-home-plan', text: `${tx('Start pre-market plan')} →` });
  plan.addEventListener('click', () => new DayReviewModal(this.app, this.plugin, today, this.plugin.todayScope(), 'plan').open());
  const dayFile = this.plugin.dayReviewPath ? this.app.vault.getAbstractFileByPath(this.plugin.dayReviewPath(today, this.plugin.todayScope())) : null;
  if (dayFile instanceof TFile) this.app.vault.cachedRead(dayFile).then((content) => {
    const fm = (this.app.metadataCache.getFileCache(dayFile) || {}).frontmatter || {};
    if (dayState({ fm, sections: daySections(content) }).planned) plan.setText(`${tx("Open today's plan")} →`);
  }).catch(() => {});

  // Precision Tick Ruler: one monochrome hairline per trade (most recent 60), hover scrubs trade details, click opens the note
  const ordered = items.slice().sort((a, b) => String(a.trade.date || '').localeCompare(String(b.trade.date || '')) || byTime(a.trade, b.trade));
  const slice = ordered.slice(-60);
  const ruler = hero.createDiv({ cls: 'tvj-vh-ruler' });
  const baseReadout = `${trades.length} ${tx(trades.length === 1 ? 'trade' : 'trades')}`;
  const readout = ruler.createDiv({ cls: 'tvj-vh-ruler-readout', text: baseReadout });
  const bars = ruler.createDiv({ cls: 'tvj-vh-ruler-bars', attr: { role: 'list', 'aria-label': baseReadout } });
  const maxAbs = Math.max(1, ...slice.map((x) => Math.abs(netPnl(x.trade))));
  const fmtDate = (iso) => {
    if (!iso) return '';
    const d = new Date(`${iso}T12:00:00`);
    return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'short', day: 'numeric' });
  };
  for (const item of slice) {
    const tr = item.trade, p = netPnl(tr), rr = rMultiple(tr);
    const kind = Math.abs(p) <= MONEY_FX.breakEven ? 'be' : p > 0 ? 'win' : 'loss';
    const mag = rr !== null && Number.isFinite(rr) ? Math.min(1, Math.abs(rr) / 4) : Math.min(1, Math.abs(p) / maxAbs);
    const h = kind === 'win' ? Math.round(22 + mag * 34) : kind === 'loss' ? Math.round(12 + mag * 20) : 10;
    const sym = tr.symbol || '—';
    const detail = () => {
      const dateStr = fmtDate(tr.date);
      if (this.plugin.settings.hideMoney || document.body.classList.contains('tvj-hide-money')) return [dateStr, sym].filter(Boolean).join(' · ');
      const metric = rr !== null && Number.isFinite(rr) ? `${rr > 0 ? '+' : ''}${rr.toFixed(1)}R` : cash(p);
      return [dateStr, sym, metric].filter(Boolean).join(' · ');
    };
    const tick = bars.createEl('button', { cls: `tvj-vh-tick is-${kind}`, attr: { type: 'button', role: 'listitem', 'aria-label': `${fmtDate(tr.date)} ${sym}`.trim(), style: `--th:${h}px` } });
    tick.addEventListener('mouseenter', () => readout.setText(detail()));
    tick.addEventListener('focus', () => readout.setText(detail()));
    if (item.file) tick.addEventListener('click', () => this.app.workspace.getLeaf(false).openFile(item.file));
  }
  bars.addEventListener('mouseleave', () => readout.setText(baseReadout));
  bars.addEventListener('focusout', (e) => { if (!bars.contains(e.relatedTarget)) readout.setText(baseReadout); });
  const rFoot = ruler.createDiv({ cls: 'tvj-vh-ruler-foot' });
  rFoot.createSpan({ text: fmtDate(slice[0] && slice[0].trade.date) });
  rFoot.createSpan({ cls: 'tvj-vh-ruler-count', text: `${trades.length} ${tx('logged')}` });

  // ----- the one flat notice (Atera): the weekly reflection, Friday to Monday -----
  const wd = new Date().getDay();
  if (wd === 5 || wd === 6 || wd === 0 || wd === 1) {
    vkNotice(root, tx('Weekly reflection'), tx('Look back on your week: what worked, what to keep.'), `${tx('Open journal')} →`, () => this.plugin.openView(JOURNAL_VIEW_TYPE));
  }

  if (sampleActive(this.plugin.settings)) {
    vkNotice(root, tx('Sample journal'), tx('These trades are made up, so you can look around. Your own trades are not here.'), `${tx('Exit the sample')} →`, () => exitSample(this.plugin), { cls: 'is-sample' });
  }

  // ----- trades still waiting for a review: the same flat notice, counted across every account -----
  const waiting = this.plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
  if (waiting) {
    vkNotice(root, tx('Unreviewed'), `${waiting} ${tx(waiting === 1 ? 'trade is waiting for its review.' : 'trades are waiting for their review.')}`, `${tx('Review them')} →`, () => new PendingTradeSuggest(this.app, this.plugin).open(), { cls: 'is-unreviewed' });
  }

  renderGettingStarted(root, this.plugin, trades.length, () => this.render());

  // ----- three big figures, hairlines between (Vision Kit) -----
  const figs = root.createDiv({ cls: 'vk-strip vk-strip--3' });
  const fig = (i, label, value, unit, cap) => vkStat(figs, tx(label), value, cap, { size: 'xl', unit: unit || '', attr: { style: `--i:${i}` } });
  const winR = avgWinR(trades); // the same figure as the Journal and Analytics
  fig(0, 'Avg win RR', winR !== null ? winR.toFixed(2) : '—', winR !== null ? 'R' : '', s.avgR === null ? tx('Add stops to see R') : `${tx('Avg R')} ${s.avgR.toFixed(2)}`);
  const wrFig = fig(1, 'Win rate', String(Math.round(s.winRate)), '%', `${s.wins} ${tx('won')} · ${s.losses} ${tx('lost')}`);
  vkMeter(wrFig, s.winRate);
  const ratio = s.avgLoss ? s.avgWin / -s.avgLoss : null;
  fig(2, 'Avg win / loss', ratio === null ? '—' : ratio.toFixed(2), ratio === null ? '' : '×', `${cash(s.avgWin)} / ${cash(s.avgLoss)}`);

  // ----- the curve is the one glass object; beside it two hairline lists: the week and the score -----
  const lower = root.createDiv({ cls: 'tvj-vh-lower' });
  const curve = lower.createDiv({ cls: 'tvj-vh-glass tvj-lq-home-curve' });
  vkListHead(curve, tx('Cumulative P&L'));
  const pts = cumulativeByDay(trades);
  const W = 600, H = 220, P = 6;
  const vals = [0, ...pts.map((p) => p.total)];
  const lo = Math.min(...vals), hi = Math.max(...vals), span = hi - lo || 1;
  const x = (i) => P + (i / Math.max(1, vals.length - 1)) * (W - 2 * P);
  const y = (v) => P + (1 - (v - lo) / span) * (H - 2 * P);
  const line = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  const svg = svgEl(curve.createDiv({ cls: 'tvj-lq-home-curve-plot' }), 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': tx('Cumulative P&L') });
  svgEl(svg, 'line', { x1: 0, x2: W, y1: y(0), y2: y(0), class: 'tvj-lq-home-zero' });
  svgEl(svg, 'path', { d: line, class: `tvj-lq-home-line ${tone(s.net)}`, pathLength: 1 });
  const ends = curve.createDiv({ cls: 'tvj-vh-ends' });
  ends.createSpan({ text: pts[0].day });
  ends.createSpan({ text: pts[pts.length - 1].day });

  const side = lower.createDiv({ cls: 'tvj-vh-side' });
  const days = weekPnl(trades, today);
  const wsum = days.reduce((a, d) => a + d.pnl, 0);
  const kit = (c) => (c === 'is-up' ? 'gain' : c === 'is-down' ? 'lose' : '');
  const wk = side.createDiv({ cls: 'vk-list' });
  vkListHead(wk, tx('This week'), cash(wsum), { money: true, tone: kit(tone(wsum)) });
  const most = Math.max(1, ...days.map((d) => Math.abs(d.pnl)));
  vkBarRows(wk, days.map((d) => ({
    label: new Date(`${d.day}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short' }),
    value: d.trades ? cash(d.pnl) : '—',
    pct: (Math.abs(d.pnl) / most) * 100,
    tone: kit(tone(d.pnl)),
    money: true,
    today: d.day === today,
    ahead: d.day > today,
  })));
  const spokes = homeScore(trades);
  const overall = Math.round(spokes.reduce((a, [, v]) => a + v, 0) / spokes.length);
  const weakest = spokes.reduce((a, b) => (b[1] < a[1] ? b : a));
  const sc = side.createDiv({ cls: 'vk-list' });
  vkListHead(sc, tx('Score'), String(overall));
  vkBarRows(sc, spokes.map(([label, v]) => ({ label: tx(label), value: String(v), pct: v })));
  sc.createDiv({ cls: 'vk-note', text: `${tx('Weakest')}: ${tx(weakest[0])}` });

  // ----- the bottom edge: tiny pinned links instead of buttons -----
  const foot = root.createDiv({ cls: 'vk-foot' });
  const link = (text, run) => vkButton(foot, text, run, { kind: 'quiet' });
  link(`${tx('Open journal')} →`, () => this.plugin.openView(JOURNAL_VIEW_TYPE));
  link(`${tx('Full analytics')} →`, () => smoothly(() => { this.tab = 'analytics'; this.render(); }, 'tab'));
  link(hidden ? tx('Show P&L') : tx('Hide P&L'), () => this.plugin.toggleHideMoney());
};

/** The big P&L rolls up slowly from zero to the total when the Dashboard opens (and when the total changes). The screen redraws a
 *  few times while it loads: a redraw in the middle of the climb carries on from where it was, and a later one (or a return
 *  visit to Home) leaves the number alone. A redraw from a control on the page (a soft redraw), Still motion or Reduce motion also leave it as it is. */
let LQ_ROLL = { value: null, start: 0 };
const LQ_ROLL_LENGTH = 2600;
function lqRollUp(el, value, fmt) {
  const now = performance.now();
  const climbing = LQ_ROLL.value === value && now - LQ_ROLL.start < LQ_ROLL_LENGTH;
  // a total that already climbed (or was set without one) stays still on every later visit and redraw: the climb is for a new value only
  const justDone = LQ_ROLL.value === value;
  const soft = !!(el.closest && el.closest('.tvj-soft'));
  if (!climbing && (justDone || soft)) return;
  if (!Number.isFinite(value) || value === 0 || (typeof motionLevel === 'function' && motionLevel() === 'still')) { LQ_ROLL = { value, start: now }; return; }
  // the climb starts when it can be seen: after Vision's intro has lifted
  if (!climbing) LQ_ROLL = { value, start: Math.max(now, typeof TVJ_INTRO_LIFT === 'number' ? TVJ_INTRO_LIFT : 0) };
  const tick = (t) => {
    if (!el.isConnected) return;
    // a click or a key skipped the intro while the climb was still waiting for it: it starts now
    if (LQ_ROLL.start > t && typeof TVJ_INTRO_LIFT === 'number' && TVJ_INTRO_LIFT < LQ_ROLL.start) LQ_ROLL.start = Math.max(t, TVJ_INTRO_LIFT);
    const p = Math.max(0, Math.min(1, (t - LQ_ROLL.start) / LQ_ROLL_LENGTH)), eased = 1 - Math.pow(1 - p, 3); // a steady climb that settles slowly
    el.setText(fmt(p >= 1 ? value : value * eased));
    if (p < 1) window.requestAnimationFrame(tick);
  };
  tick(now);
}
