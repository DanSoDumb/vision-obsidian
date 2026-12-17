# Vision Journal

A quiet, local-first trade journal for Obsidian. Every trade is stored as a standard Markdown note in your vault with structured frontmatter, so your data remains portable and readable even without the plugin.

## Screenshots

![Dashboard](screenshots/1-dashboard.png)
![Journal](screenshots/2-journal.png)
![Analytics](screenshots/3-analytics.png)
![Calendar](screenshots/4-calendar.png)
![Share card](screenshots/5-share-card.png)
![Study](screenshots/6-study.png)

On a phone:

<img src="screenshots/phone-dashboard.png" width="240"> <img src="screenshots/phone-journal.png" width="240"> <img src="screenshots/phone-study.png" width="240">

## Press kit

Logos, the intro teaser and the milestone cards are in [`press-kit/`](press-kit). The screenshots are in [`screenshots/`](screenshots).

![Vision intro](press-kit/elements/vision-intro-teaser.gif)

<img src="press-kit/elements/payout-milestone-5k.png" width="200"> <img src="press-kit/elements/first-payout.png" width="200"> <img src="press-kit/elements/first-evaluation-passed.png" width="200"> <img src="press-kit/elements/payout-milestone-10k.png" width="200">

## Features

- **Markdown-native trade log:** Log trades with entry, exit, size, fees, account, session, setups, mistakes, feelings, grade, and plan-adherence notes stored directly in your vault.
- **CSV & broker imports:** Import executions from Tradovate, TopstepX, NinjaTrader, Rithmic, Sierra Chart, TradingView, cTrader, MetaTrader, IBKR, Bybit, Hyperliquid, Blofin, and more, with timezone conversion.
- **Dashboard & analytics:** Track net P&L, expectancy, win rate, R-multiples, drawdown, consistency rules, durations, setups, and trading activity calendars.
- **Prop firm & funded account tracker:** Monitor evaluation phases, trailing drawdowns, daily loss limits, and funded payout rules across futures and CFD accounts.
- **Shareable trade & period cards:** Export trade, daily, weekly, monthly, and custom range summary cards as PNG images or WebM/GIF animations, or share a structured review package with mentors.
- **Daily, Weekly & Study reviews:** Structured review prompts, lesson notes, Excalidraw/Markdown links, and a companion Session sidebar panel with checklist and economic calendar.
- **Themes & languages:** Glass, light/dark, solid, and animated shader backdrops with English and Vietnamese interface translations.

## Installation

### From Obsidian Community Plugins
1. Open **Settings → Community plugins → Browse**.
2. Search for **Vision** and click **Install**, then **Enable**.

### Manual installation
1. Download `main.js`, `manifest.json`, and `styles.css` from the latest [GitHub release](https://github.com/DanSoDumb/vision-obsidian/releases/latest).
2. Create `.obsidian/plugins/vision-journal/` inside your vault and copy those three files into it.
3. Reload Obsidian and enable **Vision** under **Settings → Community plugins**.

## Network Usage & External Services Disclosure

Vision keeps all trade notes, reviews, accounts, and plugin settings offline inside your vault by default. Network requests are only sent when you actively open or use optional online features:

- **Market price charts (trade detail & trade cards):**
  - **Yahoo Finance** (`https://query1.finance.yahoo.com`) is queried on demand when you open the **Chart** tab for a trade to display historical OHLCV bars.
  - **Databento** (`https://hist.databento.com`) is queried only if you configure your own Databento API key in **Settings** and request 1-second futures bars.
- **TradingView sync (optional):**
  - If you configure TradingView credentials/API settings, Vision communicates with your configured endpoint (`https://tv.api.tradingview.com` or your saved endpoint) using your API key.
- **Economic calendar (optional):**
  - **ForexFactory** (`https://nfs.faireconomy.media/ff_calendar_thisweek.json`) is fetched at most once per day when the calendar view/sidebar widget is used.
- **TrueVision › News (only when you open the News tab):**
  - The Forex Factory calendar above, and public headline feeds from **Bloomberg** (`https://feeds.bloomberg.com`), **CNBC** (`https://www.cnbc.com`), **MarketWatch** (`https://feeds.content.dowjones.io`), **BBC** (`https://feeds.bbci.co.uk`), the **Federal Reserve** (`https://www.federalreserve.gov`) and **Reuters** headlines through **Google News** (`https://news.google.com`). Nothing from your journal is sent.
- **TrueVision (optional):**
  - If you enter a TrueVision server and key in **Settings**, the TrueVision screen and the day's plan request market data from that server, sending your key.
- **Media, cover art & lyrics in Study / Music / Backgrounds (optional):**
  - **YouTube** (`https://www.youtube.com/oembed`, `https://i.ytimg.com`), **SoundCloud** (`https://soundcloud.com/oembed`), and **TikTok** (`https://www.tiktok.com/oembed`) public oEmbed/thumbnail endpoints when you paste a video or track link.
  - **Radio Browser** (`https://de1.api.radio-browser.info`) when browsing study radio stations.
  - **LRCLIB** (`https://lrclib.net`) when loading synced lyrics for a track.

## Desktop-Only External Files & Tools (Optional)

On desktop systems, Vision supports optional integrations that are completely disabled on mobile:

- **External export folder:** You can optionally pick a folder outside your vault (`gifFolder`) to save exported trade cards and videos.
- **Local media tools (`yt-dlp` / `ffmpeg`):** If installed and enabled in Settings on desktop, Vision invokes these user-configured executables (without shell invocation) to download video-link backgrounds or render/crop trade-card MP4 clips.
- **macOS window chrome:** When edge-hiding mode is toggled on macOS desktop, Vision adjusts Obsidian's native window traffic-light button visibility via Electron.

## Typography & Third-Party Licenses

Vision embeds three open-source variable typefaces licensed under the **SIL Open Font License 1.1**:
- **Inter** (`InterVariable.woff`)
- **Inter Tight** (`InterTight.ttf`)
- **Geist Mono** (`GeistMono-Variable.woff2`)

Full license texts are stored in `plugin/fonts/*-OFL.txt`.

## License

[MIT](LICENSE)
