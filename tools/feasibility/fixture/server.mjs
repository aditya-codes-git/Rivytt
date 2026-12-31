import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { respond } from './api.mjs';

const page = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<title>Feature directory</title>
<main id="features"></main>
<script type="module">
  import { render } from './web.mjs';
  const body = await (await fetch('/api/features')).json();
  document.querySelector('#features').textContent = render(body);
</script>
</html>`;

export function featureServer() {
  return createServer(async (request, response) => {
    try {
      if (request.url === '/') {
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(page);
        return;
      }
      if (request.url === '/web.mjs' || request.url === '/contract.mjs') {
        const source = await readFile(new URL(`.${request.url}`, import.meta.url));
        response.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' });
        response.end(source);
        return;
      }
      const result = respond(request.url);
      response.writeHead(result.status, Object.fromEntries(result.headers));
      response.end(Buffer.from(await result.arrayBuffer()));
    } catch {
      if (!response.headersSent) response.writeHead(500);
      response.end('Fixture request failed');
    }
  });
}
