# Conversation workspace verification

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
