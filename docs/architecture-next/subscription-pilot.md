# Rivytt subscription pilot

[Machine-readable samples](subscription-pilot.json) contain stage names, timings in milliseconds and pass flags only. One approved pilot used six generation requests per provider. Identity probes are separate from generation calls. No API keys or private project files were used. No automatic provider substitution. The Codex profile was the last registered Rivytt file-based Codex login. Antigravity used the registered Google account. Tests used the desktop Node worker, not a production renderer latency trace.

## Live outcomes

| Scenario | Codex | Antigravity |
|---|---:|---:|
| Calendar repair including failing baseline, one generation, candidate and fresh test | 28.362 s | 39.609 s |
| Provider start to first protocol frame during repair | 0.968 s | 7.823 s |
| Provider start to completion during repair | 9.920 s | 23.938 s |
| Direct adapter chat, first pair | 9.336 s | 14.815 s |
| Isolated worker chat, first pair | 12.447 s | 16.019 s |
| Direct adapter chat, reversed pair | 12.467 s | 32.230 s |
| Cold supervised Core chat, reversed pair | 10.029 s | 17.116 s |

Both repairs passed nine held-out calendar cases on the first candidate. Git owner status remained clean. Both chat paths returned the correct two years in each pair. The live split assigned a label and parser change to different providers. Two integrated checks passed on one combined candidate in 25.462 s including generation. Both original files remained unchanged. No merge or publication occurred. The split and first pair used the worker directly before moving desktop operation hosting into Core. The last pair used Core and its named SQLite effect for the orchestrated call.

The direct baseline calls the same restricted CLI adapter, including authentication and validation, without the desktop worker. Each provider used the same default settings, prompt, empty context and independent buffered CLI invocation on both sides. Order was reversed for the second pair. New Core entry to worker-ready measured 314 ms for both routes. Time outside the broker including cold startup, IPC and receipt bookkeeping was approximately 149 ms for Codex and 117 ms for Google. Those components exclude the CLI and the UI. A protocol frame can precede usable answer text. The test did not measure native warm streaming or final paint.

Samples are too sparse for a speed ranking, confidence interval, p95 or a claim of parity with standalone tools. Provider time varied substantially. Power and network conditions were uncontrolled. Provider-internal retries and subscription consumption in tokens were not observable. No further live spend is authorized by this pilot.

## Reproduction and limits

Use a fresh explicit quota authorization before rerunning. test/live-date.mjs uses RIVYTT_LIVE_DATE set to codex or antigravity and can request up to three repair candidates. test/live-paired.mjs uses RIVYTT_LIVE_PILOT set to paired-calendar for up to three requests each or core-calendar for two each. Reserve the worst case across scripts, including retries. Stop on account errors. The six-request pilot fit because each repair passed on the first attempt. Only use the disposable inputs these scripts create.

Ignored local evidence directories under .desktop are live-date-ldRmh6, live-date-iD5ekf, paired-rxNIIO and paired-2h15GG. The Core timing samples come from operation-timing.json. Their clock starts at broker entry. Other events use elapsed time from the fixture launch or the corresponding chat call.

## R5 matched rerun

[Eight live observations](r5-live.json) on the internal.6 broker, using Node 26.13.0. The user approved a fresh benchmark. The run capped each subscription at four calls. Two synthetic leap-year questions per provider, one direct and one supervised call per question. Codex ran Core first on the first pair. Google ran direct first. Both reversed order for the second pair and reused the Core process, with independent CLI turns. No retries, API keys, repository files or fallback. All eight answers passed. The cap is spent.

| Subscription | Direct ms, pair 1 / 2 | Core ms, pair 1 / 2 | Direct median | Core median |
|---|---|---|---:|---:|
| ChatGPT via Codex | 14331 / 12979 | 16990 / 12016 | 13655 | 14503 |
| Google via Antigravity | 14991 / 15994 | 16998 / 18370 | 15492.5 | 17684 |

Core worker readiness took 275–462 ms. First protocol frames arrived 535–594 ms after Codex launch and 6664–6743 ms after Google launch in Core. These buffered calls measured validation and completion, without native thread reuse or renderer paint. Pair differences include provider variability. Two samples per path cannot establish a useful distribution-free 95% median interval or p95. No ranking or B2 pass inferred. Reproduction requires fresh authorization for RIVYTT_LIVE_PILOT=r5-matched with test/live-paired.mjs.
