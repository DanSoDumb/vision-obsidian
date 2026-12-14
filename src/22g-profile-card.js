// ---------- Liquid: your profile as a share card (LiquidJournal's "Share profile") ----------
// Your picture, @name and your line on a glass card over a dark liquid background, with a "Journal with me on Vision" pill.
// Copy it or save it to the vault. Opens from the Profile dialog and from the command "Share profile card".

/** a social handle as it is shown: "@name" for a username, or the address without its https:// */
function socialText(v) {
  const t = String(v || '').trim().replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
  return /[./]/.test(t) ? t : `@${t.replace(/^@/, '')}`;
}

/** draws the card on `canvas` at `scale` times 1080 × 1350: who you are, a bio, the P&L big, your numbers in tiles and your socials */
function drawStatsCard(canvas, data, scale = 1) {
  const W = 1080 * scale, H = 1350 * scale, k = scale, F = data.font;
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  g.fillStyle = '#0a0a0c'; g.fillRect(0, 0, W, H);
  const bloom = g.createRadialGradient(W * 0.15, H * 0.05, 0, W * 0.15, H * 0.05, W * 0.95);
  bloom.addColorStop(0, 'rgba(196, 199, 204, 0.16)'); bloom.addColorStop(1, 'rgba(196, 199, 204, 0)');
  g.fillStyle = bloom; g.fillRect(0, 0, W, H);
  const rr = (x, y, w, h, rad) => { g.beginPath(); g.moveTo(x + rad, y); g.arcTo(x + w, y, x + w, y + h, rad); g.arcTo(x + w, y + h, x, y + h, rad); g.arcTo(x, y + h, x, y, rad); g.arcTo(x, y, x + w, y, rad); g.closePath(); };
  const glass = (x, y, w, h, rad, alpha) => {
    rr(x, y, w, h, rad);
    const f = g.createLinearGradient(x, y, x + w, y + h);
    f.addColorStop(0, `rgba(58, 61, 67, ${alpha})`); f.addColorStop(1, `rgba(28, 29, 33, ${alpha})`);
    g.fillStyle = f; g.fill(); g.lineWidth = 2 * k; g.strokeStyle = 'rgba(255, 255, 255, 0.12)'; g.stroke();
  };
  const M = 72 * k, inner = W - 2 * M;
  const spaced = (text, x, y, px) => { if ('letterSpacing' in g) g.letterSpacing = `${px}px`; g.fillText(text, x, y); if ('letterSpacing' in g) g.letterSpacing = '0px'; };

  // you: the picture, @name and your line
  const ar = 54 * k, ax = M + ar, ay = M + ar;
  g.save(); g.beginPath(); g.arc(ax, ay, ar, 0, Math.PI * 2); g.clip();
  if (data.avatar) g.drawImage(data.avatar, ax - ar, ay - ar, ar * 2, ar * 2);
  else { g.fillStyle = '#e9eaed'; g.fillRect(ax - ar, ay - ar, ar * 2, ar * 2); g.fillStyle = '#111'; g.font = `700 ${56 * k}px ${F}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(data.name || 'T').slice(0, 1).toUpperCase(), ax, ay + 3 * k); }
  g.restore();
  g.lineWidth = 3 * k; g.strokeStyle = 'rgba(255, 255, 255, 0.7)'; g.beginPath(); g.arc(ax, ay, ar, 0, Math.PI * 2); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#f5f5f7';
  const tx0 = ax + ar + 28 * k, tmax = W - M - tx0;
  g.font = `800 ${48 * k}px ${F}`; g.fillText(`@${data.name}`, tx0, ay + (data.tag ? -2 : 16) * k, tmax);
  if (data.tag) { g.fillStyle = 'rgba(245, 245, 247, 0.6)'; g.font = `500 ${28 * k}px ${F}`; g.fillText(data.tag, tx0, ay + 38 * k, tmax); }
  let y = M + ar * 2 + 36 * k;

  // the bio, wrapped to three lines
  if (data.bio) {
    g.fillStyle = 'rgba(245, 245, 247, 0.72)'; g.font = `500 ${29 * k}px ${F}`;
    const words = data.bio.split(/\s+/), lines = []; let line = '';
    for (const w of words) { const t = line ? `${line} ${w}` : w; if (g.measureText(t).width > inner && line) { lines.push(line); line = w; } else line = t; }
    if (line) lines.push(line);
    lines.slice(0, 3).forEach((l, i, a2) => g.fillText(i === 2 && lines.length > 3 ? `${l}…` : l, M, y + 30 * k + i * 40 * k, inner));
    y += 40 * k * Math.min(3, lines.length) + 24 * k;
  }

  // the footer and the socials take their room first, so the numbers fill what is left
  const footH = 120 * k, socialH = data.socials.length ? 84 * k : 0;
  let bottom = H - footH - socialH;
  const showNet = !!data.netText;
  if (showNet) {
    const big = y + 96 * k;
    g.textAlign = 'center'; g.fillStyle = 'rgba(245, 245, 247, 0.55)'; g.font = `600 ${30 * k}px ${F}`;
    spaced(data.label, W / 2, big - 40 * k, 6 * k);
    const colour = data.net >= 0 ? data.up : data.down;
    g.save(); g.shadowColor = colour; g.shadowBlur = 50 * k; g.fillStyle = colour;
    let size = 190 * k; g.font = `800 ${size}px ${F}`;
    while (g.measureText(data.netText).width > inner && size > 60 * k) { size -= 6 * k; g.font = `800 ${size}px ${F}`; }
    g.fillText(data.netText, W / 2, big + 150 * k);
    g.restore();
    y = big + 150 * k + 70 * k;
  }

  // the numbers, two across, as tall as the room allows
  const n = data.tiles.length;
  if (n) {
    const rows = Math.ceil(n / 2), gap = 22 * k, tw = (W - 2 * M - gap) / 2;
    const th = Math.max(90 * k, Math.min(172 * k, (bottom - y - (rows - 1) * gap) / rows)), small = th < 150 * k;
    data.tiles.forEach(([label, value, tone], i) => {
      const x = M + (i % 2) * (tw + gap), ty = y + Math.floor(i / 2) * (th + gap);
      glass(x, ty, tw, th, 36 * k, 0.78);
      g.textAlign = 'left'; g.fillStyle = 'rgba(245, 245, 247, 0.55)'; g.font = `600 ${(small ? 20 : 26) * k}px ${F}`;
      spaced(label, x + 32 * k, ty + (small ? 36 : 56) * k, 3 * k);
      g.fillStyle = tone === 'up' ? data.up : tone === 'down' ? 'rgba(245, 245, 247, 0.72)' : '#f5f5f7'; g.font = `800 ${(small ? 48 : 68) * k}px ${F}`;
      g.fillText(value, x + 32 * k, ty + th - (small ? 20 : 38) * k, tw - 64 * k);
    });
    y += rows * th + (rows - 1) * gap + 28 * k;
  }

  // the socials, as small pills in a row
  if (data.socials.length) {
    g.font = `600 ${24 * k}px ${F}`; g.textAlign = 'left'; g.textBaseline = 'middle';
    const pills = data.socials.slice(0, 6).map(([label, value]) => ({ label, value: socialText(value) }));
    let px = M, py = Math.max(y, H - footH - socialH + 8 * k);
    for (const p of pills) {
      const w = g.measureText(p.label).width + g.measureText(p.value).width + 62 * k;
      if (px + w > W - M) { px = M; py += 62 * k; }
      glass(px, py, w, 50 * k, 25 * k, 0.7);
      g.fillStyle = 'rgba(245, 245, 247, 0.55)'; g.fillText(p.label, px + 22 * k, py + 26 * k);
      g.fillStyle = '#f5f5f7'; g.fillText(p.value, px + 22 * k + g.measureText(p.label).width + 14 * k, py + 26 * k);
      px += w + 14 * k;
    }
  }

  // the mark and the name of the app
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = `600 ${32 * k}px ${F}`;
  const tw2 = g.measureText(data.cta).width, mk = 2.1 * k, gapM = 18 * k, total = 26 * mk + gapM + tw2, sx = (W - total) / 2, by = H - 62 * k;
  // the mark: the big drop and the small one joined by a neck, drawn in one solid colour so nothing shows through where they meet
  g.fillStyle = '#d6d7db';
  const at = (cx, cy) => [sx + (cx - 3) * mk, by - 24 * k + (cy - 28.5) * mk + 26 * mk * 0.9];
  const drop = (c1, r1, c2, r2) => {
    for (let i = 0; i <= 24; i++) {
      const t = i / 24, [x, y] = at(c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t);
      const r = (r1 + (r2 - r1) * t) * (1 - 0.34 * Math.sin(Math.PI * t) * 0.5) * mk;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
  };
  drop([12.5, 19], 9.5, [19.5, 12.5], 3.6);
  drop([19.5, 12.5], 3.6, [24, 7.5], 5);
  g.fillStyle = 'rgba(245, 245, 247, 0.6)'; g.fillText(data.cta, sx + 26 * mk + gapM, by);
}

class ShareStatsModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
  }

  async onOpen() {
    this.modalEl.addClass('tvj-profile-card-modal', 'tvj-flex-modal');
    this.moving = new MovingCard(this.plugin);
    this.render();
  }

  render() {
    const { contentEl } = this;
    contentEl.empty();
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    const plugin = this.plugin, s = plugin.settings;
    accentTitle(contentEl, 'h2', 'Share profile', undefined, 'first');
    const name = String(s.profileName || 'Trader').trim() || 'Trader';
    const css = window.getComputedStyle(document.body);
    const everyTrade = plugin.getTrades().map((x) => x.trade).filter(isCounted);
    this.period = this.period || 'all';
    const on = { ...PROFILE_SHOW_DEFAULTS, ...(s.profileShow || {}) };
    const funded = Object.entries(s.accountInfo || {}).filter(([, v]) => v && v.kind === 'funded' && !v.blown).length;
    const baseData = {
      name, tag: String(s.profileTag || '').trim(), cta: tx('Vision'), avatar: null,
      font: css.getPropertyValue('--tvj-font') || 'system-ui, sans-serif',
      up: (css.getPropertyValue('--tvj-up') || '#3ddc84').trim() || '#3ddc84', down: (css.getPropertyValue('--tvj-down') || '#f0616d').trim() || '#f0616d',
      bio: String(s.profileBio || '').trim(),
      socials: PROFILE_SOCIALS.filter(([key]) => String((s.profileSocials || {})[key] || '').trim()).map(([key, label]) => [label, s.profileSocials[key]]),
    };
    const buildProfile = () => {
      const period = this.period;
      const now = new Date(), bounds = period === 'all' ? null : periodBounds(this.period, everyTrade, now);
      const trades = filterPeriod(everyTrade, period, now);
      const st = computeStats(trades);
      const paid = sum((s.payouts || []).filter((x) => !bounds || (String(x.date || '') >= bounds.from && String(x.date || '') <= bounds.to)).map(payoutReceived));
      const rs = trades.map(rMultiple).filter((r) => r !== null && Number.isFinite(r));
      return { ...baseData, period, trades, bounds, st, paid, funded, on, totalR: rs.length ? sum(rs) : null, rules: rulesKeptStats(trades), useR: !!s.hideMoney };
    };
    const data = buildProfile();
    let periodTabs = null;
    periodTabs = vkSwitch(contentEl, ['all', 'week', 'lastWeek', 'month', 'lastMonth', 'year'].map((key) => [key, tx(PERIODS[key])]), this.period, (key) => {
      if (key === this.period) return;
      this.period = key;
      if (this.vcLive) {
        this.vcProfileState = buildProfile();
        if (periodTabs && periodTabs.vkSet) periodTabs.vkSet(key);
        this.vcLive.draw();
        return;
      }
      rerender(this);
    }, { role: 'tablist', classic: 'tvj-profile-card-periods', cls: 'vk-profile-periods' });
    // Vision: the hero card in the shared card dialog (Classic keeps the older card below)
    if (isLiquid()) {
      this.vcProfileState = data;
      this.renderVisionProfile(contentEl, data);
      return;
    }
    data.label = (this.period === 'all' ? tx('TOTAL P&L') : `${tx('P&L')} · ${tx(PERIODS[this.period])}`).toUpperCase();
    data.net = st.net; data.netText = on.pnl ? `${st.net < 0 ? '−' : '+'}${money(Math.abs(st.net))}` : '';
    data.tiles = [
      on.payouts && [tx('TOTAL PAYOUTS'), money(paid), paid > 0 ? 'up' : ''],
      on.winRate && [tx('WIN RATE'), `${Math.round(st.winRate)}%`, ''],
      on.profitFactor && [tx('PROFIT FACTOR'), st.profitFactor === null ? '—' : st.profitFactor.toFixed(2), ''],
      on.trades && [tx('TRADES'), String(st.trades), ''],
      on.avgR && [tx('AVG R'), st.avgR === null ? '—' : `${st.avgR >= 0 ? '+' : ''}${st.avgR.toFixed(2)}R`, ''],
      on.drawdown && [tx('MAX DRAWDOWN'), money(st.maxDrawdown), st.maxDrawdown > 0 ? 'down' : ''],
      on.funded && [tx('FUNDED ACCOUNTS'), String(funded), ''],
    ].filter(Boolean);
    const canvas = contentEl.createEl('canvas', { cls: 'tvj-profile-card-canvas' });
    const paint = () => drawStatsCard(canvas, data, 1);
    paint();
    plugin.avatarImage().then((img) => { data.avatar = img || null; paint(); });
    const actions = contentEl.createDiv({ cls: 'tvj-options' });
    const sharp = () => { const sheet = document.createElement('canvas'); drawStatsCard(sheet, data, 2); return sheet; };
    actions.createEl('button', { text: tx('Copy image'), cls: 'mod-cta' }).addEventListener('click', () => copyCanvas(sharp(), 'Profile card copied to the clipboard.'));
    actions.createEl('button', { text: tx('Save to vault') }).addEventListener('click', async () => {
      const blob = await pngOf(sharp());
      const file = await plugin.saveFlexCard(blob, 'Profile');
      if (file) notify(`Saved: ${file.path}`);
    });
  }

  onClose() {
    if (this.stopCount) this.stopCount();
    if (this.moving) this.moving.stop();
    this.contentEl.empty();
  }
}
