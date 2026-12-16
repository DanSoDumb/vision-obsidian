// ---------- Vision: the scroll's own weight. The wheel sets where to go, the page eases there ----------
// tau: how long it takes to catch up (ms). far: how much of the wheel's distance is travelled.
const LAB_SCROLL = { gentle: { tau: 110, far: 1 }, heavy: { tau: 165, far: 1.12 } };
const labScrollFeel = (page) => (page && page.classList.contains('tvj-lq-home') ? 'heavy' : 'gentle');

/** True when something between the pointer and the page can still scroll that way itself (a list, a table). */
function labInnerScrolls(from, page, way) {
  for (let el = from; el && el !== page; el = el.parentElement) {
    if (el.scrollHeight - el.clientHeight < 2 || !/auto|scroll/.test(window.getComputedStyle(el).overflowY)) continue;
    if (way > 0 ? el.scrollTop + el.clientHeight < el.scrollHeight - 1 : el.scrollTop > 0) return true;
  }
  return false;
}

function labGlide(plugin) {
  let run = null; // { page, goal, at, set, time }
  const step = (now) => {
    if (!run) return;
    const { page } = run, feel = LAB_SCROLL[labScrollFeel(page)];
    // moved by something else (a screen added above, a tab click): carry the goal along, or let go
    const moved = page.scrollTop - run.set;
    if (!page.isConnected || !feel.tau) { run = null; return; }
    if (Math.abs(moved) > 2) { run.goal += moved; run.at += moved; }
    const max = page.scrollHeight - page.clientHeight;
    const goal = Math.max(0, Math.min(max, run.goal));
    run.at += (goal - run.at) * (1 - Math.exp(-Math.max(1, now - run.time) / feel.tau));
    run.time = now;
    const done = Math.abs(goal - run.at) < 0.5;
    page.scrollTo({ top: done ? goal : run.at, behavior: 'instant' });
    run.set = page.scrollTop;
    if (done) run = null; else window.requestAnimationFrame(step);
  };
  plugin.registerDomEvent(document, 'wheel', (e) => {
    if (e.defaultPrevented || e.ctrlKey || e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || labStill() || !isLiquid()) return;
    let page = e.target.closest && e.target.closest('.mod-root .view-content.tvj-dashboard');
    while (page && page.parentElement.closest('.view-content.tvj-dashboard')) page = page.parentElement.closest('.view-content.tvj-dashboard');
    const feel = LAB_SCROLL[labScrollFeel(page)];
    if (!feel.tau || !page || labInnerScrolls(e.target, page, Math.sign(e.deltaY))) return;
    e.preventDefault();
    const by = e.deltaY * (e.deltaMode === 1 ? 32 : 1) * feel.far;
    if (run && run.page === page) { run.goal = Math.max(0, Math.min(page.scrollHeight - page.clientHeight, run.goal)) + by; return; }
    run = { page, goal: page.scrollTop + by, at: page.scrollTop, set: page.scrollTop, time: window.performance.now() };
    window.requestAnimationFrame(step);
  }, { passive: false });
  // a hand on the page (scrollbar, a click) or a key takes over at once
  for (const type of ['pointerdown', 'keydown']) plugin.registerDomEvent(document, type, () => { run = null; }, { capture: true });
}

/** The chapters that should arrive as the page reaches them. Dense rows stay grouped; only real sections move. */
function labFlowTargets(root) {
  if (root.classList.contains('tvj-lq-home')) {
    return [...root.children].filter((el) => el.matches('.tvj-vh-hero, .vk-strip, .tvj-lab-days, .tvj-vh-lower, .vk-foot')).map((el) => [el, 'tvj-flow-section']);
  }
  if (root.classList.contains('tvj-lq-journal')) {
    return [...root.querySelectorAll('.tvj-lq-list > .tvj-lq-day, .tvj-lq-list > .tvj-lq-cards, .tvj-lq-list > .tvj-lq-rows')].map((el) => [el, el.matches('.tvj-lq-day') ? 'tvj-flow-marker' : 'tvj-flow-group']);
  }
  if (root.classList.contains('tvj-lq-page')) {
    const analytics = [...root.querySelectorAll(':scope > .tvj-lq-an-section')];
    if (analytics.length) return analytics.map((el) => [el, 'tvj-flow-section']);
    return [...root.children]
      .filter((el) => !el.matches('.tvj-head, .tvj-lq-pagehead, .tvj-lq-an-tabs'))
      .flatMap((el) => el.matches('.vk-grid, .tvj-lq-acc-grid, .tvj-lq-home-grid') ? [...el.children] : [el])
      .map((el) => [el, el.matches('.vk-card, .tvj-lq-home-card') ? 'tvj-flow-group' : 'tvj-flow-section']);
  }
  if (root.classList.contains('tvj-lq-room')) {
    const desk = root.querySelector(':scope > .tvj-lq-room-body > .tvj-lq-room-desk');
    return desk ? [...desk.children].map((el) => [el, 'tvj-flow-group']) : [];
  }
  return [];
}

/** Reveal meaningful blocks as they approach the viewport, once per render. Still/reduced motion keeps them visible. */
function labFlow(view, root) {
  if (view.__visionFlow) view.__visionFlow.disconnect();
  view.__visionFlow = null;
  if (!root || !root.isConnected || !root.matches('.tvj-dashboard') || !isLiquid() || labStill() || typeof IntersectionObserver !== 'function' || typeof MutationObserver !== 'function') return;
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) if (entry.isIntersecting) {
      entry.target.classList.add('tvj-flow-in');
      io.unobserve(entry.target);
    }
  }, { root, rootMargin: '0px 0px -8% 0px', threshold: 0.01 });
  const observed = new WeakSet();
  const scan = () => {
    let order = 0;
    for (const [el, kind] of labFlowTargets(root)) {
      const index = order++;
      if (observed.has(el) || !el.isConnected) continue;
      observed.add(el);
      const box = el.getBoundingClientRect(), page = root.getBoundingClientRect(), onScreen = box.bottom > page.top && box.top < page.bottom;
      // under the curtain, what is already on screen is simply there: the curtain is its entrance, and fading
      // blurred tiles in behind it dropped frames (most on Analytics)
      if (onScreen && labCurtainOn) continue;
      el.style.setProperty('--tvj-flow-delay', `${(index % 4) * 28}ms`);
      el.classList.add('tvj-flow-target', kind);
      if (onScreen) el.classList.add('tvj-flow-in');
      else io.observe(el);
    }
  };
  const watch = new MutationObserver(scan);
  watch.observe(root, { childList: true, subtree: true });
  const onFocus = (event) => {
    const target = event.target.closest && event.target.closest('.tvj-flow-target');
    if (target) { target.classList.add('tvj-flow-in'); io.unobserve(target); }
  };
  root.addEventListener('focusin', onFocus);
  const state = view.__visionFlow = { disconnect() { watch.disconnect(); io.disconnect(); root.removeEventListener('focusin', onFocus); } };
  if (!view.__visionFlowCleanup) {
    view.__visionFlowCleanup = true;
    view.register(() => { if (view.__visionFlow) view.__visionFlow.disconnect(); view.__visionFlow = null; });
  }
  scan();
}
