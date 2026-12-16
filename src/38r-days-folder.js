// ---------- Vision: the trade folder, the last ten trading days (or weeks) as slices on the Dashboard ----------
// Main draws it in a glass tile with the theme's up and down colours (the lab's black-and-white home is left out).
/** Monday of the week a 'YYYY-MM-DD' day falls in, as 'YYYY-MM-DD'. */
function labWeekStart(day) {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** The last `n` groups that have trades, oldest first: key (a day, or a week's Monday), net, trade count, wins and losses.
 *  `by` is 'day' (default) or 'week' (Monday-start). `day` is kept as the key so a day's slice opens that day. */
function labRecentDays(trades, n = 10, by = 'day') {
  const groups = new Map();
  for (const t of trades) {
    if (!t || !t.date) continue;
    const key = by === 'week' ? labWeekStart(t.date) : t.date;
    const d = groups.get(key) || { day: key, net: 0, n: 0, wins: 0, losses: 0 };
    const p = netPnl(t);
    d.net += p; d.n += 1;
    if (p > 0) d.wins += 1; else if (p < 0) d.losses += 1;
    groups.set(key, d);
  }
  return [...groups.values()].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-n);
}

/** Day or Week, kept in the plugin's settings (data.json), not in the browser's storage. */
const labDaysMode = () => { const p = labPlugin(); return p && p.settings.labDaysBy === 'week' ? 'week' : 'day'; };

/** The trades the hero card shows: the same account scope and period as the base Dashboard (renderLiquidHome). */
const labScoped = (view, allItems, groups) => filterScope(filterPeriod(allItems.map((x) => x.trade), view.period), view.accountScope, groups);

/** "1 trade", "2 trades" (Vietnamese has one form). */
const labTrades = (n) => `${n} ${LANG === 'vi' ? 'lệnh' : n === 1 ? 'trade' : 'trades'}`;

/** Whole amounts in both modes (a week's sum would otherwise show cents while a day's does not). */
const labWhole = (n) => money(Math.round(n));

/** The last ten trading days (or weeks) as slices; the open one shows its day. Click on a day opens that day's review
 *  (on a touch screen the first tap opens the slice, the next tap opens the review). Arrow keys, Home and End move between
 *  slices. A Day / Week toggle beside the count switches the slices and draws them again. A week's slices only show. */
function labDays(view, parent, trades) {
  if (labRecentDays(trades, 10).length < 2) return;
  const wrap = parent.createDiv({ cls: 'tvj-lab-days tvj-vh-glass' }); // the Dashboard's one glass recipe
  const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';
  const draw = () => {
    const weekly = labRecentDays(trades, 10, 'week').length > 1; // one week would be a single slice: days are shown instead
    const mode = weekly ? labDaysMode() : 'day';
    const days = labRecentDays(trades, 10, mode);
    wrap.empty();
    wrap.dataset.by = mode;
    const head = wrap.createDiv({ cls: 'tvj-lab-days-head' });
    const idx = head.createSpan({ cls: 'tvj-lab-days-idx' });
    head.createSpan({ cls: 'tvj-lab-days-sep', text: '/' });
    head.createSpan({ cls: 'tvj-lab-days-total', text: String(days.length).padStart(2, '0') });
    const toggle = head.createDiv({ cls: 'tvj-lab-days-by', attr: { role: 'group', 'aria-label': labSay('Group by', 'Nhóm theo') } });
    for (const [key, name] of [['day', labSay('Day', 'Ngày')], ['week', labSay('Week', 'Tuần')]]) {
      const b = toggle.createEl('button', { text: name, attr: { 'aria-pressed': String(mode === key) } });
      if (key === 'week' && !weekly) b.disabled = true;
      b.addEventListener('click', () => {
        const p = labPlugin();
        if (mode === key || !p) return;
        p.settings.labDaysBy = key;
        p.saveData(p.settings);
        draw();
      });
    }
    const row = wrap.createDiv({ cls: 'tvj-lab-days-row', attr: { role: 'list' } });
    const most = Math.max(1, ...days.map((d) => Math.abs(d.net)));
    let how = 'mouse'; // what the last press was: a touch peeks first, a key or a mouse opens at once
    const slices = days.map((d, i) => {
      const s = row.createDiv({ cls: `tvj-lab-day${d.net < 0 ? ' is-down' : ''}${mode === 'week' ? ' is-week' : ''}`, attr: { role: 'listitem', style: `--h:${Math.round(Math.abs(d.net) / most * 100)}%` } });
      const when = new Date(`${d.day}T12:00:00`);
      const lead = mode === 'week' ? `${labSay('Week of', 'Tuần')} ` : '';
      const name = `${lead}${when.toLocaleDateString(loc, { weekday: 'long', month: 'long', day: 'numeric' })}: ${labWhole(d.net)}, ${labTrades(d.n)}`;
      // a day is one button filling its slice; a week only shows (no button, not in the tab order)
      const face = mode === 'day' ? s.createEl('button', { cls: 'tvj-lab-day-btn', attr: { type: 'button', 'aria-label': name } }) : s;
      if (mode === 'week') s.setAttr('aria-label', name);
      face.createSpan({ cls: 'tvj-lab-day-no', text: String(i + 1).padStart(3, '0') });
      face.createSpan({ cls: 'tvj-lab-day-bar' });
      const open = face.createDiv({ cls: 'tvj-lab-day-open' });
      open.createDiv({ cls: 'tvj-lab-day-date', text: lead + when.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' }) });
      open.createDiv({ cls: 'tvj-lab-day-net tvj-lq-money', text: labWhole(d.net) });
      const meta = open.createDiv({ cls: 'tvj-lab-day-meta' });
      for (const [k, v] of [[labSay('Trades', 'Lệnh'), d.n], [labSay('Won', 'Thắng'), d.wins], [labSay('Lost', 'Thua'), d.losses]]) {
        const m = meta.createDiv();
        m.createSpan({ cls: 'tvj-lab-count-label', text: k });
        m.createSpan({ text: String(v) });
      }
      face.addEventListener('pointerdown', (e) => { how = e.pointerType === 'touch' || e.pointerType === 'pen' ? 'touch' : 'mouse'; });
      face.addEventListener('keydown', () => { how = 'key'; });
      face.addEventListener('click', () => {
        if (mode !== 'day') { pick(i); return; }
        if (how === 'touch' && !s.hasClass('is-open')) { pick(i); return; }
        new DayReviewModal(view.app, view.plugin, d.day, view.plugin.todayScope(), 'review').open();
      });
      return { s, face };
    });
    let on = -1;
    function pick(i) {
      if (i === on) return;
      const was = on;
      on = i;
      slices.forEach(({ s, face }, j) => { s.toggleClass('is-open', j === i); if (mode === 'day') face.tabIndex = j === i ? 0 : -1; });
      const text = String(i + 1).padStart(2, '0');
      idx.setText(text);
      // the old number leaves before the new one comes in, so only one is ever in view
      if (was >= 0 && labMotion()) labSwap(idx, String(was + 1).padStart(2, '0'), 160);
    }
    slices.forEach(({ s, face }, i) => {
      s.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') pick(i); });
      face.addEventListener('focus', () => pick(i));
    });
    if (mode === 'day') {
      row.addEventListener('keydown', (e) => {
        const at = slices.findIndex(({ face }) => face === document.activeElement);
        if (at < 0) return;
        const to = { ArrowLeft: at - 1, ArrowUp: at - 1, ArrowRight: at + 1, ArrowDown: at + 1, Home: 0, End: slices.length - 1 }[e.key];
        if (to === undefined) return;
        e.preventDefault();
        const next = slices[Math.max(0, Math.min(slices.length - 1, to))];
        next.face.focus();
      });
    }
    pick(slices.length - 1);
  };
  draw();
}

/** The trade folder (days or weeks as slices) of the shown trades: before the Dashboard's lower part, or in Priority
 *  (which has none) under the session's head. Nothing when the scope has fewer than two days. */
function labDaysHome(view, root, allItems, groups) {
  const host = createDiv();
  labDays(view, host, labScoped(view, allItems, groups));
  const folder = host.firstChild;
  if (!folder) return;
  const lower = root.querySelector(':scope > .tvj-vh-lower');
  const hud = root.querySelector(':scope > .tvj-vh-hud');
  if (lower) lower.before(folder);
  else if (hud) hud.after(folder);
  else root.appendChild(folder);
}

/** The Day/Week choice and the month Wrapped last opened used to live in the browser's storage; they live in the plugin's
 *  settings now. Moves what is there once (the newest seen wins; an old week key is replaced by a month key once one is stored), then clears it. */
function labMigrate(plugin) {
  try {
    const store = window.localStorage, s = plugin.settings;
    let changed = false;
    const by = store.getItem('tvj-lab-days');
    if (by !== null) { if (by === 'week' && s.labDaysBy !== 'week') { s.labDaysBy = 'week'; changed = true; } store.removeItem('tvj-lab-days'); }
    const keys = Object.keys(store).filter((k) => k.startsWith('vision-wrap-seen-')).sort();
    if (keys.length) {
      const newest = keys[keys.length - 1];
      if (!wrappedSeenMonth(s.wrappedSeen) && newest > (s.wrappedSeen || '')) { s.wrappedSeen = newest; changed = true; }
      keys.forEach((k) => store.removeItem(k));
    }
    if (changed) plugin.saveData(s);
  } catch (e) { /* storage may be blocked: the settings' defaults stand */ }
}
