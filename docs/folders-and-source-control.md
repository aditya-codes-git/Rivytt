# Folder projects and Source Control

Rivytt 0.4.0 opens a project folder without requiring a Git repository or a first commit. Git controls work without connecting a ChatGPT account. ChatGPT planning and discussion still use a selected subscription login through Codex; there is no API-key workflow.

## Folder workflow

1. Choose a folder. Review eligible source and independent Node checks in Context. Discussion works without checks; executable plans still require checks.
2. Approve context and request a plan. Rivytt copies eligible files into an application-owned snapshot. It initializes Git only inside that private snapshot, never automatically in your selected folder.
3. Review the proposed edits, approve the private run, and start work. Existing task checks, independent review receipts, and exact-commit publication approval remain required.
4. After private publication, choose **Apply verified changes to folder**. A separate confirmation identifies the exact commit. Rivytt checks source hashes, saves original file bytes, and applies only approved changed paths.
5. **Restore folder backup** restores the original changed files and removes files created by that result. If you edited an affected file afterward, restoration stops rather than overwriting it.

An interrupted apply or restore leaves a durable journal in Rivytt's project data. Reopen the conversation to resume applying or restore the backup. Already-written files are recognized by hash. Concurrent changes stop the operation; the operation does not promise an atomic transaction across every file. Backups remain in Rivytt data and their location appears in conversation history.

The private inventory excludes credential paths and credential-like text, links/junctions, binary files, and common generated/dependency directories. It is bounded to 20,000 visited entries, 5,000 eligible files, and 64 MiB. Files above 8 MiB are excluded. This is a bounded source snapshot, not a complete disk backup or a full `.gitignore` interpreter. Model context retains the 8 KiB individual, 64 KiB total, 24 source-file and 16-check limits. The supported verification adapter remains JavaScript Node checks.

Git must be installed for private execution snapshots and manual Git operations. Opening a folder and discussing approved folder context do not require a repository. For an existing repository with commits, agent runs continue to use committed source and preserve the owner's checkout. A repository without commits uses folder snapshots until you make its first commit.

## Manual Source Control

Use the branch icon at the top left, or **Source Control** in the sidebar. The panel names the selected project path and shows its own branch. Agent work stays separate in private state.

- **Initialize repository** is optional and creates a repository in the selected folder only after you click it.
- Select a changed path to view a diff. Use **+** to stage or **−** to unstage. Enter a message and choose **Commit staged changes**.
- Expand **Branches** to create a branch or switch to an existing local branch. Switching requires a clean working tree. Creating a branch can preserve current working changes.
- Under **Remotes & sync**, add a remote URL if needed, select a remote and destination branch, then choose **Push**. The confirmation shows the destination. Force push is not available.
- **Fetch** updates remote refs. **Pull** fetches and fast-forwards a clean branch with an upstream. Diverged history is left unchanged.
- The discard control requests confirmation and saves a recoverable file backup before discarding an unstaged change. The panel reports the backup directory; its manifest and content can be restored manually. Unstage preserves working files.

The panel refreshes on focus and through its refresh button. Every mutation checks the displayed status token; stale state requires refresh and retry. Git actions invalidate unsubmitted plans. Existing runs retain frozen plans and evidence.

Your configured Git identity and existing Git Credential Manager/SSH authentication handle commits and remotes. Rivytt does not collect remote passwords. If authentication is missing, configure it through Git's normal tools and retry. Supported remote transports are HTTPS, HTTP, SSH, and local file remotes. Embedded HTTP credentials cannot be added through the panel and existing credentials are masked in displayed URLs and errors.

Repository hooks, external diff/text conversion, and configured filters are not executed by these controls. Files or branch transitions using Git filters require external Git. Credential paths and linked paths cannot be staged or previewed in-app. Conflict resolution, stash, rebase, signed commits, force push, and large-file/filter workflows remain external Git operations. Discard backup supports regular files up to 8 MiB; previews are bounded and redacted.

Selecting a subfolder inside another repository does not silently grant access to its parent checkout. Open the repository root for that repository's Source Control. Bare repositories are rejected as project working folders.

IPShakti remains opt-in and was not used for verification.
