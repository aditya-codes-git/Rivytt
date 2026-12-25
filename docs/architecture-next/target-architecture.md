# Local architecture

Proposed contracts, not shipped behavior. [Evidence keys](research-and-feature-matrix.md) and [decision tests](decisions-and-handoffs.md) constrain each boundary.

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
