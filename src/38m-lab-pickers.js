// ---------- Vision: sheets and numbers ----------
// Sheets grow out of their pill, a pick flies into the pill, and changing numbers roll like an odometer.
// Vision/Liquid with full motion only; everything else keeps today's behaviour. Wraps openSheet (09) and lqRollUp (22b).
const labMoney = () => document.body.classList.contains('tvj-hide-money'); // the money is blurred then: no roll
let labFlyAt = -1e9; // when the last pick took off, so the pill's new text waits for it to land
const labFlyWait = () => (performance.now() - labFlyAt < 700 ? 300 : 0);
const labEsc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');

/** For each character of `to`: where it comes from (the character in the same place counted from the right, or '')
 *  and whether it rolls up (the number grows) or down. Characters that do not change have from === to. */
function labRollPlan(from, to, dir) {
  const a = String(from == null ? '' : from), b = String(to == null ? '' : to);
  const num = (s) => {
    const m = s.match(/\d[\d,]*(?:\.\d+)?/);
    if (!m) return NaN;
    const lead = s.slice(0, m.index);
    return (/[-−]/.test(lead) ? -1 : 1) * parseFloat(m[0].replace(/,/g, ''));
  };
  const x = num(a), y = num(b);
  const way = dir || (Number.isFinite(x) && Number.isFinite(y) && y < x ? 'down' : 'up');
  const shift = b.length - a.length;
  return Array.from(b, (ch, i) => ({ from: i - shift >= 0 ? a[i - shift] : '', to: ch, dir: way }));
}

/** Sets `el`'s text to `text`, rolling each changed character in its own mask; the text is plain again once it settles. */
function labRoll(el, text, from, dir) {
  const plan = labRollPlan(from == null ? el.textContent : from, text, dir);
  if (!labMotion() || !plan.some((p) => p.from !== p.to)) { el.setText(text); return; }
  const token = String(++labSeq);
  el.dataset.labRoll = token;
  el.empty();
  const place = plan.filter((p) => p.from !== p.to).length; // the last digit turns first
  let n = 0;
  for (const p of plan) {
    if (p.from === p.to) { el.appendText(p.to); continue; }
    const box = el.createSpan({ cls: 'tvj-lab-roll' });
    const now = box.createSpan({ text: p.to });
    const delay = (place - 1 - n++) * 28, up = p.dir === 'up';
    const o = { duration: 480, delay, easing: labOut, fill: 'backwards' };
    now.animate({ transform: [`translateY(${up ? 100 : -100}%)`, 'none'] }, o);
    if (p.from) {
      const was = box.createSpan({ cls: 'tvj-lab-roll-from', text: p.from, attr: { 'aria-hidden': 'true' } }); // read the new number only
      was.animate({ transform: ['none', `translateY(${up ? -100 : 100}%)`], opacity: [1, 0] }, { ...o, fill: 'forwards' });
    }
  }
  window.setTimeout(() => { if (el.dataset.labRoll === token) el.setText(text); }, 480 + place * 28 + 60);
}

/** Clones `el`'s child nodes into a safe fragment (or plain text in headless test stubs). */
function labSnap(el) {
  if (!el) return '';
  if (typeof document !== 'undefined' && typeof document.createDocumentFragment === 'function' && el.childNodes && typeof el.cloneNode === 'function') {
    const frag = document.createDocumentFragment();
    for (const node of [...el.childNodes]) frag.appendChild(node.cloneNode(true));
    return frag;
  }
  return el.textContent || '';
}

/** The new content of `el` slides up in from a mask while `prev` (text or cloned fragment) slides up out. `wait` holds the new one back. */
function labSwap(el, prev, wait = 0) {
  const token = String(++labSeq);
  el.dataset.labRoll = token;
  el.addClass('tvj-lab-swap');
  const now = el.createSpan({ cls: 'tvj-lab-in' });
  while (el.firstChild && el.firstChild !== now) now.appendChild(el.firstChild);
  const was = el.createSpan({ cls: 'tvj-lab-out', attr: { 'aria-hidden': 'true' } });
  if (prev && typeof prev === 'object' && typeof prev.cloneNode === 'function') was.appendChild(prev.cloneNode(true));
  else was.setText(String(prev ?? ''));
  was.animate({ transform: ['none', 'translateY(-110%)'], opacity: [1, 0] }, { duration: 200, easing: labOut, fill: 'forwards' });
  now.animate({ transform: ['translateY(110%)', 'none'], opacity: [0, 1] }, { duration: 340, delay: wait, easing: labOut, fill: 'backwards' });
  window.setTimeout(() => {
    if (el.dataset.labRoll !== token) return;
    while (now.firstChild) el.insertBefore(now.firstChild, now);
    now.remove(); was.remove(); el.removeClass('tvj-lab-swap');
  }, wait + 400);
}

const labKept = new Map(); // key -> what that spot showed last time, to move from after a redraw
/** Call right after a redraw built `el`: if the same spot (key) showed other text a moment ago, roll or swap from it. */
function labKeyed(key, el, how = 'roll', money = false) {
  const text = el.textContent, last = labKept.get(key), now = Date.now();
  labKept.set(key, { text, snap: labSnap(el), at: now });
  if (!last || last.text === text || now - last.at > 4000 || !labMotion() || (money && labMoney())) return;
  if (how === 'roll') labRoll(el, text, last.text); else labSwap(el, last.snap, labFlyWait());
}

/** A dropdown pill's text changed (09 dressSelect): clock numbers roll, other words swap. */
function labPillText(span, before, after, clock) {
  if (before == null || before === after || !labMotion()) return;
  if (clock) { labRoll(span, after, before); return; }
  labSwap(span, String(before), labFlyWait());
}

/** The chosen row's label flies into the pill's label place, then lands as the pill's new text. */
function labFly(row, anchor) {
  const src = row.querySelector('.tvj-scope-name, .tvj-sheet-text'), dst = anchor.querySelector('.tvj-scope-name, .tvj-select-text');
  if (!src || !dst || !src.textContent.trim()) return;
  const a = src.getBoundingClientRect(), b = dst.getBoundingClientRect(), cs = getComputedStyle(src);
  const fly = document.body.createDiv({ cls: 'tvj-lab-fly', text: src.textContent });
  Object.assign(fly.style, { left: `${a.left}px`, top: `${a.top}px`, height: `${a.height}px`, lineHeight: `${a.height}px`, font: cs.font, color: cs.color });
  const dy = (b.top + b.height / 2) - (a.top + a.height / 2), k = (parseFloat(getComputedStyle(dst).fontSize) || 13) / (parseFloat(cs.fontSize) || 13);
  labFlyAt = performance.now();
  fly.animate({ transform: ['none', `translate(${b.left - a.left}px, ${dy}px) scale(${k})`] }, { duration: 360, easing: labOut, fill: 'forwards' }).finished
    .then(() => fly.animate({ opacity: [1, 0] }, { duration: 100, fill: 'forwards' }).finished).catch(() => {}).then(() => fly.remove());
}

/** The sheet that openSheet just built: grows softly in one continuous motion with its shadow intact. */
function labSheetIn(anchor) {
  const layers = document.querySelectorAll('.tvj-scope-layer'), layer = layers[layers.length - 1];
  const sheet = layer && layer.querySelector('.tvj-scope-sheet');
  if (!sheet) return;
  const narrow = layer.classList.contains('is-sheet');
  if (!narrow) {
    layer.classList.add('is-lab'); // takes away the stock fade: the compositor motion below moves sheet + shadow together
    const a = anchor.getBoundingClientRect(), s = sheet.getBoundingClientRect();
    sheet.style.transformOrigin = `${a.left + a.width / 2 - s.left}px ${a.top + a.height / 2 - s.top}px`;
    const above = sheet.classList.contains('is-above'), dy = above ? 6 : -6;
    sheet.animate({ transform: [`translateY(${dy}px) scale(0.97)`, 'translateY(0px) scale(1)'], opacity: [0, 1] }, { duration: 220, easing: labOut });
    new MutationObserver((_, watch) => {
      if (!layer.classList.contains('is-leaving')) return;
      watch.disconnect();
      sheet.animate({ transform: ['translateY(0px) scale(1)', `translateY(${dy}px) scale(0.97)`], opacity: [1, 0] }, { duration: 150, easing: labOut, fill: 'forwards' });
    }).observe(layer, { attributes: true, attributeFilter: ['class'] });
  }
  layer.addEventListener('click', (e) => {
    const row = e.target.closest && e.target.closest('.tvj-sheet-item');
    if (row && !row.classList.contains('is-on') && !row.classList.contains('tvj-scope-new')) labFly(row, anchor);
  }, true);
}

const labOpenSheet = openSheet;
openSheet = function labbed(anchor, fill, opts = {}) {
  const close = labOpenSheet(anchor, fill, opts);
  if (labMotion()) { try { labSheetIn(anchor); } catch (e) { /* the sheet is already open: only the motion is lost */ } }
  return close;
};

// the Dashboard's big total: a new value (another period or account) rolls from the last one instead of climbing from 0
const labLqRollUp = lqRollUp;
lqRollUp = function labbed(el, value, fmt) {
  const last = labKept.get('home-total'), now = Date.now();
  labKept.set('home-total', { value, at: now });
  if (last && last.value !== value && now - last.at < 4000 && labMotion() && !labMoney() && Number.isFinite(value) && Number.isFinite(last.value)) {
    LQ_ROLL = { value, start: 0 }; // so a later redraw does not climb it from 0
    labRoll(el, fmt(value), fmt(last.value));
    return;
  }
  return labLqRollUp(el, value, fmt);
};
