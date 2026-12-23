# M2 durable scheduler

Run the [README fixture](../README.md#m2-durable-scheduling) with Node.js 26 LTS. Existing `node src/cli.ts run` commands still execute a single task without the scheduler. The [M1 policy and task formats](m1-cli.md) also apply to scheduler tasks.

| Command | Operation |
| --- | --- |
| `schedule submit --db <file> --policy <file> --plan <file>` | Validate and persist an immutable graph and policy snapshot. Print the run ID. Submission does not launch jobs. |
| `schedule work --db <file> --run <id> [--adapters fake,deterministic,codex,ollama\|none] [--local-only]` | Reconcile the database and dispatch eligible tasks. Reuse the same command after an interruption. A `localOnly` policy excludes Codex across invocations. |
| `schedule status --db <file> --run <id>` | Read task states, attempt fences, lease timestamps, reasons, and artifact paths. |
| `schedule events --db <file> --run <id> [--after <sequence>]` | Read up to 1,000 committed events after the sequence. Continue with the highest returned sequence. |
| `schedule pause --db <file> --run <id>` | Stop making new claims for this run. Existing attempts can finish. |
| `schedule resume --db <file> --run <id>` | Lift a pause and requeue provider authentication, capacity, or temporary Ollama admission blocks after the operator resolves them. Follow with `work` if no coordinator is running. |
| `schedule cancel --db <file> --run <id>` | Persist a cancellation request and revoke unstarted leases. Active executors observe it on heartbeat. Use `work` to wait for reconciliation if the status is `cancel_requested`. |

`work` exits `0` for passed, `1` for failed, `3` for paused or blocked, `5` for unresolved cancellation or a runtime error, and `130` for cancelled or interrupted. An invocation with zero eligible adapters reports `no_eligible_worker` and leaves tasks available to a later invocation. Ctrl+C on `work` stops that coordinator. Use `pause` or `cancel` to change the durable run state across processes.

## Plan and retry policy

The [example plan](../fixtures/m1/schedule.json) embeds M1 task envelopes. Set `version` to `1`. Set `maxParallel` from 1 to 32 (default 1), `leaseMs` from 1,000 to 60,000 (default 6,000), and `retryBaseMs` from 50 to 60,000 (default 1,000). Each of the 1 to 256 entries contains a `task` and can specify `dependsOn`, `resources`, and `maxRetries` (0–5, default 0). Dependency names refer to task IDs in that run. Resource names are case-sensitive and exclusive across runs using the same database. Use the same name for any tasks sharing a service, test database, or port. A failed prerequisite skips dependent work. A blocked prerequisite keeps dependent work waiting.

A retry uses exponential delay and the next fence. Configure `maxRetries` only for operations safe to run again. The scheduler can retry expired unstarted launches and selected failures of attempts whose execution ended with a report. Required-check failures stop the task. A provider block does not spend the automatic retry budget. Executors expose `RIVYTT_SCHEDULE_RUN_ID`, `RIVYTT_SCHEDULE_TASK_ID`, `RIVYTT_SCHEDULE_ATTEMPT_ID`, and `RIVYTT_SCHEDULE_FENCE` to subprocesses. Use the run and task IDs together as the logical idempotency key for trusted commands that need one. External effects remain governed by the trusted policy and command implementation.

## Persistence and recovery

Use one local SQLite file on the same host as the coordinators, with its sidecar `<database>.artifacts` directory. Keep both together. `status` reports candidate artifact and executor-log paths even for attempts that ended before creating those files. Reports contain bounded M1 command output, the selected task envelope, and exact check evidence. Avoid putting credentials in plans, policy arguments, or command output. [SQLite WAL constraints](https://sqlite.org/wal.html)

| Fault | Result on reconciliation |
| --- | --- |
| Coordinator exits during execution | The executor retains its lease and can publish its report. A new coordinator can accept the same attempt. |
| Coordinator dies after claim and before executor attach | The launch lease expires. Retry policy determines whether a new fence is issued. |
| Executor dies after publishing but before the SQLite receipt | Recovery verifies the sidecar and can seal it while the lease is still valid. After expiry, the report is retained for inspection. |
| Report sealed before the coordinator exits | The new coordinator verifies the hash and finalizes the report once, even after lease time. |
| Attached executor stops heartbeating or cancellation cannot confirm exit | The attempt is quarantined. Its task and named resources stay blocked while unrelated eligible work can continue. |
| Duplicate or stale report arrives | A matching sealed report is idempotent. A stale fence, expired unsealed result, or mismatched report cannot complete the task. |

Direct `schedule submit` runs use one immutable revision. [M4-managed Git runs](m4-planner.md) can revise their graph before integration starts. For scoped Git writes and branch recovery, use the [M3 Git workflow](m3-git.md). [Recovery ADR](adr/0004-m2-attempt-recovery.md)
