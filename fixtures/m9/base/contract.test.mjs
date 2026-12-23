import assert from 'node:assert/strict';
import test from 'node:test';
import { dispatchRequest } from './service.mjs';
import { displaySummary } from './board.mjs';

const address = path => new URL(path, 'http://127.0.0.1');
test('quote route exposes stable JSON status and pricing', () => {
  assert.deepEqual(dispatchRequest(address('/quote?grams=501&service=express'), []), {
    status: 200, body: { cents: 1025 },
  });
  assert.deepEqual(dispatchRequest(address('/quote?grams=&service=standard'), []), {
    status: 400, body: { error: 'Invalid quote parameters' },
  });
});
test('manifest route feeds the dashboard summary and unknown routes stay absent', () => {
  assert.deepEqual(dispatchRequest(address('/manifest'), [{ id: 'ready', status: 'queued' }, { id: 'sent', status: 'dispatched' }]), {
    status: 200, body: { queued: 1, dispatched: 1, next: 'ready' },
  });
  assert.equal(dispatchRequest(address('/unknown'), []).status, 404);
});
test('the browser view renders the manifest contract', () => {
  const summary = dispatchRequest(address('/manifest'), [{ id: 'sent', status: 'dispatched' }]).body;
  const view = { textContent: '' };
  displaySummary(view, summary);
  assert.equal(view.textContent, '0 queued / 1 dispatched');
});
