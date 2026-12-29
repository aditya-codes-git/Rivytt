# U1 · Scoped agent actions

The first integration is Auto repair on an existing project with an identifiable failing test. Other workflows keep their current contracts. The model chooses read, literal search, propose or clarify. Core reserves the action. The broker uses approved snapshot bytes and verifies edits privately. A read or search consumes one of three provider turns. Manual review still controls changes to the original project.

## Installed acceptance · internal.31 build abcda8a9

The [U1 gates](u1-u11.md#u1--agent-runtime-and-controlled-tools) passed for single-worker Auto repair. The installed Windows application matches the changed runtime and renderer files through 9103a63. Both shortcuts point to this build. Release manifest SHA-256 `C6C5DE63F5440356F9DF0ACFDADA9AC9B62BC349FDB78743B9E49A9A64557D5D`.

### Live subscriptions

The supervised Core pilot used one ChatGPT login through Codex and one Google login through Antigravity. Each received the same synthetic two-module invoice problem. Each returned a valid direct proposal in one call. Three tests failed on the original and passed on both private checks. After restarting Core, both receipts matched their original records. The source files were byte-identical. Two of six permitted calls were used. No API keys.

| Adapter | Calls | Provider step including validation | Checks |
| --- | ---: | ---: | --- |
| ChatGPT | 1 | 21,797 ms | 0/3, 3/3, 3/3 |
| Antigravity | 1 | 23,118 ms | 0/3, 3/3, 3/3 |

These are individual journal step times, not first-text or end-to-end benchmarks. The live runs preceded the final deadline and sensitive-path guards. Both adapters passed again with offline peers after hardening. The Codex peer proposed immediately and the Antigravity peer used literal search before proposing. Live lookup behavior remains unmeasured.

### Installed desktop walkthrough

Five isolated app profiles used offline peers with real Docker checks. Each used one explicit fixture approval. Each reloaded the renderer, reopened Chat and matched the saved receipt without another dispatch. No owner files changed.

| Scenario | Observed result |
| --- | --- |
| [Deferred read](../design/assets/desktop-workspace/u1-lookup.png) | Only one file reached the first turn. The worker requested the second approved file, then returned a verified [two-file diff](../design/assets/desktop-workspace/u1-installed-changes.png). |
| [Denied path](../design/assets/desktop-workspace/u1-denied.png) | An attempted read of an unrelated file ended in error before a read ran. No draft. |
| [Stop](../design/assets/desktop-workspace/u1-stop.png) | Stop during an active provider process ended the turn as interrupted. No retry or proposal. |
| [Retry](../design/assets/desktop-workspace/u1-retry.png) | One case failed on the first candidate. The second passed twice. |
| [Clarify](../design/assets/desktop-workspace/u1-clarify.png) | The worker asked for missing scope. The receipt says needs scope review. No executable plan. |

To replay, run `node test/u1-setup.mjs <fresh-directory> <scenario>` with lookup, denied, stop, retry or clarify. In a disposable shell set RIVYTT_DESKTOP_SETUP_FIXTURE and RIVYTT_DESKTOP_SMOKE to the absolute setup.json and result.json paths in that directory. Set RIVYTT_WORKSPACE_SMOKE and RIVYTT_CHECK_DOCKER to 1. Launch the installed executable from that shell. Check passed, packaged, scenario and state in result.json. Use one or two concurrent demos. An initial five-instance development run hit Docker's info timeout and the original walkthrough tried opening Chat controls from Changes. The revised walkthrough selects Chat explicitly. Five simultaneous instances remain unqualified.

### Regression gates

Typecheck, renderer build, packaging audit and 31 targeted tests passed without skips. The existing Vite size warning remains. Tests cover Node, Python and Go isolation, denial, repeated and malformed actions, hidden and sensitive paths, stale inputs, cancellation, missing reservations and crash recovery. Both Core and the runner enforce the slot limits. Core rejects results at or beyond 210 seconds and keeps unresolved work unconfirmed. No arbitrary shell commands or new privileges were added.

## Earlier source walkthrough

Use Docker Desktop with the existing pinned Node image. Leave RIVYTT_LIVE_PILOT unset. These demos use synthetic CLI peers and disposable folders.

1. Run `npm run ui:build` and `node_modules\.bin\electron.cmd test/t15-desktop.cjs --repair --lookup`. The hidden Electron walkthrough writes screenshots under the printed directory.
2. Inspect [agent history](../design/assets/desktop-workspace/u1-steps.png) and [Changes](../design/assets/desktop-workspace/u1-diff.png). One approval covered the invoice fixture. The baseline failed three cases. A source search matched one file. The next turn proposed two edits. All three checks passed twice. The original files matched byte for byte.
3. Run `node test/t2-pilot.mjs` with the live flag unset for the direct Codex fixture. Run `node test/t2-pilot.mjs --offline-google` for the Antigravity lookup fixture. Both verify the journal again after restarting Core.
4. Set RIVYTT_CHECK_DOCKER to 1 and run `node --test --test-concurrency=1 test/u1.test.mjs test/t2.test.mjs test/t2b.test.mjs test/t15.test.mjs`. These cover denied paths, malformed requests, delayed answers after cancellation, budget limits, changed scope, restart and frozen test enforcement.

### Scope of the earlier run

28 targeted tests passed including Docker checks for Node, Python and Go. Typecheck and renderer build passed with the existing bundle-size warning. Stop, timeout and denied actions were tested programmatically. The desktop walkthrough covers successful search and review. No live subscription calls, new package installation or desktop shortcut changes. Live model adherence to the action schema and performance on unfamiliar repositories remain unmeasured.
