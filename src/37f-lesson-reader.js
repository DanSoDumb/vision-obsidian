// ---------- Liquid's Study Room: a lesson opens in a reading panel that slides in over the right, not in a side pane ----------
// Same slide-in panel as a trade in the Journal. The note is shown rendered (no editor chrome); "Edit note" opens it in the
// side pane as before. The same lesson clicked again, the cross, or Esc closes it. Drawings and other files open as before.

/** A note's text without its frontmatter. */
function lessonBody(text) {
  return String(text || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '').trim();
}

LessonsView.prototype.openLesson = async function openLesson(file) {
  if (!isLiquid() || !file || file.extension !== 'md' || /\.excalidraw$/i.test(file.basename)) { await this.plugin.openInSide(file); return; }
  if (this.lessonPath === file.path) { this.closeLesson(); return; }
  const root = this.contentEl;
  let anchor = root.querySelector(':scope > .tvj-lq-drawer-anchor.is-reader');
  const fresh = !anchor;
  if (fresh) {
    anchor = createDiv({ cls: 'tvj-lq-drawer-anchor is-reader' });
    root.prepend(anchor);
    if (!this.lessonWatch) {
      this.lessonWatch = true;
      this.registerDomEvent(root, 'keydown', (e) => { if (e.key === 'Escape' && this.lessonPath && !document.querySelector('.modal-container')) { e.stopPropagation(); this.closeLesson(); } });
      if (typeof ResizeObserver !== 'undefined') {
        const watch = new ResizeObserver(() => { const a = root.querySelector(':scope > .tvj-lq-drawer-anchor.is-reader'); if (a) this.sizeLesson(root, a); });
        watch.observe(root);
        this.register(() => watch.disconnect());
      }
    }
  }
  this.lessonPath = file.path;
  this.sizeLesson(root, anchor);
  let drawer = anchor.querySelector('.tvj-lq-drawer');
  if (!drawer) drawer = anchor.createDiv({ cls: 'tvj-lq-drawer tvj-lq-reader', attr: { role: 'dialog', 'aria-label': tx('Lesson'), tabindex: '-1' } });
  drawer.empty();

  const text = lessonBody(await this.app.vault.cachedRead(file));
  const words = (text.match(/\S+/g) || []).length;
  const bar = drawer.createDiv({ cls: 'tvj-lq-drawer-bar' });
  const close = bar.createEl('button', { cls: 'tvj-lq-icon-btn', attr: { 'aria-label': tx('Close') } });
  setIcon(close, 'x');
  close.addEventListener('click', () => this.closeLesson());
  bar.createSpan({ cls: 'tvj-lq-drawer-title', text: tx('Lesson') });
  const mark = vkButton(bar, '', null, { kind: 'quiet' });
  const paint = () => { const m = this.markOf(file); mark.empty(); setIcon(mark.createSpan({ cls: 'vk-btn-icon' }), m.key === 'learned' ? 'check' : 'circle'); mark.createSpan({ cls: 'vk-btn-label', text: tx(m.label) }); mark.setAttribute('aria-label', tx(m.label)); };
  paint();
  mark.addEventListener('click', async () => { const m = this.markOf(file); await this.setMark(file, LESSON_MARKS[(LESSON_MARKS.indexOf(m) + 1) % LESSON_MARKS.length].key); paint(); });
  labArrow(lqButton(bar, 'pencil', 'Edit note', () => this.plugin.openInSide(file), 'tvj-lq-btn-quiet'));

  const body = drawer.createDiv({ cls: 'tvj-lq-drawer-body tvj-lq-reader-body' });
  const head = body.createDiv({ cls: 'tvj-lq-reader-head' });
  head.createDiv({ cls: 'tvj-lq-reader-title', text: this.nameOf(file) });
  const folder = file.parent && file.parent.path !== this.root() ? `${file.parent.name} · ` : '';
  head.createDiv({ cls: 'tvj-lq-reader-meta', text: `${folder}${LANG === 'vi' ? `${words} chữ` : `${words} words`} · ${Math.max(1, Math.round(words / 200))} min` });
  const page = body.createDiv({ cls: 'tvj-lq-reader-page markdown-rendered' });
  try { await MarkdownRenderer.render(this.app, text || tx('This note is empty.'), page, file.path, this); } catch (e) { page.setText(text); }
  // a link to another lesson opens in the same panel
  page.addEventListener('click', (e) => {
    const a = e.target && e.target.closest ? e.target.closest('a.internal-link') : null;
    if (!a) return;
    const dest = this.app.metadataCache.getFirstLinkpathDest(String(a.getAttribute('data-href') || '').split('#')[0], file.path);
    if (dest instanceof TFile && dest.extension === 'md') { e.preventDefault(); e.stopPropagation(); this.lessonPath = null; this.openLesson(dest); }
  });
  if (fresh) window.requestAnimationFrame(() => window.requestAnimationFrame(() => drawer.addClass('is-open')));
  else drawer.addClass('is-open', 'is-still');
};

LessonsView.prototype.closeLesson = function closeLesson() {
  this.lessonPath = null;
  const anchor = this.contentEl.querySelector(':scope > .tvj-lq-drawer-anchor.is-reader');
  if (!anchor) return;
  const drawer = anchor.querySelector('.tvj-lq-drawer');
  if (drawer) drawer.removeClass('is-open');
  const reduced = typeof motionLevel === 'function' && motionLevel() !== 'full';
  window.setTimeout(() => anchor.remove(), reduced ? 0 : 320);
};

LessonsView.prototype.sizeLesson = function sizeLesson(root, anchor) {
  anchor.style.setProperty('--tvj-drawer-h', `${root.clientHeight}px`);
  anchor.style.setProperty('--tvj-drawer-edge', `${-Math.max(0, Math.round((root.clientWidth - anchor.clientWidth) / 2))}px`);
};
