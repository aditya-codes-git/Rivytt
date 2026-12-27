# T4 shared private workspace

Internal.20 covers the existing Node preview and Rivytt's pinned Vite starter. A task leases one networkless Linux container. The preview, editor, shell and approved worker share a content revision of the tracked files. The project stays unchanged through review preparation.

## Visible demo

1. Open a disposable project. In Workspace, choose Browser and start the matching server. Review the file list. A cold Vite cache asks separately before fetching pinned archives.
2. Choose Edit private files. Change the label in app.js or main.ts, switch to Summary and back, then save privately. Watch the preview refresh.
3. Select a connected account and ask the worker to change the label again. Review the file, revision, recipient and instruction before approving. One scoped replacement is allowed.
4. Open that file in Files and expand Compare changes. In Terminal run `node .rivytt-diff.cjs`. Match the revision and diff. Reload private files after shell edits and choose Save terminal changes before stopping.
5. Restart the server to resume saved edits. Select an independent Node test and choose Stop and review saved changes. Review the plan before starting checks or approving delivery.

## Evidence

- Source Electron, real Docker, synthetic provider. Both profiles rendered Original, Edited and Worker. Each checked a single approval, excluded context, an identical editor and terminal diff, a fresh conversation archive read, server restart, matching draft and unchanged project. The separate visual correction fixture also passed.
- Node revision `d1f29f276803` and Vite revision `3df8a72081a8`. Local screenshots in `.desktop/t4-vCSOhI` and `.desktop/t4-NA4eHm` respectively. Run Electron against `test/t4-desktop.cjs` with or without `--vite`. Set RIVYTT_TEST_CACHE to a disposable projects directory containing the verified vite-<lock digest> cache.
- 16 targeted tests passed with Docker enabled and no skips. Run `node --test --test-concurrency=1 test/t4-runtime.test.mjs test/dev-runtime.test.mjs test/terminal.test.mjs test/editor.test.mjs test/isolated-check.test.mjs` with RIVYTT_CHECK_DOCKER=1 and the cache above.
- Covered stale editor and terminal writes, changed revision during worker consent, out-of-scope paths, symlinks, reattachment, occupied port 4173, mismatched manifest, external lock, missing and corrupted archives, offline startup, shortened real lease expiry, cancellation and cleanup. Container inspection rejects network access, port publication and host mounts. Terminal tests check for credential variables.
- Typecheck and renderer build passed. Unsigned side-by-side candidate release manifest SHA-256 `B216CE7F6156F0293AD989208C423B833AE88BE148003DD62546F79DF2976C44`. Installed workbench and 125% scaling passed. Existing shortcuts unchanged.

## Boundaries

Node requires server.cjs and the existing preview endpoints. Vite uses the starter package manifest, self-contained main.ts, index.html and styles.css. External project locks, arbitrary imports and custom plugins are outside this profile. Changes refresh the isolated page by reload. A file may contain up to 8 KiB. Only tracked, saved text resumes. The ten-minute shell, extra files and running processes expire. Plans must match the supported manifest and baseline. No live subscriptions, API keys or fresh dependency downloads were used in this validation.
