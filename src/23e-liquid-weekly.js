// ---------- Liquid Journal: the Weekly page (LiquidJournal's Weekly Journal) ----------
// A week is Monday to Sunday. The numbers fill themselves from the trades; the reflection and notes are yours and are
// kept in the plugin's data (settings.weekly, by the Monday's date).

const weekMonday = (iso) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return isoDay(d); };
const weekAdd = (iso, n) => { const d = new Date(`${iso}T12:00:00`); d.setDate(d.getDate() + n); return isoDay(d); };

JournalView.prototype.renderWeekly = function (root, items, groups) {
  const plugin = this.plugin, settings = plugin.settings;
  const weeklyData = settings.weekly && typeof settings.weekly === 'object' ? settings.weekly : {}; // reading never writes: settings.weekly is created by the first reflection typed
  const hidden = !!settings.hideMoney, cash = (n) => money(Math.round(n));
  const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';
  const today = isoDay(new Date()), thisMon = weekMonday(today);
  const mon = this.weekStart && /^\d{4}-\d{2}-\d{2}$/.test(this.weekStart) ? weekMonday(this.weekStart) : thisMon;
  const sun = weekAdd(mon, 6);
  const all = items.map((x) => x.trade);
  const trades = filterScope(all, this.accountScope, groups);
  const inWeek = (m) => trades.filter((t) => t.date >= m && t.date <= weekAdd(m, 6));
  const filters = root.createDiv({ cls: 'tvj-filters' });
  plugin.scopeSelect(filters, all, groups, this.accountScope, (v) => { this.accountScope = v; this.render(); });

  const wk = inWeek(mon), ws = computeStats(wk);
  const reflected = (m) => { const e = weeklyData[m]; return !!(e && e.reflection && e.reflection.trim()); };
  const reviewedDays = plugin.dayReviewDates(this.accountScope);
  const days = [0, 1, 2, 3, 4].map((i) => weekAdd(mon, i));
  const go = (m) => smoothly(() => { this.weekStart = m; this.render(); }, 'tab');
  const fmt = (d, o) => new Date(`${d}T12:00:00`).toLocaleDateString(loc, o);
  const range = (m) => { const a = new Date(`${m}T12:00:00`), b = new Date(`${weekAdd(m, 6)}T12:00:00`); return a.getMonth() === b.getMonth() ? `${fmt(m, { month: 'short', day: 'numeric' })} - ${b.getDate()}` : `${fmt(m, { month: 'short', day: 'numeric' })} - ${fmt(weekAdd(m, 6), { month: 'short', day: 'numeric' })}`; };

  const page = root.createDiv({ cls: 'tvj-lq-weekly' });
  // Vision's statement hero: one centred sentence, one accent word (placeholder copy for now)
  if (isLiquid()) { const st = page.createDiv({ cls: 'tvj-vh-statement' }); st.appendText(`${tx('Look back on the week')} `); st.createEl('em', { text: tx('honestly') }); st.appendText('.'); }
  // the week: number, dates, result, record, days reviewed
  const head = page.createDiv({ cls: 'tvj-lq-home-card tvj-lq-week-head' });
  const left = head.createDiv();
  left.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('Week') });
  left.createDiv({ cls: 'tvj-lq-week-num', text: String(isoWeek(mon)) });
  left.createDiv({ cls: 'tvj-lq-home-sub', text: `${range(mon)}, ${mon.slice(0, 4)}` });
  vkIconRow(head, [['chevron-left', 'Previous week', weekAdd(mon, -7)], ['calendar-check', 'This week', thisMon], ['chevron-right', 'Next week', weekAdd(mon, 7)]].map(([icon, label, to]) => [icon, tx(label), () => go(to)]), { cls: 'vk-iconrow--end' });
  const facts = head.createDiv({ cls: 'tvj-lq-week-facts' });
  const fact = (label, text, cls) => { const f = facts.createDiv(); f.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx(label) }); f.createDiv({ cls: `tvj-lq-week-fact ${cls || ''}`, text }); };
  fact('Week P&L', wk.length ? cash(ws.net) : '$0', `${lqTone(ws.net)} tvj-lq-money`);
  fact('Record', `${ws.wins}W · ${ws.losses}L · ${Math.round(ws.winRate)}% ${tx('WR')}`);
  fact('Days reviewed', `${days.filter((d) => reviewedDays.has(d)).length}/5`);
  if (!wk.length) page.createDiv({ cls: 'tvj-lq-home-sub', text: tx(mon === thisMon ? 'No trades logged yet this week' : 'No trades logged this week') });

  // performance, filled in from the trades
  page.createDiv({ cls: 'tvj-lq-week-title', text: tx('Performance') }).createSpan({ cls: 'tvj-lq-week-tag', text: tx('Auto-filled') });
  const strip = page.createDiv({ cls: 'vk-stats vk-stats--5' });
  const byDay = [...dailyResults(wk)];
  const bestDay = byDay.length ? byDay.reduce((a, b) => (b[1].pnl > a[1].pnl ? b : a)) : null, worstDay = byDay.length ? byDay.reduce((a, b) => (b[1].pnl < a[1].pnl ? b : a)) : null;
  const sets = groupStats(wk, (t) => (t.setups || [])).sort((a, b) => b.net - a.net);
  const reviewedWk = wk.filter((t) => t.reviewed);
  const kept = reviewedWk.filter((t) => t.followedPlan !== false).length;
  const proc = processStats(wk);
  const dayOf = (d) => fmt(d[0], { weekday: 'short' });
  let i = 0;
  const tile = (label, value, o = {}) => lqAnTile(strip, label, value, i++, o);
  tile('Trades', String(wk.length), { note: `${ws.wins}W / ${ws.losses}L` });
  tile('Win rate', wk.length ? `${Math.round(ws.winRate)}%` : '—');
  tile('Net P&L', wk.length ? cash(ws.net) : '$0', { tone: lqTone(ws.net), money: true });
  tile('Best day', bestDay ? cash(bestDay[1].pnl) : '—', { tone: bestDay ? lqTone(bestDay[1].pnl) : '', money: true, note: bestDay ? dayOf(bestDay) : '' });
  tile('Worst day', worstDay ? cash(worstDay[1].pnl) : '—', { tone: worstDay ? lqTone(worstDay[1].pnl) : '', money: true, note: worstDay ? dayOf(worstDay) : '' });
  tile('Best setup', sets.length ? sets[0].name : '—', { note: sets.length ? cash(sets[0].net) : '' });
  tile('Worst setup', sets.length > 1 ? sets[sets.length - 1].name : '—', { note: sets.length > 1 ? cash(sets[sets.length - 1].net) : '' });
  tile('Revenge trades', wk.length ? String(wk.filter((t) => t.postLoss === 'revenge').length) : '—');
  tile('Days rules followed', reviewedWk.length ? `${kept}/${reviewedWk.length}` : '—', { note: tx('of the reviewed trades') });
  tile('Discipline', proc.score === null ? '—' : `${Math.round(proc.score)}%`, { bar: proc.score === null ? 0 : proc.score / 100, tone: proc.score !== null && proc.score >= 60 ? 'is-up' : 'is-down' });

  // the reflection and the notes: yours, saved as you type
  const entry = weeklyData[mon] || {};
  let timer = 0;
  const save = (field, value) => {
    if (settings.weekly !== weeklyData) settings.weekly = weeklyData;
    const e = weeklyData[mon] || (weeklyData[mon] = {});
    e[field] = value;
    if (!(e.reflection || '').trim() && !(e.notes || '').trim()) delete weeklyData[mon];
    window.clearTimeout(timer);
    timer = window.setTimeout(() => plugin.saveData(settings), 600);
  };
  const box = (title, tag, field, hint) => {
    const c = page.createDiv({ cls: 'tvj-lq-home-card tvj-lq-week-box' });
    const h = c.createDiv({ cls: 'tvj-lq-week-title' });
    h.createSpan({ text: tx(title) }); h.createSpan({ cls: 'tvj-lq-week-tag', text: tx(tag) });
    const area = c.createEl('textarea', { cls: 'tvj-lq-week-text', attr: { rows: '5', placeholder: tx(hint) } });
    area.value = entry[field] || '';
    area.addEventListener('input', () => save(field, area.value));
    area.addEventListener('blur', () => { window.clearTimeout(timer); plugin.saveData(settings); });
    return { card: c, area };
  };
  const refl = box('Reflection', 'The review', 'reflection', 'What worked, what did not, and the one thing to change next week.');
  // Vision: a first-person draft from the week's rules kept, mistakes and cleanest hour; edit it, then keep it as a note
  const acts = refl.card.createDiv({ cls: 'tvj-options' });
  acts.createEl('button', { text: tx('Write my statement') }).addEventListener('click', () => {
    const fileOf = new Map(items.map((x) => [x.trade, x.file]));
    const draft = weeklyStatement(wk, { vi: LANG === 'vi', week: { n: isoWeek(mon), from: mon, to: sun }, linkOf: (t) => { const f = fileOf.get(t); return f ? `[[${f.path.replace(/\.md$/, '')}|${t.time} ${t.symbol}]]` : ''; } });
    const have = refl.area.value.trim();
    refl.area.value = have ? `${have}\n\n${draft}` : draft;
    save('reflection', refl.area.value);
    refl.area.focus();
  });
  acts.createEl('button', { text: tx('Save as note') }).addEventListener('click', async () => {
    const text = refl.area.value.trim();
    if (!text) { notify(tx('Write the statement first.')); return; }
    const folder = normalizePath(`${settings.folder}/Weeks`);
    await plugin.ensureFolder(folder);
    const path = normalizePath(`${folder}/${mon} Week ${isoWeek(mon)}.md`);
    const have = this.app.vault.getAbstractFileByPath(path);
    if (have instanceof TFile) { notify(tx('That note already exists: opened it.')); await this.app.workspace.getLeaf(false).openFile(have); return; }
    const made = await this.app.vault.create(path, `---\ntype: tv-week\nweek: ${mon}\n---\n\n# Week ${isoWeek(mon)}\n\n${text}\n`);
    notify(tx('Saved as a note.'));
    await this.app.workspace.getLeaf(false).openFile(made);
  });
  box('Notes', 'Anything else', 'notes', 'Anything else worth keeping from this week.');

  // earlier weeks
  const earlier = Array.from({ length: 6 }, (_, k) => weekAdd(mon, -7 * (k + 1)));
  const list = page.createDiv({ cls: 'tvj-lq-home-card tvj-lq-week-list' });
  list.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('Weeks') });
  earlier.forEach((m, k) => {
    const w = inWeek(m), st = computeStats(w);
    const row = list.createDiv({ cls: 'tvj-lq-week-row is-link', attr: { tabindex: '0', style: `--i:${k}` } });
    row.createDiv({ cls: 'tvj-lq-week-n', text: String(isoWeek(m)) });
    const words = row.createDiv({ cls: 'tvj-lq-grade-words' });
    words.createDiv({ cls: 'tvj-lq-bars-title', text: `${range(m)}, ${m.slice(0, 4)}` });
    words.createDiv({ cls: 'tvj-lq-home-sub', text: `${w.length} ${tx(w.length === 1 ? 'trade' : 'trades')} · ${Math.round(st.winRate)}% ${tx('WR')}${reflected(m) ? ` · ${tx('reflected')}` : ''}` });
    row.createDiv({ cls: `tvj-lq-bars-value ${lqTone(st.net)} tvj-lq-money`, text: w.length ? cash(st.net) : '$0' });
    row.addEventListener('click', () => go(m));
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(m); });
  });

  // this week against your usual week
  const mondays = [...new Set(trades.map((t) => weekMonday(t.date)))].filter((m) => m !== mon);
  const typ = mondays.map((m) => computeStats(inWeek(m)));
  const avg = (f) => (typ.length ? typ.reduce((a, s) => a + f(s), 0) / typ.length : null);
  const vs = page.createDiv({ cls: 'tvj-lq-home-card tvj-lq-week-vs' });
  vs.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('This week vs typical') });
  vs.createDiv({ cls: 'tvj-lq-home-sub', text: typ.length ? `${tx('against your last')} ${typ.length} ${tx(typ.length === 1 ? 'traded week' : 'traded weeks')}` : tx('No other traded week yet.') });
  for (const [label, now, usual, fmtv] of [['P&L', ws.net, avg((s) => s.net), (v) => cash(v)], ['Trades', wk.length, avg((s) => s.trades), (v) => String(Math.round(v * 10) / 10)], ['Win rate', ws.winRate, avg((s) => s.winRate), (v) => `${Math.round(v)}%`]]) {
    const r = vs.createDiv({ cls: 'tvj-lq-week-vs-row' });
    r.createDiv({ cls: 'tvj-lq-bars-title', text: tx(label) });
    r.createDiv({ cls: 'tvj-lq-home-sub', text: usual === null ? '' : `${tx('typical')} ${fmtv(usual)}` });
    r.createDiv({ cls: `tvj-lq-bars-value ${label === 'P&L' ? lqTone(now) + ' tvj-lq-money' : ''}`, text: wk.length ? fmtv(now) : '—' });
  }

  // the habit: weeks with a reflection
  const reflectedWeeks = Object.keys(weeklyData).filter(reflected).sort();
  let streak = 0;
  for (let m = reflected(thisMon) ? thisMon : weekAdd(thisMon, -7); reflected(m); m = weekAdd(m, -7)) streak += 1;
  const hab = page.createDiv({ cls: 'tvj-lq-home-card tvj-lq-week-habit' });
  hab.createDiv({ cls: 'tvj-lq-home-eyebrow', text: tx('Last 5 weeks') });
  const dots = hab.createDiv({ cls: 'tvj-lq-week-dots' });
  for (let k = 4; k >= 0; k--) { const m = weekAdd(thisMon, -7 * k); dots.createSpan({ cls: `tvj-lq-week-dot${reflected(m) ? ' is-on' : ''}${m === thisMon ? ' is-now' : ''}`, attr: { title: `${isoWeek(m)} · ${range(m)}` } }); }
  hab.createDiv({ cls: 'tvj-lq-home-sub', text: `${reflectedWeeks.length} ${tx(reflectedWeeks.length === 1 ? 'reflection' : 'reflections')} · ${streak} ${tx('week streak')} · ${mondays.length + (wk.length ? 1 : 0)} ${tx('traded weeks')}` });
};
