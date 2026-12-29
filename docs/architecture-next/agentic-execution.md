# Rivytt agentic execution in three phases

**Product test** — Describe a working app once. Rivytt inspects, builds, observes real behavior, corrects failures and returns a usable result in chat. A simple request should stay cheap. A difficult request should adapt to evidence.

This is a focused delivery order for [U3–U7 and U9](u1-u11.md). Keep the wider roadmap separate. The Orchestrator standalone trial demonstrated session UX only. Its internal planning and project execution were not established by that trial.

## Starting point

- [Goals](../../desktop/goals.cjs) routes requests. [Agent runtime](../../desktop/agent-runtime.mjs) and [repair](../../desktop/repair.mjs) already have a bounded read, search, propose and check cycle for repairs. General builds need the same feedback path.
- [Core journal](../../desktop/agent-steps.cjs) already reserves actions. Extend that journal, the goal ledger and the existing scheduler. Keep repository memory, provider adapters, private snapshots and grants.
- [Auto delivery](auto-delivery.md) already integrates, verifies candidate files, probes two viewports and saves eligible empty-folder starters. A page loading successfully cannot prove that its features work.
- Keep Auto as shipped for new project chats. Preserve manual controls. Existing files and Git refs stay unchanged until Apply. No implicit push, deployment, account switch, download or expansion of source access.

## Phase 1 — Make one agent adapt to results

**Ship first.** Give Auto one durable execution loop for a supported empty-folder browser build and an existing Node repair. Keep ordinary questions on the fast path.

- Convert the request into a goal, observable success criteria, allowed tools and a cumulative budget. Infer reversible defaults. Reuse an unambiguous request directly. Avoid a separate planner call.
- Core records one next action, executes it privately, validates the observation and chooses whether to continue, repair, ask or stop. Extend the existing typed operations for creating files within scope. Keep command selection in Core.
- Reuse connected sessions when supported. Otherwise send a compact checkpoint with relevant source changes and sanitized failures. Show real activity, elapsed time and Stop in chat. Never invent progress or expose private reasoning.
- Persist the goal revision, snapshot, account binding, pending action and remaining budget. Resume confirmed work after restart. Surface ambiguous effects without resending.

**Visible demo** — Ask “Fix the checkout total so discounts apply before tax.” The first candidate fails a frozen test. Chat shows the failure, correction, passing rerun and diff without another prompt. Repeat with a simple counter in an empty folder.

**Pass when**

- Direct repair uses one model call. A failing candidate changes the next action and passes the independent check twice. Preserve U1 repair caps of three calls, five checks, twelve steps and 210 seconds. No budget reset on restart.
- Both adapters pass the same fixture separately. No new approval inside granted scope. Denied paths, stale edits, repeated actions, cancellation and exhausted budgets stop safely.
- Reload during a check preserves progress. No duplicate call or write. Chat clears the prompt on acceptance and keeps the final result visible.

## Phase 2 — Build and test the actual app

**Ship second.** Generalize the loop from Phase 1 to multi-file local web apps. Reuse existing browser flows, dev sessions, pinned runtimes and private delivery.

- Choose the smallest supported stack satisfying the brief. Support static HTML and a cached framework project first. Generate a file plan from the goal instead of forcing four fixed filenames. Never silently drop a backend or persistence requirement.
- Bind independent behavioral checks to the goal before editing. Run the real app in isolation. Feed failed assertions and bounded diagnostics back into Phase 1. Recheck affected behavior, then the full acceptance list against the final revision.
- Keep a verified workspace available for follow-ups. Show Open app, concise evidence, changes and recovery in chat. Distinguish temporary preview storage from persistent app storage.

**Visible demo** — From an empty folder ask “Build an offline expense tracker with add, edit, delete, category and date filters, totals and persistent data. Make it work on mobile.” Seed a broken filter in the test fixture. Watch Rivytt discover and correct it. Then ask “Add CSV export” in the same chat.

**Pass when**

- The installed app completes the supported build without a popup after Send. Exercise add, edit, delete, invalid amounts, filters, totals, reload and reopen with synthetic data. Check actual interactions at 390 and 1100 px. Verify CSV contents and rerun prior checks after the follow-up.
- Repeat on an unrelated app with a different file structure. A blank page, broken interaction, stale preview or missing requirement prevents a success claim. Preserve concurrent user edits.
- Enforce a finite goal-wide call, check and time budget before starting. Reuse good files and cached dependencies. Report only remaining blockers when the budget runs out.

## Phase 3 — Delegate only when it helps

**Ship last.** Extend the existing graph planner, scheduler leases, account routing and verified handoffs. Keep the Phase 1 single-agent route as the baseline.

- Split separable work into owned file sets and dependencies. Route using observed capability, availability, latency, remaining budget and user pins. Never assume one provider is stronger from its name.
- Run independent tasks concurrently where authorized. Give each worker only required context. Keep one coordinator responsible for integration and final evidence. Use the same goal-wide budget across workers and retries.
- Accept queued instructions during work. Apply steering at a safe checkpoint, invalidate affected tasks and retain compatible verified work. Fail over only within approved recipients after confirming the previous attempt stopped.

**Visible demo** — Build an inventory app with independent import and dashboard work. Change a validation rule mid-run, interrupt one worker and finish with the remaining authorized account. Show one final running app in chat.

**Pass when**

- ChatGPT-only, Antigravity-only and mixed runs satisfy identical behavioral checks. Show assignment reasons, actual overlap, call counts and the final combined result. A simple task uses one worker.
- No overlapping writes, stale results, duplicate leases, cross-account context leaks or automatic quota retries. Stop fences all workers. Restart preserves completed work.
- Compare matched serial and parallel runs. Record first visible activity, first provider output, total time and calls separately. Enable parallel routing for a task class only when it improves measured completion time without reducing pass rate or exceeding budget.

## Verification and user time

Use offline fixtures during development. Run targeted regressions and one installed demo per phase. Reuse the same fixtures for final live qualification with fresh capped consent, subscription logins only and no private projects. Record live and replay evidence separately. No API key. Keep IPShakti untouched.

One short demo per phase is enough for the owner. Engineering owns setup, negative tests, recovery tests and evidence. Avoid a UI rewrite, a second scheduler, new providers or release work in this sequence.
