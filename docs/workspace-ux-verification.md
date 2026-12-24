# Workspace usability release: 0.9.0

This release implements the approved Orchestrator-inspired usability direction while retaining Rivytt's logo, Urbanist font, blue/light palette and black/dark palette. It changes the information hierarchy, context flow and panel behavior. It does not implement P04 or claim general autonomous development support.

## What changed

- Projects contain their tasks in a searchable navigation tree. Projects with identical folder names remain separate and show location hints. Long names truncate with full titles available. Status labels describe observed response state, not fabricated execution success.
- Navigation and details panes support pointer resizing and keyboard arrows, Home and End. Saved widths survive restart. Collapsing navigation preserves access through labeled icon controls. Narrow windows use a navigation rail and a details drawer.
- Task headers are compact. The conversation has a bounded reading width. Copy controls sit beneath messages. Account/model metadata and connection explanations are expandable.
- Model controls appear only when the selected provider reports support. Effort controls appear only for a selected model with advertised choices. Plan/build workflows no longer perform unnecessary discussion capability probes.
- Source, activity, changes, checks and plan details appear according to task state. Tab selection has stable colors and no sliding background. Existing run controls retain the integration/publication steps; irrelevant actions are hidden.
- Source Control, Accounts, Existing runs and Settings remain accessible without clipped side-by-side navigation labels. Source Control locks its actions during refresh and reports busy state to assistive technology.
- Both discussion and execution context have fixed approval footers. File browsing and detailed explanations scroll independently. A source filename and its byte count occupy one compact row. Technical budget details and the reviewed note are expandable.

Repository reads now join the bounded operation queue. Previously, reloading during an overlapping inventory request could reject the new read and leave an incorrect mode visible. Mode restoration also avoids retaining browser-build mode after an empty folder becomes an existing project. Modal cancellation remains under React's control, including while an approval is pending.

## Main user flow

1. Open a project. Existing projects default to **Ask / discuss**; empty folders default to the supported browser starter. A previously selected valid discussion/planning mode is restored.
2. Choose a Google or ChatGPT account and type the task.
3. If the existing project has no approval for this account, Send opens **Review project context** before generation starts. The dialog identifies the recipient and explains the consequence of sharing no files.
4. **Review files** opens local suggestions. Overview questions prioritize README, dependency manifests and entry points. Users can inspect excerpts, add suggestions together, remove individual ranges, or select files and line ranges manually.
5. Approve the exact selection in the fixed footer, then Send. The question stays in the composer during review. Approval does not send automatically.
6. Alternatively, **Continue without files** explicitly approves an empty source selection for that account and sends the question. Unapproved selections are cleared with an explanation. No source is silently attached.
7. Account changes require consent for the new recipient. Editing source still invalidates its hash. Revocation still fences active replies. Citation lookup still uses the originating reply's approved receipt.

Existing committed-source planning, plain-folder snapshots, independent checks, isolated execution, review, private publication, preview, explicit apply/restore, and manual Git operations retain their original boundaries. No API-key route or automatic account fallback was added.

## Verification

The focused core regression passed 17 tests covering overview ranking, sensitive-source exclusion, project identity, recipient-bound approval, context hashes, citations, history limits, cancellation, native provider continuity and conversation persistence. The workflow regression passed 10 tests covering existing-project execution, starter creation, preview-related checks, application/restore, manual Git and Source Control locking. TypeScript, renderer compilation and JavaScript syntax checks passed.

Native acceptance uses real Electron/preload/main-process IPC with isolated fixture data. Provider responses come from deterministic fake CLIs; starter plans are imported fixtures. No live model generation is required. Manual Git pushes target an owned local bare repository, never a public remote.

The acceptance paths cover:

- Context-needed dialog before any provider generation; local overview suggestions, bulk review, recipient approval and exact citations.
- Google account switching and an explicitly empty context, with no accidental Codex request.
- Draft retention across task navigation and reload; pointer/keyboard resizing, collapse and width persistence.
- Source Control initialization, per-file staging, commit, branch creation, local push, fetch and fast-forward pull.
- Desktop and narrow layouts, both themes, effects off, 125% browser zoom and fixed approval controls.
- P01 formatted replies, hostile Markdown handling, clipboard controls, long history and acknowledgement samples.
- P02 live replies, warm native reuse, Google buffering, Stop and late-result fencing.
- P03 removal, manual ranges, stale edits, reapproval, revocation and whole-file rollback.
- Empty-folder planning, private execution, independent review, publication, isolated preview interaction/persistence, blocked preview network, explicit folder application and exact restore.

Local evidence is ignored by Git:

- [Core regression](../.desktop/ux/core-tests-final.log), [workflow regression](../.desktop/ux/workflow-tests.log).
- [Installed workspace acceptance](../.desktop/ux/installed/result.json), [desktop](../.desktop/ux/installed/result.json.desktop-dark.png), [narrow light](../.desktop/ux/installed/result.json.narrow-light.png), [manual Git](../.desktop/ux/installed/result.json.source-control-desktop.png).
- [P01 compatibility](../.desktop/ux/p01-installed/result.json), [P02 compatibility](../.desktop/ux/p02-installed/result.json), [P03 compatibility](../.desktop/ux/p03-installed/result.json).
- [Installed starter acceptance](../.desktop/ux/bootstrap-installed-result.json), [delivery hashes](../.desktop/ux/delivery.json).

To reproduce the main acceptance path, run `node test/ux-prepare.mjs <fresh-output-directory>`. Set `RIVYTT_DESKTOP_SMOKE` to its result JSON, `RIVYTT_DESKTOP_SETUP_FIXTURE` to its setup JSON, and `RIVYTT_WORKSPACE_SMOKE=1`, then launch the installed executable. Clear these variables for normal use. These fixture flags explicitly select isolated user data and owned projects.

The installed workspace acceptance passed six accessibility scans: desktop/narrow Source Control, desktop discussion, 125% zoom and narrow dark/light discussion. Each reported zero violations and two incomplete checks. P01 installed compatibility passed its 1,000-message fixture and 20 acknowledgement samples: p95 23 ms, maximum 24.4 ms. These are local UI acknowledgement measurements with a fake provider, not real model completion benchmarks. Installed P02 and P03 acceptance also passed; P03 reports three incomplete checks per screen.

Installed starter acceptance passed the full plan, execution, independent review, private publication, sandboxed counter preview, persistence, network denial, explicit apply, exact restore and reopened-history flow. The owner folder never acquired a Git repository. All five installed acceptance runners exited successfully.

Automated accessibility audits supplement visual and keyboard checks. Incomplete audit rules still require human review; this is not a screen-reader certification or a promise of zero defects. Browser zoom testing is distinct from testing every Windows DPI/display configuration. Existing starter/framework limits, heuristic secret detection and provider-specific capabilities remain documented limitations.

## 0.9.1: Rapid sidebar toggle stability

Rapid clicks exposed a stale-state toggle: an even burst of clicks could leave navigation collapsed. Animated grid widths also resized the main conversation on intermediate frames. The sidebar and inspector toggles now use functional state updates. Main grid changes are immediate, and the main conversation no longer carries a startup fade/compositing animation. Existing drawer, dialog and message animations remain available.

The new `test/sidebar-ui.cjs` failed against 0.9.0 and passed against the corrected source and installed 0.9.1 renderer. Each successful run covers 200 clicks across dark/light themes and inspector-open/closed states. It verifies click parity, stable DOM identity, full main-surface opacity, exact pane widths without interpolated frames, retained drafts and unchanged scroll position for the fixture content. No provider is called.

Installed P01 compatibility also passed, including formatted replies, long history and 20 acknowledgement samples: p95 19.5 ms, maximum 23.9 ms. TypeScript and renderer builds passed. The 196 installed files and 114 packaged source files match; both shortcuts target 0.9.1. The previous 0.9.0 binary is retained.

Evidence: [baseline failure](../.desktop/sidebar/baseline/result.json), [source regression](../.desktop/sidebar/fixed/result.json), [installed regression](../.desktop/sidebar/installed/result.json), [P01 compatibility](../.desktop/sidebar/p01-installed/result.json), [delivery hashes](../.desktop/sidebar/delivery.json).

## Delivery and rollback

The installer retains the previous 0.8.0 binary and updates the desktop and Start-menu shortcuts. New panel preferences are local optional values. Conversation archive version 1 and account storage remain unchanged. No project or account migration occurs. Roll back using the previous executable with existing user data preserved.

All 196 installed files match the release manifest, and 114 packaged source files match the checkout. Both shortcuts point to 0.9.0. Hash comparisons against 0.8.0 confirm that `theme.css`, the logo and the Urbanist font are unchanged. Existing architecture planning files remain outside implementation commits. IPShakti is outside this work and was not inspected, indexed, tested or changed.
