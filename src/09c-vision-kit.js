// ---------- Vision Kit (vk-): the small parts every Liquid screen is built from. Pure markup, no logic; styled at the end of styles.css ----------

/** A button. kind: 'primary' (solid ink, one per page header) | 'secondary' (hairline) | 'quiet' (text only). `label` is shown as given.
 *  opts.iconOnly: a round icon button (the label stays as aria-label); opts.count: a small number after the label (`.vkCount` to change it);
 *  opts.chev: a quiet chevron after the label. */
function vkButton(parent, label, run, opts = {}) {
  const kind = opts.kind === 'primary' || opts.kind === 'quiet' ? opts.kind : 'secondary';
  const b = parent.createEl('button', { cls: `vk-btn vk-btn--${kind}${opts.iconOnly ? ' vk-btn--icon' : ''}${opts.cls ? ' ' + opts.cls : ''}`, attr: { 'aria-label': opts.aria || label } });
  if (opts.icon) setIcon(b.createSpan({ cls: 'vk-btn-icon' }), opts.icon);
  if (!(opts.iconOnly && opts.icon)) b.createSpan({ cls: 'vk-btn-label', text: label });
  if (opts.count !== undefined && opts.count !== null) b.vkCount = b.createSpan({ cls: 'vk-btn-count', text: String(opts.count) });
  if (opts.chev) setIcon(b.createSpan({ cls: 'vk-btn-chev' }), 'chevron-down');
  if (run) b.addEventListener('click', run);
  return b;
}

/** A small group of round icon-only buttons (prev / today / next). items = [[icon, label, run], ...]; the label is each button's aria-label and tooltip. */
function vkIconRow(parent, items, opts = {}) {
  const row = parent.createDiv({ cls: `vk-iconrow${opts.cls ? ' ' + opts.cls : ''}` });
  for (const [icon, label, run] of items) vkButton(row, label, run, { icon, iconOnly: true }).setAttribute('title', label);
  return row;
}

/** A row of pill tabs. items = [[key, label, icon?], ...]; `go(key)` runs when another tab is picked. Returns the tablist; `.vkTabs` maps key -> button.
 *  opts.size 'm' makes the pills taller; opts.iconOnly keeps only the icon (the label stays as aria-label); opts.again also calls `go` for the tab already chosen (a tab that clears on a second tap). */
function vkTabs(parent, items, current, go, opts = {}) {
  const row = parent.createDiv({ cls: `vk-tabs${opts.size ? ' vk-tabs--' + opts.size : ''}${opts.cls ? ' ' + opts.cls : ''}`, attr: { role: 'tablist' } });
  row.vkTabs = new Map();
  for (const [key, label, icon] of items) {
    const on = key === current;
    const b = row.createEl('button', { cls: `vk-tab${on ? ' is-active' : ''}`, attr: { role: 'tab', 'aria-selected': String(on), 'aria-label': label } });
    if (icon) setIcon(b.createSpan({ cls: 'vk-tab-icon' }), icon);
    if (!(opts.iconOnly && icon)) b.createSpan({ cls: 'vk-tab-text', text: label });
    b.addEventListener('click', () => { if (opts.again || !b.hasClass('is-active')) go(key); });
    row.vkTabs.set(key, b);
  }
  row.vkSet = (key) => vkTabsSet(row, key);
  return row;
}
/** Lights one tab of a vkTabs row (the others go off). */
function vkTabsSet(row, key) {
  for (const [k, b] of row.vkTabs) { b.toggleClass('is-active', k === key); b.setAttribute('aria-selected', String(k === key)); }
}

/** A switch that is vkTabs in the Liquid look and the old segmented control (`tvj-seg`) in Classic. items = [[key, label], ...] (labels already translated);
 *  `go(key)` runs on a tap. opts.aria names the row; opts.role 'tablist' | 'group'; opts.cls kit classes; opts.classic old classes for the Classic row only;
 *  opts.itemCls old classes for each Classic button; opts.on the Classic chosen class (default 'is-on'); opts.pressed adds aria-pressed to Classic buttons.
 *  Returns the row: `.vkTabs` maps key -> button and `.vkSet(key)` lights another key (both looks). */
function vkSwitch(parent, items, current, go, opts = {}) {
  let row;
  if (isLiquid()) {
    row = vkTabs(parent, items, current, go, { cls: opts.cls, size: opts.size, again: opts.again });
    if (opts.aria) row.setAttribute('aria-label', opts.aria);
    if (opts.role === 'group') row.setAttribute('role', 'group');
    row.vkSet = (key) => vkTabsSet(row, key);
    return row;
  }
  const tabs = opts.role === 'tablist';
  const attr = { role: opts.role || 'group' };
  if (opts.aria) attr['aria-label'] = opts.aria;
  row = parent.createDiv({ cls: `tvj-seg${opts.classic ? ' ' + opts.classic : ''}`, attr });
  row.vkTabs = new Map();
  const onCls = opts.on || 'is-on';
  for (const [key, label] of items) {
    const a = {};
    if (tabs) { a.role = 'tab'; a['aria-selected'] = String(key === current); }
    if (opts.pressed) a['aria-pressed'] = String(key === current);
    const b = row.createEl('button', { text: label, cls: `${opts.itemCls ? opts.itemCls + ' ' : ''}${key === current ? onCls : ''}`.trim(), attr: a });
    b.addEventListener('click', () => go(key));
    row.vkTabs.set(key, b);
  }
  row.vkSet = (key) => { for (const [k, b] of row.vkTabs) { b.toggleClass(onCls, k === key); if (tabs) b.setAttribute('aria-selected', String(k === key)); if (opts.pressed) b.setAttribute('aria-pressed', String(k === key)); } };
  return row;
}

/** A mono micro-label. */
function vkLabel(parent, text, cls) { return parent.createSpan({ cls: `vk-label${cls ? ' ' + cls : ''}`, text }); }

/** A soft status chip; tone: 'gain' | 'lose' | 'accent' | '' (neutral). */
function vkChip(parent, text, tone) { return parent.createSpan({ cls: `vk-chip${tone ? ' is-' + tone : ''}`, text }); }

/** A card: optional label and chip in a head row, then a body. Returns the body (the card is its parentElement, also `.vkCard`). */
function vkCard(parent, opts = {}) {
  const card = parent.createEl('section', { cls: `vk-card${opts.cls ? ' ' + opts.cls : ''}`, attr: opts.attr || {} });
  if (opts.label || opts.chip) {
    const head = card.createEl('header', { cls: 'vk-card-head' });
    if (opts.label) vkLabel(head, opts.label);
    if (opts.chip) vkChip(head, opts.chip.text, opts.chip.tone);
  }
  const body = card.createDiv({ cls: 'vk-card-body' });
  body.vkCard = card;
  return body;
}

/** Splits a trailing unit off a figure ("55%" -> ["55", "%"], "2.10R" -> ["2.10", "R"]); anything else comes back whole with no unit. */
function vkUnitSplit(text) {
  const m = /^(.*\d)\s?(%|R|×|x)$/.exec(String(text == null ? '' : text));
  return m ? [m[1], m[2]] : [String(text == null ? '' : text), ''];
}

/** A big number with a quiet line under it. size: 'xl' | 'l' | 'm'; tone: 'gain' | 'lose' (colours the line under it).
 *  opts.unit: a muted suffix after the number; opts.numTone: 'gain' | 'lose' colours the number itself; opts.money: Hide P&L blurs the number. */
function vkFigure(parent, value, sub, opts = {}) {
  const f = parent.createDiv({ cls: `vk-figure vk-figure--${opts.size || 'l'}${opts.tone ? ' is-' + opts.tone : ''}` });
  const num = f.createDiv({ cls: `vk-figure-num${opts.numTone ? ' is-' + opts.numTone : ''}${opts.money ? ' tvj-lq-money' : ''}`, attr: { style: `--tvj-len:${String(value).length + (opts.unit ? 1 : 0)}` } });
  num.appendText(String(value));
  if (opts.unit) num.createSpan({ cls: 'vk-figure-unit', text: opts.unit });
  if (sub) f.createDiv({ cls: 'vk-figure-sub', text: sub });
  f.vkNum = num; // the number's element, for a later setText
  return f;
}

/** One stat in a strip: a micro-label, a figure and a quiet line. opts: size, tone, numTone, money, unit (see vkFigure); opts.open makes the whole stat a button-like link. */
function vkStat(parent, label, value, sub, opts = {}) {
  const [v, u] = opts.unit === undefined ? vkUnitSplit(value) : [value, opts.unit];
  const el = parent.createDiv({ cls: `vk-stat${opts.cls ? ' ' + opts.cls : ''}`, attr: opts.attr || {} });
  vkLabel(el, label);
  el.vkNum = vkFigure(el, v, sub, { size: opts.size || 'l', tone: opts.tone, numTone: opts.numTone, money: opts.money, unit: u }).vkNum;
  return el;
}

/** A thin bar showing a share (0-100) of something; tone: 'gain' | 'lose'. A plain meter, not a range: use vkTrack for fail / start / target. */
function vkMeter(parent, pct, tone) {
  const m = parent.createDiv({ cls: `vk-meter${tone ? ' is-' + tone : ''}`, attr: { role: 'presentation', style: `--w:${Math.max(0, Math.min(100, Math.round(Number.isFinite(pct) ? pct : 0)))}%` } });
  m.createDiv({ cls: 'vk-meter-fill' });
  return m;
}

/** A small line chart: `d` is an SVG path in a W x H box (it draws itself in once). tone: 'gain' | 'lose'. */
function vkSpark(parent, d, { W = 260, H = 54, tone } = {}) {
  const svg = svgEl(parent.createDiv({ cls: 'vk-spark' }), 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  svgEl(svg, 'path', { d, class: `vk-spark-line${tone ? ' is-' + tone : ''}`, pathLength: 1 });
  return svg;
}

/** Where `v` sits between `low` and `high`, as a whole percent clamped to 0-100 (0 when the range is empty). */
function vkPercent(v, low, high) {
  if (!Number.isFinite(v) || !Number.isFinite(low) || !Number.isFinite(high) || high <= low) return 0;
  return Math.round(Math.max(0, Math.min(1, (v - low) / (high - low))) * 100);
}

/** A three-point track: `low` (fail) .. `start` .. `high` (target), with a knob at `now`. labels = { low, start, high }: [value text, caption] each;
 *  a point with no label is left out of the legend. */
function vkTrack(parent, { low, start, high, now, labels = {} }) {
  const t = parent.createDiv({ cls: 'vk-track' });
  const knob = vkPercent(now, low, high), mid = vkPercent(start, low, high);
  const bar = t.createDiv({ cls: 'vk-track-bar', attr: { style: `--start:${mid}%` } });
  bar.createDiv({ cls: 'vk-track-fill', attr: { style: `width:${knob}%` } });
  bar.createDiv({ cls: 'vk-track-knob', attr: { style: `left:${knob}%` } });
  const legend = t.createDiv({ cls: 'vk-track-legend' });
  for (const k of ['low', 'start', 'high']) {
    const l = labels[k];
    if (!l) continue;
    const c = legend.createDiv({ cls: `vk-track-point is-${k}` });
    c.createDiv({ cls: 'vk-track-value', text: l[0] });
    c.createDiv({ cls: 'vk-track-caption', text: l[1] });
  }
  return t;
}

/** Label / value rows with a hairline between them. rows = [[label, value, unit?, tone?, money?], ...]. */
function vkRows(parent, rows) {
  const dl = parent.createEl('dl', { cls: 'vk-rows' });
  for (const [label, value, unit, tone, money] of rows) {
    const r = dl.createDiv({ cls: 'vk-row' });
    r.createEl('dt', { text: label });
    const dd = r.createEl('dd', { cls: `${tone ? 'is-' + tone : ''}${money ? ' tvj-lq-money' : ''}`.trim() });
    dd.appendText(String(value));
    if (unit) dd.createSpan({ cls: 'vk-row-unit', text: unit });
  }
  return dl;
}

/** A table: cols = [header, ...] (a header starting with '>' is right-aligned numbers, the mark is dropped); rows = [[cell, ...], ...].
 *  A cell is text, or { text, tone?, aria?, cls? } (tone 'gain' | 'lose' colours it). A row may carry `.cls`/`.tone` through { cells: [...], cls }. */
function vkTable(parent, cols, rows) {
  const table = parent.createEl('table', { cls: 'vk-table' });
  const heads = cols.map((c) => ({ num: String(c).startsWith('>'), text: String(c).replace(/^>/, '') }));
  const tr = table.createEl('thead').createEl('tr');
  for (const h of heads) tr.createEl('th', { text: h.text, cls: h.num ? 'is-num' : '' });
  const body = table.createEl('tbody');
  for (const row of rows) {
    const cells = Array.isArray(row) ? row : row.cells;
    const r = body.createEl('tr', { cls: !Array.isArray(row) && row.cls ? row.cls : '' });
    cells.forEach((cell, i) => {
      const o = cell !== null && typeof cell === 'object' ? cell : { text: cell };
      const cls = [heads[i] && heads[i].num ? 'is-num' : '', o.tone ? 'is-' + o.tone : '', o.cls || ''].filter(Boolean).join(' ');
      r.createEl('td', { text: String(o.text), cls, attr: o.aria ? { 'aria-label': o.aria } : {} });
    });
  }
  return table;
}

/** A head line over a list: a micro-label on the left and a figure on the right (opts.tone / opts.money like vkFigure's number). */
function vkListHead(parent, label, value, opts = {}) {
  const h = parent.createDiv({ cls: 'vk-listhead' });
  vkLabel(h, label);
  if (value !== undefined && value !== null && value !== '') h.createSpan({ cls: `vk-listhead-num${opts.tone ? ' is-' + opts.tone : ''}${opts.money ? ' tvj-lq-money' : ''}`, text: String(value) });
  return h;
}

/** Hairline rows with a bar between label and value, the bar a share of its row. rows = [{ label, value, pct (0-100), tone?, money?, today?, ahead? }]. */
function vkBarRows(parent, rows) {
  const list = parent.createDiv({ cls: 'vk-barrows' });
  rows.forEach((r, i) => {
    const row = list.createDiv({ cls: `vk-barrow${r.tone ? ' is-' + r.tone : ''}${r.today ? ' is-today' : ''}${r.ahead ? ' is-ahead' : ''}`, attr: { style: `--n:${i};--w:${Math.max(0, Math.min(100, Math.round(r.pct || 0)))}%` } });
    row.createSpan({ cls: 'vk-barrow-label', text: r.label });
    row.createSpan({ cls: 'vk-barrow-bar' });
    row.createSpan({ cls: `vk-barrow-value${r.money ? ' tvj-lq-money' : ''}`, text: String(r.value) });
  });
  return list;
}

/** A labelled form field around a control the caller made (input, select ...). Returns the label element. */
function vkField(parent, label, control) {
  const f = parent.createEl('label', { cls: 'vk-field' });
  vkLabel(f, label);
  if (control) f.appendChild(control);
  return f;
}

/** Gives a Modal the Vision dialog skin (rounded sheet, light title, hairline foot). Every dialog that opens in the Liquid look gets it. */
function vkModalSkin(modal) {
  if (modal.modalEl && modal.modalEl.addClass) modal.modalEl.addClass('vk-modal');
}

/** Dresses a Modal as a Vision dialog: a head with the title (and a sub line) and a foot for the actions. Returns { head, foot }. */
function vkModalShell(modal, title, sub) {
  vkModalSkin(modal);
  const head = modal.contentEl.createDiv({ cls: 'vk-modal-head' });
  head.createEl('h2', { cls: 'vk-modal-title', text: title });
  if (sub) head.createDiv({ cls: 'vk-modal-sub', text: sub });
  const foot = modal.contentEl.createDiv({ cls: 'vk-modal-foot' });
  return { head, foot };
}

/** A chip you tap on and off (tags, mistakes, an account, a grade). `on` is its state; `run()` is called on every tap and the caller sets the new
 *  state with vkToggleSet. opts.tone 'good' | 'bad' tints it when on; opts.title is a tooltip; opts.cls adds classes. */
function vkToggle(parent, label, on, run, opts = {}) {
  const attr = { 'aria-pressed': String(!!on) };
  if (opts.title) attr.title = opts.title;
  const b = parent.createEl('button', { cls: `vk-toggle${on ? ' is-on' : ''}${opts.tone ? ' is-' + opts.tone : ''}${opts.cls ? ' ' + opts.cls : ''}`, text: label, attr });
  if (run) b.addEventListener('click', run);
  return b;
}
/** A chip that does something when tapped (picks a platform, opens a day note, starts a mood): the toggle's look with no on/off state, so no aria-pressed. */
function vkPick(parent, label, run, opts = {}) {
  const b = vkToggle(parent, label, false, run, opts);
  b.removeAttribute('aria-pressed');
  return b;
}
/** Lights or dims a vkToggle (and its aria-pressed). */
function vkToggleSet(b, on) { b.toggleClass('is-on', !!on); b.setAttribute('aria-pressed', String(!!on)); }

/** A notice: a mono label and a line of text on the left, one button on the right. Wraps when the pane is narrow (the button drops under the text).
 *  `action` is the button's label and `run` what it does; opts.cls adds a modifier (is-sample, is-unreviewed). */
function vkNotice(parent, label, text, action, run, opts = {}) {
  const n = parent.createDiv({ cls: `vk-notice${opts.cls ? ' ' + opts.cls : ''}`, attr: { role: 'note' } });
  const body = n.createDiv({ cls: 'vk-notice-text' });
  vkLabel(body, label);
  body.createDiv({ cls: 'vk-notice-body', text });
  if (action) vkButton(n, action, run, { cls: 'vk-notice-go' });
  return n;
}

/** A whole-row button in a list (a setup step): a small mark, then the words. opts.done strikes it through and lights the mark. Returns the button. */
function vkListRow(parent, icon, text, run, opts = {}) {
  const b = parent.createEl('button', { cls: `vk-listrow${opts.done ? ' is-done' : ''}`, attr: { type: 'button' } });
  setIcon(b.createSpan({ cls: 'vk-listrow-mark' }), icon);
  b.createSpan({ cls: 'vk-listrow-text', text });
  if (run) b.addEventListener('click', run);
  return b;
}

/** The top bar's screen row. Its items are vkNavItem buttons; a narrow bar keeps the icons, a phone drops the row (the bottom dock takes over). */
function vkNav(parent, label) {
  return parent.createDiv({ cls: 'vk-nav', attr: { role: 'navigation', 'aria-label': label || '' } });
}
/** One screen in the top bar: a mono word (and its icon, shown when the bar is narrow); the chosen one is a solid ink pill (`is-active`, aria-current). */
function vkNavItem(nav, label, run, opts = {}) {
  const attr = { 'aria-label': opts.aria || label, ...(opts.attr || {}) };
  if (opts.active) attr['aria-current'] = 'page';
  const b = nav.createEl('button', { cls: `vk-nav-item${opts.active ? ' is-active' : ''}${opts.cls ? ' ' + opts.cls : ''}`, attr });
  if (opts.icon) setIcon(b.createSpan({ cls: 'vk-nav-icon' }), opts.icon);
  if (opts.label !== false) b.createSpan({ cls: 'vk-nav-label', text: label });
  if (run) b.addEventListener('click', run);
  return b;
}

/** The floating dock's action: the icon above a mono word; `badge` is a small count (the trades to review). */
function vkDockItem(dock, icon, label, run, badge) {
  const b = dock.createEl('button', { cls: 'vk-dock-item', attr: { 'aria-label': label } });
  setIcon(b.createSpan({ cls: 'vk-dock-icon' }), icon);
  b.createSpan({ cls: 'vk-dock-label', text: label });
  if (badge) b.createSpan({ cls: 'vk-dock-badge', text: String(badge) });
  if (run) b.addEventListener('click', run);
  return b;
}
/** A hairline between the dock's groups. */
function vkDockSep(dock) { return dock.createSpan({ cls: 'vk-dock-sep', attr: { 'aria-hidden': 'true' } }); }
/** The phone tab bar's tab: the same icon over a word; the chosen one is a solid ink pill (`is-on`, aria-current). */
function vkDockTab(dock, icon, label, run, on, badge) {
  const attr = { 'aria-label': label };
  if (on) attr['aria-current'] = 'page';
  const b = dock.createEl('button', { cls: `vk-dock-tab${on ? ' is-on' : ''}`, attr });
  setIcon(b.createSpan({ cls: 'vk-dock-icon' }), icon);
  b.createSpan({ cls: 'vk-dock-label', text: label });
  if (badge) b.createSpan({ cls: 'vk-dock-badge', text: String(badge) });
  if (run) b.addEventListener('click', run);
  return b;
}
/** The round New trade button of the phone tab bar. */
function vkDockFab(dock, icon, label, run) {
  const b = dock.createEl('button', { cls: 'vk-dock-fab', attr: { 'aria-label': label } });
  setIcon(b, icon);
  if (run) b.addEventListener('click', run);
  return b;
}

/** `text` into `el` with its one important word in the italic serif. `words` are the choices (one per language); the first
 *  found in `text` is marked, and the text goes in plain when none is. */
function vkEmphasise(el, text, words) {
  const low = String(text).toLowerCase();
  for (const w of words) {
    const i = low.lastIndexOf(w.toLowerCase());
    if (i < 0) continue;
    if (i) el.appendText(text.slice(0, i));
    el.createEl('em', { cls: 'vk-em', text: text.slice(i, i + w.length) });
    if (i + w.length < text.length) el.appendText(text.slice(i + w.length));
    return el;
  }
  el.appendText(text);
  return el;
}

/** Hover tooltips stay off on anything with visible text, inputs, charts, tick rulers, and inside the Journal /
 *  Trade Overview / Filter Sheet so Obsidian never pops noisy black bubbles while hovering around.
 *  aria-label stays intact for screen readers; Obsidian skips its bubble when --no-tooltip is "true". */
function iconTipsOnly(target) {
  for (let el = target; el && el.getAttribute && el !== document.body; el = el.parentElement) {
    const title = el.getAttribute('title');
    if (title === null && el.getAttribute('aria-label') === null) continue;
    if (!el.closest('[class*="tvj-"]:not(body):not(html), [class*="vk-"]:not(body):not(html)')) continue;
    const tag = (el.tagName || '').toUpperCase();
    const words = !!(el.textContent || '').trim();
    const hasDom = typeof el.matches === 'function';
    const quiet = words
      || tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || tag === 'SVG' || tag === 'CANVAS'
      || (hasDom && (el.matches('.tvj-vh-tick, .tvj-vh-ruler-bars, .tvj-liquid-brand, .tvj-daily-marks, [role="group"], [role="list"]')
        || !!el.closest('.tvj-lq-journal, .tvj-trade-overview, .tvj-filter-sheet')));
    if (quiet && title !== null) el.removeAttribute('title');
    el.style.setProperty('--no-tooltip', quiet ? 'true' : 'false');
  }
}
