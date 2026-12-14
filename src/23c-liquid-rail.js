// ---------------------------------------------------------------------------
// The Liquid look's day rail, beside the Journal (as in LiquidJournal): today's date, the plan, a checklist you
// tick before trading, the session's P&L and rules kept, and the latest trades. Each section folds away.
// ---------------------------------------------------------------------------

const RAIL_CHECKLIST = ['Have you checked the higher timeframe?', 'Is this setup in your plan?', 'Stop and size set before entry?', 'Calm, not chasing the last trade?'];

/** The rail's session numbers for today's trades: the net, how many, and rules kept (reviewed trades that followed
 *  the plan, of the reviewed ones). */
function railSession(trades) {
  const reviewed = trades.filter((t) => t.reviewed);
  return { count: trades.length, pnl: Math.round(sum(trades.map(netPnl)) * 100) / 100,
    kept: reviewed.filter((t) => t.followedPlan !== false && !(t.mistakes || []).length).length, reviewed: reviewed.length };
}

/** The checklist items (yours, else the starter list) and which are ticked today. */
function railChecklist(settings, today) {
  const items = Array.isArray(settings.railChecklist) && settings.railChecklist.length ? settings.railChecklist : RAIL_CHECKLIST.map((x) => tx(x));
  const done = settings.railChecked && settings.railChecked.date === today ? settings.railChecked.done || [] : [];
  return { items, done: new Set(done.filter((i) => i < items.length)) };
}

/** Vision's pre-session ritual has its own list: is the trader and the day ready, not "is this setup good" (that is
 *  the per-trade list above, asked by the Trade Gate). */
const SESSION_CHECKLIST = ['Slept, eaten, clear head?', 'News and economic calendar checked?', 'Key levels marked from the higher timeframe?', 'Loss limit and max trades set for today?'];

/** The pre-session items (yours, else the starter list) and which are ticked today. */
function sessionChecklist(settings, today) {
  const items = Array.isArray(settings.sessionChecklist) && settings.sessionChecklist.length ? settings.sessionChecklist : SESSION_CHECKLIST.map((x) => tx(x));
  const done = settings.sessionChecked && settings.sessionChecked.date === today ? settings.sessionChecked.done || [] : [];
  return { items, done: new Set(done.filter((i) => i < items.length)) };
}

/** Edits a checklist, one item a line: the per-trade list (default) or, with kind 'session', the pre-session one. */
class ChecklistModal extends ThemedModal {
  constructor(app, plugin, onDone, kind = 'trade') {
    super(app);
    this.plugin = plugin;
    this.onDone = onDone;
    this.kind = kind;
  }
  onOpen() {
    const { contentEl } = this;
    const s = this.plugin.settings;
    const ses = this.kind === 'session';
    accentTitle(contentEl, 'h2', ses ? 'Session checklist' : 'Checklist', undefined, ses ? 'Session checklist' : 'Checklist');
    contentEl.createEl('p', { cls: 'tvj-muted', text: tx(ses ? 'One question a line. You tick them each day before the session starts.' : 'One question a line. You tick them each day before trading.') });
    const area = contentEl.createEl('textarea', { cls: 'tvj-rail-edit' });
    area.rows = 7;
    area.value = (ses ? sessionChecklist(s, '') : railChecklist(s, '')).items.join('\n');
    const bar = contentEl.createDiv({ cls: 'tvj-options' });
    bar.createEl('button', { text: tx('Reset') }).addEventListener('click', () => { area.value = (ses ? SESSION_CHECKLIST : RAIL_CHECKLIST).map((x) => tx(x)).join('\n'); });
    bar.createEl('button', { cls: 'mod-cta', text: tx('Save') }).addEventListener('click', async () => {
      const list = area.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 12);
      if (ses) { s.sessionChecklist = list; s.sessionChecked = null; } else { s.railChecklist = list; s.railChecked = null; }
      await this.plugin.saveData(s);
      this.close();
      if (this.onDone) this.onDone();
    });
    window.setTimeout(() => area.focus(), 30);
  }
  onClose() { this.contentEl.empty(); }
}

/** Draws the day rail into `rail` (the Desk tab of the Today side panel). view: that panel (its app and plugin). */
function renderLiquidRail(view, rail) {
  const { app, plugin } = view;
  const s = plugin.settings;
  const today = isoDay(new Date()), scope = plugin.todayScope();
  rail.empty();
  const redraw = () => renderLiquidRail(view, rail);
  const folded = new Set(Array.isArray(s.railFolded) ? s.railFolded : []);
  const head = rail.createDiv({ cls: 'tvj-rail-top' });
  head.createSpan({ cls: 'tvj-rail-day', text: new Date().toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'long' }) });
  const d = new Date();
  head.createSpan({ cls: 'tvj-rail-date', text: `${d.getMonth() + 1}/${d.getDate()}` });
  const section = (key, title, extra) => {
    const box = rail.createDiv({ cls: `tvj-rail-sec${folded.has(key) ? ' is-folded' : ''}` });
    const h = box.createDiv({ cls: 'tvj-rail-head' });
    const t = h.createEl('button', { cls: 'tvj-rail-title', attr: { 'aria-expanded': String(!folded.has(key)) } });
    setIcon(t.createSpan({ cls: 'tvj-rail-chev' }), 'chevron-down');
    t.createSpan({ text: tx(title) });
    t.addEventListener('click', async () => {
      if (folded.has(key)) folded.delete(key); else folded.add(key);
      s.railFolded = [...folded];
      box.toggleClass('is-folded', folded.has(key));
      t.setAttribute('aria-expanded', String(!folded.has(key)));
      await plugin.saveData(s);
    });
    const side = h.createDiv({ cls: 'tvj-rail-side' });
    if (extra) extra(side);
    return box.createDiv({ cls: 'tvj-rail-body' });
  };
  const todays = plugin.getTrades().filter((x) => x.trade.date === today).map((x) => x.trade);

  // the plan: its first line, or a dashed box to write it
  const openPlan = () => new DayReviewModal(app, plugin, today, scope, 'plan').open();
  const plan = section('plan', 'The plan', (side) => side.createEl('button', { cls: 'tvj-rail-link', text: tx('Write') }).addEventListener('click', openPlan));
  const planBox = plan.createDiv({ cls: 'tvj-rail-plan is-empty', text: tx('No pre-market plan yet'), attr: { role: 'button', tabindex: '0' } });
  planBox.addEventListener('click', openPlan);
  const file = app.vault && plugin.dayReviewPath ? app.vault.getAbstractFileByPath(plugin.dayReviewPath(today, scope)) : null;
  if (file instanceof TFile) app.vault.cachedRead(file).then((content) => {
    const fm = (app.metadataCache.getFileCache(file) || {}).frontmatter || {};
    const st = dayState({ fm, sections: daySections(content) }, todays);
    const line = String(st.plan || '').split('\n').map((x) => x.replace(/^[-*#>\s]+/, '').trim()).find(Boolean);
    const bias = st.bias ? `${tx('Bias')}: ${tx((DAY_BIASES.find(([k]) => k === st.bias) || [0, st.bias])[1])}` : '';
    if (line || bias) { planBox.removeClass('is-empty'); planBox.setText([bias, line].filter(Boolean).join(' · ')); }
  }).catch(() => {});

  // the checklist: tick each before trading; ticks last the day
  const cl = railChecklist(s, today);
  let count = null;
  const check = section('checklist', 'Checklist', (side) => {
    count = side.createSpan({ cls: 'tvj-rail-count', text: `${cl.done.size}/${cl.items.length}` });
    const edit = side.createEl('button', { cls: 'tvj-lq-icon-btn tvj-rail-edit-btn', attr: { 'aria-label': tx('Edit checklist') } });
    setIcon(edit, 'pencil');
    edit.addEventListener('click', () => new ChecklistModal(app, plugin, redraw).open());
  });
  cl.items.forEach((text, i) => {
    const row = check.createEl('button', { cls: `tvj-rail-check${cl.done.has(i) ? ' is-done' : ''}`, attr: { role: 'checkbox', 'aria-checked': String(cl.done.has(i)) } });
    const mark = row.createSpan({ cls: 'tvj-rail-tick' });
    if (cl.done.has(i)) setIcon(mark, 'check');
    row.createSpan({ text });
    row.addEventListener('click', async () => {
      if (cl.done.has(i)) cl.done.delete(i); else cl.done.add(i);
      s.railChecked = { date: today, done: [...cl.done] };
      row.toggleClass('is-done', cl.done.has(i));
      row.setAttribute('aria-checked', String(cl.done.has(i)));
      mark.empty();
      if (cl.done.has(i)) setIcon(mark, 'check');
      count.setText(`${cl.done.size}/${cl.items.length}`);
      await plugin.saveData(s);
    });
  });

  // the session: today's net and rules kept
  const ss = railSession(todays);
  const sess = section('session', 'Session', (side) => side.createSpan({ cls: 'tvj-rail-count', text: ss.count ? `${ss.count} ${tx(ss.count === 1 ? 'trade' : 'trades')}` : '–' }));
  sess.createDiv({ cls: `tvj-rail-big tvj-lq-money ${ss.pnl < 0 ? 'tvj-neg' : ss.pnl > 0 ? 'tvj-pos' : ''}`, text: ss.count ? signedMoney(ss.pnl) : '–' });
  const kept = sess.createDiv({ cls: 'tvj-rail-line' });
  kept.createSpan({ text: tx('Rules kept') });
  kept.createSpan({ cls: 'tvj-rail-count', text: ss.reviewed ? `${ss.kept}/${ss.reviewed}` : '–' });

  // the latest trades
  const recent = section('recent', 'Recent trades', (side) => side.createEl('button', { cls: 'tvj-rail-link', text: tx('All') }).addEventListener('click', () => {
    plugin.openView(JOURNAL_VIEW_TYPE).then(() => {
      const j = app.workspace.getLeavesOfType(JOURNAL_VIEW_TYPE).map((l) => l.view).find((v) => v && v.render);
      if (!j) return;
      j.filter = emptyJournalFilter(); j.period = 'all'; j.lqSearch = ''; j.render();
    });
  }));
  const items = plugin.getTrades().sort((a, b) => byTime(b.trade, a.trade)).slice(0, 4);
  if (!items.length) recent.createDiv({ cls: 'tvj-muted tvj-rail-empty', text: tx('No trades yet') });
  const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';
  for (const x of items) {
    const t = x.trade, pnl = netPnl(t), r = rMultiple(t);
    const row = recent.createDiv({ cls: 'tvj-rail-trade', attr: { role: 'button', tabindex: '0' } });
    const a = row.createDiv({ cls: 'tvj-rail-row' });
    const sym = a.createSpan({ cls: 'tvj-rail-sym' });
    setIcon(sym.createSpan({ cls: `tvj-rail-dir ${t.direction === 'short' ? 'is-short' : 'is-long'}` }), t.direction === 'short' ? 'arrow-down-right' : 'arrow-up-right');
    sym.createSpan({ text: t.symbol || '?' });
    a.createSpan({ cls: `tvj-lq-money ${pnl < 0 ? 'tvj-neg' : 'tvj-pos'}`, text: signedMoney(Math.round(pnl * 100) / 100) });
    const b = row.createDiv({ cls: 'tvj-rail-row tvj-rail-meta' });
    b.createSpan({ text: [t.playbook || (t.setups || [])[0], r === null ? '' : `${r > 0 ? '+' : ''}${r.toFixed(1)}R`].filter(Boolean).join(' · ') });
    b.createSpan({ text: `${new Date(`${t.date}T12:00:00`).toLocaleDateString(loc, { month: 'short', day: 'numeric' })} ${t.time || ''}`.trim() });
    if (t.account) row.createDiv({ cls: 'tvj-rail-meta tvj-rail-acct', text: t.account });
    const open = () => plugin.openInSide(x.file);
    row.addEventListener('click', open);
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
  }
}
