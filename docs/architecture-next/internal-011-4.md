# Internal desktop 0.11.0-internal.4

This record extends [the previous local gates](local-011-2.md). The [subscription pilot](subscription-pilot.md) documents the separately authorized real traffic. Keep public release gated.

## Runtime and delivery

- The supervised Node Core now owns the operation queue, persistent provider helpers, session retirement, cancellation, tool execution dispatch and the durable effect ledger. Electron forwards user actions and hosts the preview. The shell still hosts native dialogs, login UI, conversation files and the scheduler viewer. Existing per-operation workers and the scheduler remain separate processes.
- After an interrupted operation, inspect state before retrying. A forced Core exit during a delayed synthetic provider call terminated the helper and left a single unknown receipt. Reusing its request ID was refused. Other focused tests covered pre-cancel, account retirement, six consecutive exits, four ledger crash points, duplicate receipt rejection and SQLITE_FULL. A supervisor restart does not restore an interrupted native model thread.
- A separate folder lifecycle test exited its worker after the first apply write and again during restore. Both operations resumed from the private Git evidence. Altered journal bytes and concurrent owner edits were refused. No owner Git repository was created.
- A packaged split trial on internal.3 stopped with a Docker control timeout. Both simulated accounts had replied. Rivytt withheld integration. The new build labels Docker failures by command, allows 12 seconds for control queries and 5 seconds for cleanup, and forwards cancellation during creation. It adds no blind retries. The execution time, byte, network and process limits are unchanged.
- The closed account picker no longer points assistive technology at an absent panel. Native fixture input exercises Ctrl+K, Tab and Shift+Tab. At forced 125%, 150% and 200% scales, all nine desktop and narrow light/dark axe runs recorded zero violations and zero incomplete rules. This automated subset cannot validate screen reader comprehension or an entire keyboard-only workflow.

## Install and removal

The local unsigned package is under .desktop/candidate-1798321878702. Manifest SHA-256 567F55983E1F1E260C315E764488A840FE5E79901BF22C5D457B153819B91116. The installed directory is LOCALAPPDATA/Programs/Rivytt/0.11.0-internal.4-4f17fe34. Existing shortcuts were preserved. Quit other versions including their tray before switching. Normal installed versions share user data. Keep a backup.

The generated Uninstall-Rivytt.ps1 takes -InstallDirectory pointing at one version. Use -WhatIf for a preview. Close that version first. The script checks the pinned manifest and every file, refuses links, changed files or extra entries, and removes only the inventoried version and matching shortcuts after confirmation. It retains all account data, projects and history. The disposable test test/installed-uninstall.ps1 verified refusal, preview, removal and sibling data retention. No real user installation was removed.

## Release boundaries

The local package is internal. There is no signing identity or owner-approved project license. Build metadata records 187 locked package entries with license fields. These fields do not prove redistribution rights. Review the shipped runtime notices, including the bundled Node executable, and branding before publication.

Engineering still needs a signed distribution pipeline with tested rollback, safe interruption coverage on a disposable Docker engine, release-scale B1–B5 measurements, and qualification of outstanding crash windows, archive restore constraints and fair scheduling under sustained load. Keep uncertain actions inspection-only. Full Windows qualification requires clean and upgraded machines, external users including a screen-reader user, and independent security review. No release percentile or general provider speed guarantee follows from this pilot.

## Installed acceptance record

Build source 45c8a39. npm run typecheck, npm run ui:build and the generated desktop command check passed. test/installed-gates.ps1 completed all nine synthetic cases against the installed executable. Results under the ignored .desktop directory are local evidence only.

| Case | Result directory | Observation |
|---|---|---|
| Split | date-ui-VgnlHg | Two checks passed on 313abf499f. |
| Scale | scale-150-8bf8e90635be4e6d84c02752fa004107, scale-200-75d8a99a66f14fad8a5e840d9a0bb59d, scale-125-298051b0b3dc41f0bb00250a8b913332 | Keyboard focus, provider switch, stop and nine accessibility audits passed. |
| Vite | date-ui-WYTKiw | First attempt failed, second persisted add and delete. Applied and restored to empty. |
| HTTP | date-ui-iwmq6c | First attempt passed. Applied and restored to empty. |
| Private checks | restricted-check-ckYsRr | Three acknowledgements took 63, 55 and 42 ms. Stop fence took 6.5 ms. Shutdown returned in 143 ms. |
| Recovery | restricted-check-HrxU2m | One dispatch, 535 ms to visible inspection after killing Core. |
| Repair | date-ui-ORNxKI | Wrong candidate rejected, 117f7acdf8 passed twice. |

No containers bearing the Rivytt lease label remained. The shared engine was left running. These are functional checks and pilot timings only.
