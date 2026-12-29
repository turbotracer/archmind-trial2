# Interactive calculator foundation

This repository contains a Node.js backend, a React-based browser UI, and a PostgreSQL foundation for calculation history. The scratch panel is a placeholder; canvas input, arithmetic execution, and user/session behavior are not part of this foundation task.

## Services

- Backend: `npm --prefix backend start` (port 3000; `GET /healthz` checks PostgreSQL).
- Frontend: `npm --prefix frontend start` (port 5173).
- Backend tests: `npm --prefix backend test`.
- Frontend tests: `npm --prefix frontend test`.

Install dependencies with `npm --prefix backend ci` and `npm --prefix frontend ci`. Set backend `DATABASE_URL` to a PostgreSQL connection URL, for example `postgres://calculator:calculator@localhost:5432/calculator`. The backend requires this environment setting. Start PostgreSQL, then run `DATABASE_URL=... npm --prefix backend run migrate` before starting the backend. The migration at `backend/sql/001-calculation-history.sql` creates the history table.

The frontend loads React and ReactDOM through the import map in `frontend/index.html`; browsers need access to the configured esm.sh URLs. Database credentials are not sent to the frontend.

## Managed QA

Run both one-shot suites with `docker compose -f compose.qa.yml run --rm qa-all`. The backend suite waits for PostgreSQL health and successful migration; the frontend suite tests its server. `qa-targets.yml` maps changed paths to suites. Reports are written inside test containers at `/archmind-qa/reports`; PostgreSQL data is ephemeral.

For application services, use `docker compose -f compose.qa.yml up --build postgres db-migrate backend frontend`.
