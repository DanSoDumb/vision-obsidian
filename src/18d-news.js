// ---------- market news: public RSS headlines, tagged by sector and impact, and a lean counted from their words ----------

// `keep` is how long a feed's headlines are asked for; the Google News ones fill the week and the month on the first load
const NEWS_FEEDS = [
  ['Bloomberg', 'https://feeds.bloomberg.com/markets/news.rss'],
  ['CNBC', 'https://www.cnbc.com/id/100003114/device/rss/rss.html'],
  ['MarketWatch', 'https://feeds.content.dowjones.io/public/rss/mw_topstories'],
  ['BBC', 'https://feeds.bbci.co.uk/news/business/rss.xml'],
  ['Federal Reserve', 'https://www.federalreserve.gov/feeds/press_all.xml'],
  ['Reuters', 'https://news.google.com/rss/search?q=site:reuters.com+markets+when:30d&hl=en-US&gl=US&ceid=US:en'],
  ['', 'https://news.google.com/rss/search?q=stock+market+when:7d&hl=en-US&gl=US&ceid=US:en'],
];
const NEWS_DAYS = 31; // headlines older than this are dropped
const NEWS_MOST = 1500;

const NEWS_SECTORS = [
  ['Rates & Fed', /\b(fed|federal reserve|fomc|powell|interest rates?|rate (cut|hike|decision)s?|inflation|cpi|ppi|pce|treasur(y|ies)|yields?|bonds?|central bank|ecb|payrolls?|jobs report|unemployment|gdp)\b/i],
  ['Tech & AI', /\b(tech|technology|ai|artificial intelligence|chips?|chipmakers?|semiconductors?|nvidia|apple|microsoft|alphabet|google|amazon|meta|tesla|openai|software|nasdaq)\b/i],
  ['Energy', /\b(oil|crude|opec\+?|natural gas|lng|energy|exxon|chevron|refiner(y|ies))\b/i],
  ['Financials', /\b(banks?|banking|jpmorgan|goldman|morgan stanley|citigroup|insurers?|private credit|lenders?|brokerages?)\b/i],
  ['Health care', /\b(drugs?|drugmakers?|pharma|pharmaceuticals?|health ?care|fda|biotech|pfizer|lilly|vaccines?)\b/i],
  ['Consumer', /\b(retail(ers?)?|consumers?|spending|walmart|target|costco|restaurants?|automakers?|housing|home ?builders?|mortgages?)\b/i],
  ['Industrials & Defense', /\b(tariffs?|trade (war|deal)|manufactur\w+|factory|factories|boeing|defense|military|war|airlines?|shipping|steel)\b/i],
  ['Metals & Crypto', /\b(gold|silver|copper|bitcoin|crypto\w*|ether|stablecoins?)\b/i],
  ['Broad market', /\b(stocks?|stock market|wall street|s&p( 500)?|dow|nasdaq|russell|equit(y|ies)|markets?|investors?|futures)\b/i],
];

// direction for US stocks. Phrases come first and are used up, so "inflation cools" is not also read for its single words
const NEWS_PHRASES = [
  [/\b(inflation|cpi|yields?|prices?|oil)\b[^.,;:]{0,20}\b(cools?|cooled|eases?|eased|slows?|slowed|falls?|fell|drops?|dropped)\b/i, 1],
  [/\b(inflation|yields?|oil|unemployment|jobless claims)\b[^.,;:]{0,20}\b(accelerat\w+|rises?|rose|surges?|surged|jumps?|jumped|spikes?|spiked|soars?|soared)\b/i, -1],
  [/\brate cuts?\b|\bcuts? (interest )?rates?\b/i, 1],
  [/\brate hikes?\b|\b(raises?|hikes?) (interest )?rates?\b/i, -1],
  [/\b(trade deal|cease-?fire|record high|all-time high|soft landing)\b/i, 1],
  [/\b(trade war|sell-?off|bear market|government shutdown)\b/i, -1],
];
const NEWS_UP = /\b(rall(y|ies|ied)|surg(e|es|ed|ing)|jumps?|jumped|soar(s|ed|ing)?|gains?|gained|rises?|rose|climbs?|climbed|rebounds?|rebounded|beats?|upgrade[sd]?|boom(s|ing)?|optimism|stimulus|dovish|recovery)\b/gi;
const NEWS_DOWN = /\b(plunge[sd]?|slump(s|ed)?|tumble[sd]?|sinks?|sank|falls?|fell|drops?|dropped|slides?|slid|crash(es|ed)?|recession|layoffs?|downgrade[sd]?|misses|missed|warns?|warned|warnings?|fears?|worr(y|ies|ied)|concerns?|sanctions?|tariffs?|war|default|bankruptcy|hawkish|losses|weigh(s|ing)?)\b/gi;
const NEWS_HIGH = /\b(fed|federal reserve|fomc|powell|interest rates?|rate (cut|hike|decision)s?|inflation|cpi|pce|payrolls?|jobs report|gdp|tariffs?|trade war|war|recession|government shutdown|opec)\b/i;
const NEWS_MEDIUM = /\b(earnings|results|guidance|forecast|outlook|nvidia|apple|microsoft|alphabet|amazon|meta|tesla|jpmorgan|merger|acquisition|ipo|layoffs?|downgrade[sd]?|upgrade[sd]?)\b/i;
const NEWS_WEIGHT = { High: 3, Medium: 2, Low: 1 };
const NEWS_WINDOWS = [['day', 1], ['week', 7], ['month', 30]];
const NEWS_LEAN_AT = 0.15; // closer to even than this is balanced
const NEWS_LEAN_NEEDS = 5; // and fewer headlines with a direction than this say nothing

function newsText(s) {
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (all, e) => {
      if (e[0] !== '#') return named[e.toLowerCase()] ?? all;
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    })
    .replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
}

/** An RSS feed's items -> [{ title, link, at (ms), source }]. `source` '' takes the one the feed names per item. */
function readNewsFeed(xml, source) {
  const out = [];
  for (const [, body] of String(xml || '').matchAll(/<item[\s>]([\s\S]*?)<\/item>/g)) {
    const tag = (name) => { const m = body.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`)); return m ? newsText(m[1]) : ''; };
    const from = tag('source'), link = tag('link'), at = Date.parse(tag('pubDate'));
    let title = tag('title');
    if (from && title.endsWith(` - ${from}`)) title = title.slice(0, -from.length - 3); // Google News repeats the source
    if (title && Number.isFinite(at) && /^https?:\/\//i.test(link)) out.push({ title, link, at, source: source || from || 'News' });
  }
  return out;
}

/** What one headline says: { sectors, impact, dir (-1, 0, 1), words (the ones that decided dir) }. */
function newsScore(title) {
  let rest = String(title || ''), sum = 0;
  const words = [];
  for (const [re, sign] of NEWS_PHRASES) {
    const m = rest.match(re);
    if (!m) continue;
    sum += sign; words.push([m[0].toLowerCase(), sign]);
    rest = rest.replace(m[0], ' ');
  }
  for (const [re, sign] of [[NEWS_UP, 1], [NEWS_DOWN, -1]]) {
    for (const m of rest.match(re) || []) { sum += sign; words.push([m.toLowerCase(), sign]); }
  }
  return {
    sectors: NEWS_SECTORS.filter(([, re]) => re.test(title)).map(([name]) => name),
    impact: NEWS_HIGH.test(title) ? 'High' : NEWS_MEDIUM.test(title) ? 'Medium' : 'Low',
    dir: Math.sign(sum), words,
  };
}

/** Kept and fresh headlines together: newest first, one per title, market ones only, none older than NEWS_DAYS. */
function mergeNews(kept, fresh, now = Date.now()) {
  const seen = new Set(), out = [];
  for (const n of [...(fresh || []), ...(kept || [])].sort((a, b) => b.at - a.at)) {
    const key = n.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (seen.has(key) || now - n.at > NEWS_DAYS * 86400000 || n.at - now > 86400000 || !newsScore(n.title).sectors.length) continue;
    seen.add(key);
    out.push(n);
  }
  return out.slice(0, NEWS_MOST);
}

/** The lean of a set of scored headlines: heavier ones count more. score is -1 (all down) to 1 (all up), or null. */
function newsLean(scored) {
  let up = 0, down = 0, sum = 0, of = 0;
  for (const n of scored) {
    if (!n.dir) continue;
    if (n.dir > 0) up++; else down++;
    sum += n.dir * NEWS_WEIGHT[n.impact]; of += NEWS_WEIGHT[n.impact];
  }
  if (up + down < NEWS_LEAN_NEEDS) return { score: null, side: 'none', up, down, total: scored.length };
  const score = Math.round((sum / of) * 100) / 100;
  return { score, side: score > NEWS_LEAN_AT ? 'long' : score < -NEWS_LEAN_AT ? 'short' : 'balanced', up, down, total: scored.length };
}

/** Everything the News screen shows: each window's lean, and for the chosen window the sectors and headlines. */
function newsBook(items, window = 'day', now = Date.now()) {
  const scored = (items || []).map((n) => ({ ...n, ...newsScore(n.title) }));
  const within = (days) => scored.filter((n) => now - n.at <= days * 86400000);
  const leans = Object.fromEntries(NEWS_WINDOWS.map(([key, days]) => [key, newsLean(within(days))]));
  const list = within((NEWS_WINDOWS.find(([k]) => k === window) || NEWS_WINDOWS[0])[1]);
  const sectors = NEWS_SECTORS.map(([name]) => ({ name, ...newsLean(list.filter((n) => n.sectors.includes(name))) }))
    .filter((s) => s.total).sort((a, b) => b.total - a.total);
  return { leans, sectors, list };
}
