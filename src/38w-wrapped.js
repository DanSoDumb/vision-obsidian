// ---------- Vision Wrapped: a full-pane story of the week (overlay). Uses only the helpers in 38v. ----------
// Cards sit in a horizontal snap track; a bar of segments on top auto-advances (4.2s a card, paused on hold, Space,
// or while the Share popup is open); each card enters with a colour wipe, kinetic backdrop rings, rising headline mask,
// scrambling number, rhythm skyline bars, and gradient SVG curve.
const WRAPPED_EASE = 'cubic-bezier(.26,1,.48,1)';
const WRAPPED_MS = 4200;
let wrappedLive = null;

/** The value of a cubic bezier easing (x1,y1,x2,y2) at time t (0..1): bisection on x. */
function wrappedBezier(x1, y1, x2, y2, t) {
  const at = (a, b, u) => 3 * a * u * (1 - u) * (1 - u) + 3 * b * u * u * (1 - u) + u * u * u;
  let lo = 0, hi = 1;
  for (let i = 0; i < 20; i++) { const mid = (lo + hi) / 2; if (at(x1, x2, mid) < t) lo = mid; else hi = mid; }
  return at(y1, y2, (lo + hi) / 2);
}

/** Popup dialog to choose which Vision Wrapped slide/screen to share, pick size & colour field, and copy or save. */
class WrappedShareModal extends ThemedModal {
  constructor(app, plugin, story, initialIndex = 0, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.story = story;
    this.index = Math.max(0, Math.min((story.cards || []).length - 1, initialIndex));
    this.sizeKey = 'poster'; // 'poster' (4:5) | 'story' (9:16)
    this.palette = 'slide';  // 'slide' | 'night' | 'cream' | 'cobalt' | 'sage'
    this.maskMoney = !!(plugin && plugin.settings && plugin.settings.hideMoney);
    this.allTrades = opts.allTrades || [];
    this.monday = opts.monday || '';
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
    const buildStory = () => (this.maskMoney && this.allTrades.length && this.monday
      ? wrappedStory(this.allTrades, this.monday, () => '••••', { useR: true })
      : this.story);

    const shell = contentEl.createDiv({ cls: 'tvj-vc-shell' });
    const stage = shell.createDiv({ cls: 'tvj-vc-stage' });
    const preview = stage.createDiv({ cls: 'tvj-vc-preview' });
    const canvas = preview.createEl('canvas', { cls: 'tvj-vc-canvas tvj-wrapped-share-canvas' });
    const side = shell.createDiv({ cls: 'tvj-vc-side' });
    const controls = side.createDiv({ cls: 'tvj-vc-controls' });

    const sizes = { poster: [1080, 1350], story: [1080, 1920] };
    const draw = () => {
      const curStory = buildStory();
      const card = (curStory.cards && curStory.cards[this.index]) || curStory.meta;
      const [w, h] = sizes[this.sizeKey] || sizes.poster;
      drawWrappedShareCard(canvas, card, {
        w, h,
        palette: this.palette,
        meta: curStory.meta,
        holder: plugin && plugin.settings ? plugin.settings.profileName : '',
        settings: plugin && plugin.settings,
      });
    };

    // 1. Choose which screen to share
    const scrRow = controls.createDiv({ cls: 'tvj-vc-row tvj-wrapped-pick-row' });
    scrRow.createDiv({ cls: 'tvj-tf-label', text: tx('Screen') });
    const picks = scrRow.createDiv({ cls: 'tvj-wrapped-picks' });
    const cards = this.story.cards || [];
    const pickButtons = cards.map((c, idx) => {
      const b = picks.createEl('button', {
        cls: `vk-toggle${idx === this.index ? ' is-on' : ''}`,
        text: `${String(idx + 1).padStart(2, '0')} ${c.headline}`,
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

    // 3. Colour field
    const colRow = controls.createDiv({ cls: 'tvj-vc-row' });
    colRow.createDiv({ cls: 'tvj-tf-label', text: tx('Colour') });
    const colOpts = [['slide', tx('Slide')], ...WRAPPED_POSTER_PALETTES.map(([id, lbl]) => [id, tx(lbl)])];
    const swCol = vkSwitch(colRow, colOpts, this.palette, (v) => {
      this.palette = v;
      if (swCol && swCol.vkSet) swCol.vkSet(v);
      draw();
    });

    // 4. Money mask toggle (unless global Hide P&L already hides it)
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
        meta: curStory.meta,
        holder: plugin && plugin.settings ? plugin.settings.profileName : '',
        settings: plugin && plugin.settings,
      });
      return sheet;
    };
    actions.createEl('button', { text: tx('Copy image'), cls: 'mod-cta' }).addEventListener('click', async () => {
      await copyCanvas(await sharp(), wrSay('Wrapped card copied to the clipboard.', 'Đã sao chép thẻ Wrapped vào bộ nhớ tạm.'));
    });
    actions.createEl('button', { text: tx('Save to vault') }).addEventListener('click', async () => {
      const c = (this.story.cards && this.story.cards[this.index]) || {};
      const name = `${this.monday || 'wrapped'} ${String(c.kind || 'recap')}`;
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
  const monday = opts.monday || wrappedLatestMonday(trades, wrappedToday(zone));
  if (!monday || !wrappedOpen(trades, monday, opts.opener || (typeof document !== 'undefined' ? document.activeElement : null), trades)) {
    new Notice(wrSay('No trades in your last trading week, so there is no Vision Wrapped yet.', 'Chưa có lệnh nào trong tuần giao dịch gần nhất nên chưa có Vision Wrapped.'));
    return false;
  }
  return true;
}

function wrappedOpen(allTrades, monday, opener, weekListTrades) {
  if (wrappedLive || typeof document === 'undefined') return false;
  // Hide P&L: no amount in the story, on screen or read aloud (the overlay sits outside the Dashboard's blur)
  const plugin = labPlugin();
  const hidden = !!(plugin && plugin.settings.hideMoney);
  const story = wrappedStory(allTrades, monday, hidden ? () => '••••' : money, { useR: hidden });
  const { cards } = story;
  if (!cards.length) return false;
  const weeks = wrappedWeeks(weekListTrades || allTrades);
  const wIdx = weeks.indexOf(monday);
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
  if (weeks.length > 1 && wIdx >= 0) {
    const nav = topLeft.createDiv({ cls: 'tvj-wrapped-weeknav' });
    const prevW = nav.createEl('button', { cls: 'tvj-wrapped-icon', text: '‹', attr: { type: 'button', 'aria-label': wrSay('Previous week', 'Tuần trước') } });
    prevW.disabled = wIdx + 1 >= weeks.length;
    nav.createSpan({ cls: 'tvj-wrapped-weeklbl', text: wrappedWeekLabel(monday) });
    const nextW = nav.createEl('button', { cls: 'tvj-wrapped-icon', text: '›', attr: { type: 'button', 'aria-label': wrSay('Next week', 'Tuần sau') } });
    nextW.disabled = wIdx <= 0;
    const switchWeek = (to) => { close(); wrappedOpen(allTrades, to, back, weekListTrades); };
    prevW.addEventListener('click', () => { if (weeks[wIdx + 1]) switchWeek(weeks[wIdx + 1]); });
    nextW.addEventListener('click', () => { if (wIdx > 0 && weeks[wIdx - 1]) switchWeek(weeks[wIdx - 1]); });
  } else {
    topLeft.createSpan({ cls: 'tvj-wrapped-weeklbl', text: wrappedWeekLabel(monday) });
  }

  let cur = 0, elapsed = 0, hoverUi = false, hold = false, paused = false, modalPause = false, heldAt = 0, scramble = 0, moving = 0, tween = 0;
  const topRight = top.createDiv({ cls: 'tvj-wrapped-top-right' });
  const openShareDialog = (idx = cur) => {
    if (!plugin || !plugin.app) return;
    modalPause = true;
    new WrappedShareModal(plugin.app, plugin, story, idx, {
      allTrades, monday,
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
  let svgSeq = 0;
  const parts = cards.map((c, i) => {
    const el = track.createDiv({ cls: `tvj-wrapped-card is-${c.kind}`, attr: { role: 'group', 'aria-roledescription': wrSay('card', 'thẻ'), 'aria-label': `${i + 1} / ${cards.length}: ${c.headline}` } });
    el.style.setProperty('--w-bg', c.bg); el.style.setProperty('--w-fg', c.fg);
    el.style.setProperty('--w-glow', c.glow || 'rgba(90,212,154,0.22)');
    el.style.setProperty('--w-accent', c.accent || c.fg);
    const field = el.createDiv({ cls: 'tvj-wrapped-field' });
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

    let barEls = [];
    if (c.bars && c.bars.length) {
      const bars = body.createDiv({ cls: 'tvj-wrapped-bars' });
      barEls = c.bars.map((b) => {
        const col = bars.createDiv({ cls: `tvj-wrapped-barcol is-${b.sign}` });
        const fillWrap = col.createDiv({ cls: 'tvj-wrapped-barwrap' });
        const pillar = fillWrap.createDiv({ cls: 'tvj-wrapped-pillar' });
        pillar.style.setProperty('--h', `${b.pct}%`);
        col.createDiv({ cls: `tvj-wrapped-barval${b.money ? ' tvj-lq-money' : ''}`, text: b.val });
        col.createDiv({ cls: 'tvj-wrapped-barlbl', text: b.label });
        return pillar;
      });
    }

    let path = null;
    if (c.trades.length > 1 && ['day', 'best', 'busy', 'end', 'intro'].includes(c.kind)) {
      const p = wrappedPath(c.trades);
      const gid = `tvj-wg-${++svgSeq}`;
      const svg = svgEl(body.createDiv({ cls: 'tvj-wrapped-plot' }), 'svg', { viewBox: '0 0 1000 240', role: 'img', 'aria-label': wrSay('Cumulative P&L', 'Lãi lỗ lũy kế') });
      const defs = svgEl(svg, 'defs', {});
      const grad = svgEl(defs, 'linearGradient', { id: gid, x1: '0', y1: '0', x2: '0', y2: '1' });
      svgEl(grad, 'stop', { offset: '0%', 'stop-color': 'currentColor', 'stop-opacity': '0.28' });
      svgEl(grad, 'stop', { offset: '100%', 'stop-color': 'currentColor', 'stop-opacity': '0' });
      svgEl(svg, 'line', { x1: 0, x2: 1000, y1: p.zero, y2: p.zero, class: 'tvj-wrapped-zero' });
      if (p.xy.length > 1) {
        const areaD = `${p.d} L${p.xy[p.xy.length - 1][0].toFixed(1)},${p.zero.toFixed(1)} L${p.xy[0][0].toFixed(1)},${p.zero.toFixed(1)} Z`;
        svgEl(svg, 'path', { d: areaD, fill: `url(#${gid})`, class: 'tvj-wrapped-area' });
      }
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
    return { el, field, num, vis, head, sub, path, barEls, c };
  });

  // Left/right desktop navigation arrows so stepping slides feels instant & explicit
  const prevArrow = root.createEl('button', { cls: 'tvj-wrapped-arrow is-prev', attr: { type: 'button', 'aria-label': wrSay('Previous card', 'Thẻ trước') } });
  setIcon(prevArrow, 'chevron-left');
  const nextArrow = root.createEl('button', { cls: 'tvj-wrapped-arrow is-next', attr: { type: 'button', 'aria-label': wrSay('Next card', 'Thẻ sau') } });
  setIcon(nextArrow, 'chevron-right');
  prevArrow.addEventListener('click', (e) => { e.stopPropagation(); go(cur - 1); });
  nextArrow.addEventListener('click', (e) => { e.stopPropagation(); go(cur + 1); });

  const width = () => track.clientWidth || 1;
  const togglePause = () => {
    paused = !paused;
    pauseBtn.empty();
    setIcon(pauseBtn, paused ? 'play' : 'pause');
    pauseBtn.setAttribute('aria-label', paused ? wrSay('Play story', 'Tiếp tục') : wrSay('Pause story', 'Tạm dừng'));
  };
  pauseBtn.addEventListener('click', togglePause);

  const paint = () => { // the last card's segment shows full: the story has ended there
    root.style.setProperty('--w-fg', cards[cur].fg); root.style.setProperty('--w-bg', cards[cur].bg);
    root.style.setProperty('--w-glow', cards[cur].glow || 'rgba(90,212,154,0.22)');
    fills.forEach((f, i) => { f.style.transform = `scaleX(${i < cur || ((reduced() || cur === last) && i === cur) ? 1 : i === cur ? Math.min(1, elapsed / WRAPPED_MS) : 0})`; });
    prevArrow.disabled = cur <= 0;
    nextArrow.disabled = cur >= last;
  };

  // ----- one card entering: wipe, rising headline, scrambling number, bar grow, drawn line -----
  const enter = (i, from) => {
    const p = parts[i];
    const token = ++scramble;
    p.vis.setText(p.c.value);
    if (reduced()) return;
    track.style.background = cards[from].bg;
    p.field.animate({ clipPath: ['inset(0 100% 0 0)', 'inset(0 0 0 0)'] }, { duration: 400, easing: WRAPPED_EASE, fill: 'backwards' });
    p.head.animate({ transform: ['translateY(105%)', 'none'] }, { duration: 500, delay: 120, easing: WRAPPED_EASE, fill: 'backwards' });
    p.sub.animate({ opacity: [0, 1], transform: ['translateY(10px)', 'none'] }, { duration: 420, delay: 240, easing: WRAPPED_EASE, fill: 'backwards' });
    if (p.barEls && p.barEls.length) {
      p.barEls.forEach((b, k) => b.animate({ transform: ['scaleY(0)', 'scaleY(1)'] }, { duration: 460, delay: 180 + k * 55, easing: WRAPPED_EASE, fill: 'backwards' }));
    }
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

  // ----- moving: our own tween, so the slide takes 400ms on the same ease as the wipe -----
  const slide = (to) => {
    const id = ++tween, from = track.scrollLeft, dest = to * width();
    window.clearTimeout(moving);
    if (reduced() || Math.abs(dest - from) < 2) { track.scrollLeft = dest; return; }
    track.classList.add('is-moving');
    const t0 = performance.now();
    const done = () => { if (id !== tween) return; track.scrollLeft = dest; track.classList.remove('is-moving'); };
    const step = () => {
      if (id !== tween) return;
      const t = Math.min(1, (performance.now() - t0) / 400);
      track.scrollLeft = from + (dest - from) * wrappedBezier(0.26, 1, 0.48, 1, t);
      if (t < 1) window.requestAnimationFrame(step); else done();
    };
    window.requestAnimationFrame(step);
    moving = window.setTimeout(done, 460);
  };
  function go(i) {
    const n = Math.max(0, Math.min(last, i));
    if (n === cur && i !== 0) return;
    const from = cur;
    cur = n; elapsed = 0;
    paint();
    slide(n);
    if (n !== from || i === 0) enter(n, from);
  }
  // a swipe or a trackpad scroll lands on a card by itself
  let settle = 0;
  track.addEventListener('scroll', () => {
    if (track.classList.contains('is-moving')) return;
    window.clearTimeout(settle);
    settle = window.setTimeout(() => {
      const i = Math.max(0, Math.min(last, Math.round(track.scrollLeft / width())));
      if (i !== cur) { const from = cur; cur = i; elapsed = 0; paint(); enter(i, from); }
    }, 90);
  }, { passive: true });
  const watchSize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { track.scrollLeft = cur * width(); }) : null;
  if (watchSize) watchSize.observe(track);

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
    hold = true; heldAt = performance.now();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((e) => root.addEventListener(e, () => { hold = false; hoverUi = false; }));
  // tap the left half for the card before, the right half for the next (a long press only pauses)
  track.addEventListener('click', (e) => {
    if (e.target.closest('button') || performance.now() - heldAt > 300) return;
    const r = track.getBoundingClientRect();
    go(e.clientX < r.left + r.width / 2 ? cur - 1 : cur + 1);
  });

  // ----- keys, focus -----
  function close() {
    window.clearInterval(clock); window.clearTimeout(settle); window.clearTimeout(moving); tween++; scramble++;
    if (watchSize) watchSize.disconnect();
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
 *  the next active-leaf-change or visibilitychange (wired once in wrappedCommand). The week counts as seen once it opened. */
function wrappedAttempt() {
  const w = wrappedWant;
  if (!w || wrappedLive) return;
  if (!w.root.isConnected) { wrappedWant = null; return; } // a later draw asks again
  const active = w.view.app.workspace.getActiveViewOfType ? w.view.app.workspace.getActiveViewOfType(DashboardView) : null;
  if (active !== w.view || document.visibilityState !== 'visible' || !w.root.getClientRects().length) return;
  wrappedWant = null;
  if (!wrappedOpen(w.trades, w.monday, w.btn.isConnected ? w.btn : null, w.allTrades)) return;
  const s = w.view.plugin.settings;
  s.wrappedSeen = w.key;
  w.view.plugin.saveData(s);
}

/** The "Vision Wrapped · <week>" row on the Dashboard (whenever a trading week exists; auto-opens once on weekends). */
function wrappedHome(view, root, allItems, groups) {
  try {
    const today = wrappedToday(view.plugin.settings.importZoneTo);
    const trades = filterScope(allItems.map((x) => x.trade), view.accountScope, groups);
    const monday = wrappedLatestMonday(trades, today);
    if (!monday || !root.querySelector(':scope > .tvj-vh-hero')) return;
    const row = createDiv({ cls: 'tvj-wrapped-cta' });
    const btn = row.createEl('button', { cls: 'tvj-wrapped-open', text: `${WRAPPED_NAME} · ${wrappedWeekLabel(monday)}`, attr: { type: 'button' } });
    btn.addEventListener('click', () => wrappedOpen(trades, monday, btn, trades));
    root.querySelector(':scope > .tvj-vh-hero').after(row);
    const weekMon = wrappedMonday(today);
    const key = wrappedSeenKey(weekMon);
    if (wrappedIsWeekend(today) && wrappedTrades(trades, weekMon).length && (view.plugin.settings.wrappedSeen || '') < key && !wrappedLive) {
      window.clearTimeout(wrappedTimer);
      wrappedWant = { view, root, trades, monday: weekMon, btn, key, allTrades: trades };
      wrappedTimer = window.setTimeout(wrappedAttempt, 500);
    }
  } catch (e) { console.error('Vision Wrapped:', e); }
}

/** The command "Vision Wrapped": the week Wrapped shows; a quiet week falls back to the latest week that had trades. */
function wrappedCommand(plugin) {
  plugin.registerEvent(plugin.app.workspace.on('active-leaf-change', () => window.setTimeout(wrappedAttempt, 0)));
  plugin.registerDomEvent(document, 'visibilitychange', wrappedAttempt);
  plugin.addCommand({
    id: 'vision-wrapped', name: WRAPPED_NAME,
    callback: () => openVisionWrapped(plugin),
  });
}
