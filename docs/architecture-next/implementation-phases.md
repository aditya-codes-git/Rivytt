# Implementation phases

Read [contracts C1–C7](target-architecture.md), [feature IDs](research-and-feature-matrix.md) and [benchmark protocol](release-and-benchmarks.md) once. Every phase ends in an installed build a person can use. P01–09 lead to the first public release. P10–13 are optional increments, not prerequisites for launch.

## Shared definition of done for every phase

- Enter with prerequisite demos green. Scope is limited to the named features. Preserve 0.6 accounts, history, approved plans, starter, Git, folders, local-only routing, scheduler evidence and recovery. Test upgrades on copies. No real private projects.
- Deliver each demo below with a reproducible safe fixture. Attach build and fixture hashes, before/after capture, automated results, timing trace, failure evidence and rollback result. Mocks establish protocol behavior only. Provider claims require separately authorized real-login evidence.
- Run typecheck, affected suites and packaged Windows smoke tests. Compare cold and warm paths using B1–B5 below as applicable. No new data loss, unapproved effects, duplicate operations, secret exposure or unexplained regression beyond frozen budgets. Review keyboard focus, narrow width and both themes for each changed screen.
- Each phase uses an independently reversible switch. Unless overridden, data changes are additive, old readers retain their original store, rollback disables the new path after draining and preserves new evidence read-only. Never revert owner files automatically. Stop at the first failed safety gate.
- Size S/M/L is relative engineering effort. Risk reflects uncertainty. Usage estimates reflect live model dependency, not token counts. Handoffs name existing entry files relative to repository root. New responsibilities belong to the listed contract owners.

## P01 · Read a reply immediately

**Entry** 0.6 baseline. **F01 F26 F25.** Remove visible friction and measure the existing path before changing providers. M / low risk / offline.

**Demo** Open saved portfolio discussion. Scroll through headings, lists, links and code. Copy a block, narrow the window, press Ctrl+K and send a fixture question. See immediate local acknowledgement, then real waiting state. No simulated typing.

**Gate** Old messages render without rewriting raw content. Test malformed Markdown, partial fences, inert HTML, hostile URLs, remote images, 1,000 messages and keyboard selection. No automatic network load or focus jumps. Record B1 and B2 baseline by stage. Check responsive sidebar and reduced motion.

**Handoff** Shell, desktop/ui/src/{main.tsx,theme.css}, desktop/main.cjs, desktop/operation.mjs. Add C2 timestamps and safe message view. Preserve plain-text copy. Roll back to escaped text. Excludes provider streaming.

## P02 · Know who is working and stop a turn

**Entry** P01. **F02 F03 F04 F30.** Separate provider latency from display and identity checks. L / high protocol risk / limited live probes.

**Demo** Connect ChatGPT, send two related questions, interrupt the second, reopen the thread. Repeat with Google alone. See account, supported model options, actual live or buffered state, and whether context resumed or was reconstructed.

**Gate** First deliver a truthful status and Stop path on both existing adapters. Then enable warm reuse per passing version. Replay a delta fixture and show text before completion. Reject wrong identities, stale streams, disabled effort, missing CLI and expired auth. Stop fences late output. Test B2 cold/warm, disconnect and flood. Require actual provider trace for any live badge.

**Handoff** Host + Core, desktop/{main.cjs,preload.cjs,workspace.cjs}, desktop/ui/src/AccountPicker.tsx, src/{planner/provider.ts,codex-profile.ts,antigravity.ts}. C1–C3. Add optional session binding sidecar. Discard incompatible bindings, retain transcripts and old restricted CLI route. No autonomous tools.

## P03 · See exactly what will be shared

**Entry** P02. **F06 F07 F09.** Establish scope before granting writes. M / medium risk / offline ranking.

**Demo** Open a sample repository with a large source file, tests and a dummy secret. Ask where validation happens. Inspect suggested ranges, remove one, approve and open an answer citation. Edit the source externally and retry.

**Gate** No body leaves before consent. Secret and excluded files absent from captured requests. Stale hashes invalidate selection. Citations resolve to approved ranges. Budget summary shows omissions and recipient. Test symlink and case tricks, long history, 10k-file B3 discovery, revoke and manual selection.

**Handoff** Context + Policy, desktop/{project.mjs,workspace.cjs,conversations.cjs}, src/planner/{context,repository,draft}.ts. C4 and C5 grants. Add manifest revisions, invalidate obsolete ones. Roll back to explicit legacy scope without expanding old limits. No cross-project memory.

## P04 · Run a check safely and inspect its output

**Entry** P03 and reviewed isolation profile. **F10 F11.** Prove tools independently before agent control. L / high environment risk / offline.

**Demo** Open a trusted sample, choose Run check, inspect proposed rights and approve. See private terminal output and changed files. Cancel a long check. Disable the runtime and see restricted mode with setup guidance.

**Gate** Start with environment diagnostics, then run a real constrained check. Automated canaries attempt host read/write, network, child escape and output flood. All forbidden actions fail, all owned descendants stop, logs stay capped, owner hashes unchanged. Verify B4 and B5. Missing enforcement blocks execution.

**Handoff** Runner + Policy, src/{process,security}.ts, src/git/check-runner.ts, desktop/operation.mjs. C5 receipts stored with environment digest. Roll back by draining and removing only owned scratch resources. Existing trusted starter remains. No unrestricted host terminal.

## P05 · Fix a bug through a failing test

**Entry** P04. **F12 F13 F16 F17.** First complete development loop on existing projects. L / high agent risk / bounded real tasks.

**Demo** Open a JS repository with broken date validation. Request a fix, watch search, patch, failed boundary case, repair and fresh checks. Inspect diff, reject once, then approve a verified candidate. Repeat in a plain folder and restore. Use Source Control to commit on a disposable branch.

**Gate** First demonstrate a private patch and check, then failure-driven repair, then delivery. Force first patch wrong in replay. Require distinct candidate hashes, protected checks unchanged, independent passing evidence and zero owner writes before approval. Block stale base, forged report, unsupported operation and repeated failure. Exercise B4, budget stop and manual Git regression against a local bare remote. Real tasks must solve held-out behavior.

**Handoff** Core + Delivery, src/scheduler/{executor,journal}.ts, src/git/{candidate,quality,integrate}.ts, desktop/{folder,source-control}.mjs. C1–C6, new run kind with separate effect receipts. Disable new claims on rollback, preserve restore journal. Legacy plans retain original executor. No package installs.

## P06 · Build and use a new app

**Entry** P05. **F14 F15.** Reuse the repair loop for new projects. L / high dependency risk / bounded generations.

**Demo** Select an empty folder, request a Vite TypeScript task list with persistence. Approve the template, watch build, add a task in Preview and reload. Trigger a failed interaction check, observe repair and apply. Separately create a Node JSON endpoint and inspect its response.

**Gate** Ship browser template first, then HTTP template under separate support flags. Offline locked cache works. Corrupt dependency, rejected fetch, port collision, server crash and hostile preview navigation each recover or block safely. Assert no orphan server, no owner files before apply, exact restore and B4 cold/warm build traces. Recheck original offline starter.

**Handoff** Runner + Delivery, desktop/{bootstrap,operation,folder}.mjs, desktop/main.cjs, test/bootstrap.test.mjs. C5–C6 template version, lock digest and port lease. Roll back affected template independently. No arbitrary framework promise.

## P07 · Recover interrupted work

**Entry** P06. **F18 F19.** Prove recovery before increasing concurrency. L / high integrity risk / mostly replay.

**Demo** Start a repair. Close the window and reconnect. Kill the fixture worker mid-edit, reopen Recovery, inspect last checkpoint and resume. Export a backup and restore to a different location.

**Gate** Automate crash injection before and after intent, dispatch, receipt, publication and pointer flip. Match replay projection hashes. No duplicate effects or false success. Ambiguous delivery offers inspection only. Reject corrupt archives. Test stale leases, disk full, cancellation race and B5 recovery. Verify 0.6 history and old archives remain readable.

**Handoff** Core, desktop/{main.cjs,runtime.mjs,store.cjs,conversations.cjs}, src/scheduler/{schema,journal}.ts, src/ops/archive.ts. C1–C2 generation migration and C5 reconciliation. Roll back via verified previous generation after exporting differences. No cross-machine identity transfer.

## P08 · Delegate without losing control

**Entry** P07. **F05 F20 F21 F22 F23 F37.** Make two workers optional after single-worker recovery works. L / medium-high risk / highest live usage.

**Demo** Request a UI label and independent parser fix. Choose Split, inspect both recipients, approve scopes and watch two tasks. Queue a clarification, fork a checkpoint for review, exhaust one fixture quota and open Needs you. Resume explicitly and review integrated tests.

**Gate** First queue and fork on one account, then two authorized slots. Test dependency ordering, fair service, budget exhaustion, no covert provider switch, overlapping writes, stale review, one-worker serial fallback and zero cloud in local-only mode. Compare B3–B5 serial and parallel. Freeze integrated candidate and run fresh checks. In-flight steering stays disabled without proof. Cloud handoffs require explicit recipient approval.

**Handoff** Core + Shell, src/scheduler/{plan,work,journal}.ts, src/ollama/worker.ts, desktop/ui/src/DependencyMap.tsx and desktop/ui/src/run-state.ts. C1–C6 add parent and branch links plus caps. Drain children before reverting to serial. No unrestricted agent messaging.

## P09 · Install and complete a first task unaided

**Entry** P08 and release rights review. **F24 F25 F26 F38.** First public release candidate. M / high distribution uncertainty / real user trials.

**Demo** On clean Windows install a signed build, diagnose missing prerequisites, connect one provider, complete a real app change, export redacted diagnostics, upgrade and reopen history. Uninstall while retaining data.

**Gate** Meet all [release criteria](release-and-benchmarks.md). Reject tampered package, interrupt upgrade, test rollback and inspect support bundle for planted secrets. Record B1–B5 and independent user evidence. Exercise keyboard-only, screen reader and scaling. No unattended updater.

**Handoff** Release + Shell, desktop/build.mjs, desktop/main.cjs, package.json, README.md. Version C1–C7 compatibility manifest and storage floor. Retain last signed installer and compatible data generation. Public distribution blocked on license or signing gaps.

## P10 · Bring failed CI back to the responsible task

**Entry** P09. **F28 F29.** Extend reviewed delivery to one forge. M / medium risk / replay first.

**Demo** Import a test issue. Review the branch, explicitly approve push and PR creation. Inject failing CI and a review comment. Open the linked task, repair and approve the update. Inspect merge confirmation.

**Gate** Duplicate webhook yields one inbox item. Ignore stale heads, treat comments as data, reject revoked rights and reconcile uncertain remote writes before retry. Measure B5 replay and rate-limit handling. Use disposable authorized repository for live acceptance.

**Handoff** Delivery, desktop/source-control.mjs, src/git/integrate.ts. C6–C7 remote identity sidecar. Disconnect connector without deleting remote state. Preserve manual Git. Other forges await conformance.

## P11 · Add one capability without changing Core

**Entry** P09, independent of P10. **F08 F27 F30 F31 F32 F36.** Validate extensibility with small optional packages. L / high protocol variability / fixture first.

**Demo** Add a fixture ACP harness, inspect rights, enable a project note skill and read-only result viewer. Change language using a reviewed sample locale. Revoke the extension and reopen the original conversation.

**Gate** First expose read-only API and replay kit. Then prove ACP, scoped notes and viewer through that boundary. Reject incompatible versions, unsigned untrusted execution, disallowed MCP requests and cross-project reads. Extension crash cannot stop Core. Compare B1 and B5 with package disabled. No arbitrary UI injection.

**Handoff** Host + Policy, src/{contract,workers}.ts, src/dashboard/server.ts, desktop/preload.cjs. C3 and C7 manifest registry. Disable registry and retain opaque records on rollback. SDK, TUI, additional formats and production translations require individual proof.

## P12 · Schedule a recurring project check

**Entry** P11. **F33.** Automate proven scoped actions only. M / medium risk / offline.

**Demo** Save a daily test template, preview next run in local time, close the window, reopen history and disable schedule. Show missed run after full shutdown.

**Gate** One intent per trigger and scheduled instant. Test DST, clock drift, sleep, duplicate delivery, revoked consent, quota and disabled host. No catch-up spend by default. Measure B5 queue recovery and idle footprint.

**Handoff** Core, src/scheduler/{schema,plan,journal}.ts, desktop/runtime.mjs. C1, C2 and C7 trigger ledger. Disable triggers and retain history. No autonomous publication or guarantee when supervisor is stopped.

## P13 · Evaluate a paired remote runner

**Entry** P11 plus transport and threat review. **F34 F35.** Optional research pilot only. L / high security risk / no live model needed.

**Demo** Pair a disposable host, send a selected public fixture check, disconnect and reconnect, inspect evidence and revoke the host. Try reconnecting after revocation.

**Gate** Reject replayed pairing, expired grants and wrong host. Verify selected bytes only, no local credentials transferred, bounded offline queue and B5 reconnect without duplicate work. Failure keeps pilot off.

**Handoff** Runner + Policy, src/{security,process}.ts, src/dashboard/server.ts as boundary reference only. C5–C7 device generation and remote receipts. Revoke keys, reconcile pending work and return to local mode. No public listener, shared tenant or mobile release.
