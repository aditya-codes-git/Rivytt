# P02 completion record

Rivytt 0.10.4 completes the remaining P02 scope. Product changes are in `94b3f00` and `c73953f`. This phase preserves the qualified Codex host and version allowlist, buffered Google adapter, existing subscription login flows and historical transcripts.

## Delivered behavior

- One versioned schema defines send, interrupt and capability commands in `desktop/commands.schema.json`. `desktop/command-types.mjs` generates renderer types during UI builds. `desktop/commands.cjs` validates the same schema before workspace dispatch. Unsupported versions, malformed IDs, invalid options and unexpected versioned fields fail before execution. Other command families remain on their existing contracts for incremental migration.
- Versionless callers remain supported. Newly accepted requests persist a canonical command digest. Reusing their ID with a different body or recipient fails after reload. Existing messages remain readable without rewriting historical records. Older records retain their existing replay behavior.
- A preparation lock closes the asynchronous build/context-suggestion window where two sends could enter. Failed preparation releases the lock. The UI's existing synchronous send guard and stale capability-response guard remain in place.
- Before rebinding a session to another account, Core waits for the old helper to exit. Failed, idle-retiring and evicted helpers receive the same confirmation requirement. An uncertain exit or quarantined retirement blocks further dispatch and requires restart. A failed helper cannot be revived under its original account key.
- Discussion consent checks both exact profile ID and account generation. A second profile using the same account identity cannot inherit the first profile's approved source.
- The existing local cancellation fence, late-output rejection, restricted tool policy, qualified model/effort controls and reconstructed fallback remain authoritative. Transcript cursor/digest reconnect work stays in P07 as planned.

## Acceptance evidence

Artifacts are under `.desktop/p02-completion/`, with regression logs in `.desktop/p02-residual-*.log`. Both final native demos launch the actual installed executable and record `packaged: true`. They use synthetic local provider processes and isolated app data.

| Gate | Result and evidence |
|---|---|
| Schema and generated types | `test/p02-commands.test.mjs` checks generated-file freshness, supported/unsupported versions, malformed inputs and legacy normalization. `npm run typecheck` and the complete UI/package build passed. |
| Single accepted send | A delayed preparation fixture rejects a concurrent send. The native demo submits each form twice and records exactly five user turns, including the intentional identity-check interruption. Google-only records exactly two. |
| Idempotency and consent | Changed reuse of new request IDs fails, including after reopening history. Internal digests stay outside public views. Same-identity/different-profile source disclosure is rejected before operation dispatch. |
| Options/account race | `packaged/result.json` proves that late Codex options cannot replace Google's controls and that the previous helper exited before the newly selected account became ready. |
| Identity-stage Stop | Native demo interrupts while checking the selected account. The response remains interrupted. The protocol fixture separately proves that aborting identity validation cannot dispatch generation. |
| Cold/warm/live behavior | Native demo receives provisional text before completion, reuses a qualified warm thread, stops the next turn, confirms provider PID termination and reopens preserved history. `replay-timing.json` records synthetic B2 cold/warm spans. |
| Bad provider behavior | `test/p02.test.mjs` covers wrong/changed identity, expired login, missing/unknown CLI, unavailable model/effort, malformed frames, disconnection, flood and forbidden tools. Unsupported CLI versions retain the explicit restricted fallback. |
| Local fence and shutdown | Both adapter fixtures reject late success after cancellation. Local fence assertions pass within 250 ms. Packaged process shutdown samples were 876, 1,015 and 793 ms. Google-only shutdown was 336 ms. These are fixture observations. The existing three-second escalation/retirement guard remains, with uncertain retirement blocking reuse. |
| Google without Codex | `google-only/setup.json` and its registry contain only the Google account. `google-only/result.json` passes buffered replies, disabled native controls, Stop, history and responsive themes without a Codex account. |
| Rollback/fallback | A real operation worker with `native:false` passes the original buffered CLI route without native session metadata. Versionless send tests pass. No storage migration is required. |
| Compatibility | Initial affected compatibility run passed 25 tests, including starter and Source Control workspace flows. The final focused run passed 23 tests with zero failures, cancellations or skips. Counts overlap between runs. |
| Installed delivery | Official installer verified the manifest and file checksums. All 124 desktop/backend source files match the user installation. Desktop and Start-menu shortcuts target 0.10.4. `delivery.json` records manifest SHA-256 `1859a1a556d975627631898a540088fb2ae02b49718dc5ab94c15323b615cc7c`. |

Native screenshots include `packaged/result.json.identity-check.png`, `.live.png`, `.warm.png`, `.google-buffered.png` and `.interrupted.png`. Theme/narrow-window scans reported zero automated accessibility violations, with one incomplete check per view. Full accessibility certification remains a P09 gate.

No live provider calls were made. Historical Codex/Google subscription traces in `.desktop/p02/{live-demo,google-demo}.json` remain evidence only for their recorded adapter/version. This phase changes Core coordination and command validation, with no new provider/version capability claim. Synthetic results do not establish current provider latency, entitlement or quota. No API key was used and IPShakti was not accessed.

The P03 discovery test also recorded a slow single sample during concurrent disk work. It remains an unqualified performance sample. P03 must repeat discovery on a quiet reference machine and record p50/p95 as its residual plan already requires.

## Visible demo and reproduction

In Rivytt, choose an account and Ask / discuss. Switch accounts while connection options load. Only controls supported by the current account should remain. Send once, then Stop the next reply. Reopen the conversation and inspect account, model, output mode and continuity in its details. Google presents buffered replies through its own login.

For repeatable offline acceptance, use the safe fixture generator and run native demos serially after other checks finish.

```powershell
node --test --test-concurrency=2 test/p02-commands.test.mjs test/p02.test.mjs test/p03.test.mjs test/conversation.test.mjs
node test/p02-setup.mjs .desktop/p02-demo
$env:RIVYTT_DESKTOP_SMOKE = Join-Path $PWD '.desktop/p02-demo/result.json'
$env:RIVYTT_WORKSPACE_SMOKE = '1'
$env:RIVYTT_DESKTOP_SETUP_FIXTURE = Join-Path $PWD '.desktop/p02-demo/setup.json'
Start-Process -Wait -WindowStyle Hidden node_modules/electron/dist/electron.exe -ArgumentList 'desktop/main.cjs'
# Use a fresh directory and --google-only with the generator for the Google-only case.
```

For installed acceptance, launch the generated installation's `Rivytt.exe` instead of Electron. Verify the resulting JSON has both `passed:true` and `packaged:true`. Fixtures never require a real login. P03 residual scope is next. Public signing remains part of P09.
