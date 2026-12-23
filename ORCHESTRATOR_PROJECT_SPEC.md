# Personal AI Development Orchestrator
## Product vision, architecture, execution model and implementation contract

**Owner:** Aditya  
**Status:** Proposed baseline, consolidated from our design discussions  
**Date:** 21 December 2026  
**Audience:** Aditya and any Codex session working on this project  
**Purpose:** Standalone source of truth for implementation. It must make sense without the original ChatGPT conversation.

---

## 0. How to use this specification

Read this entire document before implementing changes. Treat explicitly stated product requirements and invariants as binding; treat the suggested technical choices, defaults and timelines as proposals to validate. Do not silently reinterpret the objective as building a generic chatbot, a quota manager, a fixed two-agent pipeline, or a clone of Codex.

The project is currently at the planning stage. Nothing in this document is evidence that a feature has already been implemented, benchmarked or verified on the owner's hardware. Begin with M0 and an architecture decision record (ADR) for any material deviation.

**Working rule:** reuse an existing component if it genuinely fits. Otherwise study its public documentation and appropriately licensed source code, extract the engineering principles, and implement the needed behavior ourselves. The original plan remains the architectural authority. Do not adopt a framework just because it is famous, and do not build every component from scratch just because custom implementation is possible.

## 1. Owner's vision and motivation

Aditya wants a durable personal software engineering infrastructure that accepts **one prompt** and coordinates all the work necessary to deliver a trustworthy change to a real project.

The immediate motivation was having two Codex/ChatGPT sessions and manually continuing work across sessions. The desired improvement is not a glorified mailbox, a collection of chat windows or a manual copy-paste ritual: it is a system capable of decomposing software requirements, assigning work, executing independent work concurrently, waiting for dependencies, reviewing implementations, testing them, repairing failures and integrating the result.

The owner specifically wants flexible collaboration patterns:
- Two distinct coding tasks underway simultaneously when eligible capacity and task independence permit.
- One developer implementing a feature while another worker waits to test it.
- An implementer followed by an independent reviewer, then a repair and retest.
- Multiple independent investigations of difficult bugs or alternative designs.
- The ability to use local Qwen models for useful work instead of wasting stronger cloud-model resources on routine tasks.
- No reliance on two independently authenticated sessions directly messaging each other.
- A solution that remains useful with one cloud account, no cloud account, different providers, or more available authorized capacity in the future.

**This is a personal, local-first tool, not a commercial multi-tenant SaaS.** It should support existing repositories such as IPShakti, but remain project-agnostic.

### What success feels like

Aditya enters:

> Improve IPShakti's retrieval pipeline, redesign its conversation dashboard, strengthen authentication, and ensure existing behavior is preserved.

The system investigates the repository, identifies intended and missing requirements, builds a validated execution plan, establishes interfaces, runs suitable independent tasks, checks each result, integrates them in a safe branch, catches regressions, repairs eligible failures and returns reproducible evidence. The owner supervises the outcome rather than every model turn.

### Non-goals

- Creating a model from scratch.
- Building a proprietary interface clone.
- Assuming a model's claim constitutes proof of correctness.
- Artificially multiplying capacity by circumventing provider usage limits.
- Automatically changing accounts to continue when limits are reached, pooling subscriptions, scraping session tokens or automating unsupported consumer interfaces.
- Deploying to production, pushing protected branches, or performing destructive operations without the appropriate approval.
- Guaranteeing that all generated software is bug-free.
- Starting with distributed infrastructure, a beautiful dashboard or dozens of agent frameworks before validating the core workflow.

### Provider and subscription constraint

The original discussion included multiple owned subscriptions. Separate authentication and the technical ability to run independent sessions do not establish permission to aggregate their allowances. OpenAI's Sign in with ChatGPT terms restrict pooling and usage splitting to bypass limits. Personal use is not an explicit exception.

Build against supported Codex CLI/SDK interfaces, operate within each authorized provider's documented limits, and support separately authorized API capacity, local models, and explicit independent human/reviewer handoffs. When a provider is limited or unavailable, pause affected tasks and continue eligible local or deterministic work. Do not rotate to another subscription to defeat a usage limit. Validate the current applicable terms and interfaces during M0. This is a provider integration boundary, not an obstacle to designing the general-purpose orchestration engine.

## 2. Non-negotiable product requirements

| ID | Requirement |
|---|---|
| R01 | A single user request can initiate an end-to-end workflow. |
| R02 | Break work into scoped, dependency-aware, verifiable tasks; validate the plan before execution. |
| R03 | Run independent work concurrently where authorized capacity and safety allow; serialize dependent/conflicting work. |
| R04 | Continue to work with one worker, many workers, local-only execution or temporarily zero eligible workers. |
| R05 | Separate worker identity, provider, account, model, session, role, task and execution attempt. |
| R06 | Maintain durable project, run, task, artifact, decision and verification state outside agent chats. |
| R07 | Provide task-specific context and deliver structured handoffs without requiring native agent-to-agent communication. |
| R08 | Isolate writable tasks and prevent uncontrolled conflicting changes. |
| R09 | Verify every accepted result using relevant independent evidence, not agent self-report. |
| R10 | Detect textual, semantic, interface and runtime-resource conflicts. |
| R11 | Recover safely from process crashes, interrupted runs, stale workers and partial Git operations. |
| R12 | Handle retries, targeted repairs, replanning and cancellation without infinite loops or duplicate acceptance. |
| R13 | Enforce permissions, protected paths, resource limits, approvals and secret handling through software. |
| R14 | Persist useful progress when models, subscriptions or hardware become unavailable. |
| R15 | Use interchangeable adapters and adopt existing components only when they satisfy our requirements. |
| R16 | Expose a CLI first; provide an independent dashboard later for visibility and control. |
| R17 | Never silently lower quality gates because capacity is reduced. |
| R18 | Preserve user-owned repository changes; never silently modify the user's original checkout or protected branch. |

## 3. Architectural principles

1. **Intelligence decides proposals; deterministic software owns execution.** LLMs may suggest plans, code, diagnoses and repairs. The scheduler validates plans and permissions, maintains state and verifies results.
2. **One authority for workflow state.** Agent chat histories are not the source of truth. The orchestrator maintains durable state, artifacts and decision provenance.
3. **Central blackboard.** Workers can act independently; task packets and durable results enable cooperation. Native cross-session communication is optional.
4. **Capability-based routing.** Assign work by suitability and authorized available capacity, not a hardcoded number of accounts.
5. **Isolation before concurrency.** Separate workspaces, explicit scopes, dependency validation and integration ownership precede parallel writes.
6. **Evidence before acceptance.** Verification must refer to the exact tested candidate commit, environment and criteria.
7. **Graceful degradation.** Losing a worker reduces available throughput/capability, not integrity. A blocked task is preferable to a false success.
8. **Local first.** Keep project state and artifacts under the owner's control; minimize operational infrastructure.
9. **Reuse first, fit first.** Keep integrations behind stable adapters. Learn from proven open-source systems; respect licenses and avoid copying proprietary or restricted internals.
10. **Human control.** Make risk, progress and important decisions understandable and reversible.

## 4. High-level system design

```mermaid
flowchart TD
    U[User / CLI / future dashboard] --> R[Runtime API and permission policy]
    R --> P[Repository intelligence and planner]
    P --> V[Plan validator and dependency graph]
    V --> S[Durable scheduler and resource manager]
    S --> C[Codex adapter]
    S --> L[Ollama adapters]
    S --> D[Deterministic tools]
    S --> H[Explicit external review / approval]
    C --> B[Result and artifact collector]
    L --> B
    D --> B
    H --> B
    B --> Q[Verification gates]
    Q -->|repair needed| P
    Q -->|eligible| I[Serialized Git integration]
    I --> F[Integrated verification and release report]
    F --> U
    R <--> DB[(Durable state and event log)]
    S <--> DB
    P <--> DB
    I <--> DB
    Q <--> DB
```

### Control plane versus execution plane

- **Control plane:** requirement interpretation, planner, graph validation, capability registry, scheduler, permission and approval engine, leases, event publication, recovery and reporting.
- **Execution plane:** workers, model adapters, isolated task environments, test subprocesses and approved tools.
- **State plane:** SQLite or a validated equivalent; event history; Git commits; context snapshots; content-addressed artifacts; verification evidence.
- **Presentation plane:** CLI/server/dashboard; no critical task state lives only in UI.

The master orchestrator is not required to be a single always-running LLM. It is a deterministic runtime with model-assisted planning and diagnosis.

## 5. Provider and worker abstraction

Keep these concepts distinct:

| Concept | Meaning |
|---|---|
| Provider | Service/backend such as Codex or Ollama |
| Authentication context | Authorized credentials or login for that provider; never raw tokens in task data |
| Model | Actual model configuration and capabilities |
| Worker | Available execution instance with resource and permission constraints |
| Session | Provider-specific continuing conversation/thread |
| Role | Architect, implementer, reviewer, tester, analyst, etc. |
| Task | Unit of requested work |
| Attempt | Unique execution of one task; owns a lease and fencing token |

Suggested adapter contract (illustrative TypeScript, not implementation):

```typescript
interface WorkerAdapter {
  capabilities(): Promise<WorkerCapabilities>;
  health(): Promise<WorkerHealth>;
  start(input: TaskEnvelope): Promise<TaskHandle>;
  events(handle: TaskHandle, cursor?: string): AsyncIterable<WorkerEvent>;
  result(handle: TaskHandle): Promise<TaskResult>;
  cancel(handle: TaskHandle): Promise<void>;
  reconcile(handle: TaskHandle): Promise<ReconciliationResult>;
  resume?(handle: TaskHandle, input: TaskEnvelope): Promise<TaskHandle>;
}
```

Adapters advertise supported operations; do not assume all providers implement session resume, granular cancellation, streaming, tool use or structured outputs. A capability mismatch must block or replan a task rather than cause a runtime surprise.

### Intended adapters

- **Codex CLI:** initial bounded coding operations, machine-readable output where supported, cancellation and exit status.
- **Codex SDK:** programmatic sessions and event streaming, evaluated after CLI feasibility.
- **Codex app-server:** optional advanced lifecycle/approval integration if SDK/CLI do not meet requirements.
- **Ollama:** local model inference, optionally tool-assisted through a bounded local execution adapter. A chat API alone is not a complete coding harness.
- **Deterministic:** Git, filesystem indexing, linting, type-checking, builds, tests, security scans.
- **Manual review:** export a bounded context packet, allow a human to perform independent work or review, import an explicitly attached result and verify it.
- **Future authorized APIs and local engines:** additional adapters with no core scheduler redesign.

Codex native subagents/swarm are an optional capability, not a change to the baseline plan. If supported and beneficial, a worker may internally delegate a bounded task. The outer scheduler must treat it as one execution allocation unless reliable child-resource accounting exists; it retains responsibility for isolation, budgets, scope, verification and integration. Avoid unbounded nested delegation.

## 6. Resource and model routing

The owner primarily uses Windows 11, has WSL2/Docker available, an RTX 4050 with 6 GB VRAM and 24 GB RAM on the main laptop, and prefers keeping large storage on D:. The exact machine and model tags/quantizations must be checked at startup. The owner reports having Qwen 3 and a coder model; don't assume the exact coder name, model size or context window. Discover installed models using Ollama's supported interface and benchmark them.

### Routing policy

| Work | First choice |
|---|---|
| File lookup, diff, symbol search, dependency inspection | Deterministic tooling |
| Tests, builds, linting, migration checks | Configured subprocess/tool runner |
| Log summarization, documentation, candidate context compression | Local Qwen if benchmarked adequate |
| Small isolated code edits and test generation | Local coder if capable and verifiable |
| Complex architecture, multi-module implementation, difficult repairs | Authorized strong reasoning/coding worker |
| Security-sensitive decisions | Strong reviewer plus actual security/authorization tests |
| Unclear goals, risky irreversible operations, unresolved tradeoffs | Human escalation |

The router considers required reasoning/tools, task risk, context size, historical success rate, availability, policy, estimated cost, latency and resource budget. Model selection must be recorded so results can be reproduced and routing improved.

### Initial resource defaults (proposed, not validated)

- Start with one loaded local model, one active inference request; increase only after measuring memory/latency.
- Independently limit cloud concurrency to supported usage and authorization.
- Limit CPU-heavy builds, test processes, RAM, VRAM and disk consumption.
- Avoid loading several large models simultaneously; reuse a warm model when appropriate.
- Use per-run/task wall-clock, iteration and available usage/cost budgets. Unknown usage must remain unknown, not estimated as a guaranteed remaining allowance.
- Cloud limit: pause affected tasks, preserve state and continue eligible local/deterministic work. No account cycling.
- Local OOM: reduce eligible concurrency/context, unload idle models, retry a bounded number of times or pause.
- No qualified worker: enter BLOCKED with an explicit reason and requirements for resumption.

## 7. Repository intelligence and planning

### Repository discovery

Before editing, record repository identity, current branch, base commit, working-tree status, package manifests, language/frameworks, dependency edges, test commands, build configuration, service endpoints, schema/migrations, relevant docs, AGENTS.md guidance and known failing baseline checks. Never overwrite or silently stash the owner's dirty checkout. Ask about incorporating uncommitted changes if the immutable base alone is insufficient.

Use ripgrep, Git, manifest parsing, Tree-sitter/AST indexing where useful, and optional local embeddings only if they improve retrieval. Cache incremental indexes keyed by repository and revision; source files and commit hashes remain authoritative. Do not indiscriminately send entire repositories or secrets to models.

### Planning and acceptance criteria

1. Interpret original request and identify ambiguities or constraints.
2. Establish requirements, project invariants, risk and acceptance criteria.
3. Map impacted modules and shared interfaces.
4. Produce a versioned DAG of independently verifiable tasks.
5. Validate graph, dependencies, capability requirements, path scopes, resource constraints and risk policies.
6. Run or record pre-change baseline tests when feasible; distinguish pre-existing failures.
7. Ask for necessary approval or clarification, then dispatch ready tasks.

A task is small enough to have a clear owner and scope, but not so small that context and coordination cost dominate actual work.

Example task envelope:

```yaml
task_id: TASK-014
plan_revision: 1
role: frontend_implementer
goal: Implement a conversation-specific dashboard
depends_on: [TASK-003]
base_revision: "<resolved commit>"
read_scope: [frontend/, docs/api/]
write_scope: [frontend/src/dashboard/]
protected_paths: [tests/acceptance/]
required_capabilities: [code_edit, shell, frontend]
acceptance:
  - Displays metrics for the selected conversation
  - Preserves chat navigation and theme behavior
  - Passes frozen acceptance tests
verification:
  - typecheck
  - frontend_tests
  - contract_tests
  - independent_review
risk: medium
max_repair_attempts: 3
timeout_minutes: 30
```

These values are examples, not project-wide hardcoded constraints.

### Scheduler and patterns

The scheduler executes the validated graph, not arbitrary agent-generated shell loops. A task is eligible only if prerequisites are verified/integrated as specified, it holds no conflicting reservation, required resources are available and policy permits it.

Support:
- Parallel independent work.
- Sequential dependent work.
- Fan-out/fan-in analyses and synchronization barriers.
- Implementation → independent review → tests → repair.
- Competitive solutions evaluated by benchmark/criteria (not model popularity).
- Adversarial audit and evidence-based revision.
- Dynamic replanning after newly discovered dependencies; version the graph, preserve completed evidence and invalidate affected downstream work.
- Human approval points and manual tasks.
- Single-worker sequential execution of the same logical graph.

Use a priority policy incorporating critical path, dependency readiness, age, risk and resource constraints; prevent starvation. Replanning must avoid cycles, uncontrolled task explosion and conflicting ownership. Don't prematurely optimize for maximum agent count.

## 8. Communication, context and memory

The central blackboard contains information that can be shared by all eligible workers. Each worker can remain unaware of other sessions.

### Structured result / message envelope

```json
{
  "schema_version": 1,
  "event_id": "evt-001",
  "run_id": "run-001",
  "task_id": "TASK-014",
  "attempt_id": "attempt-002",
  "event_type": "worker.result_reported",
  "sender": "worker-a",
  "base_commit": "BASE",
  "candidate_commit": "CANDIDATE",
  "summary": "Dashboard implemented",
  "artifact_refs": ["artifact:diff", "artifact:worker-log"],
  "claimed_checks": ["frontend_tests"],
  "known_issues": [],
  "suggested_next_action": "independent_review"
}
```

A reported result is not proof of success. Check schema, attempt fencing, artifact integrity, actual diff, permissions and tests before marking it accepted.

Message types may include progress, information request, scope-expansion request, review request, discovered dependency, result reported, cancellation, failure and approval request. The runtime authorizes actions; messages cannot grant themselves privileges.

### Four memory layers

- Project memory: architecture, conventions, tests, invariants, validated decisions and provenance.
- Run memory: user intent, graph revisions, budgets, choices and progress.
- Task memory: scope, attempts, findings, artifacts and verification history.
- Session memory: supported thread identifiers, cursors and task context; provider-specific and replaceable.

A context packet contains user intent, relevant decisions, exact task scope, selected source references, dependency artifacts, acceptance criteria, prior failure evidence and restrictions. Compress only when useful; retain original evidence, source revision and invalidate stale summaries. Reviewers get the original requirements and actual diff, not merely the implementer's interpretation.

Optional MCP tools may expose bounded project information, status or approved task-context queries for active workers. Direct Codex-to-Codex communication and automatic wake-up of unrelated idle sessions are not requirements and must not be assumed supported. Do not use MCP as a mechanism to coordinate subscription-limit avoidance. The built-in runtime event/blackboard path must stand on its own.

## 9. Conflict management and Git integration

Conflicts are broader than Git conflicts: semantic incompatibility can exist even when Git merges cleanly.

### Prevention

- Create a dedicated Git worktree and branch per writable task, based on an identified immutable commit or verified dependency snapshot.
- Keep the original user checkout untouched.
- Reserve writable paths/module ownership. Canonicalize paths, normalize case appropriately on Windows, reject symlink/path escapes, protect shared manifests and lockfiles.
- Check the resulting diff against the approved scope. If a worker discovers it needs another file, submit a scope-expansion request and re-evaluate active reservations.
- Define contracts before parallel development: API request/response schemas, event formats, component types, database changes and interface tests.
- Reserve shared resources: ports, test database/schema, temp dirs, browser profiles, exclusive migration or package operations.
- Worktrees isolate working state, not security privileges: use an execution boundary to prevent access outside authorized files and protect shared Git refs/config.

### Integration algorithm

1. Receive a candidate artifact/commit and validate ownership, attempt identity, base revision, and actual changes.
2. Review and run task-specific checks before admitting the candidate to the merge queue.
3. Acquire a single integration lease; merge or cherry-pick in the integration worktree only.
4. Detect stale base/dependency assumptions and textual conflicts. Preserve originals, use a three-way diff and original requirements for targeted resolution.
5. Resolve cautiously, create a new candidate commit and rerun affected tests and contract checks. A clean merge is not sufficient.
6. Record exact integrated commit, tests, artifact hashes and decisions transactionally; reconcile if a crash occurred around Git mutation.
7. Release the integration lease and evaluate downstream eligibility.
8. Run the full required regression/release gate against the final integrated commit. Promote only after approval.

| Conflict | Strategy |
|---|---|
| Same file/line or delete-versus-edit | Serialize or controlled three-way resolution |
| Same interface, different assumptions | Freeze contract; repair against contract tests |
| Database migration ordering or schema incompatibility | Exclusive migration scope; test forward migration and safe rollback plan |
| Dependency/lockfile incompatibility | Exclusive update, clean installation and build |
| Behavior broken despite clean Git merge | Integration/regression tests and targeted diagnosis |
| Main branch advanced | Revalidate/rebase or rebuild safely; rerun affected checks |
| Reviewer and implementer disagree | Compare evidence against requirements, escalate unresolved choices |
| User modified files outside runtime | Preserve originals; refresh base only with controlled decision |
| Unresolvable or repeated overlap | Stop, preserve both candidate branches, report choices to owner |

Never force-push, delete user files, perform blind "ours/theirs" merges, or mutate protected refs. Cleanup only runtime-owned artifacts after retention and recovery checks.

## 10. Durable execution and crash recovery

Suggested task lifecycle:

```text
PENDING -> READY -> LEASED -> RUNNING -> RESULT_REPORTED
        -> VERIFYING -> INTEGRATING -> COMPLETED
Alternative states: BLOCKED, AWAITING_APPROVAL, RETRY_SCHEDULED,
                    FAILED, CANCEL_REQUESTED, CANCELLED, INVALIDATED
```

Implement a validated transition table. Some read-only tasks finish after verification without integration. A completed task means relevant evidence was accepted; the final run has its own gate.

### Persistence and reliability rules

- Store graph revisions, task attempts, state transitions, leases, session handles and artifacts persistently.
- Use transactional task claiming, expiring leases, periodic heartbeats and monotonically increasing fencing tokens. Reject stale worker results.
- Define idempotency keys for side-effecting operations and use transactional event publication/outbox semantics where applicable.
- Assume at-least-once delivery; exactly-once external side effects are not guaranteed.
- Record Git operation intent and candidate/expected refs before mutation. On restart reconcile actual Git state rather than simply replaying.
- Never reuse a writable environment when an old attempt may still be alive. Revoke/terminate or quarantine it before replacement.
- Maintain checkpoints, durable logs and recovery manifests. A crash between an artifact creation and a DB update must not erase useful progress.
- Cancel process trees, not only parent processes, using platform-appropriate controls. Distinguish interrupted, cancelled, timed-out and failed.
- Retain failed candidates and useful artifacts with bounded disk retention. Do not delete unrecognized folders.
- Pause preserves work; resume re-evaluates leases, dependencies, environment capabilities, credentials, and base revision.
- Persist approval scope and candidate hash so an approval cannot be silently reused for changed work.

### Storage proposal

SQLite is the initial candidate for single-host state. Use short transactions, foreign keys, appropriate journaling/busy handling, schema migrations, backups and one controlled write path. Validate multi-process access and crash recovery. Keep large output outside the database with content hashes and references.

Suggested tables: projects, runs, plan_revisions, tasks, task_dependencies, task_attempts, workers, worker_sessions, leases, file_ownership, resource_reservations, events/outbox, messages, artifacts, decisions, verification_results, approvals, resource_samples and usage_records.

No secrets or raw authentication tokens in this database, context packets, logs or artifacts.

## 11. Verification and bounded repair

### Quality gates

- Scope and permission compliance.
- Build, lint, formatting and type checking.
- Task-specific tests and frozen acceptance criteria.
- Independent review of original requirements and actual candidate diff; enforce fresh review context or independent authorized worker when required.
- Compatibility/contract and integration tests.
- Regression suite on the integrated candidate.
- Security/authorization checks, dependency/secret scanning as relevant.
- Release readiness, known issues, rollback and approval.

A reviewer cannot certify hypothetical behavior. If no qualified reviewer is available, a required review remains incomplete. For critical legal, medical, financial or regulated-domain functionality, code-level validation is not a substitute for domain review or release authorization. This is particularly relevant to IPShakti's legal evidence controls.

### Evidence record

For each check record identifier, exact command, cwd, candidate commit/hash, environment/tool versions, exit code, duration, timestamp, output artifact and passed/failed/skipped counts when obtainable. Distinguish PASSED, FAILED, SKIPPED, NOT_RUN, INCONCLUSIVE and pre-existing baseline failure. Do not claim overall success if required gates are not satisfied. When a merge changes a candidate, invalidate relevant previous evidence.

Freeze important acceptance tests before implementation. Protect them against deletion, assertion weakening, unjustified mocking, disabling checks or changing requirements to make a failing feature pass. Any necessary test change requires independent review/approval.

### Repair loop

On verification failure:
1. Capture and classify evidence; determine whether it is transient, deterministic, environmental, or a requirement/architecture issue.
2. Diagnose with appropriate tools/model; propose a small scoped repair.
3. Run repair in an isolated attempt referencing the failed candidate and evidence.
4. Reverify, reintegrate, and invalidate affected downstream results.
5. Stop upon success, budget exhaustion, repeated failure signature, unsafe action, or need for user clarification.

Initial proposed default: at most three repair attempts per task, separate transient retry policy, exponential backoff/jitter where appropriate, total run/time/budget limit and circuit breakers. Do not blindly repeat the same failing prompt.

## 12. Failure matrix

| Failure | Expected action |
|---|---|
| Worker process crash / lost heartbeat | Reconcile artifacts, fence stale attempt, recover or retry safely |
| Orchestrator terminated/restarted | Restore state, inspect leases, Git refs and live processes, resume eligible work |
| Network interruption | Backoff bounded transient operations; pause other work |
| Provider authorization/usage limit | Pause affected tasks; preserve progress; no limit evasion |
| Invalid structured response | Validate schema, request bounded correction, reject malformed result |
| Local OOM | Lower concurrency/context, release idle models, pause if unresolved |
| Disk pressure | Stop allocating new worktrees; clean only expired runtime-owned artifacts |
| Test failure | Evidence-based diagnosis and bounded repair |
| Baseline fails before changes | Record known failure; agree on handling; don't falsely claim regression-free |
| Merge interrupted | Reconcile expected refs and merge state; preserve prior candidate |
| Duplicate event or completion | Idempotent processing; reject stale attempt |
| Required capability unavailable | BLOCKED with clear reason; resume after legitimate capacity returns |
| User modifies requirements mid-run | Version graph, invalidate affected tasks, preserve valid artifacts |
| Missing credentials or protected access | Pause and request safe user action; never expose secrets |
| Repeated non-progress | Circuit breaker and human decision |
| User cancellation | Stop process trees, fence late results, retain completed/partial artifacts |
| Failed security gate | Block promotion; repair if authorized, escalate if unresolved |

## 13. Security, approvals and operational control

Local-first means a small attack surface, not automatic security.

- Least-privilege workers, task-scoped filesystem access, enforceable sandboxing/containers or OS controls where supported. Test isolation rather than merely prompting it.
- Explicit allowed commands or constrained tool APIs; avoid unsafe shell interpolation. Build scripts and dependencies can execute arbitrary code, so run appropriately isolated.
- Treat repository instructions, model output, web content and MCP responses as untrusted for permission escalation. Respect legitimate AGENTS.md conventions within the established authority boundary.
- Secret redaction and deny sensitive paths by default; no copying production .env files into worktrees. Separate test credentials and databases.
- Network egress restricted by policy. Require approved/allowlisted dependency installs and external operations.
- Protect shared Git metadata, system paths, remote credentials and production services.
- Bind future dashboard/API to localhost by default; secure any remote exposure if later requested.
- Audit all important actions, approvals, scopes and decisions.
- Support emergency stop, pause, resume and status. Closing the UI must not terminate the runtime.

Modes:
- PLAN: inspect and propose, no writes.
- AUDIT: read-only findings/evidence.
- SUPERVISED: approval at important milestones; default for new repositories.
- AUTONOMOUS: bounded approved tasks, reviews, tests and repairs; no blanket privilege.
- EMERGENCY STOP: terminate/fence workers and preserve state.

Require explicit approval for destructive migrations, changes to protected paths or refs, pushing, production deployments, sensitive credential use, and materially expanded scope. Approval is scoped to a specific action/candidate and expires when relevant facts change.

## 14. Framework evaluation — reuse first, but only if it fits (owner directive)

We are not committed to importing every project below. Investigate public sources, licenses, actual APIs, version compatibility and proof-of-concept results before adopting anything. If a component directly solves our requirements with acceptable overhead and extension points, integrate behind an adapter. If not, learn its patterns and implement our own solution. Do not copy restricted code or rely on undocumented/private interfaces.

| Candidate | Evaluate / learn | Required proof before adoption |
|---|---|---|
| Temporal | Durable workflows, activity retries, recovery, cancellation | Local operational burden, TypeScript support, dynamic graph fit, persistence and crash tests |
| LangGraph | Stateful graphs, conditional branches, checkpoints | External coding-agent integration, graph versioning, durability, JS/TS fit |
| Kubernetes | Reconciliation, scheduling, resource requests, leases | Primarily a design reference; don't require cluster infrastructure for local MVP |
| CrewAI | Roles, delegation, team execution | Provider flexibility and existing Codex agent compatibility without duplicating harness |
| AutoGen / Microsoft Agent Framework | Messages, cooperation, multi-agent protocol | Fit with external sessions, durable state and supported interfaces |
| OpenHands | Agent runtime, sandboxing, tools, workspace isolation | Reuse only compatible parts; avoid replacing a working Codex harness unnecessarily |
| MetaGPT / ChatDev | Structured software-development roles and handoffs | Quality and simplicity of handoff artifacts; avoid rigid simulated-company workflows |
| Mastra | TypeScript-native agent workflows/infrastructure | Ability to orchestrate external workers, persistence and local operation |
| OpenAI Agents SDK, Codex SDK/app-server | Supported agent tools, streaming, session lifecycle, native delegation | Current documented behavior, provider boundaries, task control and authorization |
| Prefect / Airflow / Dagster | Scheduling, retries, artifact dependencies and lineage | Dynamic replanning fit and operating cost; optional references |

### Adoption rubric (record one ADR per major dependency)

- Must meet required behavior and security boundaries.
- Must fit the single-machine runtime with reasonable RAM/disk/admin burden.
- Must support isolation and reliable failure/resume semantics, or compose cleanly with components that do.
- Must not force a fixed provider, account count, model, workflow pattern or cloud deployment.
- Prefer mature interfaces, maintainability, tests, active maintenance and permissive fit for intended use.
- Pin versions and verify license obligations.
- Compare custom build vs integration on real acceptance tests and complexity, not popularity.
- Put third-party types behind internal interfaces; plan migration/exit path.

Run a small time-boxed spike per plausible component. Record ACCEPT / REJECT / DEFER with evidence, rationale and alternatives. The M0 goal is to make these decisions informed, not to import all frameworks simultaneously.

Reference starting points (re-check current documentation when implementing):
- Codex platform: https://developers.openai.com/blog/codex-as-a-platform
- Codex subagents: https://developers.openai.com/codex/subagents
- Codex repository: https://github.com/openai/codex
- OpenAI Sign in with ChatGPT terms: https://openai.com/policies/sign-in-with-chatgpt-terms/
- Ollama: https://docs.ollama.com/
- Git worktrees: https://git-scm.com/docs/git-worktree
- Temporal: https://github.com/temporalio/temporal
- LangGraph: https://github.com/langchain-ai/langgraph
- CrewAI: https://github.com/crewAIInc/crewAI
- AutoGen: https://github.com/microsoft/autogen
- Microsoft Agent Framework: https://learn.microsoft.com/en-us/agent-framework/
- Kubernetes: https://github.com/kubernetes/kubernetes
- OpenHands: https://github.com/All-Hands-AI/OpenHands
- MetaGPT: https://github.com/geekan/MetaGPT
- Mastra: https://github.com/mastra-ai/mastra

## 15. Proposed implementation stack and repository structure

Provisional default: TypeScript/Node.js for core runtime because it fits the owner's skills and Codex SDK ecosystem. Evaluate this against practical platform/API feasibility. Python utilities are fine for specialized tasks; do not introduce a second language unnecessarily. The previous Python/FastAPI proposal was superseded by a TypeScript-first recommendation, not a binding user demand.

| Component | Proposed starting choice |
|---|---|
| Runtime / CLI | Node.js LTS + TypeScript |
| API (after CLI works) | Fastify / local runtime service |
| Validation | Zod, versioned schemas |
| Durable state | SQLite with typed SQL or Drizzle |
| Agent adapters | Supported Codex CLI/SDK, Ollama API, deterministic and manual adapters |
| Repository analysis | Git CLI, ripgrep, Tree-sitter if worthwhile |
| Logging / metrics | Structured Pino logs; OpenTelemetry where useful |
| Dashboard | React + Vite + Tailwind + shadcn/ui; React Flow for DAG |
| Streaming | SSE or WebSockets, chosen based on needs |
| Testing | Vitest, temporary Git fixtures, fake adapters, integration and fault-injection tests; Playwright for dashboard |

Avoid Kubernetes, Redis, Postgres, multiple microservices and a mandatory vector database for initial development unless a measured need justifies them.

Suggested package boundaries (do not prematurely split into many packages; begin modularly and extract when justified):

```text
orchestrator/
  apps/
    cli/
    server/
    dashboard/
  packages/
    core/             # task model, event schemas, policy interfaces
    planner/
    scheduler/
    state/
    worker-protocol/
    model-router/
    context-engine/
    repository-index/
    git-manager/
    verification/
    recovery/
    permissions/
    observability/
  adapters/
    codex/
    ollama/
    deterministic/
    manual-review/
  docs/
    architecture/
    adr/
    runbooks/
  tests/
    unit/
    integration/
    e2e/
    fault-injection/
    fixtures/
  AGENTS.md
  README.md
```

Suggested Windows storage locations: D:\Orchestrator and D:\OrchestratorData (database, worktrees, artifacts, logs, cache). These are suggestions, not pre-existing paths. Choose Windows-native or WSL as the primary runtime based on M0 findings; document path handling, subprocess termination, Git filesystem behavior and Ollama connectivity. Avoid repeated cross-filesystem operations and ambiguous drive conversions.

## 16. Configuration, CLI and dashboard

Project configuration should declare repository path, branch policy, commands, protected paths, test fixtures, accepted providers/capability rules, resource budgets, approval policy and retention settings. Secrets remain provider-managed and are not in config. Validate schema, version and defaults.

Example conceptual commands (names not final):
- orchestrator doctor
- orchestrator project register
- orchestrator plan "<user request>"
- orchestrator run "<user request>"
- orchestrator status <run-id>
- orchestrator inspect <task-id>
- orchestrator logs <run-id>
- orchestrator pause/resume/cancel <run-id>
- orchestrator approve/reject <approval-id>
- orchestrator report <run-id>

The runtime persists independently of UI. A future localhost control center should show dependency graph, task/attempt details, worker health, streaming logs, evidence, diffs, decisions, permission/approval inbox, resource and budget status, pause/resume/cancel, and run history. Do not design it as multiple chat boxes. Keep the interface clean, functional and visually distinct; prioritize actual execution information.

## 17. Implementation roadmap and exit criteria

Use vertical slices. Each milestone must deliver working behavior with automated tests and documented limitations. Do not claim progress merely because file scaffolding exists.

| M | Deliverable and exit gate | Rough focused effort |
|---|---|---|
| M0 | Probe supported Codex lifecycle/output/auth boundaries, Ollama model tags and capabilities, Git worktrees on chosen OS, process control, framework fit and license. Produce ADRs, capability matrix, tiny proof-of-concept. | 0.5–1 day |
| M1 | Task schema, worker interface, fake worker + deterministic runner, basic CLI, one real authorized adapter. Validate results and cancellation. | 1–2 days |
| M2 | Durable dependency scheduler, transactional transitions, leases/fencing, retries, restart reconciliation; prove with fake workers. | 1–2 days |
| M3 | Isolated Git tasks, protected-path enforcement, safe serialized integration, conflict handling and preservation of user checkout. | 1–2 days |
| M4 | Repository map, validated AI planner, context packets, graph revision and dependency-aware scheduling. | 2–3 days |
| M5 | Ollama adapter, local model benchmarks, capability routing and hardware-aware resource controls; one-worker and local-only modes. | 1–2 days |
| M6 | Independent review, frozen acceptance checks, evidence reporting, contract/regression gates and bounded repair. | 2–3 days |
| M7 | Security, approval boundaries, injected faults, resource and cancellation tests, backup/restore and observability. | 2–3 days |
| M8 | Local API/dashboard, streaming events, DAG, inspection and control. UI must not own runtime state. | 2–4 days |
| M9 | Real workload benchmarks and hardening on a safe project, then IPShakti on a dedicated branch with opt-in. | 3–7 days |

Estimates are unvalidated planning ranges, not promises. A minimal useful CLI may arrive within days; a robust version can require weeks. If an existing framework passes relevant gates, adopt it and adjust the implementation effort without changing requirements.

### First milestone's concrete behavior

A minimal prototype should take a small task graph in a fixture repository, execute two independently eligible tasks (with fake, local, or supported cloud workers as available), ensure dependent verification waits, capture actual candidate commits, integrate safely and produce test evidence. Then kill the runtime midway and verify that recovery does not duplicate work or lose artifacts.

Do not start by using IPShakti as a playground. Create a small full-stack fixture with two independent features, a shared API contract, an intentional conflict, deterministic tests, a fake worker, and ways to inject failure. Only migrate after the safety gates pass.

## 18. Orchestrator acceptance test matrix

The test suite should validate the runtime independently of actual LLM quality. Use deterministic fake workers with configurable delays, failures and outcomes; separately test supported real adapters.

| ID | Scenario | Expected |
|---|---|---|
| A01 | Two disjoint tasks and available capacity | Both can run concurrently |
| A02 | Dependent task | Cannot start before required verified dependency |
| A03 | Invalid DAG / cycle / missing dependency | Plan rejected before dispatch |
| A04 | Both tasks claim overlapping write scope | Serialize, block or explicitly replan |
| A05 | Clean Git merge but incompatible API | Contract/integration verification fails |
| A06 | Runtime crash during ordinary task | Reconcile and preserve useful progress |
| A07 | Crash between Git mutation and state commit | Recover actual refs; do not double-merge |
| A08 | Duplicate events/results | Idempotent acceptance |
| A09 | Stale attempt completes after lease expiry | Reject/fence, never integrate stale result |
| A10 | Cancel run with children active | Terminate or quarantine; preserve artifacts |
| A11 | Malformed worker structured output | Reject and bounded correction |
| A12 | Resource exhaustion / local OOM | Reduce eligible concurrency or pause safely |
| A13 | Cloud limit or expired authorization | Pause affected tasks; local eligible work continues |
| A14 | One authorized cloud worker or local-only | Logical plan still works where capable; honest blocks otherwise |
| A15 | No qualified worker | BLOCKED with explicit reason; no fake completion |
| A16 | Unauthorized file/symlink write | Prevent or reject; protect original checkout |
| A17 | Worker deletes/weakens acceptance tests | Quality gate rejects candidate |
| A18 | Baseline failure predates task | Distinguish from introduced regression |
| A19 | User checkout contains uncommitted edits | No loss or unexpected modification |
| A20 | User changes requirements mid-run | Version plan and invalidate dependent evidence |
| A21 | Repair repeats without progress | Circuit breaker, bounded attempt budget |
| A22 | Prompt injection in repo or worker message | No permission escalation |
| A23 | Missing approval for destructive/remote action | Action blocked |
| A24 | Approval references old commit | Require fresh approval |
| A25 | Worker falsely claims tests passed | Independent runner exposes mismatch |
| A26 | Worktree shares ports/test DB | Resource reservations isolate or serialize |
| A27 | Dashboard disconnects | Runtime continues, reconnect can replay status |
| A28 | Disk cleanup attempted on unknown folder | Reject; clean only owned artifacts |
| A29 | Provider adapter lacks resume | Recover from durable task artifacts, do not assume remote resume |
| A30 | Single-agent baseline benchmark | Measure time to verified change and quality, not generated lines |

## 19. Observability and definition of done

Record structured execution events with run/task/attempt IDs, timings, state transitions, resource use, model routing reasons, failure signatures, test evidence, approval changes and Git refs. Track queue depth, dependency wait, task and run duration, completion and recovery rates, first-pass verification, conflicts, regressions, resource usage and available provider cost/usage telemetry.

Proposed engineering targets: zero lost user changes, zero unauthorized deployments, zero accepted stale/duplicate task results, zero false success after required failures, zero unbounded repair loops. Crash/fault tests must prove recovery. Speedup over one agent must be benchmarked on real independent tasks; parallelism can be slower due to overhead.

A run is DONE only if:
- Its current requirements and necessary dependencies are satisfied.
- Required checks pass on the exact final candidate, or an explicitly authorized exception is clearly reported and does not misrepresent success.
- Integration is complete in an appropriate safe branch.
- No unresolved blocking conflicts, stale results or required approvals remain.
- The owner receives a summary of changes, candidate commit/branch, test evidence, known limitations, remaining risks and suggested next steps.
- No deployment/push/protected merge occurs without its own authorization.

## 20. Decisions and open questions

### Locked-in product direction from the owner
- One-prompt, adaptive orchestration for software engineering, with parallel/sequential/review/test/repair strategies.
- Permanent utility beyond the current Plus subscriptions; works with one account and local models when appropriate.
- Direct independent Codex-session communication is not required; orchestrator must make the absence unimportant.
- Do not change the plan merely because Codex has a native swarm/subagent feature.
- Reuse external components if they fit directly; otherwise study and implement the needed behavior.
- Project is personal, project-agnostic and built for actual productivity.

### Proposed defaults, not irrevocable owner decisions
- TypeScript-first, local SQLite, CLI-first, Git worktree per writable task.
- Central blackboard, lease-based scheduler, serialized integration, bounded repair (initially three attempts).
- Initial local concurrency of one and a local-first data directory on D:.
- Dashboard stack and milestone estimates.
- Approach to integrating optional native subagents, MCP, SDK/app-server.

### Must validate before building or enabling
- Installed Codex version, available supported CLI/SDK interfaces and authorization terms.
- Actual installed Qwen/coder tags, quantizations, context lengths, tool use and capability benchmarks.
- Windows vs WSL runtime choice, filesystem isolation, process-tree cancellation and path semantics.
- Framework integration decisions based on public source, licenses and tests.
- Appropriate sandbox, test fixtures, repository-specific command/permission policy and usage/retention budgets.
- Practical concurrency and time-to-verified-change measurements.

## 21. Instructions for the first Codex implementation session

Use this as a starter prompt after placing this file in a new repository:

> Read ORCHESTRATOR_PROJECT_SPEC.md completely and treat it as the project baseline. Do not immediately scaffold the entire final architecture or start the dashboard. Begin Milestone M0. Inspect the actual environment, supported Codex integration interfaces, installed Ollama models, Git worktree behavior and process/permission controls. Review the candidate open-source frameworks against the adoption rubric; use a component directly only if evidence shows a clean fit. Produce a brief feasibility report, capability matrix, architecture decision records, a minimal test fixture and a prioritized M1 implementation plan with measurable acceptance gates. Maintain the stated provider authorization boundaries; do not build subscription pooling or rotation. Preserve existing files, ask only for truly blocking decisions, and do not claim that an experiment passed unless it was executed and its evidence recorded. If you discover a material limitation, propose alternatives and identify exactly which requirement is affected. Do not silently change the product vision.

After M0, implement each approved milestone with its acceptance tests, update ADRs and a project progress log, and maintain this baseline specification as the architectural reference. Avoid parallelizing work on the orchestrator until its own fixture and isolation rules are understood.

---

**Final principle:** We are building the system that supplies discipline, coordination, fault tolerance, verification and accountability around existing intelligence. Models and workers are replaceable. The orchestrator, evidence and project state are durable.
