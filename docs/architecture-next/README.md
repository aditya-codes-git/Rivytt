# Rivytt · next architecture

**Build a desktop workspace where one account can finish a real change.** A person describes the outcome, watches the agent work, interrupts when needed and reviews a tested result. Add a second worker only when the work can be split safely.

Retain Electron, React, Node, official sign-ins, local routing, scheduling, private workspaces, checks, recovery and manual Git. Introduce a local supervisor, capability-aware provider hosts, scoped tools and an inspect–edit–test–repair loop. Begin with readable replies and measured latency. The critical proof is P05, where a failing test changes what the agent does next.

This is a proposal based on static review of Rivytt 0.6.0 and pinned upstream sources. Nothing here certifies security, performance, provider entitlement or production readiness.

## Reading order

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
|Describe|One composer with Ask or Build, selected identity and a concise scope summary. Remember the choice per thread.|Model and effort only when available. Preview proposed files, exclusions, limits and duration before sharing.|
|Observe|Readable streaming Markdown where supported. A compact activity line names the current action and elapsed time. Stop stays reachable.|Expand actions for command, output, changed paths, checks, worker or dependency graph. No hidden reasoning display.|
|Intervene|Needs you shows the affected task, recipient, requested action, consequence and allow or deny controls.|Edit scope, inspect evidence, queue a message, resume a checkpoint or cancel. No ambiguous approval buttons.|
|Use|Show result, check counts, changed files and Preview. Review diff before Apply. Keep commit and push separate.|Terminal, browser, test artifacts, source control, backup and restore.|

Use a thin draggable window bar, top-left navigation controls, collapsible project rail, center task and optional right inspector. Keep account management in one place. Default inspector closed until needed. One selection drives conversation, checks and diff. In narrow windows replace the inspector with a focus-trapped sheet and return focus on close. Preserve scroll when reading older messages. Use a jump-to-latest control.

Keep neutral black and charcoal surfaces, crisp light text, restrained semantic color with icons and labels, consistent type scale and spacing, monospace for code and aligned action rows. Preserve light theme. Use short opacity and position transitions without hover reflow. Disable motion on request. Support keyboard-only use, visible focus, Escape dismissal, Ctrl+K composer focus, Enter send, Shift+Enter newline and screen-reader announcements at action boundaries.

Empty state offers one next action. Loading names the actual stage. A blocked task explains who must act and why. Errors preserve drafts and show the last confirmed action. Interrupted text remains marked incomplete. Completed work separates generated, checked, reviewed and applied states. Show unknowns explicitly.

## Delivery decision

P01–03 make conversation and sharing understandable. P04–06 deliver constrained tools, verified repairs and new apps. P07–09 add recovery, optional delegation and public distribution proof. P10–13 extend delivery, plugins, scheduling and paired execution only after demand and safety checks. The first supported release targets Windows 11 x64 and selected JS/TS workflows. No universal project or provider promise.
