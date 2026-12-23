import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { featureServer } from './server.mjs';
import { render } from './web.mjs';

test('HTTP API and browser view share the feature contract', async t => {
  const server = featureServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));

  const url = `http://127.0.0.1:${server.address().port}`;
  const page = await fetch(`${url}/`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /import \{ render \} from '\.\/web\.mjs'/);
  const script = await fetch(`${url}/web.mjs`);
  assert.match(script.headers.get('content-type'), /^text\/javascript/);
  assert.match(await script.text(), /export function render/);
  const response = await fetch(`${url}/api/features`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(render(body), 'HOME | Reports');
  assert.equal((await fetch(`${url}/missing`)).status, 404);
});
