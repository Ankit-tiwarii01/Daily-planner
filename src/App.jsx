import Sidebar from './components/Sidebar';
import { usePlanner } from './context/PlannerContext';
import Dashboard from './pages/Dashboard';
import DailyPlanner from './pages/DailyPlanner';
import CalendarPage from './pages/CalendarPage';
import Analytics from './pages/Analytics';
import Settings from './pages/Settings';
import AuthPage from './pages/AuthPage';

const PAGES = { dashboard: Dashboard, planner: DailyPlanner, calendar: CalendarPage, analytics: Analytics, settings: Settings };

export default function App() {
  const { page, user, authLoading, startupError, saveState, retrySave } = usePlanner();
  if (authLoading) return <main className="grid min-h-screen place-items-center text-sm text-muted">Loading your planner…</main>;
  if (startupError) return <main className="grid min-h-screen place-items-center px-6 text-center text-sm text-rose-700 dark:text-rose-300">Could not load your planner: {startupError}</main>;
  if (!user) return <AuthPage />;
  const Page = PAGES[page] || Dashboard;
  return (
    <div className="min-h-screen">
      <Sidebar />
      <main className="px-4 py-6 sm:px-8 lg:ml-64 lg:py-10">
        <div className="mx-auto max-w-6xl">
          <div className="mb-4 flex min-h-6 justify-end" aria-live="polite">
            {saveState.status === 'saving' && <span className="text-xs text-muted">Saving…</span>}
            {saveState.status === 'saved' && <span className="text-xs text-muted">Saved successfully</span>}
            {saveState.status === 'failed' && <span className="flex items-center gap-2 text-xs text-rose-600 dark:text-rose-400">Save failed — {saveState.error || 'Retry'}<button className="underline" onClick={() => saveState.retry ? saveState.retry() : retrySave(saveState.date)}>Retry</button></span>}
          </div>
          <Page />
        </div>
      </main>
    </div>
  );
}
