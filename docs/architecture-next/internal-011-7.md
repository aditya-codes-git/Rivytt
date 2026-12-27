# Internal.7 acceptance report

Unsigned Windows candidate fcc9f44, installed alongside prior versions without changing shortcuts. Manifest SHA-256 F7B744E514C25A78FE83115420BF0F658580539473F3AD70E3B3C1A1C77AF4CD. Local environment used an i5-13450HX, 16 logical processors, 24 GiB RAM, Node 26.13.0 and Docker Desktop engine 29.9.2. See [baseline](r1-r5-evidence.md) and [phase requirements](r1-r5.md).

## What changed and how to see it

- R1. Request a change naming calendar. Discovery avoids matching an unrelated a.cjs just because the name contains a. Targeted tests covered scope refusal, a new module, a shared dependency across packages, repair budget, stale files, restore and independent checks against ccount and longest-streak. Package scripts remain informational. Automatic discovery still requires unambiguous small inputs. No general dependency installer or Python qualification.
- R2. Select Split 2–4 tasks. Enter “Edit price”, “Edit tax” and “Then edit total” on separate lines. Use matching JS modules and tests, plus integration.test.cjs. Inspect the recipient, ordering, paths and cost before approval. Slots alternate. A “then” barrier waits for all earlier proposals without sharing their contents. Checks run against one combined candidate. The test verified three assignments, two prerequisites and four passes. One login serializes work. Two distinct accounts can overlap. A deterministic reviewer spotted a removed export. It received only the edits. No model approved publication.
- R3. Edit a private copy, open a second file, choose a reference and adjust Editor width. Width and comparison preference persist per task. Buffers and reference selection remain session-local. The installed workbench exercised the three panes, terminal reconnect, private draft and 100 toggles.
- R4. Stop a response and switch tasks. A late stop reply must match the current task, turn, epoch and sequence. Three installed scaling fixtures exercised cold and warm synthetic Codex turns, buffered Google turns, stopping and duplicate submission. [Timing samples](r7-timing.json) use renderer callbacks, not physical display timestamps.
- R5. Recovery fixtures covered crash boundaries, SQLite exhaustion, capacity, fan-in, worktree conflicts, archive restore and abrupt Core loss. A forced restart preserved 80 settled receipts per project. The synthetic batch took 2,827 ms for 160 effects. Restart took 216 ms and querying both projections took 195 ms after restart. Core working set before/after one-second idle samples was 74,752,000 / 77,352,960 bytes. Fixture disk usage was 20,480 / 53,248 bytes. This excludes the Electron UI.

## Gate results

| Gate | Observed | Qualification boundary |
|---|---|---|
| B1 | 15 acknowledgement frames, max 13.2 ms. 9 interrupt confirmations, max 31.2 ms | Local synthetic samples only |
| B2 | 6 partial updates, max 18.8 ms from renderer receipt to frame. 15 final frames, max 17.6 ms | Excludes upstream buffering and IPC. [Eight live calls](subscription-pilot.md#r5-matched-rerun) passed on the unchanged broker before UI packaging |
| B3 | 10k files, 186 ms reported discovery, cancellation under 1 ms rounded. 100 updates to 1k messages in 105 ms | Local fixtures, no sustained large-repository percentile |
| B4 | 720,625 PTY characters in 3,769 ms. Tail stayed within 65,536 characters. Worst local read and status rounded up to 1 ms | Broker only. Direct tool comparisons and full renderer stress remain |
| B5 | Recovery query below one second. No residual labeled lease containers | Longer soak and disposable-host outage tests remain |

Typecheck, generated command validation, renderer build and all ten installed cases passed. Main bundle 506.35 kB triggered a Vite size warning. The 53 targeted tests comprise 9 discovery/workload, 6 delegation, 18 Core/conversation/editor/commands, 10 Git/preview/restore/scheduler and 10 Docker repair/terminal cases. Revised reviewer and idle tests passed again and count once. Logs under .desktop use r7-*.log and r-delegate.log.

For local reproduction use test/installed-gates.ps1 with cases 125,150,200,workbench,split,date,positive,recovery,vite,http. Pass the three scale directories to node test/installed-timing.mjs. Docker tests require RIVYTT_CHECK_DOCKER=1. No live rerun is part of this command.

## Open acceptance criteria

No claim of full R1–R5 qualification. Scope expansion requires fresh approval. Split dependencies order proposals only. Arbitrary dependency handoffs and active provider steering are outside this verified path. Independent human keyboard, screen-reader and novice sessions remain. Larger predeclared held-out samples, native streaming comparison, independent live review, direct tool baselines and endurance testing remain. Full-disk and Docker outage injection require a disposable host. The eight-call live budget is spent. No public distribution was attempted.
