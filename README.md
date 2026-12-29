# Interactive calculator foundation

This repository contains the React/Vite frontend, Node.js API, and PostgreSQL
service foundation. Calculator behavior and the scratch-pad canvas are not part
of this setup.

## Start the web app

With Docker Compose installed, run `docker compose up --build` from the
repository root. Open <http://localhost:5173>. The frontend uses the Vite
development proxy to reach the backend at `/api/health`; the backend checks its
PostgreSQL connection at that endpoint. The database is kept on a Compose-scoped
volume. The development database uses PostgreSQL's trust authentication only
on its isolated Compose network and does not expose a database port on the host.

## Managed QA

`qa-targets.yml` maps changed paths to the one-shot services in `compose.qa.yml`.
The managed QA environment can run `qa-backend`, `qa-frontend`, or `qa-all`.
The backend suite requires its Compose PostgreSQL service. Both test suites
write JUnit output under `/archmind-qa/reports` inside their test containers.

Do not use the development Compose database or trust-auth configuration for a
publicly reachable deployment.
