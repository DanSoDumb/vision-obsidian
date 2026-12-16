// ---------- Vision Wrapped: the nine picture cards. Each draws one fact of the month from the person's own trades, on canvas. ----------

/** Per card: three colour sets [background, ink, accent]. Ink reads at 4.5:1 or more on its background. */
const WRAPPED_ART_PALETTES = {
  ripple: [['#0d0c1c', '#fff4e2', '#8a5cf6'], ['#071a1d', '#effdf8', '#24b8a8'], ['#1a0c10', '#fff1ea', '#e8506a']],
  orbs: [['#0d0c1c', '#fff4e2', '#ffb84c'], ['#061627', '#eef6ff', '#3f8cff'], ['#121a0b', '#f6fbe9', '#86b83a']],
  peak: [['#0d0c1c', '#fff4e2', '#ff6878'], ['#1b0f2e', '#f6efff', '#a66bff'], ['#0a1a14', '#eefbf3', '#2fbf7a']],
  calendar: [['#efebe0', '#171717', '#11794a'], ['#f2eee8', '#171717', '#2340c8'], ['#f6ece6', '#1c1210', '#7a2e8e']],
  days: [['#1b2cc1', '#f4f1ff', '#c8ff4d'], ['#0f5c45', '#f0fbf5', '#ffd166'], ['#7a1f3d', '#fff0f3', '#ffb38a']],
  ridges: [['#0e0e0e', '#f5f0e6', '#ff5a36'], ['#0d1b2a', '#eef4fb', '#4cc9f0'], ['#17120a', '#faf3e3', '#ffc83d']],
  spiral: [['#3b0a2a', '#ffd9e8', '#8c3a68'], ['#0b2f33', '#d6fbf4', '#2f7d7a'], ['#2a1a55', '#e8ddff', '#6c52b8']],
  mixtape: [['#f1efe8', '#161616', '#ff5a1f'], ['#eef0f7', '#161616', '#5b7cff'], ['#f4f0e4', '#161616', '#c6f135']],
  contour: [['#dce8d5', '#123524', '#e4572e'], ['#dde6f2', '#11264a', '#e8590c'], ['#f0e3d0', '#3a2412', '#0f7c74']],
};
const WRAPPED_ART = Object.keys(WRAPPED_ART_PALETTES);

/** This person's colours for one card in one month: the same seed, month and shuffle always give the same set. */
function wrappedArtPalette(art, seed, monthKey, shuffle = 0) {
  const set = WRAPPED_ART_PALETTES[art] || WRAPPED_ART_PALETTES.ripple;
  return set[wrappedHash(`${seed || ''}|${monthKey || ''}|${Number(shuffle) || 0}|${art}`) % set.length];
}

/** An amount (in dollars) as something from daily life, at rough US prices: the bigger the amount, the bigger the thing. */
function wrappedWorth(net) {
  const a = Math.abs(net);
  const [price, one, many, vi] = a < 100 ? [5, 'a coffee', 'coffees', 'ly cà phê'] : a < 600 ? [30, 'a dinner out', 'dinners out', 'bữa tối ngoài hàng']
    : a < 2000 ? [120, 'a pair of sneakers', 'pairs of sneakers', 'đôi giày'] : a < 10000 ? [1000, 'a new phone', 'new phones', 'chiếc điện thoại mới'] : [2500, 'a new motorbike', 'new motorbikes', 'chiếc xe máy mới'];
  const n = Math.max(1, Math.round(a / price));
  return { en: n === 1 ? one : `${n} ${many}`, vi: `${n} ${vi}` };
}

/** The total's line: what it is worth, said for a gain, a loss or a flat month. Hidden amounts say nothing about size. */
function wrappedTotalLine(total, hidden) {
  if (Math.abs(total) < 1) return wrSay('Dead flat. You gave nothing back.', 'Hòa vốn. Không mất đồng nào.');
  if (hidden) return total > 0 ? wrSay('You finished ahead. This is its shape.', 'Bạn kết thúc có lãi. Đây là hình dáng của nó.')
    : wrSay('A down month. Next one starts at zero.', 'Một tháng đi xuống. Tháng sau bắt đầu lại từ số 0.');
  const w = wrappedWorth(total);
  return total > 0 ? wrSay(`That is about ${w.en}.`, `Cỡ khoảng ${w.vi}.`)
    : wrSay(`About ${w.en}, gone.`, `Mất cỡ ${w.vi}.`);
}

/** A few words on how big one good day or trade was. */
function wrappedSizeLine(net, hidden) {
  if (hidden) return wrSay('Remember how it felt.', 'Nhớ cảm giác đó nhé.');
  return net < 100 ? wrSay('Small and clean.', 'Nhỏ mà gọn.') : net < 1000 ? wrSay('A solid one.', 'Chắc tay đấy.')
    : net < 5000 ? wrSay('That was a big one.', 'Một cú lớn.') : wrSay('Frame this one.', 'Đáng đóng khung.');
}

/** The text and names of the picture cards for one month. A card whose fact does not exist (no winning trade, no loss) is left out.
 *  `val(net, trades)` writes an amount (or R when amounts are hidden). */
function wrappedArtCards({ month, days, blocks, monthName, val, short, hidden = false }) {
  const list = [...month].sort(byTime);
  const nets = list.map(netPnl);
  const total = nets.reduce((a, b) => a + b, 0);
  const wins = nets.filter((x) => x > 0).length;
  const green = days.filter((d) => d.net > 0).length, red = days.filter((d) => d.net < 0).length;
  const bestIdx = nets.indexOf(Math.max(...nets));
  const bestDay = days.reduce((a, b) => (b.net > a.net ? b : a));
  const grossWin = nets.filter((x) => x > 0).reduce((a, b) => a + b, 0);
  const grossLoss = -nets.filter((x) => x < 0).reduce((a, b) => a + b, 0);
  let run = 0, peak = 0, peakAt = 0;
  nets.forEach((x, i) => { run += x; if (run > peak) { peak = run; peakAt = i + 1; } });
  const atHigh = total > 0 && total >= peak - 1e-9;
  const pl = (k, one, many) => (k === 1 ? one : many);
  const cards = [];
  const add = (art, name, headline, value, sub, extra) => cards.push({ kind: 'art', art, name, headline, value: String(value), sub, trades: [], kicker: name, ...extra });

  add('ripple', wrSay('Ripples', 'Gợn sóng'),
    total >= 0 ? wrSay(`In ${monthName} you made`, `Trong ${monthName} bạn lãi`) : wrSay(`In ${monthName} you finished at`, `Trong ${monthName} bạn kết thúc ở`),
    val(total, list), wrappedTotalLine(total, hidden));
  add('calendar', wrSay('Calendar', 'Lịch'), wrSay(`In ${monthName} you had`, `Trong ${monthName} bạn có`),
    wrSay(`${green} green ${pl(green, 'day', 'days')}.`, `${green} ngày xanh.`),
    !red && green ? wrSay('Not one red day. Rare air.', 'Không một ngày đỏ. Hiếm lắm.')
      : !green ? wrSay(`${red} red. Rough, and you kept the record.`, `${red} ngày đỏ. Khó, nhưng bạn vẫn ghi lại.`)
        : green > red ? wrSay(`${red} red. Green led the month.`, `${red} ngày đỏ. Màu xanh dẫn trước.`) : wrSay(`${red} red. Darker means bigger.`, `${red} ngày đỏ. Càng đậm, càng lớn.`));
  add('orbs', wrSay('Every trade', 'Từng lệnh'), wrSay('You took', 'Bạn đã vào'),
    wrSay(`${list.length} ${pl(list.length, 'trade', 'trades')}.`, `${list.length} lệnh.`),
    wins / list.length >= 0.6 ? wrSay(`${wins} filled dots won. You read it well.`, `${wins} chấm đặc thắng. Bạn đọc chuẩn.`)
      : wins / list.length >= 0.45 ? wrSay(`${wins} filled dots won. Near a coin flip.`, `${wins} chấm đặc thắng. Gần như tung đồng xu.`)
        : wrSay(`${wins} filled dots won. Wins were rare.`, `${wins} chấm đặc thắng. Lệnh thắng hiếm.`));
  const word = [null, wrSay('Two weeks', 'Hai tuần'), wrSay('Three weeks', 'Ba tuần'), wrSay('Four weeks', 'Bốn tuần'), wrSay('Five weeks', 'Năm tuần')][blocks.length - 1]; // a month traded in one week has no ridges card
  if (blocks.length > 1) add('ridges', wrSay('Weeks', 'Các tuần'), `${word},`, wrSay('one month.', 'một tháng.'),
    wrSay('Each ridge is a week of trades.', 'Mỗi đường là một tuần giao dịch.'),
    { labels: blocks.map((b) => `${wrSay('Week', 'Tuần')} ${b.no}   ${val(b.net, b.trades)}`) });
  add('days', wrSay('Days', 'Các ngày'),
    bestDay.net > 0 ? wrSay('Your best day:', 'Ngày tốt nhất của bạn:') : wrSay('Your smallest red day:', 'Ngày lỗ ít nhất của bạn:'),
    val(bestDay.net, bestDay.trades), bestDay.net > 0 ? wrSay(`on ${short(bestDay.date)}. ${wrappedSizeLine(bestDay.net, hidden)}`, `ngày ${short(bestDay.date)}. ${wrappedSizeLine(bestDay.net, hidden)}`)
      : wrSay(`on ${short(bestDay.date)}. Even this one was red.`, `ngày ${short(bestDay.date)}. Ngày này cũng vẫn đỏ.`));
  if (nets[bestIdx] > 0) {
    const at = (bestIdx + 1) / nets.length;
    const when = at <= 1 / 3 ? wrSay('early', 'sớm') : at <= 2 / 3 ? wrSay('mid-month', 'giữa chừng') : wrSay('late', 'muộn');
    const share = total > 0 && nets[bestIdx] <= total ? Math.round((nets[bestIdx] / total) * 100) : 0;
    add('peak', wrSay('Best trade', 'Lệnh tốt nhất'), wrSay(`Your best trade came ${when}.`, `Lệnh tốt nhất đến ${when}.`), val(nets[bestIdx], [list[bestIdx]]),
      share ? wrSay(`One trade, ${share}% of the month.`, `Một lệnh, ${share}% cả tháng.`) : wrSay(`Trade ${bestIdx + 1} of ${nets.length}. ${wrappedSizeLine(nets[bestIdx], hidden)}`, `Lệnh ${bestIdx + 1}/${nets.length}. ${wrappedSizeLine(nets[bestIdx], hidden)}`),
      { at: bestIdx + 1 });
  }
  add('spiral', wrSay('Spiral', 'Xoắn ốc'), wrSay('Every trade, in order:', 'Từng lệnh, theo thứ tự:'), `${list.length}.`,
    wrSay('Start in the middle. Filled ones won.', 'Bắt đầu từ giữa. Chấm đặc là thắng.'));
  if (grossLoss > 0) {
    add('mixtape', wrSay('Money back', 'Thu về'), wrSay('For every $1 you lost,', 'Cứ mỗi $1 bạn thua,'), `$${(grossWin / grossLoss).toFixed(2)}`,
      grossWin / grossLoss >= 1.5 ? wrSay('came back. Your wins carried you.', 'quay về. Lệnh thắng gánh bạn.')
        : grossWin >= grossLoss ? wrSay('came back. Just ahead.', 'quay về. Vừa đủ nhỉnh hơn.')
          : grossWin / grossLoss >= 0.7 ? wrSay('came back. Close, not there yet.', 'quay về. Gần rồi, chưa tới.') : wrSay('came back. Losses ran bigger.', 'quay về. Lệnh thua to hơn.'));
  }
  add('contour', wrSay('Contour', 'Bản đồ'),
    atHigh ? wrSay('You ended the month at its', 'Bạn kết thúc tháng ở') : wrSay('You ended the month at', 'Bạn kết thúc tháng ở'),
    atHigh ? wrSay('highest point.', 'điểm cao nhất.') : val(total, list),
    peak > 0 ? wrSay(`Peak of the month: ${val(peak, list.slice(0, peakAt))}.`, `Đỉnh của tháng: ${val(peak, list.slice(0, peakAt))}.`)
      : wrSay('The month never went above zero.', 'Cả tháng chưa lần nào vượt lên trên số 0.'));
  return cards.sort((a, b) => WRAPPED_ART.indexOf(a.art) - WRAPPED_ART.indexOf(b.art)); // the order the nine were picked in
}

const waHex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const waMix = (a, b, t) => `rgb(${waHex(a).map((v, i) => Math.round(v + (waHex(b)[i] - v) * t)).join(',')})`;
const waDot = (ctx, x, y, r, fill, stroke, lw) => {
  ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
};
const waLine = (ctx, pts, color, width) => {
  if (pts.length < 2) return;
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke();
};
const waPill = (ctx, x, y, w, h, r) => {
  const k = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath(); ctx.moveTo(x + k, y);
  ctx.arcTo(x + w, y, x + w, y + h, k); ctx.arcTo(x + w, y + h, x, y + h, k); ctx.arcTo(x, y + h, x, y, k); ctx.arcTo(x, y, x + w, y, k);
  ctx.closePath();
};

/** The running total as points inside a box, high values up. */
function waCurve(points, x0, x1, y0, y1) {
  const lo = Math.min(...points), hi = Math.max(...points), span = hi - lo || 1;
  return points.map((v, i) => [x0 + (i / Math.max(1, points.length - 1)) * (x1 - x0), y1 - ((v - lo) / span) * (y1 - y0)]);
}

/** Coloured rings around a shape. `dist(x, y)` is the distance to the shape; the rings fade out with `reach` and stay below `top`.
 *  Worked out at half size, then scaled up. */
function waRipples(ctx, W, H, pal, dist, period, reach, top) {
  if (typeof document === 'undefined' || !ctx.createImageData) return;
  const w = Math.ceil(W / 2), h = Math.ceil(H / 2);
  const off = document.createElement('canvas'); off.width = w; off.height = h;
  const octx = off.getContext && off.getContext('2d');
  if (!octx) return;
  const img = octx.createImageData(w, h);
  const bg = waHex(pal[0]);
  const low = waHex(pal[2]).map((v, k) => bg[k] + (v - bg[k]) * 0.4);
  const stops = [bg, low, waHex(pal[2]), [255, 110, 120], [255, 186, 80], waHex(pal[1]), bg];
  let n = 7;
  for (let j = 0; j < h; j++) {
    const y = j * 2;
    const edge = Math.max(0, Math.min(1, (y - (top - 200)) / 200));
    for (let i = 0; i < w; i++) {
      const d = dist(i * 2, y);
      const q = ((d / period) % 1) * (stops.length - 1), k = Math.min(stops.length - 2, q | 0), f = q - k;
      const a = Math.exp(-((d / reach) ** 2)) * edge * edge * (3 - 2 * edge);
      n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
      const grain = (n >>> 28) - 8;
      const at = (j * w + i) * 4;
      for (let c = 0; c < 3; c++) img.data[at + c] = bg[c] * (1 - a) + (stops[k][c] * (1 - f) + stops[k + 1][c] * f) * a + grain;
      img.data[at + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  ctx.drawImage(off, 0, 0, W, H);
}

const waToLine = (pts) => (x, y) => {
  let best = 1e18;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, ay] = pts[i], vx = pts[i + 1][0] - ax, vy = pts[i + 1][1] - ay;
    const u = Math.max(0, Math.min(1, ((x - ax) * vx + (y - ay) * vy) / (vx * vx + vy * vy || 1)));
    const dx = x - ax - u * vx, dy = y - ay - u * vy, d = dx * dx + dy * dy;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
};

/** The graphic of each card, inside box { x, y, w, h } of a W x H sheet. */
const WRAPPED_PAINTERS = {
  ripple(c) {
    const { ctx, W, H, ink, box } = c;
    const pts = waCurve(c.points, -40, W + 40, box.y + box.h * 0.3, box.y + box.h * 0.82);
    waRipples(ctx, W, H, c.pal, waToLine(pts), 210, 300, box.y);
    waLine(ctx, pts, ink, 7);
  },
  orbs(c) {
    const { ctx, W, H, ink, bg, box, nets } = c;
    const n = nets.length, cols = Math.max(3, Math.min(10, Math.round(Math.sqrt((n * box.w) / box.h)))), rows = Math.ceil(n / cols);
    const step = Math.min(box.w / (cols + 0.5), box.h / rows);
    const x0 = box.x + (box.w - step * (cols + 0.5)) / 2 + step / 2, y0 = box.y + (box.h - step * rows) / 2 + step / 2;
    const max = Math.max(1, ...nets.map(Math.abs));
    const dots = nets.map((v, i) => [x0 + ((i % cols) + (Math.floor(i / cols) % 2 ? 0.5 : 0)) * step, y0 + Math.floor(i / cols) * step, step * (0.12 + 0.22 * (Math.abs(v) / max)), v > 0]);
    waRipples(ctx, W, H, c.pal, (x, y) => { let d = 1e9; for (const [px, py, r] of dots) { const e = Math.hypot(x - px, y - py) - r; if (e < d) d = e; } return Math.max(0, d); }, step * 0.66, step * 0.56, box.y);
    for (const [x, y, r, won] of dots) waDot(ctx, x, y, r, won ? ink : bg, ink, Math.max(2, step * 0.028));
  },
  peak(c) {
    const { ctx, W, H, ink, bg, box } = c;
    const pts = waCurve(c.points, box.x + 24, box.x + box.w - 24, box.y + box.h * 0.32, box.y + box.h * 0.78);
    const [bx, by] = pts[Math.min(pts.length - 1, c.card.at || 1)];
    waRipples(ctx, W, H, c.pal, (x, y) => Math.hypot(x - bx, y - by), 190, 560, box.y);
    waLine(ctx, pts, ink, 6);
    waDot(ctx, bx, by, 24, ink, bg, 7);
  },
  calendar(c) {
    const { ctx, ink, bg, accent, box, meta } = c;
    const by = new Map(c.dayNets.map((x) => [x.d, x.net]));
    const weekend = c.dayNets.some((x) => (meta.firstDow + x.d - 1) % 7 > 4);
    const cols = weekend ? 7 : 5;
    const cells = [];
    for (let d = 1; d <= (meta.dim || 30); d++) {
      const at = (meta.firstDow || 0) + d - 1;
      if (at % 7 < cols) cells.push([d, at % 7, Math.floor(at / 7)]);
    }
    const firstRow = cells[0][2], rows = cells[cells.length - 1][2] - firstRow + 1;
    const gap = 16, side = Math.min((box.w - gap * (cols - 1)) / cols, (box.h - gap * (rows - 1)) / rows);
    const x0 = box.x + (box.w - side * cols - gap * (cols - 1)) / 2;
    const max = Math.max(1, ...c.dayNets.map((x) => Math.abs(x.net)));
    for (const [d, col, row] of cells) {
      const x = x0 + col * (side + gap), y = box.y + (row - firstRow) * (side + gap), net = by.get(d);
      const a = net === undefined ? 0.07 : 0.28 + 0.72 * (Math.abs(net) / max);
      ctx.fillStyle = waMix(bg, net === undefined ? ink : net >= 0 ? accent : '#d63e28', a);
      waPill(ctx, x, y, side, side, side * 0.16); ctx.fill();
      ctx.fillStyle = net !== undefined && a >= 0.6 ? '#ffffff' : ink;
      ctx.font = `700 ${Math.round(side * 0.18)}px ${VC_SANS}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(String(d), x + side * 0.13, y + side * 0.17);
    }
  },
  days(c) {
    const { ctx, ink, accent, box, dayNets } = c;
    const n = dayNets.length, step = Math.min(90, box.w / n), bw = step * 0.74;
    const x0 = box.x + (box.w - step * n) / 2;
    const up = Math.max(0, ...dayNets.map((x) => x.net)), down = Math.max(0, ...dayNets.map((x) => -x.net));
    const sc = (box.h - 40) / (up + down || 1), base = box.y + 20 + up * sc;
    dayNets.forEach((x, i) => {
      const left = x0 + i * step + (step - bw) / 2, h = Math.max(6, Math.abs(x.net) * sc);
      if (x.net >= 0) { ctx.fillStyle = x.net === up && up > 0 ? accent : ink; waPill(ctx, left, base - h, bw, h, bw / 2); ctx.fill(); }
      else { ctx.strokeStyle = ink; ctx.lineWidth = 4; waPill(ctx, left, base + 12, bw, h, bw / 2); ctx.stroke(); }
    });
    ctx.fillStyle = ink; ctx.fillRect(box.x, base + 5, box.w, 2);
  },
  ridges(c) {
    const { ctx, ink, bg, accent, box, blocks } = c;
    const row = Math.min(240, box.h / blocks.length), top = Math.max(...blocks.map((b) => b.net));
    const max = Math.max(1, ...c.nets.map(Math.abs));
    const y0 = box.y + (box.h - row * blocks.length) / 2;
    const paths = blocks.map((b, k) => {
      const base = y0 + row * (k + 1) - 48;
      const wk = b.values;
      const raw = Array.from({ length: 240 }, (_, i) => {
        const x = box.x + (i / 239) * box.w;
        return [x, wk.reduce((a, v, j) => a + Math.abs(v) * Math.exp(-(((x - (box.x + ((j + 1) * box.w) / (wk.length + 1))) / Math.max(12, Math.min(30, box.w / (wk.length + 1) / 2.6))) ** 2)), 0)];
      });
      const tall = Math.max(1, ...raw.map((p) => p[1])), high = (Math.max(...wk.map(Math.abs)) / max) * (row - 56) * 1.05;
      return { base, pts: raw.map(([x, v]) => [x, base - (v / tall) * high]) };
    });
    paths.forEach(({ base, pts }, k) => {
      ctx.fillStyle = bg;
      ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.lineTo(box.x + box.w, base + 40); ctx.lineTo(box.x, base + 40); ctx.closePath(); ctx.fill();
      waLine(ctx, pts, blocks[k].net === top ? accent : ink, 5);
    });
    ctx.fillStyle = ink; ctx.font = `600 26px ${VC_SANS}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    paths.forEach(({ base }, k) => ctx.fillText(String((c.card.labels || [])[k] || ''), box.x, base + 30, box.w));
  },
  spiral(c) {
    const { ctx, ink, bg, accent, box, nets } = c;
    const n = nets.length, max = Math.max(1, ...nets.map(Math.abs));
    const outer = Math.min(box.w, box.h) / 2 - 36, inner = outer * 0.18;
    const turns = Math.max(1, Math.min(8, Math.sqrt(n) / 2));
    const gap = Math.min((outer - inner) / turns, 110), dot = Math.min(38, gap * 0.34, Math.sqrt((Math.PI * outer * outer) / n) * 0.3);
    const span = (inner + outer) * Math.PI * turns;
    let a = 0;
    const pts = nets.map((v, i) => {
      const r = inner + (outer - inner) * (n > 1 ? i / (n - 1) : 0);
      const p = [box.x + box.w / 2 + r * Math.cos(a), box.y + box.h / 2 + r * Math.sin(a), v];
      a += Math.min(1.1, span / Math.max(1, n - 1) / Math.max(1, r));
      return p;
    });
    waLine(ctx, pts.map(([x, y]) => [x, y]), accent, 4);
    for (const [x, y, v] of pts) waDot(ctx, x, y, dot * (0.45 + 0.55 * (Math.abs(v) / max)), v > 0 ? ink : bg, ink, Math.max(2, dot * 0.14));
  },
  mixtape(c) {
    const { ctx, W, H, ink, bg, box } = c;
    const cy = box.y + box.h * 0.6;
    ctx.save(); ctx.beginPath(); ctx.rect(0, box.y - 60, W, H - box.y + 60); ctx.clip();
    for (let k = 16; k > 0; k--) waDot(ctx, W, cy, k * 62, k % 2 ? ink : bg);
    ctx.fillStyle = ink;
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) ctx.fillRect(i * 90, H - 360 + j * 90, 90, 90);
    ctx.restore();
  },
  contour(c) {
    const { ctx, W, H, ink, accent, box, points } = c;
    const pts = waCurve(points, box.x + 26, box.x + box.w - 26, box.y + box.h * 0.2, box.y + box.h * 0.85);
    const s = 6, cols = Math.ceil(W / s) + 1, rows = Math.ceil((H - box.y) / s) + 1;
    const lo = Math.min(...points), span = Math.max(...points) - lo || 1;
    const field = new Float32Array(cols * rows);
    let top = 0;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let v = 0;
      for (let k = 0; k < pts.length; k++) {
        const dx = i * s - pts[k][0], dy = box.y + j * s - pts[k][1], d2 = dx * dx + dy * dy;
        if (d2 < 202500) v += ((points[k] - lo) / span + 0.3) * Math.exp(-d2 / 22500);
      }
      field[j * cols + i] = v; if (v > top) top = v;
    }
    // contour lines by marching squares: each cell's crossings of one level are joined
    ctx.strokeStyle = ink; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let level = 1; level < 16; level++) {
      const t = (level / 16) * top;
      for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
        const q = [field[j * cols + i], field[j * cols + i + 1], field[(j + 1) * cols + i + 1], field[(j + 1) * cols + i]];
        if ((q[0] > t) === (q[1] > t) && (q[1] > t) === (q[2] > t) && (q[2] > t) === (q[3] > t)) continue;
        const x = i * s, y = box.y + j * s, cross = [];
        const corner = [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
        for (let e = 0; e < 4; e++) {
          const a = q[e], b = q[(e + 1) % 4];
          if ((a > t) !== (b > t)) { const f = (t - a) / (b - a), p = corner[e], n = corner[(e + 1) % 4]; cross.push([p[0] + (n[0] - p[0]) * f, p[1] + (n[1] - p[1]) * f]); }
        }
        for (let e = 0; e + 1 < cross.length; e += 2) { ctx.moveTo(cross[e][0], cross[e][1]); ctx.lineTo(cross[e + 1][0], cross[e + 1][1]); }
      }
    }
    ctx.stroke();
    waLine(ctx, pts, accent, 9);
    const [ex, ey] = pts[pts.length - 1];
    waDot(ctx, ex, ey, 20, accent);
  },
};

/** Draws one picture card onto `canvas`. o: { w, h, seed, shuffle, holder, chrome } — `chrome: false` leaves out the brand line
 *  and the holder (the full-screen story has its own bar). */
function drawWrappedArt(canvas, card, meta, o = {}) {
  const W = o.w || 1080, H = o.h || 1920;
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const pal = wrappedArtPalette(card.art, o.seed, meta.monthKey, o.shuffle);
  const [bg, ink, accent] = pal;
  const tall = H / W > 1.5;
  const chrome = o.chrome !== false;
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);

  const list = [...(meta.trades || [])].sort(byTime);
  const nets = list.map(netPnl);
  const dayNets = meta.dayNets || [];
  const blocks = [];
  for (let from = 1; from <= (meta.dim || 31); from += 7) {
    const inside = list.filter((t) => Number(String(t.date).slice(8, 10)) >= from && Number(String(t.date).slice(8, 10)) < from + 7);
    if (inside.length) { const values = inside.map(netPnl); blocks.push({ values, net: values.reduce((a, b) => a + b, 0) }); }
  }

  const top = chrome ? 0 : -60;
  const at = tall ? { lead: 390 + top, value: 580 + top, sub: 765 + top, box: 870 + top } : { lead: 230 + top, value: 390 + top, sub: 540 + top, box: 620 + top };
  const box = { x: 64, y: at.box, w: W - 128, h: H - at.box - (chrome && o.holder ? 130 : 80) };
  const c = { ctx, W, H, bg, ink, accent, pal, box, card, meta, nets, dayNets, blocks, points: meta.points && meta.points.length > 1 ? meta.points : [0, ...nets] };
  if (nets.length && WRAPPED_PAINTERS[card.art]) WRAPPED_PAINTERS[card.art](c);
  // glass frosts the art itself, under the sharp text; art that carries its own figures keeps them readable
  if (o.glass && !['calendar', 'contour', 'ridges'].includes(card.art)) vcGlass(ctx, W, H, readableOn(bg) !== '#ffffff', false);
  // the text stands on its own panel on the mixtape card, over the rings
  if (card.art === 'mixtape') { ctx.fillStyle = accent; ctx.fillRect(40, at.lead - 90, W - 80, at.sub - at.lead + 180); }
  const textInk = card.art === 'mixtape' ? '#161616' : ink;

  ctx.fillStyle = textInk; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const put = (text, y, weight, max, width = W - 128) => {
    const size = vcFit(ctx, String(text), (s) => `${weight} ${s}px ${VC_SANS}`, max, width);
    ctx.font = `${weight} ${size}px ${VC_SANS}`;
    ctx.fillText(String(text), W / 2, y, width);
  };
  put(card.headline, at.lead, 500, 54);
  put(card.value, at.value, 800, tall ? 240 : 190);
  put(card.sub, at.sub, 500, 48);

  if (chrome) {
    ctx.fillStyle = ink; ctx.textBaseline = 'middle';
    ctx.textAlign = 'left'; ctx.font = `800 34px ${VC_SANS}`; ctx.fillText('VISION', 64, 92);
    ctx.textAlign = 'right'; ctx.font = `500 30px ${VC_SANS}`; ctx.fillText(String(meta.label || ''), W - 64, 92, W / 2);
    if (o.holder) { ctx.textAlign = 'left'; ctx.fillText(`@${String(o.holder).replace(/^@/, '')}`, 64, H - 64, W / 2); }
  }
}
