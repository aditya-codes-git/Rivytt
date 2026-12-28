# Rivytt desktop UI verification

## Inset desktop workspace, 0.11.0-internal.31 build 2b6fee45

The Windows installation uses a 36 px title bar, a resizable rail, a rounded workspace and a centered composer. The layout follows the inspected Orchestrator desktop home, model menu, project menu and Settings. Rivytt retains its logo, two themes, supported providers and explicit consent for source sharing and changes.

![Installed home in dark mode](design/assets/desktop-workspace/home-dark.png)

| Try this | Expected result |
| --- | --- |
| Open Settings from the gear. Change the theme, then go back. | [General](design/assets/desktop-workspace/general.png) fills the workspace. [Light mode](design/assets/desktop-workspace/home-light.png) retains the draft and layout. |
| Open the account avatar. Use Ctrl+Shift+M in the composer. | [Agents](design/assets/desktop-workspace/agents.png) separates the two providers. The [model picker](design/assets/desktop-workspace/home-picker.png) exposes supported choices and returns focus on dismissal. |
| Enter a draft. Open Standalone session and select New project. Cancel the folder chooser. | The [project chooser](design/assets/desktop-workspace/project-picker.png) keeps the draft. Standalone chat has no project tools. |
| Open Workspace, compare workers and reopen a saved discussion. | The [comparison view](design/assets/desktop-workspace/comparison.png) keeps the private preview separate. Focus, split width and draft survive restart. |
| Reproduce the mobile expense form failure and review the change. | [Repair review](design/assets/desktop-workspace/repair-review.png) shows evidence and a diff before applying. The same private workspace retains its SQLite rows. |

Six installed fixture runs passed. T8 covered Settings, keyboard access, 100 view switches, 96 rapid panel toggles per theme, reduced motion and zoom through 200%. P02 covered account changes, model selection, cancellation, queued corrections and draft retention. UX exercised context consent and manual Git actions against a local remote. T13 covered workspace restart. T10 covered mobile repair. The empty-folder walkthrough built, reviewed, published privately, previewed, applied and restored a counter app.

The 36 automated accessibility scans reported no violations. Two checks remained inconclusive in local file preview and desktop Source Control. The empty-folder preview screenshot returned `UnknownVizError`. Counter interaction, persistence, sandboxing and network isolation passed. Provider processes, folder dialogs and voice input used fixtures. These runs do not measure live provider latency or replace a first-time user walkthrough.

## Earlier prompt-first workspace, 0.11.0-internal.31

The Windows installation passed four isolated scenarios. The tests used disposable projects, synthetic provider processes and a simulated voice transcript. Native folder dialogs returned fixture paths. No subscription or API key was used.

| Area | Installed check |
|---|---|
| Home | The composer receives focus after startup. A dictated draft survives folder cancellation and selection. Standalone Send delivers once. Project tools reject standalone requests. |
| Model picker | Search, Enter, Escape, model and effort selection, account switching, stale option rejection and a 200% zoom check passed. |
| Projects | Opened a folder, an unborn Git repository and a new empty folder. Verified context consent, citations, drafts, board navigation and Git operations against a local bare remote. |
| Review | Opened Changes from chat. Reproduced a mobile failure at 392 px, verified the fix at 392 and 1280 px, rejected a stale repair and applied the reviewed change in the same private workspace. SQLite data survived. |
| Interaction | Ran 96 rapid sidebar and inspector toggles per theme, plus 100 keyboard view switches. The composer stayed mounted across panel toggles. The draft survived. Checked both themes at 100%, 125%, 150% and 200%. |

The 24 automated accessibility scans reported no violations. Five scans had incomplete checks for manual review. These runs do not establish full accessibility conformance or replace the [independent first-time walkthrough](architecture-next/t15-acceptance.md). Auto remains opt-in.

The fixture entry points are `test/t8-setup.mjs`, `test/p02-setup.mjs`, `test/ux-prepare.mjs` and `test/t10-setup.mjs --repair-only`. Use a fresh directory as the first argument to each script, before any flags. The repair fixture requires Docker Desktop and the pinned dependency cache.

## Earlier workspace, 0.10.0

The [approved mockup](design/assets/rivytt-orchestrator-approved.png) is implemented as an actual desktop workspace. It replaces the floating-pane presentation with contiguous navigation, conversation and inspector regions. The original logo file, Urbanist font and dark/light color tokens remain unchanged. The logo now displays its original blue artwork in dark mode as shown in the mockup.

## Layout and behavior

|Mockup region|Implemented behavior|
|---|---|
|Application bar|Sidebar toggle, functional previous/next task navigation, and inspector toggle. Native Windows window controls remain. The application menu is available beside the Rivytt wordmark.|
|Navigation|Search, New task, Source Control, project groups and tasks, Accounts, Existing runs and Settings. Existing resizing, narrow navigation rail and stored collapse preference remain.|
|Task header|Project/task breadcrumb, actual branch when available, and Board toggle. Project selection remains available through the breadcrumb and project-add action.|
|Central task tabs|Chat, Changes and Checks. Existing exact plan previews, review packets and check evidence are presented in the center. The chat and composer remain mounted, retaining drafts and scroll position. Ctrl+K returns to Chat and focuses the composer.|
|Work summary|Actual run tasks and latest recorded checks. Counts distinguish tasks from independent checks. Previous passing attempts cannot replace a newer failed or incomplete attempt.|
|Summary inspector|Observed task status, selected provider/account, workspace type, planned files, approved context and recorded checks. Context, plan and detailed activity remain reachable.|
|Files inspector|Searchable local names, approved-source labels for the selected recipient, proposed changes, bounded local previews and explicit access to sharing controls. Viewing a file does not grant cloud access.|
|Browser inspector|The existing supported browser starter preview opens in its isolated window after private publication. Unsupported or unfinished tasks receive an explanation, not an empty browser or a fabricated preview.|
|Board|A full-width overview of conversation status: Ready to start, Working, Needs attention and Reply ready. Search and task selection work. It does not claim verification or merge readiness from a completed model reply, and users cannot drag a task into a false state.|
|Composer|Account followed by task mode, available model/effort choices, attachment/context action, Send/Stop and disclosure state. Source approval, account identity, cancellation and local-only restrictions are unchanged.|

Sample counts and outcomes in the mockup were not hardcoded. Files are derived from real plan edits or approved sources. Checks come from the latest attempt for each task. Branches come from project metadata. The board uses stored conversation states, with live status for the active task. Its labels deliberately differ from a verified-delivery board until such evidence is available.

Independent review approval returns to Chat so the existing integration/publication controls remain visible. Central tab switches do not destroy the conversation. Pane toggles use functional updates and never animate the main grid width or fade the main surface. Provider login and execution contracts are unchanged; this release does not implement P04 or a new autonomous worker loop.

## Verification evidence

All model responses in the acceptance fixtures are deterministic fake CLI outputs. Starter planning uses an imported fixture. Git pushes target an owned local bare remote. Tests do not require an API key or paid generation and do not inspect IPShakti.

- [Core tests](../.desktop/mockup/core-final.log): 20 passing tests covering context, provider continuity, recipient identity, history, citations, cancellation, planned-file aggregation, current check evidence and board status semantics.
- [Installed workspace acceptance](../.desktop/mockup/installed/result.json): Summary, Files, local preview without disclosure, Browser gating, central tabs, board search, back/forward history, context approval, recipient switching, draft retention, resizing and manual Git.
- [P01 compatibility](../.desktop/mockup/p01-installed/result.json): formatted replies, safe Markdown, clipboard controls, long history, keyboard behavior and acknowledgement samples.
- [P02 compatibility](../.desktop/mockup/p02-installed/result.json): qualified native controls, live output, warm reuse, Google buffering and cancellation.
- [P03 compatibility](../.desktop/mockup/p03-installed/result.json): suggestions, manual ranges, removal, citations, stale-source rejection, refreshed approval, revocation and whole-file rollback.
- [Starter compatibility](../.desktop/mockup/bootstrap-installed-result.json): plan, isolated execution, independent review, private publication, preview interaction/persistence, network denial, folder application/restore and reopened history.
- [Rapid toggles](../.desktop/mockup/toggles-installed/result.json): 400 sidebar/inspector clicks across both themes and inspector states, with stable main/composer nodes, opacity, widths, drafts and scroll position.
- [Installed files and shortcuts](../.desktop/mockup/delivery.json).

The installed workspace audit covers new panels and the local preview dialog as well as desktop/narrow Source Control, both themes and 125% browser zoom. Visual screenshots are retained with the fixture results. Automated audits are not a screen-reader certification; incomplete checks require human review. Browser zoom does not prove every Windows DPI configuration.

All five installed acceptance runners passed and exited successfully. The workspace runner passed 11 accessibility scans with zero violations; one or two rules per scan remained incomplete. P01's 20 local acknowledgement samples measured p95 18.4 ms and maximum 20.1 ms with a fake provider. These measurements do not describe real model completion latency. The complete starter flow preserved the owner folder without creating an owner Git repository.

The installed rapid-toggle runner passed 400 clicks. It also verified Ctrl+K returning from Checks to the existing composer, retained draft text, and IME confirmation without submitting a message. TypeScript, renderer builds and JavaScript syntax checks passed. All 199 installed files match the release manifest, and 117 packaged source files match the checkout. Both shortcuts target 0.10.0. Hash comparisons confirm unchanged logo, font and theme-token files.

## Visual evidence

- [Implemented Summary](../.desktop/mockup/installed/result.json.summary.png)
- [Implemented board](../.desktop/mockup/installed/result.json.board.png)
- [Desktop workspace](../.desktop/mockup/installed/result.json.desktop-dark.png)
- [Narrow light theme](../.desktop/mockup/installed/result.json.narrow-light.png)
- [Actual starter run summary](../.desktop/mockup/real-run-installed.png)

## 0.10.1 workspace polish

The 0.10.1 refinement used Impeccable's audit and polish guides. In compact windows, the sidebar button opens a labeled project drawer. Opening a task closes the drawer and leaves the composer visible. The overlay inspector opens on demand below its docking breakpoint. Git actions refresh the active project's metadata without reopening the conversation or replacing draft text. The application menu lives in the title bar, branch labels omit the internal Git prefix, and the task tabs and board use restrained state colors.

The [0.10.1 installed workspace run](../.desktop/mockup/polish-installed/result.json) covers the context, board, Git, and compact navigation paths. [Compact chat](../.desktop/mockup/polish-installed/result.json.compact-chat.png) and the [task board](../.desktop/mockup/polish-installed/result.json.board.png) show the shipped layout. The [core run](../.desktop/mockup/audit-core.log) passed 20 tests. Impeccable's targeted scan found no flags in the changed workspace files. The [installed release check](../.desktop/mockup/polish-delivery.json) matched all 199 files to the manifest.

All [five installed suites](../.desktop/mockup/polish-installed-summary.json) passed. The workspace recorded zero automated accessibility violations across 11 scans, with incomplete rules remaining for manual review. The [toggle fixture](../.desktop/mockup/polish-toggles/result.json) passed 440 clicks including the compact drawer. It checked stable composer identity and retained draft text. The serial P01 run measured 17.6 ms p95 acknowledgement across 20 samples.

## Reproduction and rollback

Run `node --test test/task-view.test.mjs test/ux.test.mjs test/p02.test.mjs test/p03.test.mjs test/conversation.test.mjs`. Use `node test/ux-prepare.mjs <fresh-output-directory>` and the documented desktop smoke environment variables to run the native fixture. Use `RIVYTT_SIDEBAR_APP_ROOT` and `RIVYTT_SIDEBAR_QA` with `test/sidebar-ui.cjs` for the rapid-toggle fixture. These paths use isolated data and never require normal account credentials.

Version 0.9.1 remains installed for binary rollback. Conversation archive version 1, account storage and optional local preferences remain compatible. No project or account migration is performed. Existing untracked architecture planning documents remain outside implementation commits. IPShakti was not inspected, indexed, tested or changed.
