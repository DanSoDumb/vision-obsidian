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
    const text = tx(this.loading ? 'Loading…' : 'Refresh');
    const label = b.querySelector ? b.querySelector('.vk-btn-label') : null;
    if (label && label.textContent !== text) label.setText(text);
    if (b.getAttribute && b.getAttribute('aria-label') !== text) b.setAttribute('aria-label', text);
    b.disabled = !!this.loading;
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
      lqPageHead(root, 'TrueVision', new Date().toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' }));
    }
    if (!this.ready()) {
      root.createDiv({ cls: 'tvj-card tvj-empty' }).createEl('p', { cls: 'tvj-muted', text: 'Add the TrueVision server and key in Settings.' });
      return;
    }
    const bar = root.createDiv({ cls: 'vk-tabbar' });
    vkTabs(bar, Object.keys(TV_FUTURES).map((t) => [t, t]), this.ticker, (t) => {
      this.ticker = t;
      this.render();
      if (!this.books[t]) this.load();
    });
    this.bar = bar;
    this.refreshBtn = vkButton(bar, tx(this.loading ? 'Loading…' : 'Refresh'), () => this.load(), { kind: 'secondary', icon: 'refresh-cw' });
    this.refreshBtn.disabled = !!this.loading;
    this.renderBody();
  }

  /** Everything under the tab bar (the book's tiles and level tables), appended after the bar. */
  renderBody() {
    const root = this.contentEl, bar = this.bar;
    if (!bar) return;
    while (bar.nextSibling) root.removeChild(bar.nextSibling);
    const b = this.books[this.ticker], err = this.errors[this.ticker];
    if (err) root.createEl('p', { cls: 'tvj-muted', text: err });
    if (!b) return;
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
    if (b.net != null) tile('Net GEX 0DTE', `${b.net >= 0 ? '+' : ''}${b.net}`, b.net >= 0 ? 'dealers long: dampen' : 'dealers short: amplify', b.net >= 0 ? 'tvj-pos' : 'tvj-neg');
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

    // the plan TrueVision sent that morning, when it was loaded into the day note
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
    const box = parent.createDiv({ cls: 'vk-tv-ladder' });
    const signed = (n, d) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(d)}`;
    const spotLine = () => {
      if (!b.spot) return;
      const line = box.createDiv({ cls: 'vk-tv-spot' });
      line.createSpan({ cls: 'vk-tv-spot-label', text: tx('Spot') });
      line.createSpan({ cls: 'vk-tv-spot-price', text: onFuture ? futTick(b.future, b.spot * b.ratio).toFixed(2) : String(b.spot) });
    };
    rungs.forEach((r, i) => {
      if (i === at) spotLine();
      const row = box.createDiv({ cls: `vk-tv-rung is-${r.kind}${r.nearest ? ' is-near' : ''}${r.inEm ? ' is-em' : ''}` });
      const price = row.createDiv({ cls: 'vk-tv-price' });
      price.createSpan({ cls: 'vk-tv-big', text: onFuture && r.future !== null ? r.future.toFixed(2) : String(r.etf) });
      if (onFuture) price.createSpan({ cls: 'vk-tv-etf', text: `${b.ticker} ${r.etf}` });
      const names = row.createDiv({ cls: 'vk-tv-names' });
      for (const n of r.names) names.createSpan({ cls: `vk-tv-chip is-${n.kind}`, text: n.name });
      const dist = row.createDiv({ cls: `vk-tv-dist is-${r.side}` });
      if (r.pts !== null) {
        dist.createSpan({ cls: 'vk-tv-pts', text: signed(r.pts, onFuture ? 0 : 2) });
        dist.createSpan({ cls: 'vk-tv-pct', text: `${signed(r.pct, 2)}%` });
      }
      const pips = row.createDiv({ cls: 'vk-tv-strength', attr: { role: 'img', 'aria-label': `${tx('Strength')}: ${r.strength}` } });
      for (let k = 0; k < Math.max(3, r.strength); k++) pips.createSpan({ cls: k < r.strength ? 'is-on' : '' });
    });
    if (at === rungs.length) spotLine();
    if (b.em && b.spot) parent.createDiv({ cls: 'vk-tv-key', text: `${tx('Bright edge: inside the expected move')} ±${onFuture ? (b.em * b.ratio).toFixed(0) : b.em}` });
  }
}
