# Rivytt · next architecture

Current [prompt-first routing and combined review](prompt-first.md) covers supported projects, delivery boundaries and installed evidence.

For current setup, screenshots, and supported workflows, start with the [project README](../../README.md) and [documentation index](../README.md). The baseline and plans below are historical records. Later [agentic execution work](agentic-execution.md) and desktop delivery changes supersede earlier descriptions of routine approvals and manual application.

**Say or type the outcome once. Rivytt manages the work and shows the proof.** One account is sufficient. A second worker earns its place only when a safe split improves delivery.

**Start here** for the [U1–U11 delivery plan](u1-u11.md), [goal-driven architecture](target-architecture.md), [T1–T15 implementation sequence](t1-t9.md) and [interview demo](goal-demo.md). Keep the existing safety and release gates.

**Installed baseline** is [internal.31 build abcda8a9](u1-evidence.md). U1 covers scoped Auto repair, with [desktop workspace evidence](../mockup-ui-verification.md) from the previous build. Auto is opt-in. The microphone needs a separate local model installation. End-to-end autonomous delivery remains a design target. The original 0.6.0 review below is historical.

## Foundations and prior decisions

1. [Evidence and 39 feature groups](research-and-feature-matrix.md) records current behavior, upstream mechanisms, gaps and deferrals.
2. [Architecture](target-architecture.md) defines seven contracts, lifecycle ownership and failure handling.
3. [Implementation phases](implementation-phases.md) gives the demo, acceptance gates and rollback for each slice.
4. [Release and benchmarks](release-and-benchmarks.md) sets the supported product boundary and proof required.
5. [Decisions and handoffs](decisions-and-handoffs.md) records tradeoffs, outstanding probes and how to resume efficiently.

## Everyday experience

|Step|Default surface|Details on demand|
|---|---|---|
|Connect|Separate ChatGPT and Google choices with provider logo, account label, status and one next action.|Check connection, supported methods, local models, profile management. Never require a second account.|
|Open|Recent projects, Open folder or Create project. Empty folders offer eligible templates. No Git prompt unless requested.|Branch, folder snapshot, environment readiness and unsupported dependencies.|
|Describe|One composer with Auto, microphone and Send. Show the current project and trust boundary.|Override task type, account, model or effort. Inspect recipients, scope and budget before sharing.|
|Observe|Readable streaming Markdown where supported. A compact activity line names the current action and elapsed time. Stop stays reachable.|Expand actions for command, output, changed paths, checks, worker or dependency graph. No hidden reasoning display.|
|Intervene|Needs you shows the affected task, recipient, requested action, consequence and allow or deny controls.|Edit scope, inspect evidence, queue a message, resume a checkpoint or cancel. No ambiguous approval buttons.|
|Use|Show result, check counts, changed files and Preview. Review diff before Apply. Keep commit and push separate.|Terminal, browser, test artifacts, source control, backup and restore.|

Use a thin draggable window bar, top-left navigation controls, collapsible project rail, center task and optional right inspector. Keep account management in one place. Default inspector closed until needed. One selection drives conversation, checks and diff. In narrow windows replace the inspector with a focus-trapped sheet and return focus on close. Preserve scroll when reading older messages. Use a jump-to-latest control.

Keep neutral black and charcoal surfaces, crisp light text, restrained semantic color with icons and labels, consistent type scale and spacing, monospace for code and aligned action rows. Preserve light theme. Use short opacity and position transitions without hover reflow. Disable motion on request. Support keyboard-only use, visible focus, Escape dismissal, Ctrl+K composer focus, Enter send, Shift+Enter newline and screen-reader announcements at action boundaries.

Empty state offers one next action. Loading names the actual stage. A blocked task explains who must act and why. Errors preserve drafts and show the last confirmed action. Interrupted text remains marked incomplete. Completed work separates generated, checked, reviewed and applied states. Show unknowns explicitly.

## Historical P-series delivery decision

P01–03 make conversation and sharing understandable. P04–06 deliver constrained tools, verified repairs and new apps. P07–09 add recovery, optional delegation and public distribution proof. P10–13 extend delivery, plugins, scheduling and paired execution only after demand and safety checks. The first supported release targets Windows 11 x64 and selected JS/TS workflows. No universal project or provider promise.
