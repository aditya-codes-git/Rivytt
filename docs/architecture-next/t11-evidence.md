# T11 · Adaptive orchestration

Internal.28 extends the T3 Auto graph to small mixed Node and Python or Node and Go projects. Rivytt discovers two to four root-level file owners from existing tests and the request. It pins the source and checks, runs offline baselines before generation, and assigns one or two approved accounts. Dependent tasks receive only verified upstream edits. The same graph runs serially when one account is available.

## Try the dashboard fixture

1. Start Docker Desktop in Linux mode. Use the pinned runtime images and a disposable copy of the mixed dashboard fixture defined in `test/t11-fixture.cjs`.
2. Open a task, enable Auto and enter **Fix the dashboard login rule and correct analytics totals**. The assignment review shows which account will receive each file. No graph, test command or account picker is required for normal automatic assignment.
3. A failed worker leaves independently verified work in the task. Select **Resume goal**, send the same request and review the updated assignments. Rivytt rechecks saved work and dispatches only unfinished tasks. The **Changes** view shows the verified candidate for owner review.

The packaged desktop smoke injects a fixture transcript through the dictation UI. Two offline peers exercise the real provider protocol and Core. One peer exits during implementation. The installed app shows one verified task, resumes the other and compares the result with a serial run. Real microphone capture and live ChatGPT or Antigravity throughput were outside this run.

## Gates and evidence

| Gate | Result |
| --- | --- |
| Single and multiple accounts | Identical verified edits on the dashboard fixture. Python unittest and Node checks ran in fresh pinned Docker containers. A targeted test separately passed the Node and Go variant. |
| Parallel overlap | 2,108 ms measured in the installed app and 2,125 ms in the supervised offline test. The single-account worker calls ran sequentially. These timings measure fixture dispatch overlap. |
| Restart and partial results | One verified task survived a worker exit and Core reopen. Duplicate request IDs were rejected. Resuming rechecked the saved artifact without another provider call. Owner files remained byte-identical. |
| Cancellation | Stop interrupted both in-flight workers. Both attempts settled as interrupted and no draft appeared. |
| Conflicts and repair | An out-of-scope edit was blocked while the other task retained its result. A counted failing test allowed one durable repair attempt on the same approved account. Disconnected workers did not retry automatically. Changed inputs and prerequisites invalidate the affected handoffs. |
| Independent verification | Frozen per-file tests run separately from generation. The final integration test runs on the combined candidate before owner review. The fixture validates the Python or Go behavior in its native runner and checks the cross-runtime declaration in Node. |

The qualified graph uses existing, dependency-free root-level modules with pinned checks. It supports one Go module per graph. Each check stages at most 25 files, 8 KiB per file and 64 KiB total. Mixed graphs use up to two simultaneous worker slots, four initial provider requests and one bounded repair per approved run. This qualification covers a small existing dashboard, contract checks across runtimes, and review of the candidate. Greenfield production authentication, arbitrary stack layouts, deployed cross-runtime service tests and a separate advisory model reviewer remain outside it.

Ten targeted checks passed across mixed planning, serial/parallel recovery, conflict, repair, cancellation, Go, and T3 compatibility. Typecheck and packaged release audit passed. The installed receipt and captures are in `%LOCALAPPDATA%/Temp/rivytt-t11-evidence-28a`. The release manifest SHA-256 is 75DEC3D97E0508D72AA0779894EFEBB0E7B960BEC01E0DAB8790C4E1A099D18B. The installer used `-NoShortcuts`. The work used no API key, live subscription calls or IPShakti files.
