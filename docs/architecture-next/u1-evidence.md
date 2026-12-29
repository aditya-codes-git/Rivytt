# U1 · Scoped agent actions

The first integration is Auto repair on an existing project with an identifiable failing test. Other workflows keep their current contracts. The model chooses read, literal search, propose or clarify. Core reserves the action. The broker uses approved snapshot bytes and verifies edits privately. A read or search consumes one of three provider turns. Manual review still controls changes to the original project.

## Reproduce locally

Use Docker Desktop with the existing pinned Node image. Leave RIVYTT_LIVE_PILOT unset. These demos use synthetic CLI peers and disposable folders.

1. Run `npm run ui:build` and `node_modules\.bin\electron.cmd test/t15-desktop.cjs --repair --lookup`. The hidden Electron walkthrough writes screenshots under the printed directory.
2. Inspect [agent history](../design/assets/desktop-workspace/u1-steps.png) and [Changes](../design/assets/desktop-workspace/u1-diff.png). One approval covered the invoice fixture. The baseline failed three cases. A source search matched one file. The next turn proposed two edits. All three checks passed twice. The original files matched byte for byte.
3. Run `node test/t2-pilot.mjs` with the live flag unset for the direct Codex fixture. Run `node test/t2-pilot.mjs --offline-google` for the Antigravity lookup fixture. Both verify the journal again after restarting Core.
4. Set RIVYTT_CHECK_DOCKER to 1 and run `node --test --test-concurrency=1 test/u1.test.mjs test/t2.test.mjs test/t2b.test.mjs test/t15.test.mjs`. These cover denied paths, malformed requests, delayed answers after cancellation, budget limits, changed scope, restart and frozen test enforcement.

## Scope of evidence

28 targeted tests passed including Docker checks for Node, Python and Go. Typecheck and renderer build passed with the existing bundle-size warning. Stop, timeout and denied actions were tested programmatically. The desktop walkthrough covers successful search and review. No live subscription calls, new package installation or desktop shortcut changes. Live model adherence to the action schema and performance on unfamiliar repositories remain unmeasured.
