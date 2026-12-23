# Usable desktop implementation plan

## Release boundary

Deliver a Windows desktop workflow for the existing supported runtime: committed Git repositories, bounded file edits, tracked JavaScript Node checks, private integration, explicit independent review, and exact-commit publication approval. Users should complete that workflow without editing JSON or using a terminal. Preserve the original checkout. Cloud planning uses selected ChatGPT accounts through Codex; never add an API-key path. IPShakti remains opt-in.

“No further development” cannot guarantee support for every future workload or remove release credentials. This plan defines concrete completion gates and records unsupported operations instead of presenting them as finished.

## Design

Use a quiet Windows workbench: a fixed navigation rail, a wide reading surface, and contextual next-step guidance. Colors: paper `#ffffff`, canvas `#f3f7f8`, ink `#17343e`, secondary `#526974`, action `#086c66`, warning `#9b5d00`. Use Segoe UI Variable for native familiarity and Consolas only for code. Left-align labels and content. Prefer rows and document sections over repeated cards. Default to the user's request and next action; place DAGs, raw data, and logs under details. This replaces the previous configuration-form layout with a task-oriented flow.

## Work and acceptance gates

1. **Home and navigation.** Add recent runs, first-run guidance, new-task navigation, and readable titles. Home must reopen known runs without accepting arbitrary renderer paths. Persist history atomically. Always offer a route back from monitoring.
2. **Guided project setup.** Select a repository; discover eligible committed files and checks; choose edit/read permissions through checkboxes; add new paths; describe the request; select a login; preview the plan and diffs; approve creation. No JSON is required. Scope expansion, unsupported checks, sensitive files, changed bases, and empty selections must fail safely. Explain committed-state behavior and dirty checkouts.
3. **Accounts and readiness.** Name, verify, and forget local account profiles. Offer official ChatGPT device sign-in for a separate app-managed home. Never copy credentials, expose tokens, silently switch accounts, or accept an API key. Show local prerequisites and Ollama availability without contacting a cloud model. Cancelled login must stop its owned process.
4. **Run experience.** Show task progress, human-readable state, the next action, reviews, and publication meaning. Retain existing durable controls and evidence checks. Make technical logs and graph optional. Preserve connection recovery and keyboard access.
5. **Recovery and release.** Expose verified backup and restore through native dialogs using the existing archive implementation. Restore only to its original unoccupied path and require confirmation. Provide version and unsigned-release status. Preserve the verified per-user installer. Signing and automatic distribution remain blocked by missing release credentials and destination; do not invent either.
6. **Verification and delivery.** Test repository/scope discovery and IPC operations on safe fixtures, native guided setup, history reopening, profile editing, renderer isolation, backup verification, cancellation, and existing dashboard/profile regressions. Review screenshots at desktop and narrow widths. Build the final app and verify its packaged workflow. Record failures and retries explicitly.

## Efficiency

Reuse the existing planner, scheduler, quality gates, archive formats, and dashboard API. Add no frontend framework or runtime dependency. Keep native filesystem capabilities in Electron's main process. Use focused meaningful checks during development, then run relevant regression and native acceptance gates once the final behavior is stable.

## Delivery status

Version 0.2.0 implements the core desktop workflow above. Seven focused tests passed. The installed native workflow completed guided setup, execution, independent fixture reviews, exact-commit approval, private publication, and reopening from history. A separate smoke passed against the final user installation after the last copy and capture fixes. Desktop and Start Menu shortcuts target the installed 0.2.0 executable.

The runtime keeps its bounded, JavaScript-check-based repository support. Generic scheduler graph authoring remains an advanced JSON workflow. Device sign-in is wired to the official CLI, but a new user's browser authorization is an interactive step and was not completed automatically. Release signing and automatic distribution remain pending external release setup and updater work. These limits prevent an unconditional claim that no future development will ever be needed.

[Evidence and practical limits](desktop-verification.md)
