# 02 · Session Chat, Streaming, Composer & Diagnostics Spec

Clean-room behavioral specification derived from static analysis of extracted renderer assets (`useConversation`, `SessionChatSurface`, `TurnSettingsBar`, `SessionMemoryPanel`, `useSessionMemory`, `ComposerArtifactPicker`, `chat-file-reference`, `mentionSuggestions`, `OrchestratorStartingChat`).

**Provenance labels used throughout:**
- **`[Observed]`**: Directly evidenced in the nine extracted renderer chunks.
- **`[Derived]`**: Synthesized across multiple observed client behaviors or state transitions within the nine chunks.
- **`[Inferred]`**: Architectural inference about server/daemon behavior or omitted chunks from client expectations.
- **`[Unknown]`**: Behavior implemented outside the nine extracted chunks (for example, daemon backend or unextracted renderer chunks such as `index-DhVK6i9C` and `AgentSelectMenuItem-GxgGrNpx`).

---

## 1. Conversation & Stream Architecture

### 1.1 Transport Surfaces & Endpoints

| Surface | Transport & Endpoint | Direction / Semantics | Provenance |
|---|---|---|---|
| Conversation snapshot & tail | `GET /api/v1/sessions/{sessionId}/conversation` | Query params: `limit`, `outputLimit`, `beforeSequence`, `afterSequence`, `settledThrough`, `settledDigest`. Initial local `limit=30`, older `limit=200`; initial remote `limit=30`, older `limit=100`; `outputLimit=512` (`64` for compact). | `[Observed]` |
| Conversation find & reveal | `GET /api/v1/conversations/{conversationId}/find`, `GET /api/v1/conversations/{conversationId}/find-window?sequence=` | Full-text search and windowed jump-to-sequence when target message is outside loaded pages. | `[Observed]` |
| Primary live event stream | `Mn(sessionId, hasSnapshot, hostId)` imported from unextracted `index-DhVK6i9C`; `/api/v1/events` present in OpenAPI path catalog. | Subscribes to daemon session/conversation invalidations; triggers `Hi` (local) or `Pi`/`bi` (remote) incremental tail refresh. Exact wire frame schema & client 50 ms batching (if any) are outside the 9 chunks. | `[Observed]` / `[Unknown]` |
| Side-chat live stream | `EventSource` at `/api/v1/sessions/{sessionId}/conversation/side-chats/{sideId}/events` | Listens for `changed` and `snapshot` SSE events; adaptive polling (`3000 ms` with active `EventSource`, `500 ms` fallback). | `[Observed]` |
| Cloud session SSE & history | `GET /orgs/{orgId}/sessions/{sessionId}/events?after={cursor}` (`Accept: text/event-stream`) & `GET /orgs/{orgId}/sessions/{sessionId}/chat-events` | Custom `ReadableStream` SSE parser normalizing `\r\n` / `\r` to `\n`, splitting on `\n\n`, parsing `id`, `event`, and `data` JSON payloads; aborts and reports malformed frames. | `[Observed]` |
| Terminal & shell-agent mux | `WebSocket` at `{wsBase}/mux` | Multiplexed channels: `terminal` (`open`, `attach`, `opened` with `replayBoundary`, `replay-end`, `data` base64 chunked at `32 KiB`, `resize`, `close`, `error`, `exited`), `shell-agents` (`subscribe`, `snapshot` with `working`/`idle`/`waiting`, `5000 ms` reconnect delay), and `system` (`ping` every `20,000 ms`). | `[Observed]` |
| Agent prewarm & prompt suggestion | `POST /api/v1/agents/{agent}/chat/prewarm`, `POST /api/v1/sessions/{sessionId}/conversation/prompt-suggestion` | Prewarm fires on pending harness switch; prompt suggestion runs when idle, completed, and focused, retrying `CHAT_PROMPT_SUGGESTION_BUSY` up to 2 times (`1000 ms` delay) and treating HTTP `409` as controller state change. | `[Observed]` |

### 1.2 Cursor, Replay, Settled Digest & Gap Handling

1. **Cursor selection (`ri` / `ii`)** `[Observed]`:
   - The incremental tail cursor `afterSequence` is not blindly `latestSequence`. It walks backward over active items and computes the minimum of `sequence - 1` across any `activity` item in `running`/`pending` state and any item belonging to a `queued` or `running` turn (plus the last turn with items).
   - For settled prefix verification (`di` / `fi`), the client computes a cursor `through` excluding any `running`/`pending` activity or `streaming` message, and computes a deterministic 64-bit FNV-style/hash digest `"{count}-{hiHex}{loHex}"` over `"{id}:{sequence}:{revision};"` for `(afterSequence, through]`.
2. **Incremental tail splice (`pi` / `yi`)** `[Observed]`:
   - Tail responses are accepted for surgical splice only if `response.afterSequence === requestedAfterSequence`, `conversationId`, `activeBranchId`, `compactedAt`, and `nativeForkAvailableAfterSequence` match, `!response.hasMoreBefore`, `response.latestSequence >= local.latestSequence`, and the local settled digest matches.
   - Splicing preserves immutable item references via structural equality (`_i` for items, `vi` for turns) so React trees do not re-render unchanged history.
   - Rejection guards: if a turn in `queued`/`running` or the last turn disappears from tail, if a `rolledBack` flag flips, if an earlier turn's state changes, or if a multi-turn `plan` activity appears without an existing item ID, splice aborts and falls back to a full `ei` snapshot reload.
3. **Coalesced invalidation & concurrency guards (`Hi`, `Pi`, `ki`)** `[Observed]`:
   - Local invalidations run through a single serialized async loop (`Hi`) per session that tracks re-invalidations (`o = true`) arriving mid-flight, waits for active `fetchNextPage` calls, checks `conversationId`/`activeBranchId` stability across the fetch, and merges with structural preservation.
   - Remote tail refreshes (`Pi`/`bi`) use a `dirty` bit to coalesce bursts without overlapping HTTP calls; `ki`/`Mi` retries up to `3` times if the tail races with another update, and preserves optimistic `settings` if a settings mutation (`ji`) is still pending.
   - Up to `20` older `running`/`pending` activities before `oldestSequence` or `afterSequence` are individually reconciled (`Di`) by single-item range queries (`beforeSequence = seq + 1`, `afterSequence = seq - 1`, `limit = 1`) and suppressed per `(id, revision)` until `controller.state` changes.
4. **Local & remote offline page caches** `[Observed]`:
   - Local snapshots persist in IndexedDB (`ao-local-chats` v2, store `pages`, key `[build.commit, sessionId]`) with a `1000 ms` debounce when `controller.state !== 'busy'` and `JSON.stringify(page).length <= 4 MiB` (excluding `orchestrator` sessions). On cold load, cached data hydrates `conversation-saved` only while the primary fetch has no data, rendering a read-only `savedCopy` overlay (`inert`) until live data arrives.
   - Remote snapshots persist in IndexedDB (`ao-remote-chats` v1, LRU capped at `50` entries, `1000 ms` debounce).

### 1.3 Batching, Backoff & UI Timers

- **State & poll timers** `[Observed]`:
  - Interface transition polling (`Un`): `250 ms` while live phase (`requested`, `preflighting`, `draining`, `source_stopping`, `source_stopped`, `target_starting`, `activating`), `1000 ms` while readiness pending (up to `10` attempts), backoff `[1000, 2000, 4000, 8000] ms` on consecutive failures (stops after 5 failures if not live, or immediately on 404/410/`SESSION_NOT_FOUND`).
  - Provider-switch unconfirmed readback: exponential backoff `min(30000, 1000 * 2^attempts) ms`.
  - Stop-turn confirmation latch (`fr`): `10000 ms` timeout before clearing local `stoppingTurn` UI lock if server confirmation hasn't arrived.
  - Open-elsewhere auto-recheck (`qv`): `30000 ms`.
  - Skills empty-list fast poll: `2000 ms` for the first `20000 ms`, then `60000 ms` (`staleTime=60s`, `gcTime=30m`).
  - Side-chat close-state poll: `2000 ms` + `visibilitychange`.
- **UI micro-timers** `[Observed]`:
  - Placeholder text crossfade (`bw`): `80 ms`.
  - Dictation token fade-in: `14 ms` per character stagger, `300 ms` settle window.
  - Auto-scroll hysteresis & smooth-scroll settle: `1500 ms` aim timeout (`_m`), `48 px` snap threshold (`hm`), `1800 ms` / `400 ms` / `250 ms` scroll timers.
- **Stream frame batching (50 ms)** `[Unknown]`: No `50 ms` token-delta batcher exists in the 9 inspected chunks; stream delta coalescing before query invalidation likely resides in the backend daemon or unextracted `index-DhVK6i9C`.

---

## 2. Message, Turn & Timeline Item Data Model

### 2.1 Conversation Snapshot & Controller Envelope `[Observed]`

Normalized by `Sa(raw)`:
- **Identifiers & cursors**: `conversationId`, `sessionId`, `harness`, `mode` (`chat` | `tui` `[Observed]`), `activeBranchId`, `branchedFromEarlierMessage`, `latestSequence`, `oldestSequence`, `hasMoreBefore`, `nativeForkAvailableAfterSequence`, `continueTurnId`, `compactedAt`, `title`, `supportsFileReferences`.
- **Controller state**: `controller.state` observed values: `ready`, `busy`, `connecting`, `recovering`, `hibernated`, `stopped` (note: `sr` treats `ready` and `busy` as active/connected).
- **Thread & account metadata**:
  - `threadState`: `{ status ('system_error' | 'closed' | ...), waitingOn, archivedAt, closedAt }`.
  - `account`: `{ authMode, planLabel, authenticationState ('required' | ...), authVerifiedAt, lastAuthFailureAt, lastAuthFailureReason, authFailureId, reauthRequiredAt, reauthReason }`.
  - `modelReroute`: `{ fromModel, toModel, reason, providerTurnId, at }`.
  - `mcpServers`: array of `{ name, status ('ready' | 'needs_signin' | 'failed' | ...), error, failureReason }`.
  - `capabilities`: string capability flags (`config_options`, `images`, `plan_mode`, `rollback`, `steer`, `resume`, `mcp_sign_in`, `mcp_toggle`).
  - `branchPoints`: `[{ turnId, position, total, previousBranchId, nextBranchId }]`; `branchMaterialization`: `{ strategy, replayTruncated }`.
  - `batchedDeliveries`: `[{ turnId, deliveredWithTurnId, steerActivityId }]`.

### 2.2 Turn Model `[Observed]`

Normalized per turn in `snapshot.turns`:
- **States**: `queued`, `running`, `completed`, `recovered`, `interrupted`, `failed`, `cancelled` (`Sr`).
- **Fields**: `id`, `state`, `providerTurnId`, `retryOfTurnId`, `anchorSequence`, `hasRetryAttempt`, `hasHumanPrompt`, `hasEventPrompt`, `errorMessage`, `failureCode` (e.g., `usage_limit`, `provider_key_missing`), `usageLimit: { resetsAt, autoResume, resumeError }`, `requestedAt`, `startedAt`, `completedAt`, `rolledBack`.
- **Turn outputs**:
  - `diff`: `{ files: [{ path, additions, deletions, status, oldPath, outsideWorkspace }], truncated }`.
  - `artifacts`: `[{ path, status }]`.
  - `plan`: `{ explanation, steps: [{ text, status, worked }], spansTurns, superseded }`.

### 2.3 Timeline Items (`kind: 'message' | 'activity'`) `[Observed]`

Every timeline item shares `{ kind, id, turnId, sequence, revision, createdAt }`.

1. **Message items (`kind: 'message'`)**:
   - **Roles**: `user`, `assistant` (plus system/steer projections handled via activities).
   - **Origins**: `human`, `provider` (plus `automation` observed on activity steers).
   - **Flags & provenance**: `text`, `streaming` (boolean), `editAvailable`, `continuation`, `authoredByUser`, `clientMessageId`, `senderSessionId`, `senderProjectId`, `senderDisplayName`, `asideId`, `authorName`, `delivery` (`accepted`, `held`, `failed`, `uncertain` on local echos).
   - **Content parts (`content[]`)**:
     - Discriminants observed: `excerpt` (quote with `annotationId`, `annotationOrder`, `text`, `comment`, `sourceConversationId`, `sourceMessageId`, `sourceRevision`, `snapshot`), `file_reference` (with `fileReference`, `annotationId`, `annotationOrder`), plus media/resource fields `mimeType`, `uri`, `name`.
2. **Activity items (`kind: 'activity'`)**:
   - **Activity kinds (`xr` + renderer branches)**:
     - `command`: shell/tool execution (`detail.command`, `detail.output`, icon/kind mapping `read`, `search`, `find`, `list`, `write`, `file-new`, `web`, `execute`).
     - `file_change`: file edit summary (`additions`, `deletions`, changed file list).
     - `plan`: turn or multi-turn plan (`spansTurns`, steps).
     - `reasoning`: model reasoning block.
     - `approval`: interactive permission prompt (`status: 'pending' | ...`, `requestId`, `decisions: [{ id, label, kind: 'allow_once' | 'allow_always' | 'reject_once' | 'reject_always' }]`). Pending approvals render in the composer dock (`co`), not inline in history.
     - `user_input` (mapped from `input` in side-chats): structured elicitation form (`input.message`, `input.url`, JSON schema `properties`, `inputResponse: { action: 'accept' | 'decline' | 'cancel', content }`). Pending prompts render in the composer dock (`lo`).
     - `usage`: usage/limit metadata.
     - `error`: error record.
     - `system`: lifecycle events (`detail.event` = `provider_switch` [optional `silent`], `context_reset`, `context.reset`, `orchestrator.v2`, `orchestrator.v1`).
     - `mcp_tool`: MCP tool call (including Canvas detection and generic tool icons).
     - `auto_review`: automated review decision checks.
     - `ao_action`: orchestrator control actions (`session.spawned`, `session.terminated`, compaction, etc.) with `detail.parentProviderItemId` tree nesting (`kh` cycle-safe tree builder).

---

## 3. Turn Lifecycle: Send, Stream, Queue, Steer, Interrupt, Retry & Drafts

```mermaid
stateDiagram-v2
    [*] --> LocalEcho : send() + Ar() single-flight lock
    LocalEcho --> PendingSend : POST /conversation/messages (or fresh-session / provider-switch)
    PendingSend --> Queued : response.state == "queued"
    PendingSend --> Running : turnId accepted & active
    PendingSend --> FailedOrDropped : error -> clear dispatch lock & drop echo
    Queued --> Running : promoted via /turns/{id}/steer or prior turn finishes
    Queued --> Cancelled : POST /turns/{id}/cancel
    Running --> Steered : POST /conversation/steer (in-flight)
    Running --> Interrupted : POST /conversation/interrupt (10s UI fence)
    Running --> Completed : terminal snapshot item
    Running --> Failed : error / usage_limit
    Failed --> Running : POST /turns/{id}/retry (or auto-resume PATCH)
```

### 3.1 Send, Single-Flight Locking & Optimistic Local Echos `[Observed]`
- `Ar(queryClient, key, clientMessageId, operation, sourceTurnId)` enforces a **per-session single-flight pending lock** (`conversation-dispatch-tracking`) so concurrent `send`, `retry`, or `edit` calls on the same session are rejected while `state === 'pending'`.
- Before the network call, `wr` appends an optimistic echo to `conversation-local-echos` tagged with `clientMessageId`, `queued` (if another turn is `running`/`queued` and controller is not `hibernated`), `backgroundWake` (if `hibernated`), `delivery` (`held` while waiting on session wake/readiness), and optional `providerSwitch` marker.
- If `resetContext` is true, sends route to `POST /api/v1/sessions/{sessionId}/conversation/fresh-session` with `queueWhenBusy: true` and `idempotencyKey`. If switching harnesses, sends route to `POST /api/v1/sessions/{sessionId}/provider-switch` with `X-AO-Provider-Switched: 1` header check and bounded readback (`Zi`).
- Echoes are acknowledged (`Mt`/`kr`) once `K.items` contains the matching `role='user'`, `origin='human'` item (except `backgroundWake` echoes still in `queued` state).

### 3.2 Queue Management & In-Flight Steering `[Observed]`
- **Queue dock (`queued-message-dock`)**: Displays queued turns with drag-and-drop reorder (`POST /conversation/queue/reorder` with optimistic cache swap `wa` and rollback on error), cancel (`POST /conversation/turns/{turnId}/cancel`), edit (`POST /conversation/turns/{turnId}/queue/edit` with `expectedRevision` and `retainedContent`), and promote-to-steer (`POST /conversation/turns/{turnId}/steer`).
- **In-flight steering**: Available only when capability `steer` is present, `!steerUnsupported`, and not checking/switching (`POST /conversation/steer` with `clientMessageId`, optional `attachments`, `recoverOnly`). Refusals (`CHAT_NO_ACTIVE_TURN`, `CHAT_INTERFACE_TRANSITION`, `CHAT_TURN_NOT_STEERABLE`, `CHAT_STEER_UNSUPPORTED`, `CHAT_STEER_TEXT_REQUIRED`, `CHAT_OPEN_ELSEWHERE`, etc.) are scoped to the exact `arrivedOn === sentOn` turn ID so stale refusal banners vanish when the turn transitions.

### 3.3 Interrupt, Retry, Edit, Branching & Rollback `[Observed]`
- **Interrupt**: `POST /conversation/interrupt` (optionally scoped to `turnId`). Deduplicated by `(sessionKey, turnId)` in `me.current` with a `10000 ms` fallback clear timer (`fr`). `CHAT_NO_ACTIVE_TURN` resolves cleanly (`false`).
- **Retry & Auto-Resume**: `POST /conversation/turns/{turnId}/retry`; usage-limit turns support `PATCH /conversation/turns/{turnId}/auto-resume` (`{ enabled }`) and a cross-harness switch hint (`cv`).
- **Human message edit & branches**: `POST /conversation/turns/{turnId}/edit` creates a new branch; switching branches uses `POST /conversation/branches/{branchId}/activate` (guarded against `CHAT_EDIT_BUSY`).
- **Rollback**: Two-step preview (`GET /conversation/turns/{turnId}/rollback`) reporting `filesRestorable`, `totalFiles`, `commitsSince`, and `planId`, followed by `POST /conversation/turns/{turnId}/rollback` (`{ restoreFiles, planId }`). `CHAT_ROLLBACK_FILES_CHANGED` warns the user to re-inspect before confirming.
- **Compaction**: `POST /conversation/compact` (`CHAT_COMPACTION_UNSUPPORTED`, `CHAT_COMPACTION_BUSY`).

### 3.4 Draft Risk & Preservation `[Observed]`
- Main composer drafts are scoped by `draftScope = { sessionId, incarnation }` and validated by `nc(draftScope)` before mounting; an `obsolete` incarnation blocks editing and alerts the user rather than overwriting newer session drafts. If draft persistence is unavailable, the React key switches from `:saved:` to `:memory:` (`[Observed]` in `OrchestratorStartingChat`), indicating in-memory-only fallback.
- **Side-chat draft & unconfirmed delivery ledger (`SessionChatSurface`)**: Side chats use serialized per-`(sessionId, sideId)` draft persistence (`PUT`/`GET .../side-chats/{sideId}/draft`). Before calling `POST .../messages`, the client writes `pendingDelivery` (with `clientMessageId`, `submitted`, and `request`) to the server draft and awaits `saveDraft`. On `CHAT_SIDE_IDEMPOTENCY_CONFLICT`, it inspects the snapshot for `clientMessageId`; on 5xx/408/429/network failure it marks `failure.kind = 'unconfirmed'`, keeps `pendingDelivery` in the draft, and blocks new questions until the user retries or cancels the unconfirmed delivery. Handoffs (`pendingCommand`) persist a `creationKey` and `destinationId` idempotency receipt before deleting the source draft.

---

## 4. Turn Settings: Model, Effort, Mode/Permissions & Capability Disabling

### 4.1 Config-Option Normalization (`Ce`, `Re`, `TurnSettingsBar`) `[Observed]`
- Settings arrive either from `GET /conversation/models` + `snapshot.settings` (legacy/static path) or dynamically from `GET /conversation/config-options` (preferred when `config_options` capability is set).
- `Ce(options, extractExecutionMode)` partitions dynamic options into `{ model, effort, executionMode, toggles, mode, extra }`:
  - **Model**: `category === 'model' || id === 'model'`. For `agy`, composite values `<base>-(minimal|low|medium|high|xhigh)` are split (`Le`) into a deduplicated model list plus a synthesized `ao-agy-model-effort` `thought_level` selector! For `claude-code`, model labels are normalized via `q`. Duplicate model entries sharing name/group/availability are collapsed into `aliases`.
  - **Effort**: `category === 'thought_level' || id === 'effort'`. Default middle-choice fallback (`R`) sorts `['none','off','minimal','low','medium','high','xhigh','max']` and picks the lower-median choice.
  - **Execution mode vs Permission mode**: `U` (`category === 'mode' || id === 'mode'`) splits `plan|agent|build` (and `ask` when `agent` exists) into `executionMode` (e.g., Plan Mode vs Agent Mode), keeping remaining permission modes in `mode`.
  - **Toggles**: `type === 'boolean'`, `id === 'thinking'` with binary on/off choices, or `fast` binary selects.
- **Serialized settings writes (`useConversation`)**: Both `PATCH /conversation/settings` and `PATCH /conversation/config-options/{configId}` chain writes onto a per-hook promise queue (`A.current.queue` / `h.current.queue`), stamp monotonic `write` counters and `controllerEpoch` fences, apply optimistic updates, and roll back only if `controllerEpoch` matches and no newer write superseded it.

### 4.2 Harness-Specific Permission Modes & Capability Disabling `[Observed]`
- Canonical modes: `default`, `accept-edits`, `auto`, `bypass-permissions`.
  - **Codex (`Ue`)**: Remaps `default` -> "Full access", `accept-edits` -> "Ask for approval", `auto` -> "Approve for me", `bypass-permissions` -> "Bypass permissions"; `At` swaps icon semantics between `default` and `accept-edits`.
  - **Antigravity (`Ve`)**: Filters out `bypass-permissions` (`Be.filter(nt)`).
  - **Hermes (`He`)**: `default` labeled as asking before file edits while shell commands run without asking.
- **Remembering permissions (`Si`)**: `PATCH`/`DELETE /api/v1/projects/{id}/permissions` (disabled for `__standalone__` workspace or before `config_options` finishes loading).
- **Disabling rules**:
  - Whole settings bar disables while `!agentResuming && (controller.state === 'connecting' || 'stopped')`, `modelsLoading`, `provisionState === 'provisioning'`, `controllerTransitioning`, `newWorkDisabled`, `settingsLocked`, `configPending`, or `rememberPermissionsPending`.
  - Individual model/effort/mode items disable via `unavailableReason` or `approvalModeLimits.unavailable` ("Not available for {model}", falling back with note if requested mode is unavailable).
  - Pending provider switches show `agentSwitch` selector, block unsupported modes (`agentSwitch.modeUnsupported`), and prewarm the target agent (`POST /api/v1/agents/{agent}/chat/prewarm`).

---

## 5. Composer Mentions, File References & Artifact Pickers

### 5.1 Lexical Composer Triggers & Chips (`mentionSuggestions`) `[Observed]`
- The composer runs Lexical (`AOChatComposer`) with custom `ComposerTokenNode` (`LC`, `type: 'composer-token'`) supporting kinds `image`, `link`, `person`, `team`, `session`, `file`, and `skill`.
- **Trigger parser (`qS(text, caretOffset)`)**: Scans backward to whitespace:
  - `/` (only when preceded by start-of-text or whitespace) opens `skill` (`slash_menu`).
  - `@` (preceded by start-of-text or whitespace) opens `file` (`mention_menu`).
- **Slash menu items (`/`)**: Built-in orchestrator feature chips (`feature:canvas` [gated by `offered.canvas`], `feature:browser`, `feature:computerUse` [gated by `offered.computerUse`], `feature:review`, `feature:artifact`, `feature:automation`, `feature:newSession`, plus `btw` for opening a side chat when side chats are available) merged with `GET /api/v1/sessions/{sessionId}/conversation/skills` (plus `remembered` fallback cache while loading).
- **Mention menu items (`@`)**: Combines workspace file paths (`GET /api/v1/sessions/{sessionId}/workspace/paths`, falling back to `GET /workspace/files` on `ROUTE_NOT_FOUND`, `30000 ms` staleTime), changed paths badge, active/recent workspace sessions (`[title](href)`), PR links (`#number`), and people/teams (`Cw` / `mention-candidates` in cloud).
  - **Ranking (`JS`, `XS`, `cC`, `mC`)**: Scores exact match (`+0`), prefix (`+1`), separator boundary `- _ / : .` (`+2`), and substring (`+3 + index/100`), capped at `50` items (`pC` mixed caps: bare `@` = 2 files, 2 sessions, 1 PR; typed `@q` = 5 files, 3 sessions, 3 PRs).

### 5.2 File References, Excerpts & Attachments `[Observed]`
- **Excerpts & inline annotations (`Jc`, `Br`, `Tv`)**: Selecting text in chat messages (`data-comment-anchor`, `data-comment-kind` in `user_message | steer | agent_message`, max `2000` chars) creates an `excerpt` annotation with CSS Custom Highlights (`ao-comment`, `ao-comment-active`, `chat-annotations`) and floating numbered pills (`1..N`).
- **File references**: `file_reference` parts appear in message `content[]` when `fileReferencesEnabled && snapshot.supportsFileReferences`; cloud resolves via `POST /orgs/{orgId}/sessions/{sessionId}/conversation/file-references/resolve`.
- **Binary attachments & leases (`useConversation`)**:
  - Staging uploads raw bytes to `POST /api/v1/attachment-uploads` (`application/octet-stream`, `10 MiB` constant `fn`, `12h` deduplication cache `pn`), then binds to session via `POST /api/v1/sessions/{sessionId}/attachments` (`draft: true` for drafts).
  - Drafts manage attachment lifetimes via `POST /api/v1/sessions/{sessionId}/attachments/leases` (`release` / `renew` arrays) to prune orphaned files without losing active/pending deliveries (`Ar`).

### 5.3 Artifact Picker (`ComposerArtifactPicker`) `[Observed]`
- **Menu & Browse Dialog**: `ArtifactMenuPanel` shows up to `6` recent and `3` shared artifacts (`8` max search results), with `Backspace` on empty search returning to parent menu and `Browse all` opening virtualized `ArtifactBrowseDialog` (filters: `all`, `thisSession`, `thisProject`, `shared`; time buckets: `today`, `thisWeek`, `earlier`; max selection `room`).
- **Fetch & size limits (`q`, `H`)**:
  - Local artifacts fetch via `cache: 'no-store'` with `30,000 ms` idle/stall timeout (`z`) and hard **`100 MiB` (`R`) cap** checked via both `Content-Length` and streaming byte count (`ARTIFACT_TOO_LARGE`, `ARTIFACT_READ_STALLED`).
  - Cloud artifacts mint short-lived access via `createSessionArtifactAccess`; shared artifacts use `cloudArtifact.fetchShared`.

---

## 6. Session Memory Panel & CRUD Flow

> [!IMPORTANT]
> **Critical Finding (`[Observed]`)**: Despite their names, `SessionMemoryPanel-CoTkpmZk.js` and `useSessionMemory-YQP8ducF.js` implement **host/session process RAM & CPU diagnostics and memory-pressure monitoring** — **NOT** conversational, semantic, or agent memory CRUD.

### 6.1 What `SessionMemoryPanel` & `useSessionMemory` Actually Implement `[Observed]`
- **Feature gating**: Enabled strictly when `developerMode && diagnostics` (`z()`) is true.
- **Endpoints & polling**:
  - `GET /api/v1/usage/sessions/memory` (optional `?projectId=`): returns `{ sessions, system, app, fetchedAt }`. Polls every `60,000 ms` passively, accelerating to `2,000 ms` (`N`) while the diagnostics panel is mounted (`F.count > 0` reference counter).
  - `GET /api/v1/usage/memory/pressure`: polls every `10,000 ms` (`G`), returning `{ pressureRaw, pressureSource }`. Crossing pressure thresholds immediately invalidates `['session-memory']`.
- **Pressure classification (`s`)**:
  - `psi`: `>20` -> `tight`, `>=5` -> `tight_soon`, else `fine`.
  - `memorystatus`: `>=4` -> `tight`, `>=2` -> `tight_soon`, else `fine`.
  - Other/percent: `>90` -> `tight`, `>75` -> `tight_soon`, else `fine`.
  - Row severity (`c`): `critical` if `tight` and highest RSS session; `warning` if not `fine` and session is idle (`!working`); else `neutral`.
- **Process tree attribution (`D`, `E`)**: Walks `ppid` chains, merges `conhost` into parent and wrapper shells (`cmd`, `sh -c`, `bash -lc`, `npx`, `npm exec`) into largest child RSS, classifies processes into `ao`, `agent`, `mcp`, `command`, `app`, collapses tail beyond top `10` rows into an `other` bucket, and maintains a `60`-sample rolling CPU sparkline (`Q.samples`).
- **CRUD status**: Read-only diagnostic surface with sorting (`memory`/`cpu`), row expansion, and plain-text diagnostics report copy (`Ue`/`Be`). There are **no create, update, or delete actions** on processes or sessions here.

### 6.2 Semantic / Conversational Memory Status `[Observed]` / `[Unknown]`
- Across all nine extracted chunks, there are **no** endpoints or UI flows for semantic/long-term memory CRUD (no `/memories` or memory-item editor).
- Only two tangential uses of the word `"memory"` appear in `OrchestratorStartingChat`:
  1. Composer key fallback (`saved` vs `memory`) when local `draftPersistenceAvailable` is false (`[Observed]`).
  2. Rollback confirmation copy noting the agent's memory of the conversation after the rolled-back turn is discarded (`[Observed]`).
- Whether semantic memory CRUD lives in another unextracted feature chunk is `[Unknown]`.

---

## 7. Starting Chat / Orchestrator Kickoff Flow

1. **Synthesized pre-session snapshot (`OrchestratorStartingChat` / `Px`)** `[Observed]`:
   - Before a real session ID/snapshot exists, `OrchestratorStartingChat` constructs a synthetic local snapshot `startingConversationSnapshot('pending-orchestrator', harness || 'claude-code')` with `controller.state = 'connecting'`, `activeBranchId = 'branch-root'`, `newWorkDisabled = true`, and passes `startingSteps` into `Ov` (`ChatSurface`) with `sessionRole = 'orchestrator'`.
   - For non-freestyle cloud orchestrators, it renders `jx` (`cloud-session-loader-screen`) instead of the local chat surface.
2. **Multi-step startup & cloud loader (`dh`, `jx`)** `[Observed]`:
   - Startup steps track `pending | running | done | failed` across workspace, worker, repository agent (`agent`), and terminal (`setup`), with special handling for `DEFAULT_BRANCH_UNRESOLVED` (prompting user to choose a base branch in project settings).
   - Cloud loader (`cloud-session-loader-screen`) displays an elapsed timer, slow-startup warning with Archive action, queued initial message preview (`terminal.sessionLoader.queuedMessage`), and an optional Coder workspace accessory link (`vx` / `bx`).
3. **Provisioning & readiness handoff (`SessionChatSurface`, `Ca`)** `[Observed]`:
   - For orchestrator sessions, `SessionChatSurface` monitors `c.provisionState` (`provisioning` | `failed` | ready) and `c.statusReadiness` (`checking` -> `ready`). When `statusReadiness` transitions to `ready`, it invalidates the session query (`He`).
   - If the user sends a message while `statusReadiness === 'checking'`, `Ca` holds the send (`delivery: 'held'` local echo) and polls at `1000 ms` until readiness clears or `SESSION_NOT_FOUND` / host-revocation (`BAD_PASSWORD`, `HOST_API_INCOMPATIBLE`, `DEVICE_REVOKED`, `DEVICE_CREDENTIAL_REQUIRED`) rejects it.
   - While empty, `SessionChatSurface` renders welcome heading (`chat.welcome.orchestratorFirstHeading` when project has no sessions yet), lead, and prompt chips (`_x`) that populate the composer draft without auto-sending.
4. **Session creation endpoint** `[Inferred]` / `[Unknown]`: `POST /api/v1/sessions` appears in the OpenAPI path table of `chat-file-reference` and `OrchestratorStartingChat` lists subagents via `GET /api/v1/sessions?kind=subagent&parentSessionId=`, while the actual parent `POST /api/v1/sessions` mutation caller sits in an unextracted workspace/project creation chunk (`[Unknown]`).

---

## 8. Engineering Takeaways for Rivytt & Open Unknowns

### 8.1 Mapping to Rivytt Phases & Contracts

| Rivytt Target | Concrete Design Takeaways from Extracted Spec |
|---|---|
| **P01 (Immediate reply & safe view)** | Adopt structural-equality tail splicing (`_i`/`vi`) and IndexedDB cold-start read-only cache (`savedSnapshot` rendered `inert` while live fetch runs) so history displays instantly without mutating raw messages or permitting stale writes. |
| **P02 (Identity, status & stop)** | Implement settled-prefix cursor + digest (`ri`, `di`, `fi`) so live/pending turns and running activities are excluded from the settled cursor and never spliced across `conversationId`, `activeBranchId`, or `compactedAt` boundaries. Enforce single-flight send locks (`Ar`), `10s` stop-turn UI latch (`fr`), and per-turn refusal scoping (`sentOn === arrivedOn`). |
| **P03 (Scope & attachments)** | Stage binary attachments via `application/octet-stream` upload IDs + explicit attachment leases (`release`/`renew`) tied to active drafts/pending deliveries, and enforce hard streaming byte caps (`100 MiB`, `30s` stall timeout) on artifact reads. |
| **P08 (Queue, steer, fork & side chats)** | Keep queue dock operations (`reorder`, `cancel`, `queue/edit` with `expectedRevision`, `promote` to steer) distinct from in-flight `steer`; gate steering behind explicit `C3` capability flags; persist side-chat `pendingDelivery` / `pendingCommand` idempotency receipts before network send so uncertain deliveries block conflicting sends until reconciled. |
| **C2 (Event contract)** | Separate sequence-ordered items from `rolledBack`/superseded turns; carry `clientMessageId` on human turns & steer activities so optimistic local echos reconcile cleanly without duplicate bubbles; emit explicit `provider_switch` and `context_reset` system activities. |
| **C3 (Harness contract)** | Normalize capability flags (`config_options`, `images`, `plan_mode`, `rollback`, `steer`, `resume`, `mcp_sign_in`, `mcp_toggle`), serialize `config-options` writes with `controllerEpoch` fencing, and surface per-choice `unavailableReason` + `approvalModeLimits` explicitly instead of silently coercing permissions. |

### 8.2 Open Unknowns (`[Unknown]`)

1. **Primary conversation push/SSE client (`Mn` in `index-DhVK6i9C.js` & `/api/v1/events`)**: Exact event frame schemas, reconnect backoff, and whether 50 ms UI delta batching occurs in `index-DhVK6i9C.js` or inside the Go daemon (`ao`).
2. **Main composer component internals (`_i`, `nc`, `gc` in `AgentSelectMenuItem-GxgGrNpx.js`)**: Exact `localStorage`/IndexedDB keys and quota/eviction logic for main-thread composer drafts (`draftScope` persistence).
3. **Orchestrator session creation trigger**: Exact payload and handoff sequence from `POST /api/v1/sessions` into `OrchestratorStartingChat`.
4. **Semantic/long-term memory CRUD**: Confirmed absent from the 9 inspected chunks; unknown whether it exists in another unextracted route/settings chunk.
