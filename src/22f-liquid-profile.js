// ---------- Liquid: your profile (the lobby, where the picture and name were set, is not in this look) ----------
// A round avatar at the end of the header bar opens this: change or remove your picture, edit your name and your line.

/** what the share card can show, and what it shows until you change it */
const PROFILE_SHOW_KEYS = [['pnl', 'P&L'], ['payouts', 'Total payouts'], ['winRate', 'Win rate'], ['profitFactor', 'Profit factor'], ['trades', 'Trades'], ['avgR', 'Avg R'], ['drawdown', 'Max drawdown'], ['funded', 'Funded accounts']];
const PROFILE_SHOW_DEFAULTS = { pnl: true, payouts: true, winRate: true, profitFactor: true, trades: true, avgR: true, drawdown: true, funded: false };
const PROFILE_SOCIALS = [['instagram', 'Instagram'], ['x', 'X'], ['tiktok', 'TikTok'], ['youtube', 'YouTube'], ['discord', 'Discord'], ['tradingview', 'TradingView']];

class ProfileModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  onOpen() {
    this.modalEl.addClass('tvj-profile-modal');
    this.render();
  }

  render() {
    const { contentEl } = this;
    const plugin = this.plugin, settings = plugin.settings;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Profile', undefined, 'first');
    const file = plugin.avatarFile();
    const top = contentEl.createDiv({ cls: 'tvj-profile-top' });
    const pick = top.createEl('input', { attr: { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', hidden: 'true' } });
    pick.addEventListener('change', async () => { if (pick.files && pick.files[0]) { await plugin.setAvatar(pick.files[0]); this.render(); } });
    const avatar = top.createEl('button', { cls: 'tvj-profile-avatar', attr: { 'aria-label': tx(file ? 'Change profile picture' : 'Upload a profile picture') } });
    if (file) avatar.createEl('img', { attr: { src: this.app.vault.getResourcePath(file), alt: '' } });
    else avatar.createSpan({ text: String(settings.profileName || 'T').trim().slice(0, 1).toUpperCase() });
    avatar.createSpan({ cls: 'tvj-profile-avatar-edit' }).appendChild(createSvgIcon('camera'));
    avatar.addEventListener('click', () => pick.click());
    const buttons = top.createDiv({ cls: 'tvj-options' });
    buttons.createEl('button', { text: tx(file ? 'Change picture' : 'Upload a picture') }).addEventListener('click', () => pick.click());
    buttons.createEl('button', { text: tx('Share profile') }).addEventListener('click', () => { this.close(); new ShareStatsModal(plugin.app, plugin).open(); });
    if (file) buttons.createEl('button', { text: tx('Remove picture') }).addEventListener('click', async () => { await plugin.setAvatar(null); this.render(); });

    const field = (label, key, placeholder, fallback) => {
      const row = contentEl.createDiv({ cls: 'tvj-profile-row' });
      row.createSpan({ cls: 'tvj-period-row-label', text: tx(label) });
      const input = row.createEl('input', { type: 'text', cls: 'tvj-lq-plan-input', attr: { placeholder: tx(placeholder), maxlength: String(key === 'profileTag' ? 60 : 40) } });
      input.value = settings[key] && settings[key] !== fallback ? settings[key] : '';
      const save = async () => { settings[key] = input.value.trim() || fallback; await plugin.saveData(settings); plugin.refreshViews(); };
      input.addEventListener('change', save);
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') input.blur(); });
    };
    field('Name', 'profileName', 'Your name', 'Trader');
    field('Your line', 'profileTag', 'A line under your name', '');
    // a bio of up to 280 characters, with a counter
    const bioRow = contentEl.createDiv({ cls: 'tvj-profile-bio' });
    const bioHead = bioRow.createDiv({ cls: 'tvj-profile-bio-head' });
    bioHead.createSpan({ cls: 'tvj-period-row-label', text: tx('Bio') });
    const count = bioHead.createSpan({ cls: 'tvj-muted', text: `${String(settings.profileBio || '').length}/280` });
    const bio = bioRow.createEl('textarea', { cls: 'tvj-lq-plan-input', attr: { rows: '3', maxlength: '280', placeholder: tx('A few words about you') } });
    bio.value = settings.profileBio || '';
    bio.addEventListener('input', () => { count.setText(`${bio.value.length}/280`); });
    bio.addEventListener('change', async () => { settings.profileBio = bio.value.trim(); await plugin.saveData(settings); });
    // the numbers on your share card
    contentEl.createDiv({ cls: 'tvj-period-row-label tvj-profile-sub', text: tx('Numbers on your card') });
    contentEl.createDiv({ cls: 'tvj-muted tvj-profile-note', text: tx('Pick what your share card shows.') });
    const shown = () => ({ ...PROFILE_SHOW_DEFAULTS, ...(settings.profileShow || {}) });
    for (const [key, label] of PROFILE_SHOW_KEYS) {
      new Setting(contentEl).setName(tx(label)).addToggle((t) => t.setValue(!!shown()[key]).onChange(async (v) => { settings.profileShow = { ...shown(), [key]: v }; await plugin.saveData(settings); }));
    }
    // socials: shown as small pills on the card
    contentEl.createDiv({ cls: 'tvj-period-row-label tvj-profile-sub', text: tx('Socials') });
    contentEl.createDiv({ cls: 'tvj-muted tvj-profile-note', text: tx('Your username or the full address.') });
    const socials = contentEl.createDiv({ cls: 'tvj-profile-socials' });
    for (const [key, label] of PROFILE_SOCIALS) {
      const input = socials.createEl('input', { type: 'text', cls: 'tvj-lq-plan-input', attr: { placeholder: label, maxlength: '80', 'aria-label': label } });
      input.value = (settings.profileSocials || {})[key] || '';
      input.addEventListener('change', async () => { settings.profileSocials = { ...(settings.profileSocials || {}), [key]: input.value.trim() }; await plugin.saveData(settings); });
    }
    contentEl.createDiv({ cls: 'tvj-muted tvj-profile-note', text: tx('Shown on your share cards.') });
    const foot = contentEl.createDiv({ cls: 'tvj-options' });
    foot.createEl('button', { text: tx('Done'), cls: 'mod-cta' }).addEventListener('click', () => this.close());
  }

  onClose() {
    this.contentEl.empty();
  }
}

/** The round avatar for the Liquid header bar: your picture, or your initial. */
function liquidAvatarButton(plugin, parent) {
  const file = plugin.avatarFile();
  const b = parent.createEl('button', { cls: `tvj-nav-avatar${file ? ' has-photo' : ''}`, attr: { 'aria-label': tx('Profile'), title: tx('Profile') } });
  if (file) b.createEl('img', { attr: { src: plugin.app.vault.getResourcePath(file), alt: '' } });
  else b.createSpan({ text: String(plugin.settings.profileName || 'T').trim().slice(0, 1).toUpperCase() });
  b.addEventListener('click', () => new ProfileModal(plugin.app, plugin).open());
  return b;
}

/** A small Obsidian icon as an element (the icon name as setIcon knows it). */
function createSvgIcon(name) {
  const span = document.createElement('span');
  setIcon(span, name);
  return span;
}
