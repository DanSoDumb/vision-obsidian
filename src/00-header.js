/* TrueVision Journal — Obsidian plugin (plain JS, no build step).
 *
 * Every trade is a Markdown note whose frontmatter holds the structured data (type: tv-trade). The format is
 * the same one the TrueVision web journal exports, so an exported .zip can be unpacked straight into a vault.
 * Keep tradeToMarkdown() in sync with src/app/pages/TradeJournal/markdown.ts.
 */
const {
  Plugin, ItemView, Modal, Setting, Notice, PluginSettingTab, FuzzySuggestModal, normalizePath, TFile, TFolder, addIcon, setIcon, requestUrl, Menu, loadPdfJs, MarkdownRenderer,
} = require('obsidian');

// Which journal this build is. '' = the dev build, which can be either; scripts/build.sh makes two locked ones from it:
// Classic (True Journal, with ranks) and Vision (the Liquid look, no ranks). SIBLING_ID is the other one's plugin id.
const BUILD_LOOK = '';
const SIBLING_ID = '';
const VIEW_TYPE = 'truevision-journal-dashboard';
const JOURNAL_VIEW_TYPE = 'truevision-journal-log';
const GYM_VIEW_TYPE = 'truevision-journal-gym';
const TROPHY_VIEW_TYPE = 'truevision-journal-trophies';
const LESSONS_VIEW_TYPE = 'truevision-journal-lessons';
const LOGIC_VIEW_TYPE = 'truevision-journal-logic';
const LOBBY_VIEW_TYPE = 'truevision-journal-lobby';
const ACCOUNTS_VIEW_TYPE = 'truevision-journal-accounts';
// the YouTube pane was folded into Music; its type is kept so a pane left open by an older version can be closed
const YOUTUBE_VIEW_TYPE = 'truevision-journal-youtube';
const MUSIC_VIEW_TYPE = 'truevision-journal-music';
const TV_VIEW_TYPE = 'truevision-journal-truevision';
const NHAN_VIEW_TYPE = 'truevision-journal-nhan';
const HOM_VIEW_TYPE = 'truevision-journal-hom';
const TU_VIEW_TYPES = [[NHAN_VIEW_TYPE, 'Nhẫn', 'circle-dot'], [HOM_VIEW_TYPE, 'Mở hòm', 'package-open']];
const SIDEBAR_VIEW_TYPE = 'truevision-journal-sidebar';
// True Journal's mark: two drops of liquid pulling into one, a large one low and a small one rising off it, on
// Obsidian's 100x100 icon grid. Every look wears it; the Liquid look draws the glossy version (liquidLogo).
const ICON_ID = 'truevision-mark';
const ICON_DROP_PATH = 'M71.6 45.3C70.9 46.4 70.6 47.2 70.2 48.2C69.8 49.1 69.6 50 69.4 50.9C69.2 51.9 69 52.8 68.9 53.8C68.8 54.8 68.8 55.9 68.7 57C68.7 58.2 68.8 59.5 68.7 60.9C68.6 62.2 68.5 63.6 68.2 65.1C67.9 66.5 67.5 68 67 69.5C66.4 70.9 65.8 72.5 64.9 73.9C64.1 75.4 63.2 76.8 62 78.2C60.9 79.5 59.7 80.8 58.3 82C56.9 83.2 55.3 84.3 53.7 85.2C52.1 86.1 50.3 86.9 48.4 87.5C46.6 88.1 44.7 88.6 42.7 88.8C40.8 89.1 38.7 89.1 36.7 89C34.8 88.8 32.7 88.4 30.8 87.9C28.9 87.3 27 86.6 25.2 85.6C23.4 84.7 21.7 83.5 20.1 82.2C18.6 80.9 17.1 79.5 15.9 77.9C14.6 76.3 13.5 74.6 12.6 72.8C11.7 71 11 69.1 10.4 67.3C9.9 65.4 9.6 63.4 9.4 61.5C9.3 59.5 9.4 57.6 9.6 55.7C9.8 53.9 10.3 52 10.8 50.3C11.4 48.5 12.1 46.9 12.9 45.3C13.7 43.8 14.7 42.3 15.7 41C16.8 39.7 17.9 38.5 19.1 37.4C20.2 36.4 21.4 35.4 22.7 34.6C23.9 33.8 25.1 33.1 26.3 32.6C27.6 32 28.8 31.5 29.9 31.1C31.1 30.7 32.3 30.5 33.4 30.2C34.5 30 35.5 29.9 36.5 29.8C37.5 29.7 38.5 29.7 39.4 29.7C40.3 29.7 41.2 29.8 42 29.8C42.8 29.9 43.6 30 44.3 30C45.1 30 45.7 30.1 46.4 30C47.1 30 47.8 30 48.4 29.9C49.1 29.9 49.8 29.8 50.5 29.6C51.2 29.4 51.9 29.4 52.9 28.8C53.8 28.2 53.6 29.5 56.4 26.2C59.1 22.8 66.1 11.8 69.5 8.8C73 5.8 74.8 7.7 77.1 8C79.4 8.2 81.6 9.1 83.5 10.3C85.3 11.5 86.9 13.1 88.1 14.9C89.2 16.7 90.1 18.9 90.4 21.1C90.7 23.3 90.8 25.7 89.9 28.1C89 30.6 87.5 33.3 84.9 35.6C82.3 37.8 76.4 40.3 74.2 41.9C72 43.5 72.2 44.3 71.6 45.3Z';
// the light on it: a sheen on the large drop and a glint on the small one
const ICON_SHEEN_PATH = 'M40.6 40.3A12.5 7.2 -32 1 0 19.4 53.5A12.5 7.2 -32 1 0 40.6 40.3ZM74.6 18.8A4 4 0 1 0 66.6 18.8A4 4 0 1 0 74.6 18.8Z';
// one solid colour on the tabs and the ribbon, the light cut out of it
const ICON_SVG = `<path fill-rule="evenodd" fill="currentColor" d="${ICON_DROP_PATH}${ICON_SHEEN_PATH}"/>`;
// the side panel's larger mark: the drops in the journal's accent, the light in white
const ICON_STAR_ID = 'truevision-mark-star';
const ICON_STAR_SVG = `<path d="${ICON_DROP_PATH}" style="fill: var(--tvj-accent, var(--interactive-accent)); stroke: none"/>`
  + `<path d="${ICON_SHEEN_PATH}" style="fill: #ffffff; opacity: 0.45; stroke: none"/>`;
/** Each look's mark: [the tabs' and ribbon's one-colour mark, the side panel's mark]. One mark for every look now. */
const JOURNAL_MARKS = Object.fromEntries(['classic', 'graphite', 'volt', 'archive', 'voltChrome', 'liquid'].map((k) => [k, [ICON_SVG, ICON_STAR_SVG]]));
const DEFAULT_SETTINGS = { labDaysBy: 'day', wrappedSeen: '', wrappedSeed: '', folder: 'TrueVision Journal', groups: '', accounts: [], lastAccount: '', gymTarget: 3, journalTarget: 3, profileName: 'Trader', profileVerified: true, cardYouTube: '', cardTikTok: '', gifFolder: '', profileShow: {}, cardShow: {}, profileRankShown: '', lessonStatus: {}, musicSource: 'link', musicVolume: 1, musicPanel: 'lyrics', musicLinks: {}, radioTag: 'lofi', radioSaved: [], profileTag: '', accountInfo: {}, payouts: [], maxTradesPerDay: 3, cardSkin: 'classic', cardAnimate: true, cardTextColor: 'auto', cardTextCustom: '#FF6B9D', theme: 'auto', pair: 'auto', accent: 'auto', language: 'auto', typeStyle: 'system', shapeStyle: 'soft', uiLook: 'classic', neoAccent: 'mint', neoScheme: 'graphite', voltFlavor: 'matte', ytdlp: 'yt-dlp', ffmpeg: 'ffmpeg', videoFormat: 'bv*+ba/b', introStyle: 'motion' };
const NO_ACCOUNT = 'No account';
// What a 1.0 price move is worth per contract (futures) or per 1.00 lot (CFD), in dollars.
// Futures values are the exchanges' contract multipliers. CFD values are the contract sizes prop firms such as
// FTMO and The5ers use on MetaTrader for instruments quoted in US dollars: forex 100,000 units, gold 100 oz,
// silver 5,000 oz, cash indices and crypto 1. Firms can differ on indices, oil and crypto, so the form lets the
// number be changed: the platform's "Contract size" (MT5 → Symbols → Specification) is the reference.
// Pairs not quoted in USD (USDJPY, EURGBP, GER40 …) pay out in another currency: use the manual P&L for those.
const INSTRUMENTS = {
  futures: { NQ: 20, MNQ: 2, ES: 50, MES: 5, GC: 100, MGC: 10, YM: 5, MYM: 0.5, RTY: 50, M2K: 5, CL: 1000, MCL: 100, SI: 5000 },
  cfd: { XAUUSD: 100, XAGUSD: 5000, EURUSD: 100000, GBPUSD: 100000, AUDUSD: 100000, NZDUSD: 100000, NAS100: 1, US100: 1, SP500: 1, US500: 1, US30: 1, BTCUSD: 1, ETHUSD: 1 },
};
/** The multiplier for a symbol in a market, ignoring a broker suffix such as ".cash" or "m"; null if unknown. */
function instrumentValue(market, symbol) {
  const table = INSTRUMENTS[market] || {};
  const key = String(symbol || '').toUpperCase().trim();
  if (table[key]) return table[key];
  const base = Object.keys(table).find((k) => key.startsWith(k) && /^[.\-_A-Z]{0,6}$/.test(key.slice(k.length)) && market === 'cfd');
  return base ? table[base] : null;
}

