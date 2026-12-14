
// ---- Vision's mood canvas and time-of-day skin (the bottom HUD strip was removed: the top bar's session chip carries the clocks) ----
// Read-only: they follow what the Session tab already works out (sessionPhase, glanceOf) and change nothing.

/** The day's mood and the New York session's part, from the plugin's settings and trades (for the mood canvas and the
 *  time-of-day skin; the bottom strip that used to show them is gone: the session chip in the top bar carries the clocks). */
function visionHudItems(plugin, now = Date.now()) {
  const s = plugin.settings || {};
  const today = isoDay(new Date(now));
  const win = sessionPhase({ now, endedByHand: s.sessionEnded === today, start: s.sessionStart, end: s.sessionEnd });
  const trades = plugin.getTrades().map((x) => x.trade);
  const g = glanceOf({ trades, accountInfo: s.accountInfo, payouts: s.payouts, lastAccount: s.lastAccount, maxTrades: s.maxTradesPerDay, now: new Date(now) });
  const pnl = g.today.pnl;
  // the mood canvas tint: cool before the session, warm while live, muted after a losing day, green-grey after a good one
  const mood = pnl < 0 ? 'loss' : win.phase === 'prepare' ? 'prepare' : win.phase === 'live' ? 'live' : pnl > 0 ? 'good' : 'ended';
  // the time-of-day skin follows the New York session alone: light and cool before it, dark and quiet while live, warm after
  const clock = win.phase === 'prepare' ? 'prepare' : win.phase === 'live' ? 'live' : 'ended';
  return { mood, clock };
}

/** The mood canvas follows at once when the session, the mistakes or the trades change (only while it is on). */
function refreshVisionHud(plugin) {
  if (plugin && plugin.settings && typeof document !== 'undefined' && document.body && document.body.classList && document.body.classList.contains('tvj-vh-mood')) visionMood(plugin, true);
}

/** Turns Vision's mood canvas and time-of-day skin on or off with the dock. */
function visionHud(plugin, on) {
  visionMood(plugin, on);
  visionClock(plugin, on);
}

/** Vision's edge-to-edge empty state: marks the empty card and adds two small pills (log a trade, import) that open the existing modals. */
function visionEmptyPills(view, el) {
  if (!isLiquid() || !el || !el.createDiv) return;
  el.addClass('tvj-vh-empty');
  const row = el.createDiv({ cls: 'tvj-vh-empty-pills' });
  vkButton(row, tx('New trade'), () => new NewTradeModal(view.app, view.plugin).open(), { kind: 'primary', icon: 'plus' });
  vkButton(row, tx('Import trades'), () => new ImportCsvModal(view.app, view.plugin).open(), { kind: 'secondary', icon: 'download' });
}

/** Vision's mood canvas (Settings: Mood canvas, off by default): tags <body> with the day's mood so the wash behind the glass takes its tint. */
function visionMood(plugin, on) {
  const b = typeof document !== 'undefined' && document.body;
  if (!b || !b.classList) return;
  const want = !!on && plugin.settings.visionMood === true;
  bodyClass('tvj-vh-mood', want);
  if (!want) { if (b.dataset && b.dataset.tvjMood !== undefined) delete b.dataset.tvjMood; return; }
  try { const mood = visionHudItems(plugin).mood; if (b.dataset.tvjMood !== mood) b.dataset.tvjMood = mood; } catch (e) { delete b.dataset.tvjMood; }
}

/** Vision's time-of-day skin (Settings: Time-of-day skin, off by default): tags <body> with the New York session's part
 *  (prepare, live, ended) and checks it again every minute while it is on. It wins over the mood canvas when both are on. */
function visionClock(plugin, on) {
  const b = typeof document !== 'undefined' && document.body;
  if (!b || !b.classList) return;
  const want = !!on && plugin.settings.visionClock === true;
  bodyClass('tvj-vh-clock', want);
  const set = () => { try { const c = visionHudItems(plugin).clock; if (b.dataset.tvjClock !== c) b.dataset.tvjClock = c; } catch (e) { delete b.dataset.tvjClock; } };
  if (!want) {
    if (b.dataset && b.dataset.tvjClock !== undefined) delete b.dataset.tvjClock;
    if (plugin.vhClockTimer) window.clearInterval(plugin.vhClockTimer);
    plugin.vhClockTimer = 0;
    return;
  }
  set();
  if (!plugin.vhClockTimer && typeof window !== 'undefined' && window.setInterval) {
    plugin.vhClockTimer = window.setInterval(set, 60000);
    if (plugin.register) plugin.register(() => { window.clearInterval(plugin.vhClockTimer); plugin.vhClockTimer = 0; });
  }
}

/** Vision's big thin figure: writes `text` into `el` with its unit (a leading currency sign, a trailing %, R, x or k) as a tiny
 *  superscript tag, so the number itself carries the size. Text it cannot split (a mask, a dash, a range) is written as it is. */
function visionNumber(el, text) {
  const s = String(text == null ? '' : text);
  const m = isLiquid() ? /^([+\-−]?)([^\d\s+\-−.,]{1,3})?\s?([\d][\d.,]*)\s?(%|R|x|×|k|K|M)?$/.exec(s) : null;
  if (!m || (!m[2] && !m[4])) { el.setText(s); return el; }
  el.empty();
  el.addClass('tvj-vh-figure');
  if (m[1]) el.appendText(m[1]);
  if (m[2]) el.createEl('sup', { cls: 'tvj-vh-unit is-lead', text: m[2] });
  el.appendText(m[3]);
  if (m[4]) el.createEl('sup', { cls: 'tvj-vh-unit', text: m[4] });
  el.setAttr('aria-label', s);
  return el;
}
