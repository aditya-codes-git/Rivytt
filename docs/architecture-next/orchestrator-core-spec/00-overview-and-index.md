# Orchestrator v0.16.2 — Core Feature Specification (Index)

**Date:** 2026-12-25 · **Target:** `C:\Users\Aditya\AppData\Local\Programs\agent-orchestrator` (`Orchestrator` v0.16.2, MIT, Go backend VCS `d3eb90a81`, built `2026-12-17T16:57:25Z`, Electron `44.7.0`) · **Consumer:** Rivytt v0.10.2 (`D:\Projects\Personal\Rivytt`).

This specification suite complements the high-level overview in [../agent-orchestrator-re-analysis.md](../agent-orchestrator-re-analysis.md) with **subsystem-level, clean-room engineering specs** recovered statically from the shipped desktop installation using **REA 7.2.0** plus targeted read-only extraction scripts.

> [!IMPORTANT]
> **Clean-room & safety boundary:** No target binaries were executed, no secrets or private keys were extracted, and no proprietary source code is copied verbatim. Every file records **behavioral contracts, data models, state machines, wire protocols, and edge cases** labeled explicitly as `observed`, `derived`, `inferred`, or `unknown`.

---

## Reading Order

| Doc | Subsystem | Primary Sources Analyzed | Size |
|---|---|---|---:|
| [01-daemon-api-and-data-model.md](01-daemon-api-and-data-model.md) | Go backend topology, SQLite schema (136 tables, 2 FTS5, 58 CDC triggers), 548 OpenAPI 3.1.0 operations, `ao-mcp.exe` (~34 tools), `ao-chat-host.exe`, CLI | `ao.exe`, `ao-mcp.exe`, `ao-chat-host.exe` | 41.9 KB |
| [02-session-chat-and-streaming.md](02-session-chat-and-streaming.md) | `useConversation` cursor/replay + 64-bit `settledDigest`, IndexedDB cold-start cache, turn lifecycle, queue/steer/interrupt, `TurnSettingsBar`, mentions/file refs, process memory diagnostics | `useConversation`, `SessionChatSurface`, `TurnSettingsBar`, `SessionMemoryPanel`, `chat-file-reference`, `mentionSuggestions`, `OrchestratorStartingChat` | 33.4 KB |
| [03-orchestration-board-and-attention.md](03-orchestration-board-and-attention.md) | 16-status / 26-displayStatus state machine, 4 attention projections, 5-column Kanban board, delegation/participants, navigation hierarchy, RRULE automations, notifications & usage | `SessionsBoard`, `SessionsBoardAdapters`, `SessionOwnerTag`, `_shell.automations`, `_shell.orchestrators`, `_shell.threads`, `notification-preferences-store` | 33.5 KB |
| [04-workspace-inspector-and-terminal.md](04-workspace-inspector-and-terminal.md) | Recursive split tree, 13 inspector tabs, batched diffs + `<diffs-container>`, `expectedFileFingerprint` lock, WebGL2 `XtermTerminal` + `/mux` & Cloud WS, sandboxed artifacts, `CreateProjectFlow` | `SessionInspector`, `SessionView`, `SessionQuickDetails`, `VirtualizedFile`, `XtermTerminal`, `ArtifactThumbnail`, `CreateProjectFlow` | 28.5 KB |
| [05-accounts-auth-and-security.md](05-accounts-auth-and-security.md) | Account vs CLI readiness, login/API-key bindings, usage, vault API & output scrubbing, consent-generation telemetry, custom protocols, updater/version floor, daemon crash cap (6 exits / 5 min) | `useAgentAccounts`, `useAgentReadinessQuery`, `AgentSelectMenuItem`, `_shell.usage`, `main.js`, `preload.js` | 21.8 KB |
| [06-browser-and-acp-bridges.md](06-browser-and-acp-bridges.md) | `claude-host.mjs` multiplexed NDJSON/stdio wire contract, `dev.ao.browser_bridge` MV3 commands, 120 s consent / 10 m cooldown, tab groups + CDP 1.3, closed Shadow DOM `annotate-preload.js`, `WebContentsView` `revision`-gated bounds | `claude-host.mjs`, `browser-extension/*`, `annotate-preload.js`, `main.js` | 20.0 KB |
| [07-rivytt-mapping-and-gaps.md](07-rivytt-mapping-and-gaps.md) | **Adopt / Adapt / Defer / Skip** matrix mapped to Rivytt **C1–C7**, **F01–F39**, **P01–P13**, exact Rivytt file targets, top 12 leverage items, and consolidated open unknowns | Synthesis across `01`–`06` vs Rivytt v0.10.2 | — |

---

## Key Corrections Discovered During Deep Inspection

Earlier surface-level assumptions that static evidence overturned — recorded here so downstream design never repeats them:

1. **`SessionMemoryPanel` / `useSessionMemory` is *not* semantic LLM memory.** It renders read-only **process RAM/CPU and memory-pressure diagnostics** (`/api/v1/usage/sessions/memory`, `/api/v1/usage/memory/pressure`). See [02-session-chat-and-streaming.md](02-session-chat-and-streaming.md).
2. **`ao-mcp.exe` does *not* run `snowball` stemming itself.** `snowball/english` is executed inside **`ao.exe`** for `session_search_fts`; `ao-mcp.exe` forwards search calls to the daemon over `daemonClient` (`AO_TOKEN`, `X-AO-Caller-Session`). `snowball` in `ao-mcp.exe` is an unused transitive module dependency. See [01-daemon-api-and-data-model.md](01-daemon-api-and-data-model.md).
3. **`better-sqlite3` in Electron is *not* a duplicate daemon database.** It is opened strictly read-only (`readonly: true`, `query_only = ON`) against copied temp files for browser-profile import (with a `512 MiB` sandboxed limit). The accidental 70+ MB packaging bloat comes from shipping its compile intermediates and PDBs. See [06-browser-and-acp-bridges.md](06-browser-and-acp-bridges.md) and [../agent-orchestrator-re-analysis.md](../agent-orchestrator-re-analysis.md).
4. **`ao.exe` embeds its full OpenAPI 3.1.0 specification** (1.16 MB YAML, `0.1.0-route-shell`, 548 operations across 464 `/api/v1/*` paths) directly inside the binary.

---

## End-to-End Runtime Topology

```mermaid
flowchart LR
  UI["Renderer (app://renderer)\nReact 19 + TanStack + Zustand"] <-->|"window.ao IPC"| Main["Electron Main\nProtocols + Views + Updater"]
  Main <-->|"HTTP / SSE /api/v1/events\nWS /mux & /ws"| AO["ao.exe (Go 1.27.4)\nSQLite + FTS5 + CDC\nPTY/VT + Scheduler"]
  UI -.->|"Cloud SSE / WS protocol=2"| Cloud["Cloud Relay (optional)"]
  AO -.->|"isolated relay + journal"| ChatHost["ao-chat-host.exe\n(x/sys only)"]
  AO -.->|"stdio NDJSON"| ACP["claude-host.mjs\n(Node 22.23.5 ACP)"]
  AO -.->|"HTTP daemonClient"| MCP["ao-mcp.exe\n(~34 MCP tools)"]
  Ext["Chrome MV3 Extension\ndev.ao.browser_bridge"] <-->|"Native Messaging"| AO
  Main <-->|"WebContentsView\nrevision-gated bounds"| Preview["Isolated Browser\n& annotate-preload.js"]
```

---

## Evidence Provenance Ledger (REA 7.2.0)

| Artifact | SHA-256 (prefix) | Primary REA Evidence ID | Coverage / Limit |
|---|---|---|---|
| `agent-orchestrator.exe` | `62e73d21993a…` | `ev_b6c1fcf4…` | Electron fuses (complete) |
| `resources/app.asar` | `05f3a53d17e9…` | `ev_0f5f0c16…` | Inventory (complete, 0 contradictions) |
| `app.asar` extracted 45 core JS chunks | `05f3a53d17e9…` | `ev_7414b07e…` | Extraction (complete, 10.48 MB, 0 contradictions) |
| `app.asar` `audit_release_exposure` | `05f3a53d17e9…` | `ev_50203f1b…` | Partial (text-cap on large JS); flagged `.pdb` + `pem.private_key` marker |
| `app.asar` `preload.js` / `annotate-preload.js` | `05f3a53d17e9…` | `ev_e7fd20ef…` | Structure-only AST + direct targeted reads |
| `resources/daemon/ao.exe` | `191dfaf5e1b6…` | `ev_77c3312a…` | Go build info + static DDL/OpenAPI/string extraction (no Ghidra) |
| `resources/daemon/ao-mcp.exe` | `88ea2d278b46…` | `ev_b933cbb2…` | Go build info + static package/tool extraction (no Ghidra) |
| `resources/daemon/ao-chat-host.exe` | `2f3ebf085ea2…` | `ev_200d06c9…` | Go build info + static symbol extraction (no Ghidra) |
| `resources/agent-browser/agent-browser.exe` | `191a4a04bed6…` | `ev_db418ca5…` | Inferred Rust binary (no `.dep-v0`) |
| `resources/browser-extension/` | `562c5ce7b67b…` | `ev_5219f789…` | JS AST + direct read of MV3 scripts |
| `resources/acp-runtime/claude-host.mjs` | — | direct read | Full 63-line file inspected |

**Evidence labels used across `01`–`07`:**
- **`Observed`**: Directly present in shipped JS, SQL DDL, OpenAPI YAML, manifest, or Go build metadata.
- **`Derived`**: Computed or aggregated from observed records (e.g., counts, groupings, enum unions).
- **`Inferred`**: Architectural role deduced from naming, imports, and caller wiring without runtime proof or Go decompilation.
- **`Unknown`**: Cannot be established from static artifacts alone (requires Ghidra, runtime capture, or unextracted chunks).
