// ---------- Vision's sample journal: made-up trades to explore with, kept apart and removed with one click ----------
// Sample trades are plain trade notes in <folder>/Trades/Sample, on the account "Sample journal" (a demo account), marked
// `sample: true`. They are made only into a journal with no trades of its own, so they never mix with real ones, and Exit
// trashes exactly the files that were made (settings.sampleFiles) and the account entry.

const SAMPLE_ACCOUNT = 'Sample journal';

/** About a dozen made-up NQ trades on the given weekdays (ISO dates), some reviewed with rules ticked and mistakes. */
function sampleTrades(days) {
  const rows = [
    // time (NY), dir, entry, exit, setup, mistakes, rulesKept, rulesBroken, reviewed
    ['09:40', 'long', 21000, 21012, 'GEX Wall Bounce', [], ['Wait for the close', 'Stop set'], [], true],
    ['10:15', 'short', 21040, 21046, 'Gamma Flip', ['Early TP'], ['Stop set'], ['Wait for the close'], true],
    ['09:35', 'long', 21100, 21092, 'GEX Wall Bounce', ['FOMO'], ['Stop set'], ['Wait for the close'], true],
    ['10:50', 'short', 21150, 21131, 'HVN Reaction', [], ['Wait for the close', 'Stop set'], [], true],
    ['09:45', 'long', 21090, 21101, 'GEX Wall Break', [], ['Wait for the close', 'Stop set'], [], true],
    ['11:05', 'long', 21140, 21128, 'Gamma Flip', ['Revenge Trade'], [], ['Wait for the close', 'Stop set'], true],
    ['09:50', 'short', 21200, 21188, 'HVN Reaction', [], ['Wait for the close', 'Stop set'], [], true],
    ['10:30', 'long', 21170, 21181, 'GEX Wall Bounce', [], ['Wait for the close', 'Stop set'], [], false],
  ];
  const out = [];
  days.forEach((date, i) => {
    for (let k = 0; k < (i % 3 === 2 ? 1 : 2); k++) {
      const [time, dir, entry, exit, setup, mistakes, kept, broke, reviewed] = rows[(i * 2 + k) % rows.length];
      const last = i >= days.length - 1; // the newest day stays unreviewed, so the Unreviewed counter has something to show
      out.push({
        id: `sample-${date}-${k}`, date, time, symbol: 'NQ', direction: dir, entry, exit, stop: dir === 'long' ? entry - 10 : entry + 10, qty: 1, pointValue: 20, fees: 4.2,
        account: SAMPLE_ACCOUNT, setups: [setup], tags: ['sample'], mistakes, rulesKept: last ? [] : kept, rulesBroken: last ? [] : broke, reviewed: last ? false : reviewed,
        followedPlan: mistakes.length ? false : true, thesis: 'Made-up trade for the sample journal.', notes: '', review: [],
      });
    }
  });
  return out;
}

/** True while the sample journal is in place. */
const sampleActive = (settings) => !!(settings && settings.sampleFiles && settings.sampleFiles.length);

/** Makes the sample journal. Refuses when the journal has trades of its own. Returns the number of trades made, or -1 when refused. */
async function startSample(plugin) {
  const s = plugin.settings;
  if (sampleActive(s)) return 0;
  if (plugin.getTrades(null, true).length) { notify('Your journal already has trades. The sample would mix with them, so it was not made.'); return -1; }
  const folder = normalizePath(`${s.folder}/Trades/Sample`);
  await plugin.ensureFolder(folder);
  const made = [];
  for (const t0 of sampleTrades(lastWeekdays(isoDay(new Date()), 8))) {
    const local = localTimeAt(t0.date, t0.time); // the trade times are New York clock: write them on the local clock like every trade
    const t = { ...t0, time: local || t0.time };
    const path = normalizePath(`${folder}/${tradeFileName(t)}`);
    if (plugin.app.vault.getAbstractFileByPath(path)) continue;
    const file = await plugin.app.vault.create(path, tradeToMarkdown(t, s.folder));
    await plugin.app.fileManager.processFrontMatter(file, (fm) => { fm.sample = true; });
    made.push(file.path);
  }
  s.sampleFiles = made;
  s.accountInfo = { ...(s.accountInfo || {}), [SAMPLE_ACCOUNT]: { ...((s.accountInfo || {})[SAMPLE_ACCOUNT] || {}), kind: 'demo' } };
  await plugin.saveData(s);
  plugin.refreshViews();
  return made.length;
}

/** Removes exactly what the sample made (to the trash), and the account entry. */
async function exitSample(plugin) {
  const s = plugin.settings;
  for (const path of s.sampleFiles || []) {
    const f = plugin.app.vault.getAbstractFileByPath(path);
    if (f instanceof TFile) await plugin.app.fileManager.trashFile(f);
  }
  const folder = plugin.app.vault.getAbstractFileByPath(normalizePath(`${s.folder}/Trades/Sample`));
  if (folder instanceof TFolder && !folder.children.length) await plugin.app.fileManager.trashFile(folder);
  s.sampleFiles = [];
  if (s.accountInfo) { const info = { ...s.accountInfo }; delete info[SAMPLE_ACCOUNT]; s.accountInfo = info; }
  await plugin.saveData(s);
  plugin.refreshViews();
}
