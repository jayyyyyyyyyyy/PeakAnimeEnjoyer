# Automated tests

## Before running

- Install Node.js 22.13+, npm 10.9.9, and dependencies with `npm ci`.
- Install and start Docker Desktop.
- No Supabase account, production credentials, or `.env.local` file is needed.

## Commands

```bash
npm test
npm run test:integration
```

`npm test` runs deterministic unit tests and checks migration contracts.

`npm run test:integration` starts the repository's pinned Supabase stack,
resets its isolated local database, applies every tracked migration, loads
fake anime from `supabase/seed.sql`, and runs:

- `season-status-transitions.sql`: accepts legal and legacy transitions,
  rejects illegal jumps and reopening a finished season.
- `auth-season.integration.mjs`: creates two disposable accounts through
  Supabase Auth, verifies login and automatic profiles, creates a club, joins
  by invite, then runs proposals, challenge, interest votes, progress, reviews,
  reveal, and finish through the local Supabase API.
- `club-settings.integration.mjs`: phase order, review categories and the live
  signal, including two members who write the same review text.

Set `SUPABASE_DB_PORT` if another branch's stack already uses the port.

The integration command uses the local API at `127.0.0.1:54321` and a dedicated
database port at `54330`; it never targets the hosted project. It resets that
local test database on every run, so any data stored in the test stack is
deleted and reseeded. Do not put personal or production data in this stack.
The service image versions are pinned in `supabase/supabase.lock`.

GitHub Actions runs both commands on every push and pull request. Keep test
accounts, anime fixtures, and season data synthetic and deterministic.
