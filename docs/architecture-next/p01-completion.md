# P01 completion record

Rivytt 0.10.3 completes the residual P01 scope from the reconciled plan. Product implementation is commit `6f0024a`. Native test selectors now wait for an enabled task button before clicking it.

## Delivered behavior

- Capture renderer errors and unhandled rejections before application scripts run. Ignore expected errors and aborts. Send only enumerated type/kind and an eight-character fingerprint.
- Record shell start/readiness, renderer readiness/failure/unresponsiveness and normal quit with a session correlation ID. Error messages, stacks, source text, paths, URLs and credentials are excluded from persisted records.
- Bound renderer capture to 200 reports per page. Main accepts at most five reports per fingerprint/minute, twenty per fingerprint/day, 200 reports/day and 128 distinct fingerprint keys/day. Retain one 256 KiB log and one rotated backup.
- Continue application work when diagnostics are disabled or the log is unwritable. Diagnostics are local and enabled by default. File menu **Show local diagnostics** reveals `desktop-lifecycle.jsonl` in the app data folder.
- Preserve the bounded conversation invalidation queue from `2e05fb0`. Native tests now prove early delivery, duplicate coalescing, live updates, unsubscribe/remount and reload through Electron's sandbox/context bridge.

## Acceptance evidence

Local artifacts are under `.desktop/p01-completion/`. They contain synthetic fixtures and recorded test results. Native renderer fixtures use the installed source files with Electron 45.8.2. The separate packaged-shell smoke launches the installed executable and records `packaged: true`.

| Gate | Result and evidence |
|---|---|
| Type and UI build | `npm run typecheck` and `npm run desktop:build` passed. |
| Native early error and replay | `installed-diagnostics-idle/result.json` passed all four phases, including error/rejection flood, redaction and reload. |
| Original presentation demo | `installed-ui-idle/result.json` passed Markdown, malformed/partial fences, inert HTML, hostile links, blocked remote images, copy, unchanged history, 1,000 messages and pagination. |
| Interaction and layout | Same demo passed keyboard selection, Ctrl+K, no focus jump, narrow layouts, both themes and reduced motion. |
| B1 acknowledgement | Twenty synthetic turns, p95 16.5 ms, maximum 20.1 ms against the 100 ms target. This measures local acknowledgement on the test machine. |
| B2 stage baseline | `.desktop/p01-provider-timing.json` records fake-provider auth, dispatch, first frame, completion and validation. Native UI evidence includes acknowledgement and response-frame timings. These records do not measure subscription-provider speed. |
| Rapid toggles | `installed-toggles/result.json` passed 440 clicks across themes, inspector states and compact drawer. Draft, composer identity and main-panel visibility survived. |
| Actual packaged entry | `packaged-shell-idle.json` passed with sandbox/context isolation, guarded management IPC, no renderer Node access and zero capture warnings. |
| Bounded diagnostics | `test/diagnostics.test.mjs` and `test/preload.test.mjs` cover rates, key/day caps, rotation, redaction, expected errors, invalid records, disabled logging and unwritable storage. |
| Rollback | `rollback/shell.json` passed with `RIVYTT_LOCAL_DIAGNOSTICS=0`. The packaged app opened without creating a diagnostic log. No store migration is involved. |
| Delivery | Official installer verified manifest and file checksums. All 119 desktop/backend source files match the user installation. `delivery.json` records manifest SHA-256 `61e3191c7558fcabf40a8b20512bce0a596d70a25e3db1abd4f047c76639f0be`. Desktop and Start-menu shortcuts target 0.10.3. |

The full offline suite recorded 101 passes, zero assertion failures, one timeout cancellation and three opt-in skips. The unrelated Git recovery test exceeded its 50-second limit during concurrent packaging/native work. Its isolated retry passed in 36.6 seconds with the original timeout. Retain both `.desktop/p01-completion-tests.log` and `.desktop/p01-completion-git-retry.log`.

Initial installed/native attempts also stalled during that concurrent run. Serial retries passed. Their failed artifacts remain alongside the successful results. Run native timing demos serially. Automated accessibility scans reported zero violations across three views and one incomplete check per view. These scans do not establish full screen-reader certification, which remains in P09.

## Visible demo and reproduction

Open Rivytt 0.10.3 from its shortcut. Open a saved discussion, scroll and copy formatted content, toggle both side panes rapidly, and switch theme. Use File menu **Show local diagnostics** to inspect local metadata. Synthetic early-error and replay demonstrations use the native fixture below.

```powershell
npm run typecheck
node --test test/diagnostics.test.mjs test/preload.test.mjs test/conversation.test.mjs
# Run native fixtures one at a time, after other test processes finish.
# RIVYTT_P01_APP_ROOT selects an installed resources/app directory when verifying delivery.
Start-Process -Wait -WindowStyle Hidden node_modules/electron/dist/electron.exe -ArgumentList 'test/p01-diagnostics-ui.cjs'
Start-Process -Wait -WindowStyle Hidden node_modules/electron/dist/electron.exe -ArgumentList 'test/p01-ui.cjs'
Start-Process -Wait -WindowStyle Hidden node_modules/electron/dist/electron.exe -ArgumentList 'test/sidebar-ui.cjs'
```

Each native fixture writes `result.json` under its configured QA directory. Presentation screenshots are in `installed-ui-idle/`, including `formatted-dark.png`, `narrow-light.png` and `acknowledged.png`. Fixtures use isolated app data and synthetic providers. This phase made zero live provider calls, used no API key and did not access IPShakti. The unsigned packaging status remains a P09 release concern.
