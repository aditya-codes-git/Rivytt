# Rivytt internal.6 verification

Unsigned Windows candidate, renderer commit 1628062. Installed beside previous versions without changing shortcuts. Manifest SHA-256 `4530039E33600BC3A12E3A40C967DB7B4B84F69AA51AC9C429687918BA09883A`. Desktop fixtures used isolated app data, synthetic provider responses and real local execution. No subscription traffic or API keys. The [phase gates](r1-r5.md) still apply.

## What to try

1. **R1** — In an existing project, request a change naming the target modules. Inspect suggested writes, relative imports, checks and script names before approving. The date demo starts without a selection, rejects a wrong fix and verifies its replacement. Separate Docker cases exercise a scope question, two edits and a new file, then an existing site importing a second package. Owner files stay unchanged. Script names are hints only. Use the pinned Vite or HTTP profiles for blank apps.
2. **R2** — With label.cjs, parser.cjs, matching tests and integration.test.cjs, request “Edit label and Fix parser” in split mode. Review assignments, then inspect the combined check. The synthetic workers reject cross-disclosure. The optional reviewer receives the proposed edits after consent. Its findings cannot authorize delivery.
3. **R3** — Open Files, choose Edit private copy and compare with the original. Select a check and review changes. Start Terminal, run a command, switch to Files, return and stop. The private Docker shell has no network, a ten-minute lifetime, 1 MiB output limit and 65,536-character tail. Reattachment works within the running Core. Select an element in a private preview for local capture.
4. **R4** — Use Ctrl+P to find and pin a task. Inspect the mode suggestion before sending. The workbench fixture toggles the sidebar 100 times, checks the same interface remains mounted, reconnects to terminal output and opens the private draft.
5. **R5** — Use the recovery fixture to inspect interrupted work. A separate workload test cancels discovery, services two projects and verifies transcript resync. Project rotation applies to waiting desktop operations. Duplicate active provider work is refused.

## Evidence

- Typecheck, generated command verification and UI build passed. Vite warned about the 504.76 kB main chunk. The terminal loads separately.
- Run `test/installed-gates.ps1 -Executable <installed-exe> -Cases workbench,split,date,125,recovery,vite,http,150,200,positive` with Docker Desktop and the prepared template cache. All ten cases passed across three invocations. Vite and HTTP also passed publish and restore. No labeled lease containers remained.
- Local logs under `.desktop` include r-final-demo.log, r-scale.log and r-final-unit.log. Workbench screenshots are in date-ui-oxNKik. Split and date evidence are in date-ui-RLCGIo and date-ui-8GzpUW. Positive check ran in restricted-check-sJsdvo.
- 18 focused tests passed across conversation, r1-discovery, editor, workload and p02-commands. Workload covered 1,000 messages, 100 updates and 10,000 files. These are individual runs, with no percentile claims.
- Separate focused runs covered delegation, isolated checks, terminal lifecycle, native preview capture, Core cancellation, queue rotation and ten crash/recovery cases. Some tests overlap. Run the additional repair fixtures with RIVYTT_CHECK_DOCKER=1 and `node --test --test-name-pattern="scope question|two package repair" test/repair.test.mjs`.

## Remaining gates

- **R1** — Qualify discovery and restore on independent existing applications. Imports and test matching use bounded heuristics. General package installation, arbitrary scripts and Python remain unsupported.
- **R2** — The lead proposes two independent workers with a combined check. General dependency planning, live checkpoint steering and an independent regression-finding trial remain open.
- **R3** — Tabs compare the selected file with its original. A persistently resizable multi-file and diff layout across tasks remains open. Terminal replay does not survive a Core restart.
- **R4** — Measure alternating direct and orchestrated subscription turns under a new cap. Google remains buffered. Complete novice, keyboard and screen-reader trials. Scaling fixtures do not exercise every panel combination.
- **R5** — Run sustained mixed workloads, frozen B1–B5 samples, held-out one/two-slot comparisons, reconnect timing and destructive outage tests on a disposable host. Simulated SQLite exhaustion does not qualify a full disk. Signing and public distribution are separate.
