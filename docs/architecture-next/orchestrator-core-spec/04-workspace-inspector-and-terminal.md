# 04 · Workspace, Inspector, and Terminal Specification

Clean-room behavioral specification derived from static inspection of the reference renderer bundle chunks (`SessionInspector-D5qQQsxB.js`, `SessionView-CvOY1c5x.js`, `SessionQuickDetails-DC75vGVK.js`, `SessionLinkPreviewCard-Cq9DjBlD.js`, `VirtualizedFile-lFZKguww.js`, `XtermTerminal-BYTIp-Bd.js`, `ArtifactThumbnail-Ppxdfi6T.js`, `ArtifactSnapshotThumbnail-D9snRmlC.js`, `_shell.artifacts-zvxWsoWZ.js`, `useSessionWorkspaceFiles-cCbDGfLm.js`, `useAllArtifacts-D8uEXYdV.js`, `CreateProjectFlow-5cxVBGLL.js`, `CreateProjectAgentSheet-D_Shx-5t.js`, plus shared mux/shell chunks `useAgentAccounts-Bh08dp2d.js`, `useConversation-BkRA3oTP.js`, and `OrchestratorStartingChat-BF3_aUlT.js`).

> **Epistemic Tagging Legend**
> - `[observed]`: Directly present in extracted renderer code, URLs, constants, DOM selectors, storage keys, or event schemas.
> - `[derived]`: Logical consequence combining multiple `[observed]` facts.
> - `[inferred]`: Probable intent or backend expectation not explicitly confirmed inside the inspected frontend chunks.
> - `[unknown]`: Backend/main-process implementation detail not visible from static renderer assets.

---

## 1. Session View Layout & Inspector Tab Architecture

### 1.1 Center Workspace Split-Pane Tree & Tab Docking
- **Recursive Split Tree (`SessionView`)** `[observed]`:
  - The center pane hosts a tree of split groups (`row` horizontal or `column` vertical) and leaf panes persisted in `localStorage` under `ao.splitPaneGroups` (filtering out ephemeral `pending-shell:*` tab keys).
  - Managed via Zustand store actions (`splitBeside`, `removeTab`, `ungroup`, `updateGroups`): splitting adds a sibling pane beside the active pane; removing the last tab in a pane collapses the tree cleanly (`ungroup` lifts single-child branches).
- **Split Divider & 4-Way Junction Resizing** `[observed]`:
  - Dividers clamp split ratios with a minimum dimension floor of `160px` (`ratio >= min(0.45, 160 / containerSize)` or `0.1` fallback), resetting to `0.5` on double-click and stepping by `Qo = 0.05` on arrow-key interaction.
  - Pointer capture on resize sets `document.body.classList.add("is-resizing-x")` (which terminal resize observers also watch) and updates layout CSS variables continuously.
- **Drag-and-Drop Tab Docking (`YV`, `Jl`, `Yl`)** `[observed]`:
  - Center tabs (`[data-tab-dock-strip="center"]`, `[data-tab-dock-body="center"]`) and modular inspector tabs (`[data-tab-dock-strip="sidebar"]`) share a drag-and-drop protocol with priority arbitration (`10`).
  - Dropping on the opposite strip inserts at the computed midpoint index with inline ghost-shift (`--dock-shift` / `margin-inline-end`); dropping on the body edge (`MV = 72px` right edge when sidebar closed, clamped `min(360px, 40%)` overlay preview) opens/docks into the sidebar; dropping inside the center body splits `left` / `right` / `top` / `bottom` or joins a pane.
  - Inspector panels docked into the center workspace carry `panel:<tabId>` identifiers and render via React Portals inside `[data-testid="docked-panel-<id>"]` (with `reviews` max-width `720px` centered scroll container).
  - Center-view LRU activity parking (`pl`) preserves up to **4** inactive views mounted off-visibility via `<React.Activity>` rather than unmounting terminals/previews on every tab switch.
  - Center also supports a pop-out file diff modal overlay (`files-popout-overlay`) and a popped-out browser surface moved between sidebar and center (`browserPoppedOut`).

### 1.2 Right Inspector Container & Quick Details Reserve
- **Width Sizing Profiles (`_s` / `bs`)** `[observed]`:
  - **Utility / Default mode**: `defaultWidth: 500px`, `minWidth: 340px`, `chatMinWidth: 560px`, `maxPercent: 55%`, persisted under `ao.inspector.widthPx`.
  - **Files mode** (`activeView === "files"`): raises `minWidth` to `460px` while sharing `ao.inspector.widthPx` and `maxPercent: 55%`.
  - **Browser mode** (`activeView === "browser"`): `defaultWidth: 900px`, `minWidth: 460px`, `chatMinWidth: 440px`, `maxPercent: 68%`, persisted under `ao.workspace.browser.canvasWidthPx`.
  - Width applies to CSS variable `--ao-inspector-w` across `[data-slot="inspector-gap"]` and `[data-slot="inspector-container"]` using a left-edge `ResizeHandle` with `reclampOnWindowResize: true` and double-click reset to mode default.
- **Quick Details Card (`SessionQuickDetails`, `dl` / `fl`)** `[observed]`:
  - Fixed `296px` card reserving `--quick-details-reserve: 316px` (`topOffset: 10px`, `maxHeight: calc(100% - 20px)`).
  - **Narrow-Window Responsive Behavior**: `SessionView` initializes `reserveSpace` (`ed`) from `window.innerWidth >= 1180` and updates via `ResizeObserver` on the center/session container using `clientWidth >= 940`. When `reserveSpace` drops to `false` (`< 940px`), Quick Details switches to `data-mode="floating"` overlay where `Escape` or outside `pointerdown` dismisses it rather than squeezing chat below viable width.
  - *Window-narrow fallback for the full right inspector when `chatMinWidth` + `minWidth` cannot coexist* `[observed/inferred]`: width calculation subtracts `chatMinWidth` from available width and clamps against `minWidth`; `[unknown]` whether an extra viewport breakpoint auto-closes the entire right inspector outside `SessionView`.

### 1.3 Inspector Tab Architecture, Popovers & Keyboard Shortcuts
- **Tab Registry (`hH` / `mH`)** `[observed]`:
  - Ordered launcher catalog: `summary`, `browser`, `files`, `reviews`, `pullRequests`, `device`, `computerUse`, `artifacts`, `canvas`, `sideChat`, `subagents`, `task`, plus per-PR dynamic tabs (`pr:<url>`).
  - Dockable to center (`XV`): `reviews`, `artifacts`, `canvas`, `sideChat`, `subagents`, `computerUse`.
  - Modular tab mode vs single-header mode (`ra` / `vu`): modular mode exposes closable tabs (`closable: true`, middle-click close, drag-to-reorder, `[data-testid="inspector-tab-<id>"]`) and an add-panel launcher dropdown (`[data-testid="inspector-tab-menu"]`) showing unseen dot badges (using `animate-ping` on `[data-testid="browser-unseen-indicator"]` / `artifactsUnseen` / `canvasUnseen` / `computerUseUnseen`), file/artifact/PR counts (capped display `99+`), and the `toggle-diff` shortcut hint.
  - Toolbar & trailing action portals inject view-specific controls directly into the inspector topbar (`browser-panel__topbar-host`, `files-panel__topbar-host`).
  - Auto-activation `[observed]`: receiving new Canvas frames or active canvas drawing (`pe`) auto-opens the inspector and switches to `canvas`; previously unseen updates flag badge dots until the tab becomes active + visible.
- **Tab Navigation & Global Shortcuts** `[observed]`:
  - **Tablist ARIA Navigation (`vu`)**: `ArrowLeft` / `ArrowRight` wrap across tabs; `Home` / `End` jump to first/last tab and move focus.
  - **App/Inspector Shortcuts** (`SessionView` + `SessionInspector` when `!Us()` text input not blocking & `oa()` window active):
    - `toggle-inspector`, `toggle-diff`, `toggle-terminal`, `new-shell-terminal`, `split-shell-terminal` (`right`), `split-shell-terminal-down` (`bottom`), `previous-tab`, `next-tab`, `close-shell-terminal`, `reopen-closed-tab` (local LIFO history capped at **20** closed tabs), `copy-session-path`, `model-picker`, `dictate`.

---

## 2. Workspace Files, Diffs & Git/PR Review Controls

### 2.1 Workspace Data Layer & Live Invalidation (`useSessionWorkspaceFiles`)
- **Live Change Subscription & Degraded Fallback** `[observed]`:
  - Local hosts subscribe via SSE (`EventSource`) to `/api/v1/sessions/{sessionId}/workspace/events` listening for `workspace_changed` events with a **150 ms** debounce invalidating manifest/diff/file queries.
  - Remote hosts poll every **2,000 ms** instead of relying exclusively on local SSE `[observed]`.
  - Fallback SSE client wrapper (`oe`) enforces a **15 s** idle timeout (`heartbeat`/`ready`/`cursor` events), reconnects with jittered exponential backoff (**5 s → 60 s**), enters `degraded` mode after **>= 3** consecutive failures, and triggers a **30 s** (`Ve`) recovery polling cadence `[observed]`.
- **Workspace & PR API Endpoints** `[observed]`:
  - Tree/History/Search: `GET /api/v1/sessions/{id}/workspace/manifest`, `GET .../workspace/history` (by `branch` or `prNumber`/`sourceUrl`), `GET .../workspace/branches`, `POST .../workspace/history/selection` (multi-commit merge computation returning `combinable` / `conflict`), `GET .../workspace/search` (limit 100).
  - Files & Diffs: `GET .../workspace/file`, `GET .../workspace/resolve`, `POST .../workspace/diffs`, `GET .../workspace/file/revision` (`side: before|after`), `GET .../workspace/file/blob`, `PUT/DELETE .../artifact-files`, `GET .../memory/file`.
  - PR File Inspection: `GET /api/v1/sessions/{id}/pr/{prNumber}/file` and `/pr/{prNumber}/file/revision`.
- **Error Handling & Caching** `[observed]`:
  - `PROJECT_FOLDER_MISSING` (HTTP 404) is negative-cached per `(hostId, sessionId)` for **60 s** (`Re = 60000`, LRU cap **256** entries) to prevent request storms.
  - Throws typed `WorkspaceRequestError` for `SESSION_WORKSPACE_NOT_FOUND` (404) and `WORKSPACE_SNAPSHOT_STALE` (409).
- **Diff Batching & Annotation Prefetch (`qt`)** `[observed]`:
  - Batches up to **96** eligible files (non-binary, non-lockfile, `<= 512 KB`) in `POST /workspace/diffs` chunks of **24**.
  - Prefetches full file revisions for up to **40** files (`Vt = 40`, `<= 128 KB`) whose diff ends at the final hunk (`endsAtLastHunk`) to ensure line-annotation anchoring works across entire files.

### 2.2 Virtualized Diff & File Viewer (`VirtualizedFile`, `oM` / `sM`)
- **Diff Scopes & Display Preferences** `[observed]`:
  - Supported scopes: `combined`, `unstaged`, `staged`, `untracked`, and `committed` (single commit, combinable multi-commit SHA selection, branch compare, or PR diff).
  - `split` vs `unified` diff style persists in `ao.files.diffStyle` (local) / `ao.cloud.files.diffStyle` (cloud); per-file "Viewed" review checkboxes persist per selection key in `ao.files.viewed.*` / `ao.cloud.files.viewed.*`.
- **Virtualized Shadow DOM Rendering (`VirtualizedFile` / `Aa` + `@pierre/diffs`)** `[observed]`:
  - Renders `<diffs-container>` backed by Shadow DOM, Web Worker Shiki highlighting (`github-dark` / `github-light`, `tokenizeMaxLength: 200_000`, `tokenizeMaxLineLength: 2_000`), and imperative `CodeView` slot portals (`ep`) for headers, gutter utilities, and inline annotations.
  - Large files trim non-visible DOM chunks (`trimDOMToOverlap`), maintain height checkpoints every **5,000** lines (`Ea = 5000`), and render only visible lines plus `virtualizerBuffer`.
- **Inline Editing, Conflict Guard & Editor Handoff** `[observed]`:
  - Inline editing (`Qs`) submits `expectedFileFingerprint` and rejects stale writes with `WORKSPACE_FILE_STALE`; `Ctrl/Cmd+S` triggers save.
  - Unsaved dirty buffers register with a global guard (`Pc`) that blocks/prompts on tab close, route navigation (`Ro`), or desktop quit (`ao`).
  - Editor handoff (`vL`/`yL`): dispatches `targetId` (`file-manager`: Finder / File Explorer / File Manager; `terminal`: Command Prompt / Terminal; plus `copy-session-path` and `ao.editorHandoff.copyWorkspacePath`). Binary, oversized, or outside-workspace files fall back to `window.ao.localFile.inspect` (`Ta`) for OS launch `[observed]`.

### 2.3 Git, Review & PR Policy Controls (`SessionInspector` & `SessionQuickDetails`)
- **Working Tree & Branch Action Derivation (`eV`)** `[observed]`:
  - Displays branch → base arrow, uncommitted vs committed counts (`+additions / −deletions`), and derives primary/menu actions (`createPR`, `createDraftPR`, `commit`, `commitPush`, `push`, `syncRemote`, `resolveConflicts`) via `POST /api/v1/sessions/{id}/send` with a `pending` state watch (`10 min` max timeout `QB`, action-specific idle grace `$B` from `10 s` to `60 s`).
- **PR Cards, CI/Review Automation & Merge Controls** `[observed]`:
  - PR actions: `POST /api/v1/prs/{id}/merge` (squash/merge/rebase + admin bypass confirmation), `.../state` (`ready`/`reopen`/`close`), `.../stack`, `.../merge-access`, `.../dequeue`, `.../stack/merge`, plus comment reply/resolve (`POST .../prs/{id}/comments`, `POST .../reviews/comments/resolve`). Stacked PRs behind parent compute rebase guidance prompts (`Ps`).
  - Session automation toggles: `auto-inject-ci`, `auto-inject-review`, `merge-policy` (`terminateOnPrMerge`), `stop-turn`, and `PUT .../auto-review`.
  - AI Reviewer panel (`nU` / `cU` / `DU`): selects reviewer harness/model/effort (`POST .../reviews/switch`), runs/reruns/cancels/kills reviews (`.../reviews/trigger`, `.../cancel`, `.../kill`), displays `autoReviewDecision` codes (`EU`), and allows sending individual or batched findings back to the worker agent.

---

## 3. Persistent Terminal Architecture (`XtermTerminal` & Mux Transports)

### 3.1 Core `xterm.js` Configuration & Rendering Pipeline
- **Terminal Options (`XtermTerminal`)** `[observed]`:
  - `scrollback: 5000`, `lineHeight: 1.35`, default `fontSize: 12`, `unicode.activeVersion = "11"`, `allowProposedApi: true`, `macOptionClickForcesSelection: true`.
- **WebGL Context Pool & Canvas/DOM Fallback (`wl`, `Al`, `kl`)** `[observed]`:
  - Uses WebGL2 (`antialias: false`, `depth: false`) managed in an LRU pool capped at **8** active WebGL terminal renderers (`kl`). Exceeding 8 evicts non-visible (`!t.isVisible()`) instances first.
  - Registers `onContextLoss` / `webglcontextlost`: starts a **3,000 ms** recovery grace timer; if unrecovered (or on repeated loss setting `El = true`), disposes `WebglAddon` and falls back cleanly to xterm's non-WebGL canvas/DOM renderer `[observed]`.
- **DEC Mode 2026 Synchronized-Output Anti-Flicker & Theme Reporting** `[observed]`:
  - Tracks DEC private mode `?2026` (synchronized update); during resize while active, snapshots `.xterm-screen` canvas into an overlay 2D `<canvas>` (`W`) to eliminate blank intermediate frames.
  - Intercepts DEC `?2031` color-scheme queries, replying with `\x1b[?997;1n` / `\x1b[?997;2n` and cursor mode `996` theme responses `[observed]`.
- **Hidden Parking, Resize Debouncing & Fit** `[observed]`:
  - Offscreen/inactive terminals are parked inside `[data-testid="terminal-cache-parking"]` (`left: -100000px`, `visibility: hidden`, `contentVisibility: hidden`, `inert: true`) so `xterm` buffer & selection survive tab/session switches `[observed]`.
  - On local terminal hide, notifies PTY/mux with `resize(0, 0)` (preventing hidden container dimensions from re-wrapping active output); `prepareForActivation()` triggers `syncVisibleSize()` `[observed]`.
  - Re-fits using `FitAddon` + custom glyph measurement (`Yt`) listening to `ResizeObserver`, `MutationObserver` on `body.is-resizing-x`, and `transitionend` on `[data-slot="inspector-gap"]`.
  - Last-known pane dimensions persist in `localStorage` key `ao.terminalPaneGrid` (validated `2 <= cols <= 1000`, `1 <= rows <= 1000`) `[observed]`.

### 3.2 Dual WebSocket Multiplexing & Reconnect Protocols
1. **Local / Remote-Host Mux (`/mux` in `useConversation-BkRA3oTP.js`)** `[observed]`:
   - Connects to `ws(s)://<host>/mux` via a ref-counted shared connection (`Pe`); sends `{"ch":"system","type":"ping"}` every **20,000 ms** (`Ae`) and subscribes to `{"ch":"shell-agents","type":"subscribe"}` for live agent state snapshots (`working`/`idle`/`waiting`).
   - **JSON Envelope (`ch: "terminal"`)**:
     - Client → Server: `open` (`{ch:"terminal", type:"open", id, cols, rows, attach}` with monotonic `attach` counter), `data` (UTF-8 encoded & Base64 chunked in **32 KiB** slices `je = 32*1024`), `resize` (`{cols, rows, force?}`), `close`.
     - Server → Client: `opened` (`{id, attach, replayBoundary?}`), `data` (Base64 payload), `replay-end` (`{id, attach}` matching active `attach`), `exited`, `error`.
2. **Cloud Terminal WS (`en` in `useAgentAccounts-Bh08dp2d.js`)** `[observed]`:
   - Connects to `${wsBaseUrl}/terminal?ticket=<ticket>&kind=<agent|workspace>&after=<cursor>&protocol=2[&terminalId=...]`.
   - Client → Server: `{type:"input", data}`, `{type:"resize", columns, rows, repaint?}` (debounced **150 ms**, floored at `20x4`).
   - Server → Client: `{type:"ready", sequence}`, `{type:"output", sequence, data(base64)}`, `{type:"reset"}` (writes `\x1B[3J\x1B[H\x1B[2J` full scrollback reset), `{type:"notification_hint"}`, `{type:"input_refused"}`.
   - **Local Echo Prediction (`ft` / `pt`)**: optimistically echoes printable single-byte keystrokes with **2,000 ms** confirmation timeout and `\x1b[<n>D\x1b[K` rollback on mismatch/refusal; tracks slash commands, pauses during mouse drag or bracketed paste (`\x1B[?2004h/l`), and is disabled for `opencode` `[observed]`.
   - **Reconnect**: exponential backoff (`500 ms` → `8 s`; cloud early retries `250 ms` / `1 s`), capping at **8** (`yt = 8`) consecutive cloud pre-attach failures before surfacing an error card `[observed]`.

### 3.3 Shell Tabs, Drag-and-Drop Files, Search & Shortcuts
- **Shell Terminal Lifecycle (`useConversation`)** `[observed]`:
  - Lists/creates/deletes local shell tabs via `GET/POST /api/v1/shell-terminals` and `DELETE /api/v1/shell-terminals/{handleId}`, persisting user shell choice (`terminalShell` in `uiSettings`; falls back to `auto` on `SHELL_TERMINAL_SHELL_UNAVAILABLE`).
  - Optimistic tabs use `pending-shell:<uuid>` IDs before daemon acknowledgement; cloud shell tabs persist client-side in `ao.cloudShellTerminals`.
- **In-Terminal Search (`Fl` + `SearchAddon`)** `[observed]`:
  - Floating top-right overlay (`Ctrl/Cmd+F`, next/prev via `Enter`/`Shift+Enter` or `Ctrl/Cmd+G`), case-sensitive & regex toggles with syntax guard (`Pl`), query capped at **512** chars.
- **Dropped File Handling** `[observed]`:
  - Rejects directories (`webkitGetAsEntry()?.isDirectory`) and files exceeding `droppedFileMaxBytes` (**32 MiB** `Mt` on cloud).
  - Uploads via cloud session attachment endpoint (`X-AO-Artifact-SHA256` → `/attachments` → `/place`) or desktop bridge `window.ao.terminal.saveDroppedFile`, then injects shell-escaped paths wrapped cleanly for bracketed paste (`Xl` / `Zl`).
- **Keybindings, Clipboard & Mouse** `[observed]`:
  - `Shift+Enter` sends `\x1B\r`; `Ctrl/Cmd+Wheel` (pixel delta accumulator `Vl = 80`) and keyboard shortcuts adjust `fontSize`; supports `Ctrl+Shift+C/V`, Windows `Ctrl+C/V`, `Ctrl/Cmd+Insert`, OSC 52 clipboard writes, `terminalCopyOnSelect`, and `terminalClickMode` (`app` vs `select`).

---

## 4. Artifact System & Snapshot Thumbnails

### 4.1 Artifact Kinds, Rendering & Isolation
- **Supported Kinds (`ArtifactThumbnail`)** `[observed]`:
  - `html`: Live sandboxed `<iframe>` (`inlineUrl` on local, signed/raw URL on cloud/remote) or HTML source toggle.
  - `markdown` (`Qh`): Rendered Markdown with strict DOMPurify allowlist (excluding `script`, `iframe`, `img`, `form`, etc.) and embedded Mermaid diagrams backed by a **50-item / 500 KB** (`Un = 50`, `Wn = 500 KB`) LRU SVG cache.
  - `image`: Transcoded/resized up to `640px` WebP via `OffscreenCanvas` cached in LRU (**200** entries `Yt`, max **2** concurrent fetches `cn`).
  - `video` (`Da`): Custom player with `<canvas>` hover-seek frame scrubbing.
  - `pdf` (`PdfPreview` `ex`): `pdfjs-dist` worker renderer capped at **100 MiB** (`Yb`), `IntersectionObserver` `rootMargin: "100% 0px"`, canvas area limit `2^25` pixels / `16,384px` dimension.
  - `csv` / `tsv` (`sx`): Sortable tabular preview; `code` / `json` / `text`: syntax/text preview (`_n` / `mn` detection).
- **Viewer Isolation & Host-Iframe JSON-RPC 2.0 Bridge (`Jx`, `qx`, `rS`, `sL`)** `[observed]`:
  - **Sandboxing**: Cloud/remote HTML artifacts use `sandbox="allow-scripts allow-forms"`, `referrerPolicy="no-referrer"`, `allow="clipboard-write *"`; local inline HTML previews (and link-preview iframes) use `sandbox="allow-scripts allow-same-origin"`.
  - **Host ↔ Iframe Messages**:
    - Host → Iframe: `ui/notifications/host-context-changed` (plus `#ao-theme=...` hash sync and interactive comment highlight/pick state `ao/comment*`).
    - Iframe → Host: `ui/notifications/size-changed`, `ui/open-link` (`http:`/`https:` only), `ao/open-image` (`data:image/` only), `ao/clipboard-write` (gated on active focus + `navigator.userActivation.isActive`), `ao/selection`, `ao/find-*`, and comment picking (`ao/commentPick`, `ao/commentPickRect`, `ao/commentMark`, `ao/commentRect`, `ao/commentEscape`).

### 4.2 Offscreen Snapshot Lifecycle & Caching (`ArtifactSnapshotThumbnail`)
- **Snapshot Cache Protocol & Pool Limits** `[observed]`:
  - Serves cached PNG/WebP thumbnails from `ao-artifact-preview://cache/?s=...&p=...&u=...&t=...&y=...&h=...&o=...&z=...` in `16:9` (`640x360`), `5:4` (`640x512`), or `16:10` (`640x400`) aspect presets.
  - Maintains an in-memory image LRU (`pn = 120`), prefetches the top **4** (`dn = 4`) artifacts (`Hn`), and allows at most **2** (`fn = 2`) decode retries before marking `missing`.
- **Snapshot Capture Trigger (`Va`)** `[observed]`:
  - Observes rendered preview nodes with `IntersectionObserver`; after a **500 ms** (`Aa = 500`) dwell while `data-preview-state="content"`, invokes `window.ao.artifactSnapshot.request(job)` (up to **4** attempts `ja = 4`), serializing live HTML captures per cache key via `Ia` queue.

### 4.3 Global Artifacts Page, Versioning & Link Previews
- **Global Library (`_shell.artifacts`)** `[observed]`:
  - Merges local, remote-host, and shared cloud artifacts (`useAllArtifacts`); tracks Recently Opened entries per user/origin in `ao.artifacts.recentlyOpened.v1:<baseUrl>|<userId>` (cap **20**).
  - Supports location/owner/project/type/sharing/pinned filters, gallery vs list views, bulk multi-select deletion (including unpublish/unpin warnings), and `Start session` via `/api/v1/desktop/sessions/{sessionId}/artifacts`.
- **Artifact Versions & Inspector Tab (`RL` / `dL` / `fL`)** `[observed]`:
  - Shows top 4 live thumbnails above a virtualized list/grid, per-version history dropdown (`artifacts.history`, initially **8** entries `cL`), and non-destructive version preview + one-click restore (`artifacts.history.restore`).
- **Link Preview Popovers (`SessionLinkPreviewCard`)** `[observed]`:
  - Parses `ao:` session & artifact links and renders `hover` cards showing session state, PR merge-readiness dots, CI checks breakdown, unresolved comments, or artifact preview snippets (trimmed HTML text/frontmatter-stripped Markdown `480`/`1,500` chars, CSV table up to `6x4`, inline image, or `1000x625` scaled HTML iframe).

---

## 5. Create Project Flow & Project Agent Setup

### 5.1 Create Project Wizard (`CreateProjectFlow`)
- **Placement Gate (Local vs Cloud)** `[observed]`:
  - When cloud is enabled, offers **Local** (including remote paired machine selection) vs **Cloud** (GitHub App repository import or multi-repo Cloud Workspace up to **11** repositories, auto-uploading selected local non-Git folders); includes copy experiment bucket `ao.experiments.cloudTileCopy.bucket`.
- **Local Import Modes & Validation** `[observed]`:
  - Sources: **Clone** (default destination `ao.clone.lastDestinationParent` → `~/ao/projects`), **Open Local Folder** (`ao.import.lastRemoteUrl` remembered), **Workspace** (multi-repo parent folder), and **Standalone** (`__standalone__`).
  - Calls `POST /api/v1/imports/validate` + local `scanImportFolder` + `checkAncestorRepo` (`CreateProjectFlow` / desktop bridge):
    - Blocking errors: `INVALID_PATH`, `PATH_NOT_FOUND`, `PATH_NOT_DIRECTORY`, `BARE_REPOSITORY`, `UNSUPPORTED_GIT_METADATA`, `CHILD_REPO_SCAN_FAILED`, `IMPORT_PATH_UNSAFE`, `DETACHED_HEAD`, `WORKSPACE_CHILD_REPO_REQUIRED`.
    - Distinguishes single repo vs multi-repo parent (`choose_import_kind` prompt).
- **Empty / Non-Git Folder Git Preparation** `[observed]`:
  - Missing Git repo triggers stepwise `POST /api/v1/imports/prepare-git`: `git_init` → initial `git_commit` → optional `create_remote_repository` (loads GitHub owners, normalizes repo name, checks name availability with **250 ms** debounce) → `set_remote`.

### 5.2 Agent & Intake Configuration (`CreateProjectAgentSheet`)
- **Sheet Fields & Readiness Checks** `[observed]`:
  - Selects project Worker and Orchestrator agents via `useAgentReadinessQuery`; flags unconfigured/uninstalled agents inline (`agentSelector.needsSetup`) with direct link to agent management.
  - Optional GitHub Issue Intake toggle (`workOnAssignedIssues`) auto-populates GitHub login when `assignedIssues` is enabled and validates non-empty assignee before enabling submit.
  - Shows non-blocking `repositorySetupNeeded` notice (plus `repositorySetupWarning`) and maps setup errors (`PROJECT_PATH_NOT_REPO_ROOT`, `PROJECT_BARE_REPOSITORY`, `UNSUPPORTED_GIT_REPO`) to warning banners.
  - **Clone Rollback Options** `[observed]`: If project setup fails after cloning, exposes a **"Keep checkout"** (`t`) action alongside **"Retry setup"** vs cleaning up the partial clone directory.

---

## 6. Engineering Takeaways for Rivytt (P04–P06, P01) & Open Unknowns

### 6.1 Phase-Aligned Architecture Guidance
- **P01 · Foundation & Inspector/Diff/Preview** `[derived]`:
  - Adopt the CSS-variable-driven inspector sizing (`--ao-inspector-w`) + narrow-width floating fallback (`< 940px` reserve cutoff) so chat readability (`chatMinWidth: 440–560px`) is never crushed on split Windows screens.
  - Separate `SessionLinkPreviewCard` / Markdown artifact sanitization (DOMPurify strict allowlist, zero `script`/`iframe` in Markdown, `no-referrer` + sandboxed HTML iframes with `userActivation`-gated clipboard RPC) so P01's "hostile URLs / inert HTML" gate passes uniformly across chat and artifacts.
- **P04 · Constrained Checks & Persistent Terminal** `[derived]`:
  - Model terminal persistence with an explicit replay-bounded WS protocol (`/mux` `attach` + `replay-end`, or `after=<cursor>` + `{type:"reset"}`) and keep hidden `xterm` instances parked offscreen rather than re-instantiating buffers on tab switch.
  - Implement WebGL pooling (**cap 8**, evict hidden first) + `webglcontextlost` 3 s timeout fallback to canvas/DOM, plus DEC `?2026` snapshot overlay to avoid Windows GPU flicker/blanking.
  - Apply `resize(0, 0)` (or pause PTY resize) when hidden and `32 KiB` Base64 chunking for paste safety; note that Rivytt P04 prohibits unrestricted host shells during restricted mode, so shell-tab spawning must sit behind P04's runtime/policy capability check.
- **P05 · Patch Verification, File Watcher & Diff Review** `[derived]`:
  - Use SSE change invalidation (`/workspace/events`, `150 ms` debounce) with an automatic degraded-state fallback to polling (**30 s** after 3 SSE failures) and 404 negative caching (`60 s`) for missing directories.
  - Implement batched diffs (`24/batch`, `<= 512 KB`, skip lockfiles/binaries), virtualized line-checkpoint rendering (`5,000`-line chunks), and `expectedFileFingerprint` optimistic concurrency on inline edits so stale bases fail cleanly before candidate approval.
- **P06 · Build/Preview New Apps & Empty-Folder Setup** `[derived]`:
  - Mirror `CreateProjectFlow`'s explicit pre-flight validation + stepwise `git_init`/`git_commit` preparation for empty folders, combined with **Keep checkout vs rollback cleanup** recovery if downstream setup fails.
  - Isolate live app/HTML previews inside sandboxed iframes with origin/scheme allowlists (`http`/`https` links only, `#ao-theme` context sync, size notifications) and serialize offscreen thumbnail snapshots (`500 ms` dwell) to prevent preview jitter during builds.

### 6.2 Open Unknowns (`[unknown]`)
1. **Main-Process / Electron IPC & Native Snapshot Capture**: Exact Electron preload/main implementation of `window.ao.artifactSnapshot.request`, `ao-artifact-preview://cache/` disk eviction policy, `window.ao.localFile.inspect`, and `window.ao.terminal.saveDroppedFile`.
2. **Backend Daemon Mux Internals**: Exact PTY ring-buffer sizing, replay-boundary byte/line limits on `/mux` and `/terminal?protocol=2`, and server-side idle timeout handling.
3. **Full Responsive Inspector Auto-Collapse Rules**: Whether the main desktop shell enforces a hard viewport width below which the right inspector auto-closes or switches to a modal drawer outside `SessionView` (only the `>= 940px` / `>= 1180px` Quick Details threshold and `chatMinWidth` clamps were observed).
4. **Windows Shell Discovery & Sandbox Enforcement**: How `terminalShell: "auto"` enumerates PowerShell / Git Bash / WSL on Windows and what ConPTY/sandbox flags daemon-spawned shell terminals apply.
