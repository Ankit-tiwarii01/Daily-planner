import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { pool } from './database.js';

const scrypt = promisify(scryptCallback);
const COOKIE_NAME = 'daily_planner_session';
const SESSION_DAYS = 30;
const LOCAL_PROFILE_EMAIL = 'local@daily-planner.invalid';
const hashToken = (token) => createHash('sha256').update(token).digest('hex');

const cookieValue = (req, name) => {
  for (const pair of (req.headers.cookie || '').split(';')) {
    const index = pair.indexOf('=');
    if (index > 0 && pair.slice(0, index).trim() === name) {
      try { return decodeURIComponent(pair.slice(index + 1).trim()); } catch { return null; }
    }
  }
  return null;
};
const secureCookie = () => process.env.NODE_ENV === 'production' || process.env.COOKIE_SECURE === 'true';
const setSessionCookie = (res, token, maxAge) => res.setHeader('set-cookie', `${COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secureCookie() ? '; Secure' : ''}`);

async function passwordHash(password) {
  const salt = randomBytes(16);
  const derived = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${Buffer.from(derived).toString('hex')}`;
}
async function passwordMatches(password, encoded) {
  const [, saltHex, hashHex] = String(encoded).split('$');
  if (!saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = Buffer.from(await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export const readJsonBody = async (req, maxBytes = 1_000_000) => {
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) throw Object.assign(new Error('Content-Type must be application/json.'), { status: 415 });
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (Buffer.byteLength(body) > maxBytes) throw Object.assign(new Error('Request body is too large.'), { status: 413 });
  }
  try { return JSON.parse(body || '{}'); }
  catch { throw Object.assign(new Error('Request body must contain valid JSON.'), { status: 400 }); }
};

export async function currentUser(req) {
  const token = cookieValue(req, COOKIE_NAME);
  if (!token || token.length > 200) return null;
  const { rows } = await pool.query(`SELECT u.id, u.name, u.email, u.dark_mode AS "darkMode"
    FROM auth_sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=$1 AND s.expires_at>now()`, [hashToken(token)]);
  return rows[0] || null;
}

async function startSession(user, res) {
  await pool.query('DELETE FROM auth_sessions WHERE expires_at<=now()');
  const token = randomBytes(32).toString('base64url');
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  await pool.query('INSERT INTO auth_sessions(token_hash,user_id,expires_at) VALUES ($1,$2,$3)', [hashToken(token), user.id, new Date(Date.now() + maxAge * 1000)]);
  setSessionCookie(res, token, maxAge);
}

const publicUser = (user) => ({ id: user.id, name: user.name, email: user.email, darkMode: user.darkMode });
const validEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;

export async function handleAuth(req, res, url, jsonResponse) {
  if (req.method === 'POST' && url.pathname === '/api/auth/register') {
    const body = await readJsonBody(req, 16_384);
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    if (!name || name.length > 80) return jsonResponse(res, 400, { error: 'Enter a name with 1 to 80 characters.' });
    if (!validEmail(email)) return jsonResponse(res, 400, { error: 'Enter a valid email address.' });
    if (password.length < 10 || Buffer.byteLength(password, 'utf8') > 256) return jsonResponse(res, 400, { error: 'Password must be at least 10 characters.' });
    const encoded = await passwordHash(password);
    let result;
    try {
      const local = await pool.query('SELECT id FROM users WHERE email=$1', [LOCAL_PROFILE_EMAIL]);
      if (local.rows[0]) {
        result = await pool.query('UPDATE users SET name=$2,email=$3,password_hash=$4 WHERE id=$1 RETURNING id,name,email,dark_mode AS "darkMode"', [local.rows[0].id, name, email, encoded]);
      } else {
        result = await pool.query('INSERT INTO users(name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email,dark_mode AS "darkMode"', [name, email, encoded]);
      }
    } catch (error) {
      if (error.code === '23505') return jsonResponse(res, 409, { error: 'An account with that email already exists.' });
      throw error;
    }
    const user = result.rows[0];
    await startSession(user, res);
    return jsonResponse(res, 201, { user });
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/login') {
    const body = await readJsonBody(req, 16_384);
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';
    const { rows } = await pool.query('SELECT id,name,email,password_hash,dark_mode AS "darkMode" FROM users WHERE email=$1', [email]);
    const user = rows[0];
    if (!user || !(await passwordMatches(password, user.password_hash))) return jsonResponse(res, 401, { error: 'Email or password is incorrect.' });
    await startSession(user, res);
    return jsonResponse(res, 200, { user: publicUser(user) });
  }

  if (req.method === 'POST' && url.pathname === '/api/auth/logout') {
    const token = cookieValue(req, COOKIE_NAME);
    if (token && token.length <= 200) await pool.query('DELETE FROM auth_sessions WHERE token_hash=$1', [hashToken(token)]);
    setSessionCookie(res, '', 0);
    return jsonResponse(res, 200, { ok: true });
  }

  if (req.method === 'GET' && url.pathname === '/api/auth/me') {
    const user = await currentUser(req);
    return user ? jsonResponse(res, 200, { user }) : jsonResponse(res, 401, { error: 'Authentication required.' });
  }

  if (req.method === 'PATCH' && url.pathname === '/api/auth/profile') {
    const user = await currentUser(req);
    if (!user) return jsonResponse(res, 401, { error: 'Authentication required.' });
    const body = await readJsonBody(req, 16_384);
    if (body.name !== undefined && (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 80)) return jsonResponse(res, 400, { error: 'Name must contain 1 to 80 characters.' });
    if (body.darkMode !== undefined && typeof body.darkMode !== 'boolean') return jsonResponse(res, 400, { error: 'darkMode must be true or false.' });
    const { rows } = await pool.query(`UPDATE users SET name=COALESCE($2,name), dark_mode=COALESCE($3,dark_mode)
      WHERE id=$1 RETURNING id,name,email,dark_mode AS "darkMode"`, [user.id, body.name?.trim() ?? null, body.darkMode ?? null]);
    return jsonResponse(res, 200, { user: rows[0] });
  }
  return null;
}
