# 05 · Accounts, Auth, Usage, Vault, Telemetry, Protocols, and Lifecycle

Behavioral clean-room specification derived from static analysis of Agent Orchestrator desktop (`main.js`, `preload.js`, `desktop-version-floor-D35a1lub.js`, and renderer chunks). All statements are tagged `observed` (directly seen in inspected artifacts), `derived` (combined from multiple observed paths), `inferred` (behavioral intent beyond explicit code), or `unknown` (implemented in uninspected daemon/missing chunks).

---

## 1. Agent Account and Readiness Model

Orchestrator separates **tool readiness** (per harness CLI binary & auth status) from **account management** (multi-account logins, API keys, and per-session account binding).

### 1.1 Readiness State Machine (`observed`)

Inspected in `useAgentReadinessQuery-CV1aoNAn.js`.

| Field / Dimension | Allowed Values / Shape | Notes |
| --- | --- | --- |
| Canonical priority order | `claude-code`, `codex`, `cursor`, `opencode`, `opencode-v2`, `aider` | Fallback default agent is `claude-code`. |
| `installation.state` | `installed`, `not_installed`, `unknown` | Initial fallback sets `freshness: 'stale'`. |
| `authentication.state` | `authorized`, `not_applicable`, `configured`, `unauthorized`, `unknown` | `diagnostics[]` may carry `code: 'saved_default_account'`. |
| `effectiveReadiness` | string (default fallback `'unknown'`) | Server-computed summary field. |
| Usage metadata | `usageCount` (number), `lastUsedAt` (ISO timestamp \| `null`) | Drives secondary tie-breaking in agent pickers. |

**Derived selection & ranking rules (`observed`):**
- **Selectable (`!disabled`)**: `installation.state !== 'not_installed'` AND `authentication.state !== 'unauthorized'`.
- **Usable (`C`)**: `installation.state === 'installed'` AND `authentication.state` in `{authorized, not_applicable, configured}` (strict readiness `k` requires `{authorized, not_applicable}`).
- **Picker sort order**:
  1. `rank`: `0` (installed + authorized/not_applicable), `1` (selectable + unknown/configured), `2` (installed + disabled), `3` (not installed).
  2. `usageCount` descending, then `lastUsedAt` descending.
  3. Canonical priority index ascending, then locale `label` / `id` ascending.
- **Query & Ensure lifecycle**:
  - `GET /api/v1/agents/readiness` cached with `staleTime: Infinity`, `gcTime: Infinity`.
  - `POST /api/v1/agents/readiness/ensure` with `{ agentIds, purpose }` (`purpose` defaults to `'display'`); merges returned partial agent updates into the query cache; optional `retryOnError` polls every `30s`.
  - Cold startup resolution races `ensure` (`5s` timeout) then falls back to `GET` (`2s` timeout). If zero agents are installed+usable and some are `not_installed` or `installed + unauthorized`, triggers `POST /api/v1/agents/refresh`.

### 1.2 Installer & Update Advisory Lifecycle (`observed`)

Inspected in `AgentSelectMenuItem-GxgGrNpx.js`:
- **Catalog & job endpoints**: `GET /api/v1/agents/installers`, `GET /api/v1/agents/install-jobs`, `GET /api/v1/agents/{agent}/update-advisory` (`?refresh=true`), `POST /api/v1/agents/{agent}/install` (`{ method, operation: 'update', expectedVersion }`), `POST /api/v1/agents/{agent}/install/cancel`.
- **Job states**: active (`running`, `waiting_for_idle`, `installing`, `verifying`), terminal failure (`failed`, `unsupported`, `interrupted`).
- **In-use guard**: `update-advisory` returns `inUse: { liveSessions, level, sessionIds }`; `level === 'blocked'` with `liveSessions > 0` blocks update until sessions are idle/stopped.

### 1.3 Multi-Account Model (`observed`)

Inspected in `useAgentAccounts-Bh08dp2d.js`.

| Property | Behavior |
| --- | --- |
| Supported providers | `claude` (`claude-code`), `codex` (`codex`), `agy` (`agy`) |
| Account `kind` | `'api_key'`, `'metered'` (status via `loggedIn`), or CLI/OAuth (status via `signedIn`) |
| Identity fields | `id`, `name`, `email`, `orgId`, `orgName`, `device`, `color`, `sameLoginAs` |
| Deduplication | Accounts whose `sameLoginAs` points to another present account are filtered out except when matching the active/selected `accountId`. |
| Label disambiguation | Resolves API key name / email / OAuth hint, appending `orgName`, 8-char `orgId` prefix, and CLI login suffix when duplicate emails share or differ on orgs. |
| Problem taxonomy (`problemKind`) | `slow`, `rate_limited` (non-actionable); `cli_missing`, `other_login`, `other_org` (actionable); fallback `unavailable`. |
| Account APIs | `GET /api/v1/agents/accounts` (`?refresh=true` \| `?cached=true`, 60s poll); `GET /api/v1/agents/accounts/usage?days=30` (60s poll); `POST /api/v1/agents/accounts/{accountId}/default`; `PATCH/DELETE /api/v1/agents/accounts/{accountId}`; `POST /api/v1/agents/accounts/{accountId}/reset-credit` (sends UUID `idempotencyKey`). |
| Session binding | `GET /api/v1/agents/accounts/sessions/{sessionId}` and `PUT /api/v1/agents/accounts/sessions/{sessionId}` (`{ accountId, stopTurn? }`) to switch a session's bound account, optionally stopping the active turn. |

---

## 2. Provider Catalog and Login Flows

Orchestrator exposes two separate login mechanisms (`observed`), plus Cloud account sign-in (`observed`):

1. **Account-store login & API keys (`useAgentAccounts-Bh08dp2d.js`)**:
   - `POST /api/v1/agents/accounts/login` (`{ provider, ...opts }`) and `POST /api/v1/agents/accounts/{accountId}/login` (re-auth).
   - `POST /api/v1/agents/accounts/login/{operationId}/verify` — returns status; when `status === 'complete'`, invalidates the `agent-accounts` cache.
   - `POST /api/v1/agents/accounts/login/{operationId}/cancel` — cancels an in-flight login operation.
   - API keys: `POST /api/v1/agents/accounts/api-keys` (`{ provider, name, apiKey, color? }`) and `PUT /api/v1/agents/accounts/{accountId}/api-key` (rotate/replace key).
2. **Interactive CLI auth operations via Electron IPC (`main.js` `agentLogin:request`)**:
   - Validated in main process (must originate from `mainWindow.webContents`) and proxied with a `60s` timeout to daemon `http://127.0.0.1:{port}/api/v1/agents/{agentId}/auth/operations`.
   - Supported actions:
     - `start`: `POST` `{ method, secret? (<=16 KiB), model?, device? (boolean), provider? }`.
     - `get`: `GET .../operations/{operationId}`.
     - `cancel`: `DELETE .../operations/{operationId}`.
     - `code`: `POST .../operations/{operationId}/code` `{ code (<=4 KiB) }`.
     - `act`: `POST .../operations/{operationId}/actions` `{ action: 'previous'|'next'|'select'|'1'..'9', option? }`.
3. **Orchestrator Cloud auth (`main.js` `cloud:*` IPCs)**:
   - Uses Electron `safeStorage` (`yB()` refuses Linux `basic_text`/`unknown` backends) to encrypt Cloud session tokens on disk; supports browser deep-link sign-in (`ao-app://`), provider auth (`cloud:connectProviderAuth`), and optional local auth (`cloud:localRegister`/`localLogin`) gated by control-plane URL validation.
4. **Daemon-internal provider specifics (`unknown`)**:
   - Exact OAuth scopes, device-code polling intervals, and credential file locations managed inside the daemon binary are `unknown` from desktop JS alone.

---

## 3. Usage and Quota Display

Inspected in `_shell.usage-BEwEIlhb.js` (`observed`):

- **Local usage & spend report**:
  - `GET /api/v1/usage/report?days=&offset=&tz=&projectId=` (`60s` refresh interval).
  - Unit toggle: `cost` vs `tokens`, displaying total cost/tokens, session count, unpriced event count, and per-harness breakdown.
  - Breakdown table groups by `model` (shows cache hit rate, $/M, total cost, share, tokens), `day`/`hour`, `project`, or `session` (top 10 collapsed, 50 expanded).
- **Custom model pricing overrides**:
  - `GET /api/v1/usage/prices` and `PUT /api/v1/usage/prices` (`{ overrides }`). Each row maps `modelId` to either `priceAs` (catalog alias) or 4 explicit rates (`inputUsdPerMillion`, `outputUsdPerMillion`, `cacheReadUsdPerMillion`, `cacheWriteUsdPerMillion`). Saving invalidates usage report immediately and again after `2s`.
- **Cloud token usage & plan quota**:
  - Fetches cloud hourly token records (`listTokenUsageHours`) and merges via `POST /api/v1/usage/report/cloud` (`{ days, offset, timeZone, hours }`).
  - Plan quota view displays:
    - Running sessions meter (`runningOrchestrators` vs `orchestratorSlots`, `runningWorkers` vs `workerSlots`) and total sandboxes meter (`activeOrchestrators + activeWorkers` vs `maxActiveSandboxes`).
    - Daily session-hour bar chart (`7d` or `30d`) with dashed budget threshold line and over-budget caution bars.
    - Status banners for `payment` (links to `createBillingPortal`) and `weeklyReached` / manual usage reset (`resetBillingUsage` bounded by `manualResetsAllowed - manualResetsUsed`).
- **Missing sub-chunks (`unknown`)**:
  - `CloudUsageLimits-DUf7GGt1.js` and `usage-format-D-6rmVK2.js` were not present in the extracted chunk set; their internal formatting/threshold helpers are `unknown`.

---

## 4. Credential Vault and Secret Handling (API & Audit Surface)

Inspected in `main.js` (`Pfe`, `Ife`, `Mfe`, `bfe`) and `preload.js` (`observed`).

### 4.1 Storage, Keychain Protection, and IPC Surface

- **On-disk layout**: `<vaultDir>/key.bin`, `items.sealed`, and `audit.jsonl`. Directory created with mode `0o700` (non-Windows); files written atomically via `.tmp` + `rename` with mode `0o600`.
- **Cryptography**: 32-byte random data key sealed/unsealed via Electron `safeStorage` (`VAULT_KEYCHAIN_UNAVAILABLE` if unavailable or Linux `basic_text`/`unknown`; `VAULT_KEY_LOST` if `key.bin` cannot unlock `items.sealed`). Items JSON encrypted with AES-256-GCM (`{ v: 1, iv, tag, ct }`).
- **Origin & project constraints**:
  - New credential origins must be `https:` and non-loopback (`VAULT_INSECURE_SITE` for HTTP; `VAULT_LOOPBACK_SITE` for `localhost`/`127.0.0.0/8`/`[::1]`/`0.0.0.0` to prevent local port-reuse hijacking).
  - `allowedProjects[]`: empty array permits all projects; otherwise restricts fill to listed `projectId`s.
  - Optional `totpSeed`: validated Base32; generates 6-digit RFC 6238 HMAC-SHA1 30s OTP codes.
- **Renderer IPC (`Ife`)**: Strictly restricted to `shellWebContents` (`VAULT_UNTRUSTED_SENDER` otherwise; `vault:list` returns `{ available: false, items: [] }` to non-shell callers).
  - `vault:list`: returns redacted summaries (`id`, `label`, `origins`, `username`, `hasPassword`, `hasTotp`, `allowedProjects`, timestamps) — **never plaintext passwords or TOTP seeds**.
  - `vault:save`, `vault:delete`, `vault:reset` (deletes `items.sealed` + `key.bin`), `vault:audit` (returns up to 500 recent `audit.jsonl` entries in reverse chronological order).

### 4.2 Agent Browser Fill & Anti-Leak Controls (`Mfe`)

- **Browser actions**: `vault-describe`, `fill-secret` (`field`: `username` | `password` | `totp`, requires `ref` focus + `projectId`), `login` (locates visible username/password/TOTP fields and fills sequentially).
- **Pre-fill & in-page verification (via CDP isolated world `'ao-vault'`)**:
  1. Verifies top-level URL origin matches credential `origins[]`, `approvedOrigin`, and `requestedOrigin` (if given), is HTTPS non-loopback (for secrets), and `projectId` is permitted.
  2. Probes all frames for `document.activeElement` — requires **exactly one** visible, enabled, non-readonly `<input>`/`<textarea>` matching expected field type (`password` only into `type="password"`), tagging it with a per-fill random hex token.
  3. Requires secret length >= `4` (`VAULT_SECRET_TOO_SHORT` / `secret too short`) so it can be reliably masked.
  4. Inserts text via CDP `Input.insertText`, strips `value` HTML attribute, and attaches a `MutationObserver` (`__aoVaultValueGuard`) to strip future `value` attribute mutations. If focus moved during insertion, clears the field and fails (`focus moved`).
- **Post-fill leak guards**:
  - **Screenshot block (`BROWSER_SECRET_ON_SCREEN`)**: refuses screenshots while a filled non-password secret or active TOTP (`90s` TTL) remains visible in any frame.
  - **Keypress block (`BROWSER_SECRET_FIELD_LOCKED`)**: refuses `press` commands while focus is in a vault-filled element.
  - **Selector probe block**: refuses non-ref selectors containing `value` on pages holding a filled password (`selectorProbeBlocked`).
  - **Output scrubbing (`bfe` + `scrubLive`)**: registers filled secrets (>=4 chars) plus 12 encodings (JSON-escaped, URL-encoded upper/lower, form `+`, HTML entities, UTF-8 `base64`, `base64url`) and replaces occurrences in all browser tool responses with `'••••'`. Also scans live DOM input values (`__aoVaultFilled`) during `scrubLive`.
- **Audit trail**: every `fillSecret` and `login` attempt appends `{ time, origin, sessionId, itemId, field, outcome: 'filled'|'denied'|'error', reason?, itemLabel? }` to `audit.jsonl`.

---

## 5. Telemetry Consent-Generation Gating

Inspected in `main.js` (`jO`, `RO`, `hO`, `oe`) and `preload.js` (`observed`).

- **Durable policy authority (`jO` -> `<AO_DATA_DIR>/telemetry_policy.json`)**:
  - Written via `O_CREAT | O_EXCL` temp file (`0o600`), `fsync`, `rename` (with Windows `EPERM`/`EBUSY` exponential retry), and directory `fsync` on POSIX.
  - Load refuses symlinks, non-regular files, and POSIX modes with group/other bits (`mode & 0o077`), keeping `writable = false` (blocks replacement if unsafe).
  - Schema v1: `{ schema_version: 1, events_enabled: boolean, consent_generation: uuid-v4, updated_at: ISO8601 }` (also accepts v2).
- **Generation-gated controller (`RO`)**:
  - Every opt-in/opt-out (`telemetry:setEventsEnabled({ eventsEnabled, expectedGeneration })`) **must match** the current `consentGeneration`; stale mutations throw `stale telemetry consent generation`.
  - Toggling rotates `consentGeneration` to a new UUID. Disabling invokes `telemetry:clearRendererQueues` (awaiting `telemetry:rendererQueuesCleared` ack) and clears local Sentry/transport caches; failed cleanup transitions state to `cleanup_pending` or `cleanup_failed` and retries with `2s`..`60s` exponential backoff.
- **Event admission & sanitization (`hO`, `capture`)**:
  - `telemetry:capture` rejects any event whose `consentGeneration !== current.consentGeneration` or when `!eventsEnabled`.
  - Preload queues up to `20` pre-policy events in memory, flushing only after policy loads or clearing immediately on `telemetry:clearRendererQueues`.
  - Renderer payloads are strictly schema-checked: allowlisted keys (`consentGeneration`, `kind`, `level`, `message` <=4096, `tags` max 22 allowlisted keys <=128 chars, `exception` frames constrained to `app://renderer/assets/...`), with URLs and filesystem paths redacted (`[redacted-url]`, `[redacted-path]`).
  - Remote PostHog/Sentry emission (`oe()`) is further gated on `AO_TELEMETRY_RENDERER !== 'off'`, packaged build, non-CI, and non-container (unless `AO_TELEMETRY_REMOTE === 'posthog'`).

---

## 6. Custom Protocol Security

Inspected in `main.js` (`registerSchemesAsPrivileged`, `m_e`, `vde`, `Rde`, `DV`) (`observed`).

| Scheme | Privileges | Host / Path Enforcement | Security Controls |
| --- | --- | --- | --- |
| `app:` (`x5`) | `standard`, `secure`, `supportFetchAPI`, `codeCache` | Host must be `renderer` (`404` otherwise); resolves under `../renderer/main_window`. | `path.resolve` prefix check (`403` on traversal); empty-extname routes fall back to `index.html`. |
| `ao-artifact-preview:` (`x2`) | `standard`, `secure` | Host must be `cache` (`404` otherwise); query params `s,p,u,t,y,h,o,z` bounded <=4096 chars. | Keys SHA-256 `.webp` cache (`<=150 MiB` / `4000` files); Cloud previews stored under `cloud/` bound to hashed `cloud-owner` account ID and wiped on sign-out/switch; `cache-control: no-store` on Cloud. |
| `ao-local-file:` (`D2`) | `standard`, `secure`, `corsEnabled`, `supportFetchAPI`, `stream` | `GET`/`HEAD` only (`405`); host must be `media`; token `[A-Za-z0-9_-]{16,128}`. | Resolves only pre-registered short-lived media grants (`404` otherwise); supports HTTP `Range` (`206`/`416`); sets `nosniff`, `no-store`, and restricts `Access-Control-Allow-Origin` to `app://renderer` + configured `allowedOrigins`. |
| `ao:` / `ao-app:` | OS protocol client (packaged builds) | `ao://sessions/...` validated against traversal/malformed IDs before mapping to `ao-app://`. | Routed via `open-url` and `second-instance`; rejects malformed links with user dialog instead of executing. |

Additionally, `localFile:inspect` and `localFile:openInDefaultApp` IPCs are locked to `shellWebContents`, and `openInDefaultApp` reveals executables in the OS file manager (`outcome: 'revealed', reason: 'executable'`) rather than launching them (`observed`).

---

## 7. Updater, Version-Floor, and Daemon/Quit Lifecycle

### 7.1 Auto-Updater and Version Floor (`observed`)

- **Auto-updater (`main.js`)**:
  - Uses `electron-updater` (`MacUpdater` with `trustedKeys` signature verification on macOS; `GitHubProvider` or custom `latest`/`rc` providers).
  - Supports channels `latest`, `rc` (auto-returns to home channel once a stable release >= RC ships), `nightly`, and `pr<N>` feature pins (30-min retirement poll).
  - macOS preflight (`Vl()`): disables `autoInstallOnAppQuit` if running under `/AppTranslocation/` or non-writable `.app` parent directory. Stages updates only when disk space clears `clamp(512 MiB, 3x zipSize, 2 GiB)`.
  - Validation resilience: tracks `install` validation rejections (`Ol = 2`); after 2 failed verifications, clears cached update download and halts automatic install retries.
- **Desktop version floor (`desktop-version-floor-D35a1lub.js`)**:
  - Packaged builds fetch `desktop-version-floor.json` from GitHub raw (`10s` timeout, `cache: 'no-store'`).
  - If `runningVersion < min`: displays `Update Required` warning dialog (`Download Update` -> `shell.openExternal` restricted to `https://github.com/` URLs, or `Quit`), calls `quit()`, and re-prompts every `60s` until exited.
  - If `runningVersion < latest`: displays non-blocking `Update Available` info dialog (`Download Update` / `Later`).

### 7.2 Daemon Crash, Restart, and Quit-Confirm Lifecycle (`observed`)

- **Discovery & ownership**: Reads `<dataDir>/running.json` + probes `http://127.0.0.1:{port}/healthz`. Verifies `appRunId` / executable / checkout identity (`N7`); adopted or mismatched daemons are gracefully stopped via `POST /shutdown` (`8s` timeout) or `SIGTERM` process-group kill (`8s` timeout) before spawning.
- **Secret token handoff**: `32`-byte random `O7` token is passed to the spawned daemon over **stdin** (`AO_BROWSER_RUNTIME_TOKEN_STDIN=1`), keeping it out of process args/env.
- **Crash recovery (`Hme`, `Ume`, `K_e`)**:
  - Auto-restart triggers on unexpected exit **only if** `childPid > 1` and (`runFilePresent ? runFilePid === childPid : signal !== null`), and is suppressed if `app` is quitting, user requested stop, or a newer daemon started (`f8` generation check).
  - Linux systemd scope launch failure without port confirmation falls back once to `oom_score_adj` mode (`scope_fallback`).
  - **Crash loop cap**: at most `6` exits inside a `5`-minute rolling window (`zme = 300s`); after 6, `plan.action` becomes `'give_up'`. Backoff delay: `min(1000 * 2^(attempt-1), 30000)` ms.
- **Quit confirmation & multi-phase shutdown (`before-quit`)**:
  1. **Update restart bypass / Cmd+Q confirm (`Nce`)**: on second `Cmd+Q` or menu quit with active sessions, requests renderer confirmation (`app:quit-confirm-request` -> `app:quit-confirm-result`).
  2. **macOS tray hide (`kce`)**: if tray is active and quit is not `quitCompletely` or update-restart, closes/hides window & dock (`hidden_to_tray`) while keeping daemon alive.
  3. **Unsaved drafts (`Dj`)**: synchronous `Stay` / `Leave` warning dialog if `s5` reports unsaved draft risks.
  4. **Graceful drain (`M8` -> `N8` -> `D8`)**: flushes exit telemetry, sends `POST /shutdown` (`stopAgents: !preserveAgents`) to app-owned daemon (`q_e`, `3s` timeout), captures side-chat state (`q5`), closes browser views/CDP/WS bridges, drains Sentry (`closeAndDrain`), and enforces a `15s` hard `app.exit(0)` deadline (`St`) during update restarts so installers are not blocked.

---

## 8. Rivytt Architecture Takeaways (P02, P07, P09)

Derived from mapping Orchestrator's observed mechanisms onto Rivytt's [implementation phases](../implementation-phases.md):

- **P02 · Account binding & truthful state**:
  - Adopt explicit separation between **tool readiness** (`installed`, `authorized`, `diagnostics`) and **account identity** (`accountId`, `orgId`, `sameLoginAs`), plus `PUT .../sessions/{id}` binding with optional `stopTurn` so Rivytt never silently switches accounts mid-turn.
  - Proxy interactive CLI auth (`start`/`code`/`act`/`cancel`) through main-process/supervisor validation with tight length/regex bounds rather than exposing raw PTY/CLI spawn to the renderer.
- **P07 · Crash recovery & quit integrity**:
  - Implement Orchestrator's `generation`-fenced crash backoff (rolling window cap + `running.json` PID ownership check before respawn) and stdin secret handoff so crashed workers do not respawn into stale states or race manual stops.
  - Gate `before-quit` with explicit draft-risk prompts, daemon shutdown handshakes (`stopAgents` vs preserve), and bounded drain timeouts.
- **P09 · Public release hardening**:
  - Enforce `telemetry_policy.json` atomic `O_EXCL` persistence, `consentGeneration` matching on every telemetry event/toggle, and renderer queue flushing before opt-out completes.
  - Lock custom protocols (`app://`, local file media grants) with `path.resolve` containment, per-grant tokens, and `Access-Control-Allow-Origin` allowlists; reject Linux plaintext `safeStorage` backends; adopt a non-silent `desktop-version-floor` check (HTTPS GitHub links only) and `AppTranslocation`/writability preflight before staging updates.
