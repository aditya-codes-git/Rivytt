export const schema = `
  CREATE TABLE runs (
    id TEXT PRIMARY KEY, created_at INTEGER NOT NULL, cancelled_at INTEGER, paused_at INTEGER,
    plan_json TEXT NOT NULL, policy_json TEXT NOT NULL, policy_path TEXT NOT NULL, workspace TEXT NOT NULL,
    max_parallel INTEGER NOT NULL, lease_ms INTEGER NOT NULL, retry_base_ms INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE tasks (
    run_id TEXT NOT NULL REFERENCES runs, id TEXT NOT NULL, ordinal INTEGER NOT NULL,
    task_json TEXT NOT NULL, adapter TEXT NOT NULL, timeout_ms INTEGER NOT NULL,
    state TEXT NOT NULL CHECK (state IN ('pending','leased','running','reported','retry_wait','passed','failed','blocked','cancelled','skipped')),
    fence INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0, max_retries INTEGER NOT NULL,
    due_at INTEGER NOT NULL, reason TEXT,
    PRIMARY KEY (run_id, id)
  ) STRICT;
  CREATE TABLE dependencies (
    run_id TEXT NOT NULL, task_id TEXT NOT NULL, dependency_id TEXT NOT NULL,
    PRIMARY KEY (run_id, task_id, dependency_id),
    FOREIGN KEY (run_id, task_id) REFERENCES tasks, FOREIGN KEY (run_id, dependency_id) REFERENCES tasks
  ) STRICT;
  CREATE TABLE task_resources (
    run_id TEXT NOT NULL, task_id TEXT NOT NULL, resource TEXT NOT NULL,
    PRIMARY KEY (run_id, task_id, resource), FOREIGN KEY (run_id, task_id) REFERENCES tasks
  ) STRICT;
  CREATE INDEX tasks_dispatch ON tasks(run_id, state, due_at, ordinal);
  CREATE INDEX tasks_resources_name ON task_resources(resource);
  CREATE TABLE attempts (
    id TEXT PRIMARY KEY, run_id TEXT NOT NULL, task_id TEXT NOT NULL, fence INTEGER NOT NULL,
    phase TEXT NOT NULL CHECK (phase IN ('leased','running','reported','finished','expired','quarantined')),
    owner_pid INTEGER, claimed_at INTEGER NOT NULL, started_at INTEGER, deadline_at INTEGER,
    expires_at INTEGER NOT NULL, heartbeat_at INTEGER, ended_at INTEGER,
    outcome TEXT, reason TEXT, report_hash TEXT, report_bytes INTEGER,
    UNIQUE (run_id, task_id, fence), FOREIGN KEY (run_id, task_id) REFERENCES tasks
  ) STRICT;
  CREATE INDEX attempts_recovery ON attempts(run_id, phase, expires_at);
  CREATE TABLE events (
    sequence INTEGER PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs, task_id TEXT, attempt_id TEXT REFERENCES attempts,
    kind TEXT NOT NULL, at INTEGER NOT NULL, detail TEXT NOT NULL
  ) STRICT;
  CREATE INDEX events_cursor ON events(run_id, sequence);
`;

export const revisions = `
  ALTER TABLE tasks ADD COLUMN current INTEGER NOT NULL DEFAULT 1 CHECK (current IN (0,1));
  ALTER TABLE attempts ADD COLUMN plan_revision INTEGER NOT NULL DEFAULT 1 CHECK (plan_revision >= 1);
  CREATE TABLE plan_revisions (
    run_id TEXT NOT NULL REFERENCES runs, revision INTEGER NOT NULL, at INTEGER NOT NULL,
    plan_json TEXT NOT NULL, metadata TEXT, PRIMARY KEY(run_id, revision)
  ) STRICT;
  INSERT INTO plan_revisions SELECT id, 1, created_at, plan_json, NULL FROM runs;
`;
