# 07 · Rivytt Mapping, Adopt/Adapt/Skip Matrix & Open Gaps

**Date:** 2026-12-25 · Synthesizes [01](01-daemon-api-and-data-model.md)–[06](06-browser-and-acp-bridges.md) against **Rivytt v0.10.2**, contracts **C1–C7** ([../target-architecture.md](../target-architecture.md)), and phases **P01–P13** ([../implementation-phases.md](../implementation-phases.md)).

**Guiding rule:** Keep Rivytt **local-first, Electron 45 + React 19 + TS + Node 26 + SQLite** (decision D1). Adopt Orchestrator’s *proven concurrency, protocol, and UX invariants* — **do not** adopt its Go daemon rewrite, cloud relay, telemetry stack, or bloated dependency tree.

---

## 1. Top 12 Highest-Leverage Patterns to Build into Rivytt

Ranked by engineering payoff per unit of complexity:

| # | Pattern from Orchestrator v0.16.2 | Spec Ref | Rivytt Phase / Contract | Rivytt Target Files |
|---|---|---|---|---|
| 1 | **`afterSequence` + 64-bit `settledDigest` cursor replay** — exclude `queued`/`running` turns and `running`/`pending` activities from cursor; abort tail splice on branch/compaction mismatch; reconcile up to N older pending activities | [02](02-session-chat-and-streaming.md) | **P02 / P07 · C2** | `src/scheduler/journal.ts`, `desktop/ui/src/main.tsx`, `desktop/workspace.cjs` |
| 2 | **Multiplexed stdio adapter host** — redirect `console.*` → `stderr` before NDJSON, per-channel `AbortController`, race `dispose()` against 1 s timeout before `query.return()`, explicit `settingSources: []` | [06](06-browser-and-acp-bridges.md) | **P02 · C3** | `src/planner/session-host.ts`, `desktop/main.cjs`, `desktop/operation.mjs` |
| 3 | **Single-flight send lock + 10 s stop latch + `controllerEpoch` fencing** — prevent duplicate sends, late output resurrecting a stopped turn, or stale model-option responses overwriting newer picks | [02](02-session-chat-and-streaming.md) | **P02 · C1 / C3** | `desktop/operation.mjs`, `desktop/ui/src/AccountPicker.tsx`, `desktop/ui/src/main.tsx` |
| 4 | **CDC `change_log` + debounced SSE invalidation** (`150 ms` / `5 s` ceiling) with degraded polling fallback (`15–30 s`) instead of constant 1.5 s polling | [01](01-daemon-api-and-data-model.md), [03](03-orchestration-board-and-attention.md), [04](04-workspace-inspector-and-terminal.md) | **P01 / P07 · C2** | `src/scheduler/journal.ts`, `src/dashboard/server.ts`, `desktop/workspace.cjs` |
| 5 | **Single-source API contract codegen** (schema → typed client & server) instead of hand-synced `desktop:*` IPC shapes | [01](01-daemon-api-and-data-model.md) | **P02 / P03 · C1** | `src/contract.ts`, `desktop/preload.cjs` |
| 6 | **Separate CLI readiness from multi-account identity binding**, with `stopTurn` required before switching bound identity mid-session | [05](05-accounts-auth-and-security.md) | **P02 · C3** | `src/codex-profile.ts`, `src/antigravity.ts`, `desktop/account-state.cjs` |
| 7 | **4-way attention projection from one canonical state** (board `Needs you` pinned top, sidebar rank, child urgency 4→1, tray state) + watched-session notification suppression | [03](03-orchestration-board-and-attention.md) | **P08 · F23** | `desktop/ui/src/task-view.ts`, `desktop/ui/src/WorkspacePanels.tsx` |
| 8 | **`expectedFileFingerprint` optimistic lock on file edits** + batched diffs (e.g., 24/batch, ≤512 KB) | [04](04-workspace-inspector-and-terminal.md) | **P04 / P05 · C5 / C6** | `desktop/folder.mjs`, `desktop/source-control.mjs`, `src/git/integrate.ts` |
| 9 | **Token-over-stdin** (`*_TOKEN_STDIN=1`) + **capability-granted custom preview schemes** (`GET`/`HEAD` only, `no-store` for snapshots, strict path containment) | [05](05-accounts-auth-and-security.md), [06](06-browser-and-acp-bridges.md) | **P04 / P06 / P09** | `desktop/main.cjs`, `desktop/bootstrap.mjs` |
| 10 | **Crash-loop cap (6 exits / 5 min)** + `keepsRunning` quit-confirm dialog + redacted lifecycle JSONL (`~` and `[url]`) + pre-ready IPC event queue + main-world rate-limited error capture | [05](05-accounts-auth-and-security.md) | **P01 / P07 / P09** | `desktop/main.cjs`, `desktop/preload.cjs`, `desktop/runtime.mjs` |
| 11 | **Closed Shadow DOM** for any preview annotation overlay + **`revision`-gated `setBounds`/`boundsApplied`** if adopting `WebContentsView` | [06](06-browser-and-acp-bridges.md) | **P06 · F15** | `desktop/main.cjs`, `desktop/ui/src/WorkspacePanels.tsx` |
| 12 | **Strict Electron fuses + `rea audit-release-exposure` CI gate** (fix Orchestrator’s gaps: disable `EnableNodeOptionsEnvironmentVariable`, enable `EnableCookieEncryption`, forbid `.pdb`/`.iobj`/`.obj` in ASAR, scan credential markers) | [05](05-accounts-auth-and-security.md) | **P09 · F24 / F38** | `desktop/build.mjs`, `desktop/sign-release.ps1`, `package.json` |

---

## 2. Full Subsystem Matrix: Adopt / Adapt / Defer / Skip

| Subsystem / Feature | Orchestrator v0.16.2 Mechanism | Verdict | Rivytt Contract / Phase | Rationale |
|---|---|---|---|---|
| **Local supervisor process** | Go `1.27.4` daemon (`ao.exe`) + `ao-chat-host.exe` journal shim | **ADAPT** (in Node 26) | D1 · P07 · C1–C2 | Same isolation benefits without Go rewrite/dual-runtime packaging cost. |
| **SQLite + versioned migrations + FTS5** | `modernc.org/sqlite` + `goose/v3` + `session_search_fts` (`snowball`) + `conversation_messages_fts` | **ADAPT** | P07 · D6 | Add checksummed migrations + FTS5 history search later; keep scheduler SQLite authoritative. |
| **CDC `change_log` + SSE replay** | 58 `*_cdc_*` triggers → `/api/v1/events?after=` | **ADAPT** | P02 / P07 · C2 | Implement sequence + outbox inside SQLite transaction (no heavy trigger explosion needed). |
| **OpenAPI-generated client** | Embedded 1.16 MB OpenAPI 3.1.0 YAML → `openapi-typescript` | **ADAPT** | P02 / P03 · C1 | Use one JSON Schema / TS contract for IPC & optional loopback API; skip YAML bloat. |
| **MCP helper (`ao-mcp.exe`)** | Standalone binary calling daemon via `AO_TOKEN` + `X-AO-Caller-Session` | **DEFER** | P11 · F31 / F32 | Add only after Core C1/C5 grants stabilize. Caller-session header pattern is great. |
| **Conversation cursor + `settledDigest`** | `afterSequence` excluding active items + 64-bit digest splice guard | **ADOPT** | P02 / P07 · C2 | Directly prevents subtle torn/duplicated transcripts across reconnects. |
| **Cold-start transcript cache** | IndexedDB (`ao-local-chats` 4 MiB, LRU), rendered `inert` until live sync | **ADAPT** | P01 / P07 | Useful once threads grow large; must stay visibly stale/inert until reconciled. |
| **Queue dock (`reorder`/`edit`/`cancel`/`promote`)** | Local queued follow-ups before dispatch | **ADOPT** | P08 · F05 | Matches Rivytt P08 queue-and-fork plan cleanly. |
| **In-flight steering** | Steer active turn | **DEFER** | P08 · F05 | Only enable on providers that pass C3 steering conformance. |
| **Rich composer (`Lexical` + mentions)** | `@` file refs, artifact pickers, draft-risk tracking | **ADAPT** | P03 · F06 | Start with lightweight keyboard-accessible picker + draft preservation; skip Lexical bloat unless needed. |
| **Process RAM/CPU diagnostics panel** | `SessionMemoryPanel` (`/usage/sessions/memory`, pressure) | **ADAPT** | P07 / P09 · F25 | Great lightweight diagnostic; clearly label as *process memory*, not LLM memory. |
| **Semantic cross-session memory** | Not confirmed in analyzed chunks | **DEFER** | P11 · F08 | Keep off by default, project-scoped, inspectable, and deletable. |
| **Session state + 4 attention projections** | 16 statuses → 26 display statuses; board/sidebar/child/tray | **ADAPT** (simpler) | P08 · F23 | Keep Rivytt’s smaller canonical state set (see `target-architecture.md`), project all views from it. |
| **5-column Kanban board** | `building`, `validating`, `needs_review`, `ready`, `archive` | **ADAPT** | P08 · F23 | Pin `Needs you` top; never show `Ready to merge` for unverified or non-Git folders. |
| **Delegation & child reconciliation** | `ao_action` spawns matched against live child DTOs | **ADAPT** | P08 · F20 / F21 | Essential once P08 enables optional 2-worker split; preserve parent-authority subset rule. |
| **Presence polling (`3 s`, batches of 100)** | `useSessionParticipants` | **SKIP** (for now) | P13 · F35 | Single-user local desktop has no multi-user presence need. |
| **RRULE Automations & templates** | `rrule-go`, IANA TZ, `call` webhooks, 3 read-only templates | **DEFER** | P12 · F33 | Good clean design to revisit in P12 with explicit scoped consent + deduplication. |
| **Notification suppression + 12 kinds** | Suppress alerts for currently watched session; tray badge | **ADOPT** (subset) | P08 · F23 | High UX payoff, low complexity. |
| **Recursive split tree + 4-LRU `<Activity>`** | `ao.splitPaneGroups` + drag-docking portals | **DEFER** | P06+ | Rivytt’s 3-pane layout + narrow-window sheet is cleaner and simpler until multi-terminal arrives. |
| **Batched diffs + `expectedFileFingerprint`** | 24/batch, ≤512 KB, Shadow DOM `<diffs-container>`, Shiki worker | **ADAPT** | P05 · F16 | Fingerprint locking + batch caps prevent races and UI freezes; lazy-load diff viewer. |
| **Persistent terminal (`go-pty` + `vt-go`)** | `/mux` `32 KiB` chunks, `attach`/`replay-end`, DEC `?2026`, WebGL2 LRU (8) + 3 s fallback, `resize(0,0)` on hide | **ADAPT** (later) | P04 / P11 · F10 / F30 | Excellent engineering reference if Rivytt adds interactive PTY later; keep P04 checks structured first. |
| **Offscreen artifact snapshots** | `ao-artifact-preview://cache/`, `500 ms` dwell, JSON-RPC 2.0 sandboxed iframe | **ADAPT** (simplified) | P06 · F15 / F36 | Keep Rivytt’s isolated ephemeral preview window first; add snapshot cache only if needed. |
| **PR merge/stack/auto-review controls** | GitHub PR actions inside inspector | **DEFER** | P10 · F28 | Keep Rivytt’s manual Git + owner-approved apply (D7); add forge integration in P10. |
| **Create Project flow** | `imports/validate`, stepwise `prepare-git`, keep-checkout recovery | **ADAPT** | P06 · F14 | Matches Rivytt’s optional-Git folder UX well. |
| **Credential vault (`safeStorage` + AES-256-GCM)** | `key.bin`/`items.sealed`/`audit.jsonl`, 12-encoding scrubbing, CDP isolated-world fill | **DEFER** | P09+ | Not needed while Rivytt uses official provider logins; **do** reuse the 12-encoding redaction idea for logs! |
| **Telemetry (`PostHog` + `Sentry`)** | Consent-generation gating (`telemetry_policy.json`) | **SKIP** (telemetry) / **ADOPT** (consent-gen pattern) | P09 · F25 | Keep Rivytt zero-telemetry local-only; reuse `expectedGeneration` check on any policy toggles. |
| **`desktop-version-floor.json`** | Remote semver `min`/`latest` check with GitHub URL allowlist | **ADAPT** | P09 · F24 | Keep **one** canonical update metadata URL (avoid Orchestrator’s 3-repo drift). |
| **Chrome MV3 bridge (`dev.ao.browser_bridge`)** | `<all_urls>`, `debugger`, 120 s consent, 10 m cooldown, tab groups | **SKIP** (for P06) / **ADAPT** (consent cooldown) | P06 · F15 | Too broad a permission surface early; keep Rivytt preview isolated and origin-bound (D9). |
| **Rust `agent-browser.exe`** | External browser automation binary (v0.45.0) | **SKIP** | D9 | Evaluate Playwright behind Runner later instead of shipping opaque binary. |
| **Cloud relay / remotes / lending / QR** | WorkOS, `cloudflared`, `rsc.io/qr`, remote host sync | **SKIP** | P13 · F34 / F35 | Out of scope until local P01–P09 ship and threat model is approved. |
| **`rehype-raw` + `rehype-sanitize`** | Raw HTML enabled then sanitized | **SKIP** | D2 · P01 · F01 | Keep Rivytt’s stricter raw-HTML-OFF policy in `react-markdown`. |
| **ASAR `better-sqlite3` build junk** | ~70+ MB `.iobj`/`.pdb`/`sqlite3.c`/`.obj`/`.lib` shipped | **SKIP** | P09 | Enforce clean ASAR allowlist + `rea audit-release-exposure` in CI. |

---

## 3. Suggested Rivytt Implementation Sequence (Updated with RE Evidence)

1. **P01 (Immediate polish & observability):** Add main-world rate-limited error capture + pre-ready IPC event queue + `~`/`[url]` redacted lifecycle JSONL. Keep Markdown raw-HTML-off. Keep bundle lean.
2. **P02 (Streaming & host reliability):** Build persistent Node host using `claude-host.mjs`’s NDJSON multiplexer (`console.*` → `stderr`, per-channel `AbortController`, 1 s dispose race, stdin token passing, explicit `settingSources`). Add single-flight send lock, 10 s stop latch, `controllerEpoch` option fencing, `afterSequence` + `settledDigest` cursor replay, and CLI-vs-account readiness separation (`stopTurn` before identity swap).
3. **P03–P04 (Contracts & bounded tools):** Generate C1/IPC types from one schema. Emit structured uppercase error codes mapped to UI recovery actions. Add `expectedFileFingerprint` locks before any file edits.
4. **P05–P06 (Repair loop & preview):** Replace polling with debounced SSE invalidation (`150 ms` / `5 s`, fallback polling on disconnect). Add batched diffs (`24/batch`, ≤512 KB) lazy-loaded out of initial bundle. Use capability-granted preview schemes (`GET`/`HEAD` only, `no-store`) and closed Shadow DOM if adding overlays.
5. **P07 (Core supervisor & recovery):** Consolidate forks behind one supervised Core process with `keepsRunning` quit-confirm dialog, crash-loop cap (6 exits / 5 min), checksummed SQLite migrations, and SQLite sequence/outbox replay.
6. **P08 (Optional 2-worker delegation):** Canonical attention projection across board/sidebar/child/tray, pinned `Needs you`, watched-session alert suppression, and queue dock (`reorder`/`edit`/`cancel`/`promote`).
7. **P09 (Release hardening):** Flip all Electron fuses (`EnableNodeOptionsEnvironmentVariable=false`, `EnableCookieEncryption=true`, etc.), single canonical update/version-floor config, ASAR bloat check, and `rea audit-release-exposure` gate (catching `.pdb` leaks and credential markers).

---

## 4. Consolidated Open Unknowns

These items cannot be established from the static pass alone and remain explicitly **unknown**:

1. **`ao.exe` internal Go branching** — `/mux` & `/ws` exact JSON frame layouts, non-OpenAPI route auth/params, `goose` migration order, FTS5 BM25 weights, `rrule-go` DST/misfire policy, PTY replay ring-buffer limits, Windows ConPTY sandbox behavior, and daemon-side provider OAuth/token storage. *(Requires Ghidra 12.2+ or authorized runtime observation if ever needed.)*
2. **`ao-chat-host.exe` IPC wire framing** — Role inferred from package names (`providerPool`, `acpRelay`, `acp-prompt.journal`), exact framing unknown.
3. **`agent-browser.exe` internals** — Inferred Rust binary (v0.45.0 license), no `.dep-v0` metadata.
4. **`dev.ao.browser_bridge` native host registration** — Exact Windows registry / manifest installer path outside inspected files.
5. **Unextracted / partial frontend chunks** — Primary `/api/v1/events` push subscriber (`Mn` in `index-DhVK6i9C.js`), `BotPanel` / `useCloudAutomations` internals, `CloudUsageLimits` / `usage-format`, main-process IPC eviction for `artifactSnapshot` / `localFile` / `saveDroppedFile`, and `main.js` tray/sound gating.
6. **Credential marker hit (`ev_50203f1b…`)** — `pem.private_key` matched at `.vite/build/webapi-BgpV54gi-C29bXQDq.js:2`; intentionally not read to avoid exposing potential secrets. Unknown whether real key, fixture, or regex.
7. **Runtime behavior** — Zero live execution, network capture, or browser-extension interaction was performed.
