import { useEffect, useRef, useState } from 'react';
import { Download, Trash2, Upload } from 'lucide-react';
import { usePlanner } from '../context/PlannerContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { PageHeader } from '../components/ui';
import { todayKey } from '../lib/dates';
import { finishLegacyImport, hasLegacyImport, readLegacyData } from '../lib/storage';

export default function Settings() {
  const { records, settings, user, updateSettings, replaceRecords, logout, leetcode, saveLeetcodeUsername } = usePlanner();
  const fileRef = useRef(null);
  const [confirm, setConfirm] = useState(null); // 'reset' | { import: records }
  const [message, setMessage] = useState('');
  const [nameDraft, setNameDraft] = useState(settings.name);
  const [leetcodeUsername, setLeetcodeUsername] = useState(leetcode.username || '');
  const [legacyAvailable, setLegacyAvailable] = useState(() => !hasLegacyImport() && Object.keys(readLegacyData().records).length > 0);
  const count = Object.keys(records).length;
  const lockedCount = Object.entries(records).filter(([date, record]) => record.locked || date < todayKey()).length;

  useEffect(() => { setLeetcodeUsername(leetcode.username || ''); }, [leetcode.username]);

  const exportData = () => {
    const blob = new Blob([JSON.stringify({ version: 1, records }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `planner-backup-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const src = data.records || data;
      const valid = {};
      for (const [k, v] of Object.entries(src)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(k) && v && Array.isArray(v.tasks) && v.scores) valid[k] = v;
      }
      if (!Object.keys(valid).length) throw new Error('empty');
      setConfirm({ import: valid });
    } catch {
      setMessage('That file is not a valid planner backup.');
    }
  };

  const doConfirm = async () => {
    if (confirm === 'reset') {
      let result;
      try { result = await replaceRecords({}); }
      catch (error) { setMessage(`Could not delete records: ${error.message}`); setConfirm(null); return; }
      setMessage(`${result.deleted} editable ${result.deleted === 1 ? 'record deleted' : 'records deleted'}. ${result.remaining} past or locked ${result.remaining === 1 ? 'record remains' : 'records remain'}.`);
    } else {
      try {
        const imported = await replaceRecords(confirm.import);
        setMessage(`Imported ${imported} new records. Existing dates were preserved.`);
      } catch (error) { setMessage(`Could not import records: ${error.message}`); }
    }
    setConfirm(null);
  };

  const importLegacyBrowserData = async () => {
    const legacy = readLegacyData();
    try {
      const imported = await replaceRecords(legacy.records);
      if (typeof legacy.settings.dark === 'boolean') await updateSettings({ dark: legacy.settings.dark });
      finishLegacyImport();
      setLegacyAvailable(false);
      setMessage(`Imported ${imported} browser records into this local profile. Existing records were preserved.`);
    } catch (error) { setMessage(`Could not import browser data: ${error.message}`); }
  };

  const saveLeetcodeSetting = async () => {
    try {
      await saveLeetcodeUsername(leetcodeUsername.trim());
      setMessage('LeetCode username saved for this account.');
    } catch (error) { setMessage(`Could not save LeetCode username: ${error.message}`); }
  };

  return (
    <div className="max-w-2xl">
      <PageHeader title="Settings" />
      <div className="space-y-4">
        <section className="card p-5">
          <h2 className="font-semibold">Profile</h2>
          <p className="mt-2 text-sm text-muted">Signed in as {user.email}</p>
          <label className="mt-3 block text-sm text-muted">
            Name used in the dashboard greeting
            <input className="field mt-1 block w-full" value={nameDraft} onChange={(e) => setNameDraft(e.target.value)} onBlur={() => { if (nameDraft.trim() !== settings.name) updateSettings({ name: nameDraft }).catch((error) => setMessage(`Profile update failed: ${error.message}`)); }} placeholder="Your name" maxLength={80} />
          </label>
          <button className="btn mt-4" onClick={() => logout()}>Log out</button>
        </section>

        <section className="card flex items-center justify-between gap-4 p-5">
          <div>
            <h2 className="font-semibold">Dark mode</h2>
            <p className="text-sm text-muted">Easier on the eyes at night.</p>
          </div>
          <button role="switch" aria-checked={settings.dark} onClick={() => updateSettings({ dark: !settings.dark }).catch((error) => setMessage(`Settings update failed: ${error.message}`))}
            className={`relative h-6 w-11 rounded-full transition ${settings.dark ? 'bg-accent' : 'bg-line'}`}>
            <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${settings.dark ? 'left-[22px]' : 'left-0.5'}`} />
          </button>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">LeetCode profile</h2>
          <p className="mt-1 text-sm text-muted">This username and its cached statistics are saved separately for this account.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <input className="field min-w-0 flex-1" value={leetcodeUsername} onChange={(event) => setLeetcodeUsername(event.target.value)} placeholder="LeetCode username" maxLength={39} />
            <button className="btn" onClick={saveLeetcodeSetting}>Save username</button>
          </div>
        </section>

        <section className="card p-5">
          <h2 className="font-semibold">Your data</h2>
          <p className="mt-1 text-sm text-muted">{count} saved {count === 1 ? 'day' : 'days'}, stored securely in your account.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button className="btn" onClick={exportData} disabled={!count}><Download size={15} /> Export backup</button>
            <button className="btn" onClick={() => fileRef.current?.click()}><Upload size={15} /> Import backup</button>
            <input ref={fileRef} type="file" accept="application/json,.json" className="hidden" onChange={onFile} />
            <button className="btn text-rose-600 dark:text-rose-400" onClick={() => setConfirm('reset')} disabled={!count}><Trash2 size={15} /> Delete all records</button>
            {legacyAvailable && <button className="btn" onClick={importLegacyBrowserData}>Import old browser data into this profile</button>}
          </div>
          {message && <p className="mt-3 text-sm text-muted" role="status">{message}</p>}
        </section>
      </div>

      <ConfirmDialog
        open={!!confirm}
        title={confirm === 'reset' ? 'Delete all records?' : 'Import backup?'}
        message={confirm === 'reset' ? `Editable today and future records will be removed. Past and locked records (${lockedCount}) remain saved.` : 'New dates will be imported. Existing and locked records will not be overwritten.'}
        confirmLabel={confirm === 'reset' ? 'Delete everything' : 'Import'}
        onConfirm={doConfirm} onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
