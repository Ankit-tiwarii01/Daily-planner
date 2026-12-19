import { useState } from 'react';
import { BarChart3, CalendarDays, LayoutDashboard, Menu, Moon, NotebookPen, Settings as SettingsIcon, Sun, X } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';

const ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'planner', label: 'Daily Planner', icon: NotebookPen },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'analytics', label: 'Performance Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: SettingsIcon },
];

export default function Sidebar() {
  const { page, setPage, settings, updateSettings } = usePlanner();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-5 py-6">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-ink text-card"><NotebookPen size={18} /></div>
        <div className="leading-tight">
          <div className="font-semibold">Daily Planner</div>
          <div className="text-xs text-muted">Plan your day, be on track</div>
        </div>
      </div>
      <ul className="flex-1 space-y-1 px-3">
        {ITEMS.map(({ id, label, icon: Icon }) => {
          const active = page === id;
          return (
            <li key={id}>
              <button
                onClick={() => { setPage(id); setOpen(false); }}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${active ? 'bg-ink text-card' : 'text-muted hover:bg-bg hover:text-ink'}`}
              >
                <Icon size={18} /> {label}
              </button>
            </li>
          );
        })}
      </ul>
      <div className="p-3">
        <button className="btn w-full justify-start" onClick={() => updateSettings({ dark: !settings.dark })}>
          {settings.dark ? <Sun size={16} /> : <Moon size={16} />}
          {settings.dark ? 'Light mode' : 'Dark mode'}
        </button>
      </div>
    </nav>
  );

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-card/90 px-4 py-3 backdrop-blur lg:hidden">
        <div className="flex items-center gap-2 font-semibold"><NotebookPen size={18} /> Daily Planner</div>
        <button className="btn !px-2" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={18} /></button>
      </header>

      <aside className="fixed inset-y-0 left-0 z-20 hidden w-64 border-r border-line bg-card lg:block">{nav}</aside>

      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-ink/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-card shadow-soft">
            <button className="btn absolute right-3 top-3 !px-2" onClick={() => setOpen(false)} aria-label="Close menu"><X size={16} /></button>
            {nav}
          </aside>
        </div>
      )}
    </>
  );
}
