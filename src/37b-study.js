// ---------- study time: the Lessons tab's timer, week and streak, and a line to start on ----------
//
// Minutes studied are kept per day in settings.studyLog ({ 'YYYY-MM-DD': minutes }); a session that is running is
// settings.studyStartedAt (a time in ms), so closing Obsidian mid-session loses nothing.

/** A week's study: { week, today, streak, days } from `log` and `today` (ISO). The week runs Monday to Sunday;
 *  the streak counts days in a row with any study, from today, or from yesterday while today has none yet. */
function studyWeek(log, today) {
  const at = (iso) => Number((log || {})[iso]) || 0;
  const d = new Date(`${today}T12:00:00`);
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => { const x = new Date(monday); x.setDate(monday.getDate() + i); return isoDay(x); });
  const week = days.filter((x) => x <= today).reduce((n, x) => n + at(x), 0);
  let streak = 0;
  const back = new Date(d);
  if (!at(today)) back.setDate(back.getDate() - 1);
  while (at(isoDay(back)) > 0) { streak++; back.setDate(back.getDate() - 1); }
  return { week, today: at(today), streak, days };
}

/** A session from `startMs` to `endMs` as whole minutes per day ({ 'YYYY-MM-DD': minutes }): one that runs past
 *  midnight (or was left running for days) counts on each day it covered. The days add up to the session's minutes;
 *  a session under a minute is nothing. */
function studyMinutesByDay(startMs, endMs) {
  const out = {};
  if (!(Math.round((endMs - startMs) / 60000) > 0)) return out;
  let at = startMs, done = 0, counted = 0;
  while (at < endMs) {
    const d = new Date(at);
    const next = Math.min(endMs, new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime());
    done += (next - at) / 60000;
    const minutes = Math.round(done) - counted; // rounded as it adds up, so no minute is lost or counted twice
    if (minutes > 0) out[isoDay(d)] = minutes;
    counted += minutes;
    at = next;
  }
  return out;
}

/** Lines to study by: public-domain translations of the Stoics, and Lefèvre's Reminiscences of a Stock Operator (1923). */
const STUDY_QUOTES = [
  ['No longer talk at all about the kind of man that a good man ought to be, but be such.', 'Marcus Aurelius · Meditations 10.16 · tr. George Long', 'Action'],
  ['First say to yourself what you would be; and then do what you have to do.', 'Epictetus · Discourses 3.23 · tr. George Long', 'Purpose'],
  ['Practise yourself, for heaven’s sake, in little things; and thence proceed to greater.', 'Epictetus · Discourses 1.18 · tr. T. W. Higginson', 'Practice'],
  ['It is not because things are difficult that we do not dare; it is because we do not dare that they are difficult.', 'Seneca · Letters 104 · tr. R. M. Gummere', 'Courage'],
  ['It never was my thinking that made the big money for me. It always was my sitting.', 'Edwin Lefèvre · Reminiscences of a Stock Operator', 'Patience'],
  ['There is nothing new in Wall Street. There can’t be because speculation is as old as the hills.', 'Edwin Lefèvre · Reminiscences of a Stock Operator', 'History'],
  ['That which is a hindrance is made a furtherance to an act; and that which is an obstacle on the road helps us on this road.', 'Marcus Aurelius · Meditations 5.20 · tr. George Long', 'Obstacles'],
  ['Such as are thy habitual thoughts, such also will be the character of thy mind; for the soul is dyed by the thoughts.', 'Marcus Aurelius · Meditations 5.16 · tr. George Long', 'Thought'],
  ['If thou art pained by any external thing, it is not this thing that disturbs thee, but thy own judgement about it.', 'Marcus Aurelius · Meditations 8.47 · tr. George Long', 'Judgement'],
  ['Since it is possible that thou mayest depart from life this very moment, regulate every act and thought accordingly.', 'Marcus Aurelius · Meditations 2.11 · tr. George Long', 'Time'],
  ['The best way of avenging thyself is not to become like the wrong doer.', 'Marcus Aurelius · Meditations 6.6 · tr. George Long', 'Character'],
  ['No great thing is created suddenly, any more than a bunch of grapes or a fig.', 'Epictetus · Discourses 1.15 · tr. George Long', 'Patience'],
  ['Every habit and faculty is maintained and increased by the corresponding actions.', 'Epictetus · Discourses 2.18 · tr. George Long', 'Habit'],
  ['Men are disturbed not by things, but by the principles and notions which they form concerning things.', 'Epictetus · Enchiridion 5 · tr. T. W. Higginson', 'Judgement'],
  ['Some things are in our control and others not.', 'Epictetus · Enchiridion 1 · tr. T. W. Higginson', 'Control'],
  ['Hold every hour in your grasp. Lay hold of to-day’s task, and you will not need to depend so much upon to-morrow’s.', 'Seneca · Letters 1 · tr. R. M. Gummere', 'Today'],
  ['We suffer more often in imagination than in reality.', 'Seneca · Letters 13 · tr. R. M. Gummere', 'Fear'],
  ['If one does not know to which port one is sailing, no wind is favourable.', 'Seneca · Letters 71 · tr. R. M. Gummere', 'Direction'],
  ['Everywhere means nowhere.', 'Seneca · Letters 2 · tr. R. M. Gummere', 'Focus'],
  ['Retire into yourself, as far as you can.', 'Seneca · Letters 7 · tr. R. M. Gummere', 'Stillness'],
  ['There is only one side to the stock market; and it is not the bull side or the bear side, but the right side.', 'Edwin Lefèvre · Reminiscences of a Stock Operator', 'Truth'],
  ['The speculator’s deadly enemies are: Ignorance, greed, fear and hope.', 'Edwin Lefèvre · Reminiscences of a Stock Operator', 'Emotion'],
  ['Men who can both be right and sit tight are uncommon.', 'Edwin Lefèvre · Reminiscences of a Stock Operator', 'Conviction'],
  ['It takes a man a long time to learn all the lessons of all his mistakes.', 'Edwin Lefèvre · Reminiscences of a Stock Operator', 'Mistakes'],
];
/** The line for `today` (ISO): one a day, the same all day. */
function studyQuote(today) {
  const n = Math.floor(new Date(`${today}T12:00:00`).getTime() / 86400000);
  return STUDY_QUOTES[((n % STUDY_QUOTES.length) + STUDY_QUOTES.length) % STUDY_QUOTES.length];
}

/** The thinkers behind the lines, as coins on the study row: [name, initials]. Hovering one shows that thinker's line. */
const STUDY_THINKERS = [['Marcus Aurelius', 'M'], ['Epictetus', 'E'], ['Seneca', 'S'], ['Edwin Lefèvre', 'L']];
/** `name`'s line for `today`: one of theirs a day, turning like the day's line does. */
function thinkerQuote(name, today) {
  const theirs = STUDY_QUOTES.filter(([, by]) => by.startsWith(name));
  const n = Math.floor(new Date(`${today}T12:00:00`).getTime() / 86400000);
  return theirs[(((n + name.length) % theirs.length) + theirs.length) % theirs.length];
}
