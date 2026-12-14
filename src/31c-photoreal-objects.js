// ---------- the drawn certificates' objects in three dimensions, lit like a photograph ----------
// Canvas only, no pictures. Light is built up the way a render is: a soft contact shadow and a reflection on the
// floor, what sits behind a glass seen through it (bent, tinted and a little blurred), bright fresnel edges,
// highlights from soft boxes that bloom, spun and brushed metal, and grain over it all.

/** g.filter's blur works in the bitmap's own pixels: `b` canvas units of blur at whatever size the canvas is drawn. */
function blurPx(g, b) {
  const m = g.getTransform && g.getTransform(), k = m ? Math.abs(m.a) : 1;
  return `blur(${Math.max(0, b * k).toFixed(2)}px)`;
}
function tracePath(g, pts) {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
}
/** A copy of what is already drawn under (x, y, w, h), in the bitmap's own pixels; null where it cannot be read. */
function grabUnder(g, x, y, w, h) {
  const m = g.getTransform && g.getTransform();
  if (!m || !g.canvas || !g.canvas.ownerDocument) return null;
  const c = g.canvas.ownerDocument.createElement('canvas');
  const sx = x * m.a + m.e, sy = y * m.d + m.f;
  c.width = Math.max(1, Math.round(w * m.a));
  c.height = Math.max(1, Math.round(h * m.d));
  c.getContext('2d').drawImage(g.canvas, sx, sy, c.width, c.height, 0, 0, c.width, c.height);
  return c;
}
/** Glass over `pts`: what is behind (x, y, w, h) seen through it, magnified by `zoom` and moved by `shift` (bent
 *  light), blurred a touch, then tinted with `tint` (multiplied, as coloured glass does). */
function seeThrough(g, pts, [x, y, w, h], { zoom = 1.08, shift = [0, 0], blur = 1.5, tint = null, tintAlpha = 1, flip = false } = {}) {
  const under = grabUnder(g, x, y, w, h);
  g.save();
  tracePath(g, pts);
  g.clip();
  if (under) {
    g.save();
    g.filter = blurPx(g, blur);
    const zw = w * zoom, zh = h * zoom;
    if (flip) { g.translate(x + w / 2, y + h / 2); g.scale(-1, 1); g.translate(-(x + w / 2), -(y + h / 2)); }
    g.drawImage(under, x - (zw - w) / 2 + shift[0], y - (zh - h) / 2 + shift[1], zw, zh);
    g.restore();
  }
  if (tint) {
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha = tintAlpha;
    g.fillStyle = tint;
    g.fillRect(x - 10, y - 10, w + 20, h + 20);
  }
  g.restore();
}
/** A soft shadow where a thing meets the floor. */
function contactShadow(g, cx, cy, rx, ry, a, blur) {
  g.save();
  g.filter = blurPx(g, blur);
  g.fillStyle = `rgba(0,0,0,${a})`;
  g.beginPath();
  g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}
/** Light added on top: `draw()` traces shapes, which are filled (and stroked) blurred in `color`. */
function bloom(g, draw, color, blur, a = 1, width = 2) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.filter = blurPx(g, blur);
  g.globalAlpha = a;
  g.fillStyle = color;
  g.strokeStyle = color;
  g.lineWidth = width;
  draw();
  g.restore();
}
/** A highlight from a soft box: a bright band across the shape `pts`, from (x0, y0) to (x1, y1), blurred. */
function softBox(g, pts, x0, y0, x1, y1, a = 0.6, blur = 6) {
  g.save();
  tracePath(g, pts);
  g.clip();
  g.filter = blurPx(g, blur);
  g.globalCompositeOperation = 'screen';
  g.strokeStyle = `rgba(255,255,255,${a})`;
  g.lineWidth = 14;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  g.restore();
}
/** Film grain over a rectangle. */
function grain(g, x, y, w, h, amount, seed = 3, size = 1.6) {
  const rnd = seeded(seed), n = Math.round((w * h) / 70);
  g.save();
  for (let i = 0; i < n; i++) {
    const v = rnd() > 0.5 ? 255 : 0;
    g.fillStyle = `rgba(${v},${v},${v},${(rnd() * amount).toFixed(3)})`;
    g.fillRect(x + rnd() * w, y + rnd() * h, size, size);
  }
  g.restore();
}
/** A gradient of metal under studio light: bands of light and dark across (x0, y0) → (x1, y1). */
function metal(g, x0, y0, x1, y1, stops) {
  const k = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach(([c, at]) => k.addColorStop(at, c));
  return k;
}
const CHROME = [['#5E646C', 0], ['#F4F6F8', 0.16], ['#A9B0B8', 0.3], ['#2E3238', 0.46], ['#DDE1E5', 0.62], ['#FFFFFF', 0.72], ['#8A9098', 0.86], ['#C8CDD2', 1]];
const GOLD = [['#6B4A14', 0], ['#F6E3A2', 0.18], ['#B98A2F', 0.36], ['#FFF4C9', 0.52], ['#A47423', 0.7], ['#E9C877', 0.86], ['#7A561B', 1]];
/** Spun metal: a conic sheen around (cx, cy) with fine rings, the look of a turned and polished disc. */
function spunMetal(g, cx, cy, r0, r1, tone = 'silver', seed = 11) {
  const stops = tone === 'gold'
    ? ['#7A5A1E', '#F7E7B0', '#A97E2C', '#FFF3CC', '#8C6420', '#E6C46F', '#7A5A1E']
    : ['#6C737B', '#F7F8FA', '#8C939B', '#E2E5E8', '#565C64', '#FDFDFE', '#6C737B'];
  const k = g.createConicGradient ? g.createConicGradient(-0.6, cx, cy) : g.createLinearGradient(cx - r1, cy - r1, cx + r1, cy + r1);
  stops.forEach((c, i) => k.addColorStop(i / (stops.length - 1), c));
  g.save();
  g.beginPath(); g.arc(cx, cy, r1, 0, Math.PI * 2); if (r0) g.arc(cx, cy, r0, 0, Math.PI * 2, true);
  g.fillStyle = k;
  g.fill('evenodd');
  g.clip('evenodd');
  const rnd = seeded(seed);
  g.lineWidth = 0.8;
  for (let r = r0 + 0.6; r < r1; r += 1.3) {
    g.strokeStyle = rnd() > 0.5 ? `rgba(255,255,255,${rnd() * 0.12})` : `rgba(0,0,0,${rnd() * 0.12})`;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
}
/** A twinkle where light hits a corner. */
function glint(g, x, y, r, a = 0.9) {
  g.save();
  g.globalCompositeOperation = 'lighter';
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, `rgba(255,255,255,${a})`);
  s.addColorStop(0.25, `rgba(255,255,255,${a * 0.35})`);
  s.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = s;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.strokeStyle = `rgba(255,255,255,${a * 0.6})`;
  g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(x - r * 1.4, y); g.lineTo(x + r * 1.4, y); g.moveTo(x, y - r); g.lineTo(x, y + r); g.stroke();
  g.restore();
}

/** The True Capital award: a blue crystal cut on a slant on a brushed steel block, seen a little from the left (its
 *  front and right faces both show), on a pale studio floor that reflects it. (x, y): the front face's top-left;
 *  w: its width; d: the depth. */
function drawCrystalAward(g, x, y, w, d, blue) {
  const cut = 110, glassBottom = y + 420, foot = glassBottom + 310, rise = d * 0.45;
  const front = [[x, y + cut], [x + w, y], [x + w, glassBottom], [x, glassBottom]];
  const side = [[x + w, y], [x + w + d, y - rise], [x + w + d, glassBottom - rise], [x + w, glassBottom]];
  const top = [[x, y + cut], [x + w, y], [x + w + d, y - rise], [x + d, y + cut - rise]];
  const baseFront = [[x, glassBottom], [x + w, glassBottom], [x + w, foot], [x, foot]];
  const baseSide = [[x + w, glassBottom], [x + w + d, glassBottom - rise], [x + w + d, foot - rise], [x + w, foot]];
  const baseTop = [[x, glassBottom], [x + w, glassBottom], [x + w + d, glassBottom - rise], [x + d, glassBottom - rise]];
  const box = [x - 40, y - rise - 20, w + d + 80, foot - y + rise + 40];
  const paint = (mirror) => {
    // the steel block: brushed across, the front lit by two soft boxes, the side in shade
    poly(g, baseFront, metal(g, x, 0, x + w, 0, [['#7D8590', 0], ['#E9EDF1', 0.18], ['#AEB5BE', 0.4], ['#F7F9FB', 0.62], ['#8F97A2', 0.85], ['#6E7680', 1]]));
    poly(g, baseSide, metal(g, x + w, 0, x + w + d, 0, [['#5D646E', 0], ['#8D949D', 0.6], ['#A9B0B8', 1]]));
    poly(g, baseTop, 'rgba(235,240,246,0.9)');
    g.save();
    tracePath(g, baseFront); g.clip();
    const rnd = seeded(41);
    for (let yy = glassBottom; yy < foot; yy += 1.4) { g.fillStyle = rnd() > 0.5 ? `rgba(255,255,255,${rnd() * 0.16})` : `rgba(40,45,55,${rnd() * 0.1})`; g.fillRect(x, yy, w, 0.8); }
    // the monogram engraved: a dark cut with a lit lower lip
    drawMonogram(g, x + w / 2 + 1.5, foot - 93.5, 64, 'rgba(255,255,255,0.55)', 'rgba(255,255,255,0.55)');
    drawMonogram(g, x + w / 2, foot - 95, 64, 'rgba(70,78,90,0.75)', 'rgba(70,78,90,0.75)');
    const ao = g.createLinearGradient(0, glassBottom, 0, glassBottom + 40);
    ao.addColorStop(0, 'rgba(20,40,120,0.35)');
    ao.addColorStop(1, 'rgba(20,40,120,0)');
    g.fillStyle = ao;
    g.fillRect(x, glassBottom, w, 40);
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.85)';
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(x, glassBottom + 1); g.lineTo(x + w, glassBottom + 1); g.lineTo(x + w + d, glassBottom - rise + 1); g.stroke();
    // the crystal: the studio behind it bent and stained blue, deeper where the glass is thick
    if (!mirror) {
      seeThrough(g, front, box, { zoom: 1.35, shift: [30, -10], blur: 3, flip: true, tint: metal(g, x, y, x + w * 0.4, glassBottom, [['#7FA8FF', 0], [blue, 0.5], ['#0A1E8C', 1]]) });
      seeThrough(g, side, box, { zoom: 1.6, shift: [-40, 0], blur: 4, tint: metal(g, x + w, 0, x + w + d, 0, [['#0B1E86', 0], ['#2C55E6', 1]]) });
    } else {
      poly(g, front, metal(g, x, y, x + w, glassBottom, [['#5C8CFF', 0], [blue, 0.5], ['#0A1A8A', 1]]));
      poly(g, side, '#14309E');
    }
    poly(g, top, metal(g, x, y + cut, x + w + d, y - rise, [['#C6DAFF', 0], ['#7EA6FF', 0.6], ['#A9C4FF', 1]]));
    // inside: light pooling at the bottom, a reflected plane, the cut catching a soft box
    g.save();
    tracePath(g, front); g.clip();
    const pool = g.createLinearGradient(0, glassBottom - 160, 0, glassBottom);
    pool.addColorStop(0, 'rgba(140,190,255,0)');
    pool.addColorStop(1, 'rgba(170,215,255,0.55)');
    g.fillStyle = pool;
    g.fillRect(x, glassBottom - 160, w, 160);
    poly(g, [[x + w * 0.55, y + 40], [x + w * 0.75, y + 20], [x + w * 0.35, glassBottom], [x + w * 0.12, glassBottom]], 'rgba(255,255,255,0.08)');
    g.restore();
    softBox(g, front, x + 24, y + cut + 30, x + 24, glassBottom - 30, 0.7, 7);
    softBox(g, front, x + w - 16, y + 40, x + w - 16, glassBottom - 60, 0.35, 5);
    softBox(g, side, x + w + d * 0.35, y - rise + 30, x + w + d * 0.35, glassBottom - rise - 40, 0.3, 6);
    // the edges where the glass is cut: thin, bright, blooming a little
    const edges = () => { g.beginPath(); g.moveTo(x, y + cut); g.lineTo(x + w, y); g.lineTo(x + w + d, y - rise); g.moveTo(x + w, y); g.lineTo(x + w, glassBottom); g.moveTo(x, y + cut); g.lineTo(x, glassBottom); g.stroke(); };
    g.strokeStyle = 'rgba(235,244,255,0.95)';
    g.lineWidth = 1.6;
    edges();
    if (!mirror) bloom(g, edges, 'rgba(160,200,255,0.9)', 5, 0.7, 4);
  };
  // the floor: the reflection fading out, the shadow under the block, the blue light the crystal throws
  g.save();
  g.translate(0, foot * 2);
  g.scale(1, -1);
  g.globalAlpha = 0.22;
  g.filter = blurPx(g, 2.5);
  paint(true);
  g.restore();
  const fade = g.createLinearGradient(0, foot, 0, foot + 230);
  fade.addColorStop(0, 'rgba(222,228,238,0.25)');
  fade.addColorStop(1, 'rgba(218,224,235,1)');
  g.fillStyle = fade;
  g.fillRect(0, foot, CERT_W, 240);
  contactShadow(g, x + w / 2 + d / 2, foot - rise / 2 + 4, (w + d) * 0.62, 16, 0.4, 10);
  contactShadow(g, x + w / 2 + d / 2, foot, (w + d) * 1.1, 46, 0.12, 30);
  g.save();
  g.filter = blurPx(g, 26);
  g.globalAlpha = 0.35;
  g.fillStyle = blue;
  g.beginPath(); g.ellipse(x + w + d + 70, foot + 14, 110, 24, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  paint(false);
  glint(g, x + w, y, 26, 0.9);
  glint(g, x + w + d, y - rise, 14, 0.6);
}

/** The True Capital Verified plaque: a thick sheet of glass turned a little to the right, a chart glowing inside it,
 *  set in a glass base, on a dark floor that reflects it. (x, y): the plaque's front top-left; w, h: its size. */
function drawGlassPlaque(g, x, y, w, h) {
  // one projection for everything: the front faces you, depth runs up and to the right along (dx, dy)
  const dx = 0.55, dy = -0.3, t = 40;
  const back = (px, py, d) => [px + d * dx, py + d * dy];
  const front = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const edge = [[x + w, y], back(x + w, y, t), back(x + w, y + h, t), [x + w, y + h]];
  const topEdge = [[x, y], [x + w, y], back(x + w, y, t), back(x, y, t)];
  // the base: a box of glass the plaque stands in, its front face a little in front of the plaque
  const bd = 120, sink = 40, bx = x - 70, bw = w + 140, bh = 58, by = y + h + 24, floor = by + bh;
  const baseTop = [[bx, by], [bx + bw, by], back(bx + bw, by, bd), back(bx, by, bd)];
  const baseFront = [[bx, by], [bx + bw, by], [bx + bw, floor], [bx, floor]];
  const baseSide = [[bx + bw, by], back(bx + bw, by, bd), back(bx + bw, floor, bd), [bx + bw, floor]];
  // the floor: a dark gloss with the plaque's light on it
  const fl = g.createLinearGradient(0, floor - 40, 0, CERT_H);
  fl.addColorStop(0, 'rgba(10,22,70,0)');
  fl.addColorStop(1, 'rgba(2,6,24,0.85)');
  g.fillStyle = fl;
  g.fillRect(bx - 200, floor - 40, bw + 400, CERT_H - floor + 40);
  g.save();
  g.filter = blurPx(g, 40);
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = 'rgba(60,110,255,0.35)';
  g.beginPath(); g.ellipse(x + w / 2, floor + 20, w * 0.75, 50, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  // the base first, so the plaque stands in front of its far half
  seeThrough(g, baseFront, [bx, by - 10, bw, bh + 20], { zoom: 1.2, blur: 6, tint: 'rgba(120,165,255,1)', tintAlpha: 0.7 });
  poly(g, baseFront, metal(g, 0, by, 0, floor, [['rgba(150,190,255,0.45)', 0], ['rgba(40,80,200,0.25)', 1]]));
  poly(g, baseSide, 'rgba(70,110,230,0.45)');
  poly(g, baseTop, metal(g, bx, by, bx + bw, by - bd * 0.3, [['rgba(170,205,255,0.3)', 0], ['rgba(220,235,255,0.5)', 0.6], ['rgba(140,180,255,0.3)', 1]]));
  const baseEdges = () => {
    tracePath(g, baseTop); g.stroke();
    g.beginPath(); g.moveTo(bx, by); g.lineTo(bx, floor); g.moveTo(bx + bw, by); g.lineTo(bx + bw, floor);
    g.moveTo(...back(bx + bw, by, bd)); g.lineTo(...back(bx + bw, floor, bd)); g.stroke();
  };
  g.strokeStyle = 'rgba(225,238,255,0.85)';
  g.lineWidth = 1.4;
  baseEdges();
  bloom(g, baseEdges, '#9CC4FF', 5, 0.5, 3);
  // the plaque sits halfway back in the base: everything of it is moved back by `sink`
  g.save();
  g.translate(sink * dx, sink * dy + by - (y + h));
  // the chart inside the glass
  const rnd = seeded(31), pts = [];
  let v = 0.25;
  for (let px = x; px <= x + w; px += 5) {
    v += (rnd() - 0.47) * 0.06 + (px < x + w * 0.6 ? 0.004 : -0.006);
    v = Math.max(0.05, Math.min(0.85, v));
    pts.push([px, y + h - 50 - v * (h - 170)]);
  }
  const line = () => { g.beginPath(); pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py))); };
  // what is behind seen through the glass, cooled and bent
  seeThrough(g, front, [x - 30, y - 30, w + 60, h + 60], { zoom: 1.12, shift: [-18, 6], blur: 5, tint: 'rgba(150,185,255,1)', tintAlpha: 0.55 });
  g.save();
  tracePath(g, front); g.clip();
  const body = g.createLinearGradient(x, y, x + w, y + h);
  body.addColorStop(0, 'rgba(120,165,255,0.22)');
  body.addColorStop(1, 'rgba(20,50,170,0.12)');
  g.fillStyle = body;
  g.fillRect(x, y, w, h);
  drawMonogram(g, x + 130, y + 130, 110, 'rgba(120,165,255,0.35)', 'rgba(120,165,255,0.35)');
  line(); g.lineTo(x + w, y + h); g.lineTo(x, y + h); g.closePath();
  const area = g.createLinearGradient(0, y, 0, y + h);
  area.addColorStop(0, 'rgba(120,180,255,0.42)');
  area.addColorStop(1, 'rgba(40,80,220,0.04)');
  g.fillStyle = area;
  g.fill();
  // the line etched inside, and its ghost on the back face of the glass (one thickness back)
  g.save(); g.translate(t * dx * 0.5, t * dy * 0.5); g.strokeStyle = 'rgba(160,200,255,0.25)'; g.lineWidth = 2; line(); g.stroke(); g.restore();
  g.strokeStyle = '#EAF2FF';
  g.lineWidth = 2.2;
  line(); g.stroke();
  // dust on the glass, catching the light
  const dust = seeded(77);
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(220,235,255,${dust() * 0.35})`; g.beginPath(); g.arc(x + dust() * w, y + dust() * h, dust() * 1.4, 0, Math.PI * 2); g.fill(); }
  g.restore();
  bloom(g, () => { line(); g.stroke(); }, '#7FB0FF', 9, 0.9, 6);
  softBox(g, front, x + w * 0.2, y, x + w * 0.62, y + h, 0.22, 26);
  softBox(g, front, x + 14, y + 20, x + 14, y + h - 20, 0.5, 5);
  // the glass's thickness: the cut edges carry the light along them
  poly(g, edge, metal(g, x + w, 0, x + w + t * dx, 0, [['rgba(210,230,255,0.85)', 0], ['rgba(90,140,255,0.55)', 0.5], ['rgba(170,205,255,0.8)', 1]]));
  poly(g, topEdge, metal(g, x, 0, x + w + t * dx, 0, [['rgba(190,215,255,0.5)', 0], ['rgba(245,250,255,0.9)', 0.7], ['rgba(170,200,255,0.6)', 1]]));
  const rim = () => { tracePath(g, front); g.stroke(); tracePath(g, edge); g.stroke(); tracePath(g, topEdge); g.stroke(); };
  g.strokeStyle = 'rgba(225,238,255,0.9)';
  g.lineWidth = 1.5;
  rim();
  bloom(g, rim, '#9CC4FF', 6, 0.6, 3);
  // where it stands in the base, the glass glows
  bloom(g, () => { g.beginPath(); g.moveTo(x, y + h); g.lineTo(x + w, y + h); g.lineTo(...back(x + w, y + h, t)); g.stroke(); }, '#CFE2FF', 10, 1, 8);
  glint(g, ...back(x + w, y, t), 22, 0.85);
  g.restore();
  // the base's near half in front of the plaque's foot
  g.save();
  tracePath(g, [[bx, by], [bx + bw, by], back(bx + bw, by, sink), back(bx, by, sink)]);
  g.fillStyle = 'rgba(150,190,255,0.16)';
  g.fill();
  g.restore();
  g.strokeStyle = 'rgba(235,244,255,0.9)';
  g.lineWidth = 1.5;
  g.beginPath(); g.moveTo(bx, by); g.lineTo(bx + bw, by); g.lineTo(...back(bx + bw, by, bd)); g.stroke();
  // its reflection in the floor
  g.save();
  g.beginPath(); g.rect(bx - 100, floor, bw + 200, 200); g.clip();
  g.translate(0, floor * 2);
  g.scale(1, -1);
  g.globalAlpha = 0.18;
  g.filter = blurPx(g, 4);
  poly(g, baseFront, 'rgba(120,165,255,0.8)');
  g.restore();
  glint(g, ...back(bx + bw, by, bd), 14, 0.55);
}

/** The QTrue award: a tall six-sided crystal, bevelled and faceted, a teal face carrying the words, turned a little
 *  so its right side shows, on two stepped glass blocks. (cx, top): the crystal's top point; w, h: its front. */
function drawHexAward(g, cx, top, w, h, words) {
  const hw = w / 2, bottom = top + h, side = 24, lift = 10;
  const outer = [[cx, top], [cx + hw, top + h * 0.26], [cx + hw * 0.86, bottom], [cx - hw * 0.86, bottom], [cx - hw, top + h * 0.26]];
  const inset = 36;
  const inner = [[cx, top + inset * 1.5], [cx + hw - inset, top + h * 0.26 + inset * 0.4], [cx + hw * 0.86 - inset * 0.8, bottom - inset], [cx - hw * 0.86 + inset * 0.8, bottom - inset], [cx - hw + inset, top + h * 0.26 + inset * 0.4]];
  const box = [cx - hw - 40, top - 40, w + side + 80, h + 140];
  const floor = bottom + 60;
  // the light behind it, and the shadow it stands in
  g.save();
  g.filter = blurPx(g, 60);
  g.globalCompositeOperation = 'screen';
  g.fillStyle = 'rgba(200,255,235,0.55)';
  g.beginPath(); g.ellipse(cx, top + h * 0.3, w * 0.7, h * 0.5, 0, 0, Math.PI * 2); g.fill();
  g.restore();
  contactShadow(g, cx + 10, floor + 2, hw * 1.35, 14, 0.45, 9);
  contactShadow(g, cx + 30, floor + 10, hw * 2, 40, 0.18, 30);
  // the base: two blocks of glass, their top faces lit, the fronts dark and glossy
  const step = (y, half, tall, depth) => {
    const topFace = [[cx - half, y], [cx + half, y], [cx + half + side, y - depth], [cx - half + side, y - depth]];
    const frontFace = [[cx - half, y], [cx + half, y], [cx + half, y + tall], [cx - half, y + tall]];
    const sideFace = [[cx + half, y], [cx + half + side, y - depth], [cx + half + side, y + tall - depth], [cx + half, y + tall]];
    seeThrough(g, frontFace, [cx - half - 20, y - 30, half * 2 + 40, tall + 60], { zoom: 1.3, blur: 3, tint: metal(g, 0, y, 0, y + tall, [['#6E93A8', 0], ['#1D2C38', 1]]) });
    poly(g, sideFace, metal(g, cx + half, 0, cx + half + side, 0, [['#18242E', 0], ['#3C5566', 1]]));
    poly(g, topFace, metal(g, cx - half, y, cx + half, y - depth, [['rgba(215,240,250,0.65)', 0], ['rgba(255,255,255,0.9)', 0.55], ['rgba(190,225,240,0.6)', 1]]));
    softBox(g, frontFace, cx - half, y + tall * 0.35, cx + half, y + tall * 0.35, 0.35, 3);
    g.strokeStyle = 'rgba(240,252,255,0.9)';
    g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(cx - half, y); g.lineTo(cx + half, y); g.lineTo(cx + half + side, y - depth); g.stroke();
  };
  step(bottom + 30, hw * 1.08, 30, 16);
  step(bottom + 6, hw * 0.96, 24, 12);
  // the crystal's right side, in shade but still glass
  const sideOf = (a, b) => [a, b, [b[0] + side, b[1] - lift], [a[0] + side, a[1] - lift]];
  [[0, 1], [1, 2]].forEach(([i, j]) => {
    seeThrough(g, sideOf(outer[i], outer[j]), box, { zoom: 1.5, shift: [-30, 0], blur: 4, tint: i ? '#2C7C86' : '#8FD8D0' });
    poly(g, sideOf(outer[i], outer[j]), null, 'rgba(255,255,255,0.6)', 1);
  });
  // the bevel: every facet of the rim sees a different part of the studio — the room behind, bent, lit or shaded
  const tones = [['#FFFFFF', '#9FC3D9'], ['#D8EEF8', '#5F8CA8'], ['#6E95AD', '#1E3546'], ['#A7C6D8', '#34566E'], ['#FFFFFF', '#B6D3E4']];
  for (let i = 0; i < 5; i++) {
    const j = (i + 1) % 5, quad = [outer[i], outer[j], inner[j], inner[i]];
    seeThrough(g, quad, box, { zoom: 1.7 + i * 0.15, shift: [(i - 2) * 25, (i % 2 ? 20 : -20)], blur: 2, flip: i % 2 === 1, tint: metal(g, outer[i][0], outer[i][1], inner[j][0], inner[j][1], [[tones[i][0], 0], [tones[i][1], 1]]) });
    const mx = (outer[i][0] + outer[j][0]) / 2, my = (outer[i][1] + outer[j][1]) / 2, ix = (inner[i][0] + inner[j][0]) / 2, iy = (inner[i][1] + inner[j][1]) / 2;
    poly(g, [outer[i], [mx, my], [ix, iy], inner[i]], 'rgba(255,255,255,0.14)');
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 0.8;
    g.beginPath(); g.moveTo(mx, my); g.lineTo(ix, iy); g.stroke();
  }
  // the face: the room behind, stained deep teal
  seeThrough(g, inner, box, { zoom: 1.12, shift: [0, 18], blur: 2.5, tint: metal(g, 0, top, 0, bottom, [['#8CE9D4', 0], ['#17A98B', 0.5], ['#08695C', 1]]) });
  g.save();
  tracePath(g, inner); g.clip();
  const pool = g.createLinearGradient(0, bottom - 140, 0, bottom);
  pool.addColorStop(0, 'rgba(180,255,235,0)');
  pool.addColorStop(1, 'rgba(180,255,235,0.35)');
  g.fillStyle = pool;
  g.fillRect(cx - hw, bottom - 140, w, 140);
  g.restore();
  softBox(g, inner, cx - hw * 0.5, top + 40, cx - hw * 0.15, bottom - 40, 0.35, 12);
  const rims = () => { tracePath(g, outer); g.stroke(); tracePath(g, inner); g.stroke(); };
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  g.lineWidth = 1.6;
  rims();
  bloom(g, rims, 'rgba(210,255,245,0.9)', 5, 0.55, 3);
  // the words, etched in the glass: a lit lip under each line
  g.textAlign = 'center';
  let y = top + h * 0.5;
  const etched = (text, font, ty, fill) => {
    g.font = font;
    g.fillStyle = 'rgba(255,255,255,0.35)';
    g.fillText(text, cx + 1, ty + 1.5);
    g.fillStyle = fill;
    g.fillText(text, cx, ty);
  };
  etched(words.mark, `700 20px ${SANS}`, y - 64, 'rgba(235,255,250,0.9)');
  words.title.forEach((t, i) => etched(t, `800 38px ${SANS}`, y + i * 40, '#E6FFF7'));
  y += words.title.length * 40 - 8;
  g.fillStyle = 'rgba(235,255,250,0.5)';
  g.fillRect(cx - 110, y, 220, 2);
  etched(words.what, `700 20px ${SANS}`, y + 36, '#E6FFF7');
  etched(words.date, `500 18px ${SANS}`, y + 66, '#E6FFF7');
  glint(g, outer[1][0], outer[1][1], 30, 0.75);
  glint(g, outer[0][0], outer[0][1], 20, 0.6);
  glint(g, cx + hw * 0.86, bottom, 14, 0.45);
}

/** A capsule of glass floating in its own light: one half coloured, one half clear, tilted by `turn`.
 *  (cx, cy): its middle; L: its length; R: its radius. */
function drawGlassCapsule(g, cx, cy, L, R, turn, color) {
  // the light it gives off, on everything around it
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.filter = blurPx(g, 70);
  g.fillStyle = alpha(color, 0.6);
  g.beginPath(); g.ellipse(cx, cy, L * 0.8, R * 1.8, turn, 0, Math.PI * 2); g.fill();
  g.restore();
  g.save();
  g.translate(cx, cy);
  g.rotate(turn);
  const whole = () => roundRect(g, -L / 2, -R, L, R * 2, R);
  const half = (from) => roundRect(g, from, -R, L / 2, R * 2, R);
  // the clear half: what is behind, through a cylinder of glass (squeezed across, as a lens does)
  const under = grabUnder(g, cx - L, cy - L, L * 2, L * 2);
  g.save();
  half(0); g.clip();
  g.rotate(-turn);
  g.filter = blurPx(g, 2);
  if (under) g.drawImage(under, -L * 1.1, -L * 0.9, L * 2.2, L * 1.8);
  g.filter = 'none';
  g.rotate(turn);
  const clear = g.createLinearGradient(0, -R, 0, R);
  clear.addColorStop(0, alpha(color, 0.55));
  clear.addColorStop(0.3, alpha(color, 0.12));
  clear.addColorStop(0.7, alpha(color, 0.18));
  clear.addColorStop(1, alpha(color, 0.65));
  g.fillStyle = clear;
  g.fillRect(0, -R, L / 2, R * 2);
  g.restore();
  // the coloured half: a cylinder of stained glass, dark at its edges and glowing in its core
  g.save();
  half(-L / 2); g.clip();
  const body = g.createLinearGradient(0, -R, 0, R);
  body.addColorStop(0, '#FFFFFF');
  body.addColorStop(0.08, alpha(color, 0.95));
  body.addColorStop(0.35, color);
  body.addColorStop(0.62, '#000000');
  body.addColorStop(0.85, color);
  body.addColorStop(1, '#FFFFFF');
  g.fillStyle = body;
  g.fillRect(-L / 2, -R, L / 2 + R, R * 2);
  g.globalCompositeOperation = 'lighter';
  const core = g.createRadialGradient(-L * 0.18, R * 0.25, 2, -L * 0.18, R * 0.25, R * 1.4);
  core.addColorStop(0, alpha(color, 0.9));
  core.addColorStop(1, alpha(color, 0));
  g.fillStyle = core;
  g.fillRect(-L / 2, -R, L / 2 + R, R * 2);
  g.restore();
  // the seam, a ring of thicker glass
  g.fillStyle = 'rgba(0,0,0,0.35)';
  g.fillRect(-3, -R, 3, R * 2);
  g.fillStyle = 'rgba(255,255,255,0.55)';
  g.fillRect(0, -R, 1.5, R * 2);
  // the soft box along the top, a thin bounce along the bottom, the outline catching light
  g.save();
  whole(); g.clip();
  g.filter = blurPx(g, 4);
  roundRect(g, -L / 2 + 22, -R + 10, L - 44, R * 0.32, R * 0.16);
  g.fillStyle = 'rgba(255,255,255,0.75)';
  g.fill();
  g.filter = blurPx(g, 2);
  roundRect(g, -L / 2 + 30, R - 14, L - 60, 5, 2.5);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fill();
  g.restore();
  g.strokeStyle = alpha('#FFFFFF', 0.55);
  g.lineWidth = 1.4;
  whole(); g.stroke();
  g.restore();
  glint(g, cx + Math.cos(turn) * (L / 2 - R * 0.6) - Math.sin(turn) * (-R * 0.55), cy + Math.sin(turn) * (L / 2 - R * 0.6) + Math.cos(turn) * (-R * 0.55), 18, 0.8);
}

/** A coin of spun steel standing on its edge, turned toward the left so its rim shows on the right: a black enamel
 *  ring with words around it and the name stamped in the middle. (cx, cy): its face's middle; R: its radius. */
function drawChromeCoin(g, cx, cy, R, ring, centre) {
  const squash = 0.82, tilt = -0.1, depth = [44, -6];
  const face = () => { g.translate(cx, cy); g.rotate(tilt); g.scale(squash, 1); };
  // the rim: the coin's thickness, steel banded by the light
  for (let k = 22; k >= 0; k--) {
    g.save();
    g.translate(depth[0] * (k / 22), depth[1] * (k / 22));
    face();
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2);
    g.fillStyle = metal(g, 0, -R, 0, R, [['#1A1C1F', 0], ['#6E747C', 0.25 + k * 0.004], ['#24272B', 0.5], ['#9AA1A9', 0.7], ['#141618', 1]]);
    g.fill();
    g.restore();
  }
  g.save();
  face();
  // the outer ring: spun steel, a bevel on each side of it
  spunMetal(g, 0, 0, R * 0.74, R, 'silver', 5);
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.arc(0, 0, R - 1.5, Math.PI * 0.9, Math.PI * 1.6); g.stroke();
  g.strokeStyle = 'rgba(0,0,0,0.55)';
  g.beginPath(); g.arc(0, 0, R * 0.74 + 1, 0, Math.PI * 2); g.stroke();
  // the enamel ring, glossy black, the words around it in raised steel
  g.beginPath(); g.arc(0, 0, R * 0.73, 0, Math.PI * 2); g.arc(0, 0, R * 0.47, 0, Math.PI * 2, true);
  const enamel = g.createRadialGradient(-R * 0.25, -R * 0.35, R * 0.1, 0, 0, R * 0.75);
  enamel.addColorStop(0, '#2A2D31');
  enamel.addColorStop(1, '#050607');
  g.fillStyle = enamel;
  g.fill('evenodd');
  g.font = `600 ${Math.round(R * 0.13)}px ${SANS}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const arcText = (text, mid, inward) => {
    const r = R * 0.6, chars = [...text];
    const widths = chars.map((c) => g.measureText(c).width + R * 0.012);
    const total = widths.reduce((a, b) => a + b, 0);
    let at = mid - (inward ? -1 : 1) * total / r / 2;
    chars.forEach((c, i) => {
      const a = at + (inward ? -1 : 1) * widths[i] / r / 2;
      g.save();
      g.rotate(a);
      g.translate(0, -r);
      if (inward) g.rotate(Math.PI);
      g.fillStyle = '#4A4F55';
      g.fillText(c, 1, 1.5);
      g.fillStyle = metal(g, 0, -R * 0.07, 0, R * 0.07, [['#FFFFFF', 0], ['#AEB4BB', 0.5], ['#E4E7EA', 1]]);
      g.fillText(c, 0, 0);
      g.restore();
      at += (inward ? -1 : 1) * widths[i] / r;
    });
  };
  arcText(ring[0], 0, false);
  arcText(ring[1], -Math.PI * 0.68, true);
  arcText(ring[2], Math.PI * 0.68, true);
  // the middle: a domed disc of spun steel, the name stamped into it
  spunMetal(g, 0, 0, 0, R * 0.46, 'silver', 9);
  const dome = g.createRadialGradient(-R * 0.15, -R * 0.18, 2, 0, 0, R * 0.46);
  dome.addColorStop(0, 'rgba(255,255,255,0.35)');
  dome.addColorStop(1, 'rgba(0,0,0,0.2)');
  g.fillStyle = dome;
  g.beginPath(); g.arc(0, 0, R * 0.46, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.6)';
  g.lineWidth = 2;
  g.stroke();
  g.font = `400 ${Math.round(R * 0.2)}px ${DISPLAY}`;
  g.fillStyle = 'rgba(255,255,255,0.65)';
  g.fillText(centre, 1.5, 3);
  g.fillStyle = '#0D0E10';
  g.fillText(centre, 0, 1);
  g.textBaseline = 'alphabetic';
  // the light across the whole face: a soft box from the upper left, a rim light at the lower right
  g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.clip();
  g.globalCompositeOperation = 'screen';
  g.filter = blurPx(g, 18);
  g.fillStyle = 'rgba(255,255,255,0.28)';
  g.beginPath(); g.ellipse(-R * 0.35, -R * 0.4, R * 0.75, R * 0.22, -0.7, 0, Math.PI * 2); g.fill();
  g.restore();
  glint(g, cx - R * squash * 0.55, cy - R * 0.72, 22, 0.7);
}

/** A shield of enamel and polished metal, seen straight on with its thickness showing below and to the right: a
 *  purple field with fine guilloche, a yellow inner rim, a mountain with a flag on its peak. (cx, cy): its middle. */
function drawShieldBadge(g, cx, cy, s, mark) {
  const shape = (k) => {
    const w = s * k, h = s * 1.12 * k, top = -h / 2;
    g.beginPath();
    g.moveTo(0, top);
    g.bezierCurveTo(w * 0.22, top + h * 0.06, w * 0.38, top + h * 0.08, w * 0.5, top + h * 0.06);
    g.lineTo(w * 0.5, top + h * 0.48);
    g.bezierCurveTo(w * 0.5, top + h * 0.78, w * 0.2, top + h * 0.92, 0, h / 2);
    g.bezierCurveTo(-w * 0.2, top + h * 0.92, -w * 0.5, top + h * 0.78, -w * 0.5, top + h * 0.48);
    g.lineTo(-w * 0.5, top + h * 0.06);
    g.bezierCurveTo(-w * 0.38, top + h * 0.08, -w * 0.22, top + h * 0.06, 0, top);
    g.closePath();
  };
  contactShadow(g, cx + 14, cy + s * 0.62, s * 0.42, s * 0.06, 0.35, 14);
  g.save();
  g.translate(cx, cy);
  // its thickness, then the outer rim in polished purple
  for (let k = 14; k > 0; k--) { g.save(); g.translate(k * 0.6, k * 0.9); shape(1); g.fillStyle = k > 7 ? '#2B1470' : '#3D1F96'; g.fill(); g.restore(); }
  shape(1);
  g.fillStyle = metal(g, -s / 2, -s / 2, s / 2, s / 2, [['#9C83FF', 0], ['#6A45E6', 0.35], ['#4A27B8', 0.7], ['#7B5AF0', 1]]);
  g.fill();
  // the yellow rim
  shape(0.88);
  g.fillStyle = metal(g, -s / 2, -s / 2, s / 2, s / 2, [['#FAFF9E', 0], ['#D9DE4E', 0.4], ['#B7BC2C', 0.7], ['#F0F57A', 1]]);
  g.fill();
  // the field: purple enamel engraved with waves
  shape(0.8);
  g.fillStyle = metal(g, 0, -s / 2, 0, s / 2, [['#7C55F2', 0], ['#5B34D6', 1]]);
  g.fill();
  g.save();
  shape(0.8); g.clip();
  g.lineWidth = 0.9;
  for (let i = -30; i < 30; i++) {
    g.strokeStyle = `rgba(190,170,255,${i % 3 ? 0.22 : 0.38})`;
    g.beginPath();
    for (let x = -s / 2; x <= s / 2; x += 6) { const y = i * 9 + Math.sin(x / 22 + i * 0.4) * 10 + Math.cos(x / 9) * 2; x === -s / 2 ? g.moveTo(x, y) : g.lineTo(x, y); }
    g.stroke();
  }
  // the mountain: lit yellow faces, purple crevices
  const base = s * 0.38, peakX = -s * 0.02, peakY = -s * 0.1;
  tracePath(g, [[-s * 0.42, base], [-s * 0.2, s * 0.06], [-s * 0.12, s * 0.1], [peakX, peakY], [s * 0.12, s * 0.02], [s * 0.2, s * 0.1], [s * 0.42, base]]);
  g.fillStyle = metal(g, -s * 0.3, peakY, s * 0.3, base, [['#F7FF9A', 0], ['#DCE45A', 0.6], ['#B9C03A', 1]]);
  g.fill();
  [[[peakX, peakY], [peakX - s * 0.04, s * 0.08], [-s * 0.1, s * 0.2], [-s * 0.03, s * 0.12]], [[peakX, peakY], [s * 0.05, s * 0.06], [s * 0.02, s * 0.22], [s * 0.1, s * 0.14]], [[-s * 0.2, s * 0.06], [-s * 0.24, s * 0.18], [-s * 0.3, s * 0.3]], [[s * 0.2, s * 0.1], [s * 0.18, s * 0.22], [s * 0.26, s * 0.3]]].forEach((pts) => poly(g, pts, '#5A35CF'));
  g.restore();
  // the flag on the peak
  g.fillStyle = '#E8ECF2';
  g.fillRect(peakX - 1.5, peakY - s * 0.24, 3, s * 0.24);
  g.beginPath(); g.arc(peakX, peakY - s * 0.245, 4, 0, Math.PI * 2); g.fill();
  tracePath(g, [[peakX + 1.5, peakY - s * 0.235], [peakX + s * 0.17, peakY - s * 0.22], [peakX + s * 0.16, peakY - s * 0.12], [peakX + 1.5, peakY - s * 0.135]]);
  g.fillStyle = metal(g, peakX, 0, peakX + s * 0.17, 0, [['#F3F77A', 0], ['#D4DA48', 1]]);
  g.fill();
  g.fillStyle = '#3A1F99';
  g.font = `800 ${Math.round(s * 0.07)}px ${SANS}`;
  g.textAlign = 'center';
  g.fillText(mark, peakX + s * 0.085, peakY - s * 0.155);
  // the light: a soft box on the upper left of the rim, a gloss across the enamel
  g.save();
  shape(1); g.clip();
  g.globalCompositeOperation = 'screen';
  g.filter = blurPx(g, 14);
  g.fillStyle = 'rgba(255,255,255,0.45)';
  g.beginPath(); g.ellipse(-s * 0.3, -s * 0.38, s * 0.28, s * 0.07, -0.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.12)';
  g.beginPath(); g.ellipse(-s * 0.1, -s * 0.05, s * 0.55, s * 0.18, -0.6, 0, Math.PI * 2); g.fill();
  g.restore();
  g.restore();
  glint(g, cx - s * 0.47, cy - s * 0.5, 16, 0.7);
}

/** A wax-and-gold seal with a scalloped edge: spun gold, a raised ring and the monogram in the middle. */
function drawGoldSeal(g, cx, cy, r, letters, words) {
  contactShadow(g, cx + 8, cy + 14, r * 0.95, r * 0.95, 0.35, 16);
  g.save();
  g.translate(cx, cy);
  g.beginPath();
  for (let i = 0; i <= 96; i++) {
    const a = (i / 96) * Math.PI * 2, rr = r * (1 + 0.04 * Math.cos(a * 16));
    i ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(rr, 0);
  }
  g.closePath();
  g.fillStyle = metal(g, -r, -r, r, r, GOLD);
  g.fill();
  g.restore();
  spunMetal(g, cx, cy, 0, r * 0.86, 'gold', 17);
  g.save();
  g.lineWidth = 3;
  g.strokeStyle = 'rgba(255,248,215,0.9)';
  g.beginPath(); g.arc(cx, cy, r * 0.82, Math.PI * 0.9, Math.PI * 1.7); g.stroke();
  g.strokeStyle = 'rgba(90,60,15,0.6)';
  g.beginPath(); g.arc(cx, cy, r * 0.82, -0.2, Math.PI * 0.8); g.stroke();
  g.textAlign = 'center';
  g.font = `400 ${Math.round(r * 0.9)}px ${CERT_FONTS.serif}`;
  g.fillStyle = 'rgba(255,246,210,0.7)';
  g.fillText(letters, cx - 1.5, cy + r * 0.3 - 1.5);
  g.fillStyle = 'rgba(105,72,18,0.75)';
  g.fillText(letters, cx + 1.5, cy + r * 0.3 + 1.5);
  g.fillStyle = metal(g, cx, cy - r * 0.4, cx, cy + r * 0.4, GOLD);
  g.fillText(letters, cx, cy + r * 0.3);
  g.font = `600 ${Math.round(r * 0.1)}px ${CERT_FONTS.serif}`;
  g.fillStyle = 'rgba(90,60,15,0.85)';
  g.fillText(words, cx, cy + r * 0.04);
  g.globalCompositeOperation = 'screen';
  g.filter = blurPx(g, 10);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath(); g.ellipse(cx - r * 0.3, cy - r * 0.4, r * 0.5, r * 0.18, -0.6, 0, Math.PI * 2); g.fill();
  g.restore();
}

/** A gold laurel wreath around a star: two branches of leaves curving up. */
function drawLaurelStar(g, cx, cy, r, letter) {
  const gold = (x0, y0, x1, y1) => metal(g, x0, y0, x1, y1, [['#FFE680', 0], ['#F5B800', 0.5], ['#C98A00', 1]]);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 11; i++) {
      const a = Math.PI * (0.62 + i * 0.07);
      const x = cx + side * Math.cos(a) * r * -1, y = cy + Math.sin(a) * r * 0.95;
      g.save();
      g.translate(x, y);
      g.rotate(side * (a + Math.PI / 2.4));
      g.beginPath(); g.ellipse(0, 0, r * 0.06, r * 0.15, 0, 0, Math.PI * 2);
      g.fillStyle = gold(-r * 0.06, -r * 0.15, r * 0.06, r * 0.15);
      g.fill();
      g.restore();
    }
  }
  g.save();
  g.translate(cx, cy - r * 0.15);
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.25 : r * 0.58; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
  g.closePath();
  g.shadowColor = 'rgba(255,190,0,0.45)';
  g.shadowBlur = 24;
  g.fillStyle = gold(-r * 0.5, -r * 0.5, r * 0.5, r * 0.5);
  g.fill();
  g.shadowBlur = 0;
  g.fillStyle = '#121212';
  g.font = `900 ${Math.round(r * 0.36)}px ${SANS}`;
  g.textAlign = 'center';
  g.fillText(letter, 0, r * 0.14);
  g.restore();
}
