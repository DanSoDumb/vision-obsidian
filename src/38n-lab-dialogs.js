// ---------- Vision: dialogs, confirms, toasts and menus ----------
// A dialog rises from the button you pressed and sinks back to it; a redraw moves only the content; confirms are
// a small Vision dialog (labAsk) instead of the browser's. Vision/Liquid with full motion only; elsewhere today's behaviour.
// Wraps ThemedModal.open/redraw (19), fadeOutDialog (19), stepIn (19) and VisionPalette.open (38f). Toasts and menus are CSS.

/** Where a dialog starts from: `from` is the pressed point, `box` the dialog's rect. The origin sits inside the dialog; the
 *  dialog moves 30% of the way toward the point (at most 160px), so it is only a lean, never a fly-in. */
function labPull(from, box) {
  const cap = (v) => Math.max(-160, Math.min(160, v * 0.3));
  const inside = (v, size) => Math.max(0, Math.min(size, v));
  return {
    ox: inside(from.x - box.left, box.width), oy: inside(from.y - box.top, box.height),
    dx: cap(from.x - (box.left + box.width / 2)), dy: cap(from.y - (box.top + box.height / 2)),
  };
}

/** The middle of the button pressed in the last 1.5 s (TVJ_PRESS), or null (a key, or a button that is gone). */
function labPressed() {
  const p = typeof TVJ_PRESS !== 'undefined' ? TVJ_PRESS : null;
  if (!p || Date.now() - p.at > 1500 || !p.el || !p.el.isConnected || !p.el.getBoundingClientRect) return null;
  const r = p.el.getBoundingClientRect();
  return r.width || r.height ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}

/** The backdrop fades first (.2s), then `panel` follows from a small step toward `from` (or today's 16px rise, with no press). */
function labEnter(panel, bg, from) {
  if (!labMotion() || !panel || !panel.animate || labDrilling) return; // a drill-in grows the dialog out of what was pressed instead
  if (bg && bg.animate) {
    const fade = bg.animate({ opacity: [0, 1] }, { duration: 200, easing: 'linear', fill: 'both' });
    window.setTimeout(() => fade.cancel(), 560); // the sheet's own CSS fade has finished by then
  }
  let dx = 0, dy = 16, scale = 0.985;
  if (from) {
    const box = panel.getBoundingClientRect();
    if (box.width) { const p = labPull(from, box); dx = p.dx; dy = p.dy; scale = 0.94; panel.style.transformOrigin = `${p.ox}px ${p.oy}px`; }
  }
  panel.animate({ opacity: [0, 1], transform: [`translate(${dx}px, ${dy}px) scale(${scale})`, 'none'] }, { duration: 420, delay: 80, easing: labOut, fill: 'backwards' });
  window.setTimeout(() => { if (from) panel.style.transformOrigin = ''; }, 560);
}

// ----- ThemedModal: rise from the opener, redraw only the content -----
const labModalOpen = ThemedModal.prototype.open;
ThemedModal.prototype.open = function () {
  labModalOpen.call(this);
  if (!labMotion() || !this.modalEl || !this.containerEl) return;
  this._labFrom = labPressed();
  labEnter(this.modalEl, this.containerEl.querySelector('.modal-bg'), this._labFrom);
};

/** The dialog's leaving copy (19 fadeOutDialog) sinks back toward the opener first, then its dim fades .08s later. */
const labFadeOut = fadeOutDialog;
fadeOutDialog = function (modal) {
  const doc = modal.containerEl && modal.containerEl.ownerDocument;
  const before = doc && doc.body.lastElementChild;
  labFadeOut(modal);
  const ghost = doc && doc.body.lastElementChild;
  if (!labMotion() || !ghost || ghost === before || !ghost.classList.contains('tvj-ghost')) return;
  const panel = ghost.querySelector('.modal');
  if (!panel || !panel.animate) return;
  let to = 'translateY(12px) scale(0.985)';
  if (modal._labFrom) {
    const p = labPull(modal._labFrom, panel.getBoundingClientRect());
    panel.style.transformOrigin = `${p.ox}px ${p.oy}px`;
    to = `translate(${p.dx}px, ${p.dy}px) scale(0.94)`;
  }
  panel.animate({ opacity: [1, 0], transform: ['none', to] }, { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
  ghost.animate({ backgroundColor: ['rgba(6, 8, 12, 0.5)', 'rgba(6, 8, 12, 0)'] }, { duration: 200, delay: 80, easing: 'linear', fill: 'both' });
};

const LAB_TITLES = '.tvj-tf-head > h2, .modal-content > h2:first-child, .modal-title, .vk-modal-title';
const labRedraw = ThemedModal.prototype.redraw;
/** A redraw moves only the content: the title swaps in a mask, the rest rises 8px. No snapshot cross-fade. */
ThemedModal.prototype.redraw = function (draw) {
  if (!labMotion() || !this.modalEl || !this.modalEl.isConnected) return labRedraw.call(this, draw);
  const was = this.modalEl.querySelector(LAB_TITLES), snap = was ? labSnap(was) : null, oldText = was ? was.textContent : '';
  const out = labRedraw.call(this, () => { this._labStep = true; try { draw(); } finally { this._labStep = false; } });
  const now = this.modalEl.querySelector(LAB_TITLES);
  if (now && now !== was && snap && now.textContent !== oldText && now.textContent.trim()) labSwap(now, snap);
  const keep = now ? [...this.contentEl.children].find((c) => c.contains(now)) : null;
  for (const c of this.contentEl.children) if (c !== keep && c.animate) c.animate({ opacity: [0, 1], transform: ['translateY(8px)', 'none'] }, { duration: 320, easing: labOut, fill: 'backwards' });
  return out;
};
const labStepIn = stepIn;
stepIn = function (modal) { if (modal && modal._labStep && labMotion()) return; labStepIn(modal); }; // a redraw already rose

// ----- the command palette: the same backdrop and rise -----
const labPaletteOpen = VisionPalette.prototype.open;
VisionPalette.prototype.open = function () {
  labPaletteOpen.call(this);
  if (labMotion() && this.modalEl && this.containerEl) labEnter(this.modalEl, this.containerEl.querySelector('.modal-bg'), labPressed());
};

// ----- confirms -----
/** A small Vision confirm in place of window.confirm: resolves true on the action, false on Keep, Escape or a tap outside.
 *  `Keep` has the focus, so Enter keeps. Outside Vision it is window.confirm. */
function labAsk(message, opts = {}) {
  const text = tx(message);
  if (!isLiquid() || typeof document === 'undefined' || !document.body) return Promise.resolve(window.confirm(text));
  return new Promise((resolve) => {
    const back = document.activeElement, from = labPressed();
    const layer = document.body.createDiv({ cls: 'tvj-lab-ask', attr: { role: 'alertdialog', 'aria-modal': 'true', 'aria-label': text } });
    const bg = layer.createDiv({ cls: 'tvj-lab-ask-bg' });
    const box = layer.createDiv({ cls: 'tvj-lab-ask-box' });
    box.createDiv({ cls: 'tvj-lab-ask-text', text });
    const keys = box.createDiv({ cls: 'tvj-lab-ask-keys' });
    const no = keys.createEl('button', { cls: 'tvj-lab-ask-no', text: opts.no || labSay('Keep', 'Giữ lại') });
    const yes = keys.createEl('button', { cls: 'tvj-lab-ask-yes', text: opts.yes || labSay('Yes', 'Có') });
    let done = false;
    const end = (ok) => {
      if (done) return;
      done = true;
      window.removeEventListener('keydown', onKey, true);
      resolve(ok);
      layer.addClass('is-leaving');
      if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
      if (!labMotion() || !box.animate) { layer.remove(); return; }
      box.animate({ opacity: [1, 0], transform: ['none', 'translateY(8px) scale(0.97)'] }, { duration: 160, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
      bg.animate({ opacity: [1, 0] }, { duration: 160, delay: 60, easing: 'linear', fill: 'forwards' });
      window.setTimeout(() => layer.remove(), 240);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(false); }
      else if (e.key === 'Enter') e.stopPropagation(); // the focused button answers; nothing under the dialog does
      else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === no ? yes : no).focus(); }
    };
    window.addEventListener('keydown', onKey, true);
    no.addEventListener('click', () => end(false));
    yes.addEventListener('click', () => end(true));
    bg.addEventListener('click', () => end(false));
    labEnter(box, bg, from);
    no.focus({ preventScroll: true });
  });
}

// ----- toasts: they slide up and fade out before Obsidian takes them away (the look and the entrance are CSS) -----
const labNoticeHide = Notice.prototype.hide;
Notice.prototype.hide = function () {
  const el = this.containerEl || this.noticeEl;
  if (!labMotion() || this._labLeaving || !el || !el.animate || !el.isConnected) return labNoticeHide.call(this);
  this._labLeaving = true;
  el.animate({ opacity: [1, 0], transform: ['none', 'translateY(-12px)'] }, { duration: 200, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' });
  window.setTimeout(() => labNoticeHide.call(this), 200);
};
