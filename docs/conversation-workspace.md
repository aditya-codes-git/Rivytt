# Rivytt 0.6.0 conversation workspace

Open Rivytt from its desktop or Start Menu shortcut. Close an older window before opening the updated installation.

Version 0.6.0 adds empty-folder browser apps and a searchable, provider-grouped account picker. Empty folders select **Build browser app** automatically, with protected checks supplied by Rivytt. See [the build-from-scratch guide](empty-folder-apps.md) for supported stacks, preview, apply, restore, and verification limits.

Version 0.5.1 separates account setup into ChatGPT and Google tabs with logos, guided sign-in, session labels, and identity-safe reconnection. See [account setup](accounts.md).

Version 0.5.0 adds Antigravity through your Google OAuth login. No Codex account or executable is required for Google planning, discussion, or reasoning workers. In Accounts, choose **Connect Google** to reuse the official CLI login, or **Sign in with Google** for browser authentication. Select Antigravity in the composer. See [Google setup and provider boundaries](antigravity.md).

Version 0.4.0 supports project folders without repositories and adds manual Source Control. See [folder projects and Source Control](folders-and-source-control.md) for snapshot application, restore, commits, branches, remotes, and boundaries.

Version 0.3.2 uses a compact 40-pixel header. Application tools sit at the top left, with the Rivytt logo below in the rounded project sidebar. The sidebar toggle collapses it to an icon rail and remembers the choice. Native Windows caption controls share the header color. Drag empty header space to move the window; use the application menu button for File, Edit, and View commands. Existing keyboard shortcuts remain available.

Open Settings and choose **Dark · Black** or **Light · Blue** under Color theme. Dark mode is the default and uses black surfaces with neutral gray controls; light mode retains blue chrome. The choice persists. Status colors communicate errors, warnings, and passed checks. Dark mode also applies to plans, review dialogs, code diffs, native form controls, and account settings.

The inspector opens and closes without remounting its content. A moving tab indicator, content transitions, dialog entrances, new-message reveals, button feedback, and running-worker pulses provide motion. Settings can disable interface animations; system reduced-motion preferences take priority.

## Start work

1. Connect your Google login through Antigravity or your ChatGPT login through Codex using Accounts. Select the account explicitly in the composer. Neither provider requires an API key.
2. Choose a project folder and describe the change using **Plan change**. A repository is optional. If context is missing, Rivytt suggests files locally. Review the suggestions in Context, choose independent Node checks, and approve the selection. No source is sent to a model during local scope suggestions.
3. Send the request. Review the proposed plan, exact changes, acceptance criteria, and dependencies in the conversation. Clarifications stay in the same thread.
4. Approve the plan to create a private run. This runs approved baseline checks in an isolated copy. Choose **Start work** to execute tasks.
5. Inspect completed changes and record independent review findings. Start work again to integrate and verify the combined result.
6. Approve the exact verified commit, then start work to publish its private branch. Your original checkout or folder remains preserved. Folder runs then offer **Apply verified changes to folder**, with a separate approval and a restore backup.

Use **Ask / discuss** for conversation without execution. A conversational response cannot approve, run, or publish a change. Typed composer drafts are saved locally. Model context uses recent messages, an original-request brief, approved files, and current run facts; it does not resend an unlimited transcript.

## Workspace

- Left: projects and persistent conversations.
- Center: conversation, plan revisions, run activity, approvals, and composer.
- Right: collapsible Agents, Changes, Checks, Context, and Plan panels. Use the expand control for a wider inspector.
- Plan cards contain an expandable dependency graph. Review packets show the exact commit diff, with pagination for large diffs.
- **Ctrl+K** focuses the composer. Inspector tabs support arrow keys, Home, and End. Dialogs support Escape and restore focus.
- Settings can turn effects off. The interface also respects reduced motion and supports 200% text zoom.

Worker labels reflect the actual execution adapter. Git edit bundles execute through local isolated workers; imported Codex scheduler tasks retain their pinned account identities. The interface does not label local Git workers as ChatGPT agents. Journal-backed progress is separate from assistant text.

Existing runs can be linked through the history button. Back up idle runs and export published source ZIPs there. Restore verified backups from Settings. Existing 0.2.0 state and account profiles remain available. Interrupted approved submissions are reconciled on restart without automatically executing tasks.

## Assets and runtime

The interface uses locally bundled Urbanist, the custom glass Rivytt mark, original SVG controls and dependency connectors, blue gradients, and CSS glass surfaces. React is compiled into local static renderer assets. Runtime fonts, scripts, and imagery do not use a CDN. React and font license notices are included with the renderer.

CSS glass was selected instead of adding a WebGL component kit. All controls work with GPU/WebGL disabled; no shader engine, React Bits component, paid 21st.dev asset, or Tailwind dependency is required. See the [asset manifest](design/asset-manifest.md).

## Boundaries

The supported editing workflow uses committed Git source or eligible folder snapshots, bounded edits, and JavaScript Node checks. It is not a general framework/test-runner adapter. Scope changes invalidate unsubmitted plans; running plans retain frozen scope. Start another task to change an executing plan. Git is needed for private execution and manual Source Control, but your project folder does not need its own repository. Folder opening and discussion do not initialize Git.

Cloud planning/discussion uses the selected ChatGPT login through Codex, with identity checks before and after generation. There is no API-key workflow. Imported local-only scheduler runs block cloud discussion of their context. Local model routing remains policy-based in the advanced scheduler tools.

Source files retain the existing 8 KiB individual and 64 KiB total context limits. Local suggestions are bounded heuristics, not a claim of complete repository understanding. Graphics effects do not initiate model calls.

Release signing and automatic updates remain separate work. This installer is unsigned. IPShakti remains untouched and opt-in.
