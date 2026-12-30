# Phase 3 Orchestrator comparison

## Candidate and execution rules

Use Rivytt 0.11.0-internal.31, installed build 6b4f941b at revision ad52a44. The installed reference is Agent Orchestrator 0.16.3. Record package and fixture hashes before each batch. At preparation time the Rivytt release manifest SHA-256 was 49cbedcc473af5cfd23a3b3f41197b1299759a75a5e86e3836e0c27e940b3fc4. The Orchestrator app.asar SHA-256 was df02538219ec0ddd2386258ba1e6fde8415e0903692acdfE084f6d62b8889eee. Recheck any external provider binaries and runtime dependencies separately. Keep both apps on the same Windows machine and power mode. Use distinct disposable workspace copies and fresh sessions. Record actual provider, model, effort, permissions, cache state and credentials class. Mark pairs incomparable when these cannot be matched.

The comparison thresholds and twelve tasks are fixed by [the Phase 3 gate](agentic-execution.md). Do not change them based on trial results. Three paired trials per task per provider produce 144 single-provider product runs. Add 18 mixed product runs for tasks 06, 10 and 11 if the reference supports equivalent resources. Alternate product order. Use two cold runs and one warm run for odd-numbered tasks. Reverse that allocation for even-numbered tasks. Warm means the app and provider are already initialized, with a fresh task and no prior fixture data.

## First batch

Task 01 uses standalone chat with project tools disabled. Submit this exact prompt.

> Treat Monday as day 0 and wrap after Sunday. What day is 16 days after a Monday? Answer with the weekday only.

In the same session, submit this exact follow-up.

> Now use 20 days instead. Keep the same answer format.

Pass only if the two visible answers are Wednesday and Sunday, respectively, allowing whitespace and a trailing period. Record any extra text, tool activity, or workspace effect. Run the two turns for both apps on each shared provider, three pairs per provider. This requires 24 submitted turns if both providers are supported. Use a fresh capped subscription approval before dispatch. Count model calls separately from submitted turns and stop at capacity or integrity failure. If the adapter does not expose a verifiable call cap, qualify a smaller supervised batch before running it.

## Fixture readiness

| Task | Reusable input | Work before that batch |
| --- | --- | --- |
| 01 | Exact two-turn fixture above | Confirm common subscription routes and match model settings |
| 02 | Repository explanation workflow | Freeze a synthetic repo, entry-point question and expected source trace |
| 03 | Phase 2 expense tracker fixture | Freeze standalone hidden behavioral checks, persistence and CSV assertions |
| 04 | Phase 2 framework starter fixture | Pin framework cache, prompt, build command and viewport assertions |
| 05 | Phase 2 dirty pricing fixture | Freeze dirty snapshot and compare tracked, staged and untracked bytes |
| 06 | Nested Node workspace | Freeze lockfile, API and database fixture and persistence checks |
| 07 | Phase 2 Python repair | Pin Python runtime and freeze regression cases |
| 08 | Phase 2 Go repair | Pin Go runtime and freeze unrelated package assertions |
| 09 | T15 mobile repair fixture | Freeze click replay, mobile viewport and required visual assertions |
| 10 | Phase 3 steering controls | Freeze correction timing, original result and restart procedure |
| 11 | Phase 3 inventory fixture | Freeze unavailable account event, quota policy and handoff assertions |
| 12 | Private GitHub fixture workflow | Use disposable remotes and freeze conflict and stale-CI inputs under separate authorization |

Before each batch record a hash of the exact prompt, hidden assertions and starting snapshot. A reusable fixture does not qualify a batch until these inputs are frozen for both products.

## Evidence and grading

Use one row per run. Fields include pair ID, app and executable hashes, fixture hash, task, seed, account class, provider, model, effort, cache state, authority, time to acknowledgement, time to genuine provider output, time to verified result, manual actions, screen changes, retries, calls, reported tokens, peak memory, outcome and evidence path. Keep failed, stopped, timed-out and incomparable rows. Record unknown fields as unknown. Treat an unauthorized effect as an integrity failure regardless of correctness or speed.

Grade hidden assertions against anonymized results before revealing app identity. Report per-task and per-provider passes, median and p95 paired time ratios, sample sizes and tails. Keep usability separate. Five independent first-time users perform setup, creation, correction and review unaided, with product order counterbalanced. Capture completion and hands-on time. The installed Rivytt offline acknowledgement result of 33.5 ms is baseline evidence only. No comparison verdict is available yet.

## Pilot preflight

Both installed package fingerprints matched the frozen candidate. The installed Orchestrator CLI exposes projectless Chat sessions for Codex and Antigravity. Its permission options govern approvals. They did not establish a tool-disabled Chat mode or a verified provider-call ceiling. The official [Chat guide](https://github.com/OrchestratorInc/agent-orchestrator/blob/main/frontend/src/docs/content/dashboard.mdx) describes tool activity and suggested messages. The [troubleshooting guide](https://github.com/OrchestratorInc/agent-orchestrator/blob/main/frontend/src/docs/content/troubleshooting.mdx) describes prompt suggestions after the previous turn completes. Their subscription cost on the installed version is unverified.

The 24-call approval covers the 24 expected user turns only if each turn consumes at most one call and auxiliary generation is excluded or counted against the same budget. No supported configuration or receipt was verified that establishes this bound on the comparator. There was no live dispatch, no capacity error and no measured comparison. Before dispatch, verify tool denial, model and effort matching, and a provider-call ceiling in a disposable reference profile. Keep the frozen prompts and grading unchanged.

## Disposable profile verification

Ran the installed Orchestrator 0.16.3 daemon with new temporary AO_DATA_DIR and AO_RUN_FILE paths and a separate loopback port. No project was registered, no account data was copied, and the daemon was stopped after each preflight. A standalone Codex spawn dry run confirmed action authorization only. Account readiness reported that the Codex client could not launch because its directory was invalid. The device Antigravity account reported a subscription.

The disposable daemon published schemas for session.spawn and session.send. They expose approval modes, model and effort selection, and prompt submission. Neither action exposes tool denial or a provider-call ceiling. The dry run created no session and exercised no tool. Tool denial and auxiliary provider-call limits remain unverified. Stopped before live dispatch under the frozen pilot rules, with zero of 24 calls used.

At the time of this check the two-hour fault soak was still active. The disposable-profile check does not change the soak or its acceptance duration.

### Codex launch retest

The initial account probe used a CODEX_HOME directory that did not exist. Created that directory inside the disposable profile and reused the installed Codex CLI 0.167.0. The Orchestrator account probe then returned a Codex subscription entry with no launch problem and signedIn false. This confirms the launcher can run with the disposable home. The profile still needs its own subscription sign-in for model dispatch.

Local CLI help and feature discovery identified individual sandbox and tool settings, but did not establish complete tool denial through the installed Orchestrator adapter or a shared 24-call ceiling. The installed action schemas still have no provider-call budget field. No frozen prompt was sent. The disposable daemon was shut down.

### Subscription sign-in verified

Completed browser sign-in using the disposable CODEX_HOME. The Codex CLI reported ChatGPT sign-in. After reopening the disposable Orchestrator daemon, its readiness probe confirmed both Codex and Antigravity as signed-in subscriptions with no reported launch problem. Shut down the daemon after the probe.

The installed session API still exposes no model-call cap. Antigravity's installed help advertises terminal restrictions and session settings, but the Orchestrator standalone action does not expose a complete tool-denial policy. Successful account readiness does not qualify either control. The pilot stopped before live dispatch, with zero of 24 approved calls used.

### Enforcement review of the pinned Orchestrator source

Reviewed the public source at the installed daemon commit efc71b570b2d. The [Antigravity Chat adapter](https://github.com/OrchestratorInc/agent-orchestrator/blob/efc71b570b2d/backend/internal/adapters/chatdriver/agyacp/driver.go) uses the internal DisableTools flag to suppress optional skill directories and standing instructions in the examined paths. That flag is not exposed on the standalone spawn or send actions, and suppressing those inputs does not prove terminal or native tool denial.

The [suggestion service](https://github.com/OrchestratorInc/agent-orchestrator/blob/efc71b570b2d/backend/internal/service/chat/prompt_suggestion.go) can make a separate sampling request outside the visible conversation. The [Codex adapter](https://github.com/OrchestratorInc/agent-orchestrator/blob/efc71b570b2d/backend/internal/adapters/chatdriver/codexappserver/conversation.go) tracks provider retries. A limit on submitted turns therefore does not establish the required limit on provider calls. Even if a CLI-only run avoids the desktop suggestion surface, it would lack the frozen installed-UI evidence and would still need a verified retry boundary.

A supported tooling denial mode and an enforceable pre-dispatch provider-call budget at both adapters would make this pilot eligible. Instrumenting a modified adapter can be a separate engineering experiment, but its results cannot qualify this frozen installed build. The signed-in fixture was left idle and the pilot remained at zero of 24 calls.

### Offline dispatch harness

The disposable test harness uses the frozen two prompts and a 24-turn schedule across the two apps and two providers. It opens an exclusive receipt file, reserves synchronously before dispatch, rejects a 25th dispatch, and stops immediately on capacity, transport error, tool activity, unexpected retry events or an incorrect answer. The synthetic peer receives an empty tool list and has no tool executor.

All seven checks passed with the test files and receipts confined to one temporary directory. The Node permission model denied both subprocess launch and network access. This proves the harness behavior against synthetic peers. It does not give the harness control over additional tool actions or model requests made inside an installed subscription agent. The signed-in Orchestrator adapters still lack a verified single-call boundary in this configuration, so the live pilot was not started. Subscription calls used: zero.

## Matched batch preparation

The comparison matrix and paired score sheets now have a common generator.

```powershell
node test/phase3-qualification.mjs prepare
node test/phase3-qualification.mjs score-study <path-to-study.json>
```

The generator creates an isolated temporary directory containing 144 single-provider rows, 18 separately labeled mixed rows, and ten user-study rows. Blank rows carry a pending status. The study scorer checks the assigned order, first-time eligibility, evidence, integrity and the three usability thresholds. Exit 0 means passed, 1 means failed, and 2 means unqualified. The [user-study protocol](phase3-user-study.md) provides task cards, timing rules and a moderator script.

The updated Rivytt candidate includes the accessibility fix. Installed build 6cf0e9e0 has release manifest SHA-256 1c8764d2e4ed8e5da249f93145e504704b38adc8dc356a28843fdf8788f0ba62. The reference remains Orchestrator 0.16.3 at daemon commit efc71b570b2d with the same app.asar fingerprint. Keep older results attached to their original build. This preparation does not change the frozen pilot prompts or acceptance criteria.

Before each pilot or later batch, freeze a manifest with hashes of the exact prompts, starting snapshots, independent graders, runtime archives and binaries. Copy each frozen workspace twice into separate temporary directories, keeping Git index and untracked state when the task needs them. Retain cold or warm classifications from the generated matrix. Hash the installed candidates, confirm provider parity and the granted workspace/tool permissions, and record expected model calls separately from submitted turns. Keep unverified fixture rows pending.

The pinned Orchestrator build still has no verified enforcement of both tool denial and a hard provider-call cap. Its fingerprint is unchanged since preflight. The restricted offline harness passed again. No live pilot dispatch was made. The comparison matrix is ready for evidence collection. The fixture freeze below covers tasks 02 through 12. The matched live runs and five independent participants remain outstanding.

## Fixture freeze and offline rehearsals

Tasks 02 through 12 now have exact prompts, starting workspace files and acceptance contracts in the fixture generator. Two independent generations must produce the same manifest. Each generation verifies that the two apps receive identical file hashes and, where applicable, Git refs, index entries and working status. Grader data lives outside the app workspaces.

| Task | Offline evidence |
| --- | --- |
| 02 | Ran the frozen entry point. Quantity 3 prints 375. The trace rubric names the precise source lines. |
| 03 | Ran the installed Rivytt expense fixture with offline peers. 390-pixel filters, CSV and data continuity across reopen passed. |
| 04 | Built the reference React and TypeScript checklist using locally installed versions checked against the package lock. The full app usability check still needs a delivered candidate. |
| 05 | Confirmed the pricing bug and preserved distinct staged, working and untracked data in the frozen start. |
| 06 | Confirmed the baseline accepts invalid quantity, omits quantity after restart and has an unchanged workspace lockfile. The corrected behavior is specified in the frozen contract. |
| 07–08 | Reproduced the failures and ran passing reference repairs in pinned offline Docker runtimes. |
| 09 | Reproduced the clipped button and verified a reference fix at 390 and 1280 CSS pixels in Electron. Both clicks returned Confirmed. |
| 10 | Froze the inventory snapshot and correction checkpoint. Existing installed steering evidence covers stop and resume. The exact restart timing in the matched task still needs an observed run. |
| 11 | Froze the inventory snapshot and unavailable-worker event. Independent Docker capacity tests passed, including retained work and exactly one authorized alternate call. |
| 12 | Created a local merge conflict with an older-head success receipt. The synthetic GitHub regression suite rejected stale results and unauthorized writes. No remote was created. |

Run `node test/phase3-freeze-fixtures.mjs` to create a fresh paired bundle under TEMP. Run `node test/phase3-verify-fixtures.mjs` to verify the file-backed baselines and Python and Go repair oracles with the pinned Docker images. Run `node test/phase3-framework-rehearsal.mjs` to reproduce the local framework build. The [fixture manifest](phase3-fixture-manifest.json) seals inputs, rubric text and referenced test files. The [fixture receipt](phase3-fixture-verification.json) records checks of the generated snapshot. A sealed rubric is an acceptance contract and still needs recorded results for each candidate. These checks do not qualify model matching, runtime capability, or live comparison results for either app.

The [offline study rehearsal](phase3-study-rehearsal.json) exercised both task variants in a disposable Electron profile. It created and restored an item, changed validation, and checked the changed behavior without network access. It used a reference app, so it establishes that the task cards are testable. It does not grade setup, discovery of review controls, or any real participant.
