import { ChevronLeft, ChevronRight } from 'lucide-react';
import { MONTHS, monthGrid, todayKey } from '../lib/dates';
import { summarize } from '../lib/stats';
import { LevelDot } from './ui';

const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/**
 * view = { y, m } (m is 0-11). The parent owns the view so months can be changed freely;
 * records are never touched here, so history is never lost when navigating.
 */
export default function MonthCalendar({ records, view, onView, selected, onSelect, large = false }) {
  const today = todayKey();
  const cells = monthGrid(view.y, view.m);
  const thisYear = new Date().getFullYear();
  const years = [];
  for (let y = Math.min(2020, view.y); y <= Math.max(thisYear + 5, view.y); y++) years.push(y);

  const go = (delta) => {
    const d = new Date(view.y, view.m + delta, 1);
    onView({ y: d.getFullYear(), m: d.getMonth() });
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <select className="field !py-1.5" value={view.m} onChange={(e) => onView({ ...view, m: Number(e.target.value) })} aria-label="Month">
            {MONTHS.map((n, i) => <option key={n} value={i}>{n}</option>)}
          </select>
          <select className="field !py-1.5" value={view.y} onChange={(e) => onView({ ...view, y: Number(e.target.value) })} aria-label="Year">
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        <div className="flex items-center gap-1">
          <button className="btn !px-2" onClick={() => go(-1)} aria-label="Previous month"><ChevronLeft size={16} /></button>
          <button className="btn !py-1.5" onClick={() => { const n = new Date(); onView({ y: n.getFullYear(), m: n.getMonth() }); }}>Today</button>
          <button className="btn !px-2" onClick={() => go(1)} aria-label="Next month"><ChevronRight size={16} /></button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">
        {DOW.map((d) => <div key={d} className="py-1">{d}</div>)}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {cells.map((key, i) => {
          if (!key) return <div key={`e${i}`} />;
          const s = summarize(records[key]);
          const isToday = key === today;
          const isSel = key === selected;
          return (
            <button
              key={key}
              onClick={() => onSelect(key)}
              aria-label={key}
              className={`relative flex flex-col items-center justify-center gap-0.5 rounded-lg border text-sm transition
                ${large ? 'aspect-[4/3] sm:aspect-[5/4]' : 'aspect-square'}
                ${isSel ? 'border-ink bg-ink text-card' : isToday ? 'border-accent bg-accent/10' : 'border-transparent hover:border-line hover:bg-bg'}`}
            >
              <span className={`tabular-nums ${isToday && !isSel ? 'font-bold text-accent' : ''}`}>{Number(key.slice(8))}</span>
              {s?.hasData ? (
                <span className="flex items-center gap-1">
                  <LevelDot level={s.level} className="h-1.5 w-1.5" />
                  {large && s.planned > 0 && <span className="hidden text-[10px] opacity-70 sm:inline">{s.pct}%</span>}
                </span>
              ) : (
                <span className="h-1.5" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
