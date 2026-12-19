import './load-env.js';
import pg from 'pg';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is required. Add your PostgreSQL connection string to .env.');
}

const localDatabase = (() => {
  try { return ['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname); }
  catch { return false; }
})();

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_SSL === 'false' || localDatabase ? false : { rejectUnauthorized: true },
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

export async function initializeDatabase() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      name text NOT NULL,
      email text NOT NULL UNIQUE,
      password_hash text NOT NULL,
      dark_mode boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS daily_records (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      record_date date NOT NULL,
      study_score numeric(4,1),
      health_score numeric(4,1),
      time_management_score numeric(4,1),
      overall_score numeric(4,1),
      study_planned numeric(5,2),
      study_actual numeric(5,2),
      running_target numeric(7,2),
      running_distance numeric(7,2),
      running_duration numeric(7,2),
      daily_steps integer,
      water_intake numeric(6,2),
      social_screen_time numeric(5,2),
      class_screen_time numeric(5,2),
      junk_food boolean,
      day_status text NOT NULL DEFAULT 'open' CHECK (day_status IN ('open', 'locked')),
      locked_at timestamptz,
      record_data jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(user_id, record_date)
    );
    CREATE INDEX IF NOT EXISTS daily_records_user_date_idx ON daily_records(user_id, record_date DESC);
    CREATE UNIQUE INDEX IF NOT EXISTS daily_records_id_user_idx ON daily_records(id, user_id);
    CREATE TABLE IF NOT EXISTS daily_tasks (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      daily_record_id uuid NOT NULL REFERENCES daily_records(id) ON DELETE CASCADE,
      client_id text NOT NULL,
      title text NOT NULL,
      position integer NOT NULL DEFAULT 0,
      category text NOT NULL DEFAULT 'Other',
      priority text NOT NULL DEFAULT 'Medium',
      completed boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE(daily_record_id, client_id)
    );
    CREATE INDEX IF NOT EXISTS daily_tasks_user_record_idx ON daily_tasks(user_id, daily_record_id);
    ALTER TABLE daily_tasks ADD COLUMN IF NOT EXISTS position integer NOT NULL DEFAULT 0;
    UPDATE daily_tasks AS task SET user_id = record.user_id
      FROM daily_records AS record
      WHERE task.daily_record_id = record.id AND task.user_id <> record.user_id;
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'daily_tasks_record_owner_fk') THEN
        ALTER TABLE daily_tasks ADD CONSTRAINT daily_tasks_record_owner_fk
          FOREIGN KEY (daily_record_id, user_id) REFERENCES daily_records(id, user_id) ON DELETE CASCADE;
      END IF;
    END $$;
    CREATE TABLE IF NOT EXISTS user_leetcode (
      user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      username text NOT NULL DEFAULT '',
      stats jsonb,
      profile jsonb,
      last_updated timestamptz,
      last_attempt_at timestamptz,
      endpoint_checks jsonb NOT NULL DEFAULT '{}'::jsonb,
      status jsonb NOT NULL DEFAULT '{"connected":false,"message":"Not synced yet."}'::jsonb,
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  const localEmail = 'local@daily-planner.invalid';
  const localResult = await pool.query('SELECT id FROM users WHERE email=$1', [localEmail]);
  let localId = localResult.rows[0]?.id;
  if (!localId) {
    const firstUser = await pool.query('SELECT id FROM users ORDER BY created_at, id LIMIT 1');
    if (firstUser.rows[0]) {
      localId = firstUser.rows[0].id;
      await pool.query("UPDATE users SET email=$2, password_hash='single-user-local-profile' WHERE id=$1", [localId, localEmail]);
    } else {
      const created = await pool.query("INSERT INTO users(name,email,password_hash) VALUES ('Local Planner',$1,'single-user-local-profile') RETURNING id", [localEmail]);
      localId = created.rows[0].id;
    }
  }
  await pool.query('DELETE FROM users WHERE id<>$1', [localId]);
  await pool.query('DROP TABLE IF EXISTS auth_sessions');

}

export async function withTransaction(operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
