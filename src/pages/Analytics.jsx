import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { usePlanner } from '../context/PlannerContext';
import LeetCodeStatsCard from '../components/LeetCodeStatsCard';
import { EmptyState, PageHeader, StatCard } from '../components/ui';
import { aggregate, dailySummary, fmtNum, rangeSummary, summarize } from '../lib/stats';
import { MONTHS, MONTHS_SHORT, addDays, eachDay, longDate, monthRange, todayKey, yearRange } from '../lib/dates';

const COLORS = { blue: '#3b5bdb', teal: '#0ea5a4', amber: '#f59e0b', rose: '#f43f5e' };

function ChartCard({ title, hasData, children }) {
  return (
    <section className="card p-5">
      <h3 className="mb-3 font-semibold">{title}</h3>
      <div className="h-64">
        {hasData ? <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer> : (
          <div className="grid h-full place-items-center"><EmptyState title="No records in this period" /></div>
        )}
      </div>
    </section>
  );
}

export default function Analytics() {
  const { records, settings } = usePlanner();
  const now = todayKey();
  const [overallRange, setOverallRange] = useState('30');
  const [mode, setMode] = useState('month');
  const [date, setDate] = useState(now);
  const [month, setMonth] = useState(now.slice(0, 7));
  const [year, setYear] = useState(Number(now.slice(0, 4)));
  const [from, setFrom] = useState(addDays(now, -29));
  const [to, setTo] = useState(now);

  const axis = settings.dark ? '#94a3b8' : '#64748b';
  const grid = settings.dark ? '#2a3458' : '#e5e8f2';
  const tip = { contentStyle: { background: settings.dark ? '#121932' : '#fff', border: `1px solid ${grid}`, borderRadius: 8, fontSize: 12 } };

  const { start, end, label } = useMemo(() => {
    if (mode === 'date') {
      const d = date || now;
      return { start: d, end: d, label: longDate(d) };
    }
    if (mode === 'month') {
      const [y, m] = (month || now.slice(0, 7)).split('-').map(Number);
      const [s, e] = monthRange(y, m - 1);
      return { start: s, end: e, label: `${MONTHS[m - 1]} ${y}` };
    }
    if (mode === 'year') {
      const [s, e] = yearRange(year || Number(now.slice(0, 4)));
      return { start: s, end: e, label: String(year) };
    }
    const a = from || to || now;
    const b = to || from || now;
    const [s, e] = a <= b ? [a, b] : [b, a];
    return { start: s, end: e, label: `${longDate(s)} to ${longDate(e)}` };
  }, [mode, date, month, year, from, to, now]);

  const keys = useMemo(() => eachDay(start, end), [start, end]);
  const agg = useMemo(() => aggregate(records, keys), [records, keys]);
  const finalizedRecords = useMemo(() => Object.fromEntries(Object.entries(records).filter(([, record]) => record.locked)), [records]);

  // Charts: a single date charts its whole month; long ranges are grouped by month.
  const points = useMemo(() => {
    let cs = start, ce = end;
    if (mode === 'date') {
      const [y, m] = start.split('-').map(Number);
      [cs, ce] = monthRange(y, m - 1);
    }
    const ks = eachDay(cs, ce);
    const mk = (lbl, group) => {
      const a = aggregate(finalizedRecords, group);
      return {
        label: lbl, completion: a.avgPct, planned: a.days ? a.planned : null, completed: a.days ? a.completed : null,
        studyPlanned: a.days ? a.studyPlanned : null, studyActual: a.days ? a.studyActual : null,
        discipline: a.discipline, health: a.health, time: a.time, study: a.study,
      };
    };
    if (ks.length > 62) {
      const groups = {};
      ks.forEach((k) => (groups[k.slice(0, 7)] ||= []).push(k));
      return Object.entries(groups).map(([ym, g]) => mk(`${MONTHS_SHORT[Number(ym.slice(5)) - 1]} ${ym.slice(2, 4)}`, g));
    }
    const sameMonth = cs.slice(0, 7) === ce.slice(0, 7);
    return ks.map((k) => mk(sameMonth ? String(Number(k.slice(8))) : `${Number(k.slice(8))}/${Number(k.slice(5, 7))}`, [k]));
  }, [finalizedRecords, start, end, mode]);

  const overview = useMemo(() => {
    const y = Number(end.slice(0, 4));
    return MONTHS_SHORT.map((lbl, m) => {
      const [s, e] = monthRange(y, m);
      const a = aggregate(finalizedRecords, eachDay(s, e));
      return { label: lbl, completion: a.avgPct, discipline: a.discipline == null ? null : a.discipline * 10 };
    });
  }, [finalizedRecords, end]);

  const finalizedOverallRecords = useMemo(() => Object.entries(records)
    .filter(([key, record]) => key <= now && /^\d{4}-\d{2}-\d{2}$/.test(key) && record.locked && record.final?.discipline != null &&
      ['study', 'health', 'time'].every((score) => record.scores?.[score] !== null && record.scores?.[score] !== undefined && Number.isFinite(Number(record.scores[score]))))
    .map(([dateKey, record]) => ({ date: dateKey, score: Number(record.final.discipline) }))
    .sort((a, b) => a.date.localeCompare(b.date)), [records, now]);
  const overallPoints = useMemo(() => {
    const cutoff = overallRange === 'all' ? null : addDays(now, -(Number(overallRange) - 1));
    return finalizedOverallRecords.filter((record) => !cutoff || record.date >= cutoff);
  }, [finalizedOverallRecords, overallRange, now]);
  const overallValues = overallPoints.map((record) => record.score);
  const currentOverall = overallPoints.at(-1)?.score ?? null;
  const averageOverall = overallValues.length ? overallValues.reduce((sum, score) => sum + score, 0) / overallValues.length : null;
  const highestOverall = overallValues.length ? Math.max(...overallValues) : null;
  const lowestOverall = overallValues.length ? Math.min(...overallValues) : null;

  const has = (k) => points.some((p) => p[k] != null);
  const summary = mode === 'date' ? dailySummary(summarize(records[start]), start === now, label) : rangeSummary(agg, label);
  const axisProps = { tick: { fill: axis, fontSize: 12 }, stroke: grid };

  return (
    <div>
      <PageHeader title="Performance analytics" subtitle={`Showing ${label}`} />

      <div className="mb-6"><LeetCodeStatsCard /></div>

      <div className="card mb-6 flex flex-wrap items-end gap-3 p-4">
        <label className="text-sm text-muted">View by
          <select className="field mt-1 block" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="date">Specific date</option>
            <option value="month">Month</option>
            <option value="year">Year</option>
            <option value="range">Custom range</option>
          </select>
        </label>
        {mode === 'date' && <label className="text-sm text-muted">Date<input type="date" className="field mt-1 block" value={date} onChange={(e) => setDate(e.target.value)} /></label>}
        {mode === 'month' && <label className="text-sm text-muted">Month<input type="month" className="field mt-1 block" value={month} onChange={(e) => setMonth(e.target.value)} /></label>}
        {mode === 'year' && <label className="text-sm text-muted">Year<input type="number" min="2000" max="2100" className="field mt-1 block w-28" value={year} onChange={(e) => setYear(Number(e.target.value))} /></label>}
        {mode === 'range' && (
          <>
            <label className="text-sm text-muted">From<input type="date" className="field mt-1 block" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
            <label className="text-sm text-muted">To<input type="date" className="field mt-1 block" value={to} onChange={(e) => setTo(e.target.value)} /></label>
          </>
        )}
      </div>

      <section className="card mb-6 p-5">
        <h2 className="mb-1 font-semibold">Performance summary</h2>
        <p className="text-sm leading-relaxed text-muted">{summary}</p>
      </section>

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-6">
        <StatCard label="Planned tasks" value={agg.planned} />
        <StatCard label="Completed" value={agg.completed} />
        <StatCard label="Incomplete" value={agg.incomplete} />
        <StatCard label="Completion" value={agg.pct == null ? '–' : `${agg.pct}%`} />
        <StatCard label="Study: planned vs actual" value={`${fmtNum(agg.studyPlanned)} / ${fmtNum(agg.studyActual)} h`} />
        <StatCard label="Avg discipline" value={agg.discipline == null ? '–' : `${fmtNum(agg.discipline)}/10`} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Daily task completion (%)" hasData={has('completion')}>
          <BarChart data={points}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" />
            <YAxis domain={[0, 100]} {...axisProps} />
            <Tooltip {...tip} formatter={(v) => `${v}%`} />
            <Bar dataKey="completion" name="Completion" fill={COLORS.blue} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartCard>

        <ChartCard title="Study hours: planned vs actual" hasData={has('studyPlanned') && points.some((p) => p.studyPlanned || p.studyActual)}>
          <BarChart data={points}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" />
            <YAxis {...axisProps} />
            <Tooltip {...tip} />
            <Legend />
            <Bar dataKey="studyPlanned" name="Planned" fill={COLORS.amber} radius={[4, 4, 0, 0]} />
            <Bar dataKey="studyActual" name="Actual" fill={COLORS.teal} radius={[4, 4, 0, 0]} />
          </BarChart>
        </ChartCard>

        <ChartCard title="Discipline score trend" hasData={has('discipline')}>
          <LineChart data={points}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" />
            <YAxis domain={[0, 10]} {...axisProps} />
            <Tooltip {...tip} />
            <Line dataKey="discipline" name="Discipline" stroke={COLORS.blue} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
          </LineChart>
        </ChartCard>

        <ChartCard title="Study, health and time management scores" hasData={has('health') || has('time')}>
          <LineChart data={points}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="label" {...axisProps} interval="preserveStartEnd" />
            <YAxis domain={[0, 10]} {...axisProps} />
            <Tooltip {...tip} />
            <Legend />
            <Line dataKey="study" name="Study" stroke={COLORS.amber} strokeWidth={2} dot={{ r: 3 }} connectNulls />
            <Line dataKey="health" name="Health" stroke={COLORS.teal} strokeWidth={2} dot={{ r: 3 }} connectNulls />
            <Line dataKey="time" name="Time management" stroke={COLORS.rose} strokeWidth={2} dot={{ r: 3 }} connectNulls />
          </LineChart>
        </ChartCard>

        <div className="lg:col-span-2">
          <ChartCard title={`Monthly productivity overview, ${end.slice(0, 4)}`} hasData={overview.some((o) => o.completion != null || o.discipline != null)}>
            <ComposedChart data={overview}>
              <CartesianGrid stroke={grid} vertical={false} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis domain={[0, 100]} {...axisProps} />
              <Tooltip {...tip} />
              <Legend />
              <Bar dataKey="completion" name="Avg completion (%)" fill={COLORS.blue} radius={[4, 4, 0, 0]} />
              <Line dataKey="discipline" name="Avg discipline (scaled to 100)" stroke={COLORS.amber} strokeWidth={2.5} dot={{ r: 3 }} connectNulls />
            </ComposedChart>
          </ChartCard>
        </div>
      </div>

      <section className="mt-10 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-xl font-semibold">Overall Performance Trend</h2><p className="mt-1 text-sm text-muted">Finalized daily overall discipline scores only.</p></div>
          <div className="flex flex-wrap gap-2" aria-label="Overall performance date range">
            {[['7', 'Last 7 days'], ['30', 'Last 30 days'], ['all', 'All available']].map(([value, label]) => <button key={value} className={`btn ${overallRange === value ? 'border-ink bg-ink text-card hover:bg-ink/90' : ''}`} aria-pressed={overallRange === value} onClick={() => setOverallRange(value)}>{label}</button>)}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <StatCard label="Current Overall Score" value={currentOverall == null ? 'Not Rated' : `${fmtNum(currentOverall)}/10`} />
          <StatCard label="Average Overall Score" value={averageOverall == null ? '—' : `${fmtNum(averageOverall)}/10`} />
          <StatCard label="Highest Overall Score" value={highestOverall == null ? '—' : `${fmtNum(highestOverall)}/10`} />
          <StatCard label="Lowest Overall Score" value={lowestOverall == null ? '—' : `${fmtNum(lowestOverall)}/10`} />
          <StatCard label="Days Rated" value={overallPoints.length} />
        </div>
        <section className="card p-5">
          {overallPoints.length ? <div className="h-80"><ResponsiveContainer width="100%" height="100%"><LineChart data={overallPoints} margin={{ top: 12, right: 18, bottom: 8, left: 0 }}>
            <CartesianGrid stroke={grid} vertical={false} />
            <XAxis dataKey="date" {...axisProps} tickFormatter={(value) => `${Number(value.slice(8))} ${MONTHS_SHORT[Number(value.slice(5, 7)) - 1]}`} interval="preserveStartEnd" />
            <YAxis domain={[0, 10]} ticks={[0, 2, 4, 6, 8, 10]} {...axisProps} />
            <Tooltip {...tip} labelFormatter={(value, payload) => payload?.[0]?.payload?.date || value} formatter={(value) => [`${Number(value).toFixed(1)}/10`, 'Overall Score']} />
            <Line type="monotone" dataKey="score" name="Overall Score" stroke={COLORS.blue} strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 6 }} connectNulls={false} />
          </LineChart></ResponsiveContainer></div> : <EmptyState title="No completed daily records available" text="End a day after rating Study, Health, and Time Management to add its final score here." />}
        </section>
      </section>

    </div>
  );
}
