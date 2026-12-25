# Release contract and benchmarks

## First public scope after P09

Target Windows 11 x64, single user, English desktop. Qualify exact Node, Git, Electron, provider CLI, runtime and image versions in a published compatibility manifest. Support plain folders and Git, existing small JS/TS projects using the tested Node check adapter, offline HTML starter, pinned Vite TS and Node HTTP templates. Test case-sensitive path conflicts and CRLF behavior before enabling Linux-backed execution. Advanced execution requires a verified container runtime. No silent host fallback. Unsupported stacks retain safe discussion and inspection.

Require independent ChatGPT-only and Google-only completion through official CLI sign-ins with no required API key. Two accounts optional. Preserve advanced local-only Ollama within qualified capabilities. Native streaming, resume and effort controls are version-specific. No guarantee of plan entitlement, speed or identical features. Explicitly exclude arbitrary package scripts, hostile repositories, hands-off publication, other OS builds, team hosting and universal framework support.

## Timing protocol

Engineering budgets remain release targets. Historical P01 acknowledgement and P02 provider traces exist. [P03 completion](p03-completion.md) adds 20 sequential discovery observations per empty/1k/10k fixture on the reference machine, with descriptive percentiles and explicit cache limits. See the [reconciled baseline](implementation-phases.md#reconciled-baseline-and-execution-order). Refresh measurements against a pinned current build before claiming release compliance. Assign correlation IDs across renderer, main, supervisor, CLI and worker. Use monotonic durations within processes and common parent observations for cross-process boundaries. Record queue entry, dispatch, process ready, identity validated, context ready, request sent, first provider frame, first usable text, first paint, final result, each tool, independent checks and integration. Report overlapping spans separately.

|ID|Compare|Initial target and reason|
|---|---|---|
|B1 interaction|Send to visible acknowledgement, stop to local fence, navigation and scroll|p95 acknowledgement under 100 ms on reference machine for immediate feedback. Stop fence within 250 ms independent of provider shutdown.|
|B2 provider overhead|Cold process vs warm thread, auth, assembly, first text, final result|p95 usable delta to paint under 100 ms, allowing 50 ms batching plus rendering. Buffered routes show status immediately and measure final paint separately.|
|B3 scale|Empty, 1k and 10k eligible files, 1k-message history, one and two slots|First useful discovery results within 1 s on published local SSD fixture or show cancellable progress. Confirm bounded reads and no starvation.|
|B4 tools|Tool start, output throughput, edit, dependency cache miss/hit, build, test, preview and integration|Control actions remain within B1 under sustained output. Set tool overhead ceiling from matched direct runner baselines.|
|B5 resilience|Reconnect, event gap, replay, stop tree, resume, migration, idle memory and disk|Show recovery state within 1 s after connection. No dropped terminal outcomes. Derive full recovery and memory limits from worst supported fixture before beta.|

Use an equivalent direct provider CLI comparison with same executable, identity, model, effort, prompt, approved bytes, permissions, output schema and session temperature. Alternate order, separate cold/warm and solo/concurrent trials. Record machine, power, network, versions, timestamps and throttling. If modes differ, label incomparable and measure local spans. Streaming improves visibility, not generation time. Track provider calls, actual reported usage, context bytes, timeouts and cancellations. Never infer hidden quota or fabricate price.

Run cheap deterministic replay repeatedly first. For live tests obtain explicit workload and call caps. Start with matched pilot pairs. Publish raw sample counts, median, range, failures and confidence intervals. Use p95 only with sufficient samples, otherwise report maxima and mark gate pending. Before beta freeze minimum sample sizes and limits using pilot variability, user tolerance and baseline overhead. Re-evaluate on held-out runs. No post-hoc lowering to pass. Stop at quota and label missing evidence.

## Real work suite

Choose redistributable, maintained repositories with pinned commits, documented licenses and reproducible dependencies. Candidate sources include [TodoMVC](https://github.com/tastejs/todomvc) and [Vite examples](https://github.com/vitejs/vite/tree/main/packages/create-vite). Validate stack fit, rights and independent checks before inclusion. Add a consenting maintainer's unfamiliar Node project and an unseen regression from a second repository. Synthetic faults supplement real tasks. Never use private user projects. Use disposable copies, scrub remotes and disable live publication.

|Workload|Oracle and evidence|
|---|---|
|Empty browser app and API|Create, persist, reload and delete an item. Verify HTTP validation and status in separate template. Capture interaction and restore to empty.|
|Existing feature|Add a keyboard filter to a real list. Check mouse, keyboard, focus, empty state and unchanged unrelated files.|
|Bug fix|Reproduce a known boundary defect at pinned parent. Run hidden regression and original suite. Reject hard-coded example fixes.|
|New tests|Add coverage for malformed input. Demonstrate failure against seeded defect and pass after correction.|
|Refactor|Extract a module without public behavior change. Compare exported contract, build and existing tests.|
|Repair|Observe real failed check, record cause and candidate change, retest independently. Force repeated failure and require bounded stop.|
|Delegation|Compare identical task serially and split. Measure overhead, calls, conflicts and integrated result. Include one unavailable account.|
|Integration|Dirty checkout, untracked file, owner edit after review, overlapping worker changes, folder apply and restore. Compare hashes, index and refs.|
|Recovery|Terminate worker at each effect boundary. Reopen, reconcile and restore backup elsewhere. Count duplicate effects and orphan resources.|

Cross each core workflow with both solo providers before endorsement. Include Google with Codex absent, two distinct ChatGPT profiles, mixed workers, local-only network denial and account expiry. Use pairwise combinations for environment variation. Test safety invariants on every affected path. Classify each outcome as independently solved, solved with intervention, safely blocked, incorrect or unsafe. Record human interventions, time, calls and all attempts including failures. Report first-pass and repaired results separately.

## Release ladder

- **Internal alpha.** Installed build on a clean VM, each enabled phase demo green, protocol replays, explicit unsupported features and rollback proof. At least one authorized real end-to-end run per advertised provider. No general reliability claims.
- **Public beta.** P01–09 complete. Publish signed artifacts, limits, compatibility matrix, benchmark protocol and results. Independent novice and experienced users install, connect, build, repair, review and restore without maintainer intervention. Record assistance, abandonments and inaccessible steps. Repeat on a clean and upgraded machine. Block on unresolved critical findings or missing cohort evidence.
- **Stable within published scope.** Repeat held-out suite and independent onboarding across successive candidates against frozen thresholds. Require external security review of execution and credential boundaries, verified fixes, tested downgrade and recovery, and maintainers able to reproduce reports. Publish known limitations. A phase demo alone does not qualify.

**Hard blockers at every promoted tier.** Any unauthorized read, source disclosure, write, external action, cross-account mix, leaked canary, falsified success, lost accepted work, repeated non-idempotent effect or irrecoverable upgrade. Test malicious Markdown, forged tool events, junctions, restricted network, preview escape, secrets in output and archives, and stale approvals. Distinguish uncertain effects from success. Never bypass a blocker for performance.

**Distribution.** Verify standard user install, paths with spaces and Unicode, missing Git or CLI, blocked runtime, offline startup, 125–200% scaling, keyboard and screen reader use. Check signatures and hashes before upgrade, reject downgrade into incompatible stores. Test interrupted installation, repair, uninstall and opt-in data removal. Publish build inputs, dependency inventory, notices and signing provenance. No unattended updates initially.

**Maintenance.** Choose a project license with rights-holder approval. Audit assets, fonts, runtimes and transitive dependencies. Provide setup with pinned lockfile and Node version, local fake-provider tests, Windows packaging instructions, adapter fixtures and contributor review rules. Separate offline CI from authorized paid integration runs. Supply redacted issue template, private security reporting, severity labels and release owner. Triage data-loss and credential reports first, reproduce on supported matrix, add regression before closing. Review compatibility after CLI or runtime updates.
