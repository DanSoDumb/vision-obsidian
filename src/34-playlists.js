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

// A pane for music while you journal: your own files as a playlist, or the player of
// YouTube from a pasted link. It keeps playing while you work in the other panes.
class MusicView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
  }
  getViewType() { return MUSIC_VIEW_TYPE; }
  getDisplayText() { return tx('Music'); }
  getIcon() { return 'music'; }

  async onOpen() {
    this.register(keepLocalized(this.contentEl));
    playEnter(this.contentEl);
    this.render();
  }

  async onClose() {}

  /** YouTube as a music player: the video's cover, its title, a time line and Previous / Play / Next, with a
   *  queue that plays on by itself and a search. The YouTube page itself plays in the pane, tucked away (the way
   *  a tab plays in the background); "Show video" brings it into view. Nothing is downloaded and the page is not
   *  changed: it is only asked to play, pause, skip, seek and search, and what it plays (advertisements
   *  included) is YouTube's own. Everything here updates in place: redrawing the pane would restart the page. */
  renderYouTubePlayer(root, source, links) {
    const settings = this.plugin.settings;
    const save = () => this.plugin.saveData(settings);
    const watch = (id) => `https://www.youtube.com/watch?v=${id}`;
    if (!Array.isArray(settings.ytQueue)) settings.ytQueue = [];

    const bar = root.createDiv({ cls: 'tvj-options tvj-youtube-bar' });
    const input = bar.createEl('input', { type: 'text', cls: 'tvj-prompt', attr: { placeholder: 'Paste a YouTube link, or type to search', 'aria-label': 'Paste a YouTube link, or type to search' } });
    const playButton = musicBarButton(bar, 'Play', 'primary');
    const queueButton = musicBarButton(bar, '+ Queue', 'secondary');

    const card = root.createDiv({ cls: 'tvj-card tvj-player tvj-poster' });
    const cover = card.createEl('img', { cls: 'tvj-player-cover', attr: { alt: '' } });
    const info = card.createDiv({ cls: 'tvj-player-info' });
    const title = info.createDiv({ cls: 'tvj-music-now-title', text: links.length ? '…' : 'Paste a YouTube link above to start.' });
    const artist = info.createDiv({ cls: 'tvj-muted' });
    const line = info.createDiv({ cls: 'tvj-player-line', attr: { role: 'slider', 'aria-label': 'Position in the song', tabindex: '0' } });
    const fill = line.createDiv({ cls: 'tvj-player-fill' });
    const times = info.createDiv({ cls: 'tvj-player-times' });
    const at = times.createSpan({ text: '0:00' });
    const total = times.createSpan({ text: '0:00' });
    const keys = info.createDiv({ cls: 'tvj-options tvj-music-keys' });
    const previous = keys.createEl('button', { text: tx('Previous') });
    const toggle = keys.createEl('button', { text: tx('Play'), cls: 'mod-cta' });
    const next = keys.createEl('button', { text: tx('Next') });
    dressPlayer(card, cover, info, previous, toggle, next);
    const reveal = keys.createEl('button', { text: tx('Show video') });
    this.plugin.mountSaveButtons(keys, this, 'tvj-music-save');
    this.plugin.mountLyrics(info, this, true);

    const resultsBox = root.createDiv({ cls: 'tvj-player-results' });
    const queueBox = root.createDiv({ cls: 'tvj-player-queue' });

    // Opening the pane does not start the last song by itself (YouTube would autoplay it): the page opens blank and
    // the song waits on the card until Play. Settings -> "Resume music when the Music pane opens" brings it back.
    const autoplay = !!this.autoplayOnce;
    this.autoplayOnce = false;
    const resume = !!settings.musicResume;
    const lastTarget = links.length ? youtubeTarget(links[0]) : null;
    let waiting = !resume && lastTarget && lastTarget.video ? lastTarget.video : '';
    const firstPage = resume && links[0] ? links[0] : 'about:blank';

    const stage = root.createDiv({ cls: 'tvj-music-site tvj-player-page is-away' });
    const site = document.createElement('webview');
    site.setAttribute('src', firstPage);
    site.setAttribute('partition', 'persist:tvj-music');
    site.setAttribute('useragent', navigator.userAgent.replace(/\s?(obsidian|Electron)\/[\d.]+/gi, ''));
    stage.appendChild(site);
    this.site = site;
    this.siteKey = source.key;
    const show = (on) => {
      stage.classList.toggle('is-away', !on);
      reveal.setText(tx(on ? 'Hide video' : 'Show video'));
    };
    reveal.addEventListener('click', () => show(stage.classList.contains('is-away')));
    let ready = false;
    site.addEventListener('dom-ready', () => { ready = true; });
    const ask = (code) => (ready ? site.executeJavaScript(code, true).catch(() => null) : Promise.resolve(null));
    const navigate = (url) => site.setAttribute('src', url);
    const alive = () => site.isConnected;
    this.driver = { navigate };
    const clock = (seconds) => { const t = Math.max(0, Math.floor(seconds || 0)); const h = Math.floor(t / 3600); const m = Math.floor((t % 3600) / 60); return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(t % 60).padStart(2, '0')}`; };
    const go = (id) => {
      if (this.plugin.linkEl) this.plugin.linkEl.pause();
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
      queueBox.empty();
      const queue = settings.ytQueue;
      if (!queue.length) return;
      const head = queueBox.createDiv({ cls: 'tvj-player-head' });
      head.createDiv({ cls: 'tvj-card-title', text: 'Queue' });
      musicBarButton(head, 'Clear', 'quiet').addEventListener('click', () => { settings.ytQueue = []; save(); paintQueue(); });
      const list = queueBox.createDiv({ cls: 'tvj-music-list' });
      queue.forEach((item, i) => {
        const row = list.createDiv({ cls: `tvj-music-row ${state && state.id === item.id ? 'is-playing' : ''}` });
        const b = row.createEl('button', { cls: 'tvj-music-track', attr: { 'aria-label': `Play ${item.title || item.id}` } });
        b.createEl('img', { cls: 'tvj-player-thumb', attr: { src: `https://i.ytimg.com/vi/${item.id}/default.jpg`, alt: '', loading: 'lazy' } });
        const words = b.createSpan({ cls: 'tvj-player-words' });
        words.createSpan({ cls: 'tvj-music-name', text: item.title || watch(item.id) });
        if (item.by) words.createSpan({ cls: 'tvj-music-n', text: item.by });
        b.addEventListener('click', () => go(item.id));
        row.createEl('button', { text: '×', cls: 'tvj-music-remove', attr: { 'aria-label': 'Remove from the queue' } }).addEventListener('click', () => { settings.ytQueue = settings.ytQueue.filter((_x, k) => k !== i); save(); paintQueue(); });
      });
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
    const wantVolume = () => { const v = Number(this.plugin.settings.musicVolume); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; };
    // The loudness is set on YouTube's own player, which keeps it from one video to the next and evens out loud
    // and quiet videos itself. Set on the <video> alone it was undone by the player with every new video, so the
    // sound jumped until the next reading put it back. (The <video> is the fallback where there is no player.)
    const setVolume = (share) => ask(`(() => { const s = ${Math.max(0, Math.min(1, share)).toFixed(3)}; const p = document.getElementById('movie_player'); const v = document.querySelector('video'); if (p && p.setVolume) { if (p.unMute) p.unMute(); p.setVolume(Math.round(s * 100)); } else if (v) { v.muted = false; v.volume = s; } })()`);
    const READ = `(() => { const v = document.querySelector('video'); const p = document.getElementById('movie_player'); const m = navigator.mediaSession && navigator.mediaSession.metadata; return { id: new URLSearchParams(location.search).get('v') || '', title: (m && m.title) || document.title.replace(/ - YouTube$/, ''), artist: (m && m.artist) || '', duration: v && isFinite(v.duration) ? v.duration : 0, time: v ? v.currentTime : 0, paused: v ? v.paused : true, ended: v ? v.ended : false, volume: p && p.getVolume ? (p.isMuted && p.isMuted() ? 0 : p.getVolume() / 100) : v ? (v.muted ? 0 : v.volume) : -1, ad: !!document.querySelector('.ad-showing') }; })()`;
    let state = null;
    let ended = ''; // the video whose end has been acted on already
    let asked = 0; // when a video was last asked for: one that does not start by itself gets one nudge
    const paint = (st) => {
      const changed = !state || !st || state.id !== st.id;
      state = st;
      if (!st || !st.id) return;
      waiting = '';
      const art = `https://i.ytimg.com/vi/${st.id}/hqdefault.jpg`;
      if (cover.getAttribute('src') !== art) cover.setAttribute('src', art);
      // during an advertisement the page names the advertisement, not the song: say so plainly
      const name = st.ad ? tx('Advertisement') : st.title;
      const by = st.ad ? '' : st.artist;
      if (title.textContent !== name) title.setText(name);
      if (artist.textContent !== by) artist.setText(by);
      fillTo(fill, st.duration ? st.time / st.duration : 0);
      at.setText(clock(st.time));
      total.setText(clock(st.duration));
      playIcon(toggle, !st.paused);
      if (!st.ad) beatTrack(watch(st.id), beatClock(st.time, !st.paused), () => this.plugin.songBytes(watch(st.id)));
      this.plugin.setNowPlaying({ title: name, by, cover: art, link: st.ad ? '' : watch(st.id), playing: !st.paused, time: Math.floor(st.time), duration: Math.floor(st.duration) }, {
        toggle: () => toggle.click(), previous: () => previous.click(), next: () => next.click(),
        seek: (share) => { if (state && state.duration) ask(`(() => { const v = document.querySelector('video'); if (v) v.currentTime = ${(share * state.duration).toFixed(2)}; })()`); },
        volume: setVolume,
      });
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
        const ours = !!this.plugin.playlistRun || !!following();
        ask(`(() => { const b = document.querySelector('.ytp-autonav-toggle-button[aria-checked="${ours}"]'); if (b) b.click(); })()`);
      }
      // a video the playlist did not start (a search result, the queue, YouTube's own page) ends the playlist run
      const run = this.plugin.playlistRun;
      if (run && changed && !st.ad && Date.now() - (this.plugin.playlistRunAt || 0) > 8000) {
        const list = this.plugin.playlists().find((p) => p.id === run.id);
        const item = list && list.items[run.index];
        const target = item ? youtubeTarget(item.link) : null;
        if (target && target.video && !target.list && target.video !== st.id) this.plugin.playlistRun = null;
      }
      // the video is over (and it was not an advertisement): the playlist goes on, or else the queue
      if (!st.ad && st.duration > 0 && (st.ended || st.time >= st.duration - 0.6) && ended !== st.id) {
        ended = st.id;
        if (!this.plugin.advancePlaylist(1)) {
          const item = this.plugin.playlistRun ? null : following();
          if (item) go(item.id);
        }
      }
    };
    if (waiting) {
      cover.setAttribute('src', `https://i.ytimg.com/vi/${waiting}/hqdefault.jpg`);
      const put = (k) => { if (waiting && k && !(state && state.id)) { title.setText(k.title || ''); artist.setText(k.by || ''); } };
      const known = settings.ytQueue.find((x) => x.id === waiting);
      if (known && known.title) put(known);
      else titleOf(waiting).then(put);
    }
    this.ytTimer = window.setInterval(() => { if (alive()) ask(READ).then(paint); else window.clearInterval(this.ytTimer); }, 1000);
    this.registerInterval(this.ytTimer);

    toggle.addEventListener('click', () => {
      if (waiting && !(state && state.id)) { const id = waiting; waiting = ''; go(id); return; }
      ask(`(() => { const v = document.querySelector('video'); if (v) { if (v.paused) v.play(); else v.pause(); } })()`).then(() => ask(READ).then(paint));
    });
    next.addEventListener('click', () => {
      // a playlist first; inside a YouTube playlist link, YouTube's own Next; then the queue
      if (this.plugin.advancePlaylist(1)) return;
      const item = this.plugin.playlistRun ? null : following();
      if (item) go(item.id);
      else ask(`(() => { const b = document.querySelector('.ytp-next-button'); if (b) b.click(); })()`);
    });
    previous.addEventListener('click', () => {
      const queue = settings.ytQueue;
      const here = state ? queue.findIndex((x) => x.id === state.id) : -1;
      if (state && state.time <= 4 && this.plugin.playlistRun && this.plugin.advancePlaylist(-1)) return;
      if (state && state.time <= 4 && here > 0 && !this.plugin.playlistRun) { go(queue[here - 1].id); return; }
      ask(`(() => { const v = document.querySelector('video'); const b = document.querySelector('.ytp-prev-button'); if (v && v.currentTime > 4) v.currentTime = 0; else if (b && b.offsetParent) b.click(); else if (v) v.currentTime = 0; })()`);
    });
    const seek = (clientX) => {
      if (!state || !state.duration) return;
      const box = line.getBoundingClientRect();
      const to = Math.max(0, Math.min(1, (clientX - box.left) / box.width)) * state.duration;
      fillTo(fill, to / state.duration);
      ask(`(() => { const v = document.querySelector('video'); if (v) v.currentTime = ${to.toFixed(2)}; })()`);
    };
    line.addEventListener('pointerdown', (e) => seek(e.clientX));
    line.addEventListener('keydown', (e) => {
      if (!state || !state.duration || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      const to = Math.max(0, Math.min(state.duration, state.time + (e.key === 'ArrowRight' ? 5 : -5)));
      ask(`(() => { const v = document.querySelector('video'); if (v) v.currentTime = ${to.toFixed(2)}; })()`);
    });

    // ---- search: YouTube's own search page is opened in the pane, and its results are listed here ----
    const LIST = `(() => [...document.querySelectorAll('ytd-video-renderer')].slice(0, 20).map((el) => { const a = el.querySelector('a#video-title'); const id = a ? (new URL(a.href, location.href).searchParams.get('v') || '') : ''; const by = el.querySelector('ytd-channel-name a, #channel-name a'); const len = el.querySelector('ytd-thumbnail-overlay-time-status-renderer, .badge-shape-wiz__text'); return { id, title: a ? (a.getAttribute('title') || a.textContent || '').trim() : '', by: by ? by.textContent.trim() : '', length: len ? len.textContent.trim().split(/\\s*\\n\\s*/)[0] : '' }; }).filter((x) => x.id && x.title))()`;
    let searching = 0;
    const search = (words) => {
      const turn = ++searching;
      resultsBox.empty();
      resultsBox.createEl('p', { cls: 'tvj-muted', text: 'Searching YouTube…' });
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
            resultsBox.createEl('p', { cls: 'tvj-muted', text: 'Pick a video on the YouTube page below.' });
            show(true);
            return;
          }
          const head = resultsBox.createDiv({ cls: 'tvj-player-head' });
          head.createDiv({ cls: 'tvj-card-title', text: 'Results' });
          head.createEl('button', { text: 'Close' }).addEventListener('click', () => { searching++; resultsBox.empty(); });
          const list = resultsBox.createDiv({ cls: 'tvj-music-list' });
          for (const item of found) {
            const row = list.createDiv({ cls: 'tvj-music-row' });
            const b = row.createEl('button', { cls: 'tvj-music-track', attr: { 'aria-label': `Play ${item.title}` } });
            b.createEl('img', { cls: 'tvj-player-thumb', attr: { src: `https://i.ytimg.com/vi/${item.id}/default.jpg`, alt: '', loading: 'lazy' } });
            const text = b.createSpan({ cls: 'tvj-player-words' });
            text.createSpan({ cls: 'tvj-music-name', text: item.title });
            text.createSpan({ cls: 'tvj-music-n', text: [item.by, item.length].filter(Boolean).join(' · ') });
            b.addEventListener('click', () => go(item.id));
            row.createEl('button', { text: '+', cls: 'tvj-music-remove', attr: { 'aria-label': 'Add to the queue' } }).addEventListener('click', () => enqueue(item.id, item));
          }
        });
      };
      window.setTimeout(look, 1200);
      if (playing) notify('The search uses the player\'s page, so the song stopped. Pick a result to go on.');
    };

    const typed = () => input.value.trim();
    const submit = (toQueue) => {
      const text = typed();
      if (!text) return;
      const target = youtubeTarget(text) || (/^[\w-]{11}$/.test(text) ? { video: text, list: '' } : null);
      if (!target) { search(text); return; }
      input.value = '';
      if (target.video && toQueue) { enqueue(target.video); return; }
      if (target.video && !target.list) { go(target.video); return; }
      // a playlist: YouTube's own page runs it
      const link = /^https?:\/\//.test(text) ? text : watch(target.video);
      this.openLink(source, link);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(e.shiftKey); });
    playButton.addEventListener('click', () => submit(false));
    queueButton.addEventListener('click', () => submit(true));

    paintQueue();
    // a song picked from a playlist (or reached by Next) starts at once, with the same nudge a picked video gets
    if (autoplay && links[0]) {
      const t = youtubeTarget(links[0]);
      waiting = '';
      if (t && t.video && !t.list) go(t.video);
      else { asked = Date.now(); navigate(links[0]); }
    }
  }

  // ---- sound that plays in the pane itself: a radio station or one of your files ----

  /** The pane's one player. It lives outside the redraw, so the sound goes on when the screen is drawn again. */
  player() {
    if (!this.audio) {
      this.audio = new Audio();
      watchBeat(this.audio);
      this.audio.controls = true;
      this.audio.className = 'tvj-music-audio';
      { const v = Number(this.plugin.settings.musicVolume); this.audio.volume = Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; }
      this.audio.addEventListener('play', () => { if (this.plugin.linkEl) this.plugin.linkEl.pause(); });
      this.audio.addEventListener('ended', () => { if (this.playing && this.playing.kind === 'file') this.playFile(this.playing.index + 1); });
      this.audio.addEventListener('error', () => { if (this.playing && this.playing.kind === 'radio') notify('That station could not be played. Try another one.'); });
      const report = () => {
        if (!this.playing) return;
        const audio = this.audio;
        const file = this.playing.kind === 'file';
        this.plugin.setNowPlaying({ title: this.playing.label, by: tx(file ? 'My music' : 'Radio'), cover: '', playing: !audio.paused, time: Math.floor(audio.currentTime || 0), duration: file && Number.isFinite(audio.duration) ? Math.floor(audio.duration) : 0 }, {
          toggle: () => { if (audio.paused) audio.play().catch(() => {}); else audio.pause(); },
          volume: (share) => { audio.volume = Math.max(0, Math.min(1, share)); },
          ...(file ? { previous: () => this.playFile(this.playing.index - 1), next: () => this.playFile(this.playing.index + 1), seek: (share) => { if (Number.isFinite(audio.duration)) audio.currentTime = share * audio.duration; } } : {}),
        });
      };
      let lastSecond = -1;
      this.audio.addEventListener('timeupdate', () => { const second = Math.floor(this.audio.currentTime || 0); if (second !== lastSecond) { lastSecond = second; report(); } });
      for (const event of ['play', 'playing', 'pause', 'loadstart']) this.audio.addEventListener(event, report);
      this.register(() => { this.audio.pause(); if (this.audioUrl) URL.revokeObjectURL(this.audioUrl); });
    }
    return this.audio;
  }

  /** The player with what it is playing, placed into the pane. */
  /** The radio's and your files' player, as a stage like the others: the name, LIVE for a station (with a line and
   *  times for a file), and the keys: back and forward step through the stations or files, the round key plays and
   *  pauses, and a slider sets the volume. */
  showPlayer(root) {
    if (!this.audio || !this.playing) return;
    const audio = this.audio, radio = this.playing.kind === 'radio';
    const card = root.createDiv({ cls: 'tvj-card tvj-player tvj-music-playing' });
    const cover = card.createEl('img', { cls: 'tvj-player-cover', attr: { alt: '', src: NOTE_COVER } });
    const info = card.createDiv({ cls: 'tvj-player-info' });
    info.createDiv({ cls: 'tvj-music-now-title', text: this.playing.label });
    const sub = info.createDiv({ cls: 'tvj-muted tvj-player-sub' });
    if (radio) {
      sub.createSpan({ cls: 'tvj-live', text: tx('Live') });
      sub.appendText(tx('Radio'));
    } else sub.setText(tx('My music'));
    let fill = null, at = null, total = null;
    if (!radio) {
      const line = info.createDiv({ cls: 'tvj-player-line', attr: { role: 'slider', 'aria-label': 'Position in the song', tabindex: '0' } });
      fill = line.createDiv({ cls: 'tvj-player-fill' });
      const times = info.createDiv({ cls: 'tvj-player-times' });
      at = times.createSpan({ text: '0:00' });
      total = times.createSpan({ text: '0:00' });
      line.addEventListener('pointerdown', (e) => {
        if (!(audio.duration > 0)) return;
        const box = line.getBoundingClientRect();
        audio.currentTime = Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)) * audio.duration;
      });
    }
    const keys = info.createDiv({ cls: 'tvj-options tvj-music-keys' });
    const previous = keys.createEl('button', { text: 'Previous' });
    const toggle = keys.createEl('button', { text: 'Play', cls: 'mod-cta' });
    const next = keys.createEl('button', { text: 'Next' });
    dressPlayer(card, cover, info, previous, toggle, next);
    const step = (dir) => {
      if (!radio) { this.playFile(this.playing.index + dir); return; }
      const list = (this.stations && this.stations[this.plugin.settings.radioTag]) || [];
      const i = list.findIndex((x) => x.id === this.playing.id);
      if (i >= 0 && list.length > 1) this.playStation(list[(i + dir + list.length) % list.length]);
    };
    previous.addEventListener('click', () => step(-1));
    next.addEventListener('click', () => step(1));
    toggle.addEventListener('click', () => (audio.paused ? audio.play().catch(() => {}) : audio.pause()));
    const volume = keys.createEl('input', { cls: 'tvj-volume', attr: { type: 'range', min: '0', max: '1', step: '0.01', 'aria-label': 'Volume' } });
    volume.value = String(audio.volume);
    volume.addEventListener('input', () => { audio.volume = Number(volume.value); });
    volume.addEventListener('change', async () => { this.plugin.settings.musicVolume = audio.volume; await this.plugin.saveData(this.plugin.settings); });
    const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
    const sync = () => {
      if (!card.isConnected) { for (const k of ['play', 'pause', 'timeupdate']) audio.removeEventListener(k, sync); return; }
      playIcon(toggle, !audio.paused);
      card.toggleClass('is-live', radio && !audio.paused);
      if (fill) {
        const known = audio.duration > 0 && Number.isFinite(audio.duration);
        fillTo(fill, known ? audio.currentTime / audio.duration : 0);
        at.setText(clock(audio.currentTime || 0));
        total.setText(known ? clock(audio.duration) : '0:00');
      }
    };
    for (const k of ['play', 'pause', 'timeupdate']) audio.addEventListener(k, sync);
    sync();
  }

  playStation(station) {
    const audio = this.player();
    this.playing = { kind: 'radio', label: station.name, id: station.id };
    audio.src = station.url;
    audio.play().catch(() => {});
    this.render();
  }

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

  renderRadio(root) {
    const settings = this.plugin.settings;
    const tag = RADIO_TAGS.includes(settings.radioTag) ? settings.radioTag : RADIO_TAGS[0];
    const saved = settings.radioSaved || [];
    const row = (list, station) => {
      const line = list.createDiv({ cls: `tvj-music-row ${this.playing && this.playing.id === station.id ? 'is-playing' : ''}` });
      const b = line.createEl('button', { cls: 'tvj-music-track', attr: { 'aria-label': `Play ${station.name}` } });
      b.createSpan({ cls: 'tvj-music-name', text: station.name });
      b.createSpan({ cls: 'tvj-music-n', text: [station.country, station.bitrate ? `${station.bitrate}k` : ''].filter(Boolean).join(' · ') });
      b.addEventListener('click', () => this.playStation(station));
      const kept = saved.some((x) => x.id === station.id);
      line.createEl('button', { text: kept ? '★' : '☆', cls: 'tvj-music-remove', attr: { 'aria-label': kept ? 'Remove from your stations' : 'Keep this station' } }).addEventListener('click', () => this.toggleSaved(station));
    };
    if (saved.length) {
      root.createDiv({ cls: 'tvj-card-title tvj-youtube-label', text: 'Your stations' });
      const mine = root.createDiv({ cls: 'tvj-music-list' });
      saved.forEach((station) => row(mine, station));
    }
    const tags = root.createDiv({ cls: 'tvj-options tvj-radio-tags' });
    for (const t of RADIO_TAGS) {
      tags.createEl('button', { text: t, cls: t === tag ? 'mod-cta' : '', attr: { 'aria-pressed': String(t === tag) } }).addEventListener('click', async () => {
        settings.radioTag = t;
        await this.plugin.saveData(settings);
        this.render();
      });
    }
    const list = root.createDiv({ cls: 'tvj-music-list' });
    const note = root.createEl('p', { cls: 'tvj-muted', text: 'Loading stations…' });
    this.stations = this.stations || {};
    const show = (stations) => {
      if (!list.isConnected) return;
      note.setText(tx(stations.length ? 'Stations come from Radio Browser, an open directory. Each station plays its own stream.' : 'No stations found for this style.'));
      stations.forEach((station) => row(list, station));
    };
    if (this.stations[tag]) show(this.stations[tag]);
    else this.loadStations(tag).then((stations) => { this.stations[tag] = stations; show(stations); }).catch(() => { if (note.isConnected) note.setText(tx('The station list could not be loaded. Check your connection.')); });
  }

  folder() {
    return normalizePath(`${this.plugin.settings.folder}/Music`);
  }

  /** Your music files, in name order: the playlist. */
  files() {
    const prefix = `${this.folder()}/`;
    return this.app.vault.getFiles().filter((f) => f.path.startsWith(prefix) && MUSIC_EXTS.includes(f.extension.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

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

  /** Plays the file at `index` of the playlist; the next one follows by itself. */
  async playFile(index) {
    const list = this.files();
    if (!list.length) return;
    const at = ((index % list.length) + list.length) % list.length;
    const file = list[at];
    const audio = this.player();
    if (this.audioUrl) URL.revokeObjectURL(this.audioUrl);
    const ext = file.extension.toLowerCase();
    const type = ext === 'mp3' ? 'audio/mpeg' : ext === 'm4a' || ext === 'aac' ? 'audio/mp4' : ext === 'oga' || ext === 'opus' ? 'audio/ogg' : `audio/${ext}`;
    this.audioUrl = URL.createObjectURL(new Blob([await this.app.vault.readBinary(file)], { type }));
    this.playing = { kind: 'file', label: file.basename, index: at, id: file.path };
    audio.src = this.audioUrl;
    audio.play().catch(() => {});
    this.render();
  }

  renderFiles(root) {
    const list = this.files();
    const bar = root.createDiv({ cls: 'tvj-options' });
    const input = bar.createEl('input', { attr: { type: 'file', accept: 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.opus', multiple: 'true', hidden: 'true' } });
    input.addEventListener('change', () => { if (input.files && input.files.length) this.addFiles([...input.files]); });
    bar.createEl('button', { text: 'Add music', cls: 'mod-cta' }).addEventListener('click', () => input.click());
    const at = this.playing && this.playing.kind === 'file' ? this.playing.index : -1;
    if (list.length) {
      bar.createEl('button', { text: 'Previous' }).addEventListener('click', () => this.playFile(at - 1));
      bar.createEl('button', { text: 'Next' }).addEventListener('click', () => this.playFile(at + 1));
    }
    if (!list.length) {
      root.createEl('p', { cls: 'tvj-muted', text: 'Add your own music files to build a playlist. They are kept in the Music folder of your journal.' });
      return;
    }
    const tracks = root.createDiv({ cls: 'tvj-music-list' });
    list.forEach((file, i) => {
      const row = tracks.createDiv({ cls: `tvj-music-row ${this.playing && this.playing.id === file.path ? 'is-playing' : ''}` });
      const b = row.createEl('button', { cls: 'tvj-music-track', attr: { 'aria-label': `Play ${file.basename}` } });
      b.createSpan({ cls: 'tvj-music-n', text: String(i + 1).padStart(2, '0') });
      b.createSpan({ cls: 'tvj-music-name', text: file.basename });
      b.addEventListener('click', () => this.playFile(i));
      row.createEl('button', { text: '×', cls: 'tvj-music-remove', attr: { 'aria-label': `Remove ${file.basename}` } }).addEventListener('click', async () => {
        if (!(await labAsk(`Remove "${file.basename}" from your music? The file goes to the trash.`, { yes: labSay('Remove', 'Gỡ') }))) return;
        if (this.playing && this.playing.id === file.path) { this.audio.pause(); this.playing = null; }
        await this.app.vault.trash(file, true);
        this.render();
      });
    });
  }

  /** SoundCloud: its own player (no sign-in) for a pasted track, playlist or profile; the plugin follows it for the
   *  lobby's music card, the lyrics and the keys. The links you used stay below. */
  renderSoundCloud(root, source, links) {
    const bar = root.createDiv({ cls: 'tvj-options tvj-youtube-bar' });
    const input = bar.createEl('input', { type: 'text', cls: 'tvj-prompt', attr: { placeholder: source.hint, 'aria-label': source.hint } });
    const go = () => { if (input.value.trim()) { this.openLink(source, input.value.trim()); input.value = ''; } };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    musicBarButton(bar, 'Play', 'primary').addEventListener('click', go);
    this.plugin.mountSaveButtons(bar, this, 'tvj-music-save');
    if (!links.length) {
      root.createEl('p', { cls: 'tvj-muted', text: 'Paste a SoundCloud link: a track, a playlist or a profile. Public tracks play without signing in; Go+ tracks play a 30-second preview.' });
      return;
    }
    if (this.plugin.linkEl) this.plugin.linkEl.pause();
    const stage = root.createDiv({ cls: 'tvj-music-stage is-soundcloud' });
    this.autoplayOnce = false;
    const frame = stage.createEl('iframe', { attr: { src: source.embed(links[0]), allow: 'autoplay; encrypted-media', title: 'SoundCloud', scrolling: 'no' } });
    this.plugin.mountLyrics(root, this, true);
    this.followSoundCloud(frame);
    if (links.length > 1) {
      root.createDiv({ cls: 'tvj-card-title tvj-youtube-label', text: 'Your links' });
      const shelf = root.createDiv({ cls: 'tvj-music-list' });
      links.slice(1).forEach((link) => {
        const row = shelf.createDiv({ cls: 'tvj-music-row' });
        const b = row.createEl('button', { cls: 'tvj-music-track' });
        b.createSpan({ cls: 'tvj-music-name', text: link.replace(/^https?:\/\/(www\.|m\.)?soundcloud\.com\//, '').slice(0, 80) });
        b.addEventListener('click', () => this.openLink(source, link));
        row.createEl('button', { text: '×', cls: 'tvj-music-remove', attr: { 'aria-label': 'Remove this link' } }).addEventListener('click', () => this.removeLink(source, link));
      });
    }
  }

  /** Listens to the SoundCloud player in `frame` and reports what it plays (title, artist, cover, position), with
   *  keys that drive it, to the plugin. The player plays on its own; this only listens and steers. */
  followSoundCloud(frame) {
    const w = soundCloudWidget(frame);
    const E = SC_EVENTS;
    this.register(() => w.destroy());
    let sound = null, playing = false, time = 0;
    const wantVolume = () => { const v = Number(this.plugin.settings.musicVolume); return Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 1; };
    const report = () => {
      if (!frame.isConnected) return;
      if (!sound) { this.plugin.setNowPlaying(null); return; }
      const cover = String(sound.artwork_url || (sound.user && sound.user.avatar_url) || '').replace('-large', '-t500x500');
      this.plugin.nowStamp = Date.now();
      this.plugin.setNowPlaying({ title: sound.title || 'SoundCloud', by: (sound.user && sound.user.username) || '', cover, link: sound.permalink_url || '', playing, time: Math.floor(time), duration: Math.floor((sound.duration || 0) / 1000) }, {
        toggle: () => w.toggle(),
        previous: () => { if (!this.plugin.advancePlaylist(-1)) w.prev(); },
        next: () => lastInSet((last) => { if (this.plugin.advancePlaylist(1, last)) return; w.next(); }),
        seek: (share) => w.seekTo(Math.round(share * (sound.duration || 0))),
        volume: (share) => w.setVolume(Math.round(Math.max(0, Math.min(1, share)) * 100)),
      });
    };
    const current = () => w.getCurrentSound((s) => { sound = s || null; report(); });
    const lastInSet = (then) => w.getSounds((list) => w.getCurrentSoundIndex((i) => then(!Array.isArray(list) || list.length <= 1 || i >= list.length - 1)));
    w.bind(E.READY, () => { w.setVolume(Math.round(wantVolume() * 100)); current(); });
    w.bind(E.PLAY, () => { playing = true; current(); });
    w.bind(E.PAUSE, () => { playing = false; report(); track(); });
    w.bind(E.FINISH, () => { playing = false; report(); lastInSet((last) => this.plugin.advancePlaylist(1, last)); });
    w.bind(E.SEEK, (e) => { time = (e.currentPosition || 0) / 1000; report(); });
    let last = 0;
    // the glow follows the song's beat map, by the widget's time
    const track = () => { const link = sound && sound.permalink_url; if (link) beatTrack(link, beatClock(time, playing), () => this.plugin.songBytes(link)); };
    w.bind(E.PLAY_PROGRESS, (e) => {
      time = (e.currentPosition || 0) / 1000;
      track();
      if (Date.now() - last > 1000) { last = Date.now(); report(); }
    });
    this.register(() => { if (this.plugin.nowPlaying && this.plugin.nowPlaying.title === (sound && sound.title)) this.plugin.setNowPlaying(null); });
  }


  /** Paste a link: the sound of YouTube, SoundCloud and most other sites, played by the plugin itself (no ads, no
   *  sign-in), with a queue, the heart and "+", lyrics, and the lobby's music card. */
  renderLink(root) {
    const plugin = this.plugin;
    const bar = root.createDiv({ cls: 'tvj-options tvj-youtube-bar' });
    const input = bar.createEl('input', { type: 'text', cls: 'tvj-prompt', attr: { placeholder: 'Paste a link: a song or a playlist (YouTube, SoundCloud…)', 'aria-label': 'Paste a link' } });
    const take = (mode) => {
      const v = input.value.trim();
      if (!v) return;
      if (!/^https?:\/\//i.test(v)) { notify('Paste a link that starts with http.'); return; }
      input.value = '';
      plugin.linkOpen(v, mode);
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') take(e.shiftKey ? 'queue' : 'play'); });
    musicBarButton(bar, 'Play', 'primary').addEventListener('click', () => take('play'));
    musicBarButton(bar, '+ Queue', 'secondary').addEventListener('click', () => take('queue'));
    if (!plugin.linkReady()) {
      root.createEl('p', { cls: 'tvj-muted', text: 'This needs yt-dlp on this computer (see the plugin settings). On a phone, use the YouTube or SoundCloud tab.' });
      return;
    }
    const card = root.createDiv({ cls: 'tvj-card tvj-player tvj-poster' });
    const cover = card.createEl('img', { cls: 'tvj-player-cover', attr: { alt: '' } });
    const info = card.createDiv({ cls: 'tvj-player-info' });
    const title = info.createDiv({ cls: 'tvj-music-now-title' });
    const artist = info.createDiv({ cls: 'tvj-muted' });
    const line = info.createDiv({ cls: 'tvj-player-line', attr: { role: 'slider', 'aria-label': 'Position in the song', tabindex: '0' } });
    const fill = line.createDiv({ cls: 'tvj-player-fill' });
    const times = info.createDiv({ cls: 'tvj-player-times' });
    const at = times.createSpan({ text: '0:00' });
    const total = times.createSpan({ text: '0:00' });
    const keys = info.createDiv({ cls: 'tvj-options tvj-music-keys' });
    const previous = keys.createEl('button', { text: 'Previous' });
    const toggle = keys.createEl('button', { text: 'Play', cls: 'mod-cta' });
    const next = keys.createEl('button', { text: 'Next' });
    dressPlayer(card, cover, info, previous, toggle, next);
    // with nothing loaded: a way to start in one click, the radio's moods
    const starts = root.createDiv({ cls: 'tvj-music-starts' });
    starts.createDiv({ cls: 'tvj-section-title', text: 'Start with radio' });
    const moods = starts.createDiv({ cls: 'tvj-options' });
    for (const t of RADIO_TAGS) {
      (isLiquid() ? vkPick(moods, t.charAt(0).toUpperCase() + t.slice(1), null) : moods.createEl('button', { cls: 'tvj-chip', text: t.charAt(0).toUpperCase() + t.slice(1) })).addEventListener('click', async () => {
        plugin.settings.radioTag = t;
        await plugin.saveData(plugin.settings);
        smoothly(() => this.pickSource('radio'), 'tab');
      });
    }
    const repeatKey = keys.createEl('button', { cls: 'tvj-music-save', attr: { 'aria-label': 'Repeat' } });
    const shuffleKey = keys.createEl('button', { cls: 'tvj-music-save', attr: { 'aria-label': 'Shuffle what is next' } });
    setIcon(shuffleKey, 'shuffle');
    const showRepeat = () => {
      const mode = plugin.settings.linkRepeat || 'off';
      setIcon(repeatKey, mode === 'one' ? 'repeat-1' : 'repeat');
      repeatKey.classList.toggle('is-on', mode !== 'off');
      repeatKey.setAttribute('aria-label', tx(mode === 'one' ? 'Repeat this song' : mode === 'all' ? 'Repeat the queue' : 'Repeat'));
    };
    showRepeat();
    repeatKey.addEventListener('click', async () => {
      const order = ['off', 'all', 'one'];
      plugin.settings.linkRepeat = order[(order.indexOf(plugin.settings.linkRepeat || 'off') + 1) % order.length];
      showRepeat();
      await plugin.saveData(plugin.settings);
    });
    shuffleKey.addEventListener('click', () => {
      const q = plugin.linkState();
      const rest = q.items.slice(q.index + 1);
      for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
      q.items = [...q.items.slice(0, q.index + 1), ...rest];
      plugin.saveLinkQueue();
      plugin.refreshLinkViews();
    });
    plugin.mountSaveButtons(keys, this, 'tvj-music-save');
    plugin.mountLyrics(info, this, true);
    const queueBox = root.createDiv({ cls: 'tvj-player-queue' });
    root.createEl('p', { cls: 'tvj-muted', text: 'The sound comes straight from the link, read on this computer by yt-dlp: no ads and no sign-in. A playlist link is opened into its songs.' });

    const clock = (seconds) => { const t = Math.max(0, Math.floor(seconds || 0)); const m = Math.floor(t / 60); return `${m}:${String(t % 60).padStart(2, '0')}`; };
    const mine = () => { const q = plugin.linkState(); const item = q.items[q.index]; const now = plugin.nowPlaying; return item && now && now.link === item.link ? now : null; };
    toggle.addEventListener('click', () => { if (mine() && plugin.musicControls.toggle) plugin.musicControls.toggle(); else plugin.linkPlayAt(plugin.linkState().index); });
    previous.addEventListener('click', () => { if (mine() && plugin.musicControls.previous) plugin.musicControls.previous(); else plugin.linkStep(-1); });
    next.addEventListener('click', () => plugin.linkStep(1));
    line.addEventListener('pointerdown', (e) => {
      const now = mine();
      if (!now || !plugin.musicControls.seek) return;
      const box = line.getBoundingClientRect();
      plugin.musicControls.seek(Math.max(0, Math.min(1, (e.clientX - box.left) / box.width)));
    });
    let queueShown = '';
    const paint = () => {
      if (!card.isConnected) return;
      const q = plugin.linkState();
      const item = q.items[q.index];
      const now = mine();
      // nothing loaded: a quiet note where the cover goes, a plain "Nothing playing", and the keys dimmed
      const empty = !item && !plugin.linkLoading;
      card.toggleClass('is-empty', empty);
      starts.toggleClass('is-hidden', !empty);
      const src = (item && item.cover) || (empty || !item ? NOTE_COVER : '');
      if (src) { if (cover.getAttribute('src') !== src) cover.setAttribute('src', src); } else cover.removeAttribute('src');
      title.setText(plugin.linkLoading ? tx('Loading…') : item ? item.title || item.link : tx('Nothing playing'));
      artist.setText(item ? item.by || '' : tx('Paste a YouTube or SoundCloud link above, or pick a source.'));
      const known = now && now.duration > 0;
      fillTo(fill, known ? now.time / now.duration : 0);
      at.setText(clock(now ? now.time : 0));
      total.setText(known ? clock(now.duration) : '0:00');
      playIcon(toggle, !!(now && now.playing));
      // the queue is drawn again only when it changed
      const sign = `${q.index}|${q.items.map((x) => `${x.link}${x.title}`).join('|')}`;
      if (sign === queueShown) return;
      queueShown = sign;
      queueBox.empty();
      if (q.items.length < 2) return;
      const head = queueBox.createDiv({ cls: 'tvj-player-head' });
      head.createDiv({ cls: 'tvj-card-title', text: `${tx('Queue')} · ${q.items.length}` });
      musicBarButton(head, 'Clear', 'quiet').addEventListener('click', () => { q.items = item ? [item] : []; q.index = 0; plugin.saveLinkQueue(); paint(); });
      const list = queueBox.createDiv({ cls: 'tvj-music-list' });
      q.items.forEach((x, i) => {
        const row = list.createDiv({ cls: `tvj-music-row ${i === q.index ? 'is-playing' : ''}` });
        const b = row.createEl('button', { cls: 'tvj-music-track', attr: { 'aria-label': `Play ${x.title || x.link}` } });
        const thumb = b.createSpan({ cls: 'tvj-player-thumb tvj-playlist-thumb' });
        if (x.cover) thumb.createEl('img', { attr: { src: x.cover, alt: '', loading: 'lazy' } });
        const words = b.createSpan({ cls: 'tvj-player-words' });
        words.createSpan({ cls: 'tvj-music-name', text: x.title || x.link.replace(/^https?:\/\/(www\.|m\.)?/, '') });
        words.createSpan({ cls: 'tvj-music-n', text: [x.by, isCollectionLink(x.link) ? tx('Playlist') : '', x.duration ? clock(x.duration) : ''].filter(Boolean).join(' · ') });
        b.addEventListener('click', () => plugin.linkPlayAt(i));
        if (i !== q.index) row.createEl('button', { text: '×', cls: 'tvj-music-remove', attr: { 'aria-label': 'Remove from the queue' } }).addEventListener('click', () => {
          q.items.splice(i, 1);
          if (i < q.index) q.index--;
          plugin.saveLinkQueue();
          paint();
        });
      });
    };
    this.paintLink = paint;
    plugin.nowListeners = plugin.nowListeners || new Set();
    plugin.nowListeners.add(paint);
    this.register(() => plugin.nowListeners.delete(paint));
    paint();
  }

  async pickSource(key) {
    this.plugin.settings.musicSource = key;
    await this.plugin.saveData(this.plugin.settings);
    this.render();
  }

  async openLink(source, link) {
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

  render() {
    const root = this.contentEl;
    root.empty();
    root.addClass('tvj-dashboard');
    root.addClass('tvj-music');
    const head = root.createDiv({ cls: 'tvj-head' });
    this.plugin.renderNav(head, MUSIC_VIEW_TYPE);
    const settings = this.plugin.settings;
    const source = MUSIC_SOURCES.find((x) => x.key === settings.musicSource) || MUSIC_SOURCES[0];

    const tabs = root.createDiv({ cls: 'vk-tabbar' });
    vkTabs(tabs, MUSIC_SOURCES.map((x) => [x.key, x.name]), source.key, (key) => smoothly(() => this.pickSource(key), 'tab'));
    vkButton(tabs, tx('Playlists'), () => new PlaylistsModal(this.app, this.plugin).open(), { kind: 'secondary', icon: 'list-music', aria: 'Your playlists' });

    // the radio or one of your files keeps playing whichever tab is shown: its player sits above the tab
    if (this.audio && this.audio.parentElement) this.audio.remove();
    this.showPlayer(root);
    // the YouTube driver only steers while YouTube is the tab on screen (see openLink)
    this.shownKey = source.key;
    if (source.key !== 'youtube') this.driver = null;
    if (source.key === 'link') { this.site = null; window.clearInterval(this.ytTimer); this.renderLink(root); return; }
    if (source.key === 'radio') { this.site = null; window.clearInterval(this.ytTimer); this.renderRadio(root); return; }
    if (source.key === 'files') { this.site = null; window.clearInterval(this.ytTimer); this.renderFiles(root); return; }
    const links = ((settings.musicLinks || {})[source.key] || []).filter((link) => source.owns.test(link));
    this.site = null;
    window.clearInterval(this.ytTimer);
    if (source.key === 'soundcloud') { this.renderSoundCloud(root, source, links); return; }
    if (canBrowse() && source.key === 'youtube') { this.renderYouTubePlayer(root, source, links); return; }
    if (canBrowse()) {
      // desktop: the service's whole website in the pane, signed in once and remembered (its own session, apart
      // from your browser). A pasted link opens inside it.
      const bar = root.createDiv({ cls: 'tvj-options tvj-youtube-bar' });
      const input = bar.createEl('input', { type: 'text', cls: 'tvj-prompt', attr: { placeholder: source.hint, 'aria-label': source.hint } });
      const go = () => { if (input.value.trim()) { this.openLink(source, input.value.trim()); input.value = ''; } };
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
      bar.createEl('button', { text: 'Open', cls: 'mod-cta' }).addEventListener('click', go);
      bar.createEl('button', { text: 'Home' }).addEventListener('click', () => { if (this.site) this.site.setAttribute('src', source.home); });
      const stage = root.createDiv({ cls: 'tvj-music-site' });
      const site = document.createElement('webview');
      site.setAttribute('src', links[0] || source.home);
      site.setAttribute('partition', 'persist:tvj-music');
      site.setAttribute('useragent', navigator.userAgent.replace(/\s?(obsidian|Electron)\/[\d.]+/gi, ''));
      stage.appendChild(site);
      this.site = site;
      this.siteKey = source.key;
      root.createEl('p', { cls: 'tvj-muted', text: 'Sign in once inside the page with your email and password; it stays signed in here. The "Continue with Google / Facebook / Apple" buttons need a pop-up window, which Obsidian does not allow.' });
      return;
    }
    // elsewhere (mobile, the web): the service's small player, from a pasted link; the links you used stay below
    const bar = root.createDiv({ cls: 'tvj-options tvj-youtube-bar' });
    const input = bar.createEl('input', { type: 'text', cls: 'tvj-prompt', attr: { placeholder: source.hint, 'aria-label': source.hint } });
    const go = () => { if (input.value.trim()) this.openLink(source, input.value.trim()); };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
    musicBarButton(bar, 'Play', 'primary').addEventListener('click', go);
    if (!links.length) {
      root.createEl('p', { cls: 'tvj-muted', text: source.hint });
      return;
    }
    const stage = root.createDiv({ cls: `tvj-music-stage is-${source.key}` });
    stage.createEl('iframe', { attr: { src: source.embed(links[0]), allow: 'autoplay; encrypted-media; clipboard-write; fullscreen; picture-in-picture', referrerpolicy: 'strict-origin-when-cross-origin', title: source.name, loading: 'lazy' } });
    if (links.length > 1) {
      root.createDiv({ cls: 'tvj-card-title tvj-youtube-label', text: 'Your links' });
      const shelf = root.createDiv({ cls: 'tvj-music-list' });
      links.slice(1).forEach((link) => {
        const row = shelf.createDiv({ cls: 'tvj-music-row' });
        const b = row.createEl('button', { cls: 'tvj-music-track' });
        b.createSpan({ cls: 'tvj-music-name', text: link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 80) });
        b.addEventListener('click', () => this.openLink(source, link));
        row.createEl('button', { text: '×', cls: 'tvj-music-remove', attr: { 'aria-label': 'Remove this link' } }).addEventListener('click', () => this.removeLink(source, link));
      });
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

