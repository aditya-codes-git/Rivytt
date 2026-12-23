# M9 acceptance evidence

[Benchmark guide](m9-benchmark.md) · [Architecture decision](adr/0011-m9-benchmark-and-hardening.md)

The test matrix maps project gates to the latest regression suite and to previously measured host evidence where noted. The M9 workload itself uses a disposable parcel dispatch checkout.

| Gates | Evidence |
| --- | --- |
| A01–A04 · Scheduling and dependencies | Scheduler tests cover disjoint overlap, prerequisite verification, invalid graphs and named resource serialization. Git tests serialize same-path changes and retain both candidates. The workload report records actual attempt overlap. |
| A05 · Compatibility | Git and quality tests reject a clean merge with incompatible behavior. The parcel workload runs an identical frozen final suite on every successful candidate. |
| A06–A09, A29 · Recovery and fencing | Fault tests cover coordinator and executor loss, recovery after a durable artifact, crash after Git ref mutation, duplicate receipts and stale fences. The new startup-grace test reopens the journal and confirms the running-worker lease remains independent. |
| A10 · Cancellation | Scheduler and dashboard tests fence active work and dependent tasks. The [fresh Windows host run](../.m9/verification/host.log) passed both the single-task and scheduler process-tree cancellation checks. |
| A11–A15 · Routing and honest blocks | Ollama and Codex tests cover malformed responses, bounded OOM correction, quota isolation, local-only scheduling and unavailable models. [Live CPU and local-only evidence](m5-verification.md) records the real local route. |
| A16–A19 · Checkout and acceptance integrity | Git, quality and operations tests protect files, paths, tests, owner Git metadata and dirty changes. They distinguish pre-existing baseline failures from introduced failures. Each benchmark arm also compares owner files, index, refs and status. |
| A20–A21 · Revisions and repair | Planner tests invalidate changed and downstream work. Quality tests stop repeated failures or an exhausted repair budget. |
| A22–A25 · Trust and approvals | Tests reject planner and model scope escalation, unapproved operations, stale approvals and self-reported success without passing independent checks. All new Git verification uses process-isolated structured test events. |
| A26 · Shared resources | Scheduler and operations tests serialize named claims and keep unconfirmed workers' resources quarantined. |
| A27 · Dashboard disconnect | The fresh API suite exercises reconnect and replay after the server stops. [Chrome evidence](m8-verification.md) records actual DAG rendering and live events. |
| A28 · Owned cleanup | Operations tests require a known attempt and exact reviewed log hash. Sealed evidence survives cleanup. |
| Backup and restore | Operations and quality tests verify SQLite and artifact integrity, reject a tampered archive, restore at the original path and require fresh approval before publishing restored unpublished state. |
| A30 · Single-agent baseline | The parcel harness records one ChatGPT-authenticated author, matched edit replay, two worker-count configurations, actual overlap, and time to verified change at the private ref. |

IPShakti was outside M9's execution scope. The required project opt-in, dedicated branch, and review boundaries are recorded in the benchmark guide.

## Measured workload

One ChatGPT-authenticated Codex author produced a verified change in **35.015 s**, including **20.873 s** for source inspection and proposal. The private commit passed **8/8** frozen tests. The baseline failed **7/8**. The comparison arms reused those exact authored edits. [Single-author evidence](../.m9/m-yXfWAQ/cloud.json)

| Arm | Round 1 | Round 2 | Median | Final checks |
| --- | ---: | ---: | ---: | --- |
| Single edit bundle | 14.891 s | 15.310 s | 15.101 s | 8/8 in both rounds |
| Serial DAG | 7.255 s | 20.308 s | 13.782 s | 8/8 in both rounds |
| Parallel DAG | 13.675 s | 15.731 s | 14.703 s | 8/8 in both rounds |

Parallel workers overlapped for **3.836 s** and **4.371 s**. The parallel median was **6.7% slower** than the serial median. The ordering reversed between the two rounds, so this sample does not establish a reliable speedup or slowdown. The separate HTTP smoke passed all four checks against the trusted reference candidate. Competing manifest changes failed at merge, leaving the private ref absent. The owner index, refs, dirty files and status matched their initial snapshot in every arm. [Full benchmark report](../.m9/m-yXfWAQ/report.json) · [Harness log](../.m9/verification/benchmark.log)

Typecheck passed. `node --test --test-concurrency=2 test/*.test.ts` passed 59 tests with zero failures and three opt-in host cases skipped. Both Windows cancellation cases passed separately. The live benchmark used the existing ChatGPT sign-in without an API key. [Regression log](../.m9/verification/tests.log) · [Windows host log](../.m9/verification/host.log)
