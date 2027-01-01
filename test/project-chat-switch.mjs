import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';

const [exe, project] = process.argv.slice(2);
assert.ok(exe && project, 'Pass the installed executable and project path');
const archive = JSON.parse(readFileSync(join(process.env.APPDATA, 'Rivytt', 'conversations-v1.json')));
const chat = archive.conversations.find(row => row.project === project && row.delivery?.state === 'complete');
const prior = chat?.completedRuns?.find(run => run.run?.path !== chat.run?.path && run.delivery?.state === 'complete');
assert.ok(chat?.run && prior?.run, 'The saved chat must have two completed runs');
const previousRevision = {
  ...chat, ...prior, id: randomUUID(), title: 'Previous verified revision',
  completedRuns: [], draft: undefined, messages: [], turn: undefined,
};
const root = mkdtempSync(join(tmpdir(), 'rivytt-chat-switch-'));
try {
  const data = join(root, 'smoke-user-data');
  mkdirSync(data);
  writeFileSync(join(data, 'conversations-v1.json'), JSON.stringify({version: 1, conversations: [chat, previousRevision]}));
  const setup = join(root, 'setup.json');
  const result = join(root, 'result.json');
  const dev = exe === '--dev';
  for (const reopen of [false, true]) {
    rmSync(result, {force: true});
    writeFileSync(setup, JSON.stringify({phase2: true, kind: 'chat-switch', id: chat.id, titles: [chat.title, previousRevision.title], reopen}));
    await promisify(execFile)(dev ? 'node_modules/electron/dist/electron.exe' : exe, dev ? ['desktop/main.cjs'] : [], {
      windowsHide: true, timeout: 90000, env: {
        ...process.env, RIVYTT_DESKTOP_SMOKE: result, RIVYTT_WORKSPACE_SMOKE: '1', RIVYTT_DESKTOP_SETUP_FIXTURE: setup,
      },
    });
    const report = JSON.parse(readFileSync(result));
    assert.ok(report.passed, JSON.stringify(report));
    assert.equal(report.packaged, !dev);
    assert.deepEqual(report.chatSwitch, {reopens: 10, switches: 12, burstClicks: 2, reloaded: reopen});
    console.log(JSON.stringify(report));
  }
} finally {
  rmSync(root, {recursive: true, force: true, maxRetries: 5, retryDelay: 200});
}
