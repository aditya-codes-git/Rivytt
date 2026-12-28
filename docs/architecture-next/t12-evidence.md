# T12 · Provider efficiency

Internal.29 applies evidence-based routing to Auto worker graphs. Rivytt filters by account, pin, capabilities, runtime, context size and known call limit before ranking. Comparable samples require the same account generation, task instruction, frozen input and buffered default route. At least three matching results are needed to use their timing. New routes show unknown quota where appropriate. Existing verified candidates are rechecked locally.

A terminal capacity denial before provider output pauses the affected task. **Resume goal** excludes that account for ten minutes on the same approved goal and source snapshot. Its dialog lists the alternative, exact source scope and request limit. Decline the dialog to preserve the partial result without a call. A pinned route stays pinned. Timeouts, unconfirmed exits and late output receive no automatic substitution. Duplicate goal requests are fenced before a new consent prompt. The existing durable worker leases cap dispatch within each approved run.

## Live timing pilot

The user approved up to eight synthetic calls per subscription. All 16 calls passed. Each provider answered four paired Gregorian calendar questions through the direct adapter and through supervised Rivytt Core. The order alternated. Context, account binding and model settings matched within each pair. No project files, API keys or subscription fallback were used.

Time is in milliseconds. Percentiles use nearest rank. End-to-end cells each contain four observations. Warm overhead uses three per provider and compares time from invocation to authentication start in each pair. The first Core request was cold. Core and its broker were reused on the warm requests. Each provider request remained a fresh buffered CLI invocation.

| Provider | Direct total p50 / p95 | Core total p50 / p95 | Warm added dispatch p50 / p95 |
| --- | ---: | ---: | ---: |
| ChatGPT through Codex | 17,188 / 38,825 | 38,140 / 60,379 | 10 / 16 |
| Google through Antigravity | 10,619 / 12,389 | 11,505 / 14,225 | 12 / 14 |

Warm dispatch cleared the 500 ms target in the observed samples. Cold added dispatch measured 392 ms and 430 ms. End-to-end ChatGPT timing varied substantially. The pilot excludes renderer paint, human approval, graph discovery and native warm streaming. A protocol frame can precede a usable answer. No buffered call emitted provisional text. The sample is descriptive and too small to establish a production p95 or rank provider speed. The pilot cap is spent.

[Stage timings and context bytes](t12-live.json)

## Acceptance evidence

The routing tests exercise matched timing, changed fingerprints, pins, capacity filtering and known limits. Protocol tests block automatic fallback on late output or nonterminal errors. Supervised Core tests cover an explicit capacity denial, pinned refusal, rejected fallback, restart, duplicate requests, one approved Google call, and cancellation of both workers without accepting late output. The original fixture files remain byte-identical.


The installed dashboard demo used offline provider peers. ChatGPT reported capacity, Google’s verified change stayed in the checkpoint, and the user-facing resume approval listed Google for the unfinished file. After approval, the resumed run used **one provider call, 760 prompt bytes and 20.941 seconds**. The cold Google-only run used **two calls, 1,505 prompt bytes and 28.944 seconds**. Both produced the same verified candidate. Resume timings start at the resume action. Cold timings start before the cold submission. The first failed attempt is outside that comparison.

Seven targeted regression checks, typecheck, renderer build and packaged audit passed. The installed receipt and screenshots are in `%LOCALAPPDATA%/Temp/rivytt-t12-evidence-29a`. The release manifest SHA-256 is E1362CD3F5397537334FE5E8B0489694F364028DAE22350E12193365A1EE0C17. The installer used `-NoShortcuts`. No fixture containers remained after verification. IPShakti was untouched.
