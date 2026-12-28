# Interview demo · Can Rivytt prove it fixed the right bug?

**Status.** This is the acceptance scenario for the [revised architecture](target-architecture.md). [Internal.16](t15-evidence.md) supports opt-in Auto intake and private proposals. The complete spoken walkthrough is a target for [T1.5 through T5a](t1-t9.md). Demonstrate only what the installed build can perform.

[Internal.21](t5-evidence.md) verified the typed expense request and empty-folder variant with a synthetic worker in source Electron. The full spoken, live multi-worker walkthrough remains unverified.

## The pitch

“I built Rivytt because I wanted to describe an outcome once and let my coding accounts divide the work. The hard part is knowing when to split a task, what each worker may see and whether the resulting software actually meets the request.”

## What you can show today

1. Open a disposable mixed-language folder. In Files, select a package, search for a file, preview it and show that it remains local. [T1 walkthrough and limits](t1-t9.md#t1-evidence--internal15).
2. Use a prepared, supported Node fixture. Show the private terminal, preview and edit refresh. Demonstrate the existing scoped button correction with consent or show the recorded [internal.14 results](internal-014-evidence.md). Label simulations and live calls separately.
3. Explain one engineering decision. A real load test stalled after cancellation because a worker still considered itself busy when the next message arrived. Show the regression in `test/p02-commands.test.mjs`, commit e00543e, then the 100-turn replay. Distinguish UI latency from provider completion.

## Target walkthrough · one request

Prepare a disposable copy of the [expense tracker](s2-evidence.md) with a minimum amount input. Seed 0.99, 1.00 and 1.01. The API currently uses a strict comparison. The UI label is ambiguous. Keep the acceptance test harness outside the writable tree. Approve the fixture project, allowed accounts, offline tools and small call budget before presenting. Disclose setup. Start from a clean base with no prewritten patch.

**Dictate once.**

> When I enter a minimum expense of one dollar, the one-dollar item disappears. Fix it in the API and the page. Make the label clear, keep the total accurate, and show me that it works. Don't change my original files.

| On screen | What the audience should learn |
|---|---|
| Editable transcript, project and Send | One request supplies the goal and constraints. |
| Baseline excludes 1.00 | Rivytt can reproduce the defect before touching code. |
| A brief plan with API and label tasks | Independent edits may overlap. The total and browser check depend on both. |
| Worker names, actual activity and a short routing reason | A single approved profile runs tasks in order. Two eligible slots can work in parallel. |
| Live private preview beside the verification report | At 1.00 only 1.00 and 1.01 remain. The total is 2.01. Clearing the filter returns all three and 3.00. |
| Original checkout unchanged, candidate diff and evidence | Every check refers to the shown candidate. No application or remote effect occurred. |

**Let the interviewer pick a different minimum.** At 1.01 the total must be 1.01. At 1.02 the list is empty and the total is zero. Run the same behavior check on that input. A changed example should need no new code generation.

**Optional second take.** During execution say “Also show how many expenses match.” A new goal revision should reuse the verified API result if its contract still holds, refresh the UI task and rerun combined checks. Show exactly which evidence was invalidated. Do not fake an interruption to fit a recording.

## Proof to save

- One short uncut capture of the in-policy path, plus a labeled replay for unreliable connectivity. State build, model routes, fixture revision and whether each worker was live. Never display private names, tokens or unrelated project paths.
- One receipt with the initial failure, original and candidate fingerprints, per-criterion outcomes, worker timing intervals, dispatch count, repair count, required user decisions and final diff. Include failed attempts. Claim parallel work only when timestamps overlap and both tasks produced independently verified outputs.
- Repeat with ChatGPT alone, Antigravity alone and both eligible. Compare identical starting state and criteria. Report the single-worker winner when coordination costs more. Run a small read-only question and verify that it creates no workers for editing.
- Negative control: revoke one grant or change a file during review. Rivytt must stop the affected action, explain the boundary and preserve unrelated private work. No unapproved reassignment.

## Second product gate · blank folder

After the repair path is reliable, open an empty folder without Git and dictate “Build an offline expense tracker with entry, totals and a minimum filter.” Auto must select a supported starter, create and run it privately, replay the same numeric examples and present the preview. No manual template selection. Repeat with an unfamiliar supported fixture and different names to detect prompt-specific shortcuts. An unsupported stack gets a precise limitation and a safe alternative before setup or spend.

## Interview questions worth preparing

| Question | Show the engineering decision |
|---|---|
| Why have an orchestrator if one model can code? | Show the decision to keep a small task on one worker and the evidence required to split a larger one. |
| What if the model says it passed? | Show the independent baseline, frozen checks, integrated tree hash and actual browser result. |
| What if a worker dies after a paid call? | Show the durable attempt receipt and uncertain state. Explain why an automatic retry could double-spend. |
| What would you improve next? | Identify the measured bottleneck or weakest unsupported workflow and propose a falsifiable experiment. |
