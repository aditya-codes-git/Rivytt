# P03 completion record

Rivytt 0.10.5 completes the residual P03 scope. Implementation commits are `54dbce3` and `c4bb0a4`. Fixture serialization and native driver readiness corrections are `70ad3f8` and `1e2da9b`. Existing context indexing, consent manifests, citations, history limits and whole-file fallback remain the implementation foundation.

## Delivered behavior

- Shared command schemas now cover nine context operations, including nested range previews, approval selections, exclusions and execution scope. Runtime validation and generated renderer types use the same definitions. New versioned callers reject invalid revisions, malformed hashes, unknown nested fields and oversized arrays before dispatch. Legacy context callers retain their original validation order and business checks.
- Selection evaluation uses six published fixtures in `fixtures/p03/context-quality.json`. The added uppercase-extension fixture exposed a missed `.TS` source. A case-insensitive extension check fixes that demonstrated miss. All six expected files/line ranges now appear within the first three suggestions.
- Revocation wins over an approval still awaiting its worker. Core compares the original context revision and current account generation before committing a grant. Renderer edit generations discard late approval acknowledgements after edits, revocation or unmount.
- Suggestions retain the 64-file/8 MiB search limits and explicit omission counts. A 70-file fixture proves that six unsearched files stay outside automatic suggestions and that manual preview can still reach the relevant file. Exclusions remain authoritative. Approval still limits source to 24 ranges, 8 KiB per range and 64 KiB total, with a separate 2 KiB note limit.

## Visible installed demo

The actual installed executable passed all eight phases in `.desktop/p03-completion/packaged-ready/result.json` with `packaged:true`.

1. Start approval, revoke before the worker finishes, and verify that the late approval cannot restore permission.
2. Switch to another profile using the same synthetic account identity. See Review required. Switch back to the approved recipient.
3. Suggest validation ranges, inspect previews, add two, remove one, review recipient/note/budget and approve.
4. Send the question. Inspect the recording provider's input and open the exact approved source citation.
5. Edit source externally and retry. Confirm the changed source blocks dispatch before another provider call.
6. Refresh the range, reapprove and revoke.
7. Start a held provider response, revoke while it is active, and verify an interrupted result with discarded output.
8. Disable line-range mode. Select a complete small file manually and approve under the original whole-file limits.

Screenshots include `result.json.approved.png`, `.citation.png`, `.stale.png` and `.whole-file-fallback.png`. Narrow-window dark/light captures and accessibility scans passed with zero automated violations. The scans retain one or two incomplete checks per view. Full accessibility certification remains a P09 gate.

## Acceptance evidence

| Gate | Evidence |
|---|---|
| No source body before consent | Real local operation worker rejects missing grants. Native demo asserts no recorded generation input before approval. |
| Only approved source after consent | Captured request contains one validation range. Dummy secrets, ignored body and the removed independent check are absent. |
| Revision and recipient binding | Account swap, same-identity/different-profile denial, stale file hashes, changed ignore policy and pending-approval revocation pass. |
| Exact citations and budget | Native citation opens the approved validation lines. Unit tests cover range and note budgets, bounded history, omitted messages, stale hashes and invalid source IDs. |
| Filesystem constraints | Existing real hard-link/junction, traversal and canonical-case rejection tests pass. Manual selection and explicit exclusions pass. |
| Schemas and compatibility | Generated-file freshness, nested field bounds, legacy entry order, starter and Source Control workspace compatibility pass. UI build and root typecheck passed. |
| Regression results | The corrected affected suite passed 29 tests with no failures, cancellations or skips. After the approval/revoke fix, all 21 focused context/consent/compatibility tests passed. Counts overlap. |
| Rollback | The installed demo passes whole-file mode with the original size limits. Reapproval is required. No store migration is introduced. |
| Delivery | Official installer verified checksums and updated desktop/Start-menu shortcuts. All 124 desktop/backend source files match the user installation. Manifest SHA-256 is `39abff3858efec31c919bfa17d2cc2e60ffabb457c3311a87e19b7ae6dc800c7`. |

The first expanded-schema run changed a legacy busy-error priority. The compatibility adapter corrected it before the passing regression run. An early native driver also clicked Review between readiness and a disabled-state update. The final driver waits and clicks atomically. Original failed records remain alongside the passing evidence.

## Discovery and selection measurements

`discovery-benchmark.json` records 20 sequential observations per fixture size. Fixture creation is excluded and OS cache state is uncontrolled. Runs were serial, without concurrent Rivytt builds, tests or native demos. Reference hardware was an i5-13450HX, 16 logical CPUs, approximately 23.7 GiB RAM and an NVMe SSD, with Balanced power mode and Node 26.13.0 on Windows. Hardware observations are in `reference-machine.json`.

| Eligible files | Samples | Median | Descriptive p95 | Maximum |
|---|---|---|---|---|
| 0 | 20 | 0.18 ms | 0.61 ms | 2.31 ms |
| 1,000 | 20 | 43.80 ms | 68.31 ms | 80.03 ms |
| 10,000 | 20 | 338.12 ms | 474.35 ms | 475.32 ms |

Every recorded maximum meets the existing one-second direct-discovery target. These are local pilot observations, with no cold-cache or universal performance claim. The final measurement supersedes the earlier slow sample collected during concurrent disk work. Release-wide confidence/sample thresholds remain in P09.

`selection-quality.json` records 6/6 top-three hits on the published cases. `omission-quality.json` records the bounded-search/manual-preview case. This small corpus measures its listed queries and does not establish general repository recall. Ranking and search limits were preserved apart from the demonstrated extension-case correction.

`delivery.json` records the installer manifest, initial selected-file hash, quality fixture hash, benchmark recipe hash, native phases and installed-source comparison. All tests use synthetic fixtures and local provider peers. This phase made zero live provider calls, used no API key and did not access IPShakti.

## Reproduction

Run native demos serially after other checks finish. Use a fresh QA directory for every run.

```powershell
npm run typecheck
npm run ui:build
node --test --test-concurrency=2 test/p03-residual.test.mjs test/p03.test.mjs test/p02-commands.test.mjs test/workspace-source.test.mjs
node test/p03-benchmark.mjs
$p03Demo = Join-Path $PWD ('.desktop/p03-demo-' + [guid]::NewGuid().ToString('N'))
node test/p03-setup.mjs $p03Demo
$env:RIVYTT_DESKTOP_SMOKE = Join-Path $p03Demo 'result.json'
$env:RIVYTT_WORKSPACE_SMOKE = '1'
$env:RIVYTT_DESKTOP_SETUP_FIXTURE = Join-Path $p03Demo 'setup.json'
Start-Process -Wait -WindowStyle Hidden node_modules/electron/dist/electron.exe -ArgumentList 'desktop/main.cjs'
```

For installed acceptance, launch the verified installation's `Rivytt.exe` instead of Electron. Verify both `passed:true` and `packaged:true`. Fixtures require no real account. P04 is the next implementation phase. Public signing remains in P09.
