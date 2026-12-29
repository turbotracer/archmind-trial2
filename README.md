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

## Backend calculation API

`POST /api/calculate` continues to accept basic arithmetic requests as
`{"left": 8, "operator": "+", "right": 3}` and returns `{"result": 11}`.
Scientific expression requests use `{"expression": "sin(30)", "angleMode": "DEG"}`
and return the same result shape. `angleMode` is `DEG` or `RAD` and defaults to
`DEG` when omitted. Successful calculations are written to
`calculation_history` with the original expression, numeric result, and angle
mode; rejected requests do not create history records. `GET /api/history`
returns those stored records, including their `angle_mode`.

The scientific evaluator supports `sin`, `cos`, `tan`, `asin`, `acos`, `atan`,
`sqrt`, `abs`, `ln`, `log10`, and `exp`, with `pi`/`π` and `e` constants.
Function calls require parentheses. Expressions support integer, decimal, and
scientific-notation numbers; parentheses; unary signs; `+`, `-`, `*`, `/`, and
right-associative `^`; and standard precedence (`-2^2` is `-4`). Multiplication
must be explicit: use `2*pi` or `2*(3+4)`, not `2pi` or `2(3+4)`. Trigonometric
functions use the selected angle mode, including inverse trig results. These
supported functions, syntax, and angle conventions follow approved decision
`D-b6201d5c998d15e0`.

Errors distinguish invalid syntax, unsupported functions, division by zero,
real-number domain errors (for example, `sqrt(-1)` or `tan(90)` in DEG), and
non-finite results. Implicit multiplication errors ask the user to add `*`.
Rejected calculations do not create history records.

## Calculation API and regression evidence

The `POST /api/calculate` route is handled in `backend/server.js`; the React
caller in `frontend/src/app.js` sends the expression and angle mode and reads
the numeric `result` from the response. The route also supports the existing
basic arithmetic request shape documented above. This route and caller are
recorded in approved task evidence T-fa645b8e889dc567 (source
24af424c45450ebc8afb17dda9a74d37357bb0f1).

`backend/test/scientific.test.js` covers scientific API success, history
retrieval, and rejected requests that must not create history. The success
assertions check the original expression, numeric result, and saved angle
mode. `backend/test/database.test.js` covers basic arithmetic API results
and basic-calculation history retrieval.
