# Phase 3 engineering evidence

## Nested inventory fixture

Core revision c90f1cd. Run in PowerShell with the existing pinned Docker image.

```powershell
$env:RIVYTT_CHECK_DOCKER='1'
node --test test/phase3.test.mjs
```

- Six nested CommonJS modules, two fixture accounts. Each chain has three ordered modules. Independent Node checks run privately. All six checks run again alongside one integration check. The source folder remains unchanged.
- The second run took 72.6 seconds through Core. Paired adapter overlap measured 1898, 1698 and 1553 ms. Count each interval once. Fixture peers deliberately delay replies. These measurements establish concurrent dispatch only.
- A separate scheduling test holds stock counting until the importer starts. Revising validation invalidates the validator and importer while preserving four verified slots. This exercises checkpoint logic only.
- New worker slots use IDs 9 and 10. IDs 5 through 8 retain historical repair semantics. Each account stays reserved through its repair.
- Current bounds are two accounts, six selected modules, colocated Node checks and one integration check. Static discovery supports literal relative paths. Dynamic dependency discovery and competing edits to shared files remain outside this fixture.


## Installed inventory and live subscriptions

The inventory fixture parses CSV, validates quantities, imports valid rows, and renders stock totals. Each live route ran the same six unit checks and one integration check. The fixture checked that the original project files were unchanged.

| Route | Result | Requests reserved | Elapsed |
| --- | --- | ---: | ---: |
| ChatGPT only, first attempt | Five modules verified. The sixth hit the 190-second coordinator deadline. | 6 | 202.1 s |
| ChatGPT only, recovery | Rechecked the five verified modules. One new request completed the dashboard. Combined checks passed. | 1 | 89.0 s |
| Antigravity only | All six modules and combined checks passed. | 6 | 241.5 s |
| Mixed | All six modules and combined checks passed. Dependency order preserved. | 6 | 150.2 s |

Total reservation was 19 subscription calls. The recovery build scaled the deadline with graph size. The live mixed run recorded 55.979 seconds of paired adapter overlap, counting each interval once. These runs establish correctness and concurrency. The ChatGPT result includes a recovery, and provider assignments differed across routes. End-to-end latency benefit and token efficiency require matched trials.

Installed steering used an offline provider fixture. It stopped the count worker, changed the validation limit to 1,000, retained the verified parser and completed five remaining modules on one account. A separate Docker probe verified 1,000 is accepted and 1,001 is rejected. The installed UI passed 96 rapid panel toggles per theme, the keyboard toggle, reduced motion, and composer bounds at five zoom levels from 100% through 200%. Local acknowledgement p95 was 33.5 ms across 50 installed sends with an offline peer. This measures first paint after send only.

## Extensions and recovery

- The installed regression demo ran approved Node checks in Docker, independently verified a recovery copy, and inspected the draft. Revoked access remained revoked after Core restart. The fixture source remained changed until an explicit user action.
- Scheduler tests cover duplicate events, clock changes, revocation, restart and budget enforcement. Project skills can suggest source and test paths only. The built-in local MCP subprocess receives only counts and rejects other tools or arguments.
- The installed rollback test opened the same disposable task in the previous, current and previous builds. The desktop lifecycle test passed export and restore. Packaging ran the release audit. An interrupted install left only a staging directory, preserved the previous fixture, and succeeded on retry. A simulated partial ENOSPC write left the confirmed archive readable and accepted a new task after storage recovered.
- The first fault soak stopped after 110 minutes and 221 observations. It recorded 18 Core crashes and recovered all 18 Docker leases. It recorded zero duplicate effects, lost edits, orphan leases or secret leaks. This is partial evidence. A fresh two-hour run on revision ad52a44 reached a terminal failure. See the completed soak results below.

## Release status

The installed inventory, steering, schedule and rollback flows are qualified for the recorded fixtures. The Docker regression batch reported 23 passes and one worker receipt failure during runtime restart. The isolated six-module rerun passed after the engine returned. The installed schedule demo also passed again on the current build. The comparative release gate remains open. It requires separate capped approval for the paired Orchestrator suite, frozen fixtures and five independent first-time users. No comparative latency, cost or parity claim. The discovery fix passed the full soak rerun. Installed accessibility verification passed for the recorded flows. The independent first-time user study remains part of the comparative gate.

## Independent rollback controls

- Delegation rollback is per task. Stop the selected worker, preserve the unaffected checkpoint, then pin the resumed goal to one authorized account. The installed inventory demo recorded the stopped lease as interrupted and five serial requests on the pinned account. The previously verified parser was rechecked locally.
- Extension revocation is per grant. The installed regression demo revoked the Node check grant and restarted Core. The recovery draft became inaccessible while a separately granted report still ran.
- The same installed run stopped all schedules, delivered an event during the stop, and resumed. The stopped event never produced a report. A fresh event did, and the revoked regression grant remained revoked. The test used disposable workspace data and a deterministic clock.

The [comparison preparation](phase3-comparison.md) records both installed packages, the frozen standalone pilot and the fixture readiness list. It contains no live comparison results.
## Reproducible qualification checks

Run `./test/phase3-pilot-offline.ps1` from the repository root on Windows. It copies two test modules into a fresh temporary directory and runs all seven checks with filesystem permissions confined to that directory. Process launch and network denial are asserted in the restricted test process.

Run `node test/phase3-soak-status.mjs <result.json>` to validate a soak receipt independently of the supervisor process. Exit 0 means the completed full run met the verifier's thresholds. Exit 2 means qualification is pending. Exit 1 means the receipt failed verification. The verifier checks duration, Docker use, fault coverage and integrity counters, then recomputes percentiles and memory growth from raw samples for a completed run.

A repeat of the 50-send installed latency probe passed with a local acknowledgement p95 of 49.5 ms against the 200 ms threshold. The earlier result was 33.5 ms. Both runs used a synthetic provider, so these figures only cover local acknowledgement. The matched subscription comparison remains unqualified.

## Completed two-hour soak

The run lasted 7,203,420 ms and recorded 240 cycles, including 60 large-repository discovery observations. Independently recomputed the percentiles and peak Core memory growth from raw samples.

| Measure | Result | Gate |
| --- | ---: | ---: |
| Core control p95 | 22 ms | Under 100 ms |
| Large repository discovery p95 | 1,128 ms | Under 1,000 ms |
| Peak Core memory growth | 2,797,568 bytes | Under 67,108,864 bytes |

All 20 crashed leases recovered. The run recorded zero duplicate effects, lost edits, orphan leases or secret leaks. The discovery threshold failed, so the soak gate remains unmet. Raw evidence is in the local TEMP folder rivytt-t14-soak-IoScPy, in result.json. The [terminal verdict](phase3-soak-verdict.json) records the failure. Work stopped at the failed gate. The frozen Orchestrator pilot used zero subscription calls.
## Discovery fix and soak rerun

Profiling the failed Windows fixture identified metadata reads as the dominant discovery cost. The dedicated index host now reads metadata in batches of 64 and yields between batches for cancellation. Each path still receives an lstat check, and ignore, hard-link and scope checks remain in force.

Eighteen alternating scans per implementation against the same 10,000-file snapshot measured direct discovery p95 at 1,123 ms before and 658 ms after. These scans verify the improvement on the fixture. The full fault soak is the acceptance run. Seven targeted T14 tests and TypeScript checks passed.

### Full rerun passed

Revision 157233b completed a new 7,202,599 ms Docker soak with the original fixture and thresholds. The independent verifier accepted the raw receipt. The run completed 240 cycles, including 60 large-repository discovery samples.

| Measure | Rerun | Gate |
| --- | ---: | ---: |
| Core control p95 | 22 ms | Under 100 ms |
| Large repository discovery p95 | 805 ms | Under 1,000 ms |
| Peak Core memory growth | 2,510,848 bytes | Under 67,108,864 bytes |

All 20 crashed leases recovered. The run recorded zero duplicate effects, lost edits, orphan leases or secret leaks. The previous 1,128 ms result remains in the failure record. Raw rerun data is in the local TEMP folder rivytt-t14-soak-XvMxxc, in result.json. The [verified rerun verdict](phase3-soak-rerun-verdict.json) summarizes the evidence. The installed comparator's tool denial and call cap remain unqualified, and no live pilot calls were made.
## Installed accessibility qualification

Build 0.11.0-internal.31-6cf0e9e0 passed the current accessibility checks. The old smoke test expected a Try Auto button that no longer appears on a new task. Updated it to assert the default Auto mode.

The six-worker controls initially clipped the composer at 200% zoom. The worker list now scrolls inside the composer. The packaged test activated Stop by keyboard at 200%, retained one verified unit, and resumed the remaining units on one offline account. The independent Docker check passed the revised validation rule.

The installed workspace sweep covered keyboard navigation, focus and draft restoration, reduced motion, both themes, 96 rapid toggles per theme, and zoom through 200%. Axe reported zero violations across 13 workspace snapshots and eight focused paused-goal and recovery-draft snapshots. Chromium's accessibility tree exposed the expected critical controls. An additional computed contrast check covered the flat recovery text flagged by axe. Its lowest ratio was 6.22:1. These checks qualify the recorded workflows. The independent user study and live comparative suite remain open.

The [accessibility verdict](phase3-accessibility-verdict.json) includes the installed receipts. The restricted pilot test passed again, with zero live calls. The installed Orchestrator adapter's tool denial and hard 24-call cap remain unverified.