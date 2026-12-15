// ---------- playlists: Favorites and your own, of YouTube and SoundCloud links ----------
const FAV_ID = 'favorites';
/** The cover shown while nothing is loaded: a soft music note. */
const NOTE_COVER = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" rx="16" fill="#8a8f98" fill-opacity="0.10"/><path transform="translate(8 0)" d="M70 34v38.5a10 10 0 1 1-6-9.2V44l-20 5v29.5a10 10 0 1 1-6-9.2V42l32-8z" fill="#8a8f98" fill-opacity="0.55"/></svg>')}`;

/** A button in the Music link bar or a queue head: the Vision Kit button in the Liquid look (kind: 'primary' | 'secondary' | 'quiet'), the plain Obsidian button otherwise. */
function musicBarButton(parent, text, kind) {
  if (isLiquid()) return vkButton(parent, tx(text), null, { kind });
  return parent.createEl('button', kind === 'primary' ? { text, cls: 'mod-cta' } : { text });
}

/** The player as a stage: a soft glow of the cover behind it (it follows the cover as songs change), a "Now
 *  playing" label, and the transport keys as icons around a round play key. */
function dressPlayer(card, cover, info, previous, toggle, next) {
  card.addClass('tvj-stage');
  const glow = createDiv({ cls: 'tvj-player-glow' });
  card.prepend(glow);
  beatGlow(glow); // it breathes with the music
  const follow = () => {
    const src = cover.getAttribute('src');
    glow.style.backgroundImage = src && src !== NOTE_COVER ? `url("${src}")` : '';
    glow.toggleClass('has-art', !!(src && src !== NOTE_COVER));
    beatColorFrom(src);
  };
  new MutationObserver(follow).observe(cover, { attributes: true, attributeFilter: ['src'] });
  follow();
  info.prepend(createDiv({ cls: 'tvj-section-title tvj-player-label', text: tx('Now playing') }));
  for (const [b, icon, label] of [[previous, 'skip-back', 'Previous'], [next, 'skip-forward', 'Next']]) {
    b.empty();
    setIcon(b, icon);
    b.setAttr('aria-label', tx(label));
    b.addClass('tvj-key-icon');
  }
  toggle.addClass('tvj-key-play');
  playIcon(toggle, false);
}
// ---------- the player's glow follows the beat ----------
//
// While a player plays, its sound is listened to (a copy of it, through captureStream, so the playback itself is never
// touched) and the beat sets --tvj-beat (0-1) on every player glow: a kick lifts it, then it settles (see beatReader:
// a kick, deep or high, lifts it most, a bass note a little; voices, melody, hi-hats and snares not at all). The players that
// cannot be listened to (the YouTube and SoundCloud pages, a stream from another site) still have a song behind them:
// its sound is kept (see keepAudio), its bass worked out once into a beat map, and the glow follows the song's time
// along it (see beatTrack). Only a radio station, which has no file, gives a gentle pulse instead.
//
// The whole window glows softly at its edges with the same beat: one glow over everything, so switching tabs,
// screens or panes, or opening a dialog, never breaks it, and a moment of silence between two songs does not fade it.
// The glow is two still rings whose opacity is all that changes, set on the glow alone, so a beat never lays out or
// paints the page again (setting a variable on the body restyled every element of Obsidian, sixty times a second).
const BEAT = { keys: new Set(), ctx: null, analyser: null, data: null, audios: new Set(), glows: new Set(), raf: 0, level: 0, avg: 0, live: false, quiet: 0, stream: null, playing: null,
  maps: new Map(), track: null, edge: null, fade: 0, lastOn: 0 };
/** Reads the beat from three bands of a song, moment by moment: the kick's band (about 40-150 Hz, deep kicks and high,
 *  hard ones alike), the click band (2.5-5.5 kHz) and the whole sound. A kick is a sudden jump in the kick's band at
 *  the same moment as a click; a bass note jumps in the low band alone (a smaller lift), a snare or a clap in the
 *  click band alone (nothing). Each band's jump is held against its own floor, the low point of the last moments, so
 *  a rolling bass between the kicks does not hide them. `presence` keeps a song without bass, or with a quiet bass
 *  under voices and guitars, dark. Returns step(low, click, all, loudDb, seconds) -> the glow, 0-1. The beat map
 *  and the live glow use the same reader. */
function beatReader() {
  let floorLow = null, floorClick = null, clock = 0;
  const recent = []; // the low band over the last 50 ms: [time, dB]
  return (low, click, all, loudDb, dt) => {
    const lowDb = 10 * Math.log10(low + 1e-12), clickDb = 10 * Math.log10(click + 1e-12), nowDb = 10 * Math.log10(all + 1e-12);
    if (floorLow === null) { floorLow = lowDb; floorClick = clickDb; }
    // a jump is counted from the floor, but never from below silence (50 dB under the song's loud parts): a band
    // that is all but empty would jump at any whisper
    const jumpLow = lowDb - Math.max(floorLow, loudDb - 50), jumpClick = clickDb - Math.max(floorClick, loudDb - 50);
    // the floors follow the low points: down at once, up slowly (60 dB a second)
    floorLow = Math.min(lowDb, floorLow + 60 * dt);
    floorClick = Math.min(clickDb, floorClick + 60 * dt);
    const presence = bassPresence(lowDb, loudDb, nowDb);
    const clear = (x, from, span) => Math.max(0, Math.min(1, (x - from) / span));
    // the click counts when it is a real sound in the song (within 40 dB of its loud parts), not a whisper, and only
    // as the low band rises with it (in the last 50 ms): a hi-hat on a bass note that already sounds is no kick
    clock += dt;
    while (recent.length && clock - recent[0][0] > 0.05) recent.shift();
    const rising = clear(lowDb - (recent.length ? Math.min(...recent.map((x) => x[1])) : lowDb), 2, 6);
    recent.push([clock, lowDb]);
    const clicked = clear(jumpClick, 4, 8) * clear(clickDb - loudDb, -42, 12) * rising;
    const lift = clear(jumpLow, 3, 7) * (0.3 + 0.7 * clicked);
    return Math.min(1, presence * presence * (0.15 + 0.85 * lift));
  };
}
/** Listens to a sound as the beat map reads a file: the whole sound (up to 5.5 kHz), the kick's band (40-150 Hz) and
 *  the click band (2.5-5.5 kHz), through the same filters, each kept as its last 1,024 samples (about 21 ms, as long
 *  as a slice of the map). The sound goes into `input`; nothing is played. */
function bandTaps(ctx) {
  const tap = (from) => { const a = ctx.createAnalyser(); a.fftSize = 1024; from.connect(a); return a; };
  const filter = (type, hz, from) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; from.connect(f); return f; };
  const input = ctx.createGain();
  return {
    input, buf: new Float32Array(1024),
    all: tap(filter('lowpass', 5500, input)),
    low: tap(filter('lowpass', 150, filter('lowpass', 150, input))),
    click: tap(filter('highpass', 2500, filter('highpass', 2500, filter('lowpass', 5500, input)))),
  };
}
/** The energy in each band now (see bandTaps). */
function liveBands(taps) {
  const energy = (a) => { a.getFloatTimeDomainData(taps.buf); let e = 0; for (let i = 0; i < taps.buf.length; i++) e += taps.buf[i] * taps.buf[i]; return e / taps.buf.length; };
  return { low: energy(taps.low), click: energy(taps.click), all: energy(taps.all) };
}
/** How strong the low bass is: against the song's loud parts (`loudDb`), and as a share of this moment's own sound
 *  (`nowDb`: the low band must be most of it), so a snare, a clap or a click, which carry some low sound in a lot of
 *  other sound, do not count. */
const bassPresence = (lowDb, loudDb, nowDb) => Math.max(0, Math.min(1, (lowDb - loudDb + 22) / 16)) * Math.max(0, Math.min(1, (lowDb - nowDb + 6) / 4));

/** Follows `audio` (one of the players): when it plays, the glows move with it. */
function watchBeat(audio) {
  if (!audio || BEAT.audios.has(audio)) return;
  BEAT.audios.add(audio);
  audio.addEventListener('playing', () => { BEAT.playing = audio; listenTo(audio); beatLoop(); });
  for (const e of ['pause', 'ended', 'emptied']) audio.addEventListener(e, () => { if (BEAT.playing === audio) BEAT.playing = null; });
}
let beatColorId = 0; // only the latest cover's colour is kept: an older one that loads late is dropped
/** The edge glow's colour: the cover's own (its average, made brighter), or the accent when the cover is not
 *  readable (a picture from a site that does not allow it). */
function beatColorFrom(src) {
  const body = document.body, mine = ++beatColorId;
  if (!src || src === NOTE_COVER) { body.style.removeProperty('--tvj-beat-color'); return; }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    if (mine !== beatColorId) return;
    try {
      const c = document.createElement('canvas'); c.width = c.height = 12;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 12, 12);
      const px = g.getImageData(0, 0, 12, 12).data;
      let r = 0, gr = 0, b = 0, n = 0;
      for (let i = 0; i < px.length; i += 4) { const w = Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) + 8; r += px[i] * w; gr += px[i + 1] * w; b += px[i + 2] * w; n += w; }
      // the colourful pixels count most; then lifted so it reads as light
      const lift = (v) => Math.round(Math.min(255, (v / n) * 1.25 + 30));
      body.style.setProperty('--tvj-beat-color', `rgb(${lift(r)}, ${lift(gr)}, ${lift(b)})`);
    } catch (e) { body.style.removeProperty('--tvj-beat-color'); }
  };
  img.onerror = () => { if (mine === beatColorId) body.style.removeProperty('--tvj-beat-color'); };
  img.src = src;
}
/** Registers a player's glow element. */
function beatGlow(glow) {
  BEAT.glows.add(glow);
  if (BEAT.playing) beatLoop();
}
function listenTo(audio) {
  BEAT.live = false;
  BEAT.read = null; // a new song: the reader starts again
  BEAT.loud = 0;
  BEAT.quiet = 0;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx || typeof audio.captureStream !== 'function') return;
    if (!BEAT.ctx) {
      BEAT.ctx = new Ctx();
      BEAT.taps = bandTaps(BEAT.ctx);
    }
    if (BEAT.ctx.state === 'suspended') BEAT.ctx.resume().catch(() => {});
    if (BEAT.stream) { try { BEAT.stream.disconnect(); } catch (e) { /* already gone */ } BEAT.stream = null; }
    const stream = audio.captureStream(); // throws for a stream from a site that does not allow it
    const hook = () => {
      if (!stream.getAudioTracks().length) return;
      BEAT.stream = BEAT.ctx.createMediaStreamSource(stream);
      BEAT.stream.connect(BEAT.taps.input); // listened to only: it is not played a second time
      BEAT.live = true;
    };
    if (stream.getAudioTracks().length) hook();
    else stream.addEventListener('addtrack', hook, { once: true });
  } catch (e) {
    BEAT.live = false; // the beat map, or the gentle pulse
  }
}

// ---------- a song's beat map ----------
const BEAT_RATE = 11025, BEAT_HOP = 256; // the sound is read at 11 kHz, one level every 256 samples (43 a second)
/** The beat through a whole song, from its file, every 23 ms, read as the live glow reads it (see beatReader).
 *  Decoding and filtering run off the main thread; only the levels are counted here. Null when the file cannot be
 *  decoded. */
async function beatMapOf(bytes) {
  const Off = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  if (!Off || !bytes) return null;
  const decoded = await new Off(1, 1, BEAT_RATE).decodeAudioData(bytes); // resampled to 11 kHz as it is decoded
  const off = new Off(2, decoded.length, BEAT_RATE);
  const source = off.createBufferSource();
  source.buffer = decoded;
  const filter = (type, hz, from) => { const f = off.createBiquadFilter(); f.type = type; f.frequency.value = hz; from.connect(f); return f; };
  // the kick's band through two low-pass filters in a row (left), the click band (right)
  const merge = off.createChannelMerger(2);
  filter('lowpass', 150, filter('lowpass', 150, source)).connect(merge, 0, 0);
  filter('highpass', 2500, filter('highpass', 2500, source)).connect(merge, 0, 1);
  merge.connect(off.destination);
  source.start();
  const out = await off.startRendering();
  const lowWave = out.getChannelData(0), clickWave = out.getChannelData(1), whole = decoded.getChannelData(0);
  const frames = Math.floor(lowWave.length / BEAT_HOP);
  const low = new Float32Array(frames), click = new Float32Array(frames), all = new Float32Array(frames);
  for (let f = 0; f < frames; f++) {
    let l = 0, c = 0, w = 0;
    for (let i = f * BEAT_HOP, end = i + BEAT_HOP; i < end; i++) { l += lowWave[i] * lowWave[i]; c += clickWave[i] * clickWave[i]; w += whole[i] * whole[i]; }
    low[f] = l / BEAT_HOP;
    click[f] = c / BEAT_HOP;
    all[f] = w / BEAT_HOP;
  }
  // the whole song's loud parts (its 95th percentile) are what the bass is held against
  const loud = 10 * Math.log10((Float32Array.from(all).sort()[Math.floor(frames * 0.95)] || 0) + 1e-12);
  const read = beatReader(), dt = BEAT_HOP / BEAT_RATE;
  const levels = new Float32Array(frames);
  // each lift is held and let down over about a fifth of a second, so it shows however the screen's frames fall
  for (let f = 0; f < frames; f++) levels[f] = Math.max(read(low[f], click[f], all[f], loud, dt), f ? levels[f - 1] * 0.82 : 0);
  return { rate: BEAT_RATE / BEAT_HOP, levels };
}
/** Tells the glow which song plays and where in it: `time()` gives the second it is at (null while it is not
 *  playing), `load()` the song's file, read once into a beat map (kept for the last 24 songs). */
function beatTrack(key, time, load) {
  if (!key) return;
  BEAT.track = { key, time };
  if (BEAT.maps.has(key) || !load || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  BEAT.maps.set(key, null); // being worked out (false: it could not be)
  Promise.resolve().then(load).then((bytes) => (bytes ? beatMapOf(bytes) : null)).then((map) => {
    BEAT.maps.set(key, map || false);
    while (BEAT.maps.size > 24) BEAT.maps.delete(BEAT.maps.keys().next().value);
  }).catch(() => BEAT.maps.set(key, false));
}
/** A clock for a player that reports its time now and then (a page, a widget): it runs on from the last report, and
 *  stops once the reports stop. */
function beatClock(seconds, playing) {
  const at = performance.now();
  return () => { const gone = (performance.now() - at) / 1000; return playing && gone < 3 ? seconds + gone : null; };
}

/** The window's edge glow, made once and kept while music plays. */
function placeEdge() {
  if (!BEAT.edge || !BEAT.edge.isConnected) BEAT.edge = document.body.createDiv({ cls: 'tvj-edge-glow' });
  return BEAT.edge;
}
function beatLoop() {
  if (BEAT.raf) return;
  const still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const light = motionLevel() === 'light';
  let skip = false;
  const step = (t) => {
    // light motion: every other frame, 30 a second
    if (light && (skip = !skip)) { BEAT.raf = window.requestAnimationFrame(step); return; }
    for (const g of [...BEAT.glows]) if (!g.isConnected) BEAT.glows.delete(g);
    for (const k of [...BEAT.keys]) if (!k.isConnected && !k.tvjKeep) BEAT.keys.delete(k); // tvjKeep: a closed pane's song plays on
    const playing = !!BEAT.playing || BEAT.keys.size > 0;
    if (playing) BEAT.lastOn = t;
    const on = playing || t - BEAT.lastOn < 2500; // the gap between two songs keeps the glow
    let target = 0;
    if (on && !still) {
      const map = BEAT.track && BEAT.maps.get(BEAT.track.key);
      const at = map ? BEAT.track.time() : null;
      if (!playing) {
        target = 0; // between two songs: the edges stay, quietly
      } else if (map && at !== null && Number.isFinite(at)) {
        target = map.levels[Math.max(0, Math.min(map.levels.length - 1, Math.floor(at * map.rate)))] || 0;
      } else if (BEAT.playing && BEAT.live && BEAT.taps) {
        const { low, click, all } = liveBands(BEAT.taps);
        BEAT.quiet = all < 1e-10 ? BEAT.quiet + 1 : 0;
        if (BEAT.quiet > 150) BEAT.live = false; // nothing comes through: the beat map, else the pulse
        const allDb = 10 * Math.log10(all + 1e-12);
        BEAT.loud = Math.max(allDb, (BEAT.loud || allDb) - 0.02); // the song's loud parts, let down slowly
        if (!BEAT.read) BEAT.read = beatReader();
        target = BEAT.read(low, click, all, BEAT.loud, Math.min(0.1, (t - (BEAT.lastT || t)) / 1000) || 1 / 60);
      } else {
        const phase = ((t / 1000) * 1.6) % 1; // about 96 a minute, a soft rise and a slow fall
        target = 0.18 + 0.32 * Math.pow(1 - phase, 3);
      }
    }
    BEAT.lastT = t;
    // rise fast, settle slowly; the edges fade in and out over about half a second
    BEAT.level = target > BEAT.level ? BEAT.level + (target - BEAT.level) * 0.6 : BEAT.level * 0.9 + target * 0.1;
    BEAT.fade += ((on && !still ? 1 : 0) - BEAT.fade) * 0.05;
    const level = BEAT.level.toFixed(3);
    if (!light) for (const g of BEAT.glows) g.style.setProperty('--tvj-beat', level); // light: the cover's glow stays still
    if (!still && BEAT.fade > 0.01) { const edge = placeEdge(); edge.style.setProperty('--tvj-edge', BEAT.fade.toFixed(3)); edge.style.setProperty('--tvj-edge-beat', level); }
    document.body.classList.toggle('tvj-music-on', on && !still);
    if (BEAT.level < 0.004 && BEAT.fade < 0.01 && !on) {
      BEAT.raf = 0;
      BEAT.fade = 0;
      for (const g of BEAT.glows) g.style.setProperty('--tvj-beat', '0');
      if (BEAT.edge) BEAT.edge.remove();
      BEAT.edge = null;
      document.body.classList.remove('tvj-music-on');
      return;
    }
    BEAT.raf = window.requestAnimationFrame(step);
  };
  BEAT.raf = window.requestAnimationFrame(step);
}

/** A time or volume line's fill, 0-1. The line carries it (--tvj-fill) and the fill is scaled to it, so the
 *  progress of a song moves on the compositor: it never lays the page out again, once a second or as it glides. */
function fillTo(fill, share) {
  const line = fill.parentElement || fill;
  line.style.setProperty('--tvj-fill', String(Math.max(0, Math.min(1, Number(share) || 0)).toFixed(4)));
}

/** Stops the glow when the plugin is turned off: the loop, the listening (its AudioContext would stay open), and
 *  what it set on the page. */
function stopBeat() {
  if (BEAT.raf) window.cancelAnimationFrame(BEAT.raf);
  BEAT.raf = 0;
  if (BEAT.stream) { try { BEAT.stream.disconnect(); } catch (e) { /* already gone */ } }
  if (BEAT.ctx && BEAT.ctx.close) BEAT.ctx.close().catch(() => {});
  Object.assign(BEAT, { ctx: null, taps: null, stream: null, playing: null, level: 0, live: false, track: null, fade: 0 });
  BEAT.keys.clear();
  BEAT.glows.clear();
  if (BEAT.edge) BEAT.edge.remove(); // the window's edge glow
  BEAT.edge = null;
  beatColorId++;
  document.body.classList.remove('tvj-music-on');
  for (const k of ['--tvj-beat', '--tvj-beat-color']) document.body.style.removeProperty(k);
}

/** The round key's icon: play or pause (redrawn only when it changes). */
function playIcon(toggle, playing) {
  // every player shows its state here, the hidden-browser one too: the glow knows something plays
  if (playing) BEAT.keys.add(toggle); else BEAT.keys.delete(toggle);
  if (playing) beatLoop();
  const want = playing ? 'pause' : 'play';
  if (toggle.dataset.icon === want) return;
  toggle.dataset.icon = want;
  toggle.empty();
  setIcon(toggle, want);
  toggle.setAttr('aria-label', tx(playing ? 'Pause' : 'Play'));
}

/** A link that is a whole collection (a YouTube playlist, a SoundCloud set, profile or likes): it plays on in its
 *  own order, so a playlist of ours moves to its next item only when the collection itself is left. */
const isCollectionLink = (link) => {
  const s = String(link || '');
  // a link to one video that also names a list (a "mix" or the list it was opened from) is that one video
  if (/youtube\.com|youtu\.be/i.test(s)) return /[?&]list=/.test(s) && !/[?&]v=|youtu\.be\/[\w-]{11}/.test(s);
  const m = s.match(/soundcloud\.com\/([^?#]*)/i);
  if (!m) return false;
  const parts = m[1].split('/').filter(Boolean);
  return parts.length === 1 || parts.includes('sets') || parts.includes('likes') || parts.includes('tracks');
};
const musicSourceOf = (link) => MUSIC_SOURCES.find((s) => s.owns && s.owns.test(String(link || '').trim())) || null;


// Radio: stations come from Radio Browser (radio-browser.info), an open, free directory of internet radio. Only
// the list is fetched from it; the sound comes straight from each station.
const RADIO_API = 'https://de1.api.radio-browser.info/json/stations/search';
const RADIO_TAGS = ['lofi', 'chillout', 'ambient', 'jazz', 'classical', 'piano', 'instrumental', 'electronic'];
const MUSIC_EXTS = ['mp3', 'm4a', 'aac', 'wav', 'ogg', 'oga', 'flac', 'opus'];

/** Whether this is desktop Obsidian, where a pane can hold a whole website (with its sign-in), not only a player. */
const canBrowse = () => { try { return typeof window.require === 'function' && !!window.require('electron'); } catch (e) { return false; } };

// A screen for music while you journal: what plays now, then where to find more (a pasted link, YouTube, SoundCloud, the
// radio, your own files), your playlists and what comes next. The radio and your files play in the plugin itself, so the
// music goes on when this screen is left or closed.

/** A time as m:ss (h:mm:ss from an hour). */
function musicClock(seconds) {
  const t = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60);
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(t % 60).padStart(2, '0')}`;
}

/** A section's head on the Music screen: a mono label (with a count) and quiet links at the end. links = [[label, run], ...]. */
function musicHead(parent, label, links = []) {
  const head = parent.createDiv({ cls: 'vm-head' });
  head.createSpan({ cls: 'vm-mono vm-head-label', text: label });
  for (const [text, run] of links) head.createEl('button', { cls: 'vm-link', text }).addEventListener('click', run);
  return head;
}

/** One hairline row: a button that plays (a number or a picture, the name, a line under it) and small buttons at its end.
 *  o: { name, sub, thumb, number, on, cls, id (marks the row playing with the radio or files), aria, play, actions: [{ icon | text, label, run }] }. */
function musicRow(list, o) {
  const row = list.createDiv({ cls: `vm-row${o.on ? ' is-playing' : ''}${o.cls ? ' ' + o.cls : ''}` });
  if (o.id) row.setAttribute('data-pane-id', o.id);
  const main = row.createEl('button', { cls: 'vm-row-main', attr: { 'aria-label': o.aria || `${tx('Play')} ${o.name}` } });
  if (o.number) main.createSpan({ cls: 'vm-row-n vm-mono', text: o.number });
  if (o.thumb) main.createEl('img', { cls: 'vm-row-thumb', attr: { src: o.thumb, alt: '', loading: 'lazy' } });
  const words = main.createSpan({ cls: 'vm-row-words' });
  words.createSpan({ cls: 'vm-row-name', text: o.name });
  if (o.sub) words.createSpan({ cls: 'vm-row-sub', text: o.sub });
  if (o.play) main.addEventListener('click', o.play);
  for (const a of o.actions || []) {
    const b = row.createEl('button', { cls: `vm-row-act${a.cls ? ' ' + a.cls : ''}`, attr: { 'aria-label': a.label } });
    if (a.icon) setIcon(b, a.icon); else b.setText(a.text);
    b.addEventListener('click', (e) => { e.stopPropagation(); a.run(e); });
  }
  return row;
}

/** The "⋯" menu of the Music screen. `o`: { item (the song as a playlist item, or null), link (its page, or ''), noAds,
 *  video ('Show video' | 'Hide video' | ''), synced (lyrics with timings are on), run: { queue, playlists(menu), video, open,
 *  earlier, later, reset } }. */
function musicMoreMenu(menu, o) {
  const add = (title, icon, run, disabled = false) => menu.addItem((m) => { m.setTitle(tx(title)).setIcon(icon).setDisabled(disabled); if (!disabled) m.onClick(run); });
  add('Add to the queue', 'list-plus', o.run.queue, !o.item);
  if (o.item) o.run.playlists(menu); else add('Add to a playlist', 'list-music', () => {}, true);
  menu.addSeparator();
  if (o.video) add(o.video, 'tv', o.run.video);
  add('Open in the browser', 'external-link', o.run.open, !o.link);
  if (o.synced) {
    menu.addSeparator();
    add('Lyrics earlier by a second', 'minus', o.run.earlier);
    add('Lyrics later by a second', 'plus', o.run.later);
    add("Back to the lyrics' own timing", 'rotate-ccw', o.run.reset);
  }
  if (o.noAds) { menu.addSeparator(); add('No ads', 'shield-check', () => {}, true); }
}

class MusicView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.openLists = new Set(); // the playlists unfolded on this screen
  }
  getViewType() { return MUSIC_VIEW_TYPE; }
  getDisplayText() { return tx('Music'); }
  getIcon() { return 'music'; }

  async onOpen() {
    // one Music screen: a second one (from a restored layout) is closed, so there is one now-playing and one page
    for (const leaf of this.app.workspace.getLeavesOfType(MUSIC_VIEW_TYPE)) if (leaf !== this.leaf) leaf.detach();
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    this.render();
  }

  /** Closing the screen: a YouTube or SoundCloud page would go silent with it, so the song moves to the link player if it can. */
  async onClose() { this.ytControl = null; this.ytShow = null; this.plugin.handOffMusic(); }

  // ---- the radio's and your files' sound is the plugin's (it goes on when this screen is left); these only ask it ----
  folder() { return this.plugin.musicFolder(); }
  files() { return this.plugin.musicFiles(); }
  playFile(index) { return this.plugin.musicPlayFile(index); }
  playStation(station, list) { this.plugin.musicPlayStation(station, list); }

  /** Marks the radio station or file that plays, in the lists on screen (nothing is drawn again). */
  markPlaying() {
    const p = this.plugin.panePlaying;
    for (const row of this.contentEl.querySelectorAll('[data-pane-id]')) row.classList.toggle('is-playing', !!p && row.getAttribute('data-pane-id') === p.id);
  }
  /** The playlists were changed somewhere: they are drawn again here. */
  refreshPlaylists() { if (this.listsHost && this.listsHost.isConnected) this.paintPlaylists(); }

  // ---- what plays now: one block for every source, painted from the plugin's now-playing ----
  /** The cover behind everything, in black and white and blurred; it cross-fades between two layers as songs change. */
  setBackdrop(art) {
    const bg = this.bg;
    if (!bg || bg.art === art) return;
    bg.art = art;
    const next = bg.layers[bg.on ? 0 : 1], last = bg.layers[bg.on ? 1 : 0];
    if (art) { next.setAttribute('src', art); next.addClass('is-on'); } else next.removeClass('is-on');
    last.removeClass('is-on');
    bg.on = !bg.on;
  }

  mountNow(now) {
    const plugin = this.plugin, settings = plugin.settings;
    now.setAttribute('role', 'region');
    now.setAttribute('aria-label', tx('Now playing'));
    const cover = now.createEl('img', { cls: 'vm-cover', attr: { alt: '', src: NOTE_COVER } });
    const meta = now.createDiv({ cls: 'vm-meta' });
    const words = meta.createDiv({ cls: 'vm-meta-words' });
    const title = words.createDiv({ cls: 'vm-now-title' });
    const artist = words.createDiv({ cls: 'vm-now-artist' });
    const acts = meta.createDiv({ cls: 'vm-meta-acts' });
    plugin.mountSaveButtons(acts, this, 'vm-round', false);
    const more = acts.createEl('button', { cls: 'vm-round vm-more', attr: { 'aria-label': tx('More'), 'aria-haspopup': 'menu' } });
    setIcon(more, 'more-horizontal');
    const scrub = now.createDiv({ cls: 'vm-scrub', attr: { role: 'slider', tabindex: '0', 'aria-label': tx('Position in the song'), 'aria-valuemin': '0', 'aria-valuemax': '0', 'aria-valuenow': '0' } });
    const track = scrub.createDiv({ cls: 'vm-scrub-track' });
    const fill = track.createDiv({ cls: 'vm-scrub-fill' });
    const times = now.createDiv({ cls: 'vm-times vm-mono' });
    const at = times.createSpan({ text: '0:00' });
    const total = times.createSpan({ text: '-0:00' });

    const keys = now.createDiv({ cls: 'vm-keys' });
    const key = (icon, text, cls = '') => { const b = keys.createEl('button', { cls: `vm-key ${cls}`, attr: { 'aria-label': tx(text) } }); setIcon(b, icon); return b; };
    const shuffleKey = key('shuffle', 'Shuffle what is next', 'vm-key--quiet');
    const previous = key('skip-back', 'Previous');
    const play = key('play', 'Play', 'vm-play');
    const next = key('skip-forward', 'Next');
    const repeatKey = key('repeat', 'Repeat', 'vm-key--quiet');
    const resume = now.createEl('button', { cls: 'vm-resume is-hidden' });

    const videoToggle = () => {
      if (this.forceWeb) this.hideVideo();
      else if (this.ytShow) this.ytShow();
      else this.showVideo();
    };
    const videoWord = () => {
      const n = plugin.nowPlaying;
      const canShow = !!(n && n.source === 'link' && musicSourceOf(n.link) && musicSourceOf(n.link).key === 'youtube' && canBrowse());
      if (!(this.ytShow || this.forceWeb || canShow)) return '';
      return this.ytShow || this.forceWeb ? (this.forceWeb || (this.ytShown && this.ytShown()) ? 'Hide video' : 'Show video') : 'Show video';
    };
    more.addEventListener('click', (e) => {
      const n = plugin.nowPlaying, item = plugin.nowItem(), lyr = this.lyr;
      const menu = new Menu();
      musicMoreMenu(menu, {
        item, link: (n && n.link) || '', noAds: !!(n && n.source === 'link'), video: videoWord(), synced: !!(lyr && lyr.state() === 'synced'),
        run: {
          queue: () => plugin.linkOpen(item.link, 'queue'),
          playlists: (m) => plugin.playlistMenuItems(m, item),
          video: videoToggle,
          open: () => window.open(n.link),
          earlier: () => lyr.nudge(-1), later: () => lyr.nudge(1), reset: () => lyr.reset(),
        },
      });
      menu.showAtMouseEvent(e);
    });
    const showRepeat = () => {
      const mode = settings.linkRepeat || 'off';
      setIcon(repeatKey, mode === 'one' ? 'repeat-1' : 'repeat');
      repeatKey.classList.toggle('is-on', mode !== 'off');
      repeatKey.setAttribute('aria-label', tx(mode === 'one' ? 'Repeat this song' : mode === 'all' ? 'Repeat the queue' : 'Repeat'));
    };
    showRepeat();
    repeatKey.addEventListener('click', async () => {
      const order = ['off', 'all', 'one'];
      settings.linkRepeat = order[(order.indexOf(settings.linkRepeat || 'off') + 1) % order.length];
      showRepeat();
      await plugin.saveData(settings);
    });
    shuffleKey.addEventListener('click', () => {
      const q = plugin.linkState();
      const rest = q.items.slice(q.index + 1);
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      q.items = [...q.items.slice(0, q.index + 1), ...rest];
      plugin.saveLinkQueue();
      plugin.refreshLinkViews();
    });

    play.addEventListener('click', () => plugin.toggleMusic());
    previous.addEventListener('click', () => plugin.stepMusic(-1));
    next.addEventListener('click', () => plugin.stepMusic(1));
    resume.addEventListener('click', () => plugin.toggleMusic());

    // the position: press or drag along the line (the song jumps when the pointer is let go); arrows move 5 seconds
    const seekable = () => { const n = plugin.nowPlaying, c = plugin.musicControls || {}; return n && n.duration > 0 && Number.isFinite(n.duration) && c.seek ? { n, c } : null; };
    const left = (d, t) => `-${musicClock(Math.max(0, d - t))}`;
    let drag = -1;
    const shareAt = (e) => { const box = scrub.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - box.left) / (box.width || 1))); };
    const hold = (e) => { const s = seekable(); if (!s) return; drag = shareAt(e); fillTo(fill, drag); at.setText(musicClock(drag * s.n.duration)); total.setText(left(s.n.duration, drag * s.n.duration)); };
    scrub.addEventListener('pointerdown', (e) => { if (!seekable()) return; try { scrub.setPointerCapture(e.pointerId); } catch (err) { /* the drag still works over the line */ } hold(e); e.preventDefault(); });
    scrub.addEventListener('pointermove', (e) => { if (drag >= 0) hold(e); });
    scrub.addEventListener('pointerup', () => { if (drag < 0) return; const s = seekable(), share = drag; drag = -1; if (s) s.c.seek(share); });
    scrub.addEventListener('pointercancel', () => { drag = -1; });
    scrub.addEventListener('keydown', (e) => {
      const s = seekable();
      if (!s || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
      const d = s.n.duration;
      const to = e.key === 'Home' ? 0 : e.key === 'End' ? Math.max(0, d - 1) : Math.max(0, Math.min(d, (s.n.time || 0) + (e.key === 'ArrowRight' ? 5 : -5)));
      fillTo(fill, to / d);
      at.setText(musicClock(to));
      total.setText(left(d, to));
      s.c.seek(to / d);
      e.preventDefault();
    });

    let songKey = '';
    const paint = () => {
      if (!now.isConnected) { plugin.nowListeners.delete(paint); return; }
      const n = plugin.nowPlaying, c = plugin.musicControls || {};
      const loading = !!plugin.linkLoading;
      const last = settings.musicLast;
      now.toggleClass('is-empty', !n);
      const art = (n && n.cover) || NOTE_COVER;
      if (cover.getAttribute('src') !== art) cover.setAttribute('src', art);
      if (this.backCover && this.backCover.getAttribute('src') !== art) this.backCover.setAttribute('src', art);
      this.setBackdrop(n && n.cover ? n.cover : '');
      const name = loading ? tx('Loading…') : n ? n.title || '' : tx('Nothing playing');
      if (title.textContent !== name) title.setText(name);
      const by = n ? n.by || '' : last ? '' : tx('Paste a YouTube or SoundCloud link below, or pick a source.');
      if (artist.textContent !== by) artist.setText(by);
      const known = !!(n && n.duration > 0 && Number.isFinite(n.duration));
      scrub.toggleClass('is-off', !known);
      scrub.setAttribute('aria-disabled', String(!known));
      times.toggleClass('is-hidden', !!(n && n.live));
      if (drag < 0) {
        fillTo(fill, known ? n.time / n.duration : 0);
        at.setText(musicClock(n ? n.time : 0));
        total.setText(known ? left(n.duration, n.time) : '-0:00');
      }
      scrub.setAttribute('aria-valuemax', String(known ? Math.floor(n.duration) : 0));
      scrub.setAttribute('aria-valuenow', String(known ? Math.floor(n.time || 0) : 0));
      scrub.setAttribute('aria-valuetext', known ? `${musicClock(n.time)} / ${musicClock(n.duration)}` : '');
      const playing = !!(n && n.playing);
      if (play.dataset.icon !== (playing ? 'pause' : 'play')) {
        play.dataset.icon = playing ? 'pause' : 'play';
        play.empty();
        setIcon(play, play.dataset.icon);
        play.setAttribute('aria-label', tx(playing ? 'Pause' : 'Play'));
      }
      previous.disabled = !c.previous;
      next.disabled = !c.next;
      resume.toggleClass('is-hidden', !!n || !last);
      if (!n && last) resume.setText(`${tx('Resume')} ${last.title || ''}`.trim());
      // repeat and shuffle belong to the link player's queue: out of sight (their place kept) for the others
      repeatKey.toggleClass('is-off', !(n && n.source === 'link'));
      shuffleKey.toggleClass('is-off', !(n && n.source === 'link'));
      const key = n ? `${n.title}|${n.by}` : '';
      if (key !== songKey) { songKey = key; this.lyricsAsked = false; this.showPanel(); } // a new song: lyrics give way again if it has none
      more.setAttribute('aria-expanded', 'false');
    };
    this.paintNow = paint;
    plugin.nowListeners = plugin.nowListeners || new Set();
    plugin.nowListeners.add(paint);
    this.register(() => plugin.nowListeners.delete(paint));
    paint();
  }

  /** The loudness: a small glass pill at the top right of the screen, like Apple Music's. */
  mountVolume(parent) {
    const plugin = this.plugin, settings = plugin.settings;
    const loud = parent.createDiv({ cls: 'vm-volpill' });
    const icon = loud.createSpan({ cls: 'vm-loud-icon' });
    const volume = loud.createEl('input', { cls: 'vm-volume', attr: { type: 'range', min: '0', max: '1', step: '0.01', 'aria-label': tx('Volume') } });
    setIcon(loud.createSpan({ cls: 'vm-loud-icon' }), 'volume-2'); // the louder end, as in Apple Music
    let shownIcon = '';
    const showVolume = (v) => {
      volume.value = String(v);
      volume.style.setProperty('--v', String(v));
      const name = v <= 0 ? 'volume-x' : 'volume-1';
      if (name !== shownIcon) { shownIcon = name; icon.empty(); setIcon(icon, name); }
    };
    const volumeNow = () => { const v = Number(settings.musicVolume); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; };
    volume.addEventListener('input', () => { showVolume(Number(volume.value)); plugin.setMusicVolume(Number(volume.value)); }); // the fill follows the handle even while the slider keeps focus
    plugin.watchMusicVolume(this, (v) => { if (volume.isConnected) showVolume(v); });
    showVolume(volumeNow());
  }

  // ---- the right half: lyrics or the library, switched by a pill ----
  /** Shows the lyrics or the library in the right half (a full panel over the player on a narrow window), and lights the pill. */
  showPanel() {
    if (!this.screen || !this.lyr || !this.libEl) return;
    const mode = musicPanelMode(this.plugin.settings.musicPanel || 'lyrics', this.lyr.state(), this.lyricsAsked);
    this.mode = mode;
    this.lyr.box.toggleClass('is-hidden', mode !== 'lyrics');
    this.libEl.toggleClass('is-hidden', mode !== 'library');
    this.screen.toggleClass('is-open', !!this.panelOpen);
    this.screen.setAttribute('data-mode', mode);
    const state = this.lyr.state();
    if (this.pill) {
      this.pill.lyrics.setAttribute('aria-pressed', String(mode === 'lyrics'));
      this.pill.lyrics.toggleClass('is-dim', state === 'none' || state === 'idle');
      this.pill.library.setAttribute('aria-pressed', String(mode === 'library'));
    }
  }
  /** The pill's choice, remembered. On a narrow window the same press opens the panel, or closes it when it is the one open. */
  async choosePanel(choice) {
    const narrow = window.matchMedia('(max-width: 899px)').matches;
    const same = this.mode === choice && this.panelOpen;
    this.plugin.settings.musicPanel = choice;
    this.lyricsAsked = choice === 'lyrics';
    this.panelOpen = narrow ? !same : false;
    this.showPanel();
    await this.plugin.saveData(this.plugin.settings);
  }
  mountPill(parent) {
    const pill = parent.createDiv({ cls: 'vm-pill', attr: { role: 'group', 'aria-label': tx('Right side') } });
    const btn = (icon, label, run) => { const b = pill.createEl('button', { cls: 'vm-pill-key', attr: { 'aria-label': tx(label), 'aria-pressed': 'false' } }); setIcon(b, icon); b.addEventListener('click', run); return b; };
    this.pill = {
      lyrics: btn('message-square-quote', 'Lyrics', () => this.choosePanel('lyrics')),
      library: btn('list', 'Up next and library', () => this.choosePanel('library')),
      search: btn('search', 'Search', async () => {
        await this.choosePanel('library');
        this.panelOpen = true;
        this.showPanel();
        if (this.libInput) this.libInput.focus();
        else { this.focusInput = true; this.plugin.settings.musicSource = this.plugin.linkReady() ? 'youtube' : 'link'; await this.plugin.saveData(this.plugin.settings); this.render(); } // this source has no input: one with an input is picked
      }),
    };
    this.pill.search.removeAttribute('aria-pressed');
  }

  // ---- playlists, drawn on the screen: tap a name to see its songs, the round key plays it ----
  paintPlaylists() {
    const host = this.listsHost, plugin = this.plugin;
    host.empty();
    musicHead(host, tx('Playlists'), [[tx('Manage'), () => new PlaylistsModal(this.app, plugin).open()]]);
    const list = host.createDiv({ cls: 'vm-list' });
    const run = plugin.playlistRun;
    for (const p of plugin.playlists()) {
      const name = p.id === FAV_ID ? tx('Favorites') : p.name;
      const open = this.openLists.has(p.id);
      const row = list.createDiv({ cls: `vm-row vm-pl${open ? ' is-open' : ''}${run && run.id === p.id ? ' is-playing' : ''}` });
      const main = row.createEl('button', { cls: 'vm-row-main', attr: { 'aria-expanded': String(open), 'aria-label': name } });
      setIcon(main.createSpan({ cls: 'vm-row-chev' }), 'chevron-right');
      main.createSpan({ cls: 'vm-row-words' }).createSpan({ cls: 'vm-row-name', text: name });
      main.createSpan({ cls: 'vm-row-count vm-mono', text: String(p.items.length) });
      main.addEventListener('click', () => { if (open) this.openLists.delete(p.id); else this.openLists.add(p.id); this.paintPlaylists(); });
      if (!p.items.length) row.createSpan({ cls: 'vm-row-empty vm-mono', text: tx('Empty') }); // nothing to play: no button that does nothing
      else {
        const go = row.createEl('button', { cls: 'vm-row-act', attr: { 'aria-label': `${tx('Play')} ${name}` } });
        setIcon(go, 'play');
        go.addEventListener('click', () => plugin.playMusicItem(p.items[0], { id: p.id, index: 0 }));
      }
      if (!open) continue;
      const songs = list.createDiv({ cls: 'vm-sub' });
      if (!p.items.length) songs.createEl('p', { cls: 'vm-note', text: tx(p.id === FAV_ID ? 'Press the heart while a song plays to keep it here.' : 'Add songs from Manage.') });
      p.items.forEach((item, i) => {
        const source = musicSourceOf(item.link);
        musicRow(songs, { name: item.title || item.link, sub: [item.by, source ? source.name : ''].filter(Boolean).join(' · '), thumb: item.cover, on: !!(run && run.id === p.id && run.index === i), play: () => plugin.playMusicItem(item, { id: p.id, index: i }) });
      });
    }
    const add = list.createEl('button', { cls: 'vm-row vm-row-new' });
    setIcon(add.createSpan({ cls: 'vm-row-chev' }), 'plus');
    add.createSpan({ cls: 'vm-row-name', text: tx('New playlist') });
    add.addEventListener('click', () => new TextPromptModal(this.app, 'Playlist name', '', async (n) => { const p = await plugin.createPlaylist(n); if (p) { this.openLists.add(p.id); } }).open());
  }

  // ---- the screen ----
  /** The one input under the sources: Enter plays, Shift+Enter adds to the queue. Each source sets `io.submit(toQueue)`. */
  mountInput(col, placeholder, queue) {
    const bar = col.createDiv({ cls: 'vm-input-bar' });
    const input = bar.createEl('input', { type: 'text', cls: 'vm-input', attr: { placeholder: tx(placeholder), 'aria-label': tx(placeholder), enterkeyhint: 'go' } });
    const io = { input, submit: null };
    const run = (toQueue) => { if (io.submit) io.submit(toQueue); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(e.shiftKey); });
    bar.createEl('button', { cls: 'vm-go', text: tx('Play') }).addEventListener('click', () => run(false));
    if (queue) {
      bar.createEl('button', { cls: 'vm-go vm-go--quiet', text: `+ ${tx('Queue')}` }).addEventListener('click', () => run(true));
      col.createDiv({ cls: 'vm-hint vm-mono', text: tx('Enter plays, Shift+Enter adds to the queue') });
    }
    return io;
  }

  render() {
    const root = this.contentEl, plugin = this.plugin, settings = plugin.settings;
    const source = MUSIC_SOURCES.find((x) => x.key === settings.musicSource) || MUSIC_SOURCES[0];
    const y = root.scrollTop;
    // a YouTube or SoundCloud page goes with the screen drawn again: the song moves on to the link player first
    if ((this.shownKey === 'youtube' || this.shownKey === 'soundcloud') && this.shownKey !== source.key) plugin.handOffMusic();
    if (source.key !== 'youtube') this.forceWeb = false; // "Show video" ends when another tab is picked
    window.clearInterval(this.ytTimer);
    this.ytControl = null; this.ytShow = null; this.ytShown = null; this.paintLink = null; this.driver = null; this.site = null;
    root.empty();
    root.addClass('tvj-dashboard');
    root.addClass('tvj-music');
    root.addClass('vm-music');
    const bg = root.createDiv({ cls: 'vm-bg', attr: { 'aria-hidden': 'true' } });
    this.bg = { layers: [bg.createEl('img', { attr: { alt: '' } }), bg.createEl('img', { attr: { alt: '' } })], on: false, art: null };
    const head = root.createDiv({ cls: 'tvj-head' });
    plugin.renderNav(head, MUSIC_VIEW_TYPE);
    const screen = this.screen = root.createDiv({ cls: 'vm-screen' });
    this.lyr = null; this.libEl = null; this.pill = null; this.backCover = null;
    this.mountVolume(screen);
    const player = screen.createDiv({ cls: 'vm-player' });
    const panel = screen.createDiv({ cls: 'vm-panel' });
    const back = panel.createEl('button', { cls: 'vm-back', attr: { 'aria-label': tx('Back to the player') } });
    this.backCover = back.createEl('img', { attr: { alt: '', src: NOTE_COVER } });
    back.addEventListener('click', () => { this.panelOpen = false; this.showPanel(); });
    this.lyr = plugin.mountMusicLyrics(panel, this, () => this.showPanel());
    const col = this.libEl = panel.createDiv({ cls: 'vm-lib' });
    this.mountNow(player);
    this.mountPill(screen);
    // ad-free by default: with yt-dlp the YouTube and SoundCloud tabs play in the link player (no web page, so no ads);
    // YouTube's own page is only used without yt-dlp, or for "Show video"
    const linked = plugin.linkReady() && (source.key === 'youtube' || source.key === 'soundcloud') && !this.forceWeb;

    // where music comes from: a row of words, the one in use underlined (it scrolls sideways on a phone)
    const tabs = col.createDiv({ cls: 'vm-sources', attr: { role: 'tablist', 'aria-label': tx('Music source') } });
    for (const s of MUSIC_SOURCES) {
      const on = s.key === source.key;
      const b = tabs.createEl('button', { cls: `vm-source vm-mono${on ? ' is-on' : ''}`, text: tx(s.name), attr: { role: 'tab', 'aria-selected': String(on) } });
      b.addEventListener('click', () => { if (!on) smoothly(() => this.pickSource(s.key), 'tab'); });
    }
    const links = ((settings.musicLinks || {})[source.key] || []).filter((link) => !source.owns || source.owns.test(link));
    this.shownKey = linked ? '' : source.key;
    const wantsInput = source.key === 'link' || source.key === 'youtube' || source.key === 'soundcloud';
    const searchable = source.key === 'youtube' && (linked || canBrowse());
    const io = wantsInput ? this.mountInput(col, source.key === 'link' ? 'Paste a link: a song or a playlist (YouTube, SoundCloud…)' : searchable ? 'Paste a YouTube link, or type to search' : source.hint, source.key === 'link' || searchable || linked) : null;
    const body = col.createDiv({ cls: 'vm-body' });
    this.listsHost = col.createDiv({ cls: 'vm-section vm-lists' });
    const upNext = col.createDiv({ cls: 'vm-section vm-upnext' });
    this.paintPlaylists();

    if (source.key === 'link' || linked) this.renderLink(body, upNext, io, linked ? source.key : 'link');
    else if (source.key === 'radio') this.renderRadio(body);
    else if (source.key === 'files') this.renderFiles(body);
    else if (source.key === 'soundcloud') this.renderSoundCloud(body, source, links, io);
    else if (canBrowse() && source.key === 'youtube') this.renderYouTubePlayer(body, upNext, source, links, io);
    else this.renderEmbed(body, source, links, io);
    if (canBrowse() && !plugin.linkReady() && (source.key === 'youtube' || source.key === 'soundcloud')) body.createEl('p', { cls: 'vm-note', text: tx('For music without ads, set the yt-dlp path in the plugin settings.') });
    this.libInput = io ? io.input : null;
    this.showPanel();
    this.markPlaying();
    if (this.focusInput) { this.focusInput = false; if (this.libInput) this.libInput.focus(); }
    if (y) root.scrollTop = y;
  }

  async pickSource(key) {
    this.plugin.settings.musicSource = key;
    await this.plugin.saveData(this.plugin.settings);
    this.render();
  }

  /** "Show video": YouTube's own page (with its ads) takes over from the ad-free link player, from this song. */
  async showVideo() {
    const plugin = this.plugin, now = plugin.nowPlaying;
    const source = MUSIC_SOURCES.find((x) => x.key === 'youtube');
    if (!now || !now.link) return;
    this.forceWeb = true;
    plugin.settings.musicSource = 'youtube';
    plugin.settings.musicLinks = { ...(plugin.settings.musicLinks || {}), youtube: [now.link, ...(((plugin.settings.musicLinks || {}).youtube) || []).filter((x) => x !== now.link)].slice(0, 12) };
    this.autoplayOnce = true;
    await plugin.saveData(plugin.settings);
    this.render();
  }
  /** Back from the video: the song goes on ad-free in the link player, at the same second. */
  hideVideo() {
    this.forceWeb = false;
    this.plugin.handOffMusic();
    this.render();
  }

  async openLink(source, link) {
    // with yt-dlp a link plays ad-free in the link player, not in the service's own page (unless the video is shown)
    if (this.plugin.linkReady() && !this.forceWeb && (source.key === 'youtube' || source.key === 'soundcloud' || musicSourceOf(link))) { this.plugin.linkOpen(link, 'play'); return; }
    // a link from another service opens under that service's tab
    const owner = MUSIC_SOURCES.find((x) => x.owns && x.owns.test(link));
    if (owner && owner !== source) {
      this.plugin.settings.musicSource = owner.key;
      source = owner;
    }
    if ((this.site || this.driver) && this.siteKey === source.key && this.shownKey === source.key && owner) {
      // the service's page is already up: just go there, without redrawing (the music keeps playing)
      if (source.key === 'youtube' && this.driver) this.driver.navigate(link); else this.site.setAttribute('src', link);
      const kept = ((this.plugin.settings.musicLinks || {})[source.key] || []);
      this.plugin.settings.musicLinks = { ...(this.plugin.settings.musicLinks || {}), [source.key]: [link, ...kept.filter((x) => x !== link)].slice(0, 12) };
      await this.plugin.saveData(this.plugin.settings);
      return;
    }
    if (!owner && !source.embed(link)) { notify('That link is not from this service.'); return; }
    const settings = this.plugin.settings;
    const kept = (settings.musicLinks && settings.musicLinks[source.key]) || [];
    settings.musicLinks = { ...(settings.musicLinks || {}), [source.key]: [link, ...kept.filter((x) => x !== link)].slice(0, 12) };
    await this.plugin.saveData(settings);
    this.render();
  }

  async removeLink(source, link) {
    const settings = this.plugin.settings;
    settings.musicLinks = { ...(settings.musicLinks || {}), [source.key]: ((settings.musicLinks || {})[source.key] || []).filter((x) => x !== link) };
    await this.plugin.saveData(settings);
    this.render();
  }

  /** The links used before under a service, as rows (the first one is what is on screen). */
  linkShelf(body, source, links) {
    if (links.length < 2) return;
    musicHead(body, tx('Your links'));
    const list = body.createDiv({ cls: 'vm-list' });
    links.slice(1).forEach((link) => musicRow(list, {
      name: link.replace(/^https?:\/\/(www\.|m\.)?(soundcloud\.com\/)?/, '').slice(0, 80), aria: link,
      play: () => this.openLink(source, link),
      actions: [{ icon: 'x', label: tx('Remove this link'), run: () => this.removeLink(source, link) }],
    }));
  }

  // ---- Paste a link: the sound of the link, played by the plugin itself ----
  /** `mode`: 'link' (the Paste link tab), or 'youtube' / 'soundcloud' (those tabs, played here when yt-dlp is ready:
   *  a link plays ad-free; on the YouTube tab, words are searched with yt-dlp). */
  renderLink(body, upNext, io, mode = 'link') {
    const plugin = this.plugin;
    const resultsBox = mode === 'youtube' ? body.createDiv({ cls: 'vm-results' }) : null;
    let searching = 0;
    const search = async (words) => {
      const turn = ++searching;
      resultsBox.empty();
      resultsBox.createEl('p', { cls: 'vm-note', text: tx('Searching YouTube…') });
      const found = (await plugin.streamInfo(`ytsearch15:${words}`)).items;
      if (turn !== searching || !resultsBox.isConnected) return;
      resultsBox.empty();
      if (!found.length) { resultsBox.createEl('p', { cls: 'vm-note', text: tx('Nothing found.') }); return; }
      musicHead(resultsBox, tx('Results'), [[tx('Close'), () => { searching++; resultsBox.empty(); }]]);
      const list = resultsBox.createDiv({ cls: 'vm-list' });
      for (const item of found) musicRow(list, {
        name: item.title || item.link, sub: [item.by, item.duration ? musicClock(item.duration) : ''].filter(Boolean).join(' · '), thumb: item.cover,
        play: () => { plugin.linkOpen(item.link, 'play'); },
        actions: [{ text: '+', label: tx('Add to the queue'), run: () => plugin.linkOpen(item.link, 'queue') }],
      });
    };
    io.submit = (toQueue) => {
      const v = io.input.value.trim();
      if (!v) return;
      if (!/^https?:\/\//i.test(v)) {
        if (mode === 'youtube') { io.input.value = ''; search(v); return; }
        notify('Paste a link that starts with http.');
        return;
      }
      io.input.value = '';
      if (resultsBox) { searching++; resultsBox.empty(); }
      plugin.linkOpen(v, toQueue ? 'queue' : 'play');
    };
    if (!plugin.linkReady()) {
      body.createEl('p', { cls: 'vm-note', text: tx('This needs yt-dlp on this computer (see the plugin settings). On a phone, use the YouTube or SoundCloud tab.') });
      return;
    }
    // with nothing loaded: a way to start in one tap, the radio's moods
    const starts = body.createDiv({ cls: `vm-starts${mode === 'link' ? '' : ' is-hidden'}` });
    musicHead(starts, tx('Start with radio'));
    const moods = starts.createDiv({ cls: 'vm-moods' });
    for (const t of RADIO_TAGS) {
      vkPick(moods, t.charAt(0).toUpperCase() + t.slice(1), null, { cls: 'vm-mood' }).addEventListener('click', async () => {
        plugin.settings.radioTag = t;
        await plugin.saveData(plugin.settings);
        smoothly(() => this.pickSource('radio'), 'tab');
      });
    }
    body.createEl('p', { cls: 'vm-note', text: tx('The sound comes straight from the link, read on this computer by yt-dlp: no ads and no sign-in. A playlist link is opened into its songs.') });
    if (mode === 'soundcloud') body.createEl('p', { cls: 'vm-note', text: tx(MUSIC_SOURCES.find((x) => x.key === 'soundcloud').hint) });

    let shown = '';
    const paint = () => {
      if (!upNext.isConnected) { plugin.nowListeners.delete(paint); return; }
      const q = plugin.linkState();
      const item = q.items[q.index];
      starts.toggleClass('is-hidden', mode !== 'link' || !!item || !!plugin.linkLoading);
      const sign = `${q.index}|${q.items.map((x) => `${x.link}${x.title}`).join('|')}`;
      if (sign === shown) return;
      shown = sign;
      upNext.empty();
      if (q.items.length < 2) return;
      musicHead(upNext, `${tx('Up next')} · ${q.items.length}`, [[tx('Clear'), () => { q.items = item ? [item] : []; q.index = 0; plugin.saveLinkQueue(); paint(); }]]);
      const list = upNext.createDiv({ cls: 'vm-list' });
      q.items.forEach((x, i) => musicRow(list, {
        name: x.title || x.link.replace(/^https?:\/\/(www\.|m\.)?/, ''),
        sub: [x.by, isCollectionLink(x.link) ? tx('Playlist') : '', x.duration ? musicClock(x.duration) : ''].filter(Boolean).join(' · '),
        thumb: x.cover, on: i === q.index, play: () => plugin.linkPlayAt(i),
        actions: i === q.index ? [] : [{ icon: 'x', label: tx('Remove from the queue'), run: () => { q.items.splice(i, 1); if (i < q.index) q.index--; plugin.saveLinkQueue(); paint(); } }],
      }));
    };
    this.paintLink = paint;
    plugin.nowListeners = plugin.nowListeners || new Set();
    plugin.nowListeners.add(paint);
    this.register(() => plugin.nowListeners.delete(paint));
    paint();
  }

  // ---- Radio ----
  async loadStations(tag) {
    const url = `${RADIO_API}?tag=${encodeURIComponent(tag)}&limit=40&order=clickcount&reverse=true&hidebroken=true&is_https=true`;
    const rows = (await requestUrl({ url, headers: { 'User-Agent': 'Vision-Obsidian' } })).json;
    const seen = new Set();
    return (Array.isArray(rows) ? rows : [])
      .filter((r) => r && r.name && /^https:\/\//.test(String(r.url_resolved || '')) && !seen.has(r.stationuuid) && seen.add(r.stationuuid))
      .map((r) => ({ id: String(r.stationuuid), name: String(r.name).trim().slice(0, 80), url: String(r.url_resolved), country: String(r.countrycode || ''), bitrate: Number(r.bitrate) || 0 }));
  }

  async toggleSaved(station) {
    const settings = this.plugin.settings;
    const saved = settings.radioSaved || [];
    settings.radioSaved = saved.some((x) => x.id === station.id) ? saved.filter((x) => x.id !== station.id) : [...saved, { id: station.id, name: station.name, url: station.url, country: station.country, bitrate: station.bitrate }].slice(-40);
    await this.plugin.saveData(settings);
    this.render();
  }

  renderRadio(body) {
    const settings = this.plugin.settings;
    const tag = RADIO_TAGS.includes(settings.radioTag) ? settings.radioTag : RADIO_TAGS[0];
    const saved = settings.radioSaved || [];
    const p = this.plugin.panePlaying;
    const row = (list, station, from) => {
      const kept = saved.some((x) => x.id === station.id);
      musicRow(list, {
        name: station.name, sub: [station.country, station.bitrate ? `${station.bitrate}k` : ''].filter(Boolean).join(' · '),
        id: station.id, on: !!(p && p.id === station.id), play: () => this.playStation(station, from),
        actions: [{ text: kept ? '★' : '☆', cls: kept ? 'is-on' : '', label: tx(kept ? 'Remove from your stations' : 'Keep this station'), run: () => this.toggleSaved(station) }],
      });
    };
    if (saved.length) {
      musicHead(body, tx('Your stations'));
      const mine = body.createDiv({ cls: 'vm-list' });
      saved.forEach((station) => row(mine, station, saved));
    }
    const moods = body.createDiv({ cls: 'vm-moods' });
    for (const t of RADIO_TAGS) {
      vkToggle(moods, t, t === tag, async () => { settings.radioTag = t; await this.plugin.saveData(settings); this.render(); }, { cls: 'vm-mood' });
    }
    const list = body.createDiv({ cls: 'vm-list' });
    const note = body.createEl('p', { cls: 'vm-note', text: tx('Loading stations…') });
    this.stations = this.stations || {};
    const show = (stations) => {
      if (!list.isConnected) return;
      note.setText(tx(stations.length ? 'Stations come from Radio Browser, an open directory. Each station plays its own stream.' : 'No stations found for this style.'));
      stations.forEach((station) => row(list, station, stations));
      this.markPlaying();
    };
    if (this.stations[tag]) show(this.stations[tag]);
    else this.loadStations(tag).then((stations) => { this.stations[tag] = stations; show(stations); }).catch(() => { if (note.isConnected) note.setText(tx('The station list could not be loaded. Check your connection.')); });
  }

  // ---- My music: the files in the Music folder of your journal ----
  async addFiles(picked) {
    await this.plugin.ensureFolder(this.folder());
    let added = 0;
    for (const file of picked) {
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      if (!MUSIC_EXTS.includes(ext)) { notify(`Not a music file: ${file.name}`); continue; }
      if (file.size > 60 * 1024 * 1024) { notify(`Too large (over 60 MB): ${file.name}`); continue; }
      const base = safeName(file.name.replace(/\.[^.]+$/, '')) || 'Track';
      let path = normalizePath(`${this.folder()}/${base}.${ext}`);
      for (let n = 2; this.app.vault.getAbstractFileByPath(path); n++) path = normalizePath(`${this.folder()}/${base} ${n}.${ext}`);
      await this.app.vault.createBinary(path, await file.arrayBuffer());
      added++;
    }
    if (added) this.render();
  }

  renderFiles(body) {
    const plugin = this.plugin;
    const list = this.files();
    const input = body.createEl('input', { attr: { type: 'file', accept: 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.opus', multiple: 'true', hidden: 'true' } });
    input.addEventListener('change', () => { if (input.files && input.files.length) this.addFiles([...input.files]); });
    musicHead(body, `${tx('My music')}${list.length ? ` · ${list.length}` : ''}`, [[tx('Add music'), () => input.click()]]);
    if (!list.length) {
      body.createEl('p', { cls: 'vm-note', text: tx('Add your own music files to build a playlist. They are kept in the Music folder of your journal.') });
      return;
    }
    const tracks = body.createDiv({ cls: 'vm-list' });
    const p = plugin.panePlaying;
    list.forEach((file, i) => musicRow(tracks, {
      name: file.basename, number: String(i + 1).padStart(2, '0'), id: file.path, on: !!(p && p.id === file.path), play: () => this.playFile(i),
      actions: [{ icon: 'x', label: `${tx('Remove')} ${file.basename}`, run: async () => {
        if (!(await labAsk(`Remove "${file.basename}" from your music? The file goes to the trash.`, { yes: labSay('Remove', 'Gỡ') }))) return;
        const now = plugin.panePlaying;
        if (now && now.id === file.path) { if (plugin.paneEl) { plugin.paneEl.pause(); plugin.paneEl.removeAttribute('src'); } plugin.panePlaying = null; plugin.setNowPlaying(null); }
        await this.app.vault.trash(file, true);
        this.render();
      } }],
    }));
  }

  // ---- SoundCloud: its own player (no sign-in) for a pasted track, playlist or profile ----
  renderSoundCloud(body, source, links, io) {
    const go = () => { const v = io.input.value.trim(); if (v) { this.openLink(source, v); io.input.value = ''; } };
    io.submit = go;
    if (!links.length) {
      body.createEl('p', { cls: 'vm-note', text: tx('Paste a SoundCloud link: a track, a playlist or a profile. Public tracks play without signing in; Go+ tracks play a 30-second preview.') });
      return;
    }
    this.plugin.claimMusic('soundcloud'); // the player starts at once
    const stage = body.createDiv({ cls: 'vm-stage is-soundcloud' });
    this.autoplayOnce = false;
    const frame = stage.createEl('iframe', { attr: { src: source.embed(links[0]), allow: 'autoplay; encrypted-media', title: 'SoundCloud', scrolling: 'no' } });
    this.followSoundCloud(frame);
    this.linkShelf(body, source, links);
  }

  /** Listens to the SoundCloud player in `frame` and reports what it plays (title, artist, cover, position), with
   *  keys that drive it, to the plugin. The player plays on its own; this only listens and steers. */
  followSoundCloud(frame) {
    const plugin = this.plugin;
    const w = soundCloudWidget(frame);
    const E = SC_EVENTS;
    plugin.scWidget = w;
    this.register(() => { if (plugin.scWidget === w) plugin.scWidget = null; w.destroy(); });
    let sound = null, playing = false, time = 0;
    const wantVolume = () => { const v = Number(plugin.settings.musicVolume); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; };
    const report = () => {
      if (!frame.isConnected) return;
      if (!sound) { if (plugin.nowPlaying && plugin.nowPlaying.source === 'soundcloud') plugin.setNowPlaying(null); return; }
      if (!playing && plugin.otherPlays('soundcloud')) return; // something else plays: this one stays out of the now-playing
      const cover = String(sound.artwork_url || (sound.user && sound.user.avatar_url) || '').replace('-large', '-t500x500');
      plugin.nowStamp = Date.now();
      plugin.setNowPlaying({ source: 'soundcloud', title: sound.title || 'SoundCloud', by: (sound.user && sound.user.username) || '', cover, link: sound.permalink_url || '', playing, time: Math.floor(time), duration: Math.floor((sound.duration || 0) / 1000) }, {
        toggle: () => w.toggle(),
        previous: () => { if (!plugin.advancePlaylist(-1)) w.prev(); },
        next: () => lastInSet((last) => { if (plugin.advancePlaylist(1, last)) return; w.next(); }),
        seek: (share) => w.seekTo(Math.round(share * (sound.duration || 0))),
        volume: (share) => plugin.setMusicVolume(share),
      });
    };
    const current = () => w.getCurrentSound((s) => { sound = s || null; report(); });
    const lastInSet = (then) => w.getSounds((list) => w.getCurrentSoundIndex((i) => then(!Array.isArray(list) || list.length <= 1 || i >= list.length - 1)));
    w.bind(E.READY, () => { w.setVolume(Math.round(wantVolume() * 100)); current(); });
    w.bind(E.PLAY, () => { playing = true; plugin.claimMusic('soundcloud'); current(); });
    w.bind(E.PAUSE, () => { playing = false; report(); track(); });
    w.bind(E.FINISH, () => { playing = false; report(); lastInSet((last) => plugin.advancePlaylist(1, last)); });
    w.bind(E.SEEK, (e) => { time = (e.currentPosition || 0) / 1000; report(); });
    let last = 0;
    // the glow follows the song's beat map, by the widget's time
    const track = () => { const link = sound && sound.permalink_url; if (link) beatTrack(link, beatClock(time, playing), () => plugin.songBytes(link)); };
    w.bind(E.PLAY_PROGRESS, (e) => {
      time = (e.currentPosition || 0) / 1000;
      track();
      if (Date.now() - last > 1000) { last = Date.now(); report(); }
    });
  }

  /** Elsewhere (a phone, the web): the service's small player, from a pasted link; the links used stay below. */
  renderEmbed(body, source, links, io) {
    io.submit = () => { const v = io.input.value.trim(); if (v) this.openLink(source, v); };
    if (!links.length) { body.createEl('p', { cls: 'vm-note', text: tx(source.hint) }); return; }
    const stage = body.createDiv({ cls: `vm-stage is-${source.key}` });
    stage.createEl('iframe', { attr: { src: source.embed(links[0]), allow: 'autoplay; encrypted-media; clipboard-write; fullscreen; picture-in-picture', referrerpolicy: 'strict-origin-when-cross-origin', title: source.name, loading: 'lazy' } });
    this.linkShelf(body, source, links);
  }

  /** YouTube as a music player. The page itself plays tucked away (the way a tab plays in the background); "Show
   *  video" brings it into view. Nothing is downloaded and the page is not changed: it is only asked to play, pause,
   *  skip, seek and search, and what it plays (advertisements included) is YouTube's own. What plays is shown by the
   *  now-playing block above. Everything here updates in place: redrawing the screen would restart the page. */
  renderYouTubePlayer(body, upNext, source, links, io) {
    const plugin = this.plugin, settings = plugin.settings;
    const save = () => plugin.saveData(settings);
    const watch = (id) => `https://www.youtube.com/watch?v=${id}`;
    if (!Array.isArray(settings.ytQueue)) settings.ytQueue = [];

    const resultsBox = body.createDiv({ cls: 'vm-results' });
    // Opening the screen does not start the last song by itself (YouTube would autoplay it): the page opens blank and
    // the song waits in the now-playing block until Play. Settings -> "Resume music when the Music pane opens" brings it back.
    const autoplay = !!this.autoplayOnce;
    this.autoplayOnce = false;
    const resume = !!settings.musicResume;
    const lastTarget = links.length ? youtubeTarget(links[0]) : null;
    let waiting = !resume && lastTarget && lastTarget.video ? lastTarget.video : '';
    const firstPage = resume && links[0] ? links[0] : 'about:blank';

    const stage = body.createDiv({ cls: 'tvj-music-site tvj-player-page vm-page is-away' });
    const site = document.createElement('webview');
    site.setAttribute('src', firstPage);
    site.setAttribute('partition', 'persist:tvj-music');
    site.setAttribute('useragent', navigator.userAgent.replace(/\s?(obsidian|Electron)\/[\d.]+/gi, ''));
    stage.appendChild(site);
    this.site = site;
    this.siteKey = source.key;
    const show = (on) => {
      stage.classList.toggle('is-away', !on);
      if (this.paintNow) this.paintNow();
    };
    let ready = false;
    site.addEventListener('dom-ready', () => { ready = true; });
    const ask = (code) => (ready ? site.executeJavaScript(code, true).catch(() => null) : Promise.resolve(null));
    const navigate = (url) => site.setAttribute('src', url);
    const alive = () => site.isConnected;
    this.driver = { navigate };
    this.ytShow = () => show(stage.classList.contains('is-away'));
    this.ytShown = () => !stage.classList.contains('is-away');
    const go = (id) => {
      plugin.claimMusic('youtube');
      settings.musicLinks = { ...(settings.musicLinks || {}), youtube: [watch(id), ...((settings.musicLinks || {}).youtube || []).filter((x) => x !== watch(id))].slice(0, 12) };
      save();
      ended = '';
      asked = Date.now();
      navigate(watch(id));
    };

    // ---- the queue: plays on by itself when a video ends ----
    const titleOf = async (id) => {
      // the video's real title, from YouTube's own "oEmbed" address (made for showing a link's title)
      try {
        const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch(id))}`;
        const data = (await requestUrl({ url })).json;
        return data && data.title ? { title: String(data.title).slice(0, 160), by: String(data.author_name || '').slice(0, 80) } : null;
      } catch (e) {
        return null;
      }
    };
    const paintQueue = () => {
      upNext.empty();
      const queue = settings.ytQueue;
      if (!queue.length) return;
      musicHead(upNext, `${tx('Up next')} · ${queue.length}`, [[tx('Clear'), () => { settings.ytQueue = []; save(); paintQueue(); }]]);
      const list = upNext.createDiv({ cls: 'vm-list' });
      queue.forEach((item, i) => musicRow(list, {
        name: item.title || watch(item.id), sub: item.by, thumb: `https://i.ytimg.com/vi/${item.id}/default.jpg`, on: !!(state && state.id === item.id),
        play: () => go(item.id),
        actions: [{ icon: 'x', label: tx('Remove from the queue'), run: () => { settings.ytQueue = settings.ytQueue.filter((_x, k) => k !== i); save(); paintQueue(); } }],
      }));
    };
    const enqueue = async (id, known) => {
      if (settings.ytQueue.some((x) => x.id === id)) return;
      const item = { id, title: known && known.title ? known.title : '', by: known && known.by ? known.by : '' };
      settings.ytQueue = [...settings.ytQueue, item].slice(-100);
      save();
      paintQueue();
      if (!item.title) {
        const got = await titleOf(id);
        if (got) { item.title = got.title; item.by = got.by; save(); paintQueue(); }
      }
    };
    /** The queue item after the one playing (the first one when what plays is not in the queue). */
    const following = () => {
      const queue = settings.ytQueue;
      if (!queue.length) return null;
      const here = state ? queue.findIndex((x) => x.id === state.id) : -1;
      return here + 1 < queue.length ? queue[here + 1] : null;
    };

    // ---- what the page is playing, read once a second ----
    const wantVolume = () => { const v = Number(plugin.settings.musicVolume); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; };
    // The loudness is set on YouTube's own player, which keeps it from one video to the next and evens out loud
    // and quiet videos itself. Set on the <video> alone it was undone by the player with every new video, so the
    // sound jumped until the next reading put it back. (The <video> is the fallback where there is no player.)
    const setVolume = (share) => ask(`(() => { const s = ${Math.max(0, Math.min(1, share)).toFixed(3)}; const p = document.getElementById('movie_player'); const v = document.querySelector('video'); if (p && p.setVolume) { if (p.unMute) p.unMute(); p.setVolume(Math.round(s * 100)); } else if (v) { v.muted = false; v.volume = s; } })()`);
    const READ = `(() => { const v = document.querySelector('video'); const p = document.getElementById('movie_player'); const m = navigator.mediaSession && navigator.mediaSession.metadata; return { id: new URLSearchParams(location.search).get('v') || '', title: (m && m.title) || document.title.replace(/ - YouTube$/, ''), artist: (m && m.artist) || '', duration: v && isFinite(v.duration) ? v.duration : 0, time: v ? v.currentTime : 0, paused: v ? v.paused : true, ended: v ? v.ended : false, volume: p && p.getVolume ? (p.isMuted && p.isMuted() ? 0 : p.getVolume() / 100) : v ? (v.muted ? 0 : v.volume) : -1, ad: !!document.querySelector('.ad-showing') }; })()`;
    let state = null;
    let ended = ''; // the video whose end has been acted on already
    let asked = 0; // when a video was last asked for: one that does not start by itself gets one nudge
    let claimed = false;
    const toggle = () => {
      if (waiting && !(state && state.id)) { const id = waiting; waiting = ''; go(id); return; }
      ask(`(() => { const v = document.querySelector('video'); if (v) { if (v.paused) v.play(); else v.pause(); } })()`).then(() => ask(READ).then(paint));
    };
    const next = () => {
      // a playlist first; inside a YouTube playlist link, YouTube's own Next; then the queue
      if (plugin.advancePlaylist(1)) return;
      const item = plugin.playlistRun ? null : following();
      if (item) go(item.id);
      else ask(`(() => { const b = document.querySelector('.ytp-next-button'); if (b) b.click(); })()`);
    };
    const previous = () => {
      const queue = settings.ytQueue;
      const here = state ? queue.findIndex((x) => x.id === state.id) : -1;
      if (state && state.time <= 4 && plugin.playlistRun && plugin.advancePlaylist(-1)) return;
      if (state && state.time <= 4 && here > 0 && !plugin.playlistRun) { go(queue[here - 1].id); return; }
      ask(`(() => { const v = document.querySelector('video'); const b = document.querySelector('.ytp-prev-button'); if (v && v.currentTime > 4) v.currentTime = 0; else if (b && b.offsetParent) b.click(); else if (v) v.currentTime = 0; })()`);
    };
    const controls = {
      toggle, previous, next, volume: (share) => plugin.setMusicVolume(share),
      seek: (share) => { if (state && state.duration) ask(`(() => { const v = document.querySelector('video'); if (v) v.currentTime = ${(share * state.duration).toFixed(2)}; })()`); },
    };
    this.ytControl = {
      pause: () => ask(`(() => { const v = document.querySelector('video'); if (v && !v.paused) v.pause(); })()`),
      volume: setVolume,
    };
    function paint(st) {
      const changed = !state || !st || state.id !== st.id;
      state = st;
      if (!st || !st.id) return;
      waiting = '';
      const art = `https://i.ytimg.com/vi/${st.id}/hqdefault.jpg`;
      // during an advertisement the page names the advertisement, not the song: say so plainly
      const name = st.ad ? tx('Advertisement') : st.title;
      const by = st.ad ? '' : st.artist;
      if (!st.ad) beatTrack(watch(st.id), beatClock(st.time, !st.paused), () => plugin.songBytes(watch(st.id)));
      // a paused page does not take the now-playing from something else that plays
      if (!(st.paused && plugin.otherPlays('youtube'))) {
        if (!st.paused && !claimed) plugin.claimMusic('youtube');
        claimed = !st.paused;
        plugin.setNowPlaying({ source: 'youtube', title: name, by, cover: art, link: st.ad ? '' : watch(st.id), playing: !st.paused, time: Math.floor(st.time), duration: Math.floor(st.duration) }, controls);
      }
      // the page sets its own loudness again with each new video: bring it back to the one chosen here
      if (st.volume >= 0 && Math.abs(st.volume - wantVolume()) > 0.02) setVolume(wantVolume());
      if (changed) paintQueue();
      if (asked && !st.paused) asked = 0;
      if (asked && st.paused && st.time < 1 && Date.now() - asked > 3000) {
        asked = 0;
        ask(`(() => { const v = document.querySelector('video'); if (v && v.paused) v.play().catch(() => {}); })()`);
      }
      // a playlist or the queue has a next song: YouTube's own "Up next" autoplay is switched off, so a video's end is
      // ours to follow. With nothing of ours to play next it is left on, so the music goes on (a review or a long
      // look at the journal often outlasts a song)
      if (changed && !st.ad) {
        const ours = !!plugin.playlistRun || !!following();
        ask(`(() => { const b = document.querySelector('.ytp-autonav-toggle-button[aria-checked="${ours}"]'); if (b) b.click(); })()`);
      }
      // a video the playlist did not start (a search result, the queue, YouTube's own page) ends the playlist run
      const run = plugin.playlistRun;
      if (run && changed && !st.ad && Date.now() - (plugin.playlistRunAt || 0) > 8000) {
        const list = plugin.playlists().find((p) => p.id === run.id);
        const item = list && list.items[run.index];
        const target = item ? youtubeTarget(item.link) : null;
        if (target && target.video && !target.list && target.video !== st.id) plugin.playlistRun = null;
      }
      // the video is over (and it was not an advertisement): the playlist goes on, or else the queue
      if (!st.ad && st.duration > 0 && (st.ended || st.time >= st.duration - 0.6) && ended !== st.id) {
        ended = st.id;
        if (!plugin.advancePlaylist(1)) {
          const item = plugin.playlistRun ? null : following();
          if (item) go(item.id);
        }
      }
    }
    if (waiting) {
      // the last song waits, paused, in the now-playing block until Play
      const wait = (k) => {
        if (!waiting || (state && state.id) || plugin.otherPlays('youtube')) return;
        const n = plugin.nowPlaying;
        if (n && !n.resumable && n.source !== 'youtube') return;
        plugin.setNowPlaying({ source: 'youtube', resumable: true, title: (k && k.title) || '', by: (k && k.by) || '', cover: `https://i.ytimg.com/vi/${waiting}/hqdefault.jpg`, link: watch(waiting), playing: false, time: 0, duration: 0 }, controls);
      };
      const known = settings.ytQueue.find((x) => x.id === waiting);
      if (known && known.title) wait(known);
      else { wait(null); titleOf(waiting).then(wait); }
    }
    this.ytTimer = window.setInterval(() => { if (alive()) ask(READ).then(paint); else window.clearInterval(this.ytTimer); }, 1000);
    this.registerInterval(this.ytTimer);

    // ---- search: YouTube's own search page is opened in the pane, and its results are listed here ----
    const LIST = `(() => [...document.querySelectorAll('ytd-video-renderer')].slice(0, 20).map((el) => { const a = el.querySelector('a#video-title'); const id = a ? (new URL(a.href, location.href).searchParams.get('v') || '') : ''; const by = el.querySelector('ytd-channel-name a, #channel-name a'); const len = el.querySelector('ytd-thumbnail-overlay-time-status-renderer, .badge-shape-wiz__text'); return { id, title: a ? (a.getAttribute('title') || a.textContent || '').trim() : '', by: by ? by.textContent.trim() : '', length: len ? len.textContent.trim().split(/\\s*\\n\\s*/)[0] : '' }; }).filter((x) => x.id && x.title))()`;
    let searching = 0;
    const search = (words) => {
      const turn = ++searching;
      resultsBox.empty();
      resultsBox.createEl('p', { cls: 'vm-note', text: tx('Searching YouTube…') });
      const playing = state && !state.paused;
      navigate(`https://www.youtube.com/results?search_query=${encodeURIComponent(words)}`);
      let tries = 0;
      const look = () => {
        if (turn !== searching || !alive()) return;
        ask(LIST).then((found) => {
          if (turn !== searching) return;
          if ((!found || !found.length) && ++tries < 12) { window.setTimeout(look, 700); return; }
          resultsBox.empty();
          if (!found || !found.length) {
            // the page did not give a list we can read: show YouTube's own page to pick from
            resultsBox.createEl('p', { cls: 'vm-note', text: tx('Pick a video on the YouTube page below.') });
            show(true);
            return;
          }
          musicHead(resultsBox, tx('Results'), [[tx('Close'), () => { searching++; resultsBox.empty(); }]]);
          const list = resultsBox.createDiv({ cls: 'vm-list' });
          for (const item of found) musicRow(list, {
            name: item.title, sub: [item.by, item.length].filter(Boolean).join(' · '), thumb: `https://i.ytimg.com/vi/${item.id}/default.jpg`,
            play: () => go(item.id),
            actions: [{ text: '+', label: tx('Add to the queue'), run: () => enqueue(item.id, item) }],
          });
        });
      };
      window.setTimeout(look, 1200);
      if (playing) notify('The search uses the player\'s page, so the song stopped. Pick a result to go on.');
    };

    io.submit = (toQueue) => {
      const text = io.input.value.trim();
      if (!text) return;
      const target = youtubeTarget(text) || (/^[\w-]{11}$/.test(text) ? { video: text, list: '' } : null);
      if (!target) { search(text); return; }
      io.input.value = '';
      if (target.video && toQueue) { enqueue(target.video); return; }
      if (target.video && !target.list) { go(target.video); return; }
      // a playlist: YouTube's own page runs it
      const link = /^https?:\/\//.test(text) ? text : watch(target.video);
      this.openLink(source, link);
    };

    paintQueue();
    if (this.forceWeb) show(true);
    // a song picked from a playlist (or reached by Next) starts at once, with the same nudge a picked video gets
    if (autoplay && links[0]) {
      const t = youtubeTarget(links[0]);
      waiting = '';
      if (t && t.video && !t.list) go(t.video);
      else { plugin.claimMusic('youtube'); asked = Date.now(); navigate(links[0]); }
    }
  }
}

/** Your playlists, in a dialog over whatever is playing: changing them never restarts the song. */
class PlaylistsModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.openList = plugin.lastPlaylist || FAV_ID;
  }
  onOpen() {
    this.modalEl.addClass('tvj-playlists-modal');
    this.plugin.playlistModals = this.plugin.playlistModals || new Set();
    this.plugin.playlistModals.add(this);
    this.render();
  }
  onClose() {
    if (this.plugin.playlistModals) this.plugin.playlistModals.delete(this);
    this.contentEl.empty();
  }
  render() {
    const root = this.contentEl;
    root.empty();
    accentTitle(root, 'h2', 'Playlists', undefined, 'Playlists');
    this.renderPlaylists(root);
    this.plugin.lastPlaylist = this.openList;
  }

  /** Playlists: Favorites and your own, each a list of YouTube and SoundCloud links. An item can be a whole playlist
   *  of yours on YouTube or SoundCloud: it plays in its own order. */
  renderPlaylists(root) {
    const plugin = this.plugin;
    const lists = plugin.playlists();
    if (!lists.some((p) => p.id === this.openList)) this.openList = lists[0].id;
    const list = lists.find((p) => p.id === this.openList);
    const wrap = root.createDiv({ cls: 'tvj-playlists' });
    const side = wrap.createDiv({ cls: 'tvj-playlists-side' });
    for (const p of lists) {
      const b = side.createEl('button', { cls: `tvj-playlist-pick ${p.id === list.id ? 'is-active' : ''}`, attr: { 'aria-pressed': String(p.id === list.id) } });
      setIcon(b.createSpan({ cls: 'tvj-playlist-icon' }), p.id === FAV_ID ? 'heart' : 'list-music');
      b.createSpan({ cls: 'tvj-music-name', text: p.id === FAV_ID ? tx('Favorites') : p.name });
      b.createSpan({ cls: 'tvj-music-n', text: String(p.items.length) });
      b.addEventListener('click', () => { this.openList = p.id; rerender(this); });
    }
    side.createEl('button', { text: '+ New playlist', cls: 'tvj-playlist-new' }).addEventListener('click', () => {
      new TextPromptModal(this.app, 'Playlist name', '', async (name) => { const p = await plugin.createPlaylist(name); if (p) { this.openList = p.id; this.render(); } }).open();
    });

    const main = wrap.createDiv({ cls: 'tvj-playlists-main' });
    const head = main.createDiv({ cls: 'tvj-player-head' });
    head.createDiv({ cls: 'tvj-card-title', text: list.id === FAV_ID ? tx('Favorites') : list.name });
    const tools = head.createDiv({ cls: 'tvj-options' });
    if (list.items.length) {
      tools.createEl('button', { text: 'Play all', cls: 'mod-cta' }).addEventListener('click', () => plugin.playMusicItem(list.items[0], { id: list.id, index: 0 }));
      tools.createEl('button', { text: 'Shuffle' }).addEventListener('click', async () => {
        for (let i = list.items.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list.items[i], list.items[j]] = [list.items[j], list.items[i]]; }
        await plugin.savePlaylists();
        plugin.playMusicItem(list.items[0], { id: list.id, index: 0 });
      });
    }
    if (list.id !== FAV_ID) {
      tools.createEl('button', { text: 'Rename' }).addEventListener('click', () => new TextPromptModal(this.app, 'Playlist name', list.name, async (name) => {
        const clean = String(name || '').trim().slice(0, 60);
        if (clean) { list.name = clean; await plugin.savePlaylists(); }
      }).open());
      tools.createEl('button', { text: 'Delete' }).addEventListener('click', async () => {
        if (!(await labAsk(`Delete the playlist "${list.name}"? The songs stay on YouTube and SoundCloud.`, { yes: labSay('Delete playlist', 'Xoá playlist') }))) return;
        plugin.settings.playlists = lists.filter((p) => p.id !== list.id);
        this.openList = FAV_ID;
        await plugin.savePlaylists();
      });
    }

    const bar = main.createDiv({ cls: 'tvj-options tvj-youtube-bar' });
    const input = bar.createEl('input', { type: 'text', cls: 'tvj-prompt', attr: { placeholder: 'Paste a YouTube or SoundCloud link: a song or a whole playlist', 'aria-label': 'Paste a YouTube or SoundCloud link' } });
    const add = async () => { const link = input.value.trim(); if (!link) return; input.value = ''; await plugin.addLinkToPlaylist(list.id, link); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });
    bar.createEl('button', { text: 'Add', cls: 'mod-cta' }).addEventListener('click', add);
    const playing = plugin.nowItem();
    if (playing) bar.createEl('button', { text: 'Add what is playing' }).addEventListener('click', () => plugin.addToPlaylist(list.id, playing));

    if (!list.items.length) {
      main.createEl('p', { cls: 'tvj-muted', text: list.id === FAV_ID
        ? 'Press the heart while a song plays (here or on the lobby\'s music card) to keep it here.'
        : 'Add songs by link, or a whole playlist of yours from YouTube or SoundCloud: it plays in its own order.' });
      return;
    }
    const rows = main.createDiv({ cls: 'tvj-music-list' });
    const run = plugin.playlistRun;
    list.items.forEach((item, i) => {
      const row = rows.createDiv({ cls: `tvj-music-row ${run && run.id === list.id && run.index === i ? 'is-playing' : ''}` });
      const b = row.createEl('button', { cls: 'tvj-music-track', attr: { 'aria-label': `Play ${item.title}` } });
      const thumb = b.createSpan({ cls: 'tvj-player-thumb tvj-playlist-thumb' });
      if (item.cover) thumb.createEl('img', { attr: { src: item.cover, alt: '', loading: 'lazy' } });
      const words = b.createSpan({ cls: 'tvj-player-words' });
      words.createSpan({ cls: 'tvj-music-name', text: item.title || item.link });
      const source = musicSourceOf(item.link);
      words.createSpan({ cls: 'tvj-music-n', text: [item.by, source ? source.name : '', isCollectionLink(item.link) ? tx('Playlist') : ''].filter(Boolean).join(' · ') });
      b.addEventListener('click', () => plugin.playMusicItem(item, { id: list.id, index: i }));
      if (i > 0) row.createEl('button', { text: '↑', cls: 'tvj-music-remove', attr: { 'aria-label': 'Move up' } }).addEventListener('click', async () => {
        [list.items[i - 1], list.items[i]] = [list.items[i], list.items[i - 1]];
        await plugin.savePlaylists();
      });
      row.createEl('button', { text: '×', cls: 'tvj-music-remove', attr: { 'aria-label': 'Remove from the playlist' } }).addEventListener('click', async () => {
        list.items.splice(i, 1);
        await plugin.savePlaylists();
      });
    });
  }


}

