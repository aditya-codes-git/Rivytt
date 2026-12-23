# Rivytt conversation workspace: implementation plan

Status: implemented in 0.3.0 for the existing supported Git/Node workflow. See [delivery verification](conversation-verification.md) and [user guide](conversation-workspace.md). The renderer uses custom CSS glass instead of adopting a WebGL kit; external component adoption was conditional. Performance budgets below remain targets where not explicitly measured.

## Product direction

Use the second visual concept: project and conversation navigation at left, a dominant agent conversation in the center, and a collapsible inspector for Agents, Changes, and Checks. ClassRescue supplies the visual language, not the screen layout. This replaces the earlier workbench visual direction in `usable-desktop-plan.md`; its runtime protections remain requirements.

The main interaction is describing an outcome, reviewing a proposed plan, supervising execution, and reviewing the verified result in the same conversation. Plans, dependencies, approvals, and progress appear as interactive messages. The inspector provides detail without interrupting the thread.

## Visual system and assets

- Urbanist, bundled locally, for interface text; a local monospace face for diffs only. Body 15–16 px, comfortable line height, headings 22–28 px. Avoid oversized hero copy.
- Royal blue `#1B339A`, action blue `#3560CF`, pale blue `#E6EDF8`, navy ink `#12183A`, white reading surfaces. Lavender, sky blue, peach and green distinguish secondary states, always accompanied by text/icons.
- Softly rounded panels, restrained glass chrome, pill controls, visible keyboard focus, and consistent spacing. Conversation and code surfaces stay opaque enough to read comfortably.
- Custom Rivytt mark, worker identity symbols, task-state icons, empty-state artwork, compact dependency connectors, and a shared motion specification. Build final interface symbols as vectors; use generated art only where raster imagery makes sense.
- Selective Liquid Glass tabs and small navigation controls, subject to the Electron compatibility gate. Do not put refraction behind paragraphs, diffs, or critical approval text.
- React Bits backgrounds/micro-interactions are optional candidates. No continuously animated background during execution. 21st.dev is a source of individual candidates, not a second design system.

See [asset manifest](design/asset-manifest.md) for sources, intended placement, and adoption conditions.

## Architecture decision

Current desktop screens use plain HTML/CSS/JavaScript and no React runtime. The referenced component libraries are not drop-in assets. Plan a React + TypeScript renderer with a local Vite build; add Tailwind v4 only if adopting the Liquid Glass kit as documented. Pin tested versions during implementation. Do not add Next.js or a separate production web server for this desktop UI.

Keep the existing Node scheduler, Git isolation, account profiles, verification receipts, and archive implementation. Put a typed renderer adapter around existing services. Preserve sandboxing, context isolation, disabled Node integration, strict navigation/CSP rules, and narrow native capabilities. Update file allowlists to permit only the packaged renderer assets; never broadly allow arbitrary file URLs or remote scripts.

The existing planner is a bounded proposal generator, not a full conversational orchestrator. Conversation persistence, incremental context, intent dispatch, clarification, and plan revision require explicit implementation. This is more than a theme replacement.

## Implementation phases

### P0 — Specify screens and states

Design new conversation, proposed plan, active parallel execution, blocked account, review, completed run, and recovery states. Include narrow layout, account settings, keyboard navigation, and an empty workspace. Agree the hierarchy before component implementation. Preserve the second generated concept as a visual reference, not an executable UI specification.

Gate: every common action has a visible entry point and outcome; each proposed visual control maps to a real capability or a named backend task.

### P1 — Renderer foundation and asset audition

Build tokens, typography, icons, navigation, resizable/collapsible inspector, buttons, dialogs, composer, and loading/error states. Bundle fonts and assets locally. Prototype Liquid Glass on one tab group and one button before adopting it. Check GPU-enabled Electron, software rendering, lost WebGL context, reduced motion, and keyboard behavior. Keep a CSS fallback and an effects-off preference.

Gate: the shell works without network access; all controls remain readable and operable without WebGL; assets have recorded source, revision, and redistribution terms. No runtime CDN requests.

### P2 — Durable conversations and backend adapters

Add versioned conversation/message storage with stable IDs, project/run associations, timestamps, action records and drafts. Separate assistant text from verified run facts. Reconstruct progress from journals using replay cursors and deduplicate deliveries. Link old runs into conversations without rewriting their execution evidence. Keep model context bounded using explicit summaries and relevant artifacts; never resend an unlimited transcript by default.

Gate: restart/reconnect restores the thread and active run; duplicate events produce one message; failed sends are retryable; migrations preserve existing runs and profiles.

### P3 — Agentic request and planning flow

Implement project selection, request entry, context attachments, clarification, scope suggestions, and readable plan messages. Let the assistant propose file scope and checks, but require approval before sending additional source or expanding permissions. Validate every suggested action against typed schemas and the current project/run state. Keep raw model prose unable to execute commands or approve work. Plan changes invalidate affected approvals and preserve revision history.

Gate: a normal supported task needs no JSON; unapproved paths and commands remain blocked; stale plans cannot execute. Explain unsupported checks instead of silently weakening verification. Project support initially remains the existing bounded Git/Node workflow; general framework adapters are a separate expansion.

### P4 — Live orchestration

Render expandable plans, a compact dependency view, worker assignments, account identity, live summaries, and pause/resume/cancel controls. Populate state from real journal events. Preserve a user's scroll position while reading earlier messages and provide a “New activity” affordance. Offer explicit login selection and verified routing; do not silently change accounts when quota or authentication fails. Display local-only routing clearly when selected.

Gate: two safe fixture tasks run concurrently on separate pinned accounts; aliases retain shared reservations; cancellation fences late results; reconnection loses no accepted progress. UI animation must never trigger model calls.

### P5 — Review, integration, and handoff

Build file navigation, readable diffs, independent review forms, check evidence, integration status, and exact-commit approval. Separate “checks passed,” “review approved,” and “published.” Preserve the existing private-publication meaning. Provide ZIP export, backup/restore, and links from thread messages to their evidence. A message such as “looks good” must not automatically become publication approval.

Gate: complete a fixture through plan approval, execution, independent reviews, final checks, explicit publication approval, export and restore. Assert original checkout files, index, HEAD, and refs remain unchanged.

### P6 — Polish and performance

Add deliberate micro-interactions, helpful empty states, keyboard shortcuts, accessible focus handling, and recoverable error messages. Virtualize long conversations and large diffs; batch live updates. Pause decorative animation when hidden and respect reduced motion. Render only active visual effects and dispose graphics resources when panels close.

Proposed budgets, to measure rather than assume: usable shell within 2 seconds on the development machine; ordinary interactions visible within 100 ms; 60 fps target for panel motion; no accumulating graphics contexts or material idle CPU regression. Stress-test long threads and event bursts. Provider response time is reported separately from UI responsiveness.

Gate: pass keyboard-only flows, 200% text zoom, contrast checks, narrow layouts, graphics fallback, and long-thread performance measurements. Compare implemented screenshots against the design at each major state, not just Home.

### P7 — Package and deliver

Run relevant backend regressions and installed Electron acceptance tests. Verify both Plus identities, local-only paths, source integrity, and absence of API-key configuration. Verify shortcut targets and migration from 0.2.0. Preserve a rollback installation and existing app data. Record failures, retries, asset licenses, and known limits.

Gate: the actual installed app completes the supported conversation-to-result workflow. Code signing and automatic distribution remain separate release work requiring external setup; do not claim them completed by this UI project.

## Execution efficiency

Implement one vertical slice first: request → plan → safe fixture execution → review → result. Reuse existing runtime APIs rather than build a second scheduler. Keep third-party effects behind small local wrappers. Freeze selected assets after the audition so styling does not repeatedly change during backend work. Run focused checks during development, then installed acceptance against the final build.

## Source references

- [Liquid Glass introduction](https://liquidglass.onemorethink.dev/docs): React/WebGL2 components, documented fallback and reduced-motion behavior.
- [Liquid Glass installation](https://liquidglass.onemorethink.dev/docs/installation): documented React 19/Tailwind v4 setup.
- [React Bits introduction and license](https://www.reactbits.dev/get-started/introduction): source components under MIT + Commons Clause.
- [21st.dev component catalog](https://21st.dev/community/components): inspect each selected component and its terms before copying.
- [Urbanist source and license](https://github.com/coreyhu/Urbanist): font source and OFL licensing.
