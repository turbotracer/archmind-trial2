'use strict';

const http = require('node:http');

function calculate(left, operator, right) {
  if (typeof left !== 'number' || !Number.isFinite(left)
      || typeof right !== 'number' || !Number.isFinite(right)) {
    throw new Error('Operands must be finite numbers');
  }
  let result;
  switch (operator) {
    case '+': result = left + right; break;
    case '-': result = left - right; break;
    case '*': result = left * right; break;
    case '/':
      if (right === 0) throw new Error('Cannot divide by zero');
      result = left / right;
      break;
    default: throw new Error('Unsupported operator');
  }
  if (!Number.isFinite(result)) throw new Error('Calculation result is not finite');
  return result;
}

function createServer(pool) {
  return http.createServer(async (request, response) => {
    const pathname = new URL(request.url, 'http://localhost').pathname;
    if (request.method === 'GET' && pathname === '/healthz') {
      try {
        await pool.query('SELECT 1');
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ status: 'ok', database: 'connected' }));
      } catch {
        response.writeHead(503, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ status: 'unavailable', database: 'disconnected' }));
      }
      return;
    }
    if (request.method === 'POST' && pathname === '/api/calculate') {
      try {
        let body = '';
        for await (const chunk of request) {
          body += chunk;
          if (body.length > 65536) throw new Error('Request body is too large');
        }
        const input = JSON.parse(body);
        const result = calculate(input.left, input.operator, input.right);
        response.writeHead(200, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ result }));
      } catch (error) {
        response.writeHead(400, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: error.message || 'Invalid calculation request' }));
      }
      return;
    }
    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'Not found' }));
  });
}

module.exports = { calculate, createServer };
