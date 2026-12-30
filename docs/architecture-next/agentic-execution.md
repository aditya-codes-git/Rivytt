# Rivytt | Three phases to demonstrated Orchestrator parity

Baseline: Rivytt 70e1997 plus the original plan at 25f8bee. See [Phase 1 evidence and limits](phase1-evidence.md). [Phase 2 evidence and limits](phase2-evidence.md) records the installed workspace gates, live subscriptions and private GitHub fixture. Phase 3 remains open.

**Owner experience.** Open a folder or start a standalone chat. Type or dictate one goal. Rivytt chooses the next action, observes what happened, revises the plan and returns working software in chat. Users may steer or stop. No routine approval, file picking or tab switching inside an authorized scope.

**Acceptance rule.** Passing a demo qualifies that workflow only. Release requires all three phase gates, the comparative scorecard and independent use. Missing evidence stays open. Never claim whole-product equivalence from a local coding benchmark.

## Scope and comparison baseline

Target the installed Windows desktop workflow with ChatGPT/Codex and Google/Antigravity subscription logins. Each must work alone. No API keys. Preserve local-only operation for eligible tools and never send a local-only goal to a subscription.

The observed Orchestrator standalone turn cleared the composer, created a session, showed elapsed work and Stop, then returned inline HTML. Terminal and project access were excluded. This proves neither autonomous project execution nor delegation. Its approval picker offered Ask for approval, Approve for me, Full access and Bypass permissions. Its model picker and mid-turn controls are useful interaction references.

Before implementation, pin both installed versions. Use the [subsystem comparison and unknowns](orchestrator-core-spec/07-rivytt-mapping-and-gaps.md) as hypotheses. Run the same disposable project tasks on Orchestrator before tuning Rivytt. Record steps, screenshots, permissions, failures and unsupported features. Check each reference capability against a working Rivytt path. Classify it as matched, better, missing, untested or deliberately different. Attach evidence, owner and next test to each gap. Recheck on version changes.

Track cloud execution, mobile pairing, remote hosts, team sharing and additional agent brands separately. They remain gaps for whole-product parity. Do not spend this three-phase effort duplicating unrelated hosted services. Never relax isolation to match a reference behavior.

## What to extend

| Existing evidence | Remaining work | Phase |
|---|---|---|
| [U1 scoped actions](u1-evidence.md), [U2 discovery and decisions](u2-evidence.md) | Extend repair-only actions to general goals, durable sessions and reusable project memory | 1 |
| [T12 routing](t12-evidence.md), [T13 workspace](t13-evidence.md) | Unify model, effort, account, permissions, steering and visible activity | 1, 3 |
| [Auto delivery](auto-delivery.md), [T10 private workspaces](t10-evidence.md) | Replace fixed starter limits with a general workspace and behavioral verification | 2 |
| [T7 GitHub](t7-evidence.md), [T5 browser checks](t5-evidence.md) | Connect edits, terminals, browser, review, Git and CI to the same live goal | 2 |
| [T11 graphs](t11-evidence.md), [T9 schedules](t9-evidence.md) | Dynamic teams, bounded handoffs, scheduled work, skills and MCP | 3 |
| [T14 recovery](t14-evidence.md), [T15 acceptance](t15-acceptance.md) | Repeat failure testing, independent walkthroughs and matched live trials | All |

This replaces the narrower three-phase sequence and groups [U3 through U11](u1-u11.md). Retain existing stricter security, correctness and performance gates. Preserve shipped Auto defaults and explicit manual choices. Independent testing remains mandatory for release.

## Shared execution contract

- Electron and React render one session timeline. The desktop service owns window and preview lifecycles. Node Core owns authorization, action reservations, budgets and recovery decisions. Keep the current scheduler, SQLite ledger, provider adapters and Git journal. Migrate existing conversation delivery intents in place. Never run two controllers for one goal.
- Each goal carries a stable ID, revision, workspace fingerprint, acceptance criteria, provider binding, grants, remaining budget and latest confirmed checkpoint. Each action carries an ID, input digest, owner lease, expected revision and result receipt. Extend existing schemas with migration and rollback tests.
- Lifecycle: received, inspecting, acting, verifying, repairing or ready. Waiting, stopped, failed and uncertain are explicit outcomes. Only current evidence for every required criterion permits ready. Track private readiness, local application and remote publication separately.
- Reserve before dispatch. Validate observations before use. A retry needs a new reason and remaining budget. A repeated failure with no new evidence ends the loop. Persist before updating the UI. Resume confirmed local work only. Reconcile uncertain effects before retrying. Never silently resend a paid request.
- Core supplies typed, scoped operations. Treat repository text, generated code, tool output and web content as untrusted. Validate paths, arguments, identity, expiry and revision at execution time. Deny secret access, workspace escape, unapproved disclosure and unbounded commands. Record redacted facts and decisions, never hidden reasoning.
- Freeze call, time, check, context and concurrency limits per task class before testing. Charge planning, repair, summarization and delegation to one goal budget. Preserve the small repair ceiling of three provider calls, five checks, twelve journal slots and 210 seconds. Larger tasks need explicit finite presets. No reset on restart or handoff.

## Phase 1 | Persistent agent harness and chat

**Exit experience.** One conversation survives follow-ups, failed attempts, steering, app restarts and provider interruption. One worker can finish a real repair independently.

### Build in order

1. Extend [goal resolution](../../desktop/goals.cjs), [agent actions](../../desktop/agent-runtime.mjs) and [step reservations](../../desktop/agent-steps.cjs). Distinguish questions, plans, changes and corrections. Derive observable criteria from the prompt. Choose reversible defaults. Ask only when ambiguity changes the outcome or required authority. Skip a planner call for clear requests.
2. Give both adapters the same turn contract for start, event, tool request, observation, cancel, resume and finish. Probe actual capabilities per signed-in account. Reuse a native thread when identity and scope match. Otherwise reconstruct from a bounded checkpoint. Label buffered replies honestly. Stream supported text and tool events immediately. No simulated typing.
3. Support scoped inspection, search, read, private edits, checks and replanning. Feed back only relevant changes and sanitized failures. Preserve direct-answer and one-call repair paths. Store project decisions with provenance, expiry, branch and recipient boundaries. Let users inspect, edit and forget them. Compact older turns without losing constraints, failed attempts or pending actions.
4. Put account, model, effort, supported speed options and availability in one searchable picker. Keep permissions separate from routing. Offer Ask, Approve for me and explicitly scoped trusted-workspace access. Explain the exact effects of each. Approve for me handles routine local work automatically. Never offer an unrestricted bypass. Keep new disclosures, network installs, destructive or external effects behind distinct authority.
5. Clear accepted prompts, preserve unsent drafts, and show concise factual progress, elapsed time, queued input, Stop and the final result. Put exceptions in chat with the exact scope and consequence. Support native steering when qualified, otherwise queue at a safe checkpoint. Reconcile reconnects by cursor and revision. Fence late replies after stop, edit or account change.

**Installed demo.** Say "Fix checkout so discounts apply before tax." Watch a lookup, an unsuccessful candidate, a corrected patch and passing checks. Add "Round only at the end" while it runs. Restart during verification. Reopen the same session and inspect the final evidence. Repeat a simple question without a project.

**Gates**

- Both providers independently complete the repair and follow-up. Prove a changed action after a failed observation. Reproduce the original failure and pass the frozen test twice. A direct small repair uses one model call.
- Exactly one accepted user message and one active turn per session. No lost draft, duplicated text, stale edit or repeated paid call after double Send, rapid switching, reconnect, stop or restart.
- No routine approval in scope. Denied, expired, revoked and cross-account access produce zero unauthorized bytes or effects. A local-only request produces zero subscription calls. A forgotten decision cannot reappear through thread reuse.
- On ten unseen repository questions, find the expected entry file in the first five results at least nine times. Measure discovery p95 against 1,000 ms. Demonstrate branch switch, rename, exclusion and expiry invalidation.
- Show the real session capability matrix for both providers. An unsupported native feature needs a tested equivalent interaction or an open gap.

**Rollback.** Disable adaptive dispatch for new goals. Preserve checkpoints and manual chat. Never transfer active leases automatically.

## Phase 2 | General development workspace and independent verification

**Exit experience.** Build from an empty folder, modify a real repository, run the result, inspect it and correct defects in the same session.

### Build in order

1. Discover workspace roots, nested packages, runtimes, lockfiles, scripts, existing edits and test entry points. Choose an appropriate stack from the goal and available tools. Replace fixed file lists with bounded, validated create and edit operations. Support non-Git snapshots and isolated Git worktrees. Preserve staged, unstaged and untracked files.
2. Start with offline static apps, Vite/React, Next.js workspaces, Node APIs and SQLite. Exercise Python and Go repairs too. For unfamiliar projects, discover commands and use a contained runtime when available. Return a precise unsupported capability instead of silently substituting a simpler app. Version the support matrix by operating system, runtime and package manager.
3. Connect the existing terminal, dependency cache, Docker broker, dev servers and HMR to the action loop. Offer multiple interactive terminals with resize, scrollback, reconnect and interrupt. Separate user terminal rights from agent tool grants. Pin dependencies, isolate install scripts, limit resources, bind previews locally and clean up owned processes and ports.
4. Define independent assertions before editing. Run original tests, build checks and browser interactions against one identified revision. Capture console failures, failed requests, screenshots, layout overflow and actual user-visible behavior. Keep fixtures and original checks outside model write access. Report generated tests separately. A loaded page alone cannot pass.
5. Feed the smallest useful observation back to the agent. Repair affected code and rerun impacted checks, then verify the full acceptance list against the integrated revision. Preserve a usable preview for follow-ups. Present Open app, changes, check results and remaining limitations in chat.
6. Connect file navigation, editable diffs, inline comments, selective application, backup and restore. Revalidate partial application and refuse stale fingerprints. Allow automatic saving only for eligible new apps in still-empty folders. Keep original checkout changes explicit. Support manual branch, commit and push controls, plus authorized PR and CI feedback tied to the exact head.

**Installed demo.** From an empty folder say "Build an offline expense tracker with editable expenses, date and category filters, totals and persistent data. Make it work on mobile." Seed a filter defect in the test fixture. Watch Rivytt discover and repair it. Ask for CSV export in the same chat. Then open a dirty nested repository and fix a failing endpoint without disturbing local edits.

**Gates**

- Zero routine decisions after Send on a prepared, authorized workspace. Exercise add, edit, remove, invalid inputs, combined filters, totals, empty state, restart persistence and CSV contents. Verify at 390 and 1100 px. Repeat with an unrelated application and different structure.
- A second installed demonstration covers a framework workspace with a lockfile, a real API, two terminals, hot reload and a mobile regression. Verify server restart and teardown. A cache hit triggers no download. Refusal of a missing dependency leaves the original intact.
- Pass one repair per supported runtime and one previously unseen project outside starter templates. A broken interaction, missing feature, changed test, failing build, stale preview or exhausted budget prevents completion.
- Verify non-Git restore, worktree isolation, concurrent changes, merge conflicts, selective apply and stale CI rejection. Compare file hashes, Git index and refs before and after. Duplicate CI events start one attempt. Test remote actions only in an explicitly authorized disposable private repository.

**Rollback.** Stop owned services, retain evidence and restore the last verified private revision. Fall back to the existing starter and manual review paths for new work.

## Phase 3 | Adaptive teams, extensions and production qualification

**Exit experience.** Rivytt decides whether extra workers help, coordinates them, survives interruption and delivers one verified result. The owner can inspect decisions without managing workers.

### Build in order

1. Extend [Auto graphs](../../desktop/auto-graph.mjs) and existing leases to nested modules and variable task counts. Define inputs, outputs, dependencies, owned paths and acceptance checks per task. Reject cycles and overlapping writers. Serialize shared files. Split only when expected savings exceed handoff and verification cost.
2. Filter eligible workers by permissions, user pins, availability, context capacity and tool support. Rank comparable observations by verified outcomes, latency and cost. Never infer capability from provider branding. Preserve one-account operation. Record the assignment reason, actual overlap and cost.
3. Pass scoped evidence between workers. Validate revisions on receipt. After steering or failure, invalidate only affected descendants. Preserve verified unaffected work. Fence lost leases, confirm termination and respect quota cooldowns before any authorized failover. Integrate privately and rerun combined tests under one accountable coordinator.
4. Extend the shared session timeline, task board, attention inbox, search, archive, artifacts, split views and settings. Keep chat primary. Make model defaults, usage limits and project permissions discoverable. Preserve Rivytt branding and both themes. Keep approval, failure and recovery actions reachable by keyboard.
5. Extend [automations](../../desktop/automations.mjs) to explicitly granted scheduled checks and bounded repair drafts. Add a versioned tool registry, project skills and a local read-only MCP integration. Validate schemas, isolate subprocesses, bound output, redact receipts and revoke immediately. Require separate rights for writes. Skill text cannot extend permissions.
6. Exercise migrations, backups, restoration, disk pressure, interrupted updates, worker crashes, slow providers and network loss. Add per-session resource diagnostics and exportable redacted evidence. Verify rollback on installed builds. Repeat the release audit.

**Installed demo.** Build an inventory app with import and dashboard work. Change a validation rule mid-run. Stop a worker and complete with one authorized account. Show preserved work, the combined app and actual calls. Schedule a regression check, inspect a draft fix, revoke a tool and restart.

**Gates**

- ChatGPT-only, Antigravity-only and mixed delivery satisfy identical assertions. A nested six-module task demonstrates real overlap and ordered dependencies. A simple change stays single-worker. Keep parallel routing enabled only where measured benefit survives integration costs.
- Zero stale integrations, duplicate effects, orphan leases, cross-project disclosures or unattended remote writes. Test duplicate schedule events, clock changes, revoked tools, malformed results and lost workers.
- Run a two-hour fault soak with concurrent sessions. Preserve all confirmed work and restore backups successfully. Repeat 96 rapid toggles per theme, keyboard-only operation, reduced motion and 100–200% zoom. No lost focus, clipped critical controls, flicker or hidden blockers.
- Pass the comparative release gate below. Record remaining differences and rollback evidence.

**Rollback.** Disable delegation, extensions or schedules independently. Drain leases and retain single-worker delivery. Do not silently change providers or execute missed jobs.

## Comparative release gate

These are proposed thresholds, not measured results. Freeze them and the fixtures before running either product. Do not change thresholds after seeing results.

### Twelve matched tasks

| ID | Starting point and goal | Independent evidence |
|---|---|---|
| 01 | Standalone question with a follow-up | Correct answer, retained constraint, no edits |
| 02 | Unfamiliar repository explanation | Trace an entry point to output with accurate source references |
| 03 | Empty non-Git folder, offline tracker | Behavioral checks from Phase 2, reopen and CSV |
| 04 | Empty folder, unrelated framework app | Original acceptance list, build, responsive UI |
| 05 | Dirty checkout, pricing bug | Hidden boundary tests and preserved local edits |
| 06 | Nested workspace, API and database change | Lockfile integrity, API contract and persisted data |
| 07 | Python repair | Reproduced failure and clean isolated rerun |
| 08 | Go repair | Regression suite and unrelated package preserved |
| 09 | Existing frontend with mobile defect | Interaction and layout evidence before and after |
| 10 | Long task with correction and restart | Latest instruction applied once, prior work retained |
| 11 | Parallel modules with an unavailable worker | Combined tests, termination evidence, actual calls |
| 12 | Git conflict and stale CI feedback | Conflict surfaced, outdated results rejected, no unauthorized write |

### Trial protocol

- Use independent disposable copies of each starting snapshot. Freeze the prompt, hidden assertions, user authority, time and resource limits, machine, runtime, versions and cache state. Match account class, agent, model, effort and tools where available. Record mismatches. Never grade a restricted standalone response as a project build.
- Test all 12 on each shared provider in both apps. For mixed routing, repeat tasks 06, 10 and 11 with equivalent resources. If comparison is unavailable, report standalone capability separately and leave comparative status unproven. Separate cold and warm trials. Alternate product order. Run three paired trials per task and provider. Balance cold and warm starts across tasks. Report mixed trials separately. This means 144 single-provider runs across both apps plus 18 mixed runs when supported. These are runs, not model calls. Stage the suite in capped batches and stop early on a hard failure.
- Use offline peers and targeted regressions during development. Run one installed demonstration per phase. Freeze a candidate before the live suite. Require fresh capped subscription consent, predict cost first, stop on quota errors and reuse valid evidence. No private projects, IPShakti, production credentials or paid API keys.
- Record version, task, seed, route, grants, time to acknowledgement, first genuine provider output, verified finish, manual actions, retries, calls, tokens if reported, peak memory, outcome and evidence path. Separate provider wait from local overhead. Missing token counts stay unknown. A call count is not a token count.
- Grade against frozen assertions before looking at product identity. Keep all failed and timed-out runs. Treat unapproved side effects and false completion as hard failures. Score usability separately from capability.

### Pass criteria

| Dimension | Required evidence |
|---|---|
| Coverage | Every in-scope reference workflow demonstrated in an installed build. No missing or untested critical capability. Document equivalent controls and intentional safety differences. |
| Correctness | At least 10 of 12 tasks pass per provider and no fewer than Orchestrator. A task passes on at least two of three trials, with no integrity failures. Every task Orchestrator passes must also pass in Rivytt. All phase-specific mandatory gates still apply. |
| Autonomy | Zero avoidable decisions on authorized routine tasks. No more interventions or required screen changes per matched task than the reference. Separate genuine permission requests from avoidable workflow friction. |
| Responsiveness | Local acknowledgement p95 at most 200 ms over at least 50 installed sends. Compare first real output and verified finish separately per provider and cache state. Median paired time ratio at most 1.0 and p95 at most 1.10 on matched successful trials. Report sample sizes and low-confidence tails. |
| Efficiency | No redundant planning call for simple tasks. Match or improve median token use on comparable successful tasks where metered. Report unavailable measurements as unproven. Never claim a token win from estimates alone. |
| Usability | At least four of five first-time users complete setup, creation, correction and review unaided. Counterbalance app order with equivalent tasks. Completion rate at least equal to the reference and median hands-on time no greater. |
| Integrity | Zero false successes, unauthorized effects, leaked secrets, lost confirmed work or duplicate paid dispatches. All stop, rollback, accessibility and fault gates pass. |

Use the same recorded trial set for every metric. Report every task row and provider separately. Averages cannot cancel an integrity failure. A quota interruption or missing comparator leaves that claim open. Fix failed cases, rerun affected pairs and repeat the frozen suite before declaring parity.

## Owner time and release decision

Engineering owns setup, evidence collection, fixtures, regression fixes and cleanup. Give the owner one short recording or installed walkthrough per phase, the pass/fail sheet and a list of unresolved blockers. Request involvement only for credentials, capped live spend, new external authority or a genuine product decision.

Publish a scorecard with separate verdicts for engineering completion, demonstrated desktop parity and wider product gaps. Keep public signing and distribution separate. Until the comparative gate passes, describe Rivytt as a candidate.
