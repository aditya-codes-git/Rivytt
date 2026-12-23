import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { quoteCents } from './quote.mjs';
import { summarize } from './manifest.mjs';

export function dispatchRequest(url, parcels) {
  if (url.pathname === '/quote') {
    try {
      return { status: 200, body: { cents: quoteCents(Number(url.searchParams.get('grams')), url.searchParams.get('service')) } };
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      return { status: 400, body: { error: 'Invalid quote parameters' } };
    }
  }
  if (url.pathname === '/manifest') return { status: 200, body: summarize(parcels) };
  return { status: 404, body: { error: 'Route not found' } };
}

export function createDispatchServer(parcels) {
  return createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (url.pathname === '/') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end('<!doctype html><html lang="en"><meta charset="utf-8"><title>Dispatch board</title>'
        + '<h1>Dispatch board</h1><p id="manifest-summary">Loading manifest</p><script type="module" src="/board.mjs"></script></html>');
      return;
    }
    if (url.pathname === '/board.mjs') {
      response.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      response.end(readFileSync(new URL('./board.mjs', import.meta.url)));
      return;
    }
    const result = dispatchRequest(url, parcels);
    response.writeHead(result.status, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify(result.body));
  });
}
