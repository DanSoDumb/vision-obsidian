// ---------- Liquid: the day plan, as LiquidJournal's "Your plan" ----------
// Assets, bias, how you feel, your head 1-10, levels, one rule (with a goal and what to avoid), and a short routine log.
// It is filled in a draft and written to the day note's properties when you press Save plan.

const PLAN_FEELINGS = { good: ['Calm', 'Focused', 'Confident'], bad: ['Tired', 'Rushed', 'Anxious'] };
const PLAN_KEYS = ['bias', 'planAssets', 'planFeelings', 'planHead', 'planLevels', 'planRule', 'planGoal', 'planAvoid', 'routineSleep', 'routineMood', 'routineEnergy', 'routineExercise', 'routineHabits'];

/** The plan a day note holds (its properties), as a plain object; empty when it has none. */
function dayPlanFields(plugin, date, scope) {
  const file = plugin.app.vault.getAbstractFileByPath(plugin.dayReviewPath(date, scope));
  const fm = (file instanceof TFile && (plugin.app.metadataCache.getFileCache(file) || {}).frontmatter) || {};
  const out = {};
  for (const k of PLAN_KEYS) if (fm[k] !== undefined && fm[k] !== null && fm[k] !== '') out[k] = Array.isArray(fm[k]) ? fm[k].map(String) : fm[k];
  return out;
}

DayReviewModal.prototype.renderLqPlan = function (root) {
  const plugin = this.plugin;
  const draft = this.planDraft || (this.planDraft = dayPlanFields(plugin, this.date, this.accountScope));
  const list = (k) => (Array.isArray(draft[k]) ? draft[k] : (draft[k] = []));
  const card = root.createDiv({ cls: 'tvj-card tvj-lq-plan' });
  const head = card.createDiv({ cls: 'tvj-lq-plan-head' });
  head.createDiv({ cls: 'tvj-lq-plan-title', text: tx('Your plan') });
  const again = vkButton(head, tx('Start from last plan'), () => {
    // the newest earlier day that has a plan
    const dates = [...plugin.dayReviewDates(this.accountScope)].filter((d) => d < this.date).sort().reverse();
    for (const d of dates) {
      const found = dayPlanFields(plugin, d, this.accountScope);
      if (Object.keys(found).length) { this.planDraft = { ...found }; this.render(); return; }
    }
    notify(tx('No earlier plan to start from.'));
  }, { kind: 'quiet', icon: 'copy' });
  const row = (label, note) => {
    const r = card.createDiv({ cls: 'tvj-lq-plan-row' });
    const l = r.createDiv({ cls: 'tvj-lq-plan-label' });
    l.createSpan({ text: tx(label) });
    if (note) l.createSpan({ cls: 'tvj-muted', text: note });
    return r.createDiv({ cls: 'tvj-lq-plan-field' });
  };
  const chip = (parent, text, on, click, cls) => {
    const b = parent.createEl('button', { cls: `tvj-lq-plan-chip${on ? ' is-on' : ''} ${cls || ''}`, text, attr: { 'aria-pressed': String(on) } });
    b.addEventListener('click', click);
    return b;
  };
  const toggle = (k, v) => { const a = list(k); const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); this.render(); };
  const ask = (title, k) => new TextPromptModal(this.app, title, '', (text) => { const t = String(text || '').trim(); if (t && !list(k).includes(t)) { list(k).push(t); this.render(); } }).open();
  const text = (parent, k, placeholder, num) => {
    const input = parent.createEl('input', { type: 'text', cls: 'tvj-lq-plan-input', attr: { placeholder: tx(placeholder), ...(num ? { inputmode: 'decimal' } : {}) } });
    input.value = draft[k] === undefined ? '' : String(draft[k]);
    input.addEventListener('input', () => { if (input.value.trim()) draft[k] = num ? Number(input.value.replace(',', '.')) || input.value : input.value; else delete draft[k]; });
    return input;
  };
  const scale = (parent, k) => {
    const s = parent.createDiv({ cls: 'tvj-lq-plan-scale' });
    for (let n = 1; n <= 10; n++) chip(s, String(n), Number(draft[k]) === n, () => { if (Number(draft[k]) === n) delete draft[k]; else draft[k] = n; this.render(); });
  };

  // markets: the ones you trade most, and your own
  const symbols = [...new Set(plugin.getTrades().map((x) => String(x.trade.symbol || '').toUpperCase()).filter(Boolean))].slice(0, 4);
  const assets = row('Assets', '');
  for (const s of [...new Set([...symbols, ...list('planAssets')])]) chip(assets, s, list('planAssets').includes(s), () => toggle('planAssets', s), 'is-mono');
  chip(assets, `+ ${tx('plan by asset')}`, false, () => ask('Which market?', 'planAssets'), 'is-ghost');
  card.createDiv({ cls: 'tvj-muted tvj-lq-plan-hint', text: tx('Trade more than one market? Pick each one you will trade today.') });

  const bias = row('Bias');
  vkSwitch(bias, [['bullish', 'Bullish'], ['bearish', 'Bearish'], ['neutral', 'No bias']].map(([v, l]) => [v, tx(l)]), draft.bias || 'neutral', (v) => { draft.bias = v === 'neutral' ? 'neutral' : v; this.render(); }, { role: 'tablist' });

  const feel = row('Feeling');
  for (const [kind, label] of [['good', 'Good'], ['bad', 'Bad']]) {
    const line = feel.createDiv({ cls: 'tvj-lq-plan-feel' });
    line.createSpan({ cls: 'tvj-lq-plan-kind', text: tx(label).toUpperCase() });
    const mine = list('planFeelings').filter((f) => f.startsWith(`${kind}:`)).map((f) => f.slice(kind.length + 1));
    for (const f of [...new Set([...PLAN_FEELINGS[kind], ...mine])]) chip(line, tx(f), mine.includes(f), () => toggle('planFeelings', `${kind}:${f}`));
    chip(line, `+ ${tx('your own')}`, false, () => new TextPromptModal(this.app, tx('How do you feel?'), '', (t) => { const w = String(t || '').trim(); if (w) { list('planFeelings').push(`${kind}:${w}`); this.render(); } }).open(), 'is-ghost');
  }

  const head2 = row(`${tx('Head')} ${draft.planHead ? `${draft.planHead}/10` : ''}`.trim(), '');
  scale(head2, 'planHead');
  text(row('Levels'), 'planLevels', 'Add a level, e.g. PDH 19,840');

  // one rule: the rule itself, and a goal or something to avoid
  const rule = row('One rule');
  text(rule, 'planRule', 'a rule for today');
  const extras = rule.createDiv({ cls: 'tvj-lq-plan-extras' });
  for (const [k, label, hint] of [['planGoal', 'Goal', 'What do you want from today?'], ['planAvoid', 'Avoid', 'What will you not do?']]) {
    if (draft[k] !== undefined) text(extras, k, hint);
    else chip(extras, `+ ${tx(label)}`, false, () => { draft[k] = ' '; this.render(); }, 'is-ghost');
  }

  // the routine
  card.createDiv({ cls: 'tvj-lq-plan-sub' }).setText(tx('Log your routine'));
  card.createDiv({ cls: 'tvj-muted tvj-lq-plan-hint', text: tx('Sleep, mood, energy, exercise, habits') });
  text(row('Sleep', tx('hours')), 'routineSleep', '7.5', true);
  scale(row('Mood'), 'routineMood');
  scale(row('Energy'), 'routineEnergy');
  const ex = row('Exercise');
  vkSwitch(ex, [['none', 'None'], ['light', 'Light'], ['hard', 'Hard']].map(([v, l]) => [v, tx(l)]), draft.routineExercise, (v) => { if (draft.routineExercise === v) delete draft.routineExercise; else draft.routineExercise = v; this.render(); }, { again: true });
  const habits = row('Habits');
  for (const h of list('routineHabits')) chip(habits, h, true, () => toggle('routineHabits', h));
  chip(habits, `+ ${tx('Habit')}`, false, () => ask('Name a habit', 'routineHabits'), 'is-ghost');

  const foot = card.createDiv({ cls: 'tvj-options tvj-lq-plan-foot' });
  foot.createEl('button', { text: tx('Cancel') }).addEventListener('click', () => this.close());
  foot.createEl('button', { text: tx('Save plan'), cls: 'mod-cta' }).addEventListener('click', async () => {
    const file = await plugin.ensureDayNote(this.date, this.accountScope);
    await plugin.app.fileManager.processFrontMatter(file, (fm) => {
      for (const k of PLAN_KEYS) {
        const v = draft[k];
        const empty = v === undefined || v === null || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
        if (empty) delete fm[k]; else fm[k] = typeof v === 'string' ? v.trim() : v;
      }
    });
    this.answers.bias = draft.bias || '';
    this.planDraft = null;
    notify(tx('Plan saved.'));
    this.close();
  });
};
