
// ---------- the True Journal mark for the Liquid look ----------
//
// An original, abstract mark: two drops of liquid pulling into one, a large one low and a small one rising off it,
// with a glossy light on each. No letters. It takes the look's accent, so it sits right on every theme.

/** The liquid mark, as an <svg> `size` pixels square. */
function liquidLogo(size = 22) {
  const NS = 'http://www.w3.org/2000/svg';
  const el = (tag, attrs, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  };
  const id = `tvj-lq-logo-${Math.random().toString(36).slice(2, 8)}`;
  const svg = el('svg', { viewBox: '0 0 32 32', width: size, height: size, class: 'tvj-lq-logo', 'aria-hidden': 'true' });
  const defs = el('defs', {}, svg);
  const fill = el('linearGradient', { id: `${id}-g`, x1: '0.15', y1: '0', x2: '0.7', y2: '1' }, defs);
  el('stop', { offset: '0', 'stop-color': 'var(--tvj-text, #f5f5f7)' }, fill);
  el('stop', { offset: '0.55', 'stop-color': 'var(--tvj-accent, #8e8e93)' }, fill);
  el('stop', { offset: '1', 'stop-color': 'var(--tvj-accent, #8e8e93)', 'stop-opacity': '0.55' }, fill);
  // the "goo": blur the drops together, then sharpen the alpha so they meet in one smooth neck
  const goo = el('filter', { id: `${id}-f`, x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
  el('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: '1.7', result: 'b' }, goo);
  el('feColorMatrix', { in: 'b', mode: 'matrix', values: '1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 20 -9', result: 'm' }, goo);
  const body = el('g', { filter: `url(#${id}-f)`, fill: `url(#${id}-g)` }, svg);
  el('circle', { cx: '12.5', cy: '19', r: '9.5' }, body);
  el('circle', { cx: '19.5', cy: '12.5', r: '3.6' }, body);
  el('circle', { cx: '24', cy: '7.5', r: '5' }, body);
  // the light: a sheen on the large drop and a glint on the small one
  el('ellipse', { cx: '9.6', cy: '15', rx: '4', ry: '2.3', transform: 'rotate(-32 9.6 15)', fill: '#ffffff', opacity: '0.42' }, svg);
  el('circle', { cx: '22.6', cy: '6', r: '1.3', fill: '#ffffff', opacity: '0.55' }, svg);
  return svg;
}
