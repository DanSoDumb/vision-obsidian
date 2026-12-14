// ---------- Appearance, the rest of LiquidJournal's Colours / Custom / Money / Buttons / Cursor panels ----------
// Cards that sit inside LiquidStyleModal's tabs (19b). Every choice is a plain setting, written with `set`, so undo, redo,
// saved looks and Reset to default (the keys are in LOOK_KEYS and APPEARANCE_TABS) keep working.

/** metallic accents shine (a sheen on buttons); matte ones are flat */
const AP_METALLIC = [['Liquid blue', '#2b5cff'], ['Graphite', '#2c2e34'], ['Pearl', '#f1f1f4'], ['Silver', '#b9bec7'], ['Gold', '#d9a93a'], ['Bronze', '#9a6a38'], ['Copper', '#c4531f'], ['Ruby', '#a3153f'], ['Emerald', '#1f7a54'], ['Teal', '#1c6f86'], ['Ice', '#cfe0f2'], ['Rose', '#cf8a7a']];
const AP_MATTE = [['White', '#f5f5f7'], ['Blue', '#1f3dff'], ['Cyan', '#12c4dc'], ['Ocean', '#0a84d6'], ['Slate', '#5f7192'], ['Aqua', '#12b5a6'], ['Green', '#12b878'], ['Lime', '#7ed321'], ['Amber', '#f5a30a'], ['Orange', '#fb7a12'], ['Red', '#ef4444']];
/** the text tones for the dark themes (Midnight and Onyx) */
const AP_TEXT_TONES = { white: ['White', '#ffffff'], ivory: ['Ivory', '#f3efe3'], ice: ['Ice', '#e3eeff'], soft: ['Soft', '#c9ccd3'] };
/** The Vision themes with light text on dark surfaces (the text tones are for these): read from each theme's own scheme, so a new dark theme joins by itself. */
const AP_DARK_THEMES = { includes: (id) => { const t = THEMES[id]; return !!t && !!t.liquid && t.scheme === 'dark'; } };
const isHex = (v) => /^#[0-9a-f]{6}$/i.test(String(v || ''));

/** The text colour a look asks for on a dark theme, or '' to keep the theme's own. */
function apTextColour(settings) {
  if (!AP_DARK_THEMES.includes(settings.theme)) return '';
  if (settings.textTone === 'custom' && isHex(settings.textCustom)) return settings.textCustom;
  return AP_TEXT_TONES[settings.textTone] ? AP_TEXT_TONES[settings.textTone][1] : '';
}
/** The colour of the fading lines between rows and sections: '' keeps the theme's. */
function apLineColour(settings) {
  if (settings.lineTone === 'text') return 'color-mix(in srgb, var(--tvj-text) 34%, transparent)';
  if (settings.lineTone === 'accent') return 'color-mix(in srgb, var(--tvj-accent) 55%, transparent)';
  if (settings.lineTone === 'custom' && isHex(settings.lineCustom)) return `color-mix(in srgb, ${settings.lineCustom} 70%, transparent)`;
  return '';
}

/** Puts several settings in at once (one undo step), saves them and redraws. */
LiquidStyleModal.prototype.set = async function set(values) {
  const settings = this.plugin.settings;
  this.remember();
  Object.assign(settings, values);
  await this.plugin.saveData(settings);
  smoothly(() => {
    this.plugin.applyStyle();
    this.plugin.refreshViews();
    this.keepScroll(() => this.render());
  }, 'theme');
};

/** a round colour dot button */
function apDot(parent, color, label, on, metallic, click) {
  const b = parent.createEl('button', { cls: `tvj-ap-dot${on ? ' is-on' : ''}${metallic ? ' is-metal' : ''}`, attr: { 'aria-label': tx(label), title: tx(label), 'aria-pressed': String(on), style: `--dot: ${color}` } });
  if (on) setIcon(b, 'check');
  b.addEventListener('click', click);
  return b;
}

LiquidStyleModal.prototype.apAccent = function apAccent(card) {
  const s = this.plugin.settings, now = String(s.accent || '').toLowerCase(), finish = s.accentFinish === 'matte' ? 'matte' : 'metallic';
  card.createDiv({ cls: 'tvj-ap-card-title', text: tx('Accent') });
  card.createDiv({ cls: 'tvj-ap-card-hint', text: tx('Buttons, highlights and the page you are on. Metallic colours shine like Liquid blue; Matte colours are flat.') });
  const row = (label, list, metallic) => {
    card.createDiv({ cls: 'tvj-ap-eyebrow', text: tx(label) });
    const dots = card.createDiv({ cls: 'tvj-ap-dots' });
    for (const [name, hex] of list) apDot(dots, hex, name, now === hex && finish === (metallic ? 'metallic' : 'matte'), metallic, () => this.set({ accent: hex, accentFinish: metallic ? 'metallic' : 'matte' }));
    return dots;
  };
  row('Metallic', AP_METALLIC, true);
  const matte = row('Matte', AP_MATTE, false);
  // your own: a colour wheel
  const own = matte.createEl('label', { cls: `tvj-ap-dot tvj-ap-wheel${isHex(s.accent) && ![...AP_METALLIC, ...AP_MATTE].some(([, h]) => h === now) ? ' is-on' : ''}`, attr: { title: tx('Your own') } });
  const input = own.createEl('input', { attr: { type: 'color', 'aria-label': tx('Your own'), value: isHex(s.accent) ? s.accent : '#2b5cff' } });
  input.addEventListener('change', () => this.set({ accent: input.value, accentFinish: 'matte' }));
  card.createEl('button', { cls: `tvj-ap-pill${s.accent !== 'photo' && !isHex(s.accent) ? ' is-on' : ''}`, text: tx('From theme') }).addEventListener('click', () => this.set({ accent: 'auto' }));
  card.createEl('button', { cls: `tvj-ap-pill${s.accent === 'photo' ? ' is-on' : ''}`, text: tx('From photo') }).addEventListener('click', async () => { await this.set({ accent: 'photo' }); await this.plugin.applyWallpaper(); });
};

LiquidStyleModal.prototype.apText = function apText(card) {
  const s = this.plugin.settings, dark = AP_DARK_THEMES.includes(s.theme);
  card.createDiv({ cls: 'tvj-ap-card-title', text: tx('Text') });
  card.createDiv({ cls: 'tvj-ap-card-hint', text: tx(dark ? 'For the dark themes. Every tone is checked to stay easy to read.' : 'Text tones are for the dark themes; this theme keeps its own.') });
  const grid = card.createDiv({ cls: `tvj-ap-choices${dark ? '' : ' is-off'}` });
  const choice = (key, label, color) => {
    const b = grid.createEl('button', { cls: `tvj-ap-choice${(s.textTone || 'theme') === key ? ' is-on' : ''}`, attr: { disabled: dark ? null : 'true' } });
    if (color) b.createSpan({ cls: 'tvj-ap-choice-aa', text: 'Aa', attr: { style: `color: ${color}` } });
    else b.createSpan({ cls: 'tvj-ap-choice-wheel' });
    b.createSpan({ text: tx(label) });
    return b;
  };
  for (const [key, [label, hex]] of Object.entries(AP_TEXT_TONES)) choice(key, label, hex).addEventListener('click', () => this.set({ textTone: key }));
  const own = choice('custom', 'Your own', null);
  const input = own.createEl('input', { attr: { type: 'color', value: isHex(s.textCustom) ? s.textCustom : '#ffffff' } });
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('change', () => this.set({ textTone: 'custom', textCustom: input.value }));
  own.addEventListener('click', () => input.click());
};

LiquidStyleModal.prototype.apLines = function apLines(card) {
  const s = this.plugin.settings;
  card.createDiv({ cls: 'tvj-ap-card-title', text: tx('Lines') });
  card.createDiv({ cls: 'tvj-ap-card-hint', text: tx('The fading lines between rows and sections.') });
  const grid = card.createDiv({ cls: 'tvj-ap-choices is-two' });
  const choice = (key, label, swatch) => {
    const b = grid.createEl('button', { cls: `tvj-ap-choice${(s.lineTone || 'theme') === key ? ' is-on' : ''}` });
    b.createSpan({ cls: 'tvj-ap-line', attr: { style: `--ln: ${swatch}` } });
    b.createSpan({ text: tx(label) });
    return b;
  };
  choice('theme', 'Theme', 'color-mix(in srgb, var(--text-normal) 14%, transparent)').addEventListener('click', () => this.set({ lineTone: 'theme' }));
  choice('text', 'Text colour', 'var(--text-normal)').addEventListener('click', () => this.set({ lineTone: 'text' }));
  choice('accent', 'Accent', 'var(--interactive-accent)').addEventListener('click', () => this.set({ lineTone: 'accent' }));
  const own = choice('custom', 'Your own', isHex(s.lineCustom) ? s.lineCustom : '#5b6cff');
  const input = own.createEl('input', { attr: { type: 'color', value: isHex(s.lineCustom) ? s.lineCustom : '#5b6cff' } });
  input.addEventListener('click', (e) => e.stopPropagation());
  input.addEventListener('change', () => this.set({ lineTone: 'custom', lineCustom: input.value }));
  own.addEventListener('click', () => input.click());
};

/** The body attributes and variables the extra choices set (called by applyStyle). */
function applyAppearanceExtras(settings, plugin) {
  const body = document.body;
  if (!body || !body.setAttribute) return;
  body.setAttribute('data-tvj-glass', ['clear', 'frosted', 'solid'].includes(settings.glassStyle) ? settings.glassStyle : 'glass');
  for (const [key, def] of Object.entries(AP_CHIP_DEFAULTS)) body.style.setProperty(`--tvj-chip-${key}`, chipColour(settings, key));
  body.classList.toggle('tvj-chips-plain', !chipsOn(settings, 'breakdown'));
  // Vision uses one unified button language and native OS cursor
  body.setAttribute('data-tvj-btn', 'glass');
  stopCursor();
  applyCurrency(settings);
  MONEY_FX.breakEven = Number(settings.breakEven) > 0 ? Number(settings.breakEven) : 0;
  for (const [key, v] of [['winColour', '--tvj-up'], ['lossColour', '--tvj-down'], ['evenColour', '--tvj-even']]) { if (isHex(settings[key])) body.style.setProperty(v, settings[key]); else if (v === '--tvj-even') body.style.removeProperty(v); }
  body.setAttribute('data-tvj-finish', settings.accentFinish === 'matte' ? 'matte' : 'metallic');
  if (!['volt', 'archive'].includes(neoSchemeOf(settings))) body.style.removeProperty('--tvj-hairline');
}

// ---------- Custom → Glass ----------
const AP_GLASS = [['glass', 'Glass', 'Light, see-through, softly blurred.'], ['clear', 'Clear', 'Almost no tint; the picture shows through.'], ['frosted', 'Frosted', 'Heavily blurred, like frosted glass.'], ['solid', 'Solid', 'No see-through at all.']];
LiquidStyleModal.prototype.apGlass = function apGlass(card) {
  const s = this.plugin.settings, now = AP_GLASS.some(([k]) => k === s.glassStyle) ? s.glassStyle : 'glass';
  card.createDiv({ cls: 'tvj-ap-card-title', text: tx('Glass') });
  card.createDiv({ cls: 'tvj-ap-card-hint', text: tx('How your desk, page and bars float over the background: glass, clear, frosted or solid.') });
  const grid = card.createDiv({ cls: 'tvj-ap-choices is-two' });
  for (const [key, label, hint] of AP_GLASS) {
    const b = grid.createEl('button', { cls: `tvj-ap-choice is-glass-${key}${now === key ? ' is-on' : ''}` });
    const text = b.createDiv();
    text.createDiv({ cls: 'tvj-ap-choice-name', text: tx(label) });
    text.createDiv({ cls: 'tvj-muted tvj-ap-choice-hint', text: tx(hint) });
    b.addEventListener('click', () => this.set({ glassStyle: key }));
  }
  // blur is switched off over a see-through window (it glitched there): say so, and where to turn it off
  const seeThrough = typeof document !== 'undefined' && !!(document.body && document.body.classList && document.body.classList.contains('is-translucent'));
  const note = card.createDiv({ cls: `tvj-ap-card-hint tvj-ap-glass-note${seeThrough ? ' is-on' : ''}` });
  note.createDiv({ text: tx('Blur needs Obsidian’s Translucent window to be off: Obsidian Settings → Appearance.') });
  if (seeThrough) note.createDiv({ text: tx('It is on now, so boxes show a milky fill instead of a blur.') });
};

// ---------- Custom → Chips: the colours of a trade's chips, and which groups show ----------
const AP_CHIP_DEFAULTS = { confluence: '#a855f7', confirmation: '#60a5fa', bonus: '#f59e0b', scalp: '#60a5fa', day: '#34d399', swing: '#c084fc' };
/** a trade's type from how long it lasted: a scalp is a trade of 20 minutes or less, a day trade is inside one day */
const TRADE_TYPES = { scalp: 'Scalp', day: 'Day', swing: 'Swing' };
function tradeKind(t) {
  const d = Number(t && t.duration);
  if (!Number.isFinite(d) || d <= 0) return '';
  return d <= 20 * 60 ? 'scalp' : d < 24 * 3600 ? 'day' : 'swing';
}
const settingsNow = () => { const p = typeof app !== 'undefined' && app.plugins && app.plugins.plugins && app.plugins.plugins['truevision-journal']; return (p && p.settings) || {}; };
/** whether a chip group shows: 'breakdown', 'type' or 'target' */
const chipsOn = (settings, key) => { const on = settings.chipsOn || {}; return key === 'target' ? on.target !== false : on[key] !== false; };
const chipColour = (settings, key) => (isHex((settings.chipColors || {})[key]) ? settings.chipColors[key] : AP_CHIP_DEFAULTS[key]);

LiquidStyleModal.prototype.apChips = function apChips(card) {
  const s = this.plugin.settings;
  const toggle = (host, key) => {
    const t = host.createEl('button', { cls: `tvj-ap-toggle${chipsOn(s, key) ? ' is-on' : ''}`, attr: { role: 'switch', 'aria-checked': String(chipsOn(s, key)) } });
    t.createSpan({ cls: 'tvj-ap-toggle-knob' });
    t.addEventListener('click', () => this.set({ chipsOn: { ...(s.chipsOn || {}), [key]: !chipsOn(s, key) } }));
  };
  const section = (title, hint, key, kinds) => {
    const c = card();
    const head = c.createDiv({ cls: 'tvj-ap-card-headrow' });
    const words = head.createDiv();
    words.createDiv({ cls: 'tvj-ap-card-title', text: tx(title) });
    words.createDiv({ cls: 'tvj-ap-card-hint', text: tx(hint) });
    toggle(head, key);
    if (!kinds) return c;
    const grid = c.createDiv({ cls: `tvj-ap-chipgrid${chipsOn(s, key) ? '' : ' is-off'}` });
    for (const [kind, label] of kinds) {
      const tile = grid.createDiv({ cls: 'tvj-ap-chiptile' });
      const sw = tile.createEl('label', { cls: 'tvj-ap-chipswatch', attr: { style: `background: ${chipColour(s, kind)}` } });
      const input = sw.createEl('input', { attr: { type: 'color', value: chipColour(s, kind), 'aria-label': tx(label) } });
      input.addEventListener('change', () => this.set({ chipColors: { ...(s.chipColors || {}), [kind]: input.value } }));
      tile.createDiv({ cls: 'tvj-ap-chiptile-name', text: tx(label) });
      tile.createSpan({ cls: 'tvj-lq-to-chip', text: tx(label), attr: { 'data-kind': kind } });
    }
    return c;
  };
  section('Breakdown', 'A colour each for confluence, confirmation and bonus.', 'breakdown', [['confluence', 'Confluence'], ['confirmation', 'Confirmation'], ['bonus', 'Bonus']]);
  section('Trade type', 'Scalp, day and swing on a logged trade, from how long it was held.', 'type', [['scalp', 'Scalp'], ['day', 'Day'], ['swing', 'Swing']]);
  section('Liquidity target', 'The magnet each trade was built to reach.', 'target', null);
};

// ---------- Money: currency (7 core currencies), Vision money colours, break-even range, guardrails ----------
const AP_CURRENCIES = [
  ['USD', '$', 'US dollar'],
  ['EUR', '€', 'Euro'],
  ['GBP', '£', 'British pound'],
  ['AUD', 'A$', 'Australian dollar'],
  ['CAD', 'C$', 'Canadian dollar'],
  ['CHF', 'CHF ', 'Swiss franc'],
  ['VND', '₫', 'Vietnamese dong'],
];
const AP_WHOLE_CURRENCIES = ['VND'];

/** Sets the currency amounts show in from the saved rates (1 = dollars). */
function applyCurrency(settings) {
  const found = AP_CURRENCIES.find(([code]) => code === settings.currency);
  const rate = found && settings.fxRates && settings.fxRates.rates ? Number(settings.fxRates.rates[found[0]]) : 1;
  if (!found || found[0] === 'USD' || !(rate > 0)) { MONEY_FX.symbol = '$'; MONEY_FX.rate = 1; MONEY_FX.whole = false; return; }
  MONEY_FX.symbol = found[1]; MONEY_FX.rate = rate; MONEY_FX.whole = AP_WHOLE_CURRENCIES.includes(found[0]);
}

/** Today's rates, once a day, from a free public service (no key, nothing about you is sent). */
async function refreshFxRates(plugin, force) {
  const s = plugin.settings, today = new Date().toISOString().slice(0, 10);
  if (!force && s.fxRates && s.fxRates.date === today) return true;
  try {
    const res = await requestUrl({ url: 'https://open.er-api.com/v6/latest/USD', throw: false });
    const rates = res && res.json && res.json.rates;
    if (res.status !== 200 || !rates || !rates.EUR) return false;
    s.fxRates = { date: today, rates };
    await plugin.saveData(s);
    return true;
  } catch (e) { return false; }
}

LiquidStyleModal.prototype.apCurrency = function apCurrency(card) {
  const s = this.plugin.settings, now = s.currency || 'USD';
  card.createDiv({ cls: 'tvj-ap-card-title', text: tx('Currency') });
  card.createDiv({ cls: 'tvj-ap-card-hint', text: tx("Your P&L, totals and charts in this currency, at today's rate. Prop firm rules and plan prices stay in dollars.") });
  const grid = card.createDiv({ cls: 'tvj-ap-currencies' });
  for (const [code, symbol, name] of AP_CURRENCIES) {
    const b = grid.createEl('button', { cls: `tvj-ap-currency${now === code ? ' is-on' : ''}` });
    b.createSpan({ cls: 'tvj-ap-currency-sym', text: symbol.trim() });
    const words = b.createDiv();
    words.createDiv({ cls: 'tvj-ap-choice-name', text: code });
    words.createDiv({ cls: 'tvj-muted tvj-ap-choice-hint', text: tx(name) });
    b.addEventListener('click', async () => {
      if (code !== 'USD' && !(s.fxRates && s.fxRates.rates && s.fxRates.rates[code])) {
        const ok = await refreshFxRates(this.plugin, true);
        if (!ok) { notify(tx("Couldn't get today's rates. Check your connection and try again.")); return; }
      } else if (code !== 'USD') refreshFxRates(this.plugin, false);
      this.set({ currency: code });
    });
  }
  if (now !== 'USD' && s.fxRates) card.createDiv({ cls: 'tvj-muted tvj-ap-card-hint', text: `${tx('Rates from')} ${s.fxRates.date}` });
};

LiquidStyleModal.prototype.apBreakEven = function apBreakEven(card) {
  const s = this.plugin.settings;
  const head = card.createDiv({ cls: 'tvj-ap-card-headrow' });
  const words = head.createDiv();
  words.createDiv({ cls: 'tvj-ap-card-title', text: tx('Break-even range') });
  words.createDiv({ cls: 'tvj-ap-card-hint', text: tx('Set a range, like $50, so a tiny win or loss counts as break-even.') });
  const field = head.createDiv({ cls: 'tvj-ap-amount' });
  field.createSpan({ text: '±$' });
  const input = field.createEl('input', { attr: { type: 'text', inputmode: 'decimal', value: String(s.breakEven || 0) } });
  input.addEventListener('change', () => { const v = Math.max(0, Number(String(input.value).replace(',', '.')) || 0); this.set({ breakEven: v }); });
};

/** A CSS colour as it shows on `under`, as #RRGGBB: a theme can give Loss as a color-mix(), which no label or picker can read. */
function shownHex(value, under) {
  if (isHex(value)) return value.toUpperCase();
  const canvas = typeof document !== 'undefined' && document.createElement ? document.createElement('canvas') : null;
  const g = canvas && canvas.getContext ? canvas.getContext('2d', { willReadFrequently: true }) : null;
  if (!g) return '#8B93A7';
  canvas.width = canvas.height = 1;
  for (const c of ['#8b93a7', under, value]) { if (!c) continue; g.fillStyle = c; g.fillRect(0, 0, 1, 1); } // an unreadable value leaves what is under it
  return `#${[...g.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}`.toUpperCase();
}

/** Black or white words on a swatch, whichever has more contrast (a mid grey or blue-grey takes black). */
function swatchInk(hex) {
  const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179 ? '#0b0b0c' : '#ffffff';
}

/** Vision money colours: clean hairline rows for Win, Loss, Break-even, with a one-click Ink-Up default reset. */
LiquidStyleModal.prototype.apMoneyColours = function apMoneyColours(card) {
  const s = this.plugin.settings, css = window.getComputedStyle(document.body);
  const list = card.createDiv({ cls: 'tvj-ap-money is-three is-vision' });
  const own = (key) => (isHex(s[key]) ? s[key] : '');
  for (const [label, hint, v, key] of [['Win', 'Any day or trade in profit', '--tvj-up', 'winColour'], ['Loss', 'Any day or trade in loss', '--tvj-down', 'lossColour'], ['Break-even', 'Within the range', '--tvj-even', 'evenColour']]) {
    const hex = shownHex(own(key) || (css.getPropertyValue(v) || '').trim() || '#8b93a7', (css.getPropertyValue('--tvj-bg') || '').trim());
    const tile = list.createEl('label', { cls: 'tvj-ap-money-swatch', attr: { style: `--chip: ${hex}; --on-chip: ${swatchInk(hex)}` } });
    tile.createSpan({ cls: 'tvj-ap-money-dot', attr: { 'aria-hidden': 'true' } });
    const meta = tile.createDiv({ cls: 'tvj-ap-money-meta' });
    meta.createDiv({ cls: 'tvj-ap-money-label', text: tx(label) });
    meta.createDiv({ cls: 'tvj-muted tvj-ap-choice-hint', text: tx(hint) });
    tile.createDiv({ cls: 'tvj-ap-money-hex', text: hex });
    const input = tile.createEl('input', { attr: { type: 'color', value: /^#[0-9A-F]{6}$/.test(hex) ? hex.toLowerCase() : '#8b93a7' } });
    input.addEventListener('change', () => {
      const others = ['winColour', 'lossColour', 'evenColour'].filter((k) => k !== key).map((k) => String(own(k) || '').toLowerCase());
      if (!s.matchColours && others.includes(input.value.toLowerCase())) { notify(tx('Two of them have the same colour. Turn on "Allow matching colours" to keep it.')); return; }
      this.set({ [key]: input.value, pair: 'auto' });
    });
  }
  const hasCustom = isHex(s.winColour) || isHex(s.lossColour) || isHex(s.evenColour);
  const actions = card.createDiv({ cls: 'tvj-ap-money-actions' });
  actions.createEl('button', { cls: `tvj-ap-pill${!hasCustom ? ' is-on' : ''}`, text: tx('Use Ink-Up default') }).addEventListener('click', () => this.set({ pair: 'auto', winColour: '', lossColour: '', evenColour: '' }));
  const row = card.createDiv({ cls: 'tvj-ap-card-headrow tvj-ap-match' });
  const words = row.createDiv();
  words.createDiv({ cls: 'tvj-ap-card-title', text: tx('Allow matching colours') });
  words.createDiv({ cls: 'tvj-ap-card-hint', text: tx('Give two of them the same colour, like loss and break-even.') });
  const t = row.createEl('button', { cls: `tvj-ap-toggle${s.matchColours ? ' is-on' : ''}`, attr: { role: 'switch', 'aria-checked': String(!!s.matchColours) } });
  t.createSpan({ cls: 'tvj-ap-toggle-knob' });
  t.addEventListener('click', () => this.set({ matchColours: !s.matchColours }));
};

/** the circuit breaker's limits, here beside the money settings */
LiquidStyleModal.prototype.apGuardrails = function apGuardrails(card) {
  const s = this.plugin.settings;
  s.breaker = { on: false, streak: 0, dailyLoss: 0, demo: false, ...(s.breaker || {}) };
  const r = s.breaker;
  const head = card.createDiv({ cls: 'tvj-ap-card-headrow' });
  const words = head.createDiv();
  words.createDiv({ cls: 'tvj-ap-card-title', text: tx('Guardrails') });
  words.createDiv({ cls: 'tvj-ap-card-hint', text: tx('A forced break after too many losses in a row or too much lost today.') });
  const t = head.createEl('button', { cls: `tvj-ap-toggle${r.on ? ' is-on' : ''}`, attr: { role: 'switch', 'aria-checked': String(!!r.on) } });
  t.createSpan({ cls: 'tvj-ap-toggle-knob' });
  t.addEventListener('click', async () => { r.on = !r.on; await this.plugin.saveData(s); this.keepScroll(() => this.render()); });
  const mode = this.guardMode || (r.dailyLoss && !r.streak ? 'loss' : 'streak');
  vkSwitch(card, [['streak', 'Losses in a row'], ['loss', 'Daily loss limit']].map(([id, label]) => [id, tx(label)]), mode, (id) => { this.guardMode = id; this.keepScroll(() => this.render()); }, { role: 'tablist', cls: 'tvj-ap-sub-seg', classic: 'tvj-ap-sub-seg' });
  const line = card.createDiv({ cls: 'tvj-ap-card-headrow' });
  line.createDiv({ cls: 'tvj-ap-card-hint', text: tx(mode === 'streak' ? 'Break after this many losses in a row (0 = off).' : 'Type your daily loss limit. It is saved as a minus.') });
  const field = line.createDiv({ cls: 'tvj-ap-amount' });
  field.createSpan({ text: mode === 'streak' ? '×' : '−$' });
  const input = field.createEl('input', { attr: { type: 'text', inputmode: 'decimal', value: String(mode === 'streak' ? r.streak || 0 : r.dailyLoss || 0) } });
  input.addEventListener('change', async () => {
    const v = Math.max(0, Math.abs(Number(String(input.value).replace(',', '.')) || 0));
    if (mode === 'streak') r.streak = Math.round(v); else r.dailyLoss = v;
    await this.plugin.saveData(s);
  });
  card.createEl('button', { cls: 'tvj-ap-pill', text: tx('More guardrail settings') }).addEventListener('click', () => new BreakerSettingsModal(this.app, this.plugin).open());
};

// ---------- Buttons ----------
const AP_BUTTONS = [['glass', 'Glass', 'Frosted glass pills (the default).'], ['solid', 'Solid', 'Flat, filled with the card colour.'], ['outline', 'Outline', 'Clear, with a thin line.']];
LiquidStyleModal.prototype.apButtons = function apButtons(card) {
  const s = this.plugin.settings, now = AP_BUTTONS.some(([k]) => k === s.buttonStyle) ? s.buttonStyle : 'glass';
  card.createDiv({ cls: 'tvj-ap-card-title', text: tx('Buttons') });
  card.createDiv({ cls: 'tvj-ap-card-hint', text: tx('How the buttons look on every screen.') });
  const grid = card.createDiv({ cls: 'tvj-ap-choices' });
  for (const [key, label, hint] of AP_BUTTONS) {
    const b = grid.createEl('button', { cls: `tvj-ap-choice tvj-ap-btnprev is-btn-${key}${now === key ? ' is-on' : ''}` });
    const text = b.createDiv();
    text.createDiv({ cls: 'tvj-ap-choice-name', text: tx(label) });
    text.createDiv({ cls: 'tvj-muted tvj-ap-choice-hint', text: tx(hint) });
    b.addEventListener('click', () => this.set({ buttonStyle: key }));
  }
};

// ---------- Cursor: a soft halo that follows the pointer ----------
const AP_CURSORS = [['system', 'System', 'The normal pointer.'], ['ring', 'Ring', 'A thin ring trails the pointer.'], ['dot', 'Dot', 'A small dot trails the pointer.'], ['glow', 'Glow', 'A soft glow follows the pointer.']];
LiquidStyleModal.prototype.apCursor = function apCursor(card) {
  const s = this.plugin.settings, now = AP_CURSORS.some(([k]) => k === s.cursorStyle) ? s.cursorStyle : 'system';
  card.createDiv({ cls: 'tvj-ap-card-title', text: tx('Cursor') });
  card.createDiv({ cls: 'tvj-ap-card-hint', text: tx('Something that follows your pointer on Vision screens. Off on phones and when your system asks for less motion.') });
  const grid = card.createDiv({ cls: 'tvj-ap-choices is-two' });
  for (const [key, label, hint] of AP_CURSORS) {
    const b = grid.createEl('button', { cls: `tvj-ap-choice${now === key ? ' is-on' : ''}` });
    const text = b.createDiv();
    text.createDiv({ cls: 'tvj-ap-choice-name', text: tx(label) });
    text.createDiv({ cls: 'tvj-muted tvj-ap-choice-hint', text: tx(hint) });
    b.addEventListener('click', () => this.set({ cursorStyle: key }));
  }
};

let AP_CURSOR = null;
/** Starts, changes or stops the pointer halo. */
function syncCursor(settings, plugin) {
  const want = ['ring', 'dot', 'glow'].includes(settings.cursorStyle) && lookOf(settings) === 'liquid'
    && !document.body.classList.contains('is-mobile') && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  if (!want) { stopCursor(); return; }
  if (!AP_CURSOR) {
    const el = document.body.createDiv({ cls: 'tvj-cursor' });
    const state = { el, x: -100, y: -100, tx: -100, ty: -100, frame: 0 };
    const move = (e) => { state.tx = e.clientX; state.ty = e.clientY; if (!state.frame) state.frame = requestAnimationFrame(tick); };
    const tick = () => {
      state.x += (state.tx - state.x) * 0.22; state.y += (state.ty - state.y) * 0.22;
      el.style.transform = `translate3d(${state.x}px, ${state.y}px, 0)`;
      state.frame = Math.abs(state.tx - state.x) + Math.abs(state.ty - state.y) > 0.5 ? requestAnimationFrame(tick) : 0;
    };
    const over = (e) => el.toggleClass('is-hot', !!(e.target && e.target.closest && e.target.closest('button, a, [role="button"], select, input')));
    document.addEventListener('mousemove', move, { passive: true });
    document.addEventListener('mouseover', over, { passive: true });
    state.off = () => { document.removeEventListener('mousemove', move); document.removeEventListener('mouseover', over); if (state.frame) cancelAnimationFrame(state.frame); el.remove(); };
    AP_CURSOR = state;
    if (plugin && plugin.register) plugin.register(() => stopCursor());
  }
  AP_CURSOR.el.setAttribute('data-style', settings.cursorStyle);
}
function stopCursor() { if (AP_CURSOR) { AP_CURSOR.off(); AP_CURSOR = null; } }
