# Interactive calculator foundation

This repository provides a React/Vite web frontend, a Node.js HTTP backend, and
PostgreSQL connectivity. Calculator operations, history, accounts, and the
scratchpad are not implemented in this foundation task.

## Requirements

- Docker with the Compose plugin, for the full local stack; or
- Node.js 20+ and PostgreSQL 16+ to run the services directly.

## Configuration

The backend reads `DATABASE_URL`, or the standard `PGHOST`, `PGPORT`,
`PGDATABASE`, `PGUSER`, and `PGPASSWORD` variables. Defaults are suitable for
local development except for the database password. Set `POSTGRES_PASSWORD`
in your shell before using Compose; it is not committed to the repository:

```sh
export POSTGRES_PASSWORD='choose-a-local-password'
```

## Start the web app with Compose

```sh
docker compose up --build
```

Open <http://localhost:5173>. The Vite development server proxies `/api` to the
backend. `GET /api/health` reports whether the backend can query PostgreSQL.
The backend also listens on <http://localhost:3000>.

To stop the services, run `docker compose down`. Add `-v` only if you also want
to remove the local PostgreSQL data volume.

## Start services directly

Start a local PostgreSQL instance, create a database and user, then export the
connection variables. For example:

```sh
export PGHOST=localhost PGPORT=5432 PGDATABASE=calculator PGUSER=calculator
export PGPASSWORD='your-local-password'
```

In `backend/`, install dependencies and start the API with `npm install` and
`npm start`. In another terminal, install dependencies in `frontend/` and run
`npm install` and `npm run dev`. The frontend dev server proxies requests to
`http://localhost:3000` by default.

## Tests and managed QA

Run the isolated unit tests with `npm test` from each service directory. The
managed QA Compose stack includes a real PostgreSQL connectivity test and runs
both service test suites:

```sh
docker compose -f compose.qa.yml run --rm qa-all
```

QA service/path routing is declared in `qa-targets.yml`. No QA reports or test
data are written into the source checkout.
diff --git a/compose.yml b/compose.yml
new file mode 100644
index 0000000..5123664
--- /dev/null
+++ b/compose.yml
@@ -0,0 +1,55 @@
+services:
+  postgres:
+    image: postgres:16-alpine
+    environment:
+      POSTGRES_DB: calculator
+      POSTGRES_USER: calculator
+      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD in the environment}
+    volumes:
+      - postgres-data:/var/lib/postgresql/data
+    healthcheck:
+      test: ["CMD-SHELL", "pg_isready -U calculator -d calculator"]
+      interval: 5s
+      timeout: 3s
+      retries: 10
+
+  backend:
+    build:
+      context: ./backend
+    environment:
+      PGHOST: postgres
+      PGPORT: 5432
+      PGDATABASE: calculator
+      PGUSER: calculator
+      PGPASSWORD: ${POSTGRES_PASSWORD:?Set POSTGRES_PASSWORD in the environment}
+      PORT: 3000
+    depends_on:
+      postgres:
+        condition: service_healthy
+    ports:
+      - "3000:3000"
+
+  frontend:
+    build:
+      context: ./frontend
+    environment:
+      VITE_BACKEND_TARGET: http://backend:3000
+    depends_on:
+      backend:
+        condition: service_started
+    ports:
+      - "5173:5173"
+
+volumes:
+  postgres-data:
diff --git a/compose.qa.yml b/compose.qa.yml
new file mode 100644
index 0000000..8995f91
--- /dev/null
+++ b/compose.qa.yml
@@ -0,0 +1,58 @@
+services:
+  postgres:
+    image: postgres:16-alpine
+    environment:
+      POSTGRES_DB: calculator_qa
+      POSTGRES_USER: calculator
+      POSTGRES_PASSWORD: qa-only-password
+    healthcheck:
+      test: ["CMD-SHELL", "pg_isready -U calculator -d calculator_qa"]
+      interval: 3s
+      timeout: 3s
+      retries: 15
+    tmpfs:
+      - /var/lib/postgresql/data
+
+  qa-backend-tests:
+    build:
+      context: ./backend
+    command: ["npm", "run", "test:qa"]
+    environment:
+      PGHOST: postgres
+      PGPORT: 5432
+      PGDATABASE: calculator_qa
+      PGUSER: calculator
+      PGPASSWORD: qa-only-password
+      ARCHMIND_QA_REPORT_DIR: /archmind-qa/reports
+    depends_on:
+      postgres:
+        condition: service_healthy
+
+  qa-frontend-tests:
+    build:
+      context: ./frontend
+    command: ["npm", "test"]
+    environment:
+      ARCHMIND_QA_REPORT_DIR: /archmind-qa/reports
+
+  qa-all:
+    image: alpine:3.20
+    command: ["/bin/sh", "-c", "echo 'All calculator foundation QA suites passed'"]
+    depends_on:
+      qa-backend-tests:
+        condition: service_completed_successfully
+      qa-frontend-tests:
+        condition: service_completed_successfully
diff --git a/qa-targets.yml b/qa-targets.yml
new file mode 100644
index 0000000..65f5942
--- /dev/null
+++ b/qa-targets.yml
@@ -0,0 +1,18 @@
+paths:
+  backend/**:
+    - qa-backend-tests
+    - qa-all
+  frontend/**:
+    - qa-frontend-tests
+    - qa-all
+  compose.yml:
+    - qa-backend-tests
+    - qa-frontend-tests
+    - qa-all
+  compose.qa.yml:
+    - qa-backend-tests
+    - qa-frontend-tests
+    - qa-all
+  qa-targets.yml:
+    - qa-backend-tests
+    - qa-frontend-tests
+    - qa-all
diff --git a/backend/Dockerfile b/backend/Dockerfile
new file mode 100644
index 0000000..3094bf2
--- /dev/null
+++ b/backend/Dockerfile
@@ -0,0 +1,12 @@
+FROM node:20-alpine
+WORKDIR /app
+COPY package.json ./
+RUN npm install --omit=dev --no-audit --no-fund
+COPY src ./src
+COPY test ./test
+ENV NODE_ENV=production
+EXPOSE 3000
+CMD ["npm", "start"]
diff --git a/backend/package.json b/backend/package.json
new file mode 100644
index 0000000..3be3461
--- /dev/null
+++ b/backend/package.json
@@ -0,0 +1,13 @@
+{
+  "name": "interactive-calculator-backend",
+  "version": "1.0.0",
+  "private": true,
+  "type": "module",
+  "scripts": {
+    "start": "node src/server.js",
+    "test": "node --test test/app.test.js",
+    "test:qa": "node --test test/app.test.js test/postgres.qa.test.js"
+  },
+  "dependencies": {
+    "pg": "8.13.1"
+  }
+}
diff --git a/backend/src/config.js b/backend/src/config.js
new file mode 100644
index 0000000..85bc84b
--- /dev/null
+++ b/backend/src/config.js
@@ -0,0 +1,21 @@
+export function getDatabaseConfig(env = process.env) {
+  if (env.DATABASE_URL) return env.DATABASE_URL;
+
+  return {
+    host: env.PGHOST || 'localhost',
+    port: Number(env.PGPORT || 5432),
+    database: env.PGDATABASE || 'calculator',
+    user: env.PGUSER || 'calculator',
+    ...(env.PGPASSWORD ? { password: env.PGPASSWORD } : {}),
+  };
+}
+
+export function getServerPort(env = process.env) {
+  const port = Number(env.PORT || 3000);
+  if (!Number.isInteger(port) || port < 1 || port > 65535) {
+    throw new Error('PORT must be an integer between 1 and 65535');
+  }
+  return port;
+}
diff --git a/backend/src/app.js b/backend/src/app.js
new file mode 100644
index 0000000..1b35563
--- /dev/null
+++ b/backend/src/app.js
@@ -0,0 +1,27 @@
+export function createHandler(pool) {
+  return async function handle(request, response) {
+    const url = new URL(request.url, 'http://localhost');
+
+    if (request.method === 'GET' && url.pathname === '/api/health') {
+      try {
+        await pool.query('SELECT 1');
+        response.writeHead(200, { 'content-type': 'application/json' });
+        response.end(JSON.stringify({ status: 'ok', database: 'connected' }));
+      } catch {
+        response.writeHead(503, { 'content-type': 'application/json' });
+        response.end(JSON.stringify({ status: 'error', database: 'unavailable' }));
+      }
+      return;
+    }
+
+    response.writeHead(404, { 'content-type': 'application/json' });
+    response.end(JSON.stringify({ error: 'Not found' }));
+  };
+}
diff --git a/backend/src/server.js b/backend/src/server.js
new file mode 100644
index 0000000..8bf3951
--- /dev/null
+++ b/backend/src/server.js
@@ -0,0 +1,11 @@
+import { createServer } from 'node:http';
+import pg from 'pg';
+import { createHandler } from './app.js';
+import { getDatabaseConfig, getServerPort } from './config.js';
+
+const pool = new pg.Pool(getDatabaseConfig());
+const server = createServer(createHandler(pool));
+const port = getServerPort();
+
+server.listen(port, '0.0.0.0', () => {
+  console.log(`Calculator backend listening on port ${port}`);
+});
diff --git a/backend/test/app.test.js b/backend/test/app.test.js
new file mode 100644
index 0000000..54f7150
--- /dev/null
+++ b/backend/test/app.test.js
@@ -0,0 +1,46 @@
+import assert from 'node:assert/strict';
+import { createServer } from 'node:http';
+import { after, test } from 'node:test';
+import { createHandler } from '../src/app.js';
+import { getDatabaseConfig, getServerPort } from '../src/config.js';
+
+const servers = [];
+
+async function listen(handler) {
+  const server = createServer(handler);
+  servers.push(server);
+  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
+  return `http://127.0.0.1:${server.address().port}`;
+}
+
+after(async () => {
+  await Promise.all(servers.map((server) => new Promise((resolve) => server.close(resolve))));
+});
+
+test('health endpoint reports a successful PostgreSQL query', async () => {
+  let query;
+  const baseUrl = await listen(createHandler({ query: async (sql) => { query = sql; } }));
+
+  const response = await fetch(`${baseUrl}/api/health`);
+  assert.equal(response.status, 200);
+  assert.deepEqual(await response.json(), { status: 'ok', database: 'connected' });
+  assert.equal(query, 'SELECT 1');
+});
+
+test('health endpoint reports PostgreSQL unavailable when query fails', async () => {
+  const baseUrl = await listen(createHandler({ query: async () => { throw new Error('offline'); } }));
+
+  const response = await fetch(`${baseUrl}/api/health`);
+  assert.equal(response.status, 503);
+  assert.deepEqual(await response.json(), { status: 'error', database: 'unavailable' });
+});
+
+test('database configuration reads environment values without requiring committed credentials', () => {
+  assert.deepEqual(getDatabaseConfig({ PGHOST: 'db', PGPORT: '5433', PGDATABASE: 'calc', PGUSER: 'user' }), {
+    host: 'db', port: 5433, database: 'calc', user: 'user',
+  });
+  assert.equal(getDatabaseConfig({ DATABASE_URL: 'postgres://user:secret@db/calc' }), 'postgres://user:secret@db/calc');
+  assert.equal(getServerPort({ PORT: '4000' }), 4000);
+  assert.throws(() => getServerPort({ PORT: 'nope' }), /PORT must be an integer/);
+});
+
+test('unknown routes return 404', async () => {
+  const baseUrl = await listen(createHandler({ query: async () => {} }));
+  const response = await fetch(`${baseUrl}/not-an-api`);
+  assert.equal(response.status, 404);
+  assert.deepEqual(await response.json(), { error: 'Not found' });
+});
diff --git a/backend/test/postgres.qa.test.js b/backend/test/postgres.qa.test.js
new file mode 100644
index 0000000..634deec
--- /dev/null
+++ b/backend/test/postgres.qa.test.js
@@ -0,0 +1,15 @@
+import assert from 'node:assert/strict';
+import { test } from 'node:test';
+import pg from 'pg';
+import { getDatabaseConfig } from '../src/config.js';
+
+test('configured PostgreSQL service accepts a query', async () => {
+  const pool = new pg.Pool(getDatabaseConfig());
+  try {
+    const result = await pool.query('SELECT 1 AS connected');
+    assert.equal(result.rows[0].connected, 1);
+  } finally {
+    await pool.end();
+  }
+});
diff --git a/frontend/Dockerfile b/frontend/Dockerfile
new file mode 100644
index 0000000..9399d8f
--- /dev/null
+++ b/frontend/Dockerfile
@@ -0,0 +1,11 @@
+FROM node:20-alpine
+WORKDIR /app
+COPY package.json ./
+RUN npm install --no-audit --no-fund
+COPY index.html vite.config.js ./
+COPY src ./src
+COPY test ./test
+EXPOSE 5173
+CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]
diff --git a/frontend/package.json b/frontend/package.json
new file mode 100644
index 0000000..dc689f6
--- /dev/null
+++ b/frontend/package.json
@@ -0,0 +1,17 @@
+{
+  "name": "interactive-calculator-frontend",
+  "version": "1.0.0",
+  "private": true,
+  "type": "module",
+  "scripts": {
+    "dev": "vite --host 0.0.0.0",
+    "test": "node --test test/api.test.js"
+  },
+  "dependencies": {
+    "react": "18.3.1",
+    "react-dom": "18.3.1"
+  },
+  "devDependencies": {
+    "vite": "5.4.11"
+  }
+}
diff --git a/frontend/index.html b/frontend/index.html
new file mode 100644
index 0000000..9097334
--- /dev/null
+++ b/frontend/index.html
@@ -0,0 +1,12 @@
+<!doctype html>
+<html lang="en">
+  <head>
+    <meta charset="UTF-8" />
+    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
+    <title>Interactive Calculator</title>
+  </head>
+  <body>
+    <div id="root"></div>
+    <script type="module" src="/src/main.jsx"></script>
+  </body>
+</html>
diff --git a/frontend/vite.config.js b/frontend/vite.config.js
new file mode 100644
index 0000000..5bb50d7
--- /dev/null
+++ b/frontend/vite.config.js
@@ -0,0 +1,14 @@
+import { defineConfig } from 'vite';
+
+export default defineConfig({
+  server: {
+    host: '0.0.0.0',
+    port: 5173,
+    proxy: {
+      '/api': {
+        target: process.env.VITE_BACKEND_TARGET || 'http://localhost:3000',
+        changeOrigin: true,
+      },
+    },
+  },
+});
diff --git a/frontend/src/main.jsx b/frontend/src/main.jsx
new file mode 100644
index 0000000..9e9697b
--- /dev/null
+++ b/frontend/src/main.jsx
@@ -0,0 +1,8 @@
+import React from 'react';
+import { createRoot } from 'react-dom/client';
+import App from './App.jsx';
+import './style.css';
+
+createRoot(document.getElementById('root')).render(
+  <React.StrictMode><App /></React.StrictMode>,
+);
diff --git a/frontend/src/api.js b/frontend/src/api.js
new file mode 100644
index 0000000..efb55b9
--- /dev/null
+++ b/frontend/src/api.js
@@ -0,0 +1,9 @@
+export async function getBackendHealth(fetchImpl = fetch) {
+  const response = await fetchImpl('/api/health');
+  if (!response.ok) {
+    throw new Error(`Backend health check failed (${response.status})`);
+  }
+  return response.json();
+}
diff --git a/frontend/src/App.jsx b/frontend/src/App.jsx
new file mode 100644
index 0000000..1c11392
--- /dev/null
+++ b/frontend/src/App.jsx
@@ -0,0 +1,33 @@
+import { useEffect, useState } from 'react';
+import { getBackendHealth } from './api.js';
+
+export default function App() {
+  const [health, setHealth] = useState({ state: 'loading' });
+
+  useEffect(() => {
+    let active = true;
+    getBackendHealth()
+      .then((result) => { if (active) setHealth({ state: 'ready', result }); })
+      .catch(() => { if (active) setHealth({ state: 'error' }); });
+    return () => { active = false; };
+  }, []);
+
+  return (
+    <main className="app-shell">
+      <header>
+        <p className="eyebrow">Interactive calculator</p>
+        <h1>Calculator workspace</h1>
+        <p className="intro">The application foundation is ready for calculator features.</p>
+      </header>
+      <section className="connection" aria-live="polite">
+        <h2>Service connection</h2>
+        {health.state === 'loading' && <p>Checking backend and database…</p>}
+        {health.state === 'ready' && <p>Backend and PostgreSQL are connected.</p>}
+        {health.state === 'error' && <p role="alert">Backend connection is unavailable.</p>}
+      </section>
+    </main>
+  );
+}
diff --git a/frontend/src/style.css b/frontend/src/style.css
new file mode 100644
index 0000000..20bcb41
--- /dev/null
+++ b/frontend/src/style.css
@@ -0,0 +1,58 @@
+:root {
+  font-family: Inter, ui-sans-serif, system-ui, sans-serif;
+  color: #192331;
+  background: #f3f6fa;
+  font-synthesis: none;
+  text-rendering: optimizeLegibility;
+}
+
+* { box-sizing: border-box; }
+
+body { margin: 0; min-width: 320px; min-height: 100vh; }
+
+.app-shell {
+  width: min(880px, calc(100% - 40px));
+  margin: 10vh auto;
+}
+
+.eyebrow {
+  margin: 0 0 10px;
+  color: #315fc1;
+  font-size: 0.8rem;
+  font-weight: 700;
+  letter-spacing: 0.12em;
+  text-transform: uppercase;
+}
+
+h1 { margin: 0; font-size: clamp(2rem, 6vw, 3.5rem); }
+.intro { color: #5c6878; font-size: 1.1rem; }
+
+.connection {
+  margin-top: 40px;
+  padding: 24px;
+  border: 1px solid #dce3ed;
+  border-radius: 14px;
+  background: white;
+  box-shadow: 0 12px 30px #1923310d;
+}
+
+.connection h2 { margin-top: 0; font-size: 1.15rem; }
+.connection p { margin-bottom: 0; color: #435267; }
+.connection [role="alert"] { color: #a12727; }
diff --git a/frontend/test/api.test.js b/frontend/test/api.test.js
new file mode 100644
index 0000000..a1a3635
--- /dev/null
+++ b/frontend/test/api.test.js
@@ -0,0 +1,21 @@
+import assert from 'node:assert/strict';
+import { test } from 'node:test';
+import { getBackendHealth } from '../src/api.js';
+
+test('health client calls the backend API and returns its JSON response', async () => {
+  let requestedUrl;
+  const result = await getBackendHealth(async (url) => {
+    requestedUrl = url;
+    return { ok: true, json: async () => ({ status: 'ok', database: 'connected' }) };
+  });
+
+  assert.equal(requestedUrl, '/api/health');
+  assert.deepEqual(result, { status: 'ok', database: 'connected' });
+});
+
+test('health client surfaces an unsuccessful backend response', async () => {
+  await assert.rejects(
+    () => getBackendHealth(async () => ({ ok: false, status: 503 })),
+    /Backend health check failed \(503\)/,
+  );
+});
