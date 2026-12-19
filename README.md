# Daily Planner & Productivity Tracker

> Plan your day, be on track.

A personal productivity system built around one simple routine: write six targets in the morning, tick them off during the day, and review your discipline at night.

The Daily Planner page is styled like a paper notebook page, with a clean navy-on-white layout, thin dividers and square checkboxes. Around it is a modern dashboard with a sidebar, charts, a performance calendar and dark mode.

## Features

- **Dashboard:** live clock, date, time-based greeting, today's completion rate, planned / completed / pending tasks, discipline score and productivity streak.
- **Daily Planner:** six editable targets (the first three marked Top Priority) with square checkboxes and strikethrough on completed items. Tasks can be edited, deleted (with confirmation) and reopened.
- **Daily self-tracking:** study hours (planned vs actual), screen time (social media, classes), water intake, junk food, and an automatic "completed 70% of target" check.
- **Discipline score:** Study, Health and Time Management scores out of 10, averaged into one overall score with a progress bar.
- **Date-based records:** every date has its own independent record. Open any past date to view or edit it; other dates are never overwritten. A new date starts as a blank planner.
- **Monthly calendar:** colour-coded indicators for excellent, average and low days. Click a date for its full breakdown, plus best day, lowest day, monthly average, total tasks completed and total study hours.
- **Performance analytics:** filter by date, month, year or custom range. Includes task completion, study hours, discipline trend, health and time management charts, a monthly overview and an automatic written summary.
- **LeetCode stats card:** shows your LeetCode activity on the dashboard (configured with your LeetCode username).
- **Accounts and cloud storage:** sign in and keep your records in a PostgreSQL database.
- **Settings:** dark mode and data backup options.
- **Responsive:** works on desktop, laptop, tablet and mobile.

## How performance is calculated

| Item | Rule |
|---|---|
| Day level: Excellent | 80% or more of planned tasks completed |
| Day level: Average | 50% to 79% |
| Day level: Low | Under 50% |
| 70% habit check | Automatically Yes when completion is 70% or more |
| Overall discipline score | Average of Study, Health and Time Management (each 0 to 10) |
| Productivity streak | Consecutive days with 70% or more completion |

## Tech stack

- **Frontend:** React 18, Vite, Tailwind CSS, Recharts, Lucide React
- **Backend:** Node.js server (`server/`)
- **Database:** PostgreSQL (for example Neon)

## Project structure

```
daily-planner/
├── server/            # Node API: auth, planner data, LeetCode proxy
├── src/
│   ├── components/    # Sidebar, calendar, dialogs, shared UI, LeetCode card
│   ├── context/       # App state (records, settings, selected date)
│   ├── lib/           # Date helpers, performance calculations, storage layer
│   └── pages/         # Dashboard, Daily Planner, Calendar, Analytics, Settings, Auth
├── .env.example       # Template for environment variables
├── index.html
└── package.json
```

## Getting started

### Prerequisites

- Node.js 18 or newer (LTS recommended)
- A PostgreSQL database (a free [Neon](https://neon.tech) project works well)

### 1. Install

```bash
git clone https://github.com/Ankit-tiwarii01/Daily-planner.git
cd Daily-planner
npm install
```

### 2. Configure environment variables

Copy the template and fill in your own values:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

| Variable | Description |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `DATABASE_SSL` | `true` for hosted databases such as Neon |
| `SESSION_SECRET` | Long random string used to sign sessions |
| `LEETCODE_USERNAME` | Your LeetCode username for the stats card |
| `LEETCODE_API_BASE_URL` | Base URL of the LeetCode API service |
| `API_PORT` | Port for the API server (default `3001`) |
| `API_HOST` | Host for the API server (default `0.0.0.0`) |
| `API_PROXY_TARGET` | API address the Vite dev server proxies to (default `http://localhost:3001`) |

Generate a session secret in PowerShell:

```powershell
[Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
```

> **Never commit your `.env` file.** It contains secrets and is listed in `.gitignore`.

### 3. Run in development

```bash
npm run dev
```

This starts the API on http://localhost:3001 and the app on **http://localhost:5173**.

### 4. Build for production

```bash
npm run build
npm run preview
```

The production build is written to `dist/`.

## Deployment

The app has two parts, so it needs two hosts:

1. **Backend (Render or similar):** deploy the Node server with your environment variables set.
   - Build command: `npm install`
   - Start command: `npm start`
2. **Frontend (Netlify):**
   - Build command: `npm run build`
   - Publish directory: `dist`
   - Add a redirect so `/api/*` is forwarded to your backend URL, and `/*` falls back to `/index.html`.


## Author

Built by [Ankit Tiwari](https://github.com/Ankit-tiwarii01).
