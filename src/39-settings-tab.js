class JournalSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }
  display() {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass('tvj-settings'); // its dropdowns open as sheets too
    // Obsidian can open Settings in a window of its own, whose <body> has none of the journal's look (the attributes
    // and colour variables the main window's body carries): copy them over so the tab is drawn in the same look
    const own = containerEl.ownerDocument && containerEl.ownerDocument.body, main = document.body;
    if (own && main && own !== main) {
      for (const at of [...main.attributes]) if (at.name.startsWith('data-tvj-')) own.setAttribute(at.name, at.value);
      for (const c of [...main.classList]) if (c.startsWith('tvj-')) own.classList.add(c);
      for (let i = 0; i < main.style.length; i++) {
        const k = main.style[i];
        if (k.startsWith('--tvj-') || k.startsWith('--n-')) own.style.setProperty(k, main.style.getPropertyValue(k));
      }
    }
    new Setting(containerEl).setName('Language').setDesc("Language of the plugin's screens.").addDropdown((d) => {
      d.addOption('auto', 'Auto (Obsidian language)').addOption('en', 'English').addOption('vi', 'Tiếng Việt');
      d.setValue(this.plugin.settings.language).onChange(async (v) => {
        this.plugin.settings.language = v;
        await this.plugin.saveData(this.plugin.settings);
        this.plugin.applyLanguage();
        this.plugin.refreshViews();
        this.display();
      });
    });
    new Setting(containerEl).setName('Welcome guide').setDesc('Setup and feature tour: navigation, trades, reviews, accounts, cards, training and files.')
      .addButton((b) => b.setButtonText('Show').onClick(() => (BUILD_LOOK === 'liquid' || isLiquid() ? new VisionSetup(this.plugin) : new WelcomeGuideModal(this.app, this.plugin)).open()))
      .addButton((b) => { b.setButtonText('Take the tour').setCta().onClick(() => this.plugin.startTour()); if (BUILD_LOOK === 'liquid' || isLiquid()) b.buttonEl.style.display = 'none'; });
    new Setting(containerEl).setName('Theme and colours').setDesc('The journal\'s theme, win and loss colours, accent, background picture or video, and the Monkeytype themes.')
      .addButton((b) => b.setButtonText('Open').setCta().onClick(() => this.plugin.openStyle()));
    new Setting(containerEl).setName('Motion')
      .setDesc('Light motion keeps the look and drops what costs the most to draw: the frosted blur, the fades between screens, the cards rising in, the card tilt and the effects that never stop; the music glow is drawn half as often. Reduced motion stops animations, transitions and smooth scrolling throughout the journal. Auto picks light motion on a phone or tablet, and on a computer with 4 cores or fewer, or 4 GB of memory or less.')
      .addDropdown((d) => {
        d.addOption('auto', slowComputer() ? (onPhone() ? 'Auto (light motion on this device)' : 'Auto (light motion on this computer)') : 'Auto (full motion on this computer)').addOption('full', 'Full motion').addOption('light', 'Light motion').addOption('reduced', 'Reduced motion');
        d.setValue(['full', 'light', 'reduced'].includes(this.plugin.settings.motion) ? this.plugin.settings.motion : 'auto').onChange(async (v) => {
          this.plugin.settings.motion = v;
          await this.plugin.saveData(this.plugin.settings);
          this.plugin.applyStyle();
        });
      });
    if (BUILD_LOOK === 'liquid' || isLiquid()) new Setting(containerEl).setName('Full screen with edge reveal')
      .setDesc("Obsidian's ribbon, side panels and top bars hide on Vision screens and slide in when the pointer touches their edge.")
      .addToggle((t) => t.setValue(this.plugin.settings.edgeHide !== false).onChange(() => this.plugin.toggleEdgeHide()));
    if (BUILD_LOOK === 'liquid' || isLiquid()) new Setting(containerEl).setName('Mood canvas')
      .setDesc('The colour behind the glass follows your day: cool before the session, warm while it is live, muted after a losing day, green-grey after a good one.')
      .addToggle((t) => t.setValue(this.plugin.settings.visionMood === true).onChange(async (v) => {
        this.plugin.settings.visionMood = v;
        await this.plugin.saveData(this.plugin.settings);
        visionMood(this.plugin, isLiquid());
      }));
    if (BUILD_LOOK === 'liquid' || isLiquid()) new Setting(containerEl).setName('Time-of-day skin')
      .setDesc('The colour behind the glass follows the New York clock: light and cool before the session, dark and quiet while it is live, warm once it has ended. It wins over the mood canvas.')
      .addToggle((t) => t.setValue(this.plugin.settings.visionClock === true).onChange(async (v) => {
        this.plugin.settings.visionClock = v;
        await this.plugin.saveData(this.plugin.settings);
        visionClock(this.plugin, isLiquid());
      }));
    new Setting(containerEl).setName('GIF length')
      .setDesc('How long Export GIF runs on the cards. A longer GIF is made a little smaller so it stays about 10 MB, small enough to post on Discord.')
      .addDropdown((d) => {
        for (const n of CLIP_LENGTHS) d.addOption(String(n), LANG === 'vi' ? `${n} giây` : `${n} seconds`);
        d.setValue(String(clipSeconds(this.plugin.settings))).onChange(async (v) => {
          this.plugin.settings.clipSeconds = Number(v);
          await this.plugin.saveData(this.plugin.settings);
        });
      });
    new Setting(containerEl).setName('Video length')
      .setDesc('How long Export video runs on the cards.')
      .addDropdown((d) => {
        for (const n of VIDEO_LENGTHS) d.addOption(String(n), LANG === 'vi' ? `${n} giây` : `${n} seconds`);
        d.setValue(String(clipSeconds(this.plugin.settings, 'video'))).onChange(async (v) => {
          this.plugin.settings.videoSeconds = Number(v);
          await this.plugin.saveData(this.plugin.settings);
        });
      });
    new Setting(containerEl).setName('Hide breached accounts in pickers')
      .setDesc('Leaves accounts marked breached out of the account dropdowns (lobby, dashboard, journal, import, payouts). Their trades still count in the totals, and the Accounts screen still lists them.')
      .addToggle((c) => c.setValue(this.plugin.settings.hideBreached !== false).onChange(async (v) => {
        this.plugin.settings.hideBreached = v;
        await this.plugin.saveData(this.plugin.settings);
        this.plugin.refreshViews();
      }));
    new Setting(containerEl).setName('Hide passed evaluations in pickers')
      .setDesc('Leaves evaluations you passed (and advanced to the next step) out of the same dropdowns. Their trades still count, and the Accounts screen lists them under Show passed and breached.')
      .addToggle((c) => c.setValue(this.plugin.settings.hidePassed !== false).onChange(async (v) => {
        this.plugin.settings.hidePassed = v;
        await this.plugin.saveData(this.plugin.settings);
        this.plugin.refreshViews();
      }));
    new Setting(containerEl).setName('Trade overview in trade notes')
      .setDesc('A small card at the top of each trade note (side, P&L, entry, exit, account, setups) in place of its list of properties. The properties are one click away.')
      .addToggle((c) => c.setValue(this.plugin.settings.tradeOverview !== false).onChange(async (v) => {
        this.plugin.settings.tradeOverview = v;
        await this.plugin.saveData(this.plugin.settings);
        this.plugin.decorateTradeNotes();
      }));
    new Setting(containerEl)
      .setName('Journal folder')
      .setDesc('New trade notes are created in <folder>/Trades. Trade notes anywhere in the vault are still counted.')
      .addText((c) => c.setValue(this.plugin.settings.folder).onChange(async (v) => {
        this.plugin.settings.folder = v.trim() || DEFAULT_SETTINGS.folder;
        await this.plugin.saveData(this.plugin.settings);
      }));
    if (!isLiquid()) {
    new Setting(containerEl)
      .setName('Rank pictures')
      .setDesc(`To use your own picture for a tier, put it in "${this.plugin.settings.folder}/Ranks/" named after the tier: iron, bronze, silver, gold, platinum, emerald, diamond, master, grandmaster, challenger, unranked (.png, .webp, .jpg or .svg). Tiers without a picture use the built-in crest.`);
    }
    new Setting(containerEl).setName('Profile name').setDesc(isLiquid() ? 'Shown on your profile and the share cards.' : 'Shown on the lobby and the profile card.').addText((c) => c.setValue(this.plugin.settings.profileName).onChange(async (v) => {
      this.plugin.settings.profileName = v.trim() || 'Trader';
      await this.plugin.saveData(this.plugin.settings);
      this.plugin.refreshViews();
    }));
    if (!isLiquid()) {
      new Setting(containerEl).setName('Verified tick').setDesc('Shows a blue tick after your name on the profile card.').addToggle((c) => c.setValue(!!this.plugin.settings.profileVerified).onChange(async (v) => {
        this.plugin.settings.profileVerified = v;
        await this.plugin.saveData(this.plugin.settings);
        this.plugin.refreshViews();
      }));
  }
    new Setting(containerEl).setName('Profile tagline').setDesc('Optional line under the name, e.g. "NQ · opening range".').addText((c) => c.setValue(this.plugin.settings.profileTag).onChange(async (v) => {
      this.plugin.settings.profileTag = v.trim();
      await this.plugin.saveData(this.plugin.settings);
      this.plugin.refreshViews();
    }));
    new Setting(containerEl)
      .setName('Max trades per day')
      .setDesc(isLiquid() ? 'Days with more trades than this count as overtrading. 0 turns the rule off.' : 'Days with more trades than this count as overtrading and cost rank points. 0 turns the rule off.')
      .addText((c) => c.setValue(String(this.plugin.settings.maxTradesPerDay)).onChange(async (v) => {
        const k = Math.round(Number(v));
        this.plugin.settings.maxTradesPerDay = Number.isFinite(k) && k >= 0 ? k : 3;
        await this.plugin.saveData(this.plugin.settings);
        this.plugin.refreshViews();
      }));
    new Setting(containerEl)
      .setName('Risk circuit breaker')
      .setDesc('A forced 5-minute break after too many losses in a row or too much lost today.')
      .addButton((b) => b.setButtonText(tx('Set up')).onClick(() => new BreakerSettingsModal(this.app, this.plugin).open()));
    new Setting(containerEl)
      .setName('Trade Gate')
      .setDesc('Pre-trade checklist questions, session window (NY), and daily limits.')
      .addButton((b) => b.setButtonText(tx('Customize')).onClick(() => new TradeGateModal(this.app, this.plugin).open()));
    // ready-made tags for the review's tagging step: one per line
    const presets = (key, name, desc) => new Setting(containerEl).setName(name).setDesc(desc).addTextArea((c) => {
      c.inputEl.rows = 8;
      c.setValue(presetTags(this.plugin.settings, key).join('\n')).onChange(async (v) => {
        const s = this.plugin.settings;
        s.tagPresets = { setups: presetTags(s, 'setups'), mistakes: presetTags(s, 'mistakes'), [key]: uniqueTags(v.split('\n')) };
        await this.plugin.saveData(s);
      });
    });
    presets('setups', 'Ready-made setups', 'One per line. Every trade review offers them to tick, before the setups your trades already use.');
    presets('mistakes', 'Ready-made mistakes', 'One per line, offered the same way in the review.');
    new Setting(containerEl).addButton((b) => b.setButtonText('Reset to the built-in list').onClick(async () => {
      delete this.plugin.settings.tagPresets;
      await this.plugin.saveData(this.plugin.settings);
      this.display();
    }));
    if (!isLiquid()) new Setting(containerEl)
      .setName('Gym sessions per week')
      .setDesc('Weekly target used for the gym streak.')
      .addText((c) => c.setValue(String(this.plugin.settings.gymTarget)).onChange(async (v) => {
        this.plugin.settings.gymTarget = Math.max(1, Math.round(Number(v)) || 3);
        await this.plugin.saveData(this.plugin.settings);
        this.plugin.refreshViews();
      }));
    if (!isLiquid()) new Setting(containerEl)
      .setName('Journal days per week')
      .setDesc('Days with at least one trade logged that a week needs to count for the combo streak.')
      .addText((c) => c.setValue(String(this.plugin.settings.journalTarget)).onChange(async (v) => {
        this.plugin.settings.journalTarget = Math.max(1, Math.min(5, Math.round(Number(v)) || 3));
        await this.plugin.saveData(this.plugin.settings);
        this.plugin.refreshViews();
      }));
    new Setting(containerEl)
      .setName('Accounts')
      .setDesc('One account per line. Accounts used on a trade are listed automatically; removing a line here does not change any trade.')
      .addTextArea((c) => {
        c.inputEl.rows = 5;
        c.inputEl.cols = 40;
        c.setValue((this.plugin.settings.accounts || []).join('\n')).onChange(async (v) => {
          this.plugin.settings.accounts = [...new Set(v.split('\n').map((a) => a.trim()).filter(Boolean))];
          await this.plugin.saveData(this.plugin.settings);
          this.plugin.refreshViews();
        });
      });
    new Setting(containerEl)
      .setName('Account groups')
      .setDesc('One group per line, as "Group name: account one, account two". Groups show up in the dashboard and flex card.')
      .addTextArea((c) => {
        c.inputEl.rows = 5;
        c.inputEl.cols = 40;
        c.setPlaceholder('Combines: Combine 50K #1, Combine 50K #2').setValue(this.plugin.settings.groups).onChange(async (v) => {
          this.plugin.settings.groups = v;
          await this.plugin.saveData(this.plugin.settings);
        });
      });
    new Setting(containerEl).setName('Share day notes across accounts')
      .setDesc('Off: each account keeps its own day notes on the P&L calendar (prediction, charts and day review), and All accounts keeps its own. On: one note per day, the same on every account. Switching keeps every note: they come back when you switch again.')
      .addToggle((c) => c.setValue(!!this.plugin.settings.dayNotesShared).onChange(async (v) => {
        this.plugin.settings.dayNotesShared = v;
        await this.plugin.saveData(this.plugin.settings);
        this.plugin.refreshViews();
      }));
    if (!isLiquid()) new Setting(containerEl).setName('Customize lobby').setDesc('Put the lobby\'s sections in your own order, and hide the ones you don\'t need: the welcome message, the economic calendar, the music card and the rest.')
      .addButton((b) => b.setButtonText('Open').onClick(() => new LobbyLayoutModal(this.app, this.plugin).open()));
    new Setting(containerEl).setName('Resume music when the Music pane opens')
      .setDesc('Off: the song from last time waits on the player until you press Play. On: it starts playing as soon as the pane opens.')
      .addToggle((c) => c.setValue(!!this.plugin.settings.musicResume).onChange(async (v) => {
        this.plugin.settings.musicResume = v;
        await this.plugin.saveData(this.plugin.settings);
      }));
    new Setting(containerEl)
      .setName('yt-dlp path')
      .setDesc('Used by "Download video". The command name, or the full path to yt-dlp.exe. Videos are saved in <folder>/Videos. Desktop only.')
      .addText((c) => c.setValue(this.plugin.settings.ytdlp).onChange(async (v) => {
        this.plugin.settings.ytdlp = v.trim() || DEFAULT_SETTINGS.ytdlp;
        await this.plugin.saveData(this.plugin.settings);
      }));
    new Setting(containerEl)
      .setName('Video format')
      .setDesc('yt-dlp format selector. The default takes the sharpest picture and needs ffmpeg; without ffmpeg use "b".')
      .addText((c) => c.setValue(this.plugin.settings.videoFormat).onChange(async (v) => {
        this.plugin.settings.videoFormat = v.trim() || DEFAULT_SETTINGS.videoFormat;
        await this.plugin.saveData(this.plugin.settings);
      }));
    new Setting(containerEl)
      .setName('Databento API key')
      .setDesc('For the chart card\'s 1, 5 and 15 second timeframes: CME prices by the second from databento.com (new accounts get free credit; a card uses a tiny amount). Kept in this vault\'s plugin settings. Leave empty to use the free minute charts only.')
      .addText((c) => {
        c.inputEl.type = 'password';
        c.inputEl.autocomplete = 'off';
        c.setPlaceholder('db-…').setValue(this.plugin.settings.databentoKey || '').onChange(async (v) => {
          this.plugin.settings.databentoKey = v.trim();
          await this.plugin.saveData(this.plugin.settings);
        });
      });
    new Setting(containerEl)
      .setName('TrueVision server')
      .setDesc('The address of the TrueVision server, from your TrueVision welcome message. The Plan tab loads the day\'s trade plan and its levels from it.')
      .addText((c) => c.setPlaceholder('http://…').setValue(this.plugin.settings.tvUrl || '').onChange(async (v) => {
        this.plugin.settings.tvUrl = v.trim();
        await this.plugin.saveData(this.plugin.settings);
      }));
    new Setting(containerEl)
      .setName('TrueVision key')
      .setDesc('Your personal TrueVision key. Kept in this vault\'s plugin settings and sent only to the TrueVision server. Do not share it.')
      .addText((c) => {
        c.inputEl.type = 'password';
        c.inputEl.autocomplete = 'off';
        c.setValue(this.plugin.settings.tvKey || '').onChange(async (v) => {
          this.plugin.settings.tvKey = v.trim();
          await this.plugin.saveData(this.plugin.settings);
        });
      })
      .addButton((b) => b.setButtonText(tx('Test connection')).onClick(async () => {
        b.setDisabled(true);
        try {
          const me = (await this.plugin.tvGet('me')).json || {};
          notify(`${tx('Connected to TrueVision.')}${Array.isArray(me.features) && me.features.length ? ` ${me.features.join(', ')}` : ''}`);
        } catch (e) {
          notify(e.message);
        } finally {
          b.setDisabled(false);
        }
      }));
    new Setting(containerEl)
      .setName('ffmpeg path')
      .setDesc('Used by "Save video" on a card over a video file: the card is rendered over the video at its full size (1080p, 4K) with its sound, instead of being recorded. The command name, or the full path to ffmpeg.exe. Desktop only.')
      .addText((c) => c.setValue(this.plugin.settings.ffmpeg).onChange(async (v) => {
        this.plugin.settings.ffmpeg = v.trim() || DEFAULT_SETTINGS.ffmpeg;
        await this.plugin.saveData(this.plugin.settings);
      }));
    new Setting(containerEl)
      .setName('Import from True Journal')
      .setDesc('Migrate your accounts, payouts, presets, profile, rules, API keys, and folder from True Journal.')
      .addButton((b) => b.setButtonText(tx('Import')).setCta().onClick(() => new ImportTrueJournalModal(this.app, this.plugin).open()));
    if (isLiquid()) new Setting(containerEl).setName('Developer tools').setDesc('Shows the screen diagnostics and phone preview commands in the command palette.').addToggle((c) => c.setValue(!!this.plugin.settings.developerTools).onChange(async (v) => { this.plugin.settings.developerTools = v; await this.plugin.saveData(this.plugin.settings); }));
    if (isLiquid()) lqGroupSettings(containerEl);
    localize(containerEl);
  }
}

/** Merges True Journal settings (`incoming` from True Journal's data.json) into Vision settings (`current`)
 *  without overwriting Vision's look or layout. Returns `{ next, summary }`. */
function mergeTrueJournalSettings(current, incoming, opts = {}) {
  const cur = current && typeof current === 'object' ? current : {};
  const inc = incoming && typeof incoming === 'object' ? incoming : {};
  const next = { ...cur };
  const summary = { accountsAdded: 0, groupsAdded: 0, infoAdded: 0, payoutsAdded: 0, presetsAdded: 0, folderChanged: false, keysCopied: 0 };

  // 1. Accounts (preserve order, deduplicate)
  const curAcc = Array.isArray(cur.accounts) ? cur.accounts.filter(Boolean) : [];
  const incAcc = Array.isArray(inc.accounts) ? inc.accounts.filter(Boolean) : [];
  const accSet = new Set(curAcc);
  for (const a of incAcc) { if (!accSet.has(a)) { curAcc.push(a); accSet.add(a); summary.accountsAdded += 1; } }
  if (incAcc.length || curAcc.length) next.accounts = curAcc;

  // 2. Account groups (merge missing group lines by group name)
  if (typeof inc.groups === 'string' && inc.groups.trim()) {
    const parseLines = (raw) => String(raw || '').split('\n').map((l) => l.trim()).filter(Boolean);
    const curLines = parseLines(cur.groups);
    const keyOf = (line) => line.split(':')[0].trim().toLowerCase();
    const seen = new Set(curLines.map(keyOf));
    for (const line of parseLines(inc.groups)) {
      const k = keyOf(line);
      if (k && !seen.has(k)) { curLines.push(line); seen.add(k); summary.groupsAdded += 1; }
    }
    next.groups = curLines.join('\n');
  }

  // 3. Account details (firm, stage, drawdown, size, breached/passed/demo)
  if (inc.accountInfo && typeof inc.accountInfo === 'object') {
    const mergedInfo = { ...(cur.accountInfo || {}) };
    for (const [name, info] of Object.entries(inc.accountInfo)) {
      if (!info || typeof info !== 'object') continue;
      if (!mergedInfo[name] || opts.overwriteAccounts) {
        if (!mergedInfo[name]) summary.infoAdded += 1;
        mergedInfo[name] = { ...info };
      }
    }
    next.accountInfo = mergedInfo;
  }

  // 4. Payouts (dedupe by id or date|account|amount)
  if (Array.isArray(inc.payouts) && inc.payouts.length) {
    const curPay = Array.isArray(cur.payouts) ? [...cur.payouts] : [];
    const sig = (p) => (p && p.id ? `id:${p.id}` : `${(p && p.date) || ''}|${(p && p.account) || ''}|${Number(p && p.amount) || 0}`);
    const seen = new Set(curPay.map(sig));
    for (const p of inc.payouts) {
      if (!p || typeof p !== 'object') continue;
      const k = sig(p);
      if (!seen.has(k)) { curPay.push({ ...p }); seen.add(k); summary.payoutsAdded += 1; }
    }
    next.payouts = curPay;
  }

  // 5. Challenge costs (dedupe by id or date|account|amount|kind)
  if (Array.isArray(inc.costs) && inc.costs.length) {
    const curCosts = Array.isArray(cur.costs) ? [...cur.costs] : [];
    const sig = (c) => (c && c.id ? `id:${c.id}` : `${(c && c.date) || ''}|${(c && c.account) || ''}|${(c && c.kind) || ''}|${Number(c && c.amount) || 0}`);
    const seen = new Set(curCosts.map(sig));
    for (const c of inc.costs) {
      if (!c || typeof c !== 'object') continue;
      const k = sig(c);
      if (!seen.has(k)) { curCosts.push({ ...c }); seen.add(k); }
    }
    next.costs = curCosts;
  }

  // 6. Setup & mistake tag presets
  if (inc.tagPresets && typeof inc.tagPresets === 'object') {
    const merged = { ...(cur.tagPresets || {}) };
    for (const key of ['setups', 'mistakes']) {
      if (!Array.isArray(inc.tagPresets[key])) continue;
      const have = Array.isArray(merged[key]) ? [...merged[key]] : [];
      const seen = new Set(have);
      for (const tag of inc.tagPresets[key]) {
        const clean = String(tag || '').trim();
        if (clean && !seen.has(clean)) { have.push(clean); seen.add(clean); summary.presetsAdded += 1; }
      }
      merged[key] = have;
    }
    next.tagPresets = merged;
  }

  // 7. Profile identity (only fill default/empty fields so Vision customization isn't clobbered)
  if (inc.profileName && inc.profileName !== 'Trader' && (!cur.profileName || cur.profileName === 'Trader')) next.profileName = inc.profileName;
  if (inc.profileTag && !cur.profileTag) next.profileTag = inc.profileTag;
  if (inc.profileBio && !cur.profileBio) next.profileBio = inc.profileBio;
  if (inc.profileSocials && typeof inc.profileSocials === 'object') {
    next.profileSocials = { ...inc.profileSocials, ...(cur.profileSocials || {}) };
  }
  if (inc.profileShow && typeof inc.profileShow === 'object' && (!cur.profileShow || !Object.keys(cur.profileShow).length)) {
    next.profileShow = { ...inc.profileShow };
  }

  // 8. Session rules, circuit breaker, study, music, and keys (non-empty / missing in current)
  const copyIfUnset = ['sessionStart', 'sessionEnd', 'mistakeStop', 'dayNotesShared', 'hideBreached', 'hidePassed', 'lastAccount', 'gifFolder', 'studyDailyGoal', 'musicSource', 'radioTag'];
  for (const k of copyIfUnset) {
    if (inc[k] !== undefined && (cur[k] === undefined || cur[k] === '' || cur[k] === DEFAULT_SETTINGS[k])) next[k] = inc[k];
  }
  if (typeof inc.maxTradesPerDay === 'number' && (cur.maxTradesPerDay === undefined || cur.maxTradesPerDay === DEFAULT_SETTINGS.maxTradesPerDay)) {
    next.maxTradesPerDay = inc.maxTradesPerDay;
  }
  if (inc.breaker && typeof inc.breaker === 'object' && (!cur.breaker || !cur.breaker.on)) next.breaker = { ...inc.breaker };
  if (inc.tradeGate && typeof inc.tradeGate === 'object' && !cur.tradeGate) next.tradeGate = { ...inc.tradeGate };
  if (inc.lessonStatus && typeof inc.lessonStatus === 'object') next.lessonStatus = { ...inc.lessonStatus, ...(cur.lessonStatus || {}) };
  if (inc.studyGoals && typeof inc.studyGoals === 'object') next.studyGoals = { ...inc.studyGoals, ...(cur.studyGoals || {}) };
  if (inc.studyLog && typeof inc.studyLog === 'object') next.studyLog = { ...inc.studyLog, ...(cur.studyLog || {}) };
  if (inc.musicLinks && typeof inc.musicLinks === 'object') next.musicLinks = { ...inc.musicLinks, ...(cur.musicLinks || {}) };
  if (Array.isArray(inc.radioSaved) && inc.radioSaved.length) {
    next.radioSaved = [...new Set([...(Array.isArray(cur.radioSaved) ? cur.radioSaved : []), ...inc.radioSaved])];
  }
  for (const k of ['databentoKey', 'tvUrl', 'tvKey', 'ytdlp', 'ffmpeg', 'videoFormat']) {
    if (inc[k] && (!cur[k] || cur[k] === DEFAULT_SETTINGS[k])) { next[k] = inc[k]; summary.keysCopied += 1; }
  }

  // 9. Journal folder (when requested and incoming folder is non-empty)
  if (opts.useSourceFolder && typeof inc.folder === 'string' && inc.folder.trim() && inc.folder.trim() !== cur.folder) {
    next.folder = inc.folder.trim();
    summary.folderChanged = true;
  }
  return { next, summary };
}

/** Modal to migrate data and settings from True Journal (`truevision-journal` / `true-journal`) into Vision. */
class ImportTrueJournalModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.found = null; // { id, path, data }
    this.useSourceFolder = true;
    this.overwriteAccounts = false;
  }
  async onOpen() {
    this.modalEl.addClass('tvj-import-tj-modal');
    await this.detect();
    this.render();
  }
  async detect() {
    // split IDs so scripts/build.sh does not rewrite them into vision-journal
    const ids = ['truevision' + '-journal', 'true' + '-journal'];
    for (const id of ids) {
      const path = normalizePath(`${this.app.vault.configDir}/plugins/${id}/data.json`);
      try {
        if (await this.app.vault.adapter.exists(path)) {
          const raw = await this.app.vault.adapter.read(path);
          const data = JSON.parse(raw);
          if (data && typeof data === 'object') { this.found = { id, path, data }; return; }
        }
      } catch (e) { /* unreadable data.json, try next */ }
    }
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Import from True Journal', undefined, 'True Journal');
    contentEl.createEl('p', { cls: 'tvj-muted', text: tx('Bring your accounts, payouts, setups, mistakes, profile, rules, and tools over from True Journal. Your Vision theme and trade notes are kept intact.') });

    if (this.found) {
      const d = this.found.data;
      const box = contentEl.createDiv({ cls: 'tvj-card tvj-import-tj-summary' });
      box.createDiv({ cls: 'tvj-setup-mono', text: this.found.path });
      const rows = [
        [tx('Journal folder'), String(d.folder || 'TrueVision Journal')],
        [tx('Accounts'), String((d.accounts || []).length)],
        [tx('Payouts'), String((d.payouts || []).length)],
        [tx('Setups & mistakes'), String(((d.tagPresets && d.tagPresets.setups) || []).length + ((d.tagPresets && d.tagPresets.mistakes) || []).length)],
      ];
      const grid = box.createDiv({ cls: 'tvj-import-tj-grid' });
      for (const [k, v] of rows) {
        const cell = grid.createDiv();
        cell.createDiv({ cls: 'tvj-muted', text: k });
        cell.createDiv({ text: v });
      }
      if (d.folder && d.folder !== this.plugin.settings.folder) {
        new Setting(contentEl)
          .setName(tx('Use True Journal’s folder'))
          .setDesc(`${tx('Set Vision’s journal folder to')} "${d.folder}" ${tx('instead of')} "${this.plugin.settings.folder}".`)
          .addToggle((t) => t.setValue(this.useSourceFolder).onChange((v) => { this.useSourceFolder = v; }));
      }
      new Setting(contentEl)
        .setName(tx('Update matching accounts'))
        .setDesc(tx('On: replace rules and statuses for accounts that share the same name. Off: only add missing accounts.'))
        .addToggle((t) => t.setValue(this.overwriteAccounts).onChange((v) => { this.overwriteAccounts = v; }));
    } else {
      contentEl.createDiv({ cls: 'tvj-muted tvj-import-tj-empty', text: tx('No True Journal data.json was found in this vault’s plugins folder. You can pick a True Journal data.json file manually below.') });
    }

    const actions = contentEl.createDiv({ cls: 'tvj-options tvj-import-tj-actions' });
    const fileInput = actions.createEl('input', { attr: { type: 'file', accept: '.json,application/json', hidden: 'true' } });
    fileInput.addEventListener('change', async () => {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      try {
        const parsed = JSON.parse(await f.text());
        if (!parsed || typeof parsed !== 'object') throw new Error('invalid');
        this.found = { id: 'file', path: f.name, data: parsed };
        this.render();
      } catch (e) {
        notify('That file is not a valid True Journal data.json.');
      }
    });
    actions.createEl('button', { text: tx('Choose data.json…') }).addEventListener('click', () => fileInput.click());

    if (this.found) {
      const go = actions.createEl('button', { text: tx('Import from True Journal'), cls: 'mod-cta' });
      go.addEventListener('click', async () => {
        const srcFolder = String(this.found.data.folder || '').trim();
        const curFolder = String(this.plugin.settings.folder || '').trim();
        const { next, summary } = mergeTrueJournalSettings(this.plugin.settings, this.found.data, {
          useSourceFolder: this.useSourceFolder,
          overwriteAccounts: this.overwriteAccounts,
        });
        this.plugin.settings = next;
        await this.plugin.saveData(next);
        // Copy Profile avatar/card backgrounds if folders still differ and target files don't exist
        if (srcFolder && srcFolder !== next.folder) {
          try {
            const profSrc = normalizePath(`${srcFolder}/Profile`);
            const profDst = normalizePath(`${next.folder}/Profile`);
            if (await this.app.vault.adapter.exists(profSrc)) {
              await this.plugin.ensureFolder(profDst);
              const listed = await this.app.vault.adapter.list(profSrc);
              for (const p of (listed && listed.files) || []) {
                const base = p.split('/').pop();
                const to = normalizePath(`${profDst}/${base}`);
                if (!(await this.app.vault.adapter.exists(to))) {
                  await this.app.vault.adapter.copy(p, to);
                }
              }
            }
          } catch (e) { /* profile folder copy optional */ }
        }
        this.plugin.applyLanguage();
        this.plugin.refreshViews();
        const bits = [];
        if (summary.accountsAdded) bits.push(`${summary.accountsAdded} ${tx('accounts')}`);
        if (summary.payoutsAdded) bits.push(`${summary.payoutsAdded} ${tx('payouts')}`);
        if (summary.presetsAdded) bits.push(`${summary.presetsAdded} ${tx('presets')}`);
        if (summary.folderChanged) bits.push(`${tx('folder')}: ${next.folder}`);
        notify(bits.length ? `${tx('Imported from True Journal')}: ${bits.join(', ')}.` : tx('Imported settings from True Journal.'));
        this.close();
      });
    }
  }
  onClose() {
    this.contentEl.empty();
  }
}

/** Vision's Settings: the same settings, set out as a page: a mono kicker and a big light title, then five numbered groups, each a
 *  hairline list. (Classic-only ones, like the gym target and the lobby, are left out of Vision's page; they keep their values.) */
function lqGroupSettings(root) {
  const items = [...root.querySelectorAll(':scope > .setting-item')];
  const nameOf = (el) => ((el.querySelector('.setting-item-name') || {}).textContent || '').trim();
  const GROUPS = [
    ['General', ['Language', 'Welcome guide', 'Profile name', 'Profile tagline']],
    ['Look and export', ['Theme and colours', 'Motion', 'GIF length', 'Video length']],
    ['Journal and rules', ['Journal folder', 'Trade overview in trade notes', 'Open screens in', 'Trade Gate', 'Max trades per day', 'Risk circuit breaker', 'Journal days per week']],
    ['Accounts', ['Accounts', 'Account groups', 'Hide breached accounts in pickers', 'Hide passed evaluations in pickers', 'Share day notes across accounts']],
    ['Data and tools', ['Import from True Journal', 'Resume music when the Music pane opens', 'Databento API key', 'TrueVision server', 'TrueVision key', 'yt-dlp path', 'Video format', 'ffmpeg path']],
  ];
  const dropped = new Set(['Gym sessions per week', 'Customize lobby', 'Rank pictures', 'Verified tick']);
  const placed = new Set();
  const page = root.createDiv({ cls: 'tvj-set-page' });
  const head = page.createDiv({ cls: 'tvj-set-top' });
  head.createDiv({ cls: 'tvj-set-kicker', text: 'VISION' });
  head.createDiv({ cls: 'tvj-set-title', text: 'Settings' });
  let n = 0;
  const group = (title, names) => {
    const mine = names.map((nm) => items.find((el) => !placed.has(el) && nameOf(el) === nm)).filter(Boolean);
    if (!mine.length) return;
    n += 1;
    const box = page.createDiv({ cls: 'tvj-set-group' });
    const h = box.createDiv({ cls: 'tvj-set-head' });
    h.createSpan({ cls: 'tvj-set-head-title', text: title });
    h.createSpan({ cls: 'tvj-set-head-n', text: String(n).padStart(2, '0') });
    for (const el of mine) { placed.add(el); box.appendChild(el); }
  };
  for (const [title, names] of GROUPS) group(title, names);
  // anything not named above (the preset lists, the reset button) goes in a last group, and the Classic-only ones are dropped
  const rest = items.filter((el) => !placed.has(el) && !dropped.has(nameOf(el)));
  if (rest.length) {
    n += 1;
    const box = page.createDiv({ cls: 'tvj-set-group' });
    const h = box.createDiv({ cls: 'tvj-set-head' });
    h.createSpan({ cls: 'tvj-set-head-title', text: 'More' });
    h.createSpan({ cls: 'tvj-set-head-n', text: String(n).padStart(2, '0') });
    for (const el of rest) box.appendChild(el);
  }
  for (const el of items) if (dropped.has(nameOf(el))) el.remove();
}

