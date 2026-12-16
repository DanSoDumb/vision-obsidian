// ---------- the TrueVision screen: every level TrueVision has now ----------
// From the top bar: QQQ, SPY or GLD's live book from the TrueVision server, its levels high to low on the future
// (NQ, ES, GC) and on the ETF, how far each is from spot, and how many measures agree on it; then the plan's levels
// when that day's plan was loaded in the Plan tab. Loads when opened and on Refresh, never on its own.
class TrueVisionView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.ticker = 'QQQ';
    this.books = {}; // ticker -> the book last loaded
    this.errors = {}; // ticker -> why it did not load
    this.loading = '';
    this.section = 'brief'; // Option API books: which part of the book is shown
    this.expScope = 'all'; this.expMetric = 'gex';
    this.replay = { date: '', step: 15, data: null, i: 0, days: null, err: '' };
    this.news = { window: 'day', sector: '', shown: 40, items: null, at: 0 };
  }
  getViewType() { return TV_VIEW_TYPE; }
  getDisplayText() { return 'TrueVision'; }
  getIcon() { return 'crosshair'; }

  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    this.render();
    this.load();
  }
  ready() { return !!(this.plugin.settings.tvUrl && this.plugin.settings.tvKey); }
  async load() {
    const t = this.ticker;
    if (t === 'news') return this.loadNews(true);
    if (this.loading || !this.ready()) return;
    this.loading = t;
    this.paintRefresh(); // only the button says "Loading…": the page is not drawn again for it
    try {
      this.books[t] = await this.plugin.loadTvBook(t);
      delete this.errors[t];
    } catch (e) {
      this.errors[t] = e.message;
    }
    this.loading = '';
    this.paintRefresh();
    // the book arrived: only what sits under the tab bar is drawn again, in place (the header and the bar stay, no entrance replays, the scroll holds)
    if (this.contentEl.isConnected && this.ticker === t && this.bar && this.bar.isConnected) softRender(this, () => this.renderBody());
  }
  /** The Refresh button's label and state, set in place. */
  paintRefresh() {
    const b = this.refreshBtn;
    if (!b) return;
    const busy = this.ticker === 'news' ? this.news.loading : !!this.loading;
    const text = tx(busy ? 'Loading…' : 'Refresh');
    const label = b.querySelector ? b.querySelector('.vk-btn-label') : null;
    if (label && label.textContent !== text) label.setText(text);
    if (b.getAttribute && b.getAttribute('aria-label') !== text) b.setAttribute('aria-label', text);
    b.disabled = busy;
  }

  render() {
    const root = this.contentEl;
    root.empty();
    this.bar = null;
    this.refreshBtn = null;
    root.addClass('tvj-dashboard');
    this.plugin.renderNav(root.createDiv({ cls: 'tvj-head' }), TV_VIEW_TYPE);
    // its own title in the page, which scrolls away: the one in the sticky bar lay over the levels
    if (isLiquid()) {
      root.addClass('tvj-lq-page');
      root.addClass('tvj-tv-page'); // no heading of its own: the top wordmark reads "true VISION" here (styles.css)
      lqPageHead(root, '', new Date().toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }));
    }
    const bar = root.createDiv({ cls: 'vk-tabbar' });
    vkTabs(bar, [...Object.keys(TV_FUTURES).map((t) => [t, t]), ['news', tx('News')]], this.ticker, (t) => {
      this.ticker = t;
      this.render();
      if (t === 'news') this.loadNews();
      else if (!this.books[t]) this.load();
    });
    this.bar = bar;
    this.refreshBtn = vkButton(bar, tx(this.loading ? 'Loading…' : 'Refresh'), () => this.load(), { kind: 'secondary', icon: 'refresh-cw' });
    this.paintRefresh();
    this.renderBody();
  }

  /** Headlines: the kept ones at once, fetched again when older than 15 minutes (or on Refresh). */
  async loadNews(force) {
    if (this.news.loading) return; // its own flag: a book still loading does not hold the headlines back
    this.news.loading = true;
    this.paintRefresh();
    try {
      const got = await this.plugin.loadNews(!!force);
      Object.assign(this.news, got);
      delete this.errors.news;
    } catch (e) {
      this.errors.news = e.message;
    }
    this.news.loading = false;
    this.paintRefresh();
    if (this.contentEl.isConnected && this.ticker === 'news' && this.bar && this.bar.isConnected) softRender(this, () => this.renderBody());
  }

  /** The News screen: the lean by window, the calendar, the sectors and the headlines. */
  newsBody(root) {
    const st = this.news, box = root.createDiv({ cls: 'vk-news' });
    if (this.errors.news) box.createEl('p', { cls: 'tvj-muted', text: this.errors.news });
    if (!st.items) { box.createEl('p', { cls: 'tvj-muted', text: tx('Getting the headlines…') }); this.plugin.renderCalendarCard(box); return; }
    const book = newsBook(st.items, st.window);
    const redraw = () => softRender(this, () => this.renderBody());
    const word = { long: 'Lean long', short: 'Lean short', balanced: 'Balanced', none: 'Too few' };
    const lean = vkCard(box, { label: tx('Headline lean') });
    const spans = [['day', '24 hours'], ['week', '7 days'], ['month', '30 days']];
    const tiles = lean.createDiv({ cls: 'vk-news-leans' });
    for (const [key, label] of spans) {
      const l = book.leans[key];
      const b = vkToggle(tiles, '', st.window === key, () => { st.window = key; st.shown = 40; redraw(); }, { cls: `vk-news-lean is-${l.side}` });
      b.createSpan({ cls: 'vk-news-span', text: tx(label) });
      b.createSpan({ cls: 'vk-news-side', text: tx(word[l.side]) });
      this.newsBar(b, l);
      b.createSpan({ cls: 'vk-news-count', text: tx(`${l.up} up · ${l.down} down · ${l.total} headlines`) });
    }
    lean.createDiv({ cls: 'vk-note', text: tx('Counted from words in headlines, heavier for high impact. It is not a forecast and has not been tested against price.') });
    this.plugin.renderCalendarCard(box);
    const sec = vkCard(box, { label: tx('By sector') });
    for (const s of book.sectors) {
      const row = vkToggle(sec, '', st.sector === s.name, () => { st.sector = st.sector === s.name ? '' : s.name; st.shown = 40; redraw(); }, { cls: `vk-news-sector is-${s.side}` });
      row.createSpan({ cls: 'vk-news-name', text: tx(s.name) });
      this.newsBar(row, s);
      row.createSpan({ cls: 'vk-news-count', text: `${tx(word[s.side])} · ${s.total}` });
    }
    const list = st.sector ? book.list.filter((n) => n.sectors.includes(st.sector)) : book.list;
    const feed = vkCard(box, { label: st.sector ? `${tx('Headlines')} · ${tx(st.sector)}` : tx('Headlines') });
    const ago = (at) => { const m = Math.max(0, Math.round((Date.now() - at) / 60000)); return m < 60 ? `${m}m` : m < 1440 ? `${Math.round(m / 60)}h` : `${Math.round(m / 1440)}d`; };
    for (const n of list.slice(0, st.shown)) {
      const row = feed.createDiv({ cls: 'vk-news-item' });
      row.createSpan({ cls: `vk-news-dir is-${n.dir > 0 ? 'up' : n.dir < 0 ? 'down' : 'flat'}`, text: n.dir > 0 ? '▲' : n.dir < 0 ? '▼' : '·', attr: { 'aria-label': tx(n.dir > 0 ? 'Up' : n.dir < 0 ? 'Down' : 'No direction') } });
      const main = row.createDiv({ cls: 'vk-news-main' });
      main.createEl('a', { cls: 'vk-news-title', text: n.title, href: n.link, attr: { target: '_blank', rel: 'noopener' } });
      const meta = main.createDiv({ cls: 'vk-news-meta' });
      meta.createSpan({ text: `${n.source} · ${ago(n.at)}` });
      vkChip(meta, tx(n.impact), n.impact === 'High' ? 'accent' : '');
      for (const s of n.sectors) vkChip(meta, tx(s), '');
      if (n.words.length) meta.createSpan({ cls: 'vk-news-words', text: n.words.map(([w, sign]) => `${sign > 0 ? '+' : '−'} ${w}`).join(', ') });
    }
    if (!list.length) feed.createEl('p', { cls: 'tvj-muted', text: tx('No headlines here yet.') });
    if (list.length > st.shown) vkButton(feed, tx('Show more'), () => { st.shown += 40; redraw(); }, { kind: 'secondary' });
    box.createDiv({ cls: 'vk-note', text: tx(`Bloomberg, CNBC, MarketWatch, BBC, the Federal Reserve, Reuters and others through Google News. Fetched ${new Date(st.at).toTimeString().slice(0, 5)}.`) });
  }

  /** A lean as a bar from the middle: left is short, right is long. */
  newsBar(parent, l) {
    const bar = parent.createSpan({ cls: 'vk-news-bar' });
    const fill = bar.createSpan({ cls: 'vk-news-fill' });
    const v = l.score || 0;
    fill.style.transform = `scaleX(${v})`; // from the middle: a short one mirrors to the left
  }

  /** Everything under the tab bar (the book's tiles and level tables), appended after the bar. */
  renderBody() {
    const root = this.contentEl, bar = this.bar;
    if (!bar) return;
    while (bar.nextSibling) root.removeChild(bar.nextSibling);
    if (this.ticker === 'news') return this.newsBody(root);
    if (!this.ready()) {
      root.createDiv({ cls: 'tvj-card tvj-empty' }).createEl('p', { cls: 'tvj-muted', text: 'Add the TrueVision server and key in Settings.' });
      return;
    }
    const b = this.books[this.ticker], err = this.errors[this.ticker];
    if (err) root.createEl('p', { cls: 'tvj-muted', text: err });
    if (!b) return;
    if (isLiquid() && b.opt) return this.renderOpt(root, b);
    const fut = b.future || '';
    const onFut = (x) => (b.ratio && x != null ? futTick(fut, x * b.ratio) : null);

    // the book at a glance: spot, the dealers' net gamma, the expected move and IV
    const liquid = isLiquid();
    const tiles = root.createDiv({ cls: liquid ? 'vk-stats vk-stats--4' : 'tvj-tiles' });
    const tile = (label, value, sub, cls) => {
      if (liquid) {
        const body = vkCard(tiles, { label: tx(label), cls: 'vk-stat-card' });
        const [v, u] = vkUnitSplit(value);
        vkFigure(body, v, sub || '', { size: 'l', unit: u, numTone: cls === 'tvj-pos' ? 'gain' : cls === 'tvj-neg' ? 'lose' : '' });
        return;
      }
      const el = tiles.createDiv({ cls: 'tvj-tile' });
      el.createDiv({ cls: 'tvj-tile-label', text: label });
      fitValue(el.createDiv({ cls: `tvj-tile-value ${cls || ''}`, text: value }));
      if (sub) el.createDiv({ cls: 'tvj-muted', text: sub });
    };
    tile('Spot', b.ratio ? onFut(b.spot).toFixed(2) : String(b.spot), b.ratio ? `${b.ticker} ${b.spot}` : '');
    if (b.net != null) tile(b.book === 'ALL' ? 'Net GEX' : 'Net GEX 0DTE', `${b.net >= 0 ? '+' : ''}${b.net}`, b.net >= 0 ? 'dealers long: dampen' : 'dealers short: amplify', b.net >= 0 ? 'tvj-pos' : 'tvj-neg');
    if (b.em) tile('Expected move', `±${b.ratio ? (b.em * b.ratio).toFixed(0) : b.em}`, b.ratio ? `${onFut(b.spot - b.em).toFixed(0)} – ${onFut(b.spot + b.em).toFixed(0)}` : `${(b.spot - b.em).toFixed(2)} – ${(b.spot + b.em).toFixed(2)}`);
    if (b.iv) tile('IV', `${b.iv}%`);

    const stamp = `${b.book} · ${b.date} ${b.time} ET${b.ratio ? '' : ` · ${tx(`No ${fut} price for that minute: levels on ${b.ticker} only.`)}`}`;
    let levels;
    if (liquid) {
      levels = vkCard(root, { label: tx('Levels'), cls: 'vk-levels' });
      levels.createDiv({ cls: 'vk-note', text: stamp });
    } else {
      levels = root.createDiv({ cls: 'tvj-card' });
      const head = levels.createDiv({ cls: 'tvj-card-head' });
      head.createDiv({ cls: 'tvj-card-title', text: 'Levels' });
      head.createDiv({ cls: 'tvj-muted', text: stamp });
    }
    this.levelTable(levels, b, b.levels);

    this.planCard(root, b);
  }

  /** The plan TrueVision sent that morning, when it was loaded into the day note. */
  planCard(root, b) {
    const liquid = isLiquid();
    const plan = this.plugin.dayTvPlan(b.date, 'all');
    if (plan && plan.ticker === b.ticker) {
      const sent = plan.sent ? `${tx('sent')} ${String(plan.sent).slice(11, 16)} ET` : '';
      let box;
      if (liquid) {
        box = vkCard(root, { label: tx('Trade plan levels'), chip: sent ? { text: sent } : undefined, cls: 'vk-levels' });
      } else {
        box = root.createDiv({ cls: 'tvj-card' });
        const h = box.createDiv({ cls: 'tvj-card-head' });
        h.createDiv({ cls: 'tvj-card-title', text: 'Trade plan levels' });
        if (sent) h.createDiv({ cls: 'tvj-muted', text: sent });
      }
      this.levelTable(box, { ...plan, spot: b.spot }, plan.levels);
    }
  }

  // ---------- Option API books (keys that start with tvopt_): the brief first, then the whole book one part at a time ----------

  /** The section tabs, then the part of the book chosen: Brief, Levels, Exposure, Dealer hedging, Volatility, Replay. */
  renderOpt(root, b) {
    const parts = [['brief', tx('Brief')], ['levels', tx('Levels')], ['exposure', tx('Exposure')], ['hedging', tx('Dealer hedging')], ['volatility', tx('Volatility')], ['replay', tx('Replay')]];
    if (!parts.some(([k]) => k === this.section)) this.section = 'brief';
    vkTabs(root.createDiv({ cls: 'vk-tvo-parts' }), parts, this.section, (k) => { this.section = k; this.stopReplay(); softRender(this, () => this.renderBody()); }, { cls: 'vk-tvo-tabs' });
    const r = b.ratio, fut = b.future || '';
    const ctx = {
      r, fut, onF: (x) => (r && x !== null && x !== undefined ? futTick(fut, x * r) : x),
      price: (x) => (x === null || x === undefined ? '—' : r ? futTick(fut, x * r).toFixed(2) : String(x)),
      pts: (x) => (x === null || x === undefined ? '—' : r ? (x * r).toFixed(0) : String(Math.round(x * 100) / 100)),
    };
    const stamp = `${b.ticker} · ${b.date} ${b.time} ET${r ? ` · ${fut} = ${b.ticker} × ${r}` : ` · ${tx(`No ${fut} price for that minute: levels on ${b.ticker} only.`)}`}`;
    const body = root.createDiv({ cls: `vk-tvo vk-tvo--${this.section}` });
    ({ brief: () => this.optBrief(body, b, ctx), levels: () => this.optLevels(body, b, stamp), exposure: () => this.optExposure(body, b, ctx),
      hedging: () => this.optHedging(body, b, ctx), volatility: () => this.optVolatility(body, b, ctx), replay: () => this.optReplay(body, b) })[this.section]();
    if (this.section !== 'replay' && this.section !== 'levels') body.createDiv({ cls: 'vk-note vk-tvo-stamp', text: stamp });
  }

  /** A closed "Numbers" disclosure holding a part's raw tables; returns the box to fill. */
  numbers(parent) {
    const det = parent.createEl('details', { cls: 'vk-tvb-numbers' });
    det.createEl('summary', { text: tx('Numbers') });
    return det.createDiv({ cls: 'vk-tvo-sheet' });
  }

  /** Dealer-force rows: a label, a diverging dot gauge and the figure, for GEX, DEX, Vanna and Charm (totals in $M). */
  forceGauges(parent, t, neg) {
    const box = parent.createDiv({ cls: 'vk-tvb-force' });
    for (const [label, sub, v] of [['Net GEX', neg ? 'dealers short: amplify' : 'dealers long: dampen', t.gex], ['DEX', 'dealer delta, all expiries', t.dex], ['Vanna', 'delta change per IV point', t.vex], ['Charm', 'delta change per day', t.cex]]) {
      const row = box.createDiv({ cls: 'vk-tvb-frow' });
      const name = row.createDiv({ cls: 'vk-tvb-fname' });
      vkLabel(name, tx(label));
      name.createSpan({ cls: 'vk-tvb-fsub', text: tx(sub) });
      tvGauge(row, tvGaugeFrac(v), 5, `${tx(label)} ${tvMoney(v)}`);
      row.createSpan({ cls: `vk-tvb-fval ${v > 0 ? 'is-up' : v < 0 ? 'is-down' : ''}`, text: tvMoney(v) });
    }
  }

  /** The brief: what kind of day the book describes, the pivot and targets, the price map, the dealers' force and volatility. */
  optBrief(root, b, c) {
    const br = tvBrief(b), d = b.opt;
    if (!br) { root.createEl('p', { cls: 'tvj-muted', text: tx('TrueVision has nothing for this yet.') }); return; }
    const since = tvSinceOpen(d.vol, d.open), leaf = tvLeaf(br, since);
    const hero = vkCard(root, { label: tx('Brief'), cls: 'vk-tvb-hero' });
    hero.createEl('h2', { cls: 'vk-tvb-headline', text: br.headline });
    const chips = hero.createDiv({ cls: 'vk-tvb-chips' });
    vkChip(chips, tx(br.regime.kind === 'short' ? 'Short gamma' : br.regime.kind === 'long' ? 'Long gamma' : 'Zero gamma'), br.regime.kind === 'short' ? 'lose' : br.regime.kind === 'long' ? 'gain' : '');
    vkChip(chips, tx(br.narrative.kind === 'wide' ? 'Wide session' : br.narrative.kind === 'narrow' ? 'Narrow session' : 'Mixed session'));

    const call = hero.createDiv({ cls: 'vk-tvb-leaf' });
    call.createDiv({ cls: 'vk-tvb-leaf-title', text: tx(leaf.title) });
    call.createDiv({ text: tx(leaf.why) });
    call.createDiv({ cls: 'vk-note', text: tx(leaf.wrong) });
    if (b.time >= '09:30' && b.time < '10:00') call.createDiv({ cls: 'vk-note', text: tx('Before 10:00 the read is mostly noise. Look again at 10:30.') });
    if (b.time >= '14:00' && b.time < '15:45') call.createDiv({ cls: 'vk-note', text: tx('After 14:00 charm (time decay) starts to move dealer hedging.') });

    const rows = hero.createDiv({ cls: 'vk-tvb-evidence' });
    const row = (label, text, tag, extra) => {
      const el = rows.createDiv({ cls: 'vk-tvb-ev' });
      vkLabel(el, tx(label));
      const mid = el.createDiv();
      mid.createDiv({ text });
      if (extra) mid.createDiv({ cls: 'vk-note vk-tvb-fig', text: extra });
      el.createSpan({ cls: 'vk-tvb-tag', text: tx(tag) });
    };
    row('Range', br.narrative.why.join(' · ') || tx('Nothing says wide or narrow.'), 'Part tested');
    row('Gamma', br.regime.why.join(' · ') || tx('No gamma reading.'), 'Tested');
    const sign = (x) => `${x > 0 ? '+' : ''}${x}`;
    row('Since open', since ? tx(since.note) : tx(b.time < '09:40' ? 'Compared with 09:35 once the session is under way.' : 'No opening volatility to compare with.'), 'Untested',
      since ? `${tx('Price')} ${sign(since.price)}% · ATM IV ${sign(since.atm)} · ${tx('Put side')} ${sign(since.put)} · ${tx('Call side')} ${sign(since.call)} · ${tx('IV points, expiry')} ${since.expiry}${since.ratio !== null ? ` · R ${since.ratio}: ${tx(since.ratio > 2.5 ? 'real fear' : since.ratio >= 1.5 ? 'a normal fall' : since.ratio >= 0.5 ? 'a mechanical fall' : 'calm')}` : ''}` : '');
    hero.createDiv({ cls: 'vk-note', text: tx('This is the decision tree from the lessons: a way to think, not a tested edge. Tested means checked on 500 sessions: the gamma readings are, the IV percentile and term are not.') });
    hero.createDiv({ cls: 'vk-note', text: tx('Not in the Option API, so not shown: premium flow, net delta. No VIX: volatility is read from the IV term and smile.') });

    const card = vkCard(root, { label: tx('Pivot and targets'), chip: { text: br.unit }, cls: 'vk-tvb-targets' });
    const prices = card.createDiv({ cls: 'vk-tvb-prices' });
    for (const [label, list] of [['Targets below', br.down], ['Pivot', br.pivot === null ? [] : [br.pivot]], ['Targets above', br.up]]) {
      const cell = prices.createDiv({ cls: 'vk-tvb-price' });
      vkLabel(cell, tx(label));
      if (!list.length) cell.createSpan({ cls: 'vk-tvb-pnum', text: '—' });
      for (const x of list) {
        const item = cell.createDiv({ cls: 'vk-tvb-target' });
        item.createSpan({ cls: 'vk-tvb-pnum', text: tvPx(x.price) });
        item.createSpan({ cls: 'vk-tvb-tname', text: x.name });
        item.createSpan({ cls: 'vk-note', text: x.why });
      }
    }

    const map = vkCard(root, { label: tx('Price map'), chip: { text: br.unit }, cls: 'vk-tvb-mapcard' });
    tvPriceMap(map, br);
    if (br.em && br.em.low != null) map.createDiv({ cls: 'vk-note', text: bt('Shaded: the expected move, ±{a} points (about 1σ).', { a: br.emPts }) });

    if (d.drift) this.driftCard(root, b, d.drift);
  }

  /** Net drift as TrueVision draws it: the future's price over the call and put premium added up since the session began. */
  driftCard(root, b, dr) {
    const card = vkCard(root, { label: tx('Net drift'), cls: 'vk-tvo-chart' });
    const hm = (s) => new Date(s * 1000).toLocaleTimeString('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit' });
    const money = (v) => `${v < 0 ? '−' : ''}$${Math.abs(v)}M`;
    const last = (s) => s[s.length - 1][1], call = last(dr.call), put = last(dr.put);
    card.createDiv({ cls: 'vk-note', text: bt('Calls {a} · puts {b} · calls less puts {c} · {d} New York', { a: money(call), b: money(put), c: money(Math.round((call - put) * 10) / 10), d: hm(dr.call[dr.call.length - 1][0]) }) });
    const domain = [dr.call[0][0], dr.call[dr.call.length - 1][0]]; // both panels on the same hours
    if (dr.price && dr.price.length > 1) this.lineChart(card, [{ name: b.future || b.ticker, cls: 'is-atm', pts: dr.price }], { domain, x: hm, y: (v) => Math.round(v).toLocaleString('en-US') });
    this.lineChart(card, [{ name: tx('Net call premium'), cls: 'is-call', pts: dr.call }, { name: tx('Net put premium'), cls: 'is-put', pts: dr.put }], { domain, x: hm, y: money });
    card.createDiv({ cls: 'vk-note', text: tx('Premium bought less premium sold at market, added up through the session. Lines pulling apart show a stronger lean; price going the other way is a warning, not a signal.') });
  }

  /** The smiles of every expiry as one surface: strike across, expiry going back, IV up. Drag to turn it. */
  surfaceCard(root, b, grid, c) {
    const card = vkCard(root, { label: tx('Volatility surface'), cls: 'vk-tvo-chart vk-tvb-surf' });
    const split = card.createDiv({ cls: 'vk-tvb-surfsplit' });
    const canvas = split.createDiv().createEl('canvas', { attr: { role: 'img', tabindex: '0', 'aria-label': tx('Volatility surface') } });
    this.surfaceRead(split, b, c);
    const all = grid.rows.flatMap((r) => r.iv).filter((v) => v !== null).sort((a, z) => a - z);
    // the same day's far wings run many times higher than the rest: heights stop at the 97th percentile
    const lo = all[0], hi = all[Math.floor((all.length - 1) * 0.97)] || lo + 1;
    const nk = grid.strikes.length, ne = grid.rows.length;
    let turn = this.surfTurn === undefined ? -0.6 : this.surfTurn, from = null;
    const draw = () => {
      const W = canvas.clientWidth, H = canvas.clientHeight, dpr = window.devicePixelRatio || 1;
      if (!W || !H) return;
      canvas.width = W * dpr; canvas.height = H * dpr;
      const g = canvas.getContext('2d');
      g.scale(dpr, dpr);
      const ink = getComputedStyle(canvas).color, cos = Math.cos(turn), sin = Math.sin(turn), size = Math.min(W / 2.9, H / 1.7);
      // x: strike, z: expiry (nearest in front), y: IV, each about -1..1; turned about the upright axis, seen from above
      const at = (x, z, y) => {
        const u = x * cos - z * sin, v = x * sin + z * cos;
        return { x: W / 2 + u * size, y: H * 0.56 + v * size * 0.42 - y * size * 0.95, depth: v };
      };
      const pt = (i, j) => (grid.rows[j].iv[i] === null ? null
        : at((i / (nk - 1)) * 2 - 1, 1 - (j / (ne - 1)) * 2, (Math.min(grid.rows[j].iv[i], hi) - lo) / (hi - lo || 1) - 0.35));
      const quads = [];
      for (let j = 0; j + 1 < ne; j++) for (let i = 0; i + 1 < nk; i++) {
        const q = [pt(i, j), pt(i + 1, j), pt(i + 1, j + 1), pt(i, j + 1)];
        if (q.every(Boolean)) quads.push({ q, depth: q.reduce((s, p) => s + p.depth, 0), h: (Math.min(grid.rows[j].iv[i], hi) - lo) / (hi - lo || 1) });
      }
      const back = card.closest('.vk-card') || card, bg = getComputedStyle(back).getPropertyValue('--tvj-bg').trim() || '#000';
      for (const { q, h } of quads.sort((m, n) => m.depth - n.depth)) {
        g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath();
        g.globalAlpha = 1; g.fillStyle = bg; g.fill();
        g.globalAlpha = 0.06 + 0.5 * h; g.fillStyle = ink; g.fill();
        g.globalAlpha = 0.35; g.strokeStyle = ink; g.lineWidth = 0.6; g.stroke();
      }
      g.globalAlpha = 0.75; g.fillStyle = ink; g.font = '11px "Geist Mono", monospace'; g.textAlign = 'center';
      const label = (text, x, z) => { const p = at(x, z, -0.55); g.fillText(text, Math.max(28, Math.min(W - 28, p.x)), Math.max(12, Math.min(H - 4, p.y))); };
      label(c.price(grid.strikes[0]), -1, 1.15); label(c.price(grid.strikes[nk - 1]), 1, 1.15);
      label(`${grid.rows[0].dte}${tx('d')}`, 1.18, 1); label(`${grid.rows[ne - 1].dte}${tx('d')}`, 1.18, -1);
    };
    const set = (v) => { turn = Math.max(-1.4, Math.min(1.4, v)); this.surfTurn = turn; draw(); };
    canvas.addEventListener('pointerdown', (e) => { from = { x: e.clientX, turn }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (from) set(from.turn + (e.clientX - from.x) / 180); });
    canvas.addEventListener('pointerup', () => { from = null; });
    canvas.addEventListener('pointercancel', () => { from = null; });
    canvas.addEventListener('keydown', (e) => { const step = { ArrowLeft: -0.15, ArrowRight: 0.15 }[e.key]; if (step) { e.preventDefault(); set(turn + step); } });
    new ResizeObserver(draw).observe(canvas);
    card.createDiv({ cls: 'vk-note', text: bt('Strike across, days to expiry going back, IV upward ({a}% to {b}%; higher wings are cut). Drag to turn.', { a: Math.round(lo), b: Math.round(hi) }) });
  }

  /** Beside the surface: what it is pricing, in three sentences, then the move and range by expiry. */
  surfaceRead(parent, b, c) {
    const d = b.opt, r = tvSurfaceRead(d.term, d.vol && d.vol.spot);
    if (!r) return;
    const side = parent.createDiv({ cls: 'vk-tvb-surfread' });
    const part = (label, text) => { const el = side.createDiv(); vkLabel(el, tx(label)); el.createDiv({ text }); };
    part('Expect', r.day.pts === null ? bt('About ±{p}% in a day.', { p: r.day.pct }) : bt('About ±{n} points ({p}%) in a day.', { n: c.pts(r.day.pts), p: r.day.pct }));
    if (r.shape) part('Across expiries', bt({
      front: 'The near expiry is {g} points above the month: movement is priced now. Expect wider swings.',
      back: 'The near expiry is {g} points under the month: calm is priced for now, more later.',
      flat: 'Near and month are level: nothing special is priced into the next expiry.',
    }[r.shape], { g: Math.abs(r.gap) }));
    if (r.lean) part('Skew', bt({
      puts: 'Puts are {s} points over calls: heavy demand for downside cover. A fall would likely be fast.',
      calls: 'Calls are about as dear as puts ({s}): upside is being chased. Do not count on a slow grind.',
      normal: 'Puts are {s} points over calls: the usual lean, no side is in a hurry.',
    }[r.lean], { s: r.skew }));
    const list = side.createDiv({ cls: 'vk-tvb-surfexp' });
    vkLabel(list, tx('By expiry'));
    for (const e of r.expiries) {
      const row = list.createDiv();
      row.createSpan({ text: `${e.expiry.slice(5)} · ${e.dte}${tx('d')}` });
      row.createSpan({ text: e.em === null ? `${e.iv}%` : `±${c.pts(e.em)}` });
      row.createSpan({ cls: 'vk-note', text: e.low === null || e.high === null ? '' : `${c.price(e.low)} – ${c.price(e.high)}` });
    }
    side.createDiv({ cls: 'vk-note', text: tx('What options are pricing, not a forecast of direction.') });
  }

  /** IV rank on a track (with the percentile as a tick), the term's shape and skew, and constant-maturity IV as five dots. */
  volStrip(parent, d) {
    if (d.ivRank) {
      const row = parent.createDiv({ cls: 'vk-tvb-vrow' });
      const name = row.createDiv({ cls: 'vk-tvb-fname' });
      vkLabel(name, tx('IV rank'));
      name.createSpan({ cls: 'vk-tvb-fsub', text: `${tx('percentile')} ${d.ivRank.pct} · IV30 ${d.ivRank.iv30}%` });
      tvTrack(row, d.ivRank.rank, d.ivRank.pct, `${tx('IV rank')} ${d.ivRank.rank}, ${tx('percentile')} ${d.ivRank.pct}`);
      row.createSpan({ cls: 'vk-tvb-fval', text: String(d.ivRank.rank) });
    }
    const chips = parent.createDiv({ cls: 'vk-tvb-chips' });
    if (d.shape) vkChip(chips, `${tx('Term structure')}: ${tx(d.shape)}`, d.shape === 'inverted' ? 'lose' : '');
    if (d.skew30 !== null && d.skew30 !== undefined) vkChip(chips, `25Δ skew ${d.skew30}`);
    if (d.cm.length > 1) this.cmChart(parent, d.cm);
  }

  /** Constant-maturity IV: one dot per horizon (7d, 14d, …), joined by a line, the figure above and the horizon below. */
  cmChart(parent, cm) {
    const ivs = cm.map((p) => p[1]), lo = Math.min(...ivs), hi = Math.max(...ivs);
    tvChart(parent, 92, `IV: ${cm.map(([days, iv]) => `${days}${tx('d')} ${iv}%`).join(', ')}`, (svg, W) => {
      const X = (i) => 28 + (i / (cm.length - 1)) * (W - 56), Y = (v) => 34 + (1 - (v - lo) / (hi - lo || 1)) * 22;
      svgEl(svg, 'path', { d: cm.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(''), class: 'vk-tvb-cmline' });
      cm.forEach(([days, iv], i) => {
        svgEl(svg, 'circle', { cx: X(i), cy: Y(iv), r: 4, class: 'vk-tvb-cmdot' });
        tvText(svg, X(i), Y(iv) - 11, `${iv}%`, 'vk-tvb-cmval', 'middle');
        tvText(svg, X(i), 84, `${days}${tx('d')}`, 'vk-tvb-axis', 'middle');
      });
    }, 'vk-tvb-cm');
  }

  /** The ladder of every level (TrueVision's and the Hau gamma levels), then the morning plan's. */
  optLevels(root, b, stamp) {
    const box = vkCard(root, { label: tx('Levels'), cls: 'vk-levels' });
    box.createDiv({ cls: 'vk-note', text: stamp });
    this.levelTable(box, b, b.levels);
    this.planCard(root, b);
  }

  /** Exposure by strike: puts to the left, calls to the right (or the net on its side), price on the future. */
  optExposure(root, b, c) {
    const d = b.opt;
    const scopes = [['all', tx('All expiries')], ['0dte', '0DTE']].filter(([k]) => d.exposure[k]);
    if (!scopes.length) { root.createEl('p', { cls: 'tvj-muted', text: tx('TrueVision has nothing for this yet.') }); return; }
    if (!d.exposure[this.expScope]) this.expScope = scopes[0][0];
    const exp = d.exposure[this.expScope];
    const metrics = [['gex', 'GEX'], ['dex', 'DEX'], ['vex', tx('Vanna')], ['cex', tx('Charm')]].filter(([k]) => Array.isArray(exp[k]));
    if (!metrics.some(([k]) => k === this.expMetric)) this.expMetric = metrics[0][0];
    const bar = root.createDiv({ cls: 'vk-tvo-controls' });
    const again = () => softRender(this, () => this.renderBody());
    vkTabs(bar, scopes, this.expScope, (k) => { this.expScope = k; again(); });
    vkTabs(bar, metrics, this.expMetric, (k) => { this.expMetric = k; again(); });
    const marks = new Map();
    for (const l of b.levels) { const k = Math.round(l.etf * 100) / 100; if (!marks.has(k)) marks.set(k, []); marks.get(k).push(l); }
    const card = vkCard(root, { label: `${this.expScope === 'all' ? tx('All expiries') : '0DTE'} · ${metrics.find(([k]) => k === this.expMetric)[1]} ${tx('by strike')} · $M`, cls: 'vk-tvo-chart' });
    this.exposureChart(card, exp, this.expMetric, b.spot, c, marks);
  }

  /** The strike profile and, under it, one line that reads it. */
  exposureChart(parent, exp, metric, spot, c, marks) {
    if (!tvProfile(parent, exp, metric, spot, c, marks)) return;
    const line = tvProfileReading(exp, metric, spot, c);
    if (line) parent.createDiv({ cls: 'vk-note', text: line });
  }

  /** What dealers must trade if price moves (a diverging dot chart), charm into the close, the front expiry; the raw tables sit under Numbers. */
  optHedging(root, b, c) {
    const d = b.opt, mult = TV_MULT[c.fut];
    this.forceGauges(vkCard(root, { label: tx('Dealer force'), cls: 'vk-tvb-forcecard' }), b.opt.totals, b.opt.regime.sign === 'negative');
    const tone = (x) => (x > 0 ? 'gain' : x < 0 ? 'lose' : '');
    const near = (t) => d.hedge.reduce((a, h) => (Math.abs(h.move - t) < Math.abs(a.move - t) ? h : a), d.hedge[0]);
    const abs = (m) => tvMoney(m).replace(/^[+−]/, '');
    if (d.hedge.length) {
      const dn = near(-1), up = near(1), most = Math.max(...d.hedge.map((h) => Math.abs(h.usd))) || 1;
      const card = vkCard(root, { label: tx('If price moves'), cls: 'vk-tvb-hedgecard' });
      card.createDiv({ cls: 'vk-note', text: bt('If price drops {a}%, dealers {b} about {c}. If it rises {d}%, they {e} about {f}.', { a: Math.abs(dn.move), b: tx(dn.usd > 0 ? 'buy' : 'sell'), c: abs(dn.usd), d: up.move, e: tx(up.usd > 0 ? 'buy' : 'sell'), f: abs(up.usd) }) });
      const key = card.createDiv({ cls: 'vk-tvb-hkey' });
      key.createSpan({ cls: 'is-down', text: tx('sell') });
      key.createSpan({ cls: 'is-up', text: tx('buy') });
      const box = card.createDiv({ cls: 'vk-tvb-hedge' });
      for (const h of d.hedge) {
        const row = box.createDiv({ cls: 'vk-tvb-hrow' });
        row.createSpan({ cls: `vk-tvb-hmove ${h.move > 0 ? 'is-up' : h.move < 0 ? 'is-down' : ''}`, text: `${h.move > 0 ? '+' : h.move < 0 ? '−' : ''}${Math.abs(h.move)}%` });
        row.createSpan({ cls: 'vk-tvb-hpx', text: c.price(h.spot) });
        tvGauge(row, h.usd / most, 6, `${h.move}%: ${tx(h.usd > 0 ? 'buy' : 'sell')} ${tvMoney(h.usd)}`);
        row.createSpan({ cls: `vk-tvb-fval ${h.usd > 0 ? 'is-up' : h.usd < 0 ? 'is-down' : ''}`, text: tvMoney(h.usd) });
      }
    }
    const f = d.front, chips = root.createDiv({ cls: 'vk-tvb-chips' });
    if (f.magnet) vkChip(chips, `${tx('Magnet')} ${c.price(f.magnet)}`);
    if (f.pin !== null && f.pin !== undefined) vkChip(chips, `${tx('Pin score')} ${f.pin}`);
    if (f.settle !== null && f.settle !== undefined) vkChip(chips, `${tx('Minutes to settle')} ${f.settle}`);
    if (d.charm) {
      const card = vkCard(root, { label: tx('Charm to the close'), cls: 'vk-tvb-forcecard' });
      const row = card.createDiv({ cls: 'vk-tvb-frow' });
      const name = row.createDiv({ cls: 'vk-tvb-fname' });
      vkLabel(name, tx('Hedge from time decay'));
      name.createSpan({ cls: 'vk-tvb-fsub', text: `${tx('Minutes left')} ${d.charm.minutes ?? '—'}` });
      tvGauge(row, tvGaugeFrac(d.charm.usd), 5, `${tx('Charm')} ${tvMoney(d.charm.usd)}`);
      row.createSpan({ cls: `vk-tvb-fval ${d.charm.usd > 0 ? 'is-up' : d.charm.usd < 0 ? 'is-down' : ''}`, text: tvMoney(d.charm.usd) });
    }
    const nums = this.numbers(root);
    if (d.hedge.length) {
      const cols = [tx('Move'), `>${c.r ? c.fut : b.ticker}`, tx('Dealers'), `>${tx('Shares')}`, '>$', ...(mult && c.r ? [`>${c.fut} ${tx('contracts')}`] : [])];
      vkTable(nums.createDiv({ cls: 'vk-tvo-scroll' }), cols, d.hedge.map((h) => [
        { text: `${h.move > 0 ? '+' : ''}${h.move}%`, tone: tone(h.move) }, c.price(h.spot), tx(h.usd > 0 ? 'buy' : 'sell'),
        `${h.shares > 0 ? '+' : ''}${(h.shares / 1e6).toFixed(1)}M`, { text: tvMoney(h.usd), tone: tone(h.usd) },
        ...(mult && c.r ? [{ text: Math.round((h.usd * 1e6) / (h.spot * c.r * mult)).toLocaleString('en-US'), tone: tone(h.usd) }] : [])]));
    }
    const sheet = (label, rows) => { vkListHead(nums, tx(label)); vkRows(nums.createDiv({ cls: 'vk-tvo-sheet' }), rows); };
    if (d.charm) sheet('Charm to the close', [[tx('Minutes left'), String(d.charm.minutes ?? '—')], [tx('Hedge from time decay'), tvMoney(d.charm.usd), '', tone(d.charm.usd)]]);
    sheet('Front expiry', [[tx('Expiry'), `${f.expiry}${f.dte !== null ? ` · ${f.dte} DTE` : ''}`], [tx('Magnet'), `${c.price(f.magnet)} · ${tvMoney(f.magnetGex)}`],
      [tx('Max pain'), c.price(f.maxPain)], [tx('Pin score'), String(f.pin ?? '—')], [tx('Net GEX at the pin'), tvMoney(f.pinGex), '', tone(f.pinGex)],
      [tx('Gross GEX'), tvMoney(f.gross).replace('+', '')], [tx('Share of all GEX'), f.share === null ? '—' : `${(f.share * 100).toFixed(1)}%`],
      [tx('ATM IV'), f.iv === null ? '—' : `${f.iv}%`], [tx('Minutes to settle'), String(f.settle ?? '—')]]);
    if (d.hau) sheet('Hau gamma levels', [[tx('Flip'), c.price(d.hau.flip)], [tx('Short gamma'), c.price(d.hau.short)], [tx('Long gamma'), c.price(d.hau.long)],
      [tx('Net'), tvMoney(d.hau.net), '', tone(d.hau.net)], [tx('Standard'), tvMoney(d.hau.std), '', tone(d.hau.std)]]);
    sheet('Open interest', [[tx('Most call OI'), c.price(d.oi.call)], [tx('Most put OI'), c.price(d.oi.put)], [tx('Most OI'), c.price(d.oi.total)]]);
  }

  /** IV by horizon, IV rank, the term structure (ATM bold, 25Δ thin, a dot per expiry) and the smile; the term table sits under Numbers. */
  optVolatility(root, b, c) {
    const d = b.opt, grid = tvSurfaceGrid(d.vol, d.vol && d.vol.spot);
    if (grid) this.surfaceCard(root, b, grid, c);
    if (d.ivRank || d.cm.length > 1) this.volStrip(vkCard(root, { label: tx('IV by horizon'), cls: 'vk-tvb-volcard' }), d);
    if (d.term.length) {
      const card = vkCard(root, { label: tx('Term structure'), chip: d.shape ? { text: tx(d.shape), tone: d.shape === 'inverted' ? 'lose' : '' } : undefined, cls: 'vk-tvo-chart' });
      this.lineChart(card, [
        { name: tx('25Δ put'), cls: 'is-put is-thin', pts: d.term.filter((t) => t.p25 !== null).map((t) => [t.dte, t.p25]) },
        { name: 'ATM', cls: 'is-atm', dots: true, pts: d.term.map((t) => [t.dte, t.iv]) },
        { name: tx('25Δ call'), cls: 'is-call is-thin', pts: d.term.filter((t) => t.c25 !== null).map((t) => [t.dte, t.c25]) },
      ], { x: (v) => `${Math.round(v)}${tx('d')}`, y: (v) => `${v}%` });
    }
    if (d.smile.length) {
      const card = vkCard(root, { label: tx('Smile'), cls: 'vk-tvo-chart' });
      const near = (rows) => rows.filter(([k]) => !b.spot || Math.abs(k / b.spot - 1) <= 0.06);
      this.lineChart(card, d.smile.map((e, i) => ({ name: `${e.expiry.slice(5)} · ${e.dte}${tx('d')}`, cls: `is-s${i}`, dots: i === 0, pts: near(e.rows) })),
        { x: (v) => c.price(v), y: (v) => `${v}%`, vline: b.spot, vlabel: tx('Spot') });
    }
    if (!d.term.length && !d.smile.length && !d.cm.length) { root.createEl('p', { cls: 'tvj-muted', text: tx('TrueVision has nothing for this yet.') }); return; }
    if (d.term.length) {
      vkTable(this.numbers(root).createDiv({ cls: 'vk-tvo-scroll' }), [tx('Expiry'), '>DTE', '>ATM', `>${tx('25Δ put')}`, `>${tx('25Δ call')}`, `>${tx('Expected move')}`, `>${tx('Range')}`, '>RR', '>BF'],
        d.term.map((t) => [t.expiry, String(t.dte), `${t.iv}%`, t.p25 === null ? '—' : `${t.p25}%`, t.c25 === null ? '—' : `${t.c25}%`, t.em === null ? '—' : `±${c.pts(t.em)}`,
          t.low === null ? '—' : `${c.price(t.low)} – ${c.price(t.high)}`, t.rr === null ? '—' : String(t.rr), t.bf === null ? '—' : String(t.bf)]));
    }
  }

  /** A line chart in SVG, drawn at the box's real width: series [{ name, cls, dots, pts: [[x, y]] }], fmt { x, y } for the axis labels,
   *  an optional vertical line at fmt.vline. A series with `dots` gets a dot per point. A legend names the series. */
  lineChart(parent, series, fmt) {
    const all = series.flatMap((s) => s.pts);
    if (all.length < 2) return;
    const H = 220, L = 44, R = 12, T = 10, B = 26;
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const [x0, x1] = fmt.domain || [Math.min(...xs), Math.max(...xs)], yPad = (Math.max(...ys) - Math.min(...ys)) * 0.08 || 1;
    const y0 = Math.min(...ys) - yPad, y1 = Math.max(...ys) + yPad;
    tvChart(parent, H, series.map((s) => s.name).join(', '), (svg, W) => {
      const X = (v) => L + ((v - x0) / (x1 - x0 || 1)) * (W - L - R), Y = (v) => T + (1 - (v - y0) / (y1 - y0 || 1)) * (H - T - B);
      for (let i = 0; i <= 3; i++) {
        const v = y0 + ((y1 - y0) * i) / 3, y = Y(v);
        svgEl(svg, 'line', { x1: L, x2: W - R, y1: y, y2: y, class: 'vk-tvo-grid' });
        svgEl(svg, 'text', { x: L - 6, y: y + 3.5, class: 'vk-tvo-axis', 'text-anchor': 'end' }).textContent = fmt.y(Math.round(v * 10) / 10);
      }
      const ticks = W < 440 ? 2 : 4;
      for (let i = 0; i <= ticks; i++) {
        const v = x0 + ((x1 - x0) * i) / ticks;
        svgEl(svg, 'text', { x: X(v), y: H - 8, class: 'vk-tvo-axis', 'text-anchor': i === 0 ? 'start' : i === ticks ? 'end' : 'middle' }).textContent = fmt.x(Math.round(v * 100) / 100);
      }
      if (fmt.vline && fmt.vline >= x0 && fmt.vline <= x1) {
        svgEl(svg, 'line', { x1: X(fmt.vline), x2: X(fmt.vline), y1: T, y2: H - B, class: 'vk-tvo-vline' });
        svgEl(svg, 'text', { x: X(fmt.vline) + 4, y: T + 10, class: 'vk-tvo-axis vk-tvo-vlabel' }).textContent = fmt.vlabel || '';
      }
      for (const s of series) {
        if (s.pts.length < 2) continue;
        const pts = [...s.pts].sort((a, b) => a[0] - b[0]);
        svgEl(svg, 'path', { d: pts.map((p, i) => `${i ? 'L' : 'M'}${X(p[0]).toFixed(1)},${Y(p[1]).toFixed(1)}`).join(''), class: `vk-tvo-path ${s.cls}` });
        if (s.dots) for (const p of pts) svgEl(svg, 'circle', { cx: X(p[0]), cy: Y(p[1]), r: 3.5, class: `vk-tvo-pt ${s.cls}` });
      }
    }, 'vk-tvo-line');
    const legend = parent.createDiv({ cls: 'vk-tvo-line vk-tvo-legend' });
    for (const s of series) legend.createSpan({ cls: s.cls, text: s.name });
  }

  /** A past session, frame by frame: pick a day and a step, then slide (or play) through it. */
  optReplay(root, b) {
    const rp = this.replay;
    if (rp.ticker !== b.ticker) Object.assign(rp, { ticker: b.ticker, date: '', data: null, i: 0, days: null, err: '' });
    const bar = root.createDiv({ cls: 'vk-tvo-controls' });
    if (!rp.days) {
      bar.createSpan({ cls: 'tvj-muted', text: tx('Loading…') });
      this.plugin.loadTvHistory(b.ticker).then((days) => { rp.days = days; }, (e) => { rp.days = []; rp.err = e.message; })
        .then(() => { if (this.section === 'replay' && this.contentEl.isConnected) softRender(this, () => this.renderBody()); });
      return;
    }
    if (!rp.days.length) { root.createEl('p', { cls: 'tvj-muted', text: rp.err || tx('TrueVision has nothing for this yet.') }); return; }
    if (!rp.date) rp.date = rp.days[0].date;
    const pick = bar.createEl('select', { cls: 'dropdown vk-tvo-day', attr: { 'aria-label': tx('Day') } });
    for (const d of rp.days) { const o = pick.createEl('option', { text: `${d.date} · ${d.first}–${d.last}`, value: d.date }); if (d.date === rp.date) o.selected = true; }
    pick.value = rp.date;
    pick.addEventListener('change', () => { rp.date = pick.value; });
    vkTabs(bar, [[5, `5 ${tx('min')}`], [15, `15 ${tx('min')}`], [30, `30 ${tx('min')}`]], rp.step, (k) => { rp.step = k; vkTabsSet(steps, k); });
    const steps = bar.lastChild;
    const go = vkButton(bar, tx(rp.loading ? 'Loading…' : 'Load day'), async () => {
      this.stopReplay();
      rp.loading = true; go.disabled = true;
      try { rp.data = await this.plugin.loadTvReplay(b.ticker, rp.date, rp.step); rp.i = 0; rp.err = ''; } catch (e) { rp.data = null; rp.err = e.message; }
      rp.loading = false;
      if (this.section === 'replay' && this.contentEl.isConnected) softRender(this, () => this.renderBody());
    }, { kind: 'secondary', icon: 'history' });
    go.disabled = !!rp.loading;
    if (rp.err) root.createEl('p', { cls: 'tvj-muted', text: rp.err });
    const data = rp.data;
    if (!data || data.ticker !== b.ticker) return;
    const play = root.createDiv({ cls: 'vk-tvo-player' });
    const btn = vkButton(play, tx('Play'), () => (this.replayTimer ? this.stopReplay() : this.playReplay()), { kind: 'secondary', icon: 'play', iconOnly: true });
    const slider = play.createEl('input', { cls: 'vk-tvo-slider', attr: { type: 'range', min: '0', max: String(data.frames.length - 1), step: '1', 'aria-label': tx('Minute') } });
    slider.value = String(rp.i);
    const when = play.createSpan({ cls: 'vk-tvo-when' });
    const frame = root.createDiv({ cls: 'vk-tvo-frame' });
    this.replayUi = { btn, slider, when, frame, data };
    slider.addEventListener('input', () => { rp.i = +slider.value; this.paintFrame(); });
    this.paintFrame();
  }
  /** Draws the replay's current frame in place: the minute, the totals, the walls and the chart. */
  paintFrame() {
    const ui = this.replayUi, rp = this.replay;
    if (!ui || !ui.frame.isConnected) return;
    const data = ui.data, f = tvReplayFrame(data, rp.i);
    if (!f) return;
    const r = data.ratio, fut = data.future;
    const c = { r, fut, price: (x) => (x === null || x === undefined ? '—' : r ? futTick(fut, x * r).toFixed(2) : String(x)) };
    ui.slider.value = String(rp.i);
    ui.when.setText(`${data.date} ${f.minute} ET · ${tx('Spot')} ${c.price(f.spot)}`);
    const box = ui.frame;
    // keep the frame's height while it is rebuilt: an emptied frame shortens the page and the scroll jumps to the top
    box.style.minHeight = `${box.offsetHeight}px`;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => { box.style.minHeight = ''; }));
    box.empty();
    this.replayTimeline(box, data, ui);
    const card = vkCard(box, { label: `${tx('Dealer force')} · 0DTE`, cls: 'vk-tvb-forcecard' });
    this.forceGauges(card, f.totals, f.totals.gex < 0);
    const chips = box.createDiv({ cls: 'vk-tvb-chips' });
    for (const [label, k] of [['Call wall', f.callWall], ['Put wall', f.putWall], ['Biggest gamma', f.node]]) if (k !== null && k !== undefined) vkChip(chips, `${tx(label)} ${c.price(k)}`);
    const metric = ['gex', 'dex', 'vex', 'cex'].includes(this.expMetric) ? this.expMetric : 'gex';
    const bar = box.createDiv({ cls: 'vk-tvo-controls' });
    vkTabs(bar, [['gex', 'GEX'], ['dex', 'DEX'], ['vex', tx('Vanna')], ['cex', tx('Charm')]], metric, (k) => { this.expMetric = k; this.paintFrame(); });
    const chart = vkCard(box, { label: `0DTE · ${tx('by strike')} · $M`, cls: 'vk-tvo-chart' });
    this.exposureChart(chart, f.exposure, metric, f.spot, c, null);
  }
  /** The day on one strip: the spot as a line, net 0DTE gamma per minute as dots (up colour positive, down colour negative, bigger when larger),
   *  and the playhead at the minute shown. Tap it to jump there. */
  replayTimeline(parent, data, ui) {
    if (!ui.series) ui.series = data.frames.map((_, i) => tvReplayFrame(data, i)).filter(Boolean);
    const S = ui.series, n = S.length, rp = this.replay;
    if (n < 2) return;
    const spots = S.map((f) => f.spot), lo = Math.min(...spots), hi = Math.max(...spots), big = Math.max(...S.map((f) => Math.abs(f.totals.gex))) || 1;
    const card = vkCard(parent, { label: tx('Day'), cls: 'vk-tvb-timecard' });
    const wrap = tvChart(card, 104, `${tx('Spot')} ${spots[0]} → ${spots[n - 1]}`, (svg, W) => {
      const X = (i) => 12 + (i / (n - 1)) * (W - 24), Y = (v) => 10 + (1 - (v - lo) / (hi - lo || 1)) * 44;
      svgEl(svg, 'path', { d: S.map((f, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)},${Y(f.spot).toFixed(1)}`).join(''), class: 'vk-tvb-cmline' });
      S.forEach((f, i) => {
        const g = f.totals.gex;
        const dot = svgEl(svg, 'circle', { cx: X(i), cy: 76, r: 2 + 4 * (Math.abs(g) / big), class: `vk-tvb-tdot ${g > 0 ? 'is-up' : g < 0 ? 'is-down' : ''}` });
        svgEl(dot, 'title').textContent = `${f.minute} · ${tx('Spot')} ${f.spot} · ${tx('Net GEX 0DTE')} ${tvMoney(g)}`;
      });
      svgEl(svg, 'line', { x1: X(rp.i), x2: X(rp.i), y1: 4, y2: 90, class: 'vk-tvb-head' });
      tvText(svg, 12, 100, S[0].minute, 'vk-tvb-axis');
      tvText(svg, W - 12, 100, S[n - 1].minute, 'vk-tvb-axis', 'end');
    }, 'vk-tvb-time');
    wrap.addEventListener('click', (e) => {
      const r = wrap.getBoundingClientRect();
      rp.i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left - 12) / ((r.width - 24) || 1)) * (n - 1))));
      this.paintFrame();
    });
  }
  playReplay() {
    const ui = this.replayUi;
    if (!ui) return;
    if (this.replay.i >= ui.data.frames.length - 1) this.replay.i = 0;
    setIcon(ui.btn.querySelector('.vk-btn-icon') || ui.btn, 'pause');
    ui.btn.setAttribute('aria-label', tx('Pause'));
    this.replayTimer = window.setInterval(() => {
      if (!ui.frame.isConnected || this.replay.i >= ui.data.frames.length - 1) return this.stopReplay();
      this.replay.i += 1;
      this.paintFrame();
    }, 700);
  }
  stopReplay() {
    if (this.replayTimer) window.clearInterval(this.replayTimer);
    this.replayTimer = null;
    const ui = this.replayUi;
    if (ui && ui.btn) { setIcon(ui.btn.querySelector('.vk-btn-icon') || ui.btn, 'play'); ui.btn.setAttribute('aria-label', tx('Play')); }
  }
  async onClose() { this.stopReplay(); }

  /** Level | future | ETF | vs spot | strength, high to low, coloured by kind. */
  levelTable(parent, b, levels) {
    if (isLiquid()) return this.ladder(parent, b, levels);
    const table = parent.createDiv({ cls: 'tvj-scroll' }).createEl('table', { cls: 'tvj-table tvj-tv-table' });
    const hr = table.createEl('thead').createEl('tr');
    const cols = [['Level', ''], ...(b.ratio ? [[b.future, 'tvj-num']] : []), [b.ticker, 'tvj-num'], ['vs spot', 'tvj-num'], ['Strength', '']];
    for (const [h, cls] of cols) hr.createEl('th', { text: h, cls });
    const body = table.createEl('tbody');
    for (const l of levels) {
      const tr = body.createEl('tr', { cls: `tvj-tv-row is-${l.kind}` });
      tr.createEl('td', { text: l.name, cls: 'tvj-tv-name' });
      if (b.ratio) tr.createEl('td', { text: l.future != null ? Number(l.future).toFixed(2) : '—', cls: 'tvj-num tvj-tv-price' });
      tr.createEl('td', { text: String(l.etf), cls: 'tvj-num' });
      const vs = b.spot ? (l.etf / b.spot - 1) * 100 : null;
      tr.createEl('td', { text: vs === null ? '' : `${vs >= 0 ? '+' : ''}${vs.toFixed(2)}%`, cls: `tvj-num ${vs >= 0 ? 'tvj-pos' : 'tvj-neg'}` });
      tr.createEl('td', { text: '●'.repeat(l.strength || 0), cls: 'tvj-tv-strength', attr: { 'aria-label': `${l.strength || 0}` } });
    }
  }

  /** Vision: the levels as a ladder, high to low, one rung per price, with the spot line between above and below. */
  ladder(parent, b, levels) {
    const rungs = tvLadder(levels, b), at = tvLadderSpotIndex(rungs), onFuture = !!b.ratio;
    const signed = (n, d) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(d)}`;
    const shown = (r) => (onFuture && r.future !== null ? r.future.toFixed(2) : String(r.etf));
    const spotPrice = b.spot ? (onFuture ? futTick(b.future, b.spot * b.ratio).toFixed(2) : String(b.spot)) : '';
    if (b.spot) {
      // where price sits: the next level each way, with spot between them
      const near = parent.createDiv({ cls: 'vk-tv-near' });
      const cell = (label, r, cls) => {
        const el = near.createDiv({ cls: `vk-tv-cell ${cls}` });
        vkLabel(el, tx(label));
        el.createDiv({ cls: 'vk-tv-cellpx', text: r ? shown(r) : '—' });
        if (r) el.createDiv({ cls: 'vk-note', text: `${r.names.map((n) => n.name).join(' · ')} · ${signed(r.pts, onFuture ? 0 : 2)}` });
      };
      cell('Next below', rungs.find((r) => r.nearest === 'down'), 'is-below');
      const mid = near.createDiv({ cls: 'vk-tv-cell is-spot' });
      vkLabel(mid, tx('Spot'));
      mid.createDiv({ cls: 'vk-tv-cellpx', text: spotPrice });
      if (b.em) {
        const at1 = (x) => (onFuture ? futTick(b.future, x * b.ratio).toFixed(2) : String(Math.round(x * 100) / 100));
        mid.createDiv({ cls: 'vk-note', text: `${tx('Expected move')} ${at1(b.spot - b.em)} – ${at1(b.spot + b.em)}` });
      }
      cell('Next above', rungs.find((r) => r.nearest === 'up'), 'is-above');
    }
    const box = parent.createDiv({ cls: 'vk-tv-ladder' });
    const spotLine = () => {
      if (!b.spot) return;
      const line = box.createDiv({ cls: 'vk-tv-spot' });
      line.createSpan({ cls: 'vk-tv-spot-label', text: tx('Spot') });
      line.createSpan({ cls: 'vk-tv-spot-price', text: spotPrice });
    };
    const said = new Set(); // a sentence already on a rung above is not said twice
    rungs.forEach((r, i) => {
      if (i === at) spotLine();
      // out of today's reach: kept, but quiet and without its note
      const far = !!(b.spot && b.em) && !r.inEm && !r.nearest && Math.abs(r.etf - b.spot) > 2 * b.em;
      const row = box.createDiv({ cls: `vk-tv-rung is-${r.kind}${r.nearest ? ' is-near' : ''}${r.inEm ? ' is-em' : ''}${far ? ' is-far' : ''}` });
      row.createSpan({ cls: 'vk-tv-dot', attr: { role: 'img', 'aria-label': `${tx('Strength')}: ${r.strength}`, style: `--s:${Math.min(4, r.strength)}` } });
      const price = row.createDiv({ cls: 'vk-tv-price' });
      price.createSpan({ cls: 'vk-tv-big', text: onFuture && r.future !== null ? r.future.toFixed(2) : String(r.etf) });
      if (onFuture) price.createSpan({ cls: 'vk-tv-etf', text: `${b.ticker} ${r.etf}` });
      const names = row.createDiv({ cls: 'vk-tv-names' });
      for (const n of r.names) names.createSpan({ cls: `vk-tv-chip is-${n.kind}`, text: n.name });
      const note = far ? '' : tvRungNote(r.names);
      if (note && !said.has(note)) names.createDiv({ cls: 'vk-note vk-tv-why', text: tx(note) });
      said.add(note);
      const dist = row.createDiv({ cls: `vk-tv-dist is-${r.side}` });
      if (r.pts !== null) {
        dist.createSpan({ cls: 'vk-tv-pts', text: signed(r.pts, onFuture ? 0 : 2) });
        dist.createSpan({ cls: 'vk-tv-pct', text: `${signed(r.pct, 2)}%` });
      }
    });
    if (at === rungs.length) spotLine();
    if (b.em && b.spot) parent.createDiv({ cls: 'vk-tv-key', text: `${tx('Bright edge: inside the expected move')} ±${onFuture ? (b.em * b.ratio).toFixed(0) : b.em} · ${tx('A level is a place to watch, not a hard stop.')}` });
  }
}
