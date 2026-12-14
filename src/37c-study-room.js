// ---------- Liquid's Study Room: a quiet room to study trading in ----------
//
// Liquid gets a Study screen of its own, not the Lessons page restyled: a rail of course folders down the left,
// a bar with the time studied, New note and "Close the door"; and a room with the day's line, a box that turns a
// YouTube video or one of your trades into a note, the week's time, your study level and the notes you wrote last.
// Notes are plain Markdown in <folder>/Lessons (a folder per course); drawings from Lessons still show and open.

/** "45 min", "2 h", "2 h 20 min": minutes said the short way. */
function studyMinutesText(minutes) {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(m / 60), rest = m % 60;
  if (!h) return `${rest} min`;
  return rest ? `${h} h ${rest} min` : `${h} h`;
}

/** What a note holds, for the room's list: { words, preview, video }. The words leave out the properties, links to
 *  pictures and headings' marks; the preview is the first line of writing (not a heading, picture or property);
 *  video is true when the note studies a YouTube video. */
function studyNoteFacts(text) {
  const src = String(text || '');
  const front = src.match(/^---\n([\s\S]*?)\n---\n?/);
  const body = front ? src.slice(front[0].length) : src;
  const video = /youtu\.?be/i.test(front ? front[1] : '') || /!\[[^\]]*\]\(https?:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(body);
  const plain = body.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ').replace(/!\[\[[^\]]*\]\]/g, ' ').replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').replace(/[#>*_`~\-[\]()|]/g, ' ');
  const words = (plain.match(/[\p{L}\p{N}][\p{L}\p{N}'’.$%]*/gu) || []).length;
  let preview = '';
  for (const raw of body.split('\n')) {
    const line = raw.trim();
    if (!line || /^#/.test(line) || /^!\[/.test(line) || /^---/.test(line) || /^```/.test(line)) continue;
    preview = line.replace(/^[-*+]\s+(\[.\]\s+)?/, '').replace(/^>\s*/, '').replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').replace(/[*_`]/g, '').trim();
    if (preview) break;
  }
  return { words, preview: preview.slice(0, 140), video };
}

/** Study XP: a point a minute studied, 15 for each video studied and one for every 20 words written. */
function studyXp({ minutes = 0, videos = 0, words = 0 } = {}) {
  return Math.max(0, Math.round(minutes)) + Math.max(0, videos) * 15 + Math.floor(Math.max(0, words) / 20);
}

/** The names a study level earns, from the level they start at. */
const STUDY_TITLES = [[1, 'First steps'], [5, 'Note taker'], [12, 'Chart reader'], [20, 'Pattern spotter'], [30, 'Disciplined'], [45, 'Model builder'], [60, 'Mentor']];
/** XP from level `n` to the next: each level asks a little more than the one before. */
const studyNeed = (n) => 40 + 6 * n;
/** The level `xp` reaches: { level, into, need, toNext, title, next: [level, title] | null, band } where `into` is
 *  the XP into this level, `need` the level's size and `band` (0–1) how far along the way to the next title. */
function studyLevel(xp) {
  let level = 1, left = Math.max(0, Math.floor(Number(xp) || 0));
  while (left >= studyNeed(level)) { left -= studyNeed(level); level++; }
  const at = STUDY_TITLES.filter(([from]) => from <= level).pop();
  const next = STUDY_TITLES.find(([from]) => from > level) || null;
  const band = next ? (level - at[0] + left / studyNeed(level)) / (next[0] - at[0]) : 1;
  return { level, into: left, need: studyNeed(level), toNext: studyNeed(level) - left, title: at[1], next, band: Math.min(1, Math.max(0, band)) };
}

/** What the room knows about each note (read once and kept until the note changes): path → { mtime, words, preview, video }. */
const STUDY_FACTS = new Map();

/** The room: Liquid's Study screen. */
LessonsView.prototype.renderRoom = function renderRoom(root) {
  const settings = this.plugin.settings;
  const today = isoDay(new Date());
  const tree = this.scan();
  const courses = tree.subjects.map((s) => ({ folder: s.folder, notes: [...s.lessons, ...s.chapters.flatMap((ch) => ch.lessons)] }));
  const all = [...tree.loose, ...courses.flatMap((c) => c.notes)];
  const course = this.roomCourse && courses.find((c) => c.folder.path === this.roomCourse);
  if (!course) this.roomCourse = '';
  root.addClass('tvj-lq-room');
  root.toggleClass('is-door-closed', document.body.classList.contains('tvj-lq-door'));

  // ----- the bar: where you are, then search, New note, the time and the door -----
  const bar = root.createDiv({ cls: 'tvj-lq-room-bar' });
  const where = bar.createDiv({ cls: 'tvj-lq-room-where' });
  const crumbs = where.createDiv({ cls: 'tvj-lq-room-crumbs' });
  const home = crumbs.createEl('button', { cls: 'tvj-lq-room-crumb', text: tx('Study') });
  home.addEventListener('click', () => { if (this.roomCourse || this.roomSearch) { this.roomCourse = ''; this.roomSearch = ''; this.render(); } });
  if (course) { crumbs.createSpan({ cls: 'tvj-lq-room-slash', text: '/' }); crumbs.createSpan({ cls: 'tvj-lq-room-crumb is-here', text: course.folder.name }); }
  const n = (course ? course.notes : all).length;
  where.createDiv({ cls: 'tvj-lq-room-count', text: LANG === 'vi' ? `${n} ghi chú` : `${n} ${n === 1 ? 'note' : 'notes'}` });

  const tools = bar.createDiv({ cls: 'tvj-lq-room-tools' });
  const iconButton = (parent, icon, label, run, cls = '') => {
    const b = parent.createEl('button', { cls: `tvj-lq-room-btn ${cls}`.trim(), attr: { 'aria-label': tx(label) } });
    setIcon(b.createSpan({ cls: 'tvj-lq-room-btn-icon' }), icon);
    b.addEventListener('click', run);
    return b;
  };
  const search = tools.createDiv({ cls: `tvj-lq-room-search${this.roomSearch !== undefined && this.roomSearching ? ' is-open' : ''}` });
  const findBtn = iconButton(search, 'search', 'Search notes', () => { this.roomSearching = !this.roomSearching; if (!this.roomSearching) this.roomSearch = ''; this.render(); });
  findBtn.setAttribute('aria-expanded', String(!!this.roomSearching));
  if (this.roomSearching) {
    const box = search.createEl('input', { type: 'search', attr: { placeholder: tx('Search notes'), 'aria-label': tx('Search notes') } });
    box.value = this.roomSearch || '';
    box.addEventListener('input', () => { this.roomSearch = box.value; drawList(); });
    window.setTimeout(() => box.focus(), 0);
  }
  const add = iconButton(tools, 'plus', 'New note', (e) => {
    const folder = course ? course.folder.path : this.root();
    if (!window.ExcalidrawAutomate) { this.newRoomNote(folder); return; }
    const menu = new Menu();
    menu.addItem((i) => i.setTitle(tx('Written note')).setIcon('file-text').onClick(() => this.newRoomNote(folder)));
    menu.addItem((i) => i.setTitle(tx('Drawing')).setIcon('pen-tool').onClick(() => this.addLesson(folder)));
    menu.showAtMouseEvent(e);
  });
  add.createSpan({ cls: 'tvj-lq-room-btn-text', text: tx('New note') });

  const week = studyWeek(settings.studyLog, today);
  const clock = iconButton(tools, 'clock', 'Study timer', () => (settings.studyStartedAt ? this.stopStudy() : this.startStudy()), 'tvj-lq-room-clock');
  const clockText = clock.createSpan({ cls: 'tvj-lq-room-btn-text' });
  const tick = () => {
    const started = Number(settings.studyStartedAt) || 0;
    clock.toggleClass('is-running', !!started);
    if (!started) { clockText.setText(studyMinutesText(week.week)); clock.setAttribute('aria-label', tx('Start studying')); return; }
    const sec = Math.max(0, Math.floor((Date.now() - started) / 1000));
    clockText.setText(`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`);
    clock.setAttribute('aria-label', tx('Stop'));
  };
  tick();
  if (this.studyTick) window.clearInterval(this.studyTick);
  this.studyTick = window.setInterval(() => { if (!clock.isConnected) window.clearInterval(this.studyTick); else tick(); }, 1000);

  const closed = document.body.classList.contains('tvj-lq-door');
  const door = tools.createEl('button', { cls: 'tvj-lq-room-door', text: tx(closed ? 'End focus' : 'Focus') });
  door.setAttribute('aria-pressed', String(closed));
  door.addEventListener('click', () => this.toggleDoor());
  // a way out that is always on screen, even with the door closed and the dock away
  const leave = tools.createEl('button', { cls: 'tvj-lq-room-door tvj-lq-room-leave', attr: { 'aria-label': tx('All study') } });
  setIcon(leave.createSpan(), 'log-out');
  leave.createSpan({ text: tx('All study') });
  leave.addEventListener('click', () => this.leaveRoom());
  if (!this.escBound) { // Esc opens a closed door
    this.escBound = true;
    this.contentEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('tvj-lq-door')) this.toggleDoor(); });
  }

  // ----- the room: the rail of courses and the desk -----
  const room = root.createDiv({ cls: 'tvj-lq-room-body' });
  const rail = room.createDiv({ cls: 'tvj-lq-room-rail', attr: { role: 'tablist', 'aria-label': tx('Courses') } });
  const railButton = (icon, label, on, run, count) => {
    const b = rail.createEl('button', { cls: `tvj-lq-room-shelf${on ? ' is-active' : ''}`, attr: { role: 'tab', 'aria-selected': String(on), 'aria-label': label } });
    setIcon(b.createSpan({ cls: 'tvj-lq-room-shelf-icon' }), icon);
    b.createSpan({ cls: 'tvj-lq-room-shelf-name', text: label });
    if (count) b.createSpan({ cls: 'tvj-lq-room-shelf-count', text: String(count) });
    b.addEventListener('click', run);
    return b;
  };
  railButton('house', tx('Study'), !course, () => { if (this.roomCourse) smoothly(() => { this.roomCourse = ''; this.render(); }, 'tab'); });
  for (const c of courses) {
    const b = railButton(c.notes.length ? 'folder-open' : 'folder', c.folder.name, course === c, () => { if (this.roomCourse !== c.folder.path) smoothly(() => { this.roomCourse = c.folder.path; this.render(); }, 'tab'); }, c.notes.length);
    b.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const menu = new Menu();
      menu.addItem((i) => i.setTitle(tx('Rename')).setIcon('pencil').onClick(() => this.rename(c.folder, 'Name of the course')));
      menu.addItem((i) => i.setTitle(tx('Delete')).setIcon('trash').onClick(() => this.remove(c.folder, 'Delete this course and every note in it? It goes to the bin.')));
      menu.showAtMouseEvent(e);
    });
  }
  railButton('folder-plus', tx('New course'), false, () => this.addFolder(this.root(), 'Name of the course')).addClass('is-add');

  const desk = room.createDiv({ cls: 'tvj-lq-room-desk' });

  if (!course && !this.roomSearch) {
    // the day's line, set big, with who said it under it in small capitals
    const [line, by] = studyQuote(today);
    const quote = desk.createDiv({ cls: 'tvj-lq-room-quote' });
    const quoteHead = quote.createDiv({ cls: 'tvj-lq-room-quote-head' });
    quoteHead.createDiv({ cls: 'tvj-lq-room-quote-word', text: tx("Today's line") });
    const share = quoteHead.createEl('button', { cls: 'tvj-lq-room-quote-share', attr: { type: 'button', 'aria-label': tx("Share today's quote"), title: tx("Share today's quote") } });
    setIcon(share, 'share');
    share.addEventListener('click', () => new QuoteCardModal(this.app, this.plugin, line, by, today).open());
    quote.createDiv({ cls: 'tvj-lq-room-quote-line', text: line });
    quote.createDiv({ cls: 'tvj-lq-room-quote-by', text: by });

    // study from a video or from one of your trades
    const from = desk.createDiv({ cls: 'tvj-lq-room-from' });
    const switchRow = from.createDiv({ cls: 'tvj-lq-room-from-head' });
    const seg = switchRow.createDiv({ cls: 'tvj-lq-room-seg', attr: { role: 'tablist' } });
    const source = this.roomSource || 'video';
    for (const [key, icon, label] of [['video', 'youtube', 'YouTube video'], ['trade', 'candlestick-chart', 'My trade']]) {
      const on = key === source;
      const b = seg.createEl('button', { cls: `tvj-lq-room-seg-btn${on ? ' is-active' : ''}`, attr: { role: 'tab', 'aria-selected': String(on) } });
      setIcon(b.createSpan({ cls: 'tvj-lq-room-btn-icon' }), icon);
      b.createSpan({ text: tx(label) });
      b.addEventListener('click', () => { if (!on) { this.roomSource = key; softRender(this); } });
    }
    switchRow.createSpan({ cls: 'tvj-lq-room-hint', text: tx('Study from a video, your own trade, or both.') });
    const field = from.createDiv({ cls: 'tvj-lq-room-field' });
    if (source === 'video') {
      setIcon(field.createSpan({ cls: 'tvj-lq-room-field-icon' }), 'link');
      const input = field.createEl('input', { type: 'text', attr: { placeholder: tx('What video are these notes from? Paste a YouTube link'), 'aria-label': tx('Study from a video') } });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && input.value.trim()) this.addVideoLesson(input.value.trim()); });
    } else {
      setIcon(field.createSpan({ cls: 'tvj-lq-room-field-icon' }), 'candlestick-chart');
      const trades = this.plugin.getTrades().slice().sort((a, b) => byTime(b.trade, a.trade)).slice(0, 80);
      const useR = !!settings.hideMoney;
      const pick = field.createEl('button', { cls: 'tvj-lq-room-pick', attr: { type: 'button', 'aria-label': tx('Pick a trade to study') } });
      pick.createSpan({ text: tx(trades.length ? 'Pick a trade to study' : 'No trades yet') });
      pick.createSpan({ cls: 'tvj-select-caret', text: '▾' });
      pick.disabled = !trades.length;
      // a list you can tell trades apart in: grouped by day, one trade a row (time, symbol, side, setup, result), with a search
      pick.addEventListener('click', () => openSheet(pick, (sheet, close) => {
        const search = sheet.createEl('input', { type: 'text', cls: 'tvj-trade-pick-search', attr: { placeholder: tx('Search symbol, setup or day'), 'aria-label': tx('Search trades') } });
        const list = sheet.createDiv({ cls: 'tvj-trade-pick-list' });
        const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';
        const draw = () => {
          list.empty();
          const q = search.value.trim().toLowerCase();
          const shown = trades.filter((x) => !q || `${x.trade.date} ${x.trade.symbol} ${x.trade.direction} ${(x.trade.setups || []).join(' ')}`.toLowerCase().includes(q));
          if (!shown.length) { list.createDiv({ cls: 'tvj-muted tvj-trade-pick-empty', text: tx('Nothing matches that.') }); return; }
          let day = '';
          for (const x of shown) {
            const t = x.trade;
            if (t.date !== day) {
              day = t.date;
              const total = shown.filter((y) => y.trade.date === day).reduce((n, y) => n + (useR ? (rMultiple(y.trade) || 0) : netPnl(y.trade)), 0);
              const head = list.createDiv({ cls: 'tvj-scope-head tvj-trade-pick-day' });
              head.createSpan({ text: new Date(`${day}T12:00:00`).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) });
              head.createSpan({ cls: `tvj-trade-pick-total is-${vcOutcome(useR ? total : total)}`, text: useR ? vcSignedR(total) : vcSignedMoney(total) });
            }
            const row = list.createEl('button', { cls: 'tvj-sheet-item tvj-trade-pick-row', attr: { type: 'button', role: 'option' } });
            row.createSpan({ cls: 'tvj-trade-pick-time', text: t.time || '' });
            row.createSpan({ cls: 'tvj-trade-pick-symbol', text: t.symbol });
            row.createSpan({ cls: `tvj-side ${t.direction === 'long' ? 'is-long' : 'is-short'}`, text: tx(t.direction === 'long' ? 'Long' : 'Short') });
            row.createSpan({ cls: 'tvj-trade-pick-setup', text: (t.setups || []).join(', ') });
            const r = rMultiple(t);
            const value = useR ? r : netPnl(t);
            row.createSpan({ cls: `tvj-trade-pick-result is-${vcOutcome(useR ? (r || 0) : netPnl(t))}`, text: value === null ? '—' : useR ? vcSignedR(r) : vcSignedMoney(netPnl(t)) });
            row.addEventListener('click', () => { close(); this.studyTrade(x); });
          }
        };
        search.addEventListener('input', draw);
        draw();
        window.setTimeout(() => search.focus(), 0);
      }, { title: tx('Pick a trade to study'), width: 540, cls: 'is-trades' }));
    }

    // the week's time and your study level, side by side
    const pair = desk.createDiv({ cls: 'tvj-lq-room-pair' });
    const goal = Number(settings.studyGoal) || 150;
    const time = pair.createDiv({ cls: 'tvj-lq-room-card tvj-lq-room-week' });
    const R = 22, C = 2 * Math.PI * R;
    const ringSvg = svgEl(time.createDiv({ cls: 'tvj-lq-room-ring' }), 'svg', { viewBox: '0 0 56 56', 'aria-hidden': 'true' });
    svgEl(ringSvg, 'circle', { cx: 28, cy: 28, r: R, class: 'tvj-lq-room-ring-track' });
    svgEl(ringSvg, 'circle', { cx: 28, cy: 28, r: R, class: 'tvj-lq-room-ring-arc', 'stroke-dasharray': C, 'stroke-dashoffset': C * (1 - Math.min(1, week.week / goal)) });
    const tw = time.createDiv({ cls: 'tvj-lq-room-week-words' });
    tw.createDiv({ cls: 'tvj-lq-room-eyebrow', text: tx('This week') });
    const big = tw.createDiv({ cls: 'tvj-lq-room-week-big' });
    big.createSpan({ text: studyMinutesText(week.week) });
    big.createSpan({ cls: 'tvj-lq-room-week-of', text: ` ${tx('of')} ${studyMinutesText(goal)}` });
    tw.createDiv({ cls: 'tvj-lq-room-muted', text: `${tx('Today')} ${studyMinutesText(week.today)} · ${week.streak} ${tx(week.streak === 1 ? 'day in a row' : 'days in a row')}` });
    const days = time.createDiv({ cls: 'tvj-lq-room-days', attr: { 'aria-hidden': 'true' } });
    const most = Math.max(30, ...week.days.map((d) => Number((settings.studyLog || {})[d]) || 0));
    for (const d of week.days) {
      const m = Number((settings.studyLog || {})[d]) || 0;
      const col = days.createDiv({ cls: `tvj-lq-room-day${d === today ? ' is-today' : ''}${d > today ? ' is-ahead' : ''}` });
      col.createDiv({ cls: 'tvj-lq-room-day-bar' }).style.height = `${Math.max(4, (m / most) * 100)}%`;
      col.createDiv({ cls: 'tvj-lq-room-day-name', text: new Date(`${d}T12:00:00`).toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-US', { weekday: 'narrow' }) });
    }

    const levelCard = pair.createDiv({ cls: 'tvj-lq-room-card tvj-lq-room-level' });
    this.roomLevelCard = levelCard;
    this.drawRoomLevel(levelCard, all);
  }

  // ----- the notes: the latest ones at home, a course's in its folder, or what the search finds -----
  const listWrap = desk.createDiv({ cls: 'tvj-lq-room-list' });
  const listHead = listWrap.createDiv({ cls: 'tvj-lq-room-list-head' });
  const listBody = listWrap.createDiv({ cls: 'tvj-lq-room-rows' });
  const pool = course ? course.notes : all;
  const drawList = () => {
    listHead.empty(); listBody.empty();
    const q = (this.roomSearch || '').trim().toLowerCase();
    const matches = (f) => !q || `${this.nameOf(f)} ${(STUDY_FACTS.get(f.path) || {}).preview || ''} ${f.parent ? f.parent.name : ''}`.toLowerCase().includes(q);
    let list = pool.filter(matches).sort((a, b) => b.stat.mtime - a.stat.mtime);
    const title = q ? tx('Found') : course ? course.folder.name : tx('Recent');
    listHead.createDiv({ cls: 'tvj-lq-room-list-title', text: title });
    listHead.createDiv({ cls: 'tvj-lq-room-muted', text: LANG === 'vi' ? `${list.length} ghi chú` : `${list.length} ${list.length === 1 ? 'note' : 'notes'}` });
    if (!course && !q) list = list.slice(0, 8);
    if (!list.length) {
      const empty = listBody.createDiv({ cls: 'tvj-lq-room-empty' });
      empty.createDiv({ cls: 'tvj-lq-room-empty-title', text: tx(q ? 'Nothing matches that.' : 'No notes here yet') });
      if (!q) empty.createDiv({ cls: 'tvj-lq-room-muted', text: tx('Paste a YouTube link above, or press New note. A course is a folder: make one with the + on the left.') });
      return;
    }
    const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';
    list.forEach((file, i) => {
      const facts = STUDY_FACTS.get(file.path);
      const drawing = file.extension === 'excalidraw' || /\.excalidraw$/i.test(file.basename);
      const row = listBody.createDiv({ cls: 'tvj-lq-room-row', attr: { role: 'button', tabindex: '0' } });
      row.style.setProperty('--i', String(Math.min(i, 12)));
      const kind = drawing ? 'pen-tool' : facts && facts.video ? 'play' : 'file-text';
      const icon = row.createEl('button', { cls: 'tvj-lq-room-row-icon' });
      let state = null; // the status word beside the title, made with it below
      const words = row.createDiv({ cls: 'tvj-lq-room-row-words' });
      const title = words.createDiv({ cls: 'tvj-lq-room-row-title', text: this.nameOf(file) });
      state = title.createSpan({ cls: 'tvj-lq-room-row-state' });
      // the row shows where the note is: to learn (its type icon), learning (open book, ringed, a bar on the row) or learned (check, filled)
      const paint = () => {
        const m = this.markOf(file);
        icon.className = `tvj-lq-room-row-icon is-${m.key || 'new'}`;
        icon.setAttribute('aria-label', `${tx(m.label)} · ${tx('change')}`);
        icon.empty();
        setIcon(icon, m.key === 'learned' ? 'check' : m.key === 'learning' ? 'book-open' : kind);
        row.toggleClass('is-learning', m.key === 'learning');
        row.toggleClass('is-learned', m.key === 'learned');
        state.setText(m.key ? tx(m.label) : '');
      };
      paint();
      // a tap changes this row in place; the list and the room are not drawn again
      icon.addEventListener('click', async (e) => { e.stopPropagation(); const m = this.markOf(file); await this.setMark(file, LESSON_MARKS[(LESSON_MARKS.indexOf(m) + 1) % LESSON_MARKS.length].key); paint(); });
      words.createDiv({ cls: 'tvj-lq-room-row-preview', text: drawing ? tx('Drawing') : (facts && facts.preview) || '' });
      row.createDiv({ cls: 'tvj-lq-room-row-folder', text: file.parent && file.parent.path !== this.root() ? file.parent.name : '' });
      row.createDiv({ cls: 'tvj-lq-room-row-date', text: new Date(file.stat.mtime).toLocaleDateString(loc, { day: 'numeric', month: 'short' }) });
      row.createDiv({ cls: 'tvj-lq-room-row-n', text: facts && !drawing ? (LANG === 'vi' ? `${facts.words} chữ` : `${facts.words} words`) : '' });
      const open = () => this.openLesson(file);
      row.addEventListener('click', open);
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
      row.addEventListener('contextmenu', (e) => {
        e.preventDefault();
        const menu = new Menu();
        menu.addItem((it) => it.setTitle(tx('Rename')).setIcon('pencil').onClick(() => this.rename(file, 'Name of the note')));
        menu.addItem((it) => it.setTitle(tx('Delete')).setIcon('trash').onClick(() => this.remove(file, 'Delete this note? It goes to the bin.')));
        menu.showAtMouseEvent(e);
      });
    });
  };
  drawList();

  // read the notes the room has not seen (or that changed), then fill in their words, previews and the level
  const stale = all.filter((f) => f.extension === 'md' && !/\.excalidraw$/i.test(f.basename) && (STUDY_FACTS.get(f.path) || {}).mtime !== f.stat.mtime);
  if (stale.length) {
    Promise.all(stale.map(async (f) => {
      try { STUDY_FACTS.set(f.path, { mtime: f.stat.mtime, ...studyNoteFacts(await this.app.vault.cachedRead(f)) }); } catch (e) { /* unreadable: left out */ }
    })).then(() => {
      if (!listBody.isConnected) return;
      drawList();
      if (this.roomLevelCard && this.roomLevelCard.isConnected) this.drawRoomLevel(this.roomLevelCard, all);
    });
  }
};

/** The study card: what you have put in, as plain numbers (time, videos, words), with no points or levels. */
LessonsView.prototype.drawRoomLevel = function drawRoomLevel(card, notes) {
  card.empty();
  const minutes = Object.values(this.plugin.settings.studyLog || {}).reduce((n, m) => n + (Number(m) || 0), 0);
  const facts = notes.map((f) => STUDY_FACTS.get(f.path)).filter(Boolean);
  const videos = facts.filter((x) => x.video).length;
  const words = facts.reduce((n, x) => n + x.words, 0);
  card.createDiv({ cls: 'tvj-lq-room-eyebrow', text: tx('Study time') });
  card.createDiv({ cls: 'tvj-lq-room-level-n', text: studyMinutesText(minutes) });
  const nums = card.createDiv({ cls: 'tvj-lq-room-level-nums' });
  nums.createSpan({ text: `${videos} ${tx(videos === 1 ? 'video studied' : 'videos studied')}` });
  nums.createSpan({ text: `${words.toLocaleString(LANG === 'vi' ? 'vi-VN' : 'en-US')} ${tx('words written')}` });
};

/** A written note: asks its name, makes it in `folder` and opens it beside you. */
LessonsView.prototype.newRoomNote = function newRoomNote(folder) {
  new TextPromptModal(this.app, 'Name of the note', '', async (name) => {
    await this.plugin.ensureFolder(folder);
    let path = normalizePath(`${folder}/${safeName(name) || tx('Untitled')}.md`);
    for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${safeName(name) || tx('Untitled')} ${n}.md`);
    const file = await this.app.vault.create(path, `# ${name}\n\n`);
    await this.setMark(file, 'learning');
    await this.plugin.openInSide(file);
  }).open();
};

/** Studying one of your own trades: a note that links the trade, shows its first picture and asks what it teaches. */
LessonsView.prototype.studyTrade = async function studyTrade(x) {
  const t = x.trade;
  const folder = this.roomCourse || this.root();
  await this.plugin.ensureFolder(folder);
  const title = `${t.symbol} ${t.direction} ${t.date}`;
  let path = normalizePath(`${folder}/${safeName(title)}.md`);
  for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${folder}/${safeName(title)} ${n}.md`);
  const cache = x.file && this.app.metadataCache.getFileCache(x.file);
  const shot = cache && (cache.embeds || []).find((e) => /\.(png|jpe?g|webp|gif)$/i.test(e.link));
  const link = x.file ? `[[${x.file.path.replace(/\.md$/, '')}|${title}]]` : title;
  const body = [`---`, `trade: "${link.replace(/"/g, '\\"')}"`, `---`, '', `# ${title}`, '', `${tx('Trade')}: ${link} · ${money(netPnl(t))}`, '', shot ? `![[${shot.link}]]\n` : '', `## ${tx('What I saw')}`, '', '', `## ${tx('What it teaches')}`, '', ''].join('\n');
  const file = await this.app.vault.create(path, body);
  await this.setMark(file, 'learning');
  await this.plugin.openInSide(file);
};

/** "Close the door": the side panels and the dock step away, the timer starts; opening it again stops the timer. */
LessonsView.prototype.toggleDoor = async function toggleDoor() {
  const closing = !document.body.classList.contains('tvj-lq-door');
  document.body.classList.toggle('tvj-lq-door', closing);
  if (closing && !this.plugin.settings.studyStartedAt) await this.startStudy('still');
  else if (!closing && this.plugin.settings.studyStartedAt) await this.stopStudy('still');
  else rerender(this, 'still');
};

/** Out of the room: the door opens (stopping the timer if it ran) and the home page comes back. */
LessonsView.prototype.leaveRoom = async function leaveRoom() {
  if (document.body.classList.contains('tvj-lq-door')) await this.toggleDoor();
  await this.plugin.openView(VIEW_TYPE);
};

/** Leaving the room opens the door again (the timer keeps its own time). */
LessonsView.prototype.onClose = async function onClose() {
  if (this.studyTick) window.clearInterval(this.studyTick);
  document.body.classList.remove('tvj-lq-door');
};
