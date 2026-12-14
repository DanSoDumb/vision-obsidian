// List prices of the firms' plans, before discount codes, checked 2026-10-27: on the firms' own sites (MyFundedFutures,
// Legends, The5ers: the struck-through list price, not the promotion) and help centers (Topstep, Tradeify,
// FundedNext), Lucid's plan picker (its default options: DLL on, EOD; other options add a fee, so they are left out),
// and review sites that agree with each other otherwise. Apex blocks Vietnam, so it is not here yet. Per firm: { <plan name, or its name before " · ">: { per: 'month' | 'once',
// currency, activation (one fee, or { <size>: fee }), sizes: { <account size>: price } } }, or paths: { <path name>:
// { activation, sizes } } for a firm that sells a plan more than one way. The card says when.
const PLAN_PRICES = {
  checked: '2026-10-27',
  firms: {
    // Topstep sells each Combine two ways: a lower monthly price and an activation fee when funded, or a higher
    // monthly price and no activation fee
    // (help.topstep.com). With a daily loss limit added at purchase (DLL On), the No activation fee Combine is $10 /
    // $20 / $30 a month cheaper (the Responsible Trading Discount); the Standard price stays the same.
    'Topstep': {
      'Trading Combine · DLL On': { per: 'month', paths: {
        'Standard': { activation: 149, sizes: { 50000: 49, 100000: 99, 150000: 199 } },
        'No activation fee': { activation: 0, sizes: { 50000: 85, 100000: 129, 150000: 199 } },
      } },
      'Trading Combine': { per: 'month', paths: {
        'Standard': { activation: 149, sizes: { 50000: 49, 100000: 99, 150000: 199 } },
        'No activation fee': { activation: 0, sizes: { 50000: 95, 100000: 149, 150000: 229 } },
      } },
    },
    'Tradeify': {
      'Growth': { per: 'once', sizes: { 25000: 99, 50000: 145, 100000: 255, 150000: 369 } },
      'Select Flex': { per: 'once', sizes: { 25000: 109, 50000: 165, 100000: 265, 150000: 369 } },
      'Select Daily': { per: 'once', sizes: { 25000: 109, 50000: 165, 100000: 265, 150000: 369 } },
      'Lightning Funded': { per: 'once', sizes: { 25000: 345, 50000: 492, 100000: 660, 150000: 796 } },
    },
    'Take Profit Trader': { 'Standard': { per: 'month', activation: 130, sizes: { 25000: 150, 50000: 170, 75000: 245, 100000: 330, 150000: 360 } } },
    'FundedNext Futures': {
      'Rapid Pro': { per: 'once', sizes: { 25000: 159.98, 50000: 299.98, 100000: 499.98 } },
      'Rapid Daily': { per: 'once', sizes: { 25000: 159.98, 50000: 299.98, 100000: 499.98 } },
      'Futures Flex': { per: 'once', checked: '2026-12-04', sizes: { 50000: 141.99, 100000: 273.99, 150000: 490.99 } },
    },
    'FTMO': {
      '2-Step': { per: 'once', currency: 'EUR', sizes: { 10000: 89, 25000: 250, 50000: 345, 100000: 540, 200000: 1080 } },
      '1-Step': { per: 'once', currency: 'EUR', sizes: { 10000: 79, 25000: 199, 50000: 319, 100000: 499, 200000: 999 } },
    },
    'FTMO Futures': {
      'Growth': { per: 'month', sizes: { 50000: 119, 100000: 169, 150000: 229 } },
      'Pro': { per: 'month', sizes: { 50000: 139, 100000: 199, 150000: 269 } },
    },
    // Bulenox: one-time prices from bulenox.com/accounts-pricing (2026-10-29), the same for Trailing and EOD; the
    // Qualification's Master activation fee from third-party summaries (they disagree; quantvps.com's table is used).
    // Fast Track has no activation fee; Momentum's Master is free.
    'Bulenox': {
      'Qualification Trailing': { per: 'once', activation: { 25000: 143, 50000: 148, 100000: 248, 150000: 498 }, sizes: { 25000: 145, 50000: 175, 100000: 215, 150000: 325 } },
      'Qualification EOD': { per: 'once', activation: { 25000: 143, 50000: 148, 100000: 248, 150000: 498 }, sizes: { 25000: 145, 50000: 175, 100000: 215, 150000: 325 } },
      'Fast Track Trailing': { per: 'once', sizes: { 25000: 338, 50000: 488, 100000: 648, 150000: 788 } },
      'Fast Track EOD': { per: 'once', sizes: { 25000: 338, 50000: 488, 100000: 648, 150000: 788 } },
      'Momentum Trailing': { per: 'once', sizes: { 25000: 94, 50000: 143, 100000: 248, 150000: 358 } },
      'Momentum EOD': { per: 'once', sizes: { 25000: 94, 50000: 143, 100000: 248, 150000: 358 } },
    },
    // Added 2026-12-04. TradeDay (tradeday.com), FundedNext's Flex (fundednext.com/futures) and Phidias' Express to
    // Live 25K (phidiaspropfirm.com) from the firms' pages, the regular price beside the sale. Alpha Futures (search
    // results quoting its pages; the site did not open; Zero 50K left out, sources disagree).
    'TradeDay': {
      'Fast Pass': { per: 'once', checked: '2026-12-04', sizes: { 25000: 173, 50000: 248, 100000: 498, 150000: 725 } },
      'Quick Pay · EOD': { per: 'once', checked: '2026-12-04', sizes: { 25000: 124, 50000: 174, 100000: 298, 150000: 440 } },
      'Quick Pay · Intraday': { per: 'once', checked: '2026-12-04', sizes: { 25000: 99, 50000: 124, 100000: 248, 150000: 398 } },
    },
    // Earn2Trade's regular monthly price (the page showed 50% off), read 2026-12-08; the activation fee is LiveSim's
    'Earn2Trade': { 'Trader Career Path': { per: 'month', checked: '2026-12-08', activation: 139, sizes: { 25000: 150, 50000: 190, 100000: 350 } } },
    'Phidias Propfirm': { 'Express to Live': { per: 'once', checked: '2026-12-04', sizes: { 25000: 277 } } },
    'FFN': { 'Steady (Rithmic)': { per: 'once', sizes: { 50000: 229 } } },
    'MyFundedFutures': {
      'Builder': { per: 'once', sizes: { 25000: 105, 50000: 153, 100000: 282, 150000: 398 } },
      'Pro': { per: 'once', sizes: { 50000: 265, 100000: 401, 150000: 557 } },
      'Rapid': { per: 'once', sizes: { 25000: 145, 50000: 209, 100000: 356, 150000: 463 } },
      'Rapid EOD': { per: 'once', sizes: { 25000: 145, 50000: 225 } },
    },
    'Lucid Trading': {
      'LucidPro · DLL On': { per: 'once', sizes: { 25000: 108, 50000: 172, 100000: 272, 150000: 365 } },
      'LucidFlex · DLL On': { per: 'once', sizes: { 25000: 65, 50000: 115, 100000: 215, 150000: 323 } },
      'LucidDaily · DLL On, EOD Eval': { per: 'once', sizes: { 25000: 86, 50000: 122, 100000: 200, 150000: 286 } },
      'LucidDirect': { per: 'once', sizes: { 25000: 329, 50000: 515, 100000: 700, 150000: 836 } },
    },
    'The5ers': {
      'High Stakes': { per: 'once', sizes: { 2500: 19, 5000: 35, 10000: 69, 25000: 176, 50000: 249, 100000: 405 } },
      'Pro Growth': { per: 'once', sizes: { 5000: 52, 10000: 98, 20000: 189 } },
      'Hyper Growth': { per: 'once', checked: '2026-12-04', sizes: { 5000: 260, 10000: 450, 20000: 850 } }, // review sites that agree, 2026-12-04
      'Bootcamp': { per: 'once', activation: 50, sizes: { 20000: 22 } },
    },
    // Added 2026-10-29 from the firms' own pages, found by search: FundedNext's Stellar 2-Step page (its help center
    // lists the 200K at $999.99, the page at $1,099.99: the page is used), FundingPips' 2-Step pages (their own price
    // data), FXIFY's 2-Phase Pro page and The5ers' futures page ($59, refunded on the third payout).
    'FundedNext': { 'Stellar 2-Step': { per: 'once', sizes: { 6000: 59.99, 15000: 119.99, 25000: 199.99, 50000: 299.99, 100000: 549.99, 200000: 1099.99 } } },
    'The5ers Futures': { 'Futures': { per: 'once', sizes: { 25000: 59 } } },
  },
};

/** Sales the firms show on their own sites (no affiliate codes): { plan (a price-list plan name), percent off, code, checked,
 *  until (the firm's end date, when it names one) }. A sale with no end date is dropped DEAL_DAYS after it was checked. */
const FIRM_DEALS = {
  'Earn2Trade': [{ plan: 'Trader Career Path', percent: 50, code: 'GETACCESS', checked: '2026-12-08' }], // earn2trade.com/non-us/trader-career-path
};
const DEAL_DAYS = 30;

/** The best sale running today (YYYY-MM-DD) on a challenge, with the price after it, or null. */
function planDeal(firmName, ch, price, today = isoDay(new Date())) {
  if (!price) return null;
  const name = planName(ch);
  const runs = (d) => (d.until ? today <= d.until : (Date.parse(today) - Date.parse(d.checked)) / 86400000 <= DEAL_DAYS);
  const best = (FIRM_DEALS[firmName] || []).filter((d) => (name === d.plan || name.startsWith(`${d.plan} · `)) && runs(d)).sort((a, b) => b.percent - a.percent)[0];
  return best ? { ...best, price: { ...price, amount: Math.round(price.amount * (100 - best.percent)) / 100 } } : null;
}

/** The plan behind a challenge in the price list, or null. */
function pricePlan(firmName, ch) {
  const plans = PLAN_PRICES.firms[firmName];
  if (!plans) return null;
  const name = planName(ch);
  const key = Object.keys(plans).find((k) => name === k || name.startsWith(`${k} · `));
  return key ? plans[key] : null;
}
/** The ways a plan is sold (Topstep: Standard, No activation fee), or [] when it is sold one way. */
const pricePaths = (firmName, ch) => { const plan = pricePlan(firmName, ch); return plan && plan.paths ? Object.keys(plan.paths) : []; };
/** A plan's list price at one size, on one of its price paths (the first when none is named): { amount, per,
 *  currency, activation, path, checked }, or null when it is not on the list. */
function planPrice(firmName, ch, path) {
  const plan = pricePlan(firmName, ch);
  if (!plan) return null;
  const names = plan.paths ? Object.keys(plan.paths) : [];
  const way = plan.paths ? plan.paths[names.includes(path) ? path : names[0]] : plan;
  const amount = way.sizes[ch.size];
  const activation = typeof way.activation === 'object' ? way.activation[ch.size] : way.activation;
  return amount === undefined ? null : { amount, per: plan.per, currency: plan.currency || 'USD', activation: activation || 0, path: plan.paths ? (names.includes(path) ? path : names[0]) : '', checked: plan.checked || PLAN_PRICES.checked };
}
/** "$99/mo", "€345", "$159.98". */
const priceText = (p) => `${p.currency === 'EUR' ? '€' : '$'}${Number(p.amount).toLocaleString('en-US', { maximumFractionDigits: 2 })}${p.per === 'month' ? '/mo' : ''}`;
