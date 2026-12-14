// ---------- Vision: the top bar steps aside while you read, and carries a session chip ----------
// Scrolling down tucks the top bar up and away; any scroll back up (or the pointer at the very top) brings it back.
// The lab's black-and-white contrast and its ink-by-background are left out: main keeps the theme's own text on glass.

/** Whether the top bar is tucked away after scrolling to `top`. `s` carries what was seen before: the last place, the
 *  way it was going, and where that way started. A turn has to travel `by` pixels before the bar moves, so the glide's
 *  small steps and a trackpad's wobble don't make it blink; near the top it always shows. */
function labTuck(s, top, by = 24, near = 80) {
  const way = Math.sign(top - s.last);
  if (way && way !== s.way) { s.way = way; s.from = s.last; }
  s.last = top;
  if (top < near) s.tucked = false;
  else if (s.way > 0 && top - s.from > by) s.tucked = true;
  else if (s.way < 0 && s.from - top > by) s.tucked = false;
  return s.tucked;
}

/** Whether it is the weekend in New York (the session's clock): all of Saturday, and Sunday before the window opens (`startMs`). */
function labWeekend(now, startMs) {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' }).format(new Date(now));
  return day === 'Sat' || (day === 'Sun' && now < startMs);
}

/** Minutes until the next change of the session window, as the chip's text: "Mở sau 42p", "Live · còn 1g12", "Đã kết thúc". */
function labSessionChip(win, now = Date.now()) {
  if (win.weekend) return { state: 'weekend', text: labSay('Weekend', 'Cuối tuần') };
  const left = win.next ? Math.max(0, Math.ceil((win.next - now) / 60000)) : 0;
  const span = left >= 60 ? `${Math.floor(left / 60)}${labSay('h', 'g')}${String(left % 60).padStart(2, '0')}` : `${left}${labSay('m', 'p')}`;
  if (win.phase === 'prepare') return { state: 'prepare', text: `${labSay('Opens in', 'Mở sau')} ${span}` };
  if (win.phase === 'live') return { state: 'live', text: `${labSay('Live', 'Đang chạy')} · ${labSay('ends in', 'còn')} ${span}` };
  return { state: 'ended', text: labSay('Session ended', 'Hết buổi') };
}

/** A tiny status chip in the top bar: the session's next change, with the New York and Vietnam clocks in its tooltip. Pressing it
 *  opens the Session panel on the right. */
function labChip(head, host) {
  const plugin = host || labPlugin();
  const profile = head && head.querySelector(':scope > .tvj-liquid-profile');
  if (!plugin || !profile || !isLiquid()) { if (profile) profile.querySelectorAll(':scope > .tvj-lab-chip').forEach((e) => e.remove()); return; }
  let chip = profile.querySelector(':scope > .tvj-lab-chip');
  if (!chip) {
    chip = createEl('button', { cls: 'tvj-lab-chip', attr: { type: 'button' } });
    chip.createSpan({ cls: 'tvj-lab-chip-dot', attr: { 'aria-hidden': 'true' } });
    chip.createSpan({ cls: 'tvj-lab-chip-text' });
    chip.addEventListener('click', () => plugin.openTodayPanel());
    profile.prepend(chip);
  }
  const s = plugin.settings || {};
  const today = isoDay(new Date()), now = Date.now(); // the same "today" the Session panel uses, so the two agree
  const win = sessionPhase({ now, endedByHand: s.sessionEnded === today, startedByHand: s.sessionStarted === today, start: s.sessionStart, end: s.sessionEnd });
  win.weekend = labWeekend(now, win.startMs);
  const c = labSessionChip(win, now);
  chip.dataset.state = c.state;
  chip.querySelector('.tvj-lab-chip-text').setText(c.text);
  const clocks = `NY ${clockIn(now, 'America/New_York')} · VN ${clockIn(now, 'Asia/Ho_Chi_Minh')}`; // the clocks the bottom strip used to show
  chip.setAttr('aria-label', `${tx('Session')}: ${c.text}. ${clocks}. ${labSay('Open the Session panel', 'Mở bảng Buổi')}`);
  chip.setAttr('title', `${c.text} · ${clocks}`);
}
function labBarApply() {
  bodyAttr('data-tvj-bar', 'tuck');
}

function labWatchBar(plugin) {
  const seen = new WeakMap();
  const pageOf = (el) => (el && el.classList && el.classList.contains('tvj-dashboard') && el.closest('.mod-root') ? el : null);
  plugin.registerDomEvent(document, 'scroll', (e) => {
    const page = pageOf(e.target);
    if (!page) return;
    const head = page.querySelector(':scope > .tvj-head');
    if (!head) return;
    if (!seen.has(page)) seen.set(page, { last: page.scrollTop, way: 0, from: page.scrollTop, tucked: false });
    head.classList.toggle('tvj-lab-tucked', labTuck(seen.get(page), page.scrollTop));
  }, { capture: true, passive: true });
  // a tab change or a redraw: the chip is checked again once it has settled; its minutes tick on a slow timer
  const again = () => window.setTimeout(() => { const page = labPage(); const head = page && page.querySelector(':scope > .tvj-head'); if (head) labChip(head); }, 400);
  plugin.registerDomEvent(document, 'click', (e) => { if (e.target.closest && e.target.closest('.tvj-nav-item')) again(); }, { passive: true });
  plugin.registerEvent(plugin.app.workspace.on('layout-change', again));
  plugin.registerInterval(window.setInterval(() => { const page = labPage(); const head = page && page.querySelector(':scope > .tvj-head'); if (head) labChip(head); }, 30000));
  // the pointer at the very top asks for the bar too
  plugin.registerDomEvent(document, 'pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const head = document.querySelector('.workspace-leaf.mod-active .view-content.tvj-dashboard > .tvj-head.tvj-lab-tucked');
    if (!head) return;
    const top = head.parentElement.getBoundingClientRect().top;
    if (e.clientY - top < 28 && e.clientY >= top) { head.classList.remove('tvj-lab-tucked'); const s = seen.get(head.parentElement); if (s) { s.tucked = false; s.from = s.last; } }
  }, { passive: true });
}
