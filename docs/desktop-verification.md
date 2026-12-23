# Desktop delivery verification

This extension adds explicit ChatGPT account profiles, durable account reservations, native project setup, scheduler submission, and a per-user installer. Cloud workers use signed-in Codex homes, with no API key. IPShakti remains untouched and opt-in.

## Verified behavior

- Both real Plus profiles completed separate fixture tasks through the durable scheduler. Execution overlapped for 44,526 ms. Both account fingerprints matched before and after execution. [Result](../.m9/scheduled-logins-xp4ZFv/summary.json)
- A local-only soak completed 64 tasks and 3.2 million parcel-price checks. Journal restart did not duplicate attempts. Elapsed time was 34,646 ms. This is a synthetic safe workload, not a production performance claim. [Result](../.m9/soak-ci25RV/summary.json)
- Profile tests cover concurrent accounts, alias reservations, mismatched accounts, and account changes during generation. [Log](../.desktop/verification/profiles.log)
- Native project creation imported the two existing profiles, compiled an offline fixture proposal, approved a private run, and rendered three DAG nodes. Management IPC rejected dashboard callers; the sandboxed renderer had no Node access. [Installed smoke](../.desktop/verification/installed-smoke.json)
- The desktop scheduler operation created a new pinned policy and SQLite run from the safe fixture. All three tasks then completed through the scheduler. This checks the backend operation, not the scheduler form's native dialogs. [Result](../.desktop/verification/scheduler-creation.json)
- Installer checks rejected a tampered manifest before creating an installation. An isolated installation launched successfully and passed the native workflow. [Installation](../.desktop/verification/install.json)

The full regression run recorded 62 passes, three optional host checks skipped, and one recovery test cancelled after its 50-second deadline. Its log is retained at [.desktop/verification/tests.log](../.desktop/verification/tests.log). The isolated recovery retry passed and is recorded [separately](../.desktop/verification/recovery-retry.log). Both [authorized Windows cancellation checks](../.desktop/verification/host-cancellation.log) also passed. The remaining optional Codex host test was not rerun; the two real-account scheduler tasks above provide separate live evidence. TypeScript typecheck passed.

The final portable build passed project creation with the new default quality policy. [Final packaged smoke](../.desktop/verification/final-smoke.json)

## Remaining work

Release signing requires an externally supplied code-signing certificate. The host has no usable certificate. The signing helper is available, but no signed release has been produced.

Automatic updates still require a publishing destination, authenticated release metadata, update installation, rollback behavior, and verification. They are not implemented.

Normal project scope entry now uses guided file and check selection. The generic scheduler graph still uses advanced JSON. Native smoke uses an imported fixture proposal; the real-account scheduler test separately verifies both cloud workers. Long-running production workloads remain untested. Fresh browser authorization for a new account requires user interaction and has not been completed automatically.

## Usable desktop 0.2.0

The [implementation plan](usable-desktop-plan.md) defines the supported release and completion gates. The app now provides Home/history, guided project setup, file and check selection, request and diff preview, account names/verification/removal, official device sign-in, local readiness, run guidance, task lists, optional technical views, backup/restore, and verified source ZIP export.

Seven focused tests passed: scope discovery and history capabilities; a complete draft/review/publication/export/backup/restore lifecycle; dashboard disconnect and control protection; and all four account isolation tests. The lifecycle preserved the original files and Git index. [Test log](../.desktop/verification/usable-tests.log) · [Lifecycle evidence](../.desktop/verification/usable-lifecycle.json)

TypeScript typecheck passed. The dashboard regression passed again after friendly task titles were added. [Final dashboard log](../.desktop/verification/usable-dashboard-final.log)

The native source smoke passed guided setup through actual buttons, missing-project and empty-scope validation, account renaming, readable plan preview, renderer isolation, history persistence/reopening, and an 800-pixel layout overflow check.

The installed native acceptance completed task execution, three independent fixture reviews through the UI, final verification, exact-commit approval, private publication, and history reopening. [Installed workflow](../.desktop/verification/usable-installed.json)

The exact final user installation passed a separate guided setup/isolation/history smoke with no capture warnings. This final smoke used an imported proposal and did not repeat publication. [Final release smoke](../.desktop/verification/usable-release.json) · [Home capture](../.desktop/verification/usable-final-home.png)

The per-user installer verified all release files and created desktop and Start Menu shortcuts. Both shortcut targets were checked against the new executable. [User installation](../.desktop/verification/usable-user-install.json)

An earlier packaged test failed during hidden-window image capture. Another hit an account metadata deadline. The probe now disables unrelated Codex features and allows up to 30 seconds, while worker probes still obey the task's overall remaining deadline. Both actual Plus identities passed afterward, and all four profile tests passed again. [Final profile tests](../.desktop/verification/usable-profiles-final.log)

Hidden-window screenshot capture is bounded to five seconds and records capture warnings separately. Software rendering was used for packaged capture reliability. Captures can lag DOM transitions; explicit DOM and journal assertions establish transition completion. The final smoke reported no capture warnings.
