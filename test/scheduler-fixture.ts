import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { runAttempt } from '../src/attempt.ts';
import { parsePolicy } from '../src/contract.ts';
import { writeArtifact } from '../src/scheduler/artifacts.ts';
import { Journal } from '../src/scheduler/journal.ts';

const [mode, path, runId] = process.argv.slice(2);
if (mode === 'uncommitted') {
  const db = new DatabaseSync(path);
  db.exec('BEGIN IMMEDIATE');
  db.prepare("UPDATE tasks SET state='failed' WHERE run_id=?").run(runId);
  db.prepare("INSERT INTO events (run_id, kind, at, detail) VALUES (?, 'test.uncommitted', 0, '{}')").run(runId);
  console.log('uncommitted');
  setInterval(() => {}, 1000);
} else {
  const journal = new Journal(path);
  const claim = journal.claim(runId, ['fake']);
  if (mode === 'claim') {
    console.log(JSON.stringify(claim ?? null));
    journal.close();
  } else {
    assert.ok(claim);
    if (mode === 'artifact-only') {
      const attached = journal.attach(claim, process.pid);
      assert.ok(attached);
      const policy = parsePolicy(attached.policy, attached.policyPath);
      const result = await runAttempt(attached.task, policy, new AbortController().signal, undefined, claim.id);
      assert.equal(result.status, 'passed');
      writeArtifact(path, claim, attached.task, result);
    }
    console.log(JSON.stringify(claim));
    setInterval(() => {}, 1000);
  }
}
