// ---------- Vision Wrapped: a full-pane story of the month (overlay). Uses only the helpers in 38v. ----------
// Cards are stacked; each opens over the last as a growing circle; a bar of segments on top auto-advances (4.2s a card, paused on hold, Space,
// or while the Share popup is open); each card enters with rising parts, a headline mask,
// scrambling number and an SVG curve; the story is black and white, the nine picture cards (38x) bring their own colours.
const WRAPPED_EASE = 'cubic-bezier(.26,1,.48,1)';
const WRAPPED_MS = 4200;
let wrappedLive = null;

/** Popup dialog to choose which Vision Wrapped slide/screen to share, pick size, layout & colour field, and copy or save. */
class WrappedShareModal extends ThemedModal {
  constructor(app, plugin, story, initialIndex = 0, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.story = story;
    this.index = Math.max(0, Math.min((story.cards || []).length - 1, initialIndex));
    this.sizeKey = 'poster'; // 'poster' (4:5) | 'story' (9:16)
    this.palette = 'auto';   // 'auto' (this person's own) | 'slide' (the on-screen card's) | a poster palette id
    this.shuffle = 0;        // the Shuffle button's offset: a new look from the same seed
    this.variant = opts.variant || 'auto'; // 'auto' (this month's own) | one of WRAPPED_VARIANTS
    this.maskMoney = !!(plugin && plugin.settings && plugin.settings.hideMoney);
    this.allTrades = opts.allTrades || [];
    this.monthKey = opts.monthKey || '';
    this.today = opts.today || '';
    this.onDone = opts.onDone || null;
  }
  onOpen() {
    this.modalEl.addClass('tvj-vc-modal', 'tvj-wrapped-share-modal');
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', tx('Share Vision Wrapped'), undefined, 'first');
    const plugin = this.plugin;
    const forcedHide = !!(plugin && plugin.settings && plugin.settings.hideMoney);
    const buildStory = () => (this.maskMoney && this.allTrades.length && this.monthKey
      ? wrappedStory(this.allTrades, this.monthKey, () => '••••', { useR: true, today: this.today })
      : this.story);

    const shell = contentEl.createDiv({ cls: 'tvj-vc-shell' });
    const stage = shell.createDiv({ cls: 'tvj-vc-stage' });
    const preview = stage.createDiv({ cls: 'tvj-vc-preview' });
    const canvas = preview.createEl('canvas', { cls: 'tvj-vc-canvas tvj-wrapped-share-canvas' });
    const side = shell.createDiv({ cls: 'tvj-vc-side' });
    const controls = side.createDiv({ cls: 'tvj-vc-controls' });

    const sizes = { poster: [1080, 1350], story: [1080, 1920] };
    let artRows = () => {};
    const draw = () => {
      artRows();
      const curStory = buildStory();
      const card = (curStory.cards && curStory.cards[this.index]) || curStory.meta;
      const [w, h] = sizes[this.sizeKey] || sizes.poster;
      drawWrappedShareCard(canvas, card, {
        w, h,
        palette: this.palette,
        variant: this.variant,
        seed: wrappedSeed(plugin),
        shuffle: this.shuffle,
        meta: curStory.meta,
        holder: plugin && plugin.settings ? plugin.settings.profileName : '',
        settings: plugin && plugin.settings,
        glass: !!(plugin && plugin.settings && (plugin.settings.visionCard || {}).glass),
      });
    };

    if (plugin && plugin.settings) vcGlassRow(controls, plugin.settings, async (on) => {
      plugin.settings.visionCard = { ...(plugin.settings.visionCard || {}), glass: on };
      draw();
      await plugin.saveData(plugin.settings);
    });
    // 1. Choose which screen to share
    const scrRow = controls.createDiv({ cls: 'tvj-vc-row tvj-wrapped-pick-row' });
    scrRow.createDiv({ cls: 'tvj-tf-label', text: tx('Screen') });
    const picks = scrRow.createDiv({ cls: 'tvj-wrapped-picks' });
    const cards = this.story.cards || [];
    const pickButtons = cards.map((c, idx) => {
      const b = picks.createEl('button', {
        cls: `vk-toggle${idx === this.index ? ' is-on' : ''}`,
        text: `${String(idx + 1).padStart(2, '0')} ${c.name || c.headline}`,
        attr: { type: 'button' },
      });
      b.addEventListener('click', () => {
        this.index = idx;
        pickButtons.forEach((btn, k) => btn.toggleClass('is-on', k === idx));
        draw();
      });
      return b;
    });

    // 2. Size (4:5 Poster vs 9:16 Story)
    const sizeRow = controls.createDiv({ cls: 'tvj-vc-row' });
    sizeRow.createDiv({ cls: 'tvj-tf-label', text: tx('Size') });
    const swSize = vkSwitch(sizeRow, [['poster', tx('Poster 4:5')], ['story', tx('Story 9:16')]], this.sizeKey, (v) => {
      this.sizeKey = v;
      if (swSize && swSize.vkSet) swSize.vkSet(v);
      draw();
    });

    // 3. Layout: this month's own, or any of the four
    const layRow = controls.createDiv({ cls: 'tvj-vc-row' });
    layRow.createDiv({ cls: 'tvj-tf-label', text: tx('Layout') });
    const swLay = vkSwitch(layRow, [['auto', tx('Auto')], ...WRAPPED_VARIANTS.map((v) => [v, tx(v[0].toUpperCase() + v.slice(1))])], this.variant, (v) => {
      this.variant = v;
      if (swLay && swLay.vkSet) swLay.vkSet(v);
      draw();
    });

    const shuf = layRow.createEl('button', { text: tx('Shuffle'), cls: 'tvj-btn', attr: { type: 'button' } });
    shuf.addEventListener('click', () => { this.shuffle += 1; this.variant = 'auto'; this.palette = 'auto'; if (swLay.vkSet) swLay.vkSet('auto'); if (swCol.vkSet) swCol.vkSet('auto'); draw(); });

    // 4. Colour field
    const colRow = controls.createDiv({ cls: 'tvj-vc-row' });
    colRow.createDiv({ cls: 'tvj-tf-label', text: tx('Colour') });
    const colOpts = [['auto', tx('Auto')], ['slide', tx('Slide')], ...WRAPPED_POSTER_PALETTES.map(([id, lbl]) => [id, tx(lbl)])];
    const swCol = vkSwitch(colRow, colOpts, this.palette, (v) => {
      this.palette = v;
      if (swCol && swCol.vkSet) swCol.vkSet(v);
      draw();
    });

    // a picture card has its own layout and colours: only Shuffle applies
    artRows = () => {
      const art = !!(this.story.cards[this.index] && this.story.cards[this.index].kind === 'art');
      if (swLay) swLay.style.display = art ? 'none' : '';
      colRow.style.display = art ? 'none' : '';
    };

    // 5. Money mask toggle (unless global Hide P&L already hides it)
    if (!forcedHide) {
      const monRow = controls.createDiv({ cls: 'tvj-vc-row' });
      monRow.createDiv({ cls: 'tvj-tf-label', text: tx('Money') });
      const swMon = vkSwitch(monRow, [[false, tx('Show')], [true, tx('Hide')]], this.maskMoney, (v) => {
        this.maskMoney = v;
        if (swMon && swMon.vkSet) swMon.vkSet(v);
        draw();
      });
    }

    const actions = side.createDiv({ cls: 'tvj-options tvj-vc-actions' });
    const sharp = async () => {
      if (plugin && typeof vcFonts === 'function') await vcFonts(plugin);
      const sheet = document.createElement('canvas');
      const curStory = buildStory();
      const card = (curStory.cards && curStory.cards[this.index]) || curStory.meta;
      const [w, h] = sizes[this.sizeKey] || sizes.poster;
      drawWrappedShareCard(sheet, card, {
        w, h,
        palette: this.palette,
        variant: this.variant,
        seed: wrappedSeed(plugin),
        shuffle: this.shuffle,
        meta: curStory.meta,
        holder: plugin && plugin.settings ? plugin.settings.profileName : '',
        settings: plugin && plugin.settings,
        glass: !!(plugin && plugin.settings && (plugin.settings.visionCard || {}).glass),
      });
      return sheet;
    };
    actions.createEl('button', { text: tx('Copy image'), cls: 'mod-cta' }).addEventListener('click', async () => {
      await copyCanvas(await sharp(), wrSay('Wrapped card copied to the clipboard.', 'Đã sao chép thẻ Wrapped vào bộ nhớ tạm.'));
    });
    actions.createEl('button', { text: tx('Save to vault') }).addEventListener('click', async () => {
      const c = (this.story.cards && this.story.cards[this.index]) || {};
      const name = `${this.monthKey || 'wrapped'} ${String(c.kind || 'recap')}`;
      const file = await plugin.saveFlexCard(await pngOf(await sharp()), name);
      if (file) notify(`${tx('Saved')}: ${file.path}`);
    });

    if (plugin && typeof vcFonts === 'function') vcFonts(plugin).then(draw);
    draw();
  }
  onClose() {
    this.contentEl.empty();
    if (this.onDone) this.onDone();
  }
}

/** One entry point for opening Vision Wrapped from anywhere (Home, More drawer, Command Palette, Journal Share). */
function openVisionWrapped(plugin, opts = {}) {
  const trades = opts.trades || (plugin && typeof plugin.getTrades === 'function' ? plugin.getTrades().map((x) => x.trade) : []);
  const zone = plugin && plugin.settings ? plugin.settings.importZoneTo : '';
  const month = opts.month || wrappedLatestMonth(trades, wrappedToday(zone));
  if (!month || !wrappedOpen(trades, month, opts.opener || (typeof document !== 'undefined' ? document.activeElement : null), trades)) {
    new Notice(wrSay('No trades this month or before, so there is no Vision Wrapped yet.', 'Chưa có lệnh nào trong tháng này hay trước đó nên chưa có Vision Wrapped.'));
    return false;
  }
  return true;
}

function wrappedOpen(allTrades, monthKey, opener, monthListTrades) {
  if (wrappedLive || typeof document === 'undefined') return false;
  // Hide P&L: no amount in the story, on screen or read aloud (the overlay sits outside the Dashboard's blur)
  const plugin = labPlugin();
  const hidden = !!(plugin && plugin.settings.hideMoney);
  const today = wrappedToday(plugin && plugin.settings ? plugin.settings.importZoneTo : '');
  const story = wrappedStory(allTrades, monthKey, hidden ? () => '••••' : money, { useR: hidden, today });
  const { cards } = story;
  if (!cards.length) return false;
  const seed = wrappedSeed(plugin);
  for (const c of cards) if (c.kind === 'art') [c.bg, c.fg] = wrappedArtPalette(c.art, seed, monthKey);
  const months = wrappedMonths(monthListTrades || allTrades);
  const mIdx = months.indexOf(monthKey);
  const last = cards.length - 1;
  const reduced = () => motionLevel() === 'reduced';
  const back = opener || document.activeElement;
  const root = document.body.createDiv({ cls: 'tvj-wrapped', attr: { role: 'dialog', 'aria-modal': 'true', 'aria-label': `${WRAPPED_NAME}, ${cards[0].value}`, tabindex: '-1' } });
  wrappedLive = root;
  root._close = () => close();
  const bar = root.createDiv({ cls: 'tvj-wrapped-bar', attr: { 'aria-hidden': 'true' } });
  const fills = cards.map(() => bar.createDiv({ cls: 'tvj-wrapped-seg' }).createDiv({ cls: 'tvj-wrapped-fill' }));
  const top = root.createDiv({ cls: 'tvj-wrapped-top' });
  const topLeft = top.createDiv({ cls: 'tvj-wrapped-top-left' });
  topLeft.createSpan({ cls: 'tvj-wrapped-brand', text: WRAPPED_NAME });
  if (months.length > 1 && mIdx >= 0) {
    const nav = topLeft.createDiv({ cls: 'tvj-wrapped-monthnav' });
    const prevM = nav.createEl('button', { cls: 'tvj-wrapped-icon', text: '‹', attr: { type: 'button', 'aria-label': wrSay('Previous month', 'Tháng trước') } });
    prevM.disabled = mIdx + 1 >= months.length;
    nav.createSpan({ cls: 'tvj-wrapped-monthlbl', text: wrappedMonthLabel(monthKey, today) });
    const nextM = nav.createEl('button', { cls: 'tvj-wrapped-icon', text: '›', attr: { type: 'button', 'aria-label': wrSay('Next month', 'Tháng sau') } });
    nextM.disabled = mIdx <= 0;
    const switchMonth = (to) => { close(); wrappedOpen(allTrades, to, back, monthListTrades); };
    prevM.addEventListener('click', () => { if (months[mIdx + 1]) switchMonth(months[mIdx + 1]); });
    nextM.addEventListener('click', () => { if (mIdx > 0 && months[mIdx - 1]) switchMonth(months[mIdx - 1]); });
  } else {
    topLeft.createSpan({ cls: 'tvj-wrapped-monthlbl', text: wrappedMonthLabel(monthKey, today) });
  }

  let cur = 0, elapsed = 0, hoverUi = false, hold = false, paused = false, modalPause = false, heldAt = 0, scramble = 0, downX = null, swiped = false;
  const topRight = top.createDiv({ cls: 'tvj-wrapped-top-right' });
  const openShareDialog = (idx = cur) => {
    if (!plugin || !plugin.app) return;
    modalPause = true;
    new WrappedShareModal(plugin.app, plugin, story, idx, {
      allTrades, monthKey, today,
      onDone: () => { modalPause = false; if (root.isConnected) root.focus(); },
    }).open();
  };
  const pauseBtn = topRight.createEl('button', { cls: 'tvj-wrapped-icon tvj-wrapped-pause', attr: { type: 'button', 'aria-label': wrSay('Pause story', 'Tạm dừng'), title: wrSay('Pause / Play (Space)', 'Tạm dừng / Phát (Space)') } });
  setIcon(pauseBtn, 'pause');
  const shareTopBtn = topRight.createEl('button', { cls: 'tvj-wrapped-share-pill', attr: { type: 'button', 'aria-label': wrSay('Choose screen to share', 'Chọn thẻ để chia sẻ') } });
  setIcon(shareTopBtn.createSpan({ cls: 'tvj-wrapped-share-ic' }), 'share-2');
  shareTopBtn.createSpan({ text: wrSay('Share', 'Chia sẻ') });
  shareTopBtn.addEventListener('click', () => openShareDialog(cur));
  const closeBtn = topRight.createEl('button', { cls: 'tvj-wrapped-close', text: '×', attr: { type: 'button', 'aria-label': wrSay('Close', 'Đóng') } });

  const track = root.createDiv({ cls: 'tvj-wrapped-track' });
  const parts = cards.map((c, i) => {
    const el = track.createDiv({ cls: `tvj-wrapped-card is-${c.kind}`, attr: { role: 'group', 'aria-roledescription': wrSay('card', 'thẻ'), 'aria-label': `${i + 1} / ${cards.length}: ${c.headline}` } });
    el.style.setProperty('--w-bg', c.bg); el.style.setProperty('--w-fg', c.fg);
    el.style.setProperty('--w-glow', c.glow || 'rgba(90,212,154,0.22)');
    el.style.setProperty('--w-accent', c.accent || c.fg);
    const field = el.createDiv({ cls: 'tvj-wrapped-field' });
    if (c.kind === 'art') {
      const art = field.createEl('canvas', { cls: 'tvj-wrapped-art', attr: { role: 'img', 'aria-label': `${c.headline} ${c.value} ${c.sub}` } });
      return { el, field, art, c };
    }
    const rings = svgEl(field, 'svg', { viewBox: '0 0 1000 1000', class: 'tvj-wrapped-rings', 'aria-hidden': 'true' });
    for (const [cx, cy, r] of [[860, 180, 220], [860, 180, 360], [860, 180, 520]]) svgEl(rings, 'circle', { cx, cy, r, class: 'tvj-wrapped-ring' });
    if (c.ghost) field.createDiv({ cls: 'tvj-wrapped-ghost', text: c.ghost, attr: { 'aria-hidden': 'true' } });
    const body = el.createDiv({ cls: 'tvj-wrapped-body' });
    body.createDiv({ cls: 'tvj-wrapped-kicker', text: `( ${String(i + 1).padStart(2, '0')} · ${c.kicker} )` });
    const num = body.createDiv({ cls: `tvj-wrapped-num${c.money ? ' tvj-lq-money' : ''}`, attr: { style: `--w-chars: ${Math.max(4, String(c.value).length)}` } });
    num.createSpan({ cls: 'tvj-wrapped-sr', text: c.value });
    const vis = num.createSpan({ text: c.value, attr: { 'aria-hidden': 'true' } });
    const mask = body.createDiv({ cls: 'tvj-wrapped-mask' });
    const head = mask.createEl('h2', { cls: 'tvj-wrapped-head', text: c.headline });
    const sub = body.createDiv({ cls: 'tvj-wrapped-sub', text: c.sub });

    let path = null;
    if (c.trades.length > 1 && ['end', 'intro'].includes(c.kind)) {
      const p = wrappedPath(c.trades);
      const svg = svgEl(body.createDiv({ cls: 'tvj-wrapped-plot' }), 'svg', { viewBox: '0 0 1000 240', role: 'img', 'aria-label': wrSay('Cumulative P&L', 'Lãi lỗ lũy kế') });
      svgEl(svg, 'line', { x1: 0, x2: 1000, y1: p.zero, y2: p.zero, class: 'tvj-wrapped-zero' });
      path = svgEl(svg, 'path', { d: p.d, class: 'tvj-wrapped-line' });
      if (p.xy.length) {
        const [ex, ey] = p.xy[p.xy.length - 1];
        svgEl(svg, 'circle', { cx: ex.toFixed(1), cy: ey.toFixed(1), r: '7', class: 'tvj-wrapped-dot' });
      }
    }

    if (c.bento && c.bento.length) {
      const grid = body.createDiv({ cls: 'tvj-wrapped-bento' });
      for (const [lbl, val, isMoney] of c.bento) {
        const cell = grid.createDiv({ cls: 'tvj-wrapped-tile' });
        cell.createDiv({ cls: 'tvj-wrapped-tile-lbl', text: lbl });
        cell.createDiv({ cls: `tvj-wrapped-tile-val${isMoney ? ' tvj-lq-money' : ''}`, text: val });
      }
    }

    if (c.kind === 'end') {
      const row = body.createDiv({ cls: 'tvj-wrapped-actions' });
      row.createEl('button', { cls: 'tvj-wrapped-btn is-primary', text: wrSay('Share a screen', 'Chọn thẻ chia sẻ'), attr: { type: 'button' } }).addEventListener('click', () => openShareDialog(cur));
      row.createEl('button', { cls: 'tvj-wrapped-btn', text: wrSay('Watch again', 'Xem lại'), attr: { type: 'button' } }).addEventListener('click', () => { elapsed = 0; go(0); });
      row.createEl('button', { cls: 'tvj-wrapped-btn', text: wrSay('Close', 'Đóng'), attr: { type: 'button' } }).addEventListener('click', () => close());
    }
    return { el, field, num, vis, head, sub, path, c };
  });

  // Left/right desktop navigation arrows so stepping slides feels instant & explicit
  const prevArrow = root.createEl('button', { cls: 'tvj-wrapped-arrow is-prev', attr: { type: 'button', 'aria-label': wrSay('Previous card', 'Thẻ trước') } });
  setIcon(prevArrow, 'chevron-left');
  const nextArrow = root.createEl('button', { cls: 'tvj-wrapped-arrow is-next', attr: { type: 'button', 'aria-label': wrSay('Next card', 'Thẻ sau') } });
  setIcon(nextArrow, 'chevron-right');
  prevArrow.addEventListener('click', (e) => { e.stopPropagation(); go(cur - 1); });
  nextArrow.addEventListener('click', (e) => { e.stopPropagation(); go(cur + 1); });

  const togglePause = () => {
    paused = !paused;
    pauseBtn.empty();
    setIcon(pauseBtn, paused ? 'play' : 'pause');
    pauseBtn.setAttribute('aria-label', paused ? wrSay('Play story', 'Tiếp tục') : wrSay('Pause story', 'Tạm dừng'));
  };
  pauseBtn.addEventListener('click', togglePause);

  const paint = () => { // the last card's segment shows full: the story has ended there
    root.style.setProperty('--w-fg', cards[cur].fg); root.style.setProperty('--w-bg', cards[cur].bg); root.style.setProperty('--w-glow', cards[cur].glow || 'rgba(90,212,154,0.22)');
    fills.forEach((f, i) => { f.style.transform = `scaleX(${i < cur || ((reduced() || cur === last) && i === cur) ? 1 : i === cur ? Math.min(1, elapsed / WRAPPED_MS) : 0})`; });
    prevArrow.disabled = cur <= 0;
    nextArrow.disabled = cur >= last;
  };

  // a picture card is drawn when it (or the one before it) is first shown: at twice 540x960 or so it is sharp enough
  const paintArt = (p) => {
    if (!p || !p.art || p.drawn) return;
    p.drawn = true;
    drawWrappedArt(p.art, p.c, story.meta, { seed, chrome: false });
  };

  // ----- one card entering: it opens as a circle from the side it came from while the last one sinks back; then its parts rise -----
  const enter = (i, from) => {
    const p = parts[i];
    const token = ++scramble;
    paintArt(p);
    window.setTimeout(() => { if (root.isConnected) paintArt(parts[i + 1]); }, 800);
    parts.forEach((q, k) => { q.el.classList.toggle('is-on', k === i); q.el.classList.toggle('is-under', k === from && k !== i); });
    if (p.vis) p.vis.setText(p.c.value);
    if (reduced()) return;
    const at = i === from ? '50% 50%' : i > from ? '100% 62%' : '0% 62%';
    p.el.animate({ clipPath: [`circle(0% at ${at})`, `circle(150% at ${at})`] }, { duration: 760, easing: WRAPPED_EASE, fill: 'backwards' });
    if (i !== from) parts[from].el.animate({ transform: ['none', 'scale(0.9)'], filter: ['brightness(1)', 'brightness(0.55)'] }, { duration: 760, easing: WRAPPED_EASE });
    if (p.art) { p.art.animate({ transform: ['scale(1.18)', 'none'] }, { duration: 1300, easing: WRAPPED_EASE, fill: 'backwards' }); return; }
    const rise = (el, delay) => el && el.animate({ opacity: [0, 1], transform: ['translateY(28px)', 'none'] }, { duration: 620, delay, easing: WRAPPED_EASE, fill: 'backwards' });
    [...p.el.querySelectorAll('.tvj-wrapped-kicker, .tvj-wrapped-num')].forEach((el, k) => rise(el, 200 + k * 80));
    p.head.animate({ transform: ['translateY(105%)', 'none'] }, { duration: 620, delay: 320, easing: WRAPPED_EASE, fill: 'backwards' });
    rise(p.sub, 420);
    [...p.el.querySelectorAll('.tvj-wrapped-tile, .tvj-wrapped-actions')].forEach((el, k) => rise(el, 520 + k * 70));
    if (p.path) {
      let len = 0;
      try { len = p.path.getTotalLength(); } catch (e) { len = 0; }
      if (len > 0) { p.path.style.strokeDasharray = `${len} ${len}`; p.path.animate({ strokeDashoffset: [len, 0] }, { duration: 850, delay: 180, easing: WRAPPED_EASE, fill: 'backwards' }); }
    }
    const t0 = performance.now();
    const step = () => {
      if (token !== scramble) return;
      const t = (performance.now() - t0 - 110) / 560;
      p.vis.setText(wrappedFrame(p.c.value, Math.max(0, Math.min(1, t))));
      if (t < 1) window.requestAnimationFrame(step);
    };
    step();
    window.setTimeout(() => { if (token === scramble) p.vis.setText(p.c.value); }, 780); // frames stop in a hidden window
  };

  function go(i) {
    const n = Math.max(0, Math.min(last, i));
    if (n === cur && i !== 0) return;
    const from = cur;
    cur = n; elapsed = 0;
    paint();
    enter(n, from);
  }

  // ----- the clock: 4.2s a card; never frozen by mouse cursor over empty canvas, only paused by hold/controls/Space/reduced -----
  const clock = window.setInterval(() => {
    if (reduced() || paused || hoverUi || hold || modalPause || document.hidden || cur === last) return;
    elapsed += 50;
    if (elapsed >= WRAPPED_MS) go(cur + 1); else paint();
  }, 50);
  for (const el of [top, prevArrow, nextArrow]) {
    el.addEventListener('pointerenter', () => { hoverUi = true; });
    el.addEventListener('pointerleave', () => { hoverUi = false; });
  }
  track.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    hold = true; heldAt = performance.now(); downX = e.clientX; swiped = false;
  });
  track.addEventListener('pointerup', (e) => { // a sideways swipe
    const dx = downX === null ? 0 : e.clientX - downX;
    downX = null;
    if (Math.abs(dx) > 48) { swiped = true; go(dx < 0 ? cur + 1 : cur - 1); }
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((e) => root.addEventListener(e, () => { hold = false; hoverUi = false; }));
  // tap the left half for the card before, the right half for the next (a long press only pauses)
  track.addEventListener('click', (e) => {
    if (swiped || e.target.closest('button') || performance.now() - heldAt > 300) return;
    const r = track.getBoundingClientRect();
    go(e.clientX < r.left + r.width / 2 ? cur - 1 : cur + 1);
  });

  // ----- keys, focus -----
  function close() {
    window.clearInterval(clock); scramble++;
    root.remove();
    wrappedLive = null;
    const to = back && back.isConnected ? back : document.querySelector('.tvj-wrapped-cta button');
    if (to && to.focus) to.focus();
  }
  closeBtn.addEventListener('click', () => close());
  root.addEventListener('keydown', (e) => {
    if (modalPause) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (e.key === ' ') { e.preventDefault(); togglePause(); return; }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(cur + 1); return; }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(cur - 1); return; }
    if (e.key !== 'Tab') return;
    const items = [...root.querySelectorAll('button')].filter((b) => b.offsetParent !== null);
    if (!items.length) return;
    const a = document.activeElement, first = items[0], end = items[items.length - 1];
    if (e.shiftKey && (a === first || a === root)) { e.preventDefault(); end.focus(); }
    else if (!e.shiftKey && a === end) { e.preventDefault(); first.focus(); }
  });
  paint();
  enter(0, 0);
  // the pictures' type: draw them again once the plugin's faces are in
  vcFonts(plugin).then(() => { if (!root.isConnected) return; for (const p of parts) if (p.drawn) { p.drawn = false; paintArt(p); } });
  root.focus();
  // Obsidian hands focus back to the workspace right after a command runs; take it again once that has happened
  window.setTimeout(() => { if (root.isConnected && !root.contains(document.activeElement)) root.focus(); }, 60);
  return true;
}

let wrappedTimer = 0;
let wrappedWant = null; // the first showing that is waiting for the Dashboard to be in view
/** Plugin unload: the story closes (its clock, observers and timers with it) and the first-showing timer is dropped. */
function wrappedDrop() {
  window.clearTimeout(wrappedTimer);
  wrappedWant = null;
  if (wrappedLive && wrappedLive._close) wrappedLive._close();
}

/** Opens the waiting first showing, but only while its Dashboard is the active, visible view; else it keeps waiting for
 *  the next active-leaf-change or visibilitychange (wired once in wrappedCommand). The month counts as seen once it opened. */
function wrappedAttempt() {
  const w = wrappedWant;
  if (!w || wrappedLive) return;
  if (!w.root.isConnected) { wrappedWant = null; return; } // a later draw asks again
  const active = w.view.app.workspace.getActiveViewOfType ? w.view.app.workspace.getActiveViewOfType(DashboardView) : null;
  if (active !== w.view || document.visibilityState !== 'visible' || !w.root.getClientRects().length) return;
  wrappedWant = null;
  if (!wrappedOpen(w.trades, w.month, w.btn.isConnected ? w.btn : null, w.allTrades)) return;
  const s = w.view.plugin.settings;
  s.wrappedSeen = w.key;
  w.view.plugin.saveData(s);
}

/** The "Vision Wrapped · <Month YYYY>" row on the Dashboard (whenever a month with trades exists). In the first 7 days of a new
 *  month it also opens once by itself for the month just ended, if that month had trades. */
function wrappedHome(view, root, allItems, groups) {
  try {
    const today = wrappedToday(view.plugin.settings.importZoneTo);
    const trades = filterScope(allItems.map((x) => x.trade), view.accountScope, groups);
    const month = wrappedLatestMonth(trades, today);
    if (!month || !root.querySelector(':scope > .tvj-vh-hero')) return;
    const row = createDiv({ cls: 'tvj-wrapped-cta' });
    const btn = row.createEl('button', { cls: 'tvj-wrapped-open', text: `${WRAPPED_NAME} · ${wrappedMonthLabel(month, today)}`, attr: { type: 'button' } });
    btn.addEventListener('click', () => wrappedOpen(trades, month, btn, trades));
    root.querySelector(':scope > .tvj-vh-hero').after(row);
    const ended = wrappedPrevMonth(today);
    // the stored key may be an old week key: wrappedSeenMonth reads those as "no month seen yet"
    if (today.slice(8, 10) <= '07' && wrappedTrades(trades, ended).length && wrappedSeenMonth(view.plugin.settings.wrappedSeen) < ended && !wrappedLive) {
      window.clearTimeout(wrappedTimer);
      wrappedWant = { view, root, trades, month: ended, btn, key: wrappedSeenKey(ended), allTrades: trades };
      wrappedTimer = window.setTimeout(wrappedAttempt, 500);
    }
  } catch (e) { console.error('Vision Wrapped:', e); }
}

/** The command "Vision Wrapped": the latest finished month with trades (this month so far, if that is all there is). */
function wrappedCommand(plugin) {
  plugin.registerEvent(plugin.app.workspace.on('active-leaf-change', () => window.setTimeout(wrappedAttempt, 0)));
  plugin.registerDomEvent(document, 'visibilitychange', wrappedAttempt);
  plugin.addCommand({
    id: 'vision-wrapped', name: WRAPPED_NAME,
    callback: () => openVisionWrapped(plugin),
  });
}
