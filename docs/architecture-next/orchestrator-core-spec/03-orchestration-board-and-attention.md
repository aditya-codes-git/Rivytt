# 03 · Orchestration, Task Board, Attention & Automations

**Scope:** Clean-room behavioral specification derived from static analysis of Agent Orchestrator v0.16.2 renderer chunks (`SessionsBoard`, `SessionsBoardAdapters`, `SessionOwnerTag`, `_shell.automations`, `_shell.orchestrators._orchestratorId`, `_shell.threads`, `_shell.bots._botId`, `_shell.sessions.index`, `useSessionParticipants`, `useSessionUsageSummaries`, `notification-preferences-store`, `_shell`, and shared helpers in `chat-file-reference`, `SessionLinkPreviewCard`, `SessionInspector`, `AgentSelectMenuItem`, `useConversation`, `useSessionMemory`, `index`).  
**Epistemic labels:** Every behavior is tagged as **`[observed]`** (directly present in inspected renderer bundles), **`[derived]`** (computed by combining observed rules across inspected modules), **`[inferred]`** (implied backend/main-process contract not directly inspected), or **`[unknown]`** (outside inspected renderer chunks). Zero target source code is reproduced.

---

## 1. Session Lifecycle & Attention State Machine

Orchestrator separates **agent/SCM lifecycle status**, **live runtime activity**, **readiness/provisioning**, and **cloud VM state**, then projects them into an **attention ("Needs you") state machine** across four surfaces: Board cards, Orchestrator child-worker inspector, System Tray, and Terminal Agent tabs.

### 1.1 Canonical Enumerations `[observed]`

| Dimension | Values | Notes |
|---|---|---|
| **Session `status` (16)** | `working`, `pr_open`, `draft`, `ci_failed`, `review_pending`, `changes_requested`, `commented`, `approved`, `mergeable`, `merged`, `needs_input`, `exited`, `no_signal`, `idle`, `terminated`, `unknown` | Unrecognized/missing values normalize to `terminated` if `isTerminated === true`, else `unknown` (emitting a deduped `ao.renderer.session_state_unknown` telemetry event). |
| **Activity `activity.state` (6)** | `active`, `idle`, `waiting_input`, `blocked`, `exited`, `unknown` | Paired with `lastActivityAt` timestamp. Only `active` triggers breathing/pulsing status indicators. |
| **Display Status (26)** | `Working`, `Blocked`, `Needs input`, `Exited`, `No signal`, `Interrupted`, `Idle`, `Fixing CI failures`, `Addressing comments`, `Review scheduled`, `Reviewing`, `Retrying review`, `Draft`, `Awaiting review`, `Review failed`, `Review cancelled`, `CI failing`, `Merge conflicts`, `Commented`, `Changes requested`, `Waiting on base PR`, `Mergeable`, `Approved`, `Merged`, `Closed without merge`, `Terminated` | Server-computed human-facing refinement; overrides raw `status` for badge text, spinner eligibility (`Working`, `Fixing CI failures`, `Addressing comments`, `Reviewing`, `Retrying review`), and attention rules. |
| **Readiness `statusReadiness`** | `ready` (default), `checking`, `unavailable` | While `checking`, local `status` and `activity` normalize to `unknown` and workspace polling accelerates from `15 s` to `300 ms`. |
| **Provisioning `provisionState`** | `provisioning`, `failed`, *(absent/ready)* | Accompanied by ordered `provisionSteps` (`worktree`, `setup`, `agent`) and `provisionError`. |
| **Zone `zone` (5)** | `working`, `pending`, `action`, `merge`, `done` | Coarse attention/bucket classification derived from `status`. |

### 1.2 Cloud Runtime Lifecycle State Machine `[observed]`

For cloud-hosted sessions, UI reachability (`open` vs `held`) is derived from `(isTerminated, desiredState, observedState, runtimeConnected, startupError, runtimeState, sandboxProvider)`:

```mermaid
stateDiagram-v2
  [*] --> provisioning: "observed in {requested, provisioning}"
  provisioning --> starting: "observed = bootstrapping"
  starting --> connected: "observed = running & runtimeConnected"
  starting --> restoring: "observed = running & !runtimeConnected"
  restoring --> connected: "runtimeConnected = true"
  connected --> paused: "desired = paused & observed = stopped"
  paused --> resuming: "desired = running & observed in {stopped, restoring}"
  resuming --> connected: "runtimeConnected = true"
  provisioning --> failed: "startupError present"
  starting --> failed: "startupError & runtimeState = terminated"
  connected --> archived: "isTerminated = true"
```

- **Paused Coder distinction `[observed]`:** If `paused` and `sandboxProvider === 'coder'`, UI surfaces `paused_by_coder`.
- **Interactive gate `[observed]`:** Composer/terminal input is `open` *only* when derived state is `connected`; all other states (`paused`, `waking`/`resuming`, `starting`, `start_failed`, `archived`, `unknown`) hold input (`held`).
- **Startup failure classification `[observed]`:** A fixed error code table partitions `startupError.code` into `reported: 'worker'` (steps `worktree`, `setup`, `agent` with `rerunOnOpen` flag for automatic checkout retry on open) vs `reported: 'control_plane'` (`retrying` vs `startup_failed` vs `unavailable`).

### 1.3 "Needs You" & Attention Derivation Rules `[observed]`

Attention is **not** a stored boolean; it is derived client-side from session facts, with subtle surface-specific rules:

1. **Board Card & Session Indicator (`needsInput` / `action`) `[observed]`:**
   - **Input-required predicate:** `status === 'needs_input'` OR `activity.state` in `{'waiting_input', 'blocked'}` OR `displayStatus` in `{'Blocked', 'Needs input'}`. Renders high-urgency `needs-you` dot, pulsing card border (`animate-attention-card-pulse`), and tinted background.
   - **Action-required predicate:** `displayStatus` in `{'CI failing', 'Merge conflicts', 'Changes requested'}` OR (`displayStatus` is unset AND `zone(status) === 'action'`).
   - **Suppression overrides:** `displayStatus === 'Closed without merge'` forces static `exited` styling; `status === 'exited'` forces passive dot.

2. **Sidebar Attention & Command Palette Ranking `[observed]`:**
   - Sidebar classifier maps sessions into `'input' | 'attention' | 'review' | 'ready' | 'merged' | null`:
     - Returns `null` immediately for `Terminated`, `terminated`, `Closed without merge`.
     - `'input'` if input-required predicate holds.
     - `'attention'` for `CI failing`, `Merge conflicts`, `Changes requested` (or raw `ci_failed` / `changes_requested` when `displayStatus` absent).
     - `'review'` if in `needs_review` column (excluding `Waiting on base PR` and `Draft`) or in `validating` with `Review failed`.
   - Command Palette (`Ctrl/Cmd+K`) builds an **Attention** group (capped at 5 items when search query is empty) containing sessions whose classification is `input`/`attention` (**rank `0`**) or `review` (**rank `1`**), sorted by rank ascending then `lastInteractionAt` / `lastUserMessageAt` descending.

3. **Orchestrator Child Worker Attention (`SessionInspector`) `[observed]`:**
   - Classifies child sessions into 6 ordered groups: `needs_you`, `working`, `in_review`, `ready`, `idle`, `done`.
   - `needs_you` assigns explicit **urgency levels (4 → 1)**:
     - **Urgency 4 (`question` / `blocked`):** `status === 'needs_input'` or `activity.state` in `{'waiting_input', 'blocked'}`.
     - **Urgency 3 (`startup_failed`, `ci_failing`, `changes_requested`, `conflicts`):** terminated runtime with `startupError`; open/draft PR with `ci === 'failing'` or `status === 'ci_failed'`; `status === 'changes_requested'` or PR `review === 'changes_requested'`; PR `mergeability === 'conflicting'`.
     - **Urgency 1 (`capacity`):** `!isTerminated && startupError.code === 'capacity_unavailable' && runtimeState !== 'terminated'`.

4. **System Tray Attention (`oo.tray.setAttentionState`) `[observed]`:**
   - Selects all **non-orchestrator** sessions (local + cloud) where `zone(session)` is `'action'` OR (`zone(session) === 'merge'` AND `status !== 'merged'`).
   - Sends `{ projectId, projectName, sessionId, title, zone }` array via preload IPC whenever the JSON-serialized list changes.
   - Main-process tray icon/menu presentation and OS badge rendering are `[unknown]` (not inspected in renderer chunks).

5. **Shell Terminal Agent Unseen-Done Badge `[observed]`:**
   - A dedicated WebSocket channel (`ch: 'shell-agents'`) on `/mux` tracks interactive terminal agents (`working` | `idle` | `waiting`).
   - When an agent transitions from `working` to `idle`, `unseenDone[handleId]` becomes `true` until the user focuses that tab (`markSeen`).

### 1.4 Real-Time State Synchronization & Invalidation `[observed]`

| Transport / Mechanism | Endpoint / Cadence | Behavior |
|---|---|---|
| **Primary Local/Remote SSE** | `GET /api/v1/events` (`?after=latest` on switch/reconnect) | Listens to `session_created`, `session_updated`, `pr_created`, `pr_updated`, `pr_check_recorded`, `pr_session_changed`, `pr_review_thread_added`, `pr_review_thread_resolved`, `review_run_created`, `review_run_updated`, `background_tasks_changed`, `cursor`, `heartbeat`. |
| **SSE Stall & Backoff** | `35 s` silence watchdog; exponential backoff | Forces reconnect if `heartbeat` stops for `35 s` on the active daemon. |
| **Batch Debounce** | `150 ms` fast / `5,000 ms` slow | Coalesces bursts into React Query invalidations (`workspaces`, `sessions`, `session-usage`, `session-reviews`, `agent-models`, `background-tasks`). Low-priority `session_updated` events use the `5 s` bucket; conversation/interface transitions flush on `150 ms`. |
| **Workspace Fallback Poll** | `15 s` steady / `300 ms` checking | Active while any session has `statusReadiness === 'checking'`. Remote hosts fall back to `2 s` full polling while SSE is disconnected. |
| **Cloud Session Stream** | `GET /api/cloud/v1/orgs/{orgId}/sessions/{id}/events` | Bridged SSE stream via Electron `cloudCp` preload with sequence-cursor dedupe and read-back pagination (`30 s` wait cap, 5 pages). |

---

## 2. Task Board Columns, Card Model & Adapter Rules

### 2.1 Column Model & Mapping `[observed]`

The board defines **5 canonical columns**, rendering **4 active columns** side-by-side (`min-w-[64rem]`, 4-column CSS grid) and relegating the 5th (`archive`) to a footer trigger (`Archived sessions (N)`) and standalone `/sessions` route:

| Column ID | Label | Accent / Glow | Status & Fallback Mapping Rule |
|---|---|---|---|
| `building` | **Building** | `--color-status-working` (pulsing dot) | Explicit `kanbanColumn === 'building'`, OR fallback when `zone === 'working'` (`working`, `idle`), OR local `no_signal` override (`!cloud && (status === 'no_signal' \|\| displayStatus === 'No signal')`). |
| `validating` | **Validating** | `--color-status-validating` | Explicit `kanbanColumn === 'validating'`, OR fallback when `zone === 'pending'` (`review_pending`, `pr_open`, `draft`). |
| `needs_review` | **In review** | `--color-status-in-review` | Explicit `kanbanColumn === 'needs_review'`, OR fallback when `zone === 'action'` (`needs_input`, `exited`, `no_signal` [cloud], `ci_failed`, `changes_requested`, `commented`, `unknown`). |
| `ready` | **Ready** | `--color-status-ready` (dot glow) | Explicit `kanbanColumn === 'ready'`, OR fallback when `zone === 'merge'` (`merged`, `approved`, `mergeable`). |
| `archive` *(hidden from grid)* | **Archive** | `--color-status-terminated` | Explicit `kanbanColumn === 'archive'`, OR `status === 'terminated'`. Accessed via footer modal or `/sessions`. |

### 2.2 Board Filtering, Adapter Normalization & Sorting `[observed]`

1. **Session Exclusion (`SessionsBoard`):**
   - Orchestrator sessions (`kind === 'orchestrator'` or ID ending in `-orchestrator`) are **excluded** from the Kanban board.
   - Terminated sessions (`isTerminated === true`) are **excluded** from the 4 active columns and counted in the Archive footer button.
   - Imported sessions awaiting resume (`needsResume === true && !isTerminated`) are **excluded** from the active board.
2. **Search Filtering:** Case-insensitive space-separated token AND-match over `[title, id, branch, ...prs.map(p => '#' + p.number)]` with React `useDeferredValue`.
3. **In-Column Card Ordering:** Cards inside each column sort by **`needsAttention` (`Bl || Vl`) descending** (attention-needing cards pinned to the top of their column), then **`updatedAt` descending**.
4. **Card Surface Modes:** `SessionsBoardAdapters` provides three card wrappers over the shared `SessionLinkPreviewCard` component:
   - **Active Board Card (`vr`):** Full interactive hover/focus prefetch (`100 ms` hover delay), right-click context menu, live PR/CI query (`15 s` remote poll + cloud `scm.updated` SSE), artifact links, participant presence stack, share button, and archive button.
   - **Static Preview Card (`yr`):** Non-interactive, `live={false}`, `still={true}` for link previews.
   - **Archived Card (`br`):** Hides `Terminated` badge (`plainSurface: true`), exposes **Restore** (hidden if `movedTo`, `cloud.movedAway`, or `SESSION_CONTENT_EXPIRED`) and **Delete** actions, plus branch copy action and move-destination banner.

### 2.3 Card Data Model `[observed]`

| Card Region | Fields & Rendering Rules |
|---|---|
| **Tag & Header** | Optional `SessionOwnerTag` (`cloud.requestedBy`); provider avatar (`harness`); 2-line clamped `title`; overlay actions (participant avatars, Share, Archive/Restore/Delete). |
| **Branch & Issue** | `branch` hidden if `branch === title`, `branch === id`, or `branch === 'session/' + id`; displays animated shimmer (`Generating/Naming/Preparing branch…`) while `branchNaming` or worktree provisioning is in flight. `trackerIssue` parses `github:owner/repo#n`, `gitlab:group/repo#n`, URLs, or project-relative `#n`. |
| **Pull Requests (`prMix`)** | Groups PRs by state (`open`, `draft`, `merged`, `closed`), splits PRs with unresolved reviewer comments (`> 0`) into individual rows showing reviewer avatars + unresolved count, and collapses overflow behind a `+N more` toggle. When multiple PRs exist in heterogeneous states, `prMix` sorts buckets by severity (`ciFailing > conflicts > changesRequested > awaitingReview > draft > waitingOnBase > approved > mergeable`) and shows a compact secondary summary (`lead · detail`). |
| **Artifacts** | Only shown when `outputType` is `'artifact'` or `'pr_artifact'`; sorted newest-first (`updatedAt`), top `2` shown inline (expandable to `10` with hover snapshot preview after `300 ms`), plus `"Open in inspector"` when `> 10`. |
| **Footer** | Left: status indicator (spinner for active work/reviewing, `Checking…` / `Unable to verify` / `statusPresentation` override / `prMix.lead` / `displayStatus` / `status`). Right: optional resource usage (`RSS` + `CPU%` if active, gated by `developerMode && diagnostics`), token/cost usage slot, and relative `updatedAt`. |

---

## 3. Orchestrator, Participants, Delegation & Ownership Model

### 3.1 Agent & Session Roles `[observed]`

- **Project Orchestrator (`kind === 'orchestrator'`):** One primary coordinator per project (newest non-terminated orchestrator wins; duplicates trigger a `duplicates` notice; mismatch against `project.orchestratorAgent` triggers `agent_setting_changed` restart banner).
  - **V1 vs V2 Experience:** Controlled by `settings.orchestratorMode`. In `v2`, clicking a project opens `/orchestrators/$orchestratorId` (`BotChatSurface` + `BotPanel` with an optional `?panel=1` side panel); otherwise `/orchestrators/$orchestratorId` redirects to the project Kanban board (`/projects/$projectId`).
- **Workers (`kind === 'worker'`):** Task sessions visible on the Kanban board, spawned directly by the user or delegated by an orchestrator/bot.
- **Standalone Bots (`kind === 'bot'`):** Dedicated personal/project bots routed via `/bots/$botId` and rendered in a dedicated sidebar bots rail (`data-sidebar-bots-rail`). Sessions spawned by a bot inherit `parentSessionId` and are tagged `botWorker: true` during DTO normalization.

### 3.2 Delegation & Subagent Tracking `[observed]`

- **Spawn Mechanism:** Parent sessions emit `ao_action` timeline activities (`action: 'session.spawned'`, `subagent: true`, `targetSessionId`, `displayName`, `harness`) and invoke MCP tools (`ao:subagent_start`, `subagent_report`).
- **Live Subagent Reconciliation (`pw` / `fw` in `AgentSelectMenuItem`):** The UI hides raw `ao:subagent_start` completion boilerplate and synthesizes live sub-step entries (`run`, `report`) by joining each `session.spawned` activity with the target child session's live DTO:
  - Child `isTerminated || provisionState === 'failed' || displayStatus === 'Interrupted'` → `stopped` (`cancelled` unless a terminal report exists).
  - Child `status === 'needs_input'` → `waiting`.
  - Child `provisionState === 'provisioning' || activity.state === 'active'` → `working`.
  - Otherwise → `done` (with `report` body if `subagent_report` recorded `done` or `stuck`).
- **Orchestrator Child Management (`SessionInspector`):** For cloud orchestrators (`kind === 'orchestrator'`), `listSessionChildren(orgId, sessionId, { limit: 100 })` is polled every **`5 s`**. The inspector groups children by attention (`needs_you` first), lets the operator filter by text/repo/PR, jump directly to a child session, send a message (`sendSessionMessage`), or terminate (`deleteSession`) a child worker.
- **Session Forking (`SessionOwnerTag`):** Supports per-turn or session-level forking (`POST /api/v1/sessions/{sessionId}/fork` with `clientRequestId` idempotency key, or cloud `forkSession` gated by `session-fork` org feature). Pre-flight capability check (`GET .../fork-options`) returns `allowed`, `anyTurn`, `turnIds[]`, `refusal`, or `forkedFrom.textHandoff` (when forked via text summary instead of native transcript).

### 3.3 Ownership, Multi-User Presence & Sharing `[observed]`

- **Requested-By Attribution (`SessionOwnerTag`):** Displays `"<name>'s session"` pill on cards when `session.cloud.requestedBy` is present.
- **Live Collaboration Presence (`useSessionParticipants`):**
  - Batches active (non-terminated) cloud session IDs per `orgId` in chunks of **`100`**, polling `listSessionParticipants` every **`3,000 ms`**.
  - Derives per-viewer state from composer lock ownership: `composer.holder.userId` → `working`, `composer.waitlist` → `waiting`, other `viewers` → `idle`.
  - Sorts participants by `working < waiting < idle`, then `present`, then index; renders up to 2 stacked avatars + `+N` overflow badge on cards/headers. If another participant (`userId !== me`) is `working` and the session has no overriding `statusPresentation`, the board card displays `"<name> is working"`.
- **Access Grants & Sharing:** Supports `project`-wide (`wholeProject`) and single-`session` sharing with `email` or `teamId` subjects, roles `viewer` (`modeCap: 'read-only'`) or `editor` (`modeCap` in `{'read-only', 'standard', 'trusted'}`), optional `deniedCommands`, and `leaveShare` cleanup.
- **Cross-Environment Migration (`Pf` / `Rf`):** Moves sessions Local ↔ Cloud ↔ Remote Host via an idempotent 4-step pipeline (`stop` via `/exit-agent` → `export` manifest + handoff note + optional gzipped transcript/sidecar → `import` via `createSession` or `/api/v1/sessions/move/import` → `complete` / delete source). Handles transient `MOVE_IN_PROGRESS`, `MOVE_TURNS_QUEUED`, `INTERFACE_TRANSITION_IN_PROGRESS`, and unsettled-create recovery states (`settle` / `abandon` / `resume-agent`).

---

## 4. Threads, Sessions Index & Navigation Hierarchy

### 4.1 Route & Workspace Topology `[observed]`

- **Top-level Shell Routes:** `/` (Home / default board), `/automations`, `/artifacts`, `/threads`, `/usage`, `/sessions` (standalone archive), `/projects/$projectId`, `/projects/$projectId/sessions/$sessionId`, `/orchestrators/$orchestratorId`, `/bots/$botId`, plus `/host/$hostId/...` mirrors for paired remote machines.
- **Workspaces & Scratchpad:** Local sessions belong either to a registered project (`workspaceId`) or the synthetic scratchpad workspace (`__standalone__`), always sorted last.

### 4.2 Sidebar Grouping, Pinning & Ordering `[observed]`

- **Zustand Persistence (`localStorage`):** Persists `groupBy` (`'none' | 'projects' | 'folders'`), `density` (`'compact' | 'detailed'`), user-defined `folders` (`{ id, name, sessionKeys[] }`), `collapsedFolderIds`, `projectOrder`, `pinnedProjectIds`, `sessionOrders` (`{ pinned[], rest[] }` per workspace), `orchestratorProjectIds`, `orchestratorDensity`, and `orchestratorSort`.
- **Session Pinning & Ordering (`pS` / `fI`):**
  - Pinned sessions (`isPinned && !isTerminated`) always render above unpinned sessions, sorted by `pinnedAt` descending and reconciled against custom drag order (`sessionOrders.pinned`).
  - **Optimistic & Resilient Unpin:** Local/remote pin mutations hit `POST`/`DELETE /api/v1/sessions/{sessionId}/pin` (cloud uses `setSessionPinned`). Failed remote-host unpins are persisted locally in a retry store and retried (`60 s` per-session cooldown) whenever `remote-workspaces` refreshes.
  - **Smart Arrival Placement (`fI`):** In project view with no custom order, newly arrived unpinned sessions and urgent sessions (`input` / `attention`) bubble to the top of the unpinned list unless doing so would displace an existing non-urgent item during active viewing.

### 4.3 Threads (`_shell.threads`) & Standalone Archive (`_shell.sessions.index`) `[observed]`

- **Threads View (Feature-Gated):**
  - Cloud-backed comment/aside inbox with **`Open`** and **`Resolved`** tabs, **`Unread only`** toggle, and live unread badge count in both the sidebar nav item and filter bar.
  - Each row renders `sessionTitle`, `projectName`, `lastActivityAt`, unread dot, quoted text anchor (or fallback anchor type: agent answer / steer / tagged message), `lastComment` preview, up to 3 participant avatars, `commentCount`, `Sent to agent` pill, `Session ended` pill, and `Muted` indicator.
  - Selecting a thread opens `AsidePane` split-screen; if the thread leaves the filtered list while open, it falls back to `getSession` (`staleTime: 60 s`) to preserve title/termination state.
- **Standalone Sessions Archive (`/sessions`):**
  - Displays archived/terminated sessions in a grid using the Archive card adapter (`br`).
  - **Restore:** `POST /api/v1/sessions/{sessionId}/restore` (or cloud `restoreSession`). If `restoreMode === 'saved_prompt'`, shows a notification explaining native resume was unavailable and a new conversation started from the saved prompt. If `SESSION_NOT_RESUMABLE`, opens the `MovedToCloudNote` recreate flow.
  - **Permanent Delete:** `DELETE /api/v1/sessions/{sessionId}?cleanup=true[&keepArtifacts=true]`.

---

## 5. Automations & Recurring Triggers

### 5.1 API Surface & Hybrid Local/Cloud Model `[observed]`

| Operation | Local Daemon Endpoint | Polling / Cache Behavior |
|---|---|---|
| List automations | `GET /api/v1/automations?limit=100&cursor=` | Cursor-paginated full fetch; polls every **`15 s`** (`queryKey: ['automations']`). |
| Create / Update / Delete | `POST /api/v1/automations`, `PATCH`/`DELETE /api/v1/automations/{id}` | `PATCH` applies optimistic cache update with rollback on error. Standalone mapped to `projectId: ""`. |
| Manual Trigger | `POST /api/v1/automations/{id}/run` | Invalidates `['automations']` on settle. |
| Run History | `GET /api/v1/automations/{id}/runs?limit=100` | Polls every **`15 s`** while automation detail pane is open. |

Cloud automations merge seamlessly into the same list (`key: 'local:' + id` vs `'cloud:' + id`) via `useCloudAutomations`, adding cloud-specific fields (`branch`, `disabledReason`, `subscribed`, `canEdit`, `hookUrl`, `hookSignatureHeader`, `maxRuntimeMinutes: 60`, `mode: 'trusted'`, `deleteSessionOnComplete`).

### 5.2 Automation Schema & Schedule Formats `[observed]`

- **Core Fields:** `id`, `projectId`, `displayName`, `prompt`, `harness` (agent), `model`, `mode`, `effort` / `reasoningEffort` (`none`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`, `ultra`), `timezone` (IANA string, defaults to local `Intl` timezone or `'UTC'`), `enabled`, `trigger` (`'schedule'` | `'call'`), `rrule`, `hookKey` (local) / `hookUrl` + `hookSignatureHeader` (cloud), `continueSession` (local: reuse vs fresh session per run), `nextRunAt`, `createdAt`, `latestRun`, `activeRun`.
- **Schedule Grammar (RFC 5545 RRULE Subset):**
  - **UI Presets:**
    - `daily`: `FREQ=DAILY;BYHOUR=H;BYMINUTE=M;BYSECOND=0`
    - `weekdays`: `FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR;BYHOUR=H;BYMINUTE=M;BYSECOND=0`
    - `weekly`: `FREQ=WEEKLY;BYDAY=<MO..SU>;BYHOUR=H;BYMINUTE=M;BYSECOND=0`
    - `custom`: supports `daily`, `weekdays`, `weekly`, and `monthly` (`FREQ=MONTHLY;BYMONTHDAY=1..31;BYHOUR=H;BYMINUTE=M;BYSECOND=0`).
  - **Legacy Preservation:** Existing 2-line `DTSTART` / `DTSTART;TZID=` + `RRULE:` rules or rules using `INTERVAL=` are preserved verbatim in `legacyRaw` unless edited.
  - **Client Preview (`Ft`):** Scans up to `366` days forward in local browser time to preview the next occurrence; authoritative `nextRunAt` comes from the daemon/cloud backend.
- **Built-in Templates (3):**
  1. `daily_pr_review_v1` — Weekdays 09:00 (`pr_review`, up to 5 open non-draft PRs, strict read-only + anti-prompt-injection instructions).
  2. `daily_issue_triage_v1` — Daily 09:15 (`issue_triage`, rolling 24 h window, up to 20 issues, read-only).
  3. `weekly_release_notes_v1` — Fridays 16:00 (`release_notes`, rolling 7-day window, up to 100 merged PRs, read-only).

### 5.3 Run History, States & Controls `[observed]`

- **Item Status Dot:** `paused` (`!enabled`), `failed` (`enabled` and latest run `failed`), `ran` (`enabled` and `latestRun` present), `waiting` (`enabled`, no runs yet).
- **Run Entry Fields:** `id`, `status` (`pending`, `completed`, `failed`, etc.), `scheduledFor`, `startedAt`, `finishedAt` (computes elapsed duration when `completed`), `manual` / `trigger === 'manual'`, `errorMessage`, `sessionId` (navigates to `/sessions/$sessionId`).
- **List & Detail Controls:** Filter by status (`all` | `enabled` | `paused`), project dropdown, and search text; sort by `nextRun` (enabled first, earliest `nextRunAt` first), `name`, or `created`; inline Enable/Pause switch, Run Now button (disabled while `activeRun` or `pending`), Edit, Delete, and Cloud Subscribe toggle.

---

## 6. Notifications, Audio/Badge & Usage Summaries

### 6.1 Local Notification Stream & Store `[observed]`

- **REST + SSE Architecture:** Paginated queries (`['notifications', 'history', 'unread' | 'all']`, `limit=100`) paired with `EventSource` on `/api/v1/notifications/stream`.
- **Stream Events:** `notification_created`, `notification_resolved`, `notification_deleted`, `notification_cleared`, `notification_read_changed`.
- **Coherence & Deduplication:**
  - `unresolvedCount` tracks notifications where `type` is in `{'needs_input', 'ready_to_merge'}` and `!resolvedAt`.
  - Delete operations record an `optimistic` entry (up to `256` confirmed IDs retained) so stale SSE/query races do not resurrect deleted items; `notification_cleared` checks `(clearEpoch, clearSequence)` monotonicity before wiping cached pages.
  - **Watched Suppression (`Ue`):** When a `needs_input` notification arrives for the currently focused session (`visibilityState === 'visible' && document.hasFocus()`), `watched: true` is forwarded to `desktop.notifications.show(...)`, letting the main process suppress/hold out redundant OS toasts (and log `ao.notifications.sent` with `held_out`).

### 6.2 Cloud Notifications & Preferences `[observed]`

- **Dual-Mode Cloud Inbox:** Prefers user-wide `/api/cloud/v1/me/notification-events` SSE stream + `listMyNotifications`; if `404/405/501`, caches `unsupported` in `localStorage` (`ao.cloudInboxSupport:<base>`) and degrades to org-scoped `/api/cloud/v1/orgs/{orgId}/notification-events`.
- **Client Clear Watermarks:** `localStorage` key `ao.cloudNotifications.cleared:<base>:<scope>:<userId>` stores `{ before, ids }` (capped at `200` IDs); an item resurfaces only if `updatedAt` exceeds its watermark.
- **Auto-Read on Visit:** Opening a session automatically marks unread `mentioned` and `aside_reply` notifications for that `sessionId` as read.
- **Preferences Store (`Dr`):** Persists `enabled` (master toggle) and `filters` (`mutedKinds[]`, `mutedSources[]`) via `desktop.uiSettings.set` with optimistic UI and monotonic request-ID rollback on failure. Covers **12 notification kinds:** `needs_input`, `agent_completed`, `agent_failed`, `pr_opened`, `review_completed`, `review_changes`, `ready_to_merge`, `merge_requests`, `pr_merged`, `pr_closed`, `automations`, `other`.

### 6.3 Audio, Badges & Usage Summaries `[observed]`

- **Notification Audio:** `index` registers `desktop.notifications.onPlaySound(...)`, instantiating `new Audio(notificationMp3Url)` and reporting failures (`desktop.notifications.reportSoundFailure()`) if audio playback or autoplay throws. Exact trigger conditions (e.g., sound toggle gating, focus suppression) live in main process `[inferred]`.
- **In-App Badges:** Sidebar renders numeric unread count on `Threads` (`bg-status-working` dot/pill), numeric count on `Artifacts`, and archived session count on Board footer.
- **Usage & Resource Summaries:**
  - `useSessionUsageSummaries`: `GET /api/v1/usage/sessions[?projectId=]` returns a `Map<sessionId, summary>`; local queries invalidate via SSE (`session-usage`), while remote-host queries poll every **`15 s`**. Consumed in `SessionMemoryPanel`.
  - `useSessionMemory`: `GET /api/v1/usage/sessions/memory[?projectId=]` (enabled only when `developerMode && diagnostics`) polls every **`60 s`** (or **`2 s`** while diagnostics panel is mounted), feeding card resource chips (`rssBytes`, plus `cpuPercent` when `activity.state === 'active'`, and severity `tone`).

---

## 7. Engineering Takeaways for Rivytt (P08, P12, F20–F23, F33) & Open Unknowns

### 7.1 Concrete Recommendations Mapped to Rivytt Roadmap

| Rivytt Target | Adopt from Orchestrator | Avoid / Adapt for Rivytt |
|---|---|---|
| **P08 · F23** *(Board, Pinned, Attention, Notifications)* | **Pure fact-derived attention (`needsInput` / `attention`) + 4-column projection:** Keep `status`, `activity`, and `kanbanColumn` as clean Core facts and derive `"Needs you"` + tray state deterministically in a shared selector/projection module (`src/scheduler/` + `ui/src/run-state.ts`). Adopt **watched-session toast suppression** (`visibilityState && hasFocus`) and **SSE + debounce batching** (`150 ms` / `5 s`) so board/tray updates feel instant without query storms. | **Avoid** 26 overlapping `displayStatus` strings and 4 slightly divergent attention classifiers (`Fl`, `Il`, `tR`, `bb`); unify into one canonical attention predicate + urgency enum in Core. **Keep** Rivytt's single-user local pin/order store without multi-host unpin retry queues until P13. |
| **P08 · F20, F21** *(Delegation, Handoffs, Review)* | **Unified parent/child activity timeline + urgency-sorted child inspector:** Track spawned child tasks via structured `spawned` / `report` events (`parentSessionId`) and sort children by `needs_you` urgency (`question/blocked > failed/ci_failing > capacity`) rather than chronological order alone. Support **explicit checkpoint fork** (`forkSession` with `turnId` + capability pre-check) before attempting live in-flight steering. | **Avoid** Orchestrator's complex `orchestratorMode` v1/v2 split, separate `bots` rail, and heavy 4-step cross-cloud move state machine (`Pf`/`Rf`) in P08. Keep delegation to Rivytt's bounded two-worker pair with explicit scope approval and frozen integrated candidate checks. |
| **P08 · F22** *(Usage, Cost, Resource Summaries)* | **Single `/usage/sessions` map hook + SSE invalidation** (not per-card polling) for token/cost/quota summaries, keeping process RSS/CPU telemetry gated behind diagnostics flags (`2 s` active / `60 s` idle). | **Avoid** silent model/provider switching; surface quota/capacity errors explicitly as `needs_you` (`capacity`) items requiring user choice. |
| **P12 · F33** *(Scheduled Checks, Templates, Run History)* | **RFC 5545 RRULE subset + IANA timezone + `continueSession` vs `fresh` flag + read-only prompt templates:** Store canonical RRULE strings (`DAILY`, `WEEKLY;BYDAY`, `MONTHLY;BYMONTHDAY`) alongside explicit IANA `timezone`, `nextRunAt`, `trigger` (`schedule` vs manual/hook), and per-run `sessionId` links. Enforce read-only safety instructions on built-in PR/issue/release templates. | **Avoid** auto-enabling `mode: 'trusted'` on scheduled runs (Orchestrator forces `trusted` on cloud automations); Rivytt P12 must keep **scoped, pre-approved rights**, strict **no-catch-up-spend** after shutdown, and one-intent-per-instant idempotency in Core's trigger ledger. |

### 7.2 Open Unknowns `[unknown]`

1. **Daemon-side RRULE evaluation & missed-run policy:** Exact DST handling, misfire/catch-up windows, and trigger deduplication inside `ao.exe` (`teambition/rrule-go`) were not inspected.
2. **Main-process tray & notification arbiter:** `desktop.tray.setAttentionState`, `desktop.notifications.show` (`heldOut` experiment/suppression logic), and exact conditions calling `onPlaySound` live in Electron `main.js` and were not analyzed here.
3. **Backend SSE event payloads & `kanbanColumn` persistence:** Whether the Go daemon computes `displayStatus` and `kanbanColumn` purely in-memory or persists column overrides in SQLite is unknown from renderer chunks alone.
4. **Cloud Control Plane & `BotPanel` internals:** `BotPanel-CUahdf7V.js` and `useCloudAutomations-DlEud2Sr.js` were not present in the extracted chunk subset; exact cloud automation quota/billing enforcement and bot-to-worker prompt-forwarding contracts remain unverified.
