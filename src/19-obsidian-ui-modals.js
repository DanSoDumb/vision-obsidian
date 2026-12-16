// ---------- Obsidian UI ----------

/** Base for the plugin's dialogs: marks the dialog so it takes the plugin's palette. */
class ThemedModal extends Modal {
  /** Redraws the dialog where you were: emptying it would otherwise send it back to the top. */
  keepScroll(draw) {
    const tops = [this.modalEl.scrollTop, this.contentEl.scrollTop];
    draw();
    this.modalEl.scrollTop = tops[0];
    this.contentEl.scrollTop = tops[1];
  }
  /** Redraws after a click as one soft change: the dialog eases to its new size while the old content fades out
   *  and the new fades in, and you stay where you were. */
  redraw(draw) {
    return smoothly(async () => {
      this.keepScroll(draw);
      await this.picturesReady();
    }, 'dialog');
  }
  /** Waits (a moment at most) for the dialog's pictures to be decoded, so a logo never pops in after a change. */
  picturesReady() {
    const pictures = [...this.modalEl.querySelectorAll('img')].map((img) => (img.decode ? img.decode().catch(() => null) : null));
    return Promise.race([Promise.all(pictures), new Promise((done) => window.setTimeout(done, 120))]);
  }
  open() {
    this.modalEl.addClass('tvj-modal');
    if (isLiquid()) vkModalSkin(this); // every Vision dialog wears the one kit shell
    super.open();
    // a dialog can land in another window (a popout, or Obsidian's own Settings window): give that window Vision's look and fonts too
    const doc = this.modalEl.ownerDocument;
    if (doc && doc !== document) { mirrorBodyTo(doc.body); mirrorFontsTo(doc); }
    this.stopLocalizing = keepLocalized(this.modalEl);
  }
  /** Close synchronously so a follow-up modal can open in the same click without racing a stale timer. */
  close() {
    if (this.stopLocalizing) {
      this.stopLocalizing();
      this.stopLocalizing = null;
    }
    fadeOutDialog(this);
    super.close();
  }
}

/** A dialog's new step or tab rises in. Only what is inside moves, once: the box and its shadow stay still (a cross-fade of the
 *  whole dialog blinked the shadow). Only in Vision, at full motion. */
function stepIn(modal) {
  const el = modal && modal.contentEl;
  if (!el || !el.animate || !isLiquid() || motionLevel() !== 'full') return;
  el.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
}

/** A dialog leaves as it came: a still copy of it fades away on top while the real one closes at once, so a click that
 *  closes one dialog and opens the next never waits or races. Only in Vision, at full motion. */
function fadeOutDialog(modal) {
  const box = modal.containerEl;
  if (!box || !box.cloneNode || !box.isConnected || !isLiquid() || (typeof motionLevel === 'function' && motionLevel() !== 'full')) return;
  const doc = box.ownerDocument, win = doc.defaultView || window;
  const ghost = box.cloneNode(true);
  // not a dialog any more: nothing that looks for an open dialog, a field or a button can find it
  ghost.className = 'tvj-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.setAttribute('inert', '');
  for (const el of ghost.querySelectorAll('[id]')) el.removeAttribute('id');
  doc.body.appendChild(ghost);
  const from = box.querySelectorAll('.modal, .modal-content'), to = ghost.querySelectorAll('.modal, .modal-content');
  from.forEach((el, i) => { if (to[i]) to[i].scrollTop = el.scrollTop; });
  win.setTimeout(() => ghost.remove(), 300);
}

/** the parts of Style, in the order the Classic dialog draws them */
const STYLE_PARTS = ['language', 'theme', 'monkeytype', 'pairs', 'accent', 'look', 'type', 'shape', 'metal', 'wallpaper'];

class StyleModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  onOpen() {
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Style', undefined, 'Style');
    this.buildStyle(contentEl, STYLE_PARTS);
    contentEl.createDiv({ cls: 'tvj-options tvj-style-done' }).createEl('button', { text: 'Done', cls: 'mod-cta' }).addEventListener('click', () => this.close());
  }
  /** called before every change; Liquid's Appearance keeps the old values here for undo */
  remember() {}
  async pick(key, value, also) {
    const settings = this.plugin.settings;
    this.remember();
    settings[key] = value;
    if (also) Object.assign(settings, also);
    await this.plugin.saveData(settings);
    smoothly(() => {
      this.plugin.applyLanguage();
      this.plugin.applyStyle();
      this.plugin.refreshViews();
      this.keepScroll(() => this.render());
    }, 'theme');
  }
  /** draws the chosen parts of Style (see STYLE_PARTS) into host */
  buildStyle(host, parts) {
    const settings = this.plugin.settings;
    const has = (part) => parts.includes(part);
    const section = (title) => {
      host.createDiv({ cls: 'tvj-style-label', text: title });
      return host.createDiv({ cls: 'tvj-swatches' });
    };
    if (has('language')) {
    const langs = section('Language');
    langs.addClass('tvj-lang-row'); // words, not tiles: each button as wide as its name
    for (const [id, label] of [['auto', 'Auto (Obsidian language)'], ['en', 'English'], ['vi', 'Tiếng Việt']]) {
      const b = langs.createEl('button', { cls: `tvj-swatch ${settings.language === id ? 'is-active' : ''}` });
      b.createSpan({ text: label });
      b.addEventListener('click', () => this.pick('language', id));
    }
    }
    if (has('theme')) {
    const themes = section('Theme');
    const themeBtn = (id, label, chip) => {
      const b = themes.createEl('button', { cls: `tvj-swatch ${settings.theme === id ? 'is-active' : ''}` });
      const c = b.createSpan({ cls: 'tvj-swatch-chip' });
      if (chip) {
        c.style.background = chip.bg;
        c.createEl('i').style.background = chip.accent;
      } else c.style.background = 'linear-gradient(90deg, #1e1e1e 50%, #ffffff 50%)';
      b.createSpan({ text: label });
      b.addEventListener('click', () => this.pick('theme', id));
    };
    themeBtn('auto', 'Auto (Obsidian)');
    for (const [id, t] of Object.entries(THEMES)) if (!t.liquid) themeBtn(id, t.label, t);
    }
    if (has('monkeytype')) {
    // Monkeytype's themes, each tile drawn in its own colours, with a search
    host.createDiv({ cls: 'tvj-style-label', text: 'Monkeytype themes' });
    const search = host.createEl('input', { type: 'search', cls: 'tvj-mt-search', attr: { placeholder: 'Search: olivia, botanical, laser, nord …', 'aria-label': 'Search Monkeytype themes' } });
    search.value = this.mtQuery || '';
    const gallery = host.createDiv({ cls: 'tvj-mt-gallery' });
    const fillGallery = () => {
      gallery.empty();
      const q = search.value.trim().toLowerCase().replace(/[\s_-]+/g, ' ');
      let shown = 0;
      for (const name of Object.keys(MONKEYTYPE_THEMES)) {
        const t = monkeytypeTheme(name);
        if (q && !t.label.includes(q)) continue;
        shown++;
        const id = `mt:${name}`;
        const b = gallery.createEl('button', { cls: `tvj-mt-theme${settings.theme === id ? ' is-active' : ''}`, attr: { title: t.label } });
        b.style.background = t.bg;
        b.style.color = t.text;
        b.createSpan({ cls: 'tvj-mt-name', text: t.label });
        const dots = b.createSpan({ cls: 'tvj-mt-dots' });
        for (const color of [t.accent, t.muted, t.text]) dots.createEl('i').style.background = color;
        b.addEventListener('click', () => { this.mtScroll = gallery.scrollTop; this.pick('theme', id); });
      }
      if (!shown) gallery.createEl('p', { cls: 'tvj-muted', text: 'No theme by that name.' });
    };
    search.addEventListener('input', () => { this.mtQuery = search.value; gallery.scrollTop = 0; fillGallery(); });
    fillGallery();
    gallery.scrollTop = this.mtScroll || 0;
    }
    if (has('pairs')) {
    const pairs = section('Win / loss colours');
    // your own win or loss colour wins over every pair (see applyStyle), so choosing a pair lets go of them
    const ownPair = isLiquid() && (isHex(settings.winColour) || isHex(settings.lossColour) || this.customPair);
    const pairBtn = (id, label, colors) => {
      const b = pairs.createEl('button', { cls: `tvj-swatch ${!ownPair && settings.pair === id ? 'is-active' : ''}` });
      const dots = b.createSpan({ cls: 'tvj-swatch-dots' });
      for (const color of colors) dots.createEl('i').style.background = color;
      b.createSpan({ text: label });
      b.addEventListener('click', () => { this.customPair = false; this.pick('pair', id, isLiquid() ? { winColour: '', lossColour: '' } : null); });
    };
    pairBtn('auto', 'Auto', isLiquid() ? ['var(--tvj-up)', 'var(--tvj-down)'] : ['var(--color-green)', 'var(--color-red)']); // Liquid's Auto is its own green and red
    const current = themeOf(settings.theme);
    if (current && current.error) pairBtn('theme', 'From theme', [current.accent, current.error]);
    for (const [id, x] of Object.entries(PAIRS)) pairBtn(id, x.label, [x.up, x.down]);
    if (isLiquid()) {
      const css = window.getComputedStyle(document.body), under = (css.getPropertyValue('--tvj-bg') || '').trim();
      const now = (key, v) => (isHex(settings[key]) ? settings[key] : shownHex((css.getPropertyValue(v) || '').trim(), under));
      const mine = [['Win', 'winColour', now('winColour', '--tvj-up')], ['Loss', 'lossColour', now('lossColour', '--tvj-down')]];
      const custom = pairs.createEl('button', { cls: `tvj-swatch ${ownPair ? 'is-active' : ''}` });
      const dots = custom.createSpan({ cls: 'tvj-swatch-dots' });
      for (const [, , hex] of mine) dots.createEl('i').style.background = hex;
      custom.createSpan({ text: tx('Custom') });
      custom.addEventListener('click', () => { this.customPair = true; this.keepScroll(() => this.render()); });
      if (ownPair) {
        const row = pairs.createDiv({ cls: 'tvj-ap-own-pair' });
        for (const [label, key, hex] of mine) {
          const field = row.createEl('label', { cls: 'tvj-ap-own-colour' });
          field.createSpan({ text: tx(label) });
          const input = field.createEl('input', { attr: { type: 'color', value: hex.toLowerCase(), 'aria-label': tx(label) } });
          input.addEventListener('change', () => {
            const others = ['winColour', 'lossColour', 'evenColour'].filter((k) => k !== key).map((k) => String(settings[k] || '').toLowerCase());
            if (!settings.matchColours && others.includes(input.value.toLowerCase())) { notify(tx('Two of them have the same colour. Turn on "Allow matching colours" to keep it.')); return; }
            this.pick(key, input.value);
          });
        }
      }
    }
    }
    if (has('accent')) {
    const accents = section('Accent (buttons, meters, highlights)');
    const accentBtn = (value, label, color) => {
      const b = accents.createEl('button', { cls: `tvj-swatch ${settings.accent === value ? 'is-active' : ''}` });
      b.createSpan({ cls: 'tvj-swatch-dots' }).createEl('i').style.background = color;
      b.createSpan({ text: label });
      b.addEventListener('click', () => this.pick('accent', value));
    };
    accentBtn('auto', 'From theme', themeOf(settings.theme) ? themeOf(settings.theme).accent : 'var(--interactive-accent)');
    for (const color of ACCENTS) accentBtn(color, color, color);
    }
    if (has('look') && !BUILD_LOOK) {
    // Look: Classic is the journal as it was; Neo rebuilds every screen after boutique keyboards (milled plates,
    // drawn lettering, contour art) in one neon accent, picked just below it
    const looks = section('Look');
    looks.addClass('tvj-lang-row');
    const lookNow = settings.uiLook === 'liquid' || settings.uiLook === 'neo' || settings.uiLook === 'keycap' ? 'liquid' : 'classic'; // Neo (Volt, Chrome) is not in this build: it opens as Vision
    for (const [value, label] of [['classic', 'Classic'], ['liquid', 'Vision']]) {
      const b = looks.createEl('button', { cls: `tvj-swatch tvj-look-${value} ${lookNow === value ? 'is-active' : ''}` });
      b.createSpan({ cls: 'tvj-look-chip' });
      b.createSpan({ text: label });
      b.addEventListener('click', () => this.pick('uiLook', value));
    }
    if (lookNow === 'neo') {
      // the finish: the dark graphite plate, or Volt's light-grey case in volt and purple (it brings its own colours)
      const finish = section('Neo finish');
      finish.addClass('tvj-lang-row');
      for (const [value, label] of NEO_SCHEMES) {
        const b = finish.createEl('button', { cls: `tvj-swatch tvj-neo-finish-${value} ${(settings.neoScheme || 'graphite') === value ? 'is-active' : ''}` });
        b.createSpan({ cls: 'tvj-look-chip' });
        b.createSpan({ text: label });
        b.addEventListener('click', () => this.pick('neoScheme', value));
      }
    }
    if (lookNow === 'neo' && settings.neoScheme === 'volt') {
      const flavor = section('Volt flavour');
      flavor.addClass('tvj-lang-row');
      for (const [value, label] of VOLT_FLAVORS) {
        const b = flavor.createEl('button', { cls: `tvj-swatch tvj-volt-flavor-${value} ${voltFlavorOf(settings) === value ? 'is-active' : ''}` });
        b.createSpan({ cls: 'tvj-look-chip' });
        b.createSpan({ text: label });
        b.addEventListener('click', () => this.pick('voltFlavor', value));
      }
    }
    if (lookNow === 'neo' && !['volt', 'archive'].includes(settings.neoScheme)) {
      const glow = section('Neo accent');
      glow.addClass('tvj-lang-row');
      for (const [value, label, color] of NEO_ACCENTS) {
        const b = glow.createEl('button', { cls: `tvj-swatch ${(settings.neoAccent || 'mint') === value ? 'is-active' : ''}` });
        b.createSpan({ cls: 'tvj-neo-dot', attr: { style: `--dot: ${color}` } });
        b.createSpan({ text: label });
        b.addEventListener('click', () => this.pick('neoAccent', value));
      }
    }
    }
    if (has('type')) {
    // Typography and corner treatments are visual choices only; defaults preserve the journal's existing look.
    const typeStyles = section('Typography');
    typeStyles.addClass('tvj-lang-row');
    for (const [value, label] of [['system', 'Inter'], ['mono', 'Mono']]) {
      const b = typeStyles.createEl('button', { cls: `tvj-swatch ${ typeStyleOf(settings.typeStyle) === value ? 'is-active' : ''}` });
      b.createSpan({ text: label });
      b.addEventListener('click', () => this.pick('typeStyle', value));
    }
    }
    if (has('shape')) {
    const shapeStyles = section('Shape');
    shapeStyles.addClass('tvj-lang-row');
    for (const [value, label] of [['soft', 'Soft'], ['compact', 'Compact'], ['pill', 'Pill']]) {
      const b = shapeStyles.createEl('button', { cls: `tvj-swatch ${ (settings.shapeStyle || 'soft') === value ? 'is-active' : ''}` });
      b.createSpan({ text: label });
      b.addEventListener('click', () => this.pick('shapeStyle', value));
    }
    }
    if (has('metal')) {
    // Liquid metal: flowing chrome behind every screen (see syncMetal), in a tint of your choice; it stands in for the
    // background picture while it is on.
    host.createDiv({ cls: 'tvj-style-label', text: 'Liquid metal background' });
    const metalOpts = host.createDiv({ cls: 'tvj-wall-opts' });
    const metalRow = (label, choices, current, key) => {
      const line = metalOpts.createDiv({ cls: 'tvj-wall-opt' });
      line.createDiv({ cls: 'tvj-wall-opt-label', text: label });
      const pills = line.createDiv({ cls: 'tvj-pills' });
      for (const [value, text] of choices) {
        pills.createEl('button', { cls: `tvj-pill ${current === value ? 'is-on' : ''}`, text }).addEventListener('click', async () => {
          this.remember();
          settings[key] = value;
          await this.plugin.saveData(settings);
          await this.plugin.applyWallpaper();
          this.keepScroll(() => this.render());
        });
      }
    };
    if (themePaint(settings)) metalOpts.createDiv({ cls: 'tvj-muted', text: 'This theme paints its own background. Turn the metal on to use another.' });
    metalRow('Show', [[false, 'Off'], [true, 'On']], !!settings.liquidMetal, 'liquidMetal');
    if (settings.liquidMetal) {
      metalRow('Finish', [['flow', 'Liquid'], ['paint', 'Paint']], settings.metalFinish === 'paint' ? 'paint' : 'flow', 'metalFinish');
      metalRow('Preset', METAL_TINT_CHOICES, settings.metalTint || 'chrome', 'metalTint');
      if (settings.metalFinish !== 'paint') metalRow('Motion', METAL_MOTIONS, settings.metalMotion || 'flow', 'metalMotion');
      if (settings.metalFinish !== 'paint' && settings.metalMotion !== 'still') metalRow('Speed', METAL_SPEEDS, Number(settings.metalSpeed) || 1, 'metalSpeed');
      metalRow('Brightness', WALLPAPER_DIMS, settings.metalDim || 55, 'metalDim');
      metalOpts.createDiv({ cls: 'tvj-muted', text: 'Paint is one solid, glossy colour, like a car. Liquid is flowing metal: it moves slowly, only on the screen in front, and holds still with Reduce motion. Still draws it once, as a picture. Your background picture comes back when it is off.' });
    }
    }
    if (has('wallpaper')) {
    // Vision: one flat colour behind every screen instead of a picture (it replaces the theme's frame colour; the theme's text must still read on it)
    if (isLiquid()) {
      host.createDiv({ cls: 'tvj-style-label', text: 'Solid background colour' });
      const dark = themeScheme(themeOf(settings.theme)) !== 'light';
      const swatches = dark ? ['#000000', '#111111', '#1c1c1e', '#0b1320', '#0d1a14', '#1a1024', '#211510', '#240c0c'] : ['#ffffff', '#f4f4f2', '#e9e4d8', '#d9e1ea', '#dde5da', '#f1e3e0', '#e3e0f0'];
      const now = /^#[0-9a-f]{6}$/i.test(settings.solidBackground || '') ? settings.solidBackground.toLowerCase() : '';
      const dots = host.createDiv({ cls: 'tvj-ap-dots' });
      const setSolid = async (hex) => {
        const text = (themeOf(settings.theme) || {}).text;
        if (hex && text && contrastRatio(text, hex) < 4.5) { new Notice(tx('This theme\'s text would be hard to read on that colour. Pick a closer shade.')); return; }
        this.remember();
        settings.solidBackground = hex;
        await this.plugin.saveData(settings);
        this.plugin.applyStyle();
        await this.plugin.applyWallpaper();
        this.render();
      };
      dots.createEl('button', { cls: `tvj-pill ${now ? '' : 'is-on'}`, text: tx('Off') }).addEventListener('click', () => setSolid(''));
      for (const hex of swatches) apDot(dots, hex, hex, now === hex, false, () => setSolid(hex));
      const own = dots.createEl('label', { cls: 'tvj-ap-dot tvj-ap-wheel', attr: { title: tx('Your own') } });
      own.createEl('input', { attr: { type: 'color', 'aria-label': tx('Your own'), value: now || (dark ? '#111111' : '#f4f4f2') } }).addEventListener('change', (e) => setSolid(e.target.value));
    }
    // A picture or a video of your own behind every screen of the plugin, kept in the vault next to the card pictures.
    host.createDiv({ cls: 'tvj-style-label', text: 'Background picture or video (every screen)' });
    const wall = host.createDiv({ cls: 'tvj-options tvj-wallpaper-row' });
    const own = !!this.plugin.pictureFile('wallpaper');
    const preset = wallPresetKey(settings.wallpaperPreset);
    const themed = (THEMES[settings.theme] || {}).wallpaper; // Zagato's own picture shows whatever is picked here
    const has = own || !!preset || !!themed;
    const input = wall.createEl('input', { attr: { type: 'file', accept: 'image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,.mov,.m4v', hidden: 'true' } });
    const changed = async () => { await this.plugin.applyWallpaper(); this.render(); };
    input.addEventListener('change', async () => {
      if (input.files && input.files[0] && await this.plugin.savePicture('wallpaper', input.files[0])) {
        settings.wallpaperPreset = ''; await this.plugin.saveData(settings); // your own picture takes over from an original
        await changed();
      }
    });
    // the bundled photos, grouped dark and light (the group matching the theme first), each in colour or greyscale; picking one keeps your own picture to go back to
    const pickPreset = async (key) => {
      this.remember(); settings.wallpaperPreset = key;
      await this.plugin.saveData(settings); await changed();
    };
    if (own) {
      const t = host.createDiv({ cls: 'tvj-wall-presets' }).createEl('button', { cls: `tvj-wall-tile is-own ${preset ? '' : 'is-on'}` });
      t.createSpan({ cls: 'tvj-wall-tile-name', text: 'Your picture' });
      t.addEventListener('click', () => pickPreset(''));
    }
    const lazy = new Map();
    const seen = typeof IntersectionObserver === 'function' ? new IntersectionObserver((hits) => {
      for (const h of hits) if (h.isIntersecting) { seen.unobserve(h.target); const go = lazy.get(h.target); lazy.delete(h.target); if (go) go(); }
    }, { root: null, rootMargin: '200px' }) : null;
    const presetsBox = host.createDiv();
    const lightFirst = themeScheme(themeOf(settings.theme)) === 'light';
    for (const tone of lightFirst ? ['light', 'dark'] : ['dark', 'light']) {
      presetsBox.createDiv({ cls: 'tvj-style-label', text: tone === 'light' ? 'Light' : 'Dark' });
      const grid = presetsBox.createDiv({ cls: 'tvj-wall-presets' });
      for (const w of WALL_PRESETS.filter((x) => x.tone === tone)) {
        const t = grid.createEl('button', { cls: `tvj-wall-tile ${preset === w.key ? 'is-on' : ''}`, attr: { 'aria-label': w.name } });
        // the small preview is read only once the tile is near view, and painted on a frame of its own
        const paint = () => this.plugin.wallPresetUrl(w.key, !!settings.wallpaperGrey, true).then((u) => { if (!u) return;
          requestAnimationFrame(() => {
            // inline and important: the look's own button colours would paint over the thumbnail
            t.style.setProperty('background', `center / cover no-repeat url("${u}")`, 'important');
          });
        });
        if (seen) { lazy.set(t, paint); seen.observe(t); } else paint();
        t.createSpan({ cls: 'tvj-wall-tile-name', text: w.name });
        t.addEventListener('click', () => pickPreset(preset === w.key ? '' : w.key));
      }
    }
    presetsBox.createDiv({ cls: 'tvj-muted tvj-wall-credit', text: `${brandName()} originals · photos from Unsplash` });
    const adapter = this.app && this.app.vault && this.app.vault.adapter;
    if (adapter && typeof adapter.exists === 'function') {
      this.plugin.wallDir().then(async (dir) => {
        if (await adapter.exists(`${dir}/ridge.jpg`) || !presetsBox.isConnected) return;
        presetsBox.empty(); // none downloaded: say where to get them instead of showing empty tiles
        presetsBox.createDiv({ cls: 'tvj-muted', text: 'Backgrounds are a separate download. Unzip it and put the “Vision Backgrounds” folder at the top of your vault.' });
        presetsBox.createEl('button', { text: 'Get the backgrounds' }).addEventListener('click', () => window.open(WALL_DOWNLOAD_URL));
      }).catch(() => {});
    }
    wall.createEl('button', { text: own ? 'Change your picture' : 'Upload a picture or video' }).addEventListener('click', () => input.click());
    wall.createEl('button', { text: 'Use a video link' }).addEventListener('click', () => {
      new TextPromptModal(this.app, 'Paste a video link (YouTube, TikTok, Instagram…)', '', async (link) => {
        if (!await this.plugin.setPictureFromYouTube('wallpaper', link)) return;
        // without yt-dlp (or on a phone) only the video's cover can be fetched: it becomes a still background
        const now = this.plugin.pictureFile('wallpaper');
        if (now && !CARD_VIDEO_EXTS.includes(now.extension)) notify('The video could not be downloaded here (it needs yt-dlp on a computer), so its cover is the background for now.');
        await changed();
      }).open();
    });
    if (has) {
      if (own || preset) wall.createEl('button', { text: 'Remove the background' }).addEventListener('click', async () => {
        if (preset) { settings.wallpaperPreset = ''; await this.plugin.saveData(settings); await changed(); return; }
        if (await this.plugin.savePicture('wallpaper', null)) await changed();
      });
      // two labelled rows of pills: how much the theme's colour washes over it, and how it sits on the screen
      const opts = host.createDiv({ cls: 'tvj-wall-opts' });
      const row = (label, choices, current, key) => {
        const line = opts.createDiv({ cls: 'tvj-wall-opt' });
        line.createDiv({ cls: 'tvj-wall-opt-label', text: label });
        const pills = line.createDiv({ cls: 'tvj-pills' });
        for (const [value, text] of choices) {
          pills.createEl('button', { cls: `tvj-pill ${current === value ? 'is-on' : ''}`, text }).addEventListener('click', async () => {
            this.remember();
            settings[key] = value;
            await this.plugin.saveData(settings);
            await changed();
          });
        }
      };
      row('Brightness', WALLPAPER_DIMS, settings.wallpaperDim == null ? 55 : settings.wallpaperDim, 'wallpaperDim');
      row('Size', [['fill', 'Fill the screen'], ['fit', 'Show all of it']], settings.wallpaperFit || 'fill', 'wallpaperFit');
      if (preset || themed) row('Colour', [[false, 'Colour'], [true, 'Greyscale']], !!settings.wallpaperGrey, 'wallpaperGrey');
    }
    }
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** The back arrow at the top of a firm's plans and the account form: a quiet kit button in the Liquid look, the round old one otherwise. */
function firmBackButton(head, run) {
  if (isLiquid()) return vkButton(head, tx('Back'), run, { kind: 'quiet', icon: 'arrow-left', iconOnly: true, cls: 'vk-firm-back' });
  const b = head.createEl('button', { cls: 'tvj-firm-back', text: '←', attr: { 'aria-label': 'Back' } });
  b.addEventListener('click', run);
  return b;
}

/** A dialog's save row, pinned to the bottom so it is always within reach of a long form, with the shortcut beside it. */
function saveFoot(row) {
  const liquid = isLiquid();
  row.settingEl.addClass(liquid ? 'vk-modal-foot' : 'tvj-modal-foot');
  const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform || '');
  row.setDesc(mac ? tx('⌘↵ saves') : tx('Ctrl+Enter saves'));
  // the row moves out of the scrolling fields into the dialog's frame, under them (a redraw replaces the old one)
  const dialog = row.settingEl.closest ? row.settingEl.closest('.modal') : null;
  if (dialog) {
    for (const old of dialog.querySelectorAll(':scope > .tvj-modal-foot, :scope > .vk-modal-foot')) old.remove();
    dialog.addClass('has-foot');
    dialog.appendChild(row.settingEl);
  }
  if (liquid) dressFoot(row);
  return row;
}

/** Vision: the foot's buttons become kit buttons (the main one solid, the rest hairline); each one runs the original button, so every handler stays as it was. */
function dressFoot(row) {
  const old = row.controlEl && row.controlEl.querySelectorAll ? [...row.controlEl.querySelectorAll('button')] : [];
  for (const b of old) {
    const label = tx(b.textContent || '');
    vkButton(row.controlEl, label, () => b.click(), { kind: b.classList.contains('mod-cta') ? 'primary' : 'secondary' });
    b.style.display = 'none';
  }
}

/** A labelled setting row: Obsidian's own Setting, wearing the kit's field look (label above, underline) in Vision. */
function formSetting(parent) {
  const s = new Setting(parent);
  if (isLiquid() && s.settingEl && s.settingEl.addClass) {
    s.settingEl.addClass('vk-field');
    if (s.nameEl && s.nameEl.addClass) s.nameEl.addClass('vk-label');
  }
  return s;
}

/** A tap-on-and-off chip: the kit's toggle in Vision, the old chip elsewhere. `run()` is called on every tap. */
function formChip(parent, label, on, run, opts = {}) {
  if (isLiquid()) return vkToggle(parent, label, on, run, { tone: opts.tone, title: opts.title });
  const chip = parent.createEl('button', { cls: `tvj-chip${on ? ' is-on' : ''}${opts.tone ? ` is-${opts.tone}` : ''}`, text: label, attr: { 'aria-pressed': String(!!on), ...(opts.title ? { title: opts.title } : {}) } });
  chip.addEventListener('click', run);
  return chip;
}
/** Lights or dims a formChip. */
function formChipSet(chip, on) { if (isLiquid()) vkToggleSet(chip, on); else { chip.toggleClass('is-on', !!on); chip.setAttr('aria-pressed', String(!!on)); } }

/** A row of numbers in a dialog: in Vision a hairline strip of kit stats, elsewhere the old tiles. Fill it with dialogTile. */
function dialogStrip(parent) { return parent.createDiv({ cls: isLiquid() ? 'vk-strip vk-strip--flow' : 'tvj-tiles' }); }
/** One number in a dialogStrip: a micro-label over a figure (and a quiet line). opts.tone 'tvj-pos' | 'tvj-neg' colours it; opts.valueCls / opts.fit are the old tile's value class and
 *  its shrink-to-fit. Returns the element holding the number, so a later change can set its text. */
function dialogTile(strip, label, value, opts = {}) {
  if (isLiquid()) {
    const stat = vkStat(strip, tx(label), value, opts.sub || '', { unit: '', size: 'm', numTone: opts.tone === 'tvj-pos' ? 'gain' : opts.tone === 'tvj-neg' ? 'lose' : '' });
    return stat.vkNum;
  }
  const el = strip.createDiv({ cls: 'tvj-tile' });
  el.createDiv({ cls: 'tvj-tile-label', text: label });
  const num = el.createDiv({ cls: `${opts.valueCls || 'tvj-tile-value'} ${opts.tone || ''}`.trim(), text: value });
  if (opts.fit) fitValue(num);
  if (opts.sub) el.createDiv({ cls: 'tvj-tile-sub', text: opts.sub });
  return num;
}

/** A form field's frame: its label, then the controls. */
function tfField(parent, label, cls) {
  if (isLiquid()) {
    const wrap = parent.createDiv({ cls: `vk-tf-field${cls ? ` ${cls}` : ''}` });
    vkLabel(wrap, tx(label));
    return wrap;
  }
  const wrap = parent.createDiv({ cls: `tvj-tf-field${cls ? ` ${cls}` : ''}` });
  wrap.createDiv({ cls: 'tvj-tf-label', text: tx(label) });
  return wrap;
}

/** L / S presses the Long or Short key and 1 to 5 a grade, unless the key is typed into a field */
function quickKey(dialog, e) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return false;
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName || ''))) return false;
  const k = String(e.key || '').toLowerCase();
  let b = null;
  if (k === 'l' || k === 's') b = dialog.querySelector(`.tvj-tf-side-key.is-${k === 'l' ? 'long' : 'short'}, .vk-side.is-${k === 'l' ? 'long' : 'short'}`);
  else if (/^[1-5]$/.test(k)) b = dialog.querySelectorAll('.tvj-tf-grade, .vk-grade')[Number(k) - 1] || null;
  if (!b) return false;
  e.preventDefault();
  b.click();
  return true;
}

class NewTradeModal extends ThemedModal {
  /** `item` = { file, trade } to edit that trade's numbers; without it the form creates a new trade note. */
  constructor(app, plugin, item) {
    super(app);
    this.plugin = plugin;
    this.item = item || null;
    // ⌘↵ / Ctrl+Enter saves from anywhere in the form
    if (this.scope) this.scope.register(['Mod'], 'Enter', (e) => { e.preventDefault(); this.save(); return false; });
    // and, away from a text field, L / S picks the side and 1 to 5 the grade (A+ to F), as in LiquidJournal's Quick Log
    // (on the page, since a click on a blank spot leaves the focus on the body; it stops once the dialog is gone)
    if (this.modalEl && typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const onKey = (e) => {
        if (!this.modalEl.isConnected) { if (this.shown) document.removeEventListener('keydown', onKey); return; }
        this.shown = true;
        if (!e.defaultPrevented) quickKey(this.modalEl, e);
      };
      document.addEventListener('keydown', onKey);
    }
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    this.f = {
      date: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`, time: `${pad(now.getHours())}:${pad(now.getMinutes())}`,
      symbol: 'NQ', direction: 'long', entry: '', exit: '', stop: '', moveBe: '', target: '', qty: '1', pointValue: '20', fees: '0',
      account: plugin.settings.lastAccount || '', setups: '', tags: '', mistakes: '', thesis: '', notes: '', exitTime: '', exitDate: '',
      market: plugin.settings.lastMarket === 'cfd' ? 'cfd' : 'futures', pnlOverride: '',
      pnlOnly: false, pnl: '', // pnl: the P&L before fees, when it is typed in instead of prices
      scaledOut: false, exitsText: '', // partial exits: one per line, "1 @ 29,529.25 20:56" (see parseExitLines)
      kind: '', // '' a trade you took, or 'missed' / 'backtest' (journaled, counted nowhere)
      plan: '', grade: '', feelings: '', // the review: followed the plan 'yes' / 'no', a grade (TRADE_GRADES), how it felt
      playbook: '', targets: '', confluences: '', confirmations: '', bonus: '', postLoss: '', feelingsGood: '', feelingsBad: '', // the advanced review
      mae: '', mfe: '', exitReason: '', // points against / for you while it was open, and why it ended
    };
    if (item) {
      const t = item.trade;
      Object.assign(this.f, {
        date: t.date, time: t.time, symbol: t.symbol, direction: t.direction, entry: String(t.entry), exit: String(t.exit),
        stop: t.stop === null ? '' : String(t.stop), moveBe: Number.isFinite(t.moveBe) ? String(t.moveBe) : '', target: Number.isFinite(t.target) ? String(t.target) : '', qty: String(t.qty), pointValue: String(t.pointValue), fees: String(t.fees),
        account: t.account, setups: (t.setups || []).join(', '), tags: t.tags.join(', '), mistakes: t.mistakes.join(', '),
      });
      this.duration = t.duration; // kept as it is unless a new exit time is typed
      this.f.market = t.market === 'cfd' ? 'cfd' : 'futures';
      this.f.pnlOverride = Number.isFinite(t.pnlOverride) ? String(t.pnlOverride) : '';
      if (t.pnlOnly) Object.assign(this.f, { pnlOnly: true, pnl: String(Math.round((netPnl(t) + t.fees) * 100) / 100), entry: '', exit: '', pnlOverride: '' });
      if ((t.exits || []).length > 1) Object.assign(this.f, { scaledOut: true, exitsText: t.exits.join('\n') });
      this.f.kind = t.kind || '';
      Object.assign(this.f, { plan: t.followedPlan === true ? 'yes' : t.followedPlan === false ? 'no' : '', grade: t.grade || '', feelings: (t.feelings || []).join(', ') });
      Object.assign(this.f, {
        mae: Number.isFinite(t.mae) ? String(t.mae) : '', mfe: Number.isFinite(t.mfe) ? String(t.mfe) : '', exitReason: t.exitReason || '',
        feelings: '', playbook: t.playbook || '', targets: (t.targets || []).join(', '), confluences: (t.confluences || []).join(', '), confirmations: (t.confirmations || []).join(', '), bonus: (t.bonus || []).join(', '), postLoss: t.postLoss || '',
        feelingsGood: (t.feelings || []).filter((x) => !TRADE_FEELINGS.bad.includes(x)).join(', '), feelingsBad: (t.feelings || []).filter((x) => TRADE_FEELINGS.bad.includes(x)).join(', '),
      });
    }
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    if (this.modalEl && this.modalEl.addClass) this.modalEl.addClass('tvj-trade-form');
    const LQ = isLiquid(); // Vision draws the form on the kit; Classic keeps its own parts
    if (LQ && this.modalEl && this.modalEl.addClass) this.modalEl.addClass('vk-trade');
    const settings = this.plugin.settings;
    const full = settings.tradeFormMode !== 'quick';
    const self = this;
    const head = contentEl.createDiv({ cls: LQ ? 'vk-modal-head vk-tf-head' : 'tvj-tf-head' });
    if (LQ) head.createEl('h2', { cls: 'vk-modal-title', text: tx(this.item ? 'Edit trade' : 'New trade') });
    else accentTitle(head, 'h2', this.item ? 'Edit trade' : 'New trade', undefined, 'last');
    if (!this.item) {
      // or bring in a whole export at once
      const importTrades = () => { this.close(); new ImportCsvModal(this.app, this.plugin).open(); };
      if (!LQ) head.createEl('button', { cls: 'tvj-tf-import', text: tx('Import trades') }).addEventListener('click', importTrades);
    }
    // Quick keeps the numbers; Full adds the review: plan, setups, mistakes, how it felt and a grade
    const bar = contentEl.createDiv({ cls: LQ ? 'vk-tf-bar' : 'tvj-tf-bar' });
    const seg = (parent, options, current, pick, label) => {
      if (LQ) {
        // one choice out of a few: kit tabs (the chosen one is a solid pill)
        const tabs = vkTabs(parent, options.map(([value, name]) => [value, tx(name)]), current, pick, { cls: 'vk-tf-seg' });
        tabs.setAttribute('aria-label', tx(label));
        return tabs;
      }
      const row = parent.createDiv({ cls: 'tvj-seg', attr: { role: 'group', 'aria-label': tx(label) } });
      for (const [value, name] of options) {
        const b = row.createEl('button', { text: tx(name), attr: { 'aria-pressed': String(value === current) } });
        if (value === current) b.addClass('is-active');
        b.addEventListener('click', () => { if (value !== current) pick(value); });
      }
      return row;
    };
    const setMode = async (v) => {
      settings.tradeFormMode = v;
      await this.plugin.saveData(settings);
      this.redraw(() => this.onOpen());
    };
    if (!LQ) seg(bar, [['quick', 'Quick'], ['full', 'Full']], full ? 'full' : 'quick', setMode, 'Form');
    if (!LQ && !document.body.classList.contains('is-mobile')) bar.createDiv({ cls: LQ ? 'vk-hint' : 'tvj-tf-keys', text: tx('L / S = side · 1–5 = grade') });
    // a missed or backtested trade is journaled like any other but counted nowhere
    // Liquid adds a fourth: a day you chose not to trade, logged on its own (no prices)
    seg(bar, [['', 'Taken'], ['missed', 'Missed'], ['backtest', 'Backtest'], ...(isLiquid() && !this.item ? [['notrade', 'No trade day']] : [])], this.f.kind, (v) => { this.f.kind = v; this.redraw(() => this.onOpen()); }, 'Trade');
    if (this.f.kind === 'notrade' && !this.item) { this.drawNoTrade(contentEl); return; }

    const body = contentEl.createDiv({ cls: LQ ? 'vk-tf' : 'tvj-tf' });
    const main = body.createDiv({ cls: LQ ? 'vk-tf-main' : 'tvj-tf-main' });
    const side = body.createDiv({ cls: LQ ? 'vk-tf-side' : 'tvj-tf-side' });
    const card = (title, extra) => {
      if (LQ) return vkCard(main, { label: tx(title), cls: `vk-tf-card${extra ? ` ${extra}` : ''}` });
      const box = main.createDiv({ cls: `tvj-tf-card${extra ? ` ${extra}` : ''}` });
      box.createDiv({ cls: 'tvj-tf-title', text: tx(title) });
      return box;
    };
    let at = main; // where the next field goes
    // Vision: rarely used fields fold away. What was open stays open the next time; a fold holding a value starts open
    const fold = (parent, key, title, hasValue) => {
      if (!LQ) return parent;
      const kept = (settings.tradeFormOpen || {})[key];
      const d = parent.createEl('details', { cls: 'vk-fold' });
      if (kept === true || (kept === undefined && hasValue)) d.setAttribute('open', '');
      d.createEl('summary', { cls: 'vk-fold-head', text: tx(title) });
      d.addEventListener('toggle', () => { settings.tradeFormOpen = { ...(settings.tradeFormOpen || {}), [key]: !!d.open }; this.plugin.saveData(settings); });
      return d.createDiv({ cls: 'vk-fold-body' });
    };
    const grid = (box) => { at = box.createDiv({ cls: LQ ? 'vk-tf-grid' : 'tvj-tf-grid' }); return at; };

    // every field that feeds the result refreshes the "Calculated" line under the form's numbers
    let preview = null;
    const refresh = () => { if (preview) preview(); };
    this.inputs = {}; // field -> its input, so a wrong value can be pointed out
    const text = (name, key, placeholder) =>
      formSetting(at).setName(name).addText((c) => {
        this.inputs[key] = c.inputEl;
        c.setPlaceholder(placeholder || '').setValue(this.f[key]).onChange((v) => { this.f[key] = v; refresh(); });
      });
    // prices and amounts get their thousands commas while typing, so "29,815.50" never has to be typed by hand
    const amount = (c, key) => {
      this.inputs[key] = c.inputEl;
      c.inputEl.inputMode = 'decimal';
      c.setValue(withThousands(this.f[key]));
      c.inputEl.addEventListener('input', () => { formatAmountInput(c.inputEl); this.f[key] = c.inputEl.value; refresh(); });
    };
    const price = (name, key, placeholder) =>
      formSetting(at).setName(name).addText((c) => { amount(c, key); c.setPlaceholder(placeholder || '').onChange((v) => { this.f[key] = v; refresh(); }); });
    // times: two lists, hours 00-23 and minutes, so the clock is always 24-hour whatever the device is set to
    const clocks = {};
    const clock = (name, key, optional, desc, changed) => {
      const row = formSetting(at).setName(name);
      if (desc) row.setDesc(desc);
      const [h0, m0] = /^\d{1,2}:\d{2}$/.test(this.f[key]) ? this.f[key].split(':') : ['', ''];
      const pad2 = (k) => String(k).padStart(2, '0');
      const make = (count, current, label) => {
        const el = row.controlEl.createEl('select', { cls: 'dropdown tvj-clock', attr: { 'aria-label': label } });
        if (optional) el.createEl('option', { text: '--', value: '' });
        for (let k = 0; k < count; k++) el.createEl('option', { text: pad2(k), value: pad2(k) });
        el.value = current === '' ? (optional ? '' : '00') : pad2(Number(current));
        return el;
      };
      const hour = make(24, h0, `${name}: hour`);
      row.controlEl.createSpan({ cls: 'tvj-clock-sep', text: ':' });
      const minute = make(60, m0, `${name}: minute`);
      const update = (what) => {
        // picking one half of an empty optional time fills the other with 00; clearing one clears both
        if (optional && what.value === '') { hour.value = ''; minute.value = ''; }
        else if (optional) { if (hour.value === '') hour.value = '00'; if (minute.value === '') minute.value = '00'; }
        this.f[key] = hour.value === '' ? '' : `${hour.value}:${minute.value}`;
        if (changed) changed();
      };
      hour.addEventListener('change', () => update(hour));
      minute.addEventListener('change', () => update(minute));
      clocks[key] = (hhmm) => { [hour.value, minute.value] = hhmm.split(':'); this.f[key] = hhmm; if (changed) changed(); };
    };
    const chipRow = (...args) => this.chipRow(...args);
    const known = this.plugin.getTrades().map((x) => x.trade);
    // what you use most comes first, then the ready-made names
    const usedMost = (pick) => {
      const count = new Map();
      for (const t of known) for (const n of pick(t) || []) count.set(n, (count.get(n) || 0) + 1);
      return [...count].sort((a, b) => b[1] - a[1]).map(([n]) => n);
    };

    // ---- the trade: what, when, which way, which account
    const trade = card('Trade');
    let pointValueInput;
    let symbolList = null;
    const fillSymbols = () => {
      symbolList.empty();
      for (const sym of Object.keys(INSTRUMENTS[this.f.market])) symbolList.createEl('option', { value: sym });
    };
    const applyInstrument = () => {
      const value = instrumentValue(this.f.market, this.f.symbol);
      if (value && pointValueInput) {
        this.f.pointValue = String(value);
        pointValueInput.setValue(this.f.pointValue);
      }
      refresh();
    };
    grid(trade);
    formSetting(at).setName('Symbol').addText((c) => {
      symbolList = contentEl.createEl('datalist', { attr: { id: 'tvj-symbols' } });
      fillSymbols();
      this.inputs.symbol = c.inputEl;
      c.inputEl.setAttribute('list', 'tvj-symbols');
      c.inputEl.style.textTransform = 'uppercase'; // symbols are stored in capitals; show them that way while typing
      c.setPlaceholder('NQ, ES, EURUSD…').setValue(this.f.symbol).onChange((v) => {
        this.f.symbol = v.toUpperCase();
        applyInstrument();
        showMarket();
      });
    });
    const marketRow = formSetting(at).setName('Market').addDropdown((d) => d.addOption('futures', 'Futures').addOption('cfd', 'CFD').setValue(this.f.market).onChange((v) => {
      this.f.market = v;
      fillSymbols();
      applyInstrument();
    }));
    // a known futures symbol says its market itself; the list shows for anything else
    const showMarket = () => { if (LQ && marketRow.settingEl && marketRow.settingEl.toggleClass) marketRow.settingEl.toggleClass('vk-hidden', this.f.market === 'futures' && !!instrumentValue('futures', this.f.symbol)); };
    showMarket();
    let lands = null;
    formSetting(at).setName('Entry date').addText((c) => {
      this.inputs.date = c.inputEl;
      c.inputEl.type = 'date';
      c.inputEl.classList.add('tvj-date');
      c.setValue(this.f.date).onChange((v) => { this.f.date = v; if (lands) lands(); });
    });
    let syncSession = null;
    clock('Entry time', 'time', false, '', () => { if (lands) lands(); if (syncSession) syncSession(); });
    // long or short: two big keys
    const sides = trade.createDiv({ cls: LQ ? 'vk-sides' : 'tvj-tf-sides' });
    const sideKey = LQ ? '.vk-side' : '.tvj-tf-side-key';
    for (const [value, name, arrow] of [['long', 'Long', '↑'], ['short', 'Short', '↓']]) {
      const b = sides.createEl('button', { cls: `${LQ ? 'vk-side' : 'tvj-tf-side-key'} is-${value}`, attr: { 'aria-pressed': String(this.f.direction === value) } });
      b.createSpan({ cls: LQ ? 'vk-side-arrow' : 'tvj-tf-arrow', text: arrow });
      b.createSpan({ text: tx(name) });
      if (this.f.direction === value) b.addClass('is-on');
      b.addEventListener('click', () => {
        this.f.direction = value;
        sides.querySelectorAll(sideKey).forEach((k) => { const on = k === b; k.toggleClass('is-on', on); k.setAttr('aria-pressed', String(on)); });
        refresh();
      });
    }
    // the session the entry time falls in (New York clock); a chip sets the time to that session's open
    const session = tfField(trade, 'Session');
    const sessionRow = session.createDiv({ cls: LQ ? 'vk-tf-chips' : 'tvj-tf-chips' });
    const landsLine = session.createDiv({ cls: LQ ? 'vk-hint' : 'tvj-tf-lands' });
    const sessionKeys = {};
    for (const name of Object.keys(TRADE_SESSIONS)) {
      // a tap sets the entry time to that session's open (the chip for the session the time falls in is lit), so it is a toggle, not a tab
      sessionKeys[name] = formChip(sessionRow, name, false, () => {
        const local = localTimeAt(this.f.date, TRADE_SESSIONS[name]);
        if (local && clocks.time) clocks.time(local);
      }, { title: `${tx('Set the entry time to')} ${TRADE_SESSIONS[name]} ${tx('New York time')}` });
    }
    lands = () => {
      const s = tradeSession(this.f.date, this.f.time);
      for (const [name, chip] of Object.entries(sessionKeys)) formChipSet(chip, name === s);
      const d = new Date(`${this.f.date}T12:00:00`);
      const day = Number.isFinite(d.getTime()) ? d.toLocaleDateString(LANG === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
      const where = s ? `${day} · ${s}` : day;
      landsLine.setText(this.f.kind
        ? (LANG === 'vi' ? `Vào ngày ${where}. Không tính vào đâu cả.` : `Lands on ${where}. Counted nowhere.`)
        : (LANG === 'vi' ? `Vào ngày ${where}. Tính vào P&L của ngày đó.` : `Lands on ${where}. Counts in that day's P&L.`));
    };
    lands();
    // account: your live accounts as chips, or any name typed in
    const accountField = tfField(trade, 'Account');
    const accountRow = accountField.createDiv({ cls: LQ ? 'vk-tf-chips' : 'tvj-tf-chips' });
    const live = this.plugin.allAccounts(known).filter((a) => a !== NO_ACCOUNT && !accountStatus(a, known, settings.accountInfo).blown);
    const accountChips = [];
    let accountInput = null;
    const markAccount = () => accountChips.forEach(([a, chip]) => formChipSet(chip, a === this.f.account.trim()));
    for (const a of [...new Set([...live, ...(this.f.account && !live.includes(this.f.account) ? [this.f.account] : [])])]) {
      const chip = formChip(accountRow, a, false, () => { this.f.account = this.f.account === a ? '' : a; if (accountInput) accountInput.value = ''; markAccount(); });
      accountChips.push([a, chip]);
    }
    accountInput = accountRow.createEl('input', { cls: LQ ? 'vk-own' : 'tvj-tf-own', attr: { type: 'text', placeholder: tx(live.length ? 'or another name' : 'Account name'), 'aria-label': tx('Account') } });
    accountInput.value = accountChips.some(([a]) => a === this.f.account.trim()) ? '' : this.f.account; // a chip shows it already
    accountInput.addEventListener('input', () => { this.f.account = accountInput.value.trim(); markAccount(); });
    markAccount();

    // ---- execution: the numbers, or the P&L alone
    const pnlOnly = !!this.f.pnlOnly;
    const exec = card('Execution');
    const execHead = LQ ? exec.vkCard.querySelector('.vk-card-head') : exec.querySelector('.tvj-tf-title');
    seg(execHead, [[false, 'Prices'], [true, 'P&L only']], pnlOnly, (v) => { this.f.pnlOnly = v; this.redraw(() => this.onOpen()); }, 'Execution');
    let result = null, pnlRow = null;
    grid(exec);
    if (pnlOnly) {
      pnlRow = formSetting(at).setName('P&L ($)').addText((c) => { amount(c, 'pnl'); c.setPlaceholder('e.g. 450 or -120.50'); });
      text('Fees ($)', 'fees', '0');
    } else {
      price('Entry price', 'entry', 'e.g. 29,815.50');
      if (!this.f.scaledOut) price('Exit price', 'exit', 'e.g. 29,830.25');
      else formSetting(at).setName('Exits').setDesc('One per line: size @ price, and the time if you know it.').addTextArea((c) => {
        this.inputs.exitsText = c.inputEl;
        c.inputEl.rows = 3;
        c.setPlaceholder('1 @ 29,529.25 20:56\n1 @ 29,560.50 20:58').setValue(this.f.exitsText).onChange((v) => { this.f.exitsText = v; refresh(); });
      });
      price('Stop loss', 'stop', 'optional, for R');
      if (!this.f.scaledOut) text('Size', 'qty', '1 contract, or 0.10 lot');
      else at.createDiv();
      const more = fold(exec, 'exec', 'More', !!(this.f.moveBe || this.f.target || this.f.exitDate || this.f.exitTime || this.f.scaledOut || Number(this.f.fees)));
      if (LQ) grid(more);
      price('Take profit', 'target', 'optional, your target');
      price('Move SL to BE', 'moveBe', 'optional, break-even price');
      formSetting(at).setName('Value of a 1.0 move ($)').addText((c) => {
        pointValueInput = c;
        this.inputs.pointValue = c.inputEl;
        c.setValue(this.f.pointValue).onChange((v) => { this.f.pointValue = v; refresh(); });
      });
      text('Fees ($)', 'fees', '0');
      // a trade held overnight (or over a weekend) closes on a later day
      let exitDesc = '';
      if (this.item && this.duration) {
        const out = new Date(Date.parse(`${this.item.trade.date}T${this.item.trade.time}:00Z`) + this.duration * 1000);
        if (Number.isFinite(out.getTime())) exitDesc = `Saved: ${out.toISOString().slice(0, 10)} ${out.toISOString().slice(11, 16)} (held ${shortDuration(this.duration)}). Leave empty to keep it.`;
      }
      clock('Exit time', 'exitTime', true, exitDesc || 'Optional, for the duration charts.');
      formSetting(at).setName('Exit date').setDesc('Only when held overnight.').addText((c) => {
        c.inputEl.type = 'date';
        c.inputEl.classList.add('tvj-date');
        c.setValue(this.f.exitDate).onChange((v) => { this.f.exitDate = v; });
      });
      at = LQ ? more : exec;
      // scaled out: the exits one per line instead of one exit price and size (the size is their total)
      formSetting(at).setName('Partial exits').setDesc('Closed in parts: type each exit with its size.').setClass(LQ ? 'vk-inline' : 'tvj-tf-inline')
        .addToggle((c) => c.setValue(!!this.f.scaledOut).onChange((v) => { this.f.scaledOut = v; this.redraw(() => this.onOpen()); }));
      at = exec;
      // the result: what the numbers above give, and a place to type the broker's own figure instead
      result = formSetting(at).setName('Net P&L ($)').setClass(LQ ? 'vk-result' : 'tvj-tf-result').addText((c) => {
        amount(c, 'pnlOverride');
        c.setPlaceholder('from the prices').onChange((v) => { this.f.pnlOverride = v; refresh(); });
      });
    }
    preview = () => {
      const num = formNumber;
      if (pnlRow) {
        const base = num(this.f.pnl), fees = Number.isFinite(num(this.f.fees)) ? num(this.f.fees) : 0;
        const net = money(Math.round((base - fees) * 100) / 100);
        pnlRow.setDesc(Number.isFinite(base) ? (LANG === 'vi' ? `Trước phí. Sau phí: ${net}` : `Before fees. After fees: ${net}`) : tx('Before fees, e.g. 450 or -120.50.'));
        return;
      }
      const parts = this.f.scaledOut ? parseExitLines(this.f.exitsText) : null;
      const t = { entry: num(this.f.entry), exit: parts ? parts.exit : num(this.f.exit), qty: parts ? parts.qty : num(this.f.qty), pointValue: num(this.f.pointValue), fees: Number.isFinite(num(this.f.fees)) ? num(this.f.fees) : 0, direction: this.f.direction };
      const ready = [t.entry, t.exit, t.qty, t.pointValue].every(Number.isFinite);
      const typed = num(this.f.pnlOverride);
      const value = Number.isFinite(typed) ? typed : ready ? Number(computedPnl(t).toFixed(2)) : NaN;
      const calc = ready ? `${tx('From the prices')}: ${money(Number(computedPnl(t).toFixed(2)))}` : tx('Calculated once entry, exit and size are filled in');
      result.setDesc(Number.isFinite(typed) ? `${calc} · ${tx('your figure is used')}` : `${calc}. ${tx('Type the broker\'s figure if it differs.')}`);
      // the figure from the prices stands large in the empty box; a typed broker figure replaces it
      const box = this.inputs.pnlOverride;
      if (LQ && box) box.placeholder = ready ? money(Number(computedPnl(t).toFixed(2))) : '—';
      const risk = (t.entry - num(this.f.stop)) * (this.f.direction === 'short' ? -1 : 1);
      const gain = (t.exit - t.entry) * (this.f.direction === 'short' ? -1 : 1);
      if (LQ && ready && risk > 0 && result.nameEl) result.nameEl.setText(`${tx('Net P&L ($)')} · ${(gain / risk).toFixed(2)}R`);
      else if (LQ && result.nameEl) result.nameEl.setText(tx('Net P&L ($)'));
      result.settingEl.toggleClass('is-win', value > 0);
      result.settingEl.toggleClass('is-loss', value < 0);
    };
    preview();

    // ---- the review (Full): did you follow the plan, the playbook and the liquidity it went for, why it was taken,
    // whether it came after a loss, how it felt, and a grade
    if (full) {
      const review = card('Review');
      const planField = tfField(review, 'Followed my plan');
      seg(planField, [['yes', 'Yes'], ['no', 'No']], this.f.plan, (v) => { this.f.plan = this.f.plan === v ? '' : v; this.redraw(() => this.onOpen()); }, 'Followed my plan');
      chipRow(review, 'Setups', 'setups', uniqueTags([...usedMost((t) => t.setups), ...presetTags(settings, 'setups')]).slice(0, 16));
      chipRow(review, 'Mistakes', 'mistakes', uniqueTags([...usedMost((t) => t.mistakes), ...presetTags(settings, 'mistakes')]).slice(0, 14));
      at = review;
      text('Tags', 'tags', 'comma separated');

      const setup = fold(LQ ? card('Setup') : main, 'setup', 'Playbook, targets and breakdown', !!(this.f.playbook || this.f.targets || this.f.confluences || this.f.confirmations || this.f.bonus));
      const part = (title) => (LQ ? setup : card(title));
      chipRow(part('Playbook'), 'Playbook', 'playbook', uniqueTags([...TRADE_PLAYBOOKS, ...usedMost((t) => (t.playbook ? [t.playbook] : []))]), { single: true });
      const target = part('Liquidity target');
      chipRow(target, 'Targets', 'targets', uniqueTags([...TRADE_TARGETS, ...usedMost((t) => t.targets || [])]));
      const breakdown = part('Breakdown');
      chipRow(breakdown, 'Confluences', 'confluences', uniqueTags([...TRADE_BREAKDOWN.confluences, ...usedMost((t) => t.confluences || [])]), { cls: 'is-confluence' });
      chipRow(breakdown, 'Confirmations', 'confirmations', uniqueTags([...TRADE_BREAKDOWN.confirmations, ...usedMost((t) => t.confirmations || [])]), { cls: 'is-confirmation' });
      chipRow(breakdown, 'Bonus', 'bonus', uniqueTags([...TRADE_BREAKDOWN.bonus, ...usedMost((t) => t.bonus || [])]), { cls: 'is-bonus' });
      const later = fold(LQ ? card('After') : main, 'after', 'Excursion, post-loss and emotions', !!(this.f.mae || this.f.mfe || this.f.exitReason || this.f.postLoss || this.f.feelingsGood || this.f.feelingsBad));
      const part2 = (title) => (LQ ? later : card(title));
      const excursion = part2('Excursion & exit');
      grid(excursion);
      price('Max adverse excursion (MAE)', 'mae', 'points against you');
      price('Max favourable excursion (MFE)', 'mfe', 'points in your favour');
      at = excursion;
      chipRow(excursion, 'Why it ended', 'exitReason', uniqueTags([...TRADE_EXIT_REASONS, ...usedMost((t) => (t.exitReason ? [t.exitReason] : []))]), { single: true });
      const after = part2('Post-loss entry');
      const afterField = tfField(after, 'Post-loss entry (revenge trade?)');
      seg(afterField, Object.entries(TRADE_POST_LOSS), this.f.postLoss, (v) => { this.f.postLoss = this.f.postLoss === v ? '' : v; this.redraw(() => this.onOpen()); }, 'Post-loss entry');
      const feel = part2('Emotions & psychology');
      chipRow(feel, 'Positive, what kept you disciplined?', 'feelingsGood', TRADE_FEELINGS.good, { tone: () => 'good' });
      chipRow(feel, 'Negative, what hurt this trade?', 'feelingsBad', TRADE_FEELINGS.bad, { tone: () => 'bad' });
      gradeRow(card('Performance'));
    } else {
      // Quick keeps a grade too, like LiquidJournal's Quick Log (1 to 5 on the keyboard picks one)
      gradeRow(card('Grade'));
    }
    function gradeRow(perf) {
      const gradeField = tfField(perf, 'Trade grade');
      const grades = gradeField.createDiv({ cls: LQ ? 'vk-grades' : 'tvj-tf-grades' });
      for (const g of TRADE_GRADES) {
        const pick = () => { self.f.grade = self.f.grade === g ? '' : g; grades.querySelectorAll(LQ ? '.vk-grade' : '.tvj-tf-grade').forEach((k) => { const on = k.textContent === self.f.grade; k.toggleClass('is-on', on); k.setAttr('aria-pressed', String(on)); }); };
        if (LQ) { vkToggle(grades, g, self.f.grade === g, pick, { cls: `vk-grade is-${g === 'A+' ? 'aplus' : g.toLowerCase()}` }); continue; }
        const b = grades.createEl('button', { cls: `tvj-tf-grade is-${g === 'A+' ? 'aplus' : g.toLowerCase()}`, text: g, attr: { 'aria-pressed': String(self.f.grade === g) } });
        if (self.f.grade === g) b.addClass('is-on');
        b.addEventListener('click', pick);
      }
    }

    // ---- notes: thesis and notes (an edited trade keeps them in its note)
    if (this.item) {
    } else {
      const notes = card('Notes');
      at = notes;
      if (full) formSetting(at).setName('Thesis').addTextArea((c) => { c.setPlaceholder(tx('Why this trade, before it happened')).setValue(this.f.thesis).onChange((v) => { this.f.thesis = v; }); });
      formSetting(at).setName('Notes').addTextArea((c) => { c.setPlaceholder(tx('What happened? What did you do well? What would you do differently?')).setValue(this.f.notes).onChange((v) => { this.f.notes = v; }); });
      if (window.ExcalidrawAutomate) {
        formSetting(at).setName('Open an Excalidraw chart for this trade').setDesc('Draw on your screenshots; the drawing is embedded in the trade note.').setClass(LQ ? 'vk-inline' : 'tvj-tf-inline')
          .addToggle((c) => c.setValue(!!this.withChart).onChange((v) => { this.withChart = v; }));
      }
    }

    // ---- pictures: dropped, pasted or picked; saved next to the note and embedded in it when the trade is saved
    this.drawPictures(side);

    const foot = new Setting(contentEl);
    if (this.item) foot.addButton((b) => b.setButtonText('Delete trade').onClick(() => this.remove()));
    foot.addButton((b) => b.setButtonText(this.item ? 'Save changes' : 'Save trade').setCta().onClick(() => this.save()));
    if (LQ && foot.settingEl && foot.settingEl.createDiv) {
      const left = foot.settingEl.createDiv({ cls: 'vk-tf-footleft' });
      if (foot.settingEl.prepend) foot.settingEl.prepend(left);
      const detail = vkButton(left, tx('More detail'), () => setMode(full ? 'quick' : 'full'), { kind: 'secondary' });
      detail.setAttribute('aria-pressed', String(full));
      detail.toggleClass('is-on', full);
      if (!this.item) vkButton(left, tx('Import trades'), () => { this.close(); new ImportCsvModal(this.app, this.plugin).open(); }, { kind: 'quiet' });
      if (!document.body.classList.contains('is-mobile')) left.createSpan({ cls: 'vk-hint', text: tx('L / S = side · 1–5 = grade') });
    }
    saveFoot(foot);
  }

  /** A row of chips to tap: `names` to offer, the chosen ones kept as the comma list in this.f[key], an inline × on
   *  each tag to remove it (from this trade if picked, or from the saved suggestions if unpicked), and a box for a name of your own. */
  chipRow(box, label, key, names, opts = {}) {
    const wrap = tfField(box, label, opts.cls);
    const LQ = isLiquid(), ownCls = LQ ? 'vk-own' : 'tvj-tf-own';
    const row = wrap.createDiv({ cls: LQ ? 'vk-tf-chips' : 'tvj-tf-chips' });
    const chosen = () => this.f[key].split(',').map((x) => x.trim()).filter(Boolean);
    const settings = this.plugin && this.plugin.settings ? this.plugin.settings : null;
    const hiddenSet = () => new Set(((settings && settings.hiddenTags && settings.hiddenTags[key]) || []).map((x) => String(x).toLowerCase()));
    const hideChoice = async (name) => {
      if (!settings) return;
      const low = String(name).toLowerCase();
      const map = { ...(settings.hiddenTags || {}) };
      const cur = Array.isArray(map[key]) ? map[key] : [];
      if (!cur.some((x) => String(x).toLowerCase() === low)) map[key] = [...cur, name];
      settings.hiddenTags = map;
      if (settings.tagPresets && Array.isArray(settings.tagPresets[key])) {
        settings.tagPresets = { ...settings.tagPresets, [key]: settings.tagPresets[key].filter((x) => String(x).toLowerCase() !== low) };
      }
      if (this.plugin.saveData) await this.plugin.saveData(settings);
    };
    const unhideChoice = async (name) => {
      if (!settings || !settings.hiddenTags || !Array.isArray(settings.hiddenTags[key])) return;
      const low = String(name).toLowerCase();
      const next = settings.hiddenTags[key].filter((x) => String(x).toLowerCase() !== low);
      if (next.length !== settings.hiddenTags[key].length) {
        settings.hiddenTags = { ...settings.hiddenTags, [key]: next };
        if (this.plugin.saveData) await this.plugin.saveData(settings);
      }
    };
    let draft = ''; // what is typed in "+ your own" stays there when a chip is tapped
    const draw = () => {
      row.empty();
      const now = chosen();
      const lower = new Set(now.map((x) => x.toLowerCase()));
      const hidden = hiddenSet();
      const visibleNames = names.filter((n) => !hidden.has(String(n).toLowerCase()));
      for (const name of uniqueTags([...visibleNames, ...now])) {
        const on = lower.has(name.toLowerCase());
        const item = row.createSpan({ cls: `${LQ ? 'vk-tag-chip' : 'tvj-tag-chip'}${on ? ' is-on' : ''}${opts.tone && opts.tone(name) ? ` is-${opts.tone(name)}` : ''}` });
        formChip(item, name, on, () => {
          // opts.single: one at a time (a playbook); tapping the chosen one clears it
          const next = on ? now.filter((x) => x.toLowerCase() !== name.toLowerCase()) : opts.single ? [name] : [...now, name];
          this.f[key] = next.join(', ');
          draw();
        }, { tone: opts.tone ? opts.tone(name) : '' });
        const del = item.createEl('button', { cls: 'tvj-tag-x', text: '×', attr: { type: 'button', 'aria-label': `${tx('Remove')} ${name}` } });
        del.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (on) {
            this.f[key] = now.filter((x) => x.toLowerCase() !== name.toLowerCase()).join(', ');
          } else {
            await hideChoice(name);
          }
          draw();
        });
      }
      // your own name: Enter adds it, chosen
      const own = row.createEl('input', { cls: ownCls, attr: { type: 'text', placeholder: tx('+ your own'), 'aria-label': `${tx(label)}: ${tx('your own')}` } });
      own.value = draft;
      own.addEventListener('input', () => { draft = own.value; });
      own.addEventListener('keydown', async (e) => {
        if (e.key !== 'Enter' || !own.value.trim()) return;
        e.preventDefault();
        e.stopPropagation();
        const added = own.value.trim();
        await unhideChoice(added);
        this.f[key] = (opts.single ? [added] : uniqueTags([...chosen(), added])).join(', ');
        draft = '';
        draw();
        const next = row.querySelector(`.${ownCls}`);
        if (next) next.focus();
      });
    };
    draw();
  }

  /** "No trade day": the date, why you stayed out, and a line about it. Kept in the plugin's settings (settings.noTradeDays), shown in the journal. */
  drawNoTrade(root) {
    const settings = this.plugin.settings;
    const draft = this.noTrade || (this.noTrade = { reason: '', note: '' });
    const LQ = isLiquid();
    let box;
    if (LQ) box = vkCard(root, { label: tx('No trade day'), cls: 'vk-tf-card vk-tf-notrade' });
    else {
      box = root.createDiv({ cls: 'tvj-tf-card tvj-tf-notrade' });
      box.createDiv({ cls: 'tvj-tf-title', text: tx('No trade day') });
    }
    box.createDiv({ cls: LQ ? 'vk-hint' : 'tvj-muted tvj-tf-hint', text: tx('Staying out is a decision too. Log the day so it counts in your streak and your journal.') });
    formSetting(box).setName('Date').addText((c) => { c.inputEl.type = 'date'; c.inputEl.max = isoDay(new Date()); c.setValue(this.f.date).onChange((v) => { this.f.date = v; }); });
    const reasons = tfField(box, 'Why did you stay out?');
    const wrap = reasons.createDiv({ cls: LQ ? 'vk-tf-chips' : 'tvj-tf-chips' });
    for (const r of NO_TRADE_REASONS) {
      formChip(wrap, tx(r), draft.reason === r, () => { draft.reason = draft.reason === r ? '' : r; wrap.querySelectorAll(LQ ? '.vk-toggle' : '.tvj-chip').forEach((k) => { formChipSet(k, k.textContent === (draft.reason ? tx(draft.reason) : null)); }); });
    }
    formSetting(box).setName('Notes').addTextArea((c) => c.setPlaceholder(tx('What did you see, and what did you leave alone?')).setValue(draft.note).onChange((v) => { draft.note = v; }));
    const foot = new Setting(root);
    foot.addButton((b) => b.setButtonText('Cancel').onClick(() => this.close()));
    foot.addButton((b) => b.setButtonText('Save day').setCta().onClick(async () => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(this.f.date) || this.f.date > isoDay(new Date())) { notify(tx('Pick a day that has already started.')); return; }
      settings.noTradeDays = { ...(settings.noTradeDays || {}), [this.f.date]: { reason: draft.reason, note: draft.note.trim() } };
      await this.plugin.saveData(settings);
      this.plugin.refreshViews();
      notify(tx('No trade day logged.'));
      this.close();
    }));
    saveFoot(foot);
  }

  /** The pictures column: a drop area, ⌘V anywhere in the form, or a file picker; thumbnails with a remove key. */
  drawPictures(side) {
    this.pictures = this.pictures || [];
    side.empty();
    let box;
    if (isLiquid()) box = vkCard(side, { label: tx('Pictures'), cls: 'vk-tf-card tvj-tf-pictures' });
    else {
      box = side.createDiv({ cls: 'tvj-tf-card tvj-tf-pictures' });
      box.createDiv({ cls: 'tvj-tf-title', text: tx('Pictures') });
    }
    const drop = box.createDiv({ cls: 'tvj-tf-drop', attr: { tabindex: '0', role: 'button', 'aria-label': tx('Add pictures') } });
    const picker = box.createEl('input', { attr: { type: 'file', accept: 'image/*', multiple: '', hidden: '' } });
    const add = async (files) => {
      for (const file of files) {
        if (!/^image\//.test(file.type || '')) continue;
        const data = await file.arrayBuffer();
        const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/g, '');
        this.pictures.push({ data, ext, url: URL.createObjectURL(new Blob([data], { type: file.type })) });
      }
      this.drawPictures(side);
    };
    this.addPictures = add;
    if (!this.pictures.length) {
      setIcon(drop.createDiv({ cls: 'tvj-tf-drop-icon tvj-import-icon' }), 'image-plus'); // the same mark as Import's file box
      drop.createDiv({ text: tx('Drop screenshots here, or choose files') });
      drop.createDiv({ cls: 'tvj-muted', text: /Mac|iP/.test(navigator.platform || '') ? tx('⌘V pastes one too') : tx('Ctrl+V pastes one too') });
    } else {
      const grid = drop.createDiv({ cls: 'tvj-tf-thumbs' });
      this.pictures.forEach((p, i) => {
        const cell = grid.createDiv({ cls: 'tvj-tf-thumb' });
        cell.createEl('img', { attr: { src: p.url, alt: '' } });
        const x = cell.createEl('button', { cls: 'tvj-tf-thumb-x', text: '×', attr: { 'aria-label': tx('Remove') } });
        x.addEventListener('click', (e) => { e.stopPropagation(); URL.revokeObjectURL(p.url); this.pictures.splice(i, 1); this.drawPictures(side); });
      });
      drop.createDiv({ cls: 'tvj-muted tvj-tf-drop-more', text: tx('Saved with the trade, embedded in its note') });
    }
    drop.addEventListener('click', () => picker.click());
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); picker.click(); } });
    picker.addEventListener('change', () => add([...picker.files]));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.addClass('is-over'); });
    drop.addEventListener('dragleave', () => drop.removeClass('is-over'));
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.removeClass('is-over'); add([...(e.dataTransfer ? e.dataTransfer.files : [])]); });
    // pasting an image anywhere in the form adds it; pasting text into a field still works as usual
    if (!this.pasteBound && this.modalEl && this.modalEl.addEventListener) {
      this.pasteBound = true;
      this.modalEl.addEventListener('paste', (e) => {
        const files = [...((e.clipboardData && e.clipboardData.files) || [])].filter((f) => /^image\//.test(f.type));
        if (!files.length || !this.addPictures) return;
        e.preventDefault();
        this.addPictures(files);
      });
    }
  }

  /** Writes the pictures next to the trade note and embeds them at its end, under "## Pictures". */
  async savePictures(file) {
    if (!this.pictures || !this.pictures.length || !file) return;
    const names = [];
    for (const [i, p] of this.pictures.entries()) {
      const base = `${file.basename} ${i + 1}.${p.ext}`;
      const path = await this.app.fileManager.getAvailablePathForAttachment(base, file.path);
      const made = await this.app.vault.createBinary(path, p.data);
      names.push(made.name);
      URL.revokeObjectURL(p.url);
    }
    this.pictures = [];
    await this.app.vault.process(file, (s) => {
      const embeds = names.map((n) => `![[${n}]]`).join('\n');
      return /\n## Pictures\n/.test(s) ? s.replace(/(\n## Pictures\n)/, `$1${embeds}\n`) : `${s.replace(/\s*$/, '')}\n\n## Pictures\n${embeds}\n`;
    });
  }

  /** One save at a time: a second tap on Save (or Return on the last field, then Save) while the first is still
   *  writing would make the trade twice. */
  async save() {
    if (this.saving) return;
    this.saving = true;
    try { await this.write(); } finally { this.saving = false; }
  }

  async write() {
    const f = this.f;
    const num = formNumber;
    const list = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);
    const pnlOnly = !!f.pnlOnly;
    const fees = Number.isFinite(num(f.fees)) ? num(f.fees) : 0, base = num(f.pnl);
    const parts = !pnlOnly && f.scaledOut ? parseExitLines(f.exitsText) : null;
    const trade = {
      id: this.item ? this.item.trade.id : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`,
      date: f.date.trim(), time: f.time.trim() || '00:00', symbol: f.symbol.trim().toUpperCase(), direction: f.direction,
      entry: pnlOnly ? 0 : num(f.entry), exit: pnlOnly ? 0 : parts ? parts.exit : num(f.exit), stop: !pnlOnly && Number.isFinite(num(f.stop)) ? num(f.stop) : null,
      moveBe: !pnlOnly && Number.isFinite(num(f.moveBe)) ? num(f.moveBe) : null,
      target: !pnlOnly && Number.isFinite(num(f.target)) ? num(f.target) : null,
      qty: pnlOnly ? 1 : parts ? parts.qty : num(f.qty), exits: parts && parts.legs ? parts.legs : [], pointValue: pnlOnly ? instrumentValue(f.market, f.symbol.trim().toUpperCase()) || 1 : num(f.pointValue), fees,
      account: f.account.trim(), setups: [...new Set(list(f.setups))], tags: list(f.tags), mistakes: list(f.mistakes),
      thesis: f.thesis.trim(), notes: f.notes.trim(), reviewed: false, review: [],
      duration: pnlOnly ? null : this.duration || null,
      market: f.market === 'cfd' ? 'cfd' : 'futures',
      // typed in directly: the P&L before fees, less the fees, is the trade's net result
      pnlOverride: pnlOnly ? Math.round((base - fees) * 100) / 100 : String(f.pnlOverride).trim() === '' ? null : formNumber(f.pnlOverride),
      ...(pnlOnly ? { pnlOnly: true } : {}),
      kind: TRADE_KINDS[f.kind] ? f.kind : '',
      grade: TRADE_GRADES.includes(f.grade) ? f.grade : '', followedPlan: f.plan === 'yes' ? true : f.plan === 'no' ? false : null,
      feelings: uniqueTags([...list(f.feelings || ''), ...list(f.feelingsGood || ''), ...list(f.feelingsBad || '')]),
      playbook: String(f.playbook || '').trim(), targets: uniqueTags(list(f.targets || '')), confluences: uniqueTags(list(f.confluences || '')),
      confirmations: uniqueTags(list(f.confirmations || '')), bonus: uniqueTags(list(f.bonus || '')), postLoss: TRADE_POST_LOSS[f.postLoss] ? f.postLoss : '',
      mae: String(f.mae || '').trim() === '' ? null : Math.abs(formNumber(f.mae)), mfe: String(f.mfe || '').trim() === '' ? null : Math.abs(formNumber(f.mfe)),
      exitReason: String(f.exitReason || '').trim(),
    };
    // one message per field, in the order of the form, with the field outlined
    const typed = (key) => String(f[key] === undefined || f[key] === null ? '' : f[key]).trim() !== '';
    const today = isoDay(new Date());
    const problem =
      !/^\d{4}-\d{2}-\d{2}$/.test(trade.date) ? ['date', 'Pick the entry date.']
        : trade.date > today ? ['date', 'The entry date is in the future: pick the day you took the trade.']
          : !trade.symbol ? ['symbol', 'Type the symbol, for example NQ.']
            : pnlOnly ? (!typed('pnl') ? ['pnl', 'Type the P&L, for example 450 or -120.50.']
              : !Number.isFinite(base) ? ['pnl', 'The P&L is not a number: type it like 450 or -120.50.']
                : typed('fees') && !Number.isFinite(num(f.fees)) ? ['fees', 'Fees must be a number, for example 3.78 (or 0).'] : null)
            : !typed('entry') ? ['entry', 'Type the entry price.']
              : !Number.isFinite(trade.entry) ? ['entry', 'The entry price is not a number: type it like 29,815.50.']
                : parts && parts.error ? ['exitsText', LANG === 'vi' ? `Không đọc được dòng "${parts.error}": viết như 1 @ 29,529.25 20:56.` : `This line can't be read: "${parts.error}". Write it like 1 @ 29,529.25 20:56.`]
                : parts && parts.legs.length < 2 ? ['exitsText', 'Type at least two exits, one per line — or switch Partial exits off.']
                : !parts && !typed('exit') ? ['exit', 'Type the exit price.']
                  : !Number.isFinite(trade.exit) ? ['exit', 'The exit price is not a number: type it like 29,830.25.']
                    : typed('stop') && !Number.isFinite(num(f.stop)) ? ['stop', 'The stop loss is not a number: fix it, or leave it empty.']
                    : typed('target') && !Number.isFinite(num(f.target)) ? ['target', 'The take profit is not a number: fix it, or leave it empty.']
                      : !(trade.qty > 0) ? ['qty', 'Type the size: 1 contract, or 0.10 lot.']
                        : !(trade.pointValue > 0) ? ['pointValue', 'The value of a 1.0 move must be a number above 0.']
                          : typed('fees') && !Number.isFinite(num(f.fees)) ? ['fees', 'Fees must be a number, for example 3.78 (or 0).']
                            : trade.pnlOverride !== null && !Number.isFinite(trade.pnlOverride) ? ['pnlOverride', 'Net P&L must be a number, for example 250 or -120.50 — or leave it empty.']
                              : null;
    if (problem) {
      this.pointOut(problem[0], problem[1]);
      return;
    }
    // exit date and time give how long the trade lasted. The exit date is for a trade held overnight; without one,
    // an exit time earlier than the entry is taken as past midnight. The trade stays on the day it was opened.
    const out = pnlOnly ? null : f.exitTime.trim().match(/^(\d{1,2}):(\d{2})$/);
    const exitDay = pnlOnly ? '' : String(f.exitDate || '').trim();
    if (exitDay && !out) {
      notify('Add the exit time for the exit date.');
      return;
    }
    const start = Date.parse(`${trade.date}T${trade.time}:00Z`);
    if (out && Number.isFinite(start)) {
      let end = Date.parse(`${exitDay || trade.date}T${out[1].padStart(2, '0')}:${out[2]}:00Z`);
      if (!exitDay && end < start) end += 86400000;
      if (!(end >= start)) {
        notify('The exit is before the entry — check the exit date and time.');
        return;
      }
      trade.duration = (end - start) / 1000 || null;
    }
    if (this.item) {
      await this.plugin.updateTradeNote(this.item.file, trade);
      await this.savePictures(this.item.file);
      if (trade.account && isCounted(trade)) await this.plugin.addAccount(trade.account, '');
      notify(`Trade updated: ${money(netPnl(trade))}`);
      this.close();
      return;
    }
    const file = await this.plugin.createTradeNote(trade);
    if (file) {
      await this.savePictures(file);
      // a missed or backtested trade touches no account: no last-used account, no max-loss or rule warnings
      if (trade.account && isCounted(trade)) {
        this.plugin.settings.lastAccount = trade.account;
        this.plugin.settings.lastMarket = trade.market;
        await this.plugin.addAccount(trade.account, '');
      }
      notify(isCounted(trade) ? `Trade saved: ${money(netPnl(trade))}` : `${tx(TRADE_KINDS[trade.kind])} ${tx('trade saved (not counted)')}: ${money(netPnl(trade))}`);
      if (trade.account && isCounted(trade)) {
        // did this trade take the account past its max loss?
        const before = this.plugin.getTrades().map((x) => x.trade).filter((t) => t.id !== trade.id);
        const info = this.plugin.settings.accountInfo;
        if (!accountStatus(trade.account, before, info).blown && accountStatus(trade.account, [...before, trade], info).blown) {
          notify(`${trade.account} hit its max loss and is now marked as blown.`);
        }
        // and what it brings close: the daily loss, the max loss, the size limit, consistency
        const news = (this.plugin.settings.calendarCache && this.plugin.settings.calendarCache.events) || [];
        for (const w of tradeWarnings(challengeStatus(trade.account, [...before, trade], info), trade, isoDay(new Date()), news)) new Notice(`⚠ ${trade.account}: ${w}`, 9000);
      }
      this.close();
      if (this.withChart) await this.plugin.openChart(file);
      else await this.plugin.openInSide(file);
    }
  }

  /** Says what is wrong with one field, outlines it and puts the cursor in it; the outline goes once it is edited. */
  pointOut(key, message) {
    const field = this.inputs && this.inputs[key];
    const folded = field && field.closest ? field.closest('details') : null;
    if (folded) folded.open = true;
    notify(message);
    const input = this.inputs && this.inputs[key];
    if (!input) return;
    input.classList.add('tvj-invalid');
    input.addEventListener('input', () => input.classList.remove('tvj-invalid'), { once: true });
    input.addEventListener('change', () => input.classList.remove('tvj-invalid'), { once: true });
    if (typeof input.focus === 'function') input.focus();
  }

  async remove() {
    const t = this.item.trade;
    if (!(await labAsk(`Delete the trade ${t.symbol} ${t.direction} of ${t.date}? The note goes to the trash.`, { yes: labSay('Delete trade', 'Xoá lệnh') }))) return;
    await this.app.vault.trash(this.item.file, true);
    notify('Trade deleted.');
    this.close();
  }

  onClose() {
    this.contentEl.empty();
  }
}

/** Trades already in the journal that are parts of one position: adds that closed together (pyramid entries) and
 *  one entry closed in steps (partial exits). Tick the groups to combine; each becomes one trade. */
class PyramidModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.skip = new Set(); // "<kind>|<first note path>" of the groups left out
  }
  onOpen() {
    this.modalEl.addClass('tvj-pyramid-modal');
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Combine trades', undefined, 'last');
    const items = this.plugin.getTrades('own');
    const itemOf = new Map(items.map((x) => [x.trade, x]));
    const all = [
      ...pyramidGroups(items.map((x) => x.trade)).map((g) => ({ kind: 'pyramid', g: g.map((t) => itemOf.get(t)) })),
      ...partialExitGroups(items.map((x) => x.trade)).map((g) => ({ kind: 'partial', g: g.map((t) => itemOf.get(t)) })),
    ];
    if (!all.length) {
      contentEl.createEl('p', { text: 'No trades look like parts of one position, so there is nothing to combine.' });
      return;
    }
    const list = contentEl.createDiv({ cls: 'tvj-pyramid-list' });
    const chosenNow = () => all.filter(({ kind, g }) => !this.skip.has(`${kind}|${g[0].file.path}`));
    const combineLabel = (n) => (LANG === 'vi' ? `Gộp ${n} nhóm` : `Combine ${n} ${n === 1 ? 'group' : 'groups'}`);
    let combine = null;
    for (const { kind, g } of all) {
      const key = `${kind}|${g[0].file.path}`;
      const merged = (kind === 'partial' ? mergePartialExits : mergePyramid)(g.map((x) => x.trade));
      const row = list.createEl('label', { cls: 'tvj-pyramid-group' });
      const box = row.createEl('input', { attr: { type: 'checkbox' } });
      box.checked = !this.skip.has(key);
      box.addEventListener('change', () => { 
        if (box.checked) this.skip.delete(key); else this.skip.add(key);
        const n = chosenNow().length; // only the button changes, so the list stays where you scrolled it
        if (combine) combine.setButtonText(combineLabel(n)).setDisabled(!n);
      });
      const info = row.createDiv();
      info.createDiv({ cls: 'tvj-pyramid-title', text: `${merged.date} · ${merged.symbol} ${tx(merged.direction === 'short' ? 'Short' : 'Long')} · ${merged.account || NO_ACCOUNT} · ${tx(kind === 'partial' ? 'partial exits' : 'pyramid entries')}` });
      for (const leg of kind === 'partial' ? merged.exits : merged.entries) info.createDiv({ cls: 'tvj-muted', text: leg });
      const pnl = netPnl(merged);
      const result = info.createDiv({ cls: 'tvj-pyramid-result' });
      result.createSpan({ text: `→ ${merged.qty} @ ${Number(merged.entry.toFixed(2))}, ${tx('exit')} ${Number(merged.exit.toFixed(2))} · ` });
      result.createSpan({ cls: isLiquid() ? 'tvj-money tvj-pyramid-pnl' : pnl < 0 ? 'tvj-neg' : 'tvj-pos', text: money(Math.round(pnl * 100) / 100) });
    }
    new Setting(contentEl).setClass('tvj-pyramid-foot').addButton((b) => (combine = b).setButtonText(combineLabel(chosenNow().length)).setCta().setDisabled(!chosenNow().length).onClick(async () => {
      b.setDisabled(true);
      const chosen = chosenNow();
      // pyramids first: a position can have been added to and then closed in parts
      for (const { kind, g } of [...chosen].sort((x, y) => (x.kind === y.kind ? 0 : x.kind === 'pyramid' ? -1 : 1))) {
        if (g.every((x) => this.app.vault.getAbstractFileByPath(x.file.path))) await this.plugin.combineTradeNotes(g, kind);
      }
      notify(LANG === 'vi' ? `Đã gộp ${chosen.length} nhóm, mỗi nhóm thành một lệnh.` : `Combined ${chosen.length} ${chosen.length === 1 ? 'group' : 'groups'} into one trade each.`);
      this.close();
    }));
  }
  onClose() {
    this.contentEl.empty();
  }
}

class ImportCsvModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.account = plugin.settings.lastAccount || '';
    this.accountChoice = null; // an existing account's name, '__file' (names in the file) or '__new'
    this.newName = '';
    this.platform = 'auto';
    this.pyramids = true; // combine trades that close at the same second (adds to one position)
    this.partials = true; // combine trades that share one entry and close in steps (scaling out)
    this.unpicked = new Set(); // ids of new trades unticked in the list; every new trade starts ticked
    this.rows = null;
    this.text = null;
    this.fileName = '';
  }
  onOpen() {
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Import trades', undefined, 'last');
    contentEl.createEl('p', { cls: 'tvj-muted', text: 'Export your trades from your platform and choose the file. Use the original file, not one edited in a spreadsheet. The file is read on this computer only.' });
    // the same layout as New trade: cards on the left, the file on the right
    if (this.modalEl && this.modalEl.addClass) this.modalEl.addClass('tvj-trade-form'); // New trade's width
    const body = contentEl.createDiv({ cls: 'tvj-tf tvj-import' });
    const main = body.createDiv({ cls: 'tvj-tf-main' });
    const side = body.createDiv({ cls: 'tvj-tf-side' });
    const card = (title) => {
      const box = main.createDiv({ cls: 'tvj-tf-card' });
      box.createDiv({ cls: 'tvj-tf-title', text: tx(title) });
      return box;
    };
    const source = card('Source');
    new Setting(source).setName('Platform').addDropdown((d) => {
      d.addOption('auto', tx('Auto-detect'));
      for (const f of platformChoices()) d.addOption(f.id, tx(f.label));
      d.setValue(this.platform).onChange((v) => { this.platform = v; this.render(); });
    });
    // time zones: what the file's clock is, and which clock the trades are kept in (remembered for next time)
    const settings = this.plugin.settings;
    const zoneRow = new Setting(card('Time zone')).setName('From the file → to your journal').setClass('tvj-zone-row');
    const zonePick = (key, label) => zoneRow.addDropdown((d) => {
      for (const [id, name] of TIME_ZONES) d.addOption(id, DST_ZONES[id] ? zoneLabel(id, name) : tx(name));
      d.selectEl.setAttribute('aria-label', tx(label));
      d.setValue(settings[key] || '').onChange(async (v) => { settings[key] = v; await this.plugin.saveData(settings); this.render(); });
    });
    zonePick('importZoneFrom', 'Times in the file');
    zoneRow.controlEl.createSpan({ cls: 'tvj-zone-arrow', text: '→' });
    zonePick('importZoneTo', 'Keep the trades in');
    const zoneFrom = settings.importZoneFrom || '', zoneTo = settings.importZoneTo || '';
    const converting = zoneFrom && zoneTo && zoneFrom !== zoneTo;
    zoneRow.setDesc(converting ? (LANG === 'vi' ? 'Giờ trong tệp được đổi sang múi giờ bên phải, kể cả giờ mùa hè; ngày của lệnh đổi theo.' : 'The times in the file are moved to the zone on the right, daylight saving included; a trade\'s day moves with them.')
      : (LANG === 'vi' ? 'Bên trái: múi giờ của tệp. Bên phải: múi giờ bạn muốn giữ lệnh. Để "Như trong tệp" thì không đổi gì.' : 'Left: the clock the file was written in. Right: the clock to keep the trades in. Leave either on "As in the file" to change nothing.'));
    // a zone with daylight saving on either side: its offset today and when it next moves, so the change isn't a surprise
    const moving = [zoneFrom, zoneTo].find((z) => DST_ZONES[z]);
    const next = converting && moving ? nextZoneChange(moving) : null;
    if (next) {
      const [y, mo, da] = next.date.split('-').map(Number), city = DST_ZONES[moving][0], now = gmtLabel(zoneOffsetMinutes(moving, Date.now()));
      const when = LANG === 'vi' ? `${da}/${mo}/${y}` : new Date(Date.UTC(y, mo - 1, da)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
      zoneRow.descEl.createDiv({ cls: 'tvj-zone-next', text: LANG === 'vi' ? `${city} hiện là ${now}; từ ${when} là ${gmtLabel(next.offset)}. Mỗi lệnh được đổi theo giờ của chính ngày đó.` : `${city} is ${now} now and ${gmtLabel(next.offset)} from ${when}. Each trade is converted by its own date's clock.` });
    }
    this.zone = converting ? { from: zoneFrom, to: zoneTo } : null;
    const chosen = platformChoices().find((f) => f.id === this.platform);
    if (chosen && chosen.help) source.createDiv({ cls: 'tvj-muted tvj-import-help', text: tx(chosen.help) }); // how to get this platform's file
    if (!chosen) {
      // auto-detect: one short line, and the platforms it knows as chips (a chip picks that platform and shows how to export)
      const chips = source.createDiv({ cls: 'tvj-tf-chips tvj-import-platforms' });
      for (const f of platformChoices()) {
        const LQ = isLiquid(); // Vision: the kit's chip button (an action, so no pressed state); Classic keeps the old chip
        const chip = LQ ? vkPick(chips, '', null, { cls: 'vk-platform' }) : chips.createEl('button', { cls: 'tvj-chip' });
        if (PLATFORM_LOGOS[f.id]) chip.createEl('img', { cls: LQ ? 'vk-platform-logo' : 'tvj-chip-logo', attr: { src: PLATFORM_LOGOS[f.id], alt: '' } });
        chip.createSpan({ text: tx(f.label) });
        chip.addEventListener('click', () => { this.platform = f.id; this.render(); });
      }
    }
    // moving over from True Journal: its backup folder has its own import (trades and accounts, no settings)
    const tj = source.createEl('button', { cls: 'tvj-import-tj-link', text: `${tx('Coming from True Journal? Import its backup')} →` });
    tj.addEventListener('click', () => { this.close(); new ImportTrueJournalModal(this.app, this.plugin).open(); });
    const trades = this.plugin.getTrades().map((x) => x.trade);
    const info = this.plugin.settings.accountInfo || {};
    const known = [...new Set([...(this.plugin.settings.accounts || []), ...this.plugin.allAccounts(trades)])].filter((a) => a && a !== NO_ACCOUNT).sort((a, b) => a.localeCompare(b));
    if (this.accountChoice === null) this.accountChoice = known.includes(this.account) ? this.account : importDefaultAccount(known, this.plugin.settings.lastAccount, trades, info) || '__new';
    this.account = this.accountChoice === '__file' ? '' : this.accountChoice === '__new' ? this.newName.trim() : this.accountChoice;
    const accountCard = card('Account');
    new Setting(accountCard).setName('Account for these trades').setDesc('Pick one of your accounts, keep the names in the file, or start a new one.').addDropdown((d) => {
      for (const a of known) {
        if (this.plugin.hiddenInPickers(a, trades, this.accountChoice)) continue;
        const st = accountStatus(a, trades, info);
        d.addOption(a, st.blown ? `${a} · ${tx('blown')}` : st.passed ? `${a} · ${tx('passed')}` : a);
      }
      d.addOption('__file', tx('Account names in the file'));
      d.addOption('__new', tx('New account…'));
      d.setValue(this.accountChoice).onChange((v) => { this.accountChoice = v; this.render(); });
    });
    if (this.accountChoice === '__new') {
      new Setting(accountCard).setName('New account name').addText((c) => {
        c.setPlaceholder('Combine 50K #1').setValue(this.newName).onChange((v) => { this.newName = v; this.account = v.trim(); });
        c.inputEl.addEventListener('blur', () => this.render()); // refresh the preview for the new name
      });
    }
    const combine = card('Combine');
    new Setting(combine).setName('Combine adds into one trade').setClass('tvj-tf-inline').setDesc('Trades on the same account and symbol that close at the same second become one trade with pyramid entries.')
      .addToggle((c) => c.setValue(this.pyramids).onChange((v) => { this.pyramids = v; this.render(); }));
    new Setting(combine).setName('Combine partial exits into one trade').setClass('tvj-tf-inline').setDesc('Rows with the same entry that close at different times or prices (scaling out) become one trade with partial exits.')
      .addToggle((c) => c.setValue(this.partials).onChange((v) => { this.partials = v; this.render(); }));
    // the file: dropped on the box, or picked with a click
    const fileCard = side.createDiv({ cls: 'tvj-tf-card tvj-tf-pictures' });
    fileCard.createDiv({ cls: 'tvj-tf-title', text: tx('File') });
    const drop = fileCard.createDiv({ cls: `tvj-tf-drop tvj-import-drop${this.fileName ? ' has-file' : ''}`, attr: { tabindex: '0', role: 'button', 'aria-label': tx('Choose file') } });
    const input = fileCard.createEl('input', { type: 'file', attr: { accept: '.csv,.tsv,.txt,.md,.html,.htm,.xlsx,text/csv,text/html,text/markdown', hidden: '' } });
    setIcon(drop.createDiv({ cls: 'tvj-import-icon' }), this.fileName ? 'file-check' : 'file-up');
    drop.createDiv({ cls: 'tvj-import-name', text: this.fileName || tx('Drop your export here, or choose a file') });
    drop.createDiv({ cls: 'tvj-muted', text: this.fileName ? (this.rows ? `${Math.max(0, this.rows.length - 1)} ${tx('rows read')} · ${tx('click to choose another')}` : '') : 'CSV · TSV · HTML · Excel (.xlsx)' });
    drop.addEventListener('click', () => input.click());
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.addClass('is-over'); });
    drop.addEventListener('dragleave', () => drop.removeClass('is-over'));
    const take = async (file) => {
      if (!file) return;
      this.fileName = file.name;
      this.unpicked = new Set();
      try {
        const read = await readExport(file.name, await file.arrayBuffer());
        this.rows = read.rows;
        this.sheets = read.sheets;
        this.text = read.text;
      } catch (e) {
        this.rows = [];
        this.sheets = null;
        notify(`Could not read ${file.name}: ${e.message}`);
      }
      this.render();
    };
    input.addEventListener('change', () => take(input.files && input.files[0]));
    // or paste: a Markdown table (Notion), rows copied from Google Sheets or Excel, or CSV text
    const pasteLink = fileCard.createEl('button', { cls: 'tvj-import-paste-link', text: tx(this.pasting ? 'Hide paste box' : 'Paste trades instead') });
    pasteLink.addEventListener('click', () => { this.pasting = !this.pasting; this.render(); });
    if (this.pasting) {
      const area = fileCard.createEl('textarea', { cls: 'tvj-import-paste', attr: { rows: '7', spellcheck: 'false', placeholder: tx('Paste a Markdown table, or rows copied from Google Sheets or Excel, with the header row') } });
      area.value = this.pasted || '';
      const read = fileCard.createEl('button', { cls: 'mod-cta', text: tx('Read pasted trades') });
      read.addEventListener('click', () => {
        this.pasted = area.value;
        this.rows = pastedRows(area.value);
        this.sheets = null;
        this.text = area.value;
        this.fileName = tx('Pasted trades');
        this.unpicked = new Set();
        if (!this.rows.length) notify(tx('Nothing to read in the pasted text.'));
        this.render();
      });
    }
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.removeClass('is-over'); take(e.dataTransfer && e.dataTransfer.files[0]); });
    if (!this.rows) return;

    const result = importPlatform(this.rows, this.account.trim(), this.platform, { pyramids: this.pyramids, partials: this.partials, sheets: this.sheets });
    if (this.zone) result.trades = result.trades.map((t) => shiftTradeZone(t, this.zone.from, this.zone.to));
    if (!result.format) {
      contentEl.createEl('p', { cls: 'tvj-neg', text: 'This file was not recognised. Pick the platform by hand, and check it is the export named under that platform.' });
      return;
    }
    if (result.missingColumns.length) {
      contentEl.createEl('p', { cls: 'tvj-neg', text: `This file is missing columns: ${result.missingColumns.join(', ')}.${result.format.id === 'topstepx' ? ' Export from the Trades tab, not Orders.' : ''}` });
      return;
    }
    contentEl.createEl('p', { cls: 'tvj-muted', text: `Read as: ${tx(result.format.label)}` });
    if (this.accountChoice === '__file' && result.trades.length && result.trades.every((t) => !t.account)) {
      contentEl.createEl('p', { cls: 'tvj-warn', text: 'This file has no account names, so these trades would have no account. Pick an account above.' });
    }
    const have = new Set(this.plugin.getTrades(null, true).map((x) => x.trade.id));
    const fresh = result.trades.filter((t) => !have.has(t.id));
    const isPicked = (t) => !have.has(t.id) && !this.unpicked.has(t.id);
    const tiles = dialogStrip(contentEl);
    const tile = (label, value, cls) => dialogTile(tiles, label, value, { valueCls: 'tvj-sim-value', tone: cls });
    const pickedTile = tile('To import', '');
    tile('Already in the journal', String(result.trades.length - fresh.length));
    tile('Rows not readable', String(result.invalidRows));
    const netTile = tile('Net of the picked trades', '');
    if (result.open) tile('Still open, not imported', String(result.open));
    if (result.atLimit) contentEl.createEl('p', { cls: 'tvj-warn', text: LANG === 'vi' ? `File này có ${result.atLimit} lệnh đặt, mức tối đa nền tảng xuất ra, nên chỉ gồm các lệnh gần nhất.${result.skippedFills ? ` Nó bắt đầu giữa một lệnh: ${result.skippedFills} lệnh khớp đóng lệnh đó được bỏ qua.` : ''} Trade history có đầy đủ hơn.` : `This file holds ${result.atLimit} orders, the most the platform exports, so it has only the latest ones.${result.skippedFills ? ` It starts in the middle of a trade: the ${result.skippedFills} fill${result.skippedFills === 1 ? '' : 's'} closing it ${result.skippedFills === 1 ? 'is' : 'are'} left out.` : ''} Trade history has them all.` });
    if (result.pyramids.groups) contentEl.createEl('p', { cls: 'tvj-muted', text: `${result.pyramids.legs} rows that closed together became ${result.pyramids.groups} trades with pyramid entries.` });
    if (result.partials && result.partials.groups) contentEl.createEl('p', { cls: 'tvj-muted', text: `${result.partials.legs} rows with the same entry became ${result.partials.groups} trades with partial exits.` });
    if (result.unknownSymbols.length) contentEl.createEl('p', { cls: 'tvj-warn', text: `No point value known for: ${result.unknownSymbols.join(', ')}. They are imported with a point value of 1 — edit those trades afterwards.` });
    if (result.pnlMismatches) contentEl.createEl('p', { cls: 'tvj-warn', text: `${result.pnlMismatches} trade(s) have a recomputed P&L that differs from the PnL column in the file — check them after importing.` });
    let button = null;
    // ticking a box only updates the counts and the button, so a long list keeps its scroll position
    const refresh = () => {
      const chosen = result.trades.filter(isPicked);
      const net = sum(chosen.map(netPnl));
      pickedTile.setText(`${chosen.length} of ${fresh.length}`);
      netTile.setText(cents(Math.round(net * 100) / 100));
      if (isLiquid()) { netTile.toggleClass('is-lose', !!chosen.length && net < 0); netTile.toggleClass('is-gain', !!chosen.length && net >= 0); }
      else netTile.className = `tvj-sim-value ${!chosen.length ? '' : net < 0 ? 'tvj-neg' : 'tvj-pos'}`;
      if (button) button.setButtonText(tx(`Import ${chosen.length} trade${chosen.length === 1 ? '' : 's'}`)).setDisabled(!chosen.length);
    };
    this.tradeList(contentEl, result.trades, have, refresh);
    new Setting(contentEl).addButton((b) => {
      button = b;
      b.setCta().onClick(async () => {
        b.setDisabled(true);
        if (!(await this.importTrades(result.trades.filter(isPicked)))) b.setDisabled(false);
      });
    });
    refresh();
  }

  /** Every trade in the file in time order, with a tick box: new trades start ticked, trades already in the journal
   *  are greyed out and can't be ticked. Select all / Select none work on the new ones. */
  tradeList(parent, trades, have, onChange) {
    const head = parent.createDiv({ cls: 'tvj-import-head' });
    head.createSpan({ cls: 'tvj-card-title', text: 'Trades in the file' });
    const boxes = [];
    const pick = (t, on) => { if (on) this.unpicked.delete(t.id); else this.unpicked.add(t.id); };
    if (trades.filter((t) => !have.has(t.id)).length > 1) {
      const all = head.createSpan({ cls: 'tvj-import-all' });
      for (const [label, on] of [['Select all', true], ['Select none', false]]) {
        all.createEl('button', { cls: 'tvj-link', text: label }).addEventListener('click', () => {
          for (const { box, t } of boxes) { box.checked = on; pick(t, on); }
          onChange();
        });
      }
    }
    const list = parent.createDiv({ cls: 'tvj-import-list' });
    for (const t of [...trades].sort(byTime)) {
      const done = have.has(t.id);
      const row = list.createEl('label', { cls: `tvj-import-row${done ? ' is-imported' : ''}` });
      const box = row.createEl('input', { type: 'checkbox' });
      box.checked = !done && !this.unpicked.has(t.id);
      box.disabled = done;
      if (!done) {
        boxes.push({ box, t });
        box.addEventListener('change', () => { pick(t, box.checked); onChange(); });
      }
      row.createSpan({ cls: 'tvj-import-when', text: `${t.date} ${t.time}` });
      row.createSpan({ cls: 'tvj-import-symbol', text: t.symbol });
      row.createSpan({ cls: `tvj-side ${t.direction === 'long' ? 'is-long' : 'is-short'}`, text: t.direction });
      row.createSpan({ cls: 'tvj-muted tvj-import-detail', text: `${t.qty} · ${t.entry} → ${t.exit}` });
      const p = Math.round(netPnl(t) * 100) / 100;
      row.createSpan({ cls: `tvj-import-pnl ${done ? 'tvj-muted' : p < 0 ? 'tvj-neg' : 'tvj-pos'}`, text: done ? 'Already imported' : cents(p) });
    }
  }

  /** Writes the picked trades as notes; true when it went ahead. */
  async importTrades(chosen) {
    if (!chosen.length) return false;
    if (this.accountChoice === '__new' && (!this.account || /[,:\n]/.test(this.account))) {
      notify(this.account ? 'Account names cannot contain commas or colons.' : 'Type a name for the new account.');
      return false;
    }
    let done = 0;
    for (const trade of chosen) if (await this.plugin.createTradeNote(trade, true)) done++;
    if (this.account) this.plugin.settings.lastAccount = this.account;
    for (const a of new Set(chosen.map((t) => t.account).filter(Boolean))) await this.plugin.addAccount(a, '');
    notify(`Imported ${done} trades${this.account ? ` into ${this.account}` : ''}.`);
    this.close();
    return true;
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** Export a period of the journal as a package, or import a package someone sent you. */
class PackageModal extends ThemedModal {
  constructor(app, plugin, pickedItems = null) {
    super(app);
    this.plugin = plugin;
    this.pickedItems = Array.isArray(pickedItems) && pickedItems.length ? pickedItems : null;
    this.period = 'd30';
    this.accountScope = homeScope(plugin);
    this.name = '';
    this.withMedia = true;
    this.incoming = null; // { fileName, files, root, manifest }
    this.part = 'export'; // Vision shows one part at a time: 'export' | 'import' | 'imported'
  }
  onOpen() {
    this.modalEl.addClass('tvj-package-modal');
    this.render();
  }

  async render() {
    const { contentEl } = this;
    const plugin = this.plugin;
    const own = plugin.getTrades('own');
    const groups = parseGroups(plugin.settings.groups);
    const picked = this.pickedItems ? null : new Set(filterScope(filterExportPeriod(own.map((x) => x.trade), this.period), this.accountScope, groups));
    const items = this.pickedItems || own.filter((x) => picked.has(x.trade));
    const pack = await plugin.collectPackage(items, this.withMedia);
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Share for review', undefined, 'last');
    const packages = plugin.reviewPackages();
    if (isLiquid()) {
      if (this.part === 'imported' && !packages.length) this.part = 'export';
      const parts = [['export', tx('Export'), 'upload'], ['import', tx('Import'), 'download'], ...(packages.length ? [['imported', tx('Imported'), 'folder']] : [])];
      vkTabs(contentEl, parts, this.part, async (k) => { this.part = k; await this.render(); stepIn(this); }, { cls: 'vk-package-tabs' });
    }
    // each part draws into its own box; in Vision only the chosen one is on screen
    const part = (k) => { const box = contentEl.createDiv({ cls: `tvj-package-part is-${k}` }); if (isLiquid() && this.part !== k) box.style.display = 'none'; return box; };

    // ---- export ----
    const out = part('export');
    if (!isLiquid()) out.createDiv({ cls: 'tvj-style-label', text: 'Export a package' });
    const controls = out.createDiv({ cls: 'tvj-options' });
    if (this.pickedItems) {
      controls.createSpan({ cls: 'tvj-muted', text: `${tx('Selected trades')} (${items.length})` });
      controls.createEl('button', { text: tx('Choose by period instead') }).addEventListener('click', () => { this.pickedItems = null; this.render(); });
    } else {
      const period = controls.createEl('select', { cls: 'dropdown' });
      for (const [id, label] of Object.entries(EXPORT_PERIODS)) period.createEl('option', { text: tx(label), value: id });
      period.value = this.period;
      period.addEventListener('change', () => { this.period = period.value; this.render(); });
      plugin.scopeSelect(controls, own.map((x) => x.trade), groups, this.accountScope, (v) => { this.accountScope = v; this.render(); });
    }
    new Setting(out).setName('Include drawings and screenshots').setDesc('Turn off for a small, text-only package.').addToggle((c) => c.setValue(this.withMedia).onChange((v) => { this.withMedia = v; this.render(); }));

    const dates = items.map((x) => x.trade.date).sort();
    const range = dates.length ? (dates[0] === dates[dates.length - 1] ? dates[0] : `${dates[0]} to ${dates[dates.length - 1]}`) : '';
    const defaultName = `${plugin.settings.profileName || 'Trader'} ${range}`.trim();
    const tiles = dialogStrip(out);
    const tile = (label, value) => dialogTile(tiles, label, value, { valueCls: 'tvj-sim-value' });
    tile('Trades', String(items.length));
    tile('Drawings', String(pack.charts));
    tile('Screenshots', String(pack.images));
    tile('Package size', fileSize(pack.bytes));
    new Setting(out).setName('Package name').addText((c) => c.setPlaceholder(defaultName).setValue(this.name).onChange((v) => { this.name = v; }));
    new Setting(out).addButton((b) => b.setButtonText('Export package').setCta().setDisabled(!items.length).onClick(async () => {
      b.setDisabled(true);
      const file = await plugin.exportPackage(pack, this.name.trim() || defaultName, range);
      if (file) notify(`Package saved: ${file.path}`);
      this.close();
    }));

    // ---- import ----
    const inn = part('import');
    if (!isLiquid()) inn.createDiv({ cls: 'tvj-style-label', text: 'Import a package' });
    const pick = inn.createDiv({ cls: 'tvj-options' });
    const input = pick.createEl('input', { type: 'file', attr: { accept: '.zip,application/zip' } });
    input.style.display = 'none';
    pick.createEl('button', { text: 'Choose package (.zip)' }).addEventListener('click', () => input.click());
    pick.createSpan({ cls: 'tvj-muted', text: this.incoming ? this.incoming.fileName : 'No file chosen' });
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      try {
        const files = await unzipFiles(await file.arrayBuffer());
        const entry = files.find((f) => /(^|\/)manifest\.json$/.test(f.name));
        if (!entry) throw new Error('no manifest');
        const manifest = JSON.parse(new TextDecoder().decode(entry.data));
        if (manifest.format !== 'truevision-journal-package') throw new Error('not a package');
        this.incoming = { fileName: file.name, files, root: entry.name.replace(/manifest\.json$/, ''), manifest };
      } catch (e) {
        this.incoming = null;
        notify('This file is not a TrueVision Journal package.');
      }
      this.render();
    });
    if (this.incoming) {
      const m = this.incoming.manifest;
      inn.createEl('p', { text: `${m.name} · ${m.range || ''} · ${m.trades} trades · ${m.charts} drawings · ${m.images} screenshots` });
      new Setting(inn).addButton((b) => b.setButtonText('Import and open').setCta().onClick(async () => {
        b.setDisabled(true);
        const folder = await plugin.importPackage(this.incoming);
        notify(`Package imported: ${m.name}`);
        this.close();
        plugin.setSource(folder);
      }));
    }

    if (packages.length) {
      const kept = part('imported');
      if (!isLiquid()) kept.createDiv({ cls: 'tvj-style-label', text: 'Imported packages' });
      for (const pkg of packages) {
        const row = kept.createDiv({ cls: 'tvj-row' });
        row.createSpan({ text: pkg.name });
        const right = row.createSpan();
        right.createEl('button', { text: 'Open' }).addEventListener('click', () => { this.close(); plugin.setSource(pkg.path); });
        right.createEl('button', { text: 'Delete' }).addEventListener('click', async () => {
          if (!(await labAsk(`Delete the imported package "${pkg.name}"? It goes to the trash.`, { yes: labSay('Delete package', 'Xoá gói') }))) return;
          await plugin.deletePackage(pkg.path);
          this.render();
        });
      }
    }
  }

  onClose() {
    this.contentEl.empty();
  }
}

// The review window: a card for the trade, one question at a time with a hint under it, an optional step to tag the
// setup and mistakes, and a finish screen that offers the next trade. The questions and answers themselves come from
// LOSS_REVIEW / WIN_REVIEW and are what is written to the note.
const REVIEW_HINTS = {
  plan: 'Be honest — nobody sees this but you.',
  'why-unplanned': 'Pick the one that pulled hardest.',
  signal: 'Your full signal, not part of it.',
  'why-early': 'Naming it is how it stops.',
  stop: 'A loss taken by the rules is a good trade.',
  next: 'One concrete thing you will do differently.',
  lucky: 'Picture the next ten times you take it.',
  exit: 'Compare it with the plan you had going in.',
  repeat: 'The part you want to do again on purpose.',
};
const REVIEW_PLACEHOLDERS = {
  next: 'For example: I wait for the candle to close back inside the range before I enter.',
  repeat: 'For example: I waited for my setup and took the partial at my target.',
};
const REVIEW_OPENERS = {
  win: 'Nice trade. Two minutes to lock in what worked.',
  loss: 'Every loss is tuition. Two minutes to make sure this one pays for itself.',
  even: 'A scratch — still worth two minutes.',
};
/** The most questions left from a step (the longest path to the end of the review). */
function reviewStepsLeft(steps, id, seen = new Set()) {
  const step = steps.find((s) => s.id === id);
  if (!step || seen.has(id)) return 0;
  const nexts = step.options ? step.options.map((o) => o.next).filter(Boolean) : step.next ? [step.next] : [];
  const after = new Set([...seen, id]);
  return 1 + (nexts.length ? Math.max(...nexts.map((n) => reviewStepsLeft(steps, n, after))) : 0);
}

class ReviewModal extends ThemedModal {
  constructor(app, plugin, item) {
    super(app);
    this.plugin = plugin;
    this.item = item; // { file, trade }
    this.steps = stepsFor(netPnl(item.trade));
    this.stepId = this.steps[0].id;
    this.answers = [];
    this.history = []; // the step ids answered, so Back can undo them
    this.phase = 'questions'; // 'questions' → 'tags' → 'done'
    this.draft = '';
    this.setups = [...(item.trade.setups || [])];
    this.mistakes = [...(item.trade.mistakes || [])];
    this.ruleKept = new Set(item.trade.rulesKept || []); // Vision: the rules of the picked setups this trade kept
    this.rulesTouched = (item.trade.rulesKept || []).length + (item.trade.rulesBroken || []).length > 0;
  }

  async onOpen() {
    this.modalEl.addClass('tvj-review-modal');
    this.keys = (e) => this.onKey(e);
    this.modalEl.addEventListener('keydown', this.keys);
    // your own questions (a review tree in the Logic folder) replace the built-in ones
    const own = this.plugin.ownReviewSteps ? await this.plugin.ownReviewSteps(netPnl(this.item.trade)) : null;
    if (own && own.length && !this.history.length) { this.steps = own; this.stepId = own[0].id; }
    this.render();
  }

  /** 1–9 picks an answer when the question has choices. */
  onKey(e) {
    if (this.phase !== 'questions' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
    const step = this.steps.find((s) => s.id === this.stepId);
    const option = step && step.options && /^[1-9]$/.test(e.key) ? step.options[Number(e.key) - 1] : null;
    if (option) { e.preventDefault(); this.answer(step, option.label, option.next); }
  }

  header(root) {
    const t = this.item.trade;
    const pnl = netPnl(t);
    const outcome = pnl > 0 ? 'win' : pnl < 0 ? 'loss' : 'even';
    const card = root.createDiv({ cls: `tvj-review-trade is-${outcome}` });
    const top = card.createDiv({ cls: 'tvj-review-top' });
    const who = top.createDiv();
    const title = who.createDiv({ cls: 'tvj-review-symbol' });
    title.createSpan({ text: t.symbol });
    title.createSpan({ cls: `tvj-review-side is-${t.direction}`, text: tx(t.direction === 'short' ? 'Short' : 'Long') });
    who.createDiv({ cls: 'tvj-muted tvj-review-when', text: [`${t.date} · ${t.time}`, t.account].filter(Boolean).join(' · ') });
    top.createDiv({ cls: `tvj-review-pnl ${isLiquid() ? 'tvj-money' : pnl > 0 ? 'tvj-pos' : pnl < 0 ? 'tvj-neg' : ''}`, text: `${pnl > 0 ? '+' : ''}${money(Math.round(pnl * 100) / 100)}` });
    const chips = card.createDiv({ cls: 'tvj-review-chips' });
    const chip = (label, value) => {
      const c = chips.createDiv({ cls: 'tvj-review-chip' });
      c.createSpan({ cls: 'tvj-muted', text: label });
      c.createSpan({ text: value });
    };
    const price = (v) => tickPrice(v, t);
    const r = rMultiple(t);
    if (r !== null) chip('R', rLabel(r).replace(/R$/, ''));
    if (!t.pnlOnly) chip('Size', sizeText(t));
    if (t.entry || t.exit) chip('Entry → exit', `${price(t.entry)} → ${price(t.exit)}`);
    if ((t.entries || []).length > 1) chip('Pyramid', `${t.entries.length} entries`);
    if ((t.exits || []).length > 1) chip('Partial exits', `${t.exits.length} exits`);
    if (t.duration > 0) chip('Held', shortDuration(t.duration));
    if ((t.setups || []).length) chip(t.setups.length > 1 ? 'Setups' : 'Setup', t.setups.join(', '));
    card.createEl('p', { cls: 'tvj-review-opener', text: REVIEW_OPENERS[outcome] });
  }

  progress(root) {
    const left = this.phase === 'questions' ? reviewStepsLeft(this.steps, this.stepId) : 0;
    const total = this.answers.length + left + 1; // + the tagging step
    const done = this.phase === 'tags' ? total - 1 : this.answers.length;
    root.createDiv({ cls: 'tvj-review-progress' }).createDiv({ cls: 'tvj-review-progress-fill' }).style.width = `${Math.round((done / total) * 100)}%`;
    root.createDiv({ cls: 'tvj-muted tvj-review-count', text: this.phase === 'tags' ? tx('Last step · optional') : `${tx('Question')} ${this.answers.length + 1} / ${this.answers.length + left}` });
  }

  render() {
    const { contentEl } = this;
    contentEl.empty();
    if (this.phase === 'done') { this.renderDone(); return; }
    accentTitle(contentEl, 'h2', 'Trade review', undefined, 'last');
    this.header(contentEl);
    this.progress(contentEl);
    if (this.answers.length) {
      const trail = contentEl.createDiv({ cls: 'tvj-review-trail' });
      for (const a of this.answers) trail.createSpan({ cls: 'tvj-review-crumb', text: a.answer, attr: { title: a.question } });
    }
    if (this.phase === 'tags') { this.renderTags(); return; }
    const step = this.steps.find((s) => s.id === this.stepId);
    if (!step) return;
    const box = contentEl.createDiv({ cls: 'tvj-review-question' });
    box.createDiv({ cls: 'tvj-review-ask', text: step.question });
    if (REVIEW_HINTS[step.id]) box.createDiv({ cls: 'tvj-muted tvj-review-hint', text: REVIEW_HINTS[step.id] });
    if (step.options) {
      const grid = box.createDiv({ cls: 'tvj-review-options' });
      step.options.forEach((o, i) => {
        const b = grid.createEl('button', { cls: 'tvj-review-option' });
        b.createSpan({ cls: 'tvj-review-key', text: String(i + 1) });
        b.createSpan({ text: o.label });
        b.addEventListener('click', () => this.answer(step, o.label, o.next));
      });
    } else {
      const area = box.createEl('textarea', { cls: 'tvj-textarea tvj-review-text', attr: { rows: '4', placeholder: tx(REVIEW_PLACEHOLDERS[step.id] || 'Write it the way you would say it to yourself.') } });
      area.value = this.draft;
      const row = box.createDiv({ cls: 'tvj-review-actions' });
      row.createSpan({ cls: 'tvj-muted tvj-review-hint', text: '⌘ / Ctrl + Enter' });
      const go = row.createEl('button', { cls: 'mod-cta', text: 'Continue' });
      go.disabled = !area.value.trim();
      const submit = () => { if (area.value.trim()) this.answer(step, area.value.trim(), step.next); };
      area.addEventListener('input', () => { this.draft = area.value; go.disabled = !area.value.trim(); });
      area.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submit(); } });
      go.addEventListener('click', submit);
      window.setTimeout(() => area.focus(), 0);
    }
    this.backButton(contentEl);
  }

  backButton(root) {
    if (!this.history.length) return;
    root.createEl('button', { cls: 'tvj-review-back', text: '← Back' }).addEventListener('click', () => this.back());
  }

  back() {
    const last = this.history.pop();
    const answer = this.answers.pop();
    this.phase = 'questions';
    this.stepId = last;
    const step = this.steps.find((s) => s.id === last);
    this.draft = step && !step.options && answer ? answer.answer : '';
    this.render();
    stepIn(this);
  }

  answer(step, value, next) {
    this.answers.push({ question: tx(step.question), answer: tx(value) }); // written to the note in the chosen language
    this.history.push(step.id);
    this.draft = '';
    if (next) this.stepId = next;
    else this.phase = 'tags';
    this.render();
    stepIn(this);
  }

  renderTags() {
    const box = this.contentEl.createDiv({ cls: 'tvj-review-question' });
    box.createDiv({ cls: 'tvj-review-ask', text: 'Tag this trade' });
    box.createDiv({ cls: 'tvj-muted tvj-review-hint', text: 'Optional — it is what makes your stats per setup and per mistake worth reading.' });
    const all = this.plugin.getTrades().map((x) => x.trade);
    // the ready-made tags first, in their own order, then the others your trades already use
    const known = (picked, key) => uniqueTags([...presetTags(this.plugin.settings, key), ...[...all.flatMap((t) => t[key] || []), ...picked].sort((a, b) => a.localeCompare(b))]);
    const typed = []; // names typed into "+ New" but not yet added with Enter; Finish adds them too
    // Both groups take as many as fit; a new name is added and ticked (an existing one, in any case, is just ticked).
    const group = (label, key, values) => {
      const settings = this.plugin.settings;
      const hidden = new Set(((settings.hiddenTags && settings.hiddenTags[key]) || []).map((x) => String(x).toLowerCase()));
      const visible = values.filter((v) => this[key].includes(v) || !hidden.has(String(v).toLowerCase()));
      box.createDiv({ cls: 'tvj-card-title tvj-review-label', text: label });
      const wrap = box.createDiv({ cls: 'tvj-review-tags' });
      for (const v of visible) {
        const on = this[key].includes(v);
        const chip = wrap.createSpan({ cls: `tvj-review-tag-wrap${on ? ' is-on' : ''}` });
        chip.createEl('button', { cls: `tvj-review-tag ${on ? 'is-on' : ''}`, text: v, attr: { type: 'button' } }).addEventListener('click', () => {
          this[key] = on ? this[key].filter((x) => x !== v) : [...this[key], v];
          this.render();
        });
        const del = chip.createEl('button', { cls: 'tvj-tag-x', text: '×', attr: { type: 'button', 'aria-label': `${tx('Remove')} ${v}` } });
        del.addEventListener('click', async (e) => {
          e.stopPropagation();
          if (on) {
            this[key] = this[key].filter((x) => x !== v);
          } else {
            const low = String(v).toLowerCase();
            const map = { ...(settings.hiddenTags || {}) };
            const cur = Array.isArray(map[key]) ? map[key] : [];
            if (!cur.some((x) => String(x).toLowerCase() === low)) map[key] = [...cur, v];
            settings.hiddenTags = map;
            if (settings.tagPresets && Array.isArray(settings.tagPresets[key])) {
              settings.tagPresets = { ...settings.tagPresets, [key]: settings.tagPresets[key].filter((x) => String(x).toLowerCase() !== low) };
            }
            await this.plugin.saveData(settings);
          }
          this.render();
        });
      }
      const input = wrap.createEl('input', { type: 'text', cls: 'tvj-review-newtag', attr: { placeholder: tx('+ New') } });
      const add = () => {
        const name = input.value.trim();
        if (!name) return false;
        const low = name.toLowerCase();
        if (settings.hiddenTags && Array.isArray(settings.hiddenTags[key])) {
          settings.hiddenTags = { ...settings.hiddenTags, [key]: settings.hiddenTags[key].filter((x) => String(x).toLowerCase() !== low) };
          this.plugin.saveData(settings);
        }
        const same = values.find((v) => v.toLowerCase() === low) || name;
        if (!this[key].includes(same)) this[key] = [...this[key], same];
        return true;
      };
      typed.push(add);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && add()) { e.preventDefault(); this.render(); } });
    };
    group('Setups', 'setups', known(this.setups, 'setups'));
    this.renderRules(box);
    group('Mistakes', 'mistakes', known(this.mistakes, 'mistakes'));
    const row = box.createDiv({ cls: 'tvj-review-actions' });
    row.createEl('button', { text: 'Skip' }).addEventListener('click', () => this.finish(false));
    row.createEl('button', { cls: 'mod-cta', text: 'Finish review' }).addEventListener('click', () => { typed.forEach((add) => add()); this.finish(true); });
    this.backButton(this.contentEl);
  }

  /** The rules of the picked setups, one tick each (Vision). Unticked rules count as not kept once any are ticked. */
  pickedRules() {
    const seen = new Set();
    return this.setups.flatMap((s) => setupRules(this.plugin.settings, s)).filter((r) => !seen.has(r.text) && seen.add(r.text));
  }
  renderRules(box) {
    if (!isLiquid()) return;
    const rules = this.pickedRules();
    if (!rules.length) return;
    const head = box.createDiv({ cls: 'tvj-card-title tvj-review-label' });
    head.createSpan({ text: tx('Rules kept') });
    const kept = rules.filter((r) => this.ruleKept.has(r.text)).length;
    head.createSpan({ cls: 'tvj-muted', text: ` · ${kept}/${rules.length}` });
    box.createDiv({ cls: 'tvj-muted tvj-review-hint', text: 'Tick the rules you kept on this trade. The rest count as missed.' });
    const wrap = box.createDiv({ cls: 'tvj-review-tags tvj-review-rules' });
    for (const r of rules) {
      const on = this.ruleKept.has(r.text);
      const b = wrap.createEl('button', { cls: `tvj-review-tag${on ? ' is-on' : ''}`, attr: { type: 'button', 'aria-pressed': String(on), title: tx(r.group) } });
      b.createSpan({ text: r.text });
      b.addEventListener('click', () => { if (on) this.ruleKept.delete(r.text); else this.ruleKept.add(r.text); this.rulesTouched = true; this.render(); });
    }
    const all = box.createDiv({ cls: 'tvj-review-actions' });
    all.createEl('button', { text: 'All kept' }).addEventListener('click', () => { rules.forEach((r) => this.ruleKept.add(r.text)); this.rulesTouched = true; this.render(); });
  }

  async finish(withTags) {
    await this.plugin.saveReview(this.item.file, this.answers);
    const t = this.item.trade;
    if (withTags && isLiquid() && this.rulesTouched && this.item.file instanceof TFile) {
      const rules = this.pickedRules();
      const keptNow = rules.filter((r) => this.ruleKept.has(r.text)).map((r) => r.text), broken = rules.filter((r) => !this.ruleKept.has(r.text)).map((r) => r.text);
      await this.app.fileManager.processFrontMatter(this.item.file, (fm) => {
        if (keptNow.length) fm.rulesKept = keptNow; else delete fm.rulesKept;
        if (broken.length) fm.rulesBroken = broken; else delete fm.rulesBroken;
      });
    }
    const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
    if (withTags && this.item.file instanceof TFile && (!same(t.setups || [], this.setups) || !same(t.mistakes || [], this.mistakes))) {
      await this.app.fileManager.processFrontMatter(this.item.file, (fm) => { fm.setups = this.setups; delete fm.setup; fm.mistakes = this.mistakes; });
    }
    this.phase = 'done';
    this.render();
  }

  renderDone() {
    const box = this.contentEl.createDiv({ cls: 'tvj-review-done' });
    box.createDiv({ cls: 'tvj-review-check', text: '✓' });
    box.createDiv({ cls: 'tvj-review-ask', text: 'Trade reviewed' });
    const pending = this.plugin.getTrades(null, true).filter((x) => !x.trade.reviewed && x.file !== this.item.file).sort((a, b) => byTime(b.trade, a.trade));
    box.createDiv({ cls: 'tvj-muted tvj-review-hint', text: pending.length ? `${pending.length} ${tx(pending.length === 1 ? 'trade left to review.' : 'trades left to review.')}` : tx('Every trade is reviewed — that is the habit.') });
    const row = box.createDiv({ cls: 'tvj-review-actions is-center' });
    row.createEl('button', { text: 'Done' }).addEventListener('click', () => this.close());
    if (pending.length) {
      const next = row.createEl('button', { cls: 'mod-cta', text: 'Review the next trade' });
      next.addEventListener('click', () => { this.close(); new ReviewModal(this.app, this.plugin, pending[0]).open(); });
      window.setTimeout(() => next.focus(), 0);
    }
  }

  onClose() {
    if (this.keys) this.modalEl.removeEventListener('keydown', this.keys);
    this.contentEl.empty();
  }
}

/** The trades waiting for a review, a day at a time: open one to review it, or tick off one, a day or all of them
 *  as reviewed without answering (trades you have no notes for, an import of old trades). */
class PendingTradeSuggest extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.query = '';
    this.done = new Set(); // ticked off here, before Obsidian has read the notes again
    this.modalEl.addClass('tvj-modal', 'tvj-review-queue');
  }
  waiting() {
    return this.plugin.getTrades(null, true).filter((x) => !x.trade.reviewed && x.file && !this.done.has(x.file.path)).sort((a, b) => byTime(b.trade, a.trade));
  }
  onOpen() {
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    const all = this.waiting();
    const q = this.query.trim().toLowerCase();
    const items = q ? all.filter(({ trade: t }) => `${t.date} ${t.time} ${t.symbol} ${t.direction} ${t.account || ''} ${(t.setups || []).join(' ')}`.toLowerCase().includes(q)) : all;
    accentTitle(contentEl, 'h2', 'Review queue', undefined, 'last');
    const vi = LANG === 'vi';
    const n = all.length;
    contentEl.createEl('p', { cls: 'tvj-muted tvj-rq-sub', text: !n ? tx('Every trade is reviewed.') : vi ? `${n} lệnh chờ review · cũ nhất ${all[n - 1].trade.date}` : `${n} ${n === 1 ? 'trade waits' : 'trades wait'} for a review · oldest ${all[n - 1].trade.date}` });
    if (!n) {
      contentEl.createDiv({ cls: 'tvj-rq-empty' }).createSpan({ text: '✓' });
      return;
    }
    const search = contentEl.createEl('input', { type: 'search', cls: 'tvj-rq-search', attr: { placeholder: tx('Search symbol, date, account, setup…') } });
    search.value = this.query;
    search.addEventListener('input', () => {
      this.query = search.value;
      this.keepScroll(() => this.render());
      const again = this.contentEl.querySelector('.tvj-rq-search');
      if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
    });
    search.addEventListener('keydown', (e) => { if (e.key === 'Enter' && items[0]) { e.preventDefault(); this.review(items[0]); } });

    const list = contentEl.createDiv({ cls: 'tvj-rq-list' });
    if (!items.length) list.createEl('p', { cls: 'tvj-muted', text: tx('No waiting trade matches.') });
    const days = new Map();
    for (const x of items.slice(0, 400)) { if (!days.has(x.trade.date)) days.set(x.trade.date, []); days.get(x.trade.date).push(x); }
    for (const [date, ofDay] of days) {
      const head = list.createDiv({ cls: 'tvj-rq-day' });
      const net = ofDay.reduce((acc, x) => acc + netPnl(x.trade), 0);
      head.createSpan({ cls: 'tvj-rq-date', text: new Date(`${date}T12:00:00`).toLocaleDateString(vi ? 'vi-VN' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) });
      head.createSpan({ cls: 'tvj-muted', text: `${ofDay.length} ${tx(ofDay.length === 1 ? 'trade' : 'trades')}` });
      head.createSpan({ cls: `tvj-rq-net ${net < 0 ? 'tvj-neg' : 'tvj-pos'}`, text: money(Math.round(net * 100) / 100) });
      head.createEl('button', { cls: 'tvj-rq-tick-day', text: tx('Mark day reviewed') }).addEventListener('click', () => this.mark(ofDay));
      for (const x of ofDay) {
        const t = x.trade;
        const row = list.createDiv({ cls: 'tvj-rq-row', attr: { role: 'button', tabindex: '0' } });
        row.createSpan({ cls: 'tvj-rq-time', text: t.time || '—' });
        const what = row.createSpan({ cls: 'tvj-rq-what' });
        what.createSpan({ cls: 'tvj-rq-symbol', text: t.symbol });
        what.createSpan({ text: tx(t.direction), cls: `tvj-side ${t.direction === 'long' ? 'is-long' : 'is-short'}` });
        row.createSpan({ cls: 'tvj-rq-account tvj-muted', text: t.account || '' });
        const p = netPnl(t);
        row.createSpan({ cls: `tvj-rq-pnl ${p < 0 ? 'tvj-neg' : 'tvj-pos'}`, text: money(p) });
        const tick = row.createEl('button', { cls: 'tvj-rq-tick', attr: { 'aria-label': tx('Mark reviewed') } });
        setIcon(tick, 'check');
        tick.addEventListener('click', (e) => { e.stopPropagation(); this.mark([x]); });
        row.addEventListener('click', () => this.review(x));
        row.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.review(x); });
      }
    }
    if (items.length > 400) list.createEl('p', { cls: 'tvj-muted', text: vi ? `và ${items.length - 400} lệnh nữa: tìm để thu hẹp` : `and ${items.length - 400} more: search to narrow them` });

    const foot = contentEl.createDiv({ cls: 'tvj-options tvj-rq-foot' });
    const k = items.length;
    foot.createEl('button', { text: q ? (vi ? `Đánh dấu ${k} lệnh này đã review` : `Mark these ${k} reviewed`) : (vi ? `Đánh dấu tất cả ${k} đã review` : `Mark all ${k} reviewed`) }).addEventListener('click', async () => {
      if (await labAsk(vi ? `Đánh dấu ${k} lệnh đã review mà không trả lời câu hỏi?` : `Mark ${k} ${k === 1 ? 'trade' : 'trades'} reviewed without answering the questions?`, { yes: labSay('Mark reviewed', 'Đã review') })) this.mark(items);
    });
    if (k) foot.createEl('button', { text: tx('Review the oldest'), cls: 'mod-cta' }).addEventListener('click', () => this.review(items[k - 1]));
  }
  review(x) {
    this.close();
    new ReviewModal(this.app, this.plugin, x).open();
  }
  async mark(items) {
    for (const x of items) {
      this.done.add(x.file.path);
      await this.app.fileManager.processFrontMatter(x.file, (fm) => { fm.reviewed = true; });
    }
    notify(LANG === 'vi' ? `Đã đánh dấu ${items.length} lệnh đã review.` : `Marked ${items.length} ${items.length === 1 ? 'trade' : 'trades'} reviewed.`);
    this.redraw(() => this.render());
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** Brokers offered for a live account (your own money): [name, market]. Any other is typed in. */
const LIVE_BROKERS = [['Tradovate', 'Futures'], ['NinjaTrader', 'Futures'], ['AMP Futures', 'Futures'], ['Interactive Brokers', 'Stocks and futures'], ['Charles Schwab', 'Stocks and futures'],
  ['IC Markets', 'Forex and CFDs'], ['Pepperstone', 'Forex and CFDs'], ['Exness', 'Forex and CFDs'], ['IG', 'Forex and CFDs'], ['Vantage', 'Forex and CFDs'], ['Bybit', 'Crypto'], ['Hyperliquid', 'Crypto']];

class AddAccountModal extends ThemedModal {
  constructor(app, plugin, onAdded) {
    super(app);
    this.plugin = plugin;
    this.onAdded = onAdded;
    this.name = '';
    this.group = '';
    this.start = '';
    this.price = '';
    this.firmName = ''; // '' no rules (a personal account), '__custom' another firm's rules typed in next, or a firm of the list
    this.challengeId = '';
    this.step = 0;
    this.demo = false; // a practice or contest account: left out of the All-accounts totals
    this.broker = ''; // a live account's broker
    this.view = 'firms'; // firms (pick one) → plans (its plans and sizes) → form (name, group, price)
    this.plan = '';
    this.unit = '$'; // the plan cards' amounts in dollars or as a % of the account size
    this.showFunded = new Set(); // the cards turned over to their funded step
    this.pathOf = {}; // per card: which funded path its funded side shows (an index into fundedPaths)
    this.pricePath = ''; // how the plan is bought, for a firm that sells it more than one way (Topstep: No activation fee)
  }

  async onOpen() {
    await this.plugin.loadChallengeCatalog();
    this.render();
  }

  /** The picked challenge step: { firm, challenge, step, rules } or null. */
  picked() {
    const found = this.challengeId ? catalogChallenge(this.plugin.challengeCatalog || { firms: [] }, this.challengeId) : null;
    if (!found) return null;
    const step = Math.max(0, Math.min(found.challenge.steps.length - 1, this.step));
    return { ...found, step, rules: rulesFromStep(found.firm, found.challenge, step) };
  }

  /** Redraws in place: nothing slides in again, only a card just turned over flips. */
  render() {
    this.still = true;
    this.keepScroll(() => this.draw());
    this.still = false;
    this.flipped = '';
  }

  /** Moves to another view: the dialog eases to its new size while the view fades over. */
  go(view) {
    smoothly(async () => {
      this.view = view;
      this.contentEl.scrollTop = 0;
      this.modalEl.scrollTop = 0;
      this.draw();
      stepIn(this);
      await this.picturesReady();
    }, 'dialog-view');
  }

  draw() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass('tvj-firm-modal');
    const catalog = this.plugin.challengeCatalog || { firms: [] };
    const firm = catalog.firms.find((f) => f.name === this.firmName);
    const view = contentEl.createDiv({ cls: `tvj-firm-view is-${this.view}${this.still ? ' is-still' : ''}` });
    if (this.view === 'plans' && firm) this.drawPlans(view, firm);
    else if (this.view === 'form') this.drawForm(view, firm);
    else this.drawFirms(view, catalog);
  }

  /** A firm's mark: its initials on a tint of its own. */
  mark(parent, name, big) {
    const words = String(name).replace(/[^A-Za-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
    const initials = (words.length > 1 ? words[0][0] + words[1][0] : (words[0] || '?').slice(0, 2)).toUpperCase();
    let hue = 0;
    for (const ch of String(name)) hue = (hue * 31 + ch.charCodeAt(0)) % 360;
    const logo = FIRM_LOGOS[name];
    const el = parent.createDiv({ cls: `tvj-firm-mark${big ? ' is-big' : ''}${logo ? ' has-logo' : ''}`, text: logo ? '' : initials });
    el.style.setProperty('--tvj-firm-hue', String(hue));
    if (logo) el.createEl('img', { attr: { src: logo, alt: '' } });
    return el;
  }

  /** The first view: every firm on the list as a tile, then a personal account or another firm's rules. */
  drawFirms(view, catalog) {
    accentTitle(view, 'h2', 'Add account', undefined, 'last');
    // futures or CFD, like Trades | Daily: the firms of one market at a time, starting with the one you last traded
    if (!this.market) this.market = this.plugin.settings.lastMarket === 'cfd' ? 'cfd' : 'futures';
    const count = (m) => catalog.firms.filter((f) => firmMarket(f) === m).length;
    const LQ = isLiquid(); // Vision draws this dialog's tabs, chips and tiles on the kit; Classic keeps its own
    if (LQ) {
      const mt = vkTabs(view, [['futures', tx('Futures')], ['cfd', tx('CFD')]], this.market, (m) => { this.market = m; this.redraw(() => this.render()); }, { cls: 'vk-market-tabs' });
      for (const [m, b] of mt.vkTabs) b.createSpan({ cls: 'vk-tab-count', text: String(count(m)) });
    } else {
      const tabs = view.createDiv({ cls: 'tvj-tabs tvj-market-tabs' });
      for (const [m, label] of [['futures', 'Futures'], ['cfd', 'CFD']]) {
        const on = this.market === m;
        const b = withPill(tabs.createEl('button', { cls: `tvj-tab${on ? ' is-active' : ''}`, attr: { 'aria-pressed': String(on) } }), on);
        b.createSpan({ text: tx(label) });
        b.createSpan({ cls: 'tvj-market-count', text: String(count(m)) });
        b.addEventListener('click', () => { if (!on) { this.market = m; this.redraw(() => this.render()); } });
      }
    }
    const searchAttr = { placeholder: 'Search firms', 'aria-label': 'Search firms' };
    const search = LQ
      ? view.createEl('label', { cls: 'vk-field vk-search' }).createEl('input', { type: 'search', attr: searchAttr })
      : view.createEl('input', { type: 'search', cls: 'tvj-firm-search', attr: searchAttr });
    // only the firms that take traders from Vietnam (per Prop Firm Match's restricted-country lists), the trusted ones first
    const vnOn = !!this.plugin.settings.firmsVietnamOnly;
    const vnTitle = tx('Hides firms that list Vietnam as a restricted country. Source: Prop Firm Match.');
    const vnChip = LQ ? vkToggle(view, tx('Vietnam only'), vnOn, null, { title: vnTitle, cls: 'vk-firm-vn' }) : view.createEl('button', { cls: `tvj-firm-vn${vnOn ? ' is-on' : ''}`, text: tx('Vietnam only'), attr: { 'aria-pressed': String(vnOn), title: vnTitle } });
    vnChip.addEventListener('click', async () => { this.plugin.settings.firmsVietnamOnly = !vnOn; await this.plugin.saveData(this.plugin.settings); this.redraw(() => this.render()); });
    const grid = view.createDiv({ cls: LQ ? 'vk-aa-list' : 'tvj-firm-grid' });
    if (LQ) view.appendChild(vnChip); // Vision: a quiet link under the list, at the right
    const tiles = [];
    const rank = (f) => { const tier = firmTrustTier(f.name), vn = (FIRM_TRUST[f.name] || {}).vn; return (vn === 'yes' ? 0 : vn === 'unknown' || !vn ? 2 : 4) + (tier === 'trusted' ? 0 : 1); };
    const shown = catalog.firms.filter((x) => firmMarket(x) === this.market && !(vnOn && (FIRM_TRUST[x.name] || {}).vn === 'no'));
    if (vnOn) shown.sort((x, y) => rank(x) - rank(y));
    for (const f of shown) {
      if (LQ) { tiles.push([`${f.name} ${firmLabel(f.name)}`.toLowerCase(), this.firmRow(grid, f)]); continue; }
      const tile = grid.createEl('button', { cls: 'tvj-firm-tile' });
      this.mark(tile, f.name);
      const words = tile.createDiv({ cls: LQ ? 'vk-tile-text' : 'tvj-firm-tile-text' });
      words.createDiv({ cls: LQ ? 'vk-tile-name' : 'tvj-firm-name', text: firmLabel(f.name) });
      words.createDiv({ cls: LQ ? 'vk-tile-sub' : 'tvj-muted', text: firmSummary(f) });
      // its platforms on one faint line under that, cut short with … when they don't fit (the plans header has them all)
      const platforms = firmPlatforms(f);
      if (platforms) words.createDiv({ cls: LQ ? 'vk-tile-platforms' : 'tvj-firm-platforms', text: platforms, attr: { title: platforms } });
      const trust = FIRM_TRUST[f.name];
      if (trust) {
        const badges = words.createDiv({ cls: LQ ? 'vk-tile-badges' : 'tvj-firm-badges', attr: { title: `${firmTrustLine(f.name)} · Prop Firm Match, 2026-11-20` } });
        const vnText = trust.vn === 'yes' ? tx('Takes Vietnam') : trust.vn === 'no' ? tx('Not in Vietnam') : tx('Vietnam: ask the firm');
        if (LQ) vkChip(badges, vnText, trust.vn === 'yes' ? 'gain' : trust.vn === 'no' ? 'lose' : '');
        else badges.createSpan({ cls: `tvj-firm-badge is-vn-${trust.vn}`, text: vnText });
        const tier = firmTrustTier(f.name);
        if (tier) {
          const tierText = tx(tier === 'trusted' ? 'Trusted' : 'Newer or few reviews');
          if (LQ) vkChip(badges, tierText, tier === 'trusted' ? 'accent' : '');
          else badges.createSpan({ cls: `tvj-firm-badge is-${tier}`, text: tierText });
        }
        const line = firmTrustLine(f.name);
        if (line) badges.createSpan({ cls: LQ ? 'vk-tile-line' : 'tvj-firm-trust-line', text: line });
      }
      tile.createSpan({ cls: 'tvj-firm-go', text: '›' });
      tile.addEventListener('click', () => this.openFirm(f));
      tiles.push([`${f.name} ${firmLabel(f.name)}`.toLowerCase(), tile]);
    }
    // what you typed stays when the market changes or you come back from a firm's plans
    const filter = () => {
      this.query = search.value;
      const q = search.value.trim().toLowerCase();
      for (const [name, tile] of tiles) tile.style.display = !q || name.includes(q) ? '' : 'none';
    };
    search.value = this.query || '';
    if (search.value) filter();
    search.addEventListener('input', filter);
    if (!this.name) window.setTimeout(() => search.focus(), 0);
    view.createDiv({ cls: LQ ? 'vk-or' : 'tvj-firm-or', text: 'or' });
    const others = view.createDiv({ cls: LQ ? 'vk-tile-grid' : 'tvj-firm-others' });
    for (const [key, title, sub] of [['', 'Live account', 'Your own money at a broker'], ['__custom', 'Another firm', 'Type its rules after adding it']]) {
      const tile = others.createEl('button', { cls: LQ ? 'vk-tile is-plain' : 'tvj-firm-tile is-plain' });
      const words = tile.createDiv({ cls: LQ ? 'vk-tile-text' : 'tvj-firm-tile-text' });
      words.createDiv({ cls: LQ ? 'vk-tile-name' : 'tvj-firm-name', text: title });
      words.createDiv({ cls: LQ ? 'vk-tile-sub' : 'tvj-muted', text: sub });
      tile.createSpan({ cls: LQ ? 'vk-tile-go' : 'tvj-firm-go', text: '›' });
      tile.addEventListener('click', () => { this.firmName = key; this.challengeId = ''; this.step = 0; this.go('form'); });
    }
  }

  openFirm(f) {
    this.firmName = f.name;
    const plans = firmPlans(f);
    if (!plans.some((x) => x.name === this.plan)) this.plan = plans.length ? plans[0].name : '';
    this.go('plans');
  }

  /** Vision's firm: its mark and its name, nothing else. The details wait on the firm's own page (and in the tooltip). */
  firmRow(list, f) {
    const trust = FIRM_TRUST[f.name];
    const tip = [firmSummary(f), trust ? (trust.vn === 'yes' ? tx('Takes Vietnam') : trust.vn === 'no' ? tx('Not in Vietnam') : tx('Vietnam: ask the firm')) : ''].filter(Boolean).join(' · ');
    const row = list.createEl('button', { cls: 'vk-aa-firm', attr: { title: tip } });
    const tint = FIRM_TINTS[f.name];
    if (tint) { row.addClass('has-tint'); row.style.setProperty('--vk-firm', tint); }
    this.mark(row, f.name, true);
    row.createDiv({ cls: 'vk-aa-name', text: firmLabel(f.name) });
    row.addEventListener('click', () => this.openFirm(f));
    return row;
  }

  /** A firm's plans: a tab per plan, and a card per account size with its rules and where to start logging it. */
  drawPlans(view, firm) {
    const head = view.createDiv({ cls: 'tvj-firm-head' });
    firmBackButton(head, () => this.go('firms'));
    this.mark(head, firm.name, true);
    const title = head.createDiv({ cls: 'tvj-firm-title' });
    title.createDiv({ cls: 'tvj-firm-name', text: firmLabel(firm.name) });
    const platforms = firmPlatforms(firm);
    if (platforms) title.createDiv({ cls: 'tvj-firm-platforms', text: platforms });
    const unitLabel = (u) => (u === '$' ? 'Show dollars' : 'Show % of the account');
    if (isLiquid()) {
      const units = vkTabs(head, [['$', '$'], ['%', '%']], this.unit, (u) => { this.unit = u; this.redraw(() => this.render()); }, { cls: 'vk-firm-units' });
      for (const [u, b] of units.vkTabs) b.setAttribute('aria-label', unitLabel(u));
    } else {
      const units = head.createDiv({ cls: 'tvj-seg' });
      for (const u of ['$', '%']) {
        units.createEl('button', { text: u, cls: this.unit === u ? 'is-active' : '', attr: { 'aria-label': unitLabel(u) } }).addEventListener('click', () => { this.unit = u; this.redraw(() => this.render()); });
      }
    }

    // a tab per product (LucidPro, Trading Combine); its options (DLL On / Off, EOD or intraday) as a switch under it
    const plans = firmPlans(firm);
    const plan = plans.find((x) => x.name === this.plan) || plans[0];
    if (!plan) { view.createEl('p', { cls: 'tvj-muted', text: 'This firm has no plans on the list.' }); return; }
    const family = (x) => x.name.split(' · ')[0];
    const option = (x) => x.name.split(' · ').slice(1).join(' · ') || 'Standard';
    const families = [...new Set(plans.map(family))];
    const pickPlan = (x) => { if (this.plan !== x.name) { this.plan = x.name; this.redraw(() => this.render()); } };
    if (families.length > 1) {
      const subOf = (name) => {
        const first = plans.find((x) => family(x) === name);
        const evals = first.challenges[0].steps.filter((st) => st.stage === 'evaluation').length;
        const paths = fundedPaths(firm, first.challenges[0]).length;
        const sub = evals ? (evals === 1 ? '1-step evaluation' : `${evals}-step evaluation`) : 'Straight to funded';
        return { first, text: paths > 1 ? `${tx(sub)} · ${paths} ${tx('funded paths')}` : tx(sub) };
      };
      // a product keeps the option picked before (DLL Off stays DLL Off) when it has it
      const goFamily = (name) => pickPlan(plans.find((x) => family(x) === name && option(x) === option(plan)) || subOf(name).first);
      if (isLiquid()) {
        // kit pills; each one's line (1-step evaluation ...) is its tooltip and the chosen one's shows under the row
        const ft = vkTabs(view, families.map((n) => [n, n]), family(plan), goFamily, { size: 'm', cls: 'vk-plan-families' });
        for (const [n, b] of ft.vkTabs) b.setAttribute('title', subOf(n).text);
        view.createDiv({ cls: 'vk-plan-sub', text: subOf(family(plan)).text });
      } else {
        const tabs = view.createDiv({ cls: 'tvj-plan-tabs' });
        for (const name of families) {
          const tab = tabs.createEl('button', { cls: `tvj-plan-tab${name === family(plan) ? ' is-active' : ''}` });
          tab.createDiv({ cls: 'tvj-plan-tab-name', text: name });
          tab.createDiv({ cls: 'tvj-plan-tab-sub', text: subOf(name).text });
          tab.addEventListener('click', () => goFamily(name));
        }
      }
    }
    const options = plans.filter((x) => family(x) === family(plan));
    // the plan's options (DLL On / Off) and, for a firm that sells it more than one way, how it is bought
    const ways = pricePaths(firm.name, plan.challenges[0]);
    if (options.length > 1 || ways.length > 1) {
      const bar = view.createDiv({ cls: 'tvj-plan-options' });
      const LQ = isLiquid();
      if (options.length > 1) {
        if (LQ) vkTabs(bar, options.map((x) => [x, option(x)]), plan, pickPlan);
        else {
          const seg = bar.createDiv({ cls: 'tvj-seg' });
          for (const x of options) seg.createEl('button', { text: option(x), cls: x === plan ? 'is-active' : '' }).addEventListener('click', () => pickPlan(x));
        }
      }
      if (ways.length > 1) {
        const now = ways.includes(this.pricePath) ? this.pricePath : ways[0];
        const goWay = (w) => { this.pricePath = w; this.redraw(() => this.render()); };
        if (LQ) vkTabs(bar, ways.map((w) => [w, w]), now, goWay);
        else {
          const seg = bar.createDiv({ cls: 'tvj-seg' });
          for (const w of ways) seg.createEl('button', { text: w, cls: w === now ? 'is-active' : '' }).addEventListener('click', () => goWay(w));
        }
      }
    }

    if (isLiquid()) { this.drawPlanTable(view, firm, plan.challenges); return; }
    const cards = view.createDiv({ cls: 'tvj-plan-cards' });
    for (const ch of plan.challenges) this.drawPlanCard(cards, firm, ch);
  }

  /** Everything one account size says at one stage (its funded side when `wantFunded`): the balance line and the rules. */
  planFacts(firm, base, wantFunded) {
    // the funded side shows the funded path picked on it (Topstep: Standard or Consistency)
    const paths = fundedPaths(firm, base);
    const path = paths[Math.min(this.pathOf[base.id] || 0, paths.length - 1)];
    const funded = fundedStep(base);
    const turned = !!wantFunded && funded >= 0;
    const ch = turned ? path.challenge : base;
    const index = turned ? funded : 0;
    const step = ch.steps[index];
    const r = step.rules || {};
    const start = Number(step.start) || 0;
    const size = ch.size || start || 1;
    const amount = (n) => (this.unit === '%' ? `${Math.round((n / size) * 1000) / 10}%` : money(n));
    const nameText = ch.steps.length > 1 && !planName(ch).includes(step.name) && step.name.toLowerCase() !== String(STAGE_LABELS[step.stage] || '').toLowerCase() && step.name !== 'Evaluation' ? `${planName(ch)} · ${step.name}` : planName(ch);
    const maxLoss = positive(r.maxLoss), target = positive(r.target);
    // a funded step has no target: the line runs to the balance its first payout needs (the buffer to build)
    const payoutAt = step.stage === 'evaluation' ? null : firstPayoutBalance(step);
    const goal = target ? start + target : payoutAt !== null && payoutAt > start ? payoutAt : null;
    const low = start - (maxLoss || 0), high = goal === null ? start : goal;

    // the rows, the same lines in either look
    const lines = [];
    const row = (label, value, note) => lines.push([label, value, note]);
    const DD = { static: 'Static', eod: 'EOD trailing', intraday: 'Intraday trailing' };
    const minis = positive(r.maxContracts) || positive(r.initialContracts);
    const micros = positive(r.microsPerContract) || 10;
    if (step.stage === 'evaluation' || target) row('Profit target', target ? amount(target) : '—');
    else row('Buffer to first payout', payoutAt !== null && payoutAt > start ? amount(payoutAt - start) : payoutAt !== null ? tx('None') : '—');
    row('Max loss', maxLoss ? amount(maxLoss) : '—', maxLoss && DD[r.drawdown] ? tx(DD[r.drawdown]) : '');
    row('Daily loss', positive(r.dailyLoss) ? amount(r.dailyLoss) : tx('None'), positive(r.dailyLoss) && r.dailyHard === false ? tx('pauses the day') : '');
    row('Contracts', minis ? `${minis} ${tx('minis')} / ${minis * micros} ${tx('micros')}` : '—');
    row('Min days', positive(r.minDays) ? String(r.minDays) : '—');
    row('Consistency', positive(r.consistency) ? `${r.consistency}%` : '—');
    // what it costs: the plan's list price with its activation fee; the funded side does not repeat it
    const price = planPrice(firm.name, base, this.pricePath);
    const deal = !turned ? planDeal(firm.name, base, price) : null;
    const fee = price && !turned ? (price.activation ? `+ ${money(price.activation)} ${tx('activation')}` : price.path ? tx('no activation fee') : '') : '';
    if (!PLAN_PRICES.firms[firm.name]) { /* no price row */ }
    else if (deal) row('Sale price', priceText(deal.price), [`${tx('was')} ${priceText(price)}`, deal.code, fee].filter(Boolean).join(' · '));
    else if (!turned || index === 0) row('List price', price ? priceText(price) : '—', fee);

    return { paths, path, funded, turned, ch, index, step, start, amount, nameText, maxLoss, target, goal, low, high, lines, deal };
  }

  /** Log eval (i = 0) or Log funded: fills the form from the size picked. An evaluation is logged on the plan itself
   *  (its funded path is chosen when it is passed); funded on the path shown. */
  logPlan(firm, base, path, i) {
    const picked = i === 0 ? base : path.challenge;
    this.challengeId = picked.id;
    this.step = i;
    this.start = String(picked.steps[i].start);
    const list = planPrice(firm.name, base, this.pricePath);
    const sale = planDeal(firm.name, base, list), price = sale ? sale.price : list; // the form starts from what the sale makes you pay
    if (price && price.currency === 'USD' && (i === 0 || base.steps[0].stage !== 'evaluation') && !String(this.price).trim()) this.price = String(price.amount);
    if (!this.name.trim()) {
      const stem = `${firm.name} ${sizeLabel(base.size)}`;
      const taken = new Set(this.plugin.settings.accounts || []);
      let n = 1;
      while (taken.has(`${stem} #${n}`)) n++;
      this.name = `${stem} #${n}`;
    }
    this.go('form');
  }

  /** Vision's comparison: the sizes side by side, one row per rule, a stage switch, and one bar to log the size picked. */
  drawPlanTable(view, firm, sizes) {
    const anyEval = sizes.some((x) => x.steps[0].stage === 'evaluation'), anyFunded = sizes.some((x) => fundedStep(x) >= 0);
    let stage = this.planStage === 'funded' && anyFunded ? 'funded' : anyEval ? 'eval' : 'funded';
    if (anyEval && anyFunded) vkTabs(view, [['eval', tx('Evaluation')], ['funded', tx('Funded')]], stage, (v) => { this.planStage = v; this.redraw(() => { this.render(); stepIn(this); }); }, { cls: 'vk-aa-stage' });
    const all = sizes.map((base) => ({ base, facts: this.planFacts(firm, base, stage === 'funded') }));
    if (!all.some((x) => x.base.id === this.planSize)) this.planSize = all[Math.min(1, all.length - 1)].base.id;
    const chosen = all.find((x) => x.base.id === this.planSize);
    const { base, facts } = chosen;
    if (stage === 'funded' && facts.paths.length > 1) {
      const tabs = vkTabs(view, facts.paths.map((x, i) => [i, x.name]), Math.min(this.pathOf[base.id] || 0, facts.paths.length - 1), (i) => { this.pathOf[base.id] = i; this.redraw(() => this.render()); }, { cls: 'vk-aa-paths' });
      tabs.setAttribute('aria-label', tx('Funded path'));
    }
    const wrap = view.createDiv({ cls: 'vk-aa-scroll' });
    const table = wrap.createDiv({ cls: 'vk-aa-table', attr: { role: 'table', style: `--cols:${all.length}` } });
    const line = (cls) => table.createDiv({ cls: `vk-aa-row${cls ? ' ' + cls : ''}`, attr: { role: 'row' } });
    const head = line('is-head');
    head.createDiv({ cls: 'vk-aa-label' });
    for (const x of all) {
      const on = x === chosen;
      const b = head.createEl('button', { cls: `vk-aa-size${on ? ' is-picked' : ''}`, attr: { 'aria-pressed': String(on) } });
      b.createDiv({ cls: 'vk-aa-big', text: sizeLabel(x.facts.ch.size) });
      b.createDiv({ cls: 'vk-aa-sub', text: x.facts.nameText });
      b.addEventListener('click', () => { if (this.planSize !== x.base.id) { this.planSize = x.base.id; this.redraw(() => this.render()); } });
    }
    const labels = [];
    for (const x of all) for (const [label] of x.facts.lines) if (!labels.includes(label)) labels.push(label);
    for (const label of labels) {
      const row = line();
      row.createDiv({ cls: 'vk-aa-label', text: tx(label) });
      for (const x of all) {
        const found = x.facts.lines.find((l) => l[0] === label);
        const cell = row.createDiv({ cls: `vk-aa-cell${x === chosen ? ' is-picked' : ''}` });
        cell.createDiv({ cls: 'vk-aa-value', text: found ? found[1] : '—' });
        if (found && found[2]) cell.createDiv({ cls: 'vk-aa-note', text: found[2] });
      }
    }
    const foot = view.createDiv({ cls: 'vk-aa-foot' });
    foot.createDiv({ cls: 'vk-aa-pick', text: `${sizeLabel(facts.ch.size)} · ${tx(STAGE_LABELS[facts.step.stage] || facts.step.stage)}` });
    if (facts.maxLoss || facts.goal !== null) {
      const marks = {};
      if (facts.maxLoss) marks.low = [money(facts.low), tx('Fail below')];
      marks.start = [money(facts.start), tx('Start')];
      if (facts.goal !== null) marks.high = [money(facts.high), tx(facts.target ? 'Target' : 'First payout')];
      vkTrack(foot.createDiv({ cls: 'vk-aa-track' }), { low: facts.low, start: facts.start, high: facts.high, now: facts.start, labels: marks });
    }
    const keys = foot.createDiv({ cls: 'vk-aa-keys' });
    const evalFirst = base.steps[0].stage === 'evaluation';
    if (facts.deal && facts.deal.code) vkButton(keys, `${tx('Copy')} ${facts.deal.code}`, () => { navigator.clipboard.writeText(facts.deal.code).then(() => notify(`${tx('Copied')} ${facts.deal.code} · ${tx('checked')} ${facts.deal.checked}`)); }, { kind: 'quiet', icon: 'copy' });
    if (evalFirst) vkButton(keys, tx('Log eval'), () => this.logPlan(firm, base, facts.path, 0), { kind: 'primary' });
    if (facts.funded >= 0) vkButton(keys, tx('Log funded'), () => this.logPlan(firm, base, facts.path, facts.funded), { kind: evalFirst ? 'secondary' : 'primary' });
  }

  /** One account size: the balance line from fail to target, its rules, and Log eval / Log funded. */
  drawPlanCard(parent, firm, base) {
    const LQ = isLiquid(); // Vision draws it on the kit (the same card as the Accounts screen); Classic keeps its own
    const { paths, path, funded, turned, ch, index, step, start, amount, nameText, maxLoss, target, goal, low, high, lines } = this.planFacts(firm, base, this.showFunded.has(base.id));
    const pick = (i) => this.logPlan(firm, base, path, i);
    const flip = () => {
      if (turned) this.showFunded.delete(base.id); else this.showFunded.add(base.id);
      this.flipped = base.id;
      this.render();
    };
    const evalFirst = base.steps[0].stage === 'evaluation';

    if (LQ) {
      const body = vkCard(parent, { label: tx('Account size'), chip: { text: tx(STAGE_LABELS[step.stage] || step.stage), tone: step.stage === 'evaluation' ? '' : 'accent' }, cls: `vk-plan${turned ? ' is-funded' : ''}${this.flipped === base.id ? ' is-flipping' : ''}` });
      vkFigure(body, sizeLabel(ch.size), nameText, { size: 'l' });
      if (turned && paths.length > 1) {
        const tabs = vkTabs(body, paths.map((x, i) => [i, x.name]), Math.min(this.pathOf[base.id] || 0, paths.length - 1), (i) => { this.pathOf[base.id] = i; this.redraw(() => this.render()); }, { cls: 'vk-plan-path' });
        tabs.setAttribute('aria-label', tx('Funded path'));
      }
      // the balance line: where the account fails, where it starts and where it passes (the knob sits on the start)
      if (maxLoss || goal !== null) {
        const labels = {};
        if (maxLoss) labels.low = [money(low), tx('Fail below')];
        labels.start = [money(start), tx('Start')];
        if (goal !== null) labels.high = [money(high), tx(target ? 'Target' : 'First payout')];
        vkTrack(body, { low, start, high, now: start, labels });
      }
      vkRows(body, lines.map(([label, value, note]) => [tx(label), value, note || '']));
      const actions = body.createDiv({ cls: 'vk-plan-actions' });
      if (funded > 0) vkButton(actions, tx(turned ? '↺ Evaluation' : '↺ Funded details'), flip, { kind: 'quiet' });
      const log = actions.createDiv({ cls: 'vk-plan-log' });
      if (evalFirst) vkButton(log, tx('Log eval'), () => pick(0), { kind: 'primary' });
      if (funded >= 0) vkButton(log, tx('Log funded'), () => pick(funded), { kind: evalFirst ? 'secondary' : 'primary' });
      return;
    }

    const card = parent.createDiv({ cls: `tvj-plan-card${turned ? ' is-funded' : ''}${this.flipped === base.id ? ' is-flipping' : ''}` });
    const top = card.createDiv({ cls: 'tvj-plan-card-top' });
    top.createDiv({ cls: 'tvj-tile-label', text: 'Account size' });
    top.createDiv({ cls: `tvj-plan-stage${step.stage === 'evaluation' ? '' : ' is-funded'}`, text: tx(STAGE_LABELS[step.stage] || step.stage) });
    card.createDiv({ cls: 'tvj-plan-size', text: sizeLabel(ch.size) });
    card.createDiv({ cls: 'tvj-muted tvj-plan-name', text: nameText });

    if (turned && paths.length > 1) {
      const seg = card.createDiv({ cls: 'tvj-seg tvj-plan-path', attr: { 'aria-label': 'Funded path' } });
      paths.forEach((x, i) => seg.createEl('button', { text: x.name, cls: x === path ? 'is-active' : '' }).addEventListener('click', () => { this.pathOf[base.id] = i; this.redraw(() => this.render()); }));
    }
    // the balance line: where the account fails, where it starts and where it passes
    if (maxLoss || goal !== null) {
      const at = high > low ? ((start - low) / (high - low)) * 100 : 0;
      const bar = card.createDiv({ cls: 'tvj-plan-bar' });
      bar.createDiv({ cls: 'tvj-plan-bar-loss' }).style.width = `${at}%`;
      bar.createDiv({ cls: 'tvj-plan-bar-gain' }).style.width = `${100 - at}%`;
      const dot = bar.createDiv({ cls: 'tvj-plan-bar-dot' });
      dot.style.left = `${at}%`;
      const marks = card.createDiv({ cls: 'tvj-plan-marks' });
      for (const [value, label, show] of [[low, 'Fail below', !!maxLoss], [start, 'Start', true], [high, target ? 'Target' : 'First payout', goal !== null]]) {
        const m = marks.createDiv({ cls: show ? '' : 'is-empty' });
        m.createDiv({ cls: 'tvj-plan-mark-value', text: show ? money(value) : '' });
        m.createDiv({ cls: 'tvj-muted', text: show ? label : '' });
      }
    }

    const rows = card.createDiv({ cls: 'tvj-plan-rows' });
    for (const [label, value, note] of lines) {
      const line = rows.createDiv({ cls: 'tvj-plan-row' });
      line.createSpan({ cls: 'tvj-muted', text: label });
      const v = line.createSpan({ cls: 'tvj-plan-row-value', text: value });
      if (note) v.createSpan({ cls: 'tvj-plan-row-note', text: ` ${note}` });
    }

    const actions = card.createDiv({ cls: 'tvj-plan-actions' });
    if (funded > 0) actions.createEl('button', { cls: 'tvj-plan-flip', text: turned ? '↺ Evaluation' : '↺ Funded details' }).addEventListener('click', flip);
    const log = actions.createDiv({ cls: 'tvj-plan-log' });
    if (evalFirst) log.createEl('button', { text: 'Log eval', cls: 'mod-cta' }).addEventListener('click', () => pick(0));
    if (funded >= 0) log.createEl('button', { text: 'Log funded' }).addEventListener('click', () => pick(funded));
  }

  /** The last view: what you picked, then the account's name, group, demo switch, balance and price. */
  drawForm(view, firm) {
    const head = view.createDiv({ cls: 'tvj-firm-head' });
    firmBackButton(head, () => this.go(firm ? 'plans' : 'firms'));
    accentTitle(head, 'h2', 'Add account', undefined, 'last');
    const got = this.picked();
    if (firm && got) {
      const chosen = view.createDiv({ cls: 'tvj-firm-chosen' });
      this.mark(chosen, firm.name);
      const words = chosen.createDiv({ cls: 'tvj-firm-tile-text' });
      words.createDiv({ cls: 'tvj-firm-name', text: `${firmLabel(firm.name)} · ${got.challenge.name}` });
      words.createDiv({ cls: 'tvj-muted tvj-add-rules', text: rulesSummary(got.rules) });
      chosen.createDiv({ cls: `tvj-plan-stage${got.challenge.steps[got.step].stage === 'evaluation' ? '' : ' is-funded'}`, text: tx(STAGE_LABELS[got.challenge.steps[got.step].stage] || '') });
    } else if (this.firmName === '__custom') {
      view.createEl('p', { cls: 'tvj-muted', text: 'After you add the account, the rules window opens to type them in.' });
    } else {
      view.createEl('p', { cls: 'tvj-muted', text: tx('A live account: your own money at a broker, with no prop firm rules.') });
      const pick = new Setting(view).setName(tx('Broker')).setClass('tvj-broker-row');
      const chips = pick.controlEl.createDiv({ cls: 'tvj-tf-chips tvj-broker-chips' });
      const known = LIVE_BROKERS.some(([b]) => b === this.broker);
      for (const [b, market] of LIVE_BROKERS) {
        const chip = isLiquid() ? vkToggle(chips, b, this.broker === b, null, { title: tx(market) }) : chips.createEl('button', { cls: `tvj-chip${this.broker === b ? ' is-active' : ''}`, text: b, attr: { 'aria-pressed': String(this.broker === b), title: tx(market) } });
        chip.addEventListener('click', () => {
          const was = this.broker;
          this.broker = this.broker === b ? '' : b;
          if (!this.name.trim() || this.name === `${was} live`) this.name = this.broker ? `${this.broker} live` : '';
          this.render();
        });
      }
      new Setting(view).setName(tx('Other broker')).addText((c) => c.setPlaceholder(tx('Type your broker')).setValue(known ? '' : this.broker).onChange((v) => { this.broker = v.trim(); }));
    }
    new Setting(view).setName('Account name').setDesc('For example: Combine 50K #1, Funded 100K.').addText((c) => {
      c.setPlaceholder('Combine 50K #1').setValue(this.name).onChange((v) => { this.name = v; });
      c.inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.save(); });
      window.setTimeout(() => { c.inputEl.focus(); c.inputEl.select(); }, 0);
    });
    new Setting(view).setName('Demo account').setDesc('A practice or contest account: its trades and costs stay out of every All-accounts total and the challenge tracker.')
      .addToggle((c) => c.setValue(this.demo).onChange((v) => { this.demo = v; }));
    const groups = parseGroups(this.plugin.settings.groups);
    new Setting(view).setName('Group').setDesc('Optional: put the account in a group, existing or new.').addText((c) => {
      c.setPlaceholder(groups.length ? groups.map((g) => g.name).join(', ') : 'Combines').setValue(this.group).onChange((v) => { this.group = v; });
    });
    new Setting(view).setName('Starting balance ($)').setDesc(got ? 'Filled in from the challenge.' : 'Optional: used for the account balance.').addText((c) => c.setPlaceholder('50000').setValue(this.start).onChange((v) => { this.start = v; }));
    if (firm || this.firmName === '__custom') new Setting(view).setName('Evaluation price ($)').setDesc('Optional: what you paid for it. It counts in the challenge tracker, where activation fees and resets can be added later.')
      .addText((c) => c.setPlaceholder('150').setValue(this.price).onChange((v) => { this.price = v; }));
    new Setting(view).addButton((b) => b.setButtonText('Add account').setCta().onClick(() => this.save()));
  }

  async save() {
    const name = this.name.trim();
    if (!name) {
      notify('Type an account name.');
      return;
    }
    if (/[,:\n]/.test(name)) {
      notify('Account names cannot contain commas or colons.');
      return;
    }
    const start = Number(String(this.start).replace(/[$,\s]/g, ''));
    const info = {};
    if (String(this.start).trim() !== '' && Number.isFinite(start)) info.start = start;
    const got = this.picked();
    if (got && this.firmName && this.firmName !== '__custom') { info.rules = got.rules; info.kind = stageKind(got.challenge.steps[got.step].stage); }
    if (this.demo) info.kind = 'demo';
    if (!this.firmName && this.broker) info.broker = this.broker;
    if (Object.keys(info).length) this.plugin.settings.accountInfo[name] = info;
    await this.plugin.addAccount(name, this.group.trim());
    const price = Math.round(Number(String(this.price || '').replace(/[$,\s]/g, '')) * 100) / 100;
    if (Number.isFinite(price) && price > 0) await this.plugin.saveCost({ date: isoDay(new Date()), account: name, firm: got ? got.firm.name : '', kind: 'eval', amount: price, note: '' });
    notify(`Account added: ${name}`);
    this.close();
    if (this.firmName === '__custom') new ChallengeRulesModal(this.app, this.plugin, name, this.onAdded).open();
    if (this.onAdded) this.onAdded(name);
  }

  onClose() {
    this.contentEl.empty();
  }
}

/** Starting balance per account: what Balance on the lobby and dashboard is measured from. */
class BalancesModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }
  /** One card per account: its status dot, name and state line, the balance with its net P&L, and one row of keys
   *  (Start, Max loss or its firm's rules, Eval | Funded | Demo, Breached, Rules, Delete). Active ones first. */
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    this.modalEl.addClass('tvj-balances-modal');
    const title = accentTitle(contentEl, 'h2', 'Balance and status', undefined, 'last');
    const info = this.plugin.settings.accountInfo;
    const trades = this.plugin.getTrades().map((x) => x.trade);
    const accounts = this.plugin.allAccounts(trades).filter((a) => a !== NO_ACCOUNT);
    if (!accounts.length) contentEl.createEl('p', { text: 'No accounts yet — add one with "+ Account".' });
    const amount = (v) => {
      const n = Number(String(v).replace(/[$,\s]/g, ''));
      return String(v).trim() === '' || !Number.isFinite(n) ? null : n;
    };
    const put = async (a, key, value) => {
      const next = { ...(info[a] || {}) };
      if (value === null || value === '' || value === false) delete next[key];
      else next[key] = value;
      if (Object.keys(next).length) info[a] = next;
      else delete info[a];
      await this.plugin.saveData(this.plugin.settings);
    };
    const stateOf = (a) => { const st = accountStatus(a, trades, info); return st.blown ? 'blown' : st.passed ? 'passed' : accountKind(a, info) === 'funded' ? 'funded' : accountKind(a, info) === 'demo' ? 'none' : 'eval'; };
    const order = { funded: 0, eval: 0, none: 1, passed: 2, blown: 3 };
    const list = contentEl.createDiv({ cls: 'tvj-bal-list' });
    for (const a of [...accounts].sort((x, y) => order[stateOf(x)] - order[stateOf(y)] || x.localeCompare(y))) {
      const card = list.createDiv({ cls: 'tvj-tf-card tvj-bal-card' });
      const top = card.createDiv({ cls: 'tvj-bal-top' });
      const dot = top.createSpan({ cls: 'tvj-scope-dot' });
      const words = top.createDiv({ cls: 'tvj-bal-words' });
      words.createDiv({ cls: 'tvj-bal-name', text: a });
      const sub = words.createDiv({ cls: 'tvj-bal-sub' });
      const figs = top.createDiv({ cls: 'tvj-bal-figs' });
      const balEl = figs.createDiv({ cls: 'tvj-bal-balance' });
      const netEl = figs.createDiv({ cls: 'tvj-bal-net' });
      const keys = card.createDiv({ cls: 'tvj-bal-keys' });
      const describe = () => {
        const st = accountStatus(a, trades, info);
        const ch = challengeStatus(a, trades, info);
        const state = stateOf(a);
        dot.className = `tvj-scope-dot is-${state}`;
        card.toggleClass('is-blown', st.blown);
        card.toggleClass('is-passed', !st.blown && !!st.passed);
        const reason = ch && ch.reason ? ch.reason : 'hit the max loss';
        sub.setText(st.blown ? (st.auto ? `Breached on ${st.blownOn} — ${reason}` : `Marked breached on ${st.blownOn}`) : st.passed ? `Passed on ${st.passed}` : st.room === null ? 'Active' : `Active · ${money(Math.round(st.room))} left before the max loss`);
        sub.className = `tvj-bal-sub ${st.blown ? 'tvj-neg' : 'tvj-muted'}`;
        const bal = ch ? { balance: ch.balance, net: ch.net } : accountBalance(a, trades, info, this.plugin.settings.payouts);
        balEl.setText(bal ? money(Math.round(bal.balance)) : '—');
        netEl.setText(bal ? `${bal.net > 0 ? '+' : ''}${money(Math.round(bal.net))}` : tx('No start set'));
        netEl.className = `tvj-bal-net ${bal ? (bal.net < 0 ? 'tvj-neg' : 'tvj-pos') : 'tvj-muted'}`;
      };
      const field = (label, value, placeholder, onChange) => {
        const box = keys.createEl('label', { cls: 'tvj-bal-field' });
        box.createSpan({ cls: 'tvj-tf-label', text: label });
        const input = box.createEl('input', { type: 'text', attr: { inputmode: 'decimal', placeholder } });
        input.value = value;
        input.addEventListener('change', async () => { await onChange(input.value); describe(); });
      };
      field('Start', info[a] && Number.isFinite(Number(info[a].start)) ? String(info[a].start) : '', '50000', (v) => put(a, 'start', amount(v)));
      if (info[a] && info[a].rules) {
        const firm = keys.createDiv({ cls: 'tvj-bal-field tvj-bal-firm' });
        firm.createSpan({ cls: 'tvj-tf-label', text: 'Rules' });
        firm.createSpan({ cls: 'tvj-bal-firm-name', text: [info[a].rules.firm, info[a].rules.stepName].filter(Boolean).join(' · ') || tx('Challenge set') });
      } else {
        const st = accountStatus(a, trades, info);
        field('Max loss', st.maxLoss === null ? '' : String(st.maxLoss), '2000', (v) => put(a, 'maxLoss', amount(v)));
      }
      const seg = vkSwitch(keys, [['eval', 'Eval'], ['funded', 'Funded'], ['demo', 'Demo']], accountKind(a, info), async (kind) => {
        await put(a, 'kind', kind);
        seg.vkSet(kind);
        describe();
      }, { aria: tx('Account type'), classic: 'tvj-bal-kind', cls: 'vk-bal-kind' });
      // the key shows the hand-set mark only; an account breached by its rules says so in the line under its name
      const breachOn = !!(info[a] && info[a].blown);
      const breach = isLiquid() ? vkToggle(keys, tx('Breached'), breachOn, null, { tone: 'bad', cls: 'vk-bal-breach' }) : keys.createEl('button', { cls: `tvj-chip tvj-bal-breach${breachOn ? ' is-on' : ''}`, text: tx('Breached'), attr: { 'aria-pressed': String(breachOn) } });
      breach.addEventListener('click', async () => {
        const on = !(info[a] && info[a].blown);
        await put(a, 'blown', on ? isoDay(new Date()) : null);
        if (isLiquid()) vkToggleSet(breach, on); else { breach.toggleClass('is-on', on); breach.setAttribute('aria-pressed', String(on)); }
        describe();
      });
      const end = keys.createDiv({ cls: 'tvj-bal-end' });
      end.createEl('button', { text: tx('Rules') }).addEventListener('click', () => new ChallengeRulesModal(this.app, this.plugin, a, () => this.onOpen()).open());
      const del = end.createEl('button', { cls: 'tvj-bal-delete', attr: { 'aria-label': tx('Delete'), title: tx('Delete') } });
      setIcon(del, 'trash-2');
      del.addEventListener('click', () => new DeleteAccountModal(this.app, this.plugin, a, () => this.onOpen()).open());
      describe();
    }
    const foot = contentEl.createDiv({ cls: 'tvj-bal-foot' });
    foot.createEl('button', { cls: 'mod-cta', text: tx('Done') }).addEventListener('click', () => this.close());
  }
  onClose() {
    this.contentEl.empty();
    this.plugin.refreshViews();
  }
}

/** The challenge of one account: firm → challenge → current step from the catalog (or Custom); every number editable. */
class ChallengeRulesModal extends ThemedModal {
  constructor(app, plugin, account, onDone) {
    super(app);
    this.plugin = plugin;
    this.account = account;
    this.onDone = onDone;
    const info = plugin.settings.accountInfo[account] || {};
    this.rules = info.rules ? { ...info.rules } : { drawdown: 'static', dailyHard: false };
    this.start = info.start !== undefined ? String(info.start) : '';
    this.kind = accountKind(account, plugin.settings.accountInfo);
    this.firmName = this.rules.firm || '';
  }
  async onOpen() {
    await this.plugin.loadChallengeCatalog();
    this.render();
  }
  catalog() { return this.plugin.challengeCatalog || { firms: [] }; }
  pick(firmName, challengeId, step) {
    const found = catalogChallenge(this.catalog(), challengeId);
    if (!found) return;
    const index = Math.max(0, Math.min(found.challenge.steps.length - 1, Number(step) || 0));
    this.rules = rulesFromStep(found.firm, found.challenge, index);
    this.start = String(found.challenge.steps[index].start);
    this.kind = stageKind(found.challenge.steps[index].stage);
    this.firmName = firmName;
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', `Challenge · ${this.account}`, undefined, String(this.account));
    const catalog = this.catalog();
    const r = this.rules;
    const num = (v) => (String(v).trim() === '' ? null : Number(String(v).replace(/[$,%\s]/g, '')));
    contentEl.createEl('p', { cls: 'tvj-muted', text: "Rules change; check them against your firm's dashboard." });

    formSetting(contentEl).setName('Firm').addDropdown((d) => {
      d.addOption('', tx('Custom'));
      for (const f of catalog.firms) d.addOption(f.name, f.name);
      d.setValue(catalog.firms.some((f) => f.name === this.firmName) ? this.firmName : '').onChange((v) => {
        this.firmName = v;
        const firm = catalog.firms.find((f) => f.name === v);
        if (firm && firm.challenges.length) this.pick(v, firm.challenges[0].id, 0);
        else this.rules = { drawdown: this.rules.drawdown || 'static', dailyHard: false };
        this.render();
      });
    });
    const firm = catalog.firms.find((f) => f.name === this.firmName);
    const found = r.challengeId ? catalogChallenge(catalog, r.challengeId) : null;
    if (firm) {
      formSetting(contentEl).setName('Challenge').addDropdown((d) => {
        for (const ch of firm.challenges) d.addOption(ch.id, ch.name);
        d.setValue(found ? r.challengeId : firm.challenges[0].id).onChange((v) => { this.pick(firm.name, v, 0); this.render(); });
      });
      if (found) {
        formSetting(contentEl).setName('Current step').setDesc(found.challenge.steps.map((s, i) => (i === r.step ? `[${s.name}]` : s.name)).join('  →  '))
          .addDropdown((d) => {
            found.challenge.steps.forEach((s, i) => d.addOption(String(i), `${i + 1}. ${s.name} · ${tx(STAGE_LABELS[s.stage] || s.stage)}`));
            d.setValue(String(r.step || 0)).onChange((v) => { this.pick(firm.name, r.challengeId, Number(v)); this.render(); });
          });
        if (found.challenge.notes) contentEl.createEl('p', { cls: 'tvj-muted tvj-challenge-notes', text: found.challenge.notes });
      }
    } else {
      formSetting(contentEl).setName('Firm name').addText((c) => c.setPlaceholder('Apex Trader Funding').setValue(r.firm || '').onChange((v) => { r.firm = v; }));
      formSetting(contentEl).setName('Step').addText((c) => c.setPlaceholder('Evaluation, Funded …').setValue(r.stepName || '').onChange((v) => { r.stepName = v; }));
    }
    formSetting(contentEl).setName('Starting balance ($)').addText((c) => c.setValue(this.start).onChange((v) => { this.start = v; }));
    // the practical side: trading around the news, and how long it can go without a trade (empty = the firm's, when known)
    const known = practicalRules({ firm: r.firm, stage: r.stage });
    formSetting(contentEl).setName('Trading around high-impact news').setDesc(known.newsRule ? `${tx('From the firm')}: ${tx(NEWS_RULES[known.newsRule])}${known.newsMinutes ? ` (±${known.newsMinutes} min)` : ''}` : 'Saving a trade warns you when a release falls inside the window.')
      .addDropdown((d) => {
        d.addOption('', known.newsRule ? tx('As the firm says') : tx('Not set'));
        for (const [k, label] of Object.entries(NEWS_RULES)) d.addOption(k, tx(label));
        d.setValue(r.newsRule || '').onChange((v) => { r.newsRule = v || undefined; this.render(); });
      });
    if ((r.newsRule || known.newsRule) && (r.newsRule || known.newsRule) !== 'allowed') {
      formSetting(contentEl).setName('Minutes either side of the release').addText((c) => c.setPlaceholder(String(known.newsMinutes || 5)).setValue(fieldText(r.newsMinutes ?? '')).onChange((v) => { r.newsMinutes = num(v); }));
    }
    formSetting(contentEl).setName('Days without a trade before it can be closed').setDesc('The account card warns you 5 days before. Empty = no limit (or the firm\'s, when known).')
      .addText((c) => c.setPlaceholder(known.inactivityDays ? String(known.inactivityDays) : '30').setValue(fieldText(r.inactivityDays ?? '')).onChange((v) => { r.inactivityDays = num(v); }));
    formSetting(contentEl).setName('Account type').setDesc('Demo: a practice or contest account, left out of every All-accounts total and the challenge tracker.').addDropdown((d) => d.addOption('eval', 'Eval').addOption('funded', 'Funded').addOption('demo', 'Demo').setValue(this.kind).onChange((v) => { this.kind = v; }));
    formSetting(contentEl).setName('Profit target ($)').setDesc('Empty when the step has none.').addText((c) => c.setValue(fieldText(r.target ?? '')).onChange((v) => { r.target = num(v); }));
    formSetting(contentEl).setName('Max loss ($)').addText((c) => c.setValue(fieldText(r.maxLoss ?? '')).onChange((v) => { r.maxLoss = num(v); }));
    formSetting(contentEl).setName('How the max loss moves').addDropdown((d) => {
      for (const [k, label] of Object.entries(DRAWDOWN_LABELS)) d.addOption(k, tx(label));
      d.setValue(r.drawdown || 'static').onChange((v) => { r.drawdown = v; this.render(); });
    });
    if (r.drawdown && r.drawdown !== 'static') {
      formSetting(contentEl).setName('Stops trailing at').setDesc('Starting balance + this amount. 0 = it stops at the starting balance; empty = it never stops.')
        .addText((c) => c.setValue(fieldText(r.lockAt ?? '')).onChange((v) => { r.lockAt = String(v).trim() === '' ? null : num(v); }));
    }
    formSetting(contentEl).setName('Daily loss limit ($)').addText((c) => c.setValue(fieldText(r.dailyLoss ?? '')).onChange((v) => { r.dailyLoss = num(v); }))
      .addDropdown((d) => d.addOption('soft', tx('Ends the day')).addOption('hard', tx('Fails the account')).setValue(r.dailyHard ? 'hard' : 'soft').onChange((v) => { r.dailyHard = v === 'hard'; }));
    formSetting(contentEl).setName('Minimum trading days').addText((c) => c.setValue(fieldText(r.minDays ?? '')).onChange((v) => { r.minDays = num(v); }));
    formSetting(contentEl).setName('Minimum profitable days').setDesc('Days, and the profit a day needs to count.')
      .addText((c) => c.setPlaceholder('days').setValue(fieldText(r.minProfitableDays ? r.minProfitableDays.days : '')).onChange((v) => { const n = num(v); r.minProfitableDays = n ? { days: n, minProfit: (r.minProfitableDays && r.minProfitableDays.minProfit) || 0 } : null; }))
      .addText((c) => c.setPlaceholder('$ per day').setValue(fieldText(r.minProfitableDays ? r.minProfitableDays.minProfit : '')).onChange((v) => { if (r.minProfitableDays) r.minProfitableDays.minProfit = num(v) || 0; }));
    formSetting(contentEl).setName('Consistency (%)').setDesc('To pass, the best day may be at most this share of the total profit. Empty = no rule.')
      .addText((c) => c.setValue(fieldText(r.consistency ?? '')).onChange((v) => { r.consistency = num(v); }));
    if (!(r.sizeTiers && r.sizeTiers.length) && !positive(r.profitPerContract)) {
      formSetting(contentEl).setName('Max contracts').setDesc('Minis; micros count as a tenth.').addText((c) => c.setValue(fieldText(r.maxContracts ?? '')).onChange((v) => { r.maxContracts = num(v); }));
    }
    const extras = extraRuleLines(r);
    if (extras.length) {
      const box = contentEl.createDiv({ cls: 'tvj-challenge-extras' });
      box.createDiv({ cls: 'tvj-card-title', text: 'Also in this step' });
      for (const line of extras) box.createEl('p', { cls: 'tvj-muted', text: line });
    }
    const buttons = new Setting(contentEl);
    if ((this.plugin.settings.accountInfo[this.account] || {}).rules) {
      buttons.addButton((b) => b.setButtonText('Remove challenge').onClick(async () => {
        delete this.plugin.settings.accountInfo[this.account].rules;
        await this.save(false);
      }));
    }
    buttons.addButton((b) => b.setButtonText('Save').setCta().onClick(() => this.save(true)));
    saveFoot(buttons);
    if (!this.saveKey && this.scope) this.saveKey = this.scope.register(['Mod'], 'Enter', (e) => { e.preventDefault(); this.save(true); return false; });
  }
  async save(withRules) {
    const settings = this.plugin.settings;
    const info = { ...(settings.accountInfo[this.account] || {}) };
    const start = Number(String(this.start).replace(/[$,\s]/g, ''));
    if (String(this.start).trim() !== '' && Number.isFinite(start)) info.start = start;
    info.kind = this.kind;
    if (withRules) {
      info.rules = { ...this.rules };
      delete info.maxLoss; // the challenge carries the max loss now
    }
    settings.accountInfo[this.account] = info;
    await this.plugin.saveData(settings);
    this.plugin.refreshViews();
    this.close();
    if (this.onDone) this.onDone();
  }
  onClose() { this.contentEl.empty(); }
}

/** Passing a step: the account is marked passed and the challenge's next step starts as a new, linked account. */
class AdvanceStageModal extends ThemedModal {
  constructor(app, plugin, account, onDone) {
    super(app);
    this.plugin = plugin;
    this.account = account;
    this.onDone = onDone;
    this.rules = (plugin.settings.accountInfo[account] || {}).rules || {};
    this.name = '';
    this.fee = '';
    this.group = null; // the new account's group; chosen in onOpen
    this.paths = []; // the funded paths to choose from; set in onOpen
  }
  async onOpen() {
    await this.plugin.loadChallengeCatalog();
    this.found = this.rules.challengeId ? catalogChallenge(this.plugin.challengeCatalog, this.rules.challengeId) : null;
    this.nextIndex = this.found && (this.rules.step || 0) + 1 < this.found.challenge.steps.length ? (this.rules.step || 0) + 1 : null;
    // passing an evaluation into funded: the funded paths it can go on (Topstep: Standard or Consistency)
    const upNext = this.nextIndex !== null ? this.found.challenge.steps[this.nextIndex] : null;
    this.paths = upNext && upNext.stage !== 'evaluation' ? fundedPaths(this.found.firm, this.found.challenge) : [];
    this.name = this.suggestName();
    // a funded step goes in your funded group (one named like "Funded", or a new "Funded"); another evaluation step
    // stays in the evaluation's group
    const next = this.nextIndex !== null ? this.found.challenge.steps[this.nextIndex] : null;
    const toFunded = !next || stageKind(next.stage) === 'funded';
    const fundedGroup = parseGroups(this.plugin.settings.groups).map((g) => g.name).find((n) => /fund/i.test(n));
    this.newGroup = toFunded && !fundedGroup ? 'Funded' : '';
    this.group = toFunded ? fundedGroup || 'Funded' : groupOf(this.plugin.settings.groups, this.account);
    this.render();
  }
  suggestName() {
    const next = this.nextIndex !== null ? this.found.challenge.steps[this.nextIndex] : null;
    const base = next ? `${sizeLabel(this.found.challenge.size)} ${next.name}` : `${this.account} funded`;
    const taken = new Set([...(this.plugin.settings.accounts || []), ...Object.keys(this.plugin.settings.accountInfo || {})]);
    let name = base;
    for (let n = 2; taken.has(name); n++) name = `${base} #${n}`;
    return name;
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', `Advance ${this.account}`, undefined, String(this.account));
    const trades = this.plugin.getTrades().map((x) => x.trade);
    const ch = challengeStatus(this.account, trades, this.plugin.settings.accountInfo);
    if (this.found) {
      const steps = this.found.challenge.steps;
      contentEl.createEl('p', { cls: 'tvj-strong', text: steps.map((s, i) => (i === this.rules.step ? `✓ ${s.name}` : i === this.nextIndex ? `→ ${s.name}` : s.name)).join('   ·   ') });
    }
    if (ch && !ch.ready) {
      const missing = [], vi = LANG === 'vi';
      if (ch.target && !ch.targetHit) missing.push(vi ? `mục tiêu lợi nhuận (${money(Math.round(ch.net))} / ${money(ch.target)})` : `the profit target (${money(Math.round(ch.net))} of ${money(ch.target)})`);
      if (!ch.daysOk) missing.push(vi ? `số ngày tối thiểu (${ch.daysTraded} / ${ch.minDays})` : `the minimum days (${ch.daysTraded} of ${ch.minDays})`);
      if (!ch.profitableOk) missing.push(vi ? `số ngày lãi (${ch.profitableDays} / ${ch.minProfitableDays.days})` : `the profitable days (${ch.profitableDays} of ${ch.minProfitableDays.days})`);
      if (!ch.consistencyOk) missing.push(vi ? `luật consistency (ngày tốt nhất ${Math.round(ch.consistencyShare || 0)}% lợi nhuận)` : `the consistency rule (best day ${Math.round(ch.consistencyShare || 0)}% of profit)`);
      if (missing.length) contentEl.createEl('p', { cls: 'tvj-warn', text: vi ? `Chưa đạt: ${missing.join(', ')}. Bạn vẫn có thể lên bước nếu quỹ đã cho qua.` : `Not met yet: ${missing.join(', ')}. You can still advance if the firm passed you.` });
    }
    if (this.found && this.nextIndex === null) contentEl.createEl('p', { cls: 'tvj-muted', text: 'This is the last step of the challenge. Advancing marks it passed and starts a Custom account.' });
    contentEl.createEl('p', { cls: 'tvj-muted', text: `${this.account} is marked as passed and keeps its trades. The next step starts as a new account, linked to it.` });
    if (this.paths.length > 1) {
      formSetting(contentEl).setName('Funded path').setDesc('The firm has you choose it when the funded account starts; its payout rules come with the new account.').addDropdown((d) => {
        this.paths.forEach((x, i) => d.addOption(String(i), x.name));
        d.setValue(String(Math.max(0, this.paths.findIndex((x) => x.challenge === this.found.challenge)))).onChange((v) => {
          this.found = { firm: this.found.firm, challenge: this.paths[Number(v)].challenge };
          this.render();
        });
      });
    }
    formSetting(contentEl).setName('New account name').addText((c) => c.setValue(this.name).onChange((v) => { this.name = v; }));
    const groupRow = formSetting(contentEl).setName('Group for the new account').setDesc(`${this.account} stays where it is.`);
    this.plugin.groupSelect(groupRow.controlEl, this.group, (g) => { this.group = g; this.render(); }, this.newGroup);
    formSetting(contentEl).setName('Activation fee ($)').setDesc('Optional: what the firm charged to start the next step. It counts in the challenge tracker.').addText((c) => c.setPlaceholder('0').setValue(this.fee).onChange((v) => { this.fee = v; }));
    formSetting(contentEl).addButton((b) => b.setButtonText('Advance').setCta().onClick(() => this.advance()));
  }
  async advance() {
    const name = this.name.trim();
    const settings = this.plugin.settings;
    if (!name || /[,:\n]/.test(name)) { notify('Type an account name without commas or colons.'); return; }
    if ((settings.accounts || []).includes(name) || settings.accountInfo[name]) { notify('An account with that name already exists.'); return; }
    settings.accountInfo[this.account] = { ...(settings.accountInfo[this.account] || {}), passed: isoDay(new Date()), advancedTo: name };
    if (this.nextIndex !== null) {
      const next = this.found.challenge.steps[this.nextIndex];
      settings.accountInfo[name] = { start: next.start, kind: stageKind(next.stage), rules: rulesFromStep(this.found.firm, this.found.challenge, this.nextIndex), from: this.account };
    } else {
      settings.accountInfo[name] = { start: Number((settings.accountInfo[this.account] || {}).start) || 0, kind: 'funded', from: this.account };
    }
    await this.plugin.addAccount(name, this.group || '');
    const fee = Math.round(Number(String(this.fee || '').replace(/[$,\s]/g, '')) * 100) / 100;
    if (Number.isFinite(fee) && fee > 0) await this.plugin.saveCost({ date: isoDay(new Date()), account: name, firm: '', kind: 'activation', amount: fee, note: '' });
    notify(`${this.account} passed — ${name} added.`);
    this.close();
    if (this.onDone) this.onDone();
  }
  onClose() { this.contentEl.empty(); }
}

/** Deleting an account: its settings go (group membership, balance, status, payouts); you choose what happens
 *  to the trades logged on it. */
class DeleteAccountModal extends ThemedModal {
  constructor(app, plugin, name, onDone) {
    super(app);
    this.plugin = plugin;
    this.name = name;
    this.onDone = onDone;
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    const count = this.plugin.getTrades().filter((x) => accountName(x.trade) === this.name).length;
    this.modalEl.addClass('tvj-danger-modal');
    accentTitle(contentEl, 'h2', 'Delete account', undefined, 'last');
    contentEl.createEl('p', { text: this.name, cls: 'tvj-strong' });
    contentEl.createEl('p', { cls: 'tvj-muted', text: `Trades on this account: ${count}` });
    contentEl.createEl('p', { cls: 'tvj-muted', text: 'The account leaves your list and its groups; its starting balance, status and payouts are removed.' });
    if ((this.plugin.settings.costs || []).some((c) => c.account === this.name)) contentEl.createEl('p', { cls: 'tvj-muted', text: 'What it cost stays in the challenge tracker: the money was spent either way.' });
    const row = formSetting(contentEl);
    row.addButton((b) => b.setButtonText('Cancel').onClick(() => this.close()));
    if (count) {
      row.addButton((b) => b.setButtonText('Delete, keep the trades').onClick(() => this.run(false)));
      row.addButton((b) => b.setButtonText('Delete with its trades').setWarning().onClick(() => this.run(true)));
      contentEl.createEl('p', { cls: 'tvj-muted', text: 'Kept trades stay in your statistics without an account. Deleted trades go to the trash.' });
    } else {
      row.addButton((b) => b.setButtonText('Delete account').setCta().onClick(() => this.run(false)));
    }
  }
  async run(withTrades) {
    await this.plugin.deleteAccount(this.name, withTrades);
    this.close();
    if (this.onDone) this.onDone();
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** Payouts taken from accounts: they count toward "Payouts" and come off the account balance. */
class PayoutModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.f = { date: isoDay(new Date()), account: '', amount: '' };
  }
  onOpen() {
    this.render();
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Payouts', undefined, 'Payouts');
    const all = this.plugin.getTrades().map((x) => x.trade);
    const accounts = this.plugin.allAccounts(all).filter((a) => a !== NO_ACCOUNT && !this.plugin.hiddenInPickers(a, all, this.f.account));
    if (!this.f.account) this.f.account = accounts[0] || '';
    formSetting(contentEl).setName('Date').addText((c) => c.setPlaceholder('YYYY-MM-DD').setValue(this.f.date).onChange((v) => { this.f.date = v; }));
    formSetting(contentEl).setName('Account').addDropdown((d) => {
      for (const a of accounts) d.addOption(a, a);
      d.setValue(this.f.account).onChange((v) => { this.f.account = v; });
    });
    formSetting(contentEl).setName('Amount ($)').addText((c) => c.setPlaceholder('1500').setValue(this.f.amount).onChange((v) => { this.f.amount = v; }));
    formSetting(contentEl).addButton((b) => b.setButtonText('Add payout').setCta().onClick(() => this.add()));

    const list = [...this.plugin.settings.payouts].sort((a, b) => b.date.localeCompare(a.date));
    if (list.length) accentTitle(contentEl, 'h3', `Recorded payouts · ${money(sum(list.map(payoutReceived)))}`, undefined, 'payouts');
    for (const x of list) {
      const row = contentEl.createDiv({ cls: 'tvj-row' });
      row.createSpan({ text: `${x.date} · ${x.account}` });
      const right = row.createSpan();
      right.createSpan({ cls: 'tvj-pos', text: money(payoutReceived(x)) });
      right.createEl('button', { text: '×', attr: { 'aria-label': 'Delete this payout' } }).addEventListener('click', async () => {
        this.plugin.settings.payouts = this.plugin.settings.payouts.filter((y) => y.id !== x.id);
        await this.plugin.saveData(this.plugin.settings);
        this.render();
      });
    }
  }
  async add() {
    const amount = Number(String(this.f.amount).replace(/[$,\s]/g, ''));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(this.f.date.trim()) || !this.f.account || !Number.isFinite(amount) || amount <= 0) {
      notify('Fill in a date (YYYY-MM-DD), an account and a positive amount.');
      return;
    }
    const payout = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, date: this.f.date.trim(), account: this.f.account, amount };
    this.plugin.settings.payouts = [...this.plugin.settings.payouts, payout];
    await this.plugin.saveData(this.plugin.settings);
    this.f.amount = '';
    notify(`Payout recorded: ${money(amount)}`);
    this.render();
    new CertificateModal(this.app, this.plugin, payout).open();
  }
  onClose() {
    this.contentEl.empty();
    this.plugin.refreshViews();
  }
}

/** One challenge cost: an evaluation, an activation fee, a reset or another fee. `preset` fills the form (an account,
 *  a type); a preset with an id edits that cost and offers Delete. Costs count in the challenge tracker only: they
 *  never change an account's balance. */
class CostModal extends ThemedModal {
  constructor(app, plugin, preset, onDone) {
    super(app);
    this.plugin = plugin;
    this.onDone = onDone;
    this.editing = !!(preset && preset.id);
    this.f = { date: isoDay(new Date()), account: '', firm: '', kind: 'eval', note: '', ...(preset || {}) };
    this.f.amount = this.f.amount === undefined || this.f.amount === null ? '' : String(this.f.amount);
  }
  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', this.editing ? 'Edit cost' : 'Add a cost', undefined, 'last');
    contentEl.createEl('p', { cls: 'tvj-muted', text: 'What you paid a prop firm: the evaluation, an activation fee, a reset or another fee. It counts in the challenge tracker and does not change the account balance.' });
    const settings = this.plugin.settings;
    const accounts = [...new Set([...this.plugin.allAccounts(this.plugin.getTrades().map((x) => x.trade)), ...(settings.accounts || [])])].filter((a) => a && a !== NO_ACCOUNT);
    const firms = [...new Set([...PROP_FIRMS.firms.map((f) => f.name), ...Object.values(settings.accountInfo || {}).map((i) => (i.rules && i.rules.firm) || ''), ...(settings.costs || []).map((c) => c.firm || '')])].filter(Boolean).sort();
    const suggest = (input, values) => {
      const id = `tvj-list-${Math.random().toString(36).slice(2, 8)}`;
      const list = contentEl.createEl('datalist', { attr: { id } });
      for (const v of values) list.createEl('option', { attr: { value: v } });
      input.setAttribute('list', id);
    };
    let firmInput = null;
    const firmHint = () => { if (firmInput) firmInput.setAttribute('placeholder', accountFirm(this.f.account.trim(), settings.accountInfo, settings.costs || []) || 'Topstep'); };
    formSetting(contentEl).setName('Type').addDropdown((d) => {
      for (const [k, label] of Object.entries(COST_KINDS)) d.addOption(k, tx(label));
      d.setValue(this.f.kind).onChange((v) => { this.f.kind = v; });
    });
    formSetting(contentEl).setName('Amount ($)').addText((c) => {
      c.setPlaceholder('150').setValue(this.f.amount).onChange((v) => { this.f.amount = v; });
      c.inputEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.save(); });
      if (!this.f.amount) window.setTimeout(() => c.inputEl.focus(), 0);
    });
    formSetting(contentEl).setName('Date').addText((c) => {
      c.inputEl.type = 'date';
      c.setValue(this.f.date).onChange((v) => { this.f.date = v; });
    });
    formSetting(contentEl).setName('Account').setDesc('Optional. One of your accounts, or any name (an account no longer in the journal).').addText((c) => {
      c.setPlaceholder('50K Combine #1').setValue(this.f.account).onChange((v) => { this.f.account = v; firmHint(); });
      suggest(c.inputEl, accounts);
    });
    formSetting(contentEl).setName('Firm').setDesc("Empty = the firm of the account's challenge.").addText((c) => {
      c.setValue(this.f.firm).onChange((v) => { this.f.firm = v; });
      firmInput = c.inputEl;
      suggest(c.inputEl, firms);
      firmHint();
    });
    formSetting(contentEl).setName('Note').addText((c) => c.setPlaceholder('Promo code, reset after the DLL …').setValue(this.f.note).onChange((v) => { this.f.note = v; }));
    const buttons = new Setting(contentEl);
    if (this.editing) buttons.addButton((b) => b.setButtonText('Delete').setWarning().onClick(async () => {
      await this.plugin.deleteCost(this.f.id);
      this.close();
      if (this.onDone) this.onDone();
    }));
    buttons.addButton((b) => b.setButtonText(this.editing ? 'Save' : 'Add cost').setCta().onClick(() => this.save()));
  }
  async save() {
    const amount = Math.round(Number(String(this.f.amount).replace(/[$,\s]/g, '')) * 100) / 100;
    const date = String(this.f.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(amount) || amount <= 0) {
      notify('Fill in a date and a positive amount.');
      return;
    }
    const cost = { date, account: this.f.account.trim(), firm: this.f.firm.trim(), kind: COST_KINDS[this.f.kind] ? this.f.kind : 'other', amount, note: this.f.note.trim() };
    if (this.editing) cost.id = this.f.id;
    await this.plugin.saveCost(cost);
    notify(this.editing ? 'Cost saved.' : `Cost added: ${money(amount)}`);
    this.close();
    if (this.onDone) this.onDone();
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** Puts a card on the clipboard as a picture. The clipboard item is made at once, inside the click, with the
 *  picture still on its way: Safari refuses a copy that only starts after waiting for something. */
// Copies and saves are drawn again at this many times the card's own size: 2400 × 1350 for a 1200 × 675 card, sharp
// wherever it is posted, while the dialog keeps drawing the smaller one it shows.
const SHARP_SCALE = 2;
/** The card drawn afresh at SHARP_SCALE × (w × h): `draw(sheet)` draws it as on screen, the scale already applied. */
async function sharpCard(draw, w = CARD_W, h = CARD_H, scale = SHARP_SCALE) {
  const sheet = document.createElement('canvas');
  sheet.width = Math.round(w * scale);
  sheet.height = Math.round(h * scale);
  sheet.getContext('2d').setTransform(scale, 0, 0, scale, 0, 0);
  await draw(sheet);
  return sheet;
}
/** A picture as PNG data, for Save to vault. */
const pngOf = (canvas) => new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));

async function copyCanvas(canvas, done) {
  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') throw new Error('this browser cannot copy pictures');
    const png = new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('the card could not be turned into a picture'))), 'image/png'));
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
    notify(done);
  } catch (error) {
    console.error('TrueVision Journal: copying the card failed', error);
    notify('Could not copy the image — use "Save to vault" instead.');
  }
}

