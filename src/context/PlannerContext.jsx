import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { blankRecord, isBlank, priorityForIndex } from '../lib/stats';
import { todayKey } from '../lib/dates';

const Ctx = createContext(null);
export const usePlanner = () => useContext(Ctx);

async function requestJson(path, options = {}) {
  const response = await fetch(path, { credentials: 'same-origin', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status}).`);
  return data;
}

export function PlannerProvider({ children }) {
  const [records, setRecords] = useState({});
  const [settings, setSettings] = useState({ name: '', dark: false });
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [startupError, setStartupError] = useState('');
  const [saveState, setSaveState] = useState({ status: 'saved', date: null });
  const [leetcode, setLeetcode] = useState({ stats: null, profile: null, lastUpdated: null, endpointChecks: { profile: null, solved: null }, status: { connected: false, message: 'Not synced yet.' } });
  const [leetcodeLoading, setLeetcodeLoading] = useState(false);
  const [page, setPage] = useState('dashboard');
  const [selectedDate, setSelectedDate] = useState(todayKey());
  const timers = useRef(new Map());
  const pendingRecords = useRef(new Map());
  const writeChains = useRef(new Map());
  useEffect(() => {
    let active = true;
    Promise.all([requestJson('/api/profile'), requestJson('/api/records')]).then(([{ user: profile }, { records: savedRecords }]) => {
      if (!active) return;
      setUser(profile);
      setSettings({ name: profile.name || '', dark: !!profile.darkMode });
      setRecords(savedRecords || {});
      setSaveState({ status: 'saved', date: null });
    }).catch((error) => { if (active) setStartupError(error.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; for (const timer of timers.current.values()) window.clearTimeout(timer); };
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', !!settings.dark);
  }, [settings.dark]);

  const updateSettings = useCallback(async (patch) => {
    const body = {};
    if (patch.name !== undefined) body.name = patch.name;
    if (patch.dark !== undefined) body.darkMode = patch.dark;
    const { user: account } = await requestJson('/api/profile', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    setUser(account);
    setSettings({ name: account.name || '', dark: !!account.darkMode });
  }, []);

  const persist = useCallback((date, record) => {
    const previous = writeChains.current.get(date) || Promise.resolve();
    const operation = previous.catch(() => {}).then(async () => {
      const { record: saved } = await requestJson(`/api/records/${date}`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(record) });
      if (pendingRecords.current.get(date) === record) {
        pendingRecords.current.delete(date);
        setRecords((current) => ({ ...current, [date]: saved }));
        setSaveState({ status: 'saved', date });
      }
    }).catch((error) => {
      if (pendingRecords.current.get(date) === record) setSaveState({ status: 'failed', date, error: error.message });
      throw error;
    });
    writeChains.current.set(date, operation);
    return operation;
  }, []);

  const queueSave = useCallback((date, record, delay = 600) => {
    const timer = timers.current.get(date);
    if (timer) window.clearTimeout(timer);
    pendingRecords.current.set(date, record);
    setSaveState({ status: 'saving', date });
    timers.current.set(date, window.setTimeout(() => {
      timers.current.delete(date);
      persist(date, record).catch(() => {});
    }, delay));
  }, [persist]);

  const retrySave = useCallback((date) => {
    const record = pendingRecords.current.get(date) || records[date];
    if (record) queueSave(date, record, 0);
  }, [records, queueSave]);

  const flushSave = useCallback(async (date) => {
    const timer = timers.current.get(date);
    if (timer) { window.clearTimeout(timer); timers.current.delete(date); }
    const pending = pendingRecords.current.get(date);
    if (pending) await persist(date, pending);
    else await writeChains.current.get(date);
  }, [persist]);

  const getRecord = useCallback((date) => records[date] || blankRecord(date), [records]);

  const updateRecord = useCallback((date, fn) => {
    const existing = records[date];
    if (existing?.locked || date < todayKey()) return;
    const current = structuredClone(existing || blankRecord(date));
    current.study ||= { planned: '', actual: '' };
    current.screen ||= { social: '', classes: '' };
    current.running ||= { target: '', distance: '', duration: '' };
    current.scores ||= { study: null, health: null, time: null };
    current.tasks = (current.tasks || []).map((task, i) => ({ ...task, priority: priorityForIndex(i), category: task.category || 'Other' }));
    const next = fn(current);
    if (isBlank(next)) {
      setSaveState({ status: 'saving', date });
      setRecords((previous) => { const copy = { ...previous }; delete copy[date]; return copy; });
      const timer = timers.current.get(date);
      if (timer) window.clearTimeout(timer);
      timers.current.delete(date);
      pendingRecords.current.delete(date);
      const previous = writeChains.current.get(date) || Promise.resolve();
      const deletion = previous.catch(() => {}).then(() => requestJson(`/api/records/${date}`, { method: 'DELETE' }));
      writeChains.current.set(date, deletion);
      deletion.then(() => setSaveState({ status: 'saved', date })).catch((error) => setSaveState({ status: 'failed', date, error: error.message, retry: () => deleteRecord(date) }));
      return;
    }
    next.tasks = (next.tasks || []).map((task, i) => ({ ...task, priority: priorityForIndex(i) }));
    next.date = date;
    setRecords((previous) => ({ ...previous, [date]: next }));
    queueSave(date, next);
  }, [records, queueSave]);

  const deleteRecord = useCallback(async (date) => {
    if (records[date]?.locked || date < todayKey()) return false;
    setSaveState({ status: 'saving', date });
    try {
      await flushSave(date);
      await requestJson(`/api/records/${date}`, { method: 'DELETE' });
      setRecords((previous) => { const copy = { ...previous }; delete copy[date]; return copy; });
      setSaveState({ status: 'saved', date });
      return true;
    } catch (error) {
      setSaveState({ status: 'failed', date, error: error.message, retry: () => deleteRecord(date) });
      throw error;
    }
  }, [records, flushSave]);

  const endDay = useCallback(async (date) => {
    setSaveState({ status: 'saving', date });
    try {
      await flushSave(date);
      const { record } = await requestJson(`/api/records/${date}/end`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      setRecords((previous) => ({ ...previous, [date]: record }));
      setSaveState({ status: 'saved', date });
      return record;
    } catch (error) {
      setSaveState({ status: 'failed', date, error: error.message, retry: () => endDay(date) });
      throw error;
    }
  }, [flushSave]);

  const replaceRecords = useCallback(async (next) => {
    if (!Object.keys(next).length) {
      for (const timer of timers.current.values()) window.clearTimeout(timer);
      timers.current.clear();
      pendingRecords.current.clear();
      await Promise.all([...writeChains.current.values()].map((operation) => operation.catch(() => {})));
      const { deleted } = await requestJson('/api/records', { method: 'DELETE' });
      const { records: savedRecords } = await requestJson('/api/records');
      setRecords(savedRecords || {});
      return { deleted, remaining: Object.keys(savedRecords || {}).length };
    }
    const { imported } = await requestJson('/api/records/import-legacy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ records: next }) });
    const { records: savedRecords } = await requestJson('/api/records');
    setRecords(savedRecords || {});
    return imported;
  }, []);

  const refreshLeetcode = useCallback(async (force = false) => {
    if (!user) return null;
    setLeetcodeLoading(true);
    try {
      const data = await requestJson('/api/leetcode/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ force }) });
      setLeetcode(data);
      return data;
    } catch (error) {
      setLeetcode((current) => ({ ...current, status: { ...current.status, connected: false, message: error.message } }));
      return null;
    } finally { setLeetcodeLoading(false); }
  }, [user]);

  const saveLeetcodeUsername = useCallback(async (username) => {
    const data = await requestJson('/api/leetcode/settings', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username }) });
    setLeetcode(data);
    return data;
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    setLeetcodeLoading(true);
    requestJson('/api/leetcode').then((data) => {
      if (!active) return;
      setLeetcode(data);
      const stale = !data.lastUpdated || Date.now() - Date.parse(data.lastUpdated) >= 30 * 60 * 1000;
      const recentlyAttempted = data.lastAttemptAt && Date.now() - data.lastAttemptAt < 30 * 60 * 1000;
      if (data.username && (stale || !data.status?.connected) && !recentlyAttempted) refreshLeetcode(false);
      else setLeetcodeLoading(false);
    }).catch((error) => {
      if (active) { setLeetcode((current) => ({ ...current, status: { ...current.status, connected: false, message: error.message } })); setLeetcodeLoading(false); }
    });
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') refreshLeetcode(false); }, 30 * 60 * 1000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user, refreshLeetcode]);

  const openPlanner = useCallback((date) => { setSelectedDate(date); setPage('planner'); }, []);

  return (
    <Ctx.Provider value={{ records, settings, user, loading, startupError, saveState, retrySave, leetcode, leetcodeLoading, refreshLeetcode, saveLeetcodeUsername, page, setPage, selectedDate, setSelectedDate, getRecord, updateRecord, deleteRecord, endDay, replaceRecords, updateSettings, openPlanner }}>
      {children}
    </Ctx.Provider>
  );
}
