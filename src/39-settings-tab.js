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
      .setDesc('The address of the TrueVision server, from your TrueVision welcome message. The Plan tab loads the day\'s trade plan and its levels from it. With an Option API key (tvopt_…), the website\'s address is enough (https://trtrade1.xyz).')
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
          if (this.plugin.tvOpt()) {
            const h = (await this.plugin.tvGet('history?ticker=QQQ')).json || {};
            notify(`${tx('Connected to TrueVision.')}${h.tier ? ` ${tx('Option API')}: ${h.tier}` : ''}`);
          } else {
            const me = (await this.plugin.tvGet('me')).json || {};
            notify(`${tx('Connected to TrueVision.')}${Array.isArray(me.features) && me.features.length ? ` ${me.features.join(', ')}` : ''}`);
          }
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
      .setDesc('Bring your trades, accounts and P&L over from a True Journal backup. Settings are not copied.')
      .addButton((b) => b.setButtonText(tx('Import')).setCta().onClick(() => new ImportTrueJournalModal(this.app, this.plugin).open()));
    if (isLiquid()) new Setting(containerEl).setName('Developer tools').setDesc('Shows the screen diagnostics and phone preview commands in the command palette.').addToggle((c) => c.setValue(!!this.plugin.settings.developerTools).onChange(async (v) => { this.plugin.settings.developerTools = v; await this.plugin.saveData(this.plugin.settings); }));
    if (isLiquid()) lqGroupSettings(containerEl);
    localize(containerEl);
  }
}

/** True Journal -> Vision: only the trading record comes over (accounts, their dates and starting balances, payouts and
 *  costs). No settings: look, profile, keys, folder, presets and rules of the day stay Vision's own. An account keeps its
 *  challenge rules only when they name a challenge in Vision's prop firm list; they are then rebuilt from that list,
 *  so the account follows Vision's rules. Returns `{ next, summary }`; `current` is not changed. */
function mergeTrueJournalSettings(current, incoming, opts = {}) {
  const cur = current && typeof current === 'object' ? current : {};
  const inc = incoming && typeof incoming === 'object' ? incoming : {};
  const catalog = opts.catalog || (typeof PROP_FIRMS !== 'undefined' ? PROP_FIRMS : null);
  const next = { ...cur };
  const summary = { accountsAdded: 0, groupsAdded: 0, infoAdded: 0, rulesKept: 0, rulesDropped: 0, payoutsAdded: 0, costsAdded: 0 };

  const accounts = Array.isArray(cur.accounts) ? cur.accounts.filter(Boolean) : [];
  const have = new Set(accounts);
  for (const a of Array.isArray(inc.accounts) ? inc.accounts : []) {
    const name = String(a || '').trim();
    if (name && !have.has(name)) { accounts.push(name); have.add(name); summary.accountsAdded += 1; }
  }
  next.accounts = accounts;

  if (typeof inc.groups === 'string' && inc.groups.trim()) {
    const lines = (raw) => String(raw || '').split('\n').map((l) => l.trim()).filter(Boolean);
    const mine = lines(cur.groups), keyOf = (l) => l.split(':')[0].trim().toLowerCase(), seen = new Set(mine.map(keyOf));
    for (const l of lines(inc.groups)) if (!seen.has(keyOf(l))) { mine.push(l); seen.add(keyOf(l)); summary.groupsAdded += 1; }
    next.groups = mine.join('\n');
  }

  // an account: what it is and what happened to it; never another account's settings
  const KEEP = ['start', 'size', 'firm', 'kind', 'demo', 'from', 'passed', 'blown', 'advancedTo'];
  if (inc.accountInfo && typeof inc.accountInfo === 'object') {
    const info = { ...(cur.accountInfo || {}) };
    for (const [name, src] of Object.entries(inc.accountInfo)) {
      if (!src || typeof src !== 'object' || info[name]) continue; // an account Vision already has stays as it is
      const out = {};
      for (const k of KEEP) if (src[k] !== undefined && src[k] !== null && src[k] !== '') out[k] = src[k];
      const r = src.rules && typeof src.rules === 'object' ? src.rules : null;
      const found = r && r.challengeId ? catalogChallenge(catalog, r.challengeId) : null;
      const step = found ? Number(r.step) : NaN;
      if (found && Number.isInteger(step) && found.challenge.steps[step]) { out.rules = rulesFromStep(found.firm, found.challenge, step); summary.rulesKept += 1; }
      else if (r) summary.rulesDropped += 1;
      info[name] = out;
      summary.infoAdded += 1;
    }
    next.accountInfo = info;
  }

  const addList = (key, sig, count) => {
    if (!Array.isArray(inc[key]) || !inc[key].length) return;
    const list = Array.isArray(cur[key]) ? [...cur[key]] : [], seen = new Set(list.map(sig));
    for (const x of inc[key]) if (x && typeof x === 'object' && !seen.has(sig(x))) { list.push({ ...x }); seen.add(sig(x)); summary[count] += 1; }
    next[key] = list;
  };
  addList('payouts', (p) => (p.id ? `id:${p.id}` : `${p.date || ''}|${p.account || ''}|${Number(p.amount) || 0}`), 'payoutsAdded');
  addList('costs', (c) => (c.id ? `id:${c.id}` : `${c.date || ''}|${c.account || ''}|${c.kind || ''}|${Number(c.amount) || 0}`), 'costsAdded');
  return { next, summary };
}

/** A True Journal backup (the folder, its .zip, or the plugin's own data in this vault) as a list of
 *  { path, text | bytes } -> { settings, trades: [{ name, text, id }], charts: [{ name, bytes | text }] }, or null when it is
 *  not one. Trades are the tv-trade notes in a Trades folder; charts the Excalidraw files in a Charts folder. */
function trueJournalBackup(files) {
  const list = (files || []).map((f) => ({ ...f, path: String(f.path || '').replace(/\\/g, '/').replace(/^\.?\//, '') }));
  const text = (f) => (typeof f.text === 'string' ? f.text : f.bytes ? new TextDecoder().decode(f.bytes) : '');
  const depth = (p) => p.split('/').length;
  let settings = null;
  for (const f of list.filter((x) => /(^|\/)(settings|data)\.json$/i.test(x.path)).sort((a, b) => depth(a.path) - depth(b.path))) {
    try { const d = JSON.parse(text(f)); if (d && typeof d === 'object' && (Array.isArray(d.accounts) || d.accountInfo)) { settings = d; break; } } catch (e) { /* not it */ }
  }
  const trades = [];
  for (const f of list) {
    if (!/(^|\/)Trades\/[^/]+\.md$/i.test(f.path)) continue;
    const t = text(f), fm = (t.match(/^---\n([\s\S]*?)\n---/) || [])[1] || '';
    if (!/^type:\s*"?tv-trade"?\s*$/m.test(fm)) continue;
    const id = ((fm.match(/^id:\s*"?([^"\n]*)"?\s*$/m) || [])[1] || '').trim();
    trades.push({ name: f.path.split('/').pop(), text: t, id });
  }
  const charts = list.filter((f) => /(^|\/)Charts\/[^/]+\.excalidraw(\.md)?$/i.test(f.path)).map((f) => ({ name: f.path.split('/').pop(), bytes: f.bytes, text: f.text }));
  if (!settings && !trades.length) return null;
  return { settings: settings || {}, trades, charts };
}

/** Which backup trades are new here: a trade whose id or file name is already in Vision's Trades folder is left. */
function trueJournalNewTrades(trades, haveIds, haveNames) {
  const ids = new Set(haveIds || []), names = new Set([...(haveNames || [])].map((n) => n.toLowerCase()));
  const fresh = [];
  for (const t of trades || []) {
    if ((t.id && ids.has(t.id)) || names.has(t.name.toLowerCase())) continue;
    fresh.push(t);
    if (t.id) ids.add(t.id);
    names.add(t.name.toLowerCase());
  }
  return fresh;
}

/** Reads what was dropped or picked (files of a folder, or one .zip) into [{ path, bytes }]. */
async function backupFilesOf(fileList) {
  const files = [...(fileList || [])];
  if (files.length === 1 && /\.zip$/i.test(files[0].name)) return (await unzipFiles(await files[0].arrayBuffer())).map((f) => ({ path: f.name, bytes: f.data }));
  const out = [];
  for (const f of files) if (/\.(json|md|excalidraw)$/i.test(f.name)) out.push({ path: f.webkitRelativePath || f.relPath || f.name, bytes: new Uint8Array(await f.arrayBuffer()) });
  return out;
}
/** A dropped folder, walked: DataTransfer entries -> File objects that carry their path in `relPath`. */
async function droppedFiles(dt) {
  const entries = [...((dt && dt.items) || [])].map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
  if (!entries.length) return [...((dt && dt.files) || [])];
  const out = [];
  const walk = async (entry, prefix) => {
    if (entry.isFile) { const f = await new Promise((ok, no) => entry.file(ok, no)); f.relPath = `${prefix}${f.name}`; out.push(f); return; }
    const reader = entry.createReader();
    for (;;) {
      const batch = await new Promise((ok, no) => reader.readEntries(ok, no));
      if (!batch.length) break;
      for (const e of batch) await walk(e, `${prefix}${entry.name}/`);
    }
  };
  for (const e of entries) await walk(e, '');
  return out;
}

/** Import from True Journal: drop or pick the backup folder (or its .zip); the plugin's own data in this vault is found
 *  by itself. Trades, accounts, P&L, payouts and costs come over; settings don't. */
class ImportTrueJournalModal extends ThemedModal {
  constructor(app, plugin) {
    super(app);
    this.plugin = plugin;
    this.found = null; // { label, backup }
  }
  async onOpen() {
    this.modalEl.addClass('tvj-import-tj-modal');
    await this.detect();
    this.render();
  }
  async detect() {
    const adapter = this.app.vault.adapter;
    const readAll = async (dir, prefix, out) => {
      const listed = await adapter.list(dir);
      for (const p of listed.files || []) if (/\.(md|excalidraw)$/i.test(p)) out.push({ path: `${prefix}${p.slice(dir.length + 1)}`, text: await adapter.read(p) });
      return out;
    };
    // the old plugin in this vault: its data.json, and the notes in its folder
    for (const id of ['truevision' + '-journal', 'true' + '-journal']) { // split so scripts/build.sh does not rename them
      const path = normalizePath(`${this.app.vault.configDir}/plugins/${id}/data.json`);
      try {
        if (!(await adapter.exists(path))) continue;
        const data = JSON.parse(await adapter.read(path));
        const files = [{ path: 'data.json', text: JSON.stringify(data) }];
        const folder = normalizePath(String(data.folder || 'TrueVision Journal'));
        for (const sub of ['Trades', 'Charts']) if (await adapter.exists(`${folder}/${sub}`)) await readAll(`${folder}/${sub}`, `${sub}/`, files);
        const backup = trueJournalBackup(files);
        if (backup) { this.found = { label: path, backup }; return; }
      } catch (e) { /* unreadable, try the next */ }
    }
    // a backup folder dropped into the vault: a settings.json beside a folder with Trades in it
    for (const f of this.app.vault.getFiles().filter((x) => x.name === 'settings.json')) {
      try {
        const dir = f.parent ? f.parent.path : '';
        const files = [{ path: 'settings.json', text: await this.app.vault.read(f) }];
        const listed = await adapter.list(dir || '/');
        for (const sub of listed.folders || []) {
          const base = sub.split('/').pop();
          for (const kind of ['Trades', 'Charts']) if (await adapter.exists(`${sub}/${kind}`)) await readAll(`${sub}/${kind}`, `${base}/${kind}/`, files);
        }
        const backup = trueJournalBackup(files);
        if (backup && backup.trades.length) { this.found = { label: dir || '/', backup }; return; }
      } catch (e) { /* not a backup */ }
    }
  }
  async take(files, label) {
    try {
      const backup = trueJournalBackup(await backupFilesOf(files));
      if (!backup) { notify(tx('That is not a True Journal backup.')); return; }
      this.found = { label, backup };
      this.render();
    } catch (e) {
      notify(tx('That is not a True Journal backup.'));
    }
  }
  plan() {
    const { backup } = this.found;
    const folder = normalizePath(`${this.plugin.settings.folder}/Trades`);
    const here = this.plugin.getTrades();
    const names = here.filter((x) => x.file && x.file.path.startsWith(`${folder}/`)).map((x) => x.file.name);
    const fresh = trueJournalNewTrades(backup.trades, here.map((x) => x.trade.id).filter(Boolean), names);
    const { next, summary } = mergeTrueJournalSettings(this.plugin.settings, backup.settings);
    return { fresh, next, summary };
  }
  render() {
    const { contentEl } = this;
    contentEl.empty();
    accentTitle(contentEl, 'h2', 'Import from True Journal', undefined, 'True Journal');
    contentEl.createEl('p', { cls: 'tvj-muted', text: tx('Brings over your trades, accounts, P&L, payouts and costs. Your Vision settings stay as they are; an account keeps its challenge rules only when the challenge is in Vision’s prop firm list.') });

    const drop = contentEl.createDiv({ cls: `tvj-tf-drop tvj-import-drop${this.found ? ' has-file' : ''}`, attr: { tabindex: '0', role: 'button', 'aria-label': tx('Choose the backup folder') } });
    setIcon(drop.createDiv({ cls: 'tvj-import-icon' }), this.found ? 'folder-check' : 'folder-up');
    drop.createDiv({ cls: 'tvj-import-name', text: this.found ? this.found.label : tx('Drop the True Journal backup folder or .zip here') });
    drop.createDiv({ cls: 'tvj-muted', text: this.found ? tx('click to choose another') : tx('or click to choose the folder') });
    const folderInput = contentEl.createEl('input', { type: 'file', attr: { webkitdirectory: '', hidden: '' } });
    const zipInput = contentEl.createEl('input', { type: 'file', attr: { accept: '.zip,application/zip', hidden: '' } });
    folderInput.addEventListener('change', () => { const fl = folderInput.files; if (fl && fl.length) this.take(fl, (fl[0].webkitRelativePath || '').split('/')[0] || tx('Backup folder')); });
    zipInput.addEventListener('change', () => { const fl = zipInput.files; if (fl && fl.length) this.take(fl, fl[0].name); });
    drop.addEventListener('click', () => folderInput.click());
    drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); folderInput.click(); } });
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.addClass('is-over'); });
    drop.addEventListener('dragleave', () => drop.removeClass('is-over'));
    drop.addEventListener('drop', async (e) => {
      e.preventDefault();
      drop.removeClass('is-over');
      const first = e.dataTransfer && e.dataTransfer.items && e.dataTransfer.items[0] && e.dataTransfer.items[0].webkitGetAsEntry && e.dataTransfer.items[0].webkitGetAsEntry();
      this.take(await droppedFiles(e.dataTransfer), first ? first.name : tx('Backup folder'));
    });

    const actions = contentEl.createDiv({ cls: 'tvj-options tvj-import-tj-actions' });
    actions.createEl('button', { text: tx('Choose .zip…') }).addEventListener('click', () => zipInput.click());
    if (!this.found) return;

    const { fresh, summary } = this.plan();
    const b = this.found.backup;
    const grid = contentEl.createDiv({ cls: 'tvj-card tvj-import-tj-summary' }).createDiv({ cls: 'tvj-import-tj-grid' });
    const pnl = fresh.reduce((s, t) => s + (Number(((t.text.match(/^pnl:\s*(-?[\d.]+)/m) || [])[1])) || 0), 0);
    const rows = [
      [tx('New trades'), `${fresh.length} / ${b.trades.length}`],
      ['P&L', fresh.length ? money(pnl) : '—'],
      [tx('New accounts'), String(summary.accountsAdded)],
      [tx('Challenge rules kept'), `${summary.rulesKept} / ${summary.rulesKept + summary.rulesDropped}`],
      [tx('Payouts & costs'), String(summary.payoutsAdded + summary.costsAdded)],
    ];
    for (const [k, v] of rows) {
      const cell = grid.createDiv();
      cell.createDiv({ cls: 'tvj-muted', text: k });
      cell.createDiv({ text: v });
    }
    if (summary.rulesDropped) contentEl.createDiv({ cls: 'tvj-muted', text: tx('Accounts whose rules aren’t a challenge in Vision’s list come over without rules; set them on the Accounts screen.') });
    contentEl.appendChild(actions); // the buttons under the summary
    const go = actions.createEl('button', { text: tx('Import'), cls: 'mod-cta' });
    go.disabled = !fresh.length && !summary.accountsAdded && !summary.payoutsAdded && !summary.costsAdded;
    go.addEventListener('click', async () => {
      go.disabled = true;
      const { fresh: now, next, summary: done } = this.plan();
      const vault = this.app.vault, root = this.plugin.settings.folder;
      await this.plugin.ensureFolder(normalizePath(`${root}/Trades`));
      let copied = 0;
      for (const t of now) {
        const path = normalizePath(`${root}/Trades/${t.name}`);
        if (await vault.adapter.exists(path)) continue;
        await vault.create(path, t.text);
        copied += 1;
      }
      if (b.charts.length) await this.plugin.ensureFolder(normalizePath(`${root}/Charts`));
      for (const c of b.charts) {
        const path = normalizePath(`${root}/Charts/${c.name}`);
        if (await vault.adapter.exists(path)) continue;
        if (typeof c.text === 'string') await vault.create(path, c.text); else await vault.createBinary(path, c.bytes);
      }
      this.plugin.settings = next;
      await this.plugin.saveData(next);
      this.plugin.refreshViews();
      notify(`${tx('Imported from True Journal')}: ${copied} ${tx('trades')}, ${done.accountsAdded} ${tx('accounts')}.`);
      this.close();
    });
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

