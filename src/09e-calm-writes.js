// ---------- Calm writes: <body> is only touched when a value really changes ----------
// A class, attribute or custom property written with the value it already has still counts as a change to anything watching
// (the money mask, the localiser, the browser's own style recalculation), so the screens that write them on every switch
// of page made the whole window re-check itself. These write only when the value differs.

/** Adds or removes a class on <body> only when it is not already so. */
function bodyClass(name, on) {
  const b = typeof document !== 'undefined' ? document.body : null;
  if (!b || !b.classList) return;
  const want = !!on;
  if (typeof b.classList.contains === 'function' && b.classList.contains(name) === want) return;
  b.classList.toggle(name, want);
}

/** Sets (value) or removes (null / undefined / '') an attribute on <body> only when it differs. */
function bodyAttr(name, value) {
  const b = typeof document !== 'undefined' ? document.body : null;
  if (!b) return;
  const has = typeof b.getAttribute === 'function' ? b.getAttribute(name) : undefined;
  if (value === null || value === undefined || value === '') {
    if (has !== null && has !== undefined && typeof b.removeAttribute === 'function') b.removeAttribute(name);
    return;
  }
  if (String(has) === String(value)) return;
  if (typeof b.setAttribute === 'function') b.setAttribute(name, String(value));
}

/** Sets (value) or clears (falsy) a custom property on <body>'s style only when it differs. */
function bodyVar(name, value) {
  const b = typeof document !== 'undefined' ? document.body : null;
  if (!b || !b.style) return;
  const want = value === null || value === undefined || value === false ? '' : String(value);
  const have = typeof b.style.getPropertyValue === 'function' ? b.style.getPropertyValue(name) : null;
  if (have !== null && String(have).trim() === want.trim()) return; // (a stand-in that cannot be read back is simply written)
  if (want) b.style.setProperty(name, want); else b.style.removeProperty(name);
}

/** A trailing-edge timer per key: runs `fn` once, `wait` ms after the last call with that key. */
const CALM_TIMERS = new Map();
function calmLater(key, wait, fn) {
  window.clearTimeout(CALM_TIMERS.get(key));
  CALM_TIMERS.set(key, window.setTimeout(() => { CALM_TIMERS.delete(key); fn(); }, wait));
}
