# Conversation workspace verification

## 0.6.0 empty-folder apps and account picker

The new browser starter supplies a protected baseline check without requiring user-created files. The backend lifecycle test creates an app in a private snapshot, runs baseline and task checks, records a fixture review, verifies the integrated commit, publishes privately, applies four app files plus the exact trusted check, and restores to an empty folder. Existing files and hidden files reject starter mode; invalid JavaScript and network calls fail the trusted check. The check remains available for later existing-project tasks.

The regression suite passed nine of ten cases in the sandbox. The remaining manual Git push/pull test failed because MSYS could not create its Windows named-object directory; it passed separately with normal host access. Together these checks cover the starter, conversations, provider credential boundaries, existing folder execution, interrupted application, owner conflicts, literal Git filenames, and Source Control capabilities. A test-only inherited Node test-runner variable initially prevented nested checks from executing; the guard harness now removes that variable. No production check was relaxed to resolve it.

A real Antigravity Google OAuth call generated an offline counter plan with no API key. The generated app passed private execution and independent structural checks, reaching `review_required`; this live run was not automatically published. Separate sandboxed browser tests exercised the actual generated Add one control, reload persistence, and reset. The live plan is distinct from the imported fixture used for repeatable native acceptance.

Installed native acceptance passed the full empty-folder UI workflow, all three fake account choices, search, Escape, persisted conversation choice, protected execution, fixture review, private publication, isolated app preview, click behavior, preview storage persistence, blocked preview networking, explicit folder apply, restore, and history reopening. Six WCAG axe screens reported zero violations and one or two incomplete items each for manual review. The optional app-preview screenshot returned Electron `UnknownVizError`; functional assertions passed, and the main-window screenshots were captured. A picker accessibility defect discovered during acceptance was corrected before delivery.

The final Enter-key fix was separately verified with account dialog regressions: Enter selects the filtered account without submitting the composer. Five additional account-screen audits passed with zero violations, with one narrow-window incomplete item. The installed final renderer and preload repeat those checks. Builds and typechecks passed. Final delivered files and shortcut targets are compared with the workspace. Real account credentials and IPShakti were not modified by native fixture tests.

Starter checks establish structure, offline entry points and JavaScript syntax, not complete feature correctness. Preview and review remain necessary. Browser apps are supported; backend services and dependency-based frameworks remain outside the empty-folder starter. See [usage and boundaries](empty-folder-apps.md).

- [Backend regressions](../.desktop/verification/bootstrap-regression.log)
- [Windows host Git retry](../.desktop/verification/bootstrap-source-host.log)
- [Empty-folder lifecycle](../.desktop/verification/bootstrap-lifecycle.json)
- [Live Google-generated plan](../.desktop/verification/bootstrap-live.json)
- [Live generated-app browser behavior](../.desktop/verification/bootstrap-live-browser.json)
- [Installed full workflow](../.desktop/verification/bootstrap-installed.json)
- [Final picker and account checks](../.desktop/verification/bootstrap-picker-installed.json)
- [Final installation](../.desktop/verification/bootstrap-delivery.json)
- [Empty-folder screen](../.desktop/verification/bootstrap-empty-folder.png)
- [Account picker](../.desktop/verification/bootstrap-account-picker.png)

## 0.5.1 account clarity and guided sign-in

Account setup now separates ChatGPT/Codex and Google/Antigravity into logo-labelled tabs. The native renderer acceptance uses fake accounts and simulated OAuth progress; it does not read real tokens, launch real provider sign-in, or claim to complete either user's pending authentication. It covers bundled logo loading, session-source labels, targeted reconnect, device-code help, cross-provider sign-in locking and progress navigation, cancellation, identity-mismatch recovery, Google-specific progress, account checks, rename, dark/light rendering, narrow windows, keyboard tabs, and missing-CLI guidance.

Seven backend regressions passed, including profile isolation, before/after account verification, provider credential stripping, and conversation capability boundaries. The new public account summary excludes credential paths, tokens, and account fingerprints. Identity-safe reconnection rejects a different account before replacing a saved profile. Five account-screen accessibility audits found zero violations; the narrow-window audit retains one incomplete item for human review. TypeScript and production UI builds passed. Earlier contrast scans captured a theme transition; the final harness waits for a rendered frame and finite transitions before auditing.

The same native acceptance is repeated against the installed renderer and preload. Installation checks compare delivered account code, renderer, and local assets with the workspace and verify shortcut targets. Existing account data is preserved. No logout test was performed against the user's active Codex app, and no claim is made that provider-wide revocation cannot affect separate sessions. Existing submitted runs keep their recorded profile paths. IPShakti remains untouched.

- [Account guide](accounts.md)
- [Account UI acceptance](../.desktop/verification/accounts-ui.json)
- [Installed asset acceptance](../.desktop/verification/accounts-installed-ui.json)
- [Account/provider regressions](../.desktop/verification/accounts-regression.log)
- [Delivery checks](../.desktop/verification/accounts-delivery.json)
- [ChatGPT preview](../.desktop/verification/accounts-chatgpt-dark.png)
- [Google preview](../.desktop/verification/accounts-google-light.png)

## 0.5.0 Google Antigravity without Codex

Live checks used the existing Google OAuth session through official Antigravity CLI 1.6.1. A schema-checked discussion returned the expected reply. A real Google-generated edit plan compiled and ran against independent fixture checks, reaching `review_required` without creating an owner repository. A durable Google reasoning worker passed its independent answer check and sealed artifact validation with the same account verified before and after generation. No API key or Codex policy was supplied.

The installed desktop acceptance starts with an empty account registry and removes Codex executables from its test PATH. It confirms Codex is unavailable, connects and verifies Google through the visible account controls, selects Antigravity, and obtains a live reply. The remaining edit workflow uses explicitly imported fixture proposals: approved context, three dependent tasks, independent reviews, exact-commit approval, private publication, explicit folder apply, restore, and history reopening. It also covers dark/light appearance, reduced motion, sidebar persistence, keyboard controls, long-history paging, and renderer isolation. This distinction prevents imported edits from being represented as live model output.

Regression results: 27 passed and one host-gated skip in the provider/conversation/scheduler suite; both native Windows cancellation and worker-tree checks then passed separately. Six Ollama/local-only routing tests passed. The final two provider-contract tests and TypeScript checks passed after fixing the CLI's schema-finalization chat wrapper. Those contract tests cover identity changes, OAuth rejection, stripped API/ADC credentials, isolated settings, strict denied tools, quota classification, malformed/duplicate events, split UTF-8, deadlines, cancellation, account-slot serialization, local-only exclusion, and missing authentication evidence. Wrapped replies are unwrapped only when they match the original answer; intentionally requested JSON text remains intact.

The integration reuses Windows Credential Manager through the official CLI with isolated homes and empty working directories. No token files are copied. Browser reauthentication is available but was not forced by logging out the existing user. OAuth identity is verified; the CLI status does not independently certify the paid Pro tier. Antigravity provides discussion, bounded plans, and read-only reasoning. Approved edits and checks retain Rivytt's local isolated execution and review controls. No unrestricted IDE tool execution or provider fallback is enabled.

- [Google setup and boundaries](antigravity.md)
- [Live reply](../.desktop/verification/antigravity-live-reply.json)
- [Live plan](../.desktop/verification/antigravity-live-plan.json)
- [Live durable worker](../.desktop/verification/antigravity-live-worker.json)
- [Installed Google-only acceptance](../.desktop/verification/antigravity-installed.json)
- [Provider, conversation and scheduler regressions](../.desktop/verification/antigravity-regression.log)
- [Final provider contract checks](../.desktop/verification/antigravity-contract-final.log)
- [Native Windows cancellation](../.desktop/verification/antigravity-windows-recovery.log)
- [Local-only and Ollama regressions](../.desktop/verification/antigravity-local-regression.log)
- [Installation and shortcuts](../.desktop/verification/antigravity-delivery.json)

All workload changes used disposable fixtures. IPShakti was neither read nor changed and remains opt-in.

## 0.4.0 folder projects and manual Source Control

Seven backend regressions passed: existing Git discovery and lifecycle/export/backup/restore, conversation/provider boundaries, manual Source Control, folder inventory, and full non-Git folder execution/application. Folder tests inject an interruption after a file write, resume from the durable journal, reject concurrent owner changes, restore original bytes, and verify that no owner `.git` was created. Manual tests cover initial commits, edited-file unstaging before the first commit, branches, stale status, discard backups, push, fast-forward pull, and rejection of diverged push/pull. All remotes are local fixture bare repositories; external hosting authentication was not exercised.

Four capability/provider checks additionally passed, including native project binding, cancelled-push reporting, invalidating unsubmitted plans, lock release after failure, and the existing ChatGPT identity/API-key boundary. The final manual test passed after credential-safe Git error/preview changes, the unborn-unstage correction, and literal path handling. A separate literal-filename regression passed for staging, unstaging and discarding names containing bracket and exclusion characters without changing neighboring files. Its initial fixture incorrectly placed backups inside the working tree; the stale-state guard correctly rejected that fixture, and the corrected fixture uses an external backup directory. Bare repositories were separately checked and rejected as project working folders.

Installed acceptance passed the full folder conversation, plan, baseline, task execution, independent fixture reviews, exact-commit approval, private publication, explicit apply, restore, and history reopening. It then exercised Source Control through its visible controls: optional initialization, staging, commit, branch creation, remote addition, push, fetch, and pull. Original folder files were restored, with no repository created in that folder. Source Control used a separate manual fixture. Automated axe checks reported zero violations on all seven audited screens, retaining one incomplete item per screen for human review.

The packaging pass removed a duplicate obsolete Git-required warning and updated the bundled Readme. A focused installed smoke check opened a plain folder, confirmed optional initialization and absent owner Git metadata, and passed its accessibility checks. Full installed acceptance was repeated on the final build after literal-path hardening. Fixture proposals are offline; these checks do not claim a fresh live model-generated edit or an external-host push.

- [Backend regressions](../.desktop/verification/folder-source-final-backend.log)
- [Capability and provider checks](../.desktop/verification/source-capabilities.log)
- [Final manual Git regression](../.desktop/verification/source-manual-final.log)
- [Literal-filename regression](../.desktop/verification/source-literal-final.log)
- [Folder crash/conflict/restore evidence](../.desktop/verification/folder-lifecycle.json)
- [Installed full workflow](../.desktop/verification/folder-source-installed.json)
- [Full-workflow installation](../.desktop/verification/folder-source-workflow-install.json)
- [Earlier documentation-packaging equivalence checkpoint](../.desktop/verification/folder-source-equivalence.json)
- [Final installed folder opening](../.desktop/verification/folder-open-installed.json)
- [Current installation and shortcuts](../.desktop/verification/folder-source-delivery.json)
- [Source Control preview](../.desktop/verification/folder-source-staged.png)

See [folder projects and Source Control](folders-and-source-control.md) for supported operations and boundaries. The original checkout remains protected for Git agent runs; manual Source Control deliberately changes the selected checkout. Git is still an execution dependency, not a project-opening prerequisite. No source code or user data from IPShakti was used.

## 0.3.2 appearance and layout

The installed 0.3.2 build passed the safe-fixture lifecycle through exact-commit review and publication, preserving original checkout files and the Git index. Additional checks cover the 40-pixel draggable header, application tools on the left, the logo inside a rounded sidebar, collapse persistence across reload, and dark-theme persistence. Inspector toggles retain the same DOM element; the hidden inspector is inert. Every selected tab retained its text color under native pointer hover. Emulated system reduced motion disabled both grid transitions and the moving tab indicator. Effects-off and 200% zoom checks also passed.

The default theme uses a black canvas and neutral surfaces. The optional light theme retains blue chrome; a validated native capability matches caption controls to either theme. Both themes use the same semantic tokens across dialogs, forms, plans, diffs, and status surfaces. Automated axe checks reported zero violations across dark/light home, plan, and long-history screens, with one incomplete item per screen requiring human review. Accessibility scans wait for finite transitions to settle; an initial scan during a tab entrance was rejected for transient contrast.

[Installed acceptance](../.desktop/verification/appearance-installed.json) · [Installation](../.desktop/verification/appearance-user-install.json) · [Shortcut verification](../.desktop/verification/appearance-shortcuts.json) · [Dark preview](../.desktop/verification/appearance-dark.png) · [Light preview](../.desktop/verification/appearance-light.png) · [Collapsed sidebar](../.desktop/verification/appearance-collapsed.png)

## 0.3.1 integrated header and motion

The installed 0.3.1 build passed native acceptance with the separate menu bar hidden, a draggable workspace header, and interactive controls excluded from drag hit regions. Windows retains native caption controls through its title-bar overlay. File, Edit, and View commands remain available through the application menu button and existing keyboard shortcuts.

Dialog motion and effects-off behavior passed alongside 200% zoom, keyboard navigation, the full safe-fixture review/publication lifecycle, unchanged owner files/index, history reopening, and 300-message pagination. Automated axe checks retained zero violations and one incomplete item per audited screen. Desktop and Start Menu shortcuts point to the new installation. [Installed results](../.desktop/verification/chrome-installed.json) · [Installed version](../.desktop/verification/chrome-user-install.json) · [Workspace capture](../.desktop/verification/chrome-home.png)

Motion uses local CSS transitions and bounded entrances for the workspace, brand mark, inspector, dialogs, and new messages. Active worker indicators pulse only while running. System reduced-motion preferences and the Settings effects toggle disable motion; no animation library or external asset request was added. The offscreen capture omits native caption buttons, so it is a renderer view rather than a full Windows frame screenshot.

## Implemented

React/TypeScript renderer; local Urbanist and custom assets; conversation history and drafts; scoped planning and discussion; local context suggestions requiring approval; plan revision previews; journal-backed run controls; independent review forms; exact-commit approval; dependency diagrams; account management; existing-run linking; backup/export/restore access; keyboard navigation; narrow layouts; and paged conversation/diff rendering.

Native capabilities remain in Electron main. Renderer sandboxing and context isolation remain enabled with Node integration disabled. Packaged assets are allowlisted, and the renderer CSP forbids network connections. The main-process bridge constructs only known localhost API routes and retains the control token privately. Model prose cannot invoke actions or approve publication.

Conversation files use versioned atomic writes with a flushed temporary file. Interrupted responses become explicit interrupted messages. Approved private-run submissions are reconciled on restart. Existing scheduler journals and sealed run evidence remain authoritative.

## Evidence

- Seven focused backend regressions passed: desktop lifecycle, scope/history capabilities, dashboard controls/reconnect, and four account-isolation tests. [Regression log](../.desktop/verification/conversation-regression.log)
- Six provider/conversation checks passed, including API-key environment stripping, profile pinning, idempotency, stale/tampered plan rejection, and separation of model prose from approval. [Contract log](../.desktop/verification/conversation-final-contract.log)
- The additional scope-suggestion and local-only discussion safeguards passed. No model generation occurs when the user has not approved context, or when an imported run is local-only. [Additional contract checks](../.desktop/verification/conversation-final-contract-extra.log)
- Four final recovery/provider/lifecycle regressions passed. An injected lost helper reply reconciles the already-created private run exactly once using the approved base and plan hash. Native helpers flush their IPC response before disconnecting; the parent waits for stream closure. This fixes an observed candidate-build failure after successful private-run creation. [Recovery regression](../.desktop/verification/conversation-recovery-regression.log)
- Existing planner tool/API-key rejection checks passed after the shared provider refactor. [Planner boundary log](../.desktop/verification/conversation-provider-regression.log)
- A minimal real conversation reply passed on an existing Plus login without repository source or an API key. [Live reply](../.desktop/verification/conversation-live.json)
- The local-only Ollama/deterministic scheduler test passed with zero cloud attempts. [Local-only log](../.desktop/verification/conversation-local-only.log)
- Installed native acceptance completed context approval, plan creation, task execution, independent fixture reviews, exact-commit publication approval, publication, and history reopening. Original fixture files and Git index hashes stayed unchanged. [Installed acceptance](../.desktop/verification/conversation-installed.json)
- Interrupted-submission recovery linked valid existing state without executing it. Desktop and Start Menu shortcuts were checked against the installed executable. [Recovery/shortcuts](../.desktop/verification/conversation-recovery.json)

Native acceptance uses an explicit offline fixture proposal rather than pretending to exercise a live planning model. The separate live reply tests the real conversation provider. Actual account import verifies both existing login identities. Automated fixture reviews exercise the review mechanism; they do not constitute independent human review of production changes.

## Accessibility and performance scope

Native checks cover an 800-pixel layout, 200% zoom without document overflow, tab arrow keys, the composer shortcut, and renderer isolation. A 300-message history renders the latest 100 messages and can load another page. Effects-off mode is exercised. Screenshots are captured using an offscreen software-rendering test path, with GPU and WebGL disabled.

Automated axe checks on Home, the plan, and long-history/effects-off screens reported zero violations under the selected WCAG A/AA tags. Each screen retained one incomplete check requiring human review; automated results are not a full accessibility certification. The source audit artifact is recorded at the path in [audit location](../.desktop/verification/conversation-audit-path.txt). Final packaged acceptance and accessibility results are recorded in [installed acceptance](../.desktop/verification/conversation-installed.json).

The renderer build is approximately 253 kB of JavaScript before compression, excluding fonts, images, Electron, and Node. Completed terminal runs stop routine polling. The proposed startup/interaction/frame-rate budgets remain targets rather than universal measured guarantees. Longer production workloads and additional test-runner adapters are outside this fixture acceptance.

## Delivery

See [user guide](conversation-workspace.md), [implementation plan](conversation-workspace-plan.md), and [asset manifest](design/asset-manifest.md). Existing installations remain available for rollback; user data is preserved. Signing and automatic distribution are not claimed complete.
