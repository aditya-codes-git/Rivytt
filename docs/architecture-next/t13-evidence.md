# T13 · Advanced workspace

Internal.30 adds an opt-in **Workspace** tab. The normal Chat, Changes, and Checks views stay available. Use **Alt+5** or search for **Advanced workspace** in the command palette.

## Try the workspace

1. Open a task with a plan containing multiple worker changes. In **Compare**, choose two workers and adjust the split. Start a private preview from **Browser controls**, then select **Capture frame**.
2. Open **Discussion**. Create a fresh discussion or fork a completed reply from **Checkpoints**. Choose an account and review the first send. Fork excerpts stay local. Select **Dock beside changes** to keep the discussion visible alongside the comparison.
3. Open **Artifacts** in the selected session. Completed replies and plan summaries render as literal text. In **Review**, open a plan from the project inbox or an available commit-bound packet. Select **Measure usage** for local memory, preview status and the remaining terminal lease.
4. Restart with the workspace open. Rivytt restores the selected task, discussion, pane, split, focus and unsent draft. Start a new private preview to capture a fresh frame after restart. Preview capabilities and provider connections do not survive restart.

Side discussions use the existing account checks, scoped history and cancellation. Choose **Open full Chat** to use qualified model and effort controls and the existing queued correction flow. Native in-flight steering remains outside the enabled adapter scope.

The panel keeps only one transcript and artifact body mounted. It exposes six discussions and the latest 16 transcript entries, artifacts or checkpoints per selected session. Artifact reads are bound to the owning session and message fingerprint. The viewer accepts text and a bounded PNG captured from a Rivytt preview. It supports no arbitrary filesystem paths or executable artifacts.

## Acceptance evidence

- The installed Windows build compared two synthetic worker changes next to a real private preview. It forked an earlier checkpoint, sent a discussion through an offline provider peer, and docked the discussion. The owner fixture files stayed byte-identical.
- The installed build displayed the HTML-like reply as text. The artifact pane produced zero axe violations in the scoped WCAG scan. Keyboard tab navigation selected the discussion panel. After exiting and reopening the app, the same artifact had keyboard focus, the draft remained unsent, and the split restored to 61%. An explicit reconnect produced a fresh private preview frame.
- Sixteen targeted checks passed. They covered task isolation, stale tokens and heads, cancellation, empty discussion context, preview isolation, old turn schemas and transcript reconnect. The side-dispatch capture contained neither the owner source nor the local fork excerpt. Retained renderer heap grew by 361,568 bytes after 12 workspace toggles and garbage collection, below the 8 MiB fixture limit.
- The original compact T8 smoke passed on the same packaged build, including 100 alternating keyboard switches, focus and draft restoration, both themes, reduced motion, and zoom up to 200%. All four accessibility scans reported zero violations. The receipt is in `%LOCALAPPDATA%/Temp/rivytt-t13-baseline-t8`.
- Typecheck, command schema verification, renderer build and package audit passed. The existing renderer chunk-size warning persists. The installed manifest SHA-256 is FA693C0AC0D880DCE8550CE83C4C74E76C9CBD0F1C51253FCA7198576D9BEA29. Screenshots and the receipt are in `%LOCALAPPDATA%/Temp/rivytt-t13-evidence-30e`. The installer used `-NoShortcuts`. No API key or live subscription was used. IPShakti was untouched.
