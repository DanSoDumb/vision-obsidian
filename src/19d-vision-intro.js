// ---------- Vision's start-up intro: black and white, mono labels in parentheses, hairlines. Four styles: motion (default), cut, aperture, count ----------

/** Plays once each time the plugin starts (and again with the "Replay intro" command), over everything, in about 2.5 seconds
 *  (60% of that with light motion). Style comes from settings.introStyle: 'motion' (corner marks and labels, a sliced giant word, counters, then a square that opens into a window onto the workspace), 'cut' (a word drawn in two halves, then the black
 *  splits open), 'aperture' (a hairline cross folds into a frosted square that opens), 'count' (three mono rows, then the sheet
 *  slides up). A click or a key skips to the exit (about 250ms). Skipped with Reduce motion, and when settings.intro is false. */
/** When the intro lifts (performance.now() time): the lobby's entrance waits for it, so it plays once, in view, instead of behind the intro. */
let TVJ_INTRO_LIFT = 0;

const INTRO_STYLES = ['motion', 'cut', 'aperture', 'count'];
// ms on full motion: `lift` is when the workspace starts to show (the exit begins), `exit` is how long the reveal takes
const INTRO_MS = { motion: { lift: 1600, exit: 900 }, cut: { lift: 1700, exit: 800 }, aperture: { lift: 1400, exit: 1000 }, count: { lift: 1500, exit: 900 } };
// The whole intro runs 25% slower than first built (user, 2026-12-09); every step and the exit scale with it.
const INTRO_PACE = 1.25;
const introStyleOf = (style) => (INTRO_STYLES.includes(style) ? style : 'motion');
function introPlan(style, level) {
  const s = introStyleOf(style), k = (level === 'light' ? 0.6 : 1) * INTRO_PACE, ms = INTRO_MS[s];
  const lift = Math.round(ms.lift * k), exit = Math.round(ms.exit * k);
  return { style: s, lift, exit, total: lift + exit, k };
}
/** Trades and days traded, from the trades the plugin already holds; null when they are not at hand (never reads the vault, never throws). */
function introCounts(plugin) {
  try {
    const kept = plugin && plugin.dataCache && plugin.dataCache.get(`trades:${plugin.source || 'own'}`);
    if (!Array.isArray(kept)) return null;
    const list = kept.filter((x) => x && x.trade && isCounted(x.trade));
    return { trades: list.length, days: new Set(list.map((x) => x.trade.date)).size };
  } catch (e) { return null; }
}

let introStop = null; // stops the intro that is running, without lifting

function introAnim(el, frames, opts) {
  if (!el || typeof el.animate !== 'function') return null;
  try { return el.animate(frames, Object.assign({ fill: 'both' }, opts)); } catch (e) { return null; }
}
const introEl = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

/** A row's text rises out of a mask. */
function introMasked(child, delay, dur) {
  const mask = introEl('div', 'tvj-intro-mask');
  mask.appendChild(child);
  introAnim(child, [{ transform: 'translateY(115%)' }, { transform: 'none' }], { duration: dur, delay, easing: labOut });
  return mask;
}

/** motion: corner marks and labels, a giant word drawn in two sliced halves, counters in parentheses, then a cross shrinks to a
 *  square that opens (a rectangular hole in the black sheet) onto the workspace. Opacity always moves faster than position. */
function introMotion(root, plan, ctx) {
  const k = plan.k, w = window.innerWidth || 390, h = window.innerHeight || 844;
  const sheet = introEl('div', 'tvj-intro-m-sheet');
  const main = introEl('div', 'tvj-intro-m-main'); // word and counters: they fade together
  const chrome = introEl('div', 'tvj-intro-m-chrome'); // corner marks and labels
  const real = introEl('span', 'tvj-intro-real', 'VISION');
  // 0 - 450: four + marks draw in, four labels rise from masks
  const corners = ['tl', 'tr', 'bl', 'br'];
  const labels = ['VISION', `( ${labSay('JOURNAL', 'NHẬT KÝ')} )`, ctx.dateText, '( 01 / 01 )'];
  corners.forEach((c, i) => {
    const mark = introEl('div', `tvj-intro-m-mark is-${c}`);
    const a = introEl('i', 'is-h'), b = introEl('i', 'is-v');
    mark.appendChild(a); mark.appendChild(b);
    introAnim(a, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 450 * k, easing: labOut });
    introAnim(b, [{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 450 * k, easing: labOut });
    chrome.appendChild(mark);
    const lab = introMasked(introEl('span', '', labels[i]), (60 + i * 40) * k, 400 * k);
    lab.classList.add('tvj-intro-m-label', `is-${c}`);
    chrome.appendChild(lab);
  });
  // 100 - 900: the word, in two halves from opposite sides, meets
  ['top', 'bot'].forEach((part) => {
    const half = introEl('div', `tvj-intro-m-half is-${part}`);
    const stage = introEl('div', 'tvj-intro-stage');
    const word = introEl('div', 'tvj-intro-word');
    word.setAttribute('data-word', 'VISION');
    stage.appendChild(word);
    half.appendChild(stage);
    introAnim(word, [{ transform: `translateX(${part === 'top' ? '-' : ''}12vw)`, opacity: 0 }, { transform: 'none', opacity: 1, offset: 0.4 }, { transform: 'none', opacity: 1 }], { duration: 800 * k, delay: 100 * k, easing: labOut });
    main.appendChild(half);
  });
  // 500 - 1300: counters in parentheses, a label above each
  const row = introEl('div', 'tvj-intro-m-counters');
  const items = [];
  if (ctx.counts) {
    items.push([labSay('Trades', 'Lệnh'), (at) => introNumber(ctx.counts.trades, at, 700 * k)]);
    items.push([labSay('Days', 'Ngày'), (at) => introNumber(ctx.counts.days, at, 700 * k)]);
  }
  items.push([labSay('Today', 'Hôm nay'), () => introEl('span', '', ctx.weekdayText)]);
  items.forEach(([label, make], i) => {
    const at = (500 + i * 80) * k;
    const box = introEl('div', 'tvj-intro-m-counter');
    box.appendChild(introEl('div', 'tvj-intro-m-cl', label));
    const val = introEl('div', 'tvj-intro-m-cv');
    val.append('( ');
    val.appendChild(make(at));
    val.append(' )');
    box.appendChild(val);
    row.appendChild(introMasked(box, at, 600 * k));
  });
  main.appendChild(row);
  // 1100 - 1600: word and counters fade; a cross appears and shrinks into a small white square
  introAnim(main, [{ opacity: 1 }, { opacity: 0 }], { duration: 220 * k, delay: 1100 * k, easing: 'linear' });
  const cross = introEl('div', 'tvj-intro-m-cross');
  const ch = introEl('i', 'is-h'), cv = introEl('i', 'is-v');
  cross.appendChild(ch); cross.appendChild(cv);
  introAnim(cross, [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 1, transform: 'none', offset: 0.5 }, { opacity: 0, transform: 'scale(0.3)' }], { duration: 480 * k, delay: 1180 * k, easing: labEase });
  const sq = introEl('div', 'tvj-intro-m-sq');
  introAnim(sq, [{ opacity: 0 }, { opacity: 1 }], { duration: 160 * k, delay: 1440 * k, easing: 'linear' });
  sheet.appendChild(main); sheet.appendChild(chrome);
  root.appendChild(real); root.appendChild(sheet); root.appendChild(cross); root.appendChild(sq);
  // the hole: an outer rect and an inner rect, same commands every time, so the browser can interpolate them
  const rect = (l, t, r, b) => `M${l} ${t}H${r}V${b}H${l}Z`;
  const hole = (l, t, r, b) => `path(evenodd, "${rect(0, 0, w, h)}${rect(l, t, r, b)}")`;
  const cx = w / 2, cy = h / 2, s = 6, rw = w * 0.23, rh = h * 0.15;
  return {
    exit(ms) {
      introAnim(sheet, [
        { clipPath: hole(cx - s, cy - s, cx + s, cy + s) },
        { clipPath: hole(cx - rw, cy - rh, cx + rw, cy + rh), offset: 0.45 },
        { clipPath: hole(-w * 0.1, -h * 0.1, w * 1.1, h * 1.1) },
      ], { duration: ms, easing: labEase });
      introAnim(sq, [{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.3, easing: labOut });
      introAnim(chrome, [{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.3, easing: labOut });
    },
  };
}

function introCut(root, plan, ctx) {
  const k = plan.k;
  const real = introEl('span', 'tvj-intro-real', 'VISION');
  const halves = ['top', 'bot'].map((part) => {
    const half = introEl('div', `tvj-intro-half is-${part}`);
    const stage = introEl('div', 'tvj-intro-stage');
    const word = introEl('div', 'tvj-intro-word');
    word.setAttribute('data-word', 'VISION');
    stage.appendChild(word);
    half.appendChild(stage);
    introAnim(word, [{ transform: `translateX(${part === 'top' ? '-' : ''}70vw)` }, { transform: 'none' }], { duration: 700 * k, easing: labOut });
    return half;
  });
  // under the word, in the lower half: a hairline, then ( JOURNAL ) and today's date rise out of masks
  const meta = introEl('div', 'tvj-intro-meta');
  const rule = introEl('div', 'tvj-intro-rule');
  introAnim(rule, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 700 * k, easing: labOut });
  const row = introEl('div', 'tvj-intro-row');
  row.appendChild(introEl('span', '', `( ${labSay('JOURNAL', 'NHẬT KÝ')} )`));
  row.appendChild(introEl('span', '', `( ${ctx.dateText} )`));
  meta.appendChild(rule);
  meta.appendChild(introMasked(row, 650 * k, 500 * k));
  halves[1].appendChild(meta);
  root.appendChild(real);
  halves.forEach((h) => root.appendChild(h));
  return {
    exit(ms) {
      introAnim(halves[0], [{ transform: 'none' }, { transform: 'translateY(-100%)' }], { duration: ms, easing: labEase });
      introAnim(halves[1], [{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: ms, easing: labEase });
    },
  };
}

function introAperture(root, plan) {
  const k = plan.k, w = window.innerWidth || 390, h = window.innerHeight || 844, sq = 64;
  const ink = introEl('div', 'tvj-intro-ink');
  const hl = introEl('div', 'tvj-intro-hl'), vl = introEl('div', 'tvj-intro-vl');
  hl.style.top = `${Math.round(h / 2)}px`; vl.style.left = `${Math.round(w / 2)}px`;
  const glass = introEl('div', 'tvj-intro-glass');
  const box = introEl('div', 'tvj-intro-sq');
  const idx = introEl('div', 'tvj-intro-idx');
  idx.appendChild(introEl('span', '', '00')); idx.appendChild(introEl('span', '', '01'));
  box.appendChild(idx);
  [ink, glass, hl, vl, box].forEach((el) => root.appendChild(el));
  const hole = (n) => `inset(${(h - n) / 2}px ${(w - n) / 2}px)`;
  const big = Math.max(w, h) * 2;
  // 0 - 500: the cross draws out from the centre
  introAnim(hl, [{ transform: 'scaleX(0)' }, { transform: 'none' }], { duration: 500 * k, easing: labOut });
  introAnim(vl, [{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 500 * k, easing: labOut });
  // 500 - 900: it folds into the square
  introAnim(hl, [{ transform: 'none', opacity: 1 }, { transform: `scaleX(${sq / w})`, opacity: 0 }], { duration: 400 * k, delay: 500 * k, easing: labEase, fill: 'forwards' });
  introAnim(vl, [{ transform: 'none', opacity: 1 }, { transform: `scaleY(${sq / h})`, opacity: 0 }], { duration: 400 * k, delay: 500 * k, easing: labEase, fill: 'forwards' });
  introAnim(glass, [{ clipPath: hole(0) }, { clipPath: hole(sq) }], { duration: 400 * k, delay: 500 * k, easing: labEase });
  introAnim(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 300 * k, delay: 600 * k, easing: labOut });
  // 900 - 1250: the index rolls 00 -> 01
  for (const span of [idx.firstChild, idx.lastChild]) introAnim(span, [{ transform: 'none' }, { transform: 'translateY(-100%)' }], { duration: 350 * k, delay: 900 * k, easing: labOut });
  return {
    exit(ms) {
      // the square opens to the window, the black goes with it, then the glass fades away
      introAnim(glass, [{ clipPath: hole(sq), opacity: 1 }, { clipPath: hole(big), opacity: 1, offset: 0.55 }, { clipPath: hole(big), opacity: 0 }], { duration: ms, easing: labEase });
      introAnim(ink, [{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.5, easing: labEase });
      introAnim(box, [{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.2, easing: labOut });
      for (const line of [hl, vl]) introAnim(line, [{ opacity: 0 }, { opacity: 0 }], { duration: 1 });
    },
  };
}

/** Digits that roll up from zeros to `n`, one column each. */
function introNumber(n, delay, dur) {
  const num = introEl('span', 'tvj-intro-num');
  String(Math.max(0, Math.floor(n))).split('').forEach((d, i) => {
    const col = introEl('span', 'tvj-intro-digit');
    const stack = introEl('span', '');
    stack.style.display = 'block';
    for (let v = 0; v <= 9; v++) stack.appendChild(introEl('span', '', String(v)));
    col.appendChild(stack);
    introAnim(stack, [{ transform: 'none' }, { transform: `translateY(${-Number(d) * 10}%)` }], { duration: dur, delay: delay + i * 60, easing: labOut });
    num.appendChild(col);
  });
  return num;
}

function introCount(root, plan, ctx) {
  const k = plan.k;
  const sheet = introEl('div', 'tvj-intro-sheet');
  const list = introEl('div', 'tvj-intro-list');
  const rows = [];
  if (ctx.counts) {
    rows.push([labSay('Trades', 'Lệnh'), (at) => introNumber(ctx.counts.trades, at + 150 * k, 800 * k)]);
    rows.push([labSay('Days traded', 'Ngày giao dịch'), (at) => introNumber(ctx.counts.days, at + 150 * k, 800 * k)]);
  }
  rows.push([ctx.weekdayText, () => introEl('span', '', ctx.dateText)]);
  rows.forEach(([label, make], i) => {
    const at = (150 + i * 250) * k;
    const row = introEl('div', 'tvj-intro-row');
    row.appendChild(introEl('span', '', `( ${String(i + 1).padStart(3, '0')} )`));
    row.appendChild(introEl('span', '', label));
    const value = introEl('span', '');
    value.append('( ');
    value.appendChild(make(at));
    value.append(' )');
    row.appendChild(value);
    const line = introEl('div', 'tvj-intro-line');
    line.appendChild(introMasked(row, at, 600 * k));
    list.appendChild(line);
  });
  sheet.appendChild(list);
  root.appendChild(sheet);
  return {
    exit(ms) { introAnim(root, [{ transform: 'none' }, { transform: 'translateY(-100%)' }], { duration: ms, easing: labEase }); },
  };
}

/** Priority's own intro ("The Trading Gate"): an original obsidian & champagne gate sequence — top/bottom hairline rules
 *  sweep in to frame the chamber, four corner + marks rotate into lock, VISION · PRIORITY and live session telemetry rise
 *  from sharp masks, then left and right obsidian gate doors slide apart to unveil the live cockpit. */
function introPriority(root, plan, ctx) {
  const k = plan.k;
  const real = introEl('span', 'tvj-intro-real', 'VISION PRIORITY');
  const doorL = introEl('div', 'tvj-intro-g-door is-left');
  const doorR = introEl('div', 'tvj-intro-g-door is-right');
  const seam = introEl('div', 'tvj-intro-g-seam');
  const frame = introEl('div', 'tvj-intro-g-frame');

  // Top & bottom champagne hairline rules sweeping in opposite directions to frame the gate chamber
  const ruleTop = introEl('div', 'tvj-intro-g-rule is-top');
  const ruleBot = introEl('div', 'tvj-intro-g-rule is-bot');
  introAnim(ruleTop, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 560 * k, delay: 40 * k, easing: labOut });
  introAnim(ruleBot, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 560 * k, delay: 40 * k, easing: labOut });
  frame.appendChild(ruleTop);
  frame.appendChild(ruleBot);

  // Four corner + registration marks rotating smoothly into locked position
  const plusMarks = [];
  for (const [pos, rot] of [['tl', -90], ['tr', 90], ['bl', -90], ['br', 90]]) {
    const p = introEl('div', `tvj-intro-g-plus is-${pos}`);
    p.appendChild(introEl('i', 'is-h'));
    p.appendChild(introEl('i', 'is-v'));
    introAnim(p, [{ transform: `rotate(${rot}deg) scale(0.4)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 480 * k, delay: 120 * k, easing: labOut });
    frame.appendChild(p);
    plusMarks.push({ el: p, rot });
  }

  // Top row inside chamber: square indicator + live phase left, account right
  const head = introEl('div', 'tvj-intro-g-head');
  const phaseWrap = introEl('span', 'tvj-intro-g-phase');
  phaseWrap.appendChild(introEl('i', 'tvj-intro-g-sq'));
  phaseWrap.appendChild(introEl('span', '', ctx.phaseTag || labSay('SESSION', 'PHIÊN')));
  head.appendChild(phaseWrap);
  head.appendChild(introEl('span', 'tvj-intro-g-acc', ctx.accountTag || labSay('PRIORITY DESK', 'BÀN ƯU TIÊN')));
  frame.appendChild(introMasked(head, 160 * k, 440 * k));

  // Centre brand lockup: VISION rising above a hairline + champagne PRIORITY kicker
  const center = introEl('div', 'tvj-intro-g-center');
  const wordMask = introEl('div', 'tvj-intro-mask');
  const word = introEl('div', 'tvj-intro-word tvj-intro-g-word');
  word.setAttribute('data-word', 'VISION');
  wordMask.appendChild(word);
  introAnim(word, [{ transform: 'translateY(112%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 680 * k, delay: 180 * k, easing: labOut });
  center.appendChild(wordMask);
  const sub = introEl('div', 'tvj-intro-g-sub', 'PRIORITY');
  center.appendChild(introMasked(sub, 300 * k, 480 * k));
  frame.appendChild(center);

  // Bottom row inside chamber: date left, live gate prompt right
  const foot = introEl('div', 'tvj-intro-g-foot');
  foot.appendChild(introEl('span', '', ctx.dateText));
  foot.appendChild(introEl('span', '', ctx.statusLine || labSay('CHECK THE GATE BEFORE ENTERING', 'KIỂM TRA CỔNG TRƯỚC KHI VÀO LỆNH')));
  frame.appendChild(introMasked(foot, 380 * k, 460 * k));

  // Centre vertical seam draws down right before the gate doors part
  introAnim(seam, [{ transform: 'scaleY(0)', opacity: 0 }, { transform: 'scaleY(1)', opacity: 0.75 }], { duration: 420 * k, delay: 920 * k, easing: labOut });

  root.appendChild(real);
  root.appendChild(doorL);
  root.appendChild(doorR);
  root.appendChild(seam);
  root.appendChild(frame);

  return {
    exit(ms) {
      const ease = 'cubic-bezier(0.76, 0, 0.24, 1)';
      introAnim(frame, [{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.97)' }], { duration: ms * 0.42, easing: labOut });
      for (const m of plusMarks) introAnim(m.el, [{ transform: 'none' }, { transform: `rotate(${m.rot}deg)` }], { duration: ms * 0.4, easing: labOut });
      introAnim(seam, [{ opacity: 0.8 }, { opacity: 0 }], { duration: ms * 0.3, easing: labOut });
      introAnim(doorL, [{ transform: 'none' }, { transform: 'translateX(-100%)' }], { duration: ms, delay: ms * 0.08, easing: ease });
      introAnim(doorR, [{ transform: 'none' }, { transform: 'translateX(100%)' }], { duration: ms, delay: ms * 0.08, easing: ease });
    },
  };
}

const INTRO_STYLE_MAKERS = { motion: introMotion, cut: introCut, aperture: introAperture, count: introCount };

function introSplashVisible() {
  const splash = typeof document !== 'undefined' && document.querySelector ? document.querySelector('.progress-bar-container') : null;
  if (!splash || splash.isConnected === false) return false;
  const cs = typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' ? window.getComputedStyle(splash) : null;
  if (cs && (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity || '1') <= 0)) return false;
  if (typeof splash.getClientRects === 'function') return splash.getClientRects().length > 0;
  return splash.offsetParent !== null;
}
const introWindowHidden = () => typeof document !== 'undefined' && (document.visibilityState === 'hidden' || document.hidden === true);

/** `opts.replay`: the "Replay intro" command: ignores settings.intro, replaces any intro that is running. */
function playVisionIntro(plugin, opts) {
  if (typeof document === 'undefined' || !document.body || !document.createElement) return;
  const replay = !!(opts && opts.replay);
  if (replay && introStop) introStop();
  if (document.getElementById('tvj-intro') || (!replay && plugin.settings.intro === false)) return;
  const level = motionLevel();
  if (!replay && level === 'still') return;
  // On Windows (and slower cold starts), onload() can finish while Obsidian's loading splash still covers the window,
  // before workspace layout is ready, or while the window is still hidden; wait until layout, splash and visibility clear
  // so the intro never plays behind the splash or expires off-screen.
  const ws = plugin && plugin.app && plugin.app.workspace;
  const layoutPending = !replay && ws && ws.layoutReady === false && typeof ws.onLayoutReady === 'function';
  if (!replay && (layoutPending || introSplashVisible() || introWindowHidden())) {
    if (!plugin.introQueued) {
      plugin.introQueued = true;
      let timer = 0, listening = false;
      const cancel = () => {
        if (timer) { window.clearTimeout(timer); timer = 0; }
        if (listening && document.removeEventListener) { document.removeEventListener('visibilitychange', onVis); listening = false; }
      };
      const onVis = () => { if (!introWindowHidden()) { cancel(); waitReady(0); } };
      const waitReady = (tries) => {
        if (plugin.unloading) { cancel(); plugin.introQueued = false; return; }
        if (introWindowHidden() && typeof document.addEventListener === 'function') {
          if (!listening) { listening = true; document.addEventListener('visibilitychange', onVis); }
          return;
        }
        if (introSplashVisible() && tries < 50) { timer = window.setTimeout(() => waitReady(tries + 1), 120); return; }
        cancel();
        plugin.introQueued = false;
        if (window.requestAnimationFrame) window.requestAnimationFrame(() => playVisionIntro(plugin, opts));
        else playVisionIntro(plugin, opts);
      };
      if (plugin.register) plugin.register(cancel);
      if (layoutPending) ws.onLayoutReady(() => waitReady(0));
      else waitReady(0);
    }
    return;
  }
  const prio = typeof isPriority === 'function' && isPriority(plugin && plugin.settings);
  const plan = introPlan(plugin.settings.introStyle, level === 'still' ? 'light' : level);
  const day = new Date(), locale = LANG === 'vi' ? 'vi-VN' : 'en-US';
  const part = (o) => day.toLocaleDateString(locale, o).replace(/[.,]/g, '').toUpperCase();
  const ctx = {
    dateText: `${part({ weekday: 'short' })} ${part({ day: '2-digit' })} ${part({ month: 'short' })}`,
    weekdayText: part({ weekday: 'long' }),
    counts: (!prio && (plan.style === 'count' || plan.style === 'motion')) ? introCounts(plugin) : null,
  };
  if (prio) {
    const s = (plugin && plugin.settings) || {}, today = isoDay(day);
    const win = typeof sessionPhase === 'function' ? sessionPhase({ endedByHand: s.sessionEnded === today, startedByHand: s.sessionStarted === today, start: s.sessionStart, end: s.sessionEnd }) : null;
    ctx.phaseTag = win ? (win.phase === 'live' ? labSay('LIVE SESSION', 'PHIÊN ĐANG MỞ') : win.phase === 'prepare' ? labSay('PREPARE', 'CHUẨN BỊ') : labSay('SESSION ENDED', 'KẾT PHIÊN')) : labSay('SESSION', 'PHIÊN');
    ctx.accountTag = s.lastAccount ? String(s.lastAccount).toUpperCase() : labSay('PRIORITY DESK', 'BÀN ƯU TIÊN');
    ctx.statusLine = win && win.next
      ? `${countdown(win.next)} · ${win.phase === 'live' ? labSay('CHECK THE GATE', 'KIỂM TRA CỔNG') : labSay('UNTIL OPEN', 'ĐẾN GIỜ MỞ')}`
      : labSay('CHECK THE GATE BEFORE ENTERING', 'KIỂM TRA CỔNG TRƯỚC KHI VÀO LỆNH');
  }
  const root = document.createElement('div');
  root.id = 'tvj-intro';
  root.setAttribute('aria-hidden', 'true');
  root.setAttribute('data-style', prio ? 'priority' : plan.style);
  if (replay) root.setAttribute('data-replay', 'true');
  let view = null;
  try { view = (prio ? introPriority : INTRO_STYLE_MAKERS[plan.style])(root, plan, ctx); } catch (e) { view = null; }
  if (!view) { root.remove(); return; }
  document.body.appendChild(root);
  if (document.querySelectorAll) document.querySelectorAll('.tvj-lab-curtain').forEach((el) => el.remove()); // a screen change already under way
  // the screens below hold their entrances (paused at their first frame) until the intro starts to lift
  document.body.classList.add('tvj-intro-on');
  TVJ_INTRO_LIFT = performance.now() + plan.lift;
  let done = false;
  const timers = [];
  const lift = () => {
    TVJ_INTRO_LIFT = Math.min(TVJ_INTRO_LIFT, performance.now());
    document.body.classList.remove('tvj-intro-on');
    window.dispatchEvent(new Event('tvj-intro-done'));
  };
  const unhook = () => {
    timers.forEach((t) => window.clearTimeout(t));
    document.removeEventListener('keydown', skip, true);
    root.removeEventListener('pointerdown', skip);
  };
  const stop = () => { // replaced by a replay, or the plugin unloads: no lift here (a replay brings its own)
    done = true;
    unhook();
    root.remove();
    document.body.classList.remove('tvj-intro-on');
    if (introStop === stop) introStop = null;
  };
  const leave = (ms) => {
    if (done) return;
    done = true;
    unhook();
    try { performance.mark('vision:intro-end'); } catch (e) { /* no marks */ }
    root.setAttribute('data-out', 'true');
    lift();
    view.exit(ms);
    window.setTimeout(() => { root.remove(); if (introStop === stop) introStop = null; }, ms + 80);
  };
  function skip() { leave(250); }
  introStop = stop;
  root.addEventListener('pointerdown', skip);
  document.addEventListener('keydown', skip, true);
  timers.push(window.setTimeout(() => leave(plan.exit), plan.lift));
  plugin.register(() => { const was = done; stop(); if (!was) lift(); });
}

/** "Intro style": pick one of the four, save it, play it. */
class IntroStyleModal extends FuzzySuggestModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.setPlaceholder(labSay('Intro style', 'Kiểu mở đầu'));
  }
  getItems() { return INTRO_STYLES.slice(); }
  getItemText(s) { return `${s === introStyleOf(this.plugin.settings.introStyle) ? '● ' : ''}${s.toUpperCase()}`; }
  onChooseItem(s) {
    this.plugin.settings.introStyle = s;
    Promise.resolve(this.plugin.saveData(this.plugin.settings)).catch(() => {});
    playVisionIntro(this.plugin, { replay: true });
  }
}
