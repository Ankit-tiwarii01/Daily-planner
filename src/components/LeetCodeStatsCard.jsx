import { Code2, RefreshCw } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';

export default function LeetCodeStatsCard() {
  const { leetcode, leetcodeLoading, refreshLeetcode, setPage } = usePlanner();
  const stats = leetcode.stats;
  const username = leetcode.username || '';
  return (
    <section className="card p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2"><Code2 size={20} /><div><h2 className="font-semibold">LeetCode Statistics</h2>{username ? <a className="text-sm text-muted underline" href={`https://leetcode.com/u/${encodeURIComponent(username)}/`} target="_blank" rel="noreferrer">@{leetcode.profile?.username || username}</a> : <button className="text-sm text-muted underline" onClick={() => setPage('settings')}>Set username in Settings</button>}</div></div>
        <button className="btn" onClick={() => refreshLeetcode(true)} disabled={leetcodeLoading || !username}><RefreshCw size={15} className={leetcodeLoading ? 'animate-spin' : ''} />{leetcodeLoading ? 'Syncing…' : 'Sync Now'}</button>
      </div>
      <p className="text-lg font-semibold">Total Solved: {stats?.totalSolved ?? '—'} <span className="text-muted">/ Total Available: {stats?.totalAvailable ?? 'Unavailable'}</span></p>
      <div className="mt-4 space-y-3">
        {[['Easy', stats?.easySolved, '#22c55e'], ['Medium', stats?.mediumSolved, '#f59e0b'], ['Hard', stats?.hardSolved, '#f43f5e']].map(([label, count, color]) => {
          const width = count == null || !stats?.totalSolved ? 0 : Math.min(100, Number(count) / stats.totalSolved * 100);
          return <div key={label}><div className="mb-1 flex justify-between text-sm"><span>{label}</span><span className="font-semibold">{count ?? '—'}</span></div><div className="h-2 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full" style={{ width: `${width}%`, backgroundColor: color }} /></div></div>;
        })}
      </div>
      <div className="mt-4 flex flex-wrap justify-between gap-2 text-xs text-muted"><span>Last Updated: {leetcode.lastUpdated ? new Date(leetcode.lastUpdated).toLocaleString() : 'Never'}</span><span className={leetcode.status?.connected ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}>{leetcodeLoading ? 'Loading LeetCode stats…' : leetcode.status?.message}</span></div>
      {!leetcode.status?.connected && leetcode.status?.message !== 'Not synced yet.' && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-200">Refresh failed; cached statistics are kept. If the hosted API is rate-limited, run it locally and set <code>LEETCODE_API_BASE_URL=http://localhost:3000</code> in <code>.env</code>.</p>}
    </section>
  );
}
