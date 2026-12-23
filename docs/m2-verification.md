# M2 acceptance evidence

21 December 2026. Scope covers the M2 scheduler and read-only M1 adapters. The Windows runtime used Node.js `26.13.0` and SQLite `3.54.0`. Tests used fake workers or a simulated provider except for Windows process control. [Scheduler CLI](m2-scheduler.md) · [Recovery ADR](adr/0004-m2-attempt-recovery.md)

| Gate | Evidence |
| --- | --- |
| Valid dependency graph and verified ordering (A01–A03) | Invalid cycles, duplicate IDs, and missing dependencies were rejected before persistence. Concurrent CLI coordinators ran independent jobs in parallel, then started the dependent task only after both independent reports were accepted. |
| Durable, atomic coordination (A06, A08) | Four independent scheduler processes contended for one available slot and received exactly one lease. Killing a process with an open SQLite transaction rolled back both its changes and its event. The committed event cursor replayed the expected suffix. |
| Restart reconciliation (A06, A29) | A coordinator was killed while an executor was active. The restarted coordinator accepted the original attempt and scheduled the dependent task once. A separate fault killed the executor after artifact publication and before the SQLite receipt. Restart sealed and finalized the original artifact. These paths required no provider session recovery. |
| Fences, heartbeats, and evidence integrity (A08–A09) | A killed launcher was replaced at the next fence after lease expiry. Heartbeats extended only the valid lease. An expired attached worker's late artifact was retained but rejected. Duplicate seal and finalization calls did not add a second acceptance. A changed sealed artifact could not satisfy a dependency. |
| Bounded retries and failure propagation (A11, A21, A25) | A malformed fake result exhausted two retries following exponential backoff. Independent work passed and dependent work was skipped. The M1 false-success regression still showed a worker claim could not override failed verification. |
| Capacity and reservations (A13–A15, A26) | Local tasks continued through a simulated provider capacity block. Resume requeued that provider task without repeating completed local work. Zero eligible adapters preserved the plan. A second run waited for a resource to be released, while a quarantined worker retained its reservation. |
| Durable pause and cancellation (A10) | Pause stopped new claims and survived reopening the database. Cancellation revoked an unstarted lease and rejected a success delivered after the cancellation request. The authorized Windows test terminated the active fake worker and its descendant, then persisted cancellation evidence. |
| Compatible inputs and policy recovery | The M1 suite still used its original CLI. A resumed run used its SQLite policy snapshot after the original file changed. Trusted subprocesses received stable run/task IDs and per-attempt fencing data. An unrelated SQLite file was left unchanged. |

`npm.cmd run typecheck` passed. The [automated suite](../.m2/verification/tests.log) passed 29 tests and skipped 3 opt-in host tests. The M2 Windows test passed separately and saved the [cancellation artifact](../.m2/host-cancel-RyhoOV/artifact.json) and [journal events](../.m2/host-cancel-RyhoOV/events.json). The two M1 host tests were outside this phase's host run.

The [CLI fixture status](../.m2/acceptance-73b26e43/status.json) and [event log](../.m2/acceptance-73b26e43/events.json) show a complete three-task run through the documented interfaces. The [M0 regression](../.m0/workflow-rjS6SG/summary.json) also passed. Its Git mutation fault window remains separate from the M2 scheduler, which executes no Git integration.

An attached executor whose exit cannot be confirmed stays quarantined. M3 owns writable-task isolation and Git integration. M4 owns plan revision and replanning. Backup/restore and stronger process containment remain later gates.
