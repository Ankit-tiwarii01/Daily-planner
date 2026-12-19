import { pool, withTransaction } from './database.js';
import { getLocalUser } from './local-user.js';
import { readJsonBody } from './request-body.js';

const todayKey = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const part = (type) => parts.find((item) => item.type === type).value;
  return `${part('year')}-${part('month')}-${part('day')}`;
};
const validDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) && new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;
const numberOrNull = (value) => value === null || value === undefined || typeof value === 'boolean' || (typeof value === 'string' && !value.trim()) || !Number.isFinite(Number(value)) ? null : Number(value);
const priorityForIndex = (index) => (index < 4 ? 'High' : index < 8 ? 'Medium' : 'Low');
const dateFromPath = (pathname) => pathname.match(/^\/api\/records\/(\d{4}-\d{2}-\d{2})(?:\/(end))?$/);

const dailyRecordFields = `
  INSERT INTO daily_records (
    user_id, record_date, study_score, health_score, time_management_score, overall_score,
    study_planned, study_actual, running_target, running_distance, running_duration,
    daily_steps, water_intake, social_screen_time, class_screen_time, junk_food,
    day_status, locked_at, record_data, updated_at
  ) VALUES (
    $1, $2::date, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16,
    $17, $18, $19::jsonb, now()
  )`;

function normalizeRecord(date, input, { allowFinal = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw Object.assign(new Error('Record must be a JSON object.'), { status: 400 });
  const record = structuredClone(input);
  record.date = date;
  record.tasks = Array.isArray(record.tasks) ? record.tasks.map((task, index) => ({
    id: task?.id ?? index + 1,
    text: typeof task?.text === 'string' ? task.text.slice(0, 500) : '',
    done: task?.done === true,
    priority: priorityForIndex(index),
    category: typeof task?.category === 'string' ? task.category.slice(0, 80) : 'Other',
  })) : [];
  record.study = { planned: record.study?.planned ?? '', actual: record.study?.actual ?? '' };
  record.running = { target: record.running?.target ?? '', distance: record.running?.distance ?? '', duration: record.running?.duration ?? '' };
  record.screen = { social: record.screen?.social ?? '', classes: record.screen?.classes ?? '' };
  record.scores = { study: record.scores?.study ?? null, health: record.scores?.health ?? null, time: record.scores?.time ?? null };
  if (record.sugar !== undefined && record.sugar !== null && typeof record.sugar !== 'boolean') throw Object.assign(new Error('Sugar intake must be Yes, No, or unanswered.'), { status: 400 });
  record.sugar = typeof record.sugar === 'boolean' ? record.sugar : null;
  if ((record.dailySteps === undefined || record.dailySteps === '') && (record.steps?.count ?? record.final?.steps?.count) != null) record.dailySteps = String(record.steps?.count ?? record.final.steps.count);
  for (const [label, score] of Object.entries(record.scores)) {
    if (score !== null && (numberOrNull(score) === null || numberOrNull(score) < 0 || numberOrNull(score) > 10)) throw Object.assign(new Error(`${label} score must be between 0 and 10.`), { status: 400 });
  }
  const rawStepCount = record.dailySteps ?? record.steps?.count ?? record.final?.steps?.count;
  const stepCount = numberOrNull(rawStepCount);
  if (rawStepCount !== undefined && rawStepCount !== null && rawStepCount !== '' && stepCount === null) throw Object.assign(new Error('Daily steps must be a whole number from 0 to 250000.'), { status: 400 });
  if (stepCount !== null && (!Number.isSafeInteger(stepCount) || stepCount < 0 || stepCount > 250_000)) throw Object.assign(new Error('Daily steps must be a whole number from 0 to 250000.'), { status: 400 });
  const numericFields = { study: [record.study.planned, 24], actualStudy: [record.study.actual, 24], runTarget: [record.running.target, 500], runningDistance: [record.running.distance, 500], runningDuration: [record.running.duration, 1440], water: [record.water, 10000], socialScreen: [record.screen.social, 24], classScreen: [record.screen.classes, 24] };
  for (const [label, [value, maximum]] of Object.entries(numericFields)) {
    const number = numberOrNull(value);
    if (value !== null && value !== undefined && value !== '' && number === null) throw Object.assign(new Error(`${label} must be a number.`), { status: 400 });
    if (number !== null && (number < 0 || number > maximum)) throw Object.assign(new Error(`${label} must be between 0 and ${maximum}.`), { status: 400 });
  }
  delete record.id;
  delete record.userId;
  delete record.lockedAt;
  delete record.createdAt;
  delete record.updatedAt;
  if (!allowFinal) {
    delete record.final;
    record.locked = false;
    delete record.endedAt;
  }
  return record;
}

const commonValues = (userId, date, record, dayStatus, lockedAt) => [
  userId, date,
  numberOrNull(record.scores.study), numberOrNull(record.scores.health), numberOrNull(record.scores.time),
  [record.scores.study, record.scores.health, record.scores.time].every((score) => numberOrNull(score) !== null) ? Math.round([record.scores.study, record.scores.health, record.scores.time].reduce((sum, score) => sum + Number(score), 0) / 3 * 10) / 10 : null,
  numberOrNull(record.study.planned), numberOrNull(record.study.actual), numberOrNull(record.running.target), numberOrNull(record.running.distance), numberOrNull(record.running.duration),
  numberOrNull(record.dailySteps ?? record.steps?.count ?? record.final?.steps?.count), numberOrNull(record.water), numberOrNull(record.screen.social), numberOrNull(record.screen.classes), typeof record.junk === 'boolean' ? record.junk : null,
  dayStatus, lockedAt, JSON.stringify(record),
];

async function replaceTasks(client, userId, recordId, tasks) {
  await client.query('DELETE FROM daily_tasks WHERE user_id = $1 AND daily_record_id = $2', [userId, recordId]);
  if (!tasks.length) return;
  const rows = tasks.map((task, position) => ({ client_id: `${position}:${task.id ?? ''}`, title: task.text, position, category: task.category, priority: task.priority, completed: task.done }));
  await client.query(`INSERT INTO daily_tasks(user_id, daily_record_id, client_id, title, position, category, priority, completed)
    SELECT $1, $2, task.client_id, task.title, task.position, task.category, task.priority, task.completed
    FROM jsonb_to_recordset($3::jsonb) AS task(client_id text, title text, position integer, category text, priority text, completed boolean)`, [userId, recordId, JSON.stringify(rows)]);
}

async function loadRecords(userId) {
  const { rows } = await pool.query(`SELECT id, record_date::text, record_data, study_score, health_score, time_management_score, daily_steps, day_status, locked_at, created_at, updated_at
    FROM daily_records WHERE user_id = $1 ORDER BY record_date`, [userId]);
  const taskResult = rows.length ? await pool.query('SELECT daily_record_id, client_id, title, category, priority, completed FROM daily_tasks WHERE user_id=$1 AND daily_record_id=ANY($2::uuid[]) ORDER BY position', [userId, rows.map((row) => row.id)]) : { rows: [] };
  const tasksByRecord = new Map();
  for (const task of taskResult.rows) {
    if (!tasksByRecord.has(task.daily_record_id)) tasksByRecord.set(task.daily_record_id, []);
    tasksByRecord.get(task.daily_record_id).push({ id: task.client_id, text: task.title, category: task.category, priority: task.priority, done: task.completed });
  }
  const records = {};
  for (const row of rows) {
    records[row.record_date] = {
      ...row.record_data,
      id: row.id,
      date: row.record_date,
      scores: {
        study: row.record_data.scores?.study ?? row.study_score,
        health: row.record_data.scores?.health ?? row.health_score,
        time: row.record_data.scores?.time ?? row.time_management_score,
      },
      sugar: typeof row.record_data.sugar === 'boolean' ? row.record_data.sugar : null,
      dailySteps: row.daily_steps ?? row.record_data.dailySteps ?? row.record_data.steps?.count ?? null,
      tasks: tasksByRecord.get(row.id) || [],
      locked: row.day_status === 'locked',
      endedAt: row.locked_at?.toISOString() || row.record_data.endedAt || null,
      createdAt: row.created_at?.toISOString(),
      updatedAt: row.updated_at?.toISOString(),
    };
  }
  return records;
}

async function saveRecord(userId, date, input) {
  if (!validDate(date)) throw Object.assign(new Error('Date must use YYYY-MM-DD format.'), { status: 400 });
  if (date < todayKey()) throw Object.assign(new Error('Past records are read-only.'), { status: 403 });
  const record = normalizeRecord(date, input);
  return withTransaction(async (client) => {
    const values = commonValues(userId, date, record, 'open', null);
    const result = await client.query(`${dailyRecordFields}
      ON CONFLICT(user_id, record_date) DO UPDATE SET
        study_score=EXCLUDED.study_score, health_score=EXCLUDED.health_score, time_management_score=EXCLUDED.time_management_score,
        overall_score=EXCLUDED.overall_score, study_planned=EXCLUDED.study_planned, study_actual=EXCLUDED.study_actual,
        running_target=EXCLUDED.running_target, running_distance=EXCLUDED.running_distance, running_duration=EXCLUDED.running_duration,
        daily_steps=EXCLUDED.daily_steps, water_intake=EXCLUDED.water_intake, social_screen_time=EXCLUDED.social_screen_time,
        class_screen_time=EXCLUDED.class_screen_time, junk_food=EXCLUDED.junk_food, record_data=EXCLUDED.record_data, updated_at=now()
      WHERE daily_records.day_status='open' AND daily_records.record_date >= $20::date
      RETURNING id`, [...values, todayKey()]);
    if (!result.rowCount) throw Object.assign(new Error('This record is locked and cannot be changed.'), { status: 423 });
    await replaceTasks(client, userId, result.rows[0].id, record.tasks);
    return record;
  });
}

function finalizeData(record) {
  const tasks = record.tasks.filter((task) => task.text.trim());
  const completed = tasks.filter((task) => task.done).length;
  const ratings = [record.scores.study, record.scores.health, record.scores.time];
  const discipline = ratings.every((value) => numberOrNull(value) !== null) ? Math.round(ratings.reduce((sum, value) => sum + Number(value), 0) / 3 * 10) / 10 : null;
  record.final = { completion: tasks.length ? Math.round(completed / tasks.length * 100) : 0, completed, total: tasks.length, studyScore: record.scores.study, discipline, overallScore: discipline, dailySteps: numberOrNull(record.dailySteps) };
  record.locked = true;
  record.endedAt = new Date().toISOString();
  return { record, discipline };
}

async function endRecord(userId, date) {
  if (!validDate(date)) throw Object.assign(new Error('Date must use YYYY-MM-DD format.'), { status: 400 });
  if (date !== todayKey()) throw Object.assign(new Error('Only today can be finalized. Future dates remain planning records.'), { status: 403 });
  return withTransaction(async (client) => {
    const { rows } = await client.query('SELECT * FROM daily_records WHERE user_id=$1 AND record_date=$2::date FOR UPDATE', [userId, date]);
    if (!rows[0]) throw Object.assign(new Error('Save at least one planner change before ending the day.'), { status: 404 });
    const row = rows[0];
    if (row.day_status === 'locked') return row.record_data;
    const taskRows = await client.query('SELECT client_id, title, category, priority, completed FROM daily_tasks WHERE user_id = $1 AND daily_record_id = $2 ORDER BY position', [userId, row.id]);
    const record = {
      ...row.record_data,
      scores: {
        study: row.record_data.scores?.study ?? row.study_score,
        health: row.record_data.scores?.health ?? row.health_score,
        time: row.record_data.scores?.time ?? row.time_management_score,
      },
      tasks: taskRows.rows.map((task) => ({ id: task.client_id, text: task.title, category: task.category, priority: task.priority, done: task.completed })),
      date,
    };
    const { record: final, discipline } = finalizeData(record);
    await client.query(`UPDATE daily_records SET day_status='locked', locked_at=now(), overall_score=$3, record_data=$4::jsonb, updated_at=now() WHERE user_id=$1 AND id=$2`, [userId, row.id, discipline, JSON.stringify(final)]);
    return final;
  });
}

async function importLegacyRecords(userId, body) {
  if (!body || !body.records || typeof body.records !== 'object' || Array.isArray(body.records)) throw Object.assign(new Error('Legacy records must be an object keyed by date.'), { status: 400 });
  const entries = Object.entries(body.records).filter(([date, record]) => validDate(date) && record && typeof record === 'object' && Array.isArray(record.tasks));
  if (entries.length > 5000) throw Object.assign(new Error('Import is limited to 5000 daily records per request.'), { status: 413 });
  const today = todayKey();
  let imported = 0;
  await withTransaction(async (client) => {
    for (const [date, raw] of entries) {
      const record = normalizeRecord(date, raw, { allowFinal: true });
      const locked = date <= today && raw.locked === true;
      if (locked) finalizeData(record);
      else { record.locked = false; delete record.final; delete record.endedAt; }
      const importLockedAt = raw.endedAt && Number.isFinite(Date.parse(raw.endedAt)) ? new Date(raw.endedAt) : (locked ? new Date() : null);
      const { rows } = await client.query(`${dailyRecordFields} ON CONFLICT(user_id, record_date) DO NOTHING RETURNING id`, commonValues(userId, date, record, locked ? 'locked' : 'open', importLockedAt));
      if (!rows[0]) continue;
      if (locked) await client.query('UPDATE daily_records SET overall_score=$3, record_data=$4::jsonb WHERE user_id=$1 AND id=$2', [userId, rows[0].id, numberOrNull(record.final?.discipline), JSON.stringify(record)]);
      await replaceTasks(client, userId, rows[0].id, record.tasks);
      imported++;
    }
    if (body.settings && typeof body.settings.dark === 'boolean') await client.query('UPDATE users SET dark_mode=$2 WHERE id=$1', [userId, body.settings.dark]);
  });
  return { imported, skipped: entries.length - imported };
}

export async function handlePlannerApi(req, res, url, jsonResponse) {
  const user = await getLocalUser();
  if (req.method === 'GET' && url.pathname === '/api/records') return jsonResponse(res, 200, { records: await loadRecords(user.id) });
  if (req.method === 'POST' && url.pathname === '/api/records/import-legacy') {
    const result = await importLegacyRecords(user.id, await readJsonBody(req));
    return jsonResponse(res, 200, result);
  }
  if (req.method === 'DELETE' && url.pathname === '/api/records') {
    const { rowCount } = await pool.query(`DELETE FROM daily_records WHERE user_id=$1 AND day_status='open' AND record_date >= $2::date`, [user.id, todayKey()]);
    return jsonResponse(res, 200, { deleted: rowCount });
  }
  const match = dateFromPath(url.pathname);
  if (!match) return null;
  const [, date, ending] = match;
  if (req.method === 'GET' && !ending) {
    if (!validDate(date)) return jsonResponse(res, 400, { error: 'Date must use YYYY-MM-DD format.' });
    const records = await loadRecords(user.id);
    return jsonResponse(res, 200, { record: records[date] || null });
  }
  if (req.method === 'PUT' && !ending) {
    const record = await saveRecord(user.id, date, await readJsonBody(req));
    return jsonResponse(res, 200, { record });
  }
  if (req.method === 'DELETE' && !ending) {
    if (!validDate(date)) return jsonResponse(res, 400, { error: 'Date must use YYYY-MM-DD format.' });
    if (date < todayKey()) return jsonResponse(res, 403, { error: 'Past records are read-only.' });
    const result = await pool.query(`DELETE FROM daily_records WHERE user_id=$1 AND record_date=$2::date AND day_status='open' RETURNING id`, [user.id, date]);
    if (result.rowCount) return jsonResponse(res, 200, { deleted: true });
    const existing = await pool.query('SELECT day_status FROM daily_records WHERE user_id=$1 AND record_date=$2::date', [user.id, date]);
    return existing.rowCount ? jsonResponse(res, 423, { error: 'This record is locked and cannot be deleted.' }) : jsonResponse(res, 200, { deleted: false });
  }
  if (req.method === 'POST' && ending) {
    const record = await endRecord(user.id, date);
    return jsonResponse(res, 200, { record });
  }
  return null;
}
