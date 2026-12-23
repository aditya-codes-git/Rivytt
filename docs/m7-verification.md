# M7 acceptance evidence

[Operations guide](m7-operations.md) · [Architecture decision](adr/0009-m7-operations.md)

| Gates | Verification |
| --- | --- |
| A06–A09 and A29, fault recovery | Scheduler fault tests kill the coordinator, launcher and executor at different points. They also interrupt a SQLite transaction, deliver duplicate and expired reports, and recover a Git ref update that preceded its SQLite commit. Accepted work is retained and fenced results cannot satisfy dependencies. |
| A10, Windows cancellation | The [live emergency-stop run](../.m7/verification/emergency-fHC4LO/emergency-stop.json) confirmed the worker and its descendant exited. The dependent task stayed cancelled. The [host tests](../.m7/verification/host.log) also confirmed process-tree cancellation through the single-task and scheduler paths. |
| A12 and A26, resources | Existing Ollama tests reject an excessive allocation and bound OOM retries. A new fault test loses a running worker after cancellation, retains the quarantined resource, and blocks a second run's claim. |
| A16 and A19, checkout isolation | Existing Git tests compare the owner's raw files, index, HEAD and refs. M7 exercises read-only Node grants, network and child-process denial, and rejects a tracked credential path before creating the private object store. |
| A22, untrusted content | A synthetic provider emits a command item. Rivytt fences the attempt and skips verification. The planner rejects injected executable and scope proposals. Local process output redacts a synthetic credential and never inherits the API-key variable. |
| A23 and A24, scoped decisions | A passing quality run waits for publication approval, rejects an old commit, and respects a recorded rejection. A restored unpublished run needs a decision newer than its archive. The cleanup CLI rejects missing or stale evidence-bound authorization. |
| A28, owned cleanup | Cleanup accepts only a known terminal attempt and the current executor-log hash. Unknown paths fail. The verified attempt report survives cleanup and both actions replay from the prior cursor. |
| Backup, restore and observability | A scheduler archive rejects corruption and occupied destinations. Restore preserves independently sealed evidence and replays the previous cursor without repeating work. The Git round trip restores private checks and journal state and completes only after fresh publication approval. The operations view exposes queue depth, durations, check receipts and resource reservations. |
| ChatGPT authentication | The [live Codex smoke test](../.m7/verification/host.log) returned a synthetic result that passed independent verification using the existing ChatGPT sign-in. Tests also cover authentication and quota handling. |

The dashboard disconnect scenario and real workload benchmark belong to M8 and M9. The scheduler replay gate is exercised at the CLI in M7.

The emergency-stop fixture also produced a [scheduler inspection report](../.m7/verification/inspect.json) and a separately [verified backup](../.m7/verification/archive-verified.json).

`npm.cmd run typecheck` passed. The [full regression suite](../.m7/verification/tests.log) passed 57 tests with zero failures. The three opt-in cases passed in the separate host run. The new emergency-stop host drill also passed.
