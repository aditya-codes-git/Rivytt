# Agent Orchestrator v0.16.2 — Daemon API & Data Model Specification (Clean-Room)

**Date:** 2026-12-25 · **Target:** `resources/daemon/{ao.exe,ao-mcp.exe,ao-chat-host.exe}` (Orchestrator v0.16.2, Go 1.27.4) · **Context:** [target-architecture.md](../target-architecture.md), [agent-orchestrator-re-analysis.md](../agent-orchestrator-re-analysis.md)

This clean-room engineering specification documents the daemon package topology, SQLite schema, HTTP/SSE/WebSocket surface, MCP bridge, persistent chat host, and CLI contract extracted solely from static read-only inspection of shipped metadata, embedded OpenAPI 3.1.0 specification (`0.1.0-route-shell`), SQL DDL/migrations, and symbol strings. Zero target binaries were executed and zero source code was copied.

**Epistemic labels used throughout:**
- `observed` — directly present as literal DDL, OpenAPI YAML, Go package/symbol path, or CLI/env string in the binary or summary artifacts.
- `derived` — counted, grouped, or aggregated deterministically from observed strings/YAML/DDL.
- `inferred` — behavioral or architectural role deduced from symbol names, foreign keys, error codes, or cross-references.
- `unknown` — runtime behavior, wire frame payloads, or undocumented schemas not verifiable statically.

---

## 1. Go Backend Package Topology

`derived` Package counts across the three daemon executables (`github.com/aoagents/agent-orchestrator/backend/...`): `ao.exe` (**350** packages), `ao-mcp.exe` (**15** packages), `ao-chat-host.exe` (**6** packages).

```mermaid
flowchart LR
  CLI["cmd/ao + internal/cli\nCobra CLI & service commands"] --> HTTPD["internal/httpd\nchi router + OpenAPI + WS/SSE + LANManager"]
  HTTPD --> SVC["internal/service/* (32 packages)\nDomain services & orchestration"]
  SVC --> DOM["internal/domain + internal/ports\nCore types & port interfaces"]
  SVC --> SQL["internal/storage/sqlite/gen/* (39 sqlc pkgs)\n+ store + timestamps + searchtext"]
  SVC --> ADP["internal/adapters/*\nagent (48) | chatdriver (40) | reviewer (22)\nruntime (6) | workspace (6) | scm/tracker (7)"]
  SQL --> CDC["internal/cdc + internal/notify\nSQLite change_log + SSE replay"]
  ADP -.->|"spawns / IPC"| HOST["cmd/ao-chat-host\npersistenthost (Codex/Claude/ACP)"]
  SVC -.->|"token + HTTP client"| MCP["cmd/ao-mcp\nmcpserver + snowball dep"]
```

| Subsystem | Package Prefix (`backend/...`) | Count (`derived`) | Role (`observed` / `inferred`) |
|---|---|---:|---|
| **Binaries / Entrypoints** | `cmd/ao`, `cmd/ao-mcp`, `cmd/ao-chat-host` | 3 | `observed`: Main daemon/CLI (`ao`), MCP stdio/HTTP relay (`ao-mcp`), isolated persistent chat supervisor (`ao-chat-host`). |
| **HTTP / Auth / Wire** | `internal/httpd{,/apierr,/apispec,/controllers,/envelope,/requestscope}`, `internal/access`, `internal/caller`, `internal/reqid`, `internal/webhook` | 10 | `observed`: `chi/v5` loopback HTTP server, embedded OpenAPI 3.1.0 spec (`apispec`), grant-based token auth (`access`), LAN/tunnel manager, webhooks. |
| **Domain Services** | `internal/service/*` (`session`, `chat`, `project`, `automation`, `awake`, `bot`, `browser`, `computeruse`, `connectors`, `pr`, `review`, `report`, `reposetup`, `sessionsearch`, `sessionimport`, `sessionfork`, `shellterm`, `subagent`, `usage`, `settings`, etc.) | 32 | `observed`: Business-logic layer separating controller routes from SQLite/adapters. |
| **SQLite Persistence** | `internal/storage/sqlite/{store,timestamps,searchtext,gen/*}` | 43 | `observed`: `modernc.org/sqlite` + `goose/v3` migrations + 39 `sqlc`-style generated packages (`gen/sessions`, `gen/conversations`, `gen/pr*`, `gen/usage`, etc.). |
| **Core Domain & Contracts** | `internal/domain`, `internal/ports`, `pkg/contract`, `pkg/agentruntime`, `pkg/agentcreds`, `pkg/handoffnote`, `pkg/usagelimit`, `pkg/hookcall`, `pkg/pagecomments`, `pkg/sharepage`, `pkg/skillbridge` | 11 | `observed`: Core domain errors, state invariants, port interfaces, and shared packages. |
| **Agent Adapters** | `internal/adapters/agent/*` | 48 | `observed`: Harnesses (`claudecode`, `codex`, `agy`, `aider`, `amp`, `cline`, `copilot`, `cursor`, `devin`, `droid`, `gemini`, `goose`, `grok`, `hermes`, `kimi`, `kiro`, `opencode`, `opencodev2`, `openhands`, `pi`, `qwen`, `vibe`, `fake`, etc.) + `registry`, `modelcatalog`, `authprobe`. |
| **Chat Drivers (ACP & Pools)** | `internal/adapters/chatdriver/*` | 40 | `observed`: `acp`, `bridgeacp`, `nativeacp`, `codexappserver/codexproto`, `persistenthost`, `backgroundtasks`, `citation`, `commanddetail`, `processenv`, and per-agent `*acp` wrappers. |
| **Reviewers** | `internal/adapters/reviewer{,/*}` | 22 | `observed`: Automated PR/code review runners across 20 harnesses + `agentrestore`. |
| **Runtime, PTY & OS** | `internal/adapters/runtime/{conpty,ptyregistry,inputdelay,ptyexec,runtimeselect,tmux}`, `internal/process*`, `internal/datadirlock`, `internal/runfile`, `internal/terminal`, `internal/procmem` | 15 | `observed`: ConPTY/tmux PTY hosting, process-tree kills, data-dir lock, atomic runfile, memory sampling. |
| **Workspace, Files & Artifacts** | `internal/adapters/workspace/*`, `internal/filesnapshot`, `internal/artifactsnapshot`, `internal/artifactversions`, `internal/attachmentstore`, `internal/sessionartifacts`, `internal/workspacewatch`, `internal/nativetransfer`, `internal/sessionmove` | 14 | `observed`: Git worktrees, `dirseed`, `forkseed`, `botrepos`, `scratch`, snapshots, versioned artifacts, host-to-host transfer. |
| **SCM & Issue Trackers** | `internal/adapters/scm/{github,gitlab,multi}`, `internal/adapters/tracker/{github,gitlab,httpkit,multi}`, `internal/autoreview`, `internal/review{,gateway}`, `internal/attribution` | 12 | `observed`: GitHub/GitLab PR & issue intake, auto-review, commit/PR attribution. |
| **Browser, Canvas, Preview & Devices** | `internal/browserchrome`, `internal/browserruntime`, `internal/browserstream`, `internal/canvas`, `internal/preview`, `internal/previewserver`, `internal/renderpage`, `internal/adapters/{cuadriver,device/local}`, `internal/devices`, `internal/lend` | 11 | `observed`: Chrome Native Messaging bridge, live browser stream, HTML canvas/render sandbox, Cua Driver computer-use, iOS/Android device hub. |
| **Observability, CDC & Pricing** | `internal/cdc`, `internal/notify`, `internal/observe/*` (10 pkgs), `internal/pricing{,/catalogsync}`, `internal/telemetrymeta`, `internal/deliverytelemetry`, `internal/notifytelemetry` | 16 | `observed`: CDC polling/wake, notification dispatch, Sentry/reaper/usage observers, token pricing catalog. |
| **Lifecycle, Remote & Misc** | `internal/daemon{,/supervisor}`, `internal/lifecycle*`, `internal/mobilebridge`, `internal/push`, `internal/hostcall`, `internal/hostupdate`, `internal/agentlaunch`, `internal/config`, `internal/errors`, `internal/mcpserver`, etc. | ~75 | `observed`: Daemon lifecycle, mobile LAN/Tailscale bridge, Expo push, self-update, MCP server package (also embedded in `ao.exe`). |

---

## 2. SQLite Data Model

`derived` Static DDL scan of `ao.exe` found **136** distinct `CREATE TABLE` table names (including migration staging variants `*_new`, `*_next`, `*_prev`, `*_previous`, `*_old`), **2** FTS5 virtual tables, **183** indexes, **87** `CREATE TRIGGER` definitions (**58** `*_cdc_*` triggers), and **41** tables modified via `ALTER TABLE ... ADD COLUMN`.

### 2.1 Core Tables & Relationships

```mermaid
erDiagram
  projects ||--o{ workspace_repos : has
  projects ||--o{ sessions : owns
  projects ||--o{ automations : schedules
  projects ||--o{ notifications : emits
  projects ||--o{ reports : receives
  projects ||--o{ orchestrator_follow_ups : tracks
  sessions ||--o| conversations : "scope=session"
  projects ||--o{ conversations : "scope=project"
  review ||--o{ conversations : "scope=review"
  sessions ||--o{ session_worktrees : isolates
  sessions ||--o{ pr : owns
  pr ||--o{ pr_checks : tracks
  pr ||--o{ pr_reviews : tracks
  pr ||--o{ pr_review_threads : tracks
  pr ||--o{ pr_comment : tracks
  sessions ||--o{ review : reviewed_by
  review ||--o{ review_run : executes
  conversations ||--o{ conversation_branches : branches
  conversations ||--o{ conversation_turns : orders
  conversation_turns ||--o{ conversation_messages : contains
  conversation_turns ||--o{ conversation_activities : emits
  sessions ||--o{ agent_switches : transitions
  sessions ||--o{ usage_bindings : meters
  usage_bindings ||--o{ usage_sources : tails
  usage_sources ||--o{ model_usage_events : records
```

| Domain | Table (`observed`) | PK / Unique (`observed`) | Key Columns & FKs (`observed`) | Constraints / Evolution Notes |
|---|---|---|---|---|
| **Projects** | `projects` (`projects_new`) | PK `id` | `path`, `repo_origin_url`, `display_name`, `registered_at`, `archived_at` | `ALTER`: `+orchestrator_id`, `+identity_revision`, `+config`, `+kind CHECK('single_repo','workspace','scratch')`, `+root_managed`. |
| **Repos** | `workspace_repos` (`_new`) | PK `(project_id, name)`, UQ `(project_id, relative_path)` | FK `project_id → projects(id) CASCADE`; `repo_origin_url`, `default_branch` | `ALTER`: `+git_status`, `+source_path`, `+setup CHECK(json_valid)`, `+origin`. |
| **Sessions** | `sessions` | PK `id`, UQ `(project_id, num)` | FK `project_id → projects(id)`; `num`, `issue_id`, `kind`, `harness`, `activity_state`, `activity_source`, `is_terminated`, `branch`, `workspace_path`, `runtime_handle_id`, `agent_session_id`, `prompt` | `observed`: Base DDL `kind CHECK('worker','orchestrator')` & `harness` enum; evolved via **40+ `ALTER TABLE` columns** (`session_mode`, `provider_conversation_id`, `controller_generation`, `revision`, `client_request_id`, `client_request_hash`, `client_request_committed`, `parent_session_id`, `bot_id`, `bot_repo_id`, `automation_run_id`, `runtime_launch_id`, `runtime_released_launch_id`, `hibernated_at`, `terminated_at`, `stale_binary_*`, `cleanup_generation`, `conversation_checkpoint_*`, `provision_state`, etc.). |
| **Session State & Workspaces** | `session_worktrees`, `session_forks`, `session_transfers`, `session_cleanup_facts`, `session_interface_transitions`, `session_interface_transition_messages`, `session_version_moves`, `session_num_floors` | `session_worktrees` PK `(session_id, repo_name)`; `session_forks` PK `fork_session_id`; others PK `session_id` or `id` | FK `session_id → sessions(id) CASCADE`; `preserved_ref`, `worktree_path`, `state` | `observed`: `session_worktrees.state` in `('active','removed','retry_remove','unavailable','stray_moved')`; `session_interface_transitions.phase` tracks 11-step `chat ↔ tui` handoff (`source_mode <> target_mode`). |
| **Conversations & Turns** | `conversations` (`_next`), `conversation_branches` (`_next`), `conversation_turns` (`_next`), `conversation_messages`, `conversation_activities` (`_new`,`_next`), `conversation_provider_events` | `conversations` PK `id`; `messages`/`activities` UQ `(conversation_id, sequence)`; `branches` UQ `(conversation_id, provider_conversation_id)` | FK `conversation_id → conversations(id) CASCADE`; `handled_by_session_id → sessions(id)`; `turn_id → conversation_turns(id)` | `observed`: `conversations` enforces scope xor (`session`, `project`, `review`). `messages` separates `role ('user','assistant')` from `origin ('human','automation','daemon','provider')`. `turns` tracks `controller_generation`, `provider_turn_id`, `state`, `branch_id`, `retry_of_turn_id`, `promoted_to_turn_id`, `rolled_back_at`. `activities_next` covers 11 `kind`s (`command`, `file_change`, `plan`, `reasoning`, `approval`, `usage`, `error`, `system`, `mcp_tool`, `auto_review`, `user_input`). |
| **Delivery Idempotency** | `conversation_edit_deliveries`, `conversation_queued_edit_deliveries`, `conversation_steer_deliveries`, `chat_attachment_leases` | PK `(conversation_id, client_message_id)` / `(session_id, name)` | `request_json`, `request_hash`, `state CHECK('reserved','accepted','rejected')`, `provider_turn_id`, `settled_at` | `observed`: Prevents duplicate message/edit/steer application across retries (`inferred`: C1-style idempotency). |
| **Agent Switching & Native Identity** | `agent_switches` (`_next`), `agent_native_sessions`, `agent_accounts`, `agent_account_defaults`, `session_agent_accounts`, `codex_active_account`, `codex_account_switches` (`_next`), `codex_account_switch_sessions` | `agent_switches` PK `id`, UQ `(session_id, idempotency_key)` | FK `session_id → sessions(id) CASCADE`; `target_native_session_ref → agent_native_sessions(id)` | `observed`: `agent_switches.request_fingerprint` enforces `v1:<64-hex>`, 8-stage `state`, 18-value `error_code`, and 64-hex `agent_handoff_hash` when `agent_handoff_status = 'received'`. |
| **Orchestrators, Bots & Automations** | `bots`, `bot_repos`, `session_bot_repos`, `cues`, `startup_cue_messages`, `reports`, `report_outputs`, `report_worker_interrupts`, `orchestrator_follow_ups` (`_new`,`_next`,`_old`,`_previous`), `orchestrator_digest_items`, `orchestrator_routine_runs` (`_new`,`_old`), `orchestrator_reengagements`, `automations`, `automation_runs`, `worker_turns`, `worker_idle_events` | `automations` PK `id`; `automation_runs` PK `id`, UQ `(automation_id, scheduled_for)`; `reports` PK `id` | FK `project_id → projects(id) CASCADE`; `automation_id → automations(id) CASCADE`; `session_id → sessions(id)` | `observed`: `reports` enforces delivery state machine (`pending` / `claimed` with `claim_token` / `acknowledged`), `settlement_deadline` iff `state = 'done'`. `automations` stores RFC 5545 `rrule_text` + `timezone` + webhook trigger fields. |
| **SCM & Code Review** | `pr`, `pr_url_alias`, `pr_details`, `pr_checks`, `pr_comment`, `pr_reviews`, `pr_review_threads`, `review` (`_next`,`_prev`,`_repair`), `review_run`, `review_session` | `pr` PK `url`; `pr_checks` PK `(pr_url, name, commit_hash)`; `review_run` PK `id` | FK `pr_url → pr(url) CASCADE`; `review_id → review(id) CASCADE`; `session_id → sessions(id)` | `observed`: `pr` tracks `pr_state`, `review_decision`, `ci_state`, `mergeability`, plus 44 `ALTER` columns (hashes, diff stats, merge queue). `review_run` caches `target_sha` to short-circuit duplicate reviews. |
| **Usage, Limits & Telemetry** | `usage_bindings` (`_next`,`_previous`), `usage_sources` (`_next`,`_previous`), `usage_tier_repairs`, `model_usage_events` (`_next`,`_previous`), `anthropic_usage_event_details`, `openai_usage_event_details`, `usage_price_overrides`, `usage_message_summary`, `usage_pr_measurement`, `usage_project_identity`, `usage_browser_tool_counts`, `deleted_session_account_usage`, `agent_limit_readings` (`_next`,`_previous`), `telemetry_event`, `telemetry_lifetime_*`, `telemetry_session_state_rollup`, `agent_switch_failure_*` | `model_usage_events` PK `id`, UQ `(binding_id, source_event_key)`; `agent_limit_readings` `WITHOUT ROWID` PK `(account_id, window_id, read_at_ms)` | FK `binding_id → usage_bindings(id) CASCADE`; `usage_source_id → usage_sources(id) CASCADE` | `observed`: Byte-offset & `generation` file tailing (`claude_main`, `claude_subagent`, `codex_rollout`, `kimi_wire`) with idempotent `source_event_key` and separate Anthropic/OpenAI token detail tables. |
| **Search, Artifacts & System** | `session_search_fts` (FTS5), `conversation_messages_fts` (FTS5), `session_search_text`, `session_search_sources`, `session_search_meta`, `session_search_deleted`, `session_search_owner`, `session_artifacts`, `session_artifact_versions`, `kept_artifact_sessions`, `kept_artifacts`, `notifications` (`_next`,`_previous`), `change_log` (`_new`), `shell_terminals`, `app_settings`, `awake_state`, `agent_inventory_cache`, `agent_model_catalog`, `agent_install_jobs`, `managed_harness_releases`, `session_harness_releases`, `blobs`, `meta`, `timestamp_repair_*`, `device_agent_account_identities`, `repository_renames`, `session_telemetry`, `session_terminal_titles`, `session_terminal_turns`, `session_import_messages`, `session_account_pins`, `session_commit_attribution` | `change_log` PK `seq`; `session_artifacts` PK `id`, UQ `(session_id, path)`; `session_artifact_versions` PK `(session_id, path, version)` | FK `session_id → sessions(id) CASCADE` | `observed`: Dual FTS5 indexes (`unicode61 remove_diacritics 2` for `session_search_fts`, `porter unicode61` for `conversation_messages_fts`); `change_log` stores `seq`, `project_id`, `session_id`, `event_type`, JSON `payload` for durable SSE replay. |

### 2.2 DDL Truncation & Extraction Notes (`observed`)
- **Truncated / commented DDL resolved:** In initial regex passes, `review_run` appeared truncated at `-- the commit the pass reviewed;` due to `;` inside an inline SQL comment, and `agent_switches` exceeded 2.5 KB due to multi-line `CHECK` constraints. Targeted `CREATE TABLE ... );` extraction recovered the full bodies of both.
- **No `CREATE TABLE` recovered / dynamic or migration-only:** `meta` (`CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT)`) and `blobs` (`CREATE TABLE blobs (id TEXT PRIMARY KEY, data BLOB)`) appeared inline without trailing semicolons in some scans; `session_search_sources` and `session_search_text` were found in `session_search` migration strings without trailing `;`. `goose_db_version` is queried (`DELETE FROM goose_db_version ...`) and created by `pressly/goose/v3` at runtime rather than literal app DDL.
- **Runtime schema repair (`observed`):** Startup executes `PRAGMA writable_schema` / `UPDATE sqlite_master` repair routines (e.g., `sessions harness constraint`, `review_repair`, `timestamp_repair_progress`) and `PRAGMA busy_timeout(5000)`, `PRAGMA foreign_keys(ON)`.

---

## 3. HTTP & WebSocket API Surface

`derived` From the embedded OpenAPI 3.1.0 specification (`title: Agent Orchestrator HTTP daemon`, `version: 0.1.0-route-shell`, `url: http://127.0.0.1:3001`, 1,163,507 bytes): **548 operations** across **464 unique `/api/v1/*` paths** (note: 4 operations under `side-chats/launch/*` have empty `""` summary strings). Non-OpenAPI endpoints mounted by `httpd` include `/healthz`, `/readyz`, `/mux`, `/ws`, `/api/v1/sessions/{id}/browser/live`, `/oauth/mcp/callback`, and `/openapi` (`observed`).

| Domain | Path Count (`derived`) | Key Endpoints (`observed` method + path) | Notes (`observed` / `inferred`) |
|---|---:|---|---|
| **Sessions** | ~105 | `GET/POST /api/v1/sessions`, `GET/PATCH/DELETE /api/v1/sessions/{sessionId}`, `POST .../kill`, `.../restore`, `.../rollback`, `.../send`, `.../stop-turn`, `.../exit-agent`, `.../resume-agent`, `.../fork`, `GET .../fork-options`, `GET .../history`, `POST .../pin`, `DELETE .../pin`, `PUT/DELETE .../owner`, `POST .../provider-switch`, `.../interface-transition`, `.../wake/done`, `POST .../cleanup`, `GET/POST .../move*`, `.../transfer*`, `GET/POST /api/v1/session-import` | Covers full worker/session lifecycle, TUI↔Chat interface transitions, cross-machine transfer (up to 90 MiB bundle), cloud move, and legacy/external history import. |
| **Threads / Conversations** | ~42 | `GET .../conversation`, `POST .../messages`, `.../steer`, `.../steer-or-send`, `.../interrupt`, `.../compact`, `.../fresh-session`, `.../branches/{branchId}/activate`, `.../turns/{turnId}/{cancel,edit,queue/edit,retry,rollback,steer,auto-resume}`, `.../approvals/{requestId}/resolve`, `.../inputs/{requestId}/resolve`, `GET/PATCH .../settings`, `GET .../models`, `GET .../skills`, `GET/PATCH .../config-options*`, `PUT .../composer-draft`, `PUT .../title`, `POST .../prompt-suggestion`, `.../side-chats*`, `GET /api/v1/conversations/search`, `GET /api/v1/conversations/{id}/{find,find-window}` | Durable turn queue, branching edits, approvals, structured inputs, side-chats, and transcript search. |
| **Projects & Repos** | ~30 | `GET/POST /api/v1/projects`, `GET/PUT/DELETE /api/v1/projects/{id}`, `PUT .../config`, `PATCH .../identity`, `PATCH .../instructions`, `PATCH/DELETE .../permissions`, `GET/POST .../move`, `POST .../orchestrator/ensure-chat`, `GET/POST .../repos`, `PATCH/DELETE .../repos/{name}`, `GET .../routines`, `POST .../routines/{routineId}/pause`, `POST .../tasks/prepare`, `POST .../clone*`, `POST .../initialize`, `/api/v1/repo-setup/{plan,check,apply,apply/stream}` | Project registry, multi-repo workspaces, standing instructions, speculative task worktree prep, and SSE git clone/setup streams. |
| **Orchestrators & Bots** | ~20 | `GET/POST /api/v1/orchestrators`, `GET /api/v1/orchestrators/{id}`, `POST /api/v1/orchestrators/delegate`, `GET/POST /api/v1/reports`, `GET/POST .../follow-ups`, `POST .../follow-ups/{id}/cancel`, `GET .../subagent-result`, `GET .../task`, `GET/POST /api/v1/bots*`, `GET/PATCH/DELETE /api/v1/bots/{botId}*`, `/api/v1/bots/{folders,repos}/*` | V1 project orchestrators + V2 bots (`bots-experience`), delegation, worker reports, follow-up timers/watches, and bot repo setup. |
| **Agents, Accounts & Auth** | ~60 | `GET /api/v1/agents`, `POST /api/v1/agents/refresh`, `GET /api/v1/agents/readiness*`, `GET .../install*`, `POST .../install*`, `GET .../models*`, `POST .../probe`, `POST .../verify`, `PUT/DELETE .../endpoint`, `GET .../skills`, `.../auth*`, `.../mcp-servers*`, `GET/POST /api/v1/agents/accounts*`, `GET/POST/DELETE /api/v1/agents/codex/*`, `GET/PUT/DELETE /api/v1/agents/provider-keys*` | Multi-harness discovery, installer jobs, native login operations, Codex account switching & SSE account stream, per-agent MCP server config, provider API keys. |
| **Automations** | 6 | `GET/POST /api/v1/automations`, `GET/PATCH/DELETE /api/v1/automations/{automationId}`, `POST .../run`, `GET .../runs` | Recurring RRULE schedules and webhook-triggered runs with durable run history. |
| **Artifacts, Canvas, Renders & Media** | ~30 | `GET/PUT/DELETE .../artifact-files*`, `GET .../artifact-events`, `POST .../artifact-registrations`, `POST/GET/DELETE .../artifact-snapshots*`, `GET/POST .../artifact-versions*`, `GET /api/v1/kept-artifacts`, `GET .../canvas`, `POST .../canvas/{frames,frames/delete,export,comments*}`, `GET .../canvas/events`, `POST/GET .../renders*`, `POST/GET .../media*`, `POST /api/v1/attachment-uploads`, `POST .../attachments*` | Sandboxed HTML renders/previews, collaborative canvas frames & comments, content-hashed artifact snapshots/versions, inline media with HTTP Range. |
| **PRs & Reviews** | ~27 | `GET /api/v1/prs/{id}/{details,merge-access,attachment-access,stack}`, `POST /api/v1/prs/{id}/{comments,dequeue,merge,resolve-comments,stack,stack/merge,state}`, `GET /api/v1/pr-preview`, `GET/POST .../pr*`, `GET .../reviews`, `POST .../reviews/{trigger,submit,cancel,kill,restore,switch,rerequest,comments/resolve}`, `PUT .../reviewer`, `PATCH .../auto-review`, `PATCH .../auto-inject-{ci,review}`, `/api/v1/reviews/{reviewId}/conversation*` | Full SCM PR lifecycle (including stacked PR merges) and dedicated Chat/TUI reviewer sessions. |
| **Browser, Computer-Use & Devices** | ~35 | `GET/POST/DELETE /api/v1/browser/chrome`, `GET /api/v1/browser/status`, `POST /api/v1/browser/{commands,remote-commands}`, `GET .../agent-browser/*`, `GET /api/v1/sessions/{id}/browser/live` *(WS)*, `/api/v1/computer-use/{status,doctor,daemon/start,agent-tools,call,permissions/grant,remote*,lent/*,sessions/{id}/*}`, `/api/v1/remote-computer-use/*`, `/api/v1/devices*`, `/api/v1/sessions/{sessionId}/device*` | Chrome Native Messaging bridge, `agent-browser` proxy, Cua Driver local/lent computer-use, iOS/Android simulator & wireless ADB hub. |
| **Terminals, Panes, Workspace & Search** | ~30 | `GET/POST /api/v1/shell-terminals*`, `GET/POST /api/v1/terminal-shells*`, `GET/POST .../panes*`, `GET .../background-tasks*`, `POST .../background-tasks/{taskId}/stop`, `GET/PUT .../workspace/{files,file,tree,paths,manifest,branches,diffs,history*,search*,resolve,events}`, `GET/PUT .../memory/file`, `GET/POST /api/v1/preview*`, `GET /api/v1/search/sessions`, `GET /api/v1/search/index-status`, `POST /api/v1/search/reindex`, `GET /api/v1/fs/dirs`, `/mux` *(WS)* | Standalone PTYs, split-pane control, background tasks, workspace diff/review APIs, FTS5 session search, `.ao/launch.json` preview server, and `/mux` terminal WS. |
| **Remotes, Cloud, Mobile & Push** | ~35 | `/api/v1/mobile/{status,enable,enable-lan-only,enable-tunnel-only,disable,devices*,pairing-code,regenerate,remote-access,require-device-credentials,secure-pairing,tailscale,keep-awake,browser-control}`, `/api/v1/push/{devices*,pairings/*}`, `/api/v1/remote-host/{account-token,devices,update*}`, `/api/v1/desktop/cloud-suggestions/*`, `/api/v1/share-links*`, `PUT/DELETE /api/v1/attention/{clientId}` | Connect Mobile LAN/Tailscale/tunnel bridge, Expo push, remote-host pairing & self-update, cloud offload advisor, artifact share links, desktop attention lease. |
| **Settings, Access, Usage & System** | ~45 | `GET /api/v1/settings`, `PATCH /api/v1/settings/*` (15 sub-routes), `/api/v1/access/{actions*,check,tokens*,whoami}`, `GET/PUT/DELETE /api/v1/webhook*`, `GET/DELETE/PATCH/POST /api/v1/notifications*`, `GET/PUT /api/v1/usage/{prices,limit-windows,limit-history,report,report/cloud,sessions,sessions/memory,memory/pressure}`, `GET/PUT/POST /api/v1/awake*`, `GET/PUT/DELETE /api/v1/github/*`, `GET /api/v1/system/{requirements,github-auth*,install/*}`, `GET /api/v1/{identity,endpoints,link-preview}`, `/healthz`, `/readyz` | Machine preferences, RBAC/token grants, notification stream & webhook, usage/memory telemetry, Stay Awake, GitHub PAT, system readiness & health probes. |

---

## 4. Event / Stream Naming & Protocol Hints

### 4.1 Server-Sent Events (SSE) (`observed`)
Seven SSE endpoints use `text/event-stream`:
- `GET /api/v1/events?after=<seq|latest>` (`streamEvents`, supports `Last-Event-ID` reconnect header for durable replay from `change_log`)
- `GET /api/v1/notifications/stream` (`streamNotifications`)
- `GET /api/v1/sessions/{sessionId}/artifact-events` (`streamSessionArtifactChanges`)
- `GET /api/v1/sessions/{sessionId}/canvas/events` (`streamSessionCanvasChanges`)
- `GET /api/v1/sessions/{sessionId}/workspace/events` (`streamSessionWorkspaceChanges`)
- `GET /api/v1/sessions/{sessionId}/conversation/side-chats/{sideId}/events` (`streamSessionSideChat`)
- `GET /api/v1/agents/codex/accounts/events` (`streamCodexAccounts`)
- `POST /api/v1/projects/clone/prepare/stream`, `POST /api/v1/repo-setup/apply/stream`, `POST /api/v1/bots/repos/apply/stream`

Observed SSE `event:` names include: `ready`, `heartbeat` (`{"type":"heartbeat"}`), `artifacts_changed`, `canvas_changed`, `workspace_changed`, `background_tasks_changed`, `codex_account`, `notification_created`, `notification_cleared`, `notification_deleted`, `notification_resolved`.

### 4.2 SQLite CDC & `change_log` Pipeline (`observed` / `inferred`)
- `ao.exe` defines **58** `*_cdc_{insert,update,delete}` SQLite triggers across `sessions`, `conversation_messages`, `conversation_activities`, `conversation_turns`, `agent_switches`, `agent_model_catalog`, `bots`, `bot_repos`, `codex_*`, `model_usage_events`, `pr*`, `review*`, `session_cleanup_facts`, `session_interface_transitions`, `session_terminal_titles`, `usage_*`.
- `change_log` (`change_log_new`) carries monotonically increasing `seq` (`INTEGER PRIMARY KEY AUTOINCREMENT`) and `event_type` values (`session_created`, `session_updated`, `pr_created`, `pr_updated`, `pr_check_recorded`, `pr_session_changed`, `pr_review_thread_added`, `pr_review_thread_resolved`, `review_run_created`, `review_run_updated`).
- `internal/cdc` coordinates polling/seeking (`cdc poller seek`, `OpenSessionWakes`, `SessionWakes`).

### 4.3 WebSockets & Dotted Domain Events (`observed` / `inferred`)
- **WebSockets:** `github.com/coder/websocket` + `wsjson.{Read,Write}` power `/mux` (`terminalMuxConn` with `AllowsPanes`, `Ping`, `ReadJSON`, `WriteJSON` for PTY/reviewer panes), `/api/v1/sessions/{id}/browser/live` (`BrowserLiveHub`), and `/ws` (`unknown` exact JSON frame schemas for `/mux` and `/ws` beyond `wsjson`).
- **Chat / Turn / Activity event names (`observed` strings):** `chat.turn_started`, `chat.turn_completed`, `chat.turn_interrupted`, `chat.turn_aborted`, `chat.assistant_delta`, `chat.user_message`, `chat.activity`, `chat.approval_requested`, `chat.approval_decided`, `chat.input.resolve`, `turn.started`, `turn.completed`, `turn.interrupted`, `turn.failed`, `turn.stalled`, `activity.completed`, `command.output.delta`, `session.created`, `session.started`, `session.ended`, `session.idle`, `session.terminated`, `session.spawned`, `session.spawn_failed`, `session.title_changed`, `session.waiting_input_entered`, `session.waiting_input_exited`, `subagent.spawned`, `subagent.completed`, `ao.review.triggered`, `ao.review.submitted`, `ao.review.cancelled`.

---

## 5. `ao-mcp.exe` Tool Catalog & `snowball` Role

`observed` `ao-mcp.exe` embeds `internal/mcpserver` (using `github.com/modelcontextprotocol/go-sdk` + `google/jsonschema-go`) and talks to the local daemon via `daemonClient` (`DoJSON`, `GetJSON`, `PostJSON`, `PostStream`, `Stream`) authenticating with `AO_TOKEN` (`Authorization: Bearer ...`) and `X-AO-Caller-Session` (`AO_SESSION_ID`).

| Category (`derived`) | Observed MCP Tool Names (`observed`) | Role (`observed` / `inferred`) |
|---|---|---|
| **Projects & Orchestration** | `project_list`, `project_instructions_get`, `project_instructions_update`, `capabilities`, `report`, `pending_list`, `pending_respond`, `subagent_start` | Read projects/instructions, list agent capabilities, report worker checkpoint/needs_input/stuck/done, inspect/answer pending approvals/inputs, start subagents. |
| **Sessions & Search** | `session_list`, `session_read`, `session_spawn`, `session_send`, `session_wait`, `session_interrupt`, `session_restore`, `session_rename`, `session_switch`, `session_fork`, `session_search` | Manage child/peer sessions, send/interrupt turns, switch harnesses, fork, and search past sessions via daemon `/api/v1/search/sessions`. |
| **Automations & Reviews** | `automation_list`, `automation_create`, `automation_update`, `review_trigger`, `review_cancel` | Manage recurring RRULE automations and trigger/cancel PR code reviews. |
| **Action Catalog & Connectors** | `actions`, `action`, `connector_list`, `connector_propose` | Discover (`actions`) and invoke (`action`) grant-checked daemon catalog actions; list/propose MCP connectors. |
| **Canvas, HTML & Media** | `canvas_read`, `canvas_put_frames`, `canvas_edit_frame`, `canvas_delete_frames`, `canvas_resolve_comments`, `canvas_screenshot`, `html_preview`, `html_render`, `media_post` | Manipulate design canvas frames/comments, render/preview sandboxed HTML, validate & post local media (`mediadetect`, image size/format checks). |
| **Browser & Computer Use** | `browser`, plus dynamic `cua` / `list_windows` tools (`loadCuaTools`, `callCua`, `cuaInputSchema`) | Target-scoped browser automation and Cua Driver computer-use actions (gated by session capability / `AO_COMPUTER_USE`). |

**`snowball` Role (`observed` vs `inferred`):**
- In `ao-mcp.exe`, `github.com/kljensen/snowball v0.10.0` appears in the compiled Go module dependency list (`dep github.com/kljensen/snowball v0.10.0`), with only the bare `snowball` package marker string — **none** of the stemmer functions are retained by the linker in `ao-mcp.exe` (`observed`), because `ao-mcp.exe` forwards `session_search` calls to `ao.exe`'s `/api/v1/search/sessions` endpoint (`inferred` from `/search/sessions` string in `ao-mcp.exe` and `internal/mcpserver` HTTP client).
- In `ao.exe`, **27** `snowball` symbols are linked (`snowball/english.{Stem,IsStopWord,r1r2,step0..step5,preprocess,postprocess}`, `snowball/romance.VnvSuffix`, `snowball/snowballword.New`) alongside `session_search_fts` (SQLite FTS5) and `internal/service/sessionsearch` (`observed`). `inferred`: `ao.exe` uses Snowball English stemming/stopword filtering for `session_search` tokenization/query expansion over `session_search_fts`.

---

## 6. `ao-chat-host.exe` Role & Boundaries

`observed` `ao-chat-host.exe` (6.47 MB) is an intentionally minimal Go binary containing only **6** internal packages (`cmd/ao-chat-host`, `internal/adapters/chatdriver/persistenthost`, `internal/errors`, `internal/observe/helpererrors`, `internal/process`, `internal/processalive`) and **1** external dependency (`golang.org/x/sys`).

- **Purpose (`observed` / `inferred`):** Survives `ao.exe` restarts as a detached per-chat/pool supervisor hosting long-lived provider processes (`startProviderProcess`, `resumeProviderProcess`, `killProviderProcess`, `configureProviderProcess`) so live Claude/Codex/ACP conversations are not dropped when the daemon restarts or updates.
- **Process & IPC Boundary (`observed`):**
  - Uses exclusive lock files (`acquireHostLock`, `lockPath`) and JSON `Descriptor` files (`readDescriptor`, `writeDescriptor`, `isDescriptorSharingViolation`) containing `pid`, `address`, `token`, `version`, `protocol`, `ownershipFingerprint`, `acpState`, `keepsClientState`.
  - Listens on local socket (`accept`, `handle`) with token/version handshake (`hello`, `helloResponse`) and detached idle monitoring (`watchDetached`, `detachedCheckInterval`).
- **Provider Pooling & ACP Relay (`observed`):**
  - `providerPool` / `pooledSession` multiplexes Claude (`claudeMessage`, `writeClaude`, `hasLiveClaudeSession`) and Codex (`codexCall`, `codexFrame`, `dispatchCodex`, `writeCodex`, `drainCodex`) sessions (`sharedCodex`, `sharedClaude`).
  - `acpRelay` + `acpPromptJournal` (`acp-prompt.journal`, `errACPJournalFull`) journal in-flight prompts, buffer server requests/frames while detached (`bufferPendingRequestsLocked`, `bufferFrameLocked`), detect stalled prompts (`watchPromptStall`, `stalledPromptFailure`), handle steer/compaction/child-session loads (`isSteerPrompt`, `isCompactionPrompt`, `isChildSessionLoad`), and replay buffered frames on reconnect (`replayTo`).
  - `adapterLog` writes rotating adapter diagnostics (`openAdapterLog`, `rotate`).

---

## 7. CLI Subcommands & Runtime Flags

`observed` `ao` uses `spf13/cobra` (`v1.10.1`) as a thin CLI over the daemon (plus daemon/service host modes). Every command accepts `--json` and `-h/--help`.

| Group | Observed Subcommands | Key Flags (`observed`) |
|---|---|---|
| **Daemon & Service** | `ao serve`, `ao start`, `ao stop`, `ao status`, `ao service {install,status,uninstall}`, `ao doctor`, `ao setup`, `ao whoami`, `ao hosts`, `ao login`, `ao logout` | `--foreground`, `--port <int>` (default `AO_PORT`/3001), `--timeout <duration>` (default `2m`), `--path`, `--start`, `--json` |
| **Tasks, Sessions & Subagents** | `ao spawn`, `ao task {start,status,wait}`, `ao session {ls,get,history,wait,send,answer,kill,restore,rename,switch,claim-pr,cleanup,exit-agent,resume-agent,move}`, `ao send`, `ao subagent {ls,start,wait}`, `ao search`, `ao import`, `ao triage` | `-p/--project`, `--standalone`, `--worker`, `--agent`, `--wait`, `--until`, `--timeout`, `--interval`, `--transcript`, `--before`, `--include-terminated`, `--host <name\|cloud>`, `--org <org>` |
| **Orchestrators, Routines & Follow-ups** | `ao orchestrator {ls,get,pause,unpause,set-config,routine {add,list,pause,remove}}`, `ao routine {add,list,pause,resume,remove}`, `ao follow-up {list,watch,cancel}`, `ao report`, `ao wake done`, `ao bot {ls,objective}` | `--orchestrator-agent`, `--pr-created`, `--pr-reviewed`, `--agent-rules`, `--orchestrator-rules` |
| **Automations, PRs & Reviews** | `ao automation {list,ls,get,create,update,delete,rm,run,runs}`, `ao pr {merge,resolve-comments}`, `ao review {ls,trigger,submit,cancel,post-github}` | `--limit`, `--cursor`, `--no-takeover` |
| **Projects, Accounts & Access** | `ao project {ls,get,add,rm,set-config,move,repo {ls,add,rm}}`, `ao account {ls,show,default,switch}`, `ao agent ls`, `ao actions {ls,show}`, `ao token {create,ls,revoke}` | `--level read\|operate\|manage`, `--project`, `--expires`, `--refresh`, `--tracker-intake` |
| **Browser, Computer, Devices, Panes & Artifacts** | `ao browser {status,open,snapshot,batch,click,dblclick,focus,fill,fill-secret,type,press,hover,scrollintoview,drag,highlight,unhighlight,tabs,tab {new,select,close},console,errors,network {start,stop,list,clear},dialog {status,accept,dismiss},devtools {open,close},target,chrome {setup,status},check}`, `ao computer {list,get,tools}`, `ao device {status,setup,install,launch,open,close}`, `ao pane {ls,split,focus,close,remove,ungroup,send,read,interrupt,run}`, `ao artifact {ls,get,add,share,shares,unshare}`, `ao render`, `ao preview {start,status,stop,clear}`, `ao connector {list,add,import,connect,disconnect,enable,disable,remove,test}` | `--interactive`, `--delta`, `--full`, `--steps`, `--human`, `--item`, `--field`, `--url`, `--auth`, `--header`, `--env`, `--screenshot-format`, `--screenshot-quality` |
| **Remotes, Cloud & Internal Helpers** | `ao remote {on,off,pair,devices,devices revoke}`, `ao remote-host status`, `ao cloud {advise,suggest}`, `ao app highlight`, `ao skills install`, `ao mcp`, `ao pty-host`, `ao hooks <agent> <hook>` | `--lan`, `--workers`, `--note` |

**Key `AO_*` Environment Variables (`observed`):**
- **Daemon & Auth:** `AO_DATA_DIR`, `AO_RUN_FILE`, `AO_PORT`, `AO_ALLOWED_ORIGINS`, `AO_ALLOW_NEWER_SCHEMA`, `AO_TOKEN`, `AO_API_KEY`, `AO_CONNECTOR_TOKEN`.
- **Session & Execution Context:** `AO_SESSION_ID`, `AO_PROJECT_ID`, `AO_RUNTIME_LAUNCH_ID`, `AO_LAUNCH_SPEC`, `AO_SOURCE_TREE_PATH`, `AO_WORKTREE_PATH`, `AO_PREVIEW_PORT`.
- **Bridges & Runtimes:** `AO_AGENT_BROWSER_URL`, `AO_AGENT_BROWSER_TOKEN`, `AO_BROWSER_CAPABILITY`, `AO_ACP_RUNTIME_DIR`, `AO_CLAUDE_ACP_COMMAND`, `AO_CLOUD_CONTROL_PLANE_URL`, `AO_CLOUDFLARED_PATH`, `AO_TMUX_SOCKET_NAME`, `AO_TRACKER_INTAKE`, `AO_HARNESS_UPDATE_INTERVAL`.
- **Telemetry & Helpers:** `AO_TELEMETRY_REMOTE`, `AO_TELEMETRY_EVENTS`, `AO_TELEMETRY_METRICS`, `AO_TELEMETRY_CI`, `AO_TELEMETRY_RETENTION`, `AO_REVIEW_SESSION_ID`, `AO_CUE_COMMAND`, `AO_CUE_READY_FILE`.

---

## 8. Engineering Takeaways for Rivytt & Open Unknowns

### 8.1 Mapping to Rivytt Core Schema, C1/C2/C6 & Migrations

| Rivytt Target ([target-architecture.md](../target-architecture.md)) | Concrete Pattern from Orchestrator | Actionable Takeaway for Rivytt |
|---|---|---|
| **C1 Command (Idempotency & Revision Fencing)** | `conversation_{edit,queued_edit,steer}_deliveries` (`PK(conversation_id, client_message_id)` + `request_hash`), `agent_switches` (`UQ(session_id, idempotency_key)` + `v1:<64-hex>` `request_fingerprint`), `sessions.revision`, `sessions.client_request_id` | Store command receipts and request payload digests (`v1:<sha256>`) inside the **same SQLite transaction** as state transitions; reject mismatched body on duplicate ID and reject stale `expected_revision`. |
| **C2 Event (Ordered Journal & Replay)** | `change_log` (`seq AUTOINCREMENT`, JSON `payload`) + `*_cdc_*` SQLite triggers + `GET /api/v1/events?after=` (`Last-Event-ID`) | Prefer explicit application-level event appends in the single Core writer transaction over 58 implicit SQLite triggers (easier to test and audit in Node), keeping monotonic `seq` + `Last-Event-ID` cursor replay. |
| **C6 Evidence & Review Short-Circuiting** | `review_run.target_sha` short-circuiting, `session_artifacts` (`file_dev`, `file_ino`, `file_birth`, `file_generation`, `file_mtime`), `session_artifact_versions` (`sha256`, `size`, `restored_from`) | Bind verification/review artifacts to exact `target_sha` + file identity tuples (`dev/ino/mtime/sha256`) so any workspace drift invalidates prior review/evidence automatically. |
| **Host Supervision & Reconnect (`P02`)** | `ao-chat-host.exe` (`persistenthost`) lock + descriptor JSON + `acp-prompt.journal` + frame buffering on detach | Keep Rivytt's Node provider host small and dependency-light, journal active turns on disk, and buffer server requests during UI/Core reconnects rather than splicing uncertain streams. |
| **SQLite Migrations (`P07`)** | `goose_db_version` + `_next`/`_new` table-rebuild pattern (`CREATE TABLE *_next ... INSERT ... DROP ... RENAME`) + `AO_ALLOW_NEWER_SCHEMA` guard | Use explicit versioned SQL migrations with shadow-table rebuilds and fail-closed version checks (never silently downgrade or allow older writers on newer schema). |
| **Access Grants & OpenAPI Codegen (`P03–P04`)** | Embedded OpenAPI 3.1.0 YAML (`548` ops) + `access` grant check (`read\|operate\|manage`, project scope, `/api/v1/access/check`) | Generate TypeScript client/server types from one schema and enforce capability checks uniformly at the Core boundary rather than ad-hoc per-handler checks. |

### 8.2 Open Unknowns (`unknown`)
1. **Wire frame formats for `/mux` and `/ws`:** `wsjson` is observed on `terminalMuxConn` (`AllowPanes`, `Ping`, `ReadJSON`, `WriteJSON`), but exact JSON message schemas for PTY resize/input/output multiplexing and `/ws` are unknown without disassembling `httpd` handlers or running a live session.
2. **Exact HTTP method + route coverage outside OpenAPI:** `/healthz`, `/readyz`, `/mux`, `/ws`, `/api/v1/sessions/{id}/browser/live`, and `/oauth/mcp/callback` exist in binary strings outside the embedded OpenAPI 3.1.0 paths block; exact query parameters and auth exemptions for each are inferred/unverified.
3. **`ao-chat-host.exe` binary framing & `Descriptor` validation rules:** Struct fields (`acpState`, `ownershipFingerprint`, `protocol`, `token`) are observed via JSON tags, but exact IPC framing (newline-delimited JSON vs length-prefixed) and lock timeout constants are unknown.
4. **Runtime trigger interactions & `writable_schema` repair triggers:** The exact migration order across all 41 `ALTER TABLE` targets and the conditions invoking `UPDATE sqlite_master` schema repairs were not reconstructed from `goose` migration timestamps.
5. **Exact `snowball` vs `session_search_fts` scoring weights:** `ao.exe` links `snowball/english` + `SessionSearchKindWeights` + `session_search_fts`, but exact BM25 column weights and ranking formula remain unknown.
