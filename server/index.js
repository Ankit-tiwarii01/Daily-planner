import './load-env.js';
import http from 'node:http';
import { getLocalUser } from './local-user.js';
import { readJsonBody } from './request-body.js';
import { pool, initializeDatabase } from './database.js';
import { handlePlannerApi } from './planner-api.js';

// Hosting platforms such as Render provide PORT and need the server to listen on all interfaces.
// Locally (no PORT set) the server stays on 127.0.0.1:3001 exactly as before.
const port = Number(process.env.API_PORT || process.env.PORT || 3001);
const host = process.env.PORT ? '0.0.0.0' : '127.0.0.1';
const baseUrl = (process.env.LEETCODE_API_BASE_URL || 'https://alfa-leetcode-api.onrender.com').replace(/\/$/, '');
const refreshWindow = 30 * 60 * 1000;
const minimumManualInterval = 10_000;

const emptyStore = (username = '') => ({
  username,
  stats: null,
  profile: null,
  lastUpdated: null,
  lastAttemptAt: null,
  endpointChecks: { profile: null, solved: null },
  status: { connected: false, message: 'Not synced yet.' },
});

async function saveStore(userId, store) {
  const clean = {
    username: store.username,
    stats: store.stats,
    profile: store.profile,
    lastUpdated: store.lastUpdated,
    lastAttemptAt: store.lastAttemptAt,
    endpointChecks: store.endpointChecks,
    status: store.status,
  };
  await pool.query(`INSERT INTO user_leetcode(user_id, username, stats, profile, last_updated, last_attempt_at, endpoint_checks, status, updated_at)
    VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7::jsonb, $8::jsonb, now())
    ON CONFLICT(user_id) DO UPDATE SET username=EXCLUDED.username, stats=EXCLUDED.stats, profile=EXCLUDED.profile,
      last_updated=EXCLUDED.last_updated, last_attempt_at=EXCLUDED.last_attempt_at,
      endpoint_checks=EXCLUDED.endpoint_checks, status=EXCLUDED.status, updated_at=now()`,
    [userId, clean.username, JSON.stringify(clean.stats), JSON.stringify(clean.profile), clean.lastUpdated,
      clean.lastAttemptAt ? new Date(clean.lastAttemptAt) : null,
      JSON.stringify(clean.endpointChecks), JSON.stringify(clean.status)]);
  return clean;
}

async function loadStore(userId) {
  const { rows } = await pool.query(`SELECT username, stats, profile, last_updated, last_attempt_at, endpoint_checks, status
    FROM user_leetcode WHERE user_id=$1`, [userId]);
  if (!rows[0]) return emptyStore();
  const row = rows[0];
  return {
    username: row.username,
    stats: row.stats,
    profile: row.profile,
    lastUpdated: row.last_updated?.toISOString() || null,
    lastAttemptAt: row.last_attempt_at?.getTime() || null,
    endpointChecks: row.endpoint_checks,
    status: row.status,
  };
}

const jsonResponse = (res, status, body) => {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store',
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type',
  });
  res.end(JSON.stringify(body));
};

const apiError = (message, status = null) => Object.assign(new Error(message), { httpStatus: status });

async function requestJson(endpoint, username) {
  const response = await fetch(`${baseUrl}/${encodeURIComponent(username)}${endpoint.path}`, { signal: AbortSignal.timeout(18_000) });
  const text = await response.text();
  let data;
  try { data = JSON.parse(text); }
  catch {
    if (!response.ok) throw apiError(`${endpoint.label}: HTTP ${response.status}${text ? ` — ${text.trim().slice(0, 180)}` : ''}.`, response.status);
    throw apiError(`${endpoint.label}: HTTP ${response.status}; response was not valid JSON.`, response.status);
  }
  if (!response.ok) {
    const detail = data?.message || data?.error || data?.msg;
    throw apiError(`${endpoint.label}: HTTP ${response.status}${detail ? ` — ${String(detail).slice(0, 180)}` : ''}.`, response.status);
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw apiError(`${endpoint.label}: HTTP ${response.status}; response JSON was not an object.`, response.status);
  return { data, httpStatus: response.status };
}

const numberOrNull = (value) => value !== null && value !== undefined && value !== '' && typeof value !== 'boolean' && Number.isFinite(Number(value)) ? Number(value) : null;

function validateProfile(data, username) {
  if (!data.username || typeof data.username !== 'string') throw new Error('Profile endpoint JSON is missing its username field.');
  if (data.username.toLowerCase() !== username.toLowerCase()) throw new Error(`Profile endpoint returned username "${data.username}" instead of "${username}".`);
  return {
    username: data.username,
    name: typeof data.name === 'string' ? data.name : null,
    avatar: typeof data.avatar === 'string' ? data.avatar : null,
  };
}

function validateSolved(data) {
  const required = ['solvedProblem', 'easySolved', 'mediumSolved', 'hardSolved'];
  const missing = required.filter((key) => numberOrNull(data[key]) === null);
  if (missing.length) throw new Error(`Solved endpoint JSON is missing numeric field${missing.length > 1 ? 's' : ''}: ${missing.join(', ')}.`);
  return {
    totalSolved: numberOrNull(data.solvedProblem),
    totalAvailable: null,
    easySolved: numberOrNull(data.easySolved),
    mediumSolved: numberOrNull(data.mediumSolved),
    hardSolved: numberOrNull(data.hardSolved),
  };
}

const activeSync = new Map();
async function performSync(userId, force) {
  const store = await loadStore(userId);
  if (!store.username) {
    store.status = { connected: false, message: 'Set your LeetCode username in Settings to sync statistics.' };
    return saveStore(userId, store);
  }
  const now = Date.now();
  if (store.lastAttemptAt && now - store.lastAttemptAt < minimumManualInterval) {
    store.status = { ...store.status, message: 'Please wait a few seconds before syncing again.' };
    return store;
  }
  if (!force && store.lastUpdated && now - Date.parse(store.lastUpdated) < refreshWindow) return store;

  store.lastAttemptAt = now;
  await saveStore(userId, store);
  const endpoints = [
    { key: 'profile', label: 'Profile endpoint', path: '' },
    { key: 'solved', label: 'Solved endpoint', path: '/solved' },
  ];
  const results = await Promise.allSettled(endpoints.map((endpoint) => requestJson(endpoint, store.username)));
  const checks = {};
  results.forEach((result, index) => {
    const endpoint = endpoints[index];
    checks[endpoint.key] = result.status === 'fulfilled'
      ? { ok: true, httpStatus: result.value.httpStatus, message: 'OK' }
      : { ok: false, httpStatus: result.reason?.httpStatus ?? null, message: result.reason?.message || `${endpoint.label} request failed.` };
  });
  store.endpointChecks = checks;

  const profileResult = results[0];
  const solvedResult = results[1];
  if (profileResult.status === 'rejected' || solvedResult.status === 'rejected') {
    const errors = Object.values(checks).filter((check) => !check.ok).map((check) => check.message);
    store.status = { connected: false, message: errors.join(' ') || 'LeetCode refresh failed.' };
    await saveStore(userId, store); // retain this user's last complete stats object and timestamp
    return store;
  }

  try {
    const profile = validateProfile(profileResult.value.data, store.username);
    const stats = validateSolved(solvedResult.value.data);
    store.profile = profile;
    store.stats = stats;
    store.lastUpdated = new Date().toISOString();
    store.status = { connected: true, message: stats.totalAvailable == null ? 'Connected. Total available is not returned by these endpoints.' : 'Connected.' };
  } catch (error) {
    const message = error.message || 'LeetCode response validation failed.';
    const key = message.startsWith('Profile endpoint') ? 'profile' : 'solved';
    store.endpointChecks[key] = { ok: false, httpStatus: 200, message };
    store.status = { connected: false, message };
  }
  await saveStore(userId, store);
  return store;
}

async function sync(userId, force = false) {
  if (activeSync.has(userId)) return activeSync.get(userId);
  const operation = performSync(userId, force);
  activeSync.set(userId, operation);
  try { return await operation; }
  finally { activeSync.delete(userId); }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type' }); return res.end(); }
  try {
    if (url.pathname === '/api/profile' && req.method === 'GET') return jsonResponse(res, 200, { user: await getLocalUser() });
    if (url.pathname === '/api/profile' && req.method === 'PATCH') {
      const user = await getLocalUser();
      const body = await readJsonBody(req, 16_384);
      if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 80)) return jsonResponse(res, 400, { error: 'Name must contain 1 to 80 characters.' });
      if (body.darkMode !== undefined && typeof body.darkMode !== 'boolean') return jsonResponse(res, 400, { error: 'darkMode must be true or false.' });
      const { rows } = await pool.query(`UPDATE users SET name=COALESCE($2,name), dark_mode=COALESCE($3,dark_mode)
        WHERE id=$1 RETURNING id,name,email,dark_mode AS "darkMode"`, [user.id, body.name?.trim() ?? null, body.darkMode ?? null]);
      return jsonResponse(res, 200, { user: rows[0] });
    }
    if (url.pathname.startsWith('/api/records')) {
      const result = await handlePlannerApi(req, res, url, jsonResponse);
      if (result !== null) return result;
    }
    if (url.pathname.startsWith('/api/leetcode')) {
      const user = await getLocalUser();
      if (req.method === 'GET' && url.pathname === '/api/leetcode') return jsonResponse(res, 200, await loadStore(user.id));
      if (req.method === 'PATCH' && url.pathname === '/api/leetcode/settings') {
        const body = await readJsonBody(req, 16_384);
        const username = typeof body.username === 'string' ? body.username.trim() : null;
        if (username === null || (username && !/^[A-Za-z0-9_-]{1,39}$/.test(username))) {
          return jsonResponse(res, 400, { error: 'Enter a valid LeetCode username (letters, numbers, underscores, or hyphens).'});
        }
        const previous = await loadStore(user.id);
        const store = previous.username.toLowerCase() === username.toLowerCase() ? previous : emptyStore(username);
        if (store === previous) store.username = username;
        else store.status = { connected: false, message: username ? 'Username saved. Sync to load statistics.' : 'No LeetCode username configured.' };
        return jsonResponse(res, 200, await saveStore(user.id, store));
      }
      if (req.method === 'POST' && url.pathname === '/api/leetcode/sync') {
        const body = await readJsonBody(req, 16_384);
        return jsonResponse(res, 200, await sync(user.id, body.force === true));
      }
    }
    return jsonResponse(res, 404, { error: 'Not found' });
  } catch (error) {
    console.error('API request failed:', error);
    return jsonResponse(res, error.status || 500, { error: error.status ? error.message : 'The request could not be completed.' });
  }
});

await initializeDatabase();
server.listen(port, host, () => console.log(`Planner API listening on http://${host}:${port}`));
process.on('SIGTERM', () => { server.close(); pool.end(); });
process.on('SIGINT', () => { server.close(); pool.end(); });
