// ---------- Wallpaper ink: the text tone follows the wallpaper ----------
// A dark theme's light text is unreadable straight on a light picture (and the reverse). syncWallTone measures the picture, works out what
// the backdrop really looks like under the theme's wash, and sets body[data-tvj-wall-ink] = 'dark' | 'light' when the text that sits on the
// bare picture has to flip (see "Wallpaper ink" in styles.css). Surfaces (cards, dock, modals, filled buttons) keep the theme's own colours.

/** Brightness 0-1 of an [r, g, b] colour (0-255), with the same weights as hexLight. */
const wallLum = (rgb) => (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;

/** The ink the bare picture needs: 'dark' or 'light' when it differs from the theme's own text, '' to keep the theme's.
 *  avg = the picture's average colour, veil = the theme's background (an optional 4th number is its alpha), dimPct = how much of it covers the picture,
 *  themeText = the theme's text colour. */
function wallInkFor(avg, veil, dimPct, themeText) {
  const k = Math.max(0, Math.min(1, (Number(dimPct) || 0) / 100)) * (veil.length > 3 ? Math.max(0, Math.min(1, veil[3])) : 1);
  const back = [0, 1, 2].map((i) => avg[i] * (1 - k) + veil[i] * k);
  const ink = wallLum(back) > 0.5 ? 'dark' : 'light';
  const themeInk = wallLum(themeText) > 0.5 ? 'light' : 'dark';
  return ink === themeInk ? '' : ink;
}

/** "rgb(1, 2, 3)", "rgba(1, 2, 3, 0.5)" or "color(srgb 0.1 0.2 0.3 / 0.5)" as [r, g, b, a] (0-255, a 0-1), or null. */
function wallParseColor(text) {
  const s = String(text || '').trim();
  let m = s.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/i);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4])];
  m = s.match(/^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)$/i);
  if (m) return [Number(m[1]) * 255, Number(m[2]) * 255, Number(m[3]) * 255, m[4] === undefined ? 1 : m[4].endsWith('%') ? parseFloat(m[4]) / 100 : Number(m[4])];
  return null;
}

let WALL_TONE_TOKEN = 0;
/** What the last pass looked at: the picture's source, the veil and text colours, the dimming. When all are the same the pass
 *  does nothing (no sample, no probes in <body>, no write). `avg` is the picture's average, kept for its source. */
let WALL_TONE_LAST = { key: '', src: '', avg: null };

/** A dark theme (light text) over a picture that stays pale up top, even under the wash: the faint labels and the top
 *  bar's names would vanish into it. `top` = the average of the picture's upper half. */
function wallTopTooBright(top, veil, dimPct, themeText) {
  if (!top || wallLum(themeText) <= 0.5) return false;
  const k = Math.max(0, Math.min(1, (Number(dimPct) || 0) / 100)) * (veil.length > 3 ? Math.max(0, Math.min(1, veil[3])) : 1);
  return wallLum([0, 1, 2].map((i) => top[i] * (1 - k) + veil[i] * k)) > 0.3;
}

/** The average [r, g, b] of what is drawn on a small canvas, or null. `rows`: how much of it from the top (1 = all). */
function wallAverage(source, rows = 1) {
  const size = 24, canvas = document.createElement('canvas');
  canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, Math.max(1, Math.round(size * rows))).data; // a tainted canvas throws here
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) { if (data[i + 3] < 8) continue; r += data[i]; g += data[i + 1]; b += data[i + 2]; n += 1; }
  return n ? [r / n, g / n, b / n] : null;
}

// ---------- accent from the photo (accent: 'photo') ----------
/** The colour the picture is about, as an accent that reads on the theme: the hue that carries most of its colour (strong, bright
 *  pixels count most), set light for a dark theme and deep for a light one. `data` is RGBA pixels. '' for a picture with no real
 *  colour (black and white, near grey): the theme's own accent stays. */
function photoAccent(data, dark) {
  const bins = Array.from({ length: 24 }, () => ({ w: 0, x: 0, y: 0, s: 0 }));
  let seen = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    seen += 1;
    const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255, max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    const s = max ? d / max : 0;
    if (s < 0.18 || max < 0.15) continue;
    const h = ((max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60);
    const w = s * s * max, bin = bins[Math.floor(h / 15) % 24];
    bin.w += w; bin.x += Math.cos(h * Math.PI / 180) * w; bin.y += Math.sin(h * Math.PI / 180) * w; bin.s += s * w;
  }
  // neighbouring bins count together, so a colour that straddles two is not split
  const near = (i) => [bins[(i + 23) % 24], bins[i], bins[(i + 1) % 24]];
  const score = bins.map((_, i) => near(i).reduce((n, x) => n + x.w, 0));
  const best = score.indexOf(Math.max(...score));
  if (!seen || score[best] / seen < 0.003) return '';
  const sum = near(best).reduce((a, x) => ({ w: a.w + x.w, x: a.x + x.x, y: a.y + x.y, s: a.s + x.s }), { w: 0, x: 0, y: 0, s: 0 });
  const hue = (Math.atan2(sum.y, sum.x) * 180 / Math.PI + 360) % 360, sat = Math.max(0.45, Math.min(0.8, sum.s / sum.w)), light = dark ? 0.66 : 0.38;
  const a = sat * Math.min(light, 1 - light);
  const part = (n) => { const k = (n + hue / 30) % 12; return Math.round(255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); };
  return `#${part(0)}${part(8)}${part(4)}`;
}

/** The accent read from the picture that is on now; '' when there is none to read. */
let PHOTO_ACCENT = '';
let PHOTO_ACCENT_TOKEN = 0;
async function syncPhotoAccent(plugin) {
  const token = ++PHOTO_ACCENT_TOKEN;
  let found = '';
  try {
    const url = plugin.wallVideoUrl ? '' : plugin.wallpaperUrl;
    if (plugin.settings.accent === 'photo' && url) {
      const img = new Image();
      await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = url; });
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 64;
      const g = canvas.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0, 64, 64);
      const theme = themeOf(plugin.settings.theme);
      found = photoAccent(g.getImageData(0, 0, 64, 64).data, !theme || themeScheme(theme) !== 'light');
    }
  } catch (e) { found = ''; }
  if (token !== PHOTO_ACCENT_TOKEN || found === PHOTO_ACCENT) return;
  PHOTO_ACCENT = found;
  plugin.applyStyle();
}

/** Sets or clears body[data-tvj-wall-ink] for the wallpaper that is on now. Not awaited by callers; a later call wins over an earlier one still loading. */
async function syncWallTone(plugin) {
  const token = ++WALL_TONE_TOKEN;
  const body = document.body;
  if (!body) return;
  const clear = () => { if (token === WALL_TONE_TOKEN && body.dataset) { delete body.dataset.tvjWallInk; delete body.dataset.tvjWallTop; } };
  try {
    const tone = plugin && plugin.settings ? plugin.settings.textTone : undefined;
    if (!body.classList.contains('tvj-wallpaper') || body.classList.contains('tvj-metal') || (tone && tone !== 'theme')) return clear();
    const srcNow = plugin.wallVideoUrl || plugin.wallpaperUrl || '';
    const cs = getComputedStyle(body);
    const key = [srcNow, cs.getPropertyValue('--tvj-bg'), cs.getPropertyValue('--tvj-text'), cs.getPropertyValue('--tvj-wallpaper-dim'), body.classList.contains('theme-dark') ? 'd' : 'l', body.getAttribute ? body.getAttribute('data-tvj-scheme') : ''].join('|');
    if (srcNow && WALL_TONE_LAST.key === key) { return; } // nothing it depends on changed
    let source = null;
    if (WALL_TONE_LAST.src === srcNow && WALL_TONE_LAST.avg) source = 'cached';
    else if (plugin.wallVideoUrl) {
      const video = document.querySelector('video.tvj-wallvideo');
      if (!video) return clear();
      if (video.readyState < 2) await new Promise((resolve) => { const t = window.setTimeout(resolve, 3000); video.addEventListener('loadeddata', () => { window.clearTimeout(t); resolve(); }, { once: true }); });
      if (video.readyState < 2) return clear();
      source = video;
    } else if (plugin.wallpaperUrl) {
      const img = new Image();
      await new Promise((resolve, reject) => { img.onload = resolve; img.onerror = reject; img.src = plugin.wallpaperUrl; });
      source = img;
    } else return clear();
    const avg = source === 'cached' ? WALL_TONE_LAST.avg : wallAverage(source);
    const top = source === 'cached' ? WALL_TONE_LAST.top : wallAverage(source, 0.5);
    if (token !== WALL_TONE_TOKEN) return; // a newer call is the one that counts
    if (!avg) return clear();
    // the wash over the picture: the theme's background at the dim strength, read the way wallpaperVeil reads it
    const probe = document.createElement('div');
    probe.className = 'tvj-dashboard';
    probe.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;visibility:hidden;pointer-events:none;background:none;background-color:var(--tvj-bg);';
    body.appendChild(probe);
    const veil = wallParseColor(getComputedStyle(probe).backgroundColor);
    probe.remove();
    // the theme's own text colour, read on body (the screen's own is what this flips)
    const textProbe = document.createElement('div');
    textProbe.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none;color:var(--tvj-text);';
    body.appendChild(textProbe);
    const text = wallParseColor(getComputedStyle(textProbe).color);
    textProbe.remove();
    if (!veil || !text) return clear();
    const set = parseFloat(getComputedStyle(body).getPropertyValue('--tvj-wallpaper-dim'));
    const dim = Number.isNaN(set) ? 55 : set;
    const ink = wallInkFor(avg, veil, dim, text);
    if (token !== WALL_TONE_TOKEN) return;
    WALL_TONE_LAST = { key, src: srcNow, avg, top };
    if (!ink && dim > 0 && wallTopTooBright(top, veil, dim, text)) { if (body.dataset.tvjWallTop !== 'bright') body.dataset.tvjWallTop = 'bright'; } else if (body.dataset.tvjWallTop !== undefined) delete body.dataset.tvjWallTop;
    if (ink) { if (body.dataset.tvjWallInk !== ink) body.dataset.tvjWallInk = ink; } else if (body.dataset.tvjWallInk !== undefined) delete body.dataset.tvjWallInk;
  } catch (e) { clear(); }
}
