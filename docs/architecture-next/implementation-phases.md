# Implementation phases

**Everyday development** Follow the [R1–R5 workflow plan and progress](r1-r5.md) for local development after internal.4.

**Current checkpoint** Internal 0.11.0 includes working P04–P08 slices and P09 packaging work. Read the [installed Core acceptance results](internal-011-4.md), [live subscription pilot](subscription-pilot.md), [earlier local gates](local-011-2.md) and [prior evidence](internal-011-evidence.md) before resuming. Keep public release and P10–P13 gated. The baseline table below is historical.

Read [contracts C1–C7](target-architecture.md), [feature IDs](research-and-feature-matrix.md) and [benchmark protocol](release-and-benchmarks.md) once. Every phase ends in an installed build a person can use. P01–09 lead to the first public release. P10–13 are optional increments, not prerequisites for launch.

## Reconciled baseline and execution order

Audit baseline is Rivytt 0.10.2 at commit `2e05fb0`. This update compares current source and tests with the installed-Orchestrator [research index](orchestrator-core-spec/00-overview-and-index.md) and [gap mapping](orchestrator-core-spec/07-rivytt-mapping-and-gaps.md). Research observations describe one inspected build. Its counts, timeouts and dependencies are reference choices requiring Rivytt-specific validation.

Existing means source and targeted test coverage were inspected. Historical demo evidence proves the recorded build only. This planning pass ran no product tests, packaged demos or live provider calls. The preceding source verification recorded 98 passing tests, 3 opt-in skips, successful typecheck and UI build. Its standalone native preload smoke stalled, leaving that installed-build check open.

| Phase | Existing work to preserve | Remaining outcome |
|---|---|---|
| P01 | Safe Markdown, copy, pagination, keyboard compose, acknowledgement timing, themes and reduced motion. Historical passing demos in `.desktop/p01-final/result.json` and `.desktop/p01-installed/result.json`. Early IPC buffering landed in `2e05fb0`. | Close native preload proof and add bounded local error/lifecycle diagnostics. |
| P02 | Qualified Codex app-server host, warm discussion threads, model/effort catalog, identity checks, cancellation fencing, buffered Google path. `test/p02.test.mjs`, `test/account-state.test.mjs`. | Close account-switch and option-race evidence, then typed command boundary and robust transcript reconnect. |
| P03 | Metadata index, range suggestions, recipient/hash-bound grants, citations, revocation, bounded history, legacy fallback. `test/p03.test.mjs`, `desktop/context*.{mjs,cjs}`, `ContextSelection.tsx`. | Revalidate current UI and selection quality. Keep the implemented context boundary. |
| P04 | Restricted Node checks, environment filtering, output limits and process cancellation. `test/ops.test.ts`, `test/cli.test.ts`, `src/git/check-runner.ts`. | Add qualified environment enforcement and user-facing check workflow for broader tools. |
| P05 | Private Git worktrees, fresh-candidate quality/review gates, folder apply/restore, stale-state fingerprints, manual Git. `test/{git,quality,source-control}.test.*`. | Agent-directed bounded search/edit/check/repair loop and scalable review. |
| P06 | Offline HTML/CSS/JS starter, independent checks, private generation, apply/restore and preview. `desktop/bootstrap.mjs`, `test/bootstrap.test.mjs`. | Versioned dependency-based frontend and HTTP templates with interaction-driven repair. |
| P07 | SQLite scheduler leases, transactional journal/events, cancellation/reconciliation, archives and recovery tests. `test/{scheduler,ops}.test.ts`. | Supervise the complete interactive session/tool lifecycle independently of windows. |
| P08 | DAG scheduling, resource locks, dependency fan-in, capacity blocking, Ollama routing, basic task board. | Queue/fork/delegation UX with parent authority, coherent attention and integrated verification. |
| P09 | Windows build/install tooling, account onboarding and historical native audits. | Current signed release, reproducible compatibility evidence and independent user trials. |
| P10 | Manual commit, branch, push/pull controls and stale-token checks. | Issue/PR/CI connector with remote effect reconciliation. |
| P11 | Existing provider/worker contracts and localhost API. | Versioned extension API and one independently revocable adapter. |
| P12 | Durable task scheduler and CLI scheduling support. | Calendar recurrence, missed-run policy and desktop schedule controls. |
| P13 | Local control and recovery primitives only. | Optional paired remote-runner pilot after explicit transport review. |

Historical P02 live records include qualified Codex cold/warm/interrupt and a later Google-only buffered/interrupt demo (`.desktop/p02/{live-demo,google-demo}.json`). The earlier combined run contains a Google permission failure. Keep both records and use the later result only for its tested adapter/version. Historical P03 delivery is 0.8.0. Latest local 10k-file discovery recorded 944 ms against a 1,000 ms target, one sample rather than a percentile guarantee.

**Next work order**

1. P01 residual diagnostics and native replay are complete in 0.10.3. Preserve the [completion evidence](p01-completion.md) and existing presentation/timing checks.
2. P02 residual races and the first versioned command family are complete in 0.10.4. Preserve the [completion evidence](p02-completion.md), qualified host and Google fallback.
3. P03 residual context schemas, selection evaluation, approval/revoke ordering and installed demos are complete in 0.10.5. See the [completion evidence](p03-completion.md). Proceed to P04.
4. Implement P04–P09 as the remaining product path. Carry forward reusable Git, scheduler, starter and delivery code.
5. Keep P10–P13 optional. Recurrence can use proven scheduler primitives without requiring unrelated extension features.

Each card below retains the original end-to-end target. Its **Current delta** defines new implementation scope. Implemented features receive regression checks when touched. Missing evidence alone calls for verification before replacement code.

Research placement is explicit. Early event handoff and diagnostics belong to P01. Provider races belong to P02. Schema generation begins at the P02/P03 command boundary. File fingerprints extend existing checks in P04/P05. Batched review and preview grants belong to P05/P06. Durable replay, migrations and supervisor lifecycle belong to P07. Queue/attention projections belong to P08. Packaging and release hardening belong to P09. Browser extensions, arbitrary native browser helpers, cloud relay and telemetry are outside the first-release scope.

## Shared definition of done for every phase

- Enter with prerequisite demos green. Scope is limited to the named features. Preserve existing accounts, history, approved plans, starter, Git, folders, local-only routing, scheduler evidence and recovery. Test upgrades on copies. No real private projects.
- Deliver each demo below with a reproducible safe fixture. Attach build and fixture hashes, before/after capture, automated results, timing trace, failure evidence and rollback result. Mocks establish protocol behavior only. Provider claims require separately authorized real-login evidence.
- Run typecheck, affected suites and packaged Windows smoke tests. Compare cold and warm paths using B1–B5 below as applicable. No new data loss, unapproved effects, duplicate operations, secret exposure or unexplained regression beyond frozen budgets. Review keyboard focus, narrow width and both themes for each changed screen.
- Each phase uses an independently reversible switch. Unless overridden, data changes are additive, old readers retain their original store, rollback disables the new path after draining and preserves new evidence read-only. Never revert owner files automatically. Stop at the first failed safety gate.
- Size S/M/L is relative engineering effort. Risk reflects uncertainty. Usage estimates reflect live model dependency, not token counts. Handoffs name existing entry files relative to repository root. New responsibilities belong to the listed contract owners.

## P01 · Read a reply immediately

**Completion** Residual work shipped in 0.10.3. Native replay, diagnostics, original presentation demo, rapid toggles and rollback passed. See [P01 completion record](p01-completion.md) for evidence, timing and the recovered suite timeout. Next implementation work is P02 residual scope.

**Entry** Reconciled 0.10.2 baseline. **F01 F26 F25.** Remove visible friction and measure the existing path before changing providers. M / low risk / offline.

**Current delta** Presentation is implemented. Add rate-limited local renderer error capture and redacted lifecycle records using existing timing IDs. Validate bounded preload replay through the real sandbox. Keep diagnostics local and bounded.

**Residual demo and gate** Reload with an update queued before subscription, confirm one fresh transcript, then induce a fixture renderer error and inspect redacted diagnostics. Assert duplicate coalescing, bounded queues/logs, unsubscribe/remount, absent credentials and responsive recovery. Re-run copy, both themes, reduced motion and rapid pane toggles on the current packaged build. Record unresolved native failures explicitly.

**Demo** Open saved portfolio discussion. Scroll through headings, lists, links and code. Copy a block, narrow the window, press Ctrl+K and send a fixture question. See immediate local acknowledgement, then real waiting state. No simulated typing.

**Gate** Old messages render without rewriting raw content. Test malformed Markdown, partial fences, inert HTML, hostile URLs, remote images, 1,000 messages and keyboard selection. No automatic network load or focus jumps. Record B1 and B2 baseline by stage. Check responsive sidebar and reduced motion.

**Handoff** Shell, desktop/ui/src/{main.tsx,theme.css}, desktop/main.cjs, desktop/operation.mjs. Add C2 timestamps and safe message view. Preserve plain-text copy. Roll back to escaped text. Excludes provider streaming.

## P02 · Know who is working and stop a turn

**Completion** Residual work shipped in 0.10.4. Versioned command validation, account/option races, single-send admission, exact-profile consent, Stop and Google-only packaged demos passed. See [P02 completion record](p02-completion.md). Next implementation work is P03 residual scope.

**Entry** P01. **F02 F03 F04 F30.** Separate provider latency from display and identity checks. L / high protocol risk / limited live probes.

**Current delta** Preserve `src/planner/session-host.ts` and its version allowlist. Verify the existing send lock, cancellation and stale capability-response guards before adding any missing behavior. Add one versioned command schema for send/interrupt/capabilities, deriving types and runtime validation together. Expand command families only after conformance. Keep session reconnect work in P07 with C2.

**Residual demo and gate** Rapidly send twice, switch accounts while options load, stop during identity validation and reopen. Show one accepted turn, correct account/options, discarded late output and truthful continuity. Replay unknown CLI, expired login, malformed frames and output flood. Retire the active host before rebinding identity. Choose stop timeout from measured shutdown bounds rather than copying a fixed 10-second latch. Fresh provider probes are required only for changed provider/version claims, through official subscription login with no API key.

**Demo** Connect ChatGPT, send two related questions, interrupt the second, reopen the thread. Repeat with Google alone. See account, supported model options, actual live or buffered state, and whether context resumed or was reconstructed.

**Gate** First deliver a truthful status and Stop path on both existing adapters. Then enable warm reuse per passing version. Replay a delta fixture and show text before completion. Reject wrong identities, stale streams, disabled effort, missing CLI and expired auth. Stop fences late output. Test B2 cold/warm, disconnect and flood. Require actual provider trace for any live badge.

**Handoff** Host + Core, desktop/{main.cjs,preload.cjs,workspace.cjs}, desktop/ui/src/AccountPicker.tsx, src/{planner/provider.ts,codex-profile.ts,antigravity.ts}. C1–C3. Add optional session binding sidecar. Discard incompatible bindings, retain transcripts and old restricted CLI route. No autonomous tools.

## P03 · See exactly what will be shared

**Completion** Residual work shipped in 0.10.5. Context command schemas, six selection fixtures, 20-sample discovery measurements and all eight installed context-demo phases passed. See [P03 completion record](p03-completion.md), including the approval/revoke race fix and measurement limits. Next implementation work is P04.

**Entry** P02. **F06 F07 F09.** Establish scope before granting writes. M / medium risk / offline ranking.

**Current delta** Preserve `desktop/context.mjs`, `context-history.cjs`, grants and citations. Extend shared schema coverage for context commands. Measure suggestion usefulness on a small published fixture set and improve only demonstrated misses. Keep manual exclusions and explicit recipient approval authoritative.

**Residual demo and gate** Repeat the range-selection demo on the current UI, including account swap, stale external edit, revoked active turn and whole-file fallback. Record suggestion coverage and omissions. Repeat B3 on the reference machine with sample count and p50/p95. The existing single passing 10k-file sample does not close the release performance gate.

**Demo** Open a sample repository with a large source file, tests and a dummy secret. Ask where validation happens. Inspect suggested ranges, remove one, approve and open an answer citation. Edit the source externally and retry.

**Gate** No body leaves before consent. Secret and excluded files absent from captured requests. Stale hashes invalidate selection. Citations resolve to approved ranges. Budget summary shows omissions and recipient. Test symlink and case tricks, long history, 10k-file B3 discovery, revoke and manual selection.

**Handoff** Context + Policy, desktop/{project.mjs,workspace.cjs,conversations.cjs}, src/planner/{context,repository,draft}.ts. C4 and C5 grants. Add manifest revisions, invalidate obsolete ones. Roll back to explicit legacy scope without expanding old limits. No cross-project memory.

## P04 · Run a check safely and inspect its output

**Entry** P03 and reviewed isolation profile. **F10 F11.** Prove tools independently before agent control. L / high environment risk / offline.

**Current delta** Extend the existing process/check runner with an inspected isolation profile, runtime diagnostics and structured tool receipts. Generate schemas for the exposed command family. Existing restricted checks remain a supported capability. An interactive PTY is a separate optional capability requiring its own enforcement and replay proof.

**Residual demo and gate** Present allowed paths, network policy and executable before approval. Attempt forbidden effects from real subprocesses in each advertised environment. Verify the actual enforcement boundary, descendant cleanup and output caps. A mock denial or Node permission check alone cannot qualify arbitrary native executables.

**Demo** Open a trusted sample, choose Run check, inspect proposed rights and approve. See private terminal output and changed files. Cancel a long check. Disable the runtime and see restricted mode with setup guidance.

**Gate** Start with environment diagnostics, then run a real constrained check. Automated canaries attempt host read/write, network, child escape and output flood. All forbidden actions fail, all owned descendants stop, logs stay capped, owner hashes unchanged. Verify B4 and B5. Missing enforcement blocks execution.

**Handoff** Runner + Policy, src/{process,security}.ts, src/git/check-runner.ts, desktop/operation.mjs. C5 receipts stored with environment digest. Roll back by draining and removing only owned scratch resources. Existing trusted starter remains. No unrestricted host terminal.

## P05 · Fix a bug through a failing test

**Entry** P04. **F12 F13 F16 F17.** First complete development loop on existing projects. L / high agent risk / bounded real tasks.

**Current delta** Reuse existing worktrees, review gates, folder restore journals and manual Source Control. Add bounded agent actions, repair termination/budgets and effect receipts. Extend existing status tokens and file hashes to every new edit path. Load large diffs lazily in measured bounded batches.

**Residual demo and gate** Show failing test, first patch, failed boundary case, repaired candidate and fresh passing checks in one timeline. External edit after preview must block apply. Large fixture review must stay responsive and reveal truncation. Preserve current commit/branch/push behavior against a local bare remote.

**Demo** Open a JS repository with broken date validation. Request a fix, watch search, patch, failed boundary case, repair and fresh checks. Inspect diff, reject once, then approve a verified candidate. Repeat in a plain folder and restore. Use Source Control to commit on a disposable branch.

**Gate** First demonstrate a private patch and check, then failure-driven repair, then delivery. Force first patch wrong in replay. Require distinct candidate hashes, protected checks unchanged, independent passing evidence and zero owner writes before approval. Block stale base, forged report, unsupported operation and repeated failure. Exercise B4, budget stop and manual Git regression against a local bare remote. Real tasks must solve held-out behavior.

**Handoff** Core + Delivery, src/scheduler/{executor,journal}.ts, src/git/{candidate,quality,integrate}.ts, desktop/{folder,source-control}.mjs. C1–C6, new run kind with separate effect receipts. Disable new claims on rollback, preserve restore journal. Legacy plans retain original executor. No package installs.

## P06 · Build and use a new app

**Entry** P05. **F14 F15.** Reuse the repair loop for new projects. L / high dependency risk / bounded generations.

**Current delta** Preserve the working offline starter. Add pinned Vite/TypeScript and Node HTTP templates separately, using P05 repair. Bind preview access to approved project/server grants with navigation checks and cleanup. Use overlays or embedded native views only when the preview workflow requires them.

**Residual demo and gate** Build a task list, interact, reload persistence, trigger a failing interaction and observe repair. Repeat HTTP health/request checks. Prove grant expiry, denied navigation, port conflict, server crash and cancellation cleanup. Re-run original empty-folder apply/restore without dependencies.

**Demo** Select an empty folder, request a Vite TypeScript task list with persistence. Approve the template, watch build, add a task in Preview and reload. Trigger a failed interaction check, observe repair and apply. Separately create a Node JSON endpoint and inspect its response.

**Gate** Ship browser template first, then HTTP template under separate support flags. Offline locked cache works. Corrupt dependency, rejected fetch, port collision, server crash and hostile preview navigation each recover or block safely. Assert no orphan server, no owner files before apply, exact restore and B4 cold/warm build traces. Recheck original offline starter.

**Handoff** Runner + Delivery, desktop/{bootstrap,operation,folder}.mjs, desktop/main.cjs, test/bootstrap.test.mjs. C5–C6 template version, lock digest and port lease. Roll back affected template independently. No arbitrary framework promise.

## P07 · Recover interrupted work

**Entry** P06. **F18 F19.** Prove recovery before increasing concurrency. L / high integrity risk / mostly replay.

**Current delta** Reuse scheduler SQLite, leases, journal cursor and archive verification. Introduce one supervised Node Core incrementally. Move session/tool state behind it using checksummed additive migrations. Add conversation replay cursor plus a consistency token that rejects a changed transcript prefix and forces resync. Route durable change notifications to the desktop, retaining polling only for degraded recovery. Scheduler SSE already exists in `src/dashboard/server.ts`.

**Residual demo and gate** Close/reopen the window during work, reconnect after missed/duplicate events and verify one consistent transcript. Kill Core during dispatch and delivery, inspect uncertainty and recover without duplicate effects. Show whether work continues on window close. Test bounded restart/backoff and terminal crash-loop state. Compare idle calls before/after event delivery and verify upgrade/rollback of copied historical stores.

**Demo** Start a repair. Close the window and reconnect. Kill the fixture worker mid-edit, reopen Recovery, inspect last checkpoint and resume. Export a backup and restore to a different location.

**Gate** Automate crash injection before and after intent, dispatch, receipt, publication and pointer flip. Match replay projection hashes. No duplicate effects or false success. Ambiguous delivery offers inspection only. Reject corrupt archives. Test stale leases, disk full, cancellation race and B5 recovery. Verify 0.6 history and old archives remain readable.

**Handoff** Core, desktop/{main.cjs,runtime.mjs,store.cjs,conversations.cjs}, src/scheduler/{schema,journal}.ts, src/ops/archive.ts. C1–C2 generation migration and C5 reconciliation. Roll back via verified previous generation after exporting differences. No cross-machine identity transfer.

## P08 · Delegate without losing control

**Entry** P07. **F05 F20 F21 F22 F23 F37.** Make two workers optional after single-worker recovery works. L / medium-high risk / highest live usage.

**Current delta** Reuse scheduler fairness, locks, capacity handling and DAG view. Add queue edit/reorder/cancel, checkpoint forks and optional child delegation through existing policies. Derive board/sidebar/tray attention from one canonical state. A completed reply must stay distinct from verified delivery. Suppress redundant alerts for the session being watched.

**Residual demo and gate** First demonstrate queue/fork with one account, then optional two-worker split. Show Needs you on quota/review, preserve serial fallback and test conflicting edits. Child scope must stay within parent grants. Require fresh integrated checks and explicit recipient approval for every cross-account handoff.

**Demo** Request a UI label and independent parser fix. Choose Split, inspect both recipients, approve scopes and watch two tasks. Queue a clarification, fork a checkpoint for review, exhaust one fixture quota and open Needs you. Resume explicitly and review integrated tests.

**Gate** First queue and fork on one account, then two authorized slots. Test dependency ordering, fair service, budget exhaustion, no covert provider switch, overlapping writes, stale review, one-worker serial fallback and zero cloud in local-only mode. Compare B3–B5 serial and parallel. Freeze integrated candidate and run fresh checks. In-flight steering stays disabled without proof. Cloud handoffs require explicit recipient approval.

**Handoff** Core + Shell, src/scheduler/{plan,work,journal}.ts, src/ollama/worker.ts, desktop/ui/src/DependencyMap.tsx and desktop/ui/src/run-state.ts. C1–C6 add parent and branch links plus caps. Drain children before reverting to serial. No unrestricted agent messaging.

## P09 · Install and complete a first task unaided

**Entry** P08 and release rights review. **F24 F25 F26 F38.** First public release candidate. M / high distribution uncertainty / real user trials.

**Current delta** Reuse packaging and onboarding. Audit shipped Electron fuses, installed source hashes, dependency notices and ASAR contents. Add release checks for debug/build leftovers and redacted diagnostic exports. Inspect suspect markers without treating a string match as proof of a leaked credential. Resolve conflicting license claims in research from actual distribution notices before adaptation or release.

**Residual demo and gate** A new user installs, connects one provider, completes a supported task and recovers an interruption using UI alone. Inspect diagnostics, signed installer verification, upgrade/rollback and uninstall retention. Freeze current compatibility and B1–B5 evidence. Historical installs and fixture tests alone do not qualify public release.

**Demo** On clean Windows install a signed build, diagnose missing prerequisites, connect one provider, complete a real app change, export redacted diagnostics, upgrade and reopen history. Uninstall while retaining data.

**Gate** Meet all [release criteria](release-and-benchmarks.md). Reject tampered package, interrupt upgrade, test rollback and inspect support bundle for planted secrets. Record B1–B5 and independent user evidence. Exercise keyboard-only, screen reader and scaling. No unattended updater.

**Handoff** Release + Shell, desktop/build.mjs, desktop/main.cjs, package.json, README.md. Version C1–C7 compatibility manifest and storage floor. Retain last signed installer and compatible data generation. Public distribution blocked on license or signing gaps.

## P10 · Bring failed CI back to the responsible task

**Entry** P09. **F28 F29.** Extend reviewed delivery to one forge. M / medium risk / replay first.

**Current delta** Build issue/PR/CI integration on the existing manual Git service. Preserve explicit push and publication approval. Remote retries require reconciliation of the original effect.

**Demo** Import a test issue. Review the branch, explicitly approve push and PR creation. Inject failing CI and a review comment. Open the linked task, repair and approve the update. Inspect merge confirmation.

**Gate** Duplicate webhook yields one inbox item. Ignore stale heads, treat comments as data, reject revoked rights and reconcile uncertain remote writes before retry. Measure B5 replay and rate-limit handling. Use disposable authorized repository for live acceptance.

**Handoff** Delivery, desktop/source-control.mjs, src/git/integrate.ts. C6–C7 remote identity sidecar. Disconnect connector without deleting remote state. Preserve manual Git. Other forges await conformance.

## P11 · Add one capability without changing Core

**Entry** P09, independent of P10. **F08 F27 F30 F31 F32 F36.** Validate extensibility with small optional packages. L / high protocol variability / fixture first.

**Current delta** Stabilize existing C1/C3/C7 boundaries and fixtures before adding packages. Demonstrate one small extension first. Process RAM/CPU diagnostics belong to P07/P09. Project notes and semantic memory require independent consent, inspection and deletion behavior.

**Demo** Add a fixture ACP harness, inspect rights, enable a project note skill and read-only result viewer. Change language using a reviewed sample locale. Revoke the extension and reopen the original conversation.

**Gate** First expose read-only API and replay kit. Then prove ACP, scoped notes and viewer through that boundary. Reject incompatible versions, unsigned untrusted execution, disallowed MCP requests and cross-project reads. Extension crash cannot stop Core. Compare B1 and B5 with package disabled. No arbitrary UI injection.

**Handoff** Host + Policy, src/{contract,workers}.ts, src/dashboard/server.ts, desktop/preload.cjs. C3 and C7 manifest registry. Disable registry and retain opaque records on rollback. SDK, TUI, additional formats and production translations require individual proof.

## P12 · Schedule a recurring project check

**Entry** P09 and proven Core/trigger contracts; P11 only for extension actions. **F33.** Automate proven scoped actions only. M / medium risk / offline.

**Current delta** Extend the durable scheduler with recurrence, timezone preview, deduplication and user controls. Entry requires P09 plus proven Core and trigger contracts. P11 is needed only if schedules invoke extensions.

**Demo** Save a daily test template, preview next run in local time, close the window, reopen history and disable schedule. Show missed run after full shutdown.

**Gate** One intent per trigger and scheduled instant. Test DST, clock drift, sleep, duplicate delivery, revoked consent, quota and disabled host. No catch-up spend by default. Measure B5 queue recovery and idle footprint.

**Handoff** Core, src/scheduler/{schema,plan,journal}.ts, desktop/runtime.mjs. C1, C2 and C7 trigger ledger. Disable triggers and retain history. No autonomous publication or guarantee when supervisor is stopped.

## P13 · Evaluate a paired remote runner

**Entry** P11 plus transport and threat review. **F34 F35.** Optional research pilot only. L / high security risk / no live model needed.

**Current delta** Retain as an optional research pilot. Require separate authorization for the paired-host experiment and its exact data scope. Local release does not depend on this phase.

**Demo** Pair a disposable host, send a selected public fixture check, disconnect and reconnect, inspect evidence and revoke the host. Try reconnecting after revocation.

**Gate** Reject replayed pairing, expired grants and wrong host. Verify selected bytes only, no local credentials transferred, bounded offline queue and B5 reconnect without duplicate work. Failure keeps pilot off.

**Handoff** Runner + Policy, src/{security,process}.ts, src/dashboard/server.ts as boundary reference only. C5–C7 device generation and remote receipts. Revoke keys, reconcile pending work and return to local mode. No public listener, shared tenant or mobile release.
