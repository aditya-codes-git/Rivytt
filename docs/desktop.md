# Windows desktop app

Version 0.6.0 opens the conversation workspace with empty-folder browser apps, a remembered account picker, Google Antigravity or ChatGPT Codex accounts, optional project Git, and manual Source Control. See the [current user guide](conversation-workspace.md), [empty-folder guide](empty-folder-apps.md), [Google login guide](antigravity.md), [folder and Git guide](folders-and-source-control.md), and [verification evidence](conversation-verification.md). The menus below also expose the existing advanced views.

Open `dist/Rivytt/Rivytt.exe`. Keep the entire `Rivytt` folder together. The portable build includes Electron and Node.js 26. Git remains an execution dependency. Google work needs the signed-in official Antigravity CLI; ChatGPT work needs the signed-in Codex CLI. Codex is optional when using Antigravity.

Choose **File → Open scheduler database** or press **Ctrl+O** to select a Rivytt SQLite journal. Choose **File → Open Git run** or press **Ctrl+Shift+O** for a run directory containing `run.json`. The last valid selection reopens on launch.

The native window shows the existing DAG, live events, logs, checks, reviews, and approvals. It starts the local API on an available loopback port. Closing the window stops that API while detached coordinators continue running. Reopen the selected state to inspect their progress. Cancel the run through its controls to fence unfinished work.

The renderer uses a sandbox, context isolation, and disabled Node integration. Native menus own filesystem selection. External navigation, popup windows, downloads, and browser permission requests are blocked.

For development, run `npm.cmd run desktop`. To build a fresh portable folder, run `npm.cmd run desktop:build` with Node.js 26 on Windows. Preserve or move any previous `dist/Rivytt` before building again.

Home now provides recent work, **New task**, **Accounts**, and **Settings & recovery**. A new task guides you through project selection, file permissions and checks, a plain-language request, and plan review. Normal project setup requires no JSON. Each file change shows its original and proposed content before approval. Scope and proposal JSON remain available only in advanced workflows.

Select committed files and tracked `.js`, `.mjs`, or `.cjs` Node checks. Tests are protected from edits. Existing source needs read permission, which the wizard adds when you select a file to change. New paths have a separate input. Deletion stays disabled unless you explicitly allow it. The bounded planner currently accepts up to 24 source files, 32 write paths, and 16 checks; individual source and edit content have existing size limits. Unsupported repositories need appropriate checks before they can run.

Creating a run executes the approved baseline checks in a private copy. Choose **Start work** in the run window to execute the task plan. Read the next-action guidance, inspect each completed task's diff, and record independent review findings. Choose **Start work** again to integrate and run final checks. Approve the exact verified commit for private publication, then start once more to complete publication. Original checkout files, index, and refs stay untouched.

In **Accounts**, choose **Find existing logins** or select a signed-in Codex home. Give each account a friendly name, check its connection, or remove its saved selection. **Connect ChatGPT** runs official Codex device sign-in in a separate app-managed home; complete authorization on OpenAI's page. Cancelling stops the owned login process. A new account's browser authorization requires the user and was not completed by automated tests.

Profiles store account fingerprints and home paths, never copied credentials. Planning uses the selected login. Scheduler tasks select their own profile; account checks run before and after each turn. Aliases for one account share a reservation across runs. No API key is required. Removing a registry entry does not delete credentials or rewrite existing run policies. Identity checks do not report remaining subscription quota.

The advanced scheduler tools in Settings accept a policy file and task graph JSON. Assign accounts to cloud tasks and approve submission into a new SQLite database. General scheduler graph editing remains an advanced JSON workflow.

Home lists recent runs with readable request titles. Open a run to continue monitoring, back up idle state, or export a published project as a ZIP snapshot. Export verifies publication and evidence first, and never overwrites a file. Unzip the result into a separate folder to use the verified files. This is a source snapshot, not a Git-history export.

**Settings & recovery** checks local Git, Codex, Node, and optional loopback Ollama availability. It also restores verified backups to their original unoccupied location. Occupied locations are rejected. Keep active and quarantined attempts resolved before taking a backup. The desktop opens at Home after restart; choose the saved run to continue.

Run `dist/Install-Rivytt.ps1` to install under `%LOCALAPPDATA%/Programs/Rivytt` and create desktop and Start Menu shortcuts. Keep the script beside the `Rivytt` release folder. The installer verifies the embedded manifest hash and each file before copying into a new version directory. Existing installations and user data remain available. `-NoShortcuts` supports isolated verification.

The installer is currently unsigned. `desktop/sign-release.ps1` signs it using an existing code-signing certificate and an HTTPS timestamp service. No usable signing certificate exists on this host. Automatic updates also need a publishing destination and implementation; no update service is configured.

[Current verification and remaining work](desktop-verification.md)

The packaged Windows smoke check passed with three DAG nodes, native File/Edit/View menus, sandbox and context isolation enabled, and no Node access in the renderer. Typecheck and the dashboard disconnect/recovery test also passed. [Packaged smoke evidence](../.desktop/packaged-smoke.json) · [Window capture](../.desktop/packaged-smoke.json.png) · [Dashboard test](../.desktop/dashboard-test.log)

Electron's isolation and sandboxing settings follow its [security guidance](https://www.electronjs.org/docs/latest/tutorial/security/).
