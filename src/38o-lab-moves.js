// ---------- Vision: the moves "by place" ----------
// A screen change pops up an opaque black panel from the pressed tab, with the screen's name in white, and retracts upward; a tab inside a screen slides its content toward the new tab under a sliding underline; a calendar day and a journal card grow into what they open (View
// Transitions); a period change draws in place. Wraps smoothly (09) once, JournalView.toggleDetail/closeDetail (23d) and
// DayReviewModal.open (22). Vision/Liquid with full motion only.
const labFits = () => typeof document !== 'undefined' && !!document.body && isLiquid() && !labStill();

/** Which way a tab's content comes from: toward the new tab's side (-24px for a lower index, 24px for a higher). */
const labSlide = (from, to) => (from < 0 || to < 0 || from === to ? 0 : to < from ? -24 : 24);
/** The underline sits at the new tab; this is its first frame, shaped like the old tab (rects relative to the row). */
const labUnderFrom = (old, now) => `translateX(${(old.left - now.left).toFixed(1)}px) scaleX(${(old.width / Math.max(1, now.width)).toFixed(4)})`;

let labDrilling = false; // a View Transition is growing a dialog out of what was pressed

// ----- By place: a screen change pops up a black panel with the screen's name from the tab that was pressed -----
let labCurtainOn = null;
let labCurtainDone = null; // the running curtain's end
let labCurtainNext = null; // a press during a curtain: the newest screen's draw, which the running curtain draws in place of the older one
const labWait = (ms) => new Promise((done) => window.setTimeout(done, ms));
/** An animation's end, but never later than its length plus a margin (a hidden window may not draw frames). */
const labEnd = (anim, ms) => Promise.race([anim.finished.catch(() => {}), labWait(ms + 120)]);

/** The curtain's first frame as an inset() inside the pane: the box of the pressed tab (or a point at the pane's top middle). */
function labCurtainFrom(tab, pane) {
  const w = pane.right - pane.left, h = pane.bottom - pane.top;
  const box = tab && tab.right > tab.left && tab.bottom > tab.top ? tab : { left: pane.left + w / 2, right: pane.left + w / 2, top: pane.top, bottom: pane.top };
  const clamp = (v, max) => Math.max(0, Math.min(max, Math.round(v)));
  return `inset(${clamp(box.top - pane.top, h)}px ${clamp(pane.right - box.right, w)}px ${clamp(pane.bottom - box.bottom, h)}px ${clamp(box.left - pane.left, w)}px)`;
}

/** TrueVision keeps its own casing in the pop-up, where every other name is in capitals. */
const labCurtainCase = (name) => (/^[\s()]*true[\s()]*vision$/i.test(name) ? 'trueVISION' : name);
function labCurtainSay(word, name) {
  word.textContent = labCurtainCase(name);
  word.classList.toggle('is-tv', word.textContent === 'trueVISION');
}

/** The name the pop-up shows: the pressed tab's (top bar or phone dock), already in the user's language; '' with no tab. */
const labCurtainName = (tab) => (tab ? (tab.getAttribute('aria-label') || tab.textContent || '') : '').replace(/\s*▾\s*$/, '').trim();

let TVJ_GOING = null; // { name, at }: where a command or a side panel is heading, said before that screen is drawn
/** The screen an open is heading to, in the user's language; '' when the bar has no name for it (the drawn screen is asked then). */
function labCurtainGoing(type, dashTab) {
  const label = type === VIEW_TYPE && (dashTab === 'analytics' || dashTab === 'calendar') ? (dashTab === 'analytics' ? 'Analytics' : 'Calendar')
    : (navScreens(true).find(([t]) => t === type) || [])[1];
  return label ? tx(label) : '';
}

/** The name of the screen now drawn (its marked tab, else the view's own title), for a change nothing on the bar was
 *  pressed for: a command, a side panel, a shortcut. */
function labCurtainLanded(doc) {
  const leaf = '.mod-root .workspace-leaf.mod-active';
  const name = labCurtainName(doc.querySelector(`${leaf} .tvj-nav-item.is-active`));
  if (name) return name;
  const title = doc.querySelector(`${leaf} .view-header-title`);
  return title ? title.textContent.trim() : '';
}

/** Pop up over the pane (420 ms) with the name, draw the new screen under it, hold the name a moment, then retract upward
 *  (460 ms). Always ends with the curtain removed. */
function labCurtain(update, kind) {
  if (labCurtainOn && labCurtainDone) { labCurtainNext = update; return labCurtainDone; } // the latest press wins; no second transition starts (it would abort the first)
  const done = labCurtainRun(update, kind).then(async (r) => {
    if (labCurtainNext) { const late = labCurtainNext; labCurtainNext = null; r = await labPlaceBase(late, 'still'); } // pressed after the screen was drawn: draw the newest at once
    return r;
  }).finally(() => { if (labCurtainDone === done) labCurtainDone = null; });
  labCurtainDone = done;
  return done;
}
async function labCurtainRun(update, kind) {
  const leaf = document.querySelector('.mod-root .workspace-leaf.mod-active .workspace-leaf-content');
  const rect = leaf && leaf.getBoundingClientRect();
  if (labCurtainOn) return labPlaceBase(update, 'still'); // the previous curtain is still retracting: a cross-fade now would run over it and swallow clicks (a View Transition takes the page's hit-testing)
  if (!rect || rect.width < 40 || rect.height < 40 || !document.body.createDiv) return labPlaceBase(update, kind);
  if (document.getElementById && document.getElementById('tvj-intro')) return labPlaceBase(update, 'still'); // the intro is the only thing on screen: draw under it
  const pane = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight }; // the whole window: ribbon, side panels, status bar and dock included
  const tab = typeof TVJ_PRESS !== 'undefined' && TVJ_PRESS && Date.now() - TVJ_PRESS.at < 800 && TVJ_PRESS.el && TVJ_PRESS.el.closest ? TVJ_PRESS.el.closest('.tvj-nav-item') : null;
  const from = labCurtainFrom(tab ? tab.getBoundingClientRect() : null, pane);
  const el = document.body.createDiv({ cls: 'tvj-lab-curtain', attr: { 'aria-hidden': 'true' } });
  el.style.clipPath = from; // fixed at inset 0 (CSS), so the name sits in the middle of the window
  const word = el.createDiv({ cls: 'tvj-lab-curtain-name' });
  labCurtainSay(word, labCurtainName(tab) || (TVJ_GOING && Date.now() - TVJ_GOING.at < 800 ? TVJ_GOING.name : ''));
  let t0 = performance.now();
  labCurtainOn = el;
  // glass is not re-blurred behind the curtain: tiles rising over a live backdrop-filter dropped frames
  if (document.body.classList) document.body.classList.add('tvj-curtain-on');
  let gone = false;
  const remove = () => { if (gone) return; gone = true; el.remove(); if (labCurtainOn === el) { labCurtainOn = null; if (document.body.classList) document.body.classList.remove('tvj-curtain-on'); } };
  const failsafe = window.setTimeout(remove, 1100 + 3000);
  let result, failed = null;
  try {
    word.animate({ opacity: [0, 1], transform: ['translateY(14px) scale(0.96)', 'none'] }, { duration: 340, delay: 60, easing: labEase, fill: 'backwards' });
    await labEnd(el.animate({ clipPath: [from, 'inset(0px)'] }, { duration: 420, easing: labEase, fill: 'forwards' }), 420);
    el.style.clipPath = 'inset(0px)';
    const drawn = Promise.resolve().then(() => { const now = labCurtainNext || update; labCurtainNext = null; return labPlaceBase(now, 'still'); });
    drawn.catch(() => {});
    try { result = await Promise.race([drawn, labWait(1500)]); } catch (e) { failed = e; }
    const landed = labCurtainLanded(document); // nothing pressed, or a newer press: the screen says its own name
    if (landed && labCurtainCase(landed) !== word.textContent) { labCurtainSay(word, landed); t0 = performance.now() - 250; }
    const left = 700 - (performance.now() - t0);
    if (left > 0) await labWait(left); // the name stays readable a moment
    // the name stays on the curtain as it retracts, so no frame of the move is a blank panel
    const out = el.animate({ clipPath: ['inset(0px)', 'inset(0px 0px 100% 0px)'] }, { duration: 460, easing: labEase, fill: 'forwards' });
    labEnd(out, 540).then(() => { window.clearTimeout(failsafe); remove(); });
    if (!failed) result = await drawn.catch((e) => { failed = e; });
  } catch (e) { failed = e; window.clearTimeout(failsafe); remove(); }
  if (failed) throw failed;
  return result;
}


// ----- a tab inside a screen: the row holds, the content slides, an underline travels -----
const LAB_TAB_ROWS = `.vk-tabs, .tvj-tabs, ${GLIDE_ROWS}`;
const labTabsOf = (row) => [...row.children].filter((b) => b.matches('button'));
const labRelRect = (el, row) => { const a = el.getBoundingClientRect(), b = row.getBoundingClientRect(); return { left: a.left - b.left, width: a.width }; };

async function labTab(update, kind) {
  const page = labPage();
  const press = typeof TVJ_PRESS !== 'undefined' && TVJ_PRESS && Date.now() - TVJ_PRESS.at < 1500 && TVJ_PRESS.el && TVJ_PRESS.el.closest ? TVJ_PRESS.el.closest(LAB_TAB_ROWS) : null;
  const row = page && (press ? (page.contains(press) ? press : null) : page.querySelector(LAB_TAB_ROWS));
  if (!row) return labPlaceBase(update, kind);
  const at = [...page.querySelectorAll(LAB_TAB_ROWS)].indexOf(row);
  const tabs = labTabsOf(row), from = tabs.findIndex((b) => b.classList.contains('is-active'));
  const old = from >= 0 ? labRelRect(tabs[from], row) : null;
  const out = await labPlaceBase(update, kind);
  const now = labPage(), row1 = now && [...now.querySelectorAll(LAB_TAB_ROWS)][at];
  if (!row1 || row1 === row) return out;
  const tabs1 = labTabsOf(row1), to = tabs1.findIndex((b) => b.classList.contains('is-active'));
  const side = tabs1.length === tabs.length ? labSlide(from, to) : 0;
  if (!side) return out;
  // what sits below the row (at every level up to the page) comes in from the new tab's side
  for (let el = row1; el && el !== now; el = el.parentElement) {
    for (let s = el.nextElementSibling; s; s = s.nextElementSibling) {
      if (s.animate) s.animate({ opacity: [0, 1], transform: [`translateX(${side}px)`, 'none'] }, { duration: 320, easing: labOut, fill: 'backwards' });
    }
  }
  // the underline starts under the old tab and slides to the new one, then fades
  row1.addClass('tvj-lab-tabrow');
  const here = labRelRect(tabs1[to], row1);
  const line = row1.createSpan({ cls: 'tvj-lab-under', attr: { 'aria-hidden': 'true' } });
  Object.assign(line.style, { left: `${here.left}px`, width: `${here.width}px` });
  line.animate({ transform: [labUnderFrom(old, here), 'none'] }, { duration: 300, easing: labEase }).finished
    .then(() => line.animate({ opacity: [1, 0] }, { duration: 300, delay: 200, fill: 'forwards' }).finished)
    .then(() => line.remove(), () => line.remove());
  return out;
}

// ----- the one route: smoothly(update, kind) -----
const labPlaceBase = smoothly;
smoothly = function placed(update, kind = 'page') {
  if (!labFits()) return labPlaceBase(update, kind);
  if (kind === 'tab') return labTab(update, kind);
  if ((kind === 'page' || kind === 'screen') && labPage()) return labCurtain(update, kind);
  return labPlaceBase(update, kind); // 'swap' and 'still' (a period or account change, a filter) draw in place
};

// ----- drill-ins: what was pressed grows into what it opens, and shrinks back -----
/** Runs `change` inside a View Transition where `from` (named for the move) turns into `to()`. The page itself does not
 *  cross-fade (the old picture stays under, the new one fades in over it fast), so glass never doubles its text. */
async function labGrow(from, change, to) {
  const root = document.documentElement;
  from.style.viewTransitionName = 'tvj-drill';
  root.setAttribute('data-tvj-lab-drill', '');
  let dest = null;
  try {
    const move = document.startViewTransition(() => {
      from.style.viewTransitionName = '';
      change();
      dest = to();
      if (dest) dest.style.viewTransitionName = 'tvj-drill';
    });
    await move.finished;
  } catch (e) { /* the change itself has run; only the move is lost */ }
  from.style.viewTransitionName = '';
  if (dest) dest.style.viewTransitionName = '';
  root.removeAttribute('data-tvj-lab-drill');
}

const labDrillOk = () => labFits() && !!document.startViewTransition && !document.documentElement.dataset.tvjMove && !document.documentElement.hasAttribute('data-tvj-lab-drill');
const labInView = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth; };

// a journal card <-> the trade drawer
const labOpenDetail = JournalView.prototype.toggleDetail;
JournalView.prototype.toggleDetail = function (x) {
  const root = this.contentEl;
  const card = labDrillOk() && this.detailPath !== x.file.path && !root.querySelector(':scope > .tvj-lq-drawer-anchor')
    ? root.querySelector(`[data-tvj-path="${CSS.escape(x.file.path)}"]`) : null;
  if (!card || !labInView(card)) return labOpenDetail.call(this, x);
  return labGrow(card, () => {
    labOpenDetail.call(this, x);
    const drawer = root.querySelector(':scope > .tvj-lq-drawer-anchor .tvj-lq-drawer');
    if (drawer) drawer.addClass('is-open', 'is-still'); // open at once: the move is the slide
  }, () => {
    const drawer = root.querySelector(':scope > .tvj-lq-drawer-anchor .tvj-lq-drawer');
    window.setTimeout(() => drawer && drawer.removeClass('is-still'), 700);
    return drawer;
  });
};

const labCloseDetail = JournalView.prototype.closeDetail;
JournalView.prototype.closeDetail = function () {
  const root = this.contentEl, anchor = root.querySelector(':scope > .tvj-lq-drawer-anchor');
  const drawer = anchor && anchor.querySelector('.tvj-lq-drawer');
  const card = this.detailPath && root.querySelector(`[data-tvj-path="${CSS.escape(this.detailPath)}"]`);
  if (!drawer || !card || !labDrillOk() || !labInView(card) || !drawer.hasClass('is-open')) return labCloseDetail.call(this);
  return labGrow(drawer, () => { labCloseDetail.call(this); anchor.remove(); }, () => card);
};

// a calendar day <-> the day review
const LAB_DAY_CELLS = '.tvj-lq-cal-cell:not(.is-blank), .tvj-cal-day.tvj-pick';
const labDayOpen = DayReviewModal.prototype.open;
DayReviewModal.prototype.open = function () {
  const hit = typeof TVJ_PRESS !== 'undefined' && TVJ_PRESS && Date.now() - TVJ_PRESS.at < 1500 && TVJ_PRESS.el && TVJ_PRESS.el.closest ? TVJ_PRESS.el.closest(LAB_DAY_CELLS) : null;
  if (!hit || !hit.isConnected || !labDrillOk()) return labDayOpen.call(this);
  return labGrow(hit, () => {
    labDrilling = true;
    try { labDayOpen.call(this); } finally { labDrilling = false; }
    if (this.modalEl) { this.modalEl.style.animation = 'none'; window.setTimeout(() => { if (this.modalEl) this.modalEl.style.animation = ''; }, 700); }
  }, () => this.modalEl);
};

// ----- symbols -----
/** A small arrow after an action that leaves Vision (it nudges up and right on hover; CSS). */
function labArrow(button) {
  if (button && button.createSpan) button.createSpan({ cls: 'tvj-lab-arrow', text: '↗', attr: { 'aria-hidden': 'true' } });
  return button;
}
