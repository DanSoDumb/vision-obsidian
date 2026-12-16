// ---------- the trade overview: a small card at the top of a trade note, in place of its long list of properties ----------

/** Draws a trade's overview into `el`, in True Journal's own style: one line with the side pill, symbol, account and
 *  the net P&L; one line with the day and time; one line with the trade itself (entry → exit, size, exits, held, R);
 *  the setups and mistakes as chips; and small Edit / Review / Properties actions (`on` gives them). */
function renderTradeOverview(el, trade, on = {}) {
  const t = trade, vi = LANG === 'vi';
  el.empty();
  el.addClass('tvj-trade-overview');
  const net = netPnl(t);
  // 1. side · symbol · account ............ P&L
  const top = el.createDiv({ cls: 'tvj-to-top' });
  const who = top.createDiv({ cls: 'tvj-to-who' });
  // "NQ long": the symbol, then its direction as the accent word, in the side's colour
  who.createSpan({ cls: 'tvj-to-symbol', text: t.symbol });
  who.createEl('em', { cls: `tvj-accent-word tvj-to-side ${t.direction === 'short' ? 'is-short' : 'is-long'}`, text: tx(t.direction === 'short' ? 'short' : 'long') });
  if (t.account) who.createSpan({ cls: 'tvj-to-account', text: t.account });
  if (!isCounted(t)) who.createSpan({ cls: `tvj-kind is-${t.kind}`, text: tx(TRADE_KINDS[t.kind]), attr: { title: tx('Not counted in your P&L or accounts') } });
  const pnl = top.createDiv({ cls: `tvj-to-pnl ${net < 0 ? 'tvj-neg' : 'tvj-pos'}` });
  const parts = cents(net).split('.');
  pnl.createSpan({ text: `${net > 0 ? '+' : ''}${parts[0]}` });
  if (parts[1]) pnl.createSpan({ cls: 'tvj-to-cents', text: `.${parts[1]}` });
  // 2. when
  const d = dayAt(t.date);
  el.createDiv({ cls: 'tvj-to-when', text: [d.toLocaleDateString(vi ? 'vi-VN' : 'en-US', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }), t.time, `${vi ? 'Tuần' : 'Week'} ${isoWeek(t.date)}`].join(' · ') });
  // 3. the trade in one line
  const price = (v) => tickPrice(v, t);
  const line = el.createDiv({ cls: 'tvj-to-line' });
  const bit = (text, cls = '') => line.createSpan({ cls: `tvj-to-bit ${cls}`.trim(), text });
  if (t.pnlOnly) bit(tx('P&L entered directly'));
  else {
    bit(`${price(t.entry)} → ${price(t.exit)}`, 'is-strong');
    bit(t.market === 'cfd' ? sizeText(t) : `${t.qty} ${vi ? 'hợp đồng' : t.qty === 1 ? 'contract' : 'contracts'}`);
    if ((t.entries || []).length > 1) bit(vi ? `${t.entries.length} lần vào` : `${t.entries.length} entries`);
    if ((t.exits || []).length > 1) {
      const x = bit(vi ? `${t.exits.length} lần thoát` : `${t.exits.length} exits`, 'has-tip');
      x.setAttribute('title', t.exits.join('\n'));
    }
    if (t.duration > 0) bit(`${vi ? 'giữ' : 'held'} ${shortDuration(t.duration)}`);
    const r = rMultiple(t);
    if (r !== null) bit(rLabel(r), r < 0 ? 'tvj-neg' : 'tvj-pos');
  }
  // 4. setups and mistakes
  const tags = [...(t.setups || []).map((s) => [s, '']), ...(t.mistakes || []).map((m) => [m, 'is-mistake'])];
  if (tags.length) {
    const chips = el.createDiv({ cls: 'tvj-to-chips' });
    for (const [name, cls] of tags) chips.createSpan({ cls: `tvj-to-chip ${cls}`.trim(), text: name });
  }
  // 5. state and actions
  const foot = el.createDiv({ cls: 'tvj-to-foot' });
  foot.createSpan({ cls: `tvj-to-state ${t.reviewed ? 'is-done' : ''}`.trim(), text: tx(t.reviewed ? 'Reviewed' : 'Not reviewed yet') });
  const act = (label, run, cls = '') => {
    if (!run) return;
    const b = foot.createEl('button', { cls: `tvj-to-link ${cls}`.trim(), text: tx(label) });
    b.addEventListener('click', run);
  };
  if (!t.reviewed) act('Review', on.review, 'is-main');
  act('Edit', on.edit);
  act(on.propertiesShown ? 'Hide properties' : 'Properties', on.properties);
  return el;
}

/** Vision's editorial trade overview at the top of a trade note (and inside the Journal slide-over sheet):
 *  quiet monochrome hairlines, single Net P&L readout, 4-column spec strip, underline Stats / Executions tabs,
 *  and inline × buttons on tags to remove them straight from the trade note. */
function renderLiquidTradeOverview(el, trade, on = {}) {
  const t = trade, vi = LANG === 'vi', loc = vi ? 'vi-VN' : 'en-US';
  el.empty();
  el.addClass('tvj-trade-overview');
  el.addClass('tvj-lq-to');
  const net = netPnl(t), r = rMultiple(t), tone = net > 0 ? 'is-win' : net < 0 ? 'is-loss' : '';
  const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${money(Math.abs(n))}`;

  // 1. Editorial header: identity + subtitle on the left, actions + single Net P&L on the right
  const head = el.createDiv({ cls: 'tvj-lq-to-head' });
  const idBlock = head.createDiv({ cls: 'tvj-lq-to-id' });
  const who = idBlock.createDiv({ cls: 'tvj-lq-to-who' });
  who.createSpan({ cls: 'tvj-lq-to-symbol', text: t.symbol });
  who.createSpan({ cls: `tvj-lq-to-meta tvj-lq-to-side ${t.direction === 'short' ? 'is-short' : 'is-long'}`, text: tx(t.direction === 'short' ? 'SHORT' : 'LONG') });
  if (t.grade) who.createSpan({ cls: 'tvj-lq-to-grade', text: t.grade });
  if (t.account) who.createSpan({ cls: 'tvj-lq-to-meta tvj-lq-to-account', text: t.account });
  const kindOf = tradeKind(t);
  if (kindOf && chipsOn(settingsNow(), 'type')) who.createSpan({ cls: 'tvj-lq-to-meta tvj-lq-to-kind', text: tx(TRADE_TYPES[kindOf]) });
  if (!isCounted(t)) who.createSpan({ cls: `tvj-kind is-${t.kind}`, text: tx(TRADE_KINDS[t.kind]) });

  const sub = idBlock.createDiv({ cls: 'tvj-lq-to-sub' });
  const dateStr = `${dayAt(t.date).toLocaleDateString(loc, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}${t.time ? ` · ${t.time}` : ''}`;
  sub.createSpan({ cls: 'tvj-lq-to-date', text: dateStr });
  const setupLead = t.playbook || (t.setups || [])[0];
  if (setupLead) {
    sub.createSpan({ cls: 'tvj-lq-to-sep', text: '·' });
    sub.createSpan({ cls: 'tvj-lq-to-name', text: setupLead });
  }

  const tail = head.createDiv({ cls: 'tvj-lq-to-tail' });
  const acts = tail.createDiv({ cls: 'tvj-lq-to-acts' });
  const act = (label, run, primary = false) => {
    if (!run) return;
    const b = acts.createEl('button', { cls: `tvj-lq-to-act${primary ? ' is-primary' : ''}`, text: tx(label), attr: { type: 'button' } });
    b.addEventListener('click', run);
  };
  if (!t.reviewed) act('Review', on.review, true);
  act('Share', on.share);
  act('Edit', on.edit);
  tail.createDiv({ cls: `tvj-lq-to-pnl tvj-lq-money ${tone}`, text: signed(net) });

  // 2. 4-column Capricorn hairline spec strip (zero boxes)
  const tiles = el.createDiv({ cls: 'tvj-lq-to-tiles' });
  const tile = (label, value, cls = '') => {
    const b = tiles.createDiv({ cls: `tvj-lq-to-tile ${cls}`.trim() });
    b.createDiv({ cls: 'tvj-lq-to-tile-label', text: tx(label) });
    b.createDiv({ cls: 'tvj-lq-to-tile-value', text: value });
  };
  const session = tradeSession(t.date, t.time);
  tile('Session', session || '—', 'is-plain');
  tile('Asset', tx(t.market === 'cfd' ? 'CFD' : 'Futures'), 'is-plain');
  tile('Size', t.pnlOnly ? '—' : String(t.qty));
  const planned = plannedRR(t);
  tile('R:R', planned === null ? '—' : `1 : ${planned.toFixed(2)}`); // the plan (reward over risk); the result is Realized R below

  // 3. Underline Stats | Executions tabs
  const panel = el.createDiv({ cls: 'tvj-lq-to-panel' });
  const tabs = panel.createDiv({ cls: 'tvj-lq-to-tabs', attr: { role: 'tablist' } });
  const body = panel.createDiv({ cls: 'tvj-lq-to-body' });

  const row = (parent, label, value, cls = '') => {
    const x = parent.createDiv({ cls: 'tvj-lq-to-row' });
    x.createSpan({ cls: 'tvj-lq-to-row-label', text: tx(label) });
    x.createSpan({ cls: `tvj-lq-to-row-value ${cls}`.trim(), text: value });
    return x;
  };

  const makeTag = (parent, label, field, rawVal, cls = '') => {
    const chip = parent.createSpan({ cls: `tvj-lq-to-chip ${cls}`.trim() });
    chip.createSpan({ cls: 'tvj-lq-to-chip-label', text: label });
    if (on.removeTag && field) {
      const x = chip.createEl('button', { cls: 'tvj-tag-x', text: '×', attr: { type: 'button', 'aria-label': `${tx('Remove')} ${label}` } });
      x.addEventListener('click', (e) => { e.stopPropagation(); on.removeTag(field, rawVal); });
    }
    return chip;
  };

  const group = (label, names, field = '', cls = '') => {
    if (!names || !names.length) return;
    const g = body.createDiv({ cls: 'tvj-lq-to-group' });
    g.createDiv({ cls: 'tvj-lq-to-eyebrow', text: tx(label) });
    const chips = g.createDiv({ cls: 'tvj-lq-to-chips' });
    for (const n of names) makeTag(chips, tx(n), field, n, cls);
  };

  const stats = () => {
    const clean = tradeCleanScore(t);
    const score = body.createDiv({ cls: 'tvj-lq-to-score' });
    const sh = score.createDiv({ cls: 'tvj-lq-to-score-head' });
    sh.createSpan({ cls: 'tvj-lq-to-eyebrow', text: tx('Clean score') });
    sh.createSpan({ cls: 'tvj-lq-to-score-num', text: clean === null ? tx('Not reviewed yet') : `${clean} · ${tx(clean >= 90 ? 'Clean' : clean >= 60 ? 'Minor slips' : 'Off plan')}` });
    score.createDiv({ cls: 'tvj-lq-meter-track' }).createDiv({ cls: 'tvj-lq-meter-fill', attr: { style: `width: ${clean === null ? 0 : clean}%` } });

    const money1 = body.createDiv({ cls: 'tvj-lq-to-rows' });
    row(money1, 'Net P&L', signed(net), `tvj-lq-money ${tone}`);
    row(money1, 'Commissions & fees', t.fees ? `−${money(Math.abs(t.fees))}` : money(0), 'tvj-lq-money');
    row(money1, 'Gross P&L', signed(net + (t.fees || 0)), 'tvj-lq-money');
    if (r !== null && !t.pnlOnly) row(money1, 'Trade risk', `−${money(Math.abs(t.entry - t.stop) * t.qty * t.pointValue)}`, 'tvj-lq-money is-loss');

    if (!t.pnlOnly && Number.isFinite(t.stop) && t.stop !== null) row(money1, 'Stop', tickPrice(t.stop, t));
    if (!t.pnlOnly && Number.isFinite(t.target) && t.target !== null) row(money1, 'Take profit', tickPrice(t.target, t));

    const pair = body.createDiv({ cls: 'tvj-lq-to-pair' });
    const box = (label, value, cls = '') => {
      const b = pair.createDiv({ cls: 'tvj-lq-to-box' });
      b.createDiv({ cls: 'tvj-lq-to-eyebrow', text: tx(label) });
      b.createDiv({ cls: `tvj-lq-to-box-value ${cls}`.trim(), text: value });
    };
    box('Realized R', rLabel(r), r === null ? '' : r < 0 ? 'is-loss' : 'is-win');
    box('Held', t.duration > 0 ? shortDuration(t.duration) : '—');

    if (!t.pnlOnly) {
      const pts = (t.exit - t.entry) * (t.direction === 'short' ? -1 : 1);
      const unit = moveUnit(t);
      const tick = unit.name === 'pts' ? TICK_SIZES[String(t.symbol).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/[FGHJKMNQUVXZ]\d{1,2}$/, '')] : null;
      const moved = unit.name === 'pips' ? Number((Math.abs(pts) / unit.size).toFixed(1)) : Number(Math.abs(pts).toFixed(Math.abs(t.entry) >= 100 ? 2 : 5)); // five decimals on a price like 1.08345, or 0.00167 would read 0
      const ptsText = `${pts > 0 ? '+' : pts < 0 ? '−' : ''}${moved} ${tx(unit.name === 'pips' && moved === 1 ? 'pip' : unit.name)}`;
      body.createDiv({ cls: 'tvj-lq-to-note', text: tick && t.market !== 'cfd' ? `${ptsText} · ${Math.round(Math.abs(pts) / tick)} ${tx('ticks per contract')}` : ptsText });
    }
    if (Number.isFinite(t.mae) || Number.isFinite(t.mfe)) {
      const best = Number.isFinite(t.mfe) ? t.mfe : null;
      const got = !t.pnlOnly ? (t.exit - t.entry) * (t.direction === 'short' ? -1 : 1) : null;
      const bits = [Number.isFinite(t.mae) ? `MAE ${t.mae} ${tx('pts')}` : '', best !== null ? `MFE ${best} ${tx('pts')}` : '', best && got !== null && best > 0 ? `${tx('kept')} ${Math.max(0, Math.round((got / best) * 100))}% ${tx('of the best run')}` : ''].filter(Boolean);
      body.createDiv({ cls: 'tvj-lq-to-note', text: bits.join(' · ') });
    }

    if (t.exitReason) group('How it ended', [t.exitReason], 'exitReason');

    const plan = body.createDiv({ cls: 'tvj-lq-to-group' });
    plan.createDiv({ cls: 'tvj-lq-to-eyebrow', text: tx('Plan') });
    const pc = plan.createDiv({ cls: 'tvj-lq-to-chips' });
    const planBtn = (label, val, active, cls) => {
      const tag = on.togglePlan ? 'button' : 'span';
      const el2 = pc.createEl(tag, { cls: `tvj-lq-to-chip tvj-lq-to-plan ${active ? cls : 'is-off'}`, text: tx(label), attr: on.togglePlan ? { type: 'button', 'aria-pressed': String(active) } : {} });
      if (on.togglePlan) el2.addEventListener('click', () => on.togglePlan(active ? null : val));
    };
    planBtn('Followed my plan', true, t.followedPlan === true, 'is-on');
    planBtn('Went off plan', false, t.followedPlan === false, 'is-on is-bad');

    group('Strategy', t.playbook ? [t.playbook] : [], 'playbook');
    group('Setups', t.setups, 'setups');
    group('Confluences', t.confluences, 'confluences');
    group('Confirmations', t.confirmations, 'confirmations');
    group('Bonus', t.bonus, 'bonus');
    if (chipsOn(settingsNow(), 'target')) group('Liquidity target', t.targets, 'targets');
    group('Mistakes', t.mistakes, 'mistakes', 'is-bad');
    group('Tags', t.tags, 'tags');
    if ((t.feelings || []).length) {
      const g = body.createDiv({ cls: 'tvj-lq-to-group' });
      g.createDiv({ cls: 'tvj-lq-to-eyebrow', text: tx('Psychology') });
      const chips = g.createDiv({ cls: 'tvj-lq-to-chips' });
      for (const f of t.feelings) makeTag(chips, tx(f), 'feelings', f, TRADE_FEELINGS.good.includes(f) ? 'is-on' : 'is-bad');
    }
    if (t.postLoss) group('After a loss', [TRADE_POST_LOSS[t.postLoss]], 'postLoss', t.postLoss === 'revenge' ? 'is-bad' : '');

    if (session && on.day) {
      const link = body.createEl('button', { cls: 'tvj-lq-to-day', attr: { type: 'button' } });
      link.createSpan({ cls: 'tvj-lq-to-day-name', text: session });
      link.createSpan({ cls: 'tvj-lq-to-day-sub', text: tx('Open this session in the day review') });
      link.createSpan({ cls: 'tvj-lq-to-day-arrow', text: '→', attr: { 'aria-hidden': 'true' } });
      link.addEventListener('click', on.day);
    }
  };

  const executions = () => {
    const rows = body.createDiv({ cls: 'tvj-lq-to-rows' });
    if (t.pnlOnly) { rows.createDiv({ cls: 'tvj-muted', text: tx('P&L entered directly') }); return; }
    const ins = (t.entries || []).length ? t.entries.map((e) => legText(e, t)) : [`${t.time} · ${t.qty} @ ${tickPrice(t.entry, t)}`];
    const outs = (t.exits || []).length ? t.exits.map((e) => legText(e, t)) : [`${exitMoment(t) ? `${clockOf(exitMoment(t).ms)} · ` : ''}${t.qty} @ ${tickPrice(t.exit, t)}`];
    for (const e of ins) row(rows, t.direction === 'short' ? 'Sell' : 'Buy', e);
    for (const e of outs) row(rows, t.direction === 'short' ? 'Buy' : 'Sell', e);
    if (t.stop !== null) row(rows, 'Stop', tickPrice(t.stop, t));
    if (Number.isFinite(t.target)) row(rows, 'Take profit', tickPrice(t.target, t));
    if (Number.isFinite(t.moveBe)) row(rows, 'Move SL to BE', tickPrice(t.moveBe, t), 'is-be');
    if (t.duration > 0) row(rows, 'Held', shortDuration(t.duration));
  };

  const show = (which) => {
    for (const b of tabs.children) { const onIt = b.dataset.tab === which; b.toggleClass('is-active', onIt); b.setAttribute('aria-selected', String(onIt)); }
    body.empty();
    if (which === 'executions') executions(); else stats();
  };
  for (const [key, text] of [['stats', 'Stats'], ['executions', 'Executions']]) {
    const b = tabs.createEl('button', { cls: 'tvj-lq-to-tab', text: tx(text), attr: { type: 'button', role: 'tab' } });
    b.dataset.tab = key;
    b.addEventListener('click', () => show(key));
  }
  show('stats');

  // 4. Quiet monochrome footer
  const foot = el.createDiv({ cls: 'tvj-lq-to-foot' });
  const stateEl = foot.createSpan({ cls: `tvj-to-state ${t.reviewed ? 'is-done' : ''}`.trim() });
  stateEl.createSpan({ cls: 'tvj-to-state-dot', attr: { 'aria-hidden': 'true' } });
  stateEl.createSpan({ text: tx(t.reviewed ? 'Reviewed' : 'Not reviewed yet') });
  if (on.properties) foot.createEl('button', { cls: 'tvj-to-link', text: tx(on.propertiesShown ? 'Hide properties' : 'Properties'), attr: { type: 'button' } }).addEventListener('click', on.properties);
  return el;
}
