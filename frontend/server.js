'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname);
const contentTypes = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function createServer() {
  return http.createServer((request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    const apiMethods = { '/api/calculate': 'POST', '/api/history': 'GET' };
    if (apiMethods[pathname] === request.method) {
      const backend = process.env.BACKEND_URL || 'http://backend:3000';
      const target = new URL(pathname, backend);
      const upstream = http.request(target, {
        method: request.method,
        headers: { 'content-type': request.headers['content-type'] || 'application/json' },
      }, (upstreamResponse) => {
        response.writeHead(upstreamResponse.statusCode || 502, upstreamResponse.headers);
        upstreamResponse.pipe(response);
      });
      upstream.on('error', () => {
        if (!response.headersSent) response.writeHead(502, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: 'Calculation service unavailable' }));
      });
      request.pipe(upstream);
      return;
    }
    if (pathname === '/healthz') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    const relative = pathname === '/' ? 'index.html' : pathname.slice(1);
    const file = path.resolve(root, relative);
    if (!file.startsWith(`${root}${path.sep}`) || !['index.html', 'src/app.js', 'src/styles.css'].includes(relative)) {
      response.writeHead(404);
      response.end('Not found');
      return;
    }
    fs.readFile(file, (error, contents) => {
      if (error) {
        response.writeHead(404);
        response.end('Not found');
        return;
      }
      response.writeHead(200, { 'content-type': contentTypes[path.extname(file)] });
      response.end(contents);
    });
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 5173);
  createServer().listen(port, '0.0.0.0', () => console.log(`Frontend listening on ${port}`));
}

module.exports = { createServer };
