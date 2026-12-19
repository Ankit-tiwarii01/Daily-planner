import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Flame, Gauge, ListChecks, NotebookPen, Percent, Hourglass, Moon, Sun } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import MonthCalendar from '../components/MonthCalendar';
import { Legend, ProgressBar, StatCard, EmptyState } from '../components/ui';
import { computeStreak, fmtNum, priorityForIndex, summarize } from '../lib/stats';
import { MONTHS, todayKey, weekday, longDate } from '../lib/dates';

function useNow() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

const greeting = (h) => (h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 21 ? 'Good evening' : 'Good night');

export default function Dashboard() {
  const { records, settings, getRecord, updateRecord, openPlanner, updateSettings } = usePlanner();
  const now = useNow();
  const today = todayKey();
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });

  const rec = getRecord(today);
  const [celebrate, setCelebrate] = useState(null);
  const s = summarize(rec);
  const streak = useMemo(() => computeStreak(records, today), [records, today]);
  const sugarSummary = useMemo(() => {
    const prefix = `${view.y}-${String(view.m + 1).padStart(2, '0')}-`;
    return Object.entries(records).reduce((summary, [date, record]) => {
      if (!date.startsWith(prefix)) return summary;
      if (record.sugar === true) summary.taken++;
      else if (record.sugar === false) summary.free++;
      return summary;
    }, { taken: 0, free: 0 });
  }, [records, view]);
  const sugarResponseCount = sugarSummary.taken + sugarSummary.free;
  const sugarTakenPercent = sugarResponseCount ? sugarSummary.taken / sugarResponseCount * 100 : 0;
  const sugarFreePercent = sugarResponseCount ? sugarSummary.free / sugarResponseCount * 100 : 0;
  const junkSummary = useMemo(() => {
    const prefix = `${view.y}-${String(view.m + 1).padStart(2, '0')}-`;
    return Object.entries(records).reduce((summary, [date, record]) => {
      if (!date.startsWith(prefix)) return summary;
      if (record.junk === true) summary.taken++;
      else if (record.junk === false) summary.free++;
      return summary;
    }, { taken: 0, free: 0 });
  }, [records, view]);
  const junkResponseCount = junkSummary.taken + junkSummary.free;
  const junkTakenPercent = junkResponseCount ? junkSummary.taken / junkResponseCount * 100 : 0;
  const junkFreePercent = junkResponseCount ? junkSummary.free / junkResponseCount * 100 : 0;

  const [time, period] = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' }).split(' ');
  const name = settings.name.trim();
  const toggle = (i) => {
    const completing = !rec.tasks[i].done;
    updateRecord(today, (r) => { r.tasks[i].done = !r.tasks[i].done; return r; });
    if (completing) {
      const all = rec.tasks.some((t) => t.text.trim()) && rec.tasks.every((t, j) => !t.text.trim() || t.done || j === i);
      setCelebrate(all);
      window.setTimeout(() => setCelebrate(null), all ? 3000 : 1800);
    }
  };

  return (
    <div className="space-y-6">
      <section className="card flex flex-wrap items-center justify-between gap-6 p-6 sm:p-8">
        <div>
          <p className="text-sm font-medium tracking-wide text-muted">{greeting(now.getHours())}</p>
          <h1 className="mt-1 max-w-[18ch] break-words text-4xl font-bold tracking-tight text-ink sm:text-5xl lg:text-6xl">{name || 'Your Dashboard'}</h1>
          <p className="mt-2 text-lg font-medium">{weekday(today)}</p>
          <p className="mt-1 text-sm text-muted">{longDate(today)} · {MONTHS[now.getMonth()]} {now.getFullYear()}</p>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-4">
        <button className="btn" onClick={() => updateSettings({ dark: !settings.dark })} aria-label={`Switch to ${settings.dark ? 'light' : 'dark'} mode`}>{settings.dark ? <Sun size={16} /> : <Moon size={16} />} {settings.dark ? 'Light Mode' : 'Dark Mode'}</button>
        <div className="flex items-baseline gap-2" aria-live="off">
          <Clock size={22} className="self-center text-muted" />
          <span className="text-5xl font-semibold tabular-nums tracking-tight sm:text-6xl">{time}</span>
          <span className="text-lg text-muted">{period}</span>
        </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard icon={Percent} label="Completion" value={`${s.pct}%`}>
          <ProgressBar value={s.pct} className="mt-1" />
        </StatCard>
        <StatCard icon={ListChecks} label="Tasks planned" value={s.planned} />
        <StatCard icon={CheckCircle2} label="Completed" value={s.completed} />
        <StatCard icon={Hourglass} label="Pending" value={s.pending} />
        <StatCard icon={Gauge} label="Discipline score" value={s.scored ? `${fmtNum(s.discipline)}/10` : 'Not Rated'} hint={`Study ${s.scores.study == null ? '—' : fmtNum(s.scores.study)} · Health ${fmtNum(rec.scores.health)} · Time ${fmtNum(rec.scores.time)}`} />
        <StatCard icon={Flame} label="Productivity streak" value={`${streak} ${streak === 1 ? 'day' : 'days'}`} hint="Days at 70%+" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
      <section className="card p-5 sm:p-6" aria-labelledby="sugar-summary-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="sugar-summary-title" className="text-lg font-semibold">Monthly sugar summary</h2>
          <span className="text-sm text-muted">{MONTHS[view.m]} {view.y} · {sugarResponseCount} answered {sugarResponseCount === 1 ? 'day' : 'days'}</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-bg p-3">
            <p className="text-sm text-muted">Sugar Taken</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{sugarSummary.taken}</p>
          </div>
          <div className="rounded-lg bg-bg p-3">
            <p className="text-sm text-muted">Sugar-Free Days</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{sugarSummary.free}</p>
          </div>
        </div>
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs text-muted"><span>Monthly Progress</span><span>{sugarResponseCount ? `${Math.round(sugarTakenPercent)}% sugar taken` : 'No responses yet'}</span></div>
          <div className="flex h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={`${sugarSummary.taken} sugar taken days and ${sugarSummary.free} sugar-free days in ${MONTHS[view.m]} ${view.y}`}>
            <div className="h-full bg-rose-500 transition-all" style={{ width: `${sugarTakenPercent}%` }} />
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${sugarFreePercent}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-500" />Sugar taken</span><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-500" />Sugar-free</span></div>
        </div>
      </section>
      <section className="card p-5 sm:p-6" aria-labelledby="junk-summary-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="junk-summary-title" className="text-lg font-semibold">Monthly junk food summary</h2>
          <span className="text-sm text-muted">{MONTHS[view.m]} {view.y} · {junkResponseCount} answered {junkResponseCount === 1 ? 'day' : 'days'}</span>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-lg bg-bg p-3">
            <p className="text-sm text-muted">Junk Food Taken</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{junkSummary.taken}</p>
          </div>
          <div className="rounded-lg bg-bg p-3">
            <p className="text-sm text-muted">Junk-Free Days</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{junkSummary.free}</p>
          </div>
        </div>
        <div className="mt-4">
          <div className="mb-1.5 flex justify-between text-xs text-muted"><span>Monthly Progress</span><span>{junkResponseCount ? `${Math.round(junkTakenPercent)}% junk food taken` : 'No responses yet'}</span></div>
          <div className="flex h-3 overflow-hidden rounded-full bg-line" role="img" aria-label={`${junkSummary.taken} junk food days and ${junkSummary.free} junk-free days in ${MONTHS[view.m]} ${view.y}`}>
            <div className="h-full bg-rose-500 transition-all" style={{ width: `${junkTakenPercent}%` }} />
            <div className="h-full bg-emerald-500 transition-all" style={{ width: `${junkFreePercent}%` }} />
          </div>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted"><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-rose-500" />Junk food taken</span><span><i className="mr-1.5 inline-block h-2 w-2 rounded-full bg-emerald-500" />Junk-free</span></div>
        </div>
      </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Calendar</h2>
          </div>
          <MonthCalendar records={records} view={view} onView={setView} selected={today} onSelect={openPlanner} />
          <div className="mt-4 border-t border-line pt-3"><Legend /></div>
        </section>

        <section className="card p-5 sm:p-6">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-lg font-semibold">Today's targets</h2>
            <button className="btn !py-1.5" onClick={() => openPlanner(today)}><NotebookPen size={15} /> Open planner</button>
          </div>
          {s.planned === 0 ? (
            <EmptyState title="No targets for today yet" text="Add your daily targets in the Daily Planner to start tracking." action={<button className="btn btn-primary mt-2" onClick={() => openPlanner(today)}>Plan today</button>} />
          ) : (
            <ul className="divide-y divide-line">
              {rec.tasks.map((t, i) => t.text.trim() && (
                <li key={t.id} className="flex items-center gap-3 py-2.5">
                  <button
                    role="checkbox" aria-checked={t.done} aria-label={`Mark "${t.text}" ${t.done ? 'incomplete' : 'complete'}`}
                    disabled={!!rec.locked} onClick={() => toggle(i)}
                    className={`grid h-5 w-5 shrink-0 place-items-center rounded-[3px] border border-ink/70 ${t.done ? 'bg-ink text-card' : ''}`}
                  >
                    {t.done && <CheckCircle2 size={14} />}
                  </button>
                  <span className={`flex-1 text-sm ${t.done ? 'text-muted line-through' : ''}`}>{t.text}</span>
                  <span className="text-[11px] text-muted">{priorityForIndex(i)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      {celebrate !== null && <div className={`celebration ${celebrate ? 'celebration-big' : ''}`} role="status"><span>{celebrate ? 'ALL TARGETS COMPLETED! 🏆' : <><b className="check-pop">✓</b> Target Completed! 🎉</>}</span><i>🎉　✦　🎊</i></div>}
    </div>
  );
}
