// TrueVision's brief: the Option API book read the way "The Range" lessons read it. Pure: no DOM, no network.
// tvBrief(book) -> what kind of session the book describes, which model fits, the few levels that matter, and 2-3 plans.
// It reads dealer positioning and volatility only. It cannot see VIX, the order flow or the tape, so what it cannot read
// goes to the checklist, and its strength never goes above "3 of 3 signals agree": it is a thinking aid, not a signal.

/** A sentence with its numbers: the template (English, with {a} {b}...) goes through tx(), then the numbers go in. */
const bt = (text, vars = {}) => Object.entries(vars).reduce((s, [k, v]) => s.split(`{${k}}`).join(String(v)), tx(text));

// the name of a level -> what it is for a trader, and how much it counts before distance and size are weighed in
const TV_BRIEF_ROLES = {
  'Zero gamma': ['pivot', 6], 'Short gamma': ['accelerator', 4.5], 'Long gamma': ['pin', 4], 'Put wall': ['wall', 3.5], 'Call wall': ['wall', 3.5],
  'Magnet': ['magnet', 3], 'Hau flip': ['pivot', 3], 'Gamma call': ['wall', 2.5], 'Gamma put': ['wall', 2.5], 'Flip': ['pivot', 2],
};
const TV_ROLE_NOTES = {
  pivot: 'The regime line: above it dealers cap moves, below it they chase.', accelerator: 'Moves through it speed up (Hau).',
  pin: 'Hau pin: price tends to settle at the most long-gamma strike.', wall: 'A reaction level, not a hard stop.',
  magnet: 'Price may drift here; it is not a pull.', edge: 'The edge of the expected move (about 1σ).',
};

/** The levels a trader should look at, high to low: [{ name, names, role, etf, future, pts, pct, strength, note }].
 *  `px` puts an ETF price on the future; `em` is the expected move in ETF dollars. At most 6, at least 3 when the book has them. */
function tvBriefLevels(book, o, px, em) {
  const spot = book.spot, top = o.nodes[0], edges = [];
  const t0 = o.term[0];
  const lo = t0 && t0.low !== null ? t0.low : spot - em, hi = t0 && t0.high !== null ? t0.high : spot + em;
  edges.push({ name: 'Edge', etf: lo, role: 'edge', base: 3, strength: 0 }, { name: 'Edge', etf: hi, role: 'edge', base: 3, strength: 0 });
  const cand = [...(book.levels || []).filter((l) => TV_BRIEF_ROLES[l.name] && l.etf > 0).map((l) => ({ name: l.name, etf: l.etf, role: TV_BRIEF_ROLES[l.name][0], base: TV_BRIEF_ROLES[l.name][1], strength: l.strength || 0 })), ...edges];
  if (top && top.k > 0) cand.push({ name: 'Magnet', etf: top.k, role: 'magnet', base: 3, strength: 5 });
  const score = (c) => c.base + c.strength * 0.5 - Math.abs(c.etf - spot) / em;
  const near = cand.filter((c) => Math.abs(c.etf - spot) <= (c.name === 'Zero gamma' ? 5 : 3) * em).sort((a, b) => score(b) - score(a));
  const picked = [], gap = Math.max(1, spot * 0.002);
  for (const c of near.length >= 3 ? near : cand.sort((a, b) => score(b) - score(a))) {
    const same = picked.find((p) => Math.abs(p.etf - c.etf) <= gap);
    if (same) { if (!same.names.includes(c.name)) same.names.push(c.name); same.strength = Math.max(same.strength, c.strength); continue; }
    if (picked.length < 6) picked.push({ ...c, names: [c.name] });
  }
  return picked.sort((a, b) => b.etf - a.etf).map((p) => {
    const names = p.names.filter((n) => n !== 'Edge'), name = names[0] || 'Edge';
    const role = p.names.includes('Zero gamma') ? 'pivot' : p.role;
    const f = px(p.etf);
    return { name, names: names.length ? names : ['Edge'], role, etf: Math.round(p.etf * 100) / 100, future: book.ratio ? f : null, pts: Math.round((f - px(spot)) * 100) / 100,
      pct: Math.round(((p.etf - spot) / spot) * 10000) / 100, strength: p.strength, note: TV_ROLE_NOTES[role] };
  });
}

/** The brief for a TrueVision book ({ spot, ratio, future, levels, em, opt }); null without the Option API book or a spot. */
function tvBrief(book) {
  const o = book && book.opt;
  if (!o || !(book.spot > 0)) return null;
  const spot = book.spot, ratio = book.ratio || null, fut = book.future || '';
  const em = book.em > 0 ? book.em : (o.term[0] && o.term[0].em > 0 ? o.term[0].em : spot * 0.015);
  const px = (x) => (ratio ? futTick(fut, x * ratio) : Math.round(x * 100) / 100);
  const fmt = (x) => (x === null || x === undefined ? '—' : x.toLocaleString('en-US', { maximumFractionDigits: 2 }));
  const levels = tvBriefLevels(book, o, px, em);
  const unit = ratio ? fut : (book.ticker || '');
  const at = (l) => (l ? (ratio ? l.future : l.etf) : null);
  const zero = levels.find((l) => l.names.includes('Zero gamma'));
  const above = levels.filter((l) => l.etf > spot).reverse(), below = levels.filter((l) => l.etf < spot);
  const edgeLo = px(o.term[0] && o.term[0].low !== null ? o.term[0].low : spot - em), edgeHi = px(o.term[0] && o.term[0].high !== null ? o.term[0].high : spot + em);
  const emPts = Math.round(px(spot + em) - px(spot));

  // 1. Regime: net GEX and where spot stands against zero gamma. They have to agree, or the session is undecided.
  const sign = o.regime.sign, vs = o.regime.vsZero;
  const nearZero = zero && Math.abs(spot - zero.etf) / spot < 0.0015;
  let kind;
  if (vs === 'at' || nearZero || !sign) kind = 'zero';
  else if (sign === 'negative' && vs !== 'above') kind = 'short';
  else if (sign === 'positive' && vs !== 'below') kind = 'long';
  else kind = 'zero';
  const why = [];
  if (sign) why.push(bt('Net GEX {a}', { a: tvMoney(o.totals.gex) }));
  if (vs) why.push(tx(`spot ${vs} zero gamma`));
  let agree = 1;
  if (o.hau && o.hau.flip > 0 && kind !== 'zero') {
    const hauSays = spot > o.hau.flip ? 'long' : 'short';
    if (hauSays === kind) why.push(bt('Hau flip {a} agrees', { a: fmt(o.hau.flip) }));
    else { agree = 0; why.push(bt('Hau flip {a} disagrees: trust the classic walls less', { a: fmt(o.hau.flip) })); }
  }

  // 2. Narrative: wide or narrow, from IV rank, IV percentile and the term. IV gives range, not direction.
  let wide = 0, narrow = 0;
  const nw = [], r = o.ivRank;
  if (r && r.pct !== null) { if (r.pct >= 80) { wide++; nw.push(bt('IV percentile {a}: high', { a: r.pct })); } else if (r.pct <= 30) { narrow++; nw.push(bt('IV percentile {a}: low', { a: r.pct })); } }
  if (r && r.rank !== null) { if (r.rank >= 50) { wide++; nw.push(bt('IV rank {a} is already high', { a: r.rank })); } else if (r.rank <= 25) { narrow++; nw.push(bt('IV rank {a}: low', { a: r.rank })); } }
  if (o.shape === 'inverted') { wide++; nw.push(tx('Term inverted: the market pays up for now')); } else if (o.shape === 'normal' || o.shape === 'contango') { narrow++; nw.push(tx('Term normal: calm and mean-reverting')); }
  if (kind === 'short') { wide++; nw.push(tx('Short gamma widens the range (about 1.6x in the data)')); } else if (kind === 'long') { narrow++; nw.push(tx('Long gamma caps the range')); }
  const nkind = wide - narrow >= 2 ? 'wide' : narrow - wide >= 2 ? 'narrow' : 'mixed';

  // 3. Model and bias. Model 01 is short gamma, 02 sits on zero gamma, 03 is long gamma.
  const model = kind === 'short' ? '01' : kind === 'long' ? '03' : '02';
  const side = kind === 'short' ? 'follow' : kind === 'long' ? 'fade' : 'wait';
  const lean = kind === 'short' ? 'down' : 'none';
  let strength = kind === 'zero' ? 1 : 2;
  const fits = (kind === 'short' && nkind === 'wide') || (kind === 'long' && nkind === 'narrow');
  const clashes = (kind === 'short' && nkind === 'narrow') || (kind === 'long' && nkind === 'wide');
  if (fits) strength++; if (clashes) strength--; if (!agree) strength--;
  strength = Math.max(1, Math.min(3, strength));
  const bwhy = [];
  if (kind === 'short') bwhy.push(tx('GEX gives the range, not the direction: it is down only if VIX confirms'));
  if (clashes) bwhy.push(tx(kind === 'short' ? 'The volatility read is calm: this may be a false calm' : 'The volatility read is wide: fades are riskier'));
  if (!agree) bwhy.push(tx('Hau and the classic levels disagree'));

  // 4. Plans, in the future's prices (the ETF's when there is no ratio).
  // a stop sits at the next level beyond the entry when that is close; otherwise a third of the expected move past it
  const stopBeyond = (entry, dir) => { const next = (dir > 0 ? above : below).find((l) => (dir > 0 ? l.etf > entry.etf : l.etf < entry.etf) && Math.abs(l.etf - entry.etf) > em * 0.1 && Math.abs(l.etf - entry.etf) <= em * 0.6); return next ? at(next) : px(entry.etf + dir * em * 0.3); };
  const plan = (title, when, wrong, dir, entry, target, stop) => {
    const e = at(entry), t = target, s = stop;
    return { title: tx(title), when, wrong, dir, entry: e, target: t, stop: s, rr: t !== null && s !== null && e !== s ? Math.round((Math.abs(t - e) / Math.abs(s - e)) * 10) / 10 : null, model };
  };
  const plans = [];
  const A = above[0], B = below[0], low = below[below.length - 1];
  const call = (l) => fmt(at(l));
  if (model === '01') {
    const e = A || { etf: spot + em * 0.3, future: px(spot + em * 0.3) };
    const eEtf = e.etf;
    plans.push(plan('Sell the rally', bt('Price rallies into {a} and fails, with VIX still above its broken level.', { a: fmt(ratio ? e.future : eEtf) }), tx('VIX M1 closes back under the broken level.'), -1, e,
      B ? at(B) : edgeLo, stopBeyond(e, 1)));
    if (B) plans.push(plan('Follow the break', bt('Price breaks {a} and the retest fails.', { a: call(B) }), tx('Price closes back above the level.'), -1, B, below[1] ? at(below[1]) : edgeLo, stopBeyond(B, 1)));
    if (o.totals.vex > 0 && low && low.etf < spot) {
      // the lesson's target is zero gamma; when that is more than 1.5 expected moves away, the nearest level above price is the first target
      const goal = zero && zero.etf - low.etf <= em * 1.5 ? zero : above[0] || zero;
      if (goal) plans.push(plan('Buy the bounce', bt('Price holds {a}, IV falls fast and VIX breaks support: dealers buy back.', { a: call(low) }), tx('IV is not falling, or price loses the level.'), 1, low, at(goal), stopBeyond(low, -1)));
    }
  } else if (model === '03') {
    const pinL = levels.find((l) => l.role === 'pin' || l.role === 'magnet');
    if (A) plans.push(plan('Fade the top', bt('Price reaches {a} and stalls (call wall, value-area high or +2σ).', { a: call(A) }), tx('A close outside the range that holds on the retest.'), -1, A, pinL && pinL.etf < A.etf ? at(pinL) : at(B) ?? edgeLo, stopBeyond(A, 1)));
    if (B) plans.push(plan('Fade the bottom', bt('Price reaches {a} and stalls (put wall, value-area low or -2σ).', { a: call(B) }), tx('A close outside the range that holds on the retest.'), 1, B, pinL && pinL.etf > B.etf ? at(pinL) : at(A) ?? edgeHi, stopBeyond(B, -1)));
    const acc = levels.find((l) => l.role === 'accelerator');
    if (acc) { const up = acc.etf > spot; plans.push(plan('Break out through the accelerator', bt('A close beyond {a}, the retest holds and big trades sit inside the body.', { a: call(acc) }), tx('Price closes back under the accelerator: the breakout failed.'), up ? 1 : -1, acc, up ? (above.find((l) => l.etf > acc.etf) ? at(above.find((l) => l.etf > acc.etf)) : edgeHi) : (below.find((l) => l.etf < acc.etf) ? at(below.find((l) => l.etf < acc.etf)) : edgeLo), stopBeyond(acc, up ? -1 : 1))); }
  } else {
    const mid = zero ? at(zero) : px(spot);
    plans.push(plan('Back to VWAP from the low edge', bt('After the first hour, price stretches below {a} with absorption (1.5 to 2.5R).', { a: fmt(edgeLo) }), tx('The put wing of the 0DTE smile leads: it can be an expansion day.'), 1, { etf: spot - em, future: edgeLo }, mid, px(spot - em * 1.3)));
    plans.push(plan('Back to VWAP from the high edge', bt('After the first hour, price stretches above {a} with absorption (1.5 to 2.5R).', { a: fmt(edgeHi) }), tx('The put wing of the 0DTE smile leads: it can be an expansion day.'), -1, { etf: spot + em, future: edgeHi }, mid, px(spot + em * 1.3)));
    if (zero) plans.push(plan('Zero gamma breaks', bt('Price closes beyond {a} and the retest holds: switch to model 01 (below) or 03 (above).', { a: call(zero) }), tx('Price closes back through zero gamma.'), spot > zero.etf ? 1 : -1, zero, spot > zero.etf ? edgeHi : edgeLo, px(zero.etf + (spot > zero.etf ? -1 : 1) * em * 0.3)));
  }

  // 5. Combos from the decision tree that this book can answer.
  const combos = [];
  const t = o.term;
  if (kind === 'short' && o.shape === 'inverted') combos.push({ when: tx('Short gamma and an inverted term'), then: tx('Moves can run. Follow the break and sell rallies into a level; if IV rises only a little the drop is mechanical: do not chase, wait at the put wall.') });
  if (kind === 'short' && o.totals.vex > 0) combos.push({ when: tx('Short gamma and positive vanna'), then: tx('If price holds a level while IV falls fast, dealers buy back: a bounce toward zero gamma.') });
  if (kind === 'long' && nkind !== 'wide' && above[0] && below[0]) combos.push({ when: tx('Long gamma between two walls with a calm term'), then: tx('A narrow session: fade the edges and keep targets short.') });
  if (kind === 'long' && zero && (spot - zero.etf) / spot < 0.006 && o.shape !== 'inverted') combos.push({ when: tx('Price just reclaimed zero gamma and the term is not inverted'), then: tx('Buy the pullbacks and aim for the call wall.') });
  if (t.length > 2 && t.slice(1, -1).some((e, i) => e.iv > t[i].iv * 1.1 && e.iv > t[i + 2].iv * 1.1)) combos.push({ when: tx('A bump on the term structure (an event)'), then: tx('Quiet before the storm: reduce size.') });
  if (o.front && o.front.dte === 0 && o.charm && o.charm.minutes > 0) combos.push({ when: tx('Afternoon, price near a big 0DTE strike'), then: tx(kind === 'short' ? 'GEX is negative: a breakout is more likely than a pin.' : 'GEX is positive: expect a pin.') });
  if (kind === 'zero') combos.push({ when: tx('Price on zero gamma'), then: tx('Undecided chop. Wait for the first hour, then trade back to VWAP or follow the break.') });

  // 6. What the book cannot see: the checklist for the chart.
  const chk = ['Do not trade 9:30 to 10:00. Wait for the first hour (IB 9:30 to 10:30).'];
  const accL = levels.find((l) => l.role === 'accelerator');
  if (model === '01') chk.push('VIX is up, NQ equals ES, and ES moves opposite VIX.', 'The QQQ 0DTE smile is green, with the put wing rising most.', accL ? bt('Price trades below the Hau accelerator ({a}): dealers chase down.', { a: fmt(at(accL)) }) : 'Price trades below the Hau accelerator: dealers chase down.', 'Wrong if: VIX M1 closes back under the broken level.');
  else if (model === '03') chk.push('Map zero gamma, the Hau pin and the Hau accelerator on the chart.', 'To break out: a close outside the first-hour profile, the retest holds, big trades inside the body.', 'Switch model if zero gamma breaks.');
  else chk.push('The open is inside the prior value area and the gap is under 70 NQ points.', 'Trade only outside the ±1σ of VWAP, ideally ±2σ, with absorption.', 'The put wing of the 0DTE smile is not leading.');
  chk.push('Charm matters only after 14:00; ignore it in the last 15 to 30 minutes.');

  // 7. The headline: one sentence for the whole book.
  const lvl = (l) => fmt(at(l));
  let headline;
  if (model === '01') headline = nkind === 'narrow' ? bt('Short gamma but a calm read: breaks may not follow through. Wait for a clean break of {a}.', { a: B ? lvl(B) : fmt(edgeLo) })
    : bt('Short gamma and a wide day: dealers chase moves. Follow breaks and sell rallies toward {a}. Expect about ±{b} points.', { a: B ? lvl(B) : fmt(edgeLo), b: emPts });
  else if (model === '03') headline = nkind === 'wide' ? bt('Long gamma but a wide read: fades are riskier. Keep targets short around {a}.', { a: lvl(levels.find((l) => l.role === 'pin' || l.role === 'magnet') || zero || { etf: spot }) })
    : bt('Long gamma and a narrow day: dealers cap the range. Fade the edges and aim for {a}.', { a: lvl(levels.find((l) => l.role === 'pin' || l.role === 'magnet') || zero || { etf: spot }) });
  else headline = tx('Spot sits on zero gamma: undecided. Wait for the first hour, then trade back to VWAP or follow the break.');

  return {
    unit, spot: ratio ? px(spot) : spot, emPts, em: { etf: em, low: edgeLo, high: edgeHi },
    narrative: { kind: nkind, why: nw }, regime: { kind, why }, model,
    bias: { side, lean, strength, why: bwhy }, keyLevels: levels, plans: plans.slice(0, 3), combos: combos.slice(0, 3), checklist: chk.slice(0, 6).map((c) => tx(c)), headline,
  };
}

/** A key level's name on screen: its names in words ("Put wall · Magnet"); a level that is only the expected move's edge says so. */
const tvBriefName = (l) => l.names.map((n) => tx(n === 'Edge' ? 'Expected move edge' : n)).join(' · ');

/** The brief as the top of the day note: the headline, the bias and model, the key levels, the plans and the checklist. */
function tvBriefMarkdown(brief) {
  if (!brief) return '';
  const u = brief.unit, f = (x) => (x === null || x === undefined ? '—' : x.toLocaleString('en-US', { maximumFractionDigits: 2 }));
  const out = [`**${brief.headline}**`, '', `- **${tx('Model')}:** ${brief.model} · ${tx(brief.bias.side === 'follow' ? 'Follow' : brief.bias.side === 'fade' ? 'Fade' : 'Wait')} · ${tx('strength')} ${brief.bias.strength}/3 · ${tx(brief.narrative.kind === 'wide' ? 'Wide session' : brief.narrative.kind === 'narrow' ? 'Narrow session' : 'Mixed session')}`];
  if (brief.keyLevels.length) {
    out.push('', `| ${tx('Level')} | ${u} | ${tx('Role')} |`, '|---|--:|---|');
    for (const l of brief.keyLevels) out.push(`| ${tvBriefName(l)} | ${f(l.future ?? l.etf)} | ${tx(l.role)} |`);
  }
  if (brief.plans.length) {
    out.push('');
    for (const p of brief.plans) out.push(`- **${p.title}:** ${p.when} → ${tx('Entry')} ${f(p.entry)} · ${tx('Target')} ${f(p.target)} · ${tx('Stop')} ${f(p.stop)}. ${p.wrong}`);
  }
  out.push('', ...brief.checklist.map((c) => `- [ ] ${c}`));
  return out.join('\n');
}
