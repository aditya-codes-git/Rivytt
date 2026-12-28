# Rivytt · One goal, verified delivery

Design revision against internal.15. [Delivery phases](t1-t9.md) distinguish shipped slices from proposed behavior. This section governs the default interaction. The ownership, C1–C7 contracts and fault rules below remain in force. [Interview scenario](goal-demo.md).

## Product contract

After connecting one account and choosing a project, a person speaks or types a goal. Within previously granted rights they can leave until a result is ready. No mandatory mode, model, worker count, file picker, task syntax or test command. Always expose Stop, progress and the destination. Manual choices become constraints. Never override an explicit “discuss only”, “no edits”, provider pin, excluded path or spend limit.

**Three outcomes.** A question returns an answer with approved evidence. A design request returns a plan without execution. A change returns a private candidate, requirement-by-requirement results and an Apply decision. A partial result names the unmet requirement and one actionable next step. Applying, committing, pushing and merging remain separate decisions.

## From speech to evidence

**Where to extend internal.15**

| Existing seam | Keep | Add |
|---|---|---|
| `desktop/ui/src/main.tsx`, `desktop/commands.schema.json`, `desktop/workspace.cjs` | Existing explicit send, account controls and request IDs | Separate goal submission before the current mandatory mode and profile checks. Resolve an authorized route before invoking any existing worker command. |
| `desktop/context.mjs`, `desktop/workspace-map.mjs`, `desktop/project.mjs` | Local index, exclusions, range hashing and snapshot eligibility | Budgeted retrieval for the selected goal with a manifest for each recipient |
| `desktop/core.mjs`, `desktop/core-operations.cjs`, `desktop/admission.cjs` | Core supervision, worker retirement and legacy serialization | Durable goal coordinator, graph validation and per-resource admission |
| `desktop/operation.mjs`, `src/planner/session-host.ts`, `src/antigravity.ts` | Official login adapters, identity checks and actual transport capabilities | Normalized tool proposals and comparable measurements without exposing credentials |
| `desktop/delegate.mjs`, `desktop/isolated-check.mjs`, `desktop/dev-runtime.mjs` | Dependency checks, private execution and watched preview | Automatic task proposals, evidence-bearing handoffs and shared candidate revisions |

```mermaid
flowchart TD
  V[Push to talk] --> L[Local transcription]
  L --> D[Editable draft]
  K[Keyboard or OS dictation] --> D
  D -->|Send once| G[Core records goal and constraints]
  G --> M[Local workspace map and capability snapshot]
  M --> I[Infer intent and acceptance criteria]
  I -->|Question or plan| A[Answer or plan only]
  I -->|Change| P[Propose tasks and checks]
  P --> R[Validate graph, permissions and budgets]
  R -->|Missing decision| N[Needs you]
  N -->|Decision recorded| R
  R -->|Ready tasks| W[One or more isolated workers]
  W --> B[Broker runs scoped tools]
  B -->|Observation| W
  B -->|Candidate| F[Verify integrated result]
  F -->|Repair within budget| P
  F -->|Blocked or exhausted| X[Partial result and checkpoint]
  F -->|Requirements met| E[Evidence and review]
  E -->|Explicit Apply| Y[Delivery with drift check]
```

### 1. Capture the request

Use the same composer for typed text, OS dictation and microphone input. Push to talk starts only after an explicit gesture. Use an app-owned, sandboxed local transcription helper with a pinned model, no network and bounded audio in memory. Show recording state, duration, cancel and editable transcript. Release the device on stop, blur, task change, error and quit. Discard audio immediately. Never store audio or partial transcripts in logs, journals or crash reports. Model download requires separate consent. If unavailable, keep typing and OS dictation usable. No silent cloud fallback or global microphone permission.

Only Send creates a goal. A canceled recording, duplicate final transcript or repeated submit cannot dispatch twice. Keep dictated code identifiers editable. If ambiguity changes scope, cost, destructive effects or the success condition, ask a focused question. Otherwise choose a reversible default and show the assumption.

### 2. Give Core ownership of the outcome

Add a goal controller inside the existing Node Core. This is a logical module, with the existing scheduler owning execution. A model may propose work. Core validates it, controls budget, issues tool grants and judges the evidence. A local fast path handles explicit commands, existing recipes and obvious questions. For ambiguous requests, one eligible subscribed worker may return a structured brief and proposed graph in one turn. Count planning against the same budget. Never require a separate paid supervisor model.

| Record | Minimum durable fields | Contract |
|---|---|---|
| Goal revision | ID, project, conversation, user intent, constraints, base fingerprint, success criteria, open decisions, grant references, budget and state | C1, C2 |
| Plan revision | Goal revision, tasks, dependencies, read/write sets, checks, allowed artifacts, expected cost class, parent revision and reason | C1, C2 |
| Assignment | Task and attempt, slot, profile identity generation, capability snapshot, decision reason, manifest and lease | C3, C4 |
| Observation | Attempt fence, tool effect ID, redacted result, artifact hash, changed inputs and remaining budget | C2, C5 |
| Outcome | Criterion, baseline, candidate, check identity, result, limitations, reviewer and delivery receipt | C6 |

Link goals to existing run IDs. A question needs no run. Store new goal transitions and dispatch intents atomically in the owning journal. Where existing desktop and scheduler journals differ, correlate using stable effect IDs and reconcile on restart. Never assume a transaction across databases. Keep private content in existing scoped stores, use references in events. Project UI state from events. Preserve older conversations without inventing grants or replaying work.

**Lifecycle.** Draft becomes accepted, then planning, running, verifying and ready for review. Read-only requests may finish after planning. Any stage may block, cancel, fail or become uncertain. Resume checks goal revision, grants, identity, input hashes, lease and remaining budget. Stop fences writes and new dispatch before teardown. An uncertain provider call is never automatically charged again. Distinguish verified, applied and published in the UI.

### 3. Decide what the system can see and do

Start with T1 metadata and approved local discovery. Infer project roots, entry points, tests, lockfiles and affected dependencies. Expand from symbols, imports and observed errors within a finite search budget. Treat source, issues, terminal output, model suggestions and web pages as untrusted data. Local discovery alone authorizes no sharing.

Offer a reusable, revocable project policy during setup. Default to review on first disclosure. A trusted-project rule names recipient identities, paths, allowed tool classes, network destinations, expiry and limits. Each turn still binds an exact C4 manifest to current hashes. Scope automatically only within that rule. Never infer permission from a broad prompt. Ask once for the smallest necessary expansion. Denial narrows the plan or produces a useful partial result. A new account, wider scope or network install cannot inherit permission. Manual exact-range selection remains available.

### 4. Select a worker for each task

1. **Eliminate ineligible routes.** Filter by explicit user constraints, bound identity, recipient grant, provider availability, required tools, verified context fit, platform, capacity and remaining budget. Unknown support cannot satisfy a mandatory capability. Distinguish a healthy CLI from a valid account. Keep ChatGPT-only and Antigravity-only paths first-class.
2. **Prefer deterministic tools** for discovery, formatting, builds, checks and Git status. Reserve model calls for decisions and generation. Prefer an existing suitable session when its context is still valid.
3. **Rank eligible routes** using task-specific verified outcomes, observed latency, queue delay, context fit, transfer cost and user preference. Start with conservative defaults and stable tie-breaking. Keep cold, warm, buffered and streaming samples separate. Sparse history yields low confidence. Never hardcode a vendor as smarter or assume remaining quota. Honor provider limits. When capacity is unknown, bound calls locally and pause on exhaustion.
4. **Explain the choice** in one line using observable facts. For example, “Existing session has the approved parser context. UI tests can run locally.” Record alternatives and rejection reasons without hidden reasoning or credentials. Re-evaluate when capacity, inputs or grants change. Never silently send prior history to another account.

### 5. Decompose only where it helps

Start with one worker. Create a second independent task only when inputs, output ownership and a merge check are identifiable and saved time justifies overhead. Serialize edits to shared contracts or lockfiles. Freeze interfaces before parallel consumers start. Reject cycles, unknown tools, unsupported runtimes, overlapping writes, unsatisfied dependencies and unbounded fan-out. Run the same graph sequentially with one account. Limit initial concurrency to two verified slots.

The current desktop admission layer serializes ordinary active operations. Retain it for legacy flows. Before claiming general parallelism, introduce scoped leases for eligible goal tasks while keeping identity swaps, destination writes and conflicting resources exclusive. Measure actual overlap, grant separation and cancellation. Do not bypass existing admission or start a competing scheduler.

Workers communicate through typed handoffs carrying task ID, base, allowed artifact references, interface changes, checks and unresolved questions. Core revalidates disclosure for every consumer, including summaries. No raw transcript broadcast. Integrate private candidates against the pinned base. Preserve completed work across replans only when its input and dependency hashes remain valid. Invalidate changed descendants. Ask for a decision if conflicting requirements cannot be resolved safely.

### 6. Run the harness and verify the goal

Each worker receives the goal slice, scoped context, available tools and limits. Accept one validated tool request, patch, clarification or completion proposal per step. Broker validates normalized paths, fingerprints, policy, resource caps and lease before execution. Return compact redacted observations. A provider lacking native tool calls may propose a typed action through the existing structured adapter. If validation fails, execute nothing. Never pass free-form model output directly to a shell.

Use one isolated workspace per conflicting writer. Within it, editor, terminal, preview and agent share a versioned view. Test the integrated tree in a fresh environment. Guard dependency retrieval separately with approved lockfiles, pinned images, no owner credentials and restricted network. Keep offline execution available. Preserve existing Docker restrictions until a replacement passes isolation tests.

**Initial demo limits** per goal: two slots, eight model dispatches total including planning and review, 32 tool effects, two repair rounds and ten minutes. These proposed defaults are adjustable downward and confer no spending permission. Persist reservations before dispatch. Count failed attempts and uncertain calls. Enforce lower user, provider and lease limits first. Detect repeated identical failures with unchanged inputs. Stop early and present evidence instead of looping.

Derive a check for each observable requirement before editing. Freeze independent tests outside worker write scope. Record baseline failures, rerun targeted checks after each repair and run integration checks on the exact candidate. A passing exit with zero tests is insufficient. Model review is advisory. Mark subjective requirements for human review. On drift, invalidate affected evidence. Show changed files, runnable preview where supported, failed attempts, elapsed time and actual usage where available. Never represent estimates as billed usage.

### 7. Keep the interaction simple

Default screen: project, composer, microphone, Auto and Send. During work show the current action, completed criteria, elapsed time, Stop and a single highest-priority blocker. Expand for assignments, routing reasons, dependency graph, terminal, diffs and receipts. No fabricated progress or simulated token streaming. A correction creates a new goal revision, fences affected work and retains unrelated verified results. If a provider cannot steer, stop safely and reconstruct from approved evidence. A manual workflow remains available throughout migration.

## Ownership

Keep one local application. Split processes where lifetime, credentials or untrusted execution require it. Names below describe logical owners, not services to deploy.

```mermaid
flowchart TD
  UI[Shell: React and Electron preload] -->|typed commands and cursor| C[Core: local supervisor]
  CLI[CLI and loopback dashboard] -->|authenticated gateway| C
  C --> J[(SQLite journals and artifacts)]
  C --> X[Context: scoped retrieval]
  C --> P[Policy: authority and approvals]
  C --> H[Host: profile-bound adapter]
  H -->|proposals and observations| C
  C -->|granted operation| R[Runner: restricted tools and preview]
  C --> D[Delivery: checks, integration and owner apply]
  D -->|fresh verification| R
```

- **Shell** owns presentation, native dialogs and window lifecycle. Main validates sender, origin and schema, exposes specific preload calls, never generic IPC or shell access. Untrusted previews have no bridge. **Release** owns packages, compatibility manifests, diagnostics and upgrade checks.
- **Core** owns commands, session lifecycle, scheduling, inbox/outbox and projections. One supervised Node process per user data root with exclusive lock and owner-only OS pipe. Start on demand. Closing a window detaches. Explicit quit offers drain or stop. Until P07, close with work requires cancellation or remaining open. No assumed always-on daemon.
- **Host** owns supported provider processes and protocol translation. **Context** owns eligible inputs. **Policy** alone issues revocable grants. **Runner** executes permitted operations in a separate environment. **Delivery** alone can change owner files or initiate approved SCM operations. Neither a host nor an extension obtains delivery authority.
- Preserve existing CLI and dashboard for legacy runs. Each run has exactly one writer. New run controls use Core or show read-only status on old surfaces. No network listener required for desktop. Keep loopback origin, host and session checks for opt-in web access.

## Domain and lifecycle

Use opaque immutable IDs plus monotonic revisions. Paths, titles and email are display values. A provider supplies access to a model. An account binds one provider identity and profile generation. A harness is the protocol/runtime driving an agent, which is a configured role plus tools and instructions. A worker is a leased execution slot running one attempt. A workspace is a private versioned checkout or snapshot. Neither worker nor agent is an account.

A project owns conversations. A conversation can branch into sessions pinned to account, harness, model settings, context policy and workspace generation. Each session orders turns. A turn records one user or delegated instruction and its output. A run for an outcome owns a versioned task DAG. One task can require many attempts and agent turns. Each operation references its originating attempt or discussion turn. Approvals bind one intended effect. Child sessions inherit a subset of authority, never credentials.

|Record and owner|Allowed progression and invariants|
|---|---|
|Session · Core|New, connecting, ready, active, idle, suspended or closed. Disconnect suspends. Rebind only matching identity and generation. Changing account creates a new session with user-approved context.|
|Turn · Core|Queued, sent, streaming or waiting, complete. Interrupting leads to interrupted or uncertain. Errors end failed. Terminal output is immutable. One active turn per thread.|
|Run · Core|Draft, authorized, running, waiting for review, delivered or rejected. Pause stops new claims. Blocked resumes only after reconciliation. Cancel fences pending effects.|
|Task · scheduler|Preserve R5 pending, leased, running, reported, passed. Retry_wait returns to pending. Failure, blocked, cancelled or skipped propagate through dependencies. A passed task cannot authorize delivery.|
|Attempt · scheduler|Leased, running, reported, finished. Expiry fences the lease generation. Unconfirmed processes enter quarantine and hold the resource. Retry creates a fresh ID.|
|Worker · Core|Available, reserved, busy, draining, released. Missed heartbeat marks suspect. Reconcile before reuse.|
|Approval · Policy|Requested, granted or denied. Grant consumed once, expired or revoked. Changed input invalidates it. Persistent presets create narrow new grants with audit records.|
|Workspace · Delivery|Allocated, baselined, editing, frozen, verified, reviewed, applied or discarded. Any drift invalidates verification. Failed apply enters recovery. Keep snapshots until restoration window ends.|
|Operation · Core|Intent, authorized, dispatched, observed, settled. Uncertain effects require inspection. Rejected or cancelled before dispatch has no effect.|

## Contracts and consistency

|Contract|Required data and enforcement|
|---|---|
|C1 Command|Version, command ID, authenticated actor, target IDs, expected revision, payload digest, correlation. Same ID and body returns existing receipt. Different body or stale revision fails.|
|C2 Event|Schema version, journal ID, increasing sequence, event ID, subject and revision, correlation, causation, timestamp, policy generation, safe payload or artifact hash. Separate observed time from committed order.|
|C3 Harness|Versioned handshake, identity generation, available models and effort, context bounds, tools and approval interception, output granularity, interrupt, steer, resume and usage support. Every capability has supported, unavailable or unknown plus reason.|
|C4 Context manifest|Project and snapshot IDs, recipient, allowed paths and ranges, hashes, source and retrieval reason, budget, exclusions, expiry. Approval covers exact revision or explicit scoped rule.|
|C5 Effect|Operation ID, attempt fence, tool and version, normalized arguments, workspace base, expected inputs, granted rights, network scope, timeout and resource caps. Receipt records exit, changed paths, hashes, output references and truncation.|
|C6 Evidence|Candidate tree, baseline, policy, dependencies, environment and frozen check hashes, independent result counts, review identity, diff, destination, expected head and delivery receipt.|
|C7 Extension|Version range, identity, declared events, actions, data scopes, authentication needs, limits and shutdown. Capability revocation aborts pending work. Unknown permissions deny installation.|

**Writer rule.** Keep scheduler SQLite authoritative for run transitions. Add command receipts, event sequence and outbox in that journal's own transaction. A separate session store owns turns and subscriptions. Link by immutable run ID. Use durable inbox deduplication per source journal and cursor. No cross-database atomicity assumption. A pending run creation reconciles by command ID. Session projections cannot declare a task passed. Store large artifacts by digest via temporary file, sync and rename before referencing. Sweep unreferenced artifacts after grace and ownership checks.

**Replay.** A single writer atomically checks revision and fence, records transition, event and pending effect. Consumers acknowledge after persistence. Duplicate deliveries are expected. Rebuild projections from verified snapshots plus subsequent sequences. On gap request missing range, or snapshot if compacted. Unknown major schema or damaged authoritative events open read-only recovery. Replay rebuilds views only. Reconciliation examines pending effects separately. No exactly-once external claim.

**Streaming.** Normalize provider frames to started, text delta, tool request, observation, usage, waiting, error and terminal events. Deduplicate by native sequence when available. Assign connection epoch and local offsets otherwise. Never splice uncertain streams across reconnects. Batch text by frame or 50 ms, flush at terminal boundaries. Keep bounded per-client queues, coalesce replaceable display updates, spool redacted logs to capped artifacts and send offsets. Prioritize stop and permissions. Pause readable streams where safe. On sustained overflow stop that operation and mark incomplete. Reconnecting UI supplies cursors. Immutable final text supersedes provisional text. A partial schema, truncated log or markdown fragment never authorizes a tool. Reserve control capacity even under flood.

## Accounts and agent execution

Host keys include profile ID, identity generation, executable digest/version, policy and workspace isolation scope. Serialize initial connection per key. Lazy start, reuse only healthy matching hosts, idle eviction and close on sign-out. Validate official identity on attach, before protected dispatch through a bound channel, on auth notifications, expiry and reconnect. Preserve fresh explicit probes if binding cannot be trusted. Discard responses on mismatch, stop claims, revoke grants, quarantine pending edits and request the same login. Never read tokens or clone homes. Pass minimal environment without inherited API keys or unrelated profiles. Keep secrets out of command lines, logs, artifacts, backups and children.

|Path|Initial adapter and downgrade|
|---|---|
|Codex with ChatGPT|Probe supported app-server version, thread and delta APIs, profile identity and tool restrictions. Use native continuity only if isolation and policy tests pass. Otherwise retain existing restricted exec with explicit buffered status.|
|Antigravity with Google|Preserve official agy login and separate Google-only operation. Parse only documented events. Reuse a session only with validated identity and resume support. Otherwise use bounded turns with approved summaries. Gemini CLI evidence does not prove agy support.|
|Ollama|Keep digest, qualification, hardware and local-only policy. Local-only rejects all hosted fallbacks and network integrations. Do not advertise unsupported coding tools.|
|Additional harnesses|ACP negotiates methods. SDKs run outside Core. PTY/ConPTY is interactive only unless a structured adapter proves enforcement. Never infer approval or success from screen text.|

Two exclusive loop owners. Default **Core-directed** mode asks a restricted, tool-disabled provider for one validated next action or final answer. Core mediates tools and returns bounded observations. This works with schema-capable CLIs without provider-side file access. Reject malformed output with one bounded correction. **Native** mode lets a harness drive its own loop only after conformance proves enforceable interception, equivalent isolation, stop and evidence. Never run both loops for a task. Fall back before dispatch with confirmation if rights or recipient change. No automatic resend after a timeout.

Conformance replays sanitized versioned fixtures for missing methods, malformed frames, out-of-order completion, unsupported effort, identity changes, revoked login, quota, reconnect, interruption and denied effects. A new binary version starts restricted until compatible. Show buffered, queued, checkpoint restart or live resume truthfully.

## Context and authority

1. Index eligible metadata lazily from a frozen snapshot. Respect ignores, size and binary limits, secret exclusions and explicit user denials. No project scripts during discovery. Scope prompts name recipient and data. Default to no sharing until approved.
2. Rank user selections, changed symbols, imports, tests and lexical matches. Read bounded ranges on demand, preserve path, line and digest citations. Invalidate changed chunks. Reserve space for instructions, tool output and response before packing history. Use conservative byte bounds when tokenizer unknown. Expose omissions.
3. Persist decisions, unresolved questions and evidence pointers at checkpoints. Summaries remain untrusted, refresh stale references and retain original local evidence. Cross-agent packets contain objective, permitted paths, base hash, checks, failures, remaining budget and exclusions. Reapprove a changed recipient. Memory off by default, project-scoped, inspectable and deletable.
4. Presets are Discuss (no effects), Build privately (approved reads, private patches and constrained checks) and Custom. Show expanded rights, duration and revoke control. Require fresh confirmation for expanded source sharing, dependency network, deletion, external transmission, apply, push and merge. No model output, repository instructions, CI comment or plugin can grant permission.
5. Bind grant to actor, account generation, tool digest, normalized arguments, workspace identity, expiry and policy revision. Recheck at dispatch. Resolve real paths, reject traversal, junctions, hardlink escapes, alternate streams and case collisions. Use handle-relative access or refuse unsafe paths. Never interpolate generated shell commands into host execution.

## Runner and delivery

A worktree isolates edits only. For arbitrary project tasks target a disposable Linux container via a verified Windows-compatible runtime, initially Docker Desktop in Linux mode. Require a reviewed image digest, non-root user, read-only base, no capabilities, no engine socket, no host bind mounts, no provider home, no host IPC, resource quotas, private scratch and denied network. Transfer selected files as validated bytes. Broker extracts permitted regular files only. Container isolation still shares runtime risks. No hostile multi-tenant claim. If controls cannot be verified, disable advanced execution. Preserve clearly labeled legacy workflows for trusted inputs only. Independent Node tests also execute code.

**Loop.** Inspect, choose one action, authorize, execute, record observation, compare diff and update plan. Checkpoint after each settled mutation. Detect repeated identical failures by input and error fingerprint. Stop on no progress, denied scope or budget. Start with two repair cycles per failed check and a configurable absolute step/time cap. New scope requires user choice. Show why the agent stopped.

**Stack adapter.** Detect manifest and lockfile without running them. Curated templates specify file manifest, exact runtime and dependencies, build, check, start, readiness and teardown. Start with plain browser, Vite TypeScript and a separate Node HTTP example. Use pinned offline cache first. Explicitly approved fetch broker validates registry, redirects, integrity and size. Disable package lifecycle scripts by default. Unsupported native or postinstall dependencies block with reason. Failed install discards scratch cache changes and preserves edits.

**Preview.** Lease an ephemeral port or isolated internal route, verify server nonce and health, retry collision without killing other processes. Proxy only that origin. Sandbox preview in an ephemeral browser with no preload, Node, external navigation, downloads, permissions or host cookies. Broker browser actions remain origin-bound. Stop server and revoke route on cancellation, close or expiry. Treat screenshots and DOM as sensitive. Explicitly distinguish manual inspection from automated interaction.

**Verification.** Freeze candidate and run protected acceptance checks in a separate clean environment with independent input and runner-owned reports. Validate counts, failures and placeholders. Treat agent-authored tests as supplemental. No verified label on missing checks. Repair starts a new candidate and invalidates prior review. Review integrated tree again if its inputs differ. Cache only reproducible identical C6 inputs, never reuse uncertain or mutable checks.

**Delivery.** Integrate serialized candidates against recorded base. Recheck owner head and touched file identities immediately before applying. Preserve dirty changes. Stop on overlap, show three-way comparison and request resolution. Use private Git refs or journaled folder replacement with preimages. Handle partial writes by classifying before/after hashes, never overwrite a third value. Keep manual Source Control independent. Commit, push, PR and merge are distinct human actions bound to exact destination and head.

## Scheduling and faults

Round-robin ready projects, then oldest ready tasks with priority aging. Respect DAG edges, named resource locks, worker availability, account concurrency and global memory. Start one worker per profile, one active workspace writer and two total. Separate private bases allow parallel tasks with nonoverlapping declared writes. Block newly discovered overlap. Integrate in dependency order. Track time, calls, tool bytes and steps. Record provider token figures only when supplied. Unknown subscription allowance stays unknown. On quota, park only affected work. Offer wait, stop or explicit replan with another authorized recipient. No quota evasion.

|Failure|Owner action and visible recovery|
|---|---|
|Agent dies mid-edit or UI closes|Core keeps last verified checkpoint. Stop orphan tree by job ownership, never PID alone. Compare private files before offering restore or resume. UI reconnects by cursor.|
|Auth loss, disconnect or uncertain send|Host suspends. Query official thread status if supported. If inconclusive show last confirmed action and ask before resubmission.|
|Cancel races completion|Core serializes terminal decision. Committed completion wins over later cancel. Earlier cancel increments fence, stops process tree and rejects late success. Already dispatched effects require reconciliation.|
|Retry and orphan cleanup|Only scheduler retries classified transient, proven safe work with bounded backoff. Never blindly retry install, push, billing or uncertain writes. Quarantine until ownership and termination proven.|
|Crash after dispatch|Compare exact receipt, filesystem hashes or remote ref. Matching effect can be recorded. Unchanged state permits retry only when absence is provable. Ambiguity blocks with evidence.|
|Storage full or migration interrupted|Stop new mutations. Preserve authoritative journal, show recovery path and resume verified migration or select previous generation.|

## Storage, extension and operations

Keep 0.6 JSON, scheduler databases, private repositories, receipts and backups readable. Quiesce writers, check free space, snapshot with SQLite backup semantics, checksum manifest and dry-run transform to sibling generation. Validate counts, IDs, references, hashes and schema. Flip one durable generation pointer only after validation. Keep source immutable. Record migration phase and resume or discard incomplete copy. Never allow older writers into newer data. Rollback opens previous generation after exporting new work and disclosing differences. Reauthenticate outside backups. No silent downgrade.

Project data stays local with user-only ACLs. Logs redact before persistence. Default proposed retention is seven days for diagnostic logs and 30 days for disposable previews and completed tool traces, with size caps and earlier explicit purge. Never evict active evidence, pending restoration data or pinned runs. Compact only after validating snapshots. Offer redacted support bundles separately from full project backups.

Extensions consume C7 via versioned local messages, never direct DB access. Additive optional fields tolerate older readers. Reject unknown required features. External SCM events are untrusted inputs keyed to forge, repository, PR and head. Scheduled triggers require scoped consent and deduplication. Remote runners later use paired identities, encrypted transport, revocation and separate stores. Do not forward local subscription secrets.

Instrument C1–C6 with correlated monotonic spans, queue depth, dropped bytes, retry reasons and resource use. Distinguish invalid input, permission, environment, auth, quota, protocol, transient transport, integrity, verification and uncertain effect. Each error shows affected task, safe next action and evidence. [Release gates](release-and-benchmarks.md) govern distribution.

## T5–T15 delivery architecture

Follow the [single phase ledger](t1-t9.md#t5--browser-diagnosis). Keep Core as the authority for goals, budgets, reservations, effects and reconciliation. Keep Electron responsible for permission prompts and local browser isolation. Extend the current contracts in place. Treat the reference [workspace comparison](orchestrator-core-spec/07-rivytt-mapping-and-gaps.md) as design input. Source and passing evidence take precedence over historical gap lists.

### Default path after setup

1. Type or dictate once. Preserve the original wording, explicit exclusions and account pin. Classify questions and read-only work first. Use cheap local discovery before paid planning. Treat project files, browser content, tools and CI output as observations with no authority to change the goal.
2. Compile observable requirements into typed checks before dispatch. For a UI flow, freeze ordered local controls, synthetic values, expected visible result, viewports, baseline and asset fingerprints. Run in disposable browser partitions. Keep screenshots local. Compare the same checks on the proposed and integrated versions. Distinguish a broken behavior from a missing prerequisite, inaccessible control or unsupported runtime.
3. Select the smallest eligible set of tools and workers from measured capabilities, account identity, policy, availability and remaining budget. Prefer one worker when coordination costs exceed saved work. Parallelize disjoint writes. Pass verified outputs by reference. Reserve each provider call and remote effect before sending it.
4. Persist the goal revision, check identity, workspace revision, attempt, redacted result and resource use. Replan only affected tasks when evidence changes. Invalidate downstream results on source, identity, grant or dependency drift. Reconcile uncertain effects before retry. Never automatically resubmit an uncertain paid call.
5. Return a single review with running result, diff, passed and unmet criteria, and one recommended action. Never turn partial verification into success. Preserve separate approval for application, Git publication and external actions. An interruption must show its reason, minimum requested permission and safe alternative.

### Ownership and observability

- T5 defines browser evidence. T6 owns context receipts and provider continuity. T7 and T9 route external and scheduled events through the existing goal controller. Background policies may only narrow authority.
- T8 owns the default experience. T13 adds optional surfaces sharing the same task state. T10 extends the existing runner profile registry. T11 owns planning and recovery. T12 supplies measured routing and budget decisions. T14 and T15 qualify the integrated product.
- Track setup actions separately from decisions after Send, avoidable questions, time to first feedback, time to verified result, retries, disclosures and cost. A supported in-policy task should require zero intervening decisions. Missing authority, ambiguous outcomes or exhausted capacity warrant an explicit pause. Never infer approval from prior success.
