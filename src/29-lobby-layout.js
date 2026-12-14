// ---------- the lobby's layout: its sections in your order, each shown or hidden ----------

/** The lobby's sections, top to bottom as they come: [key, label]. */
const LOBBY_SECTIONS = [
  ['welcome', 'Welcome message'], ['profile', 'Trader profile'], ['calendar', 'Economic calendar'], ['music', 'Music card'],
  ['cards', 'Flex and gym cards'], ['ranks', 'Ranks'], ['career', 'Career stats'], ['activity', 'Activity'],
  ['streaks', 'Streaks'], ['points', 'Rank points and badges'],
];
/** Sections with a switch of their own from before (Settings), kept in step with the layout window. */
const LOBBY_OWN_SWITCH = { welcome: 'lobbyWelcomeHidden', calendar: 'lobbyCalendarHidden', music: 'lobbyMusicHidden' };
/** A layout in your order: the known keys you placed, then any one not placed yet, right after the one before it. */
function layoutOrder(sections, saved) {
  const keys = sections.map(([k]) => k);
  const out = [...new Set((Array.isArray(saved) ? saved : []).filter((k) => keys.includes(k)))];
  keys.forEach((k, i) => {
    if (out.includes(k)) return;
    const before = keys.slice(0, i).reverse().find((x) => out.includes(x));
    out.splice(before ? out.indexOf(before) + 1 : 0, 0, k);
  });
  return out;
}
/** Which screen a layout is for: 'phone' on a phone or a narrow window, else 'desktop'. Each keeps its own order,
 *  hidden sections and sizes, so the same lobby can be arranged one way on the phone and another on the computer. */
const screenKind = () => {
  try {
    if (document.body.classList.contains('is-phone')) return 'phone';
  } catch (e) { /* no page to ask */ }
  return typeof window !== 'undefined' && window.innerWidth && window.innerWidth < 700 ? 'phone' : 'desktop';
};
/** The setting a layout part is kept in for a screen: the phone's has "Phone" on the end (and starts as a copy of
 *  the computer's until it is changed). */
const layoutSetting = (base, screen) => (screen === 'phone' ? `${base}Phone` : base);
const layoutValue = (settings, base, screen) => (screen === 'phone' && settings[`${base}Phone`] !== undefined ? settings[`${base}Phone`] : settings[base]);
/** Your lobby order (settings.lobbyOrder, or lobbyOrderPhone on a phone). */
const lobbyOrder = (saved) => layoutOrder(LOBBY_SECTIONS, saved);
/** Whether a lobby section is hidden: its own switch, or settings.lobbyHidden; a phone with a layout of its own
 *  keeps every hidden section in lobbyHiddenPhone. */
const lobbyHidden = (settings, key, screen = 'desktop') => {
  if (screen === 'phone' && settings.lobbyHiddenPhone !== undefined) return settings.lobbyHiddenPhone.includes(key);
  return LOBBY_OWN_SWITCH[key] ? !!settings[LOBBY_OWN_SWITCH[key]] : (settings.lobbyHidden || []).includes(key);
};
/** A section's width in the lobby: 'half' sits beside the next half one, 'full' takes the row (the default). */
const lobbySize = (settings, key, screen = 'desktop') => ((layoutValue(settings, 'lobbySizes', screen) || {})[key] === 'half' ? 'half' : 'full');

/** What a Customize window lays out: its sections, where your order and hidden ones are kept, and the old switches. */
const LOBBY_LAYOUT = { title: 'Customize lobby', intro: 'Move the lobby\'s sections up or down, and switch off the ones you don\'t need.', sections: LOBBY_SECTIONS, order: 'lobbyOrder', hidden: 'lobbyHidden', sizes: 'lobbySizes', own: LOBBY_OWN_SWITCH };

/** Customize: every section with ↑ / ↓ to move it and a switch to show it; Reset puts them back. */
class CustomizeModal extends ThemedModal {
  constructor(app, plugin, layout) {
    super(app);
    this.plugin = plugin;
    this.layout = layout;
  }
  onOpen() { this.render(); }
  async save() {
    await this.plugin.saveData(this.plugin.settings);
    this.plugin.refreshViews();
    rerender(this); // eases the dialog to its new order, where you were
  }
  render() {
    const { contentEl } = this;
    const L = this.layout;
    contentEl.empty();
    const s = this.plugin.settings;
    // the layout of one screen at a time: the phone's and the computer's are kept apart (the one in use first)
    if (!this.screen) this.screen = screenKind();
    const phone = this.screen === 'phone';
    const own = phone ? {} : (L.own || {}); // a phone layout keeps all its hidden sections in one list
    const key = (base) => layoutSetting(base, this.screen);
    // a phone layout starts as a copy of the computer's, the first time it is changed
    const ensure = () => {
      if (!phone) return;
      if (s[key(L.order)] === undefined) s[key(L.order)] = layoutOrder(L.sections, s[L.order]);
      if (s[key(L.hidden)] === undefined) s[key(L.hidden)] = L.sections.map(([k]) => k).filter((k) => ((L.own || {})[k] ? !!s[(L.own || {})[k]] : (s[L.hidden] || []).includes(k)));
      if (L.sizes && s[key(L.sizes)] === undefined) s[key(L.sizes)] = { ...(s[L.sizes] || {}) };
    };
    const hiddenList = () => layoutValue(s, L.hidden, this.screen) || [];
    const isHidden = (k) => (own[k] ? !!s[own[k]] : hiddenList().includes(k));
    const title = accentTitle(contentEl, 'h2', L.title, undefined, 'last');
    const screens = contentEl.createDiv({ cls: 'tvj-seg tvj-layout-screens', attr: { role: 'group', 'aria-label': tx('Screen') } });
    for (const [k, text] of [['desktop', 'Computer'], ['phone', 'Phone']]) {
      screens.createEl('button', { text: `${tx(text)}${k === screenKind() ? ` · ${tx('this one')}` : ''}`, cls: this.screen === k ? 'is-on' : '' }).addEventListener('click', () => { if (this.screen === k) return; this.screen = k; rerender(this); });
    }
    const order = layoutOrder(L.sections, layoutValue(s, L.order, this.screen));
    const label = Object.fromEntries(L.sections);
    const list = contentEl.createDiv({ cls: 'tvj-lobby-layout' });
    order.forEach((key, i) => {
      const hidden = isHidden(key);
      const row = list.createDiv({ cls: `tvj-lobby-layout-row${hidden ? ' is-off' : ''}`, attr: { draggable: 'true' } });
      const move = (to) => { ensure(); const next = [...order]; next.splice(i, 1); next.splice(to, 0, key); s[layoutSetting(L.order, this.screen)] = next; this.save(); };
      // drag a row by its grip (or anywhere on it) to a new place; the row under the pointer shows where it lands
      setIcon(row.createSpan({ cls: 'tvj-layout-grip', attr: { 'aria-hidden': 'true' } }), 'grip-vertical');
      row.addEventListener('dragstart', (e) => { this.dragging = i; row.addClass('is-dragging'); if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', key); } });
      row.addEventListener('dragend', () => { row.removeClass('is-dragging'); for (const r of list.children) r.removeClass('is-drop-before', 'is-drop-after'); });
      row.addEventListener('dragover', (e) => {
        if (this.dragging === undefined || this.dragging === i) return;
        e.preventDefault();
        const below = this.dragging < i;
        for (const r of list.children) r.removeClass('is-drop-before', 'is-drop-after');
        row.addClass(below ? 'is-drop-after' : 'is-drop-before');
      });
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = this.dragging;
        this.dragging = undefined;
        if (from === undefined || from === i) return;
        ensure();
        const next = [...order];
        const [moved] = next.splice(from, 1);
        next.splice(i, 0, moved);
        s[layoutSetting(L.order, this.screen)] = next;
        this.save();
      });
      const up = row.createEl('button', { cls: 'tvj-lobby-layout-move', text: '↑', attr: { 'aria-label': `${tx('Move up')}: ${tx(label[key])}` } });
      up.disabled = i === 0;
      up.addEventListener('click', () => move(i - 1));
      const down = row.createEl('button', { cls: 'tvj-lobby-layout-move', text: '↓', attr: { 'aria-label': `${tx('Move down')}: ${tx(label[key])}` } });
      down.disabled = i === order.length - 1;
      down.addEventListener('click', () => move(i + 1));
      row.createSpan({ cls: 'tvj-lobby-layout-name', text: label[key] });
      // its width: half sits beside the next half one
      if (L.sizes) {
        const size = (layoutValue(s, L.sizes, this.screen) || {})[key] === 'half' ? 'half' : 'full';
        const sizes = row.createDiv({ cls: 'tvj-seg tvj-layout-size', attr: { role: 'group', 'aria-label': `${tx('Width')}: ${tx(label[key])}` } });
        for (const [v, text] of [['half', 'Half'], ['full', 'Full']]) {
          sizes.createEl('button', { text: tx(text), cls: size === v ? 'is-on' : '' }).addEventListener('click', () => {
            if (size === v) return;
            ensure();
            const k = layoutSetting(L.sizes, this.screen);
            s[k] = { ...(s[k] || {}), [key]: v };
            if (v === 'full') delete s[k][key];
            this.save();
          });
        }
      }
      const box = row.createEl('input', { type: 'checkbox', attr: { 'aria-label': `${tx('Show')}: ${tx(label[key])}` } });
      box.checked = !hidden;
      box.addEventListener('change', () => {
        ensure();
        const k = layoutSetting(L.hidden, this.screen);
        if (own[key]) s[own[key]] = !box.checked;
        else s[k] = box.checked ? (s[k] || []).filter((x) => x !== key) : [...new Set([...(s[k] || []), key])];
        this.save();
      });
    });
    const foot = contentEl.createDiv({ cls: 'tvj-options tvj-lobby-layout-foot' });
    foot.createEl('button', { text: 'Reset' }).addEventListener('click', () => {
      // this screen's layout only: a phone goes back to following the computer's
      for (const base of [L.order, L.hidden, L.sizes].filter(Boolean)) delete s[layoutSetting(base, this.screen)];
      for (const flag of Object.values(own)) delete s[flag];
      this.save();
    });
    foot.createEl('button', { text: 'Done', cls: 'mod-cta' }).addEventListener('click', () => this.close());
  }
  onClose() { this.contentEl.empty(); }
}

/** Customize lobby. */
class LobbyLayoutModal extends CustomizeModal {
  constructor(app, plugin) { super(app, plugin, LOBBY_LAYOUT); }
}
