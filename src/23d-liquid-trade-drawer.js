// ---------- Liquid Journal: a trade opens in a panel that slides in over the right of the list ----------
// One panel per Journal screen, reused when another card is clicked. The list is not redrawn when it opens or closes
// (so nothing jumps and the scroll place stays); a redraw from a data change puts the panel back without sliding.

/** Opens the panel on `x` ({ file, trade }); the same trade clicked again closes it. */
JournalView.prototype.toggleDetail = function (x) {
  if (this.detailPath === x.file.path) { this.closeDetail(); return; }
  this.detailPath = x.file.path;
  this.drawDetail(this.contentEl, [x], true);
  this.markDetail();
};

/** Slides the panel away and un-highlights its card. */
JournalView.prototype.closeDetail = function () {
  const closedPath = this.detailPath;
  let trigger = this.detailTrigger;
  const root = this.contentEl;
  if (!trigger || !trigger.isConnected) trigger = [...root.querySelectorAll('[data-tvj-path]')].find((el) => el.dataset.tvjPath === closedPath) || null;
  this.detailPath = null;
  this.detailTrigger = null;
  const anchor = root.querySelector(':scope > .tvj-lq-drawer-anchor');
  this.markDetail();
  if (!anchor) { if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true }); return; }
  const drawer = anchor.querySelector('.tvj-lq-drawer');
  if (drawer) drawer.removeClass('is-open');
  const reduced = typeof motionLevel === 'function' && motionLevel() !== 'full';
  window.setTimeout(() => {
    anchor.remove();
    if (trigger && trigger.isConnected) trigger.focus({ preventScroll: true });
  }, reduced ? 0 : 320);
};

/** Marks the open trade's card. */
JournalView.prototype.markDetail = function () {
  for (const el of this.contentEl.querySelectorAll('[data-tvj-path]')) el.toggleClass('is-current', el.dataset.tvjPath === this.detailPath);
};

/** Builds (or refreshes) the panel for `this.detailPath`. `items`: the trades to look it up in. `slide`: animate in. */
JournalView.prototype.drawDetail = function (root, items, slide) {
  let anchor = root.querySelector(':scope > .tvj-lq-drawer-anchor');
  const x = this.detailPath ? items.find((i) => i.file.path === this.detailPath) : null;
  if (!x) { if (anchor && !this.detailPath) anchor.remove(); else if (this.detailPath && !anchor) this.detailPath = null; return; }
  const { app, plugin } = this;
  let drawer = anchor ? anchor.querySelector('.tvj-lq-drawer') : null;
  const fresh = !drawer;
  if (fresh) {
    anchor = createDiv({ cls: 'tvj-lq-drawer-anchor' });
    drawer = anchor.createDiv({ cls: 'tvj-lq-drawer', attr: { role: 'dialog', 'aria-label': tx('Trade'), tabindex: '-1' } });
    root.prepend(anchor);
    if (!this.detailWatch) {
      this.detailWatch = true;
      this.registerDomEvent(root, 'keydown', (e) => { if (e.key === 'Escape' && this.detailPath && !document.querySelector('.modal-container')) { e.stopPropagation(); this.closeDetail(); } });
      if (typeof ResizeObserver !== 'undefined') {
        const watch = new ResizeObserver(() => { const a = root.querySelector(':scope > .tvj-lq-drawer-anchor'); if (a) this.sizeDetail(root, a); });
        watch.observe(root);
        this.register(() => watch.disconnect());
      }
    }
  }
  this.sizeDetail(root, anchor);
  drawer.empty();
  const bar = drawer.createDiv({ cls: 'tvj-lq-drawer-bar' });
  const close = bar.createEl('button', { cls: 'tvj-lq-icon-btn', attr: { 'aria-label': tx('Close') } });
  setIcon(close, 'x');
  close.addEventListener('click', () => this.closeDetail());
  bar.createSpan({ cls: 'tvj-lq-drawer-title', text: `${x.trade.symbol || ''} · ${x.trade.date || ''}` });
  labArrow(lqButton(bar, 'file-text', 'Open note', () => plugin.openInSide(x.file), 'tvj-lq-btn-quiet'));
  const body = drawer.createDiv({ cls: 'tvj-lq-drawer-body' });
  // Vision's trade sheet: the trade's own screenshot stays put on the left while the rows scroll on the right
  const shot = isLiquid() && this.firstPicture ? this.firstPicture(x.file) : null;
  drawer.toggleClass('tvj-vh-sheet', isLiquid());
  drawer.toggleClass('has-shot', !!shot);
  if (shot) body.createDiv({ cls: 'tvj-vh-sheet-media' }).createEl('img', { attr: { src: shot, alt: tx('Screenshot'), loading: 'lazy' } });
  const card = body.createDiv({ cls: isLiquid() ? 'tvj-vh-sheet-rows' : '' });
  renderLiquidTradeOverview(card, x.trade, {
    edit: () => new NewTradeModal(app, plugin, x).open(),
    share: () => new TradeCardModal(app, plugin, x).open(),
    day: () => new DayReviewModal(app, plugin, x.trade.date, x.trade.account ? `account:${x.trade.account}` : plugin.todayScope()).open(),
    review: () => new ReviewModal(app, plugin, x).open(),
    removeTag: x.file instanceof TFile ? (field, value) => plugin.removeTradeTag(x.file, field, value) : null,
    togglePlan: x.file instanceof TFile ? (next) => plugin.toggleTradePlan(x.file, next) : null,
  });
  if (fresh) {
    if (slide) window.requestAnimationFrame(() => window.requestAnimationFrame(() => { drawer.addClass('is-open'); drawer.focus({ preventScroll: true }); })); // focused, so Escape reaches the keydown on root
    else drawer.addClass('is-open', 'is-still');
  } else if (slide) {
    body.addClass('is-swapping');
  }
  this.markDetail();
};

/** The panel is as tall as the screen and sits against its right edge, not inside the centred column. */
JournalView.prototype.sizeDetail = function (root, anchor) {
  // it opens below the top navigation, so the screen names stay visible and clickable while a trade is open
  const head = root.querySelector(':scope > .tvj-head');
  const top = head && head.offsetParent ? head.offsetHeight : 0;
  anchor.style.setProperty('--tvj-drawer-top', `${top}px`);
  anchor.style.setProperty('--tvj-drawer-h', `${root.clientHeight}px`);
  anchor.style.setProperty('--tvj-drawer-edge', `${-Math.max(0, Math.round((root.clientWidth - anchor.clientWidth) / 2))}px`);
};
