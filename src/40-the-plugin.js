// Built into dist/vision/main.js by scripts/build.sh so Community Plugin installs work without fonts/ or art/ folders.
const BUNDLED_FONTS_B64 = {};
const BUNDLED_ART_DATA = null;
function decodeB64Bytes(b64) {
  if (!b64) return null;
  const bin = atob(b64), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

class TrueVisionJournalPlugin extends Plugin {
  async onload() {
    // start-up timing, for the diagnostics note: marks along the way, and every long task (50ms+) of the first seconds
    try {
      performance.mark('vision:onload');
      this.startupTasks = [];
      const po = new PerformanceObserver((l) => this.startupTasks.push(...l.getEntries().map((e) => [Math.round(e.startTime), Math.round(e.duration)])));
      po.observe({ type: 'longtask', buffered: true });
      window.setTimeout(() => po.disconnect(), 12000);
    } catch (e) { /* no performance timeline */ }
    // Vision and True Journal are two plugins: with both on they would fight over the same screens, so Vision steps aside
    if (BUILD_LOOK === 'liquid' && SIBLING_ID && this.app.plugins && this.app.plugins.enabledPlugins && this.app.plugins.enabledPlugins.has(SIBLING_ID)) {
      this.settings = Object.assign({}, DEFAULT_SETTINGS);
      this.idle = true;
      new Notice(tx('Vision and True Journal cannot run together. Turn True Journal off in Community plugins, then restart Obsidian.'), 12000);
      return;
    }
    const saved = await this.loadData();
    this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
    // a first install of Vision is plain black and white: 'auto' would paint the blue and violet washes behind every screen
    if (!saved && BUILD_LOOK === 'liquid') this.settings.theme = 'liquidMidnight';
    delete this.settings.homeLayout; // Home layout presets were removed: Home is one screen, an old saved choice is dropped
    if (BUILD_LOOK) this.settings.uiLook = BUILD_LOOK; // this build is one look only
    this.loadMusicLast(); // the last song waits, paused, where the now-playing shows
    { const paintDock = () => this.paintDockMusic(); this.nowListeners = this.nowListeners || new Set(); this.nowListeners.add(paintDock); this.register(() => this.nowListeners.delete(paintDock)); }
    // the look's switch on <body> goes on first of all: a screen drawn while the rest of start-up is still awaited (fonts,
    // the firm list) is then already Vision's, not a half-styled list
    if (document.body.setAttribute) document.body.setAttribute('data-tvj-look', lookOf(this.settings));
    // Apply motion choice before the intro runs (Windows reduced-motion / full-motion override).
    MOTION_CHOICE = ['full', 'light', 'reduced'].includes(this.settings.motion) ? this.settings.motion : 'auto';
    bodyClass('tvj-motion-full', MOTION_CHOICE === 'full');
    // the type is in before the first screen or the start-up film draws: no system-font flash or reflow when it arrives.
    // The faces load side by side; the film starts as soon as they are ready.
    const fonts = this.loadFonts();
    await fonts;
    if (BUILD_LOOK === 'liquid') playVisionIntro(this); // the start-up film, before any screen draws
    if (BUILD_LOOK === 'classic' && /^liquid/.test(String(this.settings.theme))) this.settings.theme = DEFAULT_SETTINGS.theme; // a Vision theme means nothing in True Journal
    // Neo (with Volt and Volt Chrome) is not in this build: a journal that used it opens as Vision
    if (this.settings.uiLook === 'neo' || this.settings.uiLook === 'keycap') this.settings.uiLook = 'liquid';
    this.settings.neoScheme = 'graphite';
    // the first paint of a cold start is already the framed Vision one: the saved layout says which tab was in front, so the frame
    // class goes on before any screen draws (the old last-time flag is only a fallback)
    if (lookOf(this.settings) === 'liquid') {
      try {
        const w = JSON.parse(await this.app.vault.adapter.read(`${this.app.vault.configDir}/workspace.json`));
        const find = (node) => (!node || typeof node !== 'object' ? null : node.id === w.active && node.state ? node.state.type : (Array.isArray(node.children) ? node.children.map(find).find(Boolean) : null) || null);
        const type = find(w.main);
        if (liquidFrameOn('liquid', type)) document.body.classList.add('tvj-lq-frame');
      } catch (e) { /* no saved layout */ }
    }
    await this.loadChallengeCatalog();
    this.source = 'own'; // 'own' or the folder of an imported package being reviewed
    this.applyLanguage();
    // the trade cache first: applyStyle can draw the dock, which counts trades (a plugin reload over a Vision screen threw here)
    this.dataCache = new Map();
    this.journalPaths = new Set();
    this.applyStyle();
    const motionPreference = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionPreference) {
      const syncMotionPreference = () => this.applyStyle();
      if (motionPreference.addEventListener) {
        motionPreference.addEventListener('change', syncMotionPreference);
        this.register(() => motionPreference.removeEventListener('change', syncMotionPreference));
      } else if (motionPreference.addListener) {
        motionPreference.addListener(syncMotionPreference);
        this.register(() => motionPreference.removeListener(syncMotionPreference));
      }
    }
    this.whenStyled();
    this.registerEvent(this.app.workspace.on('css-change', () => this.applyGraphitePnl()));
    watchKeyboard(this); // phones: keep what you type in, and Save, above the keyboard
    watchSelects(this); // every dropdown becomes a pill that opens a sheet
    CARD_CHIP = (this.settings.cardShow || {}).chip !== false;
    COPY_SHOW = { names: (this.settings.cardShow || {}).copyNames === true, balances: (this.settings.cardShow || {}).copyBalances !== false };
    payoutsSource = () => this.settings.payouts || [];
    demoAccountsNow = () => demoAccountsOf(this.settings.accountInfo);
    // the studio flex designs wear your rank's colour, as the original designs do
    STUDIO_TINT = () => { try { if (isLiquid()) return ''; const r = this.ownRank(); return r && r.ranked ? r.color : ''; } catch (e) { return ''; } };
    breachedAccountsNow = () => this.breachedAccounts();
    // the Copy desk card shows each account's balance
    cardBalances = () => {
      const all = this.getTrades().map((x) => x.trade), out = {};
      for (const a of this.allAccounts(all)) { const b = accountBalance(a, all, this.settings.accountInfo, this.settings.payouts); if (b) out[a] = b.balance; }
      return out;
    };
    // a bundled background is read straight from the plugin's folder, so it can show at once, before the vault is listed;
    // and the Liquid frame is put back the way it was last time, so the first paint is already the finished one
    if (wallPresetKey(this.settings.wallpaperPreset)) this.applyWallpaper();
    try { if (lookOf(this.settings) === 'liquid' && window.localStorage.getItem('tvj-lq-frame') === '1') document.body.classList.add('tvj-lq-frame'); } catch (e) { /* no storage */ }
    this.app.workspace.onLayoutReady(() => this.applyWallpaper()); // the vault's files are listed by then
    watchPopouts(this); // a page in its own window wears the same look and fonts as the main one
    // a background video follows the screens: opened, closed, moved or brought to the front (a moment later, once a
    // new screen has drawn itself)
    // (the liquid metal background follows them the same way)
    // (a switch of page fires several of these events at once: one pass, 60 ms after the last)
    const syncVideos = () => { if (this.wallVideoUrl || metalOn(this.settings)) calmLater('videos', 60, () => { this.syncWallVideos(); syncMetal(this); }); };
    this.registerEvent(this.app.workspace.on('layout-change', syncVideos));
    this.registerEvent(this.app.workspace.on('active-leaf-change', syncVideos));
    this.registerDomEvent(document, 'visibilitychange', syncVideos);
    // how far a screen has scrolled, 0 at the top to 1 after 48px: a fade under the header can follow it,
    // so it phases in and out with the page. It is set on the header, the one place that reads it, and only when it
    // changes: set on the screen it restyled the whole screen at every step of a scroll (felt most on a phone).
    // what was pressed last: a tab change holds still what sits above the row that was pressed (see smoothly)
    this.registerDomEvent(document, 'pointerdown', (evt) => { TVJ_PRESS = { el: evt.target, at: Date.now() }; }, { capture: true, passive: true });
    // hover tooltips only on icons: set before Obsidian's own (bubbling) tooltip listener reads it
    this.registerDomEvent(document, 'mouseover', (evt) => iconTipsOnly(evt.target), { capture: true, passive: true });
    this.registerDomEvent(document, 'scroll', (evt) => {
      const el = evt.target;
      if (!el || !el.classList || !el.classList.contains('tvj-dashboard')) return;
      const o = Math.min(1, Math.max(0, el.scrollTop / 48)).toFixed(2);
      const head = el.firstElementChild && el.firstElementChild.classList.contains('tvj-head') ? el.firstElementChild : null;
      if (head && head.dataset.edgeO !== o) { head.dataset.edgeO = o; head.style.setProperty('--tvj-edge-o', o); }
      el.classList.toggle('is-scrolled', el.scrollTop > 4);
    }, { capture: true, passive: true });
    // Reading every note's properties is the costly part of a screen, so inside Obsidian the lists of trades and
    // gym sessions are kept until a note changes. (A site that hosts the journal has a small vault of its own.)
    this.inObsidian = !!(this.manifest && this.manifest.dir);
    if (this.inObsidian) {
      // only a change to the journal's own notes empties it: any other note being edited (or Obsidian's start-up indexing)
      // used to throw the lists away and make the next screen read every trade again
      const stale = () => this.dataCache.clear();
      this.registerEvent(this.app.metadataCache.on('changed', (file, _data, cache) => { if (this.concerns(file, cache)) stale(); }));
      // (a file made, removed or renamed outside the journal's folder leaves the lists alone: Obsidian makes one 'create' per note while it
      // starts, and each of them emptied the lists the first screen had just read)
      for (const name of ['create', 'delete', 'rename']) this.registerEvent(this.app.vault.on(name, (file, before) => { if (this.concerns(file) || (typeof before === 'string' && this.concerns({ path: before }))) stale(); }));
      // the risk circuit breaker looks again once new trades have been read
      let breakerWait = 0;
      this.registerEvent(this.app.metadataCache.on('resolved', () => {
        window.clearTimeout(breakerWait);
        breakerWait = window.setTimeout(() => this.checkBreaker(), 1500);
      }));
      this.app.workspace.onLayoutReady(() => window.setTimeout(() => this.checkBreaker(), 2000));
      BRAND = 'TRUE JOURNAL';
      // the card pictures are not needed to start Obsidian: read them once the workspace is up
      this.rankArtLoading = this.loadRankArt();
      this.app.workspace.onLayoutReady(() => window.setTimeout(() => this.loadBundledArt().catch(() => {}), 500));
    }
    // command names: Vision says "Open <Screen>" with the screen names from its own navigation; Classic keeps its wording.
    // Classic-only screens (lobby, trophies, gym, landscape) stay out of Vision's command palette.
    const lqLook = lookOf(this.settings) === 'liquid';
    const named = (classic, vision) => tx(lqLook ? vision : classic);
    const classicOnly = (run) => (checking) => { if (isLiquid()) return false; if (!checking) run(); return true; };
    this.addCommand({ id: 'style', name: named('Style: theme and colours', 'Style'), callback: () => this.openStyle() });
    const visionOnly = (run) => (checking) => { if (BUILD_LOOK !== 'liquid') return false; if (!checking) run(); return true; };
    this.addCommand({ id: 'replay-intro', name: labSay('Replay intro', 'Phát lại phần mở đầu'), checkCallback: visionOnly(() => playVisionIntro(this, { replay: true })) });
    this.addCommand({ id: 'intro-style', name: labSay('Intro style', 'Kiểu mở đầu'), checkCallback: visionOnly(() => new IntroStyleModal(this.app, this).open()) });
    this.addCommand({ id: 'share-profile', name: tx('Share profile'), callback: () => new ShareStatsModal(this.app, this).open() });
    const devOnly = (run) => (checking) => { if (!this.settings.developerTools) return false; if (!checking) run(); return true; }; // developer tools stay out of the palette unless Settings turns them on
    this.addCommand({ id: 'screen-diagnostics-later', name: tx('Write screen diagnostics in 8 seconds'), checkCallback: devOnly(() => { notify(tx('Open the screen you want checked now. The note is written in 8 seconds.')); window.setTimeout(() => writeScreenDiagnostics(this), 8000); }) });
    this.addCommand({ id: 'screen-diagnostics', name: tx('Write screen diagnostics'), checkCallback: devOnly(() => writeScreenDiagnostics(this)) });
    this.addCommand({ id: 'risk-circuit-breaker', name: tx('Risk circuit breaker'), callback: () => new BreakerSettingsModal(this.app, this).open() });
    // on a computer: Obsidian's own phone emulation, to see the journal as it looks on a phone (run it again to go back)
    this.addCommand({ id: 'phone-preview', name: named('Preview the phone layout (on / off)', 'Preview phone layout'), checkCallback: (checking) => {
      if (!this.settings.developerTools || typeof this.app.emulateMobile !== 'function') return false;
      if (!checking) this.app.emulateMobile(!this.app.isMobile);
      return true;
    } });
    if (typeof visionShell === 'function') visionShell(this); // 38h: the Vision motion layer
    this.registerView(VIEW_TYPE, (leaf) => new DashboardView(leaf, this));
    this.registerView(JOURNAL_VIEW_TYPE, (leaf) => new JournalView(leaf, this));
    // Gym, Lobby and Trophies are Classic screens: Vision does not register them, and closes a tab an old layout saved
    if (lqLook) this.app.workspace.onLayoutReady(() => [GYM_VIEW_TYPE, LOBBY_VIEW_TYPE, TROPHY_VIEW_TYPE].forEach((type) => this.app.workspace.detachLeavesOfType(type)));
    else {
      this.registerView(GYM_VIEW_TYPE, (leaf) => new GymView(leaf, this));
      this.registerView(LOBBY_VIEW_TYPE, (leaf) => new LobbyView(leaf, this));
      this.registerView(TROPHY_VIEW_TYPE, (leaf) => new TrophyView(leaf, this));
    }
    this.registerView(LESSONS_VIEW_TYPE, (leaf) => new LessonsView(leaf, this));
    this.registerView(NHAN_VIEW_TYPE, (leaf) => new NhanView(leaf, this));
    this.registerView(HOM_VIEW_TYPE, (leaf) => new HomView(leaf, this));
    this.addCommand({ id: 'open-hom', name: tx('Open a study case'), checkCallback: classicOnly(() => this.openView(HOM_VIEW_TYPE)) });
    this.addCommand({ id: 'open-nhan', name: tx('Nhẫn: practise patience'), checkCallback: classicOnly(() => this.openView(NHAN_VIEW_TYPE)) });
    this.addCommand({ id: 'open-lessons', name: named('Open lessons (study notes drawn in Excalidraw)', 'Open Study'), callback: () => this.openView(LESSONS_VIEW_TYPE) });
    // the lobby's certificates are kept by path: they follow a file (or its folder) that is renamed or moved
    this.registerEvent(this.app.vault.on('rename', (file, before) => {
      const list = this.settings.certificates;
      if (!Array.isArray(list) || !list.some((p) => p === before || p.startsWith(`${before}/`))) return;
      this.settings.certificates = list.map((p) => (p === before || p.startsWith(`${before}/`) ? file.path + p.slice(before.length) : p));
      this.saveData(this.settings);
    }));
    // a lesson's study mark is kept by its path: it follows the note when it (or its folder) is renamed
    this.registerEvent(this.app.vault.on('rename', (file, before) => {
      const marks = this.settings.lessonStatus || {};
      let changed = false;
      for (const path of Object.keys(marks)) {
        if (path !== before && !path.startsWith(`${before}/`)) continue;
        marks[file.path + path.slice(before.length)] = marks[path];
        delete marks[path];
        changed = true;
      }
      if (changed) this.saveData(this.settings);
    }));
    this.registerView(ACCOUNTS_VIEW_TYPE, (leaf) => new AccountsView(leaf, this));
    this.registerView(MUSIC_VIEW_TYPE, (leaf) => new MusicView(leaf, this));
    this.registerView(TV_VIEW_TYPE, (leaf) => new TrueVisionView(leaf, this));
    this.addCommand({ id: 'open-truevision', name: named('Open TrueVision levels', 'Open TrueVision'), callback: () => this.openView(TV_VIEW_TYPE) });
    this.addCommand({ id: 'open-music', name: named('Open the Music pane', 'Open Music'), callback: () => this.openView(MUSIC_VIEW_TYPE) });
    this.addCommand({ id: 'music-toggle', name: tx('Play or pause the music'), callback: () => this.toggleMusic() });
    this.addCommand({ id: 'music-next', name: tx('Next song'), callback: () => this.stepMusic(1) });
    this.addCommand({ id: 'music-previous', name: tx('Previous song'), callback: () => this.stepMusic(-1) });
    this.addCommand({ id: 'open-accounts', name: named('Open accounts (challenges and rules)', 'Open Accounts'), callback: () => this.openView(ACCOUNTS_VIEW_TYPE) });
    this.addCommand({ id: 'open-trophies', name: tx('Open the trophy room'), checkCallback: classicOnly(() => this.openView(TROPHY_VIEW_TYPE)) });
    this.addCommand({ id: 'open-lobby', name: tx('Open lobby (profile and rank)'), checkCallback: classicOnly(() => this.openView(LOBBY_VIEW_TYPE)) });
    this.registerView(LOGIC_VIEW_TYPE, (leaf) => new LogicView(leaf, this));
    this.addCommand({ id: 'share', name: named('Share for review: export or import a package', 'Share for review'), callback: () => new PackageModal(this.app, this).open() });
    this.addCommand({ id: 'import-true-journal', name: tx('Import from True Journal'), callback: () => new ImportTrueJournalModal(this.app, this).open() });
    this.addCommand({ id: 'import-csv', name: tx('Import trades'), callback: () => this.openOnce('import', () => new ImportCsvModal(this.app, this)) }); // id kept for hotkeys
    this.addCommand({ id: 'combine-pyramids', name: named('Combine trades (pyramid entries, partial exits)', 'Combine trades'), callback: () => new PyramidModal(this.app, this).open() });
    this.addCommand({ id: 'open-gym', name: tx('Open gym tracking'), checkCallback: classicOnly(() => this.openView(GYM_VIEW_TYPE)) });
    this.addCommand({ id: 'log-gym', name: tx('Log a gym session'), checkCallback: classicOnly(() => new LogGymModal(this.app, this).open()) });
    this.addCommand({ id: 'open-logic', name: named('Open logic tree', 'Open Strategy'), callback: () => this.openView(LOGIC_VIEW_TYPE) });
    // Quick access, one click each, to the two places used all day: the dashboard and the journal (trade list).
    // Review and flex card live inside them. The ribbon gets two icons; the status bar gets the same two with text.
    // the look may already have picked its mark (Volt Chrome's Halo) before this point, so register that one, not the plain TJ
    const [markPlain, markStarred] = JOURNAL_MARKS[this.markScheme] || JOURNAL_MARKS.classic;
    addIcon(ICON_ID, markPlain);
    addIcon(ICON_STAR_ID, markStarred);
    const openJournal = () => this.openView(JOURNAL_VIEW_TYPE);
    this.ribbonMark = this.addRibbonIcon(ICON_ID, tx('Vision: Dashboard'), () => this.openDashboard());
    this.ribbons = [[this.ribbonMark, 'Vision: Dashboard'], [this.addRibbonIcon('notebook-pen', tx('Vision: Journal'), openJournal), 'Vision: Journal']];
    this.addCommand({ id: 'open-journal', name: named('Open journal (trade list)', 'Open Journal'), callback: openJournal });
    this.addCommand({
      id: 'open-chart',
      name: named('Draw / open chart for this trade note (Excalidraw)', 'Draw chart for this trade'),
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const cache = file && this.app.metadataCache.getFileCache(file);
        if (!file || !tradeFromFrontmatter(cache && cache.frontmatter)) return false;
        if (!checking) this.openChart(file);
        return true;
      },
    });
    const quick = (icon, label, title, run) => {
      const el = this.addStatusBarItem();
      el.addClass('mod-clickable', 'tvj-quick');
      el.setAttribute('aria-label', title);
      setIcon(el.createSpan({ cls: 'tvj-quick-icon' }), icon);
      el.createSpan({ text: label });
      el.addEventListener('click', run);
    };
    quick(ICON_ID, tx('Dashboard'), tx('Vision: Dashboard'), () => this.openDashboard());
    quick('notebook-pen', tx('Journal'), tx('Vision: Journal'), openJournal);
    this.addCommand({ id: 'tour', name: tx('Take the tour'), checkCallback: classicOnly(() => this.startTour()) });
    this.addCommand({ id: 'month-card', name: tx('Month card'), callback: () => new MonthCardModal(this.app, this).open() });
    this.addCommand({ id: 'share-trade', name: tx('Share trade'), callback: () => shareTradeNow(this) });
    this.addCommand({ id: 'hide-money', name: tx('Hide or show P&L'), callback: () => this.toggleHideMoney() });
    this.addCommand({ id: 'profile', name: tx('Profile'), callback: () => new ProfileModal(this.app, this).open() });
    this.addCommand({ id: 'flex-card', name: tx(isLiquid() ? 'Share day' : 'Flex card'), callback: () => (isLiquid() ? new PeriodCardModal(this.app, this, this.todayScope(), isoDay(new Date()), 'day') : new FlexCardModal(this.app, this)).open() });
    if (BUILD_LOOK === 'liquid' || isLiquid()) {
      this.addCommand({ id: 'open-analytics', name: tx('Open Analytics'), callback: () => this.openDashboardTab('analytics') });
      this.addCommand({ id: 'open-calendar', name: tx('Open Calendar'), callback: () => this.openDashboardTab('calendar') });
    }
    this.addCommand({ id: 'open-dashboard', name: named('Open dashboard', 'Open Dashboard'), callback: () => this.openDashboard() });
    if (BUILD_LOOK === 'liquid' || isLiquid()) this.addCommand({ id: 'vision-palette', name: tx('Jump or do'), callback: () => new VisionPalette(this.app, this).open() });
    this.addCommand({ id: 'new-trade', name: tx('New trade'), callback: () => this.openOnce('new-trade', () => new NewTradeModal(this.app, this)) });
    this.addCommand({ id: 'open-landscape', name: tx('Open the trading landscape'), checkCallback: classicOnly(() => new LandscapeModal(this.app, this, this.getTrades().map((x) => x.trade)).open()) });
    this.addCommand({ id: 'review-trade', name: tx('Review a trade'), callback: () => this.openOnce('review-trade', () => new PendingTradeSuggest(this.app, this)) });
    this.addCommand({
      id: 'download-video',
      name: named('Download video (TikTok / YouTube)', 'Download video'),
      callback: async () => {
        const clip = (await navigator.clipboard.readText().catch(() => '')).trim();
        new VideoModal(this.app, this, isVideoUrl(clip) ? clip : '').open();
      },
    });
    this.registerView(SIDEBAR_VIEW_TYPE, (leaf) => new SidebarView(leaf, this));
    this.addCommand({ id: 'open-side-panel', name: named('Open the side panel', 'Open Vision'), callback: () => this.openSidebar() });
    this.ribbons.push([this.addRibbonIcon('panel-left', tx('Vision'), () => this.openSidebar()), 'Vision']);
    // the first time, the panel is put in the left sidebar; after that it stays wherever you move or close it
    this.app.workspace.onLayoutReady(() => { if (!this.settings.sidePanelAdded) this.openSidebar(); });
    // the trade overview: a small card at the top of every open trade note, in place of its list of properties
    const decorate = (file) => this.decorateTradeNotes(file);
    this.registerEvent(this.app.workspace.on('file-open', () => decorate()));
    this.registerEvent(this.app.workspace.on('layout-change', () => decorate()));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => decorate()));
    // Liquid: the three-column glass frame follows what the main area shows
    this.registerEvent(this.app.workspace.on('layout-change', () => this.frameLiquid()));
    this.registerEvent(this.app.workspace.on('active-leaf-change', () => this.frameLiquid()));
    // Vision's Home draws the Getting Started list from settings: coming back to it after a change elsewhere (Settings, setup) redraws it once
    this.registerEvent(this.app.workspace.on('active-leaf-change', (leaf) => {
      const view = leaf && leaf.view;
      if (!(isLiquid() && view instanceof DashboardView) || !view.render) return;
      const sig = startItems(this.settings, this.getTrades().length).map((i) => (i.done ? 1 : 0)).join('');
      if (this.startSig !== undefined && this.startSig !== sig) softRender(view); // in place: Home is not replayed from its entrance
    }));
    this.register(() => { document.body.classList.remove('tvj-lq-frame'); this.liquidDock(false); this.syncEdge(false); this.syncIslandWordmark(false); });
    this.addCommand({ id: 'edge-hide', name: tx('Hide or show Obsidian\'s bars'), callback: () => this.toggleEdgeHide() });
    if (typeof document !== 'undefined' && this.registerDomEvent) {
      this.registerDomEvent(document, 'mousemove', (e) => this.edgePointer(e.clientX, e.clientY, e.buttons > 0));
      // the window's drag areas and traffic lights report the pointer as gone: up there, what is out stays out
      this.registerDomEvent(document, 'mouseleave', (e) => { if (!(e.clientY < 80 && /\btvj-edge-(top|left|right)\b/.test(document.body.className))) this.edgePointer(window.innerWidth / 2, window.innerHeight, false); });
    }
    this.app.workspace.onLayoutReady(() => { try { performance.mark('vision:layout-ready'); window.requestAnimationFrame(() => window.requestAnimationFrame(() => performance.mark('vision:first-frame'))); } catch (e) { /* no marks */ } this.frameLiquid(); });
    this.registerEvent(this.app.metadataCache.on('changed', (file) => decorate(file)));
    this.app.workspace.onLayoutReady(() => decorate());
    this.register(() => this.decorateTradeNotes(null, true));
    // the today panel: the same, in the right sidebar
    this.registerView(GLANCE_VIEW_TYPE, (leaf) => new GlanceView(leaf, this));
    this.addCommand({ id: 'open-today-panel', name: named('Open the today panel', 'Open Session'), callback: () => this.openTodayPanel() });
    this.app.workspace.onLayoutReady(() => { if (!this.settings.todayPanelAdded) this.openTodayPanel(); });
    // Vision on a phone: the side panels are drawers, and Obsidian builds a deferred leaf only once it is fully shown,
    // so a half-open swipe showed an empty drawer. Build both panels up front.
    this.app.workspace.onLayoutReady(() => window.setTimeout(() => {
      if (!this.app.isMobile || !isLiquid()) return;
      for (const type of [SIDEBAR_VIEW_TYPE, GLANCE_VIEW_TYPE]) for (const leaf of this.app.workspace.getLeavesOfType(type)) { try { leaf.loadIfDeferred?.(); } catch (e) { /* older Obsidian */ } }
    }, 600));
    // trade notes from before the links (an update from an older version): linked to their day and account, once
    this.app.workspace.onLayoutReady(() => window.setTimeout(() => this.linkOldTrades().then(() => this.linkOldGym()).catch(() => {}), 4000));
    // a first install (no settings saved yet, no trades in the vault): the welcome guide, once
    if (!saved) this.app.workspace.onLayoutReady(() => window.setTimeout(() => {
      if (!this.settings.guideShown && !this.getTrades(null, true).length) { if (BUILD_LOOK === 'liquid' || isLiquid()) new VisionSetup(this).open(); else new WelcomeGuideModal(this.app, this).open(); }
    }, 1200));
    this.addCommand({ id: 'vision-setup', name: tx('Set up Vision'), callback: () => new VisionSetup(this).open() });
    this.addCommand({ id: 'welcome-guide', name: tx('Show the welcome guide'), checkCallback: classicOnly(() => new WelcomeGuideModal(this.app, this).open()) });
    // this week's economic calendar, once a day (see calendar())
    this.app.workspace.onLayoutReady(() => window.setTimeout(() => { if (!this.settings.lobbyCalendarHidden) this.calendar(); }, 2000));
    this.addSettingTab(new JournalSettingTab(this.app, this));
  }

  /** Shows the side panel: puts it in the left sidebar when it is not open anywhere. */
  async openSidebar() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(SIDEBAR_VIEW_TYPE)[0];
    if (!leaf) {
      leaf = workspace.getLeftLeaf(false);
      if (!leaf) return;
      await leaf.setViewState({ type: SIDEBAR_VIEW_TYPE, active: true });
    }
    if (!this.settings.sidePanelAdded) {
      this.settings.sidePanelAdded = true;
      await this.saveData(this.settings);
    }
    workspace.revealLeaf(leaf);
  }
  /** Puts the trade overview (see renderTradeOverview) at the top of every open note that is a trade, under its
   *  title, and hides that note's properties (Show properties brings them back). `changed`: only redraw the notes
   *  of that file. `off`: take every overview away (Settings, or the plugin unloading). */
  decorateTradeNotes(changed, off) {
    for (const leaf of this.app.workspace.getLeavesOfType('markdown')) {
      const view = leaf.view, file = view && view.file;
      if (!view || !view.containerEl) continue;
      if (changed && file !== changed) continue;
      const cache = file ? this.app.metadataCache.getFileCache(file) : null;
      const trade = !off && this.settings.tradeOverview !== false ? tradeFromFrontmatter(cache && cache.frontmatter) : null;
      const shown = view.containerEl.hasClass('tvj-show-props');
      const spots = [...view.containerEl.querySelectorAll('.inline-title')];
      // the card is drawn again only when what it shows changed: this runs on every layout and tab event, and rebuilding an unchanged card each time made it blink
      const sig = trade ? JSON.stringify([trade, shown, spots.length, isLiquid(), LANG]) : '';
      const have = view.containerEl.querySelectorAll('.tvj-trade-overview').length;
      if (trade && have && have === Math.max(1, spots.length) && view.containerEl.tvjOverviewSig === sig) continue;
      view.containerEl.tvjOverviewSig = sig;
      for (const old of view.containerEl.querySelectorAll('.tvj-trade-overview')) old.remove();
      view.containerEl.toggleClass('tvj-trade-note', !!trade);
      if (!trade) { view.containerEl.removeClass('tvj-show-props'); continue; }
      const item = { file, trade };
      // under the note's title in both reading and editing view; above the note when the title is hidden
      for (const spot of spots.length ? spots : [view.contentEl.firstElementChild]) {
        if (!spot) continue;
        const card = createDiv();
        (isLiquid() ? renderLiquidTradeOverview : renderTradeOverview)(card, trade, {
          edit: () => new NewTradeModal(this.app, this, item).open(),
          share: () => new TradeCardModal(this.app, this, item).open(),
          day: () => new DayReviewModal(this.app, this, trade.date, trade.account ? `account:${trade.account}` : this.todayScope()).open(),
          review: () => new ReviewModal(this.app, this, item).open(),
          removeTag: file instanceof TFile ? (field, value) => this.removeTradeTag(file, field, value) : null,
          togglePlan: file instanceof TFile ? (next) => this.toggleTradePlan(file, next) : null,
          properties: () => { view.containerEl.toggleClass('tvj-show-props', !view.containerEl.hasClass('tvj-show-props')); this.decorateTradeNotes(file); },
          propertiesShown: shown,
        });
        if (spots.length) spot.after(card); else view.contentEl.prepend(card);
      }
    }
  }
  /** Removes a single tag value from a trade note's frontmatter and refreshes every open view + overview card. */
  async removeTradeTag(file, field, value) {
    if (!(file instanceof TFile)) return;
    const low = String(value || '').toLowerCase();
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      if (field === 'playbook' || field === 'exitReason' || field === 'postLoss') {
        delete fm[field];
        return;
      }
      const cur = field === 'setups' ? setupsOf(fm) : (Array.isArray(fm[field]) ? fm[field].map(String) : fm[field] ? [String(fm[field])] : []);
      const next = cur.filter((x) => String(x).toLowerCase() !== low);
      if (next.length) fm[field] = next; else delete fm[field];
      if (field === 'setups') delete fm.setup;
    });
    this.dataCache.clear();
    this.refreshViews();
    this.decorateTradeNotes(file);
  }
  /** Updates followedPlan on a trade note's frontmatter (true, false, or null to clear). */
  async toggleTradePlan(file, next) {
    if (!(file instanceof TFile)) return;
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      if (next === null) delete fm.followedPlan; else fm.followedPlan = next;
    });
    this.dataCache.clear();
    this.refreshViews();
    this.decorateTradeNotes(file);
  }

  /** Shows the today panel: puts it in the right sidebar when it is not open anywhere. */
  async openTodayPanel() {
    const { workspace } = this.app;
    let leaf = workspace.getLeavesOfType(GLANCE_VIEW_TYPE)[0];
    if (!leaf) {
      leaf = workspace.getRightLeaf(false);
      if (!leaf) return;
      await leaf.setViewState({ type: GLANCE_VIEW_TYPE, active: true });
    }
    if (!this.settings.todayPanelAdded) {
      this.settings.todayPanelAdded = true;
      await this.saveData(this.settings);
    }
    workspace.revealLeaf(leaf);
  }
  /** Opens the break screen when today's trades trip the risk circuit breaker (once per trip), or when a break
   *  was still running when Obsidian closed. */
  async checkBreaker() {
    const s = this.settings;
    if (this.breakerOpen) return;
    const show = (trip) => {
      this.breakerOpen = true;
      const m = new BreakerModal(this.app, this, trip);
      const done = m.onClose.bind(m);
      m.onClose = async () => { await done(); this.breakerOpen = false; };
      m.open();
    };
    if (Number(s.breakerUntil) > Date.now() && s.breakerTrip) return show(s.breakerTrip);
    if (!s.breaker || !s.breaker.on) return;
    const trip = breakerTrip(this.getTrades(null, true).map((x) => x.trade), s.breaker, isoDay(new Date()), demoAccountsOf(s.accountInfo));
    if (!trip || trip.key === s.breakerSeen) return;
    s.breakerSeen = trip.key;
    s.breakerTrip = trip;
    s.breakerUntil = Date.now() + 5 * 60000;
    await this.saveData(s);
    show(trip);
  }
  /** Opens the plugin's settings. */
  openSettings() {
    const setting = this.app.setting;
    if (!setting) return;
    setting.open();
    setting.openTabById(this.manifest.id);
  }
  /** The view a "today" shortcut opens: the account of today's latest trade, else the last account you used,
   *  else All accounts. */
  todayScope() {
    const today = isoDay(new Date());
    const mine = this.getTrades().map((x) => x.trade).filter((t) => t.date === today && t.account).sort(byTime);
    if (mine.length) return `account:${mine[mine.length - 1].account}`;
    return this.settings.lastAccount ? `account:${this.settings.lastAccount}` : homeScope(this);
  }
  /** Trades (newest first) and day notes that match a search: { trades: [{ file, trade }], days: [{ file, date,
   *  scope, owner }] }. A trade matches on its symbol, side, date, account, setups, mistakes, tags and what is
   *  written in its note; a day note on its date, whose it is and what is written in it. */
  async searchJournal(query, limit = 50) {
    const out = { trades: [], days: [] };
    if (!String(query || '').trim()) return out;
    for (const x of this.getTrades(null, true).sort((a, b) => byTime(b.trade, a.trade))) {
      if (out.trades.length >= limit) break;
      const t = x.trade;
      const fields = [t.symbol, t.direction, t.date, t.time, t.account, ...(t.setups || []), ...(t.mistakes || []), ...(t.tags || [])].join(' ');
      if (matchesQuery(fields, query) || (x.file instanceof TFile && matchesQuery(`${fields}\n${searchableBody(await this.app.vault.cachedRead(x.file))}`, query))) out.trades.push(x);
    }
    const shared = !!this.settings.dayNotesShared;
    const walk = async (folder) => {
      for (const f of folder.children) {
        if (f instanceof TFolder) { if (!shared) await walk(f); continue; } // per-account notes only show when notes are not shared
        if (!(f instanceof TFile) || f.extension !== 'md' || !/^\d{4}-\d{2}-\d{2}$/.test(f.basename)) continue;
        const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
        const kind = fm.account ? 'account' : fm.group ? 'group' : '';
        const owner = kind ? String(fm[kind]) : '';
        if (!matchesQuery(`${f.basename} ${owner} ${fm.bias || ''} ${fm.outcome || ''}\n${searchableBody(await this.app.vault.cachedRead(f))}`, query)) continue;
        out.days.push({ file: f, date: f.basename, owner, scope: kind ? `${kind}:${owner}` : 'all' });
      }
    };
    const days = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Days`));
    if (days instanceof TFolder) await walk(days);
    out.days.sort((a, b) => b.date.localeCompare(a.date) || a.owner.localeCompare(b.owner));
    out.days = out.days.slice(0, limit);
    return out;
  }

  /** Downloads the video behind a link into the folder `dir` with yt-dlp: { file } with where it is, or
   *  { error, missing } (`missing`: yt-dlp is not installed). */
  async fetchVideo(url, dir, name) {
    const s = this.settings;
    const ffBin = resolveToolBinary(s.ffmpeg);
    const got = await runTool(s.ytdlp, [...(ffBin && ffBin !== DEFAULT_SETTINGS.ffmpeg ? ['--ffmpeg-location', ffBin] : []), ...ytArgs(url, dir, s.videoFormat, name)]);
    if (got.ok && got.out.trim()) return { file: got.out.trim().split('\n').pop().trim() };
    return { missing: !!got.missing, error: got.missing ? tx('yt-dlp not found: set its path in the plugin settings') : (got.err.trim().split('\n').pop() || '?') };
  }

  /** The post an Instagram share link leads to ('https://www.instagram.com/reel/<id>/'), from where it redirects
   *  or, when it does not, from the page's own address in it (og:url, canonical); '' when it cannot be learned.
   *  Desktop only: the redirects are read with Node, which (unlike a web request) shows where they go. */
  async followInstagramShare(link) {
    const https = window.require('https');
    const get = (url) => new Promise((resolve) => {
      const req = https.get(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15', Accept: 'text/html' }, timeout: 15000 }, (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (d) => { if (body.length < 500000) body += d; });
        res.on('end', () => resolve({ location: res.headers.location || '', body }));
      });
      req.on('timeout', () => req.destroy(new Error('timed out')));
      req.on('error', () => resolve(null));
    });
    let url = String(link).trim();
    for (let hop = 0; hop < 5; hop++) {
      const res = await get(url);
      if (!res) return '';
      if (res.location) {
        const next = new URL(res.location, url).href;
        const post = instagramPost(new URL(next).pathname === '/accounts/login/' ? new URL(next).searchParams.get('next') : next);
        if (post) return post;
        url = next;
        continue;
      }
      const named = (res.body.match(/property="og:url" content="([^"]+)"/) || [])[1] || (res.body.match(/rel="canonical" href="([^"]+)"/) || [])[1];
      return instagramPost(named);
    }
    return '';
  }

  /** Saves the video behind a link into <folder>/Videos with yt-dlp, and embeds it in the note being edited. */
  async downloadVideo(url) {
    if (!isVideoUrl(url)) { new Notice(tx('Not a valid http(s) link')); return; }
    if (!canRunTools(this.app)) { new Notice(tx('Downloading videos works on desktop only')); return; }
    const folder = normalizePath(`${this.settings.folder}/Videos`);
    await this.ensureFolder(folder);
    const editor = this.app.workspace.activeEditor && this.app.workspace.activeEditor.editor;
    const busy = new Notice(tx('Downloading video…'), 0);
    const got = await this.fetchVideo(url, this.app.vault.adapter.getFullPath(folder));
    busy.hide();
    if (!got.file) { new Notice(`${tx('Download failed')}: ${got.error}`, 10000); return; }
    const name = window.require('path').basename(got.file);
    if (editor) editor.replaceSelection(`![[${name}]]\n`);
    new Notice(`${tx('Saved')} ${folder}/${name}`);
  }

  /** Downloads the video behind a YouTube or TikTok link and makes it the flex card's video file, so the card
   *  plays it with its sound and Save video renders it at its full size. true / false as setCardPicture; null
   *  when the video could not be downloaded (no yt-dlp, a private video…) and the link has to play in a frame. */
  async cardVideoFromLink(link, take) {
    const fs = window.require('fs'), path = window.require('path');
    const dir = fs.mkdtempSync(path.join(window.require('os').tmpdir(), 'tvj-'));
    const busy = new Notice(tx('Downloading video…'), 0);
    try {
      if (isInstagramShare(link)) link = (await this.followInstagramShare(link)) || link;
      const got = await this.fetchVideo(link, dir, 'card.%(ext)s');
      if (!got.file) {
        // Instagram gives some posts only to someone logged in (a private account, an age limit)
        const login = /instagram/i.test(link) && /log(ged)?[ -]?in|cookies|not granting access|empty media/i.test(got.error) ? ` ${tx('(Instagram only shows this post to someone logged in: it may be private.)')}` : '';
        if (!got.missing) new Notice(`${tx('Download failed')}: ${got.error}${login}`, 12000);
        else if (!isTikTok(link) && !youtubeTarget(link)) notify('yt-dlp not found: set its path in the plugin settings'); // only yt-dlp reads other sites
        return null;
      }
      const file = await this.playableVideo(got.file);
      const read = async () => { const b = fs.readFileSync(file); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
      const picked = { name: path.basename(file), size: fs.statSync(file).size, arrayBuffer: read };
      return await (take ? take(picked) : this.setCardPicture(picked));
    } catch (e) {
      console.error('TrueVision Journal: could not use the video behind a link', e);
      new Notice(`${tx('Download failed')}: ${e.message}`, 10000);
      return null;
    } finally {
      busy.hide();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  /** A downloaded video as one Obsidian can show. TikTok serves its sharpest picture as H.265, which Obsidian
   *  plays as sound with no picture: ffmpeg turns that into H.264 at the same size. Resolves to the file to use
   *  (the one given when nothing had to be done, or ffmpeg is missing). */
  async playableVideo(file) {
    const seen = await runTool(this.settings.ffmpeg, ['-hide_banner', '-i', file]);
    if (!isH265(seen.err)) return file;
    const out = file.replace(/\.[^.\\/]+$/, '-h264.mp4');
    return (await runTool(this.settings.ffmpeg, h264Args(file, out))).ok ? out : file;
  }

  /** Save video without recording: ffmpeg lays the card (drawn see-through by `overlay(canvas)`) over the video
   *  file itself and writes an MP4 where clips go, at the video's own size (see renderSize), whole, with its
   *  sound. `progress(0..1)` is told how far it is. Resolves to whether the video was written.
   *  `counted`: the card's numbers count up over the video's first seconds — `overlay(canvas, progress)` is then
   *  drawn once per frame of the count (see countProgress), and the last picture stays on to the end. */
  async renderCardVideo(file, video, overlay, title, progress, counted, size, crop) {
    const fs = window.require('fs'), path = window.require('path');
    // `size`: the card's own [width, height] when it is not the flex card's (the chart card's tall sizes)
    const [cw, ch] = size || [CARD_W, CARD_H];
    const [w, h] = renderSize(video.videoWidth, video.videoHeight, cw, ch);
    const sheet = document.createElement('canvas');
    sheet.width = w;
    sheet.height = h;
    sheet.getContext('2d').scale(w / cw, h / ch);
    const RATE = 30;
    // `counted`: the card moves for COUNT_LENGTH seconds (true), or for that many seconds (a number: the chart card)
    const length = typeof counted === 'number' ? counted : COUNT_LENGTH;
    const frames = counted ? Math.ceil(length * RATE) + 1 : 1;
    const base = path.join(window.require('os').tmpdir(), `tvj-card-${Date.now()}`);
    const pngs = [];
    try {
      for (let i = 0; i < frames; i++) {
        const moving = counted && i < frames - 1;
        overlay(sheet, moving ? countProgress(i / RATE) : null, moving ? i / RATE : null);
        const blob = await new Promise((resolve) => sheet.toBlob(resolve, 'image/png'));
        const png = counted ? `${base}-${String(i).padStart(3, '0')}.png` : `${base}.png`;
        fs.writeFileSync(png, Buffer.from(await blob.arrayBuffer()));
        pngs.push(png);
      }
      const folder = this.gifFolder();
      fs.mkdirSync(folder, { recursive: true });
      const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
      const out = path.join(folder, `${stamp} ${safeName(title)}.mp4`);
      const dur = Number.isFinite(video.duration) ? video.duration : 0;
      const range = crop && typeof vcVideoClipRange === 'function' ? vcVideoClipRange(dur, crop) : { start: 0, end: dur, length: dur };
      const rect = crop && typeof vcVideoCropRect === 'function' ? vcVideoCropRect(video.videoWidth, video.videoHeight, w, h, crop) : null;
      const even = (v) => Math.max(2, Math.floor(v / 2) * 2);
      const ffCrop = rect ? { sx: Math.max(0, Math.round(rect.sx)), sy: Math.max(0, Math.round(rect.sy)), cw: even(rect.cw), ch: even(rect.ch) } : null;
      const trimmed = dur > 0 && (range.start > 0.01 || range.end < dur - 0.05);
      const clipLen = range.length > 0 ? range.length : dur;
      const sheetArg = counted ? `${base}-%03d.png` : pngs[0];
      const ffOpts = { ...(ffCrop ? { crop: ffCrop } : {}), ...(trimmed ? { start: range.start, duration: clipLen } : {}) };
      const got = await runTool(this.settings.ffmpeg, ffmpegArgs(this.app.vault.adapter.getFullPath(file.path), sheetArg, out, w, h, counted ? RATE : 0, ffOpts), (text) => {
        const m = text.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
        if (m && clipLen > 0) progress(Math.min(1, (m[1] * 3600 + m[2] * 60 + Number(m[3])) / clipLen));
      });
      if (!got.ok) {
        new Notice(got.missing ? tx('ffmpeg not found: the card is recorded instead') : `${tx('The video could not be rendered')}: ${got.err.trim().split('\n').pop()}`, 10000);
        return false;
      }
      this.lastGif = out;
      notify(`Saved: ${out}`);
      return true;
    } catch (e) {
      return false;
    } finally {
      for (const png of pngs) fs.rm(png, { force: true }, () => {});
    }
  }

  /** Neo Graphite's own profit and loss: neon green and hot coral on the dark plate, deeper on a light one.
   *  Obsidian's light / dark switch re-runs it (css-change), so the pair follows the mode. */
  applyGraphitePnl() {
    const neo = this.settings.uiLook === 'neo' || this.settings.uiLook === 'keycap';
    if (!neo || neoSchemeOf(this.settings) !== 'graphite') return;
    const [up, down] = document.body.classList.contains('theme-dark') ? NEO_GRAPHITE_PNL.dark : NEO_GRAPHITE_PNL.light;
    bodyVar('--tvj-up', up);
    bodyVar('--tvj-down', down);
  }

  /** 'auto' follows the language Obsidian itself is set to. */
  applyLanguage() {
    const choice = this.settings.language;
    const obsidian = (window.localStorage.getItem('language') || (window.moment && window.moment.locale()) || 'en').toLowerCase();
    LANG = choice === 'vi' || (choice !== 'en' && obsidian.startsWith('vi')) ? 'vi' : 'en';
    this.relabelCommands();
  }
  /** The command palette names follow the language when it changes (they were fixed at start-up): the English name of each command is kept
   *  the first time (a Vietnamese start-up name is turned back through the dictionary), then every name is re-said in the language in use. */
  relabelCommands() {
    for (const [el, en] of this.ribbons || []) if (el && el.setAttr) { el.setAttr('aria-label', tx(en)); el.setAttr('title', tx(en)); }
    const commands = this.app && this.app.commands && this.app.commands.commands;
    if (!commands || !this.manifest) return;
    const prefix = `${this.manifest.name}: `;
    this.commandEnglish = this.commandEnglish || {};
    for (const c of Object.values(commands)) {
      if (!c.id || !c.id.startsWith(`${this.manifest.id}:`)) continue;
      const bare = String(c.name).startsWith(prefix) ? String(c.name).slice(prefix.length) : String(c.name);
      if (!this.commandEnglish[c.id]) this.commandEnglish[c.id] = englishOf(bare);
      c.name = prefix + tx(this.commandEnglish[c.id]);
    }
  }

  /** Writes the chosen theme / colours onto <body>; with everything on "auto" it removes them all. */
  /** Liquid's dock: a glass bar floating at the bottom of the window while a journal screen fills the middle, with
   *  the everyday actions (a new trade, the trades to review, today's day review, import, Style, Settings) */
  /** centres the dock over the main area (not the window), so open sidebars don't push it off the middle */
  placeDock() {
    const dock = this.lqDock;
    const root = this.app.workspace.rootSplit && this.app.workspace.rootSplit.containerEl;
    if (!dock || !root || !root.getBoundingClientRect) return;
    const r = root.getBoundingClientRect();
    if (r.width) dock.style.setProperty('--tvj-dock-x', `${Math.round(r.left + r.width / 2)}px`);
    // lab: the side capsule keeps to the right edge of the main area, never over the right sidebar
    const win = dock.ownerDocument && dock.ownerDocument.defaultView;
    if (r.width && win) dock.style.setProperty('--tvj-dock-r', `${Math.max(0, Math.round(win.innerWidth - r.right)) + 14}px`);
  }
  liquidDock(on) {
    visionHud(this, on && isLiquid()); // the mood canvas and the time-of-day skin follow the dock
    if (!on || !document.body.createDiv) { if (this.lqDock) this.lqDock.remove(); this.lqDock = null; return; }
    if (!this.lqDock || !this.lqDock.isConnected) { this.lqDock = document.body.createDiv({ cls: 'tvj-lq-dock vk-dock' }); this.lqDockSig = null; } // the shell keeps its place rules (.tvj-lq-dock); what is inside is the kit's
    const dock = this.lqDock;
    const pending = this.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
    const leaf = this.app.workspace.getMostRecentLeaf ? this.app.workspace.getMostRecentLeaf() : null;
    const here = leaf && leaf.view && leaf.view.getViewType ? leaf.view.getViewType() : '';
    const dashTab = here === VIEW_TYPE && leaf.view.tab;
    // the dock is drawn again only when what it shows changed (the review count, the screen in front, the theme, the language): the layout
    // and active-tab events fire on every switch of page, and an unchanged dock rebuilt each time was a flicker of its own
    const prio = isPriority(this.settings);
    const sig = `${pending}|${here}|${dashTab || ''}|${LANG}|${BUILD_LOOK}|${prio ? 'prio' : ''}|${this.nowPlaying ? 1 : 0}`; // (whether it plays is painted in place, never part of this)
    this.placeDock();
    if (this.lqDockSig === sig) return;
    this.lqDockSig = sig;
    dock.empty();
    if (!this.lqDockWatch) {
      this.lqDockWatch = true;
      const place = () => this.placeDock();
      this.registerEvent(this.app.workspace.on('layout-change', place));
      this.registerEvent(this.app.workspace.on('resize', place));
      // and every frame while a side panel slides open or shut, so the rail travels with the page
      const area = this.app.workspace.rootSplit && this.app.workspace.rootSplit.containerEl;
      if (area && typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(place);
        ro.observe(area);
        this.register(() => ro.disconnect());
      }
    }
    const item = (icon, label, run, badge) => vkDockItem(dock, icon, tx(label), run, badge);
    item('plus', 'New trade', () => new NewTradeModal(this.app, this).open());
    item('clipboard-check', 'Review', () => new PendingTradeSuggest(this.app, this).open(), pending);
    item('calendar-days', 'Day review', () => new DayReviewModal(this.app, this, isoDay(new Date()), this.todayScope()).open());
    item('calendar', 'Calendar', () => this.openDashboardTab('calendar'));
    vkDockSep(dock);
    item('download', 'Import', () => new ImportCsvModal(this.app, this).open());
    item('palette', 'Style', () => this.openStyle());
    const music = item('music', 'Music', () => this.openView(MUSIC_VIEW_TYPE));
    music.addClass('vk-dock-music');
    if (this.nowPlaying) {
      // a small play / pause beside Music while a song is loaded; paintDockMusic changes its icon in place
      const toggle = dock.createEl('button', { cls: 'vk-dock-item vk-dock-music-toggle' });
      toggle.addEventListener('click', () => this.toggleMusic());
    }
    item('settings', 'Settings', () => this.openSettings());
    // lab: the rail shows each name itself, so Obsidian's tooltip (drawn for aria-label) is not wanted; the name stays readable as text
    if (dock.querySelectorAll) for (const b of dock.querySelectorAll('.vk-dock-item')) b.removeAttribute('aria-label');
    this.paintDockMusic(true);
    // a narrow window: a bottom tab bar instead (the screens, then More), with New trade as a round button above it
    const tab = (icon, label, run, on, badge) => {
      const b = vkDockTab(dock, icon, tx(label), run, on, badge);
      // "Bảng điều khiển" is too wide for a phone tab; the tab keeps the full name as its label
      if (LANG === 'vi' && label === 'Dashboard') b.querySelector('.vk-dock-label')?.setText('Tổng quan');
      return b;
    };
    if (prio) {
      tab('activity', 'Session', () => this.openDashboardTab('overview'), here === VIEW_TYPE && dashTab !== 'analytics' && dashTab !== 'calendar');
      tab('notebook-pen', 'Journal', () => this.openView(JOURNAL_VIEW_TYPE), here === JOURNAL_VIEW_TYPE);
      tab('wallet', 'Accounts', () => this.openView(ACCOUNTS_VIEW_TYPE), here === ACCOUNTS_VIEW_TYPE);
      tab('compass', 'Strategy', () => this.openView(LOGIC_VIEW_TYPE), here === LOGIC_VIEW_TYPE);
      tab('ellipsis', 'More', () => new LiquidMoreModal(this.app, this).open(), false, pending);
    } else {
      tab('layout-dashboard', 'Dashboard', () => this.openDashboardTab('overview'), here === VIEW_TYPE && dashTab !== 'analytics' && dashTab !== 'calendar');
      tab('notebook-pen', 'Journal', () => this.openView(JOURNAL_VIEW_TYPE), here === JOURNAL_VIEW_TYPE);
      tab('chart-column', 'Analytics', () => this.openDashboardTab('analytics'), dashTab === 'analytics');
      tab('calendar', 'Calendar', () => this.openDashboardTab('calendar'), dashTab === 'calendar');
      tab('ellipsis', 'More', () => new LiquidMoreModal(this.app, this).open(), false, pending);
    }
    vkDockFab(dock, 'plus', tx('New trade'), () => new NewTradeModal(this.app, this).open());
  }

  /** The rail's Music button and its play / pause follow the music without drawing the rail again: only the icon, the
   *  name and the lit state change. (A song appearing or going is a different rail: the signature sees it.) */
  paintDockMusic(force) {
    const dock = this.lqDock;
    if (!dock || !dock.isConnected || !dock.querySelector) return;
    const toggle = dock.querySelector('.vk-dock-music-toggle');
    if (!!toggle !== !!this.nowPlaying) { if (!force) this.liquidDock(true); return; }
    const playing = !!(this.nowPlaying && this.nowPlaying.playing);
    const music = dock.querySelector('.vk-dock-music');
    if (music) music.classList.toggle('is-playing', playing);
    if (toggle && toggle.dataset.playing !== String(playing)) {
      toggle.dataset.playing = String(playing);
      toggle.empty();
      setIcon(toggle.createSpan({ cls: 'vk-dock-icon' }), playing ? 'pause' : 'play');
      toggle.setAttribute('aria-label', tx(playing ? 'Pause the music' : 'Play the music'));
    }
  }

  /** Style: Liquid's Appearance sheet in the Liquid look, the Style dialog in the others */
  openStyle() {
    this.openOnce('style', () => new (isLiquid() ? LiquidStyleModal : StyleModal)(this.app, this));
  }
  /** Opens a dialog unless the one from the same command is still open (running a command twice no longer stacks a second copy). */
  openOnce(key, make) {
    this.onceModals = this.onceModals || {};
    const open = this.onceModals[key];
    if (open && open.containerEl && open.containerEl.isConnected) {
      // already open in this window: bring it back. Open in another window (a page dragged out on its own): close it
      // there and open it here, where the command was run, or the command would seem to do nothing
      const here = typeof activeDocument !== 'undefined' ? activeDocument : document;
      if (open.containerEl.ownerDocument === here) return open;
      try { open.close(); } catch (e) { /* that window is going away */ }
    }
    const modal = make();
    this.onceModals[key] = modal;
    modal.open();
    return modal;
  }

  /** The screen open in the main area, as the key navScreens uses ('analytics' for the dashboard's numbers tab), or ''. */
  currentScreen() {
    const ws = this.app.workspace;
    const leaf = ws.getMostRecentLeaf ? ws.getMostRecentLeaf(ws.rootSplit) : null;
    const view = leaf && leaf.view;
    const type = view && view.getViewType ? view.getViewType() : '';
    return type === VIEW_TYPE && (view.tab === 'analytics' || view.tab === 'calendar') ? view.tab : type;
  }
  /** Opens a screen from navScreens (Analytics is the dashboard on its numbers tab, Dashboard its overview). */
  openScreen(type) {
    if (type === 'analytics' || type === 'calendar') return this.openDashboardTab(type);
    if (type === VIEW_TYPE) return this.openDashboardTab('overview');
    return this.openView(type);
  }
  /** Vision's top bar always keeps its screen tabs: the left panel is an extra (search, reviews, tools), never the only way to move around.
   *  The class that once hid the tabs while the panel showed is cleared here, whatever an older run left on <body>. */
  syncSideNav() {
    bodyClass('tvj-lq-sidenav', false);
  }

  /** Liquid's three-column frame on <body> (see liquidFrameOn and styles.css), from the main area's newest tab */
  frameLiquid(settled) {
    const ws = this.app.workspace;
    if (!ws.layoutReady) return; // during start-up the frame stays as it was put (from the saved layout): switching it off and on again is the flash
    const leaf = ws.getMostRecentLeaf ? ws.getMostRecentLeaf(ws.rootSplit) : null;
    // the saved state names the screen even while Obsidian has not drawn it yet (a leaf's view can still be a placeholder)
    const type = leaf ? ((leaf.getViewState && leaf.getViewState().type) || (leaf.view && leaf.view.getViewType ? leaf.view.getViewType() : '')) : '';
    const on = liquidFrameOn(lookOf(this.settings), type);
    // opening a screen in a new tab passes through a blank tab for a moment: the frame (and the dock and strip with it) holds
    // while the frame is up, instead of dropping and coming back a frame later. A blank tab that stays is let go of after a beat.
    if (!settled && !on && type === 'empty' && document.body.classList.contains && document.body.classList.contains('tvj-lq-frame')) {
      calmLater('frame', 220, () => this.frameLiquid(true));
      return;
    }
    window.clearTimeout(CALM_TIMERS.get('frame'));
    bodyClass('tvj-lq-frame', on);
    if (this.frameSaved !== on) {
      this.frameSaved = on;
      try { window.localStorage.setItem('tvj-lq-frame', on ? '1' : '0'); } catch (e) { /* no storage */ }
    }
    this.liquidDock(on);
    this.syncSideNav();
    this.syncEdge(lookOf(this.settings) === 'liquid');
    this.syncIslandWordmark(on);
  }

  /** iPhone Dynamic Island Easter egg: conceals the bold VISION wordmark directly behind the hardware pill so it reveals cleanly on iOS screenshots. */
  syncIslandWordmark(on) {
    if (typeof document === 'undefined' || !document.body) return;
    const existing = document.getElementById('tvj-island-wordmark');
    const mobile = !!(this.app && this.app.isMobile) || document.body.classList.contains('is-mobile');
    if (!on || !mobile || !isLiquid()) { if (existing) existing.remove(); return; }
    let el = existing;
    if (!el) {
      el = document.body.createDiv({ cls: 'tvj-island-wordmark', attr: { id: 'tvj-island-wordmark', 'aria-hidden': 'true' } });
      el.setText('VISION');
    }
    // CSS custom properties keep literal "env(...)" strings; a real layout property (paddingTop) resolves safe-area-inset-top in px
    let safeTop = 0;
    try {
      const probe = document.createElement('div');
      probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;padding-top:env(safe-area-inset-top, 0px);pointer-events:none;visibility:hidden;';
      document.body.appendChild(probe);
      safeTop = parseFloat(window.getComputedStyle(probe).paddingTop) || 0;
      probe.remove();
    } catch (e) { safeTop = 0; }
    el.classList.toggle('is-island', safeTop >= 48);
  }

  /** Full screen like Helium (desktop): under Vision's look, on every tab, Obsidian's ribbon, side panels and top bars
   *  wait off screen and slide in from their edge. Closed panels are opened so there is something to slide in, and put
   *  back on the way out. */
  syncEdge(wanted) {
    if (typeof document === 'undefined' || !document.body.classList.toggle) return;
    const on = !!wanted && this.settings.edgeHide !== false && !this.app.isMobile;
    document.body.classList.toggle('tvj-edge', on);
    const ws = this.app.workspace;
    if (on && !this.edgeOpened) {
      this.edgeOpened = [ws.leftSplit, ws.rightSplit].filter((s) => s && s.collapsed && s.expand);
      this.edgeOpened.forEach((s) => s.expand());
    } else if (!on && this.edgeOpened) {
      this.edgeOpened.forEach((s) => s.collapse());
      this.edgeOpened = null;
      ['left', 'right', 'top'].forEach((side) => document.body.classList.remove(`tvj-edge-${side}`));
    }
    this.syncWindowButtons();
  }

  /** The Mac's close, minimise and zoom buttons go away with the top bar and come back with it. */
  syncWindowButtons() {
    if ((this.app && this.app.isMobile) || (typeof document !== 'undefined' && document.body && document.body.classList.contains('is-mobile'))) return;
    const show = !document.body.classList.contains('tvj-edge') || document.body.classList.contains('tvj-edge-top');
    if (this.buttonsShown === show) return;
    this.buttonsShown = show;
    try {
      const electron = typeof window !== 'undefined' && typeof window.require === 'function' ? window.require('electron') : null;
      const win = electron && electron.remote && electron.remote.getCurrentWindow ? electron.remote.getCurrentWindow() : null;
      if (!win || !win.setWindowButtonVisibility) return;
      win.setWindowButtonVisibility(show);
      // shown again, macOS puts them back a few pixels off Obsidian's spot until it is set once more
      const at = show && win.getWindowButtonPosition && win.getWindowButtonPosition();
      if (at) win.setWindowButtonPosition(at);
    } catch (e) { /* not a Mac desktop */ }
  }

  /** The pointer at (x, y) decides which edges are out. A menu or a drag in progress holds what is already out. */
  edgePointer(x, y, held) {
    const body = document.body;
    const waits = this.edgeWaits || (this.edgeWaits = {});
    const drop = (side) => { window.clearTimeout(waits[side]); delete waits[side]; };
    if (!body.classList.contains('tvj-edge') || held || document.querySelector('.menu')) { Object.keys(waits).forEach(drop); return; }
    const width = (s) => { const el = document.querySelector(s); return el ? el.offsetWidth : 0; };
    const strip = document.querySelector('.mod-root .workspace-tab-header-container'); // the top bar: it stays out while the pointer is on it
    const title = document.querySelector('.mod-root .workspace-leaf.mod-active .view-header'); // a note's title row comes down with it
    [['left', x, width('.side-dock-ribbon') + width('.mod-left-split'), 10], ['right', window.innerWidth - x, width('.mod-right-split'), 10], ['top', y, (strip ? strip.offsetHeight : 40) + (title ? title.offsetHeight : 0), 18]] // zones: out to the page's outline
      .forEach(([side, d, size, zone]) => {
        const cls = `tvj-edge-${side}`, was = body.classList.contains(cls);
        if (!edgeShown(was, d, size, zone)) { drop(side); body.classList.remove(cls); }
        else if (!was && !waits[side]) waits[side] = window.setTimeout(() => { delete waits[side]; if (!body.classList.contains('tvj-edge')) return; body.classList.add(cls); this.syncWindowButtons(); }, EDGE_DWELL);
      });
    this.syncWindowButtons();
  }

  async toggleEdgeHide() {
    this.settings.edgeHide = this.settings.edgeHide === false;
    await this.saveData(this.settings);
    this.syncEdge(lookOf(this.settings) === 'liquid');
  }

  /** At launch Obsidian can draw the restored screens before it has loaded styles.css (half-styled: no glass,
   *  clipped radar labels). Until the sheet's marker (--tvj-sheet on body) shows, the screens are hidden; then they are
   *  redrawn, measured with the real styles. */
  whenStyled() {
    if (typeof getComputedStyle !== 'function' || !document.head) return;
    const ready = () => getComputedStyle(document.body).getPropertyValue('--tvj-sheet').trim() === '1';
    if (ready()) return;
    const hold = document.createElement('style');
    // the side panels and, in Vision, the rest of the window are held too: drawn before the sheet they showed as an old,
    // unstyled list (system font, bare buttons) with Obsidian's ribbon, tabs and splits out, for a moment at launch or update
    const edges = BUILD_LOOK === 'liquid' && !this.app.isMobile ? ', .workspace, .status-bar' : ''; // Vision: the whole window waits (the start-up film covers it)
    hold.textContent = `.tvj-dashboard, .tvj-panel${edges} { visibility: hidden !important; }`;
    document.head.appendChild(hold);
    this.register(() => hold.remove());
    const started = Date.now();
    // a screen only needs a redraw when it was drawn before the sheet was there. Obsidian adds the sheet before it restores the
    // screens, so usually none was: watching what is drawn while the sheet is missing skips the redraw (a second, visible load
    // of the same screen, every entrance played twice) in that usual case.
    let drawnEarly = false;
    const watch = typeof MutationObserver === 'function' ? new MutationObserver((records) => {
      if (drawnEarly || ready()) return;
      drawnEarly = records.some((r) => r.target && r.target.closest && r.target.closest('.tvj-dashboard'));
    }) : null;
    if (watch) watch.observe(document.body, { childList: true, subtree: true });
    else drawnEarly = true;
    const check = () => {
      if (!ready() && Date.now() - started < 5000) { window.requestAnimationFrame(check); return; }
      if (watch) watch.disconnect();
      hold.remove();
      this.applyStyle();
      if (drawnEarly) this.app.workspace.onLayoutReady(() => this.refreshViews());
    };
    window.requestAnimationFrame(check);
  }

  applyStyle() {
    const values = styleValues(this.settings);
    for (const key of STYLE_VARS) {
      bodyVar(`--tvj-${key}`, values[key]);
    }
    // (tvj-custom is set once, below, with the Neo finishes: setting it here and again later took it off and put it back)
    // the theme owns its scheme (see styles.css, "the theme owns its scheme"): its light or dark text and surfaces
    // reach Vision's screens, panels, dock and dialogs whatever Obsidian's own mode is
    const ownScheme = themeScheme(themeOf(this.settings.theme));
    bodyAttr('data-tvj-scheme', ownScheme || null);
    // Midnight is the strict black-and-white canvas; don't let Liquid's ambient colour washes tint its background.
    const monochromeCanvas = this.settings.theme === 'liquidMidnight';
    for (const key of ['--lq-wash-a', '--lq-wash-b', '--lq-wash-c']) bodyVar(key, monochromeCanvas ? 'transparent' : null);
    // light cards (Obsidian's light theme, or a custom theme whose cards are light): the gain and lose accents go deeper to stay readable
    const cardColor = values.card || '';
    bodyClass('tvj-lq-lightcards', /^#[0-9a-f]{6}$/i.test(cardColor) ? hexLight(cardColor) > 0.55 : !!(document.body.classList.contains && document.body.classList.contains('theme-light')));
    // Settings → Style: the typeface and the corners, as attributes on <body> (see styles.css)
    bodyAttr('data-tvj-type', typeStyleOf(this.settings.typeStyle)); // the dropped faces fall back to Inter
    bodyAttr('data-tvj-signature', this.settings.theme === 'liquidVisionPriority' ? 'priority' : ''); // the one theme that gilds its keys
    bodyAttr('data-tvj-shape', ['soft', 'compact', 'pill'].includes(this.settings.shapeStyle) ? this.settings.shapeStyle : 'soft');
    // Settings → Style → Look: Neo rebuilds every screen as grainy spec posters: rounded plates, drawn lettering,
    // contour-line art and one neon accent (see styles.css and 09b-neo-type.js). Keycap was its first try.
    const neo = this.settings.uiLook === 'neo' || this.settings.uiLook === 'keycap';
    bodyAttr('data-tvj-look', lookOf(this.settings));
    if (this.app && this.app.workspace) this.frameLiquid();
    // Neo's Volt finish: a light-grey case with volt and purple, whatever theme Obsidian or the journal is set to
    const scheme = neoSchemeOf(this.settings);
    const schemeChanged = NEO_SCHEME !== scheme;
    NEO_SCHEME = scheme;
    bodyAttr('data-tvj-neo-scheme', scheme);
    const flavor = scheme === 'volt' ? voltFlavorOf(this.settings) : 'none';
    const flavorChanged = this.voltFlavorNow !== undefined && this.voltFlavorNow !== flavor;
    this.voltFlavorNow = flavor;
    bodyAttr('data-tvj-volt-flavor', flavor);
    if (scheme === 'volt') neoHalftoneDefs();
    const own = scheme === 'volt' ? NEO_VOLT_VARS : scheme === 'archive' ? NEO_ARCHIVE_VARS : null;
    if (own) for (const [key, value] of Object.entries(own)) bodyVar(`--tvj-${key}`, value);
    else for (const key of ['hover', 'hairline']) bodyVar(`--tvj-${key}`, null);
    this.applyGraphitePnl();
    // Settings → Style's extras (glass, chips, colours, cursor, currency) write many values to <body>: they run when a setting changed, not on every pass
    // (Neo's own colours are written just above and the extras sit on top of them, so there it always runs)
    const extrasKey = neo ? '' : JSON.stringify(this.settings);
    if (!extrasKey || this.extrasKey !== extrasKey) { this.extrasKey = extrasKey; applyAppearanceExtras(this.settings, this); }
    bodyClass('tvj-custom', !!themeOf(this.settings.theme) || !!own);
    NEO_ACCENT = scheme === 'volt' ? NEO_VOLT : scheme === 'archive' ? NEO_ARCHIVE : neoAccentOf(this.settings.neoAccent);
    const markKey = !neo ? 'classic' : scheme === 'volt' && flavor === 'chrome' ? 'voltChrome' : scheme;
    if (this.markScheme !== markKey) this.applyMark(markKey);
    if (neo) {
      const dark = (document.body.classList.contains('theme-dark') && scheme !== 'volt') || scheme === 'archive';
      bodyVar('--tvj-neo-acc', NEO_ACCENT);
      if (this.neoArtKey !== `${NEO_ACCENT}${dark}${scheme}`) {
        this.neoArtKey = `${NEO_ACCENT}${dark}${scheme}`;
        const [ink, inkCard, stroke] = scheme === 'volt' ? ['rgba(58, 28, 140, 0.11)', 'rgba(58, 28, 140, 0.1)', 'rgba(74, 31, 160, 0.38)']
          : scheme === 'archive' ? ['rgba(244, 244, 240, 0.05)', 'rgba(244, 244, 240, 0.045)', 'rgba(226, 255, 0, 0.32)']
          : dark ? ['rgba(214,236,240,0.15)', 'rgba(214,236,240,0.14)', NEO_ACCENT] : ['rgba(30,34,60,0.13)', 'rgba(30,34,60,0.12)', NEO_ACCENT];
        bodyVar('--tvj-neo-art', neoContourArt(ink, stroke));
        bodyVar('--tvj-neo-art-card', neoContourArt(inkCard, stroke, 3));
        bodyVar('--tvj-neo-grain', neoGrainArt(dark));
      }
    } else {
      bodyVar('--tvj-neo-acc', null);
      bodyVar('--tvj-neo-art', null);
      bodyVar('--tvj-neo-art-card', null);
      bodyVar('--tvj-neo-grain', null);
      this.neoArtKey = '';
    }
    if ((schemeChanged || flavorChanged) && this.wallpaperReady) this.applyWallpaper(); // Volt's matte case takes the background's place; its Chrome flavour gives it back to the liquid metal
    // Settings → Motion: light motion drops the costliest effects (see motionLevel)
    MOTION_CHOICE = ['full', 'light', 'reduced'].includes(this.settings.motion) ? this.settings.motion : 'auto';
    bodyClass('tvj-motion-full', MOTION_CHOICE === 'full');
    bodyClass('tvj-light', motionLevel() === 'light');
    bodyClass('tvj-motion-still', motionLevel() === 'still');
    if (typeof Event !== 'undefined') document.dispatchEvent(new Event('tvj-motion-change'));
    // Hide P&L: every amount of money on the journal's screens is blurred (the eye key in the tab bar)
    bodyClass('tvj-hide-money', !!this.settings.hideMoney);
    this.watchMoney(!!this.settings.hideMoney);
    if (metalOn(this.settings) && this.metalCanvases) syncMetal(this); // an Accent-tinted metal follows a new accent
    if (this.wallpaperReady) syncWallTone(this); // a new theme or text tone changes what the picture needs
    if (typeof visionMark === 'function') visionMark(); // 38h: the Vision marks on <body> follow the look
    if (this.lqDock && this.lqDock.isConnected) this.liquidDock(true);
  }

  /** The journal's mark in the look in use (JOURNAL_MARKS): Classic's TJ and star, Graphite's ringed plate, Volt's keycap (Volt Chrome's Halo),
   *  Archive's cropped TJ with the lime block. Re-registered under
   *  the same names, then redrawn where it already shows: the ribbon, the side panel and the journal's tabs. */
  applyMark(key) {
    this.markScheme = key;
    if (typeof addIcon !== 'function') return;
    const [plain, starred] = JOURNAL_MARKS[key] || JOURNAL_MARKS.classic;
    addIcon(ICON_ID, plain);
    addIcon(ICON_STAR_ID, starred);
    const redraw = (el, id) => { if (el && el.empty) { el.empty(); setIcon(el, id); } };
    redraw(this.ribbonMark, ICON_ID);
    if (document.querySelectorAll) document.querySelectorAll('.tvj-panel-mark').forEach((el) => redraw(el, ICON_STAR_ID));
    if (this.app && this.app.workspace && this.app.workspace.iterateAllLeaves) {
      this.app.workspace.iterateAllLeaves((leaf) => {
        const view = leaf.view;
        if (view && view.getIcon && view.getIcon() === ICON_ID) redraw(leaf.tabHeaderInnerIconEl, ICON_ID);
      });
    }
  }

  /** Puts the uploaded background picture (Style panel) behind every screen of the plugin, or takes it away. */
  async applyWallpaper() {
    // Liquid metal takes the picture's place while it is on, under the same wash and frosted cards (see syncMetal)
    this.wallpaperReady = true;
    const run = this.wallpaperRun = (this.wallpaperRun || 0) + 1; // an older pass still reading a picture must not land after a newer one
    const volt = neoSchemeOf(this.settings) === 'volt';
    const solid = isLiquid() && /^#[0-9a-f]{6}$/i.test(this.settings.solidBackground || ''); // a solid colour takes the picture's place
    const metal = !solid && metalOn(this.settings);
    // Volt keeps a still picture (printed in two tones by the CSS) but not a video
    // one of the bundled Vision originals, in colour or greyscale, wins over your own picture while it is picked
    // a theme can bring its own picture (Zagato), which then stands in for a bundled one you picked
    const themed = THEMES[this.settings.theme] || {};
    const preset = metal || solid ? '' : (themed.wallpaper ? themed.wallpaper : wallPresetKey(this.settings.wallpaperPreset));
    const picked = metal || solid || preset ? null : this.pictureFile('wallpaper');
    const file = picked && volt && CARD_VIDEO_EXTS.includes(picked.extension) ? null : picked;
    const video = !!file && CARD_VIDEO_EXTS.includes(file.extension);
    let url = '', fileKeyNow = ''; // written only by the pass that lands, so a stale one cannot pair a key with another picture
    if (preset) url = await this.wallPresetUrl(preset, !!this.settings.wallpaperGrey, false);
    else if (file) {
      // the same file, unchanged: its picture is not read and wrapped again (every pass of this used to make a new address, which
      // restarted the picture, the video and the tone sampling)
      const fileKey = file.stat ? `${file.path}|${file.stat.mtime}|${file.stat.size}` : '';
      if (fileKey && this.wallFileKey === fileKey && this.wallpaperUrl) { url = this.wallpaperUrl; fileKeyNow = fileKey; }
      else {
        try {
          const type = video ? (file.extension === 'webm' ? 'video/webm' : 'video/mp4') : `image/${file.extension === 'jpg' ? 'jpeg' : file.extension}`;
          url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
          fileKeyNow = fileKey;
        } catch (e) { url = ''; }
      }
    }
    if (run !== this.wallpaperRun) { if (url && url !== this.wallpaperUrl && !Object.values(this.wallPresetUrls || {}).includes(url)) URL.revokeObjectURL(url); return; }
    this.wallFileKey = fileKeyNow;
    const old = this.wallpaperUrl;
    this.wallpaperUrl = url;
    this.wallVideoUrl = url && video ? url : '';
    bodyVar('--tvj-wallpaper', url && !video ? `url("${url}")` : null);
    const dim = metal ? this.settings.metalDim || 55 : wallDim(this.settings, preset ? themed : null);
    bodyVar('--tvj-wallpaper-dim', url || metal ? `${dim}%` : null);
    bodyClass('tvj-wallraw', !!url && dim === 0); // Original: nothing at all is laid over the picture
    bodyClass('tvj-wallpaper', !!url || metal);
    bodyClass('tvj-wallvideo', !!this.wallVideoUrl || metal);
    bodyClass('tvj-wallfit', !!url && this.settings.wallpaperFit === 'fit');
    bodyClass('tvj-metal', metal);
    this.syncWallVideos();
    syncMetal(this);
    syncWallTone(this);
    syncPhotoAccent(this);
    if (old && old !== url && !Object.values(this.wallPresetUrls || {}).includes(old)) URL.revokeObjectURL(old); // after the videos moved to the new one
  }

  /** Where the backgrounds are: inside the plugin when they came with it, else the folder downloaded into the vault. */
  async wallDir() {
    const own = `${this.manifest.dir}/art/wall`, adapter = this.app.vault.adapter;
    return !adapter.exists || await adapter.exists(`${own}/ridge.jpg`) ? own : WALL_FOLDER;
  }

  /** A background (see wallDir) as a picture URL, read once and kept; thumb = the small preview. */
  async wallPresetUrl(key, grey, thumb) {
    this.wallPresetUrls = this.wallPresetUrls || {};
    const name = `${key}${grey ? '-grey' : ''}`;
    // the small preview (art/wall/thumb) is cached apart from the full picture; both live in wallPresetUrls, which the
    // revoke guard in applyWallpaper checks
    const slot = thumb ? `thumb:${name}` : name;
    if (this.wallPresetUrls[slot]) return this.wallPresetUrls[slot];
    const dir = await this.wallDir();
    if (thumb) {
      try {
        const data = await this.app.vault.adapter.readBinary(`${dir}/thumb/${name}.jpg`);
        return (this.wallPresetUrls[slot] = URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })));
      } catch (e) { /* no thumbnail: the full picture stands in */ }
    }
    try {
      const path = `${dir}/${name}.jpg`;
      // on a phone the app's own file address is the sure way (a picture read into memory can come back empty there)
      if (this.app.isMobile && this.app.vault.adapter.getResourcePath && !thumb) return !this.app.vault.adapter.exists || await this.app.vault.adapter.exists(path) ? (this.wallPresetUrls[slot] = this.app.vault.adapter.getResourcePath(path)) : '';
      const data = await this.app.vault.adapter.readBinary(path);
      return (this.wallPresetUrls[slot] = URL.createObjectURL(new Blob([data], { type: 'image/jpeg' })));
    } catch (e) { return ''; }
  }

  /** With a video as the background, every open screen of the plugin plays it behind its page, under the same wash
   *  as a picture. Only the screens you can see play (a tab in the background pauses), and with Reduce motion on, or
   *  while Obsidian is hidden, it holds still. */
  syncWallVideos() {
    const url = this.wallVideoUrl || '';
    const still = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const away = document.visibilityState === 'hidden';
    this.app.workspace.iterateAllLeaves((leaf) => {
      const view = leaf.view, host = view && view.containerEl;
      if (!host || !host.querySelector) return;
      let video = host.querySelector(':scope > video.tvj-wallvideo');
      const ours = !!(view.contentEl && view.contentEl.classList.contains('tvj-dashboard'));
      if (!url || !ours) {
        if (video) { video.pause(); video.removeAttribute('src'); video.load(); video.remove(); }
        return;
      }
      if (!video) {
        video = document.createElement('video');
        video.className = 'tvj-wallvideo';
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.setAttribute('aria-hidden', 'true');
        host.prepend(video);
      }
      if (video.dataset.src !== url) { video.src = url; video.dataset.src = url; }
      const shown = host.offsetParent !== null; // a tab in the background is display: none
      // light motion (a phone, a slower computer) shows the video's still frame
      if (shown && !still && !away && motionLevel() === 'full') { const playing = video.play(); if (playing && playing.catch) playing.catch(() => {}); } else video.pause();
    });
  }

  /** Obsidian calls this when data.json was changed from outside — another device saving it through iCloud or
   *  Sync. The settings are read again, so this device never later saves its older copy over what the other one
   *  set (a setting, a new account, today's Nhẫn). */
  async onExternalSettingsChange() {
    const saved = await this.loadData();
    if (!saved) return;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, saved);
    CARD_CHIP = (this.settings.cardShow || {}).chip !== false;
    COPY_SHOW = { names: (this.settings.cardShow || {}).copyNames === true, balances: (this.settings.cardShow || {}).copyBalances !== false };
    this.applyLanguage();
    this.applyStyle();
    this.refreshViews();
  }

  onunload() {
    this.unloading = true;
    for (const face of this.fontFaces || []) document.fonts.delete(face);
    if (this.fontFaces) this.fontFaces.clear();
    this.flushMusicLast();
    if (this.idle) return;
    for (const key of STYLE_VARS) document.body.style.removeProperty(`--tvj-${key}`);
    for (const key of ['wallpaper', 'wallpaper-dim']) document.body.style.removeProperty(`--tvj-${key}`);
    this.wallVideoUrl = '';
    const halftone = document.getElementById && document.getElementById('tvj-halftone-defs');
    if (halftone) halftone.remove();
    this.syncWallVideos(); // takes the background videos out
    syncMetal(this, true); // and the liquid metal
    if (this.wallpaperUrl) URL.revokeObjectURL(this.wallpaperUrl);
    for (const u of Object.values(this.wallPresetUrls || {})) URL.revokeObjectURL(u);
    document.body.classList.remove('tvj-custom', 'tvj-wallpaper', 'tvj-wallvideo', 'tvj-wallfit', 'tvj-metal');
    delete document.body.dataset.tvjWallInk;
    stopBeat(); // the music glow
  }

  openDashboard() {
    return isLiquid() ? this.openDashboardTab('overview') : this.openView(VIEW_TYPE);
  }

  /** Opens the Journal's trade list showing the trades a chart row stands for: the same accounts and period as
   *  the screen it came from, and `filter` (Journal filter fields) on a clean filter, with the filters open. */
  async showInJournal(scope, period, filter) {
    await this.openView(JOURNAL_VIEW_TYPE);
    const leaf = this.app.workspace.getLeavesOfType(JOURNAL_VIEW_TYPE)[0];
    const view = leaf && leaf.view;
    if (!view || !view.render) return;
    Object.assign(view, { accountScope: scope || 'all', period: period || 'all', mode: 'trades', kind: '', showFilters: true, filter: { ...emptyJournalFilter(), ...filter } });
    smoothly(() => view.render(), 'swap');
  }

  /** Opens the dashboard on one of its tabs (Liquid's Analytics is its own tab there) */
  async openDashboardTab(tab) {
    const open = () => { const l = this.app.workspace.getLeavesOfType(VIEW_TYPE)[0]; return l && l.view && l.view.render ? l.view : null; };
    const before = open();
    const changed = !before || before.tab !== tab;
    if (before) before.tab = tab; // chosen first, so bringing the view forward draws the right tab once
    const asked = this.dashAsked = (this.dashAsked || 0) + 1; // the newest call wins: an older one still opening must not draw its tab over it
    if (!before) this.pendingDashboardTab = { tab, request: asked };
    await this.openView(VIEW_TYPE);
    if (asked !== this.dashAsked) return;
    const view = open();
    if (view && (changed || view.tab !== tab)) { view.tab = tab; if (view.drawnTab !== tab) smoothly(() => view.render()); }
  }

  /** Opens the view over the current tab, or jumps to it when it is already open. A pinned tab and the side pane
   *  trade notes open in are never replaced: a new tab is used then. */
  async openView(type, select) {
    this.openingViews = this.openingViews || new Map();
    if (type === LOGIC_VIEW_TYPE) this.pendingLogic = select;
    const pending = this.openingViews.get(type);
    if (pending) return pending;
    const opening = this.openViewNow(type, select);
    this.openingViews.set(type, opening);
    try { return await opening; }
    finally { if (this.openingViews.get(type) === opening) this.openingViews.delete(type); }
  }

  async openViewNow(type, select) {
    const { workspace } = this.app;
    this.pendingLogic = type === LOGIC_VIEW_TYPE ? select : undefined; // which tree the Logic screen should show
    const aside = (l) => !!(l.getRoot && (l.getRoot() === workspace.leftSplit || l.getRoot() === workspace.rightSplit));
    const all = workspace.getLeavesOfType(type);
    for (const l of all) if (aside(l) && l.detach) l.detach();
    const existing = all.filter((l) => !aside(l));
    const dashTab = type === VIEW_TYPE ? (this.pendingDashboardTab && this.pendingDashboardTab.tab) || (existing[0] && existing[0].view && existing[0].view.tab) : null;
    TVJ_GOING = { name: labCurtainGoing(type, dashTab), at: Date.now() };
    if (existing.length) {
      await smoothly(async () => {
        if (select && existing[0].view && existing[0].view.render) {
          existing[0].view.current = select;
          existing[0].view.render();
        }
        // a dashboard tab chosen by openDashboardTab is drawn in this same move (a second one after it ran over the curtain's retreat)
        const v = existing[0].view;
        if (type === VIEW_TYPE && v && v.render && v.drawnTab !== v.tab) v.render();
        await workspace.revealLeaf(existing[0]);
        workspace.setActiveLeaf(existing[0], { focus: true });
      });
      return;
    }
    // getLeaf(false) only reuses a tab showing a note, so the tab you are on is taken directly: the last one used in
    // the main area (not a sidebar), unless it is pinned
    const here = workspace.getMostRecentLeaf ? workspace.getMostRecentLeaf(workspace.rootSplit) : null;
    const usable = here && here !== this.sideLeaf && !(here.getViewState && here.getViewState().pinned);
    // a screen opened in the same tab is no change of tab to Obsidian: the side panel is told itself
    if (usable) { await smoothly(async () => { await here.setViewState({ type, active: true }); if (metalOn(this.settings)) syncMetal(this); }); return; }
    // a new tab: Obsidian swaps the whole tab's element (the old page out, a blank one in, then the screen), which is the
    // drop of the wallpaper and frame for a frame. The same soft move as the other two routes holds the old picture until the
    // new screen has drawn.
    await smoothly(async () => {
      const leaf = workspace.getLeaf('tab');
      await leaf.setViewState({ type, active: true });
      workspace.revealLeaf(leaf);
    });
  }

  /** Accounts added by hand plus every account that appears on a trade. */
  allAccounts(trades) {
    return [...new Set([...(this.settings.accounts || []), ...trades.map(accountName)])].sort((a, b) => a.localeCompare(b));
  }

  /** Synced lyrics for what is playing, from LRCLIB (lrclib.net, an open lyrics library: no account, nothing kept
   *  in the vault). Resolves to [{ t, text }] or null when the song has none there. Asked once per song. */
lyricsFor(now) {
    if (!now || !now.title) return Promise.resolve(null);
    const queries = songQueries(now.title, now.by);
    if (!queries.length) return Promise.resolve(null);
    const key = `${now.title}|${now.by || ''}`.toLowerCase();
    this.lyricCache = this.lyricCache || new Map();
    if (this.lyricCache.has(key)) return this.lyricCache.get(key);
    const disk = (() => {
      if (!canRunTools(this.app)) return null;
      try {
        const c = this.audioCache();
        const file = c.path.join(c.dir, 'lyrics.json');
        if (!this.lyricsKept) { try { this.lyricsKept = JSON.parse(c.fs.readFileSync(file, 'utf8')); } catch (e) { this.lyricsKept = {}; } }
        return { get: () => this.lyricsKept[key], put: (lines) => { this.lyricsKept[key] = lines; const keys = Object.keys(this.lyricsKept); for (const k of keys.slice(0, Math.max(0, keys.length - 300))) delete this.lyricsKept[k]; c.fs.writeFileSync(file, JSON.stringify(this.lyricsKept)); } };
      } catch (e) { return null; }
    })();
    if (disk && Array.isArray(disk.get()) && disk.get().length) { const kept = Promise.resolve(disk.get()); this.lyricCache.set(key, kept); return kept; }
    const ask = async (params) => {
      if (typeof requestUrl !== 'function') return [];
      const url = `https://lrclib.net/api/search?${new URLSearchParams(params).toString()}`;
      const res = await requestUrl({ url, headers: { 'User-Agent': 'Vision-Obsidian (https://lrclib.net)' }, throw: false });
      const rows = res.status === 200 ? res.json : [];
      return Array.isArray(rows) ? rows : [];
    };
    let plainRow = null; // a song with words but no timings is kept as a second choice
    const best = (rows, length) => {
      if (!plainRow) plainRow = rows.find((r) => r && r.plainLyrics && !r.instrumental) || null;
      const synced = rows.filter((r) => r && r.syncedLyrics && !r.instrumental);
      // the closest in length; a video with an intro or an outro is longer than the song, so none is ruled out
      synced.sort((a, b) => (length ? Math.abs((a.duration || 0) - length) - Math.abs((b.duration || 0) - length) : 0));
      return synced[0] || null;
    };
    const found = (async () => {
      const length = Number(now.duration) || 0;
      for (const q of queries) {
        try {
          let pick = q.artist ? best(await ask({ track_name: q.track, artist_name: q.artist }), length) : null;
          if (!pick) pick = best(await ask({ q: `${q.track} ${q.artist}`.trim() }), length);
          const lines = pick ? parseLrc(pick.syncedLyrics) : [];
          if (lines.length) { try { if (disk) disk.put(lines); } catch (e) { /* kept in memory only */ } return lines; }
        } catch (e) {
          // try the next reading
        }
      }
      const plain = plainRow ? plainLyricLines(plainRow.plainLyrics) : [];
      return plain.length ? plain : null;
    })();
    this.lyricCache.set(key, found);
    return found;
  }

  /** The playing position now, in seconds: the last one reported, carried on by the clock while playing. */
  playingTime() {
    const now = this.nowPlaying;
    if (!now) return 0;
    const moved = now.playing && this.nowStamp ? (Date.now() - this.nowStamp) / 1000 : 0;
    return (Number(now.time) || 0) + moved;
  }

  /** A lyrics box in `parent`: the line being sung, the next one under it, following the music. `view` owns it. */
  mountLyrics(parent, view) {
    const box = parent.createDiv({ cls: 'tvj-lyrics is-empty' });
    const current = box.createDiv({ cls: 'tvj-lyrics-now' });
    const next = box.createDiv({ cls: 'tvj-lyrics-next' });
    let lines = null, songKey = '', shown = -2;
    const load = () => {
      const now = this.nowPlaying;
      const key = now ? `${now.title}|${now.by}` : '';
      if (key === songKey) return;
      songKey = key;
      lines = null;
      shown = -2;
      box.addClass('is-empty');
      box.removeClass('has-lines');
      current.setText('');
      next.setText('');
      if (!now) return;
      this.lyricsFor(now).then((got) => {
        if (songKey !== key) return;
        lines = lyricsArePlain(got) ? null : got; // this small box shows timed lines only
        box.addClass('has-lines');
        tick();
      });
    };
    const tick = () => {
      if (!box.isConnected) return;
      if (!lines) { box.addClass('is-empty'); return; }
      const at = lyricIndex(lines, this.playingTime() - this.lyricOffset(songKey));
      if (at === shown) return;
      shown = at;
      box.removeClass('is-empty');
      const line = (i) => (i >= 0 && i < lines.length ? lines[i].text || '♪' : '');
      current.setText(at < 0 ? '♪' : line(at));
      next.setText(line(at + 1));
      replayAnimation(current, 'is-in'); // the fade again, for the new line
    };
    this.nowListeners = this.nowListeners || new Set();
    const listener = () => { if (!box.isConnected) { this.nowListeners.delete(listener); return; } load(); tick(); };
    this.nowListeners.add(listener);
    view.register(() => this.nowListeners.delete(listener));
    // five looks a second, each of which writes only when the line changed; the timer ends with the box it serves
    const lyricTimer = window.setInterval(() => { if (!box.isConnected) { window.clearInterval(lyricTimer); return; } tick(); }, 200);
    view.registerInterval(lyricTimer);
    load();
    return box;
  }

  /** A song's own lyrics offset, in seconds (lyrics show that much later, a video's intro; or earlier). `songKey` is "title|by". */
  lyricOffset(songKey) {
    const all = this.settings.lyricOffsets && typeof this.settings.lyricOffsets === 'object' ? this.settings.lyricOffsets : {};
    return Number(all[String(songKey).toLowerCase()]) || 0;
  }
  async setLyricOffset(songKey, value) {
    const all = { ...(this.settings.lyricOffsets && typeof this.settings.lyricOffsets === 'object' ? this.settings.lyricOffsets : {}) };
    const v = Math.round(value * 10) / 10, k = String(songKey).toLowerCase();
    if (v) all[k] = v; else delete all[k];
    const keys = Object.keys(all);
    for (const old of keys.slice(0, Math.max(0, keys.length - 300))) delete all[old]; // keep the newest 300 songs
    this.settings.lyricOffsets = all;
    await this.saveData(this.settings);
    for (const l of this.nowListeners || []) l();
  }

  /** The Music screen's big lyrics in `parent`: every line of the song in a column, the one being sung bright and the rest
   *  dimmed and blurred, kept about a third from the top as the song goes; a line seeks the song when pressed. Plain
   *  lyrics (no timings) show as quiet text. `onState(state)` hears 'idle' (nothing playing), 'loading', 'synced',
   *  'plain' or 'none'. Returns { box, state(), nudge(seconds), reset(), songKey() }. */
  mountMusicLyrics(parent, view, onState) {
    const box = parent.createDiv({ cls: 'vm-lyr', attr: { role: 'region', 'aria-label': tx('Lyrics') } });
    const note = box.createDiv({ cls: 'vm-lyr-note' });
    const inner = box.createDiv({ cls: 'vm-lyr-in' });
    let lines = null, songKey = '', shown = -2, state = 'idle', els = [], holdUntil = 0;
    const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const enterState = (s) => {
      const said = s === 'loading' ? tx('Looking for lyrics…') : s === 'none' ? tx('No lyrics for this song') : '';
      note.setText(said);
      if (s === state) return;
      state = s;
      box.setAttribute('data-state', s);
      if (onState) onState(s);
    };
    const seek = (line) => {
      const n = this.nowPlaying, c = this.musicControls || {};
      if (c.seek && n && n.duration > 0) c.seek(Math.max(0, Math.min(1, (line.t + this.lyricOffset(songKey)) / n.duration)));
    };
    const build = () => {
      inner.empty();
      const timed = !lyricsArePlain(lines);
      box.toggleClass('is-plain', !timed);
      els = lines.map((l) => {
        const el = inner.createEl(timed ? 'button' : 'div', { cls: 'vm-ll', text: l.text || '♪' });
        if (timed) el.addEventListener('click', () => seek(l));
        return el;
      });
    };
    let lastFollow = 0, snapTimer = 0;
    // where the box must scroll so the current line sits 35% from its top (the first line, or none yet, rests at the top)
    const aim = (at) => { const el = els[Math.max(0, at)]; return !el || at < 0 ? 0 : Math.max(0, el.offsetTop - box.clientHeight * 0.35); };
    // no fade on the jump: a line that is placed (on open, after a resize, a mode switch) must look as it will rest
    const snap = () => {
      box.addClass('is-snap');
      window.clearTimeout(snapTimer);
      snapTimer = window.setTimeout(() => box.removeClass('is-snap'), 140);
    };
    const follow = (at, instant) => {
      if (Date.now() < holdUntil && !instant) return; // the reader scrolled by hand: leave it a moment
      if (!els[Math.max(0, at)] || !box.clientHeight) return; // hidden for now: the resize watch places it when it shows
      lastFollow = Date.now();
      box.scrollTo({ top: aim(at), behavior: calm || instant ? 'auto' : 'smooth' });
    };
    const paint = () => {
      const at = lyricIndex(lines, this.playingTime() - this.lyricOffset(songKey));
      if (at === shown) return;
      const first = shown === -2;
      shown = at;
      if (first) snap();
      els.forEach((el, i) => { el.setAttribute('data-look', lyricLook(i, at)); });
      follow(at, first);
    };
    // a smooth scroll that never finished (a hidden window, a layout change, a seek mid-way) is put right: the line rests at 35%
    const settle = () => {
      if (shown < -1 || !box.clientHeight || Date.now() < holdUntil || Date.now() - lastFollow < 900) return;
      const to = aim(shown);
      if (Math.abs(box.scrollTop - to) > 4) { snap(); box.scrollTo({ top: to, behavior: 'auto' }); }
    };
    if (typeof ResizeObserver !== 'undefined') {
      const watch = new ResizeObserver(() => { if (shown >= -1 && box.clientHeight) { snap(); follow(shown, true); } });
      watch.observe(box);
      view.register(() => watch.disconnect());
    }
    const tick = () => { if (box.isConnected && state === 'synced') { paint(); settle(); } };
    const load = () => {
      const now = this.nowPlaying;
      const key = now ? `${now.title}|${now.by}` : '';
      if (key === songKey) return;
      songKey = key;
      lines = null; els = []; shown = -2; holdUntil = 0;
      inner.empty();
      box.scrollTo({ top: 0, behavior: 'auto' });
      if (!now) { enterState('idle'); return; }
      enterState('loading');
      this.lyricsFor(now).then((got) => {
        if (songKey !== key) return;
        if (!got || !got.length) { enterState('none'); return; }
        lines = got;
        build();
        enterState(lyricsArePlain(got) ? 'plain' : 'synced');
        tick();
      });
    };
    const hold = () => { holdUntil = Date.now() + 4000; };
    box.addEventListener('wheel', hold, { passive: true });
    box.addEventListener('touchmove', hold, { passive: true });
    this.nowListeners = this.nowListeners || new Set();
    const listener = () => { if (!box.isConnected) { this.nowListeners.delete(listener); return; } load(); tick(); };
    this.nowListeners.add(listener);
    view.register(() => this.nowListeners.delete(listener));
    const timer = window.setInterval(() => { if (!box.isConnected) { window.clearInterval(timer); return; } tick(); }, 200);
    view.registerInterval(timer);
    load();
    const move = (to) => { if (!songKey || state !== 'synced') return; shown = -2; holdUntil = 0; this.setLyricOffset(songKey, to); };
    return { box, state: () => state, songKey: () => songKey, nudge: (d) => move(this.lyricOffset(songKey) + d), reset: () => move(0) };
  }

  // ---- the link player: the sound of any link (YouTube, SoundCloud and most music and video sites), read with
  // yt-dlp and played by the plugin itself: no web page, so no ads and no sign-in. It belongs to the plugin, so it
  // goes on whatever screen is drawn. ----

  /** Whether the link player can run here: a computer with yt-dlp (Settings → yt-dlp path). */
  linkReady() {
    return canRunTools(this.app) && this.settings.linkPlayer !== false;
  }
  linkState() {
    if (!this.linkQueue) {
      const kept = this.settings.linkQueue;
      this.linkQueue = kept && Array.isArray(kept.items) ? { items: kept.items.filter((x) => x && x.link), index: Number(kept.index) || 0 } : { items: [], index: 0 };
    }
    return this.linkQueue;
  }
  saveLinkQueue() {
    const q = this.linkState();
    this.settings.linkQueue = { items: q.items.slice(0, 500).map((x) => ({ link: x.link, title: x.title || '', by: x.by || '', cover: x.cover || '', duration: x.duration || 0, ...(x.collection ? { collection: true } : {}) })), index: q.index };
    window.clearTimeout(this.linkSaveTimer);
    this.linkSaveTimer = window.setTimeout(() => this.saveData(this.settings), 800);
  }
  refreshLinkViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.paintLink) leaf.view.paintLink();
  }
  /** The plugin's own audio element for links (made once). */
  linkAudio() {
    if (!this.linkEl) {
      const a = new Audio();
      a.preload = 'auto';
      watchBeat(a); // the player glows follow it
      const v = Number(this.settings.musicVolume);
      a.volume = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
      a.addEventListener('ended', () => {
        const repeat = this.settings.linkRepeat;
        if (repeat === 'one') { a.currentTime = 0; a.play().catch(() => {}); return; }
        const q = this.linkState();
        if (q.index + 1 >= q.items.length && repeat === 'all' && q.items.length) { this.linkPlayAt(0); return; }
        this.linkStep(1, true);
      });
      a.addEventListener('error', () => {
        if (!a.getAttribute('src')) return;
        const q = this.linkState();
        const item = q.items[q.index];
        if (item) this.streamCache && this.streamCache.delete(item.link); // a stream link that ran out: asked again next time
        notify('That song could not be played. Going on to the next one.');
        this.linkStep(1, true);
      });
      let last = -1;
      a.addEventListener('timeupdate', () => { const s = Math.floor(a.currentTime || 0); if (s !== last) { last = s; this.linkReport(); } });
      for (const event of ['play', 'pause', 'playing', 'loadedmetadata']) a.addEventListener(event, () => { this.linkReport(); this.refreshLinkViews(); });
      a.addEventListener('play', () => this.claimMusic('link'));
      // a song picked up again (Resume, or handed over from a page that closed) goes on from its second
      a.addEventListener('loadedmetadata', () => {
        const t = this.linkSeekOnce;
        this.linkSeekOnce = 0;
        if (t > 0 && Number.isFinite(a.duration) && t < a.duration - 2) a.currentTime = t;
      });
      this.register(() => { this.flushMusicLast(); a.pause(); a.removeAttribute('src'); });
      this.linkEl = a;
    }
    return this.linkEl;
  }
  /** Tells the lobby's music card, the lyrics and the keys what the link player is playing. */
  linkReport() {
    const q = this.linkState();
    const item = q.items[q.index];
    const a = this.linkEl;
    if (!item || !a || !a.getAttribute('src')) return;
    if (a.paused && this.otherPlays('link')) return; // another source took over: this one stays out of the now-playing
    this.linkMediaSession(item);
    // a stream from another site cannot be listened to: the glow follows the song's beat map instead
    beatTrack(item.link, () => (a.paused ? null : a.currentTime), () => this.songBytes(item.link));
    this.setNowPlaying({ source: 'link', title: item.title || item.link, by: item.by || '', cover: item.cover || '', link: item.link, playing: !a.paused,
      time: Math.floor(a.currentTime || 0), duration: Number.isFinite(a.duration) ? Math.floor(a.duration) : Math.floor(item.duration || 0) }, {
      toggle: () => this.linkToggle(),
      previous: () => { if (a.currentTime > 4) a.currentTime = 0; else this.linkStep(-1); },
      next: () => this.linkStep(1),
      seek: (share) => { if (Number.isFinite(a.duration)) a.currentTime = share * a.duration; },
      volume: (share) => this.setMusicVolume(share),
    });
  }
  /** The songs behind a link: one song, or every song of a playlist, set, album or profile (listed, not played). */
  async streamInfo(link) {
    const got = await runTool(this.settings.ytdlp, ['-J', '--flat-playlist', '--no-warnings', '--', link]); // "--": a link can never be read as an option
    if (!got.ok) { if (got.missing) notify('yt-dlp not found: set its path in the plugin settings'); return { title: '', items: [] }; }
    let j;
    try { j = JSON.parse(got.out); } catch (e) { return { title: '', items: [] }; }
    const entries = j._type === 'playlist' ? (j.entries || []) : [j];
    const youtube = /youtube/i.test(String(j.extractor || j.extractor_key || ''));
    const items = entries.filter(Boolean).map((e) => {
      const url = e.webpage_url || (/^https?:/.test(String(e.url || '')) ? e.url : youtube && e.id ? `https://www.youtube.com/watch?v=${e.id}` : e.url);
      const thumbs = Array.isArray(e.thumbnails) ? e.thumbnails : [];
      return { link: url, title: e.title || '', by: e.uploader || e.channel || j.uploader || j.channel || '', cover: (thumbs.length ? thumbs[thumbs.length - 1].url : e.thumbnail) || '', duration: e.duration || 0 };
    }).filter((x) => x.link);
    return { title: j.title || '', items };
  }
  /** The folder songs are kept in once fetched, with an index from link to file, so a song heard before starts at
   *  once (no yt-dlp call) and plays without a connection. Kept to the newest 600 MB. */
  audioCache() {
    const fs = window.require('fs'), path = window.require('path'), os = window.require('os');
    const dir = path.join(os.tmpdir(), 'tvj-music');
    fs.mkdirSync(dir, { recursive: true });
    const indexFile = path.join(dir, 'index.json');
    if (!this.audioIndex) { try { this.audioIndex = JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch (e) { this.audioIndex = {}; } }
    const save = () => { try { fs.writeFileSync(indexFile, JSON.stringify(this.audioIndex)); } catch (e) { /* the cache only speeds things up */ } };
    const trim = () => {
      const all = fs.readdirSync(dir).filter((f) => f !== 'index.json' && f !== 'lyrics.json' && !f.endsWith('.part'))
        .map((f) => { const st = fs.statSync(path.join(dir, f)); return { f, t: st.mtimeMs, size: st.size }; }).sort((a, b) => b.t - a.t);
      let bytes = 0;
      for (const x of all) { bytes += x.size; if (bytes > 600 * 1024 * 1024) fs.rmSync(path.join(dir, x.f), { force: true }); }
      for (const [link, f] of Object.entries(this.audioIndex)) if (!fs.existsSync(path.join(dir, f))) delete this.audioIndex[link];
      save();
    };
    return { fs, path, dir, save, trim };
  }
  /** A kept song as something the player can play (or null when it is not kept). */
  cachedAudio(link) {
    try {
      const c = this.audioCache();
      const f = this.audioIndex[link];
      if (!f || !c.fs.existsSync(c.path.join(c.dir, f))) return null;
      const now = new Date();
      c.fs.utimesSync(c.path.join(c.dir, f), now, now); // most recently used: kept longest
      const ext = f.split('.').pop().toLowerCase();
      const type = ext === 'mp3' ? 'audio/mpeg' : ext === 'opus' || ext === 'webm' ? 'audio/webm' : ext === 'ogg' ? 'audio/ogg' : 'audio/mp4';
      return URL.createObjectURL(new Blob([c.fs.readFileSync(c.path.join(c.dir, f))], { type }));
    } catch (e) {
      return null;
    }
  }
  /** Fetches a song's sound into the cache (in the background, or before playing a stream the player cannot read). */
  keepAudio(link, id) {
    this.keeping = this.keeping || new Map();
    if (this.keeping.has(link)) return this.keeping.get(link);
    const s = this.settings;
    const pre = s.ffmpeg !== DEFAULT_SETTINGS.ffmpeg ? ['--ffmpeg-location', s.ffmpeg] : [];
    const job = (async () => {
      const c = this.audioCache();
      const name = String(id || Date.now()).replace(/[^\w-]/g, '').slice(0, 80);
      const dl = await runTool(s.ytdlp, [...pre, '-f', 'bestaudio[ext=m4a]/bestaudio/best', '-N', '16', '--no-playlist', '--no-warnings', '--no-part', '-o', c.path.join(c.dir, `${name}.%(ext)s`), '--print', 'after_move:filepath', '--', link]);
      if (!dl.ok || !dl.out.trim()) return false;
      this.audioIndex[link] = c.path.basename(dl.out.trim().split('\n').pop().trim());
      c.trim();
      return true;
    })().catch(() => false).finally(() => this.keeping.delete(link));
    this.keeping.set(link, job);
    return job;
  }
  /** A song's sound for its beat map: the kept copy, fetched into the cache first when it is not kept yet (the
   *  YouTube and SoundCloud players and a first stream are heard but cannot be listened to). Null without yt-dlp,
   *  or on a phone. */
  async songBytes(link) {
    try {
      const c = this.audioCache();
      if (!this.audioIndex[link] && !await this.keepAudio(link)) return null;
      const buf = c.fs.readFileSync(c.path.join(c.dir, this.audioIndex[link]));
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    } catch (e) {
      return null;
    }
  }
  /** A playable source for one song: a kept copy first; else the stream itself when the player can read it
   *  (YouTube, then kept in the background for next time); else the sound fetched into the cache (SoundCloud). */
  streamSource(item) {
    const kept = this.cachedAudio(item.link);
    if (kept) return Promise.resolve({ title: '', by: '', cover: '', duration: 0, src: kept, local: true });
    this.streamCache = this.streamCache || new Map();
    const known = this.streamCache.get(item.link);
    if (known && Date.now() - known.at < 2 * 3600 * 1000) return known.promise;
    const s = this.settings;
    const promise = (async () => {
      const got = await runTool(s.ytdlp, ['-f', 'bestaudio[protocol^=http][ext=m4a]/bestaudio[protocol^=http]/bestaudio/best', '-j', '--no-playlist', '--no-warnings', '--', item.link]);
      if (!got.ok) { if (got.missing) notify('yt-dlp not found: set its path in the plugin settings'); return null; }
      const j = JSON.parse(got.out.trim().split('\n').pop());
      const meta = { title: j.title || '', by: j.uploader || j.channel || j.artist || '', cover: j.thumbnail || '', duration: j.duration || 0, id: `${String(j.extractor_key || 'x').replace(/\W/g, '')}-${j.id || ''}` };
      if (/^https?$/.test(String(j.protocol || ''))) return { ...meta, src: j.url };
      if (!await this.keepAudio(item.link, meta.id)) return null;
      const src = this.cachedAudio(item.link);
      return src ? { ...meta, src, local: true } : null;
    })().catch(() => null);
    this.streamCache.set(item.link, { at: Date.now(), promise });
    promise.then((r) => { if (!r || r.local) this.streamCache.delete(item.link); });
    return promise;
  }
  /** Fades the link player's volume to `to` over `ms`; resolves when done. */
  linkFade(to, ms = 250) {
    const a = this.linkEl;
    if (!a) return Promise.resolve();
    window.clearInterval(this.fadeTimer);
    const from = a.volume, steps = Math.max(1, Math.round(ms / 25));
    let n = 0;
    this.fading = true;
    return new Promise((done) => {
      this.fadeTimer = window.setInterval(() => {
        n++;
        a.volume = Math.max(0, Math.min(1, from + ((to - from) * n) / steps));
        if (n >= steps) { window.clearInterval(this.fadeTimer); this.fading = false; done(); }
      }, 25);
    });
  }
  linkVolume() {
    const v = Number(this.settings.musicVolume);
    return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1;
  }
  linkToggle() {
    const a = this.linkEl;
    if (!a) return;
    if (a.paused) { this.claimMusic('link'); a.volume = 0; a.play().catch(() => {}); this.linkFade(this.linkVolume()); }
    else this.linkFade(0, 200).then(() => a.pause());
  }
  /** The system's media controls (keyboard media keys, the Windows / macOS now-playing panel) drive the link player. */
  linkMediaSession(item) {
    const ms = navigator.mediaSession;
    if (!ms || typeof MediaMetadata === 'undefined' || !item) return;
    if (this.mediaFor !== item.link) {
      this.mediaFor = item.link;
      try { ms.metadata = new MediaMetadata({ title: item.title || '', artist: item.by || '', artwork: item.cover ? [{ src: item.cover, sizes: '512x512' }] : [] }); } catch (e) { /* no media panel here */ }
    }
    if (!this.mediaHandlers) {
      this.mediaHandlers = true;
      const set = (action, run) => { try { ms.setActionHandler(action, run); } catch (e) { /* not offered here */ } };
      set('play', () => this.linkToggle());
      set('pause', () => this.linkToggle());
      set('nexttrack', () => this.linkStep(1));
      set('previoustrack', () => this.linkStep(-1));
      set('seekto', (d) => { if (this.linkEl && Number.isFinite(d.seekTime)) this.linkEl.currentTime = d.seekTime; });
    }
  }

  /** Stops every other sound but `kind` ('link', 'pane', 'soundcloud' or 'youtube'): one thing plays at a time. */
  claimMusic(kind) {
    if (kind !== 'link' && this.linkEl && !this.linkEl.paused) this.linkEl.pause();
    if (kind !== 'pane' && this.paneEl && !this.paneEl.paused) this.paneEl.pause();
    if (kind !== 'soundcloud' && this.scWidget && this.nowPlaying && this.nowPlaying.source === 'soundcloud' && this.nowPlaying.playing) this.scWidget.pause();
    if (kind !== 'youtube') for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.ytControl) leaf.view.ytControl.pause();
    if (kind !== 'youtube' && this.chrome && this.chrome.running) this.chrome.evaluate("(() => { const v = document.querySelector('video'); if (v) v.pause(); })()");
  }
  /** Stops every other player (the link player is about to start). */
  stopOtherPlayers() { this.claimMusic('link'); }
  /** Whether a source other than `kind` is playing right now (so a paused one must not take the now-playing slot). */
  otherPlays(kind) {
    const n = this.nowPlaying;
    return !!(n && n.playing && n.source && n.source !== kind);
  }

  // ---- the radio's and your files' audio belongs to the plugin, so it goes on when the Music screen is left or closed ----
  musicFolder() { return normalizePath(`${this.settings.folder}/Music`); }
  /** Your music files, in name order. */
  musicFiles() {
    const prefix = `${this.musicFolder()}/`;
    return this.app.vault.getFiles().filter((f) => f.path.startsWith(prefix) && MUSIC_EXTS.includes(f.extension.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }
  paneAudio() {
    if (!this.paneEl) {
      const a = new Audio();
      a.preload = 'auto';
      watchBeat(a);
      a.volume = this.linkVolume();
      a.addEventListener('play', () => this.claimMusic('pane'));
      a.addEventListener('ended', () => { const p = this.panePlaying; if (p && p.kind === 'file') this.musicPlayFile(p.index + 1); });
      a.addEventListener('error', () => { const p = this.panePlaying; if (p && p.kind === 'radio' && a.getAttribute('src')) notify('That station could not be played. Try another one.'); });
      let lastSecond = -1;
      a.addEventListener('timeupdate', () => { const s = Math.floor(a.currentTime || 0); if (s !== lastSecond) { lastSecond = s; this.paneReport(); } });
      for (const event of ['play', 'playing', 'pause', 'loadstart', 'loadedmetadata', 'error']) a.addEventListener(event, () => this.paneReport());
      this.register(() => { this.flushMusicLast(); a.pause(); a.removeAttribute('src'); if (this.paneUrl) URL.revokeObjectURL(this.paneUrl); this.paneUrl = ''; });
      this.paneEl = a;
    }
    return this.paneEl;
  }
  paneReport() {
    const p = this.panePlaying, a = this.paneEl;
    if (!p || !a || !a.getAttribute('src')) return;
    if (a.paused && this.otherPlays(p.kind === 'file' ? 'files' : 'radio')) return;
    const file = p.kind === 'file';
    this.setNowPlaying({ source: file ? 'files' : 'radio', live: !file, title: p.label, by: tx(file ? 'My music' : 'Radio'), cover: '', playing: !a.paused && !a.error, time: Math.floor(a.currentTime || 0), duration: file && Number.isFinite(a.duration) ? Math.floor(a.duration) : 0 }, {
      toggle: () => { if (a.paused) a.play().catch(() => {}); else a.pause(); },
      volume: (share) => this.setMusicVolume(share),
      previous: () => this.paneStep(-1),
      next: () => this.paneStep(1),
      ...(file ? { seek: (share) => { if (Number.isFinite(a.duration)) a.currentTime = share * a.duration; } } : {}),
    });
  }
  /** The file or station before / after the one playing. */
  paneStep(dir) {
    const p = this.panePlaying;
    if (!p) return;
    if (p.kind === 'file') { this.musicPlayFile(p.index + dir); return; }
    const list = this.radioList || [];
    const i = list.findIndex((x) => x.id === p.id);
    if (i >= 0 && list.length > 1) this.musicPlayStation(list[(i + dir + list.length) % list.length]);
  }
  refreshMusicViews() {
    for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.markPlaying) leaf.view.markPlaying();
  }
  /** Plays the file at `index` of your music (the next one follows by itself), from `at` seconds. */
  async musicPlayFile(index, at = 0) {
    const list = this.musicFiles();
    if (!list.length) return;
    const i = ((index % list.length) + list.length) % list.length;
    const file = list[i];
    const turn = (this.paneTurn = (this.paneTurn || 0) + 1);
    const ext = file.extension.toLowerCase();
    const type = ext === 'mp3' ? 'audio/mpeg' : ext === 'm4a' || ext === 'aac' ? 'audio/mp4' : ext === 'oga' || ext === 'opus' ? 'audio/ogg' : `audio/${ext}`;
    const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
    if (turn !== this.paneTurn || this.unloading) { URL.revokeObjectURL(url); return; }
    const a = this.paneAudio();
    this.claimMusic('pane');
    const old = this.paneUrl;
    this.paneUrl = url;
    this.panePlaying = { kind: 'file', label: file.basename, index: i, id: file.path };
    a.volume = this.linkVolume();
    a.src = url;
    if (old) URL.revokeObjectURL(old);
    if (at > 0) a.addEventListener('loadedmetadata', () => { if (Number.isFinite(a.duration) && at < a.duration - 2) a.currentTime = at; }, { once: true });
    a.play().catch(() => {});
    this.refreshMusicViews();
  }
  /** Plays a radio station; `list` is the stations it was picked from (Previous and Next go through them). */
  musicPlayStation(station, list) {
    const a = this.paneAudio();
    if (list) this.radioList = list;
    this.claimMusic('pane');
    this.paneTurn = (this.paneTurn || 0) + 1;
    const old = this.paneUrl;
    this.paneUrl = '';
    this.panePlaying = { kind: 'radio', label: station.name, id: station.id, station: { id: station.id, name: station.name, url: station.url, country: station.country || '', bitrate: station.bitrate || 0 } };
    a.volume = this.linkVolume();
    a.src = station.url;
    if (old) URL.revokeObjectURL(old);
    a.play().catch(() => {});
    this.refreshMusicViews();
  }

  // ---- loudness: one setting for every source ----
  /** Sets the loudness (0-1) of whatever plays and of what plays next; every slider and the lobby card come here. */
  setMusicVolume(value) {
    const n = Number(value);
    if (!Number.isFinite(n)) return;
    const v = Math.max(0, Math.min(1, n));
    this.settings.musicVolume = v;
    if (this.linkEl && !this.fading) this.linkEl.volume = v;
    if (this.paneEl) this.paneEl.volume = v;
    if (this.scWidget) this.scWidget.setVolume(Math.round(v * 100));
    for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.ytControl) leaf.view.ytControl.volume(v);
    for (const listener of this.volumeListeners || []) listener(v);
    window.clearTimeout(this.volumeSaveTimer);
    this.volumeSaveTimer = window.setTimeout(() => this.saveData(this.settings), 600);
  }
  /** Calls `listener(volume)` when the loudness is set from elsewhere; `view` owns it. */
  watchMusicVolume(view, listener) {
    this.volumeListeners = this.volumeListeners || new Set();
    this.volumeListeners.add(listener);
    view.register(() => this.volumeListeners.delete(listener));
  }

  // ---- what played last: kept, so Play continues there (nothing starts by itself) ----
  noteMusicLast(now) {
    if (!now || !now.source || now.ad || now.resumable) return;
    const entry = { source: now.source, index: 0, time: Math.floor(now.time || 0), title: now.title || '', by: now.by || '', cover: now.cover || '' };
    if (now.source === 'files' && this.panePlaying) { entry.path = this.panePlaying.id; entry.index = this.panePlaying.index; }
    else if (now.source === 'radio' && this.panePlaying && this.panePlaying.station) entry.station = this.panePlaying.station;
    else if (now.link) { entry.link = now.link; if (now.source === 'link') entry.index = this.linkState().index; }
    if (!entry.path && !entry.station && !entry.link) return;
    this.musicLastDraft = entry;
    const was = this.musicWasPlaying;
    this.musicWasPlaying = !!now.playing;
    if (!now.playing) { if (was) this.flushMusicLast(); return; }
    if (!this.musicLastTimer) this.musicLastTimer = window.setTimeout(() => this.flushMusicLast(), 5000);
  }
  flushMusicLast() {
    window.clearTimeout(this.musicLastTimer);
    this.musicLastTimer = 0;
    if (!this.musicLastDraft) return;
    this.settings.musicLast = this.musicLastDraft;
    this.musicLastDraft = null;
    this.saveData(this.settings);
  }
  /** Shows the last song, paused, where the now-playing is shown (Play continues at its time). Returns whether there was one. */
  loadMusicLast() {
    const last = this.settings.musicLast;
    if (!last || typeof last !== 'object' || !last.source || !(last.link || last.path || last.station)) return false;
    this.nowPlaying = { source: last.source, resumable: true, title: last.title || '', by: last.by || '', cover: last.cover || '', link: last.link || '', playing: false, time: Number(last.time) || 0, duration: 0 };
    this.musicControls = { toggle: () => this.resumeMusic() };
    for (const listener of this.nowListeners || []) listener();
    return true;
  }
  /** Plays the last song again, from where it stopped. */
  async resumeMusic() {
    const last = this.settings.musicLast;
    if (!last) return false;
    const at = Number(last.time) > 2 ? Number(last.time) : 0;
    if (last.path) {
      const i = this.musicFiles().findIndex((f) => f.path === last.path);
      if (i < 0) { notify('That song is no longer in your music.'); return false; }
      this.musicPlayFile(i, at);
      return true;
    }
    if (last.station) { this.musicPlayStation(last.station); return true; }
    if (!last.link) return false;
    if (this.linkReady()) {
      const q = this.linkState();
      let i = q.items.findIndex((x) => x.link === last.link);
      if (i < 0) {
        i = q.items.length ? q.index + 1 : 0;
        q.items.splice(i, 0, { link: last.link, title: last.title || '', by: last.by || '', cover: last.cover || '' });
      }
      this.linkSeekOnce = at;
      this.linkPlayAt(i);
      return true;
    }
    const source = musicSourceOf(last.link);
    if (!source) return false;
    this.settings.musicSource = source.key;
    await this.openView(MUSIC_VIEW_TYPE);
    const leaf = this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)[0];
    if (leaf && leaf.view && leaf.view.openLink) { leaf.view.autoplayOnce = true; await leaf.view.openLink(source, last.link); }
    return true;
  }
  /** Play or pause what is loaded; with nothing loaded, the last song again. */
  toggleMusic() {
    const c = this.musicControls;
    if (this.nowPlaying && c && c.toggle) { c.toggle(); return; }
    this.resumeMusic().then((ok) => { if (!ok) notify('Nothing to play yet: open Music and pick something.'); });
  }
  /** The song after (1) or before (-1) the one playing. */
  stepMusic(dir) {
    const c = this.musicControls;
    const run = c && (dir > 0 ? c.next : c.previous);
    if (run) run(); else notify('Nothing to skip: start a song first.');
  }
  /** The Music screen is closing: a YouTube or SoundCloud page would go silent with it, so the song goes on in the
   *  link player (same second) when it can; else it stops, and shows as the last song, paused. */
  handOffMusic() {
    this.flushMusicLast();
    const now = this.nowPlaying;
    if (this.unloading || !now || (now.source !== 'youtube' && now.source !== 'soundcloud')) return;
    if (now.playing && now.link && this.linkReady()) {
      const q = this.linkState();
      const at = q.items.length ? q.index + 1 : 0;
      q.items.splice(at, 0, { link: now.link, title: now.title || '', by: now.by || '', cover: now.cover || '', duration: now.duration || 0 });
      this.linkSeekOnce = Math.floor(now.time || 0);
      this.linkPlayAt(at);
      return;
    }
    if (!this.loadMusicLast()) this.setNowPlaying(null);
  }

  /** Plays the song at `index` of the link queue; a playlist link there is first opened into its songs. */
  async linkPlayAt(index) {
    const q = this.linkState();
    if (index < 0 || index >= q.items.length) return;
    const turn = (this.linkTurn = (this.linkTurn || 0) + 1);
    q.index = index;
    let item = q.items[index];
    if (isCollectionLink(item.link)) {
      const busy = new Notice(tx('Opening the playlist…'), 0);
      const info = await this.streamInfo(item.link);
      busy.hide();
      if (turn !== this.linkTurn) return;
      if (!info.items.length) { notify('That playlist could not be opened.'); q.items.splice(index, 1); this.saveLinkQueue(); this.refreshLinkViews(); if (index < q.items.length) this.linkPlayAt(index); return; }
      q.items.splice(index, 1, ...info.items);
      item = q.items[index];
    }
    this.linkLoading = true;
    this.saveLinkQueue();
    this.refreshLinkViews();
    const got = await this.streamSource(item);
    if (turn !== this.linkTurn) return;
    this.linkLoading = false;
    if (!got) {
      notify(`${tx('Could not play')}: ${item.title || item.link}`);
      this.refreshLinkViews();
      if (index + 1 < q.items.length) this.linkPlayAt(index + 1);
      return;
    }
    item.title = item.title || got.title;
    item.by = item.by || got.by;
    item.cover = item.cover || got.cover;
    item.duration = got.duration || item.duration;
    this.claimMusic('link');
    const a = this.linkAudio();
    if (!a.paused && a.getAttribute('src')) await this.linkFade(0, 180);
    if (turn !== this.linkTurn) return;
    a.volume = 0;
    a.src = got.src;
    a.play().catch(() => {});
    this.linkFade(this.linkVolume(), 400);
    if (!got.local && got.id) window.setTimeout(() => this.keepAudio(item.link, got.id), 2000);
    this.saveLinkQueue();
    this.refreshLinkViews();
    // the next song is made ready in the background, so it starts without a wait
    const following = q.items[index + 1];
    if (following && !isCollectionLink(following.link)) window.setTimeout(() => this.streamSource(following), 4000);
  }
  linkStep(step, auto) {
    const q = this.linkState();
    const index = q.index + step;
    if (index < 0) return;
    if (index >= q.items.length) { if (auto) this.refreshLinkViews(); return; }
    this.linkPlayAt(index);
  }
  /** A pasted link: played now (it replaces the queue), or added to the end of it. */
  linkOpen(link, mode) {
    // a YouTube song link keeps only the song: its list, index, radio and start-time parts are dropped
    if (/youtube\.com\/watch/i.test(link) && /[?&]v=/.test(link)) {
      try { const u = new URL(link); link = `https://www.youtube.com/watch?v=${u.searchParams.get('v')}`; } catch (e) { /* kept as pasted */ }
    }
    const q = this.linkState();
    const item = { link, title: '', by: '', cover: '', ...(isCollectionLink(link) ? { collection: true } : {}) };
    if (mode === 'queue') {
      q.items.push(item);
      this.saveLinkQueue();
      this.refreshLinkViews();
      if (!this.linkEl || !this.linkEl.getAttribute('src')) this.linkPlayAt(q.items.length - 1);
      return;
    }
    q.items = [item];
    q.index = 0;
    this.linkPlayAt(0);
  }
  /** A whole list (a playlist of yours) into the link queue, playing from `index`. */
  linkPlayList(items, index) {
    const q = this.linkState();
    q.items = items.map((x) => ({ ...x }));
    q.index = index;
    this.linkPlayAt(index);
  }


  /** A finished study task, added to <journal folder>/Study/<date>.md. */
  async logStudy(task, exp) {
    try {
      const folder = normalizePath(`${this.settings.folder}/Study`);
      await this.ensureFolder(folder);
      const date = isoDay(new Date());
      const path = normalizePath(`${folder}/${date}.md`);
      const subject = (HOM_SUBJECTS.find((x) => x.key === task.subject) || {}).name || '';
      const rarity = (HOM_RARITIES.find((r) => r.key === task.rarity) || {}).label || '';
      const line = `- [x] **${task.title}** · ${subject} · ${rarity} · ${task.minutes} phút · +${exp} EXP\n  ${task.text}\n`;
      const file = this.app.vault.getAbstractFileByPath(path);
      if (file instanceof TFile) await this.app.vault.process(file, (c) => `${c.replace(/\s*$/, '\n')}${line}`);
      else await this.app.vault.create(path, `# Học ${date}\n\n${line}`);
    } catch (e) {
      // the EXP is kept even when the note could not be written
    }
  }


  /** Your playlists, Favorites first (it is always there): [{ id, name, items: [{ link, title, by, cover }] }]. */
  playlists() {
    const lists = Array.isArray(this.settings.playlists) ? this.settings.playlists.filter((p) => p && p.id && Array.isArray(p.items)) : [];
    if (!lists.some((p) => p.id === FAV_ID)) lists.unshift({ id: FAV_ID, name: 'Favorites', items: [] });
    this.settings.playlists = lists;
    return lists;
  }
  async savePlaylists() {
    await this.saveData(this.settings);
    for (const listener of this.nowListeners || []) listener(); // the heart buttons follow
    for (const m of this.playlistModals || []) m.render();
    for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf.view && leaf.view.refreshPlaylists) leaf.view.refreshPlaylists();
  }
  async createPlaylist(name) {
    const clean = String(name || '').trim().slice(0, 60);
    if (!clean) return null;
    const list = { id: `pl${Date.now().toString(36)}`, name: clean, items: [] };
    this.settings.playlists = [...this.playlists(), list];
    await this.savePlaylists();
    return list;
  }
  /** Title, artist and cover for a YouTube or SoundCloud link, from each site's public "oEmbed" address. */
  async linkInfo(link) {
    const source = musicSourceOf(link);
    const info = { link, title: '', by: '', cover: '' };
    if (!source) return info;
    const target = source.key === 'youtube' ? youtubeTarget(link) : null;
    if (target && target.video) info.cover = `https://i.ytimg.com/vi/${target.video}/hqdefault.jpg`;
    const url = source.key === 'youtube'
      ? `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`
      : `https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(link)}`;
    try {
      const res = await requestUrl({ url, throw: false });
      const data = res.status === 200 ? res.json : null;
      if (data) {
        info.title = String(data.title || '').slice(0, 160);
        info.by = String(data.author_name || '').slice(0, 80);
        if (!info.cover && data.thumbnail_url) info.cover = String(data.thumbnail_url);
        // SoundCloud names a track "Title by Artist": the artist is kept apart
        if (info.by && info.title.endsWith(` by ${info.by}`)) info.title = info.title.slice(0, -(` by ${info.by}`).length);
      }
    } catch (e) {
      // the link is kept with its address as its name
    }
    if (!info.title) info.title = String(link).replace(/^https?:\/\/(www\.|m\.)?/, '').slice(0, 80);
    if (isCollectionLink(link)) info.collection = true;
    return info;
  }
  async addToPlaylist(id, item) {
    const list = this.playlists().find((p) => p.id === id);
    if (!list || !item || !item.link) return false;
    if (list.items.some((x) => x.link === item.link)) { notify('Already in this playlist.'); return false; }
    list.items.push({ link: item.link, title: item.title || '', by: item.by || '', cover: item.cover || '', ...(item.collection ? { collection: true } : {}) });
    await this.savePlaylists();
    return true;
  }
  async addLinkToPlaylist(id, link) {
    const clean = String(link || '').trim();
    if (!musicSourceOf(clean)) { notify('Paste a YouTube or SoundCloud link.'); return false; }
    return this.addToPlaylist(id, await this.linkInfo(clean));
  }
  /** What is playing now, as a playlist item (null for the radio and your files: they have no link). */
  nowItem() {
    const now = this.nowPlaying;
    return now && now.link ? { link: now.link, title: now.title || '', by: now.by || '', cover: now.cover || '' } : null;
  }
  isFavorite(link) {
    return !!link && this.playlists().find((p) => p.id === FAV_ID).items.some((x) => x.link === link);
  }
  async toggleFavorite() {
    const item = this.nowItem();
    if (!item) { notify('Play a song from YouTube or SoundCloud to keep it.'); return; }
    const fav = this.playlists().find((p) => p.id === FAV_ID);
    if (fav.items.some((x) => x.link === item.link)) fav.items = fav.items.filter((x) => x.link !== item.link);
    else fav.items.push(item);
    await this.savePlaylists();
  }
  /** Plays a playlist item in the Music pane; `run` ({ id, index }) lets the playlist go on to the next item. */
  async playMusicItem(item, run) {
    if (this.linkReady() && item && musicSourceOf(item.link)) {
      // ad-free: with yt-dlp every YouTube and SoundCloud song plays in the link player, not in the service's own page
      const list = run && this.playlists().find((p) => p.id === run.id);
      this.playlistRun = null;
      await this.openView(MUSIC_VIEW_TYPE);
      if (list && list.items.length) {
        this.settings.musicSource = 'link';
        this.linkPlayList(list.items, run.index);
        for (const m of this.playlistModals || []) m.render();
      } else this.linkOpen(item.link, 'play');
      return;
    }
    const source = musicSourceOf(item && item.link);
    if (!source) { notify('That link is not from YouTube or SoundCloud.'); return; }
    this.playlistRun = run || null;
    this.playlistRunAt = Date.now();
    for (const m of this.playlistModals || []) m.render();
    // leaving YouTube for SoundCloud: the browser that plays YouTube in the background is paused first
    if (source.key !== 'youtube' && this.chrome && this.chrome.running) this.chrome.evaluate("(() => { const v = document.querySelector('video'); if (v) v.pause(); })()");
    this.settings.musicSource = source.key;
    await this.openView(MUSIC_VIEW_TYPE);
    const leaf = this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)[0];
    const view = leaf && leaf.view;
    if (!view || !view.openLink) return;
    view.autoplayOnce = true;
    await view.openLink(source, item.link);
  }
  /** The playlist being played moves on by `step`. A whole collection (a playlist link) is left only when `force`
   *  is set: inside it, its own player goes on. Returns whether it moved. */
  advancePlaylist(step = 1, force = false) {
    const run = this.playlistRun;
    if (!run) return false;
    const list = this.playlists().find((p) => p.id === run.id);
    const here = list && list.items[run.index];
    if (!list || (!force && here && isCollectionLink(here.link))) return false;
    const index = run.index + step;
    if (index < 0 || index >= list.items.length) { if (step > 0) this.playlistRun = null; return false; }
    this.playMusicItem(list.items[index], { id: run.id, index });
    return true;
  }
  /** The "add to a playlist" choices for `item`, as menu items: one per playlist, then your playlists and a new one. */
  playlistMenuItems(menu, item) {
    for (const p of this.playlists().filter((x) => x.id !== FAV_ID)) {
      menu.addItem((m) => m.setTitle(`${tx('Add to')} ${p.name}`).setIcon('list-music').onClick(() => this.addToPlaylist(p.id, item)));
    }
    menu.addItem((m) => m.setTitle(tx('Open your playlists')).setIcon('list-music').onClick(() => new PlaylistsModal(this.app, this).open()));
    menu.addItem((m) => m.setTitle(tx('New playlist…')).setIcon('plus').onClick(() => {
      new TextPromptModal(this.app, 'Playlist name', '', async (name) => { const p = await this.createPlaylist(name); if (p) this.addToPlaylist(p.id, item); }).open();
    }));
  }
  /** A heart (keep the song in Favorites) and, unless `withPlus` is false, a "+" (add it to one of your playlists) in `parent`. */
  mountSaveButtons(parent, view, cls = 'tvj-music-key', withPlus = true) {
    const heart = parent.createEl('button', { cls: `${cls} tvj-music-heart`, attr: { 'aria-label': 'Keep in Favorites' } });
    setIcon(heart, 'heart');
    heart.addEventListener('click', (e) => { e.stopPropagation(); this.toggleFavorite(); });
    if (withPlus) {
      const plus = parent.createEl('button', { cls: `${cls} tvj-music-plus`, attr: { 'aria-label': 'Add to a playlist' } });
      setIcon(plus, 'list-plus');
      plus.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = this.nowItem();
        if (!item) { new PlaylistsModal(this.app, this).open(); return; }
        const menu = new Menu();
        this.playlistMenuItems(menu, item);
        menu.showAtMouseEvent(e);
      });
    }
    const paint = () => {
      if (!heart.isConnected) return;
      const item = this.nowItem();
      const on = !!item && this.isFavorite(item.link);
      heart.classList.toggle('is-on', on);
      heart.setAttribute('aria-label', tx(on ? 'Remove from Favorites' : 'Keep in Favorites'));
      heart.disabled = !item;
      };
    this.nowListeners = this.nowListeners || new Set();
    const listener = () => { if (!heart.isConnected) { this.nowListeners.delete(listener); return; } paint(); }; // a screen drawn again leaves nothing behind
    this.nowListeners.add(listener);
    view.register(() => this.nowListeners.delete(listener));
    paint();
  }


  /** What the Music pane is playing, for other screens to show (the lobby's music card):
   *  { title, by, cover, playing, time, duration } or null. `controls`: { toggle, previous, next, seek(share) },
   *  any of which may be missing (a radio station has no "next"). */
  setNowPlaying(now, controls) {
    const before = JSON.stringify(this.nowPlaying || null);
    this.nowPlaying = now;
    if (now && (!before || before === 'null' || JSON.parse(before).time !== now.time)) this.nowStamp = Date.now();
    this.musicControls = controls || {};
    if (now) this.noteMusicLast(now);
    if (JSON.stringify(now || null) === before) return;
    for (const listener of this.nowListeners || []) listener();
  }

  /** The lobby's music card: a record that turns while music plays (the song's cover is its label), and beside
   *  it the title, a time line and Previous / Play / Next for what the Music pane is playing. With nothing
   *  playing, the record opens the Music pane. `view` owns it. */
  certificateFolder() {
    return normalizePath(`${this.settings.folder}/Certificates`);
  }
  /** Every certificate (pictures and PDFs in <journal folder>/Certificates), newest first. */
  certificateFiles() {
    const prefix = `${this.certificateFolder()}/`;
    return this.app.vault.getFiles().filter((f) => f.path.startsWith(prefix) && CERT_EXT.test(f.extension)).sort((a, b) => b.name.localeCompare(a.name));
  }
  /** The certificates the lobby shows, in their order (files that were deleted drop out). */
  shownCertificates() {
    return (Array.isArray(this.settings.certificates) ? this.settings.certificates : [])
      .map((path) => this.app.vault.getAbstractFileByPath(path)).filter((f) => f instanceof TFile);
  }
  async setCertificateShown(path, on) {
    const list = (Array.isArray(this.settings.certificates) ? this.settings.certificates : []).filter((p) => p !== path);
    this.settings.certificates = on ? [...list, path] : list;
    await this.saveData(this.settings);
    this.refreshViews();
  }
  /** Copies picked pictures or PDFs into the Certificates folder as "<date> <title>.<ext>" (the file name is the
   *  title); `show` also puts them in the lobby. Returns how many were added. */
  async addCertificates(fileList, show) {
    const folder = this.certificateFolder();
    await this.ensureFolder(folder);
    const added = [];
    for (const picked of Array.from(fileList || [])) {
      const ext = (picked.name.split('.').pop() || '').toLowerCase();
      if (!CERT_EXT.test(ext)) { notify(`Not a picture or PDF: ${picked.name}`); continue; }
      if (picked.size > CERT_MAX_BYTES) { notify(`Too large (over 15 MB): ${picked.name}`); continue; }
      const title = safeName(picked.name.replace(/\.[^.]+$/, '')) || 'Certificate';
      let path = normalizePath(`${folder}/${isoDay(new Date())} ${title}.${ext}`);
      for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${isoDay(new Date())} ${title} ${n}.${ext}`);
      await this.app.vault.createBinary(path, await picked.arrayBuffer());
      added.push(path);
    }
    if (!added.length) return 0;
    if (show) {
      this.settings.certificates = [...(Array.isArray(this.settings.certificates) ? this.settings.certificates : []), ...added];
      await this.saveData(this.settings);
    }
    notify(added.length === 1 ? 'Certificate added.' : `${added.length} certificates added.`);
    this.refreshViews();
    return added.length;
  }
  /** Puts a certificate's picture into `frame`: the file itself, or a PDF's first page (drawn once, then kept). */
  certificateThumb(frame, file) {
    if (file.extension.toLowerCase() !== 'pdf') {
      frame.createEl('img', { attr: { src: this.app.vault.getResourcePath(file), alt: certTitle(file), loading: 'lazy' } });
      return;
    }
    const img = frame.createEl('img', { attr: { alt: certTitle(file) } });
    this.pdfThumbs = this.pdfThumbs || new Map();
    const key = `${file.path}|${file.stat ? file.stat.mtime : ''}`;
    const show = (url) => { if (url) img.setAttribute('src', url); else { img.remove(); setIcon(frame.createSpan({ cls: 'tvj-mcert-pdf' }), 'file-text'); } };
    if (this.pdfThumbs.has(key)) { this.pdfThumbs.get(key).then(show); return; }
    const made = (async () => {
      try {
        if (typeof loadPdfJs !== 'function') return '';
        const pdfjs = await loadPdfJs();
        const doc = await pdfjs.getDocument({ data: new Uint8Array(await this.app.vault.readBinary(file)) }).promise;
        const page = await doc.getPage(1);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 900 / Math.max(base.width, base.height) });
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
        doc.destroy();
        return canvas.toDataURL('image/jpeg', 0.88);
      } catch (e) {
        return '';
      }
    })();
    this.pdfThumbs.set(key, made);
    made.then(show);
  }
  /** The lobby's certificates: the ones you picked, under the flex and gym cards, and Choose… to pick them. */
  renderCertificates(parent) {
    const shown = this.shownCertificates();
    const box = parent.createDiv({ cls: 'tvj-member-certs' });
    const head = box.createDiv({ cls: 'tvj-mcerts-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'Certificates' });
    const choose = () => new CertificatesModal(this.app, this).open();
    if (!shown.length) {
      const empty = box.createEl('button', { cls: 'tvj-mcerts-empty' });
      setIcon(empty.createSpan({ cls: 'tvj-mcerts-empty-icon' }), 'award');
      empty.createDiv({ cls: 'tvj-mcerts-empty-title', text: 'Show your certificates' });
      empty.createDiv({ cls: 'tvj-muted', text: 'Funded accounts, payouts, passed evaluations: pick the ones to show here.' });
      empty.addEventListener('click', choose);
      return;
    }
    head.createEl('button', { cls: 'tvj-link', text: 'Choose…' }).addEventListener('click', choose);
    const grid = box.createDiv({ cls: 'tvj-mcerts' });
    for (const file of shown) {
      const tile = grid.createDiv({ cls: 'tvj-mcert', attr: { role: 'button', tabindex: '0', 'aria-label': `Open ${certTitle(file)}` } });
      this.certificateThumb(tile.createDiv({ cls: 'tvj-mcert-frame' }), file);
      tile.createDiv({ cls: 'tvj-mcert-name', text: certTitle(file) });
      tile.addEventListener('click', () => {
        if (file.extension.toLowerCase() === 'pdf') this.app.workspace.getLeaf('tab').openFile(file);
        else new ShotModal(this.app, file, certTitle(file)).open();
      });
      pressOnKey(tile);
    }
  }

  /** Forex Factory's calendar for this week ({ fetchedOn, fetchedAt, events }), kept in the settings so it shows
   *  offline too. It is fetched again at most once a day: the first time True Journal opens on a new day (and only
   *  then — the feed asks not to be fetched often). Resolves to what is kept when the fetch fails. */
  async calendar() {
    const kept = this.settings.calendarCache && Array.isArray(this.settings.calendarCache.events) ? this.settings.calendarCache : null;
    const today = isoDay(new Date());
    if (kept && kept.fetchedOn === today) return kept;
    if (!this.calendarJob) {
      this.calendarJob = (async () => {
        try {
          const res = await requestUrl({ url: FF_CALENDAR_URL, throw: false });
          const rows = res && res.status === 200 ? res.json : null;
          if (!Array.isArray(rows)) return kept;
          const next = { fetchedOn: today, fetchedAt: Date.now(), events: readCalendar(rows) };
          this.settings.calendarCache = next;
          await this.saveData(this.settings);
          this.refreshViews();
          return next;
        } catch (e) {
          return kept; // offline: the week kept from before, tried again next time
        } finally {
          this.calendarJob = null;
        }
      })();
    }
    return this.calendarJob;
  }

  /** Market headlines { items, at }: the public feeds in NEWS_FEEDS, kept for a month in news.json beside the plugin
   *  (so the week and month have something to count), and fetched again only after 15 minutes unless asked. */
  async loadNews(force) {
    const adapter = this.app.vault.adapter, path = `${this.manifest.dir}/news.json`;
    if (!this.newsKept) {
      let kept = null;
      try { kept = JSON.parse(await adapter.read(path)); } catch (e) { /* first time */ }
      this.newsKept = kept && Array.isArray(kept.items) ? kept : { items: [], at: 0 };
    }
    if (!force && Date.now() - this.newsKept.at < 15 * 60000) return this.newsKept;
    const got = await Promise.all(NEWS_FEEDS.map(async ([source, url]) => {
      try {
        const res = await requestUrl({ url, headers: { 'User-Agent': 'Mozilla/5.0' }, throw: false });
        return res && res.status === 200 ? readNewsFeed(res.text, source) : [];
      } catch (e) {
        return [];
      }
    }));
    const fresh = got.flat();
    if (!fresh.length) {
      if (this.newsKept.items.length) return this.newsKept;
      throw new Error(tx('Could not reach the news feeds.'));
    }
    this.newsKept = { items: mergeNews(this.newsKept.items, fresh), at: Date.now() };
    try { await adapter.write(path, JSON.stringify(this.newsKept)); } catch (e) { /* shown anyway */ }
    return this.newsKept;
  }

  /** The lobby's calendar card: the week's events from today on, by day, in this computer's time, with the impact
   *  and currency to show (kept in the settings). Today's past events are dimmed. */
  renderCalendarCard(parent) {
    const s = this.settings, vi = LANG === 'vi';
    const box = parent.createDiv({ cls: 'tvj-card tvj-calendar' });
    const head = box.createDiv({ cls: 'tvj-card-head' });
    head.createDiv({ cls: 'tvj-card-title', text: 'Economic calendar' });
    const tools = head.createDiv({ cls: 'tvj-options tvj-calendar-tools' });
    const impacts = Array.isArray(s.calendarImpacts) ? s.calendarImpacts : ['High', 'Medium'];
    const currency = typeof s.calendarCurrency === 'string' ? s.calendarCurrency : 'USD';
    const save = async () => { await this.saveData(s); this.refreshViews(); };
    for (const level of ['High', 'Medium', 'Low']) {
      const on = impacts.includes(level);
      (isLiquid() ? vkToggle(tools, level, on, null, { tone: level === 'High' ? 'bad' : '', cls: `vk-impact is-${level.toLowerCase()}` }) : tools.createEl('button', { cls: `tvj-chip tvj-impact-chip is-${level.toLowerCase()} ${on ? 'is-on' : ''}`, text: level, attr: { 'aria-pressed': String(on) } }))
        .addEventListener('click', () => { s.calendarImpacts = on ? impacts.filter((x) => x !== level) : [...impacts, level]; save(); });
    }
    const pick = tools.createEl('select', { cls: 'dropdown', attr: { 'aria-label': 'Currency' } });
    for (const [value, text] of [['', 'All'], ...FF_CURRENCIES.map((x) => [x, x])]) pick.createEl('option', { value, text });
    pick.value = currency;
    pick.addEventListener('change', () => { s.calendarCurrency = pick.value; save(); });
    const body = box.createDiv({ cls: 'tvj-calendar-body' });
    const draw = (cal) => {
      body.empty();
      if (!cal) { body.createEl('p', { cls: 'tvj-muted', text: 'Getting this week\'s calendar from Forex Factory…' }); return; }
      const now = new Date();
      const days = calendarDays(cal.events, { currency, impacts, now });
      if (!days.length) body.createEl('p', { cls: 'tvj-muted', text: impacts.length ? 'Nothing left this week for these filters.' : 'Pick an impact to show.' });
      const today = isoDay(now), tomorrow = isoDay(new Date(now.getTime() + 86400000));
      const clock = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
      // the next event: a "Now" line just above it and a countdown on it, kept current while the lobby is open
      const nextAt = Math.min(...days.flatMap((x) => x.events.map((e) => e.at)).filter((at) => at >= now.getTime()));
      let countdown = null;
      for (const { day, events } of days) {
        const d = new Date(`${day}T12:00:00`);
        const label = day === today ? tx('Today') : day === tomorrow ? tx('Tomorrow')
          : d.toLocaleDateString(vi ? 'vi-VN' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short' });
        body.createDiv({ cls: 'tvj-calendar-day', text: label });
        for (const e of events) {
          const isNext = e.at === nextAt;
          if (isNext && !countdown) body.createDiv({ cls: 'tvj-calendar-now', text: `${tx('Now')} · ${clock(now.getTime())}` });
          const row = body.createDiv({ cls: `tvj-calendar-row${e.at < now.getTime() ? ' is-past' : ''}${isNext ? ' is-next' : ''}` });
          row.createSpan({ cls: 'tvj-calendar-time', text: clock(e.at) });
          row.createSpan({ cls: `tvj-impact is-${e.impact.toLowerCase()}`, attr: { 'aria-label': tx(`${e.impact} impact`), title: tx(`${e.impact} impact`) } });
          row.createSpan({ cls: 'tvj-calendar-ccy', text: e.country });
          row.createSpan({ cls: 'tvj-calendar-title', text: e.title });
          const figures = [e.forecast && `${vi ? 'Dự báo' : 'F'} ${e.forecast}`, e.previous && `${vi ? 'Trước' : 'P'} ${e.previous}`].filter(Boolean).join(' · ');
          if (figures) row.createSpan({ cls: 'tvj-muted tvj-calendar-figures', text: figures, attr: { title: vi ? 'Dự báo · kỳ trước' : 'Forecast · previous' } });
          if (isNext && !countdown) countdown = row.createSpan({ cls: 'tvj-calendar-countdown', text: untilText(e.at - now.getTime()) });
        }
      }
      if (this.calendarTick) window.clearInterval(this.calendarTick);
      if (countdown) {
        this.calendarTick = window.setInterval(() => {
          if (!countdown.isConnected) { window.clearInterval(this.calendarTick); return; }
          const left = nextAt - Date.now();
          if (left <= 0) { window.clearInterval(this.calendarTick); draw(cal); return; } // it has happened: the next one takes over
          countdown.setText(untilText(left));
        }, 30000);
      }
      const when = new Date(cal.fetchedAt);
      box.createDiv({ cls: 'tvj-muted tvj-calendar-note', text: vi ? `Từ Forex Factory · cập nhật ${when.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: 'numeric', month: 'numeric' })} · giờ trên máy này`
        : `From Forex Factory · updated ${when.toLocaleString('en-US', { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false })} · times on this computer's clock` });
    };
    const kept = s.calendarCache && Array.isArray(s.calendarCache.events) ? s.calendarCache : null;
    draw(kept);
    if (!kept || kept.fetchedOn !== isoDay(new Date())) this.calendar().then((cal) => { if (box.isConnected && cal && cal !== kept) draw(cal); });
  }

  renderMusicCard(parent, view) {
    const card = parent.createDiv({ cls: 'tvj-card tvj-music-card' });
    const hide = card.createEl('button', { cls: 'tvj-music-hide', attr: { 'aria-label': 'Hide the music card' } });
    setIcon(hide, 'x');
    hide.addEventListener('click', async (e) => {
      e.stopPropagation();
      this.settings.lobbyMusicHidden = true;
      await this.saveData(this.settings);
      notify('Music card hidden. Settings → "Music card in the lobby" brings it back.');
      this.refreshViews();
    });
    const disc = card.createEl('button', { cls: 'tvj-disc', attr: { 'aria-label': 'Play or pause the music' } });
    const plate = disc.createSpan({ cls: 'tvj-disc-plate' });
    const art = plate.createEl('img', { cls: 'tvj-disc-art', attr: { alt: '' } });
    plate.createSpan({ cls: 'tvj-disc-hole' });
    const side = card.createDiv({ cls: 'tvj-music-card-side' });
    const label = side.createDiv({ cls: 'tvj-eyebrow', text: 'Music' });
    const title = side.createDiv({ cls: 'tvj-disc-title' });
    const by = side.createDiv({ cls: 'tvj-muted' });
    const line = side.createDiv({ cls: 'tvj-player-line', attr: { role: 'slider', 'aria-label': 'Position in the song', tabindex: '0' } });
    const fill = line.createDiv({ cls: 'tvj-player-fill' });
    const times = side.createDiv({ cls: 'tvj-player-times' });
    const at = times.createSpan({ text: '0:00' });
    const total = times.createSpan({ text: '0:00' });
    this.mountLyrics(side, view);
    // the keys are bare glyphs, as on a music player: no boxes around them
    const glyph = (el, name) => {
      el.empty();
      const svg = el.createSvg('svg', { attr: { viewBox: '0 0 24 24', 'aria-hidden': 'true' } });
      for (const [d, line] of MUSIC_GLYPHS[name]) svg.createSvg('path', { attr: line ? { d, fill: 'none', stroke: 'currentColor', 'stroke-width': '1.8', 'stroke-linecap': 'round' } : { d, fill: 'currentColor' } });
      el.dataset.glyph = name;
    };
    const keys = side.createDiv({ cls: 'tvj-music-card-keys' });
    const previous = keys.createEl('button', { cls: 'tvj-music-key', attr: { 'aria-label': 'Previous' } });
    const toggle = keys.createEl('button', { cls: 'tvj-music-key is-main', attr: { 'aria-label': 'Play or pause the music' } });
    const next = keys.createEl('button', { cls: 'tvj-music-key', attr: { 'aria-label': 'Next' } });
    glyph(previous, 'previous');
    glyph(toggle, 'play');
    glyph(next, 'next');
    this.mountSaveButtons(keys, view);
    // loudness: a quiet speaker, a line to drag, a loud speaker
    const loud = side.createDiv({ cls: 'tvj-music-volume' });
    glyph(loud.createSpan({ cls: 'tvj-music-volume-icon' }), 'quiet');
    const volumeLine = loud.createDiv({ cls: 'tvj-player-line', attr: { role: 'slider', 'aria-label': txIn('music', 'Volume'), tabindex: '0', 'aria-valuemin': '0', 'aria-valuemax': '100' } });
    const volumeFill = volumeLine.createDiv({ cls: 'tvj-player-fill' });
    glyph(loud.createSpan({ cls: 'tvj-music-volume-icon' }), 'loud');
    const volumeNow = () => { const v = Number(this.settings.musicVolume); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; };
    const showVolume = (share) => { fillTo(volumeFill, share); volumeLine.setAttribute('aria-valuenow', String(Math.round(share * 100))); };
    const setVolume = (share) => this.setMusicVolume(share); // one place sets it for every source, and saves it
    this.watchMusicVolume(view, showVolume); // a slider elsewhere moves this one too
    showVolume(volumeNow());
    let volumeHeld = false;
    const volumeAt = (e) => { const box = volumeLine.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)); };
    volumeLine.addEventListener('pointerdown', (e) => {
      volumeHeld = true;
      volumeLine.addClass('is-held');
      try { volumeLine.setPointerCapture(e.pointerId); } catch (err) { /* the drag still works while over the line */ }
      setVolume(volumeAt(e), false);
      e.preventDefault();
    });
    volumeLine.addEventListener('pointermove', (e) => { if (volumeHeld) setVolume(volumeAt(e), false); });
    for (const event of ['pointerup', 'pointercancel']) volumeLine.addEventListener(event, () => { if (!volumeHeld) return; volumeHeld = false; volumeLine.removeClass('is-held'); this.saveData(this.settings); });
    volumeLine.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      setVolume(Math.max(0, Math.min(1, volumeNow() + (e.key === 'ArrowRight' ? 0.05 : -0.05))), true);
      e.preventDefault();
    });
    const clock = (seconds) => { const t = Math.max(0, Math.floor(seconds || 0)); const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(t % 60).padStart(2, '0')}`; };
    let held = false, settleUntil = 0;
    const paint = () => {
      if (!card.isConnected) return;
      const now = this.nowPlaying;
      const controls = this.musicControls || {};
      disc.classList.toggle('is-playing', !!(now && now.playing));
      disc.classList.toggle('is-empty', !now);
      if (now && now.cover) { if (art.getAttribute('src') !== now.cover) art.setAttribute('src', now.cover); } else art.removeAttribute('src');
      label.setText(tx(now ? (now.playing ? 'Now playing' : 'Paused') : 'Music'));
      const name = now ? now.title : tx('Nothing is playing');
      if (title.textContent !== name) title.setText(name);
      const who = now ? now.by || '' : tx('Open Music to pick a song');
      if (by.textContent !== who) by.setText(who);
      const known = !!(now && now.duration > 0 && Number.isFinite(now.duration));
      // while the line is being dragged (and for a moment after, until the player has jumped) the hand leads
      if (!held && Date.now() > settleUntil) {
        fillTo(fill, known ? now.time / now.duration : 0);
        at.setText(clock(now ? now.time : 0));
      }
      total.setText(known ? clock(now.duration) : '–:––');
      const want = now && now.playing ? 'pause' : 'play';
      if (toggle.dataset.glyph !== want) glyph(toggle, want);
      if (!volumeHeld) showVolume(volumeNow());
      previous.disabled = !controls.previous;
      next.disabled = !controls.next;
      toggle.disabled = false;
    };
    const play = () => {
      const controls = this.musicControls || {};
      if (this.nowPlaying && controls.toggle) controls.toggle();
      else this.openView(MUSIC_VIEW_TYPE);
    };
    disc.addEventListener('click', play);
    toggle.addEventListener('click', play);
    previous.addEventListener('click', () => { const c = this.musicControls || {}; if (c.previous) c.previous(); });
    next.addEventListener('click', () => { const c = this.musicControls || {}; if (c.next) c.next(); });
    // The time line: press anywhere or drag along it; the song jumps when the pointer is let go.
    const canSeek = () => { const c = this.musicControls || {}; const now = this.nowPlaying; return !!(c.seek && now && now.duration > 0 && Number.isFinite(now.duration)); };
    const shareAt = (e) => { const box = line.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)); };
    const show = (share) => { fillTo(fill, share); at.setText(clock(share * this.nowPlaying.duration)); };
    const jump = (share) => { settleUntil = Date.now() + 1500; show(share); this.musicControls.seek(share); };
    line.addEventListener('pointerdown', (e) => {
      if (!canSeek()) return;
      held = true;
      line.addClass('is-held');
      try { line.setPointerCapture(e.pointerId); } catch (err) { /* the drag still works while over the line */ }
      show(shareAt(e));
      e.preventDefault();
    });
    line.addEventListener('pointermove', (e) => { if (held && canSeek()) show(shareAt(e)); });
    const release = (e, cancelled) => {
      if (!held) return;
      held = false;
      line.removeClass('is-held');
      if (!cancelled && canSeek()) jump(shareAt(e));
      else paint();
    };
    line.addEventListener('pointerup', (e) => release(e, false));
    line.addEventListener('pointercancel', (e) => release(e, true));
    line.addEventListener('keydown', (e) => {
      if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !canSeek()) return;
      const now = this.nowPlaying;
      jump(Math.max(0, Math.min(1, (now.time + (e.key === 'ArrowRight' ? 5 : -5)) / now.duration)));
      e.preventDefault();
    });
    this.nowListeners = this.nowListeners || new Set();
    this.nowListeners.add(paint);
    view.register(() => this.nowListeners.delete(paint));
    paint();
    return card;
  }

  /** Re-draws a screen when journal data changed: a trade, a gym session, or a file in the journal folder.
   *  Edits to the other notes of the vault are ignored, so writing elsewhere does not redraw the journal. */
  watchData(view, render) {
    let timer = null;
    view.register(() => { if (timer !== null) window.clearTimeout(timer); });
    const refresh = (file, _data, cache) => {
      if (!this.concerns(file, cache) && !(typeof _data === 'string' && this.concerns({ path: _data }))) return; // (a rename: the old path counts too)
      window.clearTimeout(timer);
      // a data change redraws in place: nothing flies in again, the scroll place stays
      timer = window.setTimeout(() => { timer = null; if (view.containerEl && view.containerEl.isConnected) softRender(view, render); }, 300);
    };
    view.registerEvent(this.app.metadataCache.on('changed', refresh));
    view.registerEvent(this.app.vault.on('delete', refresh));
    view.registerEvent(this.app.vault.on('rename', refresh));
  }

  /** Whether a changed file is part of the journal. */
  concerns(file, cache) {
    if (!file || !file.path) return true; // the host did not say which file changed
    if (file.path.startsWith(`${this.settings.folder}/`) || this.journalPaths.has(file.path)) return true;
    if (this.source !== 'own' && file.path.startsWith(`${this.source}/`)) return true;
    const fm = cache && cache.frontmatter;
    return !!(fm && (tradeFromFrontmatter(fm) || gymFromFrontmatter(fm)));
  }

  /** In Obsidian the card emblems and rank pictures come from the plugin's own folder (art/, listed in
   *  art/art.json). On a site the site hands them over instead (see setCardArt, setRankArt). */
  /** The rank pictures, read first and on their own as the plugin starts (the other pictures wait for the
   *  workspace): every rank on screen waits for them, so the old drawn crest never shows first. */
  /** The plugin's own typefaces (Inter, Inter Tight, Geist Mono), read once. Done before any screen draws, so
   *  no screen is set in the system font and then reflowed (and no redraw is needed when they arrive). */
  async loadFonts() {
    if (this.fontsDone) return this.fontsDone;
    const dir = this.manifest && this.manifest.dir;
    const adapter = this.app.vault.adapter;
    this.fontsDone = (async () => {
      const load = async (family, file, opts) => {
        try {
          let bytes = null;
          if (dir && adapter && adapter.readBinary && await adapter.exists(`${dir}/fonts/${file}`)) bytes = await adapter.readBinary(`${dir}/fonts/${file}`);
          else if (BUNDLED_FONTS_B64[file]) bytes = decodeB64Bytes(BUNDLED_FONTS_B64[file]);
          if (!bytes) return;
          const face = new FontFace(family, bytes, opts);
          const loaded = await face.load();
          if (this.unloading) return;
          document.fonts.add(loaded);
          (this.fontFaces || (this.fontFaces = new Set())).add(loaded);
        } catch (e) { /* the next font in the family's list is used */ }
      };
      // every face is read side by side (one after another took the sum of them all, and the intro's face came last)
      // Vision's three faces (OFL, bundled in fonts/ or embedded at build, variable in weight): Inter for body text, Inter Tight
      // for the display level, Geist Mono for times and micro-labels. A screen or card drawn before they load would reflow.
      const all = [['TJ Inter', 'InterVariable.woff'], ['TJ Inter Tight', 'InterTight.ttf'], ['TJ Geist Mono', 'GeistMono-Variable.woff2']].map(([family, file]) => load(family, file, { weight: '100 900', style: 'normal' }));
      await Promise.all(all);
    })();
    return this.fontsDone;
  }

  async loadRankArt() {
    const dir = this.manifest && this.manifest.dir;
    const adapter = this.app.vault.adapter;
    const ranks = {};
    try {
      if (!dir || !adapter || !adapter.readBinary) return;
      await this.loadFonts(); // (a no-op when the start-up already did it)
      if (BUILD_LOOK === 'liquid') return; // Vision has no ranks: nothing else to read here, and nothing to redraw
      const spec = JSON.parse(await adapter.read(`${dir}/art/art.json`));
      await Promise.all((spec.ranks || []).map(async (tier) => {
        try {
          const url = URL.createObjectURL(new Blob([await adapter.readBinary(`${dir}/art/rank/${tier}.png`)], { type: 'image/png' }));
          const image = await new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = url; });
          if (image) ranks[tier] = { src: image.src, image };
        } catch (e) { /* that tier keeps the drawn crest */ }
      }));
    // Not ranked yet (too few trades): the set has no picture for that, so the lowest emblem is shown in grey.
      // Without it an unranked profile fell back to the old drawn crest.
      if (!ranks.unranked && ranks.iron) {
        try {
          const from = ranks.iron.image;
          const grey = document.createElement('canvas');
          grey.width = from.width;
          grey.height = from.height;
          const g = grey.getContext('2d');
          g.filter = 'grayscale(1) brightness(0.8)';
          g.globalAlpha = 0.7;
          g.drawImage(from, 0, 0);
          const blob = await new Promise((resolve) => grey.toBlob(resolve, 'image/png'));
          const url = URL.createObjectURL(blob);
          const image = await new Promise((resolve) => {
            const picture = new Image();
            picture.onload = () => resolve(picture);
            picture.onerror = () => resolve(null);
            picture.src = url;
          });
          if (image) ranks.unranked = { src: url, image };
        } catch (e) {
          // the drawn crest stays for an unranked profile
        }
      }
    } catch (e) {
      // no pictures: the drawn crests
    } finally {
      RANK_ART = { ...ranks, ...RANK_ART };
      RANK_ART_READY = true;
      if (BUILD_LOOK !== 'liquid') this.refreshViews();
    }
  }

  async loadBundledArt() {
    const dir = this.manifest && this.manifest.dir;
    const adapter = this.app.vault.adapter;
    let spec = null;
    if (dir && adapter && adapter.read) {
      try { spec = JSON.parse(await adapter.read(`${dir}/art/art.json`)); } catch (e) { spec = null; }
    }
    const embedded = BUNDLED_ART_DATA;
    const activeSpec = spec || (embedded && embedded.spec);
    if (!activeSpec) return;
    const imageFromBytes = (bytes, type) => {
      if (!bytes) return Promise.resolve(null);
      const url = URL.createObjectURL(new Blob([bytes], { type }));
      return new Promise((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = url;
      });
    };
    const load = async (path, type, b64) => {
      if (dir && adapter && adapter.readBinary && path) {
        try { return await imageFromBytes(await adapter.readBinary(path), type); } catch (e) { /* fall through to embedded */ }
      }
      return b64 ? imageFromBytes(decodeB64Bytes(b64), type) : null;
    };
    const cards = {};
    const certs = {};
    const firms = {};
    const platforms = {};
    const jobs = [
      // each firm's logo, by its name on the list (two names can share one picture)
      ...Object.entries(activeSpec.firms || {}).map(async ([name, key]) => {
        const image = await load(dir ? `${dir}/art/firm/${key}.png` : '', 'image/png', embedded && embedded.firms && embedded.firms[key]);
        if (image) firms[name] = filledLogo(image);
      }),
      // each import platform's mark, by its choice id
      ...Object.entries(activeSpec.platforms || {}).map(async ([id, key]) => {
        const image = await load(dir ? `${dir}/art/platform/${key}.png` : '', 'image/png', embedded && embedded.platforms && embedded.platforms[key]);
        if (image) platforms[id] = filledLogo(image);
      }),
    ];
    if (BUILD_LOOK !== 'liquid' && dir) {
      jobs.push(
        ...(activeSpec.certs || []).map(async (key) => {
          const image = await load(`${dir}/art/cert/${key}.jpg`, 'image/jpeg');
          if (image) certs[key] = image;
        }),
        ...Object.entries(activeSpec.cards || {}).map(async ([key, card]) => {
          const image = await load(`${dir}/art/card/${key}.jpg`, 'image/jpeg');
          if (image) cards[key] = { ...card, image };
        }),
      );
    }
    await Promise.all(jobs);
    CARD_ART = cards;
    ART_CACHE.clear();
    CERT_ART = certs;
    FIRM_LOGOS = firms;
    PLATFORM_LOGOS = platforms;
    await this.loadCertPicture();
    if (BUILD_LOOK !== 'liquid') this.refreshViews(); // Vision's main screens do not show this art: no redraw
  }

  /** Your rank over all your own trades, with penalties: what card designs and the trophy room go by. */
  ownRank() {
    const s = this.settings;
    // kept until a note changes (the data cache is emptied then) or a setting it reads does: the lobby, every card
    // dialog and the skin picker ask for it, often several times in one drawing
    const key = this.inObsidian ? `rank:${JSON.stringify([s.gymTarget, s.journalTarget, s.maxTradesPerDay, s.accountInfo])}` : '';
    if (key && this.dataCache.has(key)) return this.dataCache.get(key);
    const rank = this.workOwnRank();
    if (key) this.dataCache.set(key, rank);
    return rank;
  }

  workOwnRank() {
    const s = this.settings;
    const trades = this.getTrades('own').map((x) => x.trade);
    const gym = this.getGymSessions().map((x) => x.session);
    const streaks = computeStreaks(trades, gym, Math.max(1, Number(s.gymTarget) || 3), Math.max(1, Number(s.journalTarget) || 3));
    const demo = demoAccountsOf(s.accountInfo); // Demo accounts do not count towards your rank
    return computeRank(trades.filter((t) => !demo.has(accountName(t))), streaks, { accountInfo: s.accountInfo, accounts: this.allAccounts(trades).filter((a) => a !== NO_ACCOUNT && !demo.has(a)), maxTradesPerDay: s.maxTradesPerDay });
  }

  /** Your profile picture: <journal folder>/Profile/avatar.<png|jpg|webp|gif>, if there is one. */
  avatarFile() {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp', 'gif']) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Profile/avatar.${ext}`));
      if (file instanceof TFile) return file;
    }
    return null;
  }

  /** A background picture you uploaded for one kind of card: <journal folder>/Profile/<name>.<png|jpg|webp>.
   *  `name` is 'profile-card' or 'gym-card' (the flex card's own picture keeps its older helpers below). */
  pictureFile(name) {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp', ...(MOVING_PICTURES.includes(name) ? CARD_VIDEO_EXTS : [])]) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Profile/${name}.${ext}`));
      if (file instanceof TFile) return file;
    }
    return null;
  }

  /** A video file from the vault as a <video> stopped on its first frame (silent, looping); null if unreadable. */
  async loadVideo(file) {
    try {
      const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type: file.extension === 'webm' ? 'video/webm' : 'video/mp4' }));
      return await new Promise((resolve) => {
        const video = document.createElement('video');
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'auto';
        video.onloadeddata = () => resolve(video);
        video.onerror = () => resolve(null);
        video.src = url;
      });
    } catch (e) {
      return null;
    }
  }

  /** That picture, loaded and ready to draw; null when there is none or it cannot be read. A video (profile and
   *  gym cards) comes back as a <video> on its first frame. */
  async loadPicture(name) {
    const file = this.pictureFile(name);
    if (!file) return null;
    if (CARD_VIDEO_EXTS.includes(file.extension)) return this.loadVideo(file);
    try {
      const type = `image/${file.extension === 'jpg' ? 'jpeg' : file.extension}`;
      const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });
    } catch (e) {
      return null;
    }
  }

  /** Replaces that picture with a picked image file (pass null to remove it). Returns whether it was done. */
  async savePicture(name, picked) {
    // a new background replaces a YouTube one and clears any prior crop (setPictureFromYouTube names it again afterwards)
    let dirty = false;
    if (this.settings.pictureYouTube && this.settings.pictureYouTube[name]) {
      this.settings.pictureYouTube = { ...this.settings.pictureYouTube, [name]: '' };
      dirty = true;
    }
    if (name === 'vision-card' && this.settings.visionCard && this.settings.visionCard.crop) {
      this.settings.visionCard = { ...this.settings.visionCard, crop: null };
      dirty = true;
    }
    if (dirty) await this.saveData(this.settings);
    const clear = async () => { for (let old = this.pictureFile(name); old; old = this.pictureFile(name)) await this.app.vault.trash(old, true); };
    if (picked) {
      const ext = (picked.name.split('.').pop() || '').toLowerCase();
      const video = MOVING_PICTURES.includes(name) && CARD_VIDEO_EXTS.includes(ext);
      if (!video && !/^(png|jpe?g|webp)$/.test(ext)) { notify(MOVING_PICTURES.includes(name) ? 'Pick a PNG, JPG or WebP picture, or an MP4, WebM or MOV video.' : 'Pick a PNG, JPG or WebP picture.'); return false; }
      if (!video && picked.size > 8 * 1024 * 1024) { notify('That picture is over 8 MB — pick a smaller one.'); return false; }
      if (video && picked.size > 80 * 1024 * 1024) { notify('That video is over 80 MB — pick a shorter one.'); return false; }
      const data = await picked.arrayBuffer();
      await clear();
      const folder = normalizePath(`${this.settings.folder}/Profile`);
      await this.ensureFolder(folder);
      await this.app.vault.createBinary(normalizePath(`${folder}/${name}.${ext}`), data);
    } else {
      await clear();
    }
    return true;
  }

  /** Upload / change / remove buttons for one of those pictures, added to `parent`. `after` runs once it changed. */
  pictureButtons(parent, name, after, opts = {}) {
    const has = !!this.pictureFile(name);
    // the lobby shows the profile card's moving background too: it is drawn again as soon as that changes (the gym
    // card dialog redraws the lobby itself, once its design is saved)
    if (name === 'profile-card') { const then = after; after = (...args) => { this.refreshViews(); return then(...args); }; }
    const accept = `image/png,image/jpeg,image/webp${MOVING_PICTURES.includes(name) ? ',video/mp4,video/webm,video/quicktime,.mov,.m4v' : ''}`;
    const input = parent.createEl('input', { attr: { type: 'file', accept, hidden: 'true' } });
    input.addEventListener('change', async () => {
      if (input.files && input.files[0] && await this.savePicture(name, input.files[0])) after(true);
    });
    const compact = !!opts.compact;
    parent.createEl('button', { text: tx(has ? (compact ? 'Change' : 'Change background') : (compact ? 'Upload' : 'Upload background')) }).addEventListener('click', () => input.click());
    if (name === 'profile-card' || name === 'period-card' || name === 'vision-card') {
      parent.createEl('button', { text: tx(compact ? 'Video link' : 'Use a video link') }).addEventListener('click', () => {
        new TextPromptModal(this.app, 'Paste a video link (YouTube, TikTok, Instagram…)', '', async (link) => { if (await this.setPictureFromYouTube(name, link)) after(true); }).open();
      });
    }
    if (opts.extra) opts.extra(parent, has);
    if (has) {
      const rm = parent.createEl('button', compact ? { cls: 'tvj-lq-icon-btn tvj-vc-rm-btn', attr: { 'aria-label': tx('Remove background'), title: tx('Remove background') } } : { text: tx('Remove background') });
      if (compact) setIcon(rm, 'trash-2');
      rm.addEventListener('click', async () => { await this.savePicture(name, null); after(false); });
    }
    return has;
  }

  /** The picture behind the "Your picture" card: <journal folder>/Profile/card.<png|jpg|webp>, if there is one. */
  cardPictureFile() {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp', ...CARD_VIDEO_EXTS]) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Profile/card.${ext}`));
      if (file instanceof TFile) return file;
    }
    return null;
  }

  /** The card picture, loaded and ready to draw; null when there is none or it cannot be read. A video background
   *  comes back as a <video> stopped on its first frame: drawn once it is a still, played it is a moving card. */
  async cardPicture() {
    const file = this.cardPictureFile();
    if (!file) return null;
    if (CARD_VIDEO_EXTS.includes(file.extension)) return this.loadVideo(file);
    try {
      const type = `image/${file.extension === 'jpg' ? 'jpeg' : file.extension}`;
      const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });
    } catch (e) {
      return null;
    }
  }

  /** Replaces the card picture with a picked image file and switches to that design (pass null to remove it). */
  async setCardPicture(picked) {
    this.settings.cardYouTube = ''; // a new background replaces a YouTube one (setCardPictureFromYouTube sets it again)
    this.settings.cardTikTok = '';
    const clear = async () => { for (let old = this.cardPictureFile(); old; old = this.cardPictureFile()) await this.app.vault.trash(old, true); };
    if (picked) {
      const ext = (picked.name.split('.').pop() || '').toLowerCase();
      const video = CARD_VIDEO_EXTS.includes(ext);
      if (!video && !/^(png|jpe?g|webp)$/.test(ext)) { notify('Pick a PNG, JPG or WebP picture, or an MP4, WebM or MOV video.'); return false; }
      if (!video && picked.size > 8 * 1024 * 1024) { notify('That picture is over 8 MB — pick a smaller one.'); return false; }
      if (video && picked.size > 80 * 1024 * 1024) { notify('That video is over 80 MB — pick a shorter one.'); return false; }
      const data = await picked.arrayBuffer();
      await clear();
      const folder = normalizePath(`${this.settings.folder}/Profile`);
      await this.ensureFolder(folder);
      await this.app.vault.createBinary(normalizePath(`${folder}/card.${ext}`), data);
      this.settings.cardSkin = 'custom';
    } else {
      await clear();
      if (this.settings.cardSkin === 'custom') this.settings.cardSkin = 'classic';
    }
    await this.saveData(this.settings);
    this.refreshViews();
    return true;
  }

  /** A YouTube video's cover picture as bytes (the largest there is), or null when it cannot be had. */
  async youtubeCover(id) {
    for (const size of ['maxresdefault', 'hqdefault']) {
      const url = `https://i.ytimg.com/vi/${id}/${size}.jpg`;
      try {
        const response = await requestUrl({ url, throw: false });
        const data = response.status === 200 ? response.arrayBuffer : null;
        if (data && data.byteLength > 2000) return data;
      } catch (e) {
        // try the next size
      }
    }
    return null;
  }

  /** Uses a YouTube video as the flex card's background: the video plays behind the card in its dialog, and its
   *  cover picture is what stills of the card use. `link` is any address of the video. */
  async setCardPictureFromYouTube(link) {
    // on a computer with yt-dlp the video itself is downloaded and becomes the card's video file: it plays with its
    // sound, and Save video renders it at its full size. Where that cannot be done the video plays in a frame.
    if (canRunTools(this.app) && isVideoUrl(String(link || '').trim())) {
      const taken = await this.cardVideoFromLink(String(link).trim());
      if (taken !== null) return taken;
    }
    if (isTikTok(link)) return this.setCardPictureFromTikTok(link);
    const id = (youtubeTarget(link) || {}).video;
    if (!id) { notOnYouTube(this.app, link); return false; }
    const data = await this.youtubeCover(id);
    if (!data) { notify('The cover of that video could not be downloaded.'); return false; }
    if (!await this.setCardPicture({ name: 'cover.jpg', size: data.byteLength, arrayBuffer: async () => data })) return false;
    this.settings.cardYouTube = id;
    await this.saveData(this.settings);
    this.refreshViews(); // the lobby's member card plays it too
    return true;
  }

  /** The same with a TikTok video. TikTok's own "oEmbed" address (made for showing a link) tells which video a
   *  link is, short share links included, and where its cover is. */
  async setCardPictureFromTikTok(link) {
    const found = await this.tiktokVideo(link);
    if (!found) return false;
    if (!await this.setCardPicture({ name: 'cover.jpg', size: found.cover.byteLength, arrayBuffer: async () => found.cover })) return false;
    this.settings.cardTikTok = found.id;
    await this.saveData(this.settings);
    this.refreshViews(); // the lobby's member card plays it too
    return true;
  }

  /** Which video a TikTok link is and its cover picture, as { id, cover }; null (with a notice) when it cannot be had. */
  async tiktokVideo(link) {
    const get = async (url, kind) => {
      try {
        const response = await requestUrl({ url, throw: false });
        if (response.status !== 200) return null;
        return kind === 'binary' ? response.arrayBuffer : kind === 'text' ? response.text : response.json;
      } catch (e) {
        return null; // not reachable, or not the kind of answer asked for
      }
    };
    // A shared link carries more than the video: tokens saying who shared it, or only a short code. The video's
    // own plain address is worked out first, and that is what TikTok is asked about.
    let found = tiktokAddress(link);
    if (!found) {
      // a short share link (vt. / vm. / tiktok.com/t/): the page it leads to names the video
      const page = await get(String(link).trim(), 'text');
      found = page ? tiktokAddress((String(page).match(/https?:\\?\/\\?\/www\.tiktok\.com\\?\/@[\w.-]*\\?\/(?:video|photo)\\?\/\d+/) || [''])[0].replace(/\\/g, '')) : null;
    }
    let info = null;
    for (const address of [found && found.address, String(link).trim()]) {
      if (!address || info) continue;
      info = await get(`https://www.tiktok.com/oembed?url=${encodeURIComponent(address)}`);
      if (info && !info.embed_product_id && !info.thumbnail_url) info = null;
    }
    const id = (found && found.id) || (info && (String(info.embed_product_id || '').match(/^\d+$/) || String(info.html || '').match(/data-video-id="(\d+)"/) || []).pop());
    if (!id) { notify('That TikTok video could not be read. Check that the link opens a public video.'); return null; }
    let data = info && info.thumbnail_url ? await get(info.thumbnail_url, 'binary') : null;
    if (!data || data.byteLength < 2000) {
      // the video is known but its cover is not to be had: a plain dark picture stands in, and the video still plays
      data = await new Promise((resolve) => {
        const blank = document.createElement('canvas');
        blank.width = 1280;
        blank.height = 720;
        const ctx = blank.getContext('2d');
        ctx.fillStyle = '#0b0b0c';
        ctx.fillRect(0, 0, 1280, 720);
        blank.toBlob((blob) => (blob ? blob.arrayBuffer().then(resolve) : resolve(null)), 'image/jpeg', 0.9);
      });
      if (!data) { notify('The cover of that video could not be downloaded.'); return null; }
      notify('The cover of that video could not be downloaded: the video plays, and stills use a plain background.');
    }
    return { id, cover: data };
  }

  /** The same for one of the other backgrounds (see pictureFile), e.g. 'profile-card'. */
  async setPictureFromYouTube(name, link) {
    // on a computer with yt-dlp the video itself is downloaded and becomes the card's video file (see cardVideoFromLink)
    if (MOVING_PICTURES.includes(name) && canRunTools(this.app) && isVideoUrl(String(link || '').trim())) {
      const taken = await this.cardVideoFromLink(String(link).trim(), (picked) => this.savePicture(name, picked));
      if (taken !== null) return taken;
    }
    if (isTikTok(link)) {
      // kept in the same place as a YouTube video, marked 'tiktok:'
      const found = await this.tiktokVideo(link);
      if (!found) return false;
      if (!await this.savePicture(name, { name: 'cover.jpg', size: found.cover.byteLength, arrayBuffer: async () => found.cover })) return false;
      this.settings.pictureYouTube = { ...(this.settings.pictureYouTube || {}), [name]: `tiktok:${found.id}` };
      await this.saveData(this.settings);
      return true;
    }
    const id = (youtubeTarget(link) || {}).video;
    if (!id) { notOnYouTube(this.app, link); return false; }
    const data = await this.youtubeCover(id);
    if (!data) { notify('The cover of that video could not be downloaded.'); return false; }
    if (!await this.savePicture(name, { name: 'cover.jpg', size: data.byteLength, arrayBuffer: async () => data })) return false;
    this.settings.pictureYouTube = { ...(this.settings.pictureYouTube || {}), [name]: id };
    await this.saveData(this.settings);
    return true;
  }

  /** The card designs as buttons. "Your picture" opens the file picker until a picture exists; after that it has
   *  its own change / remove buttons. `after` runs when the choice changed (the views are refreshed already). */
  renderSkinPicker(parent, rank, after, { single = false } = {}) {
    const settings = this.settings;
    const own = this.source === 'own';
    // the ticket is one trade's design: offered only on a single trade's card
    const open = unlockedSkins(rank).filter((k) => (single || !k.single) && !(k.vision && !isLiquid())).map((k) => k.key); // Report: Vision only
    const hasPicture = !!this.cardPictureFile();
    const chosen = open.includes(settings.cardSkin) && (settings.cardSkin !== 'custom' || hasPicture) ? settings.cardSkin : 'classic';
    const done = () => { if (after) after(); };
    const input = parent.createEl('input', { attr: { type: 'file', accept: 'image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,.mov,.m4v', hidden: 'true' } });
    input.addEventListener('change', async () => {
      if (input.files && input.files[0] && await this.setCardPicture(input.files[0])) done();
    });
    const picker = parent.createDiv({ cls: 'tvj-skins' });
    const skinButton = (k) => {
      const locked = !open.includes(k.key);
      const b = picker.createEl('button', { cls: `tvj-skin ${k.key === chosen ? 'is-active' : ''} ${locked ? 'is-locked' : ''}`, attr: { 'aria-pressed': String(k.key === chosen) } });
      const chip = b.createSpan({ cls: 'tvj-skin-chip' });
      chip.style.background = skinChip(k);
      if (k.custom && hasPicture && !CARD_VIDEO_EXTS.includes(this.cardPictureFile().extension)) {
        chip.style.backgroundImage = `url("${this.app.vault.getResourcePath(this.cardPictureFile())}")`;
        chip.style.backgroundSize = 'cover';
        chip.style.backgroundPosition = 'center';
      }
      const text = b.createSpan({ cls: 'tvj-skin-text' });
      text.createSpan({ cls: 'tvj-skin-name', text: k.name });
      const sub = text.createSpan({ cls: 'tvj-tile-sub' });
      if (locked && !k.custom) {
        // locked: the rank it unlocks at
        setIcon(sub.createSpan({ cls: 'tvj-skin-lock' }), 'lock');
        sub.createSpan({ text: k.tier });
        b.setAttribute('aria-label', `Unlocks at ${k.tier}`);
      } else sub.setText(k.custom ? (hasPicture ? 'Your background' : 'Upload a background') : k.fun ? 'Just for fun' : k.from ? `${k.tier} card` : 'Always yours');
      if (locked || !own) { b.disabled = true; return b; }
      b.addEventListener('click', async () => {
        if (k.custom && !hasPicture) { input.click(); return; }
        settings.cardSkin = k.key;
        await this.saveData(settings);
        this.refreshViews();
        done();
      });
      return b;
    };
    // your own picture leads the list; the rank designs follow in rank order (Classic is where the ranks start).
    // The designs anyone can pick, whatever the rank, wait behind one "More designs" slot.
    const shown = CARD_SKINS.filter((k) => (single || !k.single) && !(k.vision && !isLiquid()));
    const free = (k) => !k.custom && !k.from && k.key !== 'classic';
    for (const k of [...shown.filter((k) => k.custom), ...shown.filter((k) => !k.custom && !free(k))]) skinButton(k);
    const extras = shown.filter(free);
    if (extras.length) {
      const inside = extras.find((k) => k.key === chosen);
      const slot = picker.createEl('button', { cls: `tvj-skin tvj-skin-more ${inside && !this.skinsMore ? 'is-active' : ''}`, attr: { 'aria-expanded': String(!!this.skinsMore) } });
      const stack = slot.createSpan({ cls: 'tvj-skin-chip tvj-skin-stack' });
      for (const k of (inside ? [inside, ...extras.filter((x) => x !== inside)] : extras).slice(0, 3).reverse()) stack.createSpan().style.background = skinChip(k);
      const text = slot.createSpan({ cls: 'tvj-skin-text' });
      const name = text.createSpan({ cls: 'tvj-skin-name' });
      const sub = text.createSpan({ cls: 'tvj-tile-sub' });
      const rows = extras.map(skinButton);
      const show = () => {
        name.setText(tx(this.skinsMore ? 'Fewer designs' : 'More designs'));
        sub.setText(inside && !this.skinsMore ? `${inside.name} · ${tx('chosen')}` : LANG === 'vi' ? `${extras.length} mẫu` : `${extras.length} designs`);
        slot.setAttribute('aria-expanded', String(!!this.skinsMore));
        slot.toggleClass('is-open', !!this.skinsMore);
        slot.toggleClass('is-active', !!inside && !this.skinsMore);
        for (const r of rows) r.toggleClass('tvj-hidden', !this.skinsMore);
      };
      slot.addEventListener('click', () => { this.skinsMore = !this.skinsMore; show(); });
      show();
    }
    if (own) {
      // your own background: a picture, a video (the card then moves) or the cover of a YouTube video
      const tools = parent.createDiv({ cls: 'tvj-options tvj-skin-tools' });
      tools.createEl('button', { text: hasPicture ? 'Change card picture' : 'Upload a picture or video' }).addEventListener('click', () => input.click());
      tools.createEl('button', { text: 'Use a video link' }).addEventListener('click', () => {
        new TextPromptModal(this.app, 'Paste a video link (YouTube, TikTok, Instagram…)', '', async (link) => { if (await this.setCardPictureFromYouTube(link)) done(); }).open();
      });
      if (hasPicture) tools.createEl('button', { text: 'Remove card picture' }).addEventListener('click', async () => { await this.setCardPicture(null); done(); });
    }
    return chosen;
  }

  /** Draws the flex card in a design; the "Your picture" design is drawn again once its picture has loaded.
   *  Resolves to that picture (a <video> when the background is a video, so the caller can play it), else null. */
  paintCard(canvas, trades, title, period, mode, skin, facts, look) {
    const holder = this.settings.profileName;
    const drawLook = { ...(look || {}), maskMoney: !!this.settings.hideMoney };
    if (skin !== 'custom') {
      drawFlexCard(canvas, trades, title, period, mode, skin, holder, null, facts, undefined, drawLook);
      return Promise.resolve(null);
    }
    // a card with your own picture has no design name to print: it carries your rank instead
    const rank = this.ownRank();
    const cardName = rank.ranked && !isLiquid() ? rank.tier : 'Member';
    drawFlexCard(canvas, trades, title, period, mode, skin, holder, null, facts, cardName, drawLook);
    return this.cardPicture().then((picture) => {
      if (picture && canvas.isConnected) drawFlexCard(canvas, trades, title, period, mode, skin, holder, picture, facts, cardName, drawLook);
      return picture;
    });
  }

  /** The flex card's look controls above the canvas: number animation (off / on, replay) and — for the
   *  "Your picture" design — the text colour. `ctl` is the card's { replay, finish }; `rerender` redraws the dialog. */
  renderCardLookControls(parent, chosenSkin, ctl, rerender) {
    const settings = this.settings;
    const say = (en, vi) => (LANG === 'vi' ? vi : en);
    const save = async (patch) => { Object.assign(settings, patch); await this.saveData(settings); rerender(); };
    const segment = (row, label, options, current, pick) => {
      if (isLiquid()) {
        vkLabel(row, label);
        const tabs = vkSwitch(row, options.map((o) => [o.value, o.text]), current, pick, { aria: label });
        for (const o of options) {
          if (!o.swatch) continue;
          const b = tabs.vkTabs.get(o.value);
          const sw = b.createSpan({ cls: 'vk-swatch' });
          sw.style.background = o.swatch;
          b.insertBefore(sw, b.firstChild);
        }
        return tabs;
      }
      row.createSpan({ cls: 'tvj-seg-label', text: label });
      const seg = row.createDiv({ cls: 'tvj-seg', attr: { role: 'group', 'aria-label': label } });
      for (const o of options) {
        const b = seg.createEl('button', { cls: o.value === current ? 'is-on' : '', attr: { type: 'button', 'aria-pressed': String(o.value === current) } });
        if (o.swatch) b.createSpan({ cls: 'tvj-seg-swatch' }).style.background = o.swatch;
        b.createSpan({ text: o.text });
        b.addEventListener('click', () => { if (o.value !== current) pick(o.value); });
      }
      return seg;
    };

    const animRow = parent.createDiv({ cls: 'tvj-options tvj-look-row' });
    const animOn = settings.cardAnimate !== false;
    segment(animRow, say('Number animation', 'Hiệu ứng số'), [{ value: false, text: say('Off', 'Tắt') }, { value: true, text: say('On', 'Bật') }], animOn,
      (v) => save({ cardAnimate: v }));
    if (animOn) {
      const replayText = say('↻ Replay', '↻ Phát lại');
      (isLiquid() ? vkButton(animRow, replayText, null, { kind: 'quiet' }) : animRow.createEl('button', { text: replayText })).addEventListener('click', () => ctl && ctl.replay());
    }

    if (chosenSkin !== 'custom') return;
    const colRow = parent.createDiv({ cls: 'tvj-options tvj-look-row' });
    const current = settings.cardTextColor || 'auto';
    const custom = /^#[0-9a-f]{6}$/i.test(settings.cardTextCustom || '') ? settings.cardTextCustom : '#FF6B9D';
    segment(colRow, say('Text colour', 'Màu chữ'), [
      { value: 'default', text: say('Default', 'Mặc định'), swatch: '#7CF2B0' },
      { value: 'auto', text: say('Auto contrast', 'Tự tương phản'), swatch: 'linear-gradient(90deg,#111 50%,#fff 50%)' },
      { value: 'white', text: say('White', 'Trắng'), swatch: '#FFFFFF' },
      { value: 'gold', text: say('Gold', 'Vàng'), swatch: '#E9C877' },
      { value: 'custom', text: say('Custom', 'Tuỳ chọn'), swatch: custom },
    ], current, (v) => save({ cardTextColor: v }));
    if (current === 'custom') {
      const pickEl = colRow.createEl('input', { cls: 'tvj-seg-color', attr: { type: 'color', value: custom, 'aria-label': say('Custom text colour', 'Màu chữ tuỳ chọn') } });
      pickEl.addEventListener('change', () => save({ cardTextCustom: pickEl.value }));
    }
  }

  /** Draws a year grid (see activityGrid) into a card: month labels, weekday labels, one square per day, a legend.
   *  `describe(day)` words what was logged on a day for its tooltip ('' = nothing). */
  renderHeat(card, grid, describe) {
    const scroll = card.createDiv({ cls: 'tvj-heat-scroll' });
    const heat = scroll.createDiv({ cls: 'tvj-heat' });
    heat.style.setProperty('--tvj-heat-weeks', String(grid.weeks.length));
    const monthRow = heat.createDiv({ cls: 'tvj-heat-months' });
    for (const m of grid.months) {
      const label = monthRow.createSpan({ text: LANG === 'vi' ? `Th${m.month + 1}` : MONTHS_SHORT[m.month] });
      // the name has the next weeks' room (months are four or more weeks apart), never past the grid's last week
      label.style.gridColumn = `${m.week + 1} / span ${Math.max(1, Math.min(3, grid.weeks.length - m.week))}`;
    }
    const dayCol = heat.createDiv({ cls: 'tvj-heat-days' });
    for (const [i, name] of ['Mon', '', 'Wed', '', 'Fri', '', ''].entries()) dayCol.createSpan({ text: name }).style.gridRowStart = String(i + 1);
    const cells = heat.createDiv({ cls: 'tvj-heat-cells' });
    for (const week of grid.weeks) {
      for (const day of week) {
        const cell = cells.createDiv({ cls: `tvj-heat-cell${day.future ? ' is-future' : ` is-l${day.level}`}` });
        if (day.future) continue;
        // tooltips are attributes, which the page translator does not touch: they are worded in the chosen language
        const tip = `${day.date}: ${describe(day) || (LANG === 'vi' ? 'chưa ghi gì' : 'nothing logged')}`;
        cell.setAttribute('title', tip);
        cell.setAttribute('aria-label', tip);
      }
    }
    const legend = card.createDiv({ cls: 'tvj-heat-legend' });
    legend.createSpan({ cls: 'tvj-muted', text: 'Less' });
    for (let l = 0; l <= 4; l++) legend.createDiv({ cls: `tvj-heat-cell is-l${l}` });
    legend.createSpan({ cls: 'tvj-muted', text: txIn('activity', 'More') });
    // the newest weeks are on the right: start there when the pane is too narrow to show the whole year
    window.requestAnimationFrame(() => { scroll.scrollLeft = scroll.scrollWidth; });
  }

  /** Your profile picture, loaded and ready to draw on a card; null when there is none. */
  async avatarImage() {
    const file = this.avatarFile();
    if (!file) return null;
    try {
      const type = `image/${file.extension === 'jpg' ? 'jpeg' : file.extension}`;
      const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });
    } catch (e) {
      return null;
    }
  }

  /** Replaces the profile picture with a picked image file (pass null to remove it). */
  async setAvatar(picked) {
    if (picked) {
      const ext = (picked.name.split('.').pop() || '').toLowerCase();
      if (!/^(png|jpe?g|webp|gif)$/.test(ext)) { notify('Pick a PNG, JPG, WebP or GIF picture.'); return; }
      if (picked.size > 5 * 1024 * 1024) { notify('That picture is over 5 MB — pick a smaller one.'); return; }
      const data = await picked.arrayBuffer();
      for (let old = this.avatarFile(); old; old = this.avatarFile()) await this.app.vault.trash(old, true);
      const folder = normalizePath(`${this.settings.folder}/Profile`);
      await this.ensureFolder(folder);
      await this.app.vault.createBinary(normalizePath(`${folder}/avatar.${ext}`), data);
    } else {
      for (let old = this.avatarFile(); old; old = this.avatarFile()) await this.app.vault.trash(old, true);
    }
    this.refreshViews();
  }

  /** Removes an account everywhere it is kept. Its trades are either sent to the trash or left as trades without
   *  an account (so the account does not come back from them). */
  async deleteAccount(name, withTrades) {
    const items = this.getTrades().filter((x) => accountName(x.trade) === name);
    for (const item of items) {
      if (withTrades) await this.app.vault.trash(item.file, true);
      else await this.app.fileManager.processFrontMatter(item.file, (fm) => { fm.account = ''; delete fm.accountNote; });
    }
    const s = this.settings;
    s.accounts = (s.accounts || []).filter((a) => a !== name);
    delete s.accountInfo[name];
    s.payouts = (s.payouts || []).filter((p) => p.account !== name);
    s.groups = parseGroups(s.groups).map((g) => ({ name: g.name, accounts: g.accounts.filter((a) => a !== name) }))
      .filter((g) => g.accounts.length).map((g) => `${g.name}: ${g.accounts.join(', ')}`).join('\n');
    if (s.lastAccount === name) s.lastAccount = '';
    await this.saveData(s);
    notify(withTrades && items.length ? `Account deleted with ${items.length} trades: ${name}` : `Account deleted: ${name}`);
    this.refreshViews();
  }

  async addAccount(name, group) {
    const accounts = this.settings.accounts || [];
    const known = accounts.includes(name);
    const groups = group ? withAccountInGroup(this.settings.groups, group, name) : this.settings.groups;
    if (known && groups === this.settings.groups) return; // nothing changed: the data watch redraws what the new trade changes
    if (!known) this.settings.accounts = [...accounts, name];
    this.settings.groups = groups;
    await this.saveData(this.settings);
    this.refreshViews();
  }

  /** Puts an account in `group` ('' for none), out of the group it was in. */
  async moveAccountToGroup(name, group) {
    this.settings.groups = withAccountMoved(this.settings.groups, name, String(group || '').trim());
    await this.saveData(this.settings);
    this.refreshViews();
  }

  /** A dropdown of the account groups — No group, each group, `extra` (a group that does not exist yet, offered
   *  as "<name> (new)") and New group… (asks for a name) — set to `value`; `onChange(group)` gets the choice. */
  groupSelect(parent, value, onChange, extra = '') {
    const names = parseGroups(this.settings.groups).map((g) => g.name);
    const select = parent.createEl('select', { cls: 'dropdown' });
    select.createEl('option', { text: tx('No group'), value: '' });
    for (const n of names) select.createEl('option', { text: n, value: n });
    if (extra && !names.includes(extra)) select.createEl('option', { text: `${extra} (${tx('new')})`, value: extra });
    if (value && !names.includes(value) && value !== extra) select.createEl('option', { text: value, value });
    select.createEl('option', { text: tx('New group…'), value: '__new' });
    select.value = value || '';
    select.addEventListener('change', () => {
      if (select.value !== '__new') { onChange(select.value); return; }
      select.value = value || '';
      new TextPromptModal(this.app, 'Name of the new group', '', (name) => {
        const n = String(name || '').trim();
        if (!n || /[,:\n]/.test(n)) { notify('Type a group name without commas or colons.'); return; }
        onChange(n);
      }).open();
    });
    return select;
  }

  /** Renames an account everywhere it is used: the account of each of its trade notes, the account list, its rules
   *  and status, the steps linked to it, groups, payouts, costs and the last account used. Returns whether it was renamed. */
  async renameAccount(from, to) {
    to = String(to || '').trim();
    if (!to || to === from || this.source !== 'own') return false;
    const s = this.settings;
    const trades = this.getTrades();
    if (to === NO_ACCOUNT || (s.accounts || []).includes(to) || s.accountInfo[to] || trades.some((x) => x.trade.account === to)) {
      notify('An account with that name already exists.');
      return false;
    }
    const files = trades.filter((x) => x.trade.account === from && x.file instanceof TFile).map((x) => x.file);
    for (const file of files) await this.app.fileManager.processFrontMatter(file, (fm) => { fm.account = to; this.setTradeLinks(fm, { date: fm.date, account: to }); });
    await this.renameAccountNote(from, to);
    s.accounts = (s.accounts || []).map((a) => (a === from ? to : a));
    if (s.accountInfo[from]) {
      s.accountInfo[to] = s.accountInfo[from];
      delete s.accountInfo[from];
    }
    for (const info of Object.values(s.accountInfo)) {
      if (info.from === from) info.from = to; // the step before it in a challenge
      if (info.advancedTo === from) info.advancedTo = to;
    }
    s.groups = renameInGroups(s.groups, from, to);
    for (const payout of s.payouts || []) if (payout.account === from) payout.account = to;
    for (const cost of s.costs || []) if (cost.account === from) cost.account = to;
    await this.moveDayNotes(from, to);
    if (s.lastAccount === from) s.lastAccount = to;
    await this.saveData(s);
    // every open screen showing the old name follows it (else it would show no trades under "All accounts")
    for (const type of [VIEW_TYPE, JOURNAL_VIEW_TYPE, GYM_VIEW_TYPE, LOBBY_VIEW_TYPE, LOGIC_VIEW_TYPE, TROPHY_VIEW_TYPE, ACCOUNTS_VIEW_TYPE, LESSONS_VIEW_TYPE, SIDEBAR_VIEW_TYPE, GLANCE_VIEW_TYPE, TV_VIEW_TYPE]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) if (leaf.view && leaf.view.accountScope === `account:${from}`) leaf.view.accountScope = `account:${to}`;
    }
    this.refreshViews();
    notify(`Renamed ${from} to ${to} (${files.length} trades).`);
    return true;
  }

  /** Moves the account's own note along with a rename. */
  async renameAccountNote(from, to) {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Accounts/${daySlug(from)}.md`));
    if (!(file instanceof TFile)) return;
    const target = normalizePath(`${this.settings.folder}/Accounts/${daySlug(to)}.md`);
    if (!this.app.vault.getAbstractFileByPath(target)) await this.app.fileManager.renameFile(file, target);
    const moved = this.app.vault.getAbstractFileByPath(target);
    if (moved instanceof TFile) await this.app.fileManager.processFrontMatter(moved, (fm) => { fm.account = to; });
  }

  /** Whether `name` is one of your own accounts that can be renamed. */
  canRenameAccount(name) {
    return !!name && name !== NO_ACCOUNT && this.source === 'own';
  }

  /** Asks for a new name for the account, renames it, then calls `onRenamed` with the new name. */
  askRenameAccount(name, onRenamed) {
    new TextPromptModal(this.app, 'Rename account', name, async (next) => {
      if (await this.renameAccount(name, next)) onRenamed(next.trim());
    }).open();
  }

  /** "Rename" beside the account picker while one of your own accounts is shown. */
  renameAccountButton(parent, scope, onRenamed) {
    const name = String(scope || '').startsWith('account:') ? scope.slice('account:'.length) : '';
    if (!this.canRenameAccount(name)) return;
    parent.createEl('button', { text: 'Rename', attr: { 'aria-label': 'Rename this account' } }).addEventListener('click', () => this.askRenameAccount(name, onRenamed));
  }

  /** Your own picture for a tier, if there is one: <journal folder>/Ranks/<tier>.png (or .webp .jpg .svg),
   *  e.g. Ranks/gold.png, Ranks/grandmaster.png, Ranks/unranked.png. The plugin ships no rank pictures. */
  rankImageFile(rank) {
    const name = (rank.ranked === false ? 'unranked' : rank.tier).toLowerCase();
    for (const ext of ['png', 'webp', 'jpg', 'jpeg', 'svg']) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Ranks/${name}.${ext}`));
      if (file instanceof TFile) return file;
    }
    return null;
  }

  /** Emblem for the lobby: your picture when the Ranks folder has one for this tier, the drawn crest otherwise. */
  emblemEl(rank, size, plain) {
    const file = this.rankImageFile(rank);
    const art = file ? null : rankArtOf(rank);
    // the rank pictures load a moment after the screens are first drawn: until then the spot stays empty (the old
    // drawn crest would flash up and be swapped for the picture)
    if (!file && !art) {
      if (RANK_ART_READY) return emblemSvg(rank, size);
      const spot = document.createElement('div');
      spot.className = 'tvj-emblem tvj-emblem-wait';
      spot.setAttribute('style', `width: ${size}px; height: ${size}px`);
      return spot;
    }
    const wrap = document.createElement('div');
    wrap.className = 'tvj-emblem tvj-emblem-img';
    wrap.style.width = `${size}px`;
    const img = wrap.createEl('img', { attr: { src: file ? this.app.vault.getResourcePath(file) : art.src, alt: rank.label || rank.tier } });
    img.style.maxHeight = `${Math.round(size * 0.82)}px`;
    if (rank.division && !plain) {
      const pips = wrap.createDiv({ cls: 'tvj-pips' });
      const lit = DIVISIONS.indexOf(rank.division) + 1;
      for (let k = 0; k < DIVISIONS.length; k++) pips.createEl('i', { cls: k < lit ? 'is-lit' : '' });
    }
    return wrap;
  }

  /** The same picture as a loaded image for the profile card (read from the vault, so the canvas stays exportable). */
  async rankPicture(rank) {
    if (this.rankArtLoading) await this.rankArtLoading; // the picture, never the old crest while it loads
    const file = this.rankImageFile(rank);
    if (!file) { const art = rankArtOf(rank); return art ? art.image : null; }
    try {
      const type = file.extension === 'svg' ? 'image/svg+xml' : `image/${file.extension === 'jpg' ? 'jpeg' : file.extension}`;
      const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
      return await new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
      });
    } catch (e) {
      return null;
    }
  }

  /** The tour of the journal: the screen dimmed, each button to know lit in turn with a note (see JournalTour). */
  startTour() {
    if (this.tour && this.tour.layer) this.tour.end();
    this.tour = new JournalTour(this);
    this.tour.start();
  }

  /** While Hide P&L is on, every piece of text on the journal's screens and dialogs that shows an amount of money
   *  ($, €, £) is marked to be blurred, also what is drawn later (a redraw, a new dialog). */
  watchMoney(on) {
    if (!on) {
      if (this.moneyWatch) { this.moneyWatch.disconnect(); this.moneyWatch = null; }
      return;
    }
    if (this.moneyWatch) return;
    const AMOUNT = /[$€£]\s?\d|\d\s?[$€£]/;
    const SCOPE = '.workspace-leaf-content[data-type^="truevision-journal"], .tvj-modal, .tvj-scope-sheet';
    const mark = (root) => {
      // amounts no class names are found by their text and tagged, so the blur covers them too; the text itself is left alone
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const el = n.parentElement;
        if (el && AMOUNT.test(n.nodeValue) && el.closest(SCOPE)) {
          el.classList.add('tvj-money');
        }
      }
    };
    let queued = new Set(), frame = 0;
    const flush = () => { frame = 0; for (const root of queued) if (root.isConnected) mark(root); queued = new Set(); };
    this.moneyWatch = new MutationObserver((changes) => {
      for (const c of changes) queued.add(c.target.nodeType === 3 ? c.target.parentElement : c.target);
      if (!frame) frame = window.requestAnimationFrame(flush);
    });
    this.moneyWatch.observe(document.body, { childList: true, subtree: true, characterData: true });
    this.register(() => this.moneyWatch && this.moneyWatch.disconnect());
    mark(document.body);
  }

  /** Hide P&L on or off: the blur is a class on <body>, so every screen follows at once; the tab bars' eyes too. */
  async toggleHideMoney() {
    this.settings.hideMoney = !this.settings.hideMoney;
    this.applyStyle();
    document.querySelectorAll('.tvj-flex-artwork').forEach((canvas) => {
      canvas.style.removeProperty('filter');
      if (typeof canvas.__tvjRedraw === 'function') canvas.__tvjRedraw();
    });
    for (const eye of document.querySelectorAll('.tvj-nav-eye')) {
      eye.toggleClass('is-on', this.settings.hideMoney);
      setIcon(eye, this.settings.hideMoney ? 'eye-off' : 'eye');
      const label = tx(this.settings.hideMoney ? 'Show P&L' : 'Hide P&L');
      eye.setAttribute('aria-label', label);
      eye.setAttribute('title', label);
      eye.setAttribute('aria-pressed', String(this.settings.hideMoney));
    }
    await this.saveData(this.settings);
    // Canvas previews are bitmaps and do not repaint when a CSS effect is removed. Re-render plugin views so
    // Show P&L restores static previews too (even when their number animation is switched off).
    this.refreshViews();
  }

  /** The same strip at the top of every screen: which screen this is, and one click to the others. */
  /** The Volt tape: today's P&L and trades, the streak and the account, repeated twice so it loops without a seam. */
  neoTape() {
    const today = isoDay(new Date());
    const all = this.getTrades().map((x) => x.trade);
    const mine = all.filter((t) => t.date === today);
    const net = mine.reduce((sum, t) => sum + netPnl(t), 0);
    const streak = currentStreak(all);
    const items = [
      [`${tx('Today')} ${mine.length ? money(Math.round(net)) : '—'}`, false],
      [`${mine.length} ${tx(mine.length === 1 ? 'trade' : 'trades')}`, true],
      [`${tx('Streak')} ${streak ? `${Math.abs(streak)}${streak > 0 ? 'W' : 'L'}` : '—'}`, false],
      [this.settings.lastAccount || tx('All accounts'), true],
      ['vision', false],
    ];
    const tape = createDiv({ cls: 'tvj-tape', attr: { 'aria-hidden': 'true' } });
    const track = tape.createDiv({ cls: 'tvj-tape-track' });
    for (let r = 0; r < 2; r++) {
      const run = track.createDiv({ cls: 'tvj-tape-run' });
      for (let k = 0; k < 3; k++) for (const [text, soft] of items) {
        run.createSpan({ cls: `tvj-tape-item${soft ? ' is-soft' : ''}`, text });
        run.createSpan({ cls: 'tvj-tape-star', text: '✦' });
      }
    }
    return tape;
  }

  liquidHead(parent, nav) {
    const mark = createSpan({ cls: 'tvj-liquid-brand', attr: { 'aria-label': 'Vision' } });
    const word = mark.createSpan({ cls: 'tvj-liquid-mark' });
    word.createSpan({ cls: 'tvj-liquid-mark-accent', text: 'VISION' });
    if (isPriority(this.settings)) mark.createSpan({ cls: 'tvj-prio-badge', text: 'PRIORITY' });
    const tabs = [...nav.querySelectorAll(':scope > .tvj-nav-item[data-key]')].filter((t) => !t.classList.contains('tvj-nav-logo'));
    const leftN = Math.ceil(tabs.length / 2);
    const rightN = tabs.length - leftN;
    nav.setAttribute('data-left-n', String(leftN));
    nav.setAttribute('data-right-n', String(rightN));
    nav.insertBefore(mark, tabs[Math.ceil(tabs.length / 2)] || null); // in the middle of the line
    const oldTitle = parent.querySelector(':scope > .tvj-liquid-title');
    if (oldTitle) oldTitle.remove();
  }

  /** Vision Priority: persistent single-line session & Trade Gate strip on every non-Session screen. */
  renderPriorityStrip(parent, current) {
    if (!parent || !parent.parentElement || typeof parent.insertAdjacentElement !== 'function') return;
    const prev = parent.nextElementSibling;
    if (prev && prev.classList && prev.classList.contains('tvj-prio-strip')) prev.remove();
    if (!isLiquid() || !isPriority(this.settings) || current === VIEW_TYPE) return;
    if (typeof sessionPhase !== 'function' || typeof glanceOf !== 'function') return;
    const s = this.settings, today = isoDay(new Date());
    const win = sessionPhase({ endedByHand: s.sessionEnded === today, startedByHand: s.sessionStarted === today, start: s.sessionStart, end: s.sessionEnd });
    const trades = this.getTrades().map((x) => x.trade);
    const g = glanceOf({ trades, accountInfo: s.accountInfo, payouts: s.payouts, lastAccount: s.lastAccount, maxTrades: s.maxTradesPerDay });
    const t = g.today;
    const strip = createDiv({ cls: `tvj-prio-strip is-${win.phase}` });
    const left = strip.createDiv({ cls: 'tvj-prio-strip-meta' });
    const phaseWrap = left.createSpan({ cls: 'tvj-prio-strip-phase' });
    phaseWrap.createSpan({ cls: 'tvj-prio-dot', attr: { 'aria-hidden': 'true' } });
    phaseWrap.createSpan({ cls: 'tvj-prio-mono', text: tx(win.phase === 'prepare' ? 'Prepare' : win.phase === 'live' ? 'Live' : 'Ended') });
    if (win.next) phaseWrap.createSpan({ cls: 'tvj-prio-strip-val', text: countdown(win.next) });
    left.createSpan({ cls: 'tvj-prio-sep', attr: { 'aria-hidden': 'true' } });
    const tradeTxt = t.max ? `${t.count} ${tx('of')} ${t.max}` : `${t.count}`;
    const tradeSpan = left.createSpan({ cls: 'tvj-prio-strip-item' });
    tradeSpan.createSpan({ cls: 'tvj-prio-mono', text: tx('Trades') });
    tradeSpan.createSpan({ cls: 'tvj-prio-strip-val', text: tradeTxt });
    const ch = g.account && g.account.ch;
    if (ch && ch.dailyLoss && Number.isFinite(ch.todayRoom)) {
      left.createSpan({ cls: 'tvj-prio-sep', attr: { 'aria-hidden': 'true' } });
      const roomSpan = left.createSpan({ cls: 'tvj-prio-strip-item' });
      roomSpan.createSpan({ cls: 'tvj-prio-mono', text: tx('Daily room') });
      roomSpan.createSpan({ cls: 'tvj-prio-strip-val tvj-lq-money', text: money(Math.max(0, Math.round(ch.todayRoom))) });
    } else if (t.count > 0) {
      left.createSpan({ cls: 'tvj-prio-sep', attr: { 'aria-hidden': 'true' } });
      const pnlSpan = left.createSpan({ cls: 'tvj-prio-strip-item' });
      pnlSpan.createSpan({ cls: 'tvj-prio-mono', text: tx('Today') });
      pnlSpan.createSpan({ cls: 'tvj-prio-strip-val tvj-lq-money', text: money(Math.round(t.pnl)) });
    }
    if (g.account && g.account.name) {
      left.createSpan({ cls: 'tvj-prio-sep is-opt', attr: { 'aria-hidden': 'true' } });
      left.createSpan({ cls: 'tvj-prio-strip-acc', text: g.account.name });
    }
    const acts = strip.createDiv({ cls: 'tvj-prio-strip-actions' });
    if (!(s.tradeGate && s.tradeGate.enabled === false)) {
      acts.createEl('button', { cls: 'tvj-prio-strip-gate', text: tx('Trade Gate'), attr: { type: 'button' } }).addEventListener('click', async () => {
        await this.openDashboardTab('overview');
        const dv = (this.app.workspace.getLeavesOfType(VIEW_TYPE)[0] || {}).view;
        if (dv) { dv.prioPanel = 'gate'; dv.gateOpen = true; dv.render(); }
      });
    }
    acts.createEl('button', { cls: 'tvj-prio-strip-add mod-cta', text: `+ ${tx('Trade')}`, attr: { type: 'button' } }).addEventListener('click', () => new NewTradeModal(this.app, this).open());
    parent.insertAdjacentElement('afterend', strip);
  }

  liquidTitle(parent, nav) {
    const old = parent.querySelector(':scope > .tvj-liquid-title');
    if (old) old.remove();
    if (typeof labChip === 'function') labChip(parent, this); // the session chip (38q)
  }

  renderNav(parent, current) {
    // a screen drawn in another window takes the look with it, there and then
    const doc = parent.ownerDocument;
    if (doc && typeof document !== 'undefined' && doc !== document && doc.body) { mirrorBodyTo(doc.body); mirrorFontsTo(doc); }
    const screens = isLiquid() && isPriority(this.settings) ? priorityScreens(navScreens(true), current) : navScreens(isLiquid());
    const packages = this.reviewPackages();
    // Vision: each pane keeps one bar (logo, screens, profile); a screen change moves it into the new header and marks the new tab.
    // It is built again only when something it shows has changed.
    const leaf = isLiquid() && parent.closest ? parent.closest('.workspace-leaf') : null;
    const avatar = leaf && this.source === 'own' ? this.avatarFile() : null;
    const shows = leaf && !packages.length && this.source === 'own' ? JSON.stringify([screens.map(([type, label]) => [type, tx(label)]), isPriority(this.settings), !!this.settings.hideMoney, this.settings.profileName, avatar && this.app.vault.getResourcePath(avatar)]) : '';
    if (leaf && !this.keptBars) this.keptBars = new WeakMap();
    const kept = shows && this.keptBars.get(leaf);
    if (kept && kept.shows === shows) {
      moveBar(parent, kept, screens, current);
      this.renderPriorityStrip(parent, current);
      centreTab(kept.nav);
      return;
    }
    const nav = parent.createDiv({ cls: 'tvj-nav' });
    nav.tvjCurrent = current;
    const ask = (id) => { nav.tvjAsked = id; nav.tvjAskedAt = Date.now(); };
    let key = 0;
    for (const [type, label] of screens) {
      // Tu: one button for the two practice screens, Nhẫn and Mở hòm
      const tu = type === 'tu', here = tu ? TU_VIEW_TYPES.some(([t]) => t === current) : type === current;
      key += 1;
      // Neo look: the screen's name drawn big in the Neo lettering over the header, with its number and code
      if (here && parent.setAttribute) parent.setAttribute('data-tvj-code', `${String(key).padStart(2, '0')} / ${(tu ? 'Tu' : label).toLowerCase().replace(/\s+/g, '_')}.sys`);
      if (here && parent.prepend && document.body.getAttribute && document.body.getAttribute('data-tvj-look') === 'neo') {
        const old = parent.querySelector(':scope > .tvj-neo-title');
        if (old) old.remove();
        const title = createDiv({ cls: 'tvj-neo-title' });
        title.appendChild(neoWordmark(tu ? 'tu' : label));
        title.createSpan({ cls: 'tvj-neo-code', text: `${String(key).padStart(2, '0')} — ${tx(label)} · true journal` });
        parent.prepend(title);
      }
      const navButton = nav.createEl('button', { cls: `tvj-nav-item ${here ? 'is-active' : ''}`, attr: { 'data-key': String(key).padStart(2, '0') } });
      // Liquid: an icon before each name; a narrow bar keeps the icons alone, the name in the tooltip
      if (isLiquid() && NAV_ICONS[label]) {
        setIcon(navButton.createSpan({ cls: 'tvj-nav-icon' }), NAV_ICONS[label]);
        navButton.createSpan({ cls: 'tvj-nav-label', text: tx(label) });
        navButton.setAttribute('aria-label', tx(label));
        // on the desktop TrueVision is Vision's logo in the bottom left corner, not one more word
        if (label === 'TrueVision') { navButton.classList.add('tvj-nav-logo'); navButton.appendChild(liquidLogo(28)); }
      } else navButton.setText(tu ? 'Tu ▾' : label);
      withPill(navButton, here).addEventListener('click', (evt) => {
        const current = navScreenNow(nav); // the bar outlives the screen that built it; a press whose screen is not drawn yet counts as current
        // Calendar is a tab of the dashboard (no bar item of its own): the Dashboard item is marked there, and takes you back to the overview
        const dv = type === VIEW_TYPE && current === VIEW_TYPE ? (this.app.workspace.getLeavesOfType(VIEW_TYPE)[0] || {}).view : null;
        if (dv && dv.tab && dv.tab !== 'overview') { ask(VIEW_TYPE); this.openDashboardTab('overview'); return; }
        // Liquid: Analytics is the dashboard on its numbers tab, and Dashboard takes it back to the overview
        if (type === 'analytics' || (type === VIEW_TYPE && current === 'analytics')) { if (type !== current) { ask(type); this.openDashboardTab(type === 'analytics' ? 'analytics' : 'overview'); } return; }
        if (!tu) { if (type !== current) { ask(type); if (type === VIEW_TYPE) this.openDashboardTab('overview'); else this.openView(type); } return; } // Dashboard always means its overview (a Calendar asked for a moment ago may not be drawn yet)
        const menu = new Menu();
        for (const [t, name, icon] of TU_VIEW_TYPES) menu.addItem((i) => i.setTitle(tx(name)).setIcon(icon).setChecked(t === current).onClick(() => { if (t !== current) { ask(t); this.openView(t); } }));
        menu.showAtMouseEvent(evt);
      });
    }
    // Liquid has no lobby, so the profile (picture and name) opens from a round avatar at the end of the bar
    // (like Liquid Journal: the picture and name sit at the far right of the top bar, the logo at the far left)
    if (isLiquid() && this.source === 'own') {
      const me = parent.createDiv({ cls: 'tvj-liquid-profile' });
      const name = String(this.settings.profileName || '').trim();
      if (name && name !== 'Trader') me.createSpan({ cls: 'tvj-liquid-profile-name', text: name });
      liquidAvatarButton(this, me);
    }
    if (packages.length || this.source !== 'own') {
      const source = parent.createEl('select', { cls: 'dropdown tvj-source', attr: { 'aria-label': 'Whose journal you are looking at' } });
      source.createEl('option', { text: 'My journal', value: 'own' });
      for (const pkg of packages) source.createEl('option', { text: `Reviewing · ${pkg.name}`, value: pkg.path });
      source.value = this.source;
      source.addEventListener('change', () => this.setSource(source.value));
    }
    // Liquid: the big wordmark and the screen names, nothing else. Style, Hide P&L, Music and Profile are commands.
    const liquid = isLiquid();
    if (liquid) this.liquidHead(parent, nav);
    else {
      nav.createEl('button', { text: tx('Style'), cls: 'tvj-nav-item tvj-nav-style', attr: { type: 'button', 'aria-label': tx('Theme and colours') } }).addEventListener('click', () => this.openStyle());
      const eye = nav.createEl('button', { cls: `tvj-nav-item tvj-nav-eye${this.settings.hideMoney ? ' is-on' : ''}`, text: tx(this.settings.hideMoney ? 'Show P&L' : 'Hide P&L'), attr: { type: 'button', 'aria-label': tx(this.settings.hideMoney ? 'Show P&L' : 'Hide P&L'), title: tx(this.settings.hideMoney ? 'Show P&L' : 'Hide P&L'), 'aria-pressed': String(!!this.settings.hideMoney) } });
      eye.addEventListener('click', () => {
        this.toggleHideMoney();
        eye.setText(tx(this.settings.hideMoney ? 'Show P&L' : 'Hide P&L'));
        eye.setAttribute('aria-label', tx(this.settings.hideMoney ? 'Show P&L' : 'Hide P&L'));
        eye.setAttribute('aria-pressed', String(!!this.settings.hideMoney));
      });
    }
    // Neo: a tape strip under the header, today's numbers running across it (Volt: purple and volt; Graphite: solid
    // dark, glowing in the accent)
    const oldTape = parent.nextElementSibling;
    if (oldTape && oldTape.classList && oldTape.classList.contains('tvj-tape')) oldTape.remove();
    const neoLook = this.settings.uiLook === 'neo' || this.settings.uiLook === 'keycap';
    if (parent.insertAdjacentElement && neoLook) parent.insertAdjacentElement('afterend', this.neoTape());
    if (shows) this.keptBars.set(leaf, { shows, nav, nodes: [...parent.children].filter((el) => el.matches('.tvj-nav, .tvj-liquid-profile, .tvj-liquid-brand')) });
    this.renderPriorityStrip(parent, current);
    centreTab(nav);
  }

  getGymSessions() {
    const out = [];
    if (this.source !== 'own') return out; // a package carries trades only
    const kept = this.inObsidian && this.dataCache.get('gym');
    if (kept) return kept.slice();
    for (const file of this.app.vault.getMarkdownFiles()) {
      const cache = this.app.metadataCache.getFileCache(file);
      const session = gymFromFrontmatter(cache && cache.frontmatter);
      if (session) {
        out.push({ file, session });
        this.journalPaths.add(file.path);
      }
    }
    this.dataCache.set('gym', out);
    return out.slice();
  }

  async createGymNote(g) {
    const folder = normalizePath(`${this.settings.folder}/Gym`);
    await this.ensureFolder(folder);
    let path = normalizePath(`${folder}/${g.date} ${safeName(g.kind)}.md`);
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${g.date} ${safeName(g.kind)} ${n}.md`);
    if (g.date) await this.ensureDayNote(g.date, null);
    await this.ensureGymHub();
    return this.app.vault.create(path, gymToMarkdown(g, this.settings.folder));
  }

  /** Your own review questions for a trade with this P&L (Logic/Losing trade review.md or Winning trade review.md),
   *  or null to use the built-in ones. */
  async ownReviewSteps(pnl) {
    const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Logic/${pnl >= 0 ? OWN_REVIEW_TREES.win : OWN_REVIEW_TREES.loss}.md`));
    if (!(file instanceof TFile)) return null;
    try { return stepsFromTree(parseOutline(await this.app.vault.cachedRead(file))); } catch (e) { return null; }
  }

  async createLogicNote(name) {
    const folder = normalizePath(`${this.settings.folder}/Logic`);
    await this.ensureFolder(folder);
    const path = normalizePath(`${folder}/${safeName(name)}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) {
      notify('A tree with this name already exists.');
      return null;
    }
    return this.app.vault.create(path, LOGIC_TEMPLATE);
  }

  refreshViews() {
    if (typeof refreshVisionHud === 'function') refreshVisionHud(this);
    for (const type of [VIEW_TYPE, JOURNAL_VIEW_TYPE, GYM_VIEW_TYPE, LOBBY_VIEW_TYPE, LOGIC_VIEW_TYPE, TROPHY_VIEW_TYPE, ACCOUNTS_VIEW_TYPE, LESSONS_VIEW_TYPE, SIDEBAR_VIEW_TYPE, GLANCE_VIEW_TYPE, TV_VIEW_TYPE]) {
      for (const leaf of this.app.workspace.getLeavesOfType(type)) {
        const view = leaf.view;
        if (view && view.render) softRender(view); // a settings change redraws in place, without the entrance
      }
    }
  }

  /** The accounts that are breached (by their rules or marked so), worked out once per list of trades and accountInfo. */
  breachedAccounts() {
    const items = this.getTrades(null, true), info = this.settings.accountInfo || {};
    const key = JSON.stringify(info);
    if (this.breachedKept && this.breachedKept.items.length === items.length && this.breachedKept.first === items[0] && this.breachedKept.key === key && this.inObsidian) return this.breachedKept.set;
    const all = items.map((x) => x.trade).filter(isCounted), set = new Set();
    for (const a of this.allAccounts(all)) if (a !== NO_ACCOUNT && accountStatus(a, all, info).blown) set.add(a);
    this.breachedKept = { items, first: items[0], key, set };
    return set;
  }

  /** Whether `name` is left out of the account pickers: a breached account while Settings → Hide breached accounts in
   *  pickers is on, a passed evaluation while Hide passed evaluations in pickers is on (both are, by default). The
   *  one already chosen (`keep`) always stays. Its trades still count everywhere. */
  hiddenInPickers(name, trades, keep) {
    const s = this.settings;
    if ((s.hideBreached === false && s.hidePassed === false) || !name || name === NO_ACCOUNT || name === keep) return false;
    const st = accountStatus(name, trades, s.accountInfo);
    return (st.blown && s.hideBreached !== false) || (!st.blown && !!st.passed && s.hidePassed !== false);
  }

  /** The picker's Hide breached pill, kept: every open screen on All accounts follows it, and new ones start there.
   *  Gives the scope the screen with `scope` chosen should show now. */
  async setHideBreachedScope(hide, scope, trades) {
    this.settings.scopeHideBreached = hide;
    const from = hide ? 'all' : 'active', to = homeScope(this);
    const workspace = this.app && this.app.workspace;
    if (workspace && workspace.iterateAllLeaves) workspace.iterateAllLeaves((leaf) => { if (leaf.view && leaf.view.accountScope === from) leaf.view.accountScope = to; });
    await this.saveData(this.settings);
    const gone = hide && scope.startsWith('account:') && accountStatus(scope.slice(8), trades.filter(isCounted), this.settings.accountInfo).blown;
    return scope === from || gone ? to : scope;
  }

  /** The choices of the account picker: all accounts, then each group, then each account (breached and passed ones
   *  hidden, see hiddenInPickers). Each: { value, text, name, kind ('all' | 'group' | 'account'), state, sub, net, line }
   *  where `line` is the running P&L by day (for the little chart) and `net` its last value. */
  scopeOptions(trades, groups, value, every = false) {
    const info = this.settings.accountInfo;
    const counted = trades.filter(isCounted);
    // each choice's P&L and line are worked out when first read: only the sheet shows them, and only once opened
    const result = (option, scope) => {
      let got = null;
      const read = () => {
        if (!got) { const days = dailySeries(filterScope(counted, scope, groups)); got = { net: days.length ? days[days.length - 1].cum : 0, line: days.slice(-40).map((d) => d.cum) }; }
        return got;
      };
      return Object.defineProperties(option, { net: { get: () => read().net, enumerable: true }, line: { get: () => read().line, enumerable: true } });
    };
    // All accounts, or Active accounts (the breached ones left out) when the sheet's Hide breached pill is on
    const total = this.allAccounts(trades).filter((a) => a !== NO_ACCOUNT).length;
    const demo = demoAccountsNow();
    const hide = !!this.settings.scopeHideBreached || value === 'active';
    const out = [hide
      ? result({ value: 'active', text: 'Active accounts', name: 'Active accounts', kind: 'all', state: 'all', sub: `${this.allAccounts(trades).filter((a) => a !== NO_ACCOUNT && !demo.has(a) && !accountStatus(a, trades, info).blown).length} of ${total} accounts` }, 'active')
      : result({ value: 'all', text: 'All accounts (total)', name: 'All accounts', kind: 'all', state: 'all', sub: `${total} accounts` }, 'all')];
    for (const g of groups) out.push(result({ value: `group:${g.name}`, text: `Group · ${g.name}`, name: g.name, kind: 'group', state: 'group', sub: `${(g.accounts || []).length} in the group` }, `group:${g.name}`));
    const keep = String(value).startsWith('account:') ? value.slice(8) : '';
    for (const a of this.allAccounts(trades)) {
      if (!every && this.hiddenInPickers(a, trades, keep)) continue;
      const st = a === NO_ACCOUNT ? {} : accountStatus(a, trades, info);
      // with the sheet's Hide breached pill on, the breached accounts leave the list too, not only the total
      if (hide && st.blown && a !== keep) continue;
      const state = st.blown ? 'blown' : st.passed ? 'passed' : a === NO_ACCOUNT ? 'none' : accountKind(a, info) === 'funded' ? 'funded' : 'eval';
      const sub = { blown: 'Breached', passed: 'Passed', none: 'Trades without an account', funded: 'Funded', eval: 'Evaluation' }[state];
      out.push(result({ value: `account:${a}`, text: st.blown ? `${a} · blown` : a, name: a, kind: 'account', state, sub }, `account:${a}`));
    }
    return out;
  }

  /** The account picker: a pill with the chosen scope and its P&L that opens a sheet of cards (status dot, P&L, a
   *  little equity line). It floats under the pill; on a narrow screen it rises from the bottom. Arrow keys, Enter and
   *  Escape work in it. */
  scopeSelect(parent, trades, groups, value, onChange, opts = {}) {
    // opts.every: the card pickers list breached and passed accounts too, as a card of a finished account is wanted
    const optionsFor = (v) => this.scopeOptions(trades, groups, v, !!opts.every);
    let chosen = value;
    // with onAdd, the pill and a round + key are one control, and the sheet ends with "Add account"
    const add = opts.onAdd ? () => new AddAccountModal(this.app, this, (name) => opts.onAdd(name)).open() : null;
    if (add) parent = parent.createDiv({ cls: 'tvj-scope-group' });
    const pill = parent.createEl('button', { cls: 'tvj-scope-pill', attr: { 'aria-haspopup': 'listbox' } });
    // the card dialogs keep this pill while only the card under it changes, so it names each new choice itself
    const paint = () => {
      const options = optionsFor(chosen);
      const current = options.find((o) => o.value === chosen) || options[0];
      chosen = current.value;
      pill.empty();
      pill.setAttribute('aria-label', `${tx('Accounts')}: ${tx(current.name)}`);
      pill.createSpan({ cls: `tvj-scope-dot is-${current.state}` });
      accentTitle(pill, 'span', current.name, current.kind === 'all' ? 'tvj-scope-name is-label' : 'tvj-scope-name', current.kind === 'all' ? 'last' : 'none'); // "All accounts", as on the Net P&L card
      // the pill only names the choice: the P&L is on the page under it (and in the sheet, for each choice)
      pill.createSpan({ cls: 'tvj-scope-caret', text: '▾' });
    };
    paint();
    const pick = (v) => { chosen = v; paint(); onChange(v); };
    const hideBreached = async (hide) => {
      const next = await this.setHideBreachedScope(hide, chosen, trades);
      if (next !== chosen) pick(next); else paint();
      return chosen;
    };
    pill.addEventListener('click', () => this.openScopeSheet(pill, optionsFor(chosen), chosen, pick, add, optionsFor, hideBreached));
    if (add) {
      const plus = parent.createEl('button', { cls: 'tvj-scope-add', attr: { 'aria-label': tx('Add account') } });
      setIcon(plus, 'plus');
      plus.addEventListener('click', add);
    }
    return pill;
  }

  /** `reoptions(value)` gives the choices again for another value: Hide breached redraws the sheet in place, open. */
  openScopeSheet(pill, options, chosen, onChange, add, reoptions, hideBreached) {
    openSheet(pill, (sheet, close) => {
      let rows = [];
      // a quiet pill beside the title: All accounts without the breached ones
      const title = sheet.querySelector && sheet.querySelector('.tvj-scope-title');
      const only = title ? title.createEl('button', { cls: 'tvj-scope-only', text: tx('Hide breached') }) : null;
      const draw = () => {
        for (const el of rows) el.remove();
        rows = [];
        const hiding = !!this.settings.scopeHideBreached;
        if (only) { only.toggleClass('is-on', hiding); only.setAttribute('aria-pressed', String(hiding)); }
        const at = (sheet.children || []).length;
        drawRows();
        rows = [...(sheet.children || [])].slice(at);
      };
      if (only) only.addEventListener('click', async (e) => {
        e.stopPropagation();
        chosen = await hideBreached(!this.settings.scopeHideBreached);
        if (reoptions) options = reoptions(chosen);
        draw();
      });
      const drawRows = () => {
        let lastKind = '';
        for (const o of options) {
          if (o.kind !== lastKind && o.kind !== 'all') sheet.createDiv({ cls: 'tvj-scope-head', text: tx(o.kind === 'group' ? 'Groups' : 'Accounts') });
          lastKind = o.kind;
          const on = o.value === chosen;
          const row = sheet.createEl('button', { cls: `tvj-sheet-item tvj-scope-row is-kind-${o.kind} is-state-${o.state}${on ? ' is-on' : ''}`, attr: { role: 'option', 'aria-selected': String(on) } });
          row.createSpan({ cls: `tvj-scope-dot is-${o.state}` });
          const words = row.createSpan({ cls: 'tvj-scope-words' });
          accentTitle(words, 'span', o.name, o.kind === 'all' ? 'tvj-scope-name is-label' : 'tvj-scope-name', o.kind === 'all' ? 'last' : 'none');
          words.createSpan({ cls: 'tvj-scope-sub', text: tx(o.sub) });
          withCents(row.createSpan({ cls: `tvj-scope-net ${o.net < 0 ? 'tvj-neg' : 'tvj-pos'}` }), o.net);
          const spark = row.createSpan({ cls: `tvj-scope-spark ${o.net < 0 ? 'tvj-neg' : 'tvj-pos'}` });
          if (o.line.length > 1) {
            const lo = Math.min(0, ...o.line), hi = Math.max(0, ...o.line), span = hi - lo || 1;
            const pts = o.line.map((v, i) => `${((i / (o.line.length - 1)) * 56).toFixed(1)},${(17 - ((v - lo) / span) * 15).toFixed(1)}`).join(' ');
            const sparkSvg = svgEl(spark, 'svg', { viewBox: '0 0 56 18', 'aria-hidden': 'true' });
            svgEl(sparkSvg, 'polyline', { points: pts, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.5, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
          }
          row.addEventListener('click', () => { close(); if (o.value !== chosen) onChange(o.value); });
        }
        if (add) {
          const row = sheet.createEl('button', { cls: 'tvj-sheet-item tvj-scope-row tvj-scope-new' });
          setIcon(row.createSpan({ cls: 'tvj-scope-new-icon' }), 'plus');
          const words = row.createSpan({ cls: 'tvj-scope-words' });
          words.createSpan({ cls: 'tvj-scope-name is-label', text: tx('Add account') });
          words.createSpan({ cls: 'tvj-scope-sub', text: tx('A prop firm plan, or your own') });
          row.addEventListener('click', () => { close(); add(); });
        }
      };
      draw();
    }, { title: tx('Show'), width: 420, cls: 'vk-accounts' });
  }

  /** Dropdown of periods; "Custom dates…" adds a from and a to day. A typed date is applied when you leave the field
   *  or press Enter (or a moment after picking it), so the screen does not redraw under you while typing. */
  periodSelect(parent, trades, value, onChange) {
    const wrap = parent.createDiv({ cls: 'tvj-range' });
    const select = wrap.createEl('select', { cls: 'dropdown' });
    for (const [id, label] of Object.entries(PERIODS)) select.createEl('option', { text: tx(label), value: id });
    const picked = parseRange(value);
    select.value = picked ? 'range' : value;
    if (select.value !== (picked ? 'range' : value)) select.value = 'all';
    select.addEventListener('change', () => {
      if (select.value !== 'range') { onChange(select.value); return; }
      // start from the days of the period that was showing
      const b = periodBounds(value, trades) || { from: isoDay(new Date()), to: isoDay(new Date()) };
      onChange(`range:${b.from}:${b.to}`);
    });
    if (!picked) return select;
    let done = false, timer = 0;
    const field = (day, label) => wrap.createEl('input', { cls: 'tvj-date', attr: { type: 'date', value: day, 'aria-label': label } });
    const from = field(picked.from, 'From');
    wrap.createSpan({ cls: 'tvj-muted', text: '→' });
    const to = field(picked.to, 'To');
    const valid = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && v >= '1900';
    const apply = () => {
      window.clearTimeout(timer);
      if (done || !valid(from.value) || !valid(to.value)) return;
      const next = `range:${from.value}:${to.value}`;
      if (next === value) return;
      done = true;
      onChange(next);
    };
    for (const input of [from, to]) {
      input.addEventListener('change', () => { window.clearTimeout(timer); timer = window.setTimeout(apply, 700); });
      input.addEventListener('blur', apply);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
    }
    return select;
  }

  /** The challenge list built into the plugin (PROP_FIRMS). */
  async loadChallengeCatalog() {
    this.challengeCatalog = PROP_FIRMS;
    return this.challengeCatalog;
  }

  async ensureFolder(folder) {
    const parts = normalizePath(folder).split('/');
    for (let i = 1; i <= parts.length; i++) {
      const p = parts.slice(0, i).join('/');
      if (!this.app.vault.getAbstractFileByPath(p)) await this.app.vault.createFolder(p);
    }
  }

  /** Opens a note or drawing in the plugin's side pane: one pane that is reused, so clicking through trades does
   *  not pile up tabs and never replaces the Dashboard or Journal screen. */
  async openInSide(file) {
    const { workspace } = this.app;
    let alive = false;
    if (this.sideLeaf) workspace.iterateAllLeaves((leaf) => { if (leaf === this.sideLeaf) alive = true; });
    if (!alive) this.sideLeaf = workspace.getLeaf('split');
    await this.sideLeaf.openFile(file);
    workspace.revealLeaf(this.sideLeaf);
  }

  /** Closes every pane that belongs to this plugin (notes and other tabs are left alone). */
  closePanes() {
    for (const type of [VIEW_TYPE, JOURNAL_VIEW_TYPE, LOBBY_VIEW_TYPE, GYM_VIEW_TYPE, LOGIC_VIEW_TYPE, TROPHY_VIEW_TYPE, ACCOUNTS_VIEW_TYPE, LESSONS_VIEW_TYPE, NHAN_VIEW_TYPE, HOM_VIEW_TYPE, TV_VIEW_TYPE]) this.app.workspace.detachLeavesOfType(type);
  }

  /** Lays the given panes out left to right. 'note' is the side pane: it becomes the place trade notes and chart
   *  drawings open in, and starts on the most recent trade so it is not an empty tab.
   *  The new layout is built first, starting from a pane the plugin already has (or a new tab); the plugin's
   *  leftover panes are closed only after everything opened, so a failure can never leave you with nothing. */
  async applyLayout(panes) {
    const { workspace } = this.app;
    const mine = [VIEW_TYPE, JOURNAL_VIEW_TYPE, LOBBY_VIEW_TYPE, GYM_VIEW_TYPE, LOGIC_VIEW_TYPE, TROPHY_VIEW_TYPE, ACCOUNTS_VIEW_TYPE, LESSONS_VIEW_TYPE, YOUTUBE_VIEW_TYPE, MUSIC_VIEW_TYPE, TV_VIEW_TYPE];
    const existing = mine.flatMap((type) => workspace.getLeavesOfType(type));
    const recent = workspace.getMostRecentLeaf ? workspace.getMostRecentLeaf() : null;
    const keep = [];
    try {
      let previous = null;
      for (const pane of panes) {
        const leaf = previous
          ? workspace.createLeafBySplit(previous, 'vertical')
          : (existing.includes(recent) ? recent : existing[0]) || workspace.getLeaf('tab');
        keep.push(leaf);
        if (pane === 'note') {
          this.sideLeaf = leaf;
          const latest = this.getTrades().sort((a, b) => byTime(b.trade, a.trade))[0];
          if (latest) await leaf.openFile(latest.file);
        } else await leaf.setViewState({ type: pane, active: !previous });
        previous = leaf;
      }
      for (const leaf of existing) if (!keep.includes(leaf)) leaf.detach();
      workspace.revealLeaf(keep[0]);
    } catch (error) {
      console.error('TrueVision Journal: could not arrange the panes', error);
      notify('Could not arrange the panes. Nothing was closed.');
      if (!mine.some((type) => workspace.getLeavesOfType(type).length)) await this.openView(panes[0] === 'note' ? VIEW_TYPE : panes[0]);
    }
  }

  /** Path of the Excalidraw drawing linked to a trade note (frontmatter `chart`), if the file still exists. */
  chartPath(tradeFile) {
    const cache = this.app.metadataCache.getFileCache(tradeFile);
    const path = cache && cache.frontmatter && typeof cache.frontmatter.chart === 'string' ? cache.frontmatter.chart : '';
    return path && this.app.vault.getAbstractFileByPath(path) instanceof TFile ? path : '';
  }

  /** Opens the trade's Excalidraw drawing beside the note, creating and embedding it on first use.
   *  Needs the Excalidraw community plugin; inside the drawing you can paste screenshots and draw freely. */
  async openChart(tradeFile) {
    const existing = this.chartPath(tradeFile);
    if (existing) {
      await this.openInSide(this.app.vault.getAbstractFileByPath(existing));
      return;
    }
    const ea = window.ExcalidrawAutomate;
    if (!ea) {
      notify('The Excalidraw plugin is needed for chart drawings — install and enable it first.');
      return;
    }
    const folder = normalizePath(`${this.settings.folder}/Charts`);
    await this.ensureFolder(folder);
    ea.reset();
    const path = await ea.create({ filename: `${tradeFile.basename} chart`, foldername: folder, silent: true });
    if (!path) return;
    await this.app.fileManager.processFrontMatter(tradeFile, (fm) => { fm.chart = path; });
    await this.app.vault.process(tradeFile, (content) => withChartSection(content, path));
    const drawing = this.app.vault.getAbstractFileByPath(path);
    if (drawing instanceof TFile) await this.openInSide(drawing);
  }

  /** The folder GIFs of the card are saved in, as a path on this computer: the one picked with "Location", or the
   *  vault's Flex folder. */
  gifFolder() {
    if (this.settings.gifFolder) return this.settings.gifFolder;
    const inVault = normalizePath(`${this.settings.folder}/Flex`);
    const adapter = this.app.vault.adapter;
    return adapter && typeof adapter.getFullPath === 'function' ? adapter.getFullPath(inVault) : inVault;
  }

  /** Saves a GIF there and returns where it is; null when it could not be written. The last one is remembered,
   *  so "Open that folder" can point at it. */
  async saveClip(blob, title, ext) {
    if (!blob) return null;
    try {
      if (this.settings.gifFolder) {
        const fs = window.require('fs'), path = window.require('path');
        fs.mkdirSync(this.settings.gifFolder, { recursive: true });
        const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
        const full = path.join(this.settings.gifFolder, `${stamp} ${safeName(title)}.${ext}`);
        fs.writeFileSync(full, Buffer.from(await blob.arrayBuffer()));
        this.lastGif = full;
        return full;
      }
      const file = await this.saveFlexCard(blob, title, ext);
      if (!file) return null;
      const adapter = this.app.vault.adapter;
      this.lastGif = adapter && typeof adapter.getFullPath === 'function' ? adapter.getFullPath(file.path) : '';
      return file.path;
    } catch (e) {
      notify('The file could not be saved in that folder. Pick another one with Location.');
      return null;
    }
  }

  /** Shows the GIF folder in the computer's file manager, on the newest GIF when there is one. */
  async openGifFolder() {
    try {
      const electron = window.require('electron');
      const shell = electron.shell || (electron.remote && electron.remote.shell);
      const fs = window.require('fs');
      if (this.lastGif && fs.existsSync(this.lastGif)) { shell.showItemInFolder(this.lastGif); return; }
      const folder = this.gifFolder();
      fs.mkdirSync(folder, { recursive: true });
      await shell.openPath(folder);
    } catch (e) {
      notify('The folder could not be opened on this device.');
    }
  }

  /** Lets you pick, in the computer's own folder dialog, where GIFs are saved from now on. */
  async chooseGifFolder() {
    try {
      const remote = window.require('electron').remote;
      const picked = await remote.dialog.showOpenDialog({ title: tx('Where to save GIFs'), defaultPath: this.gifFolder(), properties: ['openDirectory', 'createDirectory'] });
      if (picked.canceled || !picked.filePaths || !picked.filePaths[0]) return;
      this.settings.gifFolder = picked.filePaths[0];
      this.lastGif = '';
      await this.saveData(this.settings);
      notify(`${tx('GIFs and videos are saved in:')} ${this.settings.gifFolder}`);
    } catch (e) {
      notify('A folder cannot be picked on this device.');
    }
  }

  async saveFlexCard(blob, title, ext = 'png') {
    if (!blob) return null;
    const folder = normalizePath(`${this.settings.folder}/Flex`);
    await this.ensureFolder(folder);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const path = normalizePath(`${folder}/${stamp} ${safeName(title)}.${ext}`);
    return this.app.vault.createBinary(path, await blob.arrayBuffer());
  }

  // ---- whose journal: your own, or a package imported for review ----

  reviewsFolder() {
    return normalizePath(`${this.settings.folder}/Reviews`);
  }

  /** Imported packages: one folder each under <journal folder>/Reviews. */
  reviewPackages() {
    const base = `${this.reviewsFolder()}/`;
    const names = new Set();
    for (const file of this.app.vault.getMarkdownFiles()) {
      if (file.path.startsWith(base)) names.add(file.path.slice(base.length).split('/')[0]);
    }
    return [...names].sort().map((name) => ({ name, path: `${base}${name}` }));
  }

  setSource(path) {
    this.source = path || 'own';
    this.refreshViews();
  }

  /** Trades of the journal being looked at. Your own journal is every trade note outside Reviews; a package is
   *  the notes inside its folder. Pass 'own' to get your own journal whatever is being looked at. */
  /** The journal's trades. Missed and backtested trades are left out unless `withUncounted` is set: only the
   *  places that list or review single trades ask for them, so no total ever includes them. */
  getTrades(source, withUncounted) {
    const which = source || this.source || 'own';
    const pick = (xs) => (withUncounted ? xs.slice() : xs.filter((x) => isCounted(x.trade)));
    const kept = this.inObsidian && this.dataCache.get(`trades:${which}`);
    if (kept) return pick(kept);
    const reviews = `${this.reviewsFolder()}/`;
    const out = [];
    for (const file of this.app.vault.getMarkdownFiles()) {
      const inReviews = file.path.startsWith(reviews);
      if (which === 'own' ? inReviews : !file.path.startsWith(`${which}/`)) continue;
      const cache = this.app.metadataCache.getFileCache(file);
      const trade = tradeFromFrontmatter(cache && cache.frontmatter);
      if (trade) {
        out.push({ file, trade });
        this.journalPaths.add(file.path);
      }
    }
    this.dataCache.set(`trades:${which}`, out);
    return pick(out);
  }

  /** What a package of these trades would contain: the notes, their drawings, and the images both embed.
   *  Returns the entries to write plus counts and total size. */
  async collectPackage(items, withMedia) {
    const { vault, metadataCache } = this.app;
    const entries = [];
    const seen = new Set();
    let charts = 0, images = 0, bytes = 0;
    const add = (file, name, kind) => {
      if (seen.has(file.path)) return;
      seen.add(file.path);
      entries.push({ file, name, kind });
      bytes += file.stat ? file.stat.size : 0;
      if (kind === 'chart') charts++;
      if (kind === 'image') images++;
    };
    const addImages = async (owner) => {
      for (const target of linkTargets(await vault.cachedRead(owner))) {
        const linked = metadataCache.getFirstLinkpathDest(target, owner.path);
        if (linked instanceof TFile && linked.extension !== 'md') add(linked, `Attachments/${linked.name}`, 'image');
      }
    };
    for (const { file } of items) {
      add(file, `Trades/${file.name}`, 'trade');
      if (!withMedia) continue;
      await addImages(file);
      const chartPath = this.chartPath(file);
      const chart = chartPath && vault.getAbstractFileByPath(chartPath);
      if (chart instanceof TFile) {
        add(chart, `Charts/${chart.name}`, 'chart');
        await addImages(chart);
      }
    }
    return { entries, items, charts, images, bytes, withMedia };
  }

  /** Writes the package to <journal folder>/Exports/<name>.zip. Chart links in the notes are rewritten to point
   *  inside the package, so they still work wherever it is imported. */
  async exportPackage(pack, name, range) {
    const { vault } = this.app;
    const enc = new TextEncoder();
    const files = [];
    for (const entry of pack.entries) {
      if (entry.kind !== 'trade') {
        files.push({ name: entry.name, data: new Uint8Array(await vault.readBinary(entry.file)) });
        continue;
      }
      let text = await vault.read(entry.file);
      const chartPath = this.chartPath(entry.file);
      if (chartPath) text = pack.withMedia ? text.split(chartPath).join(`${PKG_MARK}/Charts/${chartPath.split('/').pop()}`) : text.replace(/\n## Chart\n[^\n]*\n?/, '\n').replace(/^chart:.*\n/m, '');
      files.push({ name: entry.name, data: enc.encode(text) });
    }
    const manifest = { format: 'truevision-journal-package', version: 1, name, range, exported: new Date().toISOString(), trades: pack.items.length, charts: pack.charts, images: pack.images };
    files.unshift({ name: 'manifest.json', data: enc.encode(JSON.stringify(manifest, null, 2)) });
    const folder = normalizePath(`${this.settings.folder}/Exports`);
    await this.ensureFolder(folder);
    let path = normalizePath(`${folder}/${safeName(name)}.zip`);
    for (let n = 2; vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${safeName(name)} ${n}.zip`);
    return vault.createBinary(path, zipFiles(files).buffer);
  }

  /** Unpacks a package into <journal folder>/Reviews/<name>/ and returns that folder. */
  async importPackage(incoming) {
    const { vault } = this.app;
    const base = this.reviewsFolder();
    let folder = normalizePath(`${base}/${safeName(incoming.manifest.name || 'Package')}`);
    for (let n = 2; vault.getAbstractFileByPath(folder); n++) folder = normalizePath(`${base}/${safeName(incoming.manifest.name || 'Package')} ${n}`);
    const dec = new TextDecoder();
    for (const f of incoming.files) {
      const inner = f.name.slice(incoming.root.length);
      if (!/^(Trades|Charts|Attachments)\/[^/]+$/.test(inner)) continue; // only the three known folders, no nesting
      const path = normalizePath(`${folder}/${inner}`);
      await this.ensureFolder(path.split('/').slice(0, -1).join('/'));
      if (inner.startsWith('Trades/')) await vault.create(path, dec.decode(f.data).split(PKG_MARK).join(folder));
      else if (inner.endsWith('.md')) await vault.create(path, dec.decode(f.data));
      else await vault.createBinary(path, f.data.buffer.slice(f.data.byteOffset, f.data.byteOffset + f.data.byteLength));
    }
    return folder;
  }

  async deletePackage(path) {
    const folder = this.app.vault.getAbstractFileByPath(path);
    if (folder) await this.app.vault.trash(folder, true);
    if (this.source === path) this.source = 'own';
    this.refreshViews();
  }

  /** Creates the note for a trade. `quiet` is for imports: a name clash gets a numbered name instead of a notice. */
  async createTradeNote(trade, quiet) {
    const folder = normalizePath(`${this.settings.folder}/Trades`);
    await this.ensureFolder(folder);
    let path = normalizePath(`${folder}/${tradeFileName(trade)}`);
    if (this.app.vault.getAbstractFileByPath(path)) {
      if (!quiet) {
        notify('A trade note with this date, time, symbol and direction already exists.');
        return null;
      }
      for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${tradeFileName(trade).replace(/\.md$/, ` ${n}.md`)}`);
    }
    await this.ensureTradeHubs(trade);
    const file = await this.app.vault.create(path, tradeToMarkdown(trade, this.settings.folder));
    if (this.tradeTvPlan(trade)) await this.app.fileManager.processFrontMatter(file, (fm) => this.setTvMark(fm, trade));
    return file;
  }

  /** The notes a trade links to: its day note (from the template) and its account's note. */
  async ensureTradeHubs(trade) {
    if (trade.date) await this.ensureDayNote(trade.date, null);
    if (!trade.account) return;
    const folder = normalizePath(`${this.settings.folder}/Accounts`);
    const path = normalizePath(`${folder}/${daySlug(trade.account)}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return;
    await this.ensureFolder(folder);
    await this.app.vault.create(path, `---\ntype: tv-account\naccount: ${yamlString(trade.account)}\n---\n`);
  }

  /** Once per vault: every trade note made before trades linked to their day and account gets those links (and the
   *  day and account notes they point at), so Obsidian's graph groups old trades as it does new ones. Runs in the
   *  background a few at a time; says how many when done. */
  async linkOldTrades() {
    if (this.settings.tradeLinksAdded || this.linkingOld) return;
    this.linkingOld = true;
    try {
      // the trades are read from the metadata cache, which has every file a few seconds after the layout is ready
      const want = (x) => {
        const fm = (this.app.metadataCache.getFileCache(x.file) || {}).frontmatter || {};
        const links = tradeLinks(x.trade, this.settings.folder);
        return fm.dayNote !== links.dayNote || (x.trade.account ? fm.accountNote !== links.accountNote : 'accountNote' in fm);
      };
      const todo = this.getTrades().filter((x) => x.file && x.trade.date && want(x));
      const hubs = new Set();
      let n = 0;
      for (const x of todo) {
        const key = `${x.trade.date}|${x.trade.account || ''}`;
        if (!hubs.has(key)) { hubs.add(key); await this.ensureTradeHubs(x.trade); }
        await this.app.fileManager.processFrontMatter(x.file, (fm) => this.setTradeLinks(fm, x.trade));
        if (++n % 20 === 0) await new Promise((r) => window.setTimeout(r, 30)); // a breath for the screen
      }
      this.settings.tradeLinksAdded = true;
      await this.saveData(this.settings);
      if (n) new Notice(LANG === 'vi' ? `Đã nối ${n} lệnh với ngày và tài khoản của chúng.` : `Linked ${n} trades to their days and accounts.`);
    } finally {
      this.linkingOld = false;
    }
  }

  /** The Gym note every session links to (Gym/Gym.md), made when first needed. */
  async ensureGymHub() {
    const path = normalizePath(`${this.settings.folder}/Gym/Gym.md`);
    if (this.app.vault.getAbstractFileByPath(path)) return;
    await this.ensureFolder(normalizePath(`${this.settings.folder}/Gym`));
    await this.app.vault.create(path, '---\ntype: tv-gym-hub\n---\n');
  }

  /** Once per vault, as linkOldTrades: every gym session note made before sessions had their links gets them. */
  async linkOldGym() {
    if (this.settings.gymHubLinked || this.linkingGym) return;
    this.linkingGym = true;
    try {
      const todo = this.getGymSessions().filter((x) => {
        const fm = (this.app.metadataCache.getFileCache(x.file) || {}).frontmatter || {};
        const links = gymLinks(x.session.date, this.settings.folder);
        return x.session.date && (fm.dayNote !== links.dayNote || fm.gymNote !== links.gymNote);
      });
      if (todo.length) await this.ensureGymHub();
      const days = new Set();
      let n = 0;
      for (const x of todo) {
        if (!days.has(x.session.date)) { days.add(x.session.date); await this.ensureDayNote(x.session.date, null); }
        await this.app.fileManager.processFrontMatter(x.file, (fm) => Object.assign(fm, gymLinks(x.session.date, this.settings.folder)));
        if (++n % 20 === 0) await new Promise((r) => window.setTimeout(r, 30));
      }
      this.settings.gymHubLinked = true;
      await this.saveData(this.settings);
      if (n) new Notice(LANG === 'vi' ? `Đã nối ${n} buổi tập với ngày của chúng.` : `Linked ${n} gym sessions to their days.`);
    } finally {
      this.linkingOld = false;
    }
  }

  /** Points a trade note's links at its day and account again (after its date or account changed). */
  setTradeLinks(fm, trade) {
    Object.assign(fm, tradeLinks(trade, this.settings.folder));
    if (!trade.account) delete fm.accountNote;
  }

  /** Rewrites the numbers of an existing trade note; thesis, notes, review and chart stay untouched. */
  async updateTradeNote(file, trade) {
    const r = rMultiple(trade);
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      Object.assign(fm, {
        date: trade.date, time: trade.time, symbol: trade.symbol, direction: trade.direction, entry: trade.entry, exit: trade.exit,
        stop: trade.stop, qty: trade.qty, pointValue: trade.pointValue, fees: trade.fees, pnl: Number(netPnl(trade).toFixed(2)),
        duration: trade.duration ? Math.round(trade.duration) : null,
        market: trade.market === 'cfd' ? 'cfd' : 'futures', pnlOverride: Number.isFinite(trade.pnlOverride) ? trade.pnlOverride : null,
        r: r === null ? null : Number(r.toFixed(2)), account: trade.account, setups: trade.setups, tags: trade.tags, mistakes: trade.mistakes,
      });
      if (trade.pnlOnly) fm.pnlOnly = true; else delete fm.pnlOnly;
      if (TRADE_KINDS[trade.kind]) fm.kind = trade.kind; else delete fm.kind;
      // the review from the form: kept only when given
      if (TRADE_GRADES.includes(trade.grade)) fm.grade = trade.grade; else delete fm.grade;
      if (trade.followedPlan === true || trade.followedPlan === false) fm.followedPlan = trade.followedPlan; else delete fm.followedPlan;
      if (trade.feelings && trade.feelings.length) fm.feelings = trade.feelings; else delete fm.feelings;
      if (trade.playbook) fm.playbook = trade.playbook; else delete fm.playbook;
      for (const key of ['targets', 'confluences', 'confirmations', 'bonus']) { if (trade[key] && trade[key].length) fm[key] = trade[key]; else delete fm[key]; }
      if (TRADE_POST_LOSS[trade.postLoss]) fm.postLoss = trade.postLoss; else delete fm.postLoss;
      if (Number.isFinite(trade.mae)) fm.mae = trade.mae; else delete fm.mae;
      if (Number.isFinite(trade.mfe)) fm.mfe = trade.mfe; else delete fm.mfe;
      if (trade.exitReason) fm.exitReason = trade.exitReason; else delete fm.exitReason;
      // partial exits: written when the trade says (a trade from the form always does), kept as they are otherwise
      if (Array.isArray(trade.exits)) { if (trade.exits.length > 1) fm.exits = trade.exits; else delete fm.exits; }
      delete fm.setup;
      this.setTradeLinks(fm, trade);
      this.setTvMark(fm, trade);
    });
    await this.ensureTradeHubs(trade);
    const target = normalizePath(`${file.parent ? file.parent.path : `${this.settings.folder}/Trades`}/${tradeFileName(trade)}`);
    if (target !== file.path && !this.app.vault.getAbstractFileByPath(target)) await this.app.fileManager.renameFile(file, target);
  }

  /** Whose day notes a view uses: null (the notes All accounts keeps, and every view when day notes are shared),
   *  else the account or group. */
  dayOwner(scope) {
    return this.settings.dayNotesShared ? null : dayOwnerOf(scope);
  }
  dayBase(scope) {
    return normalizePath(`${this.settings.folder}/${dayNotesDir(this.dayOwner(scope))}`);
  }
  dayReviewPath(date, scope) {
    return normalizePath(`${this.dayBase(scope)}/${date}.md`);
  }
  /** The day's review: { section: text } plus bias, outcome and happened (the written part of What actually happened). */
  async readDayReview(date, scope) {
    const file = this.app.vault.getAbstractFileByPath(this.dayReviewPath(date, scope));
    if (!(file instanceof TFile)) return {};
    const content = await this.app.vault.read(file);
    const out = daySections(content);
    const fm = (content.match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
    const field = (k) => ((fm.match(new RegExp(`^${k}:\\s*"?([\\w-]+)"?\\s*$`, 'm')) || [])[1]) || '';
    out.bias = field('bias');
    out.outcome = field('outcome');
    out.happened = happenedText(out['What actually happened']);
    return out;
  }
  dayFolder(date, scope) {
    return normalizePath(`${this.dayBase(scope)}/${date}`);
  }
  /** The day's charts: slot ("bullish-daily", "actual-m15") -> image file. */
  dayShots(date, scope) {
    const folder = this.app.vault.getAbstractFileByPath(this.dayFolder(date, scope));
    const out = new Map();
    if (folder instanceof TFolder) for (const f of folder.children) if (f instanceof TFile && IMAGE_EXTS.includes(String(f.extension).toLowerCase())) out.set(f.basename, f);
    return out;
  }
  /** The day note, created from the template when the day has none yet. */
  async ensureDayNote(date, scope) {
    const path = this.dayReviewPath(date, scope);
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) return file;
    await this.ensureFolder(this.dayBase(scope));
    return this.app.vault.create(path, dayNoteMarkdown(date, {}, this.dayOwner(scope)));
  }
  /** Puts a chart into a slot (replacing the one there) and updates the note's chart tables. */
  async saveDayShot(date, key, data, ext, scope) {
    const old = this.dayShots(date, scope).get(key);
    if (old && old.extension === ext) await this.app.vault.modifyBinary(old, data);
    else {
      if (old) await this.app.vault.trash(old, true);
      await this.ensureFolder(this.dayFolder(date, scope));
      await this.app.vault.createBinary(normalizePath(`${this.dayFolder(date, scope)}/${key}.${ext}`), data);
    }
    await this.writeDayCharts(date, scope);
  }
  async removeDayShot(date, key, scope) {
    const file = this.dayShots(date, scope).get(key);
    if (file) await this.app.vault.trash(file, true);
    await this.writeDayCharts(date, scope);
  }
  /** Rewrites the chart tables of the day note from the pictures in its folder. */
  async writeDayCharts(date, scope) {
    const file = await this.ensureDayNote(date, scope);
    const shots = this.dayShots(date, scope);
    await this.app.vault.process(file, (content) => {
      const happened = happenedText(daySections(content)['What actually happened']);
      const tfs = dayTimeframes(this.settings, shots);
      return withSection(withSection(content, 'Prediction', predictionBody(shots, tfs)), 'What actually happened', happenedBody(shots, happened, tfs));
    });
  }
  async writeDaySection(date, heading, text, scope) {
    const file = await this.ensureDayNote(date, scope);
    await this.app.vault.process(file, (content) => withSection(content, heading, text));
  }
  async writeDayHappened(date, text, scope) {
    const file = await this.ensureDayNote(date, scope);
    const shots = this.dayShots(date, scope);
    await this.app.vault.process(file, (content) => withSection(content, 'What actually happened', happenedBody(shots, text, dayTimeframes(this.settings, shots))));
  }
  /** bias / outcome in the day note's properties ('' removes it). */
  async writeDayField(date, key, value, scope) {
    const file = await this.ensureDayNote(date, scope);
    await this.app.fileManager.processFrontMatter(file, (fm) => { if (value) fm[key] = value; else delete fm[key]; });
  }
  /** A TrueVision answer for `path` ("plan?ticker=QQQ"), through Obsidian's request (the server is plain http, which
   *  the window's own fetch may refuse). Throws a readable error when the server or key is missing, the server cannot
   *  be reached, or it says no (err.status then holds its status). */
  /** Whether the key is for TrueVision's Option API (tvopt_…) rather than its older feed. */
  tvOpt() { return /^tvopt_/i.test(String(this.settings.tvKey || '').trim()); }
  async tvGet(path) {
    let base = String(this.settings.tvUrl || '').trim().replace(/\/+$/, '');
    const key = String(this.settings.tvKey || '').trim();
    if (!base || !key) throw new Error(tx('Add the TrueVision server and key in Settings.'));
    // an Option API key is served under /api/opt/v1 of the website's address, whatever path the setting has
    if (this.tvOpt() && !/\/api\/opt\//.test(base)) base = `${base.replace(/^(https?:\/\/[^/]+).*$/i, '$1')}/api/opt/v1`;
    let res;
    try {
      res = await requestUrl({ url: `${base}/${path}`, headers: { 'X-API-Key': key }, throw: false });
    } catch (e) {
      throw new Error(tx('TrueVision could not be reached.'));
    }
    const bad = tvError(res.status, res.headers && (res.headers['content-type'] || res.headers['Content-Type']));
    if (bad) throw Object.assign(new Error(tx(bad)), { status: res.status });
    return res;
  }
  /** The TrueVision plan a day note keeps (its `truevision` property), or null. */
  dayTvPlan(date, scope) {
    const file = this.app.vault.getAbstractFileByPath(this.dayReviewPath(date, scope));
    const fm = file instanceof TFile ? ((this.app.metadataCache.getFileCache(file) || {}).frontmatter || {}) : {};
    return fm.truevision && Array.isArray(fm.truevision.levels) ? fm.truevision : null;
  }
  /** The future's price over the ETF's at the minute of a plan's or book's spot (Yahoo's 1-minute close), or null:
   *  the levels then stay on the ETF. */
  async tvRatio(parsed) {
    const yahoo = (TV_FUTURES[parsed.ticker] || [])[1];
    if (!yahoo || !parsed.spot || !parsed.time) return null;
    const at = nyMoment(parsed.date, parsed.time);
    try {
      const url = `${YAHOO_CHART}${encodeURIComponent(yahoo)}?period1=${Math.floor(at / 1000) - 900}&period2=${Math.floor(at / 1000) + 600}&interval=1m&includePrePost=true`;
      const res = await requestUrl({ url, headers: { 'User-Agent': 'Mozilla/5.0' }, throw: false });
      const price = res.status === 200 ? priceAt(parseYahooChart(res.json), at) : null;
      return price ? price / parsed.spot : null;
    } catch (e) {
      return null;
    }
  }
  /** TrueVision's live book for a ticker: every level it has now, on the future too. Returns
   *  { ...tvPlanData (ticker, future, spot, ratio, levels with strength), book, date, time, net, em, iv }. */
  async loadTvBook(ticker) {
    const opt = this.tvOpt(), q = `ticker=${encodeURIComponent(ticker)}`;
    // with an Option API key: the whole snapshot, and the ATAS answer beside it (its exposure over all expiries and the Hau levels; left out when it will not come)
    const [res, atas] = await Promise.all([this.tvGet(`${opt ? 'snapshot' : 'tv'}?${q}`), opt ? this.tvGet(`atas?${q}`).then((r) => r.json).catch(() => null) : null]);
    const json = res.json || {};
    const parsed = opt ? tvOptLevels(json) : tvBookLine(json.qo1);
    if (!parsed) throw new Error(tx('TrueVision has nothing for this yet.'));
    const deep = opt ? tvOptDeep(json, atas) : null;
    if (deep) parsed.levels = [...parsed.levels, ...deep.extra].sort((a, b) => b.k - a.k);
    const data = tvPlanData({ sent_at: opt ? parsed.sent : json.generated_at }, parsed, await this.tvRatio(parsed));
    if (deep) deep.open = await this.loadTvOpen(ticker, parsed.date, parsed.time);
    if (deep && deep.drift) deep.drift.price = await this.tvDriftPrice(ticker, deep.drift.call, data.ratio);
    return { ...data, book: parsed.book, date: parsed.date, time: parsed.time, net: parsed.net, em: parsed.em, iv: parsed.iv, opt: deep };
  }
  /** The future's 1-minute closes over the drift rows' hours (Yahoo), for the line above them; [] when it will not come. */
  async tvDriftPrice(ticker, rows, ratio) {
    const yahoo = (TV_FUTURES[ticker] || [])[1];
    if (!yahoo || !ratio) return [];
    try {
      const url = `${YAHOO_CHART}${encodeURIComponent(yahoo)}?period1=${rows[0][0]}&period2=${rows[rows.length - 1][0] + 60}&interval=1m&includePrePost=true`;
      const res = await requestUrl({ url, headers: { 'User-Agent': 'Mozilla/5.0' }, throw: false });
      return res.status === 200 ? parseYahooChart(res.json).map((x) => [x.ms / 1000, x.price]) : [];
    } catch (e) {
      return [];
    }
  }
  /** The volatility five minutes into the session, the baseline for "since the open"; kept for the day once it is in. */
  async loadTvOpen(ticker, date, time) {
    if (!date || String(time || '') < '09:40') return null;
    const key = `${ticker} ${date}`;
    this.tvOpen = this.tvOpen || {};
    if (!this.tvOpen[key]) {
      const point = await this.tvGet(`snapshot?ticker=${encodeURIComponent(ticker)}&date=${date}&minute=09:35`).then((r) => tvVolPoint(r.json)).catch(() => null);
      if (point) this.tvOpen[key] = point;
    }
    return this.tvOpen[key] || null;
  }
  /** The days the Option API keeps for a ticker: [{ date, minutes, first, last }], newest first. */
  async loadTvHistory(ticker) {
    const json = (await this.tvGet(`history?ticker=${encodeURIComponent(ticker)}`)).json || {};
    return (Array.isArray(json.days) ? json.days : []).filter((d) => d && d.gex && /^\d{4}-\d{2}-\d{2}$/.test(d.date)).reverse();
  }
  /** A past session from the Option API, one frame every `step` minutes, with the future's ratio at its first minute. */
  async loadTvReplay(ticker, date, step) {
    const json = (await this.tvGet(`replay?ticker=${encodeURIComponent(ticker)}&date=${date}&step=${step}`)).json || {};
    if (!Array.isArray(json.frames) || !json.frames.length) throw new Error(tx('TrueVision has nothing for this yet.'));
    const first = json.frames[0];
    const ratio = await this.tvRatio({ ticker, date, time: String(first.minute || '09:30'), spot: first.spot });
    return { ...json, ticker, date, ratio, future: (TV_FUTURES[ticker] || [''])[0] };
  }
  /** The TrueVision plan of a trade's day: from its account's day note, else a group's it is in, else All accounts'. */
  tradeTvPlan(trade) {
    if (!trade || !trade.date) return null;
    const account = accountName(trade);
    const scopes = [`account:${account}`, ...parseGroups(this.settings.groups).filter((g) => g.accounts.includes(account)).map((g) => `group:${g.name}`), 'all'];
    for (const scope of scopes) { const plan = this.dayTvPlan(trade.date, scope); if (plan) return plan; }
    return null;
  }
  /** Writes in a trade note's properties the plan level its entry and exit were taken at (tvEntry, tvExit, tvLevel,
   *  tvKind, tvPoints), and clears them when none is near. `plan`: the day's, when just loaded (else looked up). */
  setTvMark(fm, trade, plan) {
    const mark = tvTradeMark(trade, plan || this.tradeTvPlan(trade), LANG) || {};
    for (const key of TV_TRADE_FIELDS) { if (key in mark) fm[key] = mark[key]; else delete fm[key]; }
  }
  /** Loads TrueVision's QQQ plan into the day note: its levels on NQ (by NQ's price at the minute of the plan's spot)
   *  in the `truevision` property, and a "## TrueVision" section with the table, the pictures and the text. Only the
   *  plan written for `date` is taken. Returns what the note keeps. */
  async loadTrueVisionPlan(date, scope) {
    if (this.tvOpt()) return this.loadTrueVisionLevels(date, scope);
    const [planRes, frozen] = await Promise.all([this.tvGet('plan?ticker=QQQ'), this.tvGet('tv?ticker=QQQ&book=plan').then((r) => r.json).catch(() => null)]);
    const plan = planRes.json || {};
    const parsed = tvPlanLine(plan.plan_line);
    if (!parsed) throw new Error(tx('TrueVision has no plan yet.'));
    if (parsed.date !== date) throw new Error(tx(`TrueVision's latest plan is for ${parsed.date}.`));
    // the frozen plan book, when the plan line itself carries no levels
    if (!parsed.levels.length && frozen) parsed.levels = (tvPlanLine(frozen.qo1) || { levels: [] }).levels;
    const ratio = await this.tvRatio(parsed);
    // the plan's pictures, in the day's folder under TrueVision/ (apart from the chart slots)
    const folder = normalizePath(`${this.dayFolder(date, scope)}/TrueVision`), images = [];
    for (const id of Array.isArray(plan.images) ? plan.images : []) {
      try {
        const r = await this.tvGet(`plan/img/${encodeURIComponent(id)}?ticker=${encodeURIComponent(parsed.ticker)}`);
        const ext = extOfType(r.headers && (r.headers['content-type'] || r.headers['Content-Type'])) || 'png';
        const path = normalizePath(`${folder}/plan-${String(id).replace(/[^\w-]/g, '')}.${ext}`);
        await this.ensureFolder(folder);
        const old = this.app.vault.getAbstractFileByPath(path);
        if (old instanceof TFile) await this.app.vault.modifyBinary(old, r.arrayBuffer); else await this.app.vault.createBinary(path, r.arrayBuffer);
        images.push(path);
      } catch (e) { /* a picture that will not come is left out */ }
    }
    return this.saveTrueVisionDay(date, scope, plan, tvPlanData(plan, parsed, ratio), images);
  }
  /** With an Option API key there is no written plan: the day note gets the day's option levels instead (the live ones
   *  for today, which before the open are the last session's close; 09:30 ET for a past day). */
  async loadTrueVisionLevels(date, scope) {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
    const past = date === today ? '' : `&date=${date}`;
    const [res, atas] = await Promise.all([this.tvGet(`snapshot?ticker=QQQ${past}${past ? '&minute=09:30' : ''}`), this.tvGet(`atas?ticker=QQQ${past}`).then((r) => r.json).catch(() => null)]);
    const json = res.json || {};
    const parsed = tvOptLevels(json);
    if (!parsed) throw new Error(tx('TrueVision has nothing for this yet.'));
    const deep = tvOptDeep(json, atas);
    parsed.levels = [...parsed.levels, ...deep.extra].sort((a, b) => b.k - a.k);
    const plan = { sent_at: parsed.sent, mode_name: 'Option levels' };
    const data = tvPlanData(plan, parsed, await this.tvRatio(parsed));
    plan.extra = tvOptNoteMarkdown(deep, { ...data, em: parsed.em });
    return this.saveTrueVisionDay(date, scope, plan, data, []);
  }
  /** Writes a loaded plan into the day note (property and section) and marks the day's trades with their levels. */
  async saveTrueVisionDay(date, scope, plan, data, images) {
    const file = await this.ensureDayNote(date, scope);
    await this.app.fileManager.processFrontMatter(file, (fm) => { fm.truevision = data; });
    await this.app.vault.process(file, (content) => {
      // a new section goes before Anticipation, with the rest of the plan
      const placed = content.includes('\n## TrueVision\n') || !content.includes('\n## Anticipation\n') ? content : content.replace('\n## Anticipation\n', '\n## TrueVision\n_—_\n\n## Anticipation\n');
      return withSection(placed, 'TrueVision', tvPlanMarkdown(plan, data, images, LANG));
    });
    // the day's trades in this view get the level they were taken at (the cache may not have the new property yet)
    const day = this.getTrades('own', true).filter((x) => x.file && x.trade.date === date);
    const inView = new Set(filterScope(day.map((x) => x.trade), this.settings.dayNotesShared ? 'all' : scope || 'all', parseGroups(this.settings.groups)));
    for (const x of day) if (inView.has(x.trade)) await this.app.fileManager.processFrontMatter(x.file, (fm) => this.setTvMark(fm, x.trade, data));
    return data;
  }
  /** Saves one answer of a day's review; the day note is created the first time something is written. */
  async writeDayAnswer(date, question, text, scope) {
    const path = this.dayReviewPath(date, scope);
    const file = this.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) {
      await this.app.vault.process(file, (content) => withSection(content, question, text));
      return;
    }
    if (!String(text || '').trim()) return;
    await this.ensureFolder(this.dayBase(scope));
    await this.app.vault.create(path, dayNoteMarkdown(date, { [question]: text }, this.dayOwner(scope)));
  }
  /** The dates with a day note in this view. When notes are kept per account, All accounts also marks the days
   *  written on an account or a group, so no note goes missing from the overview. */
  dayReviewDates(scope) {
    const out = new Set(this.dayNoteDates(this.dayBase(scope)));
    if (!this.settings.dayNotesShared && !dayOwnerOf(scope)) for (const o of this.dayNoteOwners()) for (const d of this.dayNoteDates(o.path)) out.add(d);
    return out;
  }
  dayNoteDates(path) {
    const folder = this.app.vault.getAbstractFileByPath(normalizePath(path));
    return folder instanceof TFolder ? folder.children.filter((f) => f instanceof TFile && /^\d{4}-\d{2}-\d{2}$/.test(f.basename)).map((f) => f.basename) : [];
  }
  /** The accounts and groups with day notes of their own: [{ kind, name, path }]. */
  dayNoteOwners() {
    const s = this.settings;
    const accounts = [...new Set([...(s.accounts || []), ...Object.keys(s.accountInfo || {}), ...this.getTrades().map((x) => x.trade.account).filter(Boolean)])];
    const groups = parseGroups(s.groups).map((g) => g.name);
    const out = [];
    for (const [kind, sub, names] of [['account', 'Accounts', accounts], ['group', 'Groups', groups]]) {
      const folder = this.app.vault.getAbstractFileByPath(normalizePath(`${s.folder}/Days/${sub}`));
      if (!(folder instanceof TFolder)) continue;
      for (const f of folder.children) if (f instanceof TFolder) out.push({ kind, name: names.find((n) => daySlug(n) === f.name) || f.name, path: f.path });
    }
    return out;
  }
  /** The accounts and groups that have their own note on `date` (offered in the All accounts view). */
  dayNotesOn(date) {
    if (this.settings.dayNotesShared) return [];
    return this.dayNoteOwners().filter((o) => this.app.vault.getAbstractFileByPath(normalizePath(`${o.path}/${date}.md`)) instanceof TFile);
  }
  /** Takes an account's own day notes (and their charts) along when the account is renamed. */
  async moveDayNotes(from, to) {
    const root = `${this.settings.folder}/Days/Accounts`;
    const oldPath = normalizePath(`${root}/${daySlug(from)}`), newPath = normalizePath(`${root}/${daySlug(to)}`);
    const folder = this.app.vault.getAbstractFileByPath(oldPath);
    if (!(folder instanceof TFolder)) return;
    if (oldPath !== newPath) {
      if (this.app.vault.getAbstractFileByPath(newPath)) { notify(`The day notes of ${from} stay in ${oldPath}: ${newPath} already exists.`); return; }
      await this.app.fileManager.renameFile(folder, newPath);
    }
    const moved = this.app.vault.getAbstractFileByPath(newPath);
    if (!(moved instanceof TFolder)) return;
    for (const f of moved.children) {
      if (!(f instanceof TFile) || f.extension !== 'md') continue;
      // the chart tables point into the folder: follow it when Obsidian did not update the links itself
      if (oldPath !== newPath) await this.app.vault.process(f, (content) => content.split(`${oldPath}/`).join(`${newPath}/`));
      await this.app.fileManager.processFrontMatter(f, (fm) => { fm.account = to; });
    }
  }
  /** Rewrites a trade note's ## Thesis or ## Notes section. */
  async writeTradeSection(file, heading, text) {
    await this.app.vault.process(file, (content) => withSection(content, heading, text));
  }

  /** The picture behind the "Your Picture" certificate skin: <journal folder>/Profile/cert-picture.<png|jpg|webp>. */
  certPictureFile() {
    for (const ext of ['png', 'jpg', 'jpeg', 'webp']) {
      const file = this.app.vault.getAbstractFileByPath(normalizePath(`${this.settings.folder}/Profile/cert-picture.${ext}`));
      if (file instanceof TFile) return file;
    }
    return null;
  }

  /** Loads that picture for drawing (or forgets it when there is none). */
  async loadCertPicture() {
    const file = this.certPictureFile();
    if (!file) { delete CERT_ART['your-picture']; return; }
    try {
      const type = `image/${file.extension === 'jpg' ? 'jpeg' : file.extension}`;
      const url = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
      const image = await new Promise((resolve) => {
        const picture = new Image();
        picture.onload = () => resolve(picture);
        picture.onerror = () => resolve(null);
        picture.src = url;
      });
      if (image) CERT_ART['your-picture'] = image;
    } catch (e) {
      // unreadable: the skin shows its plain ground
    }
  }

  /** Replaces the "Your Picture" certificate picture with a picked file. Returns whether it was done. */
  async setCertPicture(picked) {
    const ext = (picked.name.split('.').pop() || '').toLowerCase();
    if (!/^(png|jpe?g|webp)$/.test(ext)) { notify('Pick a PNG, JPG or WebP picture.'); return false; }
    if (picked.size > 15 * 1024 * 1024) { notify('That picture is over 15 MB — pick a smaller one.'); return false; }
    const data = await picked.arrayBuffer();
    const folder = normalizePath(`${this.settings.folder}/Profile`);
    await this.ensureFolder(folder);
    for (let old = this.certPictureFile(); old; old = this.certPictureFile()) await this.app.vault.trash(old, true);
    await this.app.vault.createBinary(normalizePath(`${folder}/cert-picture.${ext}`), data);
    await this.loadCertPicture();
    return true;
  }

  /** A payout certificate as a picture in <journal folder>/Certificates, where the trophy room hangs it. */
  async saveCertificate(canvas, payout) {
    const folder = normalizePath(`${this.settings.folder}/Certificates`);
    await this.ensureFolder(folder);
    const title = safeName(payout.kind === 'pass' ? `Passed ${payout.account} ${Math.round(Number(payout.amount) || 0)}` : `Payout ${payout.account} ${Math.round(payoutReceived(payout))}`);
    let path = normalizePath(`${folder}/${payout.date} ${title}.png`);
    for (let k = 2; this.app.vault.getAbstractFileByPath(path); k++) path = normalizePath(`${folder}/${payout.date} ${title} ${k}.png`);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    const file = await this.app.vault.createBinary(path, await blob.arrayBuffer());
    this.refreshViews();
    return file;
  }

  /** Records a payout taken from an account: the amount comes off the account's balance, and what you receive
   *  (after the firm's split) counts in your payouts on the dashboard and in the lobby. Returns what you receive. */
  async recordPayout(account, amount, date, split = 100) {
    const received = Math.round(amount * split) / 100;
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    const payout = { id, date, account, amount, received, split };
    this.settings.payouts = [...(this.settings.payouts || []), payout];
    await this.saveData(this.settings);
    this.refreshViews();
    new CertificateModal(this.app, this, payout).open();
    return received;
  }

  /** Adds a challenge cost ({ date, account, firm, kind, amount, note }), or replaces the one with the same id.
   *  Costs count in the challenge tracker only; they never change an account's balance. Returns the saved cost. */
  async saveCost(cost) {
    const list = this.settings.costs || [];
    const next = { ...cost, id: cost.id || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` };
    this.settings.costs = list.some((c) => c.id === next.id) ? list.map((c) => (c.id === next.id ? next : c)) : [...list, next];
    await this.saveData(this.settings);
    this.refreshViews();
    return next;
  }

  async deleteCost(id) {
    this.settings.costs = (this.settings.costs || []).filter((c) => c.id !== id);
    await this.saveData(this.settings);
    this.refreshViews();
  }

  /** Writes a group (items { file, trade }) into its first note and sends the other notes to the bin; their thesis and
   *  notes are added to the first note's Notes. kind 'pyramid' (adds closed together, oldest entry first) or
   *  'partial' (one entry closed in parts, first exit first). */
  async combineTradeNotes(items, kind = 'pyramid') {
    const partial = kind === 'partial';
    const [keep, ...rest] = [...items].sort((a, b) => (partial ? byExitMoment(a.trade, b.trade) : byEntryTime(a.trade, b.trade)));
    const merged = (partial ? mergePartialExits : mergePyramid)([keep, ...rest].map((x) => x.trade));
    const extra = [];
    for (const x of rest) {
      const s = noteSections(await this.app.vault.read(x.file));
      const text = [s.thesis, s.notes].filter(Boolean).join('\n\n');
      if (text) extra.push(partial ? `From the part closed at ${x.trade.exit}:\n${text}` : `From the add at ${x.trade.time}:\n${text}`);
    }
    await this.updateTradeNote(keep.file, merged);
    await this.app.fileManager.processFrontMatter(keep.file, (fm) => {
      if (partial) fm.exits = merged.exits; else fm.entries = merged.entries;
      const drawn = rest.find((x) => x.trade.chart);
      if (!fm.chart && drawn) fm.chart = drawn.trade.chart;
    });
    if (extra.length) await this.app.vault.process(keep.file, (content) => withNotesAdded(content, extra.join('\n\n')));
    for (const x of rest) await this.app.vault.trash(x.file, true);
  }

  async saveReview(file, answers) {
    if (!(file instanceof TFile)) return;
    await this.app.vault.process(file, (content) => withReviewSection(content, answers));
    await this.app.fileManager.processFrontMatter(file, (fm) => { fm.reviewed = true; });
  }
}

