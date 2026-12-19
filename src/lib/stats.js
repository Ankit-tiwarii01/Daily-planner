import { addDays } from './dates';

export const num = (v) => {
  const n = parseFloat(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
const r1 = (n) => Math.round(n * 10) / 10;
export const fmtNum = (n) => (n == null ? '–' : Number.isInteger(n) ? String(n) : n.toFixed(1));

export const priorityForIndex = (index) => (index < 4 ? 'High' : index < 8 ? 'Medium' : 'Low');

export const blankRecord = (date) => ({
  date,
  tasks: Array.from({ length: 8 }, (_, i) => ({ id: i + 1, text: '', done: false, priority: priorityForIndex(i), category: 'Other' })),
  study: { planned: '', actual: '' },
  running: { target: '', distance: '', duration: '' },
  screen: { social: '', classes: '' },
  water: '',
  dailySteps: '',
  junk: null,
  sugar: null,
  scores: { study: null, health: null, time: null },
});

export const finalizeRecord = (record, timestamp = new Date().toISOString()) => {
  const r = structuredClone(record);
  r.scores ||= {};
  const completeRatings = ['study', 'health', 'time'].every((key) => r.scores[key] !== null && r.scores[key] !== undefined && Number.isFinite(Number(r.scores[key])));
  r.final = {
    completion: summarize({ ...r, locked: false }).pct,
    completed: summarize({ ...r, locked: false }).completed,
    total: summarize({ ...r, locked: false }).planned,
    studyScore: r.scores.study,
    discipline: completeRatings ? r1((Number(r.scores.study) + Number(r.scores.health) + Number(r.scores.time)) / 3) : null,
    dailySteps: r.dailySteps === '' || r.dailySteps == null ? null : Number(r.dailySteps),
  };
  r.locked = true;
  r.endedAt = timestamp;
  return r;
};

export const isBlank = (r) =>
  r.tasks.every((t) => !t.text.trim() && !t.done) &&
  !r.study.planned && !r.study.actual &&
  !num(r.running?.target) && !num(r.running?.distance) && !num(r.running?.duration) &&
  !r.screen.social && !r.screen.classes &&
  !r.water && r.junk === null && r.sugar == null && (r.dailySteps === '' || r.dailySteps == null) &&
  r.scores?.study == null && r.scores?.health == null && r.scores?.time == null;

/** Performance level of a day, based on task completion. */
export const LEVELS = {
  excellent: { label: 'Excellent (80%+)', dot: 'bg-emerald-500', text: 'text-emerald-600 dark:text-emerald-400' },
  average: { label: 'Average (50–79%)', dot: 'bg-amber-400', text: 'text-amber-600 dark:text-amber-400' },
  low: { label: 'Low (under 50%)', dot: 'bg-rose-500', text: 'text-rose-600 dark:text-rose-400' },
  none: { label: 'Logged, no tasks', dot: 'bg-slate-400', text: 'text-muted' },
};

export function summarize(r) {
  if (!r) return null;
  const filled = r.tasks.filter((t) => t.text.trim());
  const planned = filled.length;
  const completed = r.locked && r.final ? r.final.completed : filled.filter((t) => t.done).length;
  const total = r.locked && r.final ? r.final.total : planned;
  const pct = r.locked && r.final ? r.final.completion : planned ? Math.round((completed / planned) * 100) : 0;
  const { study = null, health = null, time = null } = r.scores || {};
  const completeRatings = [study, health, time].every((score) => score !== null && score !== undefined && Number.isFinite(Number(score)));
  const scored = completeRatings && (!r.locked || r.final?.discipline != null);
  const discipline = r.locked && r.final ? r.final.discipline : scored ? r1((Number(study) + Number(health) + Number(time)) / 3) : null;
  const hasData = !isBlank(r);
  let level = null;
  if (hasData) level = planned === 0 ? 'none' : pct >= 80 ? 'excellent' : pct >= 50 ? 'average' : 'low';
  return {
    planned: total, completed, pending: total - completed, pct, scored, discipline, hasData, level,
    scores: { ...r.scores, study },
    studyPlanned: num(r.study.planned), studyActual: num(r.study.actual),
    runningDistance: num(r.running?.distance), runningDuration: num(r.running?.duration),
    social: num(r.screen.social), classes: num(r.screen.classes), water: num(r.water), dailySteps: num(r.dailySteps),
    met70: planned > 0 && pct >= 70,
  };
}

const avg = (arr) => (arr.length ? r1(arr.reduce((a, b) => a + b, 0) / arr.length) : null);

/** Aggregate saved records over a list of date keys. */
export function aggregate(records, keys) {
  const rows = [];
  for (const key of keys) {
    const s = summarize(records[key]);
    if (s && s.hasData) rows.push({ key, ...s });
  }
  const sum = (f) => rows.reduce((a, x) => a + f(x), 0);
  const withTasks = rows.filter((x) => x.planned > 0);
  const scored = rows.filter((x) => x.scored);
  const planned = sum((x) => x.planned);
  const completed = sum((x) => x.completed);
  const ranked = [...withTasks].sort((a, b) => b.pct - a.pct || b.discipline - a.discipline);
  return {
    rows, days: rows.length, planned, completed, incomplete: planned - completed,
    pct: planned ? Math.round((completed / planned) * 100) : null,
    avgPct: withTasks.length ? Math.round(withTasks.reduce((a, x) => a + x.pct, 0) / withTasks.length) : null,
    studyPlanned: r1(sum((x) => x.studyPlanned)), studyActual: r1(sum((x) => x.studyActual)),
    social: r1(sum((x) => x.social)), classes: r1(sum((x) => x.classes)),
    discipline: avg(scored.map((x) => x.discipline)),
    study: avg(scored.map((x) => x.scores.study)),
    health: avg(scored.map((x) => x.scores.health)),
    time: avg(scored.map((x) => x.scores.time)),
    best: ranked[0] || null,
    worst: ranked.length ? ranked[ranked.length - 1] : null,
  };
}

/** Consecutive days (ending today, or yesterday if today isn't there yet) with 70%+ completion. */
export function computeStreak(records, today) {
  const ok = (k) => {
    const s = summarize(records[k]);
    return !!s && s.planned > 0 && s.pct >= 70;
  };
  let k = ok(today) ? today : addDays(today, -1);
  let n = 0;
  while (ok(k)) {
    n++;
    k = addDays(k, -1);
  }
  return n;
}

const closing = (pct) =>
  pct == null ? '' : pct >= 80 ? 'Excellent consistency. Keep it up.' : pct >= 50 ? 'Good progress. Keep improving your consistency.' : 'A tough stretch. Plan fewer tasks, finish the top three first, and rebuild momentum.';

export function dailySummary(s, isToday, label) {
  if (!s || !s.hasData) return `There is no saved record for ${label} yet.`;
  const when = isToday ? 'today' : `on ${label}`;
  const parts = [];
  parts.push(
    s.planned > 0
      ? `You completed ${s.completed} out of ${s.planned} tasks ${when}. Your task completion rate is ${s.pct}%.`
      : `You did not plan any tasks ${when}.`
  );
  if (s.scored) parts.push(`Your study discipline score is ${s.scores.study}/10 and your overall discipline score is ${fmtNum(s.discipline)}/10.`);
  if (s.studyPlanned || s.studyActual) parts.push(`You studied ${fmtNum(s.studyActual)} h against ${fmtNum(s.studyPlanned)} h planned.`);
  if (s.planned > 0) parts.push(closing(s.pct));
  return parts.join(' ');
}

export function rangeSummary(a, label) {
  if (!a.days) return `There are no saved records for ${label} yet.`;
  const parts = [`Across ${a.days} active ${a.days === 1 ? 'day' : 'days'} in ${label}, you completed ${a.completed} of ${a.planned} planned tasks (${a.pct ?? 0}%).`];
  if (a.studyPlanned || a.studyActual) parts.push(`You studied ${fmtNum(a.studyActual)} h against ${fmtNum(a.studyPlanned)} h planned.`);
  if (a.discipline != null) parts.push(`Your average discipline score is ${fmtNum(a.discipline)}/10.`);
  parts.push(closing(a.avgPct));
  return parts.join(' ');
}
