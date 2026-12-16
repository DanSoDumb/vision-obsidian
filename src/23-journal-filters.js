// ---------- journal filters ----------
//
// Every column of the Journal can narrow the list. A choice per field (symbol, side, result, setup, review) and a
// from–to range for the numbers (net P&L, R, quantity, entry, exit); an empty field lets every trade through.

const JOURNAL_CHOICES = ['symbol', 'side', 'result', 'grade', 'session', 'setup', 'mistake', 'reviewed', 'weekday', 'duration', 'sort'];
/** the Journal's orders (LiquidJournal's Sort): '' newest first */
const JOURNAL_SORTS = [['', 'Newest first'], ['old', 'Oldest first'], ['pnlHi', 'Highest P&L'], ['pnlLo', 'Lowest P&L'], ['gradeHi', 'Best grade'], ['gradeLo', 'Worst grade']];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** The holding-time group a trade falls in (a DURATION_BUCKETS label), or '' without an exit time. */
const durationLabel = (t) => (t.duration > 0 ? DURATION_BUCKETS.find(([, under]) => t.duration < under)[0] : '');
/** The words a trade can be found by from Liquid's search box: symbol, account, side, playbook, grade and its tags. */
const journalHaystack = (t) => [t.symbol, t.account, t.direction, t.playbook, t.grade, ...(t.setups || []), ...(t.confluences || []), ...(t.confirmations || []), ...(t.mistakes || []), ...(t.tags || [])].filter(Boolean).join(' ').toLowerCase();
/** How cleanly a reviewed trade was played, 0–100: the plan kept and no mistakes is 100, each mistake costs 25 and a
 *  broken plan 40. Null until the trade is reviewed. */
const tradeCleanScore = (t) => (!t.reviewed ? null : Math.max(0, 100 - 25 * (t.mistakes || []).length - (t.followedPlan === false ? 40 : 0)));
const JOURNAL_RANGES = [['pnl', 'Net P&L'], ['r', 'R'], ['qty', 'Qty'], ['entry', 'Entry'], ['exit', 'Exit']];
const emptyJournalFilter = () => Object.fromEntries([...JOURNAL_CHOICES, ...JOURNAL_RANGES.flatMap(([k]) => [`${k}Min`, `${k}Max`])].map((k) => [k, '']));

/** A typed number ("$-1,200", "−50", "1.5R"), or null when the field is empty or not a number. */
function filterNumber(v) {
  const s = String(v === undefined || v === null ? '' : v).replace(/[$,\s]/g, '').replace(/[−–]/g, '-').replace(/r$/i, '');
  const n = s === '' ? NaN : Number(s);
  return Number.isFinite(n) ? n : null;
}

/** How many of the Journal's fields are narrowing the list (a range counts once). */
function journalFilterCount(f) {
  const set = (k) => String(f[k] || '').trim() !== '';
  return JOURNAL_CHOICES.filter((k) => k !== 'sort' && set(k)).length + JOURNAL_RANGES.filter(([k]) => filterNumber(f[`${k}Min`]) !== null || filterNumber(f[`${k}Max`]) !== null).length;
}

/** The trades that pass every field of the Journal's filter. */
function filterJournal(trades, f) {
  const within = (value, lo, hi) => {
    const a = filterNumber(lo), b = filterNumber(hi);
    if (a === null && b === null) return true;
    if (value === null || !Number.isFinite(value)) return false; // a trade without that number (no stop: no R)
    return (a === null || value >= a - 1e-9) && (b === null || value <= b + 1e-9);
  };
  return trades.filter((t) => {
    const pnl = netPnl(t), setups = t.setups || [], mistakes = t.mistakes || [];
    if (f.symbol && t.symbol !== f.symbol) return false;
    if (f.side && t.direction !== f.side) return false;
    if (f.result === 'win' && !(pnl > 0.005)) return false;
    if (f.result === 'loss' && !(pnl < -0.005)) return false;
    if (f.result === 'even' && Math.abs(pnl) > 0.005) return false;
    if (f.setup === '-' && setups.length) return false;
    if (f.setup && f.setup !== '-' && !setups.includes(f.setup)) return false;
    // '*': any mistake tagged; '-': none; else that one mistake
    if (f.mistake === '*' && !mistakes.length) return false;
    if (f.mistake === '-' && mistakes.length) return false;
    if (f.mistake && f.mistake !== '*' && f.mistake !== '-' && !mistakes.includes(f.mistake)) return false;
    if (f.grade && (f.grade === '-' ? !!t.grade : t.grade !== f.grade)) return false;
    if (f.session && (tradeSession(t.date, t.time) || '-') !== f.session) return false;
    if (f.reviewed === 'yes' && !t.reviewed) return false;
    if (f.reviewed === 'no' && t.reviewed) return false;
    // one weekday or several ("Mon,Wed")
    if (f.weekday && !String(f.weekday).split(',').includes(WEEKDAYS[new Date(`${t.date}T12:00:00`).getDay()])) return false;
    if (f.duration && durationLabel(t) !== f.duration) return false;
    return within(pnl, f.pnlMin, f.pnlMax) && within(rMultiple(t), f.rMin, f.rMax) && within(t.qty, f.qtyMin, f.qtyMax)
      && within(t.entry, f.entryMin, f.entryMax) && within(t.exit, f.exitMin, f.exitMax);
  });
}

/** Puts the Journal's items ({ trade }) in the filter's order; the list is newest first already, so '' keeps it.
 *  Trades without a grade go last either way. */
function sortJournal(items, sort) {
  if (!sort) return items;
  const at = (x) => `${x.trade.date || ''} ${x.trade.time || ''}`;
  const g = (x) => { const i = TRADE_GRADES.indexOf(x.trade.grade); return i < 0 ? 99 : i; };
  const by = { old: (a, b) => at(a).localeCompare(at(b)), pnlHi: (a, b) => netPnl(b.trade) - netPnl(a.trade), pnlLo: (a, b) => netPnl(a.trade) - netPnl(b.trade),
    gradeHi: (a, b) => g(a) - g(b), gradeLo: (a, b) => (g(a) === 99) - (g(b) === 99) || g(b) - g(a) }[sort];
  return by ? [...items].sort(by) : items;
}

/** A name for a saved filter, from what it sets ("Long · A+ · NY AM"). */
function savedFilterName(f) {
  const parts = [];
  for (const k of JOURNAL_CHOICES) {
    const v = String(f[k] || '');
    if (!v || k === 'sort') continue;
    const named = { side: { long: 'Long', short: 'Short' }, result: { win: 'Wins', loss: 'Losses', even: 'Breakeven' }, reviewed: { yes: 'Reviewed', no: 'Not reviewed' } }[k];
    parts.push(named ? tx(named[v] || v) : v === '-' ? `${tx('No')} ${tx(k)}` : v === '*' ? tx('Any mistake') : v);
  }
  for (const [k, label] of JOURNAL_RANGES) if (filterNumber(f[`${k}Min`]) !== null || filterNumber(f[`${k}Max`]) !== null) parts.push(tx(label));
  return parts.join(' · ') || tx('All trades');
}

class JournalView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.accountScope = homeScope(plugin);
    this.period = 'all';
    this.filter = emptyJournalFilter();
    this.showFilters = false;
    this.kind = ''; // '' trades you took, 'missed', 'backtest', or 'all'
    this.mode = 'trades'; // the list of trades, or the Daily page (plan → trade → review)
  }
  getViewType() { return JOURNAL_VIEW_TYPE; }
  getDisplayText() { return isLiquid() ? tx('Journal') : txIn('tab', 'Trades'); }
  getIcon() { return 'notebook-pen'; }

  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    this.render();
    this.plugin.watchData(this, () => this.render());
  }

  render() {
    const root = this.contentEl;
    root.empty();
    root.addClass('tvj-dashboard');
    const everyItem = this.plugin.getTrades(null, true);
    const uncounted = everyItem.filter((x) => !isCounted(x.trade)).length;
    if (!uncounted) this.kind = '';
    const allItems = everyItem.filter((x) => (this.kind === 'all' ? true : this.kind ? x.trade.kind === this.kind : isCounted(x.trade)));
    const groups = parseGroups(this.plugin.settings.groups);

    const head = root.createDiv({ cls: 'tvj-head' });
    this.plugin.renderNav(head, JOURNAL_VIEW_TYPE);
    root.toggleClass('tvj-lq-journal', isLiquid());
    // Liquid has a journal page of its own: the Trade Journal header, four numbers, a glass toolbar and trade cards by day
    if (isLiquid()) { this.renderLiquid(root, everyItem, allItems, groups, uncounted); this.drawDetail(root, everyItem, false); return; }
    const actions = head.createDiv({ cls: 'tvj-options' });
    newTradeButton(actions, this.app, this.plugin);
    // Review (with how many wait), and one Share that holds the cards and the journal package
    const waiting = this.plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
    actions.createEl('button', { text: waiting ? `${tx('Review')} · ${waiting}` : tx('Review') }).addEventListener('click', () => new PendingTradeSuggest(this.app, this.plugin).open());
    // Select: tick trades (or whole days) in the list and delete them together
    actions.createEl('button', { text: tx(this.selecting ? 'Done' : 'Select'), cls: this.selecting ? 'is-on' : '' }).addEventListener('click', () => {
      this.selecting = !this.selecting;
      this.picked = new Set();
      this.render();
    });
    const share = actions.createEl('button', { cls: 'tvj-share-key', attr: { 'aria-haspopup': 'menu' } });
    setIcon(share.createSpan({ cls: 'tvj-share-icon' }), 'share-2');
    share.createSpan({ text: tx('Share') });
    this.shareMenu(share);
    this.renderClassicRest(root, everyItem, allItems, groups, uncounted);
  }

  /** Populates an openSheet with icon + title + subtitle share choices. */
  fillShareSheet(sheet, close, entries) {
    for (const [icon, name, sub, run] of entries) {
      const row = sheet.createEl('button', { cls: 'tvj-sheet-item tvj-share-row' });
      setIcon(row.createSpan({ cls: 'tvj-share-row-icon' }), icon);
      const words = row.createSpan({ cls: 'tvj-scope-words' });
      words.createSpan({ cls: 'tvj-scope-name', text: tx(name) });
      words.createSpan({ cls: 'tvj-scope-sub', text: tx(sub) });
      row.addEventListener('click', () => { close(); run(); });
    }
  }

  /** The Share menu under a button: trade card, share day, review card, month card, and journal package. */
  shareMenu(share) {
    share.addEventListener('click', () => openSheet(share, (sheet, close) => {
      const latest = this.plugin.getTrades(null, true).map((x) => x.trade).sort(byTime).pop();
      this.fillShareSheet(sheet, close, [
        ['image', 'Trade card', 'Pick a trade to share as a card', () => new TradeShareSuggest(this.app, this.plugin, { preferredPath: this.detailPath }).open()],
        ...(isLiquid() ? [['calendar', 'Share day', "A day's P&L card, or a week or month", () => new PeriodCardModal(this.app, this.plugin, this.accountScope, (latest && latest.date) || isoDay(new Date()), 'day').open()]] : []),
        ['calendar-range', 'Review card', 'A week or a range, for sharing', () => new ReviewCardModal(this.app, this.plugin, this.accountScope).open()],
        ['calendar-days', 'Month card', 'The month\'s calendar in R and dollars', () => new MonthCardModal(this.app, this.plugin, this.accountScope).open()],
        ['sparkles', 'Vision Wrapped', 'Your monthly story, archetype & share card', () => openVisionWrapped(this.plugin)],
        ['package', 'Share the journal', 'A package of your trades for a mentor or a friend', () => new PackageModal(this.app, this.plugin).open()],
      ]);
    }, { title: tx('Share'), width: 348 }));
  }

  /** Attaches the right-click share/edit menu to a trade card or row. */
  bindTradeMenu(el, x) {
    el.addEventListener('contextmenu', (e) => {
      if (this.selecting) return;
      e.preventDefault();
      const menu = new Menu();
      menu.addItem((m) => m.setTitle(tx('Share card')).setIcon('image').onClick(() => new TradeCardModal(this.app, this.plugin, x).open()));
      menu.addItem((m) => m.setTitle(tx('Copy card image')).setIcon('copy').onClick(() => copyVisionTradeCard(this.plugin, x)));
      menu.addItem((m) => m.setTitle(tx('Copy summary')).setIcon('file-text').onClick(() => copyTradeSummary(this.plugin, [x.trade])));
      menu.addSeparator();
      menu.addItem((m) => m.setTitle(tx('Edit')).setIcon('pencil').onClick(() => new NewTradeModal(this.app, this.plugin, x).open()));
      menu.addItem((m) => m.setTitle(tx('Open note')).setIcon('file-text').onClick(() => this.plugin.openInSide(x.file)));
      menu.showAtMouseEvent(e);
    });
  }

  renderClassicRest(root, everyItem, allItems, groups, uncounted) {
    // Trades or Daily: the page changes in one soft move while the pill glides across
    const modes = [['trades', 'Trades'], ['daily', 'Daily']];
    const switcher = root.createDiv({ cls: 'tvj-tabs tvj-journal-modes', attr: { role: 'tablist' } });
    for (const [key, label] of modes) {
      const on = key === this.mode;
      withPill(switcher.createEl('button', { text: label, cls: `tvj-tab ${on ? 'is-active' : ''}`, attr: { role: 'tab', 'aria-selected': String(on) } }), on).addEventListener('click', () => {
        if (!on) smoothly(() => { this.mode = key; this.render(); }, 'tab');
      });
    }
    if (this.mode === 'daily') { this.renderDaily(root, everyItem.filter((x) => isCounted(x.trade)), groups); return; }

    if (!everyItem.length) {
      root.createEl('p', { text: 'No trades yet. Click "New trade" to write the first one, or to import trades from your platform.' });
      return;
    }

    const filters = root.createDiv({ cls: 'tvj-filters' });
    this.plugin.scopeSelect(filters, allItems.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; this.render(); }, { onAdd: (name) => { this.accountScope = `account:${name}`; this.render(); } });
    this.plugin.renameAccountButton(filters, this.accountScope, (name) => { this.accountScope = `account:${name}`; this.render(); });
    this.plugin.periodSelect(filters, allItems.map((x) => x.trade), this.period, (v) => { this.period = v; this.render(); });
    // missed and backtested trades are listed on their own, so the totals above a list never mix them in
    if (uncounted) {
      const kind = filters.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Which trades' } });
      for (const [value, text] of [['', 'Trades taken'], ['missed', 'Missed trades'], ['backtest', 'Backtested trades'], ['all', 'All trades']]) kind.createEl('option', { value, text });
      kind.value = this.kind;
      kind.addEventListener('change', () => { this.kind = kind.value; rerender(this); });
    }

    const picked = new Set(filterScope(filterPeriod(allItems.map((x) => x.trade), this.period), this.accountScope, groups));
    const items = allItems.filter((x) => picked.has(x.trade)).sort((a, b) => byTime(b.trade, a.trade));
    const filterButton = filters.createEl('button', { cls: 'tvj-filter-toggle', attr: { 'aria-expanded': String(this.showFilters) } });
    filterButton.addEventListener('click', () => { this.showFilters = !this.showFilters; rerender(this); });
    const summary = filters.createSpan({ cls: 'tvj-muted' });
    const adds = this.plugin.source === 'own' && !this.kind ? pyramidGroups(allItems.map((x) => x.trade)) : [];
    if (adds.length) {
      const hint = root.createDiv({ cls: 'tvj-options tvj-pyramid-hint' });
      hint.createSpan({ cls: 'tvj-muted', text: `${adds.length} group(s) of trades closed together, like adds to one position.` });
      hint.createEl('button', { text: 'Combine…' }).addEventListener('click', () => new PyramidModal(this.app, this.plugin).open());
    }

    if (this.showFilters) renderTradeFilters(this, root, items.map((x) => x.trade), () => draw());
    // only the list redraws while filtering, so a box being typed in keeps its focus
    const kpis = root.createDiv({ cls: 'tvj-journal-kpis' });
    const list = root.createDiv();
    // the trades shown, in four numbers: net P&L, win rate (wins / losses), average win against loss, profit factor
    const kpiRow = (st) => {
      kpis.empty();
      if (!st.trades) return;
      const head = kpis.createDiv({ cls: 'tvj-section-head' });
      head.createDiv({ cls: 'tvj-section-title', text: 'Performance' });
      const row = kpis.createDiv({ cls: 'tvj-tiles' });
      const tile = (label, value, sub, cls) => {
        const el = row.createDiv({ cls: 'tvj-tile' });
        el.createDiv({ cls: 'tvj-tile-label', text: label });
        fitValue(el.createDiv({ cls: `tvj-tile-value ${cls || ''}`, text: value }));
        if (sub) el.createDiv({ cls: 'tvj-tile-sub', text: sub });
      };
      tile('Net P&L', signedMoney(Math.round(st.net * 100) / 100), `${st.trades} ${st.trades === 1 ? 'trade' : 'trades'}`, pnlClass(st.net));
      tile('Win rate', `${st.winRate.toFixed(1)}%`, `${st.wins}W / ${st.losses}L`);
      tile('Avg win / loss', st.wins && st.losses ? (st.avgWin / -st.avgLoss).toFixed(2) : '—', `${money(Math.round(st.avgWin))} / ${money(Math.round(st.avgLoss))}`);
      tile('Profit factor', st.profitFactor === null ? '—' : st.profitFactor.toFixed(2), 'gross profit ÷ gross loss');
    };
    const draw = () => {
      const shown = filterJournal(items.map((x) => x.trade), this.filter);
      const keep = new Set(shown);
      const st = computeStats(shown);
      const n = journalFilterCount(this.filter);
      filterButton.setText(n ? `${tx('Filters')} · ${n}` : tx('Filters'));
      filterButton.toggleClass('is-on', n > 0);
      const left = shown.filter((t) => !isCounted(t)).length;
      const aside = this.kind === 'all' ? (left ? ` · ${left} ${tx('not counted')}` : '') : this.kind ? ` · ${tx('not counted in your stats')}` : '';
      // the Performance row has the numbers; the line beside Filters only says what is filtered out or set aside
      summary.setText((n ? `${st.trades} of ${items.length} trades` : '') + (n ? aside : aside.replace(/^ · /, '')));
      if (this.filterResultButton && this.filterResultButton.isConnected) this.filterResultButton.setText(`${tx('Show')} ${shown.length} ${tx(shown.length === 1 ? 'trade' : 'trades')}`);
      kpiRow(st);
      list.empty();
      this.renderList(list, sortJournal(items.filter((x) => keep.has(x.trade)), this.filter.sort), items.length);
    };
    draw();
  }

  /** The Daily page: today as plan → trade → review, the days before it, and the streak, the month, this week and
   *  your last lesson beside them. Day notes are read first (they are files), then the page is drawn in one go. */
  async renderDaily(root, items, groups) {
    const plugin = this.plugin, app = this.app;
    const token = (this.dailyToken = (this.dailyToken || 0) + 1);
    const filters = root.createDiv({ cls: 'tvj-filters' });
    plugin.scopeSelect(filters, items.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; this.render(); });
    const page = root.createDiv({ cls: 'tvj-daily' });

    const today = isoDay(new Date());
    const trades = filterScope(items.map((x) => x.trade), this.accountScope, groups);
    const byDate = new Map();
    for (const t of trades) { const day = byDate.get(t.date); if (day) day.push(t); else byDate.set(t.date, [t]); }
    const noted = plugin.dayReviewDates(this.accountScope);
    const month = this.dailyMonth || today.slice(0, 7);
    const pastDays = [...new Set([...byDate.keys(), ...noted])].filter((d) => d < today).sort().reverse().slice(0, 14);
    const recent = lastWeekdays(today, 14), week = weekDays(today);
    const wanted = [...new Set([today, ...pastDays, ...recent, ...week, ...[...noted].filter((d) => d.startsWith(month))])];
    const notes = new Map();
    await Promise.all(wanted.map(async (d) => {
      const file = app.vault.getAbstractFileByPath(plugin.dayReviewPath(d, this.accountScope));
      if (!(file instanceof TFile)) return;
      const fm = (app.metadataCache.getFileCache(file) || {}).frontmatter || {};
      notes.set(d, { fm, sections: daySections(await app.vault.cachedRead(file)) });
    }));
    if (token !== this.dailyToken || !page.isConnected) return; // a newer draw has taken over
    const state = (d) => dayState(notes.get(d), byDate.get(d) || []);
    const open = (d, tab = 'review') => new DayReviewModal(app, plugin, d, this.accountScope, tab).open();
    const fmt = (d, o) => new Date(`${d}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', o);
    const signed = (n) => `${n > 0 ? '+' : ''}${money(Math.round(n * 100) / 100)}`;

    // ----- today -----
    const main = page.createDiv({ cls: 'tvj-daily-main' });
    const now = state(today);
    const card = main.createDiv({ cls: 'tvj-card tvj-daily-today tvj-poster' });
    const top = card.createDiv({ cls: 'tvj-daily-top' });
    const when = top.createDiv();
    when.createDiv({ cls: 'tvj-section-title', text: `${tx('Today')} · ${fmt(today, { weekday: 'long' })}` });
    // "27 October": the day, then the month as the accent word
    const dateText = fmt(today, { day: 'numeric', month: 'long' });
    const dateEl = when.createDiv({ cls: 'tvj-daily-date' });
    const parts = /^(\d+)\s+(.+)$/.exec(dateText);
    if (parts) { dateEl.appendText(`${parts[1]} `); dateEl.createEl('em', { cls: 'tvj-accent-word', text: parts[2] }); } else dateEl.setText(dateText);
    when.createDiv({ cls: 'tvj-muted', text: nySessionText(nySession()) });
    const sofar = top.createDiv({ cls: 'tvj-daily-sofar' });
    sofar.createDiv({ cls: 'tvj-section-title', text: 'Today so far' });
    sofar.createDiv({ cls: `tvj-daily-pnl ${now.count ? (pnlClass(now.pnl)) : ''}`, text: now.count ? signed(now.pnl) : '$0' });
    sofar.createDiv({ cls: 'tvj-muted', text: now.count ? `${now.count} ${now.count === 1 ? tx('trade') : tx('trades')}` : tx('no trades yet') });

    // the three steps; the first one not done yet is where you are
    // once a step is done its line says what it holds instead of what to do
    const tradeCount = `${now.count} ${now.count === 1 ? tx('trade') : tx('trades')}`;
    const steps = [['plan', 'sun', 'Plan', now.planned ? 'Plan written' : 'Bias, levels, one rule', now.planned], ['trade', 'arrow-up-right', 'Trade', now.traded ? tradeCount : 'Trades land here by themselves', now.traded], ['review', 'moon', 'Review', now.reviewed ? 'Reviewed' : 'After your session', now.reviewed]];
    const here = steps.findIndex((x) => !x[4]);
    const track = card.createDiv({ cls: 'tvj-daily-steps' });
    steps.forEach(([key, icon, title, sub, done], i) => {
      const st = track.createDiv({ cls: `tvj-daily-step${done ? ' is-done' : ''}${i === here ? ' is-here' : ''}` });
      setIcon(st.createDiv({ cls: 'tvj-daily-dot' }), done ? 'check' : icon);
      st.createDiv({ cls: 'tvj-daily-step-title', text: title });
      st.createDiv({ cls: 'tvj-muted', text: sub });
    });

    const row = (cls) => card.createDiv({ cls: `tvj-daily-row ${cls || ''}` });
    const plan = row();
    const planText = plan.createDiv({ cls: 'tvj-daily-row-text' });
    if (now.planned) {
      planText.createDiv({ cls: 'tvj-daily-row-title', text: now.bias ? `${tx('Bias')}: ${tx((DAY_BIASES.find(([k]) => k === now.bias) || [0, now.bias])[1])}` : tx('Plan written') });
      if (now.plan) planText.createDiv({ cls: 'tvj-muted', text: now.plan.split('\n')[0] });
    } else planText.createDiv({ text: 'No plan for today yet.' });
    plan.createEl('button', { text: now.planned ? 'Open the plan' : 'Add the plan' }).addEventListener('click', () => open(today, 'plan'));

    card.createDiv({ cls: 'tvj-daily-label', text: 'Trades' });
    const tradesRow = row('tvj-daily-trades');
    const list = byDate.get(today) || [];
    if (list.length) {
      const ul = tradesRow.createDiv({ cls: 'tvj-daily-row-text' });
      for (const t of [...list].sort(byTime)) {
        const line = ul.createDiv({ cls: 'tvj-daily-trade' });
        line.createSpan({ cls: 'tvj-muted', text: t.time });
        line.createSpan({ cls: `tvj-side ${t.direction === 'long' ? 'is-long' : 'is-short'}`, text: t.direction });
        line.createSpan({ text: t.symbol });
        line.createSpan({ cls: pnlClass(netPnl(t)), text: signed(netPnl(t)) });
      }
    } else tradesRow.createDiv({ cls: 'tvj-daily-row-text', text: 'Trades you log today land here by themselves.' });
    tradesRow.createEl('button', { text: '+ Log trade' }).addEventListener('click', () => new NewTradeModal(app, plugin).open());

    const review = row('tvj-daily-review tvj-pick');
    setIcon(review.createDiv({ cls: 'tvj-daily-icon' }), 'moon');
    const rv = review.createDiv({ cls: 'tvj-daily-row-text' });
    rv.createDiv({ cls: 'tvj-daily-row-title', text: now.reviewed ? 'Today is reviewed' : 'Review today' });
    rv.createDiv({ cls: 'tvj-muted', text: now.reviewed ? (now.lesson || tx('Open it to read or add to it.')) : 'Three short questions and the day’s outcome' });
    setIcon(review.createDiv({ cls: 'tvj-daily-chevron' }), 'chevron-right');
    // the day's rows open like buttons from the keyboard too, as the Dashboard's rows that open the Journal do
    const pressable = (el, go) => {
      el.setAttribute('role', 'button');
      el.setAttribute('tabindex', '0');
      el.addEventListener('click', go);
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
    };
    pressable(review, () => open(today));

    // ----- past days: one line each, newest first -----
    const pastHead = main.createDiv({ cls: 'tvj-section-head' });
    pastHead.createDiv({ cls: 'tvj-section-title', text: 'Past days' });
    const past = main.createDiv({ cls: 'tvj-card tvj-daily-past' });
    if (!pastDays.length) past.createDiv({ cls: 'tvj-muted tvj-daily-empty', text: 'Your past days collect here: plan today, review it tonight, and it becomes the first line.' });
    for (const d of pastDays) {
      const s = state(d);
      const line = past.createDiv({ cls: 'tvj-daily-day tvj-pick' });
      const date = line.createDiv({ cls: 'tvj-daily-day-date' });
      date.createDiv({ text: fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }) });
      const marks = line.createDiv({ cls: 'tvj-daily-marks', attr: { 'aria-label': `${s.planned ? tx('Planned') : tx('Not planned')} · ${s.traded ? tx('Traded') : tx('No trades')} · ${s.reviewed ? tx('Reviewed') : tx('Not reviewed')}` } });
      for (const on of [s.planned, s.traded, s.reviewed]) marks.createSpan({ cls: on ? 'is-on' : '' });
      line.createDiv({ cls: 'tvj-muted tvj-daily-day-note', text: s.lesson || s.plan.split('\n')[0] || (s.count ? `${s.count} ${s.count === 1 ? tx('trade') : tx('trades')}` : '') });
      line.createDiv({ cls: `tvj-daily-day-pnl ${s.count ? (pnlClass(s.pnl)) : 'tvj-muted'}`, text: s.count ? signed(s.pnl) : '—' });
      pressable(line, () => open(d));
    }

    // ----- the rail -----
    const rail = page.createDiv({ cls: 'tvj-daily-rail' });
    const journaled = new Set(wanted.filter((d) => { const s = state(d); return s.planned || s.reviewed; }));
    for (const d of noted) journaled.add(d); // older notes count for the streak too
    const streak = journalStreak(journaled, today);
    const sc = rail.createDiv({ cls: 'tvj-card tvj-daily-streak' });
    const sh = sc.createDiv({ cls: 'tvj-daily-streak-head' });
    sh.createDiv({ cls: 'tvj-daily-big', text: String(streak) });
    sh.createDiv({ cls: 'tvj-muted', text: LANG === 'vi' ? 'ngày ghi nhật ký liên tiếp' : `${streak === 1 ? 'day' : 'days'} journaled in a row` });
    const squares = sc.createDiv({ cls: 'tvj-daily-squares' });
    for (const d of recent) squares.createSpan({ cls: `${journaled.has(d) ? 'is-on' : ''}${d === today ? ' is-today' : ''}`, attr: { title: fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }) } });
    sc.createDiv({ cls: 'tvj-muted tvj-daily-foot', text: 'Last 14 weekdays' });

    // the month: today ringed, a dot on a reviewed day, a day with trades in its P&L colour
    const mc = rail.createDiv({ cls: 'tvj-card tvj-daily-month' });
    const mh = mc.createDiv({ cls: 'tvj-daily-month-head' });
    mh.createEl('button', { cls: 'tvj-daily-nav', attr: { 'aria-label': 'Previous month' } }).addEventListener('click', () => smoothly(() => { this.dailyMonth = shiftMonth(month, -1); softRender(this); }, 'swap'));
    setIcon(mh.lastElementChild, 'chevron-left');
    // the month in the accent, the year plain: "October 2026"
    const mid = new Date(`${month}-15T12:00:00`), loc = LANG === 'vi' ? 'vi-VN' : 'en-GB';
    accentTitle(mh, 'div', mid.toLocaleDateString(loc, { month: 'long', year: 'numeric' }), 'tvj-daily-month-name', LANG === 'vi' ? 'none' : mid.toLocaleDateString(loc, { month: 'long' }));
    mh.createEl('button', { cls: 'tvj-daily-nav', attr: { 'aria-label': 'Next month' } }).addEventListener('click', () => smoothly(() => { this.dailyMonth = shiftMonth(month, 1); softRender(this); }, 'swap'));
    setIcon(mh.lastElementChild, 'chevron-right');
    const grid = mc.createDiv({ cls: 'tvj-daily-cal' });
    for (const d of ['S', 'M', 'T', 'W', 'T', 'F', 'S']) grid.createDiv({ cls: 'tvj-daily-cal-dow', text: d });
    for (const week of monthGrid(month)) for (const d of week) {
      if (!d) { grid.createDiv(); continue; }
      const day = byDate.get(d) || [];
      const pnl = sum(day.map(netPnl));
      const cell = grid.createEl('button', { cls: `tvj-daily-cal-day${d === today ? ' is-today' : ''}${day.length ? (pnl < 0 ? ' is-neg' : ' is-pos') : ''}`, text: String(Number(d.slice(8))), attr: { 'aria-label': day.length ? `${d} · ${signed(pnl)}` : d } });
      if (notes.has(d) ? state(d).reviewed : noted.has(d)) cell.createSpan({ cls: 'tvj-daily-cal-dot' });
      cell.addEventListener('click', () => open(d));
    }
    mc.createDiv({ cls: 'tvj-muted tvj-daily-foot', text: 'Tap a day to open it. A dot: reviewed.' });

    // this week: Monday to Friday, three bars each (planned, traded, reviewed)
    const wc = rail.createDiv({ cls: 'tvj-card tvj-daily-week' });
    wc.createDiv({ cls: 'tvj-section-title', text: 'This week' });
    const wk = wc.createDiv({ cls: 'tvj-daily-weekdays' });
    for (const d of week) {
      const s = state(d);
      const col = wk.createDiv({ cls: `tvj-daily-wd${d === today ? ' is-today' : ''}${d > today ? ' is-ahead' : ''}` });
      col.createDiv({ cls: 'tvj-daily-wd-name', text: fmt(d, { weekday: 'short' }) });
      const bars = col.createDiv({ cls: 'tvj-daily-bars' });
      for (const on of [s.planned, s.traded, s.reviewed]) bars.createSpan({ cls: on ? 'is-on' : '' });
      col.createDiv({ cls: `tvj-daily-wd-pnl ${s.count ? (pnlClass(s.pnl)) : 'tvj-muted'}`, text: s.count ? signed(Math.round(s.pnl)) : '—' });
    }
    wc.createDiv({ cls: 'tvj-muted tvj-daily-foot', text: 'Bars: planned, traded, reviewed.' });
    if (isLiquid()) vkButton(wc, tx('Weekly review'), () => smoothly(() => { this.mode = 'weekly'; this.weekStart = weekMonday(today); this.render(); }, 'tab'), { kind: 'quiet' });

    // what your days say: the days you planned or reviewed, against the days you did not (needs a few of each)
    if (isLiquid()) {
      const tradedDays = [...byDate.keys()].filter((d) => d < today || d === today);
      const avgOf = (ds) => (ds.length ? sum(ds.map((d) => sum(byDate.get(d).map(netPnl)))) / ds.length : null);
      const rows = [['Planned days', 'Unplanned days', (d) => state(d).planned], ['Reviewed days', 'Unreviewed days', (d) => state(d).reviewed]]
        .map(([yes, no, pick]) => ({ yes, no, a: tradedDays.filter((d) => notes.has(d) && pick(d)), b: tradedDays.filter((d) => notes.has(d) ? !pick(d) : true) }))
        .filter((r) => r.a.length >= 3 && r.b.length >= 3);
      const dc = rail.createDiv({ cls: 'tvj-card tvj-daily-says' });
      dc.createDiv({ cls: 'tvj-section-title', text: tx('What your days say') });
      if (!rows.length) dc.createDiv({ cls: 'tvj-muted', text: tx('Plan and review a few more days, and this shows what moves your P&L: planning, your head, your feelings, a broken rule.') });
      for (const r of rows) {
        const a = avgOf(r.a), b = avgOf(r.b);
        const line = dc.createDiv({ cls: 'tvj-daily-says-row' });
        line.createDiv({ text: tx(r.yes) }); line.createDiv({ cls: `tvj-lq-money ${pnlClass(a)}`, text: signed(a) });
        const line2 = dc.createDiv({ cls: 'tvj-daily-says-row' });
        line2.createDiv({ cls: 'tvj-muted', text: tx(r.no) }); line2.createDiv({ cls: `tvj-lq-money ${pnlClass(b)}`, text: signed(b) });
      }
      dc.createDiv({ cls: 'tvj-muted tvj-daily-foot', text: tx('Average day, on days you traded.') });
    }

    // a lesson from you: what your last review said to focus on, back before you trade
    const last = pastDays.map((d) => [d, state(d)]).find(([, s]) => s.lesson);
    const lc = rail.createDiv({ cls: 'tvj-card tvj-daily-lesson' });
    lc.createDiv({ cls: 'tvj-section-title', text: 'A lesson from you' });
    if (last) {
      lc.createDiv({ cls: 'tvj-daily-quote tvj-accent-quote', text: last[1].lesson });
      lc.createDiv({ cls: 'tvj-muted tvj-daily-foot', text: fmt(last[0], { weekday: 'long', day: 'numeric', month: 'long' }) });
    } else lc.createDiv({ cls: 'tvj-muted', text: 'Write what to focus on when you review a day. It comes back here before you trade.' });
  }

  /** The trade table for the trades that passed the filters. */
  renderList(root, items, total) {
    if (!items.length) {
      root.createEl('p', { text: total ? 'No trades match these filters.' : 'No trades in this account and period.' });
      return;
    }
    if (this.selecting) this.selectBar(root, items);
    // columns marked optional are hidden when the pane is narrow (see the container queries in styles.css)
    const OPT = 'tvj-col-opt';
    const table = root.createDiv({ cls: 'tvj-card tvj-scroll' }).createEl('table', { cls: 'tvj-table' });
    const hr = table.createEl('thead').createEl('tr');
    const SLIM = 'tvj-col-slim'; // hidden only in a very narrow pane; the symbol then shows under the date
    // the R column only when a trade in the list has a stop to measure R from
    const showR = items.some((x) => rMultiple(x.trade) !== null);
    for (const [h, cls] of [['Time', ''], ['Symbol', SLIM], ['Side', 'tvj-col-side'], ['Entry', OPT], ['Exit', OPT], ['Qty', OPT], ['Account', OPT], ['Setup', OPT], ['Net P&L', ''], ...(showR ? [['R', SLIM]] : []), ['', '']]) hr.createEl('th', { text: h, cls });
    const body = table.createEl('tbody');
    // each day opens with a quiet row of its own: the date, how many trades and how they went, the day's net; a
    // click opens that day's review
    const byDay = new Map();
    for (const { trade } of items) {
      const d = byDay.get(trade.date) || { n: 0, w: 0, l: 0, net: 0 };
      const p = netPnl(trade);
      d.n++; d.net += p; if (p > 0) d.w++; else if (p < 0) d.l++;
      byDay.set(trade.date, d);
    }
    const columns = hr.children.length;
    let day = null;
    // a long journal is drawn a page at a time: the first rows at once, the next ones as the end comes near (or on
    // "Show more"), so a redraw stays quick with thousands of trades
    const PAGE = onPhone() ? 60 : 150; // a phone draws fewer at a time
    let shown = 0, more = null;
    const nextPage = () => {
      if (more) { more.remove(); more = null; }
      const to = Math.min(items.length, shown + PAGE);
      for (const x of items.slice(shown, to)) addRow(x);
      shown = to;
      if (shown >= items.length) return;
      more = body.createEl('tr', { cls: 'tvj-more-row' });
      const button = more.createEl('td', { attr: { colspan: String(columns) } }).createEl('button', { cls: 'tvj-more', text: 'Show more trades' });
      button.addEventListener('click', nextPage);
      if (typeof IntersectionObserver === 'function') {
        const seen = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { seen.disconnect(); if (button.isConnected) nextPage(); } }, { root: root.closest('.tvj-dashboard'), rootMargin: '800px 0px' });
        seen.observe(button);
      }
    };
    const addRow = (x) => {
      const t = x.trade;
      if (t.date !== day) {
        day = t.date;
        const d = byDay.get(day);
        const d0 = day;
        const head = body.createEl('tr', { cls: 'tvj-day-row', attr: { title: tx('Open this day\'s review') } });
        const cell = head.createEl('td', { attr: { colspan: String(columns) } });
        const line = cell.createDiv({ cls: 'tvj-day-line' });
        const when = new Date(`${day}T12:00:00`);
        line.createSpan({ cls: 'tvj-day-date', text: when.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) });
        line.createSpan({ cls: 'tvj-muted', text: `${d.n} ${tx(d.n === 1 ? 'trade' : 'trades')} · ${d.w}W / ${d.l}L` });
        line.createSpan({ cls: `tvj-day-net ${pnlClass(d.net)}`, text: money(Math.round(d.net * 100) / 100) });
        line.createSpan({ cls: 'tvj-day-open', text: tx('Day review →') });
        if (this.selecting) {
          const ofDay = items.filter((y) => y.trade.date === d0);
          head.setAttribute('title', tx('Select this day\'s trades'));
          head.addEventListener('click', () => {
            const all = ofDay.every((y) => this.picked.has(y.file.path));
            for (const y of ofDay) { if (all) this.picked.delete(y.file.path); else this.picked.add(y.file.path); }
            this.syncPicked(root, items);
          });
        } else head.addEventListener('click', () => new DayReviewModal(this.app, this.plugin, d0, this.accountScope).open());
      }
      const r = rMultiple(t);
      const tr = body.createEl('tr', { cls: 'tvj-pick' });
      tr.title = specLine(t, r, tx(t.direction === 'long' ? 'Long' : 'Short'));
      const when = tr.createEl('td', { cls: 'tvj-nowrap' });
      if (this.selecting) {
        tr.dataset.path = x.file.path;
        const box = when.createEl('input', { type: 'checkbox', cls: 'tvj-pick-box', attr: { 'aria-label': 'Select this trade' } });
        box.checked = this.picked.has(x.file.path);
        tr.toggleClass('is-picked', box.checked);
        box.addEventListener('click', (e) => e.stopPropagation());
        box.addEventListener('change', () => { if (box.checked) this.picked.add(x.file.path); else this.picked.delete(x.file.path); this.syncPicked(root, items); });
      }
      when.createDiv({ cls: 'tvj-row-time', text: t.time || '—' });
      const sub = when.createDiv({ cls: 'tvj-tile-sub tvj-only-slim' });
      sub.createSpan({ text: t.symbol });
      tr.createEl('td', { text: t.symbol, cls: SLIM });
      const side = tr.createEl('td');
      side.createSpan({ text: t.direction, cls: `tvj-side ${t.direction === 'long' ? 'is-long' : 'is-short'}` });
      if (!isCounted(t)) side.createSpan({ cls: `tvj-kind is-${t.kind}`, text: TRADE_KINDS[t.kind], attr: { title: isLiquid() ? 'Not counted in your P&L or accounts' : 'Not counted in your P&L, accounts or rank' } });
      const legs = t.entries || [];
      const entryCell = tr.createEl('td', { text: t.pnlOnly ? '—' : shownPrice(t.entry, t), cls: OPT });
      if (legs.length > 1) entryCell.createSpan({ cls: 'tvj-pyramid', text: `×${legs.length}`, attr: { title: legs.map((e) => legText(e, t)).join('\n'), 'aria-label': `${legs.length} entries` } });
      const outs = t.exits || [];
      const exitCell = tr.createEl('td', { text: t.pnlOnly ? '—' : shownPrice(t.exit, t), cls: OPT });
      if (outs.length > 1) exitCell.createSpan({ cls: 'tvj-pyramid', text: `×${outs.length}`, attr: { title: outs.map((e) => legText(e, t)).join('\n'), 'aria-label': `${outs.length} exits` } });
      tr.createEl('td', { text: t.pnlOnly ? '—' : String(t.qty), cls: OPT });
      const acct = tr.createEl('td', { cls: OPT });
      if (t.account) acct.createSpan({ cls: 'tvj-acct-dot', attr: { style: `--tvj-acct: ${accountTone(t.account)}`, 'aria-hidden': 'true' } });
      acct.appendText(t.account || '—');
      tr.createEl('td', { text: (t.setups || []).join(', ') || '—', cls: OPT });
      tr.createEl('td', { text: money(netPnl(t)), cls: pnlClass(netPnl(t)) });
      if (showR) tr.createEl('td', { text: rLabel(r), cls: SLIM });
      const cell = tr.createEl('td', { cls: 'tvj-actions' });
      cell.createEl('button', { text: '✎', attr: { 'aria-label': 'Edit this trade' } }).addEventListener('click', (e) => {
        e.stopPropagation();
        new NewTradeModal(this.app, this.plugin, x).open();
      });
      if (!isLiquid()) cell.createEl('button', { text: 'Card', attr: { 'aria-label': 'P&L card of this trade' } }).addEventListener('click', (e) => {
        e.stopPropagation();
        new TradeCardModal(this.app, this.plugin, x).open();
      });
      const hasChart = !!this.plugin.chartPath(x.file);
      cell.createEl('button', { text: hasChart ? 'Chart' : 'Draw', attr: { 'aria-label': hasChart ? 'Open the Excalidraw chart' : 'Draw an Excalidraw chart' } }).addEventListener('click', (e) => {
        e.stopPropagation();
        this.plugin.openChart(x.file);
      });
      if (t.reviewed) cell.createSpan({ cls: 'tvj-done', text: '✓', attr: { 'aria-label': 'Reviewed' } });
      else {
        cell.createEl('button', { text: 'Review', cls: 'tvj-review-now' }).addEventListener('click', (e) => {
          e.stopPropagation();
          new ReviewModal(this.app, this.plugin, x).open();
        });
      }
      if (this.selecting) {
        for (const b of cell.querySelectorAll('button')) b.remove();
        tr.addEventListener('click', () => {
          if (this.picked.has(x.file.path)) this.picked.delete(x.file.path); else this.picked.add(x.file.path);
          this.syncPicked(root, items);
        });
      } else {
        tr.addEventListener('click', () => this.plugin.openInSide(x.file));
        this.bindTradeMenu(tr, x);
      }
    };
    nextPage();
  }

  /** Liquid's journal page: "Trade Journal" and how many are logged, the Trades/Daily switch and Log trade; then
   *  Performance in four glass tiles (with Hide P&L), a toolbar (Filters, Combine, Select, Share, search, cards or
   *  rows) and the trades by day as cards or slim rows. */
  renderLiquid(root, everyItem, allItems, groups, uncounted) {
    const daily = this.mode === 'daily', weekly = this.mode === 'weekly';
    root.toggleClass('tvj-lq-hide-pnl', false); // one switch only, on <body>
    const top = root.createDiv({ cls: 'tvj-lq-pagehead' });
    const words = top.createDiv({ cls: 'tvj-lq-pagehead-words' });
    words.createDiv({ cls: 'tvj-lq-pagetitle', text: tx(weekly ? 'Weekly Journal' : daily ? 'Daily Journal' : 'Journal') });
    const logged = everyItem.filter((x) => isCounted(x.trade)).length;
    words.createDiv({ cls: 'tvj-lq-pagesub', text: LANG === 'vi' ? `${logged} lệnh đã ghi` : `${logged} ${logged === 1 ? 'trade' : 'trades'} logged` });
    const right = top.createDiv({ cls: 'tvj-lq-pagehead-actions' });
    vkTabs(right, [['trades', tx('Trades'), 'notebook-pen'], ['daily', tx('Daily'), 'calendar-days'], ['weekly', tx('Weekly'), 'calendar-range']], this.mode, (key) => smoothly(() => { this.mode = key; this.render(); }, 'tab'));
    const button = lqButton;
    const waiting = everyItem.filter((x) => !x.trade.reviewed).length;
    button(right, 'clipboard-check', 'Review', () => new PendingTradeSuggest(this.app, this.plugin).open(), '', waiting ? { count: waiting } : undefined);
    if (daily) button(right, 'sun', 'Plan today', () => new DayReviewModal(this.app, this.plugin, isoDay(new Date()), this.accountScope, 'plan').open(), 'mod-cta');
    if (!daily) button(right, 'plus', 'New trade', () => new NewTradeModal(this.app, this.plugin).open(), 'mod-cta');
    if (daily) { this.renderDaily(root, everyItem.filter((x) => isCounted(x.trade)), groups); return; }
    if (weekly) { this.renderWeekly(root, everyItem.filter((x) => isCounted(x.trade)), groups); return; }
    if (!everyItem.length) {
      const empty = root.createDiv({ cls: 'tvj-card tvj-lq-empty' });
      setIcon(empty.createDiv({ cls: 'tvj-lq-empty-icon' }), 'notebook-pen');
      empty.createDiv({ cls: 'tvj-lq-empty-title', text: tx('No trades yet') });
      empty.createDiv({ cls: 'tvj-muted', text: tx('Log your first trade, or import them from your platform.') });
      visionEmptyPills(this, empty);
      return;
    }

    const currentItems = () => {
      const picked = new Set(filterScope(filterPeriod(allItems.map((x) => x.trade), this.period), this.accountScope, groups));
      return allItems.filter((x) => picked.has(x.trade)).sort((a, b) => byTime(b.trade, a.trade));
    };

    // ----- performance -----
    const perfHead = root.createDiv({ cls: 'tvj-section-head tvj-lq-perf-head' });
    perfHead.createDiv({ cls: 'tvj-section-title', text: 'Performance' });
    const hide = button(perfHead, this.plugin.settings.hideMoney ? 'eye' : 'eye-off', this.plugin.settings.hideMoney ? 'Show P&L' : 'Hide P&L', () => this.plugin.toggleHideMoney(), 'tvj-lq-btn-quiet');
    hide.setAttribute('aria-pressed', String(!!this.plugin.settings.hideMoney));
    const perf = root.createDiv({ cls: 'vk-strip vk-strip--4' });

    // ----- toolbar -----
    const bar = root.createDiv({ cls: 'tvj-lq-toolbar' });
    const scope = bar.createDiv({ cls: 'tvj-lq-toolbar-scope' });
    this.plugin.scopeSelect(scope, allItems.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; draw({ settle: true }); }, { onAdd: (name) => { this.accountScope = `account:${name}`; this.render(); } });
    this.plugin.periodSelect(scope, allItems.map((x) => x.trade), this.period, (v) => { this.period = v; draw({ settle: true }); });
    if (uncounted) {
      const kind = scope.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Which trades' } });
      for (const [value, text] of [['', 'Trades taken'], ['missed', 'Missed trades'], ['backtest', 'Backtested trades'], ['all', 'All trades']]) kind.createEl('option', { value, text });
      kind.value = this.kind;
      kind.addEventListener('change', () => { this.kind = kind.value; rerender(this); });
    }
    const tools = bar.createDiv({ cls: 'tvj-lq-toolbar-tools' });
    let closeFilter = null;
    const filterHost = root.createDiv({ cls: 'tvj-filter-host' });
    const filterButton = button(tools, 'sliders-horizontal', 'Filters', () => {
      if (this.showFilters && closeFilter) { closeFilter(); return; }
      this.showFilters = true;
      filterButton.setAttribute('aria-expanded', 'true');
      closeFilter = renderTradeFilters(this, filterHost, currentItems().map((x) => x.trade), () => draw({ settle: true }), {
        onClose: () => { this.showFilters = false; closeFilter = null; filterButton.setAttribute('aria-expanded', 'false'); filterHost.empty(); },
      });
    }, '', { chev: true });
    filterButton.setAttribute('aria-expanded', String(this.showFilters));
    const adds = this.plugin.source === 'own' && !this.kind ? pyramidGroups(allItems.map((x) => x.trade)) : [];
    if (adds.length) button(tools, 'merge', 'Combine', () => new PyramidModal(this.app, this.plugin).open(), '', { count: adds.length });
    const selectBtn = button(tools, this.selecting ? 'check' : 'square-check', this.selecting ? 'Done' : 'Select', () => {
      this.selecting = !this.selecting;
      this.picked = new Set();
      selectBtn.toggleClass('is-on', this.selecting);
      selectBtn.setAttribute('aria-pressed', String(this.selecting));
      const lbl = selectBtn.querySelector('.vk-btn-label');
      if (lbl) lbl.setText(tx(this.selecting ? 'Done' : 'Select'));
      const ic = selectBtn.querySelector('.vk-btn-icon');
      if (ic) setIcon(ic, this.selecting ? 'check' : 'square-check');
      draw({ keepPerf: true, settle: true });
    }, this.selecting ? 'is-on' : '');
    selectBtn.setAttribute('aria-pressed', String(!!this.selecting));
    this.shareMenu(button(tools, 'share-2', 'Share'));
    const search = bar.createDiv({ cls: 'tvj-lq-search' });
    setIcon(search.createSpan({ cls: 'tvj-lq-search-icon' }), 'search');
    const box = search.createEl('input', { type: 'search', attr: { placeholder: tx('Search symbol, setup…'), 'aria-label': tx('Search trades') } });
    box.value = this.lqSearch || '';
    box.addEventListener('input', () => { this.lqSearch = box.value; draw({ settle: true }); });
    vkTabs(bar, [['cards', tx('Cards'), 'layout-grid'], ['rows', tx('Rows'), 'list']], this.lqView || 'cards', (key) => smoothly(() => { this.lqView = key; this.render(); }, 'swap'), { iconOnly: true, cls: 'vk-views' });
    root.appendChild(filterHost);
    const summary = root.createDiv({ cls: 'tvj-muted tvj-lq-summary' });
    const list = root.createDiv({ cls: 'tvj-lq-list' });

    const tile = (label, value, sub, o = {}) => vkStat(perf, tx(label), value, sub, { ...o, unit: '' });
    const draw = ({ keepPerf = false, settle = false } = {}) => {
      const items = currentItems();
      const q = (this.lqSearch || '').trim().toLowerCase();
      const shown = filterJournal(items.map((x) => x.trade), this.filter).filter((t) => !q || journalHaystack(t).includes(q));
      const keep = new Set(shown);
      const st = computeStats(shown);
      const n = journalFilterCount(this.filter);
      filterButton.querySelector('.vk-btn-label').setText(n ? `${tx('Filters')} · ${n}` : tx('Filters'));
      filterButton.toggleClass('is-on', n > 0);
      if (this.filterResultButton && this.filterResultButton.isConnected) this.filterResultButton.setText(`${tx('Show')} ${shown.length} ${tx(shown.length === 1 ? 'trade' : 'trades')}`);
      summary.setText(n || q ? (LANG === 'vi' ? `${shown.length} / ${items.length} lệnh` : `${shown.length} of ${items.length} trades`) : '');
      if (!keepPerf) {
        perf.empty();
        const winR = avgWinR(shown);
        const pf = st.profitFactor === null ? (st.wins ? '∞' : '—') : st.profitFactor.toFixed(2);
        tile('Total P&L', signedMoney(Math.round(st.net * 100) / 100), `${st.wins}W / ${st.losses}L`, { money: true, numTone: st.net > MONEY_FX.breakEven ? 'gain' : st.net < -MONEY_FX.breakEven ? 'lose' : '' });
        tile('Win rate', `${st.winRate.toFixed(1)}%`, LANG === 'vi' ? `${st.trades} lệnh` : `${st.trades} total ${st.trades === 1 ? 'trade' : 'trades'}`);
        tile('Avg win RR', winR !== null ? `${winR.toFixed(2)}R` : '—', `${tx('Profit factor')} ${pf}`);
        tile('Avg win / loss', money(Math.round(st.avgWin * 100) / 100), `${tx('Avg loss')}: ${money(Math.round(-st.avgLoss * 100) / 100)}`, { money: true });
      }
      list.toggleClass('is-settled', !!settle);
      list.empty();
      this.renderLiquidList(list, sortJournal(items.filter((x) => keep.has(x.trade)), this.filter.sort), items.length);
    };
    if (this.showFilters) {
      closeFilter = renderTradeFilters(this, filterHost, currentItems().map((x) => x.trade), () => draw({ settle: true }), {
        onClose: () => { this.showFilters = false; closeFilter = null; filterButton.setAttribute('aria-expanded', 'false'); filterHost.empty(); },
      });
    }
    draw();
  }

  /** Liquid's trades, a day at a time: the day's line (date, how many, the day's net, its review), then each trade as
   *  a glass card (or a slim row). Drawn a page at a time, like the table. */
  renderLiquidList(root, items, total) {
    if (!items.length) {
      root.createDiv({ cls: 'tvj-card tvj-lq-empty tvj-muted', text: tx(total ? 'No trades match these filters.' : 'No trades in this account and period.') });
      return;
    }
    if (this.selecting) this.selectBar(root, items);
    const rows = this.lqView === 'rows';
    const byDay = new Map();
    for (const { trade } of items) { const d = byDay.get(trade.date) || { n: 0, net: 0 }; d.n++; d.net += netPnl(trade); byDay.set(trade.date, d); }
    const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';
    const signed = (n) => `${n > 0 ? '+' : ''}${money(Math.round(n * 100) / 100)}`;
    let day = null, group = null, shown = 0, more = null;
    // days you chose not to trade sit among the trades by date (not under a filter, a search or a sort by P&L)
    const asc = this.filter.sort === 'old';
    const idle = !this.filter.sort || this.filter.sort === 'old' ? (!journalFilterCount(this.filter) && !this.lqSearch ? Object.entries(this.plugin.settings.noTradeDays || {}).sort((a, b) => (asc ? a[0].localeCompare(b[0]) : b[0].localeCompare(a[0]))) : []) : [];
    const idleBefore = (date) => {
      while (idle.length && (date === null || (asc ? idle[0][0] < date : idle[0][0] > date))) {
        const [d, info] = idle.shift();
        const head = root.createDiv({ cls: 'tvj-lq-day tvj-lq-idle' });
        head.createSpan({ cls: 'tvj-lq-day-date', text: new Date(`${d}T12:00:00`).toLocaleDateString(loc, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) });
        head.createSpan({ cls: 'tvj-lq-day-count tvj-lq-idle-chip', text: tx('No trade day') });
        if (info && info.reason) head.createSpan({ cls: 'tvj-muted', text: tx(info.reason) });
        const gone = head.createEl('button', { cls: 'tvj-lq-act-link', text: tx('Remove'), attr: { type: 'button' } });
        gone.addEventListener('click', async () => { const m = { ...(this.plugin.settings.noTradeDays || {}) }; delete m[d]; this.plugin.settings.noTradeDays = m; await this.plugin.saveData(this.plugin.settings); this.render(); });
        if (info && info.note) root.createDiv({ cls: 'tvj-muted tvj-lq-idle-note', text: info.note });
        group = null; day = null;
      }
    };
    const PAGE = 25;
    const nextPage = () => {
      if (more) { more.remove(); more = null; }
      const to = Math.min(items.length, shown + PAGE);
      for (const x of items.slice(shown, to)) add(x);
      shown = to;
      if (shown >= items.length) { idleBefore(null); return; }
      more = vkButton(root, tx('Show more trades'), nextPage, { kind: 'secondary', cls: 'vk-more' });
    };
    // sorted by P&L or grade: one list, no day headings
    const flat = !!this.filter.sort && this.filter.sort !== 'old';
    if (flat) group = root.createDiv({ cls: rows ? 'tvj-lq-rows' : 'tvj-lq-cards' });
    const add = (x) => {
      const t = x.trade;
      if (!flat && t.date !== day) {
        idleBefore(t.date);
        day = t.date;
        const d = byDay.get(day), d0 = day;
        const head = root.createDiv({ cls: 'tvj-lq-day' });
        head.createSpan({ cls: 'tvj-lq-day-date', text: new Date(`${day}T12:00:00`).toLocaleDateString(loc, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }) });
        head.createSpan({ cls: 'tvj-lq-day-count', text: `${d.n} ${tx(d.n === 1 ? 'trade' : 'trades')}` });
        head.createSpan({ cls: `tvj-lq-day-net tvj-lq-money ${pnlClass(d.net)}`, text: signed(d.net) });
        const open = head.createEl('button', { cls: 'tvj-lq-act-link', text: tx('Day review'), attr: { type: 'button' } });
        open.addEventListener('click', () => new DayReviewModal(this.app, this.plugin, d0, this.accountScope).open());
        const shareDay = head.createEl('button', { cls: 'tvj-lq-act-link', text: tx('Share'), attr: { type: 'button', 'aria-label': tx('Share this day') } });
        shareDay.addEventListener('click', () => new PeriodCardModal(this.app, this.plugin, this.accountScope, d0, 'day').open());
        group = root.createDiv({ cls: rows ? 'tvj-lq-rows' : 'tvj-lq-cards' });
      }
      const r = rMultiple(t), pnl = netPnl(t);
      const el = group.createDiv({ cls: `${rows ? 'tvj-lq-row' : 'tvj-lq-trade'}${this.selecting ? ' is-selecting' : ''} tvj-pick`, attr: { tabindex: '0', role: 'button' } });
      el.dataset.tvjPath = x.file.path;
      if (this.selecting) {
        el.dataset.path = x.file.path;
        const tick = el.createEl('input', { type: 'checkbox', cls: 'tvj-pick-box', attr: { 'aria-label': 'Select this trade' } });
        tick.checked = this.picked.has(x.file.path);
        el.toggleClass('is-picked', tick.checked);
        tick.addEventListener('click', (e) => e.stopPropagation());
        tick.addEventListener('change', () => { if (tick.checked) this.picked.add(x.file.path); else this.picked.delete(x.file.path); this.syncPicked(root, items); });
      }
      const go = () => {
        if (!this.selecting) { this.detailTrigger = el; this.toggleDetail(x); return; }
        if (this.picked.has(x.file.path)) this.picked.delete(x.file.path); else this.picked.add(x.file.path);
        this.syncPicked(root, items);
      };
      el.addEventListener('click', go);
      el.addEventListener('keydown', (e) => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go(); } });
      this.bindTradeMenu(el, x);
      const legs = Math.max((t.exits || []).length, (t.entries || []).length);
      const session = tradeSession(t.date, t.time);
      const grade = (parent) => { if (t.grade) parent.createSpan({ cls: 'tvj-lq-grade', text: t.grade }); };
      const ident = (parent) => {
        parent.createSpan({ cls: 'tvj-lq-symbol', text: t.symbol || '—' });
        parent.createSpan({ cls: `tvj-lq-side ${t.direction === 'long' ? 'is-long' : 'is-short'}`, text: tx(t.direction === 'long' ? 'Long' : 'Short') });
        if (!isCounted(t)) parent.createSpan({ cls: `tvj-kind is-${t.kind}`, text: TRADE_KINDS[t.kind] });
      };
      const account = (parent) => {
        if (!t.account) return;
        const a = parent.createSpan({ cls: 'tvj-lq-acct' });
        a.createSpan({ cls: 'tvj-acct-dot', attr: { style: `--tvj-acct: ${accountTone(t.account)}`, 'aria-hidden': 'true' } });
        a.appendText(t.account);
      };
      const prices = priceLine(t);
      if (rows) {
        grade(el); ident(el);
        el.createSpan({ cls: 'tvj-lq-row-gap' });
        account(el);
        if (legs > 1) el.createSpan({ cls: 'tvj-lq-chip', text: `×${legs}` });
        const what = t.playbook || (t.setups || [])[0];
        if (what) el.createSpan({ cls: 'tvj-lq-row-setup', text: what });
        if (!this.selecting) {
          const rActs = el.createDiv({ cls: 'tvj-lq-trade-acts' });
          const sb = rActs.createEl('button', { cls: 'tvj-lq-act-link', text: tx('Share'), attr: { type: 'button' } });
          sb.addEventListener('click', (e) => { e.stopPropagation(); new TradeCardModal(this.app, this.plugin, x).open(); });
        }
        el.createSpan({ cls: `tvj-lq-row-pnl tvj-lq-money ${pnlClass(pnl)}`, text: signed(pnl) });
        el.createSpan({ cls: `tvj-lq-row-r ${r > 0 ? 'is-gain' : r < 0 ? 'is-lose' : ''}`, text: r === null ? '' : rLabel(r, 1) });
        if (prices) el.createSpan({ cls: 'tvj-lq-prices', text: prices });
        return;
      }
      // the card: who and what on top, the P&L big on the right
      const topRow = el.createDiv({ cls: 'tvj-lq-trade-top' });
      const who = topRow.createDiv({ cls: 'tvj-lq-trade-who' });
      grade(who); ident(who); account(who);
      const tail = topRow.createDiv({ cls: 'tvj-lq-trade-tail' });
      const acts = tail.createDiv({ cls: 'tvj-lq-trade-acts' });
      const act = (label, run) => {
        const b = acts.createEl('button', { cls: 'tvj-lq-act-link', text: tx(label), attr: { type: 'button' } });
        b.addEventListener('click', (e) => { e.stopPropagation(); run(); });
      };
      if (!this.selecting) {
        act('Share', () => new TradeCardModal(this.app, this.plugin, x).open());
        act('Edit', () => new NewTradeModal(this.app, this.plugin, x).open());
        act(this.plugin.chartPath(x.file) ? 'Chart' : 'Draw', () => this.plugin.openChart(x.file));
      }
      const money2 = tail.createDiv({ cls: 'tvj-lq-trade-pnl' });
      money2.createDiv({ cls: `tvj-lq-money ${pnlClass(pnl)}`, text: signed(pnl) });
      if (r !== null) money2.createDiv({ cls: `tvj-lq-trade-r ${r > 0 ? 'is-gain' : r < 0 ? 'is-lose' : ''}`, text: rLabel(r, 1) });
      // the tags: setup, session, partials, playbook; then confluences with coloured dots; then how it felt
      const chips = (cls) => el.createDiv({ cls: `tvj-lq-chips ${cls || ''}` });
      const chip = (row, text, icon, cls) => {
        const c = row.createSpan({ cls: `tvj-lq-chip ${cls || ''}` });
        if (icon) setIcon(c.createSpan({ cls: 'tvj-lq-chip-icon' }), icon);
        c.appendText(text);
      };
      const first = chips();
      for (const s of t.setups || []) chip(first, s, null, 'has-dot');
      if (session) chip(first, session, 'clock');
      if (legs > 1) chip(first, LANG === 'vi' ? `${legs - 1} lần chốt một phần` : `${legs - 1} partial${legs > 2 ? 's' : ''}`, 'layers');
      if (t.playbook) first.createSpan({ cls: 'tvj-lq-plain', text: t.playbook });
      if (!first.childElementCount) first.remove();
      // the trade's first embedded chart screenshot
      const shot = this.firstPicture(x.file);
      if (shot) {
        el.addClass('has-shot');
        el.createDiv({ cls: 'tvj-lq-shot' }).createEl('img', { attr: { src: shot, alt: '', loading: 'lazy' } });
      }
      // the foot: when, how long, and whether the trade still needs a review
      const foot = el.createDiv({ cls: 'tvj-lq-trade-foot' });
      if (prices) foot.createSpan({ cls: 'tvj-lq-prices', text: prices });
      const when = foot.createDiv({ cls: 'tvj-lq-when' });
      when.createSpan({ text: new Date(`${t.date}T12:00:00`).toLocaleDateString(loc, { month: 'short', day: 'numeric', year: 'numeric' }) });
      if (t.time) when.createSpan({ text: t.time });
      if (t.duration > 0) { const h = when.createSpan({ cls: 'tvj-lq-held' }); setIcon(h.createSpan({ cls: 'tvj-lq-chip-icon' }), 'timer'); h.appendText(shortDuration(t.duration)); }
      const clean = tradeCleanScore(t);
      const meter = foot.createDiv({ cls: 'tvj-lq-meter' });
      if (clean === null) {
        vkButton(meter, tx('Review'), (e) => { e.stopPropagation(); new ReviewModal(this.app, this.plugin, x).open(); }, { kind: 'quiet' });
      } else meter.createSpan({ cls: 'tvj-lq-meter-label', text: tx(clean >= 90 ? 'Clean' : clean >= 60 ? 'Minor slips' : 'Off plan') });
    };
    nextPage();
  }

  /** The address of the first picture embedded in a trade's note, or '' when it has none. */
  firstPicture(file) {
    const cache = this.app.metadataCache.getFileCache(file);
    for (const e of (cache && cache.embeds) || []) {
      if (!/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(e.link)) continue;
      const dest = this.app.metadataCache.getFirstLinkpathDest(e.link.split('#')[0], file.path);
      if (dest) return this.app.vault.getResourcePath(dest);
    }
    return '';
  }

  /** The bar over the list while selecting: how many are ticked, all or none of the listed trades, and Delete. */
  selectBar(root, items) {
    const paths = new Set(items.map((x) => x.file.path));
    for (const p of [...this.picked]) if (!paths.has(p)) this.picked.delete(p);
    const bar = root.createDiv({ cls: 'tvj-select-bar' });
    bar.createSpan({ cls: 'tvj-select-count' });
    const btns = bar.createDiv({ cls: 'tvj-select-bar-actions' });
    const all = btns.createEl('button', { cls: 'tvj-select-all' });
    all.addEventListener('click', () => {
      if (this.picked.size === items.length) this.picked.clear(); else for (const x of items) this.picked.add(x.file.path);
      this.syncPicked(root, items);
    });
    const share = btns.createEl('button', { text: tx('Share'), cls: 'tvj-select-share' });
    share.addEventListener('click', () => this.sharePicked(items, share));
    const merge = btns.createEl('button', { text: tx('Merge'), cls: 'tvj-select-merge' });
    merge.addEventListener('click', () => this.mergePicked(items));
    const del = btns.createEl('button', { text: tx('Delete'), cls: 'mod-warning tvj-select-delete' });
    del.addEventListener('click', () => this.deletePicked(items));
    this.syncPicked(root, items);
  }

  /** Brings the ticks, the ticked rows and the bar in line with what is picked. */
  syncPicked(root, items) {
    for (const tr of root.querySelectorAll('[data-path]')) {
      const on = this.picked.has(tr.dataset.path);
      tr.toggleClass('is-picked', on);
      const box = tr.querySelector('.tvj-pick-box');
      if (box) box.checked = on;
    }
    const n = this.picked.size;
    const count = root.querySelector('.tvj-select-count');
    if (count) count.setText(!n ? tx('Click trades to select them') : LANG === 'vi' ? `Đã chọn ${n} lệnh` : `${n} ${n === 1 ? 'trade' : 'trades'} selected`);
    const all = root.querySelector('.tvj-select-all');
    if (all) all.setText(tx(n && n === items.length ? 'Select none' : 'Select all'));
    const share = root.querySelector('.tvj-select-share');
    if (share) share.disabled = !n;
    const del = root.querySelector('.tvj-select-delete');
    if (del) del.disabled = !n;
    const merge = root.querySelector('.tvj-select-merge');
    if (merge) {
      const check = mergeKind(items.filter((x) => this.picked.has(x.file.path)).map((x) => x.trade));
      merge.disabled = !check.kind;
      merge.setAttr('aria-label', check.kind ? tx('Merge into one trade') : tx(check.why));
    }
  }

  /** Shares the picked trades: card or quick image copy for one trade, summary or zip package for one or many. */
  sharePicked(items, anchor) {
    const picked = items.filter((x) => this.picked.has(x.file.path));
    if (!picked.length) return;
    openSheet(anchor, (sheet, close) => {
      this.fillShareSheet(sheet, close, [
        ...(picked.length === 1 ? [
          ['image', 'Trade card', 'Open the share card for this trade', () => new TradeCardModal(this.app, this.plugin, picked[0]).open()],
          ['copy', 'Copy card image', 'Copy the trade card straight to the clipboard', () => copyVisionTradeCard(this.plugin, picked[0])],
        ] : []),
        ['file-text', 'Copy summary', picked.length === 1 ? 'Copy a short text summary of this trade' : 'Copy a text summary of the selected trades', () => copyTradeSummary(this.plugin, picked.map((x) => x.trade))],
        ['package', 'Export package', 'A zip of the selected trades for a mentor or a friend', () => new PackageModal(this.app, this.plugin, picked).open()],
      ]);
    }, { title: tx('Share'), width: 300 });
  }

  /** Merges the picked trades into the earliest one's note (see combineTradeNotes), after one question. */
  async mergePicked(items) {
    const picked = items.filter((x) => this.picked.has(x.file.path));
    const check = mergeKind(picked.map((x) => x.trade));
    if (!check.kind) return notify(tx(check.why));
    const n = picked.length;
    if (!(await labAsk(LANG === 'vi' ? `Gộp ${n} lệnh thành một? Các ghi chú còn lại sẽ vào thùng rác.` : `Merge ${n} trades into one? The other notes go to the trash.`, { yes: labSay('Merge trades', 'Gộp lệnh') }))) return;
    await this.plugin.combineTradeNotes(picked, check.kind);
    this.picked = new Set();
    this.selecting = false;
    notify(LANG === 'vi' ? `Đã gộp ${n} lệnh.` : `Merged ${n} trades.`);
    this.render();
  }

  /** Sends the picked trades' notes to the trash, after one question. */
  async deletePicked(items) {
    const picked = items.filter((x) => this.picked.has(x.file.path));
    if (!picked.length) return;
    const n = picked.length;
    if (!(await labAsk(LANG === 'vi' ? `Xoá ${n} lệnh? Các ghi chú sẽ vào thùng rác.` : `Delete ${n} ${n === 1 ? 'trade' : 'trades'}? The notes go to the trash.`, { yes: labSay('Delete trades', 'Xoá lệnh') }))) return;
    for (const x of picked) if (this.app.vault.getAbstractFileByPath(x.file.path)) await this.app.vault.trash(x.file, true);
    this.picked = new Set();
    this.selecting = false;
    notify(LANG === 'vi' ? `Đã xoá ${n} lệnh.` : `Deleted ${n} ${n === 1 ? 'trade' : 'trades'}.`);
    this.render();
  }

  async onClose() {
    this.contentEl.empty();
  }
}

/** The filter sheet over `view` (the Journal, the Dashboard): a choice for each column with fixed values, a from–to
 *  range for each column of numbers. It works on view.filter and view.showFilters; `draw` runs on every change. */
function renderTradeFilters(view, root, trades, draw, opts = {}) {
  const backdrop = root.createDiv({ cls: 'tvj-filter-backdrop' });
  const sheet = backdrop.createDiv({ cls: 'tvj-filter-sheet', attr: { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'tvj-filter-title', tabindex: '-1' } });
  // closing: the sheet sinks and the backdrop fades first (Vision, full motion), then closes cleanly without redrawing the host when `onClose` is given
  let leaving = false;
  const leave = () => {
    if (leaving) return;
    leaving = true;
    document.removeEventListener('keydown', onKey, true);
    const finish = () => {
      view.showFilters = false;
      if (opts.onClose) { backdrop.remove(); opts.onClose(); }
      else rerender(view);
    };
    if (!labMotion() || !sheet.animate) { finish(); return; }
    sheet.animate({ opacity: [1, 0], transform: ['none', 'translateY(28px)'] }, { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
    backdrop.animate({ opacity: [1, 0] }, { duration: 200, delay: 60, easing: 'linear', fill: 'forwards' });
    window.setTimeout(finish, 270);
  };
  // Escape from anywhere while the sheet is open (not under a dialog); the listener leaves with the sheet
  const onKey = (e) => {
    if (!backdrop.isConnected) { document.removeEventListener('keydown', onKey, true); return; }
    if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('.modal-container, .tvj-lab-ask')) return;
    e.preventDefault();
    leave();
  };
  document.addEventListener('keydown', onKey, true);
  sheet.addEventListener('click', (e) => e.stopPropagation());
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) leave();
  });
  const grip = sheet.createDiv({ cls: 'tvj-filter-grip', attr: { 'aria-hidden': 'true' } });
  const head = sheet.createDiv({ cls: 'tvj-filter-head' });
  const title = head.createDiv();
  title.createDiv({ cls: 'tvj-filter-eyebrow', text: tx('Filters') });
  title.createEl('h2', { text: tx('Filter your trades'), attr: { id: 'tvj-filter-title' } });
  const close = head.createEl('button', { cls: 'tvj-filter-close', attr: { 'aria-label': tx('Close') } });
  setIcon(close, 'x');
  close.addEventListener('click', leave);
  window.requestAnimationFrame(() => { if (sheet.isConnected) close.focus(); });
  const scroll = sheet.createDiv({ cls: 'tvj-filter-scroll' });
  const foot = sheet.createDiv({ cls: 'tvj-filter-foot' });
  const refreshSheet = () => {
    if (opts.onClose) { draw(); buildPanel(); }
    else rerender(view);
  };
  const buildPanel = () => {
    scroll.empty();
    foot.empty();
    const panel = scroll.createDiv({ cls: 'tvj-jfilter' });
    const f = view.filter;
    const field = (label) => {
      const box = panel.createDiv({ cls: 'tvj-jf-field' });
      box.createDiv({ cls: 'tvj-jf-label', text: label });
      return box;
    };
    const choice = (label, key, options, { segmented = false, allLabel = 'All' } = {}) => {
      if (f[key] && !options.some(([v]) => v === f[key])) options.push([f[key], f[key]]); // kept when the period changes
      const box = field(label);
      if (segmented && isLiquid()) {
        const all = [['', allLabel], ...options];
        const on = all.find(([v]) => String(f[key]) === String(v));
        const row = vkTabs(box, all.map(([v, text]) => [String(v), tx(text)]), on ? String(on[0]) : undefined, (k) => {
          f[key] = all.find(([v]) => String(v) === k)[0];
          vkTabsSet(row, k);
          draw();
        }, { cls: 'vk-jf-tabs' });
        row.setAttribute('aria-label', tx(label));
        return;
      }
      if (segmented) {
        const group = box.createDiv({ cls: 'tvj-jf-segmented', attr: { role: 'group', 'aria-label': tx(label) } });
        for (const [value, text] of [['', allLabel], ...options]) {
          const button = group.createEl('button', { cls: `tvj-jf-option${String(f[key]) === String(value) ? ' is-on' : ''}`, text: tx(text), attr: { 'aria-pressed': String(String(f[key]) === String(value)) } });
          button.addEventListener('click', () => {
            f[key] = value;
            for (const option of group.querySelectorAll('.tvj-jf-option')) {
              const active = option === button;
              option.toggleClass('is-on', active);
              option.setAttribute('aria-pressed', String(active));
            }
            draw();
          });
        }
        return;
      }
      const select = box.createEl('select', { cls: 'dropdown' });
      for (const [value, text] of [['', 'All'], ...options]) select.createEl('option', { value, text });
      select.value = f[key];
      select.addEventListener('change', () => { f[key] = select.value; draw(); });
    };
    const sorted = (xs) => [...new Set(xs.filter(Boolean))].sort((a, b) => a.localeCompare(b));
    choice('Symbol', 'symbol', sorted(trades.map((t) => t.symbol)).map((v) => [v, v]));
    choice('Direction', 'side', [['long', 'Long'], ['short', 'Short']], { segmented: true, allLabel: 'Long & Short' });
    choice('Result', 'result', [['win', 'Wins'], ['loss', 'Losses'], ['even', 'Breakeven']], { segmented: true });
    choice('Grade', 'grade', TRADE_GRADES.map((g) => [g, g]), { segmented: true });
    choice('Session', 'session', [...Object.keys(TRADE_SESSIONS).map((v) => [v, v]), ['-', 'No session']], { segmented: true });
    choice('Setup', 'setup', [['-', 'No setup'], ...sorted(trades.flatMap((t) => t.setups || [])).map((v) => [v, v])]);
    choice('Mistake', 'mistake', [['*', 'Any mistake'], ['-', 'No mistake'], ...sorted(trades.flatMap((t) => t.mistakes || [])).map((v) => [v, v])]);
    choice('Review', 'reviewed', [['yes', 'Reviewed'], ['no', 'Not reviewed']], { segmented: true });
    // weekdays: a key per day, any number of them on at once
    const days = field('Weekdays').createDiv({ cls: 'tvj-jf-days', attr: { role: 'group' } });
    const picked = new Set(String(f.weekday || '').split(',').filter(Boolean));
    for (const d of WEEKDAYS.slice(1).concat(WEEKDAYS[0])) {
      const LQ = isLiquid();
      const flip = () => {
        if (picked.has(d)) picked.delete(d); else picked.add(d);
        f.weekday = WEEKDAYS.filter((x) => picked.has(x)).join(',');
        if (LQ) vkToggleSet(key, picked.has(d)); else { key.toggleClass('is-on', picked.has(d)); key.setAttribute('aria-pressed', String(picked.has(d))); }
        draw();
      };
      // Vision: the kit's tap-on-and-off chip; Classic keeps the old one
      const key = LQ ? vkToggle(days, tx(d), picked.has(d), flip) : days.createEl('button', { cls: `tvj-chip${picked.has(d) ? ' is-on' : ''}`, text: tx(d), attr: { 'aria-pressed': String(picked.has(d)) } });
      if (!LQ) key.addEventListener('click', flip);
    }
    choice('Held for', 'duration', DURATION_BUCKETS.map(([label]) => [label, label]));
    for (const [key, label] of JOURNAL_RANGES) {
      const range = field(label).createDiv({ cls: 'tvj-jf-range' });
      const box = (end, placeholder) => {
        const input = range.createEl('input', { type: 'text', attr: { inputmode: 'decimal', placeholder } });
        input.value = f[`${key}${end}`];
        let timer = null;
        input.addEventListener('input', () => {
          f[`${key}${end}`] = input.value;
          window.clearTimeout(timer);
          timer = window.setTimeout(draw, 300);
        });
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { window.clearTimeout(timer); draw(); } });
      };
      box('Min', 'from');
      range.createSpan({ cls: 'tvj-muted', text: '–' });
      box('Max', 'to');
    }
    choice('Sort', 'sort', JOURNAL_SORTS.slice(1).map(([v, l]) => [v, l]), { segmented: true, allLabel: JOURNAL_SORTS[0][1] });
    // saved filters: a chip each to put it back, and one to save what is set now
    const settings = view.plugin && view.plugin.settings;
    if (settings) {
      const saved = Array.isArray(settings.savedFilters) ? settings.savedFilters : (settings.savedFilters = []);
      const box = field('Saved filters').createDiv({ cls: 'tvj-jf-saved' });
      const LQ = isLiquid();
      for (const item of saved) {
        const chip = LQ ? vkChip(box, '') : box.createDiv({ cls: 'tvj-chip tvj-jf-saved-chip' });
        if (LQ) chip.addClass('vk-jf-saved');
        chip.createSpan({ text: item.name }).addEventListener('click', () => { view.filter = { ...emptyJournalFilter(), ...item.filter }; refreshSheet(); });
        const x = chip.createEl('button', { cls: LQ ? 'vk-jf-saved-x' : 'tvj-jf-saved-x', attr: { 'aria-label': tx('Remove') } });
        setIcon(x, 'x');
        x.addEventListener('click', async () => { saved.splice(saved.indexOf(item), 1); await view.plugin.saveData(settings); refreshSheet(); });
      }
      const save = LQ ? vkButton(box, tx('Save current filters'), null, { kind: 'secondary', cls: 'vk-jf-save' }) : box.createEl('button', { cls: 'tvj-chip tvj-jf-save', text: tx('Save current filters') });
      save.disabled = !journalFilterCount(f) && !f.sort;
      save.addEventListener('click', async () => {
        const name = savedFilterName(f);
        const at = saved.findIndex((x) => x.name === name);
        if (at >= 0) saved.splice(at, 1);
        saved.push({ name, filter: { ...f } });
        await view.plugin.saveData(settings);
        refreshSheet();
      });
    }
    foot.createEl('button', { cls: 'tvj-filter-clear', text: tx('Clear filters') }).addEventListener('click', () => { view.filter = emptyJournalFilter(); refreshSheet(); });
    view.filterResultButton = foot.createEl('button', { cls: 'tvj-filter-show mod-cta', text: `${tx('Show')} ${filterJournal(trades, f).length} ${tx(filterJournal(trades, f).length === 1 ? 'trade' : 'trades')}` });
    view.filterResultButton.addEventListener('click', () => leave());
  };
  buildPanel();
  return leave;
}
