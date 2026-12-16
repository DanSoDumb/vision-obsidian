// ---------- certificates ----------
// Certificates you were sent (funded accounts, payouts, passed evaluations) live in <journal folder>/Certificates as
// pictures or PDFs. The lobby shows the ones you ticked, in the order you ticked them (settings.certificates holds
// their paths); a PDF shows its first page.
/** A certificate's caption: its file name without the date it was added ("2026-10-16 50K Combine no.1"). */
const certTitle = (file) => String(file.basename || '').replace(/^\d{4}-\d{2}-\d{2} /, '');

/** The window that picks the certificates the lobby shows, and adds new ones. */
class CertificatesModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen() {
    this.modalEl.addClass('tvj-mcerts-modal');
    this.render();
  }
  render() {
    this.keepScroll(() => this.draw());
  }
  draw() {
    const { contentEl } = this, plugin = this.plugin;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Certificates', undefined, 'Certificates');
    const tools = contentEl.createDiv({ cls: 'tvj-options' });
    const input = tools.createEl('input', { attr: { type: 'file', multiple: 'true', accept: 'image/png,image/jpeg,image/webp,application/pdf,.pdf', hidden: 'true' } });
    input.addEventListener('change', async () => {
      if (input.files && input.files.length && await plugin.addCertificates(input.files, true)) this.render();
      input.value = '';
    });
    tools.createEl('button', { text: 'Add certificates', cls: 'mod-cta' }).addEventListener('click', () => input.click());
    const all = plugin.certificateFiles();
    if (!all.length) {
      contentEl.createDiv({ cls: 'tvj-mcerts-none tvj-muted', text: 'No certificates yet. Add the ones your prop firms sent you.' });
    } else {
      const order = plugin.shownCertificates().map((f) => f.path);
      const grid = contentEl.createDiv({ cls: 'tvj-mcerts tvj-mcerts-pick' });
      for (const file of all) {
        const at = order.indexOf(file.path);
        const tile = grid.createDiv({ cls: `tvj-mcert ${at >= 0 ? 'is-on' : ''}`, attr: { role: 'button', tabindex: '0', 'aria-pressed': String(at >= 0), 'aria-label': `${at >= 0 ? 'Hide' : 'Show'} ${certTitle(file)}` } });
        plugin.certificateThumb(tile.createDiv({ cls: 'tvj-mcert-frame' }), file);
        if (at >= 0) tile.createSpan({ cls: 'tvj-mcert-badge', text: String(at + 1) });
        tile.createDiv({ cls: 'tvj-mcert-name', text: certTitle(file) });
        tile.addEventListener('click', async () => { await plugin.setCertificateShown(file.path, at < 0); rerender(this); });
        pressOnKey(tile);
      }
    }
    contentEl.createDiv({ cls: 'tvj-options' }).createEl('button', { text: 'Done' }).addEventListener('click', () => this.close());
  }
  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}

/** A chart from a day review, large. */
class ShotModal extends ThemedModal {
  constructor(app, file, label) {
    super(app);
    this.file = file;
    this.label = label;
  }
  onOpen() {
    this.modalEl.addClass('tvj-shot-modal');
    accentTitle(this.contentEl, 'h2', this.label);
    this.contentEl.createEl('img', { cls: 'tvj-shot-large', attr: { src: this.app.vault.getResourcePath(this.file), alt: this.label } });
    this.contentEl.createEl('button', { text: 'Open in a tab' }).addEventListener('click', () => { this.close(); this.app.workspace.getLeaf('tab').openFile(this.file); });
  }
  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}

/** A day from the P&L calendar: its numbers and trades, your thesis and notes on each trade, and the day's own review
 *  — all editable here and saved as you type — then Share turns it into the review card. */
class DayReviewModal extends ThemedModal {
  /** `tab`: 'plan' (bias, charts, what you expect) or 'review' (what happened, the trades, the questions). */
  constructor(app, plugin, date, scope, tab) {
    super(app);
    this.plugin = plugin;
    this.date = date;
    this.accountScope = scope || homeScope(plugin);
    this.tab = tab === 'plan' ? 'plan' : 'review';
    this.answers = {};
    this.notes = new Map(); // trade id -> { thesis, notes } being edited
    this.editing = new Set(); // trade ids with their notes open
    this.pending = new Map(); // what is waiting to be saved: key -> { timer, fn }
    this.shots = new Map(); // chart slot -> image file
    this.slot = ''; // the chart slot a paste goes to
    this.addingIn = ''; // the row whose "+ Timeframe" tile is being typed into
  }
  async onOpen() {
    this.modalEl.addClass('tvj-day-modal');
    this.answers = await this.plugin.readDayReview(this.date, this.accountScope);
    this.shots = this.plugin.dayShots(this.date, this.accountScope);
    this.tvPlan = this.plugin.dayTvPlan(this.date, this.accountScope);
    // ⌘V anywhere in the dialog (outside a text box) puts a picture into the chart slot you clicked last
    this.modalEl.addEventListener('paste', (e) => {
      const t = e.target;
      if (!this.slot || (t && (t.tagName === 'TEXTAREA' || t.tagName === 'INPUT'))) return;
      this.pasteInto(this.slot, e);
    });
    this.render();
  }
  async pasteInto(key, e) {
    try {
      const got = await imageFromPaste(e);
      if (!got) return;
      if (e.preventDefault) e.preventDefault();
      await this.putShot(key, got.data, got.ext);
    } catch (err) {
      notify(`Could not get that picture: ${err.message}`);
    }
  }
  async putShot(key, data, ext) {
    await this.plugin.saveDayShot(this.date, key, data, ext, this.accountScope);
    this.shots = this.plugin.dayShots(this.date, this.accountScope);
    this.render();
  }
  /** A row of chart slots, one per timeframe, then "+ Timeframe" to add one. */
  shotRow(parent, group, tfs) {
    const row = parent.createDiv({ cls: 'tvj-shots' });
    for (const tf of tfs) this.shotSlot(row, shotKey(group, tf), tf);
    this.addSlot(row, group);
  }
  /** The last tile of a row: click it, type a timeframe (W1, H4, 5m, Weekly…) and press Enter. */
  addSlot(row, group) {
    const slot = row.createDiv({ cls: 'tvj-shot tvj-shot-add' });
    slot.createDiv({ cls: 'tvj-shot-label', text: '\u00a0' });
    const frame = slot.createDiv({ cls: 'tvj-shot-frame is-add' });
    if (this.addingIn !== group) {
      frame.createDiv({ cls: 'tvj-shot-plus', text: '+' });
      frame.createDiv({ cls: 'tvj-shot-empty', text: 'Timeframe' });
      frame.addEventListener('click', () => { this.addingIn = group; rerender(this); });
      return;
    }
    const input = frame.createEl('input', { cls: 'tvj-shot-tf-input', attr: { type: 'text', maxlength: '12', placeholder: 'W1, H4, 5m…', 'aria-label': 'New timeframe' } });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); this.addTimeframe(input.value); }
    });
    input.addEventListener('blur', () => { window.setTimeout(() => { if (this.addingIn === group && !input.value.trim()) { this.addingIn = ''; this.render(); } }, 150); });
    window.setTimeout(() => input.focus(), 0);
  }
  async addTimeframe(raw) {
    const label = String(raw || '').trim().slice(0, 12);
    if (!label || !tfSlug(label)) return;
    const settings = this.plugin.settings;
    const mine = Array.isArray(settings.dayTimeframes) ? [...settings.dayTimeframes] : [...DAY_TIMEFRAMES];
    if (mine.some((tf) => tfSlug(tf) === tfSlug(label))) { notify(`${label} is already there.`); return; }
    settings.dayTimeframes = [...mine, label];
    await this.plugin.saveData(settings);
    this.addingIn = '';
    this.render();
  }
  async removeTimeframe(tf) {
    const settings = this.plugin.settings;
    const mine = Array.isArray(settings.dayTimeframes) ? settings.dayTimeframes : DAY_TIMEFRAMES;
    settings.dayTimeframes = mine.filter((x) => tfSlug(x) !== tfSlug(tf));
    await this.plugin.saveData(settings);
    this.render();
  }
  /** One chart slot: paste (⌘V), drop or choose an image; click a chart to see it large. */
  shotSlot(parent, key, label) {
    const file = this.shots.get(key);
    const slot = parent.createDiv({ cls: 'tvj-shot' });
    const head = slot.createDiv({ cls: 'tvj-shot-label' });
    head.createSpan({ text: label });
    // a timeframe can go when this day has no chart in it (a chart keeps its timeframe on screen)
    if (!['bullish', 'bearish', 'actual'].some((g) => this.shots.has(shotKey(g, label)))) {
      head.createEl('button', { cls: 'tvj-tf-remove', text: '×', attr: { 'aria-label': `Remove the ${label} timeframe` } }).addEventListener('click', () => this.removeTimeframe(label));
    }
    const frame = slot.createDiv({ cls: `tvj-shot-frame ${file ? 'has-image' : ''} ${this.slot === key ? 'is-armed' : ''}`, attr: { tabindex: '0', 'aria-label': `${label} chart` } });
    if (file) {
      frame.createEl('img', { attr: { src: this.app.vault.getResourcePath(file), alt: label } });
      frame.createEl('button', { cls: 'tvj-shot-remove', text: '×', attr: { 'aria-label': 'Remove this chart' } }).addEventListener('click', async (e) => {
        e.stopPropagation();
        await this.plugin.removeDayShot(this.date, key, this.accountScope);
        this.shots = this.plugin.dayShots(this.date, this.accountScope);
        this.render();
      });
    } else {
      frame.createDiv({ cls: 'tvj-shot-empty', text: /Mac|iPhone|iPad/.test(navigator.platform || '') ? 'Paste ⌘V or drop' : 'Paste Ctrl+V or drop' });
      frame.createEl('button', { cls: 'tvj-link tvj-shot-pick', text: 'Choose' }).addEventListener('click', (e) => {
        e.stopPropagation();
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.addEventListener('change', async () => { const f = input.files && input.files[0]; if (f) await this.putShot(key, await f.arrayBuffer(), extOfType(f.type) || 'png'); });
        input.click();
      });
    }
    frame.addEventListener('click', () => {
      if (file) { new ShotModal(this.app, file, label).open(); return; }
      this.slot = key;
      frame.focus();
      for (const el of this.contentEl.querySelectorAll('.tvj-shot-frame.is-armed')) el.removeClass('is-armed');
      frame.addClass('is-armed');
    });
    frame.addEventListener('focus', () => { this.slot = key; });
    frame.addEventListener('dragover', (e) => { e.preventDefault(); frame.addClass('is-drop'); });
    frame.addEventListener('dragleave', () => frame.removeClass('is-drop'));
    frame.addEventListener('drop', async (e) => {
      e.preventDefault();
      frame.removeClass('is-drop');
      const f = [...((e.dataTransfer && e.dataTransfer.files) || [])].find((x) => /^image\//.test(x.type));
      if (f) await this.putShot(key, await f.arrayBuffer(), extOfType(f.type) || 'png');
    });
  }
  /** A row of choice buttons; clicking the chosen one again clears it. */
  pills(parent, options, value, onPick) {
    if (isLiquid()) {
      let at = value;
      const tabs = vkTabs(parent, options.map(([key, label]) => [key, tx(label)]), at, (key) => { at = at === key ? '' : key; vkTabsSet(tabs, at); onPick(at); }, { again: true, cls: 'vk-day-pick' });
      return;
    }
    const row = parent.createDiv({ cls: 'tvj-pills' });
    let cur = value;
    const buttons = options.map(([key, label]) => {
      const b = row.createEl('button', { text: label, cls: `tvj-pill is-${key} ${cur === key ? 'is-on' : ''}` });
      b.addEventListener('click', () => {
        cur = cur === key ? '' : key;
        buttons.forEach(([k, el]) => el.toggleClass('is-on', k === cur)); // the choice shows at once; the dialog is not drawn again
        onPick(cur);
      });
      return [key, b];
    });
  }
  /** Before the session: the two scenarios with their charts, then what you anticipate and your bias. */
  renderForecast(root) {
    const plugin = this.plugin;
    // Liquid: LiquidJournal's plan form first, the chart prediction underneath as an optional part
    let host = root;
    if (isLiquid()) {
      this.renderLqPlan(root);
      host = root.createEl('details', { cls: 'tvj-lq-plan-more' });
      host.createEl('summary', { text: tx('Chart prediction, optional') });
    }
    const box = host.createDiv({ cls: 'tvj-card tvj-day-forecast' });
    const head = box.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'Prediction' });
    head.createDiv({ cls: 'tvj-muted', text: 'Before the session' });
    const tfs = dayTimeframes(plugin.settings, this.shots);
    for (const [key, label] of DAY_SCENARIOS) {
      box.createDiv({ cls: `tvj-scn is-${key}`, text: label });
      this.shotRow(box, key, tfs);
    }
    this.renderTrueVision(box);
    const plan = box.createDiv({ cls: 'tvj-day-plan' });
    plan.createDiv({ cls: 'tvj-day-q', text: 'Anticipation' });
    const area = plan.createEl('textarea', { cls: 'tvj-textarea', attr: { rows: '4', placeholder: tx('- SMT high with ES on Daily + 4H\n- want a retrace to EQ after news, or a retest of the CISD before the dump\n→ leaning bearish because…') } });
    area.value = this.answers.Anticipation || '';
    area.addEventListener('input', () => { this.answers.Anticipation = area.value; this.later('anticipation', () => plugin.writeDaySection(this.date, 'Anticipation', area.value, this.accountScope)); });
    area.addEventListener('blur', () => this.flush());
    plan.createDiv({ cls: 'tvj-day-q', text: 'Bias' });
    this.pills(plan, DAY_BIASES, this.answers.bias, async (v) => { this.answers.bias = v; await plugin.writeDayField(this.date, 'bias', v, this.accountScope); });
  }
  /** The day's TrueVision plan: its levels on NQ, high to low, and a button that loads (or reloads) it. */
  renderTrueVision(parent) {
    const plugin = this.plugin, tv = this.tvPlan;
    const box = parent.createDiv({ cls: 'tvj-day-plan tvj-tv' });
    const head = box.createDiv({ cls: 'tvj-tv-head' });
    head.createDiv({ cls: 'tvj-day-q', text: 'TrueVision levels' });
    const load = head.createEl('button', { cls: 'tvj-link', text: tv ? 'Reload' : 'Load TrueVision' });
    load.addEventListener('click', async () => {
      load.disabled = true;
      load.setText(tx('Loading…'));
      try {
        this.tvPlan = await plugin.loadTrueVisionPlan(this.date, this.accountScope);
        notify(this.tvPlan.ratio ? 'TrueVision plan loaded.' : `No ${this.tvPlan.future || 'future'} price for that minute: levels on ${this.tvPlan.ticker} only.`);
      } catch (e) {
        notify(e.message);
      }
      this.render();
    });
    if (!tv) {
      box.createDiv({ cls: 'tvj-muted', text: plugin.settings.tvUrl && plugin.settings.tvKey ? 'Loads the trade plan TrueVision sent for this day, with its levels on NQ.' : 'Add the TrueVision server and key in Settings.' });
      return;
    }
    this.tvLevelRows(box, tv, tv.levels);
  }
  /** The plan's levels, one row each: name, price on the future, price on the ETF, and (in the review) the trades
   *  entered at it. */
  tvLevelRows(parent, tv, levels) {
    const list = parent.createDiv({ cls: 'tvj-tv-levels' });
    for (const l of levels) {
      const row = list.createDiv({ cls: `tvj-tv-level is-${l.kind}${l.trades ? ' is-traded' : ''}` });
      row.createSpan({ cls: 'tvj-tv-name', text: l.name });
      row.createSpan({ cls: 'tvj-tv-price', text: l.future != null ? Number(l.future).toFixed(2) : String(l.etf) });
      row.createSpan({ cls: 'tvj-muted', text: l.trades ? tx(l.trades === 1 ? '1 trade' : `${l.trades} trades`) : `${tv.ticker} ${l.etf}` });
    }
  }
  /** In the review: the day's plan levels beside its trades, and how many trades were entered at one. Nothing
   *  when the day has no levels on the future. */
  renderTvReview(root, trades) {
    const tv = this.tvPlan, sum = tvDaySummary(trades, tv);
    if (!sum) return;
    const box = root.createDiv({ cls: 'tvj-card tvj-tv' });
    const head = box.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'TrueVision levels' });
    if (sum.of) head.createSpan({ cls: `tvj-status ${sum.at ? 'is-ready' : ''}`, text: tx(`${sum.at} of ${sum.of} trades at a TrueVision level`) });
    else head.createDiv({ cls: 'tvj-muted', text: tx(`No ${tv.future} trades this day.`) });
    this.tvLevelRows(box, tv, sum.levels);
  }
  /** After the session: what the day did, its charts and what you saw. */
  renderOutcome(root) {
    const plugin = this.plugin;
    const box = root.createDiv({ cls: 'tvj-card tvj-day-outcome' });
    const head = box.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'What actually happened' });
    // the line beside the title says whether the forecast played out; it changes in place when the outcome does
    const verdict = head.createDiv({ cls: 'tvj-day-verdict' });
    const say = () => {
      const b = this.answers.bias, o = this.answers.outcome;
      verdict.empty();
      if (b && b !== 'neutral' && o) verdict.createSpan({ cls: `tvj-status ${b === o ? 'is-ready' : 'is-breached'}`, text: tx(b === o ? 'Forecast played out' : 'Forecast did not play out') });
      else verdict.createDiv({ cls: 'tvj-muted', text: tx('After the session') });
    };
    say();
    this.pills(box, DAY_OUTCOMES, this.answers.outcome, async (v) => { this.answers.outcome = v; say(); await plugin.writeDayField(this.date, 'outcome', v, this.accountScope); });
    this.shotRow(box, 'actual', dayTimeframes(plugin.settings, this.shots));
    const area = box.createEl('textarea', { cls: 'tvj-textarea', attr: { rows: '3', placeholder: tx('What the market did, and how it compared with the plan.') } });
    area.value = this.answers.happened || '';
    area.addEventListener('input', () => { this.answers.happened = area.value; this.later('happened', () => plugin.writeDayHappened(this.date, area.value, this.accountScope)); });
    area.addEventListener('blur', () => this.flush());
  }
  /** Saves a little after typing stops (or at once with flush). */
  later(key, fn) {
    const old = this.pending.get(key);
    if (old) window.clearTimeout(old.timer);
    const timer = window.setTimeout(() => { this.pending.delete(key); fn(); }, 700);
    this.pending.set(key, { timer, fn });
  }
  async flush() {
    const all = [...this.pending.values()];
    this.pending.clear();
    for (const x of all) { window.clearTimeout(x.timer); await x.fn(); }
  }
  async share() {
    await this.flush();
    new ReviewCardModal(this.app, this.plugin, this.accountScope, { date: this.date, range: 'day' }).open();
  }
  render() {
    this.keepScroll(() => this.draw());
  }
  draw() {
    const { contentEl } = this;
    const plugin = this.plugin;
    contentEl.empty();
    const groups = parseGroups(plugin.settings.groups);
    const items = plugin.getTrades();
    const scoped = new Set(filterScope(items.map((x) => x.trade), this.accountScope, groups));
    const day = items.filter((x) => scoped.has(x.trade) && x.trade.date === this.date).sort((a, b) => byTime(a.trade, b.trade));

    const head = contentEl.createDiv({ cls: 'tvj-day-head' });
    const when = dayAt(this.date).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const monthName = dayAt(this.date).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { month: 'long' });
    accentTitle(head, 'h2', when.charAt(0).toUpperCase() + when.slice(1), undefined, monthName);
    if (isLiquid()) {
      head.addClass('vk-modal-head');
      vkButton(head, tx('Share'), () => this.share(), { kind: 'quiet', icon: 'share-2', cls: 'tvj-day-share-vk', aria: tx('Share as a review card') });
    } else {
      const share = head.createEl('button', { cls: 'tvj-day-share', attr: { 'aria-label': 'Share as a review card' } });
      setIcon(share.createSpan({ cls: 'tvj-day-share-icon' }), 'share-2');
      share.createSpan({ text: 'Share' });
      share.addEventListener('click', () => this.share());
    }
    const scopeName = tx(scopeLabel(this.accountScope));
    const own = plugin.dayOwner(this.accountScope);
    const only = own ? ` · ${tx(own.kind === 'group' ? 'Day notes for this group only' : 'Day notes for this account only')}` : '';
    contentEl.createDiv({ cls: 'tvj-muted tvj-day-sub', text: `${scopeName} · ${tx('Week')} ${isoWeek(this.date)}${only}` });
    // that day's news, from the economic calendar kept this week (the lobby's filters)
    const cal = plugin.settings.calendarCache;
    if (cal && Array.isArray(cal.events)) {
      const set = plugin.settings;
      const news = calendarDays(cal.events, { currency: typeof set.calendarCurrency === 'string' ? set.calendarCurrency : 'USD', impacts: Array.isArray(set.calendarImpacts) ? set.calendarImpacts : ['High', 'Medium'], now: new Date(`${this.date}T00:00:00`) })
        .find((d) => d.day === this.date);
      if (news) {
        const row = contentEl.createDiv({ cls: 'tvj-day-news' });
        for (const e of news.events) {
          const d = new Date(e.at);
          const chip = row.createSpan({ cls: 'tvj-day-news-item' });
          chip.createSpan({ cls: `tvj-impact is-${e.impact.toLowerCase()}` });
          chip.createSpan({ text: `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} ${e.country} ${e.title}` });
        }
      }
    }
    // All accounts keeps its own note; the accounts and groups that wrote one for this day are a click away
    const elsewhere = dayOwnerOf(this.accountScope) ? [] : plugin.dayNotesOn(this.date);
    if (elsewhere.length) {
      const row = contentEl.createDiv({ cls: 'tvj-options tvj-day-elsewhere' });
      row.createSpan({ cls: 'tvj-muted', text: tx('Day notes on') });
      for (const o of elsewhere) {
        const openOwner = async () => {
          await this.flush();
          this.close();
          new DayReviewModal(this.app, plugin, this.date, `${o.kind}:${o.name}`, this.tab).open();
        };
        if (isLiquid()) vkPick(row, o.name, openOwner);
        else row.createEl('button', { cls: 'tvj-chip', text: o.name }).addEventListener('click', openOwner);
      }
    }
    // the plan and the review are two tabs: writing one never touches the other
    const goDayTab = async (key) => { if (this.tab === key) return; await this.flush(); this.tab = key; this.redraw(() => { this.render(); stepIn(this); }); };
    if (isLiquid()) vkTabs(contentEl, [['plan', tx('Plan'), 'sun'], ['review', tx('Review'), 'moon']], this.tab, goDayTab, { cls: 'vk-day-tabs' });
    else {
    const tabs = contentEl.createDiv({ cls: 'tvj-tabs tvj-day-tabs', attr: { role: 'tablist' } });
    for (const [key, icon, label] of [['plan', 'sun', 'Plan'], ['review', 'moon', 'Review']]) {
      const b = withPill(tabs.createEl('button', { cls: `tvj-tab ${this.tab === key ? 'is-active' : ''}`, attr: { role: 'tab', 'aria-selected': String(this.tab === key) } }), this.tab === key);
      setIcon(b.createSpan({ cls: 'tvj-day-tab-icon' }), icon);
      b.createSpan({ text: tx(label) });
      b.addEventListener('click', () => goDayTab(key));
    }
    }
    if (this.tab === 'plan') {
      this.renderForecast(contentEl);
      const actions = contentEl.createDiv({ cls: 'tvj-options tvj-day-actions' });
      actions.createEl('button', { text: 'Review the day', cls: 'mod-cta' }).addEventListener('click', async () => { await this.flush(); this.tab = 'review'; this.redraw(() => this.render()); });
      actions.createEl('button', { text: 'Done' }).addEventListener('click', () => this.close());
      return;
    }
    if (isLiquid() && day.length) this.renderDayHero(contentEl, day.map((x) => x.trade)); // the result leads the review
    this.renderOutcome(contentEl);

    if (!day.length) contentEl.createEl('p', { cls: 'tvj-muted', text: 'No trades on this day. You can still write how it went.' });
    else {
      if (!isLiquid()) {
        const s = computeStats(day.map((x) => x.trade));
        const tiles = contentEl.createDiv({ cls: 'tvj-tiles' });
        const tile = (label, value, cls) => {
          const t = tiles.createDiv({ cls: 'tvj-tile' });
          t.createDiv({ cls: 'tvj-tile-label', text: label });
          fitValue(t.createDiv({ cls: `tvj-tile-value ${cls || ''}`, text: value }));
        };
        tile('Net P&L', money(Math.round(s.net * 100) / 100), s.net < 0 ? 'tvj-neg' : 'tvj-pos');
        tile('Trades', `${s.trades} · ${s.wins}W ${s.losses}L`);
        tile('Win rate', `${s.winRate.toFixed(0)}%`);
        const rs = day.map((x) => rMultiple(x.trade)).filter((r) => r !== null);
        if (rs.length) tile('Total R', `${sum(rs) >= 0 ? '+' : ''}${sum(rs).toFixed(2)}R`, sum(rs) < 0 ? 'tvj-neg' : 'tvj-pos');
      }

      const list = contentEl.createDiv({ cls: 'tvj-card tvj-day-trades' });
      list.createDiv({ cls: 'tvj-card-title', text: 'Trades' });
      for (const x of day) this.tradeRow(list, x);
    }
    this.renderTvReview(contentEl, day.map((x) => x.trade));

    const review = contentEl.createDiv({ cls: 'tvj-card tvj-day-review' });
    review.createDiv({ cls: 'tvj-card-title', text: 'Day review' });
    for (const q of DAY_QUESTIONS) {
      if (isLiquid()) vkEmphasise(review.createDiv({ cls: 'tvj-day-q' }), tx(q), q === DAY_QUESTIONS[0] ? ['well', 'tốt'] : q === DAY_QUESTIONS[1] ? ['improve', 'cải thiện'] : []);
      else review.createDiv({ cls: 'tvj-day-q', text: q });
      const area = review.createEl('textarea', { cls: 'tvj-textarea tvj-day-a', attr: { rows: '3', placeholder: tx('Write it the way you would say it to yourself.') } });
      area.value = this.answers[q] || '';
      const key = `day:${q}`;
      area.addEventListener('input', () => { this.answers[q] = area.value; this.later(key, () => plugin.writeDayAnswer(this.date, q, area.value, this.accountScope)); });
      area.addEventListener('blur', () => this.flush());
    }
    const actions = contentEl.createDiv({ cls: 'tvj-options tvj-day-actions' });
    // Share lives once, in the header; the bottom row is just Done
    actions.createEl('button', { text: 'Done', cls: 'mod-cta' }).addEventListener('click', () => this.close());
  }

  /** Vision: the day's result as the cards show it: one thin numeral (R when Hide P&L is on) with its accent word, then glass
   *  tiles for rules kept, mistakes, win rate and trades. Money honours the break-even range and the Money colours. */
  renderDayHero(root, trades) {
    const useR = !!this.plugin.settings.hideMoney;
    const facts = periodFacts(trades, useR);
    const outcome = useR ? (facts.total > 0 ? 'win' : facts.total < 0 ? 'loss' : 'even') : vcOutcome(facts.total);
    const rules = rulesKeptStats(trades);
    const mistakes = trades.reduce((n, t) => n + (t.mistakes || []).length, 0);
    const box = root.createDiv({ cls: `tvj-dayhero is-${outcome}` });
    box.createDiv({ cls: 'tvj-dayhero-label', text: `${tx('Day result')} · ${trades.length} ${tx(trades.length === 1 ? 'trade' : 'trades')}` });
    const line = box.createDiv({ cls: 'tvj-dayhero-line' });
    fitValue(line.createDiv({ cls: 'tvj-dayhero-num', text: useR ? vcSignedR(facts.total) : vcSignedMoney(facts.total) }));
    line.createSpan({ cls: 'tvj-dayhero-word', text: tx(VC_WORD[outcome]) });
    const grid = box.createDiv({ cls: 'tvj-dayhero-facts' });
    for (const [label, value] of [
      ['Rules kept', rules.total ? `${rules.kept} / ${rules.total}` : '—'],
      ['Mistakes', mistakes ? String(mistakes) : tx('None')],
      ['Win rate', `${Math.round(facts.winRate)}%`],
      ['Trades', `${facts.count}`],
    ]) {
      const cell = grid.createDiv({ cls: 'tvj-dayhero-fact' });
      cell.createDiv({ cls: 'tvj-dayhero-fact-label', text: tx(label) });
      cell.createDiv({ cls: 'tvj-dayhero-fact-value', text: value });
    }
  }
  /** One trade of the day: time, symbol, side, size, result, its review, and its thesis and notes to edit. */
  tradeRow(list, x) {
    const t = x.trade, plugin = this.plugin;
    const box = list.createDiv({ cls: 'tvj-day-trade' });
    const row = box.createDiv({ cls: 'tvj-row tvj-pick' });
    const left = row.createSpan({ cls: 'tvj-day-trade-main' });
    left.createSpan({ cls: 'tvj-muted', text: `${t.time} ` });
    left.createSpan({ text: `${t.symbol} ` });
    left.createSpan({ cls: `tvj-side ${t.direction === 'long' ? 'is-long' : 'is-short'}`, text: t.direction });
    left.createSpan({ cls: 'tvj-muted', text: ` ${t.pnlOnly ? '' : sizeText(t)}${(t.entries || []).length > 1 ? ` · ${t.entries.length} entries` : ''}${(t.exits || []).length > 1 ? ` · ${t.exits.length} exits` : ''}` });
    // where it was taken against the day's TrueVision levels (what its note records)
    if (tvOnFuture(t, this.tvPlan)) {
      const mark = tvTradeMark(t, this.tvPlan, LANG);
      left.createSpan({ cls: `tvj-tv-mark ${mark && mark.tvEntry ? 'is-at' : 'tvj-muted'}`, text: ` · ${mark ? [mark.tvEntry, mark.tvExit].filter(Boolean).join(', ') : tx('no TrueVision level near')}` });
    }
    const right = row.createSpan({ cls: 'tvj-day-trade-side' });
    const r = rMultiple(t);
    right.createSpan({ cls: isLiquid() ? 'tvj-money tvj-day-pnl' : netPnl(t) < 0 ? 'tvj-neg' : 'tvj-pos', text: `${money(Math.round(netPnl(t) * 100) / 100)}${r === null ? '' : ` · ${rLabel(r)}`}` });
    const open = this.editing.has(t.id);
    right.createEl('button', { text: tx('Share'), cls: 'tvj-day-notes-btn' }).addEventListener('click', (e) => {
      e.stopPropagation();
      new TradeCardModal(this.app, plugin, x).open();
    });
    right.createEl('button', { text: open ? 'Hide notes' : 'Notes', cls: 'tvj-day-notes-btn' }).addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.flush();
      if (open) this.editing.delete(t.id);
      else {
        if (!this.notes.has(t.id)) { const s = noteSections(await this.app.vault.read(x.file)); this.notes.set(t.id, { thesis: s.thesis, notes: s.notes }); }
        this.editing.add(t.id);
      }
      this.render();
    });
    if (t.reviewed) right.createSpan({ cls: 'tvj-done', text: '✓', attr: { 'aria-label': 'Reviewed' } });
    else right.createEl('button', { text: 'Review' }).addEventListener('click', async (e) => {
      e.stopPropagation();
      await this.flush();
      const modal = new ReviewModal(this.app, plugin, x);
      const closed = modal.onClose.bind(modal);
      modal.onClose = () => { closed(); window.setTimeout(() => this.render(), 300); }; // the note's cache catches up first
      modal.open();
    });
    row.addEventListener('click', async () => { await this.flush(); this.close(); plugin.openInSide(x.file); });
    if (!open) return;
    const n = this.notes.get(t.id);
    const editor = box.createDiv({ cls: 'tvj-day-editor' });
    for (const [heading, key] of [['Thesis', 'thesis'], ['Notes', 'notes']]) {
      editor.createDiv({ cls: 'tvj-day-q', text: heading });
      const area = editor.createEl('textarea', { cls: 'tvj-textarea', attr: { rows: '2' } });
      area.value = n[key] || '';
      area.addEventListener('input', () => { n[key] = area.value; this.later(`${t.id}:${heading}`, () => plugin.writeTradeSection(x.file, heading, area.value)); });
      area.addEventListener('blur', () => this.flush());
    }
  }
  onClose() {
    this.flush();
    this.contentEl.empty();
  }
}

class ReviewCardModal extends ThemedModal {
  /** opts: { date, range } to open on one day (from the day review); otherwise it starts on the latest day. */
  constructor(app, plugin, scope, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.accountScope = scope || homeScope(plugin);
    this.range = opts.range || 'day';
    this.date = opts.date || '';
    this.fixedDate = opts.date || '';
    this.opt = { ...REPORT_DEFAULTS, ...(plugin.settings.reportOptions || {}) };
    this.notes = new Map();
    this.moving = new MovingCard(plugin);
  }

  onOpen() {
    this.modalEl.addClass('tvj-flex-modal');
    this.modalEl.addClass('tvj-report-modal');
    this.render();
  }

  async render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Review card', undefined, 'first');
    const groups = parseGroups(this.plugin.settings.groups);
    const items = this.plugin.getTrades();
    const scoped = new Set(filterScope(items.map((x) => x.trade), this.accountScope, groups));
    const mine = items.filter((x) => scoped.has(x.trade));
    const days = [...new Set([...mine.map((x) => x.trade.date), ...(this.fixedDate ? [this.fixedDate] : [])])].sort().reverse();
    if (!days.length) {
      contentEl.createEl('p', { cls: 'tvj-muted', text: 'No trades to review yet.' });
      return;
    }
    if (!days.includes(this.date)) this.date = days[0];

    const lq = isLiquid();
    contentEl.toggleClass('tvj-lq-report', lq);
    const controls = contentEl.createDiv({ cls: 'tvj-options' });
    if (lq) {
      // Liquid: scope, period switch, and day stepper update the card in place without rebuilding the modal
      let rangeTabs = null, stepLabel = null, prevBtn = null, nextBtn = null;
      const syncReview = async () => {
        const scopedNow = new Set(filterScope(items.map((x) => x.trade), this.accountScope, groups));
        const mineNow = items.filter((x) => scopedNow.has(x.trade));
        const daysNow = [...new Set([...mineNow.map((x) => x.trade.date), ...(this.fixedDate ? [this.fixedDate] : [])])].sort().reverse();
        if (daysNow.length && !daysNow.includes(this.date)) this.date = daysNow[0];
        const idxNow = daysNow.indexOf(this.date);
        if (rangeTabs && rangeTabs.vkSet) rangeTabs.vkSet(this.range);
        if (stepLabel) {
          stepLabel.setText(new Date(`${this.date}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }));
          labKeyed('day-stepper', stepLabel, 'roll');
        }
        if (prevBtn) prevBtn.disabled = !daysNow[idxNow + 1];
        if (nextBtn) nextBtn.disabled = idxNow <= 0;
        const tradesNow = reportTrades(mineNow.map((x) => x.trade), this.date, this.range);
        const day = this.range === 'day' ? await this.plugin.readDayReview(this.date, this.accountScope) : null;
        this.vcReviewTrades = tradesNow;
        this.vcReviewWords = day && day.happened ? String(day.happened).replace(/\s+/g, ' ').trim() : '';
        if (this.vcLive) this.vcLive.draw();
      };
      this.plugin.scopeSelect(controls, items.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; syncReview(); }, { every: true });
      rangeTabs = vkTabs(controls, [['day', tx('Day')], ['week', tx('Week')], ['month', tx('Month')]], this.range, (id) => { this.range = id; syncReview(); });
      const idx = days.indexOf(this.date);
      const step = controls.createDiv({ cls: 'tvj-lq-stepper' });
      const nav = (icon, label, dir) => {
        const b = step.createEl('button', { cls: 'tvj-lq-icon-btn', attr: { 'aria-label': tx(label) } });
        setIcon(b, icon);
        b.addEventListener('click', () => {
          const scopedNow = new Set(filterScope(items.map((x) => x.trade), this.accountScope, groups));
          const daysNow = [...new Set([...items.filter((x) => scopedNow.has(x.trade)).map((x) => x.trade.date), ...(this.fixedDate ? [this.fixedDate] : [])])].sort().reverse();
          const to = daysNow[daysNow.indexOf(this.date) + dir];
          if (to) { this.date = to; syncReview(); }
        });
        return b;
      };
      prevBtn = nav('chevron-left', 'Older', 1);
      prevBtn.disabled = !days[idx + 1];
      stepLabel = step.createSpan({ cls: 'tvj-lq-stepper-label', text: new Date(`${this.date}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) });
      labKeyed('day-stepper', stepLabel, 'roll');
      nextBtn = nav('chevron-right', 'Newer', -1);
      nextBtn.disabled = idx <= 0;
    } else {
      this.plugin.scopeSelect(controls, items.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; this.render(); }, { every: true });
      const day = controls.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Day' } });
      for (const d of days.slice(0, 180)) day.createEl('option', { text: d, value: d });
      day.value = this.date;
      day.addEventListener('change', () => { this.date = day.value; rerender(this); });
      const range = controls.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Period' } });
      for (const [id, label] of [['day', 'That day'], ['week', 'Its week'], ['month', 'Its month']]) range.createEl('option', { text: label, value: id });
      range.value = this.range;
      range.addEventListener('change', () => { this.range = range.value; rerender(this); });
    }

    const trades = reportTrades(mine.map((x) => x.trade), this.date, this.range);
    if (lq) return this.renderVisionReview(contentEl, mine, trades);
    return this.renderOriginal(contentEl, mine, lq);
  }

  /** The section-by-section review card (Classic, and Vision's "Original"). */
  async renderOriginal(contentEl, mine, lq) {
    const layout = contentEl.createDiv({ cls: 'tvj-report' });
    const preview = layout.createDiv({ cls: 'tvj-report-preview' });
    const canvas = preview.createEl('canvas');
    const side = layout.createDiv({ cls: 'tvj-report-side' });

    const trades = reportTrades(mine.map((x) => x.trade), this.date, this.range);
    // the written parts live in the notes themselves: read the ones this card covers
    for (const x of mine) {
      if (trades.includes(x.trade) && !this.notes.has(x.trade.id)) this.notes.set(x.trade.id, noteSections(await this.app.vault.cachedRead(x.file)));
    }
    const rank = this.plugin.ownRank();
    const dayReview = this.range === 'day' ? await this.plugin.readDayReview(this.date, this.accountScope) : null;
    const data = { date: this.date, range: this.range, trades, notes: this.notes, day: dayReview, holder: this.plugin.settings.profileName, rankLabel: rank.ranked ? `${rank.label} · ${rank.score} RP` : '' };
    let background = null;
    const paint = () => drawReport(canvas, data, this.opt, background);
    paint();
    this.plugin.loadPicture('review-card').then((picture) => {
      if (picture && canvas.isConnected) { background = picture; paint(); }
    });
    // the heading font may still be loading the first time: draw once more when it is there
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { if (canvas.isConnected) paint(); });

    const save = async () => {
      this.plugin.settings.reportOptions = { ...this.opt };
      await this.plugin.saveData(this.plugin.settings);
    };
    const check = (parent, key, label) => {
      const row = parent.createEl('label', { cls: `tvj-check${lq ? ' tvj-lq-switch' : ''}` });
      const box = row.createEl('input', { attr: { type: 'checkbox' } });
      box.checked = !!this.opt[key];
      row.createSpan({ text: label });
      if (lq) row.createSpan({ cls: 'tvj-lq-switch-knob', attr: { 'aria-hidden': 'true' } });
      box.addEventListener('change', () => { this.opt[key] = box.checked; paint(); save(); });
    };
    let group = null, groupName = '';
    for (const [key, label, section] of REPORT_SECTIONS) {
      if (section !== groupName) {
        groupName = section;
        group = side.createDiv({ cls: 'tvj-report-group' });
        group.createDiv({ cls: 'tvj-card-title', text: section });
      }
      check(group, key, label);
    }
    // your own picture behind the whole card
    const backdrop = side.createDiv({ cls: 'tvj-report-group' });
    backdrop.createDiv({ cls: 'tvj-card-title', text: 'Background' });
    if (this.plugin.source === 'own') this.plugin.pictureButtons(backdrop.createDiv({ cls: 'tvj-options' }), 'review-card', () => rerender(this));
    backdrop.createDiv({ cls: 'tvj-tile-sub', text: 'Your picture sits behind the card, darkened so the numbers stay readable.' });
    const money = side.createDiv({ cls: 'tvj-report-group' });
    check(money, 'hideMoney', 'Hide dollar amounts');
    money.createDiv({ cls: 'tvj-tile-sub', text: 'Shows R instead of money; trades without a stop show a dash.' });

    const actions = side.createDiv({ cls: 'tvj-options' });
    // copies and saves: the card drawn again at twice its size
    const sharp = () => { const sheet = document.createElement('canvas'); drawReport(sheet, data, this.opt, background, SHARP_SCALE); return sheet; };
    actions.createEl('button', { text: 'Copy image', cls: 'mod-cta' }).addEventListener('click', () => copyCanvas(sharp(), 'Review card copied to the clipboard.'));
    actions.createEl('button', { text: 'Save to vault' }).addEventListener('click', async () => {
      const blob = await pngOf(sharp());
      const file = await this.plugin.saveFlexCard(blob, `Review ${this.date}${this.range === 'day' ? '' : ` ${this.range}`}`);
      if (file) notify(`Saved: ${file.path}`);
    });
  }

  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}

/** How long a trade lasted, in words short enough for a card: 45s, 12m, 1h 05m. */
function shortDuration(seconds) {
  if (!(seconds > 0)) return '—';
  if (seconds < 60) return `${Math.round(seconds)}s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, '0')}m`;
  return `${Math.floor(minutes / 1440)}d ${Math.floor((minutes % 1440) / 60)}h`; // held overnight or longer
}

/** The four facts printed along the bottom of a single trade's card. */
function tradeFacts(t) {
  const price = (v) => tickPrice(v, t);
  const facts = [
    ['ENTRY', t.pnlOnly ? '—' : price(t.entry)],
    ['EXIT', t.pnlOnly ? '—' : price(t.exit)],
    ['SIZE', t.pnlOnly ? '—' : sizeText(t)],
    t.duration > 0 ? ['HELD', shortDuration(t.duration)] : ['STOP', t.stop === null ? '—' : price(t.stop)],
  ];
  if (t.account && t.account !== NO_ACCOUNT) facts.account = t.account; // printed beside the holder's name
  return facts;
}

/** P&L card of one trade: the same card as the flex card, about a single trade. */
/** What a card dialog needs when its background is a video: playing it under the card, its sound, and saving
 *  the moving card as a short video. One per dialog; stop() when the dialog redraws or closes. */
class MovingCard {
  constructor(plugin) {
    this.plugin = plugin;
    this.sound = false;
  }

  /** Plays `video`, calling `draw` for each new frame, and adds the Sound and Save video buttons to `actions`
   *  (or puts Sound into `render.soundEl` when provided so the stage keeps audio toggle out of the footer). */
  start(canvas, video, draw, actions, title, render) {
    this.stop();
    this.video = video;
    this.render = render || null; // { file, overlay(canvas), crop, range, soundEl, saveEl }: ffmpeg/crop/trim support
    video.muted = true; // a video may only start by itself when it is silent
    const clip = () => {
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const r = this.render && this.render.range;
      const start = r && Number.isFinite(r.start) ? Math.max(0, Math.min(dur, r.start)) : 0;
      const end = r && Number.isFinite(r.end) && r.end > start + 0.2 ? Math.min(dur, r.end) : dur;
      return { start, end, len: end > start ? end - start : dur };
    };
    const { start, end } = clip();
    if (start > 0.01) { try { video.currentTime = start; } catch (e) {} }
    this.onLoop = () => {
      const c = clip();
      if (c.end > 0 && (video.currentTime >= c.end - 0.04 || video.currentTime < c.start - 0.08)) {
        try { video.currentTime = c.start; } catch (e) {}
      }
    };
    if (end > 0 && (start > 0.01 || (Number.isFinite(video.duration) && end < video.duration - 0.05))) {
      video.addEventListener('timeupdate', this.onLoop);
    }
    this.halt = playWhileSeen(canvas, video, draw);
    const soundHost = (render && render.soundEl) || actions;
    if (soundHost) this.soundButton(soundHost, (on) => { video.muted = !on; }, !!(render && render.soundIconOnly));
    if (render && render.hideSave) return;
    const saveHost = (render && render.saveEl) || actions;
    if (saveHost) {
      const save = saveHost.createEl('button', { text: tx('Save video') });
      save.addEventListener('click', () => this.save(canvas, video, title, save));
    }
  }

  /** A button that turns the background's sound on and off; `apply(on)` does it. */
  soundButton(actions, apply, iconOnly = false) {
    this.sound = false;
    const b = actions.createEl('button', iconOnly
      ? { cls: 'tvj-lq-icon-btn tvj-vc-sound-btn', attr: { 'aria-label': tx('Sound on'), title: tx('Sound on') } }
      : { text: tx('Sound on') });
    if (iconOnly) setIcon(b, 'volume-x');
    b.addEventListener('click', () => {
      this.sound = !this.sound;
      apply(this.sound);
      const label = tx(this.sound ? 'Sound off' : 'Sound on');
      if (iconOnly) {
        b.empty();
        setIcon(b, this.sound ? 'volume-2' : 'volume-x');
        b.setAttribute('aria-label', label);
        b.setAttribute('title', label);
      } else b.setText(label);
    });
    return b;
  }

  stop() {
    if (this.halt) this.halt();
    this.halt = null;
    if (this.video && this.onLoop) this.video.removeEventListener('timeupdate', this.onLoop);
    this.onLoop = null;
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    if (this.video) {
      this.video.pause();
      URL.revokeObjectURL(this.video.src);
    }
    this.video = null;
    this.recorder = null;
    this.sound = false;
  }

  /** Save video. With ffmpeg, on a computer, the card is laid over the video file itself: its full size (4K
   *  stays 4K), its whole length and its own sound, nothing recorded. Otherwise the playing card is recorded. */
  async save(canvas, video, title, button) {
    if (this.recorder || this.rendering) return;
    const label = typeof title === 'function' ? title() : title;
    if (this.render && this.render.file && canRunTools(this.plugin.app)) {
      this.rendering = true;
      button.disabled = true;
      button.setText(`${tx('Rendering…')} 0%`);
      const done = await this.plugin.renderCardVideo(this.render.file, video, this.render.overlay, label, (part) => { if (button.isConnected) button.setText(`${tx('Rendering…')} ${Math.round(part * 100)}%`); }, this.render.counted || false, this.render.size ? this.render.size() : null, this.render.crop || null);
      this.rendering = false;
      if (button.isConnected) { button.disabled = false; button.setText(tx('Save video')); }
      if (done) return;
    }
    this.record(canvas, video, label, button);
  }

  /** Records the playing card from the start of its video (or trimmed range), one loop (at most 15 seconds), into the vault. */
  record(canvas, video, title, button) {
    if (this.recorder) return;
    const label = typeof title === 'function' ? title() : title;
    if (typeof MediaRecorder === 'undefined' || !canvas.captureStream) { notify('This device cannot record the card as a video.'); return; }
    const dur = Number.isFinite(video.duration) ? video.duration : 6;
    const r = this.render && this.render.range;
    const start = r && Number.isFinite(r.start) ? Math.max(0, Math.min(dur, r.start)) : 0;
    const end = r && Number.isFinite(r.end) && r.end > start + 0.2 ? Math.min(dur, r.end) : dur;
    const clipLen = end > start ? end - start : dur;
    const seconds = Math.min(15, Math.max(2, clipLen));
    const chunks = [];
    // with the sound on, the video's sound goes into the recording too
    let sound = [];
    try {
      if (!video.muted && video.captureStream) sound = video.captureStream().getAudioTracks();
    } catch (e) {
      sound = [];
    }
    const pick = (types) => types.find((t) => MediaRecorder.isTypeSupported(t));
    let type = sound.length ? pick(['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus']) : null;
    if (!type) {
      sound = [];
      type = pick(['video/mp4;codecs=avc1.42E01E', 'video/webm;codecs=vp9', 'video/webm']);
    }
    if (!type) { notify('This device cannot record the card as a video.'); return; }
    const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...sound]);
    const recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8000000 });
    this.recorder = recorder;
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = async () => {
      window.clearInterval(timer);
      const cancelled = this.recorder !== recorder;
      if (this.recorder === recorder) this.recorder = null;
      if (button.isConnected) { button.disabled = false; button.setText(tx('Save video')); }
      if (cancelled || !chunks.length) return;
      const saved = await this.plugin.saveClip(new Blob(chunks, { type }), label, type.startsWith('video/mp4') ? 'mp4' : 'webm');
      if (saved) notify(`Saved: ${saved}`);
    };
    const started = Date.now();
    button.disabled = true;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil(seconds - (Date.now() - started) / 1000));
      if (button.isConnected) button.setText(`${tx('Recording…')} ${left}s`);
    }, 250);
    video.currentTime = start;
    // the numbers count up again from the start of the recording, as they do when the card opens
    if (this.render && this.render.replay) this.render.replay();
    recorder.start();
    window.setTimeout(() => { if (recorder.state !== 'inactive') recorder.stop(); }, seconds * 1000);
  }
}

/** The card and its buttons in a flex card dialog (the period card and the single-trade card share it): the
 *  design `chosen`, over a still picture, a playing video file or a playing YouTube video.
 *  `saveName` names saved files; `facts` are the single trade's figures. */
function mountFlexCard(modal, contentEl, { trades, title, label, mode, chosen, facts, saveName }) {
  const plugin = modal.plugin;
  modal.moving.stop();
  // what the card shows: the gold chip switches on and off (it is the same for every card and the member card)
  const parts = contentEl.createDiv({ cls: 'tvj-options tvj-card-parts' });
  parts.createSpan({ cls: 'tvj-muted', text: 'Show on the card' });
  const partChip = (text, on) => (isLiquid() ? vkToggle(parts, text, on, null) : parts.createEl('button', { text, cls: `tvj-chip ${on ? 'is-on' : ''}`, attr: { 'aria-pressed': String(on) } }));
  partChip('Gold chip', CARD_CHIP).addEventListener('click', async () => {
    CARD_CHIP = !CARD_CHIP;
    plugin.settings.cardShow = { ...(plugin.settings.cardShow || {}), chip: CARD_CHIP };
    await plugin.saveData(plugin.settings);
    plugin.refreshViews(); // the lobby's member card
    modal.render();
  });
  // the Copy desk design: account names and balances, each shown or hidden as **** (as a copy-trading screenshot does)
  if (chosen === 'copydesk') {
    for (const [key, text] of [['names', 'Account names'], ['balances', 'Balances']]) {
      partChip(text, COPY_SHOW[key]).addEventListener('click', async () => {
        COPY_SHOW = { ...COPY_SHOW, [key]: !COPY_SHOW[key] };
        plugin.settings.cardShow = { ...(plugin.settings.cardShow || {}), copyNames: COPY_SHOW.names, copyBalances: COPY_SHOW.balances };
        await plugin.saveData(plugin.settings);
        modal.render();
      });
    }
  }
  const rank = plugin.ownRank();
  const cardName = rank.ranked ? rank.tier : 'Member';
  const holder = plugin.settings.profileName;
  // Number animation and Text colour sit above the card; they are filled once the card's controls exist
  const lookBox = contentEl.createDiv();

  // The numbers count up when "Number animation" is on, and the "Your picture" design takes the colour picked
  // under "Text colour" ("Auto contrast" measures the background: a picture once, a video every half second).
  const settings = plugin.settings;
  const custom = chosen === 'custom';
  const animate = settings.cardAnimate !== false;
  const autoTone = custom && (settings.cardTextColor || 'auto') === 'auto';
  const upColor = custom ? cardUpColor(settings) : null;
  // the card opens on its final numbers: the count plays only on Replay, or when an export records it
  const st = { start: -Infinity, tone: 'normal', probedAt: -Infinity, picture: null, raf: 0 };
  const look = (now) => {
    const pic = st.picture;
    if (pic && autoTone && now - st.probedAt >= 500) {
      const moving = pic instanceof HTMLVideoElement;
      if (moving || st.probedAt === -Infinity) st.tone = cardBackgroundTone(pic, st.tone);
      st.probedAt = moving ? now : Infinity;
    }
    const t = (now - st.start) / 1000;
    // Keep the live canvas intact: the DOM-level privacy mask is reversible, even with animation off.
    return { progress: animate && t < COUNT_LENGTH ? countProgress(t) : null, tone: st.tone, upColor, maskMoney: !!plugin.settings.hideMoney };
  };

  // a YouTube background: the video plays in a frame and the card is laid over it, see-through. A frame's
  // picture cannot be read, so the still kept for copies is drawn apart, with the video's cover.
  // A TikTok video works the same way through TikTok's embed player; it is upright, so the card shows its middle.
  const youtube = custom && plugin.settings.cardYouTube;
  const tiktok = custom && !youtube && plugin.settings.cardTikTok;
  let canvas, still, painted, draw, stage = null, frame = null;
  if (youtube || tiktok) {
    stage = contentEl.createDiv({ cls: `tvj-flex-stage ${tiktok ? 'is-upright' : ''}` });
    const src = tiktok ? tiktokEmbed(tiktok) : youtubeEmbed({ video: youtube }, `autoplay=1&mute=1&loop=1&playlist=${youtube}&controls=0&playsinline=1&rel=0&enablejsapi=1&cc_load_policy=0&iv_load_policy=3`);
    frame = stage.createEl('iframe', { attr: { src, allow: 'autoplay; encrypted-media', referrerpolicy: 'strict-origin-when-cross-origin', tabindex: '-1', 'aria-hidden': 'true' } });
    if (!tiktok) noCaptions(frame);
    canvas = stage.createEl('canvas', { cls: 'tvj-flex-canvas tvj-flex-artwork' });
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    draw = (now) => drawFlexCard(canvas, trades, title, label, mode, 'custom', holder, SEE_THROUGH, facts, cardName, look(now));
    draw(performance.now());
    still = document.createElement('canvas');
    still.width = CARD_W;
    still.height = CARD_H;
    plugin.paintCard(still, trades, title, label, mode, chosen, facts, { upColor, maskMoney: !!plugin.settings.hideMoney });
    painted = Promise.resolve(null);
    contentEl.createEl('p', { cls: 'tvj-muted', text: tiktok ? 'Copy image and Save to vault take the card as it looks at that moment of the video. Export GIF records the card for as long as Settings → GIF and video length says.' : 'Copy image and Save to vault take the card as it looks at that moment of the video. A YouTube video cannot be saved as a moving card; upload a video file for that.' });
  } else {
    canvas = contentEl.createEl('canvas', { cls: 'tvj-flex-canvas tvj-flex-artwork' });
    canvas.width = CARD_W;
    canvas.height = CARD_H;
    still = canvas;
    draw = (now) => drawFlexCard(canvas, trades, title, label, mode, chosen, holder, st.picture, facts, custom ? cardName : undefined, look(now));
    painted = plugin.paintCard(canvas, trades, title, label, mode, chosen, facts, look(performance.now()));
  }
  // A static card has no animation frame to repaint when privacy is switched off. Keep its renderer on the
  // canvas so the eye toggle can restore the current card immediately.
  canvas.__tvjRedraw = () => draw(performance.now());

  // the card's look `t` seconds into a GIF drawn frame by frame: the numbers count from the start, and "Auto
  // contrast" measures a moving background every half second, as it does on screen
  const gif = { tone: 'normal', probed: -Infinity };
  const lookAt = (t, pic) => {
    if (t === 0) { gif.tone = st.tone; gif.probed = -Infinity; }
    if (pic && autoTone && t - gif.probed >= 0.5) {
      if (pic instanceof HTMLVideoElement || gif.probed === -Infinity) gif.tone = cardBackgroundTone(pic, gif.tone);
      gif.probed = t;
    }
    return { progress: animate && t < COUNT_LENGTH ? countProgress(t) : null, tone: gif.tone, upColor, maskMoney: !!plugin.settings.hideMoney };
  };

  // the count runs on its own loop; a video background also redraws the card on each of its frames
  if (modal.stopCount) modal.stopCount();
  const redraw = () => draw(performance.now());
  const tick = () => {
    st.raf = 0;
    if (!canvas.isConnected) return;
    redraw();
    if (animate && (performance.now() - st.start) / 1000 < COUNT_LENGTH) st.raf = window.requestAnimationFrame(tick);
  };
  const kick = () => { if (!st.raf) st.raf = window.requestAnimationFrame(tick); };
  modal.stopCount = () => { window.cancelAnimationFrame(st.raf); st.raf = 0; };
  // replay(): the numbers count up again (exports record it); finish(): straight to the final numbers (copies)
  const ctl = { replay() { st.start = performance.now(); kick(); }, finish() { st.start = -Infinity; redraw(); } };
  kick(); // one drawing, with the final numbers
  plugin.renderCardLookControls(lookBox, chosen, ctl, () => modal.keepScroll(() => modal.render()));

  const actions = contentEl.createDiv({ cls: 'tvj-options' });
  // The card as a picture, as it looks right now (with its final numbers). Over a YouTube video that is a capture
  // of the screen (the player's own picture cannot be read); where it cannot be captured, the video's cover stands in.
  // Anywhere else it is the card drawn again at twice its size, with its final numbers.
  const shot = async () => {
    ctl.finish();
    if (stage) return (await captureElement(stage)) || still;
    return sharpCard((sheet) => drawFlexCard(sheet, trades, title, label, mode, chosen, holder, st.picture, facts, custom ? cardName : undefined, { progress: null, tone: st.tone, upColor, maskMoney: !!plugin.settings.hideMoney }));
  };
  actions.createEl('button', { text: 'Copy image', cls: 'mod-cta' }).addEventListener('click', async () => copyCanvas(await shot(), 'Flex card copied to the clipboard.'));
  actions.createEl('button', { text: 'Save to vault' }).addEventListener('click', async () => {
    const picture = await shot();
    const file = await plugin.saveFlexCard(await pngOf(picture), saveName);
    if (file) notify(`Saved: ${file.path}`);
  });
  if (frame) {
    // each player takes its own kind of message
    const say = playerSay(frame, !!tiktok);
    if (tiktok) frame.addEventListener('load', () => setTimeout(() => say('mute'), 800)); // starts silent, like the others
    modal.moving.soundButton(actions, (on) => say(on ? 'unMute' : 'mute'));
    addClipButtons(plugin, actions, saveName, downloadOnSave(plugin, streamSource(stage, frame, say, !!tiktok), streamLink(tiktok ? `tiktok:${tiktok}` : youtube), null, () => modal.render()), ctl);
  }
  const finishCard = (picture) => {
    if (!canvas.isConnected || frame) return;
    if (picture) { st.picture = picture; redraw(); }
    if (picture instanceof HTMLVideoElement) {
      // a video file as the background: the card plays here, and can be saved as a short video
      modal.moving.start(canvas, picture, redraw, actions, saveName,
        { file: plugin.cardPictureFile(), overlay: (sheet, progress) => drawFlexCard(sheet, trades, title, label, mode, 'custom', holder, SEE_THROUGH, facts, cardName, { upColor, progress, maskMoney: !!plugin.settings.hideMoney }),
          counted: animate, replay: () => { if (animate) ctl.replay(); } });
      addClipButtons(plugin, actions, saveName, videoSource(canvas, picture, (sheet, t) => drawFlexCard(sheet, trades, title, label, mode, chosen, holder, picture, facts, custom ? cardName : undefined, lookAt(t, picture))), ctl);
    } else if (animate) {
      // a card that stands still but counts up: its count can be saved as a short video or a GIF
      addCountVideoButton(plugin, actions, saveName, canvas, ctl);
      addGifButton(plugin, actions, saveName, { canvas, render: (sheet, t) => drawFlexCard(sheet, trades, title, label, mode, chosen, holder, st.picture, facts, custom ? cardName : undefined, lookAt(t, st.picture)) }, ctl);
      addLocationButton(plugin, actions);
    }
  };
  // A design without your picture is drawn at once: its buttons go in now, with the rest of the dialog, so the
  // dialog opens at its final size instead of growing (and jumping up) a moment later. "Your picture" waits for it.
  if (custom) painted.then(finishCard);
  else finishCard(null);
  // the accent face may still be loading on the first card after Obsidian starts: draw once more when it is there
  if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(() => { if (canvas.isConnected) redraw(); });
}

/** The period of a picked range around `date` (YYYY-MM-DD): its day, its week (Monday to Sunday) or its month. */
function shareRange(date, unit) {
  if (unit === 'day') return `range:${date}:${date}`;
  const d = new Date(`${date}T12:00:00`);
  const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  if (unit === 'month') return `range:${iso(new Date(d.getFullYear(), d.getMonth(), 1))}:${iso(new Date(d.getFullYear(), d.getMonth() + 1, 0))}`;
  const from = new Date(d);
  from.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const to = new Date(from);
  to.setDate(from.getDate() + 6);
  return `range:${iso(from)}:${iso(to)}`;
}

class TradeCardModal extends ThemedModal {
  constructor(app, plugin, item) {
    super(app);
    this.plugin = plugin;
    this.item = item;
    this.mode = 'money';
    this.scope = 'trade';
    const t = item && item.trade;
    this.unit = 'day';
    this.accountScope = t && t.account ? `account:${t.account}` : 'all';
    this.date = (t && t.date) || isoDay(new Date());
    this.hideMoney = false;
    this.message = '';
    this.moving = new MovingCard(plugin);
  }

  onOpen() {
    this.modalEl.addClass('tvj-flex-modal');
    this.render();
  }

  render() {
    const { contentEl } = this;
    const t = this.item.trade;
    contentEl.empty();
    // two layouts: the card (designs, the ticket among them, pictures, counting numbers) or the chart (the price
    // around the trade, from Yahoo Finance, with the entry and exit on it)
    const settings = this.plugin.settings;
    if (settings.cardLayout === 'ticket') {
      // the ticket was a layout of its own before it became a card design
      settings.cardLayout = 'card';
      settings.cardSkin = settings.ticketTone === 'dark' ? 'ticket-dark' : 'ticket';
      this.plugin.saveData(settings);
    }
    const lq = isLiquid();
    const layout = lq || settings.cardLayout === 'chart' ? 'chart' : 'card';
    this.modalEl.toggleClass('tvj-trade-share-modal', layout === 'chart');
    const titleFor = (k) => (k === 'trade' ? 'Share trade' : (PERIOD_UNITS.find(([u]) => u === k) || PERIOD_UNITS[0])[2]);
    const headingEl = accentTitle(contentEl, 'h2', layout === 'chart' ? titleFor(this.scope) : 'Trade P&L card', undefined, 'first');
    if (lq) {
      // Liquid: Trade, Daily, Weekly, Monthly switch smoothly inside this same modal without closing/reopening
      let stage = null, periodCtl = null, scopeTabs = null;
      const drawStage = () => {
        if (this.stopCount) this.stopCount();
        this.moving.stop();
        this.vcLive = null;
        periodCtl = null;
        stage.empty();
        if (this.scope === 'trade') this.renderVisionTrade(stage, t);
        else {
          this.unit = this.scope;
          periodCtl = PeriodCardModal.prototype.mountVisionPeriod.call(this, stage, { headingEl, hideUnitTabs: true });
        }
      };
      scopeTabs = vkTabs(contentEl, [['trade', tx('Trade')], ['day', tx('Daily')], ['week', tx('Weekly')], ['month', tx('Monthly')]], this.scope, (key) => {
        const wasTrade = this.scope === 'trade';
        this.scope = key;
        if (scopeTabs && scopeTabs.vkSet) scopeTabs.vkSet(key);
        if (key !== 'trade' && !wasTrade && periodCtl) {
          this.unit = key;
          periodCtl.sync();
          return;
        }
        accentTitle(headingEl, null, titleFor(key), undefined, 'first');
        this.redraw(() => { drawStage(); stepIn(this); });
      }, { cls: 'vk-share-scopes' });
      stage = contentEl.createDiv({ cls: 'tvj-share-stage' });
      drawStage();
      return;
    }
    const layouts = contentEl.createDiv({ cls: 'tvj-tabs tvj-card-layouts', attr: { role: 'tablist' } });
    for (const [key, text] of [['card', 'Card'], ['chart', 'Chart']]) {
      withPill(layouts.createEl('button', { text, cls: `tvj-tab ${layout === key ? 'is-active' : ''}`, attr: { role: 'tab', 'aria-selected': String(layout === key) } }), layout === key).addEventListener('click', async () => {
        if (layout === key) return;
        settings.cardLayout = key;
        await this.plugin.saveData(settings);
        this.redraw(() => this.render());
      });
    }
    if (layout === 'chart') { this.renderChart(contentEl, t); return; }
    const controls = contentEl.createDiv({ cls: 'tvj-options' });
    const mode = controls.createEl('select', { cls: 'dropdown' });
    mode.createEl('option', { text: 'Show $', value: 'money' });
    mode.createEl('option', { text: 'Hide money, show R', value: 'r' });
    mode.value = this.mode;
    mode.addEventListener('change', () => { this.mode = mode.value; rerender(this); });
    if (this.mode === 'r' && rMultiple(t) === null) contentEl.createEl('p', { cls: 'tvj-muted', text: 'This trade has no stop, so it has no R: the card shows a dash.' });

    const chosen = this.plugin.renderSkinPicker(contentEl, this.plugin.ownRank(), () => rerender(this), { single: true });
    if ((CARD_SKINS.find((k) => k.key === chosen) || {}).layout === 'ticket' && !TICKET_FONTS_READY) ticketFonts().then(() => { if (contentEl.isConnected) rerender(this); });
    mountFlexCard(this, contentEl, { trades: [t], title: `${t.symbol} · ${tx(t.direction === 'short' ? 'Short' : 'Long')}`, label: `${t.date} · ${t.time}`, mode: this.mode, chosen, facts: tradeFacts(t), saveName: `${t.date} ${t.symbol} ${t.direction}` });
  }

  /** The chart: the trade on the price it was taken in, in the card design picked (your picture too). The price is
   *  asked of Yahoo Finance when this tab opens; the card is drawn at once and again when the price arrives. */
  renderChart(contentEl, t) {
    const plugin = this.plugin;
    this.moving.stop();
    if (this.stopCount) this.stopCount();
    const lq = isLiquid();
    const pickerHost = lq ? createDiv({ cls: 'tvj-share-backgrounds' }) : contentEl;
    const chosen = plugin.renderSkinPicker(pickerHost, plugin.ownRank(), () => rerender(this));
    const skin = CARD_SKINS.find((k) => k.key === chosen) || CARD_SKINS[0];
    // the card's format and the video's adjustments, kept for next time (Settings: chartLook)
    const saved = { size: 'tall', show: 'money', style: 'line', stats: 'plain', border: false, corners: 'rounded', zoom: 'tight', tf: 'auto', dim: 0.5, sound: 0.7, quality: 'standard', caption: '', ...(plugin.settings.chartLook || {}) };
    const [cw, ch] = chartSize(saved.size);
    const canvas = contentEl.createEl('canvas', { cls: `tvj-flex-canvas tvj-chart-canvas is-${saved.size}` });
    canvas.width = cw;
    canvas.height = ch;
    // the account's starting balance (for P&L as a %): its own, or its challenge's size
    const acct = (plugin.settings.accountInfo || {})[t.account] || {};
    const accountStart = Number(acct.start) || Number((acct.rules || {}).size) || 0;
    const look = { skin, picture: null, holder: plugin.settings.profileName, chart: null, look: saved, accountStart, shot: null };
    // your own screenshot of the trade: the first picture embedded in its note
    const file = this.item && this.item.file;
    if (file && plugin.app.vault.cachedRead) plugin.app.vault.cachedRead(file).then(async (text) => {
      const m = /!\[\[([^\]|#]+\.(?:png|jpe?g|webp|gif))/i.exec(text) || /!\[[^\]]*\]\(([^)]+\.(?:png|jpe?g|webp|gif))\)/i.exec(text);
      const pic = m && plugin.app.metadataCache.getFirstLinkpathDest(decodeURIComponent(m[1]), file.path);
      if (!pic) return;
      const url = URL.createObjectURL(new Blob([await plugin.app.vault.readBinary(pic)], { type: `image/${pic.extension === 'jpg' ? 'jpeg' : pic.extension}` }));
      const img = new Image();
      img.onload = () => { look.shot = img; if (canvas.isConnected) draw(); };
      img.src = url;
    }).catch(() => {});
    // the motion: the line draws itself and the result counts up (when the price arrives, on Replay, and in exports)
    const st = { start: -Infinity, raf: 0 };
    const draw = () => {
      if (canvas.isConnected || !contentEl.isConnected) drawChartCard(canvas, t, { ...look, progress: chartProgress((performance.now() - st.start) / 1000) });
    };
    const tick = () => {
      st.raf = 0;
      if (!canvas.isConnected) return;
      draw();
      if ((performance.now() - st.start) / 1000 < CHART_DRAW) st.raf = window.requestAnimationFrame(tick);
    };
    this.stopCount = () => { window.cancelAnimationFrame(st.raf); st.raf = 0; };
    const ctl = {
      replay() { st.start = performance.now(); if (!st.raf) st.raf = window.requestAnimationFrame(tick); },
      finish() { window.cancelAnimationFrame(st.raf); st.raf = 0; st.start = -Infinity; draw(); },
    };
    draw();
    const shareTools = contentEl.createDiv({ cls: 'tvj-share-tools' });
    const replayButton = shareTools.createEl('button', { cls: 'tvj-share-replay', text: `↻ ${tx('Replay')}` });
    replayButton.addEventListener('click', () => ctl.replay());
    const timeframeBar = contentEl.createDiv({ cls: 'tvj-share-timeframes', attr: { role: 'tablist', 'aria-label': tx('Timeframe') } });
    const shareTimeframes = [['1s', '1 sec'], ['1m', '1 min'], ['5m', '5 min'], ['15m', '15 min'], ['auto', 'Auto']];
    for (const [key, label] of shareTimeframes) {
      const b = timeframeBar.createEl('button', { cls: `tvj-share-timeframe${saved.tf === key ? ' is-active' : ''}`, text: tx(label), attr: { role: 'tab', 'aria-selected': String(saved.tf === key) } });
      b.addEventListener('click', async () => {
        if (saved.tf === key) { ctl.replay(); return; }
        saved.tf = key;
        for (let i = 0; i < timeframeBar.children.length; i++) {
          const active = shareTimeframes[i][0] === key;
          timeframeBar.children[i].toggleClass('is-active', active);
          timeframeBar.children[i].setAttribute('aria-selected', String(active));
        }
        plugin.settings.chartLook = { ...saved };
        await plugin.saveData(plugin.settings);
        fetchChart();
      });
    }
    canvas.before(shareTools);
    canvas.before(timeframeBar);
    const actions = contentEl.createDiv({ cls: 'tvj-options' });
    const saveName = `${t.date} ${t.symbol} ${t.direction} chart`;
    const sharp = () => { ctl.finish(); return sharpCard((sheet) => drawChartCard(sheet, t, look), cw, ch, saved.quality === '4k' ? 3840 / cw : SHARP_SCALE); };
    actions.createEl('button', { text: 'Copy image', cls: 'mod-cta' }).addEventListener('click', async () => copyCanvas(await sharp(), 'Chart card copied to the clipboard.'));
    actions.createEl('button', { text: 'Save to vault' }).addEventListener('click', async () => {
      const file = await plugin.saveFlexCard(await pngOf(await sharp()), saveName);
      if (file) notify(`Saved: ${file.path}`);
    });
    // the moving card: Replay here, a video recorded as it plays, a GIF drawn frame by frame
    const stillButtons = () => {
      addCountVideoButton(plugin, actions, saveName, canvas, ctl);
      addGifButton(plugin, actions, saveName, { canvas, w: cw, h: ch, render: (sheet, sec) => drawChartCard(sheet, t, { ...look, progress: chartProgress(sec) }) }, ctl);
      addLocationButton(plugin, actions);
    };
    // Format and Adjust, as tabs under the card
    const panel = contentEl.createDiv({ cls: 'tvj-chart-panel' });
    const tabs = isLiquid()
      ? vkTabs(panel, [['background', tx('Background')], ['adjust', tx('Adjust')], ['format', tx('Format')], ['text', tx('Text')]], '', (k) => show(k), { cls: 'vk-chart-tabs' })
      : panel.createDiv({ cls: 'tvj-chart-tabs', attr: { role: 'tablist' } });
    const body = panel.createDiv({ cls: 'tvj-chart-body' });
    const keep = async (patch, redraw) => {
      Object.assign(saved, patch);
      plugin.settings.chartLook = { ...saved };
      await plugin.saveData(plugin.settings);
      if (redraw === 'all') rerender(this);
      else if (redraw === 'chart') { show('format'); fetchChart(); } // another timeframe: the price asked again
      else draw();
    };
    const row = (label, options, key, redraw, parent = body) => {
      const r = parent.createDiv({ cls: 'tvj-chart-row' });
      r.createDiv({ cls: 'tvj-tf-label', text: tx(label) });
      const sw = vkSwitch(r, options.map(([value, text]) => [value, tx(text)]), saved[key], (value) => {
        if (saved[key] === value) return;
        sw.vkSet(value);
        keep({ [key]: value }, redraw);
      }, { aria: tx(label), cls: 'vk-chart-seg' });
    };
    const slider = (label, key, apply) => {
      const r = body.createDiv({ cls: 'tvj-chart-row' });
      r.createDiv({ cls: 'tvj-tf-label', text: tx(label) });
      const input = r.createEl('input', { type: 'range', attr: { min: '0', max: '100', step: '1', 'aria-label': tx(label) } });
      input.value = String(Math.round((Number(saved[key]) || 0) * 100));
      const out = r.createSpan({ cls: 'tvj-muted tvj-chart-pct', text: `${input.value}%` });
      input.addEventListener('input', () => { out.setText(`${input.value}%`); saved[key] = Number(input.value) / 100; if (apply) apply(saved[key]); draw(); });
      input.addEventListener('change', () => keep({ [key]: Number(input.value) / 100 }));
    };
    const show = (which) => {
      this.chartTab = which;
      if (tabs.vkTabs) vkTabsSet(tabs, which);
      else for (const b of tabs.children) b.toggleClass('is-active', b.dataset.tab === which);
      body.empty();
      if (which === 'format') {
        row('Show', [['money', '$'], ['pct', '%'], ['r', 'R'], ['hidden', 'Hidden']], 'show');
        row('Picture', [['line', 'Price line'], ['shot', 'My screenshot']], 'image');
        // the facts under the P&L: tap to show or hide each; they keep this order on the card. A wide card has
        // room for four, a tall one (portrait, square, 4:5) for six; past that the others wait, greyed
        const [fw, fh] = chartSize(saved.size);
        const limit = fw / fh < 1.3 ? 6 : 4;
        const ORDER = [['entry', 'Entry'], ['exit', 'Exit'], ['size', 'Size'], ['return', 'Return'], ['held', 'Held'], ['setup', 'Setup'], ['grade', 'Grade'], ['money', 'P&L']];
        const facts = body.createDiv({ cls: 'tvj-chart-row' });
        facts.createDiv({ cls: 'tvj-tf-label', text: tx('Facts') });
        const chips = facts.createDiv({ cls: 'tvj-tf-chips' });
        const chosen = (Array.isArray(saved.facts) && saved.facts.length ? saved.facts : ['entry', 'exit', 'size', 'return']).slice(0, limit);
        for (const [k, name] of ORDER) {
          const on = chosen.includes(k), full = !on && chosen.length >= limit;
          const fullTip = full ? tx('Full: hide one to show this') : '';
          const chip = isLiquid() ? vkToggle(chips, tx(name), on, null, { title: fullTip, cls: full ? 'is-off' : '' }) : chips.createEl('button', { cls: `tvj-chip${on ? ' is-on' : ''}${full ? ' is-off' : ''}`, text: tx(name), attr: { 'aria-pressed': String(on), title: fullTip } });
          if (full) chip.disabled = true;
          chip.addEventListener('click', () => {
            const next = ORDER.map(([x]) => x).filter((x) => (x === k ? !on : chosen.includes(x)));
            if (!next.length) return;
            keep({ facts: next }).then(() => show('format'));
          });
        }
        facts.createDiv({ cls: 'tvj-muted tvj-chart-pct', text: `${chosen.length} ${tx('of')} ${limit}` });
        row('Style', [['line', 'Line on top'], ['pnl', 'P&L only']], 'style');
        row('Quality', [['standard', 'Standard'], ['4k', '4K']], 'quality');
        const advanced = body.createEl('details', { cls: 'tvj-chart-advanced' });
        advanced.createEl('summary', { text: tx('More chart options') });
        const extra = advanced.createDiv({ cls: 'tvj-chart-advanced-body' });
        row('Timeframe', [['focus', 'Focus'], ['5s', '5 sec'], ['15s', '15 sec'], ['60m', '1 hour']], 'tf', 'chart', extra);
        row('Size', Object.entries(CHART_SIZES).map(([k, [, , name]]) => [k, name]), 'size', 'all', extra);
        row('Stats', [['boxed', 'Boxed'], ['plain', 'Plain']], 'stats', undefined, extra);
        row('P&L', [[true, 'Border'], [false, 'No border']], 'border', undefined, extra);
        row('Corners', [['rounded', 'Rounded'], ['straight', 'Straight']], 'corners', undefined, extra);
        if (saved.tf === 'auto') row('Line', [['tight', 'Around the trade'], ['wide', 'Wider']], 'zoom', undefined, extra);
        if (CHART_SECONDS[saved.tf] && !plugin.settings.databentoKey) {
          const note = extra.createDiv({ cls: 'tvj-chart-note' });
          note.createSpan({ cls: 'tvj-muted', text: tx('Second charts need an API key.') });
        }
      } else if (which === 'background') {
        body.appendChild(pickerHost);
      } else if (which === 'text') {
        // a line of your own on the card, at the bottom left
        const r = body.createDiv({ cls: 'tvj-chart-row tvj-share-caption' });
        r.createDiv({ cls: 'tvj-tf-label', text: tx('Caption') });
        const input = r.createEl('input', { type: 'text', attr: { maxlength: '80', placeholder: tx('Say something about this trade'), 'aria-label': tx('Caption') } });
        input.value = saved.caption || '';
        const count = r.createSpan({ cls: 'tvj-muted tvj-chart-pct', text: `${input.value.length}/80` });
        input.addEventListener('input', () => { count.setText(`${input.value.length}/80`); saved.caption = input.value; draw(); });
        input.addEventListener('change', () => keep({ caption: input.value }));
      } else {
        const video = look.picture instanceof HTMLVideoElement ? look.picture : null;
        if (!look.picture) {
          const note = body.createDiv({ cls: 'tvj-chart-note' });
          note.createSpan({ cls: 'tvj-muted', text: tx('Choose Your picture to adjust it.') });
        }
        else {
          slider('Dim', 'dim');
          if (video) slider('Sound', 'sound', (v) => { video.muted = v <= 0; video.volume = Math.max(0, Math.min(1, v)); });
        }
      }
    };
    const chartTabs = [...(lq ? [['background', 'Background']] : []), ['adjust', 'Adjust'], ['format', 'Format'], ['text', 'Text']];
    if (tabs.vkTabs) for (const [key, b] of tabs.vkTabs) b.dataset.tab = key;
    else for (const [key, text] of chartTabs) {
      const b = tabs.createEl('button', { cls: 'tvj-tab', text: tx(text), attr: { role: 'tab' } });
      b.dataset.tab = key;
      b.addEventListener('click', () => show(key));
    }
    show(chartTabs.some(([k]) => k === this.chartTab) ? this.chartTab : lq ? 'background' : 'format');
    if (!skin.custom) stillButtons();
    else plugin.cardPicture().then((picture) => {
      if (!canvas.isConnected) return;
      look.picture = picture || null;
      if (picture instanceof HTMLVideoElement) { picture.muted = !(saved.sound > 0); picture.volume = Math.max(0, Math.min(1, saved.sound)); }
      draw();
      if (this.chartTab === 'adjust') show('adjust');
      if (!(picture instanceof HTMLVideoElement)) { stillButtons(); return; }
      // your video as the background: it plays under the chart. Save video lays the card over the video file itself
      // (its full size and sound, with ffmpeg) or records it playing; Export GIF draws it frame by frame over the video
      this.moving.start(canvas, picture, draw, actions, saveName, {
        file: plugin.cardPictureFile(),
        overlay: (sheet, counts, sec) => drawChartCard(sheet, t, { ...look, picture: SEE_THROUGH, progress: sec === null ? 1 : chartProgress(sec) }),
        counted: CHART_DRAW,
        size: () => chartSize(saved.size),
        replay: () => ctl.replay(),
      });
      // the GIF keeps the card's own shape (a tall size stays tall)
      const clip = videoSource(canvas, picture, (sheet, sec) => drawChartCard(sheet, t, { ...look, picture, progress: chartProgress(sec) }));
      Object.defineProperties(clip, { w: { get: () => chartSize(saved.size)[0] }, h: { get: () => chartSize(saved.size)[1] } });
      addClipButtons(plugin, actions, saveName, clip, ctl);
    });
    function fetchChart() {
      if (t.pnlOnly) return;
      look.chart = null;
      draw();
      const tf = saved.tf;
      tradeChart(t, tf, plugin.settings.databentoKey || '').then((chart) => {
        if (saved.tf !== tf) return; // another timeframe was picked meanwhile
        look.chart = chart;
        if (plugin.settings.cardAnimate !== false && chart.points.length > 1) ctl.replay();
        else draw();
      });
    }
    fetchChart();
    if (document.fonts && document.fonts.status !== 'loaded') document.fonts.ready.then(draw);
  }

  onClose() {
    this.moving.stop();
    this.contentEl.empty();
  }
}

class FlexCardModal extends ThemedModal {
  constructor(app, plugin, scope, period) {
    super(app);
    this.plugin = plugin;
    this.accountScope = scope || homeScope(plugin);
    this.period = period || 'all';
    this.mode = 'money';
    this.moving = new MovingCard(plugin);
  }

  onOpen() {
    this.modalEl.addClass('tvj-flex-modal');
    this.render();
  }

  render() {
    this.keepScroll(() => this.draw());
  }

  draw() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Flex card', undefined, 'first');
    const all = this.plugin.getTrades().map((x) => x.trade);
    const groups = parseGroups(this.plugin.settings.groups);
    const controls = contentEl.createDiv({ cls: 'tvj-options' });
    this.plugin.scopeSelect(controls, all, groups, this.accountScope, (v) => { this.accountScope = v; this.render(); }, { every: true });
    this.plugin.periodSelect(controls, all, this.period, (v) => { this.period = v; this.render(); });
    const mode = controls.createEl('select', { cls: 'dropdown' });
    mode.createEl('option', { text: 'Show $', value: 'money' });
    mode.createEl('option', { text: 'Hide money, show R', value: 'r' });
    mode.value = this.mode;
    mode.addEventListener('change', () => { this.mode = mode.value; rerender(this); });

    const trades = filterScope(filterPeriod(all, this.period), this.accountScope, groups);
    const title = scopeLabel(this.accountScope);
    // card designs: the ones your rank has opened can be picked, the rest show the rank they need
    const chosen = this.plugin.renderSkinPicker(contentEl, this.plugin.ownRank(), () => rerender(this));
    mountFlexCard(this, contentEl, { trades, title, label: periodLabel(this.period, trades), mode: this.mode, chosen, saveName: title });
    if (!trades.length) contentEl.createEl('p', { text: 'No trades in this account and period.' });
  }

  onClose() {
    this.moving.stop();
    this.contentEl.empty();
  }
}

class DashboardView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.accountScope = homeScope(plugin);
    this.period = 'all';
    const pendingTab = plugin.pendingDashboardTab;
    this.tab = pendingTab ? pendingTab.tab : 'overview';
    if (pendingTab && plugin.pendingDashboardTab === pendingTab) plugin.pendingDashboardTab = null;
    this.calMonth = null; // null = the latest month that has trades
    this.simTrades = 250;
    this.simLimit = '2000';
    this.filter = emptyJournalFilter(); // the Journal's filter sheet: every tab but Accounts follows it
    this.showFilters = false;
  }
  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return tx(isLiquid() && (this.tab === 'analytics' || this.tab === 'simulation') ? 'Analytics' : isLiquid() && this.tab === 'calendar' ? 'Calendar' : 'Dashboard'); }
  getIcon() { return 'layout-dashboard'; }

  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    this.render();
    this.plugin.watchData(this, () => this.render());
  }

  render() {
    this.drawnTab = this.tab; // openDashboardTab does not draw a tab twice
    const root = this.contentEl;
    root.empty();
    root.addClass('tvj-dashboard');
    const allItems = this.plugin.getTrades();
    const allTrades = allItems.map((x) => x.trade);
    const groups = parseGroups(this.plugin.settings.groups);
    const picked = new Set(filterScope(filterPeriod(allTrades, this.period), this.accountScope, groups));
    const unfiltered = allItems.filter((x) => picked.has(x.trade));
    const kept = new Set(filterJournal(unfiltered.map((x) => x.trade), this.filter));
    const items = unfiltered.filter((x) => kept.has(x.trade));
    const trades = items.map((x) => x.trade);
    const pending = unfiltered.filter((x) => !x.trade.reviewed);

    // sticky header: where you are, where you can go, and the main actions
    const head = root.createDiv({ cls: 'tvj-head' });
    const lq = isLiquid();
    if (lq && document.body.classList.contains('tvj-lq-frame')) this.plugin.liquidDock(true); // the dock's review count follows the trades
    if (this.tab === 'analytics' && !lq) this.tab = 'overview';
    if (lq && this.tab === 'accounts') this.tab = 'overview'; // Liquid keeps accounts on their own page
    if (this.leaf && this.leaf.updateHeader) this.leaf.updateHeader(); // the tab title follows Dashboard / Analytics / Calendar
    if (this.titleEl && this.titleEl.setText) this.titleEl.setText(this.getDisplayText()); // the phone's top bar shows the view's own title, which updateHeader leaves alone
    this.plugin.renderNav(head, this.tab === 'analytics' || (lq && this.tab === 'simulation') ? 'analytics' : VIEW_TYPE);
    // Liquid's home is its own page: a P&L hero, three numbers, the curve, the week and a score shape
    root.toggleClass('tvj-lq-home', lq && this.tab === 'overview');
    if (lq && this.tab === 'overview') { this.renderLiquidHome(root, allItems, groups); return; }
    root.toggleClass('tvj-lq-page', lq && ['analytics', 'calendar', 'simulation'].includes(this.tab));
    if (lq && this.tab === 'simulation') { this.renderLiquidSimulation(root, allItems, groups); return; }
    if (lq && this.tab === 'analytics') { this.renderLiquidAnalytics(root, allItems, groups); return; }
    if (lq && this.tab === 'calendar') { this.renderLiquidCalendar(root, allItems, groups); return; }
    const actions = head.createDiv({ cls: 'tvj-options' });
    newTradeButton(actions, this.app, this.plugin);
    actions.createEl('button', { text: pending.length ? `Review (${pending.length})` : 'Review' }).addEventListener('click', () => new PendingTradeSuggest(this.app, this.plugin).open());
    if (!lq) actions.createEl('button', { text: 'Flex card' }).addEventListener('click', () => new FlexCardModal(this.app, this.plugin, this.accountScope, this.period).open());
    // the trades shown, as a 3D landscape of when they pay and when they cost
    if (!lq) actions.createEl('button', { text: '3D landscape' }).addEventListener('click', () => new LandscapeModal(this.app, this.plugin, trades, scopeLabel(this.accountScope)).open());

    if (!allItems.length) {
      const empty = root.createDiv({ cls: 'tvj-card tvj-empty' });
      accentTitle(empty, 'h3', 'No trades yet', undefined, 'last');
      empty.createEl('p', { cls: 'tvj-muted', text: `Write your first trade with "New trade", or unpack a TrueVision web export into "${this.plugin.settings.folder}".` });
      empty.createEl('button', { text: '+ Account' }).addEventListener('click', () => new AddAccountModal(this.app, this.plugin).open());
      return;
    }

    const filters = root.createDiv({ cls: 'tvj-filters' });
    this.plugin.scopeSelect(filters, allTrades, groups, this.accountScope, (v) => { this.accountScope = v; this.render(); }, { onAdd: (name) => { this.accountScope = `account:${name}`; this.render(); } });
    this.plugin.renameAccountButton(filters, this.accountScope, (name) => { this.accountScope = `account:${name}`; this.render(); });
    this.plugin.periodSelect(filters, allTrades, this.period, (v) => { this.period = v; this.render(); });
    if (this.tab !== 'accounts') {
      const n = journalFilterCount(this.filter);
      const toggle = filters.createEl('button', { cls: `tvj-filter-toggle${n ? ' is-on' : ''}`, text: n ? `${tx('Filters')} · ${n}` : tx('Filters'), attr: { 'aria-expanded': String(this.showFilters) } });
      toggle.addEventListener('click', () => { this.showFilters = !this.showFilters; rerender(this); });
      if (n) filters.createSpan({ cls: 'tvj-muted', text: `${trades.length} of ${unfiltered.length} trades` });
      // the sheet counts as you choose; the tabs redraw when it closes
      if (this.showFilters) {
        const pool = unfiltered.map((x) => x.trade);
        renderTradeFilters(this, root, pool, () => {
          const shown = filterJournal(pool, this.filter).length;
          if (this.filterResultButton && this.filterResultButton.isConnected) this.filterResultButton.setText(`${tx('Show')} ${shown} ${tx(shown === 1 ? 'trade' : 'trades')}`);
        });
      }
    }

    // Liquid's Analytics is reached from the top bar, so it has no tab strip of its own
    const tabs = lq && this.tab === 'analytics' ? createDiv() : root.createDiv({ cls: 'tvj-tabs' });
    for (const [id, label] of [['overview', 'Overview'], ['calendar', 'Calendar'], ['accounts', 'Accounts'], ['simulation', 'Simulation']]) {
      withPill(tabs.createEl('button', { text: label, cls: `tvj-tab ${this.tab === id ? 'is-active' : ''}` }), this.tab === id).addEventListener('click', () => { if (this.tab !== id) smoothly(() => { this.tab = id; this.render(); }, 'tab'); });
    }

    const card = (title, sub) => {
      const el = root.createDiv({ cls: 'tvj-card' });
      if (title) {
        const h = el.createDiv({ cls: 'tvj-card-head' });
        h.createDiv({ cls: 'tvj-card-title', text: title });
        if (sub) h.createDiv({ cls: 'tvj-muted', text: sub });
      }
      return el;
    };
    const scopeTitle = scopeLabel(this.accountScope);

    if (this.tab === 'calendar') {
      // the calendar pages through months itself, so it uses the account/group filter but not the period
      this.renderCalendar(card(), filterJournal(filterScope(allTrades, this.accountScope, groups), this.filter));
      return;
    }
    if (this.tab === 'accounts') {
      this.renderBreakdown(card(), allTrades, groups);
      return;
    }
    if (this.tab === 'simulation') {
      this.renderSimulation(card(), trades);
      return;
    }

    if (!trades.length) {
      card().createEl('p', { cls: 'tvj-muted', text: unfiltered.length ? 'No trades match these filters.' : `No trades for ${scopeTitle} in this period.` });
      return;
    }

    // hero: the one number that matters, with the equity curve behind it
    const s = computeStats(trades);
    const hero = this.tab === 'analytics' ? createDiv({ cls: 'tvj-card tvj-hero tvj-poster' }) : root.createDiv({ cls: 'tvj-card tvj-hero tvj-poster' });
    const left = hero.createDiv({ cls: 'tvj-hero-main' });
    left.createDiv({ cls: 'tvj-eyebrow', text: 'Net P&L' });
    withCents(left.createDiv({ cls: `tvj-hero-value ${s.net < 0 ? 'tvj-neg' : 'tvj-pos'}` }), s.net, 'dashboard-net');
    // the scope is named by the account pill right above; the card keeps to the number and its span
    left.createDiv({ cls: 'tvj-muted', text: `${periodLabel(this.period, trades)} · ${s.trades} trades (${s.wins}W / ${s.losses}L) · ${money(Math.round(s.expectancy))} per trade` });
    this.renderEquity(hero.createDiv({ cls: 'tvj-hero-chart' }), trades, s.net < 0);

    // sections, each under a small label with a quiet link on the right when there is somewhere to go
    const section = (title, link, go) => {
      const h = root.createDiv({ cls: 'tvj-section-head' });
      h.createDiv({ cls: 'tvj-section-title', text: title });
      if (link) h.createEl('button', { cls: 'tvj-link tvj-section-link', text: link }).addEventListener('click', go);
    };
    section('Performance', 'By account →', () => smoothly(() => { this.tab = 'accounts'; this.render(); }, 'tab'));
    const tiles = root.createDiv({ cls: 'tvj-tiles' });
    const tile = (label, value, sub, cls, bar) => {
      const el = tiles.createDiv({ cls: 'tvj-tile' });
      el.createDiv({ cls: 'tvj-tile-label', text: label });
      fitValue(el.createDiv({ cls: `tvj-tile-value ${cls || ''}`, text: value }));
      if (bar !== undefined) el.createDiv({ cls: 'tvj-meter' }).createDiv({ cls: 'tvj-meter-fill' }).style.width = `${Math.max(0, Math.min(100, bar))}%`;
      if (sub) el.createDiv({ cls: 'tvj-tile-sub', text: sub });
    };
    tile('Win rate', `${s.winRate.toFixed(1)}%`, `${s.wins} wins · ${s.losses} losses`, '', s.winRate);
    const proc = processStats(trades);
    tile('Process', proc.score === null ? '—' : `${Math.round(proc.score)}%`, proc.reviewed ? (LANG === 'vi' ? `${proc.clean} / ${proc.reviewed} lệnh đã review không có lỗi` : `${proc.clean} of ${proc.reviewed} reviewed trades with no mistake`) : 'review trades to see it', proc.score !== null && proc.score < 50 ? 'tvj-warn' : '', proc.score === null ? undefined : proc.score);
    tile('Profit factor', s.profitFactor === null ? '—' : s.profitFactor.toFixed(2), 'gross win ÷ gross loss');
    tile('Avg RR', s.rr === null ? '—' : s.rr.toFixed(2), s.rrAccounts > 1 ? `average of ${s.rrAccounts} accounts` : 'average win ÷ average loss');
    tile('Max drawdown', money(-Math.round(s.maxDrawdown)), 'from an equity peak', s.maxDrawdown ? 'tvj-neg' : '');
    tile('Pending review', String(pending.length), pending.length ? 'trades not reviewed yet' : 'all reviewed', pending.length ? 'tvj-warn' : '');

    const bars = (el, rows, filterOf) => {
      const max = Math.max(1, ...rows.map((r) => Math.abs(r.net)));
      for (const r of rows) {
        const line = el.createDiv({ cls: 'tvj-bar-row' });
        if (filterOf) this.linkToJournal(line, filterOf(r.name), r.name);
        const name = line.createDiv({ cls: 'tvj-bar-name' });
        name.createDiv({ text: r.name });
        name.createDiv({ cls: 'tvj-tile-sub', text: `${r.trades} trades · ${r.winRate.toFixed(0)}% win` });
        line.createDiv({ cls: 'tvj-bar-track' }).createDiv({ cls: `tvj-bar-fill ${r.net < 0 ? 'is-neg' : ''}` }).style.width = `${(Math.abs(r.net) / max) * 100}%`;
        line.createDiv({ cls: `tvj-bar-value ${r.net < 0 ? 'tvj-neg' : 'tvj-pos'}`, text: money(Math.round(r.net)) });
      }
    };
    const group = (key) => {
      const m = new Map();
      for (const t of trades) for (const k of [].concat(key(t))) { const list = m.get(k); if (list) list.push(t); else m.set(k, [t]); } // a trade with two setups counts in both
      return [...m].map(([name, ts]) => ({ name, ...computeStats(ts) }));
    };
    if (this.tab !== 'analytics') {
      section('P&L over time', 'Calendar →', () => smoothly(() => { this.tab = 'calendar'; this.render(); }, 'tab'));
      this.renderDailyCharts(root, trades);
    }
    // Liquid's dashboard keeps to the P&L, the tiles, the days and the latest trades; the rest is on Analytics
    if (lq && this.tab !== 'analytics') { this.renderRecent(card, items, trades.length); return; }
    section('Holding time');
    this.renderDurationCharts(root, trades);
    section('Breakdown');

    const two = root.createDiv({ cls: 'tvj-grid-2' });
    const setupCard = two.createDiv({ cls: 'tvj-card' });
    setupCard.createDiv({ cls: 'tvj-card-title', text: 'By setup' });
    bars(setupCard, group((t) => ((t.setups || []).length ? t.setups : ['No setup'])).sort((a, b) => b.net - a.net), (name) => ({ setup: name === 'No setup' ? '-' : name }));
    const dayCard = two.createDiv({ cls: 'tvj-card' });
    dayCard.createDiv({ cls: 'tvj-card-title', text: 'By weekday' });
    const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    bars(dayCard, group((t) => DAYS[new Date(`${t.date}T12:00:00`).getDay()]).sort((a, b) => DAYS.indexOf(a.name) - DAYS.indexOf(b.name)), (name) => ({ weekday: name }));
    // the cost of each mistake: what the trades tagged with it made, worst first
    const byMistake = group((t) => t.mistakes || []).sort((a, b) => a.net - b.net);
    if (byMistake.length) {
      const mc = root.createDiv({ cls: 'tvj-card' });
      mc.createDiv({ cls: 'tvj-card-title', text: 'Cost of mistakes' });
      mc.createEl('p', { cls: 'tvj-muted', text: LANG === 'vi' ? `Lệnh không lỗi: ${signedMoney(Math.round(proc.cleanNet))} · lệnh có lỗi: ${signedMoney(Math.round(proc.mistakeNet))}` : `Trades with no mistake: ${signedMoney(Math.round(proc.cleanNet))} · with a mistake: ${signedMoney(Math.round(proc.mistakeNet))}` });
      bars(mc, byMistake, (name) => ({ mistake: name }));
    }

    if (!lq) this.renderRecent(card, items, trades.length);
  }

  renderRecent(card, items, count) {
    const recent = card('Recent trades', `${count} in total`);
    const list = recent.createDiv({ cls: 'tvj-list' });
    for (const x of [...items].sort((a, b) => byTime(b.trade, a.trade)).slice(0, 8)) {
      const t = x.trade;
      const row = list.createDiv({ cls: 'tvj-row' });
      const info = row.createSpan();
      info.createSpan({ cls: `tvj-side ${t.direction === 'long' ? 'is-long' : 'is-short'}`, text: t.direction });
      info.createSpan({ cls: 'tvj-spec', text: ` ${specLine(t, rMultiple(t), '')}` });
      info.createSpan({ cls: 'tvj-spec-when', text: ` · ${t.date} ${t.time}${(t.setups || []).length ? ` · ${t.setups.join(', ')}` : ''}` });
      const right = row.createSpan();
      right.createSpan({ text: money(netPnl(t)), cls: netPnl(t) < 0 ? 'tvj-neg' : 'tvj-pos' });
      if (!t.reviewed) {
        right.createEl('button', { text: 'Review' }).addEventListener('click', (e) => {
          e.stopPropagation();
          new ReviewModal(this.app, this.plugin, x).open();
        });
      }
      row.addEventListener('click', () => this.plugin.openInSide(x.file));
    }
    recent.createEl('button', { text: 'Open the full journal', cls: 'tvj-link' }).addEventListener('click', () => this.plugin.openView(JOURNAL_VIEW_TYPE));
  }

  renderCalendar(root, trades) {
    const days = dailyResults(trades);
    const latest = [...days.keys()].sort().pop();
    const month = this.calMonth || (latest ? latest.slice(0, 7) : isoDay(new Date()).slice(0, 7));
    const inMonth = [...days].filter(([d]) => d.startsWith(month));
    const total = sum(inMonth.map(([, d]) => d.pnl));
    const biggest = Math.max(1, ...inMonth.map(([, d]) => Math.abs(d.pnl)));
    const short = (n) => `${n < 0 ? '−' : '+'}$${Math.abs(n) >= 10000 ? `${(Math.abs(n) / 1000).toFixed(1)}K` : Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
    // a phone's day is too narrow for "+$6,027": the cell also carries "+6.0K", shown instead in a narrow pane
    const tight = (n) => { const a = Math.abs(n); return `${n < 0 ? '−' : '+'}${a >= 999.5 ? `${(a / 1000).toFixed(a >= 9950 ? 0 : 1)}K` : Math.round(a)}`; };
    const pnlLine = (cell, n) => {
      const el = cell.createDiv({ cls: `tvj-cal-pnl ${n < 0 ? 'tvj-neg' : 'tvj-pos'}` });
      el.createSpan({ cls: 'tvj-cal-wide', text: short(n) });
      fitValue(el.createSpan({ cls: 'tvj-cal-tight', text: tight(n) }));
    };

    const head = root.createDiv({ cls: 'tvj-cal-head' });
    head.createDiv({ cls: 'tvj-card-title', text: `P&L calendar · ${month}` });
    const nav = head.createDiv({ cls: 'tvj-options' });
    nav.createSpan({ cls: `tvj-muted ${total < 0 ? 'tvj-neg' : 'tvj-pos'}`, text: `${money(total)} · ${inMonth.length} trading days · ${inMonth.filter(([, d]) => d.pnl > 0).length} green` });
    nav.createEl('button', { text: '‹', attr: { 'aria-label': 'Previous month' } }).addEventListener('click', () => { this.calMonth = shiftMonth(month, -1); rerender(this); });
    nav.createEl('button', { text: '›', attr: { 'aria-label': 'Next month' } }).addEventListener('click', () => { this.calMonth = shiftMonth(month, 1); rerender(this); });

    const grid = root.createDiv({ cls: 'tvj-cal' });
    const written = this.plugin.dayReviewDates(this.accountScope);
    for (const d of ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Week']) grid.createDiv({ cls: 'tvj-cal-dow', text: d });
    monthGrid(month).forEach((week, w) => {
      let weekPnl = 0, weekTrades = 0;
      for (const d of week) {
        const r = d ? days.get(d) : null;
        const cell = grid.createDiv({ cls: `tvj-cal-day ${d ? '' : 'is-out'}` });
        if (d) {
          cell.createDiv({ cls: 'tvj-cal-num', text: String(Number(d.slice(8))) });
          if (written.has(d)) cell.createDiv({ cls: 'tvj-cal-note', text: '✎', attr: { 'aria-label': 'Day reviewed' } });
          cell.addClass('tvj-pick');
          cell.setAttribute('title', tx('Open the day review'));
          cell.addEventListener('click', () => new DayReviewModal(this.app, this.plugin, d, this.accountScope).open());
        }
        if (r) {
          weekPnl += r.pnl;
          weekTrades += r.trades;
          cell.addClass(r.pnl < 0 ? 'is-down' : 'is-up');
          cell.style.setProperty('--tvj-heat', (0.14 + 0.34 * (Math.abs(r.pnl) / biggest)).toFixed(2));
          pnlLine(cell, r.pnl);
          cell.createDiv({ cls: 'tvj-cal-count', text: `${r.trades} trade${r.trades > 1 ? 's' : ''}` });
        }
      }
      const cell = grid.createDiv({ cls: 'tvj-cal-day is-week' });
      cell.createDiv({ cls: 'tvj-cal-num', text: `W${w + 1}` });
      if (weekTrades) {
        pnlLine(cell, weekPnl);
        cell.createDiv({ cls: 'tvj-cal-count', text: `${weekTrades} trade${weekTrades > 1 ? 's' : ''}` });
      }
    });
  }

  renderSimulation(root, trades) {
    const head = root.createDiv({ cls: 'tvj-cal-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'Long-term simulation' });
    const controls = head.createDiv({ cls: 'tvj-options' });
    const horizon = controls.createEl('select', { cls: 'dropdown' });
    for (const n of [100, 250, 500, 1000]) horizon.createEl('option', { text: `${n} trades`, value: String(n) });
    horizon.value = String(this.simTrades);
    horizon.addEventListener('change', () => { this.simTrades = Number(horizon.value); rerender(this); });
    controls.createSpan({ cls: 'tvj-muted', text: 'Drawdown limit $' });
    const limit = controls.createEl('input', { type: 'text', cls: 'tvj-sim-limit', value: this.simLimit });
    limit.addEventListener('change', () => { this.simLimit = limit.value; rerender(this); });

    const ddLimit = Number(this.simLimit) > 0 ? Number(this.simLimit) : null;
    // the same trades and settings give the same runs (the seed is fixed): a redraw keeps the last simulation
    const pnls = trades.map(netPnl), simKey = `${this.simTrades}|${ddLimit}|${pnls.join(',')}`;
    if (!this.simKept || this.simKept.key !== simKey) this.simKept = { key: simKey, result: simulate(pnls, this.simTrades, ddLimit) };
    const p = this.simKept.result;
    if (!p) {
      root.createEl('p', { cls: 'tvj-muted', text: 'At least 5 trades in the selected account and period are needed for a simulation.' });
      return;
    }
    const tiles = root.createDiv({ cls: 'tvj-tiles' });
    const tile = (label, value, cls) => {
      const el = tiles.createDiv({ cls: 'tvj-tile' });
      el.createDiv({ cls: 'tvj-tile-label', text: label });
      el.createDiv({ cls: `tvj-sim-value ${cls || ''}`, text: value });
    };
    tile('Typical result (median)', money(Math.round(p.final.p50)), p.final.p50 < 0 ? 'tvj-neg' : 'tvj-pos');
    tile('Bad → good case (10%–90%)', `${money(Math.round(p.final.p10))} → ${money(Math.round(p.final.p90))}`);
    tile('Chance of profit', `${p.probProfit.toFixed(0)}%`);
    tile('Typical max drawdown', money(-Math.round(p.ddMedian)), 'tvj-neg');
    tile('1 run in 10 is worse than', money(-Math.round(p.ddP90)), 'tvj-neg');
    tile('Chance of hitting the limit', p.ruinProb === null ? '—' : `${p.ruinProb.toFixed(0)}%`);

    const W = 640, H = 220, padL = 8, padR = 8, padT = 10, padB = 10;
    const lo = Math.min(0, ...p.points.map((q) => q.p10));
    const hi = Math.max(0, ...p.points.map((q) => q.p90));
    const span = hi - lo || 1;
    const x = (n) => padL + (n / this.simTrades) * (W - padL - padR);
    const y = (v) => padT + ((hi - v) / span) * (H - padT - padB);
    const line = (k) => p.points.map((q) => `${x(q.n).toFixed(1)},${y(q[k]).toFixed(1)}`);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('class', 'tvj-equity');
    const add = (tag, attrs) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      svg.appendChild(el);
    };
    add('line', { x1: padL, x2: W - padR, y1: y(0), y2: y(0), class: 'tvj-equity-zero' });
    add('polygon', { points: [...line('p90'), ...line('p10').reverse()].join(' '), class: 'tvj-sim-band' });
    add('polyline', { points: line('p50').join(' '), class: 'tvj-equity-line' });
    root.appendChild(svg);
    root.createEl('p', {
      cls: 'tvj-muted',
      text: `Shaded area = 10%–90% of ${p.runs.toLocaleString('en-US')} runs over ${this.simTrades} trades; the line is the median. Each run draws results at random from the ${trades.length} selected trades. It assumes future trades look like past ones and are independent — with few trades it is unreliable, and it is not a forecast.`,
    });
  }

  /** Per-account and per-group results for the selected period; a row click focuses the dashboard on it. */
  renderBreakdown(root, allTrades, groups) {
    const inPeriod = filterPeriod(allTrades, this.period);
    const accounts = this.plugin.allAccounts(inPeriod);
    const settings = this.plugin.settings;
    const table = (title, first, rows, total) => {
      root.createDiv({ cls: 'tvj-card-title', text: title });
      const el = root.createEl('table', { cls: 'tvj-table tvj-table-gap' });
      const hr = el.createEl('thead').createEl('tr');
      for (const [h, cls] of [[first, ''], ['Trades', ''], ['Win rate', ''], ['PF', 'tvj-col-opt'], ['RR', 'tvj-col-opt'], ['Max DD', 'tvj-col-opt'], ['Net P&L', ''], ['Payouts', 'tvj-col-opt'], ['Balance', '']]) hr.createEl('th', { text: h, cls });
      const body = el.createEl('tbody');
      const line = (name, ts, scope, cls) => {
        const g = computeStats(ts);
        const tr = body.createEl('tr', { cls: `tvj-pick ${this.accountScope === scope ? 'is-active' : ''} ${cls || ''}` });
        const nameCell = tr.createEl('td', { text: name });
        const status = scope.startsWith('account:') ? accountStatus(scope.slice(8), allTrades, settings.accountInfo) : null;
        if (status && status.blown) {
          tr.classList.add('is-blown');
          nameCell.createSpan({ cls: 'tvj-blown-tag', text: 'Blown' }).setAttribute('title', status.blownOn);
        }
        tr.createEl('td', { text: String(g.trades) });
        tr.createEl('td', { text: g.trades ? `${g.winRate.toFixed(1)}%` : '—' });
        tr.createEl('td', { text: g.profitFactor === null ? '—' : g.profitFactor.toFixed(2), cls: 'tvj-col-opt' });
        tr.createEl('td', { text: g.rr === null ? '—' : g.rr.toFixed(2), cls: 'tvj-col-opt' });
        tr.createEl('td', { text: money(-g.maxDrawdown), cls: 'tvj-col-opt' });
        tr.createEl('td', { text: money(g.net), cls: g.net < 0 ? 'tvj-neg' : 'tvj-pos' });
        // balance and payouts are all-time figures for the accounts behind this row, whatever the period
        const names = scopeAccounts(scope, accounts.filter((a) => a !== NO_ACCOUNT), groups);
        const c = careerStats(filterScope(allTrades, scope, groups), names, settings.accountInfo, settings.payouts);
        tr.createEl('td', { text: c.payouts ? money(Math.round(c.payouts)) : '—', cls: 'tvj-col-opt' });
        tr.createEl('td', { text: status && status.blown ? 'Blown' : c.balance === null ? '—' : money(Math.round(c.balance)), cls: status && status.blown ? 'tvj-neg' : '' });
        tr.addEventListener('click', () => { this.accountScope = scope; rerender(this, 'tab'); });
      };
      for (const r of rows) line(r.name, r.trades, r.scope);
      if (total) line('Total', inPeriod, 'all', 'is-total');
    };
    table('By account', 'Account', accounts.map((a) => ({ name: a, trades: inPeriod.filter((t) => accountName(t) === a), scope: `account:${a}` })), true);
    if (groups.length) {
      table('By account group', 'Group', groups.map((g) => ({ name: g.name, trades: filterScope(inPeriod, `group:${g.name}`, groups), scope: `group:${g.name}` })), false);
    }
  }

  /** Two charts by day: how far below its peak the running total was (the equity curve itself is in the hero above),
   *  and each day's own result. Pointing at either reads out the day and the amount. */
  renderDailyCharts(root, trades) {
    const days = dailySeries(trades);
    if (days.length < 2) return;
    const NS = 'http://www.w3.org/2000/svg';
    const W = 640, H = 240, left = 58, right = 10, top = 12, bottom = 26;
    const node = (parent, name, attrs) => {
      const el = document.createElementNS(NS, name);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
      parent.appendChild(el);
      return el;
    };
    const compact = (v) => `${v < 0 ? '−' : ''}$${Math.abs(v) >= 1000 ? `${(Math.abs(v) / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1)}k` : Math.round(Math.abs(v))}`;
    const two = root.createDiv({ cls: 'tvj-grid-2' });
    const frame = (title, values, note) => {
      const card = two.createDiv({ cls: 'tvj-card' });
      const head = card.createDiv({ cls: 'tvj-card-head' });
      head.createDiv({ cls: 'tvj-card-title', text: title });
      if (note) head.createDiv({ cls: 'tvj-muted', text: note });
      const wrap = card.createDiv({ cls: 'tvj-chart-wrap' });
      const svg = node(wrap, 'svg', { viewBox: `0 0 ${W} ${H}`, class: 'tvj-chart', role: 'img', 'aria-label': title });
      const min = Math.min(0, ...values), max = Math.max(0, ...values);
      const span = max - min || 1;
      const y = (v) => top + ((max - v) / span) * (H - top - bottom);
      // three guide lines with their values: top, zero, bottom
      for (const v of [...new Set([max, 0, min])]) {
        node(svg, 'line', { x1: left, x2: W - right, y1: y(v), y2: y(v), class: v === 0 ? 'tvj-chart-zero' : 'tvj-chart-grid' });
        node(svg, 'text', { x: left - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'tvj-chart-label' }).textContent = compact(v);
      }
      // dates along the bottom: first, middle, last
      const xAt = (i) => left + ((i + 0.5) / days.length) * (W - left - right);
      for (const i of [...new Set([0, Math.floor((days.length - 1) / 2), days.length - 1])]) {
        node(svg, 'text', { x: xAt(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === days.length - 1 ? 'end' : 'middle', class: 'tvj-chart-label' }).textContent = days[i].date.slice(5);
      }
      return { svg, y, xAt, wrap };
    };
    // pointing at a chart: a guide at the nearest day, a dot on the value (lines) or that day's bar lit (bars), and
    // the day and the amount in a small label above it
    const readout = (f, values, bars) => {
      const guide = node(f.svg, 'line', { x1: 0, x2: 0, y1: top, y2: H - bottom, class: 'tvj-chart-guide' });
      const dot = bars ? null : node(f.svg, 'circle', { r: 4.5, cx: 0, cy: 0, class: 'tvj-chart-dot' });
      const tip = f.wrap.createDiv({ cls: 'tvj-chart-tip' });
      const hit = node(f.svg, 'rect', { x: left, y: top, width: W - left - right, height: H - top - bottom, class: 'tvj-chart-hit' });
      let lit = null;
      hit.addEventListener('pointermove', (evt) => {
        const box = f.svg.getBoundingClientRect();
        const sx = ((evt.clientX - box.left) / box.width) * W;
        const i = Math.max(0, Math.min(days.length - 1, Math.floor(((sx - left) / (W - left - right)) * days.length)));
        const x = f.xAt(i), yv = f.y(values[i]);
        guide.setAttribute('x1', x); guide.setAttribute('x2', x);
        if (dot) { dot.setAttribute('cx', x); dot.setAttribute('cy', yv); }
        if (bars) { if (lit) lit.classList.remove('is-lit'); lit = bars[i]; lit.classList.add('is-lit'); }
        tip.setText(`${days[i].date.slice(5)} · ${money(Math.round(values[i]))}`);
        tip.style.left = `${(x / W) * 100}%`;
        tip.style.top = `${(Math.min(yv, f.y(0)) / H) * 100}%`;
        f.wrap.classList.add('is-reading');
      });
      hit.addEventListener('pointerleave', () => { f.wrap.classList.remove('is-reading'); if (lit) lit.classList.remove('is-lit'); lit = null; });
    };

    const dd = drawdownSeries(days);
    const deepest = dd.reduce((a, v, i) => (v < dd[a] ? i : a), 0);
    const under = frame('Drawdown from peak', dd, dd[deepest] < 0 ? `${tx('deepest at a close')} ${money(Math.round(dd[deepest]))} · ${days[deepest].date.slice(5)}` : tx('never below a peak'));
    const line = dd.map((v, i) => `${i ? 'L' : 'M'}${under.xAt(i).toFixed(1)},${under.y(v).toFixed(1)}`).join(' ');
    node(under.svg, 'path', { d: `${line} L${under.xAt(days.length - 1).toFixed(1)},${under.y(0)} L${under.xAt(0).toFixed(1)},${under.y(0)} Z`, class: 'tvj-chart-area is-neg' });
    node(under.svg, 'path', { d: line, class: 'tvj-chart-line is-neg' });
    readout(under, dd);

    const daily = frame('Net daily P&L', days.map((d) => d.pnl));
    const barW = Math.max(2, Math.min(26, ((W - left - right) / days.length) * 0.62));
    const bars = [];
    days.forEach((d, i) => {
      const y0 = daily.y(0), y1 = daily.y(d.pnl);
      const bar = node(daily.svg, 'rect', { x: daily.xAt(i) - barW / 2, y: Math.min(y0, y1), width: barW, height: Math.max(1, Math.abs(y1 - y0)), rx: Math.min(3, barW / 2), class: `tvj-chart-bar ${d.pnl < 0 ? 'is-neg' : 'is-pos'}` });
      node(bar, 'title', {}).textContent = `${d.date}: ${money(Math.round(d.pnl))}`;
      bars.push(bar);
    });
    readout(daily, days.map((d) => d.pnl), bars);
  }

  /** Makes a chart row open the Journal on its trades: hover shows it can be clicked, Enter works too. */
  linkToJournal(row, filter, label) {
    row.addClass('is-link');
    row.setAttr('role', 'link');
    row.setAttr('tabindex', '0');
    row.setAttr('title', LANG === 'vi' ? `Xem các lệnh này trong Nhật ký: ${label}` : `Show these trades in the Journal: ${label}`);
    const go = () => this.plugin.showInJournal(this.accountScope, this.period, filter);
    row.addEventListener('click', go);
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  }

  /** How long trades were held, and how often each holding time won. Needs trades with an exit time. */
  renderDurationCharts(root, trades) {
    const { timed, rows } = durationBuckets(trades);
    const two = root.createDiv({ cls: 'tvj-grid-2' });
    const countCard = two.createDiv({ cls: 'tvj-card' });
    const head = countCard.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'Trade duration' });
    head.createDiv({ cls: 'tvj-muted', text: `${timed} of ${trades.length} trades have a duration` });
    const rateCard = two.createDiv({ cls: 'tvj-card' });
    const rateHead = rateCard.createDiv({ cls: 'tvj-card-head' });
    rateHead.createDiv({ cls: 'tvj-card-title', text: 'Win rate by duration' });
    rateHead.createDiv({ cls: 'tvj-muted', text: 'faded: under 5 trades' });
    if (!timed) {
      const hint = 'Durations come from the exit time: import trades from a CSV, or fill in Exit time when you log a trade.';
      countCard.createEl('p', { cls: 'tvj-muted', text: hint });
      rateCard.createEl('p', { cls: 'tvj-muted', text: hint });
      return;
    }
    const most = Math.max(1, ...rows.map((r) => r.count));
    // a bucket with fewer than 5 trades says little: its win rate is faded and shows how many trades it rests on
    const THIN = 5;
    for (const r of rows) {
      const a = countCard.createDiv({ cls: `tvj-hbar${r.count ? '' : ' is-empty'}` });
      if (r.count) this.linkToJournal(a, { duration: r.label }, r.label);
      a.createDiv({ cls: 'tvj-hbar-name', text: r.label });
      a.createDiv({ cls: 'tvj-hbar-track' }).createDiv({ cls: 'tvj-hbar-fill' }).style.width = `${(r.count / most) * 100}%`;
      a.createDiv({ cls: 'tvj-hbar-value', text: String(r.count) });
      const thin = r.count > 0 && r.count < THIN;
      const b = rateCard.createDiv({ cls: `tvj-hbar${r.count ? '' : ' is-empty'}${thin ? ' is-thin' : ''}`, attr: thin ? { title: LANG === 'vi' ? `Chỉ ${r.count} lệnh` : `Only ${r.count} trade${r.count === 1 ? '' : 's'}` } : {} });
      if (r.count) this.linkToJournal(b, { duration: r.label }, r.label);
      b.createDiv({ cls: 'tvj-hbar-name', text: r.label });
      b.createDiv({ cls: 'tvj-hbar-track' }).createDiv({ cls: `tvj-hbar-fill ${r.winRate === null ? '' : r.winRate >= 50 ? 'is-pos' : 'is-neg'}` }).style.width = `${r.winRate === null ? 0 : Math.max(2, r.winRate)}%`;
      const v = b.createDiv({ cls: 'tvj-hbar-value', text: r.winRate === null ? '—' : `${r.winRate.toFixed(0)}%` });
      if (r.count) v.createSpan({ cls: 'tvj-hbar-n', text: ` ${r.count}` });
    }
  }

  renderEquity(root, trades, negative) {
    const sorted = [...trades].sort(byTime);
    let equity = 0;
    const points = [0, ...sorted.map((t) => (equity += netPnl(t)))];
    const W = 640, H = 190, pad = 6;
    const min = Math.min(...points), max = Math.max(...points);
    const span = max - min || 1;
    const x = (i) => pad + (i / (points.length - 1 || 1)) * (W - pad * 2);
    const y = (v) => pad + ((max - v) / span) * (H - pad * 2);
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('class', `tvj-spark ${negative ? 'is-neg' : ''}`);
    const add = (tag, attrs) => {
      const el = document.createElementNS(NS, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      svg.appendChild(el);
    };
    const line = points.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    add('polygon', { points: [`${x(0)},${H}`, ...line, `${x(points.length - 1)},${H}`].join(' '), class: 'tvj-spark-area' });
    add('line', { x1: pad, x2: W - pad, y1: y(0), y2: y(0), class: 'tvj-equity-zero' });
    add('polyline', { points: line.join(' '), class: 'tvj-spark-line', 'vector-effect': 'non-scaling-stroke' });
    root.appendChild(svg);
  }

  async onClose() {
    this.contentEl.empty();
  }
}

/** The journal itself: every trade as a row, newest first. One click on the ribbon opens it as a tab. */
