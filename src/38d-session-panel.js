// ---------- Vision's Session tab: the right panel's session mode (phases, mistake tracker, Trade Gate, unreviewed count) ----------
// Ideas from Journalit's Session Mode, Demon Tracker and Trade Gate, written fresh. Nothing starts by itself: the phase follows
// the clock (or the button that ends the session), and every count is of things done, never of money.

const SESSION_DEFAULT = { start: '09:30', end: '12:00' };
/** The trade gate's own questions: a No on a 'wait' question says wait, on a 'stop' one says no trade. */
const GATE_QUESTIONS = [
  { q: 'Is this one of your named setups?', onNo: 'stop' },
  { q: 'Are the stop and the size set, and inside your cap?', onNo: 'stop' },
  { q: 'Is the higher timeframe on your side?', onNo: 'wait' },
  { q: 'Calm, not chasing the last trade?', onNo: 'wait' },
];

/** "HH:MM" -> "HH:MM" when valid, else the fallback. */
const sessionClock = (v, fallback) => (/^([01]?\d|2[0-3]):[0-5]\d$/.test(String(v || '').trim()) ? String(v).trim().replace(/^(\d):/, '0$1:') : fallback);

/** Today's session window (New York wall time, ETH) as moments, and where `now` is in it.
 *  phase: 'prepare' (before the start), 'live', 'ended' (after the end, or ended by hand: `endedByHand`).
 *  next: the moment the phase changes (null once ended). */
function sessionPhase({ now = Date.now(), start = SESSION_DEFAULT.start, end = SESSION_DEFAULT.end, endedByHand = false, startedByHand = false } = {}) {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(now)); // the New York date
  const shift = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const from = sessionClock(start, SESSION_DEFAULT.start), to = sessionClock(end, SESSION_DEFAULT.end);
  const over = (d) => { const a = nyMoment(d, from); let b = nyMoment(d, to); if (b <= a) b = nyMoment(shift(d, 1), to); return [a, b]; }; // a window past midnight ends the next day
  let [startMs, endMs] = over(day);
  const [pa, pb] = over(shift(day, -1));
  if (to <= from && now >= pa && now < pb) { startMs = pa; endMs = pb; } // after midnight, yesterday's overnight window is still running
  const phase = endedByHand || now >= endMs ? 'ended' : now >= startMs || startedByHand ? 'live' : 'prepare';
  return { phase, startMs, endMs, next: phase === 'prepare' ? startMs : phase === 'live' ? endMs : null, day };
}

/** The same moment as a short clock in a zone ('America/New_York', 'Asia/Ho_Chi_Minh'). */
const clockIn = (ms, zone) => new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));

/** Where `now` sits on the hairline timeline, 0..1: two hours of preparing, the session, an hour after it. */
function sessionProgress(win, now = Date.now()) {
  const from = win.startMs - 2 * 3600000, to = win.endMs + 3600000;
  return Math.max(0, Math.min(1, (now - from) / (to - from)));
}

/** The mistakes counted today (a tap per mistake, kept in settings.sessionMistakes) and the stop line.
 *  stop: how many in a day tell you to stop (0 = off). */
function mistakeTally(settings, today) {
  const kept = settings && settings.sessionMistakes && settings.sessionMistakes.date === today ? settings.sessionMistakes.counts || {} : {};
  const counts = Object.entries(kept).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const total = counts.reduce((n, [, c]) => n + c, 0);
  const stop = Math.max(0, Math.round(Number(settings && settings.mistakeStop)) || 0);
  return { counts, total, stop, hit: stop > 0 && total >= stop };
}

/** The Trade Gate questions from `settings.tradeGate.questions` when customized, else the built-in 4 questions. */
function gateQuestionsOf(settings) {
  const raw = settings && settings.tradeGate && Array.isArray(settings.tradeGate.questions) ? settings.tradeGate.questions : null;
  if (!raw) return GATE_QUESTIONS;
  const clean = raw
    .map((item) => ({ q: String((item && item.q) || '').trim(), onNo: item && item.onNo === 'wait' ? 'wait' : 'stop' }))
    .filter((item) => item.q);
  return clean.length ? clean : GATE_QUESTIONS;
}

/** Normalized Trade Gate configuration (`enabled` and `questions`). */
function tradeGateConfig(settings) {
  const tg = (settings && settings.tradeGate) || {};
  return { enabled: tg.enabled !== false, questions: gateQuestionsOf(settings) };
}

/** Customize Trade Gate: enable/disable, session hours, daily caps, and custom Yes/No questions (No -> Stop or Wait). */
class TradeGateModal extends ThemedModal {
  constructor(app, plugin, onSaved) {
    super(app);
    this.plugin = plugin;
    this.onSaved = onSaved;
  }
  onOpen() {
    this.modalEl.addClass('tvj-gate-modal');
    this.render();
  }
  render() {
    const { contentEl } = this;
    const s = this.plugin.settings;
    const tg = s.tradeGate || (s.tradeGate = {});
    const cfg = tradeGateConfig(s);
    let questions = cfg.questions.map((x) => ({ ...x }));
    const save = async (nextQs) => {
      if (nextQs) questions = nextQs;
      tg.questions = questions.map((x) => ({ q: String(x.q || '').trim(), onNo: x.onNo === 'wait' ? 'wait' : 'stop' })).filter((x) => x.q);
      if (!tg.questions.length) tg.questions = GATE_QUESTIONS.map((x) => ({ ...x }));
      await this.plugin.saveData(s);
      this.plugin.refreshViews();
      if (this.onSaved) this.onSaved();
    };
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Trade Gate', undefined, 'Trade Gate');
    contentEl.createEl('p', { cls: 'tvj-muted', text: tx('Customize the pre-trade questions, what a No means, and your session limits.') });

    new Setting(contentEl).setName(tx('Turn on Trade Gate')).setDesc(tx('Off: hides Trade Gate from the Session desk and top strip.'))
      .addToggle((t) => t.setValue(cfg.enabled).onChange(async (v) => { tg.enabled = v; await save(); }));

    const row = contentEl.createDiv({ cls: 'tvj-gate-session-row' });
    const field = (label, val, ph, onChange, type = 'text') => {
      const box = row.createDiv({ cls: 'tvj-setup-field' });
      box.createSpan({ cls: 'tvj-setup-mono', text: tx(label) });
      const inp = box.createEl('input', { type, attr: { placeholder: ph, 'aria-label': tx(label) } });
      inp.value = val;
      inp.addEventListener('change', () => onChange(inp.value));
    };
    field('Opens (NY)', sessionClock(s.sessionStart, SESSION_DEFAULT.start), '09:30', async (v) => { s.sessionStart = sessionClock(v, SESSION_DEFAULT.start); await save(); });
    field('Ends (NY)', sessionClock(s.sessionEnd, SESSION_DEFAULT.end), '12:00', async (v) => { s.sessionEnd = sessionClock(v, SESSION_DEFAULT.end); await save(); });
    field('Max trades per day', String(s.maxTradesPerDay ?? 3), '3', async (v) => { const k = Math.round(Number(v)); s.maxTradesPerDay = Number.isFinite(k) && k >= 0 ? k : 3; await save(); }, 'number');
    field('Mistake stop', String(s.mistakeStop || 0), '0', async (v) => { const k = Math.round(Number(v)); s.mistakeStop = Number.isFinite(k) && k >= 0 ? k : 0; await save(); }, 'number');

    contentEl.createDiv({ cls: 'tvj-style-label', text: tx('Checklist questions') });
    const list = contentEl.createDiv({ cls: 'tvj-gate-q-list' });
    const drawList = () => {
      list.empty();
      questions.forEach((item, idx) => {
        const qRow = list.createDiv({ cls: 'tvj-gate-q-row' });
        const inp = qRow.createEl('input', { type: 'text', cls: 'tvj-gate-q-input', attr: { placeholder: tx('Question…'), 'aria-label': `${tx('Question')} ${idx + 1}` } });
        inp.value = item.q;
        inp.addEventListener('change', () => { questions[idx].q = inp.value; save(); });
        const mode = vkSwitch(qRow, [['stop', tx('No → Stop')], ['wait', tx('No → Wait')]], item.onNo, (v) => {
          questions[idx].onNo = v;
          if (mode && mode.vkSet) mode.vkSet(v);
          save();
        }, { cls: 'tvj-gate-q-mode', aria: tx('When answered No') });
        const mv = qRow.createDiv({ cls: 'tvj-gate-q-move' });
        const mvBtn = (icon, label, dir) => {
          const b = mv.createEl('button', { cls: 'tvj-lq-icon-btn', attr: { 'aria-label': tx(label), title: tx(label) } });
          setIcon(b, icon);
          b.disabled = (idx + dir < 0) || (idx + dir >= questions.length);
          b.addEventListener('click', () => {
            const to = idx + dir;
            if (to < 0 || to >= questions.length) return;
            const [picked] = questions.splice(idx, 1);
            questions.splice(to, 0, picked);
            drawList();
            save();
          });
        };
        mvBtn('chevron-up', 'Move up', -1);
        mvBtn('chevron-down', 'Move down', 1);
        const del = mv.createEl('button', { cls: 'tvj-lq-icon-btn', attr: { 'aria-label': tx('Remove question'), title: tx('Remove question') } });
        setIcon(del, 'trash-2');
        del.disabled = questions.length <= 1;
        del.addEventListener('click', () => {
          if (questions.length <= 1) return;
          questions.splice(idx, 1);
          drawList();
          save();
        });
      });
    };
    drawList();

    const foot = contentEl.createDiv({ cls: 'tvj-options tvj-gate-foot' });
    foot.createEl('button', { text: tx('+ Add question') }).addEventListener('click', () => {
      questions.push({ q: tx('Are my rules and setup clear?'), onNo: 'wait' });
      drawList();
      save();
    });
    foot.createEl('button', { text: tx('Reset defaults') }).addEventListener('click', async () => {
      delete tg.questions;
      questions = GATE_QUESTIONS.map((x) => ({ ...x }));
      drawList();
      await this.plugin.saveData(s);
      this.plugin.refreshViews();
      if (this.onSaved) this.onSaved();
    });
    foot.createEl('button', { text: tx('Done'), cls: 'mod-cta' }).addEventListener('click', async () => { await save(); this.close(); });
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** The Trade Gate's verdict from today's limits and the answers so far (answers[i] true / false / undefined).
 *  outcome: 'stop' (no trade), 'wait', 'go', or 'open' (questions left). why: the first thing that says no. */
function tradeGate({ done = false, doneWhy = '', answers = [], questions = GATE_QUESTIONS } = {}) {
  if (done) return { outcome: 'stop', why: doneWhy || 'limit' };
  let wait = null;
  for (let i = 0; i < questions.length; i++) {
    if (answers[i] === false) {
      if (questions[i].onNo === 'stop') return { outcome: 'stop', why: questions[i].q };
      wait = wait || questions[i].q;
    }
  }
  if (wait) return { outcome: 'wait', why: wait };
  if (questions.some((_, i) => answers[i] === undefined)) return { outcome: 'open', why: '' };
  return { outcome: 'go', why: '' };
}

/** The day as a timeline: three chapters (Prepare: two hours before the window, Live: the window, Ended: an hour after) as positions 0..1.
 *  `win` is a sessionPhase() result; `items` are { trade, file? } of the day. Trades and log entries inside the track are merged into `groups`
 *  (everything within 4% of a group's first item), so one row never piles up; those outside it are listed in `before` / `after`, not drawn as marks.
 *  `current` is the phase the day is in and `now` { pos, inside } is the current time on the track. */
function sessionTimeline(items, entries, win, nowMs = Date.now()) {
  const from = win.startMs - 2 * 3600000, to = win.endMs + 3600000, span = to - from;
  const at = (ms) => Math.max(0, Math.min(1, (ms - from) / span));
  const chapters = [['prepare', from, win.startMs], ['live', win.startMs, win.endMs], ['ended', win.endMs, to]].map(([key, a, b]) => ({ key, from: at(a), to: at(b), current: key === win.phase }));
  const all = [];
  for (const x of items) {
    const t = x.trade || x, ms = /^\d{4}-\d{2}-\d{2}$/.test(t.date) && /^\d{1,2}:\d{2}/.test(t.time) ? new Date(`${t.date}T${String(t.time).slice(0, 5).padStart(5, '0')}:00`).getTime() : NaN;
    if (!Number.isFinite(ms)) continue;
    all.push({ kind: 'trade', ms, trade: t, file: x.file || null, rules: tradeRules(t), mistakes: t.mistakes || [] });
  }
  for (const e of entries || []) all.push({ kind: e.kind === 'mistake' ? 'mistake' : e.kind === 'gate' ? 'gate' : 'log', ms: e.at, text: e.text });
  all.sort((a, b) => a.ms - b.ms);
  const groups = [], before = [], after = [];
  const rank = ['trade', 'mistake', 'gate', 'log'];
  for (const m of all) {
    if (m.ms < from) { before.push(m); continue; }
    if (m.ms > to) { after.push(m); continue; }
    let g = groups[groups.length - 1];
    if (!g || at(m.ms) - g.pos >= 0.04) { g = { pos: at(m.ms), items: [], kind: m.kind, broke: false }; groups.push(g); }
    g.items.push(m);
    if (rank.indexOf(m.kind) < rank.indexOf(g.kind)) g.kind = m.kind;
    if (m.kind === 'trade' && m.rules.broken) g.broke = true;
  }
  return { chapters, groups, before, after, current: win.phase, now: { pos: at(nowMs), inside: nowMs >= from && nowMs <= to } };
}

/** What the hover card says for one mark's items: the time (or time span), then short lines; the same note repeated reads "text ×3", several
 *  trades read as a count and their net. `file` is set only for a single trade, which a click opens. */
function timelineCard(items, opts = {}) {
  const first = items[0].ms, last = items[items.length - 1].ms;
  const when = (zone) => { const a = clockIn(first, zone), b = clockIn(last, zone); return a === b ? a : `${a}–${b}`; };
  const trades = items.filter((m) => m.kind === 'trade'), lines = [];
  if (trades.length) {
    const kept = trades.reduce((n, m) => n + m.rules.kept, 0), total = trades.reduce((n, m) => n + m.rules.total, 0);
    const mistakes = [...new Set(trades.flatMap((m) => m.mistakes))];
    lines.push({ text: trades.length === 1 ? `${trades[0].trade.symbol} ${tx(trades[0].trade.direction)}` : `${trades.length} ${tx('trades')}` });
    lines.push({ text: total ? `${kept}/${total} ${tx('rules kept')}` : tx('Rules not checked'), sub: true });
    if (mistakes.length) lines.push({ text: `${tx('Mistakes')}: ${mistakes.join(', ')}`, sub: true });
    if (!opts.hideMoney) lines.push({ text: `${trades.length > 1 ? `${tx('net')} ` : ''}${money(trades.reduce((n, m) => n + netPnl(m.trade), 0))}`, sub: true, money: true });
  }
  const notes = new Map();
  for (const m of items) if (m.kind !== 'trade') notes.set(m.text, (notes.get(m.text) || 0) + 1);
  for (const [text, n] of notes) lines.push({ text: n > 1 ? `${text} ×${n}` : text });
  return { head: `${when('America/New_York')} NY · ${when('Asia/Ho_Chi_Minh')} VN`, lines, file: items.length === 1 && items[0].file ? items[0].file : null };
}

/** Today's session log (settings.sessionLog = { date, entries: [{ at, kind, text }] }): the entries, oldest first. */
function sessionLogOf(settings, today) {
  const l = settings && settings.sessionLog;
  return l && l.date === today && Array.isArray(l.entries) ? l.entries.filter((e) => e && Number.isFinite(e.at) && String(e.text || '').trim()) : [];
}
/** Adds an entry to today's log (a new day starts a new log); text is trimmed to 280 characters, the log keeps 200. Returns false for empty text. */
function addSessionLog(settings, today, kind, text, at = Date.now()) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 280);
  if (!clean) return false;
  settings.sessionLog = { date: today, entries: [...sessionLogOf(settings, today), { at, kind: kind || 'note', text: clean }].slice(-200) };
  return true;
}
/** The log as plain markdown for the day note: "- 09:41 NY · 21:41 VN: text" (no money, only what happened). */
function sessionLogMarkdown(entries) {
  return entries.map((e) => `- ${clockIn(e.at, 'America/New_York')} NY · ${clockIn(e.at, 'Asia/Ho_Chi_Minh')} VN: ${e.text}`).join('\n');
}

/** The first Trade Gate question without an answer: answers is a short or empty array (a sparse array reads undefined), so look at each question. */
function gateNext(answers, questions = GATE_QUESTIONS) {
  for (let i = 0; i < questions.length; i++) if (answers[i] === undefined) return i;
  return -1;
}

/** Draws the Session tab into `root`; `view` is the today panel (its app and plugin). */
/** `opts.lean` (Priority's Dashboard): only what a live session needs: the clock and its keys, Trade Gate, trades today and
 *  mistakes. The ritual, timeline, unreviewed count and log stay in the side panel. */
function renderSessionTab(view, root, opts = {}) {
  const lean = !!opts.lean;
  const { app, plugin } = view;
  const s = plugin.settings, vi = LANG === 'vi';
  const today = isoDay(new Date());
  const redraw = () => { root.empty(); renderSessionTab(view, root, opts); if (LANG === 'vi') localize(root); };
  const save = async () => { await plugin.saveData(s); refreshVisionHud(plugin); }; // the mood canvas follows at once
  const log = async (kind, text) => { if (addSessionLog(s, today, kind, text)) await save(); };
  const mono = (parent, text, cls = '') => parent.createDiv({ cls: `tvj-ses-mono ${cls}`.trim(), text });
  const byHand = s.sessionEnded === today;
  const win = sessionPhase({ endedByHand: byHand, startedByHand: s.sessionStarted === today, start: s.sessionStart, end: s.sessionEnd });
  const allItems = plugin.getTrades();
  const trades = allItems.map((x) => x.trade);
  const todayItems = allItems.filter((x) => x.trade.date === today).sort((a, b) => byTime(a.trade, b.trade));
  const todays = todayItems.map((x) => x.trade);
  const pending = plugin.getTrades(null, true).filter((x) => !x.trade.reviewed).length;
  const cache = s.calendarCache && Array.isArray(s.calendarCache.events) ? s.calendarCache.events : null;
  const g = glanceOf({ trades, accountInfo: s.accountInfo, payouts: s.payouts, lastAccount: s.lastAccount, maxTrades: s.maxTradesPerDay, events: cache });

  // Priority's Horizontal Expanding Accordion Cockpit (side-by-side panels with vertical spines, rotating + marks & dim-siblings)
  if (lean) {
    const t = g.today;
    const ch = g.account && g.account.ch;
    const tally = mistakeTally(s, today);
    const cl = sessionChecklist(s, today);
    const entries = sessionLogOf(s, today);
    const accNames = [...new Set([...Object.keys(s.accountInfo || {}), ...trades.map(accountName).filter(Boolean)])];
    const dd = typeof drawdownBoard === 'function' ? drawdownBoard(accNames, trades, s.accountInfo, s.payouts, today, g.account && g.account.name) : { rows: [] };
    const answers = view.gate || (view.gate = []);
    const stepsDone = answers.filter((a) => a !== undefined).length;
    const gateActive = win.phase === 'live' || !!view.gateOpen || stepsDone > 0;
    const activePanel = ['gate', 'risk', 'plan', 'log'].includes(view.prioPanel) ? view.prioPanel : 'gate';

    const desk = root.createDiv({ cls: 'tvj-prio-desk tvj-prio-hacc' });
    const panelMap = new Map();
    const openPanel = (key) => {
      view.prioPanel = key;
      for (const [k, el] of panelMap.entries()) {
        const on = k === key;
        el.classList.toggle('is-open', on);
        const sp = el.querySelector('.tvj-prio-spine');
        if (sp) sp.setAttribute('aria-expanded', String(on));
      }
    };
    const makePanel = (key, title, summary, spineMetric) => {
      const on = activePanel === key;
      const sec = desk.createEl('section', { cls: `tvj-prio-panel${on ? ' is-open' : ''}`, attr: { 'data-strip': key } });
      const spine = sec.createEl('button', { cls: 'tvj-prio-spine', attr: { type: 'button', 'aria-expanded': String(on), 'aria-label': tx(title) } });
      spine.createSpan({ cls: 'tvj-prio-spine-plus', attr: { 'aria-hidden': 'true' } });
      spine.createSpan({ cls: 'tvj-prio-spine-title', text: tx(title) });
      spine.createSpan({ cls: 'tvj-prio-spine-val', text: spineMetric || summary || '' });
      spine.addEventListener('click', () => openPanel(key));
      const stage = sec.createDiv({ cls: 'tvj-prio-stage' });
      panelMap.set(key, sec);
      return stage;
    };

    // Panel 1: Session & Trade Gate (expanded wide by default, with 4 corner + marks that rotate on CTA hover)
    const tgCfg = tradeGateConfig(s);
    const gateQs = tgCfg.questions;
    const gateVerdict = tgCfg.enabled && gateActive ? tradeGate({ done: t.done, doneWhy: t.why, answers, questions: gateQs }) : null;
    const gateSummary = !tgCfg.enabled ? tx('Off')
      : !gateActive ? tx('Ready')
      : gateVerdict.outcome === 'open' ? `${tx('Step')} ${Math.min(stepsDone + 1, gateQs.length)} ${tx('of')} ${gateQs.length}`
      : tx(gateVerdict.outcome === 'go' ? 'Go' : gateVerdict.outcome === 'wait' ? 'Wait' : 'No trade');
    const phaseShort = tx(win.phase === 'prepare' ? 'Prepare' : win.phase === 'live' ? 'Live' : 'Ended');
    const gateStage = makePanel('gate', 'Session & Gate', gateSummary, win.next ? countdown(win.next) : phaseShort);
    gateStage.classList.add('is-gate-stage', `is-${win.phase}`);
    for (const pos of ['tl', 'tr', 'bl', 'br']) {
      const cp = gateStage.createSpan({ cls: `tvj-prio-cplus is-${pos}`, attr: { 'aria-hidden': 'true' } });
      cp.createEl('i', { cls: 'is-h' });
      cp.createEl('i', { cls: 'is-v' });
    }
    const topBar = gateStage.createDiv({ cls: 'tvj-prio-eyebrow' });
    const phaseTag = topBar.createSpan({ cls: 'tvj-prio-phase-tag' });
    phaseTag.createSpan({ cls: 'tvj-prio-dot', attr: { 'aria-hidden': 'true' } });
    mono(phaseTag, phaseShort, 'tvj-ses-phase');
    const accLabel = (g.account && g.account.name) || tx('All accounts');
    topBar.createEl('button', { cls: 'tvj-prio-acc-link', text: accLabel, attr: { type: 'button' } }).addEventListener('click', () => plugin.openView(ACCOUNTS_VIEW_TYPE));

    const heroBlock = gateStage.createDiv({ cls: 'tvj-prio-hhero' });
    const bigRow = heroBlock.createDiv({ cls: 'tvj-prio-bigrow' });
    const big = bigRow.createDiv({ cls: 'tvj-ses-big' });
    if (win.next) big.setText(countdown(win.next)); else big.setText(todays.length ? `${todays.length} ${tx(todays.length === 1 ? 'trade' : 'trades')}` : tx('Session over'));
    const act = bigRow.createDiv({ cls: 'tvj-ses-actions' });
    act.createEl('button', { cls: 'tvj-prio-logbtn mod-cta', text: `+ ${tx('Log trade')}`, attr: { type: 'button' } }).addEventListener('click', () => new NewTradeModal(app, plugin).open());
    if (win.phase === 'ended') {
      act.createEl('button', { cls: 'tvj-ses-btn', text: tx('Day review') }).addEventListener('click', () => new DayReviewModal(app, plugin, today, plugin.todayScope(), 'review').open());
      if (byHand) act.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Reopen') }).addEventListener('click', async () => { s.sessionEnded = ''; await log('phase', tx('Session reopened')); await save(); redraw(); });
    } else {
      if (win.phase === 'prepare') act.createEl('button', { cls: 'tvj-ses-btn', text: tx('Start session') }).addEventListener('click', async () => { s.sessionStarted = today; await log('phase', tx('Session started')); await save(); redraw(); });
      act.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('End session') }).addEventListener('click', async () => { s.sessionEnded = today; await log('phase', tx('Session ended')); await save(); redraw(); });
    }
    heroBlock.createDiv({ cls: 'tvj-ses-sub', text: win.phase === 'prepare' ? tx('until the session opens') : win.phase === 'live' ? tx('until the session ends') : tx('Write the day review while it is fresh.') });
    const line = heroBlock.createDiv({ cls: 'tvj-ses-line' });
    line.createDiv({ cls: 'tvj-ses-fill' }).style.setProperty('--p', String(Math.round(sessionProgress(win) * 100) / 100));

    const gateWrap = gateStage.createDiv({ cls: 'tvj-prio-gate-band' });
    const gh = gateWrap.createDiv({ cls: 'tvj-ses-head' });
    const gTitle = gh.createSpan({ cls: 'tvj-prio-sq-head' });
    gTitle.createEl('i', { cls: 'tvj-prio-sq', attr: { 'aria-hidden': 'true' } });
    mono(gTitle, tx('Trade Gate'), 'tvj-ses-gate-title');
    const ghRight = gh.createSpan({ cls: 'tvj-ses-head-right' });
    ghRight.createSpan({ cls: 'tvj-ses-count', text: gateSummary });
    const gCfgBtn = ghRight.createEl('button', { cls: 'tvj-lq-icon-btn tvj-gate-cfg-btn', attr: { 'aria-label': tx('Customize Trade Gate'), title: tx('Customize Trade Gate'), type: 'button' } });
    setIcon(gCfgBtn, 'sliders-horizontal');
    gCfgBtn.addEventListener('click', () => new TradeGateModal(app, plugin, redraw).open());
    const gate = gateWrap.createDiv({ cls: `tvj-ses-gate is-hacc-gate${tgCfg.enabled && gateActive ? ' is-active' : ' is-ready'}` });
    if (!tgCfg.enabled) {
      gate.createDiv({ cls: 'tvj-ses-gate-sub', text: tx('Trade Gate is off. Open customize to turn it back on.') });
    } else if (!gateActive) {
      gate.createDiv({ cls: 'tvj-ses-gate-sub', text: tx('Check your rules before taking a trade.') });
      gate.createEl('button', { cls: 'tvj-ses-btn is-primary tvj-ses-gate-go', text: tx('Run Trade Gate'), attr: { type: 'button' } }).addEventListener('click', () => { view.prioPanel = 'gate'; view.gateOpen = true; view.gate = []; view.gateLogged = false; redraw(); });
    } else {
      const word = (o) => tx(o === 'go' ? 'Go' : o === 'wait' ? 'Wait' : 'No trade');
      if (gateVerdict.outcome === 'open') {
        const i = gateNext(answers, gateQs);
        gate.createDiv({ cls: 'tvj-ses-question', text: tx(gateQs[i].q) });
        const row = gate.createDiv({ cls: 'tvj-ses-answers' });
        for (const [val, label, primary] of [[true, 'Yes', true], [false, 'No', false]]) {
          row.createEl('button', { cls: `tvj-ses-pill${primary ? ' is-primary' : ''}`, text: tx(label), attr: { type: 'button' } }).addEventListener('click', () => { view.prioPanel = 'gate'; answers[i] = val; redraw(); });
        }
        if (stepsDone > 0 || (win.phase !== 'live' && view.gateOpen)) {
          const gf = gate.createDiv({ cls: 'tvj-ses-foot' });
          gf.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Reset'), attr: { type: 'button' } }).addEventListener('click', () => { view.prioPanel = 'gate'; view.gate = []; view.gateLogged = false; view.gateOpen = false; redraw(); });
        }
      } else {
        vkEmphasise(gate.createDiv({ cls: `tvj-ses-verdict is-${gateVerdict.outcome}` }), word(gateVerdict.outcome), gateVerdict.outcome === 'stop' ? ['trade', 'lệnh'] : []);
        if (gateVerdict.why) gate.createDiv({ cls: 'tvj-ses-why', text: gateVerdict.why === 'daily' ? tx('Daily loss limit reached.') : gateVerdict.why === 'trades' || gateVerdict.why === 'limit' ? tx("That's your trade limit for today.") : tx(gateVerdict.why) });
        if (!view.gateLogged) { view.gateLogged = true; log('gate', `${tx('Gate')}: ${word(gateVerdict.outcome)}${gateVerdict.why && gateVerdict.why !== 'daily' && gateVerdict.why !== 'trades' && gateVerdict.why !== 'limit' ? ` (${tx(gateVerdict.why)})` : ''}`); }
        gate.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Ask again'), attr: { type: 'button' } }).addEventListener('click', () => { view.prioPanel = 'gate'; view.gate = []; view.gateLogged = false; redraw(); });
      }
    }

    const foot = gateStage.createDiv({ cls: 'tvj-prio-left-foot' });
    const span = (zone) => `${clockIn(win.startMs, zone)}–${clockIn(win.endMs, zone)}`;
    const fTimes = foot.createDiv({ cls: 'tvj-prio-foot-row' });
    fTimes.createSpan({ text: `NY ${span('America/New_York')} · VN ${span('Asia/Ho_Chi_Minh')}` });
    const roomStr = ch && ch.dailyLoss && Number.isFinite(ch.todayRoom)
      ? `${tx('Daily room')} ${money(Math.max(0, Math.round(ch.todayRoom)))}`
      : `${tx('Today')} ${t.count ? money(Math.round(t.pnl)) : '—'}`;
    const fRight = fTimes.createSpan({ cls: 'tvj-prio-foot-stats' });
    fRight.createSpan({ cls: 'tvj-lq-money', text: roomStr });
    fRight.createSpan({ text: ` · ${t.max ? `${t.count} ${tx('of')} ${t.max}` : t.count} ${tx(t.count === 1 ? 'trade' : 'trades')}` });

    const stageHeader = (host, title, meta) => {
      const h = host.createDiv({ cls: 'tvj-prio-stage-head' });
      const left = h.createSpan({ cls: 'tvj-prio-sq-head' });
      left.createEl('i', { cls: 'tvj-prio-sq', attr: { 'aria-hidden': 'true' } });
      mono(left, tx(title), 'tvj-prio-sec-title');
      if (meta) h.createSpan({ cls: 'tvj-prio-acc-meta', text: meta });
      return h;
    };

    // Panel 2: Risk & Accounts + Today's Tape
    const topAcc = dd.rows && dd.rows[0];
    const riskMetric = topAcc ? money(Math.max(0, Math.round(topAcc.room))) : (t.max ? `${t.count} ${tx('of')} ${t.max}` : String(t.count));
    const riskStage = makePanel('risk', 'Risk & accounts', topAcc ? `${topAcc.name} · ${riskMetric}` : riskMetric, riskMetric);
    stageHeader(riskStage, 'Risk & accounts', topAcc ? `${topAcc.name} · ${riskMetric}` : '');
    const riskBody = riskStage.createDiv({ cls: 'tvj-prio-stage-scroll' });
    const grid = riskBody.createDiv({ cls: 'tvj-prio-guardrails' });
    const m1 = grid.createDiv({ cls: 'tvj-prio-metric' });
    if (ch && ch.dailyLoss && Number.isFinite(ch.todayRoom)) {
      m1.createDiv({ cls: 'tvj-prio-metric-lbl', text: tx('Daily room') });
      m1.createDiv({ cls: 'tvj-prio-metric-val tvj-lq-money', text: money(Math.max(0, Math.round(ch.todayRoom))) });
      m1.createDiv({ cls: 'tvj-prio-metric-sub tvj-lq-money', text: `${tx('of')} ${money(Math.round(ch.dailyLoss))}` });
    } else {
      m1.createDiv({ cls: 'tvj-prio-metric-lbl', text: tx('Today') });
      m1.createDiv({ cls: 'tvj-prio-metric-val tvj-lq-money', text: t.count ? money(Math.round(t.pnl)) : '—' });
      m1.createDiv({ cls: 'tvj-prio-metric-sub', text: ch && Number.isFinite(ch.room) ? `${tx('Drawdown room')} ${money(Math.max(0, Math.round(ch.room)))}` : tx('Session net') });
    }
    const m2 = grid.createDiv({ cls: 'tvj-prio-metric' });
    if (t.max) {
      m2.createDiv({ cls: 'tvj-prio-metric-lbl', text: tx('Trades left') });
      m2.createDiv({ cls: 'tvj-prio-metric-val', text: String(t.left) });
      m2.createDiv({ cls: 'tvj-prio-metric-sub', text: `${t.count} ${tx('of')} ${t.max}` });
    } else {
      m2.createDiv({ cls: 'tvj-prio-metric-lbl', text: tx('Trades today') });
      m2.createDiv({ cls: 'tvj-prio-metric-val', text: String(t.count) });
      m2.createDiv({ cls: 'tvj-prio-metric-sub', text: tx('No daily cap') });
    }
    if (g.news && g.news.next) {
      const nRow = riskBody.createDiv({ cls: `tvj-prio-news${g.news.inWindow ? ' is-warn' : ''}` });
      nRow.createSpan({ cls: 'tvj-prio-mono', text: g.news.high ? tx('High news') : tx('News') });
      nRow.createSpan({ text: `${g.news.next.title} · ${clockIn(g.news.next.at, 'America/New_York')} NY` });
    }
    if (dd.rows && dd.rows.length) {
      const board = riskBody.createDiv({ cls: 'tvj-prio-dd' });
      mono(board, tx('Live accounts'), 'tvj-prio-dd-lbl');
      const ddList = board.createDiv({ cls: 'tvj-prio-dd-list' });
      for (const r of dd.rows.slice(0, 6)) {
        const row = ddList.createEl('button', { cls: `tvj-prio-dd-row is-${r.level}`, attr: { type: 'button' } });
        const top = row.createDiv({ cls: 'tvj-prio-dd-top' });
        top.createSpan({ cls: 'tvj-prio-dd-name', text: r.name });
        top.createSpan({ cls: 'tvj-prio-dd-room tvj-lq-money', text: money(Math.max(0, Math.round(r.room))) });
        const track = row.createDiv({ cls: 'tvj-prio-dd-bar' });
        track.createDiv({ cls: 'tvj-prio-dd-fill', attr: { style: `width:${Math.max(0, Math.min(100, Math.round(r.share * 100)))}%` } });
        row.addEventListener('click', () => plugin.openView(ACCOUNTS_VIEW_TYPE));
      }
    }
    const tapeSec = riskBody.createDiv({ cls: 'tvj-prio-tape-wrap' });
    const tapeHead = tapeSec.createDiv({ cls: 'tvj-ses-head' });
    mono(tapeHead, tx("Today's tape"), 'tvj-prio-dd-lbl');
    if (todayItems.length) tapeHead.createSpan({ cls: 'tvj-prio-tape-net tvj-lq-money', text: money(Math.round(t.pnl)) });
    if (!todayItems.length) {
      tapeSec.createDiv({ cls: 'tvj-ses-sub', text: tx('No trades taken this session.') });
    } else {
      const list = tapeSec.createDiv({ cls: 'tvj-prio-tape' });
      for (const item of todayItems) {
        const tr = item.trade;
        const r = list.createEl('button', { cls: 'tvj-prio-tape-row', attr: { type: 'button' } });
        const sym = r.createSpan({ cls: 'tvj-prio-tape-sym' });
        sym.createEl('strong', { text: tr.symbol || '—' });
        sym.createSpan({ cls: 'tvj-prio-tape-meta', text: [tr.side ? tx(tr.side) : '', tr.time || ''].filter(Boolean).join(' · ') });
        const vals = r.createSpan({ cls: 'tvj-prio-tape-vals' });
        const rr = rMultiple(tr);
        if (rr !== null && Number.isFinite(rr)) vals.createSpan({ cls: 'tvj-prio-tape-r', text: `${rr > 0 ? '+' : ''}${rr.toFixed(1)}R` });
        vals.createSpan({ cls: 'tvj-prio-tape-pnl tvj-lq-money', text: money(Math.round(netPnl(tr))) });
        if (item.file) r.addEventListener('click', () => app.workspace.getLeaf(false).openFile(item.file));
      }
    }

    // Panel 3: Pre-Market Plan & Checklist
    const clMetric = `${cl.done.size} ${tx('of')} ${cl.items.length}`;
    const planStage = makePanel('plan', 'Plan & checklist', clMetric, clMetric);
    const pHead = stageHeader(planStage, 'Plan & checklist', clMetric);
    const scope = plugin.todayScope();
    const openPlan = () => new DayReviewModal(app, plugin, today, scope, 'plan').open();
    pHead.createEl('button', { cls: 'tvj-ses-cl-edit', text: tx('Edit plan'), attr: { type: 'button' } }).addEventListener('click', openPlan);
    const planBody = planStage.createDiv({ cls: 'tvj-prio-stage-scroll' });
    const planRow = planBody.createDiv({ cls: 'tvj-prio-plan-box', attr: { role: 'button', tabindex: '0' } });
    planRow.setText(tx('No pre-market plan yet'));
    planRow.addEventListener('click', openPlan);
    planRow.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPlan(); } });
    const dayFile = app.vault && plugin.dayReviewPath ? app.vault.getAbstractFileByPath(plugin.dayReviewPath(today, scope)) : null;
    if (dayFile instanceof TFile) app.vault.cachedRead(dayFile).then((content) => {
      const sec = daySections(content);
      const st = dayState({ fm: (app.metadataCache.getFileCache(dayFile) || {}).frontmatter || {}, sections: sec });
      const line = String(st.plan || '').split('\n').map((x) => x.replace(/^[-*#>\s]+/, '').trim()).find(Boolean);
      if (line || st.bias) planRow.setText([st.bias && `${tx('Bias')}: ${st.bias}`, line].filter(Boolean).join(' · '));
      const img = /!\[\[([^\]|]+)/.exec(String(sec.Prediction || ''));
      const f = img && app.metadataCache.getFirstLinkpathDest(img[1].trim(), dayFile.path);
      if (f && root.isConnected) planRow.createEl('img', { cls: 'tvj-ses-forecast', attr: { src: app.vault.getResourcePath(f), alt: tx('Forecast') } });
    }).catch(() => {});
    const goal = planBody.createEl('input', { type: 'text', cls: 'tvj-prompt tvj-prio-input', attr: { placeholder: tx('One goal for this session'), maxlength: '140', 'aria-label': tx('One goal for this session') } });
    goal.value = s.sessionGoal && s.sessionGoal.date === today ? s.sessionGoal.text || '' : '';
    goal.addEventListener('change', async () => { s.sessionGoal = { date: today, text: goal.value.trim() }; await save(); });
    const clHead = planBody.createDiv({ cls: 'tvj-ses-cl-head' });
    mono(clHead, `${tx('Checklist')} · ${clMetric}`);
    clHead.createEl('button', { cls: 'tvj-ses-cl-edit', text: tx('Edit'), attr: { type: 'button' } }).addEventListener('click', () => new ChecklistModal(app, plugin, redraw, 'session').open());
    const clList = planBody.createDiv({ cls: 'tvj-prio-cl' });
    cl.items.forEach((text, i) => {
      const on = cl.done.has(i);
      const row = clList.createEl('button', { cls: `tvj-ses-check${on ? ' is-done' : ''}`, attr: { type: 'button', role: 'checkbox', 'aria-checked': String(on) } });
      row.createSpan({ cls: 'tvj-ses-box', attr: { 'aria-hidden': 'true' } });
      row.createSpan({ cls: 'tvj-ses-check-text', text });
      row.addEventListener('click', async () => { view.prioPanel = 'plan'; if (cl.done.has(i)) cl.done.delete(i); else cl.done.add(i); s.sessionChecked = { date: today, done: [...cl.done] }; await save(); redraw(); });
    });

    // Panel 4: Mistakes, Timeline & Session Log
    const mMetric = tally.stop ? `${tally.total} ${tx('of')} ${tally.stop}` : String(tally.total);
    const logStage = makePanel('log', 'Mistakes & log', `${mMetric} · ${entries.length} ${tx(entries.length === 1 ? 'note' : 'notes')}`, mMetric);
    stageHeader(logStage, 'Mistakes & log', `${mMetric} · ${entries.length} ${tx(entries.length === 1 ? 'note' : 'notes')}`);
    const logBody = logStage.createDiv({ cls: 'tvj-prio-stage-scroll' });
    if (tally.hit) vkEmphasise(logBody.createDiv({ cls: 'tvj-ses-stopline' }), tx('That is your limit for mistakes today. Stop trading and review.'), ['Stop', 'Dừng']);
    const chips = logBody.createDiv({ cls: 'tvj-ses-chips' });
    const names = uniqueTags([...(tally.counts.map(([k]) => k)), ...presetTags(s, 'mistakes').slice(0, 8)]).slice(0, 10);
    const counts = new Map(tally.counts);
    for (const name of names) {
      const chip = chips.createEl('button', { cls: `tvj-ses-chip${counts.get(name) ? ' is-on' : ''}`, attr: { type: 'button', 'aria-label': name } });
      chip.createSpan({ text: tx(name) });
      if (counts.get(name)) chip.createSpan({ cls: 'tvj-ses-chip-n', text: String(counts.get(name)) });
      chip.addEventListener('click', async () => {
        view.prioPanel = 'log';
        const kept = s.sessionMistakes && s.sessionMistakes.date === today ? s.sessionMistakes : { date: today, counts: {} };
        if (!kept.counts || typeof kept.counts !== 'object') kept.counts = {};
        kept.counts[name] = (kept.counts[name] || 0) + 1;
        kept.last = name;
        s.sessionMistakes = kept;
        addSessionLog(s, today, 'mistake', `${tx('Mistakes')}: ${name}`);
        await save();
        redraw();
      });
    }
    const mfoot = logBody.createDiv({ cls: 'tvj-ses-foot' });
    if (tally.total) mfoot.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Undo last') }).addEventListener('click', async () => {
      view.prioPanel = 'log';
      const kept = s.sessionMistakes;
      const last = kept && kept.last && kept.counts[kept.last] ? kept.last : tally.counts[0] && tally.counts[0][0];
      if (last && kept && kept.counts) { kept.counts[last] = Math.max(0, (kept.counts[last] || 0) - 1); await save(); redraw(); }
    });
    mfoot.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tally.stop ? `${tx('Stop at')} ${tally.stop}` : tx('Set a stop number') }).addEventListener('click', async () => {
      view.prioPanel = 'log';
      const order = [0, 2, 3, 4, 5];
      s.mistakeStop = order[(order.indexOf(tally.stop) + 1) % order.length];
      await save();
      redraw();
    });
    const tl = sessionTimeline(todayItems, entries, win);
    const tlSec = logBody.createDiv({ cls: 'tvj-prio-tl-sec' });
    mono(tlSec.createDiv({ cls: 'tvj-ses-head' }), tx('Timeline'), 'tvj-prio-dd-lbl');
    const track = tlSec.createDiv({ cls: 'tvj-ses-tl-track' });
    for (const c of tl.chapters) {
      const seg = track.createDiv({ cls: `tvj-ses-tl-seg is-${c.key}${c.current ? ' is-now' : ''}`, attr: { ...(c.current ? { 'aria-current': 'step' } : {}), style: `left:${(c.from * 100).toFixed(2)}%;width:${((c.to - c.from) * 100).toFixed(2)}%` } });
      seg.createSpan({ cls: 'tvj-ses-mono', text: tx(c.key === 'prepare' ? 'Prepare' : c.key === 'live' ? 'Live' : 'Ended') });
    }
    if (tl.now.inside) track.createDiv({ cls: 'tvj-ses-tl-now', attr: { style: `left:${(tl.now.pos * 100).toFixed(2)}%`, 'aria-hidden': 'true' } });
    const lgSec = logBody.createDiv({ cls: 'tvj-prio-log-sec' });
    const lh = lgSec.createDiv({ cls: 'tvj-ses-head' });
    mono(lh, tx('Session log'), 'tvj-prio-dd-lbl');
    lh.createSpan({ cls: 'tvj-ses-count', text: String(entries.length) });
    const form = lgSec.createDiv({ cls: 'tvj-ses-answers' });
    const input = form.createEl('input', { type: 'text', cls: 'tvj-prompt tvj-prio-input', attr: { placeholder: tx('Note what happens…'), maxlength: '280' } });
    const addNote = async () => { if (!input.value.trim()) return; view.prioPanel = 'log'; await log('note', input.value); redraw(); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addNote(); } });
    form.createEl('button', { cls: 'tvj-ses-pill', text: tx('Add'), attr: { type: 'button' } }).addEventListener('click', addNote);
    if (!entries.length) lgSec.createDiv({ cls: 'tvj-ses-sub', text: tx('Nothing logged yet.') });
    const feed = lgSec.createDiv({ cls: 'tvj-prio-log-feed' });
    for (const e of [...entries].reverse().slice(0, 8)) {
      const row = feed.createDiv({ cls: 'tvj-prio-log-row' });
      row.createSpan({ cls: 'tvj-ses-mono', text: `${clockIn(e.at, 'America/New_York')} NY · ${clockIn(e.at, 'Asia/Ho_Chi_Minh')} VN` });
      row.createSpan({ cls: 'tvj-prio-log-txt', text: e.text });
    }
    if (entries.length && win.phase === 'ended') {
      lgSec.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Add to day review') }).addEventListener('click', async () => {
        await plugin.writeDaySection(today, 'Session log', sessionLogMarkdown(entries), plugin.todayScope());
        new Notice(tx('Added to the day review.'));
      });
    }
    return;
  }

  // Sidebar Session panel (non-lean): single-column hero, Trade Gate, 3-column hairline counters, ritual, mistakes, timeline, log
  const mainHost = root;
  const railHost = root;

  // the phase: a mono label, one big thin line, the hairline timeline with the session in NY and Vietnam time
  const hero = mainHost.createDiv({ cls: `tvj-ses-hero is-${win.phase}` });
  if (lean) {
    const topBar = hero.createDiv({ cls: 'tvj-prio-eyebrow' });
    const phaseTag = topBar.createSpan({ cls: 'tvj-prio-phase-tag' });
    phaseTag.createSpan({ cls: 'tvj-prio-dot', attr: { 'aria-hidden': 'true' } });
    mono(phaseTag, tx(win.phase === 'prepare' ? 'Prepare' : win.phase === 'live' ? 'Live' : 'Ended'), 'tvj-ses-phase');
    const accLabel = (g.account && g.account.name) || tx('All accounts');
    const accBtn = topBar.createEl('button', { cls: 'tvj-prio-acc-link', text: accLabel, attr: { type: 'button' } });
    accBtn.addEventListener('click', () => plugin.openView(ACCOUNTS_VIEW_TYPE));
    const bigRow = hero.createDiv({ cls: 'tvj-prio-bigrow' });
    const big = bigRow.createDiv({ cls: 'tvj-ses-big' });
    if (win.next) big.setText(countdown(win.next)); else big.setText(todays.length ? `${todays.length} ${tx(todays.length === 1 ? 'trade' : 'trades')}` : tx('Session over'));
    bigRow.createEl('button', { cls: 'tvj-prio-logbtn mod-cta', text: `+ ${tx('Log trade')}`, attr: { type: 'button' } }).addEventListener('click', () => new NewTradeModal(app, plugin).open());
  } else {
    mono(hero, tx(win.phase === 'prepare' ? 'Prepare' : win.phase === 'live' ? 'Live' : 'Ended'), 'tvj-ses-phase');
    const big = hero.createDiv({ cls: 'tvj-ses-big' });
    if (win.next) big.setText(countdown(win.next)); else big.setText(todays.length ? `${todays.length} ${tx(todays.length === 1 ? 'trade' : 'trades')}` : tx('Session over'));
  }
  hero.createDiv({ cls: 'tvj-ses-sub', text: win.phase === 'prepare' ? tx('until the session opens') : win.phase === 'live' ? tx('until the session ends') : tx('Write the day review while it is fresh.') });
  const line = hero.createDiv({ cls: 'tvj-ses-line' });
  line.createDiv({ cls: 'tvj-ses-fill' }).style.setProperty('--p', String(Math.round(sessionProgress(win) * 100) / 100));
  const times = hero.createDiv({ cls: 'tvj-ses-times' });
  const span = (zone) => `${clockIn(win.startMs, zone)}–${clockIn(win.endMs, zone)}`;
  times.createSpan({ text: `NY ${span('America/New_York')}` });
  times.createSpan({ text: `VN ${span('Asia/Ho_Chi_Minh')}` });
  const act = hero.createDiv({ cls: 'tvj-ses-actions' });
  if (win.phase === 'ended') {
    act.createEl('button', { cls: 'tvj-ses-btn', text: tx('Day review') }).addEventListener('click', () => new DayReviewModal(app, plugin, today, plugin.todayScope(), 'review').open());
    if (byHand) act.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Reopen') }).addEventListener('click', async () => { s.sessionEnded = ''; await log('phase', tx('Session reopened')); await save(); redraw(); });
  } else {
    if (win.phase === 'prepare') act.createEl('button', { cls: 'tvj-ses-btn', text: tx('Write the plan') }).addEventListener('click', () => new DayReviewModal(app, plugin, today, plugin.todayScope(), 'plan').open());
    if (lean && win.phase === 'prepare') act.createEl('button', { cls: 'tvj-ses-btn', text: tx('Start session') }).addEventListener('click', async () => { s.sessionStarted = today; await log('phase', tx('Session started')); await save(); redraw(); });
    act.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('End session') }).addEventListener('click', async () => { s.sessionEnded = today; await log('phase', tx('Session ended')); await save(); redraw(); });
  }

  // Trade Gate: the centerpiece of the Session sidebar & Priority desk, always visible and ready to run in every phase
  const t = g.today;
  const tgCfg = tradeGateConfig(s);
  const gateQs = tgCfg.questions;
  const answers = view.gate || (view.gate = []);
  const stepsDone = answers.filter((a) => a !== undefined).length;
  const gateActive = win.phase === 'live' || !!view.gateOpen || stepsDone > 0;
  const gate = mainHost.createDiv({ cls: `tvj-ses-card tvj-ses-gate${tgCfg.enabled && gateActive ? ' is-active' : ' is-ready'}` });
  const gh = gate.createDiv({ cls: 'tvj-ses-head' });
  mono(gh, tx('Trade Gate'), 'tvj-ses-gate-title');
  const ghRight = gh.createSpan({ cls: 'tvj-ses-head-right' });
  if (!tgCfg.enabled) {
    ghRight.createSpan({ cls: 'tvj-ses-count', text: tx('Off') });
    const gCfgBtn = ghRight.createEl('button', { cls: 'tvj-lq-icon-btn tvj-gate-cfg-btn', attr: { 'aria-label': tx('Customize Trade Gate'), title: tx('Customize Trade Gate'), type: 'button' } });
    setIcon(gCfgBtn, 'sliders-horizontal');
    gCfgBtn.addEventListener('click', () => new TradeGateModal(app, plugin, redraw).open());
    gate.createDiv({ cls: 'tvj-ses-gate-sub', text: tx('Trade Gate is off. Open customize to turn it back on.') });
  } else if (!gateActive) {
    ghRight.createSpan({ cls: 'tvj-ses-count', text: tx('Ready') });
    const gCfgBtn = ghRight.createEl('button', { cls: 'tvj-lq-icon-btn tvj-gate-cfg-btn', attr: { 'aria-label': tx('Customize Trade Gate'), title: tx('Customize Trade Gate'), type: 'button' } });
    setIcon(gCfgBtn, 'sliders-horizontal');
    gCfgBtn.addEventListener('click', () => new TradeGateModal(app, plugin, redraw).open());
    gate.createDiv({ cls: 'tvj-ses-gate-sub', text: tx('Check your rules before taking a trade.') });
    gate.createEl('button', { cls: 'tvj-ses-btn is-primary tvj-ses-gate-go', text: tx('Run Trade Gate'), attr: { type: 'button' } }).addEventListener('click', () => { view.gateOpen = true; view.gate = []; view.gateLogged = false; redraw(); });
  } else {
    const countEl = ghRight.createSpan({ cls: 'tvj-ses-count', text: `${tx('Step')} ${Math.min(stepsDone + 1, gateQs.length)} ${tx('of')} ${gateQs.length}` });
    const gCfgBtn = ghRight.createEl('button', { cls: 'tvj-lq-icon-btn tvj-gate-cfg-btn', attr: { 'aria-label': tx('Customize Trade Gate'), title: tx('Customize Trade Gate'), type: 'button' } });
    setIcon(gCfgBtn, 'sliders-horizontal');
    gCfgBtn.addEventListener('click', () => new TradeGateModal(app, plugin, redraw).open());
    const verdict = tradeGate({ done: t.done, doneWhy: t.why, answers, questions: gateQs });
    if (verdict.outcome !== 'open') countEl.remove(); // the stop screen shows no question counter
    const word = (o) => tx(o === 'go' ? 'Go' : o === 'wait' ? 'Wait' : 'No trade');
    if (verdict.outcome === 'open') {
      const i = gateNext(answers, gateQs);
      gate.createDiv({ cls: 'tvj-ses-question', text: tx(gateQs[i].q) });
      const row = gate.createDiv({ cls: 'tvj-ses-answers' });
      for (const [val, label, primary] of [[true, 'Yes', true], [false, 'No', false]]) {
        row.createEl('button', { cls: `tvj-ses-pill${primary ? ' is-primary' : ''}`, text: tx(label), attr: { type: 'button' } }).addEventListener('click', () => { answers[i] = val; redraw(); });
      }
      if (stepsDone > 0 || (win.phase !== 'live' && view.gateOpen)) {
        const gf = gate.createDiv({ cls: 'tvj-ses-foot' });
        gf.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Reset'), attr: { type: 'button' } }).addEventListener('click', () => { view.gate = []; view.gateLogged = false; view.gateOpen = false; redraw(); });
      }
    } else {
      vkEmphasise(gate.createDiv({ cls: `tvj-ses-verdict is-${verdict.outcome}` }), word(verdict.outcome), verdict.outcome === 'stop' ? ['trade', 'lệnh'] : []);
      if (verdict.why) gate.createDiv({ cls: 'tvj-ses-why', text: verdict.why === 'daily' ? tx('Daily loss limit reached.') : verdict.why === 'trades' || verdict.why === 'limit' ? tx("That's your trade limit for today.") : tx(verdict.why) });
      if (!view.gateLogged) { view.gateLogged = true; log('gate', `${tx('Gate')}: ${word(verdict.outcome)}${verdict.why && verdict.why !== 'daily' && verdict.why !== 'trades' && verdict.why !== 'limit' ? ` (${tx(verdict.why)})` : ''}`); }
      gate.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Ask again'), attr: { type: 'button' } }).addEventListener('click', () => { view.gate = []; view.gateLogged = false; redraw(); });
    }
  }

  const tally = mistakeTally(s, today);
  if (lean) {
    // Right rail 1: Risk guardrails (daily room / today P&L + trades left / today + optional drawdown / news)
    const guard = railHost.createDiv({ cls: 'tvj-prio-sec' });
    mono(guard, tx('Risk guardrails'), 'tvj-prio-sec-title');
    const grid = guard.createDiv({ cls: 'tvj-prio-guardrails' });
    const ch = g.account && g.account.ch;
    const m1 = grid.createDiv({ cls: 'tvj-prio-metric' });
    if (ch && ch.dailyLoss && Number.isFinite(ch.todayRoom)) {
      m1.createDiv({ cls: 'tvj-prio-metric-lbl', text: tx('Daily room') });
      m1.createDiv({ cls: 'tvj-prio-metric-val tvj-lq-money', text: money(Math.max(0, Math.round(ch.todayRoom))) });
      m1.createDiv({ cls: 'tvj-prio-metric-sub tvj-lq-money', text: `${tx('of')} ${money(Math.round(ch.dailyLoss))}` });
    } else {
      m1.createDiv({ cls: 'tvj-prio-metric-lbl', text: tx('Today') });
      m1.createDiv({ cls: 'tvj-prio-metric-val tvj-lq-money', text: t.count ? money(Math.round(t.pnl)) : '—' });
      m1.createDiv({ cls: 'tvj-prio-metric-sub', text: ch && Number.isFinite(ch.room) ? `${tx('Drawdown room')} ${money(Math.max(0, Math.round(ch.room)))}` : tx('Session net') });
    }
    const m2 = grid.createDiv({ cls: 'tvj-prio-metric' });
    if (t.max) {
      m2.createDiv({ cls: 'tvj-prio-metric-lbl', text: tx('Trades left') });
      m2.createDiv({ cls: 'tvj-prio-metric-val', text: String(t.left) });
      m2.createDiv({ cls: 'tvj-prio-metric-sub', text: `${t.count} ${tx('of')} ${t.max}` });
    } else {
      m2.createDiv({ cls: 'tvj-prio-metric-lbl', text: tx('Trades today') });
      m2.createDiv({ cls: 'tvj-prio-metric-val', text: String(t.count) });
      m2.createDiv({ cls: 'tvj-prio-metric-sub', text: tx('No daily cap') });
    }
    if (g.news && g.news.next) {
      const nRow = guard.createDiv({ cls: `tvj-prio-news${g.news.inWindow ? ' is-warn' : ''}` });
      nRow.createSpan({ cls: 'tvj-prio-mono', text: g.news.high ? tx('High news') : tx('News') });
      nRow.createSpan({ text: `${g.news.next.title} · ${clockIn(g.news.next.at, 'America/New_York')} NY` });
    }
    const accNames = [...new Set([...Object.keys(s.accountInfo || {}), ...trades.map(accountName).filter(Boolean)])];
    const dd = typeof drawdownBoard === 'function' ? drawdownBoard(accNames, trades, s.accountInfo, s.payouts, today, g.account && g.account.name) : { rows: [] };
    if (dd.rows && dd.rows.length) {
      const board = guard.createDiv({ cls: 'tvj-prio-dd' });
      mono(board, tx('Live accounts'), 'tvj-prio-dd-lbl');
      for (const r of dd.rows.slice(0, 4)) {
        const row = board.createEl('button', { cls: `tvj-prio-dd-row is-${r.level}`, attr: { type: 'button' } });
        const top = row.createDiv({ cls: 'tvj-prio-dd-top' });
        top.createSpan({ cls: 'tvj-prio-dd-name', text: r.name });
        top.createSpan({ cls: 'tvj-prio-dd-room tvj-lq-money', text: money(Math.max(0, Math.round(r.room))) });
        const track = row.createDiv({ cls: 'tvj-prio-dd-bar' });
        track.createDiv({ cls: 'tvj-prio-dd-fill', attr: { style: `width:${Math.max(0, Math.min(100, Math.round(r.share * 100)))}%` } });
        row.addEventListener('click', () => plugin.openView(ACCOUNTS_VIEW_TYPE));
      }
    }

    // Right rail 2: Today's tape
    const tapeSec = railHost.createDiv({ cls: 'tvj-prio-sec' });
    const tapeHead = tapeSec.createDiv({ cls: 'tvj-ses-head' });
    mono(tapeHead, tx("Today's tape"), 'tvj-prio-sec-title');
    if (todayItems.length) tapeHead.createSpan({ cls: 'tvj-prio-tape-net tvj-lq-money', text: money(Math.round(t.pnl)) });
    if (!todayItems.length) {
      tapeSec.createDiv({ cls: 'tvj-ses-sub', text: tx('No trades taken this session.') });
    } else {
      const list = tapeSec.createDiv({ cls: 'tvj-prio-tape' });
      for (const item of todayItems) {
        const tr = item.trade;
        const r = list.createEl('button', { cls: 'tvj-prio-tape-row', attr: { type: 'button' } });
        const sym = r.createSpan({ cls: 'tvj-prio-tape-sym' });
        sym.createEl('strong', { text: tr.symbol || '—' });
        sym.createSpan({ cls: 'tvj-prio-tape-meta', text: [tr.side ? tx(tr.side) : '', tr.time || ''].filter(Boolean).join(' · ') });
        const vals = r.createSpan({ cls: 'tvj-prio-tape-vals' });
        const rr = rMultiple(tr);
        if (rr !== null && Number.isFinite(rr)) vals.createSpan({ cls: 'tvj-prio-tape-r', text: `${rr > 0 ? '+' : ''}${rr.toFixed(1)}R` });
        vals.createSpan({ cls: 'tvj-prio-tape-pnl tvj-lq-money', text: money(Math.round(netPnl(tr))) });
        if (item.file) r.addEventListener('click', () => app.workspace.getLeaf(false).openFile(item.file));
      }
    }
  } else {
    // three hairline counters in one compact row: trades, unreviewed, mistakes
    const pair = root.createDiv({ cls: 'tvj-ses-pair is-three' });
    const left = pair.createDiv({ cls: 'tvj-ses-tile' });
    mono(left, tx('Trades today'));
    left.createDiv({ cls: 'tvj-ses-num', text: t.max ? `${t.count}/${t.max}` : String(t.count) });
    const right = pair.createDiv({ cls: 'tvj-ses-tile is-link', attr: { role: 'button', tabindex: '0' } });
    mono(right, tx('Unreviewed'));
    right.createDiv({ cls: 'tvj-ses-num', text: String(pending) });
    const openPending = () => new PendingTradeSuggest(app, plugin).open();
    right.addEventListener('click', openPending);
    right.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPending(); } });
    const mTile = pair.createDiv({ cls: `tvj-ses-tile${tally.hit ? ' is-stop' : ''}` });
    mono(mTile, tx('Mistakes'));
    mTile.createDiv({ cls: 'tvj-ses-num', text: tally.stop ? `${tally.total}/${tally.stop}` : String(tally.total) });
  }

  // the ritual: before the window opens, the plan and its forecast, one goal, the checklist, and one button that starts the session
  if (win.phase === 'prepare' && !lean) {
    const rc = root.createDiv({ cls: 'tvj-ses-card tvj-ses-ritual' });
    mono(rc.createDiv({ cls: 'tvj-ses-head' }), tx('Before you start'));
    const scope = plugin.todayScope();
    const planRow = rc.createDiv({ cls: 'tvj-ses-why', attr: { role: 'button', tabindex: '0' } });
    const openPlan = () => new DayReviewModal(app, plugin, today, scope, 'plan').open();
    planRow.setText(tx('No pre-market plan yet'));
    planRow.addEventListener('click', openPlan);
    planRow.addEventListener('keydown', (e) => { if (e.key === 'Enter') openPlan(); });
    const dayFile = app.vault && plugin.dayReviewPath ? app.vault.getAbstractFileByPath(plugin.dayReviewPath(today, scope)) : null;
    if (dayFile instanceof TFile) app.vault.cachedRead(dayFile).then((content) => {
      const sec = daySections(content);
      const st = dayState({ fm: (app.metadataCache.getFileCache(dayFile) || {}).frontmatter || {}, sections: sec });
      const line = String(st.plan || '').split('\n').map((x) => x.replace(/^[-*#>\s]+/, '').trim()).find(Boolean);
      if (line || st.bias) planRow.setText([st.bias && `${tx('Bias')}: ${st.bias}`, line].filter(Boolean).join(' · '));
      const img = /!\[\[([^\]|]+)/.exec(String(sec.Prediction || ''));
      const f = img && app.metadataCache.getFirstLinkpathDest(img[1].trim(), dayFile.path);
      if (f && root.isConnected) planRow.createEl('img', { cls: 'tvj-ses-forecast', attr: { src: app.vault.getResourcePath(f), alt: tx('Forecast') } });
    }).catch(() => {});
    const goal = rc.createEl('input', { type: 'text', cls: 'tvj-prompt', attr: { placeholder: tx('One goal for this session'), maxlength: '140', 'aria-label': tx('One goal for this session') } });
    goal.value = s.sessionGoal && s.sessionGoal.date === today ? s.sessionGoal.text || '' : '';
    goal.addEventListener('change', async () => { s.sessionGoal = { date: today, text: goal.value.trim() }; await save(); });
    const cl = sessionChecklist(s, today);
    const clHead = rc.createDiv({ cls: 'tvj-ses-cl-head' });
    mono(clHead, `${tx('Checklist')} ${cl.done.size}/${cl.items.length}`);
    clHead.createEl('button', { cls: 'tvj-ses-cl-edit', text: tx('Edit'), attr: { type: 'button' } }).addEventListener('click', () => new ChecklistModal(app, plugin, redraw, 'session').open());
    cl.items.forEach((text, i) => {
      const on = cl.done.has(i);
      const row = rc.createEl('button', { cls: `tvj-ses-check${on ? ' is-done' : ''}`, attr: { type: 'button', role: 'checkbox', 'aria-checked': String(on) } });
      row.createSpan({ cls: 'tvj-ses-box', attr: { 'aria-hidden': 'true' } });
      row.createSpan({ cls: 'tvj-ses-check-text', text });
      row.addEventListener('click', async () => { if (cl.done.has(i)) cl.done.delete(i); else cl.done.add(i); s.sessionChecked = { date: today, done: [...cl.done] }; await save(); redraw(); });
    });
    rc.createEl('button', { cls: 'tvj-ses-btn', text: tx('Start session') }).addEventListener('click', async () => {
      s.sessionStarted = today;
      const g = s.sessionGoal && s.sessionGoal.date === today ? s.sessionGoal.text : '';
      addSessionLog(s, today, 'phase', `${tx('Session started')} · ${tx('Checklist')} ${cl.done.size}/${cl.items.length}${g ? ` · ${tx('Goal')}: ${g}` : ''}`);
      await save(); redraw();
    });
  }

  // the mistake tracker: open in Priority's right rail for one-tap discipline; folds cleanly when at 0 in the sidebar
  const mt = railHost.createEl('details', { cls: `tvj-ses-card tvj-ses-fold${lean ? ' tvj-prio-mistakes' : ''}${tally.hit ? ' is-stop' : ''}` });
  if (lean || tally.total > 0 || tally.hit || view.mistakesOpen) mt.setAttribute('open', '');
  mt.addEventListener('toggle', () => { view.mistakesOpen = mt.open; });
  const mh = mt.createEl('summary', { cls: 'tvj-ses-head tvj-ses-summary' });
  mono(mh, tx(lean ? 'Mistake check' : 'Log mistake'));
  mh.createSpan({ cls: 'tvj-ses-count', text: tally.stop ? `${tally.total} ${tx('of')} ${tally.stop}` : String(tally.total) });
  if (tally.hit) vkEmphasise(mt.createDiv({ cls: 'tvj-ses-stopline' }), tx('That is your limit for mistakes today. Stop trading and review.'), ['Stop', 'Dừng']);
  if (tally.stop && tally.total > 0) { const bar = mt.createDiv({ cls: 'tvj-ses-line' }); bar.createDiv({ cls: 'tvj-ses-fill', attr: { style: `--p: ${Math.min(100, Math.round(tally.total / tally.stop * 100)) / 100}` } }); }
  const chips = mt.createDiv({ cls: 'tvj-ses-chips' });
  const names = uniqueTags([...(tally.counts.map(([k]) => k)), ...presetTags(s, 'mistakes').slice(0, 8)]).slice(0, 10);
  const counts = new Map(tally.counts);
  for (const name of names) {
    const chip = chips.createEl('button', { cls: `tvj-ses-chip${counts.get(name) ? ' is-on' : ''}`, attr: { type: 'button', 'aria-label': name } });
    chip.createSpan({ text: tx(name) });
    if (counts.get(name)) chip.createSpan({ cls: 'tvj-ses-chip-n', text: String(counts.get(name)) });
    chip.addEventListener('click', async () => {
      const kept = s.sessionMistakes && s.sessionMistakes.date === today ? s.sessionMistakes : { date: today, counts: {} };
      if (!kept.counts || typeof kept.counts !== 'object') kept.counts = {};
      kept.counts[name] = (kept.counts[name] || 0) + 1;
      kept.last = name;
      s.sessionMistakes = kept;
      addSessionLog(s, today, 'mistake', `${tx('Mistakes')}: ${name}`);
      await save();
      redraw();
    });
  }
  const mfoot = mt.createDiv({ cls: 'tvj-ses-foot' });
  if (tally.total) mfoot.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Undo last') }).addEventListener('click', async () => {
    const kept = s.sessionMistakes;
    const last = kept && kept.last && kept.counts[kept.last] ? kept.last : tally.counts[0] && tally.counts[0][0];
    if (last && kept && kept.counts) { kept.counts[last] = Math.max(0, (kept.counts[last] || 0) - 1); await save(); redraw(); }
  });
  const stopBtn = mfoot.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tally.stop ? `${tx('Stop at')} ${tally.stop}` : tx('Set a stop number') });
  stopBtn.addEventListener('click', async () => {
    const order = [0, 2, 3, 4, 5]; // off, then the number of mistakes that mean stop
    s.mistakeStop = order[(order.indexOf(tally.stop) + 1) % order.length];
    await save();
    redraw();
  });

  if (lean) return;

  // the timeline: the chapters of the day with a tick for each trade and log entry; hover or focus a tick for its card
  {
    const items = plugin.getTrades().filter((x) => x.trade.date === today);
    const tl = sessionTimeline(items, sessionLogOf(s, today), win);
    const box = root.createDiv({ cls: 'tvj-ses-card tvj-ses-tl' });
    mono(box.createDiv({ cls: 'tvj-ses-head' }), tx('Timeline'));
    const track = box.createDiv({ cls: 'tvj-ses-tl-track' });
    for (const c of tl.chapters) {
      const seg = track.createDiv({ cls: `tvj-ses-tl-seg is-${c.key}${c.current ? ' is-now' : ''}`, attr: { ...(c.current ? { 'aria-current': 'step' } : {}), style: `left:${(c.from * 100).toFixed(2)}%;width:${((c.to - c.from) * 100).toFixed(2)}%` } });
      seg.createSpan({ cls: 'tvj-ses-mono', text: tx(c.key === 'prepare' ? 'Prepare' : c.key === 'live' ? 'Live' : 'Ended') });
    }
    if (tl.now.inside) track.createDiv({ cls: 'tvj-ses-tl-now', attr: { style: `left:${(tl.now.pos * 100).toFixed(2)}%`, 'aria-hidden': 'true' } });
    const card = box.createDiv({ cls: 'tvj-ses-tl-card', attr: { role: 'status', hidden: '' } });
    // a short wait before hiding, so moving from one mark to the next swaps the card without a blink
    let hiding = null;
    const hide = () => { window.clearTimeout(hiding); hiding = window.setTimeout(() => card.setAttribute('hidden', ''), 120); };
    const show = (info, el) => {
      window.clearTimeout(hiding);
      card.empty();
      card.createDiv({ cls: 'tvj-ses-mono', text: info.head });
      for (const l of info.lines) card.createDiv({ cls: `${l.sub ? 'tvj-ses-sub' : ''}${l.money ? ' tvj-lq-money' : ''}`.trim(), text: l.text });
      card.removeAttribute('hidden');
      // under the mark, but never past either end of the track
      card.style.left = `${Math.max(0, Math.min(el.offsetLeft - (el.parentElement === track ? 24 : 0), track.clientWidth - card.offsetWidth))}px`;
    };
    const wire = (button, items) => {
      const info = timelineCard(items, { hideMoney: s.hideMoney });
      // a hidden name, not aria-label: Obsidian draws its own tooltip for aria-label, on top of the card
      button.createSpan({ cls: 'tvj-ses-tl-name', text: [info.head, ...info.lines.filter((l) => !l.money).map((l) => l.text)].join(', ') });
      button.addEventListener('mouseenter', () => show(info, button));
      button.addEventListener('focus', () => show(info, button));
      button.addEventListener('mouseleave', hide);
      button.addEventListener('blur', hide);
      if (info.file) button.addEventListener('click', () => app.workspace.getLeaf(false).openFile(info.file));
    };
    for (const g of tl.groups) wire(track.createEl('button', { cls: `tvj-ses-tl-tick is-${g.kind}${g.broke ? ' is-broke' : ''}`, attr: { type: 'button', style: `left:${(g.pos * 100).toFixed(2)}%` } }), g.items);
    // what happened outside the track is a quiet line under it, not marks piled on its ends
    if (tl.before.length || tl.after.length) {
      const row = box.createDiv({ cls: 'tvj-ses-tl-out' });
      for (const [list, word, side] of [[tl.before, 'before', 'is-before'], [tl.after, 'after', 'is-after']]) {
        if (!list.length) continue;
        const n = list.filter((m) => m.kind === 'trade').length, k = list.length - n;
        const b = row.createEl('button', { cls: `tvj-ses-tl-outside ${side}`, attr: { type: 'button' } });
        b.createSpan({ attr: { 'aria-hidden': 'true' }, text: `${[n ? `${n} ${tx(n === 1 ? 'trade' : 'trades')}` : '', k ? `${k} ${tx(k === 1 ? 'note' : 'notes')}` : ''].filter(Boolean).join(' · ')} ${tx(word)}` });
        wire(b, list);
      }
      box.appendChild(card);
    }
    if (!tl.groups.length && !tl.before.length && !tl.after.length) box.createDiv({ cls: 'tvj-ses-sub', text: tx('Trades and notes appear here as the day goes.') });
  }

  // the session log: folds neatly when empty; opens automatically once entries exist
  const entries = sessionLogOf(s, today);
  const lg = root.createEl('details', { cls: 'tvj-ses-card tvj-ses-fold' });
  if (entries.length > 0 || view.logOpen) lg.setAttribute('open', '');
  lg.addEventListener('toggle', () => { view.logOpen = lg.open; });
  const lh = lg.createEl('summary', { cls: 'tvj-ses-head tvj-ses-summary' });
  mono(lh, tx('Session log'));
  lh.createSpan({ cls: 'tvj-ses-count', text: String(entries.length) });
  const form = lg.createDiv({ cls: 'tvj-ses-answers' });
  const input = form.createEl('input', { type: 'text', cls: 'tvj-prompt', attr: { placeholder: tx('Note what happens…'), maxlength: '280' } });
  const addNote = async () => { if (!input.value.trim()) return; view.logOpen = true; await log('note', input.value); redraw(); };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addNote(); } });
  form.createEl('button', { cls: 'tvj-ses-pill', text: tx('Add'), attr: { type: 'button' } }).addEventListener('click', addNote);
  if (!entries.length) lg.createDiv({ cls: 'tvj-ses-sub', text: tx('Nothing logged yet.') });
  for (const e of [...entries].reverse().slice(0, 12)) {
    const row = lg.createDiv({ cls: 'tvj-ses-why' });
    row.createSpan({ cls: 'tvj-ses-mono', text: `${clockIn(e.at, 'America/New_York')} NY · ${clockIn(e.at, 'Asia/Ho_Chi_Minh')} VN  ` });
    row.createSpan({ text: e.text });
  }
  if (entries.length && win.phase === 'ended') {
    lg.createEl('button', { cls: 'tvj-ses-btn is-quiet', text: tx('Add to day review') }).addEventListener('click', async () => {
      await plugin.writeDaySection(today, 'Session log', sessionLogMarkdown(entries), plugin.todayScope());
      new Notice(tx('Added to the day review.'));
    });
  }
}
