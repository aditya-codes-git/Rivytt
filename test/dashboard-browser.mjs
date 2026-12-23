import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { startDashboard } from '../src/dashboard/server.ts';

const [browser, database, output = '.m8/verification'] = process.argv.slice(2);
assert.ok(browser && database, 'Pass the installed Chrome executable and a database with the pending M1 fixture');
const profile = mkdtempSync(join(resolve(output), 'chrome-'));
const dashboard = await startDashboard({ db: database, port: 0, localOnly: true });
const { url } = dashboard;
const chrome = spawn(browser, ['--headless', '--no-first-run', '--disable-background-networking',
  '--disable-component-update', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
{ windowsHide: true, stdio: 'ignore' });
const exited = new Promise(resolve => chrome.once('exit', resolve));
let socket;

async function until(probe, label) {
  for (let i = 0; i < 160; i++) {
    const value = await probe();
    if (value) return value;
    await delay(100);
  }
  assert.fail('Timed out waiting for ' + label);
}

try {
  const portFile = join(profile, 'DevToolsActivePort');
  await until(() => existsSync(portFile), 'Chrome debugging port');
  const [port] = readFileSync(portFile, 'utf8').split('\n');
  assert.match(port.trim(), /^\d+$/);
  const pages = await (await fetch('http://127.0.0.1:' + port.trim() + '/json/list')).json();
  socket = new WebSocket(pages.find(page => page.type === 'page').webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.addEventListener('open', resolve, { once: true });
    socket.addEventListener('error', reject, { once: true });
  });
  let seq = 0;
  const commands = new Map();
  const errors = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    const operation = commands.get(message.id);
    if (!operation) return;
    commands.delete(message.id);
    if (message.error) operation.reject(new Error(message.error.message));
    else operation.resolve(message.result);
  });
  const call = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++seq;
    commands.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await call('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
    return result.result?.value;
  };
  const viewport = (width, height, mobile = false) => call('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 });
  await call('Page.enable');
  await call('Runtime.enable');
  await viewport(1400, 950);
  await call('Page.navigate', { url });
  try { await until(() => evaluate('document.querySelectorAll(".node").length === 3'), 'three DAG task buttons'); }
  catch (error) { throw new Error(String(error) + '\n' + await evaluate('document.body?.innerText.slice(0, 800)') + '\n' + errors.join('\n')); }
  assert.ok(await evaluate('document.querySelector("canvas").width > 0'));
  await evaluate('Array.from(document.querySelectorAll(".node")).find(node => node.innerText.includes("fixture-final")).click()');
  assert.ok(await evaluate('document.querySelector("#inspection").innerText.includes("fixture-read, fixture-review")'));
  assert.equal(await evaluate('document.querySelector("[data-action=start]").disabled'), false);
  await evaluate('document.querySelector("[data-action=start]").click()');
  await until(() => evaluate('document.querySelector("#run-meta").innerText.includes("Passed")'), 'verified run completion');
  await until(() => evaluate('document.querySelector("#event-list").innerText.includes("task / passed")'), 'streamed pass events');
  const capture = async name => {
    const shot = await call('Page.captureScreenshot', { format: 'png' });
    writeFileSync(join(output, name), Buffer.from(shot.data, 'base64'));
  };
  await capture('dashboard-desktop.png');
  await viewport(390, 844, true);
  await until(() => evaluate('innerWidth === 390 && document.documentElement.scrollWidth === 390'), 'mobile page without viewport overflow');
  await capture('dashboard-mobile.png');
  assert.deepEqual(errors, []);
  console.log('Chrome verified three DAG tasks, dependency inspection, Run control, live events, and 390 px layout.');
} finally {
  socket?.close();
  chrome.kill();
  await Promise.race([exited, delay(2000)]);
  await dashboard.close();
}
