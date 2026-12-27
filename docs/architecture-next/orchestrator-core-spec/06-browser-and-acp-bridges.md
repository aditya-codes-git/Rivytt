# 06 · Browser Bridges, Annotation Preload, and ACP Runtime

Behavioral clean-room specification derived from static analysis of `claude-host.mjs`, the MV3 extension (`manifest.json`, `background.js`, `consent.js`, `popup.js`, `options.js`, `content.js`), `annotate-preload.js`, and `main.js`. All claims are tagged `observed`, `derived`, `inferred`, or `unknown`.

---

## 1. `claude-host.mjs` NDJSON-over-Stdio Wire Contract and Teardown

Inspected in `resources/acp-runtime/claude-host.mjs` (`observed`).

- **Process initialization**:
  - Rebinds `console.log`, `console.info`, `console.warn`, and `console.debug` to `console.error` so `stdout` remains exclusively reserved for NDJSON frames.
  - Attaches `process.on('unhandledRejection', reason => console.error(reason))`.
  - Awaits `resolveSettings({ settingSources: [] })` from `@anthropic-ai/claude-agent-sdk` and merges `policy.effective.env` into `process.env` before reading `stdin`.
- **Wire framing (NDJSON over `stdin` / `stdout`, multiplexed by `channel`)**:
  - **Inbound (`stdin` line)**: `{ channel, frame, env }`.
    - When `frame` is truthy: looks up `chats.get(channel)` or calls `open(channel, env)`, then calls `chat.input.enqueue(frame)` on the channel's `ReadableStream`.
    - When `frame` is falsy: if `channel` is open, invokes `close(channel)`; otherwise immediately writes `{ channel, closed: true }` to `stdout`.
  - **Channel creation (`open(channel, env)`)**:
    - Constructs a `ReadableStream`/`WritableStream` pair; every outbound ACP frame written by the agent is serialized onto `stdout` as `{ channel, frame }\n`.
    - Instantiates `v1AgentApp(console, agent => { agent.aoTransport = { env, signal: controller.signal }; chat.agent = agent; }).connect({ readable, writable })`.
    - Attaches `closed.then(() => close(channel))` so agent-initiated stream closure cleans up automatically.
- **Graceful teardown (`close(channel)` & `stdin` EOF)**:
  1. Idempotently removes `channel` from `chats` and snapshots `Object.values(chat.agent.sessions).map(s => s.query)`.
  2. Races `chat.agent.dispose()` against a `1000ms` timer.
  3. In `finally`: clears timer, calls `controller.abort()`, awaits `Promise.allSettled(queries.map(q => q.return()))`, closes `ReadableStream` (`chat.input.close()`), and writes `{ channel, closed: true }\n` to `stdout`.
  4. When `stdin` closes (`for await` loop finishes), awaits `Promise.allSettled([...chats.keys()].map(close))` to drain all open channels.

---

## 2. `dev.ao.browser_bridge` MV3 Extension Architecture & Command Catalog

Inspected in `resources/browser-extension/{manifest.json,background.js,consent.js,popup.js,options.js,content.js}` (`observed`).

### 2.1 Manifest & Native Messaging Lifecycle

- **Manifest**: MV3, `minimum_chrome_version: "120"`, permissions `nativeMessaging`, `tabs`, `tabGroups`, `scripting`, `storage`, `webNavigation`, `webRequest`, `debugger`, `alarms`, host `<all_urls>`.
- **Native host connection**:
  - Service worker (`Bridge`) connects via `chrome.runtime.connectNative('dev.ao.browser_bridge')` on startup, install, and a `30s` (`0.5` min) `chrome.alarms` heartbeat (`ao-reconnect`).
  - Handshake sends `{ type: 'hello', protocol: 2, extensionVersion }`.
  - Inbound host frames: `ping` (replies `pong`), `ready` (clears `lastError`, resets backoff to `1000ms`), `error` (`{ code, message }`), `command` (`{ requestId, sessionId, action, args }`), `cancel` (`{ requestId }` -> aborts `AbortController`).
  - Outbound host frames: `{ type: 'result', requestId, ok: true, result }` or `{ type: 'result', requestId, ok: false, error: { code, message } }` (`BridgeError` preserves stable codes; canceled commands emit `BROWSER_COMMAND_CANCELED`).
  - Disconnect aborts all `inFlight` commands and schedules reconnect with exponential backoff (`1s`..`60s`).
  - Badge status: `"AO"` (orange `#f97316`) when commands are active, `""` when connected & idle, `"!"` (gray `#6b7280`) when disconnected.
- **Internal UI RPC (`runtime.onMessage`, sender-verified `sender.id === runtime.id && !sender.tab`)**:
  - `ao-ui-status`, `ao-ui-stop-all` (kill switch), `ao-ui-revoke`, `ao-ui-reconnect`, `ao-ui-get-policy`, `ao-ui-set-policy`; plus `ao-consent-decision` (restricted to `consent.html` sender URL).
- **Native host registration (`unknown`)**: `main.js` does not write the native messaging host manifest (`dev.ao.browser_bridge`); registration is performed externally (error message references `ao browser chrome setup`, likely in the daemon/CLI binary).

### 2.2 Full MV3 Command Catalog

Every content-returning payload includes `untrustedExternalContent: true` and sanitizes URLs/titles (strips credentials, URL fragments, and replaces query param values with `[redacted]`).

| Category | Actions | Behavioral Contract |
| --- | --- | --- |
| **Navigation & Sync** | `open`, `wait`, `frame` | `open` normalizes HTTP(S)/localhost URLs (forbids `file:`/local paths), waits up to `30s` via `webNavigation` + `1.5s` DCL grace. `wait` supports `ms` (<=55s), `url`, `load`, `text`, `textGone`, `selector`, `selectorGone`, `stableMs`. `frame` switches to `main` or ref's iframe via `webNavigation.getAllFrames`, enforcing policy across all ancestor frames. |
| **Inspection** | `snapshot`, `act`, `get`, `screenshot` | `snapshot` returns full tree or `delta` (`unchanged` / `delta` with `revision` & `treeChange` line diff). `act` matches `instruction` against interactive snapshot refs, dispatches `click\|dblclick\|focus\|hover\|fill\|type\|check\|uncheck` (single retry on `STALE_REFERENCE` pre-dispatch), and optionally polls `postcondition` (`url`, `text`, `dialog`, `navigation`, `dom-change`). `get` reads `url`, `title`, `value`, `checked`, or element properties. `screenshot` uses per-window capture lock + `captureVisibleTab` (max `8 MiB` PNG), optionally drawing numbered orange boxes (`annotate: true`) via `OffscreenCanvas`. |
| **Input & Scroll** | `click`, `dblclick`, `hover`, `focus`, `highlight`, `unhighlight`, `scrollintoview`, `check`, `uncheck`, `fill`, `type`, `press`, `drag`, `select`, `scroll` | Routes `click`, `dblclick`, `hover`, `type`, `press`, `drag` through `TrustedInput` (CDP) when allowed, else `content.js` synthetic DOM events. `drag` requires trusted input (`BROWSER_TRUSTED_INPUT_REQUIRED` if disabled). `scroll` clamps `amount` to `1..5000` (default `600`). |
| **Tab Management** | `tabs`, `tab-new`, `tab-select`, `tab-close` | Manages logical tab IDs (`t1`, `t2`, ...) inside the session's Chrome tab group; tab selection/close resets frame & delta baseline state. |
| **Dialogs & Logs** | `dialog`, `console`, `errors` | Both use `{ allowBlocked: true }` (remain callable on blocked sites so agents can handle alerts/inspect errors). `dialog` supports `status`, `accept`, `dismiss` (+ optional prompt `text`). `console` / `errors` read CDP Runtime/Log buffers. |
| **Network Capture** | `network-start`, `network-status`, `network-list`, `network-stop`, `network-clear` | Metadata-only (`method`, sanitized `url`, `resourceType`, `status`, `fromCache`, `durationMs`, `failed`, `errorText`); capped at `200` requests, duration `1..300s` (default `60s`), auto-stops on expiry or tab ownership loss. |
| **Lifecycle / Unsupported** | `__destroy-session`, `__*`, `devtools-open`, `devtools-close` | `__destroy-session` disposes network capture, extras, tabs, and per-session consent (leaving `*` intact). All other `__*` and `devtools-*` throw `BROWSER_ACTION_UNSUPPORTED_IN_TARGET`. |

---

## 3. Consent and Site-Blocking State Machine

### 3.1 Session Consent (`ConsentManager`, `consent.ts`) (`observed`)

Stored in `chrome.storage.local` under `aoApprovals` (`{ [sessionId | '*']: { approvedAt, trusted } }`) and `aoDenials` (`{ [sessionId]: expiresAtMs }`):

1. **Approved**: `approvals[sessionId] ?? approvals['*']` exists -> command proceeds with `approval.trusted` (`true` = real CDP input permitted; `false` = simulated input only).
2. **Cooldown Denied**: `denials[sessionId] > now()` -> fails fast with `BROWSER_CHROME_CONSENT_DENIED` (`10`-minute cooldown `600s` after user clicks Deny).
3. **Pending Prompt**: opens `440x600` focused popup (`consent.html?session=...`); concurrent commands for the same `sessionId` coalesce onto the single pending Promise.
   - **Allow**: writes approval (`*` if `allSessions` checked, else `sessionId`), clears denial, resolves.
   - **Deny / Window Closed**: closing window rejects with `BROWSER_CHROME_CONSENT_DENIED`; clicking Deny also writes `10`-minute cooldown.
   - **Timeout (`120s`)**: closes popup and rejects with `BROWSER_CHROME_CONSENT_TIMEOUT`.
4. **Revocation / Kill Switch**:
   - `ao-ui-revoke` (`sessionId`): aborts in-flight commands for `sessionId` and removes both `approvals[sessionId]` and `approvals['*']`.
   - `ao-ui-stop-all`: aborts all in-flight commands across all sessions and clears `aoApprovals` completely.

### 3.2 Site-Blocking & Input-Tier Policy (`policy.ts`, `options.ts`) (`observed`)

Stored in `chrome.storage.local` under `aoSitePolicy`:
- **Defaults**:
  - `deny`: `accounts.google.com`, `myaccount.google.com`, `passwords.google.com`, `pay.google.com`, `paypal.com`, `stripe.com`, `1password.com`, `lastpass.com`, `bitwarden.com`, `dashlane.com`, `chromewebstore.google.com`.
  - `allow`: `[]` (empty = allow all non-denied HTTP(S) hosts).
  - `syntheticInput`: `[]` (hosts forced to simulated input even if `trustedInput` is on).
  - `trustedInput`: `true`.
- **URL Evaluation (`evaluateUrl`)**:
  - Only `http:`, `https:`, and `about:blank` are eligible; all other schemes (`chrome:`, `file:`, `extension:`, etc.) are blocked.
  - Host patterns match exact host + subdomains (`*.` prefix stripped; `*` matches all).
  - `deny` takes precedence over `allow`; if `allow` is non-empty, host must match `allow`.
  - **Frame-chain enforcement (`assertFrameAllowed`)**: every `withPage` / `useTrustedInput` check reads `webNavigation.getAllFrames` fresh and evaluates both the top-level URL and every non-inheriting ancestor frame (`about:blank` / `about:srcdoc` inherit parent) — blocking embedded denied origins (`BROWSER_SITE_BLOCKED`).
- **Input Tier Resolution (`useTrustedInput`)**: returns `true` (CDP debugger) **only** when `approval.trusted && policy.trustedInput` AND neither top-level tab URL nor any ancestor frame matches `policy.syntheticInput`; otherwise falls back to `false` (synthetic content-script events).

---

## 4. Tab-Group Lifecycle and CDP/Debugger Attach/Detach

### 4.1 Tab-Group Ownership (`SessionTabRegistry`) (`observed`)

- **Persistence**: `chrome.storage.session` (`aoSessions`) survives MV3 service-worker restarts.
- **Window & group placement**: reuses session's existing window, else last-focused non-incognito normal window, else creates an unfocused normal window. Tabs are grouped via `chrome.tabs.group` and styled with title `Orchestrator · <sessionId>` (truncated at 24 chars), deterministic hash color (`GROUP_COLORS`), and `collapsed: false`.
- **Event listeners**:
  - `tabs.onRemoved` / `tabGroups.onRemoved`: prunes closed tabs/groups from registry.
  - `tabs.onUpdated` (`change.groupId`): if an owned tab leaves the session's group, ownership is revoked (`BROWSER_TARGET_MISMATCH` on next access); if a user moves an unowned tab **into** a session's group, the session adopts it (`handedTabs`), and `closeOwnWindow` will refuse to close that window on session destroy.

### 4.2 CDP Debugger Attach/Detach (`TrustedInput`) (`observed`)

- **Per-tab serialization**: `locks` map chains operations sequentially per `tabId` (`chrome.debugger` protocol `"1.3"`).
- **On-demand attach/detach (`attached`)**:
  - Attaches `chrome.debugger.attach({ tabId }, "1.3")`, sends `Page.enable` and `Emulation.setFocusEmulationEnabled({ enabled: true })`, executes gesture/command, then in `finally` disables focus emulation, disables `Page`, and calls `chrome.debugger.detach`.
  - If another debugger (e.g., user DevTools) is attached, throws `BROWSER_DEBUGGER_UNAVAILABLE`.
- **JS dialog persistence exception**: listens for `Page.javascriptDialogOpening`, `Page.javascriptDialogClosed`, and `debugger.onDetach`. While `pendingDialogs.has(tabId)` is true, input dispatch aborts cleanly (`DIALOG_OPENED`) and **skips `debugger.detach` in `finally`** so the dialog stays inspectable/answerable via `dialog` commands; detaches once closed.
- **Gesture details**: computes curved `humanPath` pointer trajectories when `human: true`, temporarily overrides `setPointerCapture` in isolated world during drags, and `HeldInput` guarantees mouseup/keyup cleanup if aborted mid-gesture.

---

## 5. `annotate-preload.js` Element-Picking and Annotation Protocol

Inspected in `annotate-preload.js` (`observed`).

- **Isolation**: injected into browser `WebContentsView`s (`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`). Does **not** expose `contextBridge` globals to page scripts; communicates solely over `ipcRenderer`.
- **Shadow DOM UI**: mounts a fixed host `<div data-ao-annotation-root>` (`z-index: 2147483647`, `pointer-events: none`) with `attachShadow({ mode: 'closed' })`, embedded base64 Geist Variable / Geist Mono fonts, hover box, numbered green markers, floating comment/adjustment composer, and notice toast.
- **IPC Contract**:
  - **Main -> Preload**:
    - `browser:annotation:setMode`: `{ enabled, theme?, dictation?, session? }`; restores existing session if URL (ignoring hash) matches, else resets `Ha(url, title)`, filters unknown CSS properties, reapplies saved adjustments, and attaches/detaches capture-phase listeners (`pointermove`, `click`, `keydown`, `scroll`, `resize`).
    - `browser:annotation:action`: `'capture'` (hides `.chrome`, waits 2 `rAF` frames, invokes `browser:annotation:capture`), `'preview-original'` / `'restore-preview'` (temporarily reverts/reapplies CSS & text adjustments and sets `data-original`), `'discard-all'`, `'submit'`.
    - `browser:annotation:stopDictation` and `dictation:event` (macOS dictation waveform & text insertion via `dictation:start`/`stop`/`cancel`).
  - **Preload -> Main**:
    - `browser:annotation:state` (live session `{ version: 1, page: { url, title }, annotations[], screenshots[] }`), `browser:annotation:cancel` (`{ reason: 'escape' | ... }`), `browser:annotation:discard`, `browser:annotation:submit` (commits draft, hides `.chrome`, waits 2 `rAF`s, invokes `{ session }`, exits mode).
- **Picking & Selector Resolution (`Va`, `Ka`, `ps`, `Q`)**:
  - Capture-phase event handlers ignore clicks/moves inside `composedPath()` of the closed shadow host.
  - `ps` snaps to nearest interactive/semantic ancestor (`button, a, input, textarea, select, [role]`, `.markdown-body` block tags, `[data-testid], [id], [class]`), excluding `<html>`/`<body>`.
  - Records `selector` (`tag#id`, `tag[data-testid="..."]`, or <=6-level parent chain with classes & `:nth-of-type`), `role`, `ariaLabel`, `visibleText` (capped at `700` chars), `selectedText`, `rect`, and 21 `computedStyle` fields.
  - Supports live `!important` inline CSS overrides + `textContent` edits across 24 whitelisted properties (`es`), cleanly reverting to recorded `previousValue` on cancel/discard/preview-original.

---

## 6. Electron `WebContentsView` Composition & Browser-Profile Import

Inspected in `main.js` (`Rfe`, `ple`, `Qe`, `Xfe`, `eQ`, `Sle`/`Cle`/`wle`) (`observed`).

### 6.1 Layered `WebContentsView` Composition & Bounds Handshake

- **Shell overlay (`Rfe`)**:
  - Main UI renders in a transparent `WebContentsView` (`#00000000`) placed at `contentView` index `0` (beneath native browser views).
  - When renderer sends `browser:overlay` (`true`/`false`), `setOverlayOpen` re-adds `shellView` at the top of `contentView` (`addChildView(t)`) so dropdowns/modals paint over native browser views, returning it to index `0` when closed. On macOS with a live page below, applies a `height - 1` -> `height` next-tick bounds nudge to force compositor repaint.
- **Browser tab views (`ple`)**:
  - Each tab is a sandboxed `WebContentsView` (`sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`, `backgroundThrottling: false`, `preload: annotatePreloadPath`, `setBorderRadius(10)`).
  - Partition: `persist:ao-browser-profile-<uuid>` for persistent profiles, or `persist:ao-browser-temporary-<...>` for temporary sessions.
  - Permission handler (`EQ`): allows only `clipboard-sanitized-write` for same-origin HTTP(S) main-frame pages; denies all others.
- **Bounds & visibility handshake**:
  1. Renderer emits `browser:setBounds` (`{ viewId, revision, rect, visible }`); main verifies sender owns `viewId` and drops stale `revision <= s.layoutRevision`.
  2. When `visible` is `true`, scales `rect` by `sender.getZoomFactor()` clamped to `mainWindow.getContentBounds()`; when `false`, parks view offscreen at `aQ` (`x: -10000, y: -10000`) and hides it.
  3. Main replies `browser:boundsApplied` (`{ viewId, revision, rect: s.bounds, visible }`) so renderer CSS layout and native view stay synchronized.
- **In-app CDP & Challenge Detection (`Xfe`, `eQ`)**:
  - `Xfe` exposes a per-launch loopback WebSocket CDP server (`ws://127.0.0.1:{port}/{random32B}`) used by the daemon's `agentBrowserRuntime`, automatically quieting `Runtime.disable` after `250ms` idle between commands (`quiet`/`wake`).
  - `webRequest.onCompleted` inspects main-frame responses (`eQ`) for Cloudflare (`cf-mitigated: challenge` -> triggers `siteBlock` after 2 hits or `10s` timer), DataDome (`x-datadome`/`x-dd-b` on 403/429), Akamai (`server: akamaighost` on 403), and Google Sign-In rejections (`disallowed_useragent` / `/signin/rejected` on `accounts.google.com`).

### 6.2 Browser-Profile Import (`observed`)

- **Discovery (`browserProfiles:import:discover`)**: scans platform paths for `chrome`, `edge`, `brave`, `chromium`, `vivaldi`, `arc`, `safari`, `firefox`, `zen` (`Local State` `info_cache`, `profiles.ini`, or Safari). Rejects symlinks (`O_NOFOLLOW` + `lstat`) and enforces `4 MiB` metadata cap (`n0`).
- **Import pipeline (`browserProfiles:import:start` -> `browserProfiles:import:progress`)**:
  - Phases: `preparing` -> (`permission` on macOS Chromium keychain) -> `reading` -> `importing`.
  - Enforces `512 MiB` total import size budget (`i0`), stages files under `<stagingRoot>/<uuid>` and cleans up in `finally` (plus prunes stale staging dirs >24h).
  - Decrypts/reads cookies & history, deduplicates, creates persistent `persist:ao-browser-profile-<uuid>` Electron partition(s), merges history and imports cookies (`Jle`), emitting `cookie-limit-truncated` / `history-limit-truncated` warnings if capped. On failure, clears and rolls back newly created partitions.

---

## 7. Rivytt Architecture Takeaways (P02, P06)

Derived from mapping Orchestrator's bridge & composition patterns onto Rivytt's [implementation phases](../implementation-phases.md):

- **P02 · Persistent provider host framing & stop races**:
  - `claude-host.mjs` provides a minimal reference pattern for multiplexing stdio NDJSON by `channel`, redirecting `console.*` to `stderr`, and racing `dispose()` (`1s`) against `AbortController` + `query.return()` + `{ channel, closed: true }` confirmation so Rivytt's Stop/teardown path cannot hang or leak orphan sessions.
- **P06 · Browser preview composition & containment**:
  - Adopt the monotonic `revision`-gated `setBounds` -> `boundsApplied` handshake and `browser:overlay` z-order toggling if using native `WebContentsView`s (avoiding clipped dropdowns and resize jitter), alongside `annotate-preload.js`'s closed-Shadow-DOM isolation and `isPackaged`/origin permission checks.
  - Reuse Orchestrator's layered site policy (`deny` > `allow` evaluated across the full `webNavigation` ancestor frame chain), explicit `untrustedExternalContent` tagging, URL query/credential redaction, and `200`-entry metadata-only network capture bounds when adding agent browser tooling behind Runner (C5).
