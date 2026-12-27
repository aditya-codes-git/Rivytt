# Agent Orchestrator v0.16.2 — Reverse-Engineering Analysis for Rivytt

**Date:** 2026-12-25 · **Target:** `C:\Users\Aditya\AppData\Local\Programs\agent-orchestrator` (`Orchestrator` v0.16.2, MIT) · **Compared against:** Rivytt v0.10.2 (`D:\Projects\Personal\Rivytt`) and [architecture-next](README.md).

> **Deep feature-level spec:** For full subsystem-level contracts, SQLite schema, 548 OpenAPI operations, chat/streaming cursor protocol, attention state machine, inspector/terminal specs, auth/vault/telemetry, and browser/ACP bridges, see [orchestrator-core-spec/00-overview-and-index.md](orchestrator-core-spec/00-overview-and-index.md).

This document is an architectural, static-analysis review performed with **REA 7.2.0** (no target binaries were executed, no source code was copied, and no credentials or secrets were extracted). Every claim distinguishes **observed** artifact facts, **derived** metadata, **inferred** roles, and **unknown** runtime behavior.

> [!NOTE]
> The existing [research-and-feature-matrix.md](research-and-feature-matrix.md) reviewed Rivytt 0.6.0 against upstream source docs. This report adds ground-truth evidence from the **shipped Windows desktop build** of Orchestrator v0.16.2 (Go daemon commit `d3eb90a81`, built `2026-12-17T16:57:25Z`, Electron `44.7.0`) and compares it directly against **Rivytt v0.10.2** (Electron `45.8.2`, Node `26`, React `19.3.1`, Vite `8.4.5`).

---

## 1. Executive Summary — What Actually Matters for Rivytt

1. **Orchestrator’s core advantage is clean process separation, not Electron magic.** The Electron shell (`app.asar`) is a UI shell + native-view host + updater/tray wrapper. Durable state, SQLite migrations, HTTP/WS API, PTY/VT emulation, ACP orchestration, scheduling, and file watching live in a **single local Go daemon** (`ao.exe`), isolated from renderer crashes and window closes.
2. **Rivytt does *not* need a Go rewrite.** Per [decisions-and-handoffs.md](decisions-and-handoffs.md) (D1), Rivytt should keep Electron + React + TypeScript + Node 26 + SQLite, and **adopt Orchestrator’s *boundary patterns*** inside a single supervised Node Core process (typed OpenAPI/schema contract, capability-granted custom protocols, token-over-stdin, single-instance lock, multiplexed stdio adapter host, clean quit/drain state machine).
3. **Rivytt’s Electron security posture is already stricter than Orchestrator’s in several areas.** Rivytt already disables `webviewTag`, denies permissions and downloads globally, rejects raw HTML in Markdown (planned D2), and isolates app previews into ephemeral `rivytt-preview-<uuid>` partitions. Orchestrator ships some real packaging and hardening mistakes Rivytt must avoid (70+ MB of `better-sqlite3` build intermediates/PDBs inside `app.asar`, `EnableNodeOptionsEnvironmentVariable` left enabled, `EnableCookieEncryption` disabled, and a `pem.private_key` marker hit in a shipped bundle).
4. **Orchestrator confirms several roadmap choices in Rivytt’s P01–P13 plan:** single-source-of-truth typed API contracts, lazy-loaded route/feature chunks, server-owned session/PTY state, structured error codes with rate-limited capture, consent-gated browser control in isolated tab groups, and explicit version/upgrade compatibility checks.

---

## 2. Shipped Topology & Process Architecture

```mermaid
flowchart TD
  subgraph Shell["Electron 44.7.0 Shell (agent-orchestrator.exe)"]
    UI["Renderer (app://renderer)\nReact 19 + TanStack Router/Query + Zustand"]
    Preload["preload.js (window.ao, 31.6 KB)\n+ annotate-preload.js + privacy-guide-preload.js"]
    Views["WebContentsView native browser\n+ offscreen snapshot windows"]
    Main["main.js (1.9 MB)\n144 invoke + 8 send IPC channels\nCustom protocols + updater + tray"]
  end

  subgraph Daemon["Go 1.27.4 Local Backend (resources/daemon/)"]
    AO["ao.exe (90.4 MB)\nchi HTTP + WebSocket + winio\nmodernc SQLite + goose + go-pty + vt-go"]
    MCP["ao-mcp.exe (16.3 MB)\nMCP Go SDK v1.9.1 + snowball"]
    ChatHost["ao-chat-host.exe (6.5 MB)\nMinimal supervisor shim (x/sys only)"]
  end

  subgraph Helpers["Bundled Runtimes & Bridges"]
    ACP["acp-runtime/ (Node 22.23.5)\nclaude-host.mjs (multiplexed NDJSON)\n@agentclientprotocol/claude-agent-acp 0.118.0"]
    AB["agent-browser.exe (22.7 MB)\nInferred Rust binary (v0.45.0 license)"]
    Ext["browser-extension/ (MV3 v0.1.0)\ndev.ao.browser_bridge Native Messaging"]
  end

  UI <--> Preload <--> Main
  Views <--> Main
  Main -->|"spawn + AO_BROWSER_RUNTIME_TOKEN_STDIN\nHTTP/WS loopback (/healthz, /api/v1/*)"| AO
  AO -.->|"inferred helper"| MCP
  AO -.->|"inferred helper"| ChatHost
  AO -.->|"AO_ACP_RUNTIME_DIR"| ACP
  AO -.->|"AO_AGENT_BROWSER_PATH"| AB
  Ext <-->|"chrome.runtime.connectNative"| AO
```

### Artifact Inventory & Provenance

| Artifact | Size (bytes) | SHA-256 (prefix) | Identity / Toolchain | REA Evidence ID |
|---|---:|---|---|---|
| `agent-orchestrator.exe` | 246,343,168 | `62e73d21993a…` | PE x86_64, Electron `44.7.0` | `ev_b6c1fcf4…` |
| `resources/app.asar` | 109,183,285 | `05f3a53d17e9…` | ASAR (757 files, 336 dirs, 0 integrity contradictions) | `ev_0f5f0c16…` |
| `resources/daemon/ao.exe` | 90,363,904 | `191dfaf5e1b6…` | Go `1.27.4`, `cmd/ao`, 59 deps, VCS `d3eb90a81`, `vcs.modified=true` | `ev_77c3312a…` |
| `resources/daemon/ao-mcp.exe` | 16,251,392 | `88ea2d278b46…` | Go `1.27.4`, `cmd/ao-mcp`, 13 deps | `ev_b933cbb2…` |
| `resources/daemon/ao-chat-host.exe` | 6,473,728 | `2f3ebf085ea2…` | Go `1.27.4`, `cmd/ao-chat-host`, 1 dep (`golang.org/x/sys`) | `ev_200d06c9…` |
| `resources/agent-browser/agent-browser.exe` | 22,651,904 | `191a4a04bed6…` | PE x86_64, Rust (inferred via `/rustc/<40-hex>/`), no `.dep-v0` | `ev_db418ca5…` |
| `resources/acp-runtime/` | — | — | Node `22.23.5`, `@agentclientprotocol/claude-agent-acp` `0.118.0` | direct read |
| `resources/browser-extension/` | — | `562c5ce7b67b…` | Chrome MV3 `0.1.0`, host `dev.ao.browser_bridge` | `ev_5219f789…` |

> **Evidence boundary:** Solid arrows in the diagram are directly observed in `main.js` / `preload.js` / `background.js`. Dashed arrows (`ao.exe` → `ao-mcp.exe`, `ao-chat-host.exe`, `acp-runtime`, `agent-browser.exe`) are **inferred** from packaging layout, `AO_*` env vars passed by `main.js`, and Go module metadata; `ao.exe` itself was not disassembled or executed.

---

## 3. Deep-Dive Findings by Subsystem

### 3.1 Go Daemon (`ao.exe`, `ao-mcp.exe`, `ao-chat-host.exe`)

From REA’s `inspect_go_binary` metadata (`ev_d83b68c5…`, `ev_f133779a…`, `ev_e666944a…`, `ev_2cd94962…`), Orchestrator compiles with `-trimpath=true`, `CGO_ENABLED=1`, and Go `1.27.4`:

| Capability | Dependencies Observed | Architectural Lesson for Rivytt |
|---|---|---|
| **Storage & migrations** | `modernc.org/sqlite v1.51.0` + `github.com/pressly/goose/v3 v3.27.1` | Versioned SQL migrations run explicitly inside Core instead of ad-hoc table patching. |
| **Local API & IPC** | `chi/v5 v5.1.0` + `coder/websocket v1.8.14` + `Microsoft/go-winio v0.6.2` | Combine HTTP (typed OpenAPI) + WebSocket/stream + Windows Named Pipe for owner-only local IPC. |
| **Agent protocols** | `coder/acp-go-sdk v0.13.5` + `modelcontextprotocol/go-sdk v1.9.1` + `jsonschema-go v0.4.3` | Keep MCP and ACP protocol adapters decoupled from the UI shell; `ao-mcp.exe` ships as a standalone helper forwarding to the daemon, while `ao.exe` runs `kljensen/snowball` stemming for `session_search_fts` (verified in [orchestrator-core-spec/01-daemon-api-and-data-model.md](orchestrator-core-spec/01-daemon-api-and-data-model.md)). |
| **PTY & server-side VT** | `aymanbagabas/go-pty v0.2.3` + `unixshells/vt-go v0.2.0` | Maintaining a server-side terminal state machine lets clients reconnect without losing terminal output. |
| **Scheduling & watch** | `teambition/rrule-go v1.8.2` + `fsnotify v1.10.1` + `sethvargo/go-retry v0.3.0` | RFC 5545 recurrence rules + filesystem watching + bounded retry live in the supervisor (Rivytt P12). |
| **CLI & config** | `spf13/cobra v1.10.1` + `go-toml/v2 v2.4.3` + `yaml.v3` | Same daemon binary serves CLI (`ao triage`, `ao daemon`) and background service. |
| **Misc** | `yuin/goldmark v1.8.2`, `rsc.io/qr v0.2.0`, `getsentry/sentry-go v0.48.0` | QR generation likely supports remote/mobile pairing (out of scope until Rivytt P13). |

**Tiny isolated host shim (`ao-chat-host.exe`):** depends *only* on `golang.org/x/sys v0.49.0` — a strong pattern for keeping crash/OS-level supervision shims tiny and auditable.

**Daemon lifecycle observed in `main.js`:**
- Controlled via `AO_KEEP_DAEMON`, `AO_DAEMON_SCOPE` (`systemd` / `off` on Linux, optional memory caps `AO_DAEMON_MEMORY_HIGH` / `AO_DAEMON_MEMORY_MAX`), `AO_RUN_FILE`, `AO_DATA_DIR`, and `AO_PORT`.
- Passes the browser runtime bearer token over **stdin**, *never* in env vars or argv: `AO_BROWSER_RUNTIME_TOKEN: ""`, `AO_BROWSER_RUNTIME_TOKEN_STDIN: "1"`.
- Logs lifecycle events to `desktop-lifecycle.jsonl` / `desktop-run.json` with a redaction helper (`w3`) that replaces home paths with `~` and URLs with `[url]`.
- `app:quit-confirm-request` passes `{ keepsRunning: boolean }` so the user explicitly knows when closing the window leaves background work running vs stopping it.

### 3.2 Multiplexed ACP Runtime (`resources/acp-runtime/claude-host.mjs`)

Direct inspection of `claude-host.mjs` (63 lines, running on bundled Node `22.23.5`) reveals a remarkably clean **single-process stdio multiplexer** pattern that Rivytt can reuse for persistent Node provider hosts in **P02**:

- **Protocol hygiene:** Immediately redirects `console.log`, `console.info`, `console.warn`, and `console.debug` to `console.error` so stray library logs never corrupt the NDJSON frame stream on `stdout`.
- **Per-channel multiplexing:** Tracks active chats in a `Map` keyed by `channel`, each wired to its own `ReadableStream`/`WritableStream` and `AbortController`.
- **Bounded teardown:** Closing a channel races `agent.dispose()` against a **1-second timeout**, then aborts the `AbortController`, settles `query.return()` on every session, closes the readable stream, and emits `{ channel, closed: true }`.
- **No silent env leaks:** Resolves settings with `{ settingSources: [] }` explicitly rather than blindly inheriting user shell configuration.

### 3.3 Electron Shell, IPC Surface & Custom Protocols

From `ev_e7fd20ef…`, `ev_b766c3e5…` (note: partial semantic coverage — `main.js` hit the 524,288-state alias cap, supplemented by targeted static text inspection), and direct reads of `preload.js` (31.6 KB):

- **IPC surface size:** `main.js` registers **144 `ipcMain.handle` + 8 `ipcMain.on`** handlers. By contrast, Rivytt’s `desktop/preload.cjs` (2.5 KB) exposes **32 focused `desktop:*` methods**. Keep Rivytt’s surface minimal and strictly typed behind C1 commands rather than mirroring Orchestrator’s cloud/telemetry/remote/vault surface early.
- **High-value shell patterns worth adopting in Rivytt:**
  1. **Early-error capture in main world** (`contextBridge.executeInMainWorld` in `preload.js`): captures pre-React errors/rejections with rate limiting (5/min, 200/day per fingerprint, 128-key overflow cap), suppresses `AbortError` and `expected: true` errors, and walks `error.cause` up to 16 hops for uppercase `code`/`telemetryCode`.
  2. **Buffered pre-ready handoff queues:** Deep links (`ao-app://`), `app:openFolderPath`, and `app:open-settings` queue events if emitted before the renderer mounts a listener, then flush exactly once on subscription.
  3. **Synchronous first-run check:** `sendSync('appState:firstRunLaunch')` prevents onboarding flash (paired with an inline theme script allowed by SHA-256 CSP hash in `index.html`).
  4. **Custom protocols with distinct trust tiers:**
     - `app://renderer` — serves built renderer files with explicit path traversal check (`!resolved.startsWith(root + path.sep)`).
     - `ao-local-file:` — serves local media/assets **only via capability grants** (`resolveMediaGrant(id)`), `GET`/`HEAD` only, HTTP Range support, origin allowlist.
     - `ao-artifact-preview:` — serves isolated artifact previews from a dedicated store with `cache-control: no-store`.
  5. **Native browser composition (`WebContentsView`):** Embeds live browser panes with `browser:setBounds` / `browser:boundsApplied` handshake, separate `annotate-preload.js`, profile partitions, and `browser:overlay` z-order notification when React modals open over native views.
  6. **CLI collision handling (`cliLink` + `cliShadow`):** Detects whether another binary shadows the app’s CLI on `PATH` and offers explicit inspect/link/replace/reveal flows.
  7. **Generated API contract (`package.json`):** `"api:ts": "openapi-typescript ../backend/internal/httpd/apispec/openapi.yaml -o src/api/schema.ts"` paired with `openapi-fetch` and `@tanstack/react-query`.
  8. **Design-system linting:** `"lint:design": "node scripts/design-lint.mjs"` + `@shadcn/lint` + `oxlint`.

- **Why `better-sqlite3` is in Electron (unexpected finding):** It is **not** a duplicate of the daemon’s SQLite database. `main.js` opens it **read-only (`{ readonly: true, fileMustExist: true }`, `pragma query_only = ON`)** against temporary copied files for browser-profile data import.

### 3.4 Frontend Architecture (Chunk Inventory)

From `ev_2470b956…`, Orchestrator builds with Electron Forge + Vite 8 + React 19 + TanStack Router (`@tanstack/react-router`) + Zustand + TanStack Virtual + React Query. Key feature routes/chunks observed:
- Core shell & navigation: `_shell`, `_shell.index`, `_shell.new`, `_shell.threads`, `_shell.sessions`, `_shell.projects._projectId`, `_shell.settings`
- Orchestration & automation: `_shell.orchestrators._orchestratorId`, `_shell.automations`, `_shell.bots._botId`, `SessionsBoard`, `SessionsBoardAdapters`, `SessionOwnerTag`
- Session workspace: `SessionView`, `SessionChatSurface`, `SessionInspector`, `SessionQuickDetails`, `SessionMemoryPanel`, `SessionLinkPreviewCard`, `TurnSettingsBar`, `XtermTerminal`
- Artifacts & rich rendering: `_shell.artifacts`, `ArtifactThumbnail`, `ArtifactSnapshotThumbnail`, `VirtualizedFile`, `ComposerArtifactPicker`, `@pierre/diffs`/`trees`/`highlights`, `mermaid`, `katex`, `pdfjs-dist`, `lexical`
- Remote/cloud/usage: `_shell.host._hostId.*`, `_shell.usage`, `CloudProjectSetup`, `CloudUsageLimits`, `MovedToCloudNote`

*Lesson for Rivytt:* Orchestrator code-splits heavy editors/viewers (`XtermTerminal`, `pdf.worker`, `cytoscape`, `katex`, Shiki/language grammars, `ArtifactThumbnail`) and keeps route chunks tiny (`_shell.settings` is 851 bytes). Rivytt’s single renderer bundle (`desktop/renderer/assets/index-DFW2QhJC.js`, 482 KB) is still lean today — keep heavy future P04–P06 viewers (diff, terminal, PDF/diagrams) lazy-loaded so startup stays fast.

### 3.5 Browser Bridge Extension (`resources/browser-extension/`)

From `ev_5219f789…` and direct manifest/code inspection:
- Chrome MV3 extension using `nativeMessaging` (`HOST_NAME = "dev.ao.browser_bridge"`), `tabs`, `tabGroups`, `scripting`, `storage`, `webNavigation`, `webRequest`, `debugger`, and `alarms`.
- **Clean consent & error model:** Dedicated `consent.html`, `ao-consent-decision`, structured `BridgeError` codes (`HOST_NOT_INSTALLED`, `BROWSER_CHROME_CONSENT_DENIED`, `BROWSER_CHROME_CONSENT_TIMEOUT`, `BROWSER_SITE_BLOCKED`, `BROWSER_TAB_BUSY`, `BROWSER_TAB_HIDDEN`, `CANNOT_CLOSE_LAST_TAB`) mapped to HTTP statuses by the daemon.
- **Tab-group isolation:** Works inside agent-owned Chrome tab groups with explicit `ao-ui-revoke` / `ao-ui-stop-all` kill switches in the extension UI.
- **Security note:** Requests `<all_urls>` host permission and `debugger` — **do not** adopt a Chrome extension bridge early in Rivytt. Per D9 and [implementation-phases.md](implementation-phases.md) P06, keep Rivytt’s initial browser preview strictly inside an isolated, ephemeral, origin-bound Electron window / runner broker.

---

## 4. Security, Hardening & Packaging Audit (What Rivytt Should *Avoid*)

REA’s `inspect_electron_fuses` (`ev_b6c1fcf4…`) and `audit_release_exposure` (`ev_50203f1b…`) surfaced concrete defects in Orchestrator v0.16.2’s shipped Windows package:

| Area | Orchestrator v0.16.2 Observation | Severity / Impact | Rivytt Action |
|---|---|---|---|
| **Electron fuses** | `RunAsNode`: disabled, `EnableNodeCliInspectArguments`: disabled, `EnableEmbeddedAsarIntegrityValidation`: enabled, `OnlyLoadAppFromAsar`: enabled, `GrantFileProtocolExtraPrivileges`: disabled — **BUT** `EnableNodeOptionsEnvironmentVariable`: **enabled**, `EnableCookieEncryption`: **disabled** | Medium | In Rivytt P09 packaging, flip all hardening fuses explicitly (including disabling `EnableNodeOptionsEnvironmentVariable`, which Rivytt already clears manually at fork time in `desktop/main.cjs:66`, and enabling `EnableCookieEncryption` if cookies are stored). |
| **ASAR build bloat** | `app.asar` is **109 MB**. Top 10 largest entries are dead `better-sqlite3` build artifacts: `.iobj` (14.7 MB), `.pdb` (10.6 MB), `sqlite3.c` ×2 (19.0 MB), `sqlite3.lib` (7.1 MB), `.obj` (10.5 MB), `.ipdb` (3.7 MB), `test_extension.pdb` (3.6 MB), plus duplicate `better-sqlite3.node` (~70+ MB wasted). | Medium (size + info leak) | Exclude `.pdb`, `.iobj`, `.ipdb`, `.obj`, `.lib`, `deps/`, and test extensions from Rivytt packages. Prefer Node 26’s built-in `node:sqlite` over native `better-sqlite3` where feasible. |
| **PDB CI path leak** | `test_extension.node` embeds CodeView path `D:\a\agent-orchestrator\agent-orchestrator\frontend\node_modules\better-sqlite3\build\Release\test_extension.pdb`. | Low | Audit release builds with `rea audit-release-exposure` before shipping. |
| **Credential marker hit** | `text.credential_markers` (`high`, `observed`): rule `pem.private_key` matched at `.vite/build/webapi-BgpV54gi-C29bXQDq.js:2`. *(Contents intentionally not inspected/reproduced; could be a fixture, regex, or real key.)* | High (unverified whether live key) | Run `rea audit-release-exposure` in Rivytt P09 release CI to catch accidental PEM/key literals before publish. |
| **HTML in Markdown** | Ships `rehype-raw` + `rehype-sanitize` + `dompurify`. | Low–Med (parser attack surface) | Keep Rivytt D2 choice: `react-markdown` + `remark-gfm` with **raw HTML disabled** and strict URL scheme allowlist. |
| **Repo/update URL drift** | `app-update.yml` uses `OrchestratorInc/agent-orchestrator`, `package.json` uses `aoagents/agent-orchestrator`, and `desktop-version-floor` fetches from `Untrivial-ai/agent-orchestrator`. | Operational drift | Keep a single canonical release metadata module in Rivytt. |
| **Leftover dev preload URL** | Built `index.html` contains `<link rel="preload" href="/src/renderer/assets/fonts/eb-garamond/EBGaramond-Variable.ttf">` (unrewritten dev path). | Minor perf | Verify built `index.html` asset paths resolve cleanly inside packaged Electron smoke tests. |

---

## 5. Side-by-Side Comparison: Rivytt 0.10.2 vs Orchestrator 0.16.2

| Dimension | Orchestrator v0.16.2 (Observed) | Rivytt v0.10.2 (Observed) | Verdict / Next Move for Rivytt |
|---|---|---|---|
| **Backend supervisor** | Always-capable Go `1.27.4` daemon (`ao.exe`), survives window close | `desktop/runtime.mjs` forked per open DB/dir + `main.cjs` per-op forks (`chatHosts` map) | **Adopt** single supervised Node Core process (P02/P07), keep on-demand start |
| **API contract** | OpenAPI YAML → `openapi-typescript` + `openapi-fetch` + React Query | Hand-written `ipcMain.handle('desktop:*')` + `preload.cjs` (32 methods) | **Adopt** single schema source generating IPC/C1 types |
| **Provider adapters** | Go ACP SDK + `claude-host.mjs` multiplexed stdio NDJSON | `src/planner/provider.ts`, `src/codex-profile.ts`, `src/antigravity.ts` | **Adopt** `claude-host.mjs` multiplexing & 1s bounded teardown pattern in P02 |
| **SQLite migrations** | `modernc.org/sqlite` + `goose/v3` | `src/scheduler/schema.ts` + `journal.ts` | **Adopt** explicit checksummed migration runner + generation pointer (P07) |
| **Electron security** | Fuses partially hardened; `app://renderer` + grant-based `ao-local-file:` | Strict `sandbox`/`contextIsolation`/`webSecurity`/`webviewTag: false`/global deny | **Keep** Rivytt’s defaults; **add** grant-based preview protocol & release fuses (P06/P09) |
| **Secrets & token passing** | `AO_BROWSER_RUNTIME_TOKEN_STDIN=1`; encrypted vault IPC | Minimal env, no vault | **Adopt** stdin secret passing for any spawned helper; defer vault until demanded |
| **Error capture & logging** | Main-world rate-limited error capture + `~`/`[url]` redacting lifecycle log | Basic error boxes / smoke logs | **Adopt** rate-limited local redacted lifecycle log & uppercase error codes (P01/P09) |
| **UI & bundle hygiene** | Heavy deps (109 MB ASAR), strong route-level lazy splitting | Lean 482 KB bundle, Urbanist, dual theme, Markdown already installed | **Keep** lean dependencies; lazy-load P04–P06 viewers (diff, terminal, preview) |
| **Browser automation** | Native `WebContentsView` + Rust `agent-browser.exe` + Chrome MV3 bridge | Ephemeral `rivytt-preview-<uuid>` BrowserWindow | **Defer** Chrome extension; keep isolated ephemeral preview (P06) |
| **Cloud / telemetry** | WorkOS + Sentry + PostHog + cloud share + remotes | Local-only, zero telemetry | **Defer**; keep Rivytt local-first and consent-gated |

---

## 6. Concrete Action Plan Mapped to Rivytt’s Roadmap

| Phase | Action Inspired by Orchestrator RE | Target Rivytt Files |
|---|---|---|
| **P01 (Immediate)** | Add main-world rate-limited error capture + buffered pre-ready event handoff in preload (so deep links / open-folder / settings shortcuts never drop before React mounts). Add `~` and URL redaction helper for local diagnostics. | `desktop/preload.cjs`, `desktop/main.cjs`, `desktop/ui/src/main.tsx` |
| **P02 (Host & Streaming)** | Refactor persistent provider host using `claude-host.mjs`’s playbook: redirect `console.*` → `stderr` before NDJSON, multiplex channels with per-channel `AbortController`, race `dispose()` with a 1s timeout, pass ephemeral helper tokens via **stdin**, and keep `settingSources` explicit. | `desktop/main.cjs`, `desktop/operation.mjs`, `src/planner/session-host.ts` |
| **P03–P04 (Contracts & Tools)** | Generate C1/IPC client & server types from one schema (like `api:ts`). Emit structured uppercase error codes (`INVALID_SCOPE`, `IDENTITY_MISMATCH`, `AUTH_EXPIRED`) mapped cleanly to UI recovery actions. | `src/contract.ts`, `desktop/preload.cjs`, `desktop/workspace.cjs` |
| **P06 (Preview & Diff)** | Upgrade preview serving to a **capability-granted custom scheme** (no arbitrary path access, `GET`/`HEAD` only, `no-store` for snapshots) or ephemeral origin; add `boundsApplied` handshake if moving to `WebContentsView`. Lazy-load diff/terminal/preview chunks so initial load stays < 500 KB. | `desktop/main.cjs`, `desktop/ui/vite.config.ts`, `desktop/ui/src/WorkspacePanels.tsx` |
| **P07 (Core & Recovery)** | Consolidate per-operation forks behind one supervised Core process with `keepsRunning` quit-confirm dialog, explicit SQLite migration versioning, and durable lifecycle JSONL (`desktop-lifecycle.jsonl`) with redaction. | `desktop/runtime.mjs`, `desktop/main.cjs`, `src/scheduler/schema.ts`, `src/scheduler/journal.ts` |
| **P09 (Release Gate)** | Configure all Electron fuses (`RunAsNode=false`, `EnableNodeCliInspectArguments=false`, `EnableNodeOptionsEnvironmentVariable=false`, `EnableEmbeddedAsarIntegrityValidation=true`, `OnlyLoadAppFromAsar=true`, `GrantFileProtocolExtraPrivileges=false`, `EnableCookieEncryption=true`). Add `rea audit-release-exposure` and an ASAR size/artifact check (zero `.pdb`/`.iobj`/`.obj`) to release validation. Add a single canonical version-floor / update metadata config. | `desktop/build.mjs`, `desktop/sign-release.ps1`, `package.json` |

---

## 7. Open Questions & Unresolved Items

1. **Daemon internal wire protocol & database schema (`ao.exe`):** Only Go build metadata, dependencies, and client-side routes in `main.js` were inspected. Internal SQLite schema, exact WebSocket framing, and `ao-mcp.exe` tool list remain **unknown** (could be examined later via Go symbol/string inspection or Ghidra if needed — not required for Rivytt’s design).
2. **`ao-chat-host.exe` exact role:** Confirmed as a minimal Go `1.27.4` binary depending only on `golang.org/x/sys v0.49.0`; exact IPC protocol with `ao.exe` is **unknown**.
3. **`agent-browser.exe` internals:** Inferred as a Rust binary (`v0.45.0` license version) without `.dep-v0` auditable crate metadata; exact CDP/Playwright protocol is **unknown**.
4. **`webapi-BgpV54gi-C29bXQDq.js` `pem.private_key` marker:** Reported by REA `audit_release_exposure` (`ev_50203f1b…`). Deliberately not inspected to avoid exposing potential secret material; unknown whether it is a real key, placeholder, or regex pattern.
5. **Runtime behavior:** No live Orchestrator process, browser extension session, or network capture was executed during this analysis.
