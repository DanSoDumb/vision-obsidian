// ---------- Vision's command palette: one fuzzy list to jump to a screen or do the things done most (plain styling) ----------

/** The palette's actions: [{ id, label, hint, run }]. Screens first, then doing things; the session action follows the day's phase. */
function paletteActions(plugin) {
  const s = plugin.settings, today = isoDay(new Date());
  const out = navScreens(true).map(([type, label]) => ({ id: `screen-${type}`, label: tx(label), hint: tx('Screen'), run: () => plugin.openScreen(type) }));
  out.splice(3, 0, { id: 'screen-calendar', label: tx('Calendar'), hint: tx('Screen'), run: () => plugin.openDashboardTab('calendar') }); // after Analytics
  const win = sessionPhase({ endedByHand: s.sessionEnded === today, startedByHand: s.sessionStarted === today, start: s.sessionStart, end: s.sessionEnd });
  const note = async (text) => { addSessionLog(s, today, 'phase', tx(text)); await plugin.saveData(s); plugin.refreshViews(); refreshVisionHud(plugin); };
  out.push({ id: 'new-trade', label: tx('New trade'), hint: tx('Do'), run: () => new NewTradeModal(plugin.app, plugin).open() });
  out.push({ id: 'share-trade', label: tx('Share trade'), hint: tx('Do'), run: () => shareTradeNow(plugin) });
  out.push({ id: 'share-day', label: tx('Share day'), hint: tx('Do'), run: () => new PeriodCardModal(plugin.app, plugin, plugin.todayScope(), today, 'day').open() });
  out.push({ id: 'vision-wrapped', label: tx('Vision Wrapped'), hint: tx('Do'), run: () => openVisionWrapped(plugin) });
  out.push({ id: 'import', label: tx('Import trades'), hint: tx('Do'), run: () => new ImportCsvModal(plugin.app, plugin).open() });
  out.push({ id: 'review-queue', label: tx('Review queue'), hint: tx('Do'), run: () => new PendingTradeSuggest(plugin.app, plugin).open() });
  out.push({ id: 'setup-rules', label: tx('Setup rules'), hint: tx('Do'), run: () => new SetupRulesModal(plugin.app, plugin, '', () => plugin.refreshViews()).open() });
  if (win.phase === 'prepare') out.push({ id: 'session-start', label: tx('Start session'), hint: tx('Session'), run: async () => { s.sessionStarted = today; await note('Session started'); } });
  if (win.phase !== 'ended') out.push({ id: 'session-end', label: tx('End session'), hint: tx('Session'), run: async () => { s.sessionEnded = today; await note('Session ended'); } });
  else if (s.sessionEnded === today) out.push({ id: 'session-reopen', label: tx('Reopen'), hint: tx('Session'), run: async () => { s.sessionEnded = ''; await note('Session reopened'); } });
  if (win.phase === 'live') out.push({ id: 'gate', label: tx('Trade Gate'), hint: tx('Session'), run: async () => { s.glanceTab = 'session'; await plugin.saveData(s); await plugin.openTodayPanel(); plugin.refreshViews(); } });
  // the music: the keys work on whatever plays; Play / Pause also when the last song waits to be resumed
  if (plugin.nowPlaying || s.musicLast) out.push({ id: 'music-toggle', label: tx('Play or pause the music'), hint: tx('Music'), run: () => plugin.toggleMusic() });
  out.push({ id: 'music-next', label: tx('Next song'), hint: tx('Music'), run: () => plugin.stepMusic(1) });
  out.push({ id: 'music-previous', label: tx('Previous song'), hint: tx('Music'), run: () => plugin.stepMusic(-1) });
  out.push({ id: 'hide-money', label: tx(s.hideMoney ? 'Show P&L' : 'Hide P&L'), hint: tx('Do'), run: () => plugin.toggleHideMoney() });
  if (sampleActive(s) || !plugin.getTrades(null, true).length) out.push(sampleActive(s) ? { id: 'sample-exit', label: tx('Exit the sample journal'), hint: tx('Do'), run: () => exitSample(plugin) } : { id: 'sample-start', label: tx('Explore a sample journal'), hint: tx('Do'), run: () => startSample(plugin) });
  out.push({ id: 'setup', label: tx('Set up Vision'), hint: tx('Do'), run: () => new VisionSetup(plugin).open() });
  return out;
}

class VisionPalette extends FuzzySuggestModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.setPlaceholder(tx('Jump to a screen or do something…'));
    this.modalEl.addClass('tvj-palette');
  }
  getItems() { return paletteActions(this.plugin); }
  getItemText(a) { return `${a.label} ${a.hint}`; }
  renderSuggestion(m, el) {
    el.createSpan({ text: m.item.label });
    el.createSpan({ cls: 'tvj-muted', text: `  ${m.item.hint}` });
  }
  onChooseItem(a) { Promise.resolve(a.run()).catch(() => {}); }
}
