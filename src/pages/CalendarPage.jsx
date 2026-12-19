import { useMemo, useState } from 'react';
import { NotebookPen } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import MonthCalendar from '../components/MonthCalendar';
import { EmptyState, Legend, LevelDot, PageHeader, StatCard } from '../components/ui';
import { LEVELS, aggregate, fmtNum, summarize } from '../lib/stats';
import { MONTHS, eachDay, longDate, monthRange, todayKey } from '../lib/dates';

const Row = ({ label, value }) => (
  <div className="flex items-center justify-between border-b border-line py-2.5 text-sm last:border-0">
    <span className="text-muted">{label}</span>
    <span className="font-medium tabular-nums">{value}</span>
  </div>
);

export default function CalendarPage() {
  const { records, openPlanner } = usePlanner();
  const now = new Date();
  const [view, setView] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [selected, setSelected] = useState(todayKey());

  const month = useMemo(() => {
    const [s, e] = monthRange(view.y, view.m);
    return aggregate(records, eachDay(s, e));
  }, [records, view]);

  const day = summarize(records[selected]);
  const dayLabel = (r) => (r ? longDate(r.key) : '–');

  return (
    <div>
      <PageHeader title="Monthly productivity calendar" subtitle="Click any date to see how that day went." />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card p-5 sm:p-6">
          <MonthCalendar large records={records} view={view} onView={setView} selected={selected} onSelect={setSelected} />
          <div className="mt-4 border-t border-line pt-3"><Legend /></div>
        </section>

        <section className="card p-5 sm:p-6">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">{longDate(selected)}</h2>
              {day?.level && <span className={`mt-1 inline-flex items-center gap-1.5 text-xs ${LEVELS[day.level].text}`}><LevelDot level={day.level} /> {LEVELS[day.level].label}</span>}
            </div>
            <button className="btn !py-1.5" onClick={() => openPlanner(selected)}><NotebookPen size={15} /> {day?.hasData ? 'Open' : 'Plan'}</button>
          </div>
          {day?.hasData ? (
            <div>
              <Row label="Tasks completed" value={day.completed} />
              <Row label="Tasks pending" value={day.pending} />
              <Row label="Completion" value={`${day.pct}%`} />
              {records[selected]?.locked && <Row label="Status" value="Day Completed & Locked" />}
              <Row label="Study hours" value={`${fmtNum(day.studyActual)} h (planned ${fmtNum(day.studyPlanned)} h)`} />
              {(day.runningDistance || day.runningDuration) ? <Row label="Running" value={`${fmtNum(day.runningDistance)} km · ${fmtNum(day.runningDuration)} min`} /> : null}
              <Row label="Discipline score" value={day.scored ? `${fmtNum(day.discipline)}/10` : '–'} />
              <Row label="Health score" value={day.scored ? `${day.scores.health}/10` : '–'} />
              <Row label="Time management score" value={day.scored ? `${day.scores.time}/10` : '–'} />
            </div>
          ) : (
            <EmptyState title="Nothing recorded for this date" text="Open the planner to add targets or log the day." />
          )}
        </section>
      </div>

      <h2 className="mb-3 mt-8 text-lg font-semibold">{MONTHS[view.m]} {view.y}</h2>
      {month.days === 0 ? (
        <EmptyState title="No records this month" text="Stats appear once you save tasks or scores for a date in this month." />
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard label="Best performing day" value={month.best ? `${month.best.pct}%` : '–'} hint={dayLabel(month.best)} />
          <StatCard label="Lowest performing day" value={month.worst ? `${month.worst.pct}%` : '–'} hint={dayLabel(month.worst)} />
          <StatCard label="Average productivity" value={month.avgPct == null ? '–' : `${month.avgPct}%`} hint={`${month.days} active days`} />
          <StatCard label="Tasks completed" value={`${month.completed}/${month.planned}`} />
          <StatCard label="Total study hours" value={`${fmtNum(month.studyActual)} h`} hint={`${fmtNum(month.studyPlanned)} h planned`} />
        </div>
      )}
    </div>
  );
}
