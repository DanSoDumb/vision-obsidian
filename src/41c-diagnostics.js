// ---------- Diagnostics: what is painted on screen, written to a note (for a phone, where there is no developer console) ----------
// Command "Write screen diagnostics": saves `Vision diagnostics.md` at the vault's top with the body classes, the layers under
// a few points of the screen (colour, picture, opacity) and whether the background picture loads.

async function writeScreenDiagnostics(plugin, notePath) {
  const lines = [];
  const body = document.body;
  lines.push(`# Vision diagnostics`, '', `Time: ${new Date().toISOString()}`, `Window: ${window.innerWidth}×${window.innerHeight}, pixel ratio ${window.devicePixelRatio}`);
  lines.push(`Body classes: \`${body.className}\``, `Look: ${body.getAttribute('data-tvj-look')}, theme setting: ${plugin.settings.theme}`);
  lines.push(`Wallpaper: preset ${plugin.settings.wallpaperPreset || '-'}, dim ${body.style.getPropertyValue('--tvj-wallpaper-dim') || '-'}`);
  const wall = body.style.getPropertyValue('--tvj-wallpaper');
  lines.push(`styles.css build: ${getComputedStyle(body).getPropertyValue('--tvj-build') || '(older than r13)'}`);
  lines.push(`--tvj-wallpaper: \`${wall.slice(0, 120) || '(empty)'}\``, `--tvj-bg: \`${getComputedStyle(body).getPropertyValue('--tvj-bg')}\``);
  const m = /url\("?([^")]+)"?\)/.exec(wall);
  if (m) {
    const res = await new Promise((resolve) => { const img = new Image(); img.onload = () => resolve(`loads, ${img.naturalWidth}×${img.naturalHeight}`); img.onerror = () => resolve('FAILS to load'); img.src = m[1]; window.setTimeout(() => resolve('timed out'), 6000); });
    lines.push(`Background picture: ${res}`);
  }
  // start-up and fluidity: when things happened (ms since the window opened), and what blocked the screen
  try {
    const at = (n) => { const m = performance.getEntriesByName(n)[0]; return m ? `${Math.round(m.startTime)} ms` : '-'; };
    const paint = Object.fromEntries(performance.getEntriesByType('paint').map((p) => [p.name, Math.round(p.startTime)]));
    lines.push('', '## Start-up', `First paint ${paint['first-paint'] || '-'} ms, plugin loaded ${at('vision:onload')}, layout ready ${at('vision:layout-ready')}, first frame after it ${at('vision:first-frame')}, intro ended ${at('vision:intro-end')}`);
    const tasks = plugin.startupTasks || [];
    lines.push(`Long tasks (50 ms or more) in the first seconds: ${tasks.length ? tasks.map(([t, d]) => `${d} ms at ${t}`).join(', ') : 'none seen'}; blocked ${tasks.reduce((a, [, d]) => a + d, 0)} ms in all`);
    const running = document.getAnimations(), looping = running.filter((a) => a.effect && a.effect.getComputedTiming().iterations === Infinity);
    lines.push('', '## Motion now', `${running.length} animations on the page (${looping.length} that loop), ${document.querySelectorAll('canvas').length} canvases, ${document.querySelectorAll('*').length} elements`);
  } catch (e) { lines.push('', `Start-up timing not available: ${e.message}`); }
  const W = window.innerWidth, H = window.innerHeight;
  for (const [label, x, y] of [['centre', W / 2, H / 2], ['upper left', W * 0.15, H * 0.2], ['lower middle', W / 2, H * 0.8]]) {
    lines.push('', `## Layers at ${label}`);
    for (const e of document.elementsFromPoint(x, y).slice(0, 14)) {
      const s = getComputedStyle(e);
      const bits = [`${e.tagName.toLowerCase()}.${String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).split(' ').slice(0, 3).join('.')}`, `bg ${s.backgroundColor}`];
      if (s.backgroundImage !== 'none') bits.push(`image ${s.backgroundImage.slice(0, 50)}`);
      if (s.opacity !== '1') bits.push(`opacity ${s.opacity}`);
      if (s.position !== 'static') bits.push(`${s.position} z${s.zIndex}`);
      lines.push(`- ${bits.join(' · ')}`);
    }
  }
  for (const w of [['.workspace::before', '.workspace', '::before'], ['.workspace::after', '.workspace', '::after']]) {
    const el = document.querySelector(w[1]); if (!el) continue;
    const s = getComputedStyle(el, w[2]);
    lines.push('', `${w[0]}: content ${s.content}, bg ${s.backgroundColor}, image ${s.backgroundImage.slice(0, 50)}, z ${s.zIndex}`);
  }
  // the phone's side drawer, when it is open: where it is and what is painted over it
  for (const d of document.querySelectorAll('.workspace-drawer')) {
    const s = getComputedStyle(d), b = d.getBoundingClientRect();
    lines.push('', `## Drawer ${String(d.className).split(' ').slice(0, 3).join('.')}`, `rect ${Math.round(b.left)},${Math.round(b.top)} ${Math.round(b.width)}×${Math.round(b.height)} · z ${s.zIndex} · pos ${s.position} · transform ${s.transform.slice(0, 40)} · opacity ${s.opacity} · bg ${s.backgroundColor} · visibility ${s.visibility}`);
    const mid = document.elementsFromPoint(b.left + Math.max(10, b.width / 2), 400).slice(0, 10).map((e) => `${e.tagName.toLowerCase()}.${String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).split(' ').slice(0, 2).join('.')}`);
    lines.push(`on top at its middle: ${mid.join(' > ')}`);
    const chain = []; for (let e = d; e && e !== document.body; e = e.parentElement) { const q = getComputedStyle(e); chain.push(`${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]} pos ${q.position} z ${q.zIndex} iso ${q.isolation} tf ${q.transform === 'none' ? '-' : 'yes'} op ${q.opacity}`); }
    lines.push(`ancestors: ${chain.join(' | ')}`);
    const inner = d.firstElementChild;
    if (inner) { const q = getComputedStyle(inner), ib = inner.getBoundingClientRect(); lines.push(`inner ${String(inner.className).split(' ')[0]}: ${Math.round(ib.width)}×${Math.round(ib.height)} · opacity ${q.opacity} · visibility ${q.visibility} · display ${q.display} · transform ${q.transform.slice(0, 30)}`); }
  }
  const path = notePath || 'Vision diagnostics.md';
  const existing = plugin.app.vault.getAbstractFileByPath(path);
  if (existing instanceof TFile) await plugin.app.vault.modify(existing, lines.join('\n'));
  else await plugin.app.vault.create(path, lines.join('\n'));
  notify(tx('Saved "Vision diagnostics" at the top of the vault.'));
}

/** On a phone: when the side drawer starts to open, samples it every 100 ms for three seconds and writes "Vision drawer diagnostics"
 *  by itself (up to three times a session): a stuck drawer can be looked at with no command (the command palette closes the drawer),
 *  and the timeline shows what the drawer and its content look like at each moment of the slide. */
function watchDrawer(plugin) {
  if (!document.body.classList.contains('is-mobile') || typeof ResizeObserver === 'undefined') return;
  let written = 0, running = false;
  const drawers = () => [...document.querySelectorAll('.workspace-drawer')];
  const sample = (t0) => {
    const d = drawers().find((x) => x.getBoundingClientRect().width > 0) || drawers()[0];
    if (!d) return `${Math.round(performance.now() - t0)}ms no drawer`;
    const s = getComputedStyle(d), b = d.getBoundingClientRect();
    const content = d.querySelector('.workspace-leaf-content'), tabs = d.querySelector('.workspace-drawer-active-tab-container');
    const cs = content ? getComputedStyle(content) : null, ts = tabs ? getComputedStyle(tabs) : null;
    const top = document.elementFromPoint(Math.max(5, Math.min(b.width - 5, b.width / 2)), 400);
    return `${String(Math.round(performance.now() - t0)).padStart(4)}ms · w ${Math.round(b.width)} · x ${Math.round(b.left)} · z ${s.zIndex} · tf ${s.transform === 'none' ? '-' : s.transform.slice(0, 26)} · op ${s.opacity} · vis ${s.visibility} · content op ${cs ? cs.opacity : '-'} vis ${cs ? cs.visibility : '-'} anim ${cs ? cs.animationName : '-'} · tabs op ${ts ? ts.opacity : '-'} bg ${ts ? ts.backgroundColor : '-'} · on top: ${top ? `${top.tagName.toLowerCase()}.${String(top.className).split(' ')[0]}` : '-'}`;
  };
  const run = async () => {
    if (running || written >= 3) return;
    running = true; written += 1;
    const t0 = performance.now(), rows = [];
    for (let i = 0; i < 30; i++) { rows.push(sample(t0)); await new Promise((r) => window.setTimeout(r, 100)); }
    const path = 'Vision drawer diagnostics.md';
    await writeScreenDiagnostics(plugin, path);
    const file = plugin.app.vault.getAbstractFileByPath(path);
    if (file instanceof TFile) await plugin.app.vault.modify(file, `# Drawer timeline (every 100 ms, from the first frame it showed)\n\n${rows.map((r) => `- ${r}`).join('\n')}\n\n${await plugin.app.vault.read(file)}`);
    running = false;
  };
  const check = () => { if (drawers().some((d) => d.getBoundingClientRect().width > 0)) run(); };
  const obs = new ResizeObserver(check);
  for (const d of drawers()) obs.observe(d);
  plugin.register(() => obs.disconnect());
}
