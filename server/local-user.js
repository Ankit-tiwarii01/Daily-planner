import { pool } from './database.js';

const LOCAL_PROFILE_EMAIL = 'local@daily-planner.invalid';

export async function getLocalUser() {
  const { rows } = await pool.query(`SELECT id, name, email, dark_mode AS "darkMode"
    FROM users WHERE email=$1`, [LOCAL_PROFILE_EMAIL]);
  if (!rows[0]) throw new Error('The local planner profile is not initialized.');
  return rows[0];
}
