// ---------- Popout windows: Vision's look follows the page into every window ----------
// Vision writes its look (tvj-* classes, data-tvj-* attributes, --tvj-* colours) and loads its fonts on the main
// window's <body> and document only. A page dragged into its own window has its own <body> and its own fonts, so it
// came up unstyled: stats stacked as plain text, the hero's number missing, the big figure loose on the right. These
// copy that state across, and the plugin keeps every open window in step with the main one.

/** Copies Vision's classes, attributes and colours from `source` (the main <body>) onto `target`, writing only what differs. */
function mirrorBodyTo(target, source) {
  source = source || (typeof document !== 'undefined' ? document.body : null);
  if (!target || !source || target === source || !target.classList || !source.classList) return;
  for (const c of [...target.classList]) if (c.startsWith('tvj-') && !source.classList.contains(c)) target.classList.remove(c);
  for (const c of [...source.classList]) if (c.startsWith('tvj-') && !target.classList.contains(c)) target.classList.add(c);
  for (const a of [...target.attributes]) if (a.name.startsWith('data-tvj-') && !source.hasAttribute(a.name)) target.removeAttribute(a.name);
  for (const a of [...source.attributes]) if (a.name.startsWith('data-tvj-') && target.getAttribute(a.name) !== a.value) target.setAttribute(a.name, a.value);
  const want = new Map();
  for (let i = 0; i < source.style.length; i++) { const p = source.style[i]; if (p.startsWith('--tvj-')) want.set(p, source.style.getPropertyValue(p)); }
  for (let i = target.style.length - 1; i >= 0; i--) { const p = target.style[i]; if (p.startsWith('--tvj-') && !want.has(p)) target.style.removeProperty(p); }
  for (const [p, v] of want) if (target.style.getPropertyValue(p) !== v) target.style.setProperty(p, v);
}

/** Adds Vision's loaded fonts (the TJ families) to another window's document. */
function mirrorFontsTo(doc) {
  if (!doc || typeof document === 'undefined' || doc === document || !doc.fonts || !document.fonts) return;
  for (const f of document.fonts) {
    if (!/^"?TJ /.test(f.family) || f.status !== 'loaded' || doc.fonts.has(f)) continue;
    try { doc.fonts.add(f); } catch (e) { /* that window falls back to the next font in the stack */ }
  }
}

/** Keeps every popout window's <body> and fonts in step with the main window for as long as the plugin runs. */
function watchPopouts(plugin) {
  const docs = new Set();
  const sync = () => { for (const d of docs) mirrorBodyTo(d.body); };
  const add = (doc) => {
    if (!doc || doc === document || !doc.body) return;
    docs.add(doc);
    mirrorBodyTo(doc.body);
    mirrorFontsTo(doc);
    if (plugin.loadFonts) plugin.loadFonts().then(() => mirrorFontsTo(doc), () => {});
  };
  const ws = plugin.app.workspace;
  // whatever left a window behind (a reload, Obsidian rewriting its body, a page dragged across): every window a page
  // sits in is brought back in step whenever the layout or the page in front changes
  const all = () => { if (ws.iterateAllLeaves) ws.iterateAllLeaves((leaf) => add(leaf.view && leaf.view.containerEl && leaf.view.containerEl.ownerDocument)); };
  plugin.registerEvent(ws.on('layout-change', all));
  plugin.registerEvent(ws.on('active-leaf-change', all));
  plugin.registerEvent(ws.on('window-open', (win) => add(win && win.doc)));
  plugin.registerEvent(ws.on('window-close', (win) => { if (win && win.doc) docs.delete(win.doc); }));
  // windows restored with the layout are already open when the plugin loads
  ws.onLayoutReady(() => ws.iterateAllLeaves((leaf) => add(leaf.view && leaf.view.containerEl && leaf.view.containerEl.ownerDocument)));
  if (typeof MutationObserver === 'function' && document.body) {
    const mo = new MutationObserver(() => { if (docs.size) sync(); });
    mo.observe(document.body, { attributes: true });
    plugin.register(() => mo.disconnect());
  }
  plugin.register(() => docs.clear());
}
