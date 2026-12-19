import { useState } from 'react';
import { Activity, BookOpen, Check, ChevronLeft, ChevronRight, Clock, LockKeyhole, Plus, Trash2, Trophy } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { ProgressBar } from '../components/ui';
import { fmtNum, priorityForIndex, summarize } from '../lib/stats';
import { addDays, longDate, todayKey, weekday } from '../lib/dates';

const underline = 'border-0 border-b border-ink/70 bg-transparent px-1 pb-1 pt-1 outline-none transition focus:border-accent focus:border-b-2';

function Dot() {
  return <span className="h-2 w-2 shrink-0 rounded-full bg-ink" />;
}

function PriorityTag({ index }) {
  const priority = priorityForIndex(index);
  const color = priority === 'High' ? 'bg-rose-500/10 text-rose-700 dark:text-rose-300' : priority === 'Medium' ? 'bg-amber-500/10 text-amber-700 dark:text-amber-300' : 'bg-bg text-muted';
  return <span className={`w-[4.5rem] shrink-0 rounded-md px-2 py-1 text-center text-xs font-medium ${color}`}>{priority}</span>;
}

function Heading({ children }) {
  return (
    <div className="flex items-center gap-3">
      <Dot /><span className="h-px flex-1 bg-ink" />
      <h2 className="text-lg font-semibold sm:text-xl">{children}</h2>
      <span className="h-px flex-1 bg-ink" /><Dot />
    </div>
  );
}

function Dashed() {
  return (
    <div className="flex items-center gap-1 text-ink" aria-hidden="true">
      <Dot /><span className="flex-1 border-t border-dashed border-ink/70" />
      <Dot /><span className="flex-1 border-t border-dashed border-ink/70" /><Dot />
    </div>
  );
}

function Inline({ label, value, onChange, width = 'w-20', max, step = '0.5', disabled = false }) {
  return (
    <label className="flex items-end gap-2 text-[15px]">
      {label} :
      <input type="number" min="0" max={max} step={step} inputMode="decimal" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={`${underline} ${width} text-center disabled:opacity-60`} />
    </label>
  );
}

function YesNo({ value, onChange, readOnly = false }) {
  const opt = (label, v) => {
    const on = value === v;
    return (
      <button
        key={label} type="button" disabled={readOnly} aria-pressed={on}
        onClick={() => onChange(on ? null : v)}
        className={`rounded-full px-3 py-0.5 text-[15px] transition ${on ? 'bg-ink text-card' : 'text-ink/70 hover:bg-bg'} ${readOnly ? 'cursor-default' : ''}`}
      >
        {label}
      </button>
    );
  };
  return <span className="inline-flex items-center gap-1">{opt('Yes', true)}<span className="text-ink/40">/</span>{opt('No', false)}</span>;
}

function ScoreRow({ icon: Icon, label, value, onChange, readOnly = false }) {
  return (
    <div className="border-b border-ink/30 pb-4">
      <div className="flex items-center gap-3">
        <Icon size={26} strokeWidth={1.6} className="shrink-0" />
        <span className="flex-1 text-[15px]">{label} :</span>
        <input
          type="number" min="0" max="10" step="0.1" inputMode="decimal" aria-label={`${label} score`}
          value={value ?? ''} placeholder="—"
          disabled={readOnly} onChange={(e) => onChange(e.target.value === '' ? null : Math.max(0, Math.min(10, Number(e.target.value) || 0)))}
          className={`${underline} w-12 text-center`}
        />
        <span className="text-[15px]">/10</span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <input type="range" min="0" max="10" step="0.1" value={value ?? 0} disabled={readOnly} onInput={(e) => onChange(Number(e.currentTarget.value))} aria-label={`${label} slider`} className="min-w-0 flex-1" />
        <output aria-live="polite" className="w-16 shrink-0 text-right text-sm font-semibold tabular-nums">{value == null ? 'Not Rated' : `${Number(value).toFixed(1)}/10`}</output>
      </div>
      <p className="mt-1 text-right text-xs text-muted">{readOnly ? 'Read-only' : 'Saved automatically'}</p>
    </div>
  );
}

export default function DailyPlanner() {
  const { selectedDate, setSelectedDate, getRecord, updateRecord, deleteRecord, endDay } = usePlanner();
  const [confirm, setConfirm] = useState(null); // { type: 'task', index } | { type: 'day' }
  const [celebration, setCelebration] = useState(null);
  const rec = getRecord(selectedDate);
  const s = summarize(rec);
  const today = todayKey();
  const locked = !!rec.locked || selectedDate < today;
  const upd = (fn) => updateRecord(selectedDate, fn);

  const setText = (i, text) => upd((r) => { r.tasks[i].text = text; if (!text.trim()) r.tasks[i].done = false; return r; });
  const toggle = (i) => {
    const completing = !rec.tasks[i].done;
    upd((r) => { r.tasks[i].done = !r.tasks[i].done; return r; });
    if (completing) {
      const all = rec.tasks.some((t) => t.text.trim()) && rec.tasks.every((t, j) => !t.text.trim() || t.done || j === i);
      setCelebration({ all, message: all ? 'ALL TARGETS COMPLETED! 🏆' : ['Great Job! 🎉', 'One Step Closer!', 'Keep Going!', 'Target Completed!', "You're Doing Amazing!"][Math.floor(Math.random() * 5)] });
      window.setTimeout(() => setCelebration(null), all ? 3000 : 1800);
    }
  };
  const setScore = (k, v) => upd((r) => { r.scores[k] = v; return r; });

  const doConfirm = async () => {
    if (confirm.type === 'task') upd((r) => { r.tasks.splice(confirm.index, 1); return r; });
    else if (confirm.type === 'clear') {
      try { await deleteRecord(selectedDate); } catch { return; }
    } else {
      try { await endDay(selectedDate); } catch { return; }
    }
    setConfirm(null);
  };

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <button className="btn !px-2" onClick={() => setSelectedDate(addDays(selectedDate, -1))} aria-label="Previous day"><ChevronLeft size={16} /></button>
          <button className="btn" onClick={() => setSelectedDate(today)} disabled={selectedDate === today}>Today</button>
          <button className="btn !px-2" onClick={() => setSelectedDate(addDays(selectedDate, 1))} aria-label="Next day"><ChevronRight size={16} /></button>
        </div>
        <div className="flex min-w-[200px] flex-1 items-center gap-3 sm:max-w-xs">
          <div className="flex-1">
            <div className="mb-1 flex justify-between text-xs text-muted">
              <span>{s.completed} of {s.planned} done</span><span>{s.pct}%</span>
            </div>
            <ProgressBar value={s.pct} />
          </div>
        </div>
        {locked ? <span className="btn cursor-default"><LockKeyhole size={15} /> {rec.locked ? 'Day Locked' : 'Past Day · Read-only'}</span> : <div className="flex gap-2"><button className="btn" disabled={!s.hasData} onClick={() => setConfirm({ type: 'clear' })}><Trash2 size={15} /> Clear day</button><button className="btn btn-primary" disabled={!s.hasData || selectedDate !== today} title={selectedDate !== today ? 'Only today can be finalized' : undefined} onClick={() => setConfirm({ type: 'end' })}>End My Day</button></div>}
      </div>

      <article className="card p-2 sm:p-3">
        <div className="rounded-xl border border-ink/70 px-4 py-6 sm:px-10 sm:py-9">
          <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <label className="flex items-end gap-2 text-lg font-semibold">
              Date:
              <input type="date" value={selectedDate} onChange={(e) => e.target.value && setSelectedDate(e.target.value)} className={`${underline} min-w-[10.5rem] font-normal text-base`} aria-label="Select date" />
            </label>
            <div className="flex items-end gap-2 text-lg font-semibold">
              Day:
              <span className="min-w-[8rem] border-b border-ink/70 px-1 pb-1 text-base font-normal">{weekday(selectedDate)}</span>
            </div>
          </header>

          <Heading>Today's Targets</Heading>

          <ol className="mt-6 space-y-3">
            {rec.tasks.map((t, i) => (
              <li key={t.id} className="flex items-end gap-2 sm:gap-3">
                <span className="w-5 shrink-0 pb-1 text-[15px]">{i + 1}.</span>
                <PriorityTag index={i} />
                <input
                  type="text" value={t.text} disabled={locked} onChange={(e) => setText(i, e.target.value)} maxLength={140}
                  aria-label={`Target ${i + 1}`}
                  className={`${underline} min-w-0 flex-1 text-[15px] ${t.done ? 'text-ink/50 line-through' : ''}`}
                />
                {t.text.trim() && <span className="hidden pb-1 text-xs text-muted sm:inline">{t.done ? 'Done' : 'Open'}</span>}
                <button
                  className="pb-1 text-ink/50 transition hover:text-rose-500 disabled:opacity-20 disabled:hover:text-ink/50"
                  disabled={locked || !t.text.trim()} onClick={() => setConfirm({ type: 'task', index: i })} aria-label={`Delete target ${i + 1}`}
                >
                  <Trash2 size={16} />
                </button>
                <button
                  role="checkbox" aria-checked={t.done} aria-label={`Target ${i + 1} completed`}
                  disabled={locked || !t.text.trim()} onClick={() => toggle(i)}
                  className={`mb-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-[3px] border border-ink/70 transition disabled:opacity-40 ${t.done ? 'bg-ink text-card' : ''}`}
                >
                  {t.done && <Check size={16} strokeWidth={3} />}
                </button>
              </li>
            ))}
          </ol>

          {!locked && <button className="btn mt-4" onClick={() => upd((r) => { r.tasks.push({ id: Date.now(), text: '', done: false, priority: priorityForIndex(r.tasks.length), category: 'Other' }); return r; })}><Plus size={15} /> Add More Targets</button>}
          {rec.locked && <div className="mt-4 rounded-lg bg-bg px-3 py-3 text-sm"><p className="font-semibold">Status: Day Completed &amp; Locked · {rec.endedAt ? new Date(rec.endedAt).toLocaleString() : 'Previously finalized'}</p><p className="mt-1 text-muted">Final performance: {rec.final?.completion ?? s.pct}% · {rec.final?.completed ?? s.completed}/{rec.final?.total ?? s.planned} tasks · Discipline {rec.final?.discipline == null ? 'Not Rated' : `${Number(rec.final.discipline).toFixed(1)}/10`} · Study {fmtNum(s.studyActual)} h · Running {fmtNum(s.runningDistance)} km</p></div>}
          {!rec.locked && selectedDate < today && s.hasData && <div className="mt-4 rounded-lg bg-bg px-3 py-3 text-sm"><p className="font-semibold">Past date · read-only</p><p className="mt-1 text-muted">This day was not finalized, so it is excluded from finalized performance graphs.</p></div>}

          <div className="my-8"><Dashed /></div>

          <div className="grid gap-8 md:grid-cols-[1.15fr_1px_1fr] md:gap-6">
            <div className="space-y-5">
              <section className="border-b border-ink/30 pb-5">
                <p className="mb-3 text-[15px]">• Study hours :</p>
                <div className="flex flex-wrap gap-x-6 gap-y-3 pl-3">
                  <Inline disabled={locked} label="Planned" value={rec.study.planned} max="24" onChange={(v) => upd((r) => { r.study.planned = v; return r; })} />
                  <Inline disabled={locked} label="Actual" value={rec.study.actual} max="24" onChange={(v) => upd((r) => { r.study.actual = v; return r; })} />
                </div>
              </section>

              <section className="border-b border-ink/30 pb-5">
                <p className="mb-3 text-[15px]">• Running performance :</p>
                <div className="flex flex-wrap gap-x-6 gap-y-3 pl-3"><Inline disabled={locked} label="Target (km)" value={rec.running?.target || ''} max="500" step="0.1" onChange={(v) => upd((r) => { r.running.target = v; return r; })} /><Inline disabled={locked} label="Actual (km)" value={rec.running?.distance || ''} max="500" step="0.1" onChange={(v) => upd((r) => { r.running.distance = v; return r; })} /><Inline disabled={locked} label="Duration (min)" value={rec.running?.duration || ''} max="1440" onChange={(v) => upd((r) => { r.running.duration = v; return r; })} /></div>
              </section>


              <section className="border-b border-ink/30 pb-5">
                <p className="mb-3 text-[15px]">• Screen time :</p>
                <div className="space-y-3 pl-3">
                  <Inline disabled={locked} label="Social media" width="w-24" max="24" value={rec.screen.social} onChange={(v) => upd((r) => { r.screen.social = v; return r; })} />
                  <Inline disabled={locked} label="Classes" width="w-24" max="24" value={rec.screen.classes} onChange={(v) => upd((r) => { r.screen.classes = v; return r; })} />
                </div>
              </section>

              <section className="border-b border-ink/30 pb-5">
                <p className="text-[15px]">• Did you complete equal to or more than 70% of your target :</p>
                <div className="mt-2 flex items-center gap-2 pl-3">
                  <YesNo value={s.planned > 0 ? s.met70 : null} readOnly onChange={() => {}} />
                  <span className="text-xs text-muted">{s.planned > 0 ? `Automatic · ${s.pct}% done` : 'Add targets to calculate'}</span>
                </div>
              </section>

              <section className="border-b border-ink/30 pb-5">
                <Inline disabled={locked} label="• Water intake (in LTR)" width="w-20" step="0.1" value={rec.water} onChange={(v) => upd((r) => { r.water = v; return r; })} />
              </section>

              <section className="flex items-center gap-2 text-[15px]">
                • Junk food :
                <YesNo value={rec.junk} readOnly={locked} onChange={(v) => upd((r) => { r.junk = v; return r; })} />
              </section>
            </div>

            <div className="hidden bg-ink md:block" aria-hidden="true" />

            <div>
              <h3 className="mb-6 text-center text-lg font-semibold">Discipline Score</h3>
              <div className="space-y-5">
                <ScoreRow icon={BookOpen} label="Study rating" value={rec.scores.study} onChange={(v) => setScore('study', v)} readOnly={locked} />
                <ScoreRow icon={Activity} label="Health" value={rec.scores.health} onChange={(v) => setScore('health', v)} readOnly={locked} />
                <ScoreRow icon={Clock} label="Time management" value={rec.scores.time} onChange={(v) => setScore('time', v)} readOnly={locked} />
              </div>
              <div className="mt-6">
                <div className="mb-1.5 flex items-baseline justify-between text-[15px]">
                  <span>Overall</span>
                  <span className="font-semibold tabular-nums">{s.scored ? `${Number(s.discipline).toFixed(1)} / 10` : 'Not Rated'}</span>
                </div>
                <ProgressBar value={s.discipline} max={10} className="!h-2.5" />
              </div>
              <section className="mt-8 border-t border-ink/30 pt-5">
                <h3 className="text-center text-lg font-semibold">Sugar Intake Tracker</h3>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-[15px]">Did you consume sugar today?</span>
                  <YesNo value={rec.sugar ?? null} readOnly={locked} onChange={(value) => upd((r) => { r.sugar = value; return r; })} />
                </div>
                <p className="mt-2 text-right text-xs text-muted">{locked ? 'Read-only' : 'Saved automatically'}</p>
              </section>
            </div>
          </div>

          <div className="my-8"><Dashed /></div>
          <p className="flex items-center justify-center gap-3 text-center font-semibold">
            <span className="hidden h-px w-16 bg-ink/60 sm:block" /> ✦ <span>Plan your day, be on track.</span> ✦ <span className="hidden h-px w-16 bg-ink/60 sm:block" />
          </p>
        </div>
      </article>
      <p className="mt-3 text-center text-xs text-muted">{longDate(selectedDate)} · changes save automatically</p>

      <ConfirmDialog
        open={!!confirm}
        title={confirm?.type === 'end' ? 'Are you sure you want to end your day?' : confirm?.type === 'clear' ? 'Clear this day?' : 'Delete this target?'}
        message={confirm?.type === 'end' ? 'Your daily performance will be permanently saved. After Day End, this date is read-only.' : confirm?.type === 'clear' ? `All tasks, hours and scores saved for ${longDate(selectedDate)} will be removed. This cannot be undone.` : 'The target text and its completion status will be removed.'}
        confirmLabel={confirm?.type === 'end' ? 'Confirm & End Day' : confirm?.type === 'clear' ? 'Clear day' : 'Delete'}
        onConfirm={doConfirm} onCancel={() => setConfirm(null)}
      />
      {celebration && <div key={celebration.message} className={`celebration ${celebration.all ? 'celebration-big' : ''}`} role="status"><span>{celebration.all ? <Trophy className="inline" size={20} /> : <b className="check-pop">✓</b>} {celebration.message}</span><i>🎉　✦　🎊</i></div>}
    </div>
  );
}
