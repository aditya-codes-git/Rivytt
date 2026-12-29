# Phase 1 | Persistent repair and chat

## Live subscription evidence

The Core and worker pilot used synthetic CommonJS checkout files. Each run supplied only the selected provider. No private repository data or API keys entered the pilot. Original files remained unchanged.

| Capability | ChatGPT via Codex | Google via Antigravity |
|---|---|---|
| Repair with mid-request correction | 2 calls, superseded first proposal | 2 calls, superseded first proposal |
| Follow-up, 101 cents with 50% discount and 10% tax | 56 cents, streamed | 56 cents, buffered |
| Follow-up continuity observed | Reconstructed | Reconstructed |
| Direct repair with one-call limit | 1 call | 1 call |
| Steering | Core checkpoint | Core checkpoint |
| Model controls | Negotiated when supported | Provider default |

Eight calls total. The follow-up ran after reopening the same histories. An earlier empty-context consent request prevented dispatch and was fixed. Both providers reproduced the baseline failure and passed three frozen checks twice. The direct trials added a 109-cent case to distinguish early rounding from rounding once. No native steering or native thread continuity claim follows from these trials.

## Installed workflow

Run `node test/phase1-demo.mjs "<installed executable>"` and repeat with `--google`. Each uses an isolated profile and scripted local peer. This forces a reproducible failure and restart without additional subscription use.

1. Submit the checkout repair. Authorize the new source scope once. The composer clears.
2. During request one, add “Round only at the end.” The lookup succeeds, the first candidate fails, the second passes and a fresh check succeeds.
3. Exit during independent verification. Reopen the session and inspect Changes. The private result completes with exactly three repair requests across both launches, no extra dialogs and unchanged originals.
4. Return home. Ask a standalone question without a project and verify exactly two messages.

The installed failure and recovery are deterministic. The live pilot tested steering and direct repair separately. Restart resumes local verification only. Uncertain paid work cannot be silently retried.

## Scope and performance

- Installed build `4fc60802` passed the synthetic P02 account race. It checked rapid double submission, draft preservation, stale account options, interruption, queued text, reload, model search, keyboard focus and both themes. Stop samples were 1,040, 531 and 537 ms with fixture processes. These are local cancellation measurements, not live provider latencies.
- `node test/phase1-discovery.mjs` ranked the expected file first on 10/10 held-out questions. Query p95 was 808 ms. Twenty 10,000-file index lookups measured 401 ms p95 against the 1,000 ms target.
- P02 and P03 tests cover overlapping sends, interruption, account retirement, scope revocation, exclusions and branch or expiry changes. U2 covers rename, stale references and durable forgetting. The Antigravity suite verifies local-only rejection.
- T15 and U1 tests cover inline permission, account changes, request limits, superseded proposals, late results and closed checkpoints. New source disclosure still requires authority. Trusted workspace access cannot authorize arbitrary effects.
- Reconstruction selects up to eight messages within recipient, generation and context boundaries. It prioritizes recent turns, steering, explicit constraints, unresolved outcomes and the opening request. The history allowance remains 12 KiB plus the current request. Selection is bounded and cannot guarantee retention of every detail in long chats.
