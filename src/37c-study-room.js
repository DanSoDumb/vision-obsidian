// ---------- Liquid's Study Room: a quiet room to study trading in ----------
//
// Liquid gets a Study screen of its own, not the Lessons page restyled: course names across the top, a bar with
// search, New note, the time studied and Focus; an overview that lays out every course's parts and lessons; and a
// page per course, part by part, in lesson order. Under the overview: study from a video or a trade, the week, the
// day's line. Notes are plain Markdown in <folder>/Lessons (a folder per course, a folder in it per part).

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
    preview = line.replace(/^[-*+]\s+(\[.\]\s+)?/, '').replace(/^>\s*/, '').replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`]/g, '').trim();
    if (/^(video|student notes)\s*:/i.test(preview)) preview = '';
    if (preview) break;
  }
  return { words, preview: preview.slice(0, 140), video };
}

/** A lesson's number and title from its note name: "05. IV Rank" → { no: '05', title: 'IV Rank' }, "Episode 7, Daily Bias" → E7. */
function studyLessonLabel(name) {
  const text = String(name || '');
  const numbered = text.match(/^(x?\d+[A-Z]?)[.)]\s+(.+)$/);
  if (numbered) return { no: numbered[1], title: numbered[2] };
  const episode = text.match(/^Episode (\d+),\s*(.+)$/);
  if (episode) return { no: `E${episode[1]}`, title: episode[2] };
  return { no: '', title: text };
}

/** A part's or course's own front page ("0. Start here", "Index"): shown as its opening note, not as a lesson. */
function studyIsIntro(name) {
  return /^(0[.)]\s|(index|start here)$)/i.test(String(name || '').trim());
}

/** Courses → parts → lessons. `subjects` is scan()'s; a part is a folder in the course, and notes loose in the course
 *  make one last part of their own (folder: null). Front pages are set apart as `intro`; lesson order is the names'. */
function studyOutline(subjects, nameOf) {
  const split = (notes) => ({ intro: notes.find((f) => studyIsIntro(nameOf(f))) || null, lessons: notes.filter((f) => !studyIsIntro(nameOf(f))) });
  return (subjects || []).map(({ folder, lessons, chapters }) => {
    const own = split(lessons);
    const parts = chapters.map((ch) => ({ folder: ch.folder, ...split(ch.lessons) }));
    if (own.lessons.length) parts.push({ folder: null, intro: null, lessons: own.lessons });
    return { folder, intro: own.intro, parts, lessons: parts.flatMap((part) => part.lessons), notes: [...lessons, ...chapters.flatMap((ch) => ch.lessons)] };
  });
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
  const nameOf = (f) => this.nameOf(f);
  const courses = studyOutline(tree.subjects, nameOf);
  const all = [...tree.loose, ...courses.flatMap((c) => c.notes)];
  const course = (this.roomCourse && courses.find((c) => c.folder.path === this.roomCourse)) || null;
  if (!course) this.roomCourse = '';
  root.addClass('tvj-lq-room');
  root.toggleClass('is-door-closed', document.body.classList.contains('tvj-lq-door'));

  const lessonCount = (n) => (LANG === 'vi' ? `${n} bài` : `${n} ${n === 1 ? 'lesson' : 'lessons'}`);
  const learnedOf = (list) => list.filter((f) => this.markOf(f).key === 'learned').length;
  const partName = (part) => (part.folder ? part.folder.name : tx('More notes'));
  const go = (coursePath, partPath = '') => {
    if (this.roomCourse === coursePath && (this.roomPart || '') === partPath && !this.roomSearch) return;
    smoothly(() => { this.roomCourse = coursePath; this.roomPart = partPath; this.roomSearch = ''; this.render(); root.scrollTop = 0; }, 'tab');
  };
  const folderMenu = (el, folder, ask, question) => el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const menu = new Menu();
    menu.addItem((i) => i.setTitle(tx('Rename')).setIcon('pencil').onClick(() => this.rename(folder, ask)));
    menu.addItem((i) => i.setTitle(tx('Delete')).setIcon('trash').onClick(() => this.remove(folder, question)));
    menu.showAtMouseEvent(e);
  });
  const newNoteIn = (folder, e) => {
    if (!window.ExcalidrawAutomate) { this.newRoomNote(folder); return; }
    const menu = new Menu();
    menu.addItem((i) => i.setTitle(tx('Written note')).setIcon('file-text').onClick(() => this.newRoomNote(folder)));
    menu.addItem((i) => i.setTitle(tx('Drawing')).setIcon('pen-tool').onClick(() => this.addLesson(folder)));
    menu.showAtMouseEvent(e);
  };

  // ----- the bar: search, New note, the time and Focus -----
  const bar = root.createDiv({ cls: 'tvj-lq-room-bar' });
  const search = bar.createDiv({ cls: 'tvj-lq-room-search' });
  setIcon(search.createSpan({ cls: 'tvj-lq-room-field-icon' }), 'search');
  const box = search.createEl('input', { type: 'search', attr: { placeholder: tx('Search lessons'), 'aria-label': tx('Search lessons') } });
  box.value = this.roomSearch || '';

  const tools = bar.createDiv({ cls: 'tvj-lq-room-tools' });
  const iconButton = (parent, icon, label, run, cls = '') => {
    const b = parent.createEl('button', { cls: `tvj-lq-room-btn ${cls}`.trim(), attr: { 'aria-label': tx(label) } });
    setIcon(b.createSpan({ cls: 'tvj-lq-room-btn-icon' }), icon);
    b.addEventListener('click', run);
    return b;
  };
  const add = iconButton(tools, 'plus', 'New note', (e) => newNoteIn(course ? course.folder.path : this.root(), e));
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
  if (closed) { // with the door closed the top bar and dock are away, so a way out stays on screen
    const leave = tools.createEl('button', { cls: 'tvj-lq-room-door tvj-lq-room-leave', attr: { 'aria-label': tx('All study') } });
    setIcon(leave.createSpan(), 'log-out');
    leave.createSpan({ text: tx('All study') });
    leave.addEventListener('click', () => this.leaveRoom());
  }
  if (!this.escBound) { // Esc opens a closed door
    this.escBound = true;
    this.contentEl.addEventListener('keydown', (e) => { if (e.key === 'Escape' && document.body.classList.contains('tvj-lq-door')) this.toggleDoor(); });
  }

  // ----- the courses, by name -----
  const nav = root.createDiv({ cls: 'tvj-lq-room-courses', attr: { role: 'tablist', 'aria-label': tx('Courses') } });
  const courseTab = (label, on, run, count) => {
    const b = nav.createEl('button', { cls: `tvj-lq-room-course${on ? ' is-active' : ''}`, attr: { role: 'tab', 'aria-selected': String(on) } });
    b.createSpan({ text: label });
    if (count) b.createSpan({ cls: 'tvj-lq-room-n', text: String(count) });
    b.addEventListener('click', run);
    return b;
  };
  courseTab(tx('Overview'), !course, () => go(''));
  for (const c of courses) folderMenu(courseTab(c.folder.name, course === c, () => go(c.folder.path), c.lessons.length), c.folder, 'Name of the course', 'Delete this course and every note in it? It goes to the bin.');
  const addCourse = courseTab(tx('New course'), false, () => this.addFolder(this.root(), 'Name of the course'));
  addCourse.addClass('is-add');
  addCourse.removeAttribute('role');

  const desk = root.createDiv({ cls: 'tvj-lq-room-desk' });
  const loc = LANG === 'vi' ? 'vi-VN' : 'en-US';

  // one lesson: its study mark, number and title; a preview only where the list is a search or the latest notes
  const lessonRow = (parent, file, { preview = false, where = '' } = {}) => {
    const facts = STUDY_FACTS.get(file.path);
    const drawing = file.extension === 'excalidraw' || /\.excalidraw$/i.test(file.basename);
    const { no, title } = studyLessonLabel(nameOf(file));
    const row = parent.createDiv({ cls: 'tvj-lq-room-row', attr: { role: 'button', tabindex: '0' } });
    const icon = row.createEl('button', { cls: 'tvj-lq-room-row-icon' });
    row.createSpan({ cls: 'tvj-lq-room-row-no', text: no });
    const words = row.createDiv({ cls: 'tvj-lq-room-row-words' });
    words.createDiv({ cls: 'tvj-lq-room-row-title', text: title, attr: { title } });
    if (where) words.createDiv({ cls: 'tvj-lq-room-row-preview', text: where });
    else if (preview) words.createDiv({ cls: 'tvj-lq-room-row-preview', text: drawing ? tx('Drawing') : (facts && facts.preview) || '' });
    const paint = () => {
      const m = this.markOf(file);
      icon.className = `tvj-lq-room-row-icon is-${m.key || 'new'}`;
      icon.setAttribute('aria-label', `${tx(m.label)} · ${tx('change')}`);
      icon.empty();
      setIcon(icon, m.key === 'learned' ? 'check' : m.key === 'learning' ? 'book-open' : drawing ? 'pen-tool' : facts && facts.video ? 'play' : 'circle');
      row.toggleClass('is-learned', m.key === 'learned');
    };
    paint();
    // a tap changes this row in place; the page is not drawn again
    icon.addEventListener('click', async (e) => { e.stopPropagation(); const m = this.markOf(file); await this.setMark(file, LESSON_MARKS[(LESSON_MARKS.indexOf(m) + 1) % LESSON_MARKS.length].key); paint(); });
    const open = () => this.openLesson(file);
    row.addEventListener('click', open);
    row.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === row) open(); });
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const menu = new Menu();
      menu.addItem((it) => it.setTitle(tx('Rename')).setIcon('pencil').onClick(() => this.rename(file, 'Name of the note')));
      menu.addItem((it) => it.setTitle(tx('Delete')).setIcon('trash').onClick(() => this.remove(file, 'Delete this note? It goes to the bin.')));
      menu.showAtMouseEvent(e);
    });
    return row;
  };
  const textButton = (parent, label, run, cls = '') => {
    const b = parent.createEl('button', { cls: `tvj-lq-room-link ${cls}`.trim(), text: label });
    b.addEventListener('click', run);
    return b;
  };
  const sectionHead = (parent, label, side) => {
    const head = parent.createDiv({ cls: 'tvj-lq-room-list-head' });
    head.createEl('h3', { cls: 'tvj-lq-room-list-title', text: label });
    if (side) head.createSpan({ cls: 'tvj-lq-room-muted', text: side });
    return head;
  };
  const emptyState = (title, hint) => {
    const empty = desk.createDiv({ cls: 'tvj-lq-room-empty' });
    empty.createDiv({ cls: 'tvj-lq-room-empty-title', text: title });
    if (hint) empty.createDiv({ cls: 'tvj-lq-room-muted', text: hint });
  };

  // ----- search: every hit, under its course and part -----
  const drawFound = (q) => {
    const hit = (f, where) => `${nameOf(f)} ${where} ${(STUDY_FACTS.get(f.path) || {}).preview || ''}`.toLowerCase().includes(q);
    let found = 0;
    const group = (label, files, where) => {
      const list = files.filter((f) => hit(f, where));
      if (!list.length) return;
      found += list.length;
      const block = desk.createDiv({ cls: 'tvj-lq-room-list' });
      sectionHead(block, label, lessonCount(list.length));
      const rows = block.createDiv({ cls: 'tvj-lq-room-rows' });
      for (const f of list) lessonRow(rows, f, { preview: true });
    };
    for (const c of courses) for (const part of c.parts) {
      const label = part.folder ? `${c.folder.name} / ${part.folder.name}` : c.folder.name;
      group(label, part.intro ? [part.intro, ...part.lessons] : part.lessons, label);
    }
    group(tx('Without a course'), tree.loose, '');
    if (!found) emptyState(tx('Nothing matches that.'));
  };

  // ----- a course: its parts, each with its lessons in order -----
  const drawCourse = () => {
    const head = desk.createDiv({ cls: 'tvj-lq-room-coursehead' });
    head.createEl('h2', { cls: 'tvj-lq-room-coursename', text: course.folder.name });
    head.createSpan({ cls: 'tvj-lq-room-muted', text: `${lessonCount(course.lessons.length)} · ${learnedOf(course.lessons)} ${tx('learned')}` });
    const acts = head.createDiv({ cls: 'tvj-lq-room-acts' });
    if (course.intro) textButton(acts, tx('Course index'), () => this.openLesson(course.intro));
    textButton(acts, `+ ${tx('New part')}`, () => this.addFolder(course.folder.path, 'Name of the part'));

    const picked = course.parts.find((part) => part.folder && part.folder.path === this.roomPart) || null;
    if (course.parts.length > 1) {
      const chips = desk.createDiv({ cls: 'tvj-lq-room-parts', attr: { role: 'tablist', 'aria-label': tx('Parts') } });
      const chip = (label, count, on, path) => {
        const b = chips.createEl('button', { cls: `tvj-lq-room-part${on ? ' is-active' : ''}`, attr: { role: 'tab', 'aria-selected': String(on) } });
        b.createSpan({ text: label });
        b.createSpan({ cls: 'tvj-lq-room-n', text: String(count) });
        b.addEventListener('click', () => go(course.folder.path, path));
      };
      chip(tx('All parts'), course.lessons.length, !picked, '');
      for (const part of course.parts) if (part.folder) chip(part.folder.name, part.lessons.length, picked === part, part.folder.path);
    }
    if (!course.parts.length) { emptyState(tx('No notes here yet'), tx('Press New note, or New part to split the course up.')); return; }
    for (const part of picked ? [picked] : course.parts) {
      const section = desk.createDiv({ cls: 'tvj-lq-room-list tvj-lq-room-section' });
      const side = section.createDiv({ cls: 'tvj-lq-room-section-side' });
      // a course with no folders in it has one part, which needs no name of its own
      const title = side.createEl('h3', { cls: 'tvj-lq-room-list-title', text: part.folder || course.parts.length > 1 ? partName(part) : tx('Lessons') });
      side.createSpan({ cls: 'tvj-lq-room-muted', text: `${learnedOf(part.lessons)} / ${part.lessons.length} ${tx('learned')}` });
      if (part.intro) textButton(side, tx('Start here'), () => this.openLesson(part.intro));
      if (part.folder) {
        textButton(side, `+ ${tx('New note')}`, (e) => newNoteIn(part.folder.path, e));
        folderMenu(title, part.folder, 'Name of the part', 'Delete this part and every note in it? It goes to the bin.');
      }
      const rows = section.createDiv({ cls: 'tvj-lq-room-rows' });
      for (const f of part.lessons) lessonRow(rows, f);
      if (!part.lessons.length) rows.createDiv({ cls: 'tvj-lq-room-muted tvj-lq-room-none', text: tx('No notes here yet') });
    }
  };

  // ----- the overview: every course laid out by part, then the ways to study -----
  const PEEK = 5;
  const drawOverview = () => {
    drawQuote();
    for (const c of courses) {
      const block = desk.createDiv({ cls: 'tvj-lq-room-list' });
      const head = sectionHead(block, c.folder.name, `${lessonCount(c.lessons.length)} · ${learnedOf(c.lessons)} ${tx('learned')}`);
      textButton(head, `${tx('Open course')} →`, () => go(c.folder.path));
      const map = block.createDiv({ cls: 'tvj-lq-room-map' });
      for (const part of c.parts) {
        const col = map.createDiv({ cls: 'tvj-lq-room-mappart' });
        const open = col.createEl('button', { cls: 'tvj-lq-room-mapname' });
        open.createSpan({ text: part.folder || c.parts.length > 1 ? partName(part) : tx('Lessons') });
        open.createSpan({ cls: 'tvj-lq-room-n', text: String(part.lessons.length) });
        open.addEventListener('click', () => go(c.folder.path, part.folder ? part.folder.path : ''));
        for (const f of part.lessons.slice(0, PEEK)) {
          const { no, title } = studyLessonLabel(nameOf(f));
          const line = col.createEl('button', { cls: `tvj-lq-room-peek${this.markOf(f).key === 'learned' ? ' is-learned' : ''}`, attr: { title } });
          line.createSpan({ cls: 'tvj-lq-room-row-no', text: no });
          line.createSpan({ cls: 'tvj-lq-room-peek-title', text: title });
          line.addEventListener('click', () => this.openLesson(f));
        }
        if (part.lessons.length > PEEK) textButton(col, LANG === 'vi' ? `Xem cả ${part.lessons.length} bài` : `All ${part.lessons.length} lessons`, () => go(c.folder.path, part.folder ? part.folder.path : ''));
      }
    }
    if (!courses.length) emptyState(tx('No notes here yet'), tx('A course is a folder: make one with New course. A folder inside it is a part.'));

    const recent = all.filter((f) => !studyIsIntro(nameOf(f))).sort((a, b) => b.stat.mtime - a.stat.mtime).slice(0, 4);
    if (recent.length) {
      const block = desk.createDiv({ cls: 'tvj-lq-room-list' });
      sectionHead(block, tx('Recent'));
      const rows = block.createDiv({ cls: 'tvj-lq-room-rows' });
      for (const f of recent) lessonRow(rows, f, { where: f.parent && f.parent.path !== this.root() ? f.parent.path.slice(this.root().length + 1).split('/').join(' / ') : '' });
    }
    drawSources();
    drawWeek();
  };

  // study from a video or from one of your trades
  const drawSources = () => {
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
  };

  // the week in one line of numbers, with everything put in so far under it
  const drawWeek = () => {
    const goal = Number(settings.studyGoal) || 150;
    this.roomWeek = desk.createDiv({ cls: 'tvj-lq-room-week' });
    this.drawRoomWeek(this.roomWeek, week, goal);
  };

  // the day's line, with who said it
  const drawQuote = () => {
    const [line, by, theme] = studyQuote(today);
    const quote = desk.createDiv({ cls: 'tvj-lq-room-quote' });
    const quoteHead = quote.createDiv({ cls: 'tvj-lq-room-quote-head' });
    quoteHead.createDiv({ cls: 'tvj-lq-room-quote-word', text: `${tx(theme)}.` });
    const share = quoteHead.createEl('button', { cls: 'tvj-lq-room-quote-share', attr: { type: 'button', 'aria-label': tx("Share today's quote"), title: tx("Share today's quote") } });
    setIcon(share, 'share');
    share.addEventListener('click', () => new QuoteCardModal(this.app, this.plugin, line, by, today).open());
    quote.createDiv({ cls: 'tvj-lq-room-quote-line', text: line });
    quote.createDiv({ cls: 'tvj-lq-room-quote-by', text: by });
  };

  const drawDesk = () => {
    desk.empty();
    const q = (this.roomSearch || '').trim().toLowerCase();
    nav.toggleClass('is-searching', !!q); // a search covers every course, so no course reads as picked
    if (q) drawFound(q); else if (course) drawCourse(); else drawOverview();
  };
  box.addEventListener('input', () => { this.roomSearch = box.value; drawDesk(); });
  drawDesk();

  // read the notes the room has not seen (or that changed), for previews, video marks and the word count
  const stale = all.filter((f) => f.extension === 'md' && !/\.excalidraw$/i.test(f.basename) && (STUDY_FACTS.get(f.path) || {}).mtime !== f.stat.mtime);
  if (stale.length) {
    Promise.all(stale.map(async (f) => {
      try { STUDY_FACTS.set(f.path, { mtime: f.stat.mtime, ...studyNoteFacts(await this.app.vault.cachedRead(f)) }); } catch (e) { /* unreadable: left out */ }
    })).then(() => {
      if (!desk.isConnected) return;
      if ((this.roomSearch || '').trim() || course) drawDesk();
    });
  }
};

LessonsView.prototype.drawRoomWeek = function drawRoomWeek(line, week, goal) {
  const streak = week.streak > 1 ? ` · ${week.streak} ${tx('days in a row')}` : '';
  line.setText(`${tx('This week')} ${studyMinutesText(week.week)} ${tx('of')} ${studyMinutesText(goal)}${streak}`);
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
