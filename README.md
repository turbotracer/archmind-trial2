# Interactive Calculator

The repository has separate React frontend and Node.js backend services. PostgreSQL is the backend database; configure it with `DATABASE_URL` or the `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, and `PGPASSWORD` environment variables.

## Local development

Install dependencies in `backend/` and `frontend/` with `npm install`. Start the API with `cd backend && npm start` and the UI with `cd frontend && npm run dev`. The backend health endpoint is `GET /health`.

Apply the initial calculation history schema with `cd backend && npm run migrate`. The migration creates `calculation_history`, with a user-scoped descending timestamp index.

## Managed QA

Run `docker compose -f compose.qa.yml up --build --abort-on-container-exit --exit-code-from qa-all qa-all`. The one-shot suite runs the tracked backend and frontend tests, then builds the frontend, after PostgreSQL is healthy. QA reports are written inside the test container at `/archmind-qa/reports/` when test tooling emits them; they are not mounted into the checkout.
