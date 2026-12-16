
/** the settings a saved look keeps, and what undo and redo step through */
const LOOK_KEYS = ['theme', 'pair', 'accent', 'uiLook', 'neoScheme', 'voltFlavor', 'neoAccent', 'typeStyle', 'shapeStyle', 'liquidMetal', 'metalFinish', 'metalTint', 'metalMotion', 'metalSpeed', 'metalDim', 'wallpaperDim', 'wallpaperFit', 'wallpaperPreset', 'wallpaperGrey', 'solidBackground', 'accentFinish', 'winColour', 'lossColour', 'evenColour', 'currency', 'textTone', 'textCustom', 'lineTone', 'lineCustom', 'glassStyle', 'chipColors', 'chipsOn', 'breakEven', 'matchColours', 'buttonStyle', 'cursorStyle'];
/** a look's values, copied out of the settings */
const lookValues = (settings) => {
  const out = {};
  for (const key of LOOK_KEYS) if (settings[key] !== undefined) out[key] = settings[key];
  return out;
};
/** The built-in Vision look: pure monochrome dark canvas, Inter / Inter Tight / Geist Mono, consistent glass blur. */
const VISION_LOOK = {
  uiLook: 'liquid', theme: 'liquidMidnight', pair: 'auto', accent: 'auto', accentFinish: 'metallic', textTone: 'theme', lineTone: 'theme',
  typeStyle: 'system', shapeStyle: 'soft', liquidMetal: false, wallpaperPreset: 'ridge', solidBackground: '', wallpaperGrey: false,
  wallpaperDim: 55, wallpaperFit: 'fill', glassStyle: 'glass', buttonStyle: 'glass', cursorStyle: 'system', chipColors: null, winColour: '', lossColour: '', evenColour: '',
};
/** The curated Vision signature looks: monochrome dark, clean day paper, and Priority (locked-in live trading focus). */
const VISION_PAIR = [
  ['Vision Day', { ...VISION_LOOK, theme: 'liquidLight', typeStyle: 'system', wallpaperPreset: '', wallpaperDim: 55 }],
  ['Vision Priority', { ...VISION_LOOK, theme: 'liquidVisionPriority', typeStyle: 'system', wallpaperPreset: '' }],
];
/** Curated themes shown in Vision's Style dialog (older saved theme ids still load via THEMES without error). */
const VISION_CURATED_THEMES = ['liquidMidnight', 'liquidOnyx', 'liquidVisionNight', 'liquidVisionPriority', 'liquidLight', 'liquidPlatinum', 'liquidVisionDay'];
const TYPE_NAMES = { system: 'Inter', mono: 'Mono' }; // three faces only: Inter (body), Inter Tight (display), Geist Mono
/** A saved lettering choice, as Vision draws it: the dropped choices ('geist', 'rounded', 'editorial') and anything unknown read as Inter. */
const typeStyleOf = (v) => (v === 'mono' ? 'mono' : 'system');
/** Appearance's tabs: the parts of Style each one holds, and what Reset to default puts back */
const APPEARANCE_TABS = [
  ['themes', 'swatch-book', 'Themes', { theme: 'auto' }],
  ['colours', 'palette', 'Colours', { accent: 'auto', accentFinish: 'metallic', textTone: 'theme', typeStyle: 'system' }],
  ['money', 'circle-dollar-sign', 'Money', { pair: 'auto', winColour: '', lossColour: '', evenColour: '', matchColours: false, breakEven: 0, currency: 'USD' }],
  ['custom', 'image', 'Custom', { liquidMetal: false, wallpaperDim: 55, wallpaperFit: 'fill', glassStyle: 'glass' }],
];

/** Liquid's Appearance: a two-pane sheet with a live preview on the left, and on the right the look's font and
 *  palette, undo / redo, Save this look, and the choices in tabs of glass cards. It replaces Style in the Liquid look. */
class LiquidStyleModal extends StyleModal {
  constructor(app, plugin) {
    super(app, plugin);
    this.tab = 'themes';
    this.undoStack = [];
    this.redoStack = [];
  }
  onOpen() {
    this.modalEl.addClass('tvj-ap');
    this.render();
  }
  remember() {
    this.undoStack.push(lookValues(this.plugin.settings));
    if (this.undoStack.length > 40) this.undoStack.shift();
    this.redoStack = [];
  }
  /** puts a whole look back at once (undo, redo, a saved look, Reset to default) */
  async setLook(values, keep) {
    const settings = this.plugin.settings;
    if (keep !== false) this.remember();
    Object.assign(settings, values);
    if (settings.uiLook === 'neo' || settings.uiLook === 'keycap') settings.uiLook = 'liquid';
    settings.neoScheme = 'graphite';
    await this.plugin.saveData(settings);
    await this.plugin.applyWallpaper();
    smoothly(() => {
      this.plugin.applyStyle();
      this.plugin.refreshViews();
      this.keepScroll(() => this.render());
    }, 'theme');
  }
  async step(from, to) {
    if (!from.length) return;
    to.push(lookValues(this.plugin.settings));
    await this.setLook(from.pop(), false);
  }
  /** A live miniature of the current Vision journal: unboxed nav around VISION, thin hero figure, and a quiet hairline trade row. */
  miniDashboard(parent) {
    const win = parent.createDiv({ cls: 'tvj-ap-mini' });
    const bar = win.createDiv({ cls: 'tvj-ap-mini-bar' });
    bar.createSpan({ cls: 'tvj-ap-mini-tab is-on', text: tx('Dashboard') });
    bar.createSpan({ cls: 'tvj-ap-mini-brand', text: 'VISION' });
    bar.createSpan({ cls: 'tvj-ap-mini-tab', text: tx('Journal') });
    const hero = win.createDiv({ cls: 'tvj-ap-mini-hero' });
    hero.createDiv({ cls: 'tvj-ap-mini-eyebrow', text: tx('Net P&L') });
    const figs = hero.createDiv({ cls: 'tvj-ap-mini-figs' });
    figs.createSpan({ cls: 'tvj-ap-mini-figure tvj-up', text: '+$4,320' });
    figs.createSpan({ cls: 'tvj-ap-mini-loss tvj-down', text: '−$1,180' });
    const row = win.createDiv({ cls: 'tvj-ap-mini-row' });
    const left = row.createDiv({ cls: 'tvj-ap-mini-row-l' });
    left.createSpan({ cls: 'tvj-ap-mini-sym', text: 'MNQ' });
    left.createSpan({ cls: 'tvj-ap-mini-meta', text: `${tx('Long')} · A+` });
    row.createSpan({ cls: 'tvj-ap-mini-pnl tvj-up', text: '+$1,171' });
    return win;
  }
  /** A live miniature of the Session & Trade Gate panel. */
  miniSession(parent) {
    const win = parent.createDiv({ cls: 'tvj-ap-mini tvj-ap-mini-ses' });
    const top = win.createDiv({ cls: 'tvj-ap-mini-row' });
    top.createSpan({ cls: 'tvj-ap-mini-eyebrow', text: tx('Live') });
    top.createSpan({ cls: 'tvj-ap-mini-meta', text: `NY ${'09:30–12:00'}` });
    const gate = win.createDiv({ cls: 'tvj-ap-mini-gate' });
    gate.createDiv({ cls: 'tvj-ap-mini-eyebrow', text: tx('Trade Gate') });
    gate.createDiv({ cls: 'tvj-ap-mini-q', text: tx('Is this one of your named setups?') });
    const btns = gate.createDiv({ cls: 'tvj-ap-mini-acts' });
    btns.createSpan({ cls: 'tvj-ap-mini-btn', text: tx('Yes') });
    btns.createSpan({ cls: 'tvj-ap-mini-btn is-quiet', text: tx('No') });
    return win;
  }
  render() {
    const { contentEl } = this;
    const settings = this.plugin.settings;
    contentEl.empty();
    contentEl.addClass('tvj-ap-sheet');
    const left = contentEl.createDiv({ cls: 'tvj-ap-left' });
    left.createDiv({ cls: 'tvj-ap-eyebrow', text: tx('Preview') });
    this.miniDashboard(left.createDiv({ cls: 'tvj-ap-preview' }));
    left.createDiv({ cls: 'tvj-ap-eyebrow', text: tx('Session & Trade Gate') });
    this.miniSession(left.createDiv({ cls: 'tvj-ap-preview is-close' }));

    const right = contentEl.createDiv({ cls: 'tvj-ap-right' });
    const head = right.createDiv({ cls: 'tvj-ap-head' });
    const type = typeStyleOf(settings.typeStyle);
    const font = head.createDiv({ cls: 'tvj-ap-font' });
    font.createDiv({ cls: 'tvj-ap-aa', text: 'Aa' });
    font.createDiv({ cls: 'tvj-ap-font-name', text: tx(TYPE_NAMES[type] || 'System') });
    // the look's palette as a fan of cards, each with its colour's code
    const FAN_FALLBACK = { '--tvj-bg': '--background-primary', '--tvj-text': '--text-normal', '--tvj-accent': '--interactive-accent' };
    const fan = head.createDiv({ cls: 'tvj-ap-fan' });
    const css = window.getComputedStyle(document.body);
    for (const [name, v] of [['Background', '--tvj-bg'], ['Text', '--tvj-text'], ['Accent', '--tvj-accent'], ['Win', '--tvj-up'], ['Loss', '--tvj-down']]) {
      const value = (css.getPropertyValue(v) || css.getPropertyValue(FAN_FALLBACK[v] || v) || '').trim();
      // the theme's own colours (not Obsidian's); the code is in the tooltip, not printed in 7px on a card half covered by the next
      fan.createDiv({ cls: 'tvj-ap-fan-card', attr: { title: value ? `${tx(name)} ${value.toUpperCase()}` : tx(name), 'aria-label': tx(name), style: `--chip: var(${v}, var(${FAN_FALLBACK[v] || v}))` } });
    }
    const tabNow = APPEARANCE_TABS.find(([id]) => id === this.tab) || APPEARANCE_TABS[0];
    const theme = themeOf(settings.theme);
    const titles = head.createDiv({ cls: 'tvj-ap-titles' });
    titles.createDiv({ cls: 'tvj-ap-title', text: tx(tabNow[2]) });
    titles.createDiv({ cls: 'tvj-ap-sub', text: [theme ? theme.label : tx('Auto'), tx(TYPE_NAMES[type] || 'System'), tx(settings.shapeStyle === 'compact' ? 'Compact' : settings.shapeStyle === 'pill' ? 'Pill' : 'Soft')].join(' · ') });
    const tools = head.createDiv({ cls: 'tvj-ap-tools' });
    const tool = (icon, label, run, off) => {
      const b = tools.createEl('button', { cls: 'tvj-ap-tool', attr: { 'aria-label': tx(label), title: tx(label) } });
      setIcon(b, icon);
      if (off) b.disabled = true;
      b.addEventListener('click', run);
      return b;
    };
    tool('undo-2', 'Undo', () => this.step(this.undoStack, this.redoStack), !this.undoStack.length);
    tool('redo-2', 'Redo', () => this.step(this.redoStack, this.undoStack), !this.redoStack.length);
    const save = tools.createEl('button', { cls: 'tvj-ap-save', text: tx('Save this look') });
    save.addEventListener('click', () => {
      new TextPromptModal(this.app, tx('Name this look'), '', async (name) => {
        name = String(name || '').trim();
        if (!name) return;
        settings.savedLooks = (settings.savedLooks || []).filter((x) => x.name !== name).concat([{ name, values: lookValues(settings) }]);
        await this.plugin.saveData(settings);
        this.tab = 'themes';
        this.keepScroll(() => this.render());
      }).open();
    });

    const tabs = right.createDiv({ cls: 'tvj-ap-tabs' });
    for (const [id, icon, label] of APPEARANCE_TABS) {
      const b = tabs.createEl('button', { cls: `tvj-ap-tabbtn${id === tabNow[0] ? ' is-on' : ''}` });
      setIcon(b.createSpan({ cls: 'tvj-ap-tabicon' }), icon);
      b.createSpan({ text: tx(label) });
      b.addEventListener('click', () => { this.tab = id; this.render(); });
    }
    const pane = right.createDiv({ cls: 'tvj-ap-pane' });
    const card = (title, hint) => {
      const c = pane.createDiv({ cls: 'tvj-ap-card' });
      if (title) c.createDiv({ cls: 'tvj-ap-card-title', text: tx(title) });
      if (hint) c.createDiv({ cls: 'tvj-ap-card-hint', text: tx(hint) });
      return c;
    };

    if (tabNow[0] === 'themes') {
      // the curated Vision looks, in one click
      const vision = card('Vision', 'Monochrome dark and light looks, plus Priority for locked-in live trading.');
      for (const [name, look] of [['Vision', VISION_LOOK], ...VISION_PAIR]) {
        const row = vision.createDiv({ cls: 'tvj-ap-look' }), t = THEMES[look.theme];
        row.createSpan({ cls: 'tvj-ap-look-chip', attr: { style: `background: ${t.bg}; border-color: ${t.accent}` } });
        const meta = row.createDiv({ cls: 'tvj-ap-look-meta' });
        meta.createSpan({ cls: 'tvj-ap-look-name', text: name });
        if (name === 'Vision Priority') meta.createDiv({ cls: 'tvj-ap-look-note', text: tx('Focused trading mode: Session bar and Trade Gate only.') });
        const inUse = settings.theme === look.theme && (look.wallpaperPreset === '' ? !settings.wallpaperPreset : true);
        row.createEl('button', { cls: 'tvj-ap-pill', text: tx(inUse ? 'In use' : 'Use') }).addEventListener('click', () => this.setLook({ ...look }));
      }
      const tiles = card('Theme', 'The colours of every page and frame.').createDiv({ cls: 'tvj-ap-themes' });
      const tile = (id, label, t) => {
        const b = tiles.createEl('button', { cls: `tvj-ap-theme${settings.theme === id ? ' is-on' : ''}` });
        const mock = b.createDiv({ cls: 'tvj-ap-theme-mock' });
        if (t) mock.setAttr('style', `--m-bg: ${t.bg}; --m-card: ${t.page || t.card}; --m-text: ${t.text}; --m-accent: ${t.accent}; --m-on-accent: ${readableOn(t.accent)}; --m-border: ${t.border}`);
        else mock.addClass('is-auto');
        const page = mock.createDiv({ cls: 'tvj-ap-theme-page' });
        page.createSpan({ cls: 'tvj-ap-theme-aa', text: 'Aa' });
        page.createSpan({ cls: 'tvj-ap-theme-btn', text: tx('New trade') });
        if (settings.theme === id) setIcon(mock.createSpan({ cls: 'tvj-ap-check' }), 'check');
        b.createDiv({ cls: 'tvj-ap-theme-name', text: tx(label) });
        if (t && t.about) b.createDiv({ cls: 'tvj-ap-theme-about', text: tx(t.about) });
        b.addEventListener('click', () => this.pick('theme', id));
      };
      tile('auto', 'Auto (Obsidian)');
      for (const id of VISION_CURATED_THEMES) if (THEMES[id]) tile(id, THEMES[id].label, THEMES[id]);
      const yours = card('Your looks', 'Save the look you have now, and come back to it in one click.');
      const list = yours.createDiv({ cls: 'tvj-ap-looks' });
      for (const look of settings.savedLooks || []) {
        const row = list.createDiv({ cls: 'tvj-ap-look' });
        const t = themeOf(look.values.theme);
        row.createSpan({ cls: 'tvj-ap-look-chip', attr: { style: `background: ${t ? t.bg : 'var(--background-primary)'}; border-color: ${t ? t.accent : 'var(--interactive-accent)'}` } });
        row.createSpan({ cls: 'tvj-ap-look-name', text: look.name });
        row.createEl('button', { cls: 'tvj-ap-pill', text: tx('Use') }).addEventListener('click', () => this.setLook(look.values));
        const del = row.createEl('button', { cls: 'tvj-ap-tool', attr: { 'aria-label': tx('Remove') } });
        setIcon(del, 'trash-2');
        del.addEventListener('click', async () => {
          settings.savedLooks = (settings.savedLooks || []).filter((x) => x !== look);
          await this.plugin.saveData(settings);
          this.keepScroll(() => this.render());
        });
      }
      if (!(settings.savedLooks || []).length) list.createDiv({ cls: 'tvj-muted', text: tx('No saved looks yet. Save this look keeps the one you have now.') });
    } else if (tabNow[0] === 'colours') {
      this.apAccent(card());
      this.apText(card());
      // the fonts, each shown as it draws a figure
      const fonts = card('Font', 'How words and figures are lettered.').createDiv({ cls: 'tvj-ap-fonts' });
      for (const [value, label] of Object.entries(TYPE_NAMES)) {
        const b = fonts.createEl('button', { cls: `tvj-ap-fontbtn is-${value}${type === value ? ' is-on' : ''}` });
        b.createDiv({ cls: 'tvj-ap-fontbtn-aa', text: 'Aa' });
        b.createDiv({ cls: 'tvj-ap-fontbtn-fig tvj-up', text: '+$4,320' });
        b.createDiv({ cls: 'tvj-ap-fontbtn-name', text: tx(label) });
        b.addEventListener('click', () => this.pick('typeStyle', value));
      }
      this.buildStyle(card(), ['language']);
    } else if (tabNow[0] === 'money') {
      this.apCurrency(card('', ''));
      // Vision's own money colours: clean swatches + Ink-Up reset (no True Journal preset pairs)
      const money = card('Money colours', 'Wins, losses and break-even across Vision.');
      this.apMoneyColours(money);
      this.apBreakEven(card());
      this.apGuardrails(card());
      const hide = card('Hide P&L', 'Blurs every amount of money, on every page, until you show it again.');
      hide.createEl('button', { cls: `tvj-ap-pill${settings.hideMoney ? ' is-on' : ''}`, text: tx(settings.hideMoney ? 'Show P&L' : 'Hide P&L') }).addEventListener('click', async () => {
        await this.plugin.toggleHideMoney();
        this.keepScroll(() => this.render());
      });
    } else {
      // Background | Glass
      const subNow = this.sub === 'glass' ? 'glass' : 'picture';
      vkSwitch(pane, [['picture', 'Background'], ['glass', 'Glass']].map(([id, label]) => [id, tx(label)]), subNow, (id) => { this.sub = id; this.keepScroll(() => this.render()); }, { role: 'tablist', cls: 'tvj-ap-sub-seg', classic: 'tvj-ap-sub-seg' });
      if (subNow === 'glass') this.apGlass(card());
      else this.buildStyle(card(), ['wallpaper']);
    }

    const foot = pane.createDiv({ cls: 'tvj-ap-foot' });
    foot.createSpan({ text: `${theme ? theme.label : tx('Auto')} ${tx('theme')}` });
    foot.createEl('button', { cls: 'tvj-ap-reset', text: tx('Reset to default') }).addEventListener('click', () => this.setLook(tabNow[3]));
  }
}

/** Liquid's More sheet on a narrow window: the screens and actions that don't fit the bottom bar, one row each */
class LiquidMoreModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen() {
    this.modalEl.addClass('tvj-lq-more');
    const { contentEl } = this;
    contentEl.createDiv({ cls: 'tvj-lq-more-title', text: tx('More') });
    const list = contentEl.createDiv({ cls: 'tvj-lq-more-list' });
    const plugin = this.plugin;
    const pending = plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
    const row = (icon, label, hint, run) => {
      const b = list.createEl('button', { cls: 'tvj-lq-more-row' });
      setIcon(b.createSpan({ cls: 'tvj-lq-more-icon' }), icon);
      b.createSpan({ cls: 'tvj-lq-more-name', text: tx(label) });
      b.createSpan({ cls: 'tvj-lq-more-hint', text: hint });
      setIcon(b.createSpan({ cls: 'tvj-lq-more-chev' }), 'chevron-right');
      b.addEventListener('click', () => { this.close(); run(); });
    };
    row('clipboard-check', 'Review', pending ? `${pending} ${tx('to review')}` : tx('All reviewed'), () => new PendingTradeSuggest(this.app, plugin).open());
    row('calendar-days', 'Day review', tx('Today'), () => new DayReviewModal(this.app, plugin, isoDay(new Date()), plugin.todayScope()).open());
    const wrToday = typeof wrappedToday === 'function' ? wrappedToday(plugin.settings.importZoneTo) : '';
    const wrappedMon = typeof wrappedLatestMonth === 'function' ? wrappedLatestMonth(plugin.getTrades().map((x) => x.trade), wrToday) : '';
    row('sparkles', 'Vision Wrapped', wrappedMon ? wrappedMonthLabel(wrappedMon, wrToday) : '', () => { if (typeof openVisionWrapped === 'function') openVisionWrapped(plugin); });
    row('wallet', 'Accounts', '', () => plugin.openView(ACCOUNTS_VIEW_TYPE));
    row('shield-alert', 'Risk circuit breaker', tx(plugin.settings.breaker && plugin.settings.breaker.on ? 'On' : 'Off'), () => new BreakerSettingsModal(this.app, plugin).open());
    row('git-fork', 'Strategy', '', () => plugin.openView(LOGIC_VIEW_TYPE));
    row('book-open', 'Study', '', () => plugin.openView(LESSONS_VIEW_TYPE));
    row('download', 'Import', '', () => new ImportCsvModal(this.app, plugin).open());
    row('music', 'Music', plugin.nowPlaying ? plugin.nowPlaying.title || '' : '', () => plugin.openView(MUSIC_VIEW_TYPE));
    row('palette', 'Appearance', '', () => plugin.openStyle());
    row('settings', 'Settings', '', () => plugin.openSettings());
    // the phone toolbar is hidden on Vision's screens: this is the way back to your notes
    if (this.app.isMobile) row('file-text', 'Open a note', '', () => this.app.commands.executeCommandById('switcher:open'));
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** The risk circuit breaker's settings (LiquidJournal's "Risk Circuit Breaker"): losses in a row, a daily loss limit,
 *  and whether demo accounts count. Saved as settings.breaker. */
class BreakerSettingsModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  rules() {
    const s = this.plugin.settings;
    s.breaker = { on: false, streak: 0, dailyLoss: 0, demo: false, ...(s.breaker || {}) };
    return s.breaker;
  }
  async save() {
    await this.plugin.saveData(this.plugin.settings);
  }
  onOpen() {
    this.modalEl.addClass('tvj-breaker-set');
    this.render();
  }
  render() {
    const { contentEl } = this;
    const r = this.rules();
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Risk circuit breaker', undefined, 'Risk circuit breaker');
    contentEl.createEl('p', { cls: 'tvj-muted', text: tx('A forced break after too many losses in a row or too much lost today.') });
    new Setting(contentEl).setName(tx('Turn on the circuit breaker')).setDesc(tx('A 5-minute break screen opens when a limit is hit.'))
      .addToggle((t) => t.setValue(!!r.on).onChange(async (v) => { r.on = v; await this.save(); }));
    new Setting(contentEl).setName(tx('Also in demo accounts')).setDesc(tx('Off: practise and backtest in demo with no limits. Live accounts keep them all.'))
      .addToggle((t) => t.setValue(!!r.demo).onChange(async (v) => { r.demo = v; await this.save(); }));
    contentEl.createEl('p', { cls: 'tvj-muted tvj-breaker-note', text: tx('A trade copied to several accounts counts once, and the daily loss is one account’s.') });
    contentEl.createDiv({ cls: 'tvj-style-label', text: tx('Losses in a row') });
    const chips = contentEl.createDiv({ cls: 'tvj-breaker-chips' });
    for (let n = 0; n <= 8; n++) {
      const b = chips.createEl('button', { cls: 'tvj-breaker-chip', text: n ? String(n) : tx('Off') });
      b.toggleClass('is-on', (Math.round(Number(r.streak)) || 0) === n);
      b.addEventListener('click', async () => { r.streak = n; await this.save(); this.keepScroll(() => this.render()); });
    }
    contentEl.createDiv({ cls: 'tvj-style-label', text: tx('Daily loss limit') });
    new Setting(contentEl).setName(tx('Loss today, in $')).setDesc(tx('Empty: only losses in a row count.'))
      .addText((c) => {
        c.inputEl.inputMode = 'decimal';
        c.setPlaceholder('500').setValue(r.dailyLoss ? String(r.dailyLoss) : '').onChange(async (v) => {
          const n = Math.abs(Number(String(v).replace(/[$,\s-]/g, '')));
          r.dailyLoss = Number.isFinite(n) ? n : 0;
          await this.save();
        });
      });
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** The break screen: covers the window with a 5-minute countdown that cannot be closed before it ends.
 *  The end time is saved, so restarting Obsidian does not cut the break short. */
class BreakerModal extends ThemedModal {
  constructor(app, plugin, trip) {
    super(app);
    this.plugin = plugin;
    this.trip = trip;
    this.done = false;
  }
  close() {
    if (this.done) super.close();
  }
  onOpen() {
    this.modalEl.addClass('tvj-breaker');
    this.containerEl.addClass('tvj-breaker-wrap');
    const { contentEl } = this;
    const t = this.trip;
    const until = Number(this.plugin.settings.breakerUntil) || Date.now() + 5 * 60000;
    setIcon(contentEl.createDiv({ cls: 'tvj-breaker-icon' }), 'octagon-pause');
    contentEl.createDiv({ cls: 'tvj-breaker-title', text: tx('Take a break') });
    contentEl.createDiv({ cls: 'tvj-breaker-why', text: t.why === 'daily'
      ? `${tx('Today’s loss reached your limit')}: ${money(-t.loss)}`
      : `${t.streak} ${tx(t.streak === 1 ? 'loss in a row' : 'losses in a row')}` });
    const clock = contentEl.createDiv({ cls: 'tvj-breaker-clock' });
    contentEl.createDiv({ cls: 'tvj-breaker-tip', text: tx('Step away from the screen. Breathe, drink some water, and read your rules before the next trade.') });
    const btn = contentEl.createEl('button', { cls: 'tvj-breaker-ok', text: tx('I’m ready') });
    btn.disabled = true;
    btn.addEventListener('click', () => { if (this.done) this.close(); });
    const tick = () => {
      const left = Math.max(0, until - Date.now());
      const sec = Math.ceil(left / 1000);
      clock.setText(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
      if (!left) { this.done = true; btn.disabled = false; window.clearInterval(this.timer); }
    };
    tick();
    this.timer = window.setInterval(tick, 250);
  }
  async onClose() {
    window.clearInterval(this.timer);
    this.contentEl.empty();
    this.plugin.settings.breakerUntil = 0;
    await this.plugin.saveData(this.plugin.settings);
  }
}
