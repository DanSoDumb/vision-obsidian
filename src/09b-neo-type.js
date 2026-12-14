// ---------- Neo look: the drawn lettering and the contour art ----------
// Style → Look → Neo. A wide, rounded, single-stroke lowercase alphabet (after the wide lettering on
// grainy spec posters) used for the big screen names and on the Neo cards. It is drawn, not a font: the theme's
// font stays everywhere else. Each glyph is an SVG path on a grid where the baseline is y = 0, the x-height
// y = -10, the ascender y = -16 and the descender y = 6; `w` is the glyph's width. Round caps and joins make it bubbly.

const NEO_GLYPHS = {
  a: { w: 16, d: 'M1,-10H11A5,5 0 0 1 16,-5V0H3A2.5,2.5 0 0 1 3,-5H16' },
  b: { w: 16, d: 'M0,-16V0M5,-10H11A5,5 0 0 1 16,-5A5,5 0 0 1 11,0H0V-5A5,5 0 0 1 5,-10' },
  c: { w: 15, d: 'M15,-10H5A5,5 0 0 0 0,-5A5,5 0 0 0 5,0H15' },
  d: { w: 16, d: 'M16,-16V0M11,-10H5A5,5 0 0 0 0,-5A5,5 0 0 0 5,0H16V-5A5,5 0 0 0 11,-10' },
  e: { w: 16, d: 'M16,0H5A5,5 0 0 1 0,-5A5,5 0 0 1 5,-10H13.5A2.5,2.5 0 0 1 13.5,-5H0' },
  f: { w: 11, d: 'M11,-16H7A4,4 0 0 0 3,-12V0M0,-10H10' },
  g: { w: 16, d: 'M16,-5A5,5 0 0 0 11,-10H5A5,5 0 0 0 0,-5A5,5 0 0 0 5,0H16M16,-10V1A5,5 0 0 1 11,6H1' },
  h: { w: 16, d: 'M0,-16V0M0,-5A5,5 0 0 1 5,-10H11A5,5 0 0 1 16,-5V0' },
  i: { w: 0, d: 'M0,-10V0M0,-14.6V-14.4' },
  j: { w: 7, d: 'M7,-10V1A5,5 0 0 1 2,6H0M7,-14.6V-14.4' },
  k: { w: 13, d: 'M0,-16V0M0,-4H6L13,-10M6,-4L13,0' },
  l: { w: 5, d: 'M0,-16V-3A3,3 0 0 0 3,0H5' },
  m: { w: 22, d: 'M0,0V-5A5,5 0 0 1 5,-10H17A5,5 0 0 1 22,-5V0M11,-10V0' },
  n: { w: 16, d: 'M0,0V-5A5,5 0 0 1 5,-10H11A5,5 0 0 1 16,-5V0' },
  o: { w: 16, d: 'M5,-10H11A5,5 0 0 1 16,-5A5,5 0 0 1 11,0H5A5,5 0 0 1 0,-5A5,5 0 0 1 5,-10Z' },
  p: { w: 16, d: 'M0,6V-5A5,5 0 0 1 5,-10H11A5,5 0 0 1 16,-5A5,5 0 0 1 11,0H0' },
  q: { w: 16, d: 'M16,6V-5A5,5 0 0 0 11,-10H5A5,5 0 0 0 0,-5A5,5 0 0 0 5,0H16' },
  r: { w: 12, d: 'M0,0V-5A5,5 0 0 1 5,-10H12' },
  s: { w: 16, d: 'M16,-10H2.5A2.5,2.5 0 0 0 2.5,-5H13.5A2.5,2.5 0 0 1 13.5,0H0' },
  t: { w: 11, d: 'M3,-15V-4A4,4 0 0 0 7,0H11M0,-10H10' },
  u: { w: 16, d: 'M0,-10V-5A5,5 0 0 0 5,0H16V-10' },
  v: { w: 16, d: 'M0,-10V-7L6,-1.6A2.8,2.8 0 0 0 10,-1.6L16,-7V-10' },
  w: { w: 22, d: 'M0,-10V-5A5,5 0 0 0 5,0H17A5,5 0 0 0 22,-5V-10M11,-10V0' },
  x: { w: 14, d: 'M0,-10L14,0M14,-10L0,0' },
  y: { w: 16, d: 'M0,-10V-5A5,5 0 0 0 5,0H16M16,-10V1A5,5 0 0 1 11,6H0' },
  z: { w: 16, d: 'M0,-10H16L0,0H16' },
  0: { w: 15, d: 'M5,-16H10A5,5 0 0 1 15,-11V-5A5,5 0 0 1 10,0H5A5,5 0 0 1 0,-5V-11A5,5 0 0 1 5,-16Z' },
  1: { w: 6, d: 'M0,-12L6,-16V0' },
  2: { w: 15, d: 'M0,-16H10A5,5 0 0 1 15,-11A5,5 0 0 1 10,-6H5A5,5 0 0 0 0,-1V0H15' },
  3: { w: 15, d: 'M0,-16H11A4,4 0 0 1 11,-8H4M11,-8A4,4 0 0 1 11,0H0' },
  4: { w: 15, d: 'M11,0V-16L0,-5H15' },
  5: { w: 15, d: 'M15,-16H0V-9H10A4.5,4.5 0 0 1 10,0H0' },
  6: { w: 15, d: 'M13,-16H5A5,5 0 0 0 0,-11V-4.5A4.5,4.5 0 0 0 4.5,0H10.5A4.5,4.5 0 0 0 10.5,-9H0' },
  7: { w: 15, d: 'M0,-16H15L5,0' },
  8: { w: 15, d: 'M4,-8A4,4 0 0 1 4,-16H11A4,4 0 0 1 11,-8ZM4.5,-8H10.5A4,4 0 0 1 10.5,0H4.5A4,4 0 0 1 4.5,-8' },
  9: { w: 15, d: 'M15,-7H4.5A4.5,4.5 0 0 1 4.5,-16H10.5A4.5,4.5 0 0 1 15,-11.5V-5A5,5 0 0 1 10,0H2' },
  '-': { w: 8, d: 'M0,-5H8' },
  '+': { w: 10, d: 'M0,-6H10M5,-11V-1' },
  $: { w: 15, d: 'M15,-16H4A4,4 0 0 0 4,-8H11A4,4 0 0 1 11,0H0M7.5,-19V3' },
  ',': { w: 1, d: 'M1,-0.1L-0.6,3' },
  '.': { w: 0, d: 'M0,-0.1V0.1' },
  '/': { w: 9, d: 'M0,2L9,-16' },
};
const NEO_GAP = 4.2;   // between letters
const NEO_SPACE = 9;   // a space
const NEO_STROKE = 2.3;

/** Lays `text` out in the Neo letters: the path of every glyph moved to its place, and the total width (grid units).
 *  Letters the alphabet does not have (accents, symbols) are dropped: their plain letter is used when there is one. */
function neoLayout(text) {
  const parts = [];
  let x = 0;
  for (const raw of String(text || '').toLowerCase()) {
    const ch = raw.normalize('NFD').replace(/[̀-ͯ]/g, '').replace('đ', 'd').replace(/[−–—]/, '-');
    if (ch === ' ' || ch === '_') { x += NEO_SPACE; continue; }
    const g = NEO_GLYPHS[ch];
    if (!g) continue;
    parts.push({ x, d: g.d });
    x += g.w + NEO_GAP;
  }
  return { parts, width: Math.max(0, x - NEO_GAP) };
}

/** The Neo lettering of `text` as an <svg> (for the screens): `cls` on it, sized by CSS through its height. */
function neoWordmark(text, cls = 'tvj-neo-mark') {
  const NS = 'http://www.w3.org/2000/svg';
  const { parts, width } = neoLayout(text);
  const pad = NEO_STROKE;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `${-pad} ${-16 - pad} ${width + pad * 2} ${22 + pad * 2}`);
  svg.setAttribute('class', cls);
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', String(text));
  const g = document.createElementNS(NS, 'g');
  g.setAttribute('fill', 'none');
  g.setAttribute('stroke', 'currentColor');
  g.setAttribute('stroke-width', String(NEO_STROKE));
  g.setAttribute('stroke-linecap', 'round');
  g.setAttribute('stroke-linejoin', 'round');
  for (const p of parts) {
    const path = document.createElementNS(NS, 'path');
    path.setAttribute('d', p.d);
    path.setAttribute('transform', `translate(${p.x} 0)`);
    g.appendChild(path);
  }
  svg.appendChild(g);
  return svg;
}

/** Draws `text` in the Neo letters on a canvas, its baseline at (x, y), `xh` pixels tall at the x-height.
 *  `align` 'left' | 'center' | 'right'; `glow` a colour for a soft neon glow, or ''. Returns the drawn width. */
function neoDrawText(ctx, text, x, y, xh, color, opts = {}) {
  const { parts, width } = neoLayout(text);
  const k = xh / 10;
  const w = width * k;
  const left = opts.align === 'center' ? x - w / 2 : opts.align === 'right' ? x - w : x;
  if (typeof Path2D === 'undefined') return w;
  ctx.save();
  ctx.translate(left, y);
  ctx.scale(k, k);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = opts.stroke || NEO_STROKE;
  ctx.strokeStyle = color;
  if (opts.glow) { ctx.shadowColor = opts.glow; ctx.shadowBlur = (opts.blur || 18); }
  for (const p of parts) {
    ctx.save();
    ctx.translate(p.x, 0);
    ctx.stroke(new Path2D(p.d));
    ctx.restore();
  }
  ctx.restore();
  return w;
}

// The neon accent of the Neo look (Style → Look → Accent). The canvas cards read NEO_ACCENT; the plugin sets it.
const NEO_ACCENTS = [
  ['mint', 'Mint', '#4FF0C8'],
  ['acid', 'Acid', '#C8FF3A'],
  ['red', 'Signal red', '#FF3B30'],
  ['lilac', 'Lilac', '#B4A6FF'],
  ['ice', 'Ice', '#BFE8EE'],
  ['cobalt', 'Cobalt', '#6E6BFF'],
  ['volt', 'Volt yellow', '#EEFF1E'],
];
let NEO_ACCENT = '#4FF0C8';
const neoAccentOf = (key) => (NEO_ACCENTS.find(([k]) => k === key) || NEO_ACCENTS[0])[2];

/** Neo's finishes: Graphite is the dark plate with one neon accent; Volt is a matte light-grey aluminium case with
 *  light-grey keys, volt yellow-green and deep purple accents and purple legends (volt legends on the purple). */
const NEO_SCHEMES = [['graphite', 'Graphite'], ['volt', 'Volt'], ['archive', 'Archive']];
// Archive: industrial black with razor hairlines, square corners, spaced capitals and one acid-lime accent
const NEO_ARCHIVE = '#E2FF00';
// Volt's wilder takes: the matte case, liquid chrome, an alien transmission, and acid poster print
const VOLT_FLAVORS = [['matte', 'Matte'], ['chrome', 'Chrome'], ['alien', 'Alien'], ['acid', 'Acid']];
const voltFlavorOf = (settings) => (VOLT_FLAVORS.some(([v]) => v === settings.voltFlavor) ? settings.voltFlavor : 'matte');
const NEO_VOLT = '#D6F21E', NEO_PURPLE = '#4A1FA0';
/** Graphite's profit / loss: [up, down] on a dark plate and on a light one */
const NEO_GRAPHITE_PNL = { dark: ['#3DF5A0', '#FF5C7A'], light: ['#0B9A62', '#E0284F'] };
let NEO_SCHEME = 'graphite';
/** The flex and gym cards' colours in the finish in use: Graphite's dark plate, or Volt's grey case, purple ink and volt */
function neoCardPalette() {
  if (NEO_SCHEME === 'volt') {
    return {
      volt: true, acc: NEO_VOLT, mark: NEO_PURPLE, groundA: '#D3D4D7', groundB: '#BDBEC2', lines: 'rgba(58,28,140,0.08)',
      plate: { top: 'rgba(228,229,232,0.97)', bottom: 'rgba(206,207,211,0.97)', shadow: 'rgba(46,36,84,0.3)', edge: 'rgba(255,255,255,0.9)', inner: 'rgba(46,36,84,0.08)' },
      ink: '#2A1460', label: '#6B6288', hero: '#2A1460', down: NEO_PURPLE, glow: 'transparent',
      key: '#ECEDEF', keyEdge: 'rgba(46,36,84,0.1)', slot: { groove: 'rgba(46,36,84,0.12)', edge: 'rgba(255,255,255,0.8)', glow: 'transparent' },
      grain: 'rgba(42,20,96,0.11)',
    };
  }
  if (NEO_SCHEME === 'archive') {
    return {
      volt: false, archive: true, acc: NEO_ARCHIVE, mark: NEO_ARCHIVE, groundA: '#0A0A0A', groundB: '#050505', lines: 'rgba(244,244,240,0.05)',
      plate: { top: 'rgba(20,20,20,0.96)', bottom: 'rgba(8,8,8,0.98)' },
      ink: '#F4F4F0', label: '#8A8A84', hero: '#F4F4F0', down: '#FF4A2E', glow: null,
      key: 'rgba(0,0,0,0.5)', keyEdge: 'rgba(244,244,240,0.1)', slot: {}, grain: 'rgba(244,244,240,0.08)',
    };
  }
  const acc = NEO_ACCENT || '#4FF0C8';
  return {
    volt: false, acc, mark: acc, groundA: '#15191c', groundB: '#090b0d', lines: 'rgba(214,236,240,0.07)',
    plate: { top: 'rgba(52,58,64,0.86)', bottom: 'rgba(18,21,24,0.92)' },
    ink: '#DCECEF', label: '#8B999D', hero: '#F2FAFB', down: NEO_GRAPHITE_PNL.dark[1], glow: null,
    key: 'rgba(0,0,0,0.34)', keyEdge: 'rgba(255,255,255,0.07)', slot: {}, grain: 'rgba(214,236,240,0.12)',
  };
}
/** which Look the journal wears: Neo (Keycap was its first try), Liquid (frosted glass) or Classic */
const lookOf = (settings) => BUILD_LOOK || (settings.uiLook === 'neo' || settings.uiLook === 'keycap' ? 'neo' : settings.uiLook === 'liquid' ? 'liquid' : 'classic');
/** Liquid's three-column frame (both sidebars and the middle as rounded glass panes over one colour wash) is on
 *  while the Look is Liquid and the main area shows a journal screen; a note in the middle leaves Obsidian as it is */
const liquidFrameOn = (look, viewType) => look === 'liquid' && typeof viewType === 'string' && viewType.startsWith('truevision-journal-') && viewType !== 'truevision-journal-sidebar' && viewType !== 'truevision-journal-today';
/** Edge reveal: whether the hidden chrome on one side is out. It comes out when the pointer rests (EDGE_DWELL ms) in
 *  that side's `zone` (the faint strip outside the page's outline), so passing by does not open it, and stays while the pointer is within it (`size` px from that edge); `d` is the pointer's distance from the edge. */
const edgeShown = (shown, d, size, zone) => (shown ? d <= size + 12 : d <= zone);
const EDGE_DWELL = 280;
/** true while the Look on <body> is Liquid: a brand-new journal that leaves the old extras (flex cards, Gym,
 *  ranks, Tu, the Lobby) out of its screens; Classic and Neo still have them */
const isLiquid = () => typeof document !== 'undefined' && !!document.body && !!document.body.getAttribute && document.body.getAttribute('data-tvj-look') === 'liquid';
/** the screens in the top bar: Liquid's are LiquidJournal's (Analytics is the dashboard's numbers on their own) */
const navScreens = (liquid) => (liquid
  ? [[VIEW_TYPE, 'Dashboard'], [JOURNAL_VIEW_TYPE, 'Journal'], ['analytics', 'Analytics'], [ACCOUNTS_VIEW_TYPE, 'Accounts'], [LOGIC_VIEW_TYPE, 'Strategy'], [LESSONS_VIEW_TYPE, 'Study'], [TV_VIEW_TYPE, 'TrueVision']]
  : [[LOBBY_VIEW_TYPE, 'Lobby'], [VIEW_TYPE, 'Dashboard'], [ACCOUNTS_VIEW_TYPE, 'Accounts'], [JOURNAL_VIEW_TYPE, 'Journal'], [GYM_VIEW_TYPE, 'Gym'], [LESSONS_VIEW_TYPE, 'Lessons'], [MUSIC_VIEW_TYPE, 'Music'], ['tu', 'Tu'], [TROPHY_VIEW_TYPE, 'Trophies'], [LOGIC_VIEW_TYPE, 'Logic tree'], [TV_VIEW_TYPE, 'TrueVision']]);
/** Vision Priority is laid out for live trading: review-only screens leave the top bar (they stay a command away)
 *  so the bar holds four symmetrical tabs (2 left, 2 right), and the Dashboard becomes the Split Trading Desk. */
const isPriority = (settings) => !!settings && settings.theme === 'liquidVisionPriority';
const PRIORITY_HIDDEN = ['Analytics', 'Study', 'TrueVision', 'Music'];
const priorityScreens = (screens, current) => screens
  .filter(([type, label]) => type === current || !PRIORITY_HIDDEN.includes(label))
  .map(([type, label]) => [type, type === VIEW_TYPE ? 'Session' : label]);
/** Liquid's top bar: the icon before each screen's name (Lucide names) */
const NAV_ICONS = { Dashboard: 'layout-grid', Session: 'activity', Journal: 'book-open', Analytics: 'bar-chart-3', Calendar: 'calendar-days', Accounts: 'wallet', Strategy: 'target', Study: 'landmark', TrueVision: 'scan-eye', Music: 'music' };
const neoSchemeOf = (settings) => ((settings.uiLook === 'neo' || settings.uiLook === 'keycap') && ['volt', 'archive'].includes(settings.neoScheme) ? settings.neoScheme : 'graphite');
/** Archive's colours, written onto <body> like Volt's: the void black, the off-white ink and the acid lime */
const NEO_ARCHIVE_VARS = {
  bg: '#050505', card: '#0D0D0D', border: 'rgba(244, 244, 240, 0.14)', text: '#F4F4F0', muted: '#8A8A84', faint: '#55554F',
  accent: NEO_ARCHIVE, 'on-accent': '#050505', up: NEO_ARCHIVE, down: '#FF4A2E', warn: '#FFB020', blue: '#7AA2FF',
  hover: 'rgba(244, 244, 240, 0.06)', hairline: 'rgba(244, 244, 240, 0.1)',
};
/** Volt's colours, written onto <body> over any custom theme (inline like the theme's own) */
const NEO_VOLT_VARS = {
  bg: '#C9CACE', card: '#DCDDE0', border: 'rgba(42, 20, 96, 0.13)', text: '#2A1460', muted: '#6B6288', faint: '#9B95AE',
  accent: NEO_PURPLE, 'on-accent': NEO_VOLT, up: '#5C7A00', down: NEO_PURPLE, warn: '#B87500', blue: '#3B5BDB',
  hover: 'rgba(42, 20, 96, 0.06)', hairline: 'rgba(42, 20, 96, 0.09)',
};

/** The contour lines: flowing level lines bent around two low hills, like the swirls on the posters.
 *  Returns arrays of [x, y] points in a w × h box; the same seed always gives the same lines. */
function neoContours(w, h, seed = 7, count = 30) {
  let s = seed;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const hills = [0, 1, 2].map(() => ({ x: w * (0.15 + rnd() * 0.7), y: h * (0.2 + rnd() * 0.6), r: Math.min(w, h) * (0.25 + rnd() * 0.25), a: (rnd() - 0.35) * h * 0.5 }));
  const lines = [];
  for (let i = 0; i < count; i++) {
    const base = -h * 0.15 + (i / (count - 1)) * h * 1.3;
    const pts = [];
    for (let x = -40; x <= w + 40; x += Math.max(14, w / 70)) {
      let y = base + Math.sin(x / (w * 0.16) + i * 0.33) * h * 0.035;
      for (const hl of hills) {
        const dx = (x - hl.x) / hl.r, dy = (base - hl.y) / hl.r;
        y += hl.a * Math.exp(-(dx * dx + dy * dy));
      }
      pts.push([Math.round(x), Math.round(y)]);
    }
    lines.push(pts);
  }
  return lines;
}
const neoPathOf = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');

/** The page art of the Neo look as a data: URL (an SVG): fine level lines in `ink`, three of them thick in the accent. */
function neoContourArt(ink, accent, seed = 7) {
  const W = 1600, H = 1000;
  const lines = neoContours(W, H, seed, 34);
  const thin = lines.map((p) => `<path d="${neoPathOf(p)}"/>`).join('');
  const bold = [8, 9, 22].map((i, n) => `<path d="${neoPathOf(lines[i])}" stroke-width="${[22, 7, 14][n]}" stroke-dasharray="${[520, 900, 380][n]} 4000" stroke-dashoffset="${[-300, -800, -1100][n]}" opacity="${[0.5, 0.75, 0.38][n]}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">`
    + `<g fill="none" stroke="${ink}" stroke-width="1.1" stroke-linecap="round">${thin}</g>`
    + `<g fill="none" stroke="${accent}" stroke-linecap="round">${bold}</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** The same art on a canvas (the Neo cards): level lines across the box, then the accent swirls. */
function neoDrawContours(ctx, x, y, w, h, ink, accent, seed = 7) {
  const lines = neoContours(w, h, seed, 30);
  ctx.save();
  ctx.translate(x, y);
  ctx.lineCap = 'round';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.2;
  for (const p of lines) {
    ctx.beginPath();
    p.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
    ctx.stroke();
  }
  if (accent) {
    [[7, 18, 0.55, [420, 4000], -200], [8, 6, 0.8, [700, 4000], -500], [20, 12, 0.4, [300, 4000], -760]].forEach(([i, lw, a, dash, off]) => {
      const p = lines[Math.min(i, lines.length - 1)];
      ctx.globalAlpha = a;
      ctx.strokeStyle = accent;
      ctx.lineWidth = lw;
      ctx.setLineDash(dash);
      ctx.lineDashOffset = off;
      ctx.beginPath();
      p.forEach(([px, py], j) => (j ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
      ctx.stroke();
    });
  }
  ctx.restore();
}

/** A machined plate on a canvas: a rounded slab with a bevelled edge (a screw in each corner only when asked). */
function neoDrawPlate(ctx, x, y, w, h, r, opts = {}) {
  ctx.save();
  const body = ctx.createLinearGradient(x, y, x + w * 0.4, y + h);
  body.addColorStop(0, opts.top || 'rgba(58,64,70,0.92)');
  body.addColorStop(1, opts.bottom || 'rgba(22,25,28,0.94)');
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.shadowColor = opts.shadow || 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 40;
  ctx.shadowOffsetY = 14;
  ctx.fillStyle = body;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = opts.edge || 'rgba(255,255,255,0.14)';
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 6, w - 12, h - 12, Math.max(0, r - 6));
  ctx.strokeStyle = opts.inner || 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (opts.screws) {
    for (const [sx, sy] of [[x + 22, y + 22], [x + w - 22, y + 22], [x + 22, y + h - 22], [x + w - 22, y + h - 22]]) {
      const g = ctx.createRadialGradient(sx - 2, sy - 2, 0, sx, sy, 7);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.6, 'rgba(120,128,136,0.6)');
      g.addColorStop(1, 'rgba(0,0,0,0.6)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, 6, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** A milled slot on a canvas (a recessed rounded channel); with `fill` 0-1 an LED strip lights that much of it. */
function neoDrawSlot(ctx, x, y, w, h, accent, fill = 0, opts = {}) {
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, h / 2);
  ctx.fillStyle = opts.groove || 'rgba(0,0,0,0.42)';
  ctx.fill();
  ctx.strokeStyle = opts.edge || 'rgba(255,255,255,0.1)';
  ctx.lineWidth = 1;
  ctx.stroke();
  if (fill > 0) {
    const lw = Math.max(h, (w - 6) * Math.min(1, fill));
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 3, lw - 0, h - 6, (h - 6) / 2);
    ctx.shadowColor = opts.glow === undefined ? accent : opts.glow;
    ctx.shadowBlur = 16;
    ctx.fillStyle = accent;
    ctx.fill();
  }
  ctx.restore();
}

/** Film grain, the heavy print noise of the posters: a small tile as a data: URL; specks light on dark, dark on light. */
function neoGrainArt(dark) {
  const v = dark ? 1 : 0;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180"><filter id="g">'
    + '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch"/>'
    + `<feColorMatrix values="0 0 0 0 ${v} 0 0 0 0 ${v} 0 0 0 0 ${v} ${dark ? 0.55 : 0.6} 0 0 0 -0.22"/></filter>`
    + '<rect width="180" height="180" filter="url(#g)"/></svg>';
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/** Grain on a canvas: fine specks over the box, the same every time (seeded). */
function neoDrawGrain(ctx, x, y, w, h, color, count = 14000) {
  let s = 99991;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  ctx.save();
  ctx.fillStyle = color;
  for (let i = 0; i < count; i++) {
    ctx.globalAlpha = 0.25 + rnd() * 0.75;
    const z = rnd() < 0.15 ? 2 : 1;
    ctx.fillRect(x + rnd() * w, y + rnd() * h, z, z);
  }
  ctx.restore();
}

/** The halftone dot patterns the Volt charts fill with: volt on grey, purple on grey, and volt on the purple poster card.
 *  One hidden SVG holding the patterns goes into the page once; CSS points at them with fill: url(#…). */
function neoHalftoneDefs() {
  if (typeof document === 'undefined' || !document.getElementById || document.getElementById('tvj-halftone-defs')) return;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('id', 'tvj-halftone-defs');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('style', 'position:absolute;width:0;height:0;overflow:hidden');
  const defs = document.createElementNS(NS, 'defs');
  for (const [id, base, baseOp, dot, r] of [['tvj-ht-volt', NEO_VOLT, 0.55, NEO_VOLT, 1.9], ['tvj-ht-purple', NEO_PURPLE, 0.14, NEO_PURPLE, 1.5], ['tvj-ht-volt-dark', NEO_VOLT, 0.12, NEO_VOLT, 1.4]]) {
    const pat = document.createElementNS(NS, 'pattern');
    for (const [k, v] of [['id', id], ['width', '6'], ['height', '6'], ['patternUnits', 'userSpaceOnUse'], ['patternTransform', 'rotate(30)']]) pat.setAttribute(k, v);
    const rect = document.createElementNS(NS, 'rect');
    for (const [k, v] of [['width', '6'], ['height', '6'], ['fill', base], ['fill-opacity', String(baseOp)]]) rect.setAttribute(k, v);
    const dotEl = document.createElementNS(NS, 'circle');
    for (const [k, v] of [['cx', '3'], ['cy', '3'], ['r', String(r)], ['fill', dot]]) dotEl.setAttribute(k, v);
    pat.appendChild(rect); pat.appendChild(dotEl); defs.appendChild(pat);
  }
  // gradients the Volt flavours paint the lettering with: dark chrome with one crisp mirror band, an alien iridescence
  for (const [id, stops] of [['tvj-chrome', [['0', '#3a3e47'], ['0.47', '#5b606b'], ['0.49', '#e9ecf2'], ['0.53', '#e9ecf2'], ['0.55', '#15171c'], ['1', '#23262d']]], ['tvj-iris', [['0', '#d6f21e'], ['0.35', '#5ef2d0'], ['0.65', '#b98cff'], ['1', '#ff7ad9']]]]) {
    const grad = document.createElementNS(NS, 'linearGradient');
    for (const [k, v] of [['id', id], ['x1', '0'], ['y1', '0'], ['x2', '0'], ['y2', '1']]) grad.setAttribute(k, v);
    for (const [offset, color] of stops) {
      const stop = document.createElementNS(NS, 'stop');
      stop.setAttribute('offset', offset); stop.setAttribute('stop-color', color);
      grad.appendChild(stop);
    }
    defs.appendChild(grad);
  }
  svg.appendChild(defs);
  document.body.appendChild(svg);
}

/** The colours of the journal as it looks right now (Classic with its theme and mode, or the Neo finish and Volt
 *  flavour in use), read off a hidden journal screen, so the picture cards (review card, month card) sit with the
 *  screens they come from. Every colour comes back as plain rgba() a canvas takes. */
function recapLook() {
  const neo = document.body.getAttribute && document.body.getAttribute('data-tvj-look') === 'neo';
  const scheme = neo ? NEO_SCHEME : 'classic';
  const flavor = scheme === 'volt' ? (document.body.getAttribute('data-tvj-volt-flavor') || 'matte') : '';
  const probe = document.body.createDiv ? document.body.createDiv({ cls: 'tvj-dashboard' }) : document.createElement('div');
  if (!probe.parentNode) { probe.className = 'tvj-dashboard'; document.body.appendChild(probe); }
  probe.style.cssText = 'position:fixed;left:-9999px;top:0;width:10px;height:10px;visibility:hidden;pointer-events:none;';
  const swatch = probe.appendChild(document.createElement('i'));
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const read = (v, fallback) => {
    swatch.style.color = '';
    swatch.style.color = `var(${v}, ${fallback})`;
    const css = getComputedStyle(swatch).color;
    pen.clearRect(0, 0, 1, 1); pen.fillStyle = fallback; pen.fillStyle = css; pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return a ? `rgba(${r},${g},${b},${+(a / 255).toFixed(3)})` : fallback;
  };
  const L = {
    scheme, flavor,
    bg: read('--tvj-bg', '#111214'), card: read('--tvj-card', '#191b1f'), line: read('--tvj-hairline', 'rgba(255,255,255,0.1)'),
    text: read('--tvj-text', '#f3f3f4'), muted: read('--tvj-muted', '#8f939b'), faint: read('--tvj-faint', '#5b5f67'),
    up: read('--tvj-up', '#3ecf8e'), down: read('--tvj-down', '#f0616d'), accent: read('--tvj-accent', '#a78bfa'), onAccent: read('--tvj-on-accent', '#ffffff'),
  };
  probe.remove();
  // the finishes paint their own grounds (not a flat --tvj-bg): give each its own, as their screens show it
  const darkOf = (c) => { const h = /^#([0-9a-f]{6})$/i.exec(c); const [r, g, b] = h ? [0, 2, 4].map((i) => parseInt(h[1].slice(i, i + 2), 16)) : (c.match(/[\d.]+/g) || [0, 0, 0]).map(Number); return (0.299 * r + 0.587 * g + 0.114 * b) < 140; };
  if (scheme === 'graphite' && darkOf(L.bg)) Object.assign(L, { bg: '#0c0f11', bg2: '#15191c', card: 'rgba(30,35,39,0.92)' });
  if (scheme === 'archive') Object.assign(L, { bg: '#050505', card: '#0b0b0b', line: 'rgba(244,244,240,0.12)', text: '#f4f4f0', muted: '#8a8a84', accent: NEO_ARCHIVE, onAccent: '#050505', square: true, grid: 'rgba(244,244,240,0.035)' });
  if (scheme === 'volt' && flavor === 'alien') Object.assign(L, { bg: '#07040f', bg2: '#1a0e40', card: 'rgba(34,18,70,0.94)', line: 'rgba(214,242,30,0.3)', text: '#efeaff', muted: '#b9a9ea', faint: '#8a7cc0', accent: NEO_VOLT, onAccent: '#2a1460', up: NEO_VOLT, down: '#ff9bd2', glow: 'rgba(214,242,30,0.16)' });
  else if (scheme === 'volt' && flavor === 'acid') Object.assign(L, { bg: '#d6f21e', bg2: '#e3ff2e', card: '#f6f5ee', line: 'rgba(42,20,96,0.16)', text: '#2a1460', muted: '#5a4f80', faint: '#8d86a8', accent: NEO_PURPLE, onAccent: '#d6f21e', up: NEO_PURPLE, down: '#c2185b', dots: 'rgba(74,31,160,0.22)', hard: '#2a1460' });
  else if (scheme === 'volt') Object.assign(L, { bg: '#d3d4d7', bg2: '#e4e5e8', card: '#eceef0', line: 'rgba(42,20,96,0.1)', text: '#2a1460', muted: '#6b6288', faint: '#9b95ae', accent: NEO_PURPLE, onAccent: '#d6f21e', up: NEO_PURPLE, down: '#c2185b', key: NEO_VOLT });
  if (scheme === 'graphite') Object.assign(L, { accent: NEO_ACCENT || L.accent, glow: studioAlphaOr(NEO_ACCENT || '#4FF0C8', 0.12) });
  // light or dark, for the veil over your own picture and the chart lines
  L.dark = darkOf(L.bg);
  L.neo = neo;
  return L;
}
const studioAlphaOr = (hex, a) => (/^#[0-9a-f]{6}$/i.test(hex) ? `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})` : `rgba(79,240,200,${a})`);
/** Paints a recap card's ground in the look: the finish's gradient, Archive's grid, Acid's dots, a glow from the top. */
function paintRecapGround(ctx, L, W, H) {
  const ground = ctx.createLinearGradient(0, 0, 0, H);
  ground.addColorStop(0, L.bg2 || L.bg); ground.addColorStop(1, L.bg);
  ctx.fillStyle = ground; ctx.fillRect(0, 0, W, H);
  if (L.glow) {
    const g = ctx.createRadialGradient(W * 0.5, -H * 0.1, 0, W * 0.5, -H * 0.1, Math.max(W, H) * 0.7);
    g.addColorStop(0, L.glow); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  if (L.grid) {
    ctx.fillStyle = L.grid;
    for (let x = 0; x < W; x += 48) ctx.fillRect(x, 0, 1, H);
    for (let y = 0; y < H; y += 48) ctx.fillRect(0, y, W, 1);
  }
  if (L.dots) {
    ctx.fillStyle = L.dots;
    for (let y = 4; y < H; y += 9) for (let x = 4; x < W; x += 9) { ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); }
  }
}
