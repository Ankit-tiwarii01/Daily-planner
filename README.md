# Daily Planner & Productivity Tracker

React + Vite + Tailwind CSS + Lucide + Recharts. User accounts, planner records, tasks, sessions, profile preferences, and LeetCode settings/statistics are stored in PostgreSQL.

## Run

```bash
npm install
npm run dev      # starts Vite and the Node API service; http://localhost:5173
npm run build    # production build in dist/
```

Copy `.env.example` to `.env` and set `DATABASE_URL` to a PostgreSQL database. Set `DATABASE_SSL=false` only for local PostgreSQL. On startup, the Node API creates or updates the required tables. The API listens on `127.0.0.1` by default during local development.

Legacy planner records left in browser LocalStorage are never imported automatically. Sign into the account that should own them and use **Settings → Import old browser data into this account**. The import skips dates already present and clears the old browser copy only after the server confirms the import.

## Notes

- Each date is stored as its own record (`YYYY-MM-DD`). Opening an empty date shows a blank planner and only saves once you type something.
- Day performance: Excellent 80%+, Average 50-79%, Low under 50% task completion. The streak counts consecutive days at 70%+.
- Study, Health, and Time Management discipline ratings are manual; the overall score is their average. Study-target completion and planned/actual study hours remain separate metrics.
- LeetCode uses only the profile and solved endpoints. The solved endpoint does not provide the total number of available problems, so that card field remains unavailable unless the API adds it.

If the hosted Alfa API is rate-limited, start its published Docker image with `docker run -p 3000:3000 alfaarghya/alfa-leetcode-api:2.0.4`, then set `LEETCODE_API_BASE_URL=http://localhost:3000` in `.env` and restart the planner.
- Export regular backups from Settings. Account records remain in PostgreSQL across browser data clears and backend restarts.

Passwords are stored as salted scrypt hashes. Sessions use random, database-backed tokens in HTTP-only cookies. Planner writes are debounced and confirmed by the API. Historical dates are read-only, and only today's record can be finalized.

