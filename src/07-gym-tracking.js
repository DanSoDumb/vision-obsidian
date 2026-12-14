// ---------- gym tracking ----------

const GYM_KINDS = ['Push', 'Pull', 'Legs', 'Upper', 'Lower', 'Full body', 'Cardio', 'Other'];

/** One exercise line, read in any of the four ways a set is measured:
 *  weight   "Bench press 4x8 60" / "Squat 5x5 @100kg" -> { name, sets, reps, weight, measure: 'weight' }
 *  reps     "Pull-up 3x10"                            -> { name, sets, reps, weight: null, measure: 'reps' }
 *  time     "Plank 3x45s"                             -> { name, sets, reps: 0, seconds, measure: 'time' }
 *  distance "Run 5 km 28:30" / "Swim 800 m"           -> { name, sets: 1, reps: 0, distance, unit, time, measure: 'distance' }
 *  null if it is none of them (the line is kept as text). */
function parseExercise(line) {
  const text = String(line).trim();
  const clean = (name) => name.replace(/[:\-–]\s*$/, '').trim();
  const held = text.match(/^(.+?)\s+(\d+)\s*[x×]\s*(\d+)\s*(?:s|sec|secs)$/i);
  if (held) return { name: clean(held[1]), sets: Number(held[2]), reps: 0, weight: null, seconds: Number(held[3]), measure: 'time' };
  const far = text.match(/^(.+?)\s+([\d.]+)\s*(km|mi|m)\b(?:\s+(\d{1,2}:\d{2}(?::\d{2})?))?$/i);
  if (far) return { name: clean(far[1]), sets: 1, reps: 0, weight: null, distance: Number(far[2]), unit: far[3].toLowerCase(), time: far[4] || '', measure: 'distance' };
  const m = text.match(/^(.+?)\s+(\d+)\s*[x×]\s*(\d+)(?:\s*@?\s*([\d.]+)\s*(?:kg|lb|lbs)?)?$/i);
  if (!m) return null;
  return { name: clean(m[1]), sets: Number(m[2]), reps: Number(m[3]), weight: m[4] ? Number(m[4]) : null, measure: m[4] ? 'weight' : 'reps' };
}

/** What one exercise did, short: "4×8 · 60", "3×10", "3×45s", "5 km · 28:30". */
function exerciseWork(e) {
  if (!e) return '';
  if (e.measure === 'time') return `${e.sets}×${e.seconds}s`;
  if (e.measure === 'distance') return `${e.distance} ${e.unit}${e.time ? ` · ${e.time}` : ''}`;
  return `${e.sets}×${e.reps}${e.weight ? ` · ${e.weight}` : ''}`;
}

/** The line kept in the note for one row of the gym form ({ name, measure, sets, reps, weight, seconds, distance, unit, time }). */
function exerciseLine(r) {
  const name = String(r.name || '').trim();
  if (!name) return '';
  const n = (v) => String(v === undefined || v === null ? '' : v).trim();
  if (r.measure === 'time') return n(r.seconds) ? `${name} ${n(r.sets) || 1}x${n(r.seconds)}s` : name;
  if (r.measure === 'distance') return n(r.distance) ? `${name} ${n(r.distance)} ${r.unit || 'km'}${n(r.time) ? ` ${n(r.time)}` : ''}` : name;
  if (!n(r.reps)) return name;
  return `${name} ${n(r.sets) || 1}x${n(r.reps)}${r.measure === 'weight' && n(r.weight) ? ` ${n(r.weight)}` : ''}`;
}

// The gym form's presets: a session type and its exercises, each with how it is measured
const GYM_PRESETS = [
  { name: 'Push', kind: 'Push', rows: [['Bench press', 'weight', 4, 8], ['Overhead press', 'weight', 3, 8], ['Incline dumbbell press', 'weight', 3, 10], ['Triceps pushdown', 'weight', 3, 12]] },
  { name: 'Pull', kind: 'Pull', rows: [['Pull-up', 'reps', 3, 8], ['Barbell row', 'weight', 4, 8], ['Lat pulldown', 'weight', 3, 10], ['Biceps curl', 'weight', 3, 12]] },
  { name: 'Legs', kind: 'Legs', rows: [['Squat', 'weight', 5, 5], ['Romanian deadlift', 'weight', 3, 8], ['Leg press', 'weight', 3, 10], ['Calf raise', 'weight', 4, 12]] },
  { name: 'Core', kind: 'Other', rows: [['Plank', 'time', 3, 60], ['Hanging leg raise', 'reps', 3, 12], ['Russian twist', 'reps', 3, 20]] },
  { name: 'Run', kind: 'Cardio', rows: [['Run', 'distance', 5]] },
  { name: 'Cardio', kind: 'Cardio', rows: [['Bike', 'distance', 10], ['Rowing', 'distance', 2], ['Jump rope', 'time', 5, 60]] },
];
/** A preset's row ready for the form. */
function presetRow([name, measure, a, b]) {
  if (measure === 'distance') return { name, measure, distance: String(a), unit: 'km', time: '' };
  if (measure === 'time') return { name, measure, sets: String(a), seconds: String(b) };
  return { name, measure, sets: String(a), reps: String(b), weight: '' };
}

function gymFromFrontmatter(fm) {
  if (!fm || fm.type !== 'tv-gym' || !fm.date) return null;
  const lines = Array.isArray(fm.exercises) ? fm.exercises.map(String) : [];
  return {
    date: String(fm.date).slice(0, 10), kind: String(fm.kind || 'Other'),
    minutes: Number.isFinite(Number(fm.minutes)) ? Number(fm.minutes) : 0,
    exercises: lines.map(parseExercise).filter(Boolean), lines,
  };
}

/** The notes a gym session links to: its day note (as a trade does) and the Gym note every session links to, so
 *  Obsidian's graph keeps the sessions together and beside the day's trades. */
function gymLinks(date, folder) {
  const base = folder ? `${folder}/` : '';
  return { dayNote: tradeLinks({ date }, folder).dayNote, gymNote: `[[${base}Gym/Gym|Gym]]` };
}

/** A gym session's note; with the journal's folder, it carries its links (gymLinks). */
function gymToMarkdown(g, folder) {
  const front = ['type: tv-gym', `date: ${g.date}`, `kind: ${yamlString(g.kind)}`, `minutes: ${g.minutes}`, `exercises: ${yamlList(g.lines)}`];
  if (folder !== undefined && g.date) front.push(...Object.entries(gymLinks(g.date, folder)).map(([k, v]) => `${k}: ${yamlString(v)}`));
  const body = ['## Exercises', ...(g.lines.length ? g.lines.map((l) => `- ${l}`) : ['_—_']), '', '## Notes', g.notes || '_—_'];
  return `---\n${front.join('\n')}\n---\n\n${body.join('\n')}\n`;
}

const mondayOf = (date) => {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return isoDay(d);
};

/** Sessions this week / this month, minutes this month, and the run of consecutive weeks that met the target. */
function gymStats(sessions, target, today = new Date()) {
  const now = isoDay(today);
  const thisWeek = mondayOf(now);
  const perWeek = new Map();
  for (const g of sessions) perWeek.set(mondayOf(g.date), (perWeek.get(mondayOf(g.date)) || 0) + 1);
  const met = new Set([...perWeek].filter(([, n]) => n >= target).map(([w]) => w));
  const month = sessions.filter((g) => g.date.slice(0, 7) === now.slice(0, 7));
  return { week: perWeek.get(thisWeek) || 0, month: month.length, minutes: sum(month.map((g) => g.minutes)), streak: weekStreak(met, today).cur };
}

/** Best weight per exercise (ties: more reps), with the date it was lifted and the last time it was trained. */
function gymRecords(sessions) {
  const best = new Map();
  for (const g of [...sessions].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const e of g.exercises) {
      const key = e.name.toLowerCase();
      const cur = best.get(key);
      const better = !cur || (e.weight || 0) > (cur.weight || 0) || ((e.weight || 0) === (cur.weight || 0) && e.reps > cur.reps);
      best.set(key, better ? { ...e, date: g.date, last: g.date, count: (cur ? cur.count : 0) + 1 } : { ...cur, last: g.date, count: cur.count + 1 });
    }
  }
  return [...best.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

